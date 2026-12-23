<?php
/**
 * 数据库封装（PDO）
 * ------------------------------------------------------------
 * db()     主库（业务）
 * db_admin() 管理员凭证库（物理分离的另一个数据库）
 * 全部查询走预处理，杜绝拼接注入。
 */
declare(strict_types=1);

function db_conn(string $key): PDO
{
    if (isset($GLOBALS[$key]) && $GLOBALS[$key] instanceof PDO) { return $GLOBALS[$key]; }
    $isAdmin = ($key === '__pdo_admin');
    $c = $GLOBALS['APP_CONFIG'][$isAdmin ? 'db_admin' : 'db'];
    $dsn = 'mysql:host=' . $c['host'] . ';port=' . (int)$c['port'] . ';dbname=' . $c['name'] . ';charset=' . $c['charset'];
    $opts = array(
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
        PDO::ATTR_TIMEOUT            => 10,
    );
    /* 云数据库（如 TiDB Cloud Public Endpoint）强制 TLS（官方 CA 为 Let's Encrypt ISRG Root X1）。
       config 设 ssl=true 启用；ssl_ca 指定 CA 路径（默认用内置 config/isrgrootx1.pem），
       ssl_verify 默认 true 校验证书链。 */
    if (!empty($c['ssl'])) {
        $ca = trim((string)($c['ssl_ca'] ?? ''));
        if ($ca !== '' && $ca[0] !== '/') {
            $ca = rtrim(APP_ROOT, '/') . '/' . $ca;
        }
        if ($ca === '' || !is_file($ca)) {
            $bundled = rtrim(APP_ROOT, '/') . '/config/isrgrootx1.pem';
            $sysCa = (string)ini_get('openssl.cafile');
            if (is_file($bundled)) { $ca = $bundled; }
            elseif ($sysCa !== '' && is_file($sysCa)) { $ca = $sysCa; }
            elseif (is_file('/etc/ssl/certs/ca-certificates.crt')) { $ca = '/etc/ssl/certs/ca-certificates.crt'; }
            elseif (is_file('/etc/pki/tls/certs/ca-bundle.crt')) { $ca = '/etc/pki/tls/certs/ca-bundle.crt'; }
        }
        $opts[PDO::MYSQL_ATTR_SSL_VERIFY_SERVER_CERT] = !array_key_exists('ssl_verify', $c) || $c['ssl_verify'] !== false;
        if ($ca !== '' && is_file($ca)) {
            $opts[PDO::MYSQL_ATTR_SSL_CA] = $ca;
        }
    }
    $pdo = new PDO($dsn, $c['user'], $c['pass'], $opts);
    /* 长请求（AI 生成、图片审核）可能几十秒不碰数据库；把会话超时放宽，
       减少中途被服务端断开的概率。无权限时忽略即可，读写层还有重连兜底。 */
    try { $pdo->exec('SET SESSION wait_timeout = 600'); } catch (Throwable $e) {}
    $GLOBALS[$key] = $pdo;
    return $pdo;
}

function db(): PDO { return db_conn('__pdo_main'); }

function db_admin(): PDO { return db_conn('__pdo_admin'); }

/** 丢弃缓存的连接（重连前调用） */
function db_reset(bool $admin = false)
{
    unset($GLOBALS[$admin ? '__pdo_admin' : '__pdo_main']);
}

/** 是否属于「连接已断」类错误：MySQL 2006 / 2013 / 2055 或对应文案 */
function db_is_gone(Throwable $e): bool
{
    if (!$e instanceof PDOException) { return false; }
    $code = isset($e->errorInfo[1]) ? (int)$e->errorInfo[1] : 0;
    if ($code === 2006 || $code === 2013 || $code === 2055) { return true; }
    return (bool)preg_match('/gone away|Lost connection|server has gone|Broken pipe/i', $e->getMessage());
}

/**
 * 执行一次数据库动作；命中「连接已断」就丢弃连接、重连并重试一次。
 * 长时间请求（如 AI 流式回答）期间连接可能被服务端按 wait_timeout 掐断，
 * 这里兜住，避免把 2006 一类原文抛给用户。
 */
