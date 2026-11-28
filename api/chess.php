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
    /* 能不能降级，由服务端探活说了算：通道明明可达就不发题，
       否则只要在本地把 challenges.cloudflare.com 掐掉就能白拿一道弱验证。 */
    $probe = chess_channel_probe();
    if ($probe['state'] === 'up') {
        fail(409, '人机验证通道正常，请刷新页面后重试');
    }
    if ($probe['state'] === 'unknown') {
        fail(409, '正在确认验证通道状态，请稍后再试一次');
    }
    ok(chess_new());
}

if ($action !== 'answer') { fail(400, '未知操作'); }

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
