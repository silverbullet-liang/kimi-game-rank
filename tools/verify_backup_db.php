<?php
/**
 * 「备份到数据库」自检：配置解析、安全护栏、SQLite 类型/建表映射。
 * 运行：php tools/verify_backup_db.php
 * 离线运行，不连数据库、不访问网络。
 */
declare(strict_types=1);

define('APP_ROOT', dirname(__DIR__));
define('BACKUP_CHUNK', 500);

$GLOBALS['APP_CONFIG'] = array();
$CFG_CALLS = 0;
function cfg(string $path, $default = null) {
    $node = $GLOBALS['APP_CONFIG'];
    foreach (explode('.', $path) as $seg) {
        if (!is_array($node) || !array_key_exists($seg, $node)) { return $default; }
        $node = $node[$seg];
    }
    return $node;
}

require __DIR__ . '/../app/backup_db.php';

$pass = 0; $fail = 0;
function ck(string $name, $got, $want) {
    global $pass, $fail;
    $ok = ($got === $want);
    $ok ? $pass++ : $fail++;
    printf("%s %s\n", $ok ? '  ok  ' : '  FAIL', $name);
    if (!$ok) { printf("       期望 %s，实际 %s\n", var_export($want, true), var_export($got, true)); }
}

/* 1) 源库选择：只认 db / db_admin，去重，缺省为 db */
$GLOBALS['APP_CONFIG'] = array();
ck('无配置 → 源库默认 db', backup_db_sources(), array('db'));
ck('无配置 → 目标为空', backup_db_targets(), array());
ck('无配置 → 状态未启用', backup_db_status()['enabled'], false);

$GLOBALS['APP_CONFIG'] = array('backup_db' => array(
    'sources' => array('db', 'bogus', 'db_admin', 'db'),
));
ck('非法源被过滤 + 去重', backup_db_sources(), array('db', 'db_admin'));
ck('两个源的中文名', backup_db_status()['sources_text'], '主库 + 管理员凭证库');

/* 2) 目标库规范化：保留 1～2 个目标，缺字段/关闭的跳过，最多两个 */
$GLOBALS['APP_CONFIG'] = array('backup_db' => array(
    'targets' => array(
        array('label' => 'M', 'type' => 'mysql', 'host' => 'h', 'port' => 3306, 'db' => 'b', 'user' => 'u', 'pass' => 'secret'),
        array('type' => 'mysql', 'host' => '', 'db' => 'b', 'user' => 'u'),          // 缺 host → 跳过
        array('type' => 'sqlite', 'path' => '/tmp/x.sqlite', 'enabled' => false),   // 关闭 → 跳过
        array('label' => 'S', 'type' => 'sqlite', 'path' => 'storage/bk.sqlite'),
        array('label' => 'S2', 'type' => 'sqlite', 'path' => '/tmp/y.sqlite'),      // 第 3 个 → 截断
    ),
));
$tg = backup_db_targets();
ck('目标数不超过 2', count($tg), 2);
ck('第 1 个是 MySQL', $tg[0]['type'], 'mysql');
ck('第 2 个是 SQLite', $tg[1]['type'], 'sqlite');
ck('where 不含密码', strpos($tg[0]['where'], 'secret'), false);
ck('展示状态不含密码字段', isset(backup_db_status()['targets'][0]['pass']), false);
ck('默认 label 按序号生成', $tg[0]['label'], 'M');
ck('类型非法被跳过', count(array_filter(backup_db_targets(), function ($t) { return $t['type'] !== 'mysql' && $t['type'] !== 'sqlite'; })), 0);

/* 3) SQLite 类型映射 */
ck('int → INTEGER', backup_db_sqlite_type('int(11)'), 'INTEGER');
ck('bigint unsigned → INTEGER', backup_db_sqlite_type('bigint(20) unsigned'), 'INTEGER');
ck('decimal → NUMERIC', backup_db_sqlite_type('decimal(10,2)'), 'NUMERIC');
ck('double → REAL', backup_db_sqlite_type('double'), 'REAL');
ck('varchar → TEXT', backup_db_sqlite_type('varchar(255)'), 'TEXT');
ck('datetime → TEXT', backup_db_sqlite_type('datetime'), 'TEXT');
ck('blob → BLOB', backup_db_sqlite_type('longblob'), 'BLOB');

/* 4) SQLite 建表语句：主键 + 标识符转义 */
$cols = array(
    array('Field' => 'id', 'Type' => 'int(11)', 'Null' => 'NO', 'Key' => 'PRI', 'Default' => null, 'Extra' => 'auto_increment'),
    array('Field' => 'name', 'Type' => 'varchar(64)', 'Null' => 'NO', 'Key' => '', 'Default' => '', 'Extra' => ''),
    array('Field' => 'score', 'Type' => 'decimal(8,2)', 'Null' => 'YES', 'Key' => '', 'Default' => null, 'Extra' => ''),
);
$ddl = backup_db_sqlite_ddl('works', $cols);
ck('DDL 含列与类型', strpos($ddl, '"id" INTEGER') !== false && strpos($ddl, '"name" TEXT') !== false && strpos($ddl, '"score" NUMERIC') !== false, true);
ck('DDL 含主键', strpos($ddl, 'PRIMARY KEY ("id")') !== false, true);
ck('表名双引号包裹', strpos($ddl, 'CREATE TABLE "works"') === 0, true);

/* 5) 安全护栏：目标 MySQL 库与源库同库 → 抛错；不同库 → 放行 */
$GLOBALS['APP_CONFIG'] = array(
    'db' => array('host' => '127.0.0.1', 'port' => 3306, 'name' => 'kimi_rank'),
    'db_admin' => array('host' => '127.0.0.1', 'port' => 3306, 'name' => 'kimi_admin'),
);
$tSame = array('type' => 'mysql', 'config' => array('host' => '127.0.0.1', 'port' => 3306, 'db' => 'kimi_rank'));
$tDiff = array('type' => 'mysql', 'config' => array('host' => '127.0.0.1', 'port' => 3306, 'db' => 'kimi_backup'));
$tAlias = array('type' => 'mysql', 'config' => array('host' => 'localhost', 'port' => 3306, 'db' => 'kimi_rank'));
$blocked = function ($t) {
    try { backup_db_guard($t, array('db', 'db_admin')); return false; }
    catch (Throwable $e) { return true; }
};
ck('同库目标被拒绝', $blocked($tSame), true);
ck('localhost 别名同库同样被拒绝', $blocked($tAlias), true);
ck('不同库目标放行', $blocked($tDiff), false);

/* 6) 空目标时运行直接报错（不碰数据库） */
$GLOBALS['APP_CONFIG'] = array('backup_db' => array('targets' => array()));
$threw = false;
try { backup_db_run(); } catch (Throwable $e) { $threw = (strpos($e->getMessage(), 'targets') !== false); }
ck('无目标时拒绝执行', $threw, true);

echo "\n通过 $pass 项 / 失败 $fail 项\n";
exit($fail ? 1 : 0);
