<?php
declare(strict_types=1);
/**
 * 雁阵（Yanzhen）源站主动上报：6 字节大端
 * [0] status: 0 正常/解除, 1 疑似攻击, 2 高度像攻击, 3 已经熔断
 * [1..3] total: 当日累计请求 uint24
 * [4..5] per_min: 每分钟请求 uint16
 * 站点 ID 与密钥走请求头 x-yz-site-id / x-yz-key。
 * 只主动上报，不心跳、不探活；任何失败静默忽略，绝不影响主流程。
 */

function yanzhen_report(int $status, int $total, int $perMin): bool
{
    $cfg = isset($GLOBALS['APP_CONFIG']['yanzhen']) && is_array($GLOBALS['APP_CONFIG']['yanzhen'])
        ? $GLOBALS['APP_CONFIG']['yanzhen'] : array();
    if (empty($cfg['on']) || (int)$cfg['on'] !== 1) { return false; }
    $url = isset($cfg['url']) ? trim((string)$cfg['url']) : '';
    $key = isset($cfg['key']) ? (string)$cfg['key'] : '';
    $siteId = isset($cfg['site_id']) ? (int)$cfg['site_id'] : 0;
    if ($url === '' || $key === '' || $siteId < 0 || !function_exists('curl_init')) { return false; }

    if ($status < 3) {
        $lastFile = (defined('APP_ROOT') ? APP_ROOT : dirname(__DIR__)) . '/storage/yanzhen_last.txt';
        $now = time();
        if (is_file($lastFile) && $now - (int)@file_get_contents($lastFile) < 30) { return false; }
        @file_put_contents($lastFile, (string)$now);
    }

    if ($status < 0) { $status = 0; }
    if ($status > 3) { $status = 3; }
    if ($total < 0) { $total = 0; }
    if ($total > 0xffffff) { $total = 0xffffff; }
    if ($perMin < 0) { $perMin = 0; }
    if ($perMin > 0xffff) { $perMin = 0xffff; }

    $body = chr($status) . substr(pack('N', $total), 1) . pack('n', $perMin);
    try {
        $ch = curl_init($url);
        curl_setopt_array($ch, array(
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $body,
            CURLOPT_HTTPHEADER => array(
                'Content-Type: application/octet-stream',
                'x-yz-site-id: ' . $siteId,
                'x-yz-key: ' . $key,
                'User-Agent: yanzhen-origin/0.1.0',
            ),
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT_MS => 800,
            CURLOPT_CONNECTTIMEOUT_MS => 500,
        ));
        curl_exec($ch);
        curl_close($ch);
        return true;
    } catch (Throwable $e) {
        return false;
    }
}
