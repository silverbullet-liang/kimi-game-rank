<?php
/**
 * UAPI 接入总自检（离线；不调用任何外部接口）
 * 跑法：php tools/verify_uapis.php
 *
 * 覆盖：客户端配置与 URL、Gravatar 哈希、积分记账、额度视图、
 *       IP 五源加权投票与平票优先级、文本审核分值、图片审核顺序与灰度仲裁、
 *       世界对话 OCR、我的页额度与鸣谢接线。
 */
declare(strict_types=1);

define('APP_ROOT', dirname(__DIR__));

/* ---- 最小桩件 ---- */
if (!function_exists('cfg'))       { function cfg($k, $d = null) { return $d; } }
if (!function_exists('app_log'))   { function app_log($m) { $GLOBALS['LOG'][] = $m; } }
if (!function_exists('now_utc'))   { function now_utc() { return gmdate('Y-m-d H:i:s'); } }
$GLOBALS['SETTINGS'] = array();
if (!function_exists('setting_get')) { function setting_get($k, $d = '') { return isset($GLOBALS['SETTINGS'][$k]) ? $GLOBALS['SETTINGS'][$k] : $d; } }
if (!function_exists('setting_set')) { function setting_set($k, $v) { $GLOBALS['SETTINGS'][$k] = (string)$v; return true; } }
if (!function_exists('cache_get'))  { function cache_get($k, $ttl = 0) { return null; } }
if (!function_exists('cache_set'))  { function cache_set($k, $v, $ttl = 0) { $GLOBALS['CACHE'][$k] = $v; return true; } }
if (!function_exists('db_all'))     { function db_all($s, $p = array()) { return array(); } }
if (!function_exists('db_one'))     { function db_one($s, $p = array()) { return null; } }
if (!function_exists('db_exec'))    { function db_exec($s, $p = array()) { return 0; } }
if (!function_exists('db_insert'))  { function db_insert($s, $p = array()) { return 0; } }
if (!function_exists('ip_hash'))    { function ip_hash($ip) { return hash('sha256', 'k|' . $ip); } }
if (!function_exists('mask_ip'))    { function mask_ip($ip) { return substr($ip, 0, 3) . '****' . substr($ip, -2); } }
if (!function_exists('location_parts')) { function location_parts($s) { return array('', '', ''); } }
if (!function_exists('table_exists')) { function table_exists($t) { return false; } }
if (!function_exists('column_exists')) { function column_exists($t, $c) { return false; } }

require dirname(__DIR__) . '/app/uapis.php';
require dirname(__DIR__) . '/app/ip_lookup.php';

$pass = 0; $fail = 0;
function ok(string $name, bool $cond) {
    global $pass, $fail;
    $cond ? $pass++ : $fail++;
    printf("%s %s\n", $cond ? 'OK  ' : 'FAIL', $name);
}

/* ---- 客户端 ---- */
ok('未配置 Key 时匿名可用（enabled 默认开）', uapis_enabled() === true);
$g = uapis_gravatar_url('Test@Example.com', 64);
ok('Gravatar 用 hash 不用明文邮箱', strpos($g, 'hash=') !== false && strpos($g, '@') === false);
ok('Gravatar 走 UAPI 接口', strpos($g, 'uapis.cn/api/v1/avatar/gravatar') !== false);
ok('Gravatar 尺寸夹取', strpos(uapis_gravatar_url('a@b.c', 9999), 's=512') !== false);

uapis_credit_spend(4, 'ocr');
uapis_credit_spend(2, 'search');
$month = gmdate('Ym');
ok('积分按月累计', (int)setting_get('uapis.spend.' . $month, '0') === 6);
ok('积分按功能分项', (int)setting_get('uapis.spend.' . $month . '.ocr', '0') === 1);
$q = uapis_quota_view();
ok('额度视图含 key_set/spent/month', isset($q['key_set'], $q['spent'], $q['month']) && $q['spent'] === 6);

/* ---- IP 五源投票 ---- */
$rows = array(
    'uapi'   => array('country' => '中国', 'province' => '江苏', 'city' => '南京', 'isp' => 'A'),
    'mir6'   => array('country' => '中国', 'province' => '江苏', 'city' => '南京', 'isp' => 'B'),
    'ipapi'  => array('country' => '中国', 'province' => '江苏', 'city' => '南京', 'isp' => 'C'),
    'ipinfo' => array('country' => '中国', 'province' => '广东', 'city' => '深圳', 'isp' => 'D'),
    'ipwho'  => array('country' => '中国', 'province' => '广东', 'city' => '深圳', 'isp' => 'E'),
);
$c = ip_consensus($rows);
ok('三源一致者胜出（南京）', $c['city'] === '南京');
ok('胜出组合得分 3+3+2=8', $c['consensus']['江苏|南京'] === 8);
ok('落败组合得分 1+1=2', $c['consensus']['广东|深圳'] === 2);

