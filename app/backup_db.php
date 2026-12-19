<?php
/**
 * 数据库备份：写入配置文件指定的目标数据库（config.php 的 backup_db 段）
 * ------------------------------------------------------------
 * 与 backup.php 的「导出 SQL 文件」是两条独立通道：
 *   backup.php     → storage/backups/ 下的 .sql(.gz) 文件
 *   backup_db.php  → 直接写进另一个数据库（MySQL 或 SQLite）
 *
 * 配置：
 *   'backup_db' => array(
 *       'sources' => array('db', 'db_admin'),   // 1 个或 2 个：db / db_admin
 *       'targets' => array(                     // 1 个或 2 个：type=mysql|sqlite
 *           array('label' => '...', 'type' => 'mysql', 'host' => ..., 'port' => 3306,
 *                 'db' => '...', 'user' => '...', 'pass' => '...', 'charset' => 'utf8mb4'),
 *           array('label' => '...', 'type' => 'sqlite', 'path' => '/path/backup.sqlite'),
 *       ),
 *   ),
 *
 * 规则：
 *  · 每次备份覆盖目标库中与源库同名的表（先 DROP 再 CREATE），不影响目标库里的其他表
 *  · 目标 MySQL 库与任一源库相同 → 拒绝执行（防止覆盖站点数据）
 *  · 只允许主管理员调用（见 api/admin.php 的 require_admin）
 */
declare(strict_types=1);

define('BACKUP_DB_MAX', 2);              // 目标库最多两个（配置里多填的忽略）
define('BACKUP_DB_COPY_BATCH', 200);     // 单条 INSERT 最多拼多少行

/** 原始配置段（可能是空/非数组） */
function backup_db_conf(): array
{
    $c = cfg('backup_db', array());
    return is_array($c) ? $c : array();
}

/** 要备份的源库：只认 db / db_admin，去重，最多两个 */
function backup_db_sources(): array
{
    $c = backup_db_conf();
    $raw = isset($c['sources']) && is_array($c['sources']) ? $c['sources'] : array('db');
    $out = array();
    foreach ($raw as $s) {
        $s = (string)$s;
        if ($s !== 'db' && $s !== 'db_admin') { continue; }
        if (!in_array($s, $out, true)) { $out[] = $s; }
    }
    return array_slice($out, 0, BACKUP_DB_MAX);
}

/** 源库的中文名（面板展示用） */
function backup_db_source_label(string $s): string
{
    return $s === 'db_admin' ? '管理员凭证库' : '主库';
}

/**
 * 读取并规范化目标库配置。
 * 返回每项：label / type / where（不含密码的展示串）/ config（连接参数）。
 */
function backup_db_targets(): array
{
    $c = backup_db_conf();
    $raw = isset($c['targets']) && is_array($c['targets']) ? $c['targets'] : array();
    $out = array();
    foreach ($raw as $t) {
        if (!is_array($t)) { continue; }
        if (array_key_exists('enabled', $t) && !$t['enabled']) { continue; }
        $type = strtolower(trim((string)(isset($t['type']) ? $t['type'] : '')));
        if ($type !== 'mysql' && $type !== 'sqlite') { continue; }
        $label = trim((string)(isset($t['label']) ? $t['label'] : ''));
        if ($label === '') { $label = '目标 ' . (count($out) + 1); }

        if ($type === 'mysql') {
            $host = trim((string)(isset($t['host']) ? $t['host'] : ''));
            $db   = trim((string)(isset($t['db']) ? $t['db'] : ''));
            $user = trim((string)(isset($t['user']) ? $t['user'] : ''));
            if ($host === '' || $db === '' || $user === '') { continue; }
            $conf = array(
                'host'    => $host,
                'port'    => isset($t['port']) ? (int)$t['port'] : 3306,
                'db'      => $db,
                'user'    => $user,
                'pass'    => (string)(isset($t['pass']) ? $t['pass'] : ''),
                'charset' => trim((string)(isset($t['charset']) ? $t['charset'] : 'utf8mb4')) ?: 'utf8mb4',
            );
            $where = $conf['host'] . ':' . $conf['port'] . '/' . $conf['db'];
        } else {
            $path = trim((string)(isset($t['path']) ? $t['path'] : ''));
            if ($path === '') { continue; }
            $conf = array('path' => $path);
            $where = $path;
        }
        $out[] = array('label' => $label, 'type' => $type, 'where' => $where, 'config' => $conf);
        if (count($out) >= BACKUP_DB_MAX) { break; }
    }
    return $out;
}

