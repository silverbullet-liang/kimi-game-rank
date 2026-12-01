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
    /* 这里不再用探活否决降级。探活测的是**服务器**能不能连上 Cloudflare，
       而拦住用户的往往是客户端自己的网络（App 内置浏览器、移动网络、企业代理）。
       此前服务器探活说「通道正常」就回 409，前端已经把 Turnstile 卸掉换成五子棋，
       结果两边都没有验证，页面只剩一句「请刷新重试」——用户彻底卡死。
       五子棋本身就是有效验证（服务端出题、答案不下发、限次、通过后绑定 IP），
       放行它不会降低强度；频率限制仍在下面。 */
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
