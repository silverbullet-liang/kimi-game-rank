<?php
/**
 * 临时节日主题自检（离线桩件，不连库）
 * 覆盖：权限、日期、JSON 校验、节日 key 合并、首屏加载、删除、额度隔离、迁移与白名单。
 * 跑法：php tools/verify_temp_festival.php
 */
declare(strict_types=1);

define('APP_ROOT', dirname(__DIR__));
class TFErr extends Exception {}
function fail(int $code, string $msg) { throw new TFErr($msg); }
function app_log($m) {}
function now_utc() { return gmdate('Y-m-d H:i:s'); }
function nfc_normalize($s) { return $s; }
function strip_invisible($s) { return trim(preg_replace('/[\x00-\x1F\x7F]/u', '', $s)); }
function table_exists($t) { return $t === 'temp_festivals'; }

$GLOBALS['TF_ROWS'] = array();
$GLOBALS['TF_SEQ'] = 0;
function db_all($sql, $args = array()) {
    $rows = array_values($GLOBALS['TF_ROWS']);
    if (strpos($sql, 'active_date') !== false && !empty($args)) {
        $rows = array_values(array_filter($rows, function ($r) use ($args) { return $r['active_date'] === $args[0]; }));
    }
    usort($rows, function ($a, $b) { return $b['id'] - $a['id']; });
    return $rows;
}
function db_one($sql, $args = array()) {
    $rows = array_values($GLOBALS['TF_ROWS']);
    if (strpos($sql, 'WHERE fkey') !== false) {
        foreach ($rows as $r) { if ($r['fkey'] === $args[0]) { return $r; } }
        return null;
    }
    foreach ($rows as $r) { if ($r['id'] === (int)$args[0]) { return $r; } }
    return null;
}
function db_val($sql, $args = array()) {
    if (stripos($sql, 'WHERE fkey') !== false) {
        foreach ($GLOBALS['TF_ROWS'] as $r) { if ($r['fkey'] === $args[0]) { return $r['id']; } }
        return null;
    }
    return count($GLOBALS['TF_ROWS']);
}
function db_exec($sql, $args = array()) {
    if (stripos($sql, 'DELETE') === 0) {
        $GLOBALS['TF_ROWS'] = array_values(array_filter($GLOBALS['TF_ROWS'], function ($r) use ($args) { return $r['id'] !== (int)$args[0]; }));
        return 1;
    }
    return 1;
}
function db_insert($sql, $args = array()) {
    $r = array('id' => ++$GLOBALS['TF_SEQ'], 'fkey' => $args[0], 'name' => $args[1],
               'active_date' => $args[2], 'body' => $args[3], 'dark' => $args[4],
               'created_by' => $args[5], 'created_at' => now_utc());
    $GLOBALS['TF_ROWS'][] = $r;
    return $r['id'];
}

require_once __DIR__ . '/../app/theme_json.php';
require_once __DIR__ . '/../app/theme.php';
require_once __DIR__ . '/../app/lunar.php';
require_once __DIR__ . '/../app/festival.php';
require_once __DIR__ . '/../app/temp_festival.php';

$okN = 0; $failN = 0;
function ck($cond, $label) {
    global $okN, $failN;
    if ($cond) { $okN++; echo '  ok   ' . $label . PHP_EOL; }
    else { $failN++; echo '  FAIL ' . $label . PHP_EOL; }
}

$json = json_encode(array(
    'schema' => 'theme/1', 'id' => 'tf-test', 'name' => array('zh' => '测试节日'),
    'colour' => array('accent' => '#C8102E'),
    'tokens' => array('light' => array('--accent' => '#C8102E'), 'dark' => array('--accent' => '#E8B33A')),
), JSON_UNESCAPED_UNICODE);
$day = gmdate('Y-m-d', time() + 8 * 3600);
$ymd = explode('-', $day);
$y = (int)$ymd[0]; $m = (int)$ymd[1]; $d = (int)$ymd[2];

$user = array('role' => 'user', 'uid' => 7);
$sub  = array('role' => 'subadmin', 'uid' => 8);
$admin = array('role' => 'admin', 'uid' => 0);

/* 1. 权限：普通用户与副管理员都进不来 */
foreach (array('user' => $user, 'subadmin' => $sub) as $who => $ident) {
    try { tf_add($ident, '测试节日', $day, $json); ck(false, $who . ' 不能添加'); }
    catch (TFErr $e) { ck(strpos($e->getMessage(), '管理员') !== false, $who . ' 被拒绝且提示管理员'); }
}

