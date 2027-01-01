<?php
/**
 * 站长恢复后关闭边缘 0-hits 熔断（仅 CLI 可执行，随交付包分发）
 * 用法：在站点根目录执行 php edge_release.php
 */
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

define('APP_ROOT', __DIR__);
$GLOBALS['APP_CONFIG'] = require __DIR__ . '/config/api_keys.php';
require_once __DIR__ . '/app/breaker.php';

echo brk_edge_release() ? "边缘 302 已关闭\n" : "关闭失败：请核对 config/api_keys.php 的 cf_edge 配置\n";
