<?php
/**
 * 诱饵命中端点：不校验登录，任何访问都留痕并返回无害内容。
 * 返回图片（默认）或纯文本，避免暴露任何站点内部信息。
 */
declare(strict_types=1);
require_once dirname(__DIR__) . '/app/bootstrap.php';

$t = substr(trim((string)param_str('t', '')), 0, 20);
$f = substr(trim((string)param_str('f', '')), 0, 64);
if ($t !== '' && preg_match('/^[0-9a-f]{8,20}$/', $t)) {
    canary_hit($t, $f);
}

/* 旧后台登录表单提交：留痕后跳回登录页，看起来就是「账号密码不对」 */
$method = isset($_SERVER['REQUEST_METHOD']) ? strtoupper((string)$_SERVER['REQUEST_METHOD']) : 'GET';
if ($method === 'POST' || $f === 'login') {
    header('Location: /old-admin/index.html?e=1', true, 302);
    exit;
}

header('Content-Type: image/gif');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('X-Robots-Tag: noindex, nofollow');
echo canary_gif();
exit;
