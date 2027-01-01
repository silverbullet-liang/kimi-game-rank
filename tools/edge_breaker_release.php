<?php
/**
 * 站长恢复后关闭边缘 0-hits 熔断（仅 CLI 可执行）
 * 用法：php tools/edge_breaker_release.php
 * 作用：把 Cloudflare 主域 302 规则禁用、随机子域 301 规则复位为空匹配；
 *       随机子域 → 雁阵预托管静态页的 301 规则保持常驻。
 */
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

define('APP_ROOT', dirname(__DIR__));
$GLOBALS['APP_CONFIG'] = require APP_ROOT . '/config/api_keys.php';
require_once APP_ROOT . '/app/breaker.php';

echo brk_edge_release() ? "边缘 302 已关闭\n" : "关闭失败：请核对 config/api_keys.php 的 cf_edge 配置\n";
