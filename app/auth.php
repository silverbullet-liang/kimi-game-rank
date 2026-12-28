<?php
/**
 * 认证：令牌签发/校验、登录注册、游客、管理员验证
 * ------------------------------------------------------------
 * 信任边界：所有规整/校验只在此层执行，前端不可绕过。
 * 侧信道：用户不存在亦执行等价哈希；失败文案统一；恒定时间比较。
 */
declare(strict_types=1);

/* ============================================================
 * 令牌
 * ============================================================ */
function bearer_token(): string
{
    $h = '';
    if (isset($_SERVER['HTTP_AUTHORIZATION'])) { $h = $_SERVER['HTTP_AUTHORIZATION']; }
    elseif (isset($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) { $h = $_SERVER['REDIRECT_HTTP_AUTHORIZATION']; }
    if ($h !== '' && stripos($h, 'bearer ') === 0) { return trim(substr($h, 7)); }
    // 兼容：部分主机不转发 Authorization，用 X-Token 兜底
    if (!empty($_SERVER['HTTP_X_TOKEN'])) { return trim((string)$_SERVER['HTTP_X_TOKEN']); }
    return '';
}

function issue_token(int $uid, string $role, int $ttl): string
{
    return token_encode(array('uid' => $uid, 'role' => $role, 'iat' => time(), 'ttl' => $ttl, 'n' => rand_hex(8)));
}

function issue_user_token(int $uid): string { return issue_token($uid, 'user', (int)cfg('security.token_ttl', 604800)); }
function issue_guest_token(): string
{
    /* 游客令牌有效期下限 30 天：短期令牌会频繁触发续期，
       在受限主机上形成请求放大（表现为「网络连接不稳定」）。 */
    $ttl = (int)cfg('security.guest_token_ttl', 86400);
    if ($ttl < 2592000) { $ttl = 2592000; }
    return issue_token(0, 'guest', $ttl);
}
function issue_admin_token(): string     { return issue_token(0, 'admin', (int)cfg('security.token_ttl', 604800)); }

function issue_subadmin_token(string $username, int $userId): string
{
    return token_encode(array('uid' => $userId, 'role' => 'subadmin', 'sub' => $username, 'iat' => time(),
        'ttl' => (int)cfg('security.token_ttl', 604800), 'n' => rand_hex(8)));
}

function token_blacklist(string $token)
{
    $exp = gmdate('Y-m-d H:i:s', time() + (int)cfg('security.token_ttl', 604800));
    db_exec('INSERT INTO token_blacklist (token_hash, expires_at) VALUES (?, ?) ON DUPLICATE KEY UPDATE expires_at = VALUES(expires_at)',
        array(hash('sha256', $token), $exp));
}

/**
 * 解析并校验当前请求令牌；失败返回 null。
 */
function current_identity()
{
    static $cache = false;
    if ($cache !== false) { return $cache; }

    $tok = bearer_token();
    if ($tok === '') { return $cache = null; }
    try {
        $p = token_decode($tok);
    } catch (Exception $e) {
        return $cache = null;
    }
    if (!isset($p['iat'], $p['ttl'], $p['role'])) { return $cache = null; }
    if ((int)$p['iat'] + (int)$p['ttl'] < time()) { return $cache = null; }

    // 黑名单（容错：库表异常时按「未拉黑」放行，绝不因此让全部接口 500）
    try {
        $blocked = db_val('SELECT 1 FROM token_blacklist WHERE token_hash = ? LIMIT 1', array(hash('sha256', $tok)));
        if ($blocked) { return $cache = null; }
    } catch (Throwable $e) {
        app_log('token_blacklist check failed: ' . $e->getMessage());
    }

    /* 已注销（软删除）账号的既有令牌立即全部失效：注销后不再允许以该身份使用任何接口 */
    if (($p['role'] === 'user' || $p['role'] === 'subadmin') && (int)(isset($p['uid']) ? $p['uid'] : 0) > 0) {
        static $delCache = array();
        $chkUid = (int)$p['uid'];
        if (!array_key_exists($chkUid, $delCache)) {
            try {
                $rDel = db_one('SELECT is_deleted FROM users WHERE id = ? LIMIT 1', array($chkUid));
                $delCache[$chkUid] = ($rDel === null || !empty($rDel['is_deleted'])) ? 1 : 0;
            } catch (Throwable $e) { $delCache[$chkUid] = 0; }
        }
        if (!empty($delCache[$chkUid])) { return $cache = null; }
    }

    $p['token'] = $tok;
    return $cache = $p;
}

/**
 * 身份载荷：把令牌解出的身份整形成前端可直接套用的结构。
 * ------------------------------------------------------------
 * 「启动载荷」与「重新验证」都要这份数据，抽成一处，避免两条链路漂移。
 */
function identity_payload(array $id): array
{
    $data = array('role' => $id['role'], 'uid' => (int)$id['uid']);
    if ($id['role'] === 'user' || $id['role'] === 'subadmin') {
        /* 普通用户与副管理员都有真实用户行：同等待遇（含 CSRF，可发言） */
        $u = current_user_row();
        if ($u === null) { fail(401, '这个账号当前不可用，请重新登录或联系站长'); }
        $data['username'] = (string)$u['username'];
        $data['avatar']   = avatar_uri($u, 80);
        $data['settings'] = user_settings($u);
        $data['csrf']     = csrf_token();
        $data['uid8']     = uid_of_user($u, subadmin_seq_of((int)$u['id']));
        /* 存量用户名可能含换行/装饰字符（规范收紧前注册的）：下发待更新信息，由前端提醒并引导改名 */
        $data['name_fix'] = username_fix_info((string)$u['username'], (int)$u['id'], (string)$data['uid8']);
        if ($id['role'] === 'subadmin') { $data['is_admin'] = true; $data['subadmin'] = true; }
    } elseif ($id['role'] === 'admin') {
        $data['username'] = 'admin';
        $data['avatar']   = identicon_data_uri('admin', 80);
        $data['is_admin'] = true;
        $data['csrf']     = csrf_token();
        $au = current_user_row();
        $data['uid8'] = $au !== null ? uid_of_user($au, 0) : UID_ADMIN;
    } else {
        $data['username'] = '游客';
        $data['avatar']   = identicon_data_uri('guest', 80);
        $data['csrf']     = csrf_token();
    }
    return $data;
}

/** 所有 API 必须携带有效令牌，否则拒绝 */
function require_token(): array
{
    $id = current_identity();
    if ($id === null) { fail(401, '未携带有效登录态，请重新进入'); }
    return $id;
}

/** 必须登录用户（游客拒绝） */
function require_user(): array
{
    $id = require_token();
    if ($id['role'] !== 'user') { fail(403, '先登录一下再操作吧'); }
    return $id;
}

function require_admin(): array
{
    $id = require_token();
    if ($id['role'] !== 'admin') { fail(403, '无管理员权限'); }
    return $id;
}

/** 具备管理后台访问资格（主管理员或副管理员） */
function require_any_admin(): array
{
    $id = require_token();
    if ($id['role'] !== 'admin' && $id['role'] !== 'subadmin') { fail(403, '无后台权限'); }
    return $id;
}

/** 已登录成员（普通用户或管理员）——用于评论/对话等社交功能，游客不通过 */
function require_member(): array
{
    $id = require_token();
    if ($id['role'] !== 'user' && $id['role'] !== 'admin' && $id['role'] !== 'subadmin') { fail(403, '先登录一下再操作吧'); }
    return $id;
}

/**
 * 公开管理人员名单（「关于」页实时展示用）。
 * 只输出用户名与角色标签——不含 UID、凭证、登录记录或任何运营数据，
 * 这条链路专供公开页面，与控制面板的接口互不相干。
 */
function admin_public_list(): array
{
    $out = array();
    $rows = db_all("SELECT username, role FROM users WHERE role IN ('admin','subadmin')
                    ORDER BY (role = 'admin') DESC, id ASC LIMIT 50");
    foreach ($rows as $r) {
        $name = trim((string)$r['username']);
        if ($name === '') { continue; }
        $isAdmin = (string)$r['role'] === 'admin';
        /* 只信 role 字段：查询以外混进来的普通用户不会被当成管理人员展示 */
        if (!$isAdmin && (string)$r['role'] !== 'subadmin') { continue; }
        $out[] = array(
            'name'  => $name,
            'role'  => $isAdmin ? 'admin' : 'subadmin',
            'label' => $isAdmin ? '站长 / 管理员' : '副管理员',
        );
    }
    return $out;
}

/** 副管理员在其列表中的序号（用于分配豹子号；非副管理员返回 0） */
function subadmin_seq_of(int $userId): int
{
    if ($userId <= 0) { return 0; }
    try {
        $row = db_one('SELECT id FROM users WHERE id = ? AND role = ? LIMIT 1', array($userId, 'subadmin'));
        if ($row === null) { return 0; }
        $all = db_admin_all('SELECT user_id FROM sub_admins ORDER BY id ASC');
        foreach ($all as $i => $r) { if ((int)$r['user_id'] === $userId) { return $i + 1; } }
    } catch (Throwable $e) { return 0; }
    return 0;
}

/** 当前操作者在 users 表中的落库 ID（管理员换算为 admin 用户行） */
function actor_uid(array $id): int
{
    if ($id['role'] === 'admin') { return admin_uid(); }
    return (int)$id['uid'];
}

/** 管理员在 users 表中的用户行 ID（迁移时创建） */
function admin_uid(): int
{
    static $uid = null;
    if ($uid !== null) { return $uid; }
    $uid = (int)setting_get('admin_user_id', '0');
    if ($uid <= 0) {
        try {
            $row = db_one('SELECT id FROM users WHERE username_norm = ? LIMIT 1', array('admin'));
            $uid = $row === null ? 0 : (int)$row['id'];
            if ($uid > 0) { setting_set('admin_user_id', (string)$uid); }
        } catch (Throwable $e) { $uid = 0; }
    }
    return $uid;
}

function current_user_row()
{
    $id = current_identity();
    if ($id === null) { return null; }
    if ($id['role'] === 'user' || $id['role'] === 'subadmin') {
        $uid = (int)$id['uid'];
    } elseif ($id['role'] === 'admin') {
        $uid = admin_uid();          // 管理员亦有真实用户行（供评论/对话落库）
    } else {
        return null;
    }
    if ($uid <= 0) { return null; }
    /* 不再把被封停的账号当作「查无此人」：一旦返回 null，身份载荷会以 401 结束，
       用户既登不进来也拿不到封禁信息（连全屏说明都显示不出）。能做什么由 bootstrap
       的封禁守卫统一决定，不在这里拦。 */
    $u = db_one('SELECT * FROM users WHERE id = ? LIMIT 1', array($uid));
    return ($u === null || !empty($u['is_deleted'])) ? null : $u;
}

/**
 * 账号软删除（假删除）：保留账号行与历史作品/评论署名，标记注销并释放唯一占用。
 *  · username 展示名保留，历史署名不变；username_norm 改为唯一注销占位，原名可被重新注册
 *  · 邮箱与邮箱归一值置 NULL（唯一索引允许多个 NULL），email_at 清空，密码哈希替换为随机摘要
 *  · role 降为 user、副管理员关系与已登录设备记录清除；旧令牌由 current_identity() 的 is_deleted 检查拦截
 */
function user_soft_delete(int $uid, array $u): bool
{
    if ($uid <= 0 || !empty($u['is_deleted'])) { return false; }
    $now = now_utc();
    $delNorm = substr('__deleted_' . $uid . '_' . bin2hex(random_bytes(4)), 0, 64);
    $deadHash = hash('sha256', bin2hex(random_bytes(32)) . '|deleted|' . $uid);
    $oldAv = isset($u['avatar_img']) ? (string)$u['avatar_img'] : '';
    $emNorm = isset($u['email_norm']) ? trim((string)$u['email_norm']) : '';

    db_exec('UPDATE users SET is_deleted = 1, deleted_at = ?, role = ?, username_norm = ?, password_hash = ?, email = NULL, email_norm = NULL, email_at = NULL, avatar_img = ? WHERE id = ? AND is_deleted = 0',
        array($now, 'user', $delNorm, $deadHash, '', $uid));

    try { db_exec('DELETE FROM sub_admins WHERE user_id = ?', array($uid)); } catch (Throwable $e) { /* 表不存在时忽略 */ }
    try { db_exec('DELETE FROM login_devices WHERE user_id = ?', array($uid)); } catch (Throwable $e) { /* 表不存在时忽略 */ }
    if ($emNorm !== '') {
        try { db_exec('DELETE FROM email_codes WHERE email_norm = ?', array($emNorm)); } catch (Throwable $e) { /* 忽略 */ }
    }
    if ($oldAv !== '' && function_exists('avatar_delete_file')) {
        try { avatar_delete_file($oldAv); } catch (Throwable $e) { /* 文件清理失败不影响注销 */ }
    }
    return true;
}

/* ============================================================
 * 登录限速
 * ------------------------------------------------------------
 * 双维度计数：IP 与账号各自累计，任一超限即锁。
 * 只看 IP，攻击者拿代理池换个地址就能一直撞同一个账号；
 * 只看账号，一个 IP 又能横扫全站账号。两者都要。
 * login_attempts.user_norm 记录被尝试的账号规整名（管理员通道记为 admin）。
 * ============================================================ */
function login_locked(string $norm = ''): bool
{
    $since = gmdate('Y-m-d H:i:s', time() - (int)cfg('security.login_lock_time', 600));
    $n = (int)db_val('SELECT COUNT(*) FROM login_attempts WHERE ip_hash = ? AND success = 0 AND created_at > ?',
        array(ip_hash(client_ip()), $since));
    if ($n >= (int)cfg('security.login_max_fails', 5)) { return true; }
    if ($norm === '') { return false; }
    $m = (int)db_val('SELECT COUNT(*) FROM login_attempts WHERE user_norm = ? AND success = 0 AND created_at > ?',
        array($norm, $since));
    return $m >= (int)cfg('security.login_account_max_fails', 8);
}

function login_mark(string $ip, bool $success, string $norm = '')
{
    db_exec('INSERT INTO login_attempts (ip_hash, user_norm, success, created_at) VALUES (?, ?, ?, UTC_TIMESTAMP())',
        array(ip_hash($ip), $norm, $success ? 1 : 0));

    /* 多维哨兵：失败按「来源 / 设备 / 全站」三路累计，成功则清掉该来源的账。
       设备维度专抓「换 IP 但设备不变」的撞库——那类流量单个 IP 只试几次，
       只看 IP 永远碰不到登录锁的阈值。 */
    if (function_exists('sen_auth_try')) {
        $__dev = function_exists('discipline_dev_of_request') ? discipline_dev_of_request() : '';
        sen_auth_try();
        if ($success) { sen_auth_ok($__dev); } else { sen_auth_fail((string)$norm, $__dev); }
    }
    if ($success) {
        db_exec('DELETE FROM login_attempts WHERE ip_hash = ? AND success = 0', array(ip_hash($ip)));
        if ($norm !== '') {
            db_exec('DELETE FROM login_attempts WHERE user_norm = ? AND success = 0', array($norm));
        }
    }
}

/* ============================================================
 * 注册 / 登录 / 游客 / 退出
 * ============================================================ */
function user_register(string $username, string $password, string $email = '', string $code = '', bool $crossConsent = false): array
{
    /* 批量注册也是攻击形态（11·14 就是注册灌入）：单来源十分钟连开 5 个号就挡住，
       全站同一时段注册量异常则记一个信号，交给熔断判定。 */
    if (function_exists('sen_bump')) {
        $__iph = sen_ip_hash();
        if (sen_bump('reg', $__iph, 600) >= 8) { sen_pen('reg_ip', $__iph, 1800); }
        sen_bump('reg', 'all', 600);
        if (sen_sum('reg', 'all', 600, 6) >= 150) { sen_pen('reg_all', 'all', 900); }
        if (sen_pen_left('reg_ip', $__iph) > 0) { fail(429, '注册过于频繁，请稍后再试'); }
    }

    $raw = $username;
    $nfc = nfc_normalize($raw);
    $clean = strip_invisible($nfc);
    $norm  = norm_username($raw);

    $len = mb_strlen($clean, 'UTF-8');
    if ($len < 2 || $len > 64) { fail(400, '用户名长度需为 2-64 个字符'); }
    if (username_has_bad_chars($clean)) { fail(400, '用户名不能包含换行或装饰性特殊字符'); }
    $plen = mb_strlen($password, 'UTF-8');
    if ($plen < 8 || $plen > 64) { fail(400, '密码长度需为 8-64 个字符'); }
    if (strpbrk($password, "\0\r\n") !== false) { fail(400, '密码包含非法字符'); }
    if ($norm === '') { fail(400, '用户名不能为空白'); }
    if (is_reserved_name($norm)) { fail(400, '该用户名为系统保留名，不可注册'); }
    if (subadmin_row($norm) !== null) { fail(409, '该用户名为系统保留名，不可注册'); }

    $exists = db_val('SELECT id FROM users WHERE username_norm = ? LIMIT 1', array($norm));
    if ($exists) { fail(409, '这个名字已经有人用了，换一个吧'); }

    /* 用户名也过内容审核（与评论同一套）：只有明确违规才拦，「可能有恶意」放行 */
    $mv = moderate_text($clean, 'username', 0);
    if (empty($mv['ok'])) { fail(400, '该用户名未通过内容审核，请更换'); }

    /* 注册时可选绑定邮箱：码先校验（不消费），账号建成后再落邮箱 ——
       免得出现「号建好了，邮箱却绑不上」的半截状态。 */
    $bindEmail = '';
    if (trim($email) !== '') {
        if (!mail_valid($email)) { fail(400, '邮箱格式看着不太对，请检查一下'); }
        $normMail = mail_norm($email);
        /* 邮箱是否已被占用，对外不给区分信号：与「验证码不正确」同一响应体、
           同一状态码、同一延迟。否则注册接口就是一台邮箱枚举器。 */
        if (db_val('SELECT id FROM users WHERE email_norm = ? LIMIT 1', array($normMail))) {
            timing_delay();
            fail(400, '邮箱验证码不正确或已过期');
        }
        $chk = email_code_check($email, 'bind', $code);
        if (empty($chk['ok'])) { timing_delay(); fail(400, '邮箱验证码不正确或已过期'); }
        $bindEmail = trim($email);
    }

    $registeredAt = now_utc();
    $salt = password_make_salt();
    $hash = password_chain($password, $registeredAt, $salt);

    $uid = db_insert(
        'INSERT INTO users (username, username_norm, password_hash, salt, registered_at, settings, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)',
        array($clean, $norm, $hash, $salt, $registeredAt, json_encode(default_user_settings()), $registeredAt)
    );
    uid_of_user(array('id' => $uid, 'role' => 'user', 'uid8' => ''), 0);   // 注册即分配 8 位 UID
    stats_bump('signups');
    record_visit($uid);

    $boundMail = '';
    if ($bindEmail !== '') {
        try {
            email_bind_apply($uid, $bindEmail);
            email_code_consume($bindEmail, 'bind');
            $boundMail = $bindEmail;
        } catch (Throwable $e) {
            /* 并发下被别人抢先绑走：账号照常可用，提示稍后在「我的」里重试 */
            app_log('register bind failed: ' . $e->getMessage());
        }
    }
    /* 个人信息出境的单独同意：前端不勾选就发不出注册请求，这里只负责留痕。
       列不存在（迁移未跑）时静默跳过，绝不让登记同意这件事挡住宿主注册。 */
    if ($crossConsent) {
        try {
            if (column_exists('users', 'consent_cross_at')) {
                db_exec('UPDATE users SET consent_cross_at = UTC_TIMESTAMP() WHERE id = ? AND consent_cross_at IS NULL', array($uid));
            }
        } catch (Throwable $e) { app_log('consent_cross record failed: ' . $e->getMessage()); }
    }

    return array('uid' => $uid, 'token' => issue_user_token($uid), 'username' => $clean, 'email' => $boundMail);
}

/**
 * 用户名自改：只校验、不落库。
 * 口径与管理员改名完全一致（字符、长度、保留名、唯一性、内容审核），
 * 「可能有恶意」的审核结论不拦截。
 * 拆成「校验 / 落库」两步，是为了让调用方能在两步之间插入内测邀请码核销 ——
 * 校验不过就不该扣次数。
 */
function user_rename_check(int $uid, string $raw): array
{
    $u = db_one('SELECT id, username, role FROM `users` WHERE id = ? LIMIT 1', array($uid));
    if ($u === null) { fail(401, '这个账号当前不可用，请重新登录或联系站长'); }
    $old = (string)$u['username'];
    $clean = strip_invisible(nfc_normalize($raw));
    $norm  = norm_username($clean);
    $len = mb_strlen($clean, 'UTF-8');
    if ($len < 2 || $len > 64) { fail(400, '用户名长度需为 2-64 个字符'); }
    if (username_has_bad_chars($clean)) { fail(400, '用户名不能包含换行或装饰性特殊字符'); }
    if ($norm === '') { fail(400, '用户名不能为空白'); }
    if (is_reserved_name($norm)) { fail(400, '该用户名为系统保留名'); }
    $dup = db_val('SELECT id FROM users WHERE username_norm = ? AND id <> ? LIMIT 1', array($norm, $uid));
    if ($dup) { fail(409, '这个名字已经有人用了，换一个吧'); }
    $changed = $clean !== $old;
    if ($changed) {
        $mv = moderate_text($clean, 'username', $uid);
        if (empty($mv['ok'])) { fail(400, '该用户名未通过内容审核，请更换'); }
    }
    return array('clean' => $clean, 'norm' => $norm, 'old' => $old,
                 'changed' => $changed, 'role' => (string)$u['role']);
}

/** 落库（调用前必须已通过 user_rename_check 且 changed 为真） */
function user_rename_apply(int $uid, array $chk): array
{
    $clean = (string)$chk['clean'];
    $norm  = (string)$chk['norm'];
    db_exec('UPDATE users SET username = ?, username_norm = ? WHERE id = ?', array($clean, $norm, $uid));
    if ((string)$chk['role'] === 'subadmin') {
        try { db_admin_exec('UPDATE sub_admins SET username = ?, username_norm = ? WHERE user_id = ?',
                            array($clean, $norm, $uid)); } catch (Throwable $e) { /* 失败即降级：主表已改，副本下轮同步 */ }
    }
    app_log('user renamed (self): #' . $uid . ' -> ' . $clean);
    return array('username' => $clean, 'old' => (string)$chk['old'], 'changed' => true);
}

/** 自改用户名的便捷包装：校验 + 落库 */
function user_rename_self(int $uid, string $raw): array
{
    $chk = user_rename_check($uid, $raw);
    if (!$chk['changed']) {
        return array('username' => (string)$chk['clean'], 'old' => (string)$chk['old'], 'changed' => false);
    }
    return user_rename_apply($uid, $chk);
}

/**
 * 账号是否开启了登录双重验证。
 * 只有绑定了邮箱才可能开启（没有第二因子就无从验证）。
 */
function user_twofa_enabled($u): bool
{
    if (!is_array($u)) { return false; }
    $s = user_settings($u);
    if (empty($s['twofa'])) { return false; }
    return function_exists('user_email_of') ? (user_email_of((int)$u['id']) !== '') : false;
}

/**
 * 开关双重验证：需要密码确认。
 * 开启的前提是已绑定邮箱；关闭也走同一入口。
 */
/** 校验当前账号密码（敏感操作前置） */
function user_password_ok(int $uid, string $password): bool
{
    if ($password === '') { return false; }
    $u = db_one('SELECT registered_at, salt, password_hash FROM users WHERE id = ? LIMIT 1', array($uid));
    if ($u === null) { return false; }
    return password_verify_chain($password, (string)$u['registered_at'],
                                 (string)$u['salt'], (string)$u['password_hash']);
}

function user_twofa_set(int $uid, bool $on, string $password): array
{
    $u = db_one('SELECT * FROM users WHERE id = ? LIMIT 1', array($uid));
    if ($u === null) { fail(404, '账号不存在'); }
    if (!password_verify_chain($password, (string)$u['registered_at'], (string)$u['salt'], (string)$u['password_hash'])) {
        timing_delay();
        fail(400, '密码不正确');
    }
    if ($on && user_email_of($uid) === '') { fail(400, '请先绑定邮箱，再开启双重验证'); }
    $s = user_settings($u);
    $s['twofa'] = $on ? 1 : 0;
    db_exec('UPDATE users SET settings = ? WHERE id = ?', array(json_encode($s, JSON_UNESCAPED_UNICODE), $uid));
    app_log('twofa ' . ($on ? 'on' : 'off') . ' uid=' . $uid);
    if (function_exists('access_log_put')) {
        access_log_put('twofa_set', 'user:' . $uid, $on ? 'enable' : 'disable', 'ok');
    }
    return array('enabled' => $on);
}

/** 登录成功后的统一收尾：自动解封、记登录、发令牌 */
function login_finish(array $u, bool $skipTwofa = false): array
{
    if (!empty($u['is_deleted'])) { fail(401, '用户名或密码不对，请再核对一下'); }
    if (function_exists('access_log_put')) {
        access_log_put('login', 'user:' . (int)$u['id'], 'role=' . (string)$u['role'], 'ok');
    }
    /* 记住这台设备：通报时可据此一并封停，换 IP 也逃不掉 */
    if (function_exists('discipline_dev_of_request')) {
        $__dev = discipline_dev_of_request();
        if ($__dev !== '' && (int)$u['id'] > 0) { discipline_dev_touch((int)$u['id'], $__dev); }
    }
    /* 双重验证：密码只是第一步。这里不直接发令牌，而是把票据交给浏览器，
       等它拿「票据 + 邮件验证码」回来换。发信失败一律拒绝（不允许绕过）。 */
    if (!$skipTwofa && user_twofa_enabled($u)) {
        $em = user_email_of((int)$u['id']);
        if ($em !== '') {
            $t = email_code_issue_ticket((int)$u['id'], $em, 'zh');
            return array('twofa' => true, 'ticket' => $t['ticket'], 'ttl' => (int)$t['ttl'],
                         'masked' => $t['masked'], 'username' => (string)$u['username']);
        }
    }
    /* 管理员：users 里那一行只用来承载邮箱与设置，身份仍是 admin（凭证在独立库）。
       令牌必须按 admin 签发，否则会变成一个没有后台权限的普通用户。 */
    if ((string)$u['role'] === 'admin') {
        db_exec('UPDATE users SET last_login_at = UTC_TIMESTAMP() WHERE id = ?', array((int)$u['id']));
        stats_bump('logins');
        record_visit((int)$u['id']);
        $__t = issue_admin_token();
        $__k = function_exists('dev_register') ? dev_register((int)$u['id'], $__t) : array('kicked' => array());
        return array('uid' => 0, 'role' => 'admin', 'token' => $__t, 'username' => 'admin',
            'kicked' => $__k['kicked']);
    }

    /* 被封停的账号**允许登录**：登进来才看得到「全屏封禁说明」（处理原因、封禁天数、
       解封时间，以及「切换账号登录」），其余功能由 bootstrap 的封禁守卫统一拒绝。 */
    if ((int)$u['is_banned'] === 1 && function_exists('discipline_auto_unban')) {
        discipline_auto_unban((int)$u['id']);     // 已到期就顺手解除，不必等人工
    }
    db_exec('UPDATE users SET last_login_at = UTC_TIMESTAMP() WHERE id = ?', array((int)$u['id']));
    stats_bump('logins');
    record_visit((int)$u['id']);
    if ((string)$u['role'] === 'subadmin') {
        $__t = issue_subadmin_token((string)$u['username'], (int)$u['id']);
        $__k = function_exists('dev_register') ? dev_register((int)$u['id'], $__t) : array('kicked' => array());
        return array('uid' => (int)$u['id'], 'role' => 'subadmin', 'token' => $__t,
            'username' => (string)$u['username'], 'kicked' => $__k['kicked']);
    }
    $__t = issue_user_token((int)$u['id']);
    $__k = function_exists('dev_register') ? dev_register((int)$u['id'], $__t) : array('kicked' => array());
    return array('uid' => (int)$u['id'], 'role' => 'user', 'token' => $__t,
        'username' => (string)$u['username'], 'kicked' => $__k['kicked']);
}

/**
 * 双重验证第二步：票据 + 验证码换令牌。
 * 票据一次性，用过即删；错 5 次整张作废。
 */
function user_login_2fa(string $ticket, string $code): array
{
    $ip = client_ip();
    $chk = email_code_check_ticket($ticket, $code);
    if (empty($chk['ok'])) {
        login_mark($ip, false, '2fa');
        timing_delay();
        $map = array('expired' => '验证码已过期，请重新登录',
            'too_many_tries' => '错误次数过多，请重新登录',
            'no_ticket' => '验证已失效，请重新登录',
            'bad_code' => '请输入 6 位验证码',
            'wrong_code' => '验证码不正确');
        fail(401, isset($map[$chk['reason']]) ? $map[$chk['reason']] : '验证码不正确');
    }
    $uid = (int)$chk['row']['user_id'];
    $u = db_one('SELECT * FROM users WHERE id = ? LIMIT 1', array($uid));
    if ($u === null) { fail(401, '验证码不正确'); }
    db_exec('DELETE FROM email_codes WHERE id = ?', array((int)$chk['row']['id']));
    login_mark($ip, true, '2fa');
    app_log('2fa passed uid=' . $uid);
    return login_finish($u, true);
}

function user_login(string $identifier, string $password): array
{
    $raw = trim($identifier);
    $ip  = client_ip();

    /* 哨兵已判定这个来源 / 这台设备在撞登录：直接拒绝，不再往下算密码 */
    if (function_exists('sen_login_blocked')) {
        $__sen = sen_login_blocked();
        if (!empty($__sen['block'])) {
            timing_delay();
            fail(429, '尝试过于频繁，请稍后再试');
        }
    }

    /* 限速键：邮箱按归一邮箱计，其余按用户名规整值计 —— 同一账号换写法也落进同一个桶 */
    $key = (strpos($raw, '@') !== false) ? mail_norm($raw) : norm_username($raw);
    if (login_locked($key)) {
        timing_delay();
        fail(429, '登录尝试过于频繁，请稍后再试');
    }

    // 管理员统一通道：用户名规整后为 admin 时走独立库验证
    if (norm_username($raw) === 'admin') {
        $ok = admin_verify($password);
        login_mark($ip, $ok, 'admin');
        if (!$ok) { timing_delay(); fail(401, '用户名或密码不对，请再核对一下'); }
        /* 管理员在 users 表里也有一行（承载邮箱与设置）：有这一行就统一走登录收尾，
           这样双重验证对管理员同样生效；没有则退回「只验密码」。 */
        $aUid = admin_uid();
        $aRow = $aUid > 0 ? db_one('SELECT * FROM users WHERE id = ? LIMIT 1', array($aUid)) : null;
        if ($aRow !== null) {
            $aRow['role'] = 'admin';
            return login_finish($aRow);
        }
        stats_bump('logins');
        return array('uid' => 0, 'role' => 'admin', 'token' => issue_admin_token(), 'username' => 'admin');
    }

    /* 普通用户与副管理员同一通道：同一张表、同一套密码链路。
       副管理员仅是 users.role 标记，登录凭证与其原密码完全一致；
       只有总管理员（admin）的凭证存放在独立数据库。
       账号写法支持 UID / 用户名 / 邮箱三种。 */
    $u = user_row_by_identifier($raw);
    if ($u === null) {
        // 恒定路径：用哑值跑完整链路，避免用户存在性时序泄露
        password_chain($password, '1970-01-01 00:00:00', str_repeat('0', 32));
        login_mark($ip, false, $key);
        timing_delay();
        fail(401, '用户名或密码不对，请再核对一下');
    }
    $ok = password_verify_chain($password, (string)$u['registered_at'], (string)$u['salt'], (string)$u['password_hash']);
    login_mark($ip, $ok, $key);
    if (!$ok) { timing_delay(); fail(401, '用户名或密码不对，请再核对一下'); }
    return login_finish($u);
}

/* 人机验证失败时判断「是不是密码本来就错了」：只读校验，不记账、不签令牌。
   这样用户输入错密码时看到的是「用户名或密码错误」，而不是被验证提示盖掉。
   注意它不替代人机验证 —— 密码正确的人仍会被挡在验证这一关。 */
function login_credential_wrong(string $identifier, string $password): bool
{
    $raw = trim($identifier);
    if (norm_username($raw) === 'admin') { return !admin_verify($password); }
    $u = user_row_by_identifier($raw);
    if ($u === null) {
        password_chain($password, '1970-01-01 00:00:00', str_repeat('0', 32));
        return true;
    }
    return !password_verify_chain($password, (string)$u['registered_at'], (string)$u['salt'], (string)$u['password_hash']);
}

function guest_enter(): array
{
    return array('uid' => 0, 'role' => 'guest', 'token' => issue_guest_token(), 'username' => '游客');
}

function user_logout()
{
    $tok = bearer_token();
    if ($tok !== '') { token_blacklist($tok); }
}

/* ============================================================
 * 管理员验证（独立库 + 加盐慢哈希 + 恒定时间）
 * ------------------------------------------------------------
 * 凭据不是密钥原文，而是原文的 sha256（64 位小写 hex）——它才是真正的密码。
 * 存储层再对该凭据做加盐慢哈希，因此：
 *   · 库里不再有明文，被拖库也只能看到 bcrypt 串
 *   · 输入仍是那串 64 位 hex，与改造前完全一致，升级无感
 * 若表里还是老结构（只有明文列），自动退回旧逻辑，不会把人挡在门外。
 * ============================================================ */
function admin_verify(string $inputKey): bool
{
    $given = strtolower(trim($inputKey));
    if ($given === '') { return false; }

    $dummy = '$2y$10$' . str_repeat('.', 53);

    /* 慢哈希列可能尚未就绪（迁移未跑完）：先按新结构查，失败再按旧结构查。
       绝不能因为一个列不存在，就把管理员挡在门外。 */
    $row = null;
    try {
        $row = db_admin_one(
            'SELECT secret_hash, secret_plaintext FROM admin_credentials WHERE username = ? LIMIT 1',
            array('admin')
        );
        $hasHashCol = true;
    } catch (Throwable $e) {
        $hasHashCol = false;
        try {
            $row = db_admin_one(
                'SELECT secret_plaintext FROM admin_credentials WHERE username = ? LIMIT 1',
                array('admin')
            );
        } catch (Throwable $e2) {
            app_log('admin_verify DB error: ' . $e2->getMessage());
            password_verify($given, $dummy);   // 走满链路，保持时序一致
            return false;
        }
    }

    if ($row === null) {
        password_verify($given, $dummy);
        return false;
    }

    /* ① 新格式：对「凭据」的加盐慢哈希 */
    if ($hasHashCol && !empty($row['secret_hash'])) {
        return password_verify($given, (string)$row['secret_hash']);
    }

    /* ② 过渡：结构未升级，仍按旧口径比对（恒定时间） */
    $plain = (string)$row['secret_plaintext'];
    if ($plain === '') {
        /* 明文已被清空、哈希列却读不到：说明结构处于中间态，拒绝并留痕 */
        app_log('admin_verify: credential in transitional state');
        password_verify($given, $dummy);
        return false;
    }
    return hash_equals(hash('sha256', $plain), $given);
}

/** 凭据 = 密钥原文的 sha256（64 位小写十六进制），即真正的管理员密码 */
function admin_credential_of(string $secretRaw): string
{
    return hash('sha256', $secretRaw);
}

/* ============================================================
 * 副管理员
 * ============================================================ */
function subadmin_row(string $normName)
{
    try {
        return db_admin_one('SELECT * FROM sub_admins WHERE username_norm = ? LIMIT 1', array($normName));
    } catch (Throwable $e) {
        return null;
    }
}

/**
 * 设立副管理员：支持「升级现有用户」与「新建账号」两种路径。
 * - 升级现有用户：**不改密码**，原密码继续可用；role 改为 subadmin，UID 换豹子号，数据全部保留
 * - 新建账号：需设置初始密码（走普通用户密码链路存储，同样用密码登录）
 * - 若传入 $secret 且目标已有密码 → 视为「重置密码」（用于修复早期密钥模式账号）
 * 登录方式：统一「用户名 + 密码」；只有总管理员的凭证存于独立数据库。
 */
function subadmin_create(string $username, string $secret = ''): array
{
    $secret = trim($secret);
    if ($secret !== '') {
        if (mb_strlen($secret, 'UTF-8') < 8) { fail(400, '密码至少 8 位'); }
        if (mb_strlen($secret, 'UTF-8') > 64) { fail(400, '密码最长 64 位'); }
    }

    $clean = trim(nfc_normalize($username));
    if ($clean === '') { fail(400, '用户名不能为空'); }
    if (mb_strlen($clean, 'UTF-8') > 64) { fail(400, '用户名最长 64 字符'); }
    $norm = norm_username($clean);
    if ($norm === '') { fail(400, '用户名无效（仅含空格或不可打印字符）'); }
    if ($norm === 'admin' || is_reserved_name($norm)) { fail(400, '该名称为系统保留名'); }

    $ts = now_utc();
    $existing = db_one('SELECT * FROM users WHERE username_norm = ? LIMIT 1', array($norm));

    if ($existing !== null) {
        /* ---------- 升级现有用户：密码保持不变 ---------- */
        if ((string)$existing['role'] === 'admin') { fail(400, '管理员账号不可转为副管理员'); }
        $userId = (int)$existing['id'];
        $mode = 'promoted';
        $clean = (string)$existing['username'];

        if ($secret !== '') {
            /* 仅当显式提供密码时才重置（用于修复早期密钥模式账号） */
            $salt = password_make_salt();
            db_exec('UPDATE users SET password_hash = ?, salt = ? WHERE id = ?',
                array(password_chain($secret, (string)$existing['registered_at'], $salt), $salt, $userId));
            $mode = 'promoted_resetpwd';
        }
    } else {
        /* ---------- 新建账号：必须设置初始密码 ---------- */
        if ($secret === '') { fail(400, '该用户名尚未注册，请为其设置一个初始密码（至少 8 位）'); }
        $userId = db_insert(
            'INSERT INTO users (username, username_norm, role, password_hash, salt, registered_at, settings, created_at)
             VALUES (?,?,?,?,?,?,?,?)',
            array($clean, $norm, 'subadmin', password_chain($secret, $ts, password_make_salt()), password_make_salt(),
                  $ts, json_encode(default_user_settings()), $ts)
        );
        $mode = 'created';
    }

    /* 设立登记（独立库仅作记录，不再存登录凭证；凭证统一在 users 表） */
    if (subadmin_row($norm) === null) {
        db_admin_exec(
            'INSERT INTO sub_admins (username, username_norm, user_id, secret_plaintext, created_at) VALUES (?,?,?,?,?)',
            array($clean, $norm, $userId, '', $ts)
        );
    }

    /* 角色 + 豹子号 UID */
    db_exec("UPDATE users SET role = 'subadmin' WHERE id = ?", array($userId));
    $seq = 1;
    try { $seq = max(1, count(db_admin_all('SELECT id FROM sub_admins'))); } catch (Throwable $e) { $seq = 1; }
    $pool = uid_babao_pool();
    $uid8 = '';
    foreach ($pool as $cand) {
        if (!uid_taken($cand, $userId)) { $uid8 = $cand; break; }
    }
    if ($uid8 === '') { $uid8 = uid_assign($userId, 'subadmin', $seq); }
    db_exec('UPDATE users SET uid8 = ? WHERE id = ?', array($uid8, $userId));

    app_log('subadmin ' . $mode . ': ' . $norm . ' (uid=' . $userId . ', uid8=' . $uid8 . ')');
    return array(
        'id' => $userId, 'user_id' => $userId, 'username' => $clean,
        'uid8' => $uid8, 'mode' => $mode,
    );
}

/** 取消副管理员身份（降级为普通用户，**保留全部数据**） */
function subadmin_demote(int $subId): bool
{
    $row = db_admin_one('SELECT * FROM sub_admins WHERE id = ? LIMIT 1', array($subId));
    if ($row === null) { return false; }
    $uid = (int)$row['user_id'];
    db_admin_exec('DELETE FROM sub_admins WHERE id = ?', array($subId));

    if ($uid > 0) {
        db_exec("UPDATE users SET role = 'user' WHERE id = ?", array($uid));
        /* UID 换回普通计算值（豹子号归还池中） */
        $fallback = '';
        for ($k = 0; $k < 12; $k++) {
            $cand = uid_encode($uid + $k * 50000000);
            if (!uid_is_babao($cand) && !uid_taken($cand, $uid)) { $fallback = $cand; break; }
        }
        if ($fallback === '') { $fallback = uid_encode($uid); }
        db_exec('UPDATE users SET uid8 = ? WHERE id = ?', array($fallback, $uid));
    }
    app_log('subadmin demoted: ' . (string)$row['username_norm']);
    return true;
}

/** 删除副管理员（连同其主库用户行） */
function subadmin_delete(int $id): bool
{
    $row = db_admin_one('SELECT * FROM sub_admins WHERE id = ? LIMIT 1', array($id));
    if ($row === null) { return false; }
    db_admin_exec('DELETE FROM sub_admins WHERE id = ?', array($id));
    $uid = (int)$row['user_id'];
    if ($uid > 0) {
        db_exec('DELETE FROM comments WHERE user_id = ?', array($uid));
        db_exec('DELETE FROM comment_votes WHERE user_id = ?', array($uid));
        db_exec('DELETE FROM work_votes WHERE user_id = ?', array($uid));
        db_exec('DELETE FROM messages WHERE user_id = ?', array($uid));
        db_exec('DELETE FROM ai_messages WHERE user_id = ?', array($uid));
        db_exec('DELETE FROM ai_usage WHERE user_id = ?', array($uid));
        db_exec('DELETE FROM feedback WHERE user_id = ?', array($uid));
        db_exec('DELETE FROM users WHERE id = ?', array($uid));
    }
    app_log('subadmin deleted: ' . $row['username_norm']);
    return true;
}

/* ============================================================
 * 访问记录 / 用户设置
 * ============================================================ */
function default_user_settings(): array
{
    return array(
        'notify'     => 1,
        'ip_record'  => 1,
        'glass_mode' => cfg('glass.default_mode', 'css'),
        'theme'      => 'light',
        'accent'     => cfg('glass.default_accent', 'blue-purple'),
        'search_ai'  => 1,     // 搜索结果页的 AI 总结卡片（站点承担额度，与个人额度无关）
        'avatar_levels' => 2,  // 5×5  identicon 的前景配色阶数（1–4）
    );
}

function user_settings($u): array
{
    $base = default_user_settings();
    if ($u === null || empty($u['settings'])) { return $base; }
    $s = json_decode((string)$u['settings'], true);
    return is_array($s) ? array_merge($base, $s) : $base;
}

function record_visit(int $uid)
{
    if ($uid <= 0) { return; }
    $u = db_one('SELECT settings FROM users WHERE id = ?', array($uid));
    $st = user_settings($u);
    if (empty($st['ip_record'])) { return; }

    try {
        $ip = client_ip();
        $info = ip_lookup($ip);                 // 走缓存
        $loc = isset($info['location']) ? (string)$info['location'] : '';
        list($co, $pr, $ci) = ip_fields($info);
        $masked = mask_ip($ip);
        $fp = function_exists('discipline_ip_hash') ? discipline_ip_hash($ip) : '';
        try {
            /* 结构化列：统计直接按列分组，不再从拼接串里猜省市；
               ip_hash 是不可逆指纹，仅用于违纪封禁的匹配，不保留明文。 */
            db_exec('INSERT INTO user_visits (user_id, ip_masked, ip_hash, location, country, province, city, created_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())',
                array($uid, $masked, $fp, mb_substr($loc, 0, 128, 'UTF-8'),
                      mb_substr($co, 0, 32, 'UTF-8'), mb_substr($pr, 0, 32, 'UTF-8'), mb_substr($ci, 0, 32, 'UTF-8')));
        } catch (Throwable $e2) {
            /* 结构尚未升级时退回旧写法，保证访问记录不丢 */
            db_exec('INSERT INTO user_visits (user_id, ip_masked, location, created_at) VALUES (?, ?, ?, UTC_TIMESTAMP())',
                array($uid, $masked, mb_substr($loc, 0, 128, 'UTF-8')));
        }
    } catch (Throwable $e) {
        app_log('record_visit failed: ' . $e->getMessage());   // 访问记录失败不影响登录
    }
}
