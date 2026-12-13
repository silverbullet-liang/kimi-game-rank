<?php
/**
 * API：认证
 * actions: csrf | guest | register | login | logout | verify | heartbeat
 */
declare(strict_types=1);

require_once dirname(__DIR__) . '/app/bootstrap.php';

$action = param_str('action', $_SERVER['REQUEST_METHOD'] === 'POST' ? '' : 'csrf');

switch ($action) {

    /* 获取 CSRF 令牌（页面初始化调用） */
    case 'csrf':
        ok(array('csrf' => csrf_token()));
        break;

    /* 以游客身份进入 */
    case 'guest':
        csrf_verify();
        $g = guest_enter();
        ok(array('token' => $g['token'], 'role' => 'guest', 'username' => '游客'));
        break;

    /* 注册 */
    case 'register':
        csrf_verify();
        /* 已被封停的来源 / 账号：只能登录（登录后由全屏封禁说明接管），不给注册新号绕过的口子。
           若其定位显示与封禁锚点相距很远，discipline_visitor_blocked() 会放行（同 IP 不同人）。 */
        if (function_exists('discipline_visitor_blocked') && discipline_visitor_blocked()) {
            fail(403, '当前来源已被限制，无法注册新账号');
        }
        /* 来源地址必须是可在公网路由的地址。
           2026-11-14 的攻击者用 RFC 5737 文档段与 RFC 1918 私网注册账号，探测本站是否把伪造来源当真；
           能骗过一次就能靠伪造绕开 IP 封禁，所以在入口直接拒绝。 */
        if (!ip_is_routable(client_ip())) {
            app_log('register rejected: unreserved source ' . client_ip());
            fail(403, '当前来源无法识别，请检查网络后重试');
        }
        captcha_guard();          // 人机验证：登录与注册都要过这道门
        /* 全站闸门：单 IP 的 10 次/小时拦不住「一个账号换一个 IP」的代理池。
           正常日注册量是个位数到几十，30 次/小时不会误伤真人，但把「无限 IP」这条路压成硬上限。 */
        if (!rate_limit('reg_global', 30, 3600)) {
            app_log('register rejected: global quota');
            fail(429, '注册过于频繁，请稍后再试');
        }
        if (!rate_limit('reg_' . ip_hash(client_ip()), 10, 3600)) { fail(429, '注册过于频繁，请稍后再试'); }
        cooldown_guard('register');
        $r = user_register(param_str('username'), param_str('password'), param_str('email', ''), param_str('code', ''),
            (int)param('cross_consent', 0) === 1);
        ok(array('token' => $r['token'], 'role' => 'user', 'uid' => $r['uid'], 'username' => $r['username'],
                 'email' => $r['email']),
           $r['email'] !== '' ? '注册成功，邮箱已绑定' : '注册成功');
        break;

    /* 注册前给邮箱发码（此时还没有账号，因此不带令牌；限速比登录更严） */
    case 'reg_send':
        csrf_verify();
        if (!rate_limit('mail_reg_' . ip_hash(client_ip()), 8, 3600)) { fail(429, '请求过于频繁，请稍后再试'); }
        $sent = email_code_send(param_str('email'), 'bind', 0, param_str('lang', 'zh'));
        ok(array('ttl' => isset($sent['ttl']) ? (int)$sent['ttl'] : email_code_ttl()), '验证码已发送');
        break;

    /* 登录（管理员与普通用户统一通道）：UID / 用户名 / 邮箱 + 密码 */
    case 'login':
        csrf_verify();
        if (!ip_is_routable(client_ip())) {
            app_log('login rejected: unreserved source ' . client_ip());
            fail(403, '当前来源无法识别，请检查网络后重试');
        }
        $ident = param_str('identifier', '');
        if ($ident === '') { $ident = param_str('username', ''); }   // 旧客户端字段名
        $loginPwd = param_str('password', '');
        captcha_guard('login', $ident, $loginPwd);   // 人机验证：登录与注册都要过这道门
        $r = user_login($ident, $loginPwd);
        /* 硬门：封停的账号或设备一律不签发令牌 —— 登录入口就挡住，不必等进了站再拦。
           设备维度不吃 IP 变更：换网络、换号段都不影响。 */
        if (function_exists('discipline_login_blocked') && discipline_login_blocked((int)($r['uid'] ?? 0))) {
            timing_delay();
            fail(403, '该账号或设备已被封停，无法登录');
        }
        /* 开启双重验证的账号：密码通过只是第一步，令牌要等邮件验证码回来才发 */
        if (!empty($r['twofa'])) { ok($r, '请输入邮箱验证码'); break; }
        ok(array('token' => $r['token'], 'role' => $r['role'], 'uid' => $r['uid'], 'username' => $r['username']));
        break;

    /* 双重验证第二步：票据 + 验证码 → 令牌 */
    case 'login_2fa':
        csrf_verify();
        captcha_guard();
        $r = user_login_2fa(param_str('ticket'), param_str('code'));
        if (function_exists('discipline_login_blocked') && discipline_login_blocked((int)($r['uid'] ?? 0))) {
            timing_delay();
            fail(403, '该账号或设备已被封停，无法登录');
        }
        ok(array('token' => $r['token'], 'role' => $r['role'], 'uid' => $r['uid'], 'username' => $r['username']));

    /* 邮箱验证码登录 · 第一步：发码 */
    case 'login_send':
        csrf_verify();
        /* 发码不设人机验证：同 IP 每 30 分钟 10 次、同邮箱 60 秒一条已足够拦住刷量，
           而一次验证码登录要多过一次验证太折腾。真正换令牌的 login_code 仍然要过。 */
        if (!rate_limit('mail_login_' . ip_hash(client_ip()), 10, 1800)) { fail(429, '请求过于频繁，请稍后再试'); }
        $sent = email_code_send(param_str('email'), 'login', 0, param_str('lang', 'zh'));
        /* 不区分「邮箱未注册」与「已发送」：统一措辞，避免被拿来探测账号 */
        ok(array('ttl' => isset($sent['ttl']) ? (int)$sent['ttl'] : email_code_ttl()),
           '如果该邮箱已绑定账号，验证码已发出');
        break;

    /* 邮箱验证码登录 · 第二步：用码换令牌 */
    case 'login_code':
        csrf_verify();
        captcha_guard();
        $r = user_login_by_code(param_str('email'), param_str('code'));
        ok(array('token' => $r['token'], 'role' => $r['role'], 'uid' => $r['uid'], 'username' => $r['username']));
        break;

    /* 退出登录 */
    case 'logout':
        require_token();
        csrf_verify();
        user_logout();
        ok(null, '已退出');
        break;

    /* 用户自行更新用户名：内测功能，需要邀请码。
       免码的两种情况：管理员（对自己的账号负责）；当前用户名本身不合规
       （属于必须修正的存量数据，不该因为没码而卡死在引导里）。 */
    case 'rename': {
        $id = require_token();
        if (!in_array((string)$id['role'], array('user', 'subadmin', 'admin'), true)) { fail(403, '先登录一下再操作吧'); }
        csrf_verify();
        if (!rate_limit('ren_' . (int)$id['uid'], 5, 3600)) { fail(429, '改名过于频繁，请稍后再试'); }
        /* 管理员令牌的 uid 是 0（管理员身份走 admin_uid()），拿 0 去查用户
           会 401「账号不可用」，前端收到 401 又清掉令牌 —— 表现为「改名必掉登录态」。
           统一从真实用户行取 uid：普通用户与管理员都能落到自己的行上。 */
        $me = current_user_row();
        if ($me === null) { fail(401, '这个账号当前不可用，请重新登录或联系站长'); }
        $uid = (int)$me['id'];
        /* 管理员身份按 uid 固化：admin_uid() 缺设置时会按「admin」这个名字回查，
           管理员一旦把自己改走，回查就落空 —— 权限会整体失效。改名前先钉住 uid。 */
        if ((string)$id['role'] === 'admin') { setting_set('admin_user_id', (string)$uid); }
        $chk = user_rename_check($uid, param_str('username', ''));
        if (!$chk['changed']) {
            ok(array('username' => $chk['clean'], 'old' => $chk['old']), '名字没有变化');
        }
        $need = beta_rename_need($id);
        if ($need['need']) {
            $code = (string)param_str('code', '');
            if ($code === '') { fail(428, '请先填写邀请码'); }
            $used = beta_invite_consume($code, 'rename', $uid);
            app_log('rename via invite: uid=' . $uid . ' left=' . $used['left']);
        }
        $r = user_rename_apply($uid, $chk);
        ok(array('username' => $r['username'], 'old' => $r['old']), '用户名已更新');
        break;
    }

    /* 每次打开网页的后端重新验证 */
    case 'verify':
        $id = current_identity();
        if ($id === null) { fail(401, '登录状态已失效，请重新登录'); }
        ok(identity_payload($id));
        break;

    default:
        fail(400, '这个操作暂不支持，请刷新页面后再试');
}
