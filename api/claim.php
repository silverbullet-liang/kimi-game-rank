<?php
/**
 * API：作者认领（无需本站账号，用 Kimi App 扫码核验）
 * ------------------------------------------------------------
 * actions:
 *   info     查询认领链接状态
 *   qr_new   生成 Kimi 扫码会话
 *   qr_poll  轮询扫码结果，成功则核验并完成认领
 *
 * 安全：
 *   · 认领令牌 32 位十六进制、一次性、7 天过期；
 *   · Kimi accessToken 只在服务端使用，不落库、不回显、不写日志；
 *   · 扫码账号 ID 必须与目标作者严格相等。
 */
declare(strict_types=1);
require_once dirname(__DIR__) . '/app/bootstrap.php';

$action = param_str('action', 'info');
$ipk = ip_hash(client_ip());

function claim_kimi_post(string $path, array $payload): array
{
    $ch = curl_init('https://auth.kimi.com/api/' . $path);
    curl_setopt_array($ch, array(
        CURLOPT_POST           => true,
        CURLOPT_POSTFIELDS     => json_encode((object)$payload, JSON_UNESCAPED_UNICODE),
        CURLOPT_HTTPHEADER     => array('Content-Type: application/json', 'Accept: application/json'),
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT        => 15,
        CURLOPT_CONNECTTIMEOUT => 5,
    ));
    $body = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    $j = json_decode(is_string($body) ? $body : '', true);
    return array('code' => $code, 'json' => is_array($j) ? $j : array());
}

if ($action === 'info') {
    if (!rate_limit('claim_info_' . $ipk, 30, 60)) { fail(429, '查询过于频繁，请稍后再试'); }
    $token = trim(param_str('token', ''));
    $row = author_claim_row($token);
    if (!$row) { fail(404, '这个认领链接不存在或已失效'); }
    ok(author_claim_public($row));
}

if ($action === 'qr_new') {
    $token = trim(param_str('token', ''));
    $row = author_claim_row($token);
    if (!$row) { fail(404, '这个认领链接不存在或已失效'); }
    if ((string)$row['status'] === 'verified') { fail(409, '这个认领已经完成过了'); }
    if (!rate_limit('claim_qr_' . $ipk, 10, 3600)) { fail(429, '操作过于频繁，请稍后再试'); }
    $r = claim_kimi_post('account.gateway.v1.AuthService/CreateLoginQRCode', array());
    $qr = isset($r['json']['code']) ? (string)$r['json']['code'] : '';
    if ($r['code'] !== 200 || $qr === '') {
        app_log('claim qr_new http=' . $r['code']);
        fail(502, '扫码服务暂时不可用，请稍后再试');
    }
    ok(array('code' => $qr, 'content' => 'https://www.kimi.com/wechat/mp/auth?id=' . rawurlencode($qr)));
}

if ($action === 'qr_poll') {
    $token = trim(param_str('token', ''));
    $qr    = trim(param_str('code', ''));
    if ($token === '' || $qr === '') { fail(400, '缺少认领链接或扫码会话'); }
    if (!rate_limit('claim_poll_' . $ipk, 120, 600)) { fail(429, '操作过于频繁，请稍后再试'); }

    $row = author_claim_row($token);
    if (!$row) { fail(404, '这个认领链接不存在或已失效'); }

    $r = claim_kimi_post('account.gateway.v1.AuthService/GetLoginQRCodeStatus', array('code' => $qr));
    if ($r['code'] !== 200) { fail(502, '扫码状态查询失败，请重试'); }
    $j = $r['json'];
    $status = strtoupper((string)(isset($j['status']) ? $j['status'] : ''));
    $status = (string)preg_replace('/^STATUS_/', '', $status);
    if ($status !== 'SUCCESS') {
        ok(array('status' => $status, 'result' => null));
    }

    $kimiToken = '';
    if (isset($j['accessToken'])) { $kimiToken = (string)$j['accessToken']; }
    if ($kimiToken === '' && isset($j['token'])) { $kimiToken = (string)$j['token']; }
    if ($kimiToken === '') { fail(502, '扫码成功但未取到登录态，请重试'); }

    /* 取当前用户 ID 做归属比对 */
    $uid = '';
    try {
        $u = kimi_call('moment.v1.UserService/GetCurrentUser', array(), $kimiToken);
        if (isset($u['user']['id'])) { $uid = (string)$u['user']['id']; }
        elseif (isset($u['id'])) { $uid = (string)$u['id']; }
    } catch (Throwable $e) {
        app_log('claim GetCurrentUser failed: ' . $e->getMessage());
        fail(502, '读取账号信息失败，请重试');
    }
    if ($uid === '') { fail(502, '读取账号信息失败，请重试'); }

    $res = author_claim_verify($token, $uid);
    if (empty($res['ok'])) { fail(403, (string)$res['error']); }
    ok(array('status' => 'SUCCESS', 'result' => array('title' => (string)$res['title'], 'author' => (string)$res['author'])));
}

fail(400, '这个操作暂不支持，请刷新页面后再试');
