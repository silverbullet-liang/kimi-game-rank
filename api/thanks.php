<?php
/**
 * API：鸣谢榜（公开只读）
 * 计分在 app/thanks.php，前端只负责画。
 */
declare(strict_types=1);

require_once dirname(__DIR__) . '/app/bootstrap.php';

$action = param_str('action', 'list');
if ($action !== 'list') { fail(400, '未知操作'); }

$b = thanks_board();
header('Cache-Control: public, max-age=300');
ok($b);
