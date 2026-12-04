<?php
/**
 * 请求守卫自检（离线桩件）
 * 覆盖：来源判定边界、幂等去重、CSP 关键指令、接线与前端幂等键。
 * 跑法：php tools/verify_security_guard.php
 */
declare(strict_types=1);

define('APP_ROOT', sys_get_temp_dir() . '/kimgr_rgtest');
@mkdir(APP_ROOT . '/storage/cache', 0755, true);
function cfg($k, $d = null) {
    if ($k === 'security.request_guard') { return '1'; }
    if ($k === 'security.allowed_origins') { return array('mirror.example.com'); }
    if ($k === 'site.url') { return 'https://kimi-game-rank.de5.net'; }
    return $d;
}
function app_log($m) {}

require_once __DIR__ . '/../app/request_guard.php';

$okN = 0; $failN = 0;
function ck($c, $l) {
    global $okN, $failN;
    if ($c) { $okN++; echo '  ok   ' . $l . PHP_EOL; }
    else { $failN++; echo '  FAIL ' . $l . PHP_EOL; }
}
function env($origin, $referer = '') {
    unset($_SERVER['HTTP_ORIGIN'], $_SERVER['HTTP_REFERER']);
    if ($origin !== null) { $_SERVER['HTTP_ORIGIN'] = $origin; }
    if ($referer !== '') { $_SERVER['HTTP_REFERER'] = $referer; }
}

$_SERVER['HTTP_HOST'] = 'kimi-game-rank.de5.net';

ck(rg_norm_host('WWW.Example.COM:443') === 'example.com', '主机名规整：小写/去端口/去 www');
$hosts = rg_hosts();
ck(in_array('kimi-game-rank.de5.net', $hosts, true), '同源主机在允许表内');
ck(in_array('mirror.example.com', $hosts, true), '配置的额外来源在允许表内');

env('https://kimi-game-rank.de5.net');
ck(rg_origin_ok() === true, '同源 Origin 放行');
env('https://evil.example');
ck(rg_origin_ok() === false, '跨站 Origin 拒绝');
env('null');
ck(rg_origin_ok() === false, 'Origin: null 拒绝');
env(null);
ck(rg_origin_ok() === true, '来源头缺失放行（WebView / 扩展）');
env(null, 'https://evil.example/path');
ck(rg_origin_ok() === false, '无 Origin 时回退 Referer 判定');
env(null, 'https://kimi-game-rank.de5.net/some/page');
ck(rg_origin_ok() === true, '同源 Referer 放行');
env('https://mirror.example.com');
ck(rg_origin_ok() === true, '镜像站来源放行');

/* 幂等键 */
unset($_SERVER['HTTP_X_REQ_ID']);
ck(rg_replay_ok('/api/x') === true, '没有幂等键时放行');
$_SERVER['HTTP_X_REQ_ID'] = 'short';
ck(rg_replay_ok('/api/x') === true, '格式不对的幂等键放行');
$_SERVER['HTTP_X_REQ_ID'] = 'abcdef1234567890';
ck(rg_replay_ok('/api/x') === true, '同一键第一次通过');
ck(rg_replay_ok('/api/x') === false, '同一键第二次拒绝（重复提交/重放）');
ck(rg_replay_ok('/api/y') === true, '不同接口同一键互不影响');

/* CSP 关键指令 */
$csp = rg_csp();
ck(strpos($csp, "object-src 'none'") !== false, 'CSP 禁止插件对象');
ck(strpos($csp, "base-uri 'self'") !== false, 'CSP 禁 base 劫持');
ck(strpos($csp, "frame-ancestors 'none'") !== false, 'CSP 禁止被嵌入');
ck(strpos($csp, "form-action 'self'") !== false, 'CSP 限制表单提交目标');

/* 接线 */
$helpers = file_get_contents(__DIR__ . '/../app/helpers.php');
ck(strpos($helpers, 'rg_origin_ok()') !== false, 'csrf_verify 接入来源校验');
ck(strpos($helpers, 'rg_replay_ok(') !== false, 'csrf_verify 接入幂等去重');
ck(strpos($helpers, 'rg_api_headers()') !== false, 'JSON 响应补 no-store');
$idx = file_get_contents(__DIR__ . '/../index.php');
ck(strpos($idx, 'rg_page_headers()') !== false, '页面入口下发安全头');
$core = file_get_contents(__DIR__ . '/../assets/js/src/core.js');
ck(strpos($core, "headers['X-Req-Id']") !== false, '前端写操作带幂等键');
$app = file_get_contents(__DIR__ . '/../assets/js/src/app.js');
ck(strpos($app, 'function scanInjectedScripts()') !== false, '启动检测非本站脚本');
ck(strpos($app, "console.warn('[security]") !== false, '检测结果只提示不上报阻断');
$boot = file_get_contents(__DIR__ . '/../app/bootstrap.php');
ck(strpos($boot, 'app/request_guard.php') !== false, '模块已随 bootstrap 加载');

/* 清理测试产生的幂等锁 */
foreach ((array)glob(APP_ROOT . '/storage/cache/rg_*.lock') as $f) { @unlink($f); }

echo PHP_EOL . '通过 ' . $okN . '，失败 ' . $failN . PHP_EOL;
exit($failN > 0 ? 1 : 0);
