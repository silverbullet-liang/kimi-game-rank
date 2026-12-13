<?php
/**
 * 内测邀请码
 * ------------------------------------------------------------
 * 用途：给还没开放的「内测功能」发放准入码。管理员/副管理员在控制面板生成，
 *       表格里能看到可用次数、已用次数、剩余次数与分配给了谁。
 *
 * 码格式：12 位。前 2 位是**不随机**的项目识别码（rename = RN），
 *         后 10 位从数字 + 大小写字母 62 个字符里随机取。
 *         这样看一眼就知道这码属于哪个内测项目，同时 62^10 的取值空间足够难猜。
 *
 * 核销一律用带条件的原子 UPDATE（uses_used < uses_total），并发下不会超发。
 */
declare(strict_types=1);

/** 12 位总长；前 2 位为项目码 */
if (!defined('BETA_CODE_LEN')) { define('BETA_CODE_LEN', 12); }

/** 内测项目表：kind => 给人看的名字 */
function beta_kinds(): array
{
    return array(
        'rename' => '改名',
    );
}

/** 项目识别码（写进邀请码开头的那几位） */
function beta_kind_code(string $kind): string
{
    $m = array('rename' => 'RN');
    return isset($m[$kind]) ? $m[$kind] : '';
}

/** 随机段字符集：数字 + 大小写字母 */
function beta_code_rand(int $n): string
{
    $cs = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
    $out = '';
    for ($i = 0; $i < $n; $i++) {
        $out .= $cs[random_int(0, strlen($cs) - 1)];
    }
    return $out;
}

/** 生成一个未占用的邀请码 */
function beta_code_new(string $kind): string
{
    $pre = beta_kind_code($kind);
    if ($pre === '') { fail(400, '未知的内测项目'); }
    for ($i = 0; $i < 8; $i++) {
        $code = $pre . beta_code_rand(BETA_CODE_LEN - strlen($pre));
        if (db_val('SELECT id FROM `beta_invites` WHERE code = ? LIMIT 1', array($code)) === null) {
            return $code;
        }
    }
    fail(503, '邀请码生成失败，请重试');
    return '';
}

/**
 * 生成一批邀请码。
 * $uses 为该码可被使用的次数（1~9999）；$uid > 0 表示只分配给这个账号。
 */
function beta_invite_create(string $kind, int $uses, int $uid, int $by): array
{
    if (!table_exists('beta_invites')) { fail(503, '邀请码功能暂不可用（需要先完成数据库升级）'); }
    if (!isset(beta_kinds()[$kind])) { fail(400, '未知的内测项目'); }
    if ($uses < 1 || $uses > 9999) { fail(400, '可使用次数需为 1~9999'); }
    $uname = '';
    if ($uid > 0) {
        $u = db_one('SELECT id, username FROM `users` WHERE id = ? LIMIT 1', array($uid));
        if ($u === null) { fail(404, '要分配的用户不存在'); }
        $uname = (string)$u['username'];
    }
    $code = beta_code_new($kind);
    $id = db_insert('INSERT INTO `beta_invites` (code, kind, uses_total, uses_used, uid, created_by, created_at)
                     VALUES (?, ?, ?, 0, ?, ?, ?)',
        array($code, $kind, $uses, $uid, $by, now_utc()));
    return array('id' => (int)$id, 'code' => $code, 'kind' => $kind, 'kind_name' => beta_kinds()[$kind],
                 'uses_total' => $uses, 'uses_used' => 0, 'left' => $uses,
                 'uid' => $uid, 'username' => $uname);
}

/** 分页列表：剩余次数与分配账号一并给出 */
function beta_invite_list(int $page, int $size): array
{
    if (!table_exists('beta_invites')) {
        return array('items' => array(), 'total' => 0, 'page' => 1, 'pages' => 0);
    }
    $page = $page < 1 ? 1 : $page;
    $size = $size < 1 ? 20 : ($size > 100 ? 100 : $size);
    $total = (int)db_val('SELECT COUNT(*) FROM `beta_invites`');
    $rows = db_all('SELECT * FROM `beta_invites` ORDER BY id DESC LIMIT ' . $size . ' OFFSET ' . (($page - 1) * $size));

    /* 分配到的账号一次查完，避免每行一次查询；名字以 users 当前值为准 */
    $uids = array();
    foreach ($rows as $r) { if ((int)$r['uid'] > 0) { $uids[(int)$r['uid']] = 1; } }
    $names = array();
    $gone = array();
    if ($uids) {
        $ids = array_keys($uids);
        $ph = implode(',', array_fill(0, count($ids), '?'));
        foreach (db_all('SELECT id, username FROM `users` WHERE id IN (' . $ph . ')', $ids) as $u) {
            $names[(int)$u['id']] = (string)$u['username'];
        }
        foreach ($ids as $id) { if (!isset($names[$id])) { $gone[$id] = 1; } }
    }

    $kinds = beta_kinds();
    $items = array();
    foreach ($rows as $r) {
        $uid = (int)$r['uid'];
        $total_n = (int)$r['uses_total'];
        $used_n  = (int)$r['uses_used'];
        $items[] = array(
            'id'         => (int)$r['id'],
            'code'       => (string)$r['code'],
            'kind'       => (string)$r['kind'],
            'kind_name'  => isset($kinds[$r['kind']]) ? $kinds[$r['kind']] : (string)$r['kind'],
            'uses_total' => $total_n,
            'uses_used'  => $used_n,
            'left'       => max(0, $total_n - $used_n),
            'uid'        => $uid,
            'username'   => $uid > 0 ? (isset($names[$uid]) ? $names[$uid] : '') : '',
            'user_gone'  => ($uid > 0 && isset($gone[$uid])) ? 1 : 0,
            'created'    => (string)$r['created_at'],
            'last_used'  => (string)($r['last_used_at'] ?? ''),
        );
    }
    return array('items' => $items, 'total' => $total, 'page' => $page,
                 'pages' => $total > 0 ? (int)ceil($total / $size) : 0);
}