/** 面板展示用：目标清单（绝不带密码）+ 源库清单 */
function backup_db_status(): array
{
    $targets = array();
    foreach (backup_db_targets() as $t) {
        $targets[] = array('label' => $t['label'], 'type' => $t['type'], 'where' => $t['where']);
    }
    $src = backup_db_sources();
    $labels = array();
    foreach ($src as $s) { $labels[] = backup_db_source_label($s); }
    return array(
        'enabled' => !empty($targets),
        'sources' => $src,
        'sources_text' => implode(' + ', $labels),
        'targets' => $targets,
    );
}

/** SQLite 路径：相对路径按站点根目录解析；目录不存在则尝试创建 */
function backup_db_sqlite_path(string $path): string
{
    $path = trim($path);
    if ($path === '') { throw new RuntimeException('SQLite 目标缺少 path'); }
    $isAbs = ($path[0] === '/' || $path[0] === '\\' || preg_match('#^[A-Za-z]:[\\\\/]#', $path));
    if (!$isAbs) { $path = APP_ROOT . '/' . ltrim(str_replace('\\', '/', $path), './'); }
    if (is_dir($path)) { throw new RuntimeException('SQLite 目标是目录，不是文件：' . $path); }
    $dir = dirname($path);
    if (!is_dir($dir)) { @mkdir($dir, 0775, true); }
    if (!is_dir($dir) || !is_writable($dir)) { throw new RuntimeException('SQLite 目标目录不存在或不可写：' . $dir); }
    if (is_file($path) && !is_writable($path)) { throw new RuntimeException('SQLite 目标文件不可写：' . $path); }
    return $path;
}

/** 打开目标库连接 */
function backup_db_open_target(array $t): PDO
{
    if ($t['type'] === 'mysql') {
        $c = $t['config'];
        $dsn = 'mysql:host=' . $c['host'] . ';port=' . (int)$c['port'] . ';dbname=' . $c['db'] . ';charset=' . $c['charset'];
        $pdo = new PDO($dsn, $c['user'], $c['pass'], array(
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
            PDO::ATTR_TIMEOUT            => 10,
        ));
        $pdo->exec('SET NAMES ' . $c['charset']);
        return $pdo;
    }

    if (!extension_loaded('pdo_sqlite')) {
        throw new RuntimeException('服务器未启用 SQLite 扩展（pdo_sqlite）');
    }
    $path = backup_db_sqlite_path((string)$t['config']['path']);
    $pdo = new PDO('sqlite:' . $path, null, null, array(
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ));
    $pdo->exec('PRAGMA busy_timeout = 5000');
    return $pdo;
}

/** 目标 MySQL 库不得与任何源库指向同一个库 */
function backup_db_guard(array $t, array $sources)
{
    if ($t['type'] !== 'mysql') { return; }
    $norm = function (string $host): string {
        $h = strtolower(trim($host));
        return ($h === 'localhost' || $h === '::1') ? '127.0.0.1' : $h;
    };
    $c = $t['config'];
    foreach ($sources as $sk) {
        $sc = isset($GLOBALS['APP_CONFIG'][$sk]) && is_array($GLOBALS['APP_CONFIG'][$sk]) ? $GLOBALS['APP_CONFIG'][$sk] : null;
        if (!$sc) { continue; }
        $a = $norm((string)$c['host']) . '|' . (int)$c['port'] . '|' . strtolower((string)$c['db']);
        $b = $norm((string)(isset($sc['host']) ? $sc['host'] : '')) . '|' . (int)(isset($sc['port']) ? $sc['port'] : 3306)
           . '|' . strtolower((string)(isset($sc['name']) ? $sc['name'] : ''));
        if ($a === $b) {
            throw new RuntimeException('目标库与源库（' . backup_db_source_label($sk) . '）是同一个库，已拒绝');
        }
    }
}

/** 源库的表清单（仅 BASE TABLE，排除视图） */
function backup_db_tables(PDO $src): array
{
    $out = array();
    foreach ($src->query("SHOW FULL TABLES WHERE Table_type='BASE TABLE'")->fetchAll(PDO::FETCH_NUM) as $r) {
        $out[] = (string)$r[0];
    }
    return $out;
}

/** MySQL 标识符加反引号（保留库内允许的反引号字符） */
function backup_db_q(string $name): string
{
    return '`' . str_replace('`', '``', $name) . '`';
}

/**
 * 把一张表从源库复制到 MySQL 目标库。
 * 用 SHOW CREATE TABLE 原样重建结构（已是 MySQL 语法），再按批 INSERT。
 */
