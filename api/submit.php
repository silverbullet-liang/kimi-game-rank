<?php
/**
 * API：作品自主提交（所有人可用，不要求登录本站）
 * ------------------------------------------------------------
 * actions:
 *   search     快捷搜索已收录作品（按名称 / 作品 ID / 作者）
 *   submit     提交作品：名称 + 作品 ID + 封面（可选）+ Kimi 登录态
 *   qr_new     生成扫码登录会话（代理 Kimi 官方接口）
 *   qr_poll    轮询扫码状态，成功后返回 accessToken
 *
 * 安全约定：
 *   · 登录态只用于本次抓取，不落库、不写日志、不回显；
 *   · 按 IP 限频（提交 5 次/小时，搜索 60 次/分钟）；
 *   · 名称过内容审核（与评论同一套），封面只接受 http(s)。
 */
declare(strict_types=1);
require_once dirname(__DIR__) . '/app/bootstrap.php';

$action = param_str('action', 'search');

/* ============================================================
 * 快捷搜索：已收录作品
 * ============================================================ */
if ($action === 'search') {
    $q = trim(strip_invisible(nfc_normalize(param_str('q', ''))));
    if (mb_strlen($q, 'UTF-8') < 1) { ok(array('list' => array())); }
    if (!rate_limit('sub_search_' . ip_hash(client_ip()), 60, 60)) {
        fail(429, '搜索过于频繁，请稍后再试');
    }
    $kw = '%' . $q . '%';
    $hasKey = col_ok('works', 'series_id');
    $rows = db_all(
        'SELECT w.community_id, w.title, w.author_name, w.images, w.total_score, w.rating'
        . ($hasKey ? ', s.series_key' : '') . '
           FROM works w' . ($hasKey ? ' LEFT JOIN work_series s ON s.id = w.series_id' : '') . '
          WHERE w.is_hidden = 0 AND (w.title LIKE ? OR w.community_id LIKE ? OR w.author_name LIKE ?)
          ORDER BY w.total_score DESC
          LIMIT 8',
        array($kw, $kw, $kw)
    );
    $list = array();
    foreach ($rows as $r) {
        $imgs = json_decode((string)($r['images'] ?? '[]'), true);
        $cover = is_array($imgs) && isset($imgs[0]) ? (string)$imgs[0] : '';
        $list[] = array(
            'community_id' => (string)$r['community_id'],
            'title'        => (string)$r['title'],
            'author'       => (string)($r['author_name'] ?? ''),
            'cover'        => $cover,
            'score'        => (int)($r['total_score'] ?? 0),
            'rating'       => (string)($r['rating'] ?? ''),
            'series_key'   => (string)($r['series_key'] ?? ''),
        );
    }
    ok(array('list' => $list));
}

/* ============================================================
 * Kimi 社区搜索：q 搜作品 / user_id 列用户作品，与控制面板同一套
 * 作品 ID 只能从这里选，不接受手填
 * ============================================================ */
if ($action === 'community_search' || $action === 'community_users') {
    $q = trim(strip_invisible(nfc_normalize(param_str('q', ''))));
    $uid = trim(param_str('user_id', ''));
    $token = trim(param_str('token', ''));
    if ($action === 'community_users' && $q === '') { fail(400, '请输入用户名'); }
    if ($action === 'community_search' && $q === '' && $uid === '') { fail(400, '请输入搜索关键词'); }
    if ($token === '') { fail(400, '请先填写登录态或扫码登录'); }
    if (!rate_limit('sub_cs_' . ip_hash(client_ip()), 30, 60)) {
        fail(429, '搜索过于频繁，请稍后再试');
    }
    try {
        if ($action === 'community_users') {
            $resp = kimi_search_users($token, $q, trim(param_str('page_token', '')), 20);
            $users = array();
            foreach ((array)($resp['users'] ?? array()) as $u) {
                if (!is_array($u)) { continue; }
                $x = kimi_normalize_user($u);
                if ($x['user_id'] === '') { continue; }
                if ($x['name'] === '') { $x['name'] = $x['user_id']; }
                $users[] = $x;
            }
            ok(array('list' => $users, 'page_token' => kimi_next_token($resp)));
        }
        $r = kimi_candidate_items($token, $q, trim(param_str('page_token', '')), $uid, 10);
    } catch (Exception $e) { fail(400, $e->getMessage()); }
    $items = $r['items'];
    if ($items) {
        $ids = array_map(function ($x) { return $x['community_id']; }, $items);
        $ph = implode(', ', array_fill(0, count($ids), '?'));
        $rows = db_all('SELECT community_id FROM works WHERE community_id IN (' . $ph . ')', $ids);
        $have = array();
        foreach ($rows as $row) { $have[(string)$row['community_id']] = true; }
        foreach ($items as $k => $x) { $items[$k]['exists'] = isset($have[$x['community_id']]); }
    }
    ok(array('list' => $items, 'page_token' => $r['next_page_token']));
}