/** 撤销（删除）一个邀请码；已用次数不受影响，只是之后不能再核销 */
function beta_invite_del(int $id): array
{
    if (!table_exists('beta_invites')) { fail(503, '邀请码功能暂不可用'); }
    $row = db_one('SELECT id, code FROM `beta_invites` WHERE id = ? LIMIT 1', array($id));
    if ($row === null) { fail(404, '邀请码不存在'); }
    db_exec('DELETE FROM `beta_invites` WHERE id = ?', array($id));
    return array('id' => $id, 'code' => (string)$row['code']);
}

/** 只校验不核销：给前端做「先确认再用」的体验 */
function beta_invite_check(string $code, string $kind, int $uid): array
{
    if (!table_exists('beta_invites')) { fail(503, '邀请码功能暂不可用'); }
    $code = trim($code);
    if ($code === '') { fail(400, '请填写邀请码'); }
    if (strlen($code) !== BETA_CODE_LEN) { fail(400, '邀请码是 ' . BETA_CODE_LEN . ' 位字符'); }
    $row = db_one('SELECT * FROM `beta_invites` WHERE code = ? AND kind = ? LIMIT 1', array($code, $kind));
    if ($row === null) { fail(404, '邀请码不存在，或者不属于这个内测项目'); }
    if ((int)$row['uid'] > 0 && (int)$row['uid'] !== $uid) { fail(403, '这个邀请码分配给了其他账号'); }
    $left = (int)$row['uses_total'] - (int)$row['uses_used'];
    if ($left <= 0) { fail(409, '这个邀请码的使用次数已经用完'); }
    return array('kind' => $kind, 'left' => $left, 'uses_total' => (int)$row['uses_total']);
}

/** 核销一次：原子条件更新，并发下不会超发；返回核销后剩余次数 */
function beta_invite_consume(string $code, string $kind, int $uid): array
{
    if (!table_exists('beta_invites')) { fail(503, '邀请码功能暂不可用'); }
    $code = trim($code);
    if ($code === '') { fail(400, '请先填写邀请码'); }
    if (strlen($code) !== BETA_CODE_LEN) { fail(400, '邀请码是 ' . BETA_CODE_LEN . ' 位字符'); }
    $row = db_one('SELECT * FROM `beta_invites` WHERE code = ? AND kind = ? LIMIT 1', array($code, $kind));
    if ($row === null) { fail(404, '邀请码不存在，或者不属于这个内测项目'); }
    if ((int)$row['uid'] > 0 && (int)$row['uid'] !== $uid) { fail(403, '这个邀请码分配给了其他账号'); }
    $n = db_exec('UPDATE `beta_invites` SET uses_used = uses_used + 1, last_used_at = ?
                  WHERE id = ? AND uses_used < uses_total', array(now_utc(), (int)$row['id']));
    if ($n < 1) { fail(409, '这个邀请码的使用次数已经用完'); }
    $left = max(0, (int)$row['uses_total'] - (int)$row['uses_used'] - 1);
    app_log('beta invite used: ' . substr($code, 0, 2) . '… kind=' . $kind . ' uid=' . $uid . ' left=' . $left);
    return array('code' => $code, 'left' => $left, 'uses_total' => (int)$row['uses_total']);
}

/**
 * 改名是否需要邀请码。
 * 前后端共用这一份口径：弹不弹输入框、提交时扣不扣次数，都看它，
 * 不再靠错误文案里有没有「邀请码」三个字来猜。
 * 免码两种：管理员；当前用户名本身不合规（存量账号走引导时不能卡在码上）。
 */
function beta_rename_need(array $ident): array
{
    if ((string)($ident['role'] ?? '') === 'admin') {
        return array('need' => false, 'why' => 'admin');
    }
    $uid = (int)($ident['uid'] ?? 0);
    $u = $uid > 0 ? db_one('SELECT username FROM `users` WHERE id = ? LIMIT 1', array($uid)) : null;
    if ($u === null) { fail(401, '这个账号当前不可用，请重新登录或联系站长'); }
    $old = (string)$u['username'];
    $len = mb_strlen($old, 'UTF-8');
    if (username_has_bad_chars($old) || $len < 2 || $len > 64) {
        return array('need' => false, 'why' => 'badname');
    }
    return array('need' => true, 'why' => 'invite');
}