$tie = array(
    'uapi'  => array('country' => '中国', 'province' => '北京', 'city' => '北京', 'isp' => ''),
    'ipapi' => array('country' => '中国', 'province' => '上海', 'city' => '上海', 'isp' => ''),
);
$c2 = ip_consensus($tie);
ok('平票按来源优先级（UAPI 胜）', $c2['city'] === '北京');

$onlyCountry = array('ipinfo' => array('country' => '美国', 'province' => '', 'city' => '', 'isp' => ''));
ok('只有国家时按国家投票', isset(ip_consensus($onlyCountry)['consensus']['C|美国']));

/* ---- 源码接线 ---- */
$R = dirname(__DIR__) . '/';
$mod = (string)file_get_contents($R . 'app/moderation.php');
ok('文本审核：词库 60 分', strpos($mod, "'score' => 60") !== false);
ok('文本审核：正则 55 分', strpos($mod, "'score' => 55") !== false);
ok('文本审核：UAPI 敏感词 50 分', strpos($mod, "'reason' => 'uapi_sensitive', 'score' => 50") !== false);
ok('文本审核：已去掉翻译步骤', strpos($mod, 'mymemory') === false);
ok('文本审核：阈值 50', strpos($mod, '$score >= 50') !== false);
ok('文本审核：中间区间标注', strpos($mod, "'flag' = 'middle'") !== false || strpos($mod, "'flag' = 'middle';") !== false || strpos($mod, "= 'middle';") !== false);

$img = (string)file_get_contents($R . 'app/image_audit.php');
$main = strpos($img, 'function image_audit_check');
$body = $main !== false ? substr($img, $main) : '';
$p1 = strpos($body, 'ocr_space_ocr');
$p2 = strpos($body, 'image_audit_vision_ovh');
$p3 = strpos($body, 'uapis_ocr');
ok('图片 OCR 顺序：OCR.Space → OVH → UAPI', $p1 !== false && $p2 !== false && $p3 !== false && $p1 < $p2 && $p2 < $p3);
ok('图片审核：灰度阈值 4.5', strpos($img, '>= 4.5') !== false);
ok('图片审核：NSFW 仅在灰度仲裁', strpos($img, 'uapis_nsfw($path)') !== false && strpos($img, '如果') === false);
ok('图片审核：glm 不确定标记', strpos($img, "'certain' => false") !== false);

$lobby = (string)file_get_contents($R . 'app/lobby_ai.php');
ok('世界对话：图片不跳过，走 OCR', strpos($lobby, "$mt === 'image'") !== false && strpos($lobby, 'lobby_ai_ocr_media') !== false);
ok('世界对话：历史窗口 10 条', strpos($lobby, 'LIMIT 10') !== false);
ok('世界对话：自身回复进 assistant', strpos($lobby, "=> (\$mt === 'ai')") !== false);

$mine = (string)file_get_contents($R . 'assets/js/src/pages/mine.js');
ok('我的页：邮箱旁头像图', strpos($mine, 'id="emailIcon"') !== false);
ok('我的页：管理员 UAPI 额度卡片', strpos($mine, 'uapis_quota') !== false);
ok('我的页：不提供填 Key 入口', strpos($mine, 'uapi-') === false);

$admin = (string)file_get_contents($R . 'api/admin.php');
ok('后端有 uapis_quota 动作', strpos($admin, "case 'uapis_quota'") !== false);

$acc = (string)file_get_contents($R . 'api/account.php');
ok('邮箱状态返回 gravatar', strpos($acc, "'gravatar'") !== false);

/* ---- 配置与仓库安全 ---- */
$sample = (string)file_get_contents($R . 'config/api_keys.sample.php');
ok('示例配置不含真实 Key', strpos($sample, 'uapi-') === false);
$repo = (string)file_get_contents($R . 'tools/repo_check.py');
ok('泄露扫描覆盖 uapi- 前缀', strpos($repo, 'uapi-') !== false);

/* ---- security.txt 与安全整改 ---- */
$secFile = $R . 'security.php';
ok('security.txt 入口存在', is_file($secFile));
$sec = is_file($secFile) ? (string)file_get_contents($secFile) : '';
ok('security.txt 不含邮箱', $sec !== '' && strpos($sec, '@') === false);
ok('security.txt 指向站内反馈', strpos($sec, '/#/feedback') !== false);
ok('security.txt 指向 GitHub Issue', strpos($sec, 'github.com/silverbullet-liang/kimi-game-rank/issues') !== false);
$ht = (string)file_get_contents($R . '.htaccess');
ok('.well-known/security.txt 已重写', strpos($ht, 'security\\.txt$ security.php') !== false);

printf("\n通过 %d / 失败 %d\n", $pass, $fail);
exit($fail > 0 ? 1 : 0);
