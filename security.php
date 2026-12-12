<?php
/**
 * security.txt（动态）
 * 由 .htaccess 把 /.well-known/security.txt 与 /security.txt 内部重写到本文件。
 * 联系方式只用站内私密反馈与 GitHub Issue —— 不写邮箱。
 */
declare(strict_types=1);
require_once __DIR__ . '/app/bootstrap.php';

header('Content-Type: text/plain; charset=utf-8');
header('Cache-Control: public, max-age=86400');

$base = rtrim((string)cfg('site.url', 'https://kimi-game-rank.de5.net'), '/');
$lines = array(
    'Contact: ' . $base . '/#/feedback',
    'Contact: https://github.com/silverbullet-liang/kimi-game-rank/issues',
    'Expires: 2027-12-31T00:00:00.000Z',
    'Preferred-Languages: zh, en',
    'Canonical: ' . $base . '/.well-known/security.txt',
    'Policy: ' . $base . '/docs/用户协议',
    'Acknowledgments: ' . $base . '/#/thanks',
);
echo implode("\n", $lines) . "\n";
