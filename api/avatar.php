<?php
/**
 * 公开头像图片输出：自定义上传头像按 uid 读取；无自定义头像或已注销时回退几何头像（绝不裂图）。
 */
require_once dirname(__DIR__) . '/app/bootstrap.php';

$uid = (int)param('u', 0);
if ($uid <= 0) { $uid = 0; }

$file = '';
$isDeleted = false;
if ($uid > 0) {
    try {
        $r = db_one('SELECT avatar_img, is_deleted FROM users WHERE id = ? LIMIT 1', array($uid));
        if (is_array($r)) {
            $file = (string)$r['avatar_img'];
            $isDeleted = !empty($r['is_deleted']);
        }
    } catch (Throwable $e) { $file = ''; }
}

$path = (!$isDeleted && $file !== '' && function_exists('avatar_file_path')) ? avatar_file_path($file) : '';
if ($path !== '' && is_file($path)) {
    $raw = @file_get_contents($path);
    if (is_string($raw) && strlen($raw) > 0) {
        $etag = '"' . sha1($raw) . '"';
        header('Content-Type: image/jpeg');
        header('Cache-Control: public, max-age=604800, immutable');
        header('ETag: ' . $etag);
        header('X-Content-Type-Options: nosniff');
        header("Content-Security-Policy: default-src 'none'");
        $inm = isset($_SERVER['HTTP_IF_NONE_MATCH']) ? trim((string)$_SERVER['HTTP_IF_NONE_MATCH']) : '';
        if ($inm !== '' && $inm === $etag) {
            http_response_code(304);
            exit;
        }
        header('Content-Length: ' . strlen($raw));
        echo $raw;
        exit;
    }
}

/* 回退几何头像（SVG，永不过期于逻辑） */
$seed = $isDeleted ? ('closed-account|' . $uid) : ('u' . max(1, $uid));
$key = function_exists('avatar_hash') ? avatar_hash(array($seed)) : hash('sha256', $seed);
$svg = function_exists('avatar_svg') ? avatar_svg($key, 96, 2) : '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" fill="#cbd5e1"/></svg>';
header('Content-Type: image/svg+xml; charset=utf-8');
header('Cache-Control: public, max-age=600');
header('X-Content-Type-Options: nosniff');
header("Content-Security-Policy: default-src 'none'");
echo $svg;