function backup_db_to_mysql(PDO $src, PDO $dst, string $table): int
{
    $q = backup_db_q($table);
    $create = $src->query('SHOW CREATE TABLE ' . $q)->fetch(PDO::FETCH_NUM);
    if (!is_array($create) || empty($create[1])) {
        throw new RuntimeException('读取表结构失败：' . $table);
    }
    $ddl = preg_replace('/\s+AUTO_INCREMENT=\d+/', '', (string)$create[1]);
    $dst->exec('DROP TABLE IF EXISTS ' . $q);
    $dst->exec($ddl);

    $cols = null; $rows = 0;
    $dst->beginTransaction();
    try {
        for ($off = 0; ; $off += BACKUP_CHUNK) {
            $chunk = $src->query('SELECT * FROM ' . $q . ' LIMIT ' . BACKUP_CHUNK . ' OFFSET ' . $off)
                         ->fetchAll(PDO::FETCH_ASSOC);
            if (empty($chunk)) { break; }
            if ($cols === null) {
                $cols = array_keys($chunk[0]);
            }
            $colSql = '(' . implode(',', array_map('backup_db_q', $cols)) . ')';
            $n  = max(1, count($cols));
            $per = max(1, min(BACKUP_DB_COPY_BATCH, (int)floor(50000 / $n)));
            $one = '(' . implode(',', array_fill(0, $n, '?')) . ')';
            foreach (array_chunk($chunk, $per) as $part) {
                $sql = 'INSERT INTO ' . $q . ' ' . $colSql . ' VALUES '
                     . implode(',', array_fill(0, count($part), $one));
                $params = array();
                foreach ($part as $row) {
                    foreach ($cols as $c) { $params[] = $row[$c]; }
                }
                $st = $dst->prepare($sql);
                $st->execute($params);
            }
            $rows += count($chunk);
            if (count($chunk) < BACKUP_CHUNK) { break; }
        }
        $dst->commit();
    } catch (Throwable $e) {
        if ($dst->inTransaction()) { $dst->rollBack(); }
        throw $e;
    }
    return $rows;
}

/** MySQL 列类型 → SQLite 类型亲和性 */
function backup_db_sqlite_type(string $mysqlType): string
{
    $t = strtolower(trim($mysqlType));
    $base = preg_replace('/[\s(].*$/', '', $t);
    if (in_array($base, array('tinyint', 'smallint', 'mediumint', 'int', 'integer', 'bigint', 'year', 'bit', 'boolean'), true)) {
        return 'INTEGER';
    }
    if (in_array($base, array('decimal', 'numeric'), true)) { return 'NUMERIC'; }
    if (in_array($base, array('float', 'double', 'real'), true)) { return 'REAL'; }
    if (in_array($base, array('blob', 'tinyblob', 'mediumblob', 'longblob', 'binary', 'varbinary'), true)) {
        return 'BLOB';
    }
    return 'TEXT';
}

/** 由 SHOW COLUMNS 的结果生成 SQLite 建表语句 */
function backup_db_sqlite_ddl(string $table, array $cols): string
{
    $defs = array(); $pk = array();
    foreach ($cols as $c) {
        $name = (string)$c['Field'];
        $qn = '"' . str_replace('"', '""', $name) . '"';
        $defs[] = $qn . ' ' . backup_db_sqlite_type((string)$c['Type']);
        if (isset($c['Key']) && $c['Key'] === 'PRI') { $pk[] = $qn; }
    }
    if (!empty($pk)) { $defs[] = 'PRIMARY KEY (' . implode(',', $pk) . ')'; }
    return 'CREATE TABLE "' . str_replace('"', '""', $table) . '" (' . implode(', ', $defs) . ')';
}

/** 把一张表从源库复制到 SQLite 目标库（先按列信息建表，再分批 INSERT） */
function backup_db_to_sqlite(PDO $src, PDO $dst, string $table): int
{
    $q = backup_db_q($table);
    $cols = $src->query('SHOW COLUMNS FROM ' . $q)->fetchAll(PDO::FETCH_ASSOC);
    if (empty($cols)) { throw new RuntimeException('读取表结构失败：' . $table); }
    $fields = array();
    foreach ($cols as $c) { $fields[] = (string)$c['Field']; }
    $tbl = '"' . str_replace('"', '""', $table) . '"';
    $dst->exec('DROP TABLE IF EXISTS ' . $tbl);
    $dst->exec(backup_db_sqlite_ddl($table, $cols));

    $colSql = implode(',', array_map(function ($f) { return '"' . str_replace('"', '""', $f) . '"'; }, $fields));
    $n = max(1, count($fields));
    /* SQLite 旧版参数上限 999：按列数压批大小 */
    $per = max(1, min(BACKUP_DB_COPY_BATCH, (int)floor(900 / $n)));
    $one = '(' . implode(',', array_fill(0, $n, '?')) . ')';
    $rows = 0;

    $dst->beginTransaction();
    try {
        for ($off = 0; ; $off += BACKUP_CHUNK) {
            $chunk = $src->query('SELECT * FROM ' . $q . ' LIMIT ' . BACKUP_CHUNK . ' OFFSET ' . $off)
                         ->fetchAll(PDO::FETCH_ASSOC);
            if (empty($chunk)) { break; }
            foreach (array_chunk($chunk, $per) as $part) {
                $sql = 'INSERT INTO ' . $tbl . ' (' . $colSql . ') VALUES '
                     . implode(',', array_fill(0, count($part), $one));
                $params = array();
                foreach ($part as $row) {
                    foreach ($fields as $f) {
                        $v = $row[$f];
                        if (is_resource($v)) { $v = stream_get_contents($v); }
                        $params[] = $v;
                    }
                }
                $st = $dst->prepare($sql);
                $st->execute($params);
            }
            $rows += count($chunk);
            if (count($chunk) < BACKUP_CHUNK) { break; }
        }
        $dst->commit();
    } catch (Throwable $e) {
        if ($dst->inTransaction()) { $dst->rollBack(); }
        throw $e;
    }
    return $rows;
}

