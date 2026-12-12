<?php
/**
 * 请求来源与重放防护 + 页面安全头
 * ------------------------------------------------------------
 * 边界先说清：油猴与浏览器扩展运行在页面上下文里，服务端无法阻止它
 * 读 DOM、改页面或劫持 fetch。这里只做三件确实有效的事：
 *   ① 拒绝跨站写请求 —— 别的站点伪造不了同源 Origin；
 *   ② 幂等键去重 —— 重复提交、旧报文重放只生效一次；
 *   ③ 安全响应头 —— 禁嵌、禁 base 劫持、禁插件对象，压缩攻击面。
 * 客户端自报的身份、额度、评分仍全部由服务端重新判定，本模块不信任任何自报值。
 *
 * 宽松原则（宁漏不误伤）：来源或幂等键缺失一律放行（WebView、扩展、旧客户端），
 * 只有「明确跨站」才拒绝；整体可用 security.request_guard = 0 一键关闭。
 */
declare(strict_types=1);

function rg_enabled(): bool
{
    return (string)cfg('security.request_guard', '1') !== '0';
}

/** 主机名规整：小写、去端口、去 www. */
function rg_norm_host(string $host): string
{
    $host = strtolower(trim($host));
    if (strpos($host, ':') !== false) { $host = (string)strtok($host, ':'); }
    if (strpos($host, 'www.') === 0) { $host = substr($host, 4); }
    return $host;
}

/** 允许的同源主机：当前请求 Host + 站点配置 + 额外白名单（镜像站会自动落在第一项） */
function rg_hosts(): array
{
    $hosts = array();
    $add = function ($v) use (&$hosts) {
        $v = trim((string)$v);
        if ($v === '') { return; }
        $h = parse_url(strpos($v, '//') === false ? '//' . $v : $v, PHP_URL_HOST);
        if (!is_string($h) || $h === '') { return; }
        $h = rg_norm_host($h);
        if ($h !== '') { $hosts[$h] = true; }
    };
    $add(isset($_SERVER['HTTP_HOST']) ? (string)$_SERVER['HTTP_HOST'] : '');
    $add((string)cfg('site.url', ''));
    $add((string)cfg('site.seo_primary_host', ''));
    $extra = cfg('security.allowed_origins', array());
    if (is_string($extra)) { $extra = explode(',', $extra); }
    if (is_array($extra)) { foreach ($extra as $one) { $add($one); } }
    return array_keys($hosts);
}

/**
 * 写操作来源校验。返回 false 只代表「明确跨站」，调用方据此拒绝。
 * 来源头缺失、格式不认识一律 true —— 手机 WebView 与扩展常常不带这些头。
 */
function rg_origin_ok(): bool
{
    if (!rg_enabled()) { return true; }
    $origin  = isset($_SERVER['HTTP_ORIGIN']) ? (string)$_SERVER['HTTP_ORIGIN'] : '';
    $referer = isset($_SERVER['HTTP_REFERER']) ? (string)$_SERVER['HTTP_REFERER'] : '';
    /* Origin 优先；没有再看 Referer */
    $src = $origin !== '' ? $origin : $referer;
    if ($src === '') { return true; }
    /* file:// 与沙箱页面会发 Origin: null，这是明确的跨站 */
    if (strtolower($src) === 'null') { return false; }
    $host = parse_url($src, PHP_URL_HOST);
    if (!is_string($host) || $host === '') { return true; }
    $host = rg_norm_host($host);
    if (in_array($host, rg_hosts(), true)) { return true; }
    if (function_exists('app_log')) {
        app_log('guard: cross-origin write blocked ' . substr(hash('sha256', $host), 0, 12));
    }
    return false;
}

/**
 * 幂等键：同一个 X-Req-Id 在窗口内只认第一次。
 * 键缺失或格式不认识直接放行；磁盘不可写也放行（绝不因存储故障拦用户）。
 */
function rg_replay_ok(string $scope): bool
{
    if (!rg_enabled()) { return true; }
    $id = isset($_SERVER['HTTP_X_REQ_ID']) ? (string)$_SERVER['HTTP_X_REQ_ID'] : '';
    if ($id === '' || !preg_match('/^[A-Za-z0-9_-]{12,64}$/', $id)) { return true; }
    return rg_once('rq|' . $scope . '|' . $id, 300);
}

function rg_once(string $key, int $ttl): bool
{
    $dir = APP_ROOT . '/storage/cache';
    if (!is_dir($dir)) { @mkdir($dir, 0755, true); }
    if (!is_dir($dir) || !is_writable($dir)) { return true; }
    $file = $dir . '/rg_' . substr(hash('sha256', $key), 0, 32) . '.lock';
    if (is_file($file)) {
        $age = time() - (int)@filemtime($file);
        if ($age <= $ttl) { return false; }
        @unlink($file);
    }
    /* 'x' 原子创建：两个并发请求只有一个能建成 */
    $fp = @fopen($file, 'x');
    if ($fp === false) { return true; }
    @fwrite($fp, (string)time());
    @fclose($fp);
    return true;
}

/** 页面安全头：只做不影响内联脚本与 CDN 的约束 */
function rg_page_headers()
{
    if (headers_sent()) { return; }
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: DENY');
    header('Referrer-Policy: strict-origin-when-cross-origin');
    /* 定位是站内功能（封禁误伤校验），不能全局禁掉 */
    header('Permissions-Policy: geolocation=(self), microphone=(), camera=(), payment=()');
    header('Cross-Origin-Opener-Policy: same-origin');
    header('X-Permitted-Cross-Domain-Policies: none');
    header('Content-Security-Policy: ' . rg_csp());
}

/**
 * CSP 刻意放宽：站点大量内联脚本/样式，强 CSP 会直接白屏。
 * 真正起作用的是 object-src / base-uri / frame-ancestors / form-action 四条，
 * 以及限定脚本与样式只能来自本站与已知 CDN。
 */
function rg_csp(): string
{
    return "default-src 'self'; "
        . "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://gcore.jsdelivr.net https://cdn.jsdelivr.net https://static.cloudflareinsights.com https://challenges.cloudflare.com; "
        . "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; "
        . "img-src 'self' data: blob: https:; "
        . "font-src 'self' data: https://cdn.jsdelivr.net; "
        . "connect-src 'self' https:; "
        . "media-src 'self' blob: https:; "
        . "frame-src https:; "
        . "worker-src 'self' blob:; "
        . "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";
}

/** API 响应补 no-store：防止代理/扩展把旧响应塞回给页面 */
function rg_api_headers()
{
    if (headers_sent()) { return; }
    header('Cache-Control: no-store, no-cache, must-revalidate');
    header('Pragma: no-cache');
}