function db_retry(callable $fn, bool $admin = false)
{
    try {
        return $fn();
    } catch (Throwable $e) {
        if (!db_is_gone($e)) { throw $e; }
        db_reset($admin);
        if (function_exists('app_log')) {
            app_log('DB reconnect (' . ($admin ? 'admin' : 'main') . ') after: ' . $e->getMessage());
        }
        return $fn();
    }
}

/** 取一行 */
/** 执行预处理并回填参数：普通语句原样 execute；仅当 LIMIT/OFFSET 含 ? 时按整数绑定（TiDB 强制 LIMIT 参数为整型） */
function db_exec_params(PDOStatement $st, string $sql, array $args)
{
    if (strpos($sql, '?') === false || !preg_match('/\b(?:LIMIT|OFFSET)\s+\?/i', $sql)) {
        $st->execute($args);
        return;
    }
    $len = strlen($sql); $qPos = array(); $inQ = '';
    for ($i = 0; $i < $len; $i++) {
        $ch = $sql[$i];
        if ($inQ !== '') {
            if ($ch === '\\') { $i++; continue; }
            if ($ch === $inQ) { $inQ = ''; }
            continue;
        }
        if ($ch === "'" || $ch === '"' || $ch === '`') { $inQ = $ch; continue; }
        if ($ch === '?') { $qPos[] = $i; }
    }
    $intPos = array();
    foreach ($qPos as $k => $off) {
        $before = substr($sql, max(0, $off - 20), min(20, $off));
        if (preg_match('/(?:LIMIT|OFFSET)\s*$/i', $before) || preg_match('/\bLIMIT\s+\?\s*,\s*$/i', $before)) {
            $intPos[$k + 1] = true;
        }
    }
    $args = array_values($args);
    foreach ($args as $i => $v) {
        $pos = $i + 1;
        if (isset($intPos[$pos])) { $st->bindValue($pos, (int)$v, PDO::PARAM_INT); }
        elseif ($v === null) { $st->bindValue($pos, null, PDO::PARAM_NULL); }
        elseif (is_int($v)) { $st->bindValue($pos, $v, PDO::PARAM_INT); }
        else { $st->bindValue($pos, (string)$v, PDO::PARAM_STR); }
    }
    $st->execute();
}

function db_one(string $sql, array $args = array())
{
    return db_retry(function () use ($sql, $args) {
        $mt = function_exists('mon_srv_db'); $t0 = $mt ? microtime(true) : 0.0;
        $st = db()->prepare($sql);
        db_exec_params($st, $sql, $args);
        $row = $st->fetch();
        if ($mt) { mon_srv_db($sql, (microtime(true) - $t0) * 1000); }
        return $row === false ? null : $row;
    });
}

/** 取多行 */
function db_all(string $sql, array $args = array()): array
{
    return db_retry(function () use ($sql, $args) {
        $mt = function_exists('mon_srv_db'); $t0 = $mt ? microtime(true) : 0.0;
        $st = db()->prepare($sql);
        db_exec_params($st, $sql, $args);
        $rows = $st->fetchAll();
        if ($mt) { mon_srv_db($sql, (microtime(true) - $t0) * 1000); }
        return $rows;
    });
}

/** 执行写操作，返回影响行数 */
function db_exec(string $sql, array $args = array()): int
{
    return (int)db_retry(function () use ($sql, $args) {
        $mt = function_exists('mon_srv_db'); $t0 = $mt ? microtime(true) : 0.0;
        $st = db()->prepare($sql);
        db_exec_params($st, $sql, $args);
        $n = $st->rowCount();
        if ($mt) { mon_srv_db($sql, (microtime(true) - $t0) * 1000); }
        return $n;
    });
}

/** 插入并返回自增 ID */
function db_insert(string $sql, array $args = array()): int
{
    return (int)db_retry(function () use ($sql, $args) {
        $mt = function_exists('mon_srv_db'); $t0 = $mt ? microtime(true) : 0.0;
        $st = db()->prepare($sql);
        db_exec_params($st, $sql, $args);
        $id = (int)db()->lastInsertId();
        if ($mt) { mon_srv_db($sql, (microtime(true) - $t0) * 1000); }
        return $id;
    });
}