/**
 * 执行一次「备份到数据库」：逐个目标写入，单个目标失败不影响其他目标。
 * 返回：array('sources'=>..., 'seconds'=>..., 'targets'=>[{label,type,where,ok,tables,rows,seconds,error}])
 */
function backup_db_run(): array
{
    $targets = backup_db_targets();
    if (empty($targets)) {
        throw new RuntimeException('未在配置文件填写备份目标数据库（backup_db.targets）');
    }
    $sources = backup_db_sources();
    if (empty($sources)) {
        throw new RuntimeException('未在配置文件填写要备份的源库（backup_db.sources）');
    }

    $lock = @fopen(APP_ROOT . '/storage/.backup_db.lock', 'c');
    if ($lock === false || !flock($lock, LOCK_EX | LOCK_NB)) {
        throw new RuntimeException('已有一个数据库备份任务在进行，请稍候再试');
    }

    $t0 = microtime(true);
    $srcPdo = array();
    $snapped = array();
    $results = array();

    try {
        /* 一致性快照：与 backup_run 同做法，不支持则照常导出 */
        foreach ($sources as $sk) {
            $srcPdo[$sk] = ($sk === 'db_admin') ? db_admin() : db();
            try {
                $srcPdo[$sk]->exec('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ');
                $srcPdo[$sk]->exec('START TRANSACTION WITH CONSISTENT SNAPSHOT');
                $snapped[$sk] = true;
            } catch (Throwable $e) {
                $snapped[$sk] = false;
            }
        }

        foreach ($targets as $t) {
            $r = array(
                'label' => $t['label'], 'type' => $t['type'], 'where' => $t['where'],
                'ok' => true, 'tables' => 0, 'rows' => 0, 'seconds' => 0, 'error' => '',
            );
            $tt0 = microtime(true);
            try {
                backup_db_guard($t, $sources);
                $dst = backup_db_open_target($t);
                if ($t['type'] === 'mysql') { $dst->exec('SET FOREIGN_KEY_CHECKS=0'); }
                foreach ($sources as $sk) {
                    foreach (backup_db_tables($srcPdo[$sk]) as $table) {
                        $rows = ($t['type'] === 'mysql')
                            ? backup_db_to_mysql($srcPdo[$sk], $dst, $table)
                            : backup_db_to_sqlite($srcPdo[$sk], $dst, $table);
                        $r['tables']++;
                        $r['rows'] += $rows;
                    }
                }
                if ($t['type'] === 'mysql') {
                    try { $dst->exec('SET FOREIGN_KEY_CHECKS=1'); } catch (Throwable $e) {}
                }
            } catch (Throwable $e) {
                $r['ok'] = false;
                $r['error'] = $e->getMessage();
            }
            $r['seconds'] = round(microtime(true) - $tt0, 2);
            $results[] = $r;
        }
    } finally {
        foreach ($snapped as $sk => $on) {
            if ($on) { try { $srcPdo[$sk]->exec('ROLLBACK'); } catch (Throwable $e) {} }
        }
        flock($lock, LOCK_UN);
        @fclose($lock);
    }

    $allOk = true;
    foreach ($results as $r) { if (!$r['ok']) { $allOk = false; break; } }
    app_log('backup_db ' . ($allOk ? 'ok' : 'partial') . ': '
        . implode('; ', array_map(function ($r) {
            return $r['label'] . ' ' . ($r['ok'] ? ($r['tables'] . ' tables/' . $r['rows'] . ' rows') : ('fail: ' . $r['error']));
        }, $results)));

    return array(
        'sources' => $sources,
        'seconds' => round(microtime(true) - $t0, 2),
        'targets' => $results,
    );
}