/* ============================================================
 * 扫码登录（代理 Kimi 官方 AuthService）
 * ============================================================ */
function submit_kimi_post(string $path, array $payload): array
{
    $ch = curl_init('https://auth.kimi.com/api/' . $path);
    curl_setopt_array($ch, array(
        CURLOPT_POST           => true,
        /* 顶层必须序列化成对象：空数组会被 json_encode 成 []，上游按 protobuf-JSON 解析报 400 */
        CURLOPT_POSTFIELDS     => json_encode((object)$payload, JSON_UNESCAPED_UNICODE),
        CURLOPT_HTTPHEADER     => array(
            'Content-Type: application/json',
            /* 只声明普通 JSON：带上 application/connect+json 会让上游改走 Connect 协议，
               把 JSON 当 protobuf 解析，返回 400 unmarshal message */
            'Accept: application/json',
        ),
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

if ($action === 'qr_new') {
    if (!rate_limit('sub_qr_' . ip_hash(client_ip()), 20, 3600)) {
        fail(429, '操作过于频繁，请稍后再试');
    }
    $r = submit_kimi_post('account.gateway.v1.AuthService/CreateLoginQRCode', array());
    $qr = isset($r['json']['code']) ? (string)$r['json']['code'] : '';
    if ($r['code'] !== 200 || $qr === '') {
        app_log('qr_new upstream http=' . $r['code'] . ' body=' . substr((string)json_encode($r['json'], JSON_UNESCAPED_UNICODE), 0, 200));
        fail(502, '扫码服务暂时不可用，请改用粘贴登录态');
    }
    ok(array('code' => $qr, 'content' => 'https://www.kimi.com/wechat/mp/auth?id=' . rawurlencode($qr)));
}

if ($action === 'qr_poll') {
    $qr = trim(param_str('code', ''));
    if ($qr === '') { fail(400, '缺少扫码会话'); }
    $r = submit_kimi_post('account.gateway.v1.AuthService/GetLoginQRCodeStatus', array('code' => $qr));
    if ($r['code'] !== 200) { fail(502, '扫码状态查询失败'); }
    $j = $r['json'];
    /* 官方返回 STATUS_PENDING / STATUS_SCANNED / STATUS_SUCCESS / STATUS_EXPIRED，
       统一去掉前缀，前端只比较 PENDING / SCANNED / SUCCESS / EXPIRED */
    $status = isset($j['status']) ? strtoupper((string)$j['status']) : '';
    $status = (string)preg_replace('/^STATUS_/', '', $status);
    $token  = isset($j['accessToken']) ? (string)$j['accessToken'] : '';
    if ($token === '' && isset($j['token'])) { $token = (string)$j['token']; }
    ok(array('status' => $status, 'token' => $status === 'SUCCESS' ? $token : ''));
}

/* ============================================================
 * 提交作品
 * ============================================================ */
if ($action === 'submit') {
    $memberId = require_member();     /* 游客只能搜索与浏览，不能提交 */
    $uid = actor_uid($memberId);
    csrf_verify();
    $ip = ip_hash(client_ip());
    if (!rate_limit('sub_ip_' . $ip, 5, 3600)) {
        fail(429, '提交过于频繁，请一小时后再试');
    }
    /* 一人一天五次：只统计已成功入库的（失败不占配额） */
    $todayLen = (int)db_val(
        'SELECT COUNT(*) FROM works WHERE added_by = ? AND created_at >= ?',
        array($uid, gmdate('Y-m-d') . ' 00:00:00'),
        0
    );
    if ($todayLen >= 5) {
        fail(429, '今天已经提交过五次了，明天再来');
    }

    $name   = trim(strip_invisible(nfc_normalize(param_str('name', ''))));
    $workId = trim(param_str('work_id', ''));
    $cover  = trim(param_str('cover', ''));
    $token  = trim(param_str('token', ''));

    if (mb_strlen($name, 'UTF-8') < 2 || mb_strlen($name, 'UTF-8') > 120) {
        fail(400, '名称需 2-120 字');
    }
    if (!preg_match('/^[A-Za-z0-9_-]{6,80}$/', $workId)) {
        fail(400, '作品 ID 格式不正确（可在作品分享链接里找到）');
    }
    if ($cover !== '') {
        if (mb_strlen($cover) > 500 || !preg_match('#^https?://#i', $cover)) {
            fail(400, '封面链接需以 http(s) 开头');
        }
        /* 会进 <img src>：引号/尖括号/反引号/反斜杠/空白一律拒绝 */
        if (preg_match("/[\"'<>`\\s]/", $cover) || strpos($cover, '\\') !== false) {
            fail(400, '封面链接含非法字符');
        }
    }
    if ($token === '') {
        fail(400, '需要填写登录态，否则无法读取作品内容');
    }

    /* 重名/重复 */
    $exist = db_one('SELECT id, is_hidden FROM works WHERE community_id = ?', array($workId));
    if ($exist !== null) {
        fail(409, !empty($exist['is_hidden']) ? '该作品已被收录（当前已下架）' : '该作品已在榜，无需重复提交');
    }

    /* 名称审核：审核环节自身出错时放行并记日志——社区不该被第三方服务或代码缺陷堵死 */
    try {
        $verdict = moderate_text($name, 'message', 0);
    } catch (Throwable $e) {
        app_log('submit moderate failed: ' . get_class($e) . ' ' . $e->getMessage());
        $verdict = array('ok' => true, 'flag' => '');
    }
    if (empty($verdict['ok'])) {
        moderate_reject($verdict);
    }

    /* 抓取 + 入库 */
    try {
        $item = find_work_by_id($token, $workId);
    } catch (Throwable $e) {
        app_log('submit find_work failed: ' . get_class($e) . ' ' . $e->getMessage());
        /* 业务异常（未找到作品 / 登录态失效）直接展示；代码或网络故障不把内部细节抛给用户 */
        fail(400, $e instanceof RuntimeException ? $e->getMessage() : '读取作品失败，请稍后重试');
    }
    if ($name !== '') { $item['title'] = $name; }
    if ($cover !== '') {
        $imgs = isset($item['images']) && is_array($item['images']) ? $item['images'] : array();
        array_unshift($imgs, $cover);
        $item['images'] = array_values(array_unique(array_slice($imgs, 0, 9)));
    }

    try {
        $res = work_upsert($item);
    } catch (Throwable $e) {
        /* catch(Throwable) 而非 catch(Exception)：漏掉 Error 会让前端只看到「服务器内部错误」，无从排查 */
        app_log('submit upsert failed: ' . get_class($e) . ' ' . $e->getMessage()
              . ' @ ' . $e->getFile() . ':' . $e->getLine());
        fail(500, '入库失败，请稍后重试（已记录）');
    }

    /* 记下提交者：既是来源标记，也是「一人一天一次」的统计依据 */
    db_exec('UPDATE works SET added_by = ? WHERE community_id = ?', array($uid, $workId));

    /* 提交者填的名称与封面优先，覆盖抓取结果 */
    if ($name !== '') {
        db_exec('UPDATE works SET title = ? WHERE community_id = ?', array($name, $workId));
    }
    if ($cover !== '') {
        $row = db_one('SELECT images FROM works WHERE community_id = ?', array($workId));
        $arr = json_decode((string)($row['images'] ?? '[]'), true);
        $arr = is_array($arr) ? $arr : array();
        array_unshift($arr, $cover);
        db_exec('UPDATE works SET images = ? WHERE community_id = ?',
                array(json_encode(array_values(array_unique(array_slice($arr, 0, 9))), JSON_UNESCAPED_UNICODE), $workId));
    }

    /* ---------- 作者归一化：抓页面 → 归一化文本 → 模型判定 ---------- */
    $analysis = array('kind' => 'original', 'original_author' => '', 'confidence' => 0.0,
        'reason' => '未分析', 'category' => '', 'text' => '', 'fetched' => false,
        'fetch_error' => '', 'challenge' => false, 'judge_raw' => '');
    try {
        $analysis = author_analyze($item);
    } catch (Throwable $e) {
        app_log('submit author_analyze failed: ' . get_class($e) . ' ' . $e->getMessage());
    }
    $kind = in_array($analysis['kind'], array('original', 'derivative', 'other'), true) ? $analysis['kind'] : 'original';
    $curCat = (string)db_val('SELECT category FROM works WHERE community_id = ?', array($workId));
    $cat = ($kind === 'derivative') ? 'derivative' : $curCat;
    /* 他人作品被冒用：先入库但不上榜，等原作者确认归属后再放出 */
    $claimed = ($kind === 'other') ? 0 : 1;
    $hidden  = ($kind === 'other') ? 1 : 0;
    db_exec(
        'UPDATE works SET category = ?, author_kind = ?, author_claimed = ?, is_hidden = ?, author_note = ?, analysis = ?, updated_at = UTC_TIMESTAMP() WHERE community_id = ?',
        array(
            $cat, $kind, $claimed, $hidden,
            mb_substr((string)$analysis['reason'], 0, 255, 'UTF-8'),
            json_encode(array(
                'text' => $analysis['text'], 'raw' => $analysis['judge_raw'],
                'conf' => $analysis['confidence'], 'fetched' => $analysis['fetched'],
                'challenge' => $analysis['challenge'], 'error' => $analysis['fetch_error'],
                'suggest' => $analysis['original_author'],
            ), JSON_UNESCAPED_UNICODE),
            $workId,
        )
    );

    ok(array(
        'id'           => isset($res['work_id']) ? (int)$res['work_id'] : 0,
        'community_id' => $workId,
        'status'       => isset($res['status']) ? (string)$res['status'] : 'inserted',
        'score'        => isset($res['scores']['total']) ? (int)$res['scores']['total'] : 0,
        /* 判定结果：original/derivative 直接收录；other 需要确认原作者 */
        'author_kind'       => $kind,
        'author_reason'     => (string)$analysis['reason'],
        'author_confidence' => (float)$analysis['confidence'],
        'suggest_author'    => (string)$analysis['original_author'],
        'needs_author'      => ($kind === 'other'),
        'category'          => $cat,
    ), $kind === 'other' ? '已入库，待确认原作者后上线' : '提交成功，已加入榜单');
}

/* ============================================================
 * 更新已有作品：新版本 / 二创（AI 二审更宽松，只拦明确的搬运用冒）
 * ============================================================ */
if ($action === 'submit_existing') {
    $memberId = require_member();
    $uid = actor_uid($memberId);
    csrf_verify();
    if (!rate_limit('sub_ex_' . ip_hash(client_ip()), 5, 3600)) {
        fail(429, '提交过于频繁，请一小时后再试');
    }

    $workId   = trim(param_str('work_id', ''));
    $name     = trim(strip_invisible(nfc_normalize(param_str('name', ''))));
    $cover    = trim(param_str('cover', ''));
    $token    = trim(param_str('token', ''));
    $targetKey = strtoupper(trim(param_str('target_key', '')));
    $relation = param_str('relation', 'update') === 'fork' ? 'fork' : 'update';

    if (!preg_match('/^[A-Za-z0-9_-]{6,80}$/', $workId)) { fail(400, '作品 ID 格式不正确'); }
    if ($token === '') { fail(400, '需要填写登录态'); }
    if (!preg_match('/^W[0-9A-F]{10}$/', $targetKey)) { fail(400, '请选择要更新或二创的作品'); }
    if (mb_strlen($name, 'UTF-8') < 2 || mb_strlen($name, 'UTF-8') > 120) { fail(400, '名称需 2-120 字'); }

    $exist = db_one('SELECT id, is_hidden FROM works WHERE community_id = ?', array($workId));
    if ($exist !== null) { fail(409, !empty($exist['is_hidden']) ? '这个作品已经收录过（当前下架）' : '这个作品已经在榜，无需重复提交'); }

    $target = db_one('SELECT * FROM work_series WHERE series_key = ? AND merged_into = 0', array($targetKey));
    if (!$target) { fail(404, '目标作品不存在'); }

    $verdict = moderate_text($name, 'message', 0);
    if (empty($verdict['ok'])) { moderate_reject($verdict); }

    try {
        $item = find_work_by_id($token, $workId);
    } catch (Throwable $e) {
        app_log('submit_existing find failed: ' . $e->getMessage());
        fail(400, $e instanceof RuntimeException ? $e->getMessage() : '读取作品失败，请稍后重试');
    }
    $item['title'] = $name;
    if ($cover !== '') {
        $imgs = isset($item['images']) && is_array($item['images']) ? $item['images'] : array();
        array_unshift($imgs, $cover);
        $item['images'] = array_values(array_unique(array_slice($imgs, 0, 9)));
    }

    /* 二审：只拦「明确的他人作品冒用」，二创一律放行 */
    $analysis = array('kind' => 'derivative', 'reason' => '未分析', 'confidence' => 0.0);
    try { $analysis = author_analyze($item); } catch (Throwable $e) { app_log('submit_existing analyze: ' . $e->getMessage()); }
    if ($analysis['kind'] === 'other' && (float)$analysis['confidence'] >= 0.75) {
        fail(403, '这看起来是把别人的作品当成自己的提交。如果是二创，请注明原作者；确实是你自己的作品请通过「反映问题」联系我们');
    }

    try {
        $res = work_upsert($item);
    } catch (Throwable $e) {
        app_log('submit_existing upsert: ' . get_class($e) . ' ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
        fail(500, '入库失败，请稍后重试（已记录）');
    }
    $wid = (int)(isset($res['work_id']) ? $res['work_id'] : 0);
    if ($wid <= 0) { $wid = (int)db_val('SELECT id FROM works WHERE community_id = ?', array($workId)); }
    db_exec('UPDATE works SET added_by = ? WHERE id = ?', array($uid, $wid));

    /* 归入目标作品：更新=同一系列；二创=新建子系列 */
    if ($relation === 'update') {
        $sid = (int)$target['id'];
    } else {
        $sid = series_create($item, 'fork', (int)$target['id'], '');
    }
    db_exec(
        'UPDATE works SET series_id = ?, release_kind = ?, version_source = ?, content_hash = ?, link_host = ?, is_current = 1 WHERE id = ?',
        array($sid, $relation === 'update' ? 'update' : 'fork', 'community',
              series_code_hash((string)(isset($item['html_url']) ? $item['html_url'] : '')),
              series_link_host((string)(isset($item['html_url']) ? $item['html_url'] : '')), $wid)
    );
    series_refresh($sid);
    if ($relation === 'fork') { series_refresh((int)$target['id']); }

    ok(array(
        'id'      => $wid,
        'relation'=> $relation,
        'series'  => $sid,
        'target'  => $targetKey,
    ), $relation === 'update' ? '已作为新版本加入该作品' : '已作为二创分支加入该作品');
}

/* ============================================================
 * 认领：到原作者最新动态下发认领评论
 * ============================================================ */
if ($action === 'claim_send') {
    $memberId = require_member();
    $uid = actor_uid($memberId);
    csrf_verify();
    if (!rate_limit('claim_send_' . $uid, 5, 3600)) {
        fail(429, '操作过于频繁，请一小时后再试');
    }
    $workId = trim(param_str('work_id', ''));
    $token  = trim(param_str('token', ''));
    $tu     = trim(param_str('target_user_id', ''));
    $tn     = trim(strip_invisible(nfc_normalize(param_str('target_name', ''))));
    $ta     = trim(param_str('target_avatar', ''));
    if ($workId === '' || $token === '' || $tu === '') { fail(400, '信息不完整，请重新搜索作者'); }

    $w = db_one('SELECT id, title, author_name, author_claimed FROM works WHERE community_id = ?', array($workId));
    if (!$w) { fail(404, '作品不存在'); }
    $wid = (int)$w['id'];

    $verified = db_one("SELECT id FROM author_claims WHERE work_id = ? AND status = 'verified' ORDER BY id DESC LIMIT 1", array($wid));
    if ($verified) { fail(409, '这个作品已经完成认领了'); }

    /* 已有待认领记录：复用同一条链接，避免重复刷表 */
    $pend = db_one("SELECT claim_token FROM author_claims WHERE work_id = ? AND status = 'pending' ORDER BY id DESC LIMIT 1", array($wid));
    if ($pend) {
        $c = array('token' => (string)$pend['claim_token'], 'url' => author_claim_url((string)$pend['claim_token']));
    } else {
        $c = author_claim_create($wid, $workId, array('user_id' => $tu, 'name' => $tn, 'avatar' => $ta), $uid);
    }

    $cm   = author_claim_comment((string)$w['title'], $tn !== '' ? $tn : (string)$w['author_name'], $c['url']);
    $text = (string)$cm['text'];
    $send = author_send_claim_comment($token, $tu, $workId, $text, (array)$cm['links']);
    if (!empty($send['ok']) && (string)$send['comment_id'] !== '') {
        db_exec('UPDATE author_claims SET comment_id = ? WHERE claim_token = ?', array((string)$send['comment_id'], $c['token']));
    }
    ok(array(
        'url'          => $c['url'],
        'sent'         => !empty($send['ok']),
        'place'        => (string)$send['place'],
        'error'        => (string)$send['error'],
        'comment_text' => $text,
    ), !empty($send['ok']) ? '认领评论已发送' : '评论未发送成功，可复制链接自行发送');
}

/* ============================================================
 * 外部作者：不是 Kimi 社区用户，按填写的名字收录并上线
 * ============================================================ */
if ($action === 'author_external') {
    $memberId = require_member();
    csrf_verify();
    $workId = trim(param_str('work_id', ''));
    $name   = trim(strip_invisible(nfc_normalize(param_str('author_name', ''))));
    if (mb_strlen($name, 'UTF-8') < 2 || mb_strlen($name, 'UTF-8') > 64) {
        fail(400, '作者名需 2-64 字');
    }
    $w = db_one('SELECT id FROM works WHERE community_id = ?', array($workId));
    if (!$w) { fail(404, '作品不存在'); }
    $verdict = moderate_text($name, 'username', 0);
    if (empty($verdict['ok'])) { moderate_reject($verdict); }
    db_exec(
        "UPDATE works SET author_name = ?, author_source = 'external', author_claimed = 1, is_hidden = 0, updated_at = UTC_TIMESTAMP() WHERE id = ?",
        array($name, (int)$w['id'])
    );
    ok(array('author' => $name), '已按外部作者收录');
}

/* ============================================================
 * 待确认作者的作品：供提交流程回查（防止刷新后丢失上下文）
 * ============================================================ */
if ($action === 'author_pending') {
    $workId = trim(param_str('work_id', ''));
    $w = db_one('SELECT id, title, author_name, author_kind, author_note, analysis, author_claimed FROM works WHERE community_id = ?', array($workId));
    if (!$w) { fail(404, '作品不存在'); }
    $an = json_decode((string)$w['analysis'], true);
    ok(array(
        'title'        => (string)$w['title'],
        'author_kind'  => (string)$w['author_kind'],
        'author_note'  => (string)$w['author_note'],
        'needs_author' => ((int)$w['author_claimed'] === 0),
        'suggest_author' => (string)(is_array($an) && isset($an['suggest']) ? $an['suggest'] : ''),
    ));
}

fail(400, '这个操作暂不支持，请刷新页面后再试');