/** 单值查询 */
function db_val(string $sql, array $args = array())
{
    return db_retry(function () use ($sql, $args) {
        $mt = function_exists('mon_srv_db'); $t0 = $mt ? microtime(true) : 0.0;
        $st = db()->prepare($sql);
        db_exec_params($st, $sql, $args);
        $v = $st->fetchColumn();
        if ($mt) { mon_srv_db($sql, (microtime(true) - $t0) * 1000); }
        return $v === false ? null : $v;
    });
}

/** 管理员库：取一行 */
function db_admin_one(string $sql, array $args = array())
{
    return db_retry(function () use ($sql, $args) {
        $st = db_admin()->prepare($sql);
        db_exec_params($st, $sql, $args);
        $row = $st->fetch();
        return $row === false ? null : $row;
    }, true);
}

/** 当日/当月统计自增（stats_daily） */
function db_admin_val(string $sql, array $args = array())
{
    return db_retry(function () use ($sql, $args) {
        $st = db_admin()->prepare($sql);
        db_exec_params($st, $sql, $args);
        $row = $st->fetch();
        return $row === false ? null : reset($row);
    }, true);
}

function db_admin_exec(string $sql, array $args = array()): int
{
    return (int)db_retry(function () use ($sql, $args) {
        $st = db_admin()->prepare($sql);
        db_exec_params($st, $sql, $args);
        return $st->rowCount();
    }, true);
}

function db_admin_all(string $sql, array $args = array()): array
{
    return db_retry(function () use ($sql, $args) {
        $st = db_admin()->prepare($sql);
        db_exec_params($st, $sql, $args);
        return $st->fetchAll();
    }, true);
}

/**
 * 表的全部列名（同一请求内按连接+表缓存；$refresh=true 强制重取）。
 * 不用 `SHOW COLUMNS ... LIKE ?`：连接开启了原生预处理，
 * 而 SHOW 语句不接受占位符，会直接报语法错误。
 */
function db_col_names(PDO $pdo, string $table, bool $refresh = false): array
{
    static $cache = array();
    $t = str_replace('`', '', $table);
    $key = spl_object_hash($pdo) . '|' . $t;
    if ($refresh) { unset($cache[$key]); }
    if (isset($cache[$key])) { return $cache[$key]; }

    $set = array();
    try {
        foreach ($pdo->query('SHOW COLUMNS FROM `' . $t . '`')->fetchAll(PDO::FETCH_NUM) as $r) {
            $set[(string)$r[0]] = true;
        }
    } catch (Throwable $e) { /* 表不存在等 → 空集 */ }
    return $cache[$key] = $set;
}

/** 索引是否存在（主库） */
function db_index_exists(string $table, string $index): bool
{
    try {
        foreach (db()->query('SHOW INDEX FROM `' . str_replace('`', '', $table) . '`')->fetchAll() as $r) {
            if ((string)$r['Key_name'] === $index) { return true; }
        }
    } catch (Throwable $e) { /* 表不存在等 */ }
    return false;
}

/** 列是否存在（主库） */
function db_col_exists(string $table, string $col): bool
{
    try { $set = db_col_names(db(), $table); return isset($set[$col]); }
    catch (Throwable $e) { return false; }
}

/** 列是否存在（管理员库） */
function db_admin_col_exists(string $table, string $col): bool
{
    try { $set = db_col_names(db_admin(), $table); return isset($set[$col]); }
    catch (Throwable $e) { return false; }
}

function stats_bump(string $field, int $delta = 1)
{
    $allow = array('signups','logins','votes','work_updates','ai_calls','ai_tokens','comment_count','message_count','feedback_count');
    if (!in_array($field, $allow, true)) { return; }
    $day = gmdate('Y-m-d');
    $sql = 'INSERT INTO stats_daily (day, `' . $field . '`) VALUES (?, ?)
            ON DUPLICATE KEY UPDATE `' . $field . '` = `' . $field . '` + VALUES(`' . $field . '`)';
    try { db_exec($sql, array($day, $delta)); }
    catch (Throwable $e) { app_log('stats_bump failed (' . $field . '): ' . $e->getMessage()); }
}
