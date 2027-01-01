<?php
/**
 * 自检：边缘 0-hits 熔断推送（app/breaker.php 的 brk_edge_* 系列）
 * 纯本地、不连库、不联网：php tools/verify_edge_breaker.php
 */
declare(strict_types=1);

$tmp = sys_get_temp_dir() . '/brkedgetest_' . getmypid();
@mkdir($tmp . '/storage', 0755, true);
define('APP_ROOT', $tmp);
require dirname(__DIR__) . '/app/breaker.php';

$pass = 0; $fail = 0;
function chk($cond, $name)
{
    global $pass, $fail;
    if ($cond) { $pass++; echo "  PASS  $name\n"; }
    else { $fail++; echo "  FAIL  $name\n"; }
}

$src = (string)file_get_contents(dirname(__DIR__) . '/app/breaker.php');
$sample = (string)file_get_contents(dirname(__DIR__) . '/config/api_keys.sample.php');

chk(strpos($src, 'function brk_edge_push(') !== false, '存在边缘推送函数');
chk(strpos($src, 'function brk_edge_curl(') !== false, '存在 CF API 请求封装');
chk(strpos($src, 'function brk_edge_release(') !== false, '存在恢复关闭函数');
chk(strpos($src, 'brk_edge_push($rand, true);') !== false, '源站冻结时调用边缘推送');
chk(strpos($src, "preg_match('/^[0-9]{32}$/'") !== false, '随机子域严格校验 32 位数字');
chk(strpos($src, "'status_code'] = 302") !== false, '主域规则为 302');
chk(strpos($src, "'status_code'] = 301") !== false, '随机子域规则为永久 301');
chk(strpos($src, "brk_edge_cfg('static_url'") !== false, '301 目标取自雁阵静态页配置');
chk(strpos($sample, "'cf_edge' => array(") !== false, '配置样例含 cf_edge 段');
foreach (array('global_key', 'email', 'zone_id', 'ruleset_id', 'rule_302_id', 'rule_301_id', 'main_host', 'static_url') as $k) {
    chk(strpos($sample, "'" . $k . "'") !== false, '配置样例含字段 ' . $k);
}
chk(strpos((string)file_get_contents(dirname(__DIR__) . '/tools/edge_breaker_release.php'), 'PHP_SAPI !== \'cli\'') !== false,
    '恢复工具仅允许 CLI');

$GLOBALS['APP_CONFIG'] = array();
chk(brk_edge_cfg('main_host', 'kimi-game-rank.de5.net') === 'kimi-game-rank.de5.net', '缺配置时返回默认值');
chk(brk_edge_push('short', true) === false, '非 32 位随机串被拒绝');
chk(brk_edge_push('12345678901234567890123456789012', true) === false, '无 CF 凭据时静默降级');
chk(brk_edge_release() === false, '无凭据时恢复不抛错');

echo "\n通过 {$pass}，失败 {$fail}\n";
exit($fail ? 1 : 0);