/* 2. 参数边界 */
$bad = 0;
try { tf_add($admin, '测试节日', '2020-01-01', $json); } catch (TFErr $e) { $bad++; }
ck($bad === 1, '过去的日期被拒');
$bad = 0;
try { tf_add($admin, '测试节日', '不是日期', $json); } catch (TFErr $e) { $bad++; }
ck($bad === 1, '非法日期格式被拒');
$bad = 0;
try { tf_add($admin, '测试节日', $day, '{"schema":"theme/1"}'); } catch (TFErr $e) { $bad++; }
ck($bad === 1, '不合规范的 JSON 被拒');
$bad = 0;
try { tf_add($admin, '测试节日', $day, json_encode(array('schema' => 'theme/1', 'id' => 'x', 'name' => 'x', 'colour' => array('accent' => '#123456')))); } catch (TFErr $e) { $bad++; }
ck($bad === 1, '没有任何可渲染内容的主题被拒');

/* 3. 正常添加并生效 */
$r = tf_add($admin, '我的节日', $day, $json);
ck(strpos($r['key'], 'tmp_') === 0 && strlen($r['key']) === 14, '生成 tmp_ 前缀 14 位 key');
ck($r['date'] === $day && $r['name'] === '我的节日', '名称与日期落库');
$keys = festival_keys_for_date($y, $m, $d);
ck(in_array($r['key'], $keys, true), '当天节日 key 合并（临时优先）');
ck($keys[0] === $r['key'], '临时主题排在最前，覆盖静态节日');
$t = theme_load($r['key']);
ck(is_array($t) && isset($t['tokens']['light']['--accent']), 'theme_load 从库还原主题 JSON');
$client = festival_client();
ck($client['now'] === $r['key'], 'festival_client.now 指向临时主题');
$found = false;
foreach ($client['today'] as $it) { if ($it['key'] === $r['key'] && $it['name'] === '我的节日') { $found = true; } }
ck($found, 'today 角标带站长起的名字');
$nx = explode('-', gmdate('Y-m-d', time() + 8 * 3600 + 86400));
$nextKeys = festival_keys_for_date((int)$nx[0], (int)$nx[1], (int)$nx[2]);
ck(!in_array($r['key'], $nextKeys, true), '次日自动失效');
$list = tf_list();
ck(count($list) === 1 && !empty($list[0]['today']), '列表显示今天生效');

/* 4. 删除 */
$del = tf_del((int)$r['id']);
ck($del['key'] === $r['key'], '按 id 删除');
ck(festival_key_for_date($y, $m, $d) !== $r['key'], '删除后当天不再生效');
$bad = 0;
try { tf_del(99999); } catch (TFErr $e) { $bad++; }
ck($bad === 1, '删除不存在的条目报错');

/* 5. 源码闸门 */
$api = file_get_contents(__DIR__ . '/../api/admin.php');
ck(strpos($api, "'temp_add'") !== false && strpos($api, "'temp_list'") !== false && strpos($api, "'temp_del'") !== false, '三个管理接口已注册');
preg_match('/\$SUB_ALLOWED = array\((.*?)\);/s', $api, $mm);
ck(isset($mm[1]) && strpos($mm[1], 'temp_') === false, '副管理员白名单不含 temp_*');
$mig = file_get_contents(__DIR__ . '/../app/migrate.php');
ck(strpos($mig, "define('SCHEMA_VERSION', 59)") !== false && strpos($mig, 'temp_festivals') !== false, '迁移 v59 建表');
$boot = file_get_contents(__DIR__ . '/../app/bootstrap.php');
ck(strpos($boot, "app/temp_festival.php") !== false, 'bootstrap 已加载临时主题模块');
$schema = file_get_contents(__DIR__ . '/../sql/schema.sql');
ck(strpos($schema, 'CREATE TABLE IF NOT EXISTS `temp_festivals`') !== false, 'schema.sql 同步建表');
$js = file_get_contents(__DIR__ . '/../assets/js/src/pages/theme.js');
ck(strpos($js, "state.role === 'admin'") !== false && strpos($js, "api('admin', 'temp_add'") !== false, '主题目录仅管理员可见且调用正确接口');
ck(strpos($js, "api('admin', 'temp_list'") !== false && strpos($js, "api('admin', 'temp_del'") !== false, '列表与删除接口接好');

echo PHP_EOL . '通过 ' . $okN . '，失败 ' . $failN . PHP_EOL;
exit($failN > 0 ? 1 : 0);
