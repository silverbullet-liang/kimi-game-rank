<?php
/**
 * API：五子棋降级验证
 * actions: new | answer
 *
 * 只在前端「主通道 20 秒没有响应」时被调用。
 * 题目由服务端生成，答案不下发；前端提交补位坐标，服务端按加密 seed 重算比对。
 * 答对后签发通行凭证（绑定 IP、5 分钟），登录/注册与准入闸门都认它。
 */
declare(strict_types=1);

require_once dirname(__DIR__) . '/app/bootstrap.php';

if (!captcha_enabled()) {
    fail(400, '人机验证未启用');
}

$action = param_str('action', 'new');

if ($action === 'new') {
    csrf_verify();
    if (!rate_limit('chess_new_' . ip_hash(client_ip()), 30, 600)) {
        fail(429, '请求过于频繁，请稍后再试');
    }
    /* 降级与否只由客户端的脚本加载结果判定；服务端不做任何通道探测。
       五子棋本身是有效验证（服务端出题、答案不下发、限次、通过后绑定 IP），
       照常发题；频率限制在下面。 */
    ok(chess_new());
}

if ($action !== 'answer') { fail(400, '这个操作暂不支持，请刷新页面后再试'); }

csrf_verify();
$enc = param_str('challenge', '');
$r   = (int)param('r', -1);
$c   = (int)param('c', -1);
$res = chess_answer($enc, $r, $c);

if (!empty($res['ok'])) {
    ok(array('pass' => (string)$res['pass'], 'ttl' => (int)$res['ttl']));
}
if (($res['error'] ?? '') === 'too-many') {
    fail(429, '尝试次数过多，请稍后再试');
}
fail(400, '这一格连不成五子，再看看棋盘');
