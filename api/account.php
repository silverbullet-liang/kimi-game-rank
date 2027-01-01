<?php
declare(strict_types=1);
/**
 * API：账号设置（邮箱绑定 / 换绑）
 * actions: email_state | email_send | email_bind
 *
 * 绑定流程两步：
 *   1) email_send  {email, lang}      → 校验格式与占用，发 6 位验证码（两分钟）
 *   2) email_bind  {email, code}      → 校验通过即写入，旧邮箱自动被覆盖
 * 一个邮箱只能属于一个账号：先查一次给友好提示，数据库唯一索引兜住并发。
 */
require_once dirname(__DIR__) . '/app/bootstrap.php';

$action = param_str('action', 'email_state');
$id = require_token();
/* 只拦游客。管理员与副管理员同样可以绑邮箱、开双重验证 ——
   他们在 users 表里各有一行，actor_uid() 会把 admin 的 uid=0 映射到那一行。 */
if ((string)$id['role'] === 'guest') { fail(403, '先登录一下再操作吧'); }
$uid = actor_uid($id);
if ($uid <= 0) { fail(403, '该账号暂不支持邮箱功能'); }

switch ($action) {

    case 'email_state': {
        $e = user_email_of($uid);
        $at = '';
        if ($e !== '' && email_ready()) {
            $r = db_one('SELECT email_at FROM users WHERE id = ? LIMIT 1', array($uid));
            $at = ($r !== null && !empty($r['email_at'])) ? (string)$r['email_at'] : '';
        }
        ok(array('ready' => email_ready(), 'email' => $e,
                 'masked' => $e !== '' ? mail_mask($e) : '', 'at' => $at,
                 'gravatar' => ($e !== '' && function_exists('uapis_gravatar_url')) ? uapis_gravatar_url($e, 64) : ''));
        break;
    }

    case 'email_send': {
        csrf_verify();
        if (!rate_limit('mail_bind_' . $uid, 8, 3600)) { fail(429, '操作过于频繁，请稍后再试'); }
        $r = email_code_send(param_str('email'), 'bind', $uid, param_str('lang', 'zh'));
        ok(array('ttl' => isset($r['ttl']) ? (int)$r['ttl'] : email_code_ttl()), '验证码已发送');
        break;
    }

    case 'email_bind': {
        csrf_verify();
        $email = param_str('email');
        $code = param_str('code');
        $chk = email_code_check($email, 'bind', $code, $uid);
        if (empty($chk['ok'])) {
            $map = array(
                'expired'        => '验证码已过期，请重新获取',
                'too_many_tries' => '错误次数过多，请重新获取验证码',
                'wrong_code'     => '验证码不正确',
                'no_code'        => '验证码不正确',
                'bad_code'       => '请输入 6 位验证码',
                'not_ready'      => '邮箱功能暂未开放',
                'not_owner'      => '验证码不正确',
            );
            fail(400, isset($map[$chk['reason']]) ? $map[$chk['reason']] : '验证码不正确');
        }
        $res = email_bind_apply($uid, $email);
        email_code_consume($email, 'bind', $code);
        ok($res, '邮箱已绑定');
        break;
    }

    /* 解绑邮箱：必须确认当前密码。
       早期为省事不做任何校验，结果是「拿到一条登录凭证即可解绑，并顺手关掉双重验证」，
       还会连带清空该账号的验证码记录 —— 等于给接管者递上抹痕工具。 */
    case 'email_unbind': {
        csrf_verify();
        if (!rate_limit('unbind_' . $uid, 5, 3600)) { fail(429, '操作过于频繁，请稍后再试'); }
        if (!user_password_ok($uid, param_str('password', ''))) {
            timing_delay();
            access_log_put('email_unbind', 'user:' . $uid, 'password mismatch', 'deny');
            fail(403, '密码不正确');
        }
        $cur = user_email_of($uid);
        if ($cur === '') { ok(array('email' => '', 'twofa' => false, 'twofa_off' => false), '当前未绑定邮箱'); break; }
        db_exec('UPDATE users SET email = NULL, email_norm = NULL, email_at = NULL WHERE id = ?', array($uid));
        $u = db_one('SELECT * FROM users WHERE id = ? LIMIT 1', array($uid));
        $st = user_settings($u);
        $off = false;
        if (!empty($st['twofa'])) {
            $st['twofa'] = 0;
            db_exec('UPDATE users SET settings = ? WHERE id = ?',
                array(json_encode($st, JSON_UNESCAPED_UNICODE), $uid));
            $off = true;
        }
        /* 该账号的未用验证码与票据一并作废 */
        db_exec('DELETE FROM email_codes WHERE user_id = ?', array($uid));
        access_log_put('email_unbind', 'user:' . $uid,
            'twofa_off=' . ($off ? '1' : '0') . ' email_set=1', 'ok');
        ok(array('email' => '', 'twofa' => false, 'twofa_off' => $off),
           $off ? '邮箱已解绑，登录双重验证已关闭' : '邮箱已解绑');
        break;
    }

    /* 双重验证：状态 + 开关（开关需要密码确认；开启前必须先绑邮箱） */
    case 'twofa_state': {
        $u = db_one('SELECT * FROM users WHERE id = ? LIMIT 1', array($uid));
        $s = user_settings($u);
        ok(array('enabled' => !empty($s['twofa']), 'email' => user_email_of($uid),
                 'ready' => email_ready() && user_email_of($uid) !== ''));
        break;
    }

    case 'twofa_set': {
        csrf_verify();
        if (!rate_limit('twofa_' . $uid, 10, 3600)) { fail(429, '操作过于频繁，请稍后再试'); }
        $on = (int)param_str('on', '0') === 1;
        $r = user_twofa_set($uid, $on, param_str('password', ''));
        ok($r, $on ? '已开启登录双重验证' : '已关闭登录双重验证');
        break;
    }

    /* 上传自定义头像：data URL base64，服务端裁方重编码 */
    case 'avatar_upload': {
        csrf_verify();
        if (!rate_limit('avatar_up_' . $uid, 20, 3600)) { fail(429, '换头像太频繁了，请稍后再试'); }
        $u = current_user_row();
        if ($u === null || !empty($u['is_deleted'])) { fail(401, '登录状态已失效，请重新登录'); }
        if (!column_exists('users', 'avatar_img')) { fail(503, '功能升级中，请稍后再试'); }
        $res = avatar_upload_save($uid, param_str('data', ''), (string)$u['avatar_img']);
        ok($res, '头像已更新');
        break;
    }

    /* 随机换一款几何头像（写 settings.avatar_key；若当前是上传图则切回几何头像） */
    case 'avatar_random': {
        csrf_verify();
        if (!rate_limit('avatar_rnd_' . $uid, 60, 3600)) { fail(429, '换得太快了，歇几秒再试'); }
        $u = current_user_row();
        if ($u === null || !empty($u['is_deleted'])) { fail(401, '登录状态已失效，请重新登录'); }
        $st = user_settings($u);
        $st['avatar_key'] = hash('sha256', 'pick|' . $uid . '|' . bin2hex(random_bytes(16)));
        $oldAv = isset($u['avatar_img']) ? (string)$u['avatar_img'] : '';
        db_exec('UPDATE users SET settings = ?, avatar_img = ? WHERE id = ?', array(json_encode($st, JSON_UNESCAPED_UNICODE), '', $uid));
        if ($oldAv !== '') { avatar_delete_file($oldAv); }
        $lv = avatar_levels_of($st + $u);
        $uri = 'data:image/svg+xml;base64,' . base64_encode(avatar_svg($st['avatar_key'], 96, $lv));
        ok(array('avatar' => $uri), '已换了一款新头像');
        break;
    }

    /* 清除自定义上传头像，回到几何默认头像 */
    case 'avatar_reset': {
        csrf_verify();
        $u = current_user_row();
        if ($u === null || !empty($u['is_deleted'])) { fail(401, '登录状态已失效，请重新登录'); }
        $oldAv = isset($u['avatar_img']) ? (string)$u['avatar_img'] : '';
        db_exec('UPDATE users SET avatar_img = ? WHERE id = ?', array('', $uid));
        if ($oldAv !== '') { avatar_delete_file($oldAv); }
        $key = avatar_key_ensure($u);
        $uri = 'data:image/svg+xml;base64,' . base64_encode(avatar_svg($key, 96, avatar_levels_of($u)));
        ok(array('avatar' => $uri), '已恢复默认头像');
        break;
    }

    /* 发送「注销账号」专用邮箱验证码：只发往当前账号已绑定邮箱，不接受外部指定地址 */
    case 'deact_send': {
        csrf_verify();
        if (!rate_limit('deact_send_' . $uid, 5, 3600)) { fail(429, '发送过于频繁，请稍后再试'); }
        $email = user_email_of($uid);
        if ($email === '' || !mail_valid($email)) { fail(400, '当前账号未绑定邮箱，请使用密码验证注销'); }
        $r = email_code_send($email, 'deactivate', $uid, param_str('lang', 'zh'));
        ok(array('ttl' => isset($r['ttl']) ? (int)$r['ttl'] : email_code_ttl(), 'masked' => mail_mask($email)), '验证码已发送至绑定邮箱');
        break;
    }

    /* 注销账号（软删除/假删除）：密码 或 邮箱验证码 二选一验证 */
    case 'deactivate': {
        csrf_verify();
        if (!rate_limit('deact_try_' . $uid, 10, 3600)) { fail(429, '尝试次数过多，请一小时后再试'); }
        if ((string)$id['role'] === 'admin') { fail(403, '站长主账号不支持在页面自助注销'); }
        $u = current_user_row();
        if ($u === null || !empty($u['is_deleted'])) { fail(401, '账号已注销或登录状态已失效'); }

        $method = param_str('method', 'password');
        if ($method === 'password') {
            $pw = param_str('password', '');
            if ($pw === '') { fail(400, '请输入当前登录密码'); }
            if (!password_verify_chain($pw, (string)$u['registered_at'], (string)$u['salt'], (string)$u['password_hash'])) {
                timing_delay();
                fail(403, '密码不正确，请重新输入');
            }
        } elseif ($method === 'email') {
            $email = user_email_of($uid);
            if ($email === '') { fail(400, '当前账号未绑定邮箱，请改用密码验证'); }
            $code = param_str('code', '');
            $chk = email_code_check($email, 'deactivate', $code, $uid);
            if (empty($chk['ok'])) {
                $map = array(
                    'expired'        => '验证码已过期，请重新获取',
                    'too_many_tries' => '错误次数过多，请重新获取验证码',
                    'wrong_code'     => '验证码不正确',
                    'no_code'        => '验证码不正确或已失效',
                    'bad_code'       => '请输入 6 位数字验证码',
                    'not_ready'      => '邮箱功能暂未开放，请改用密码验证',
                    'not_owner'      => '验证码不正确',
                );
                fail(401, isset($map[$chk['reason']]) ? $map[$chk['reason']] : '验证码不正确');
            }
            if (email_code_consume($email, 'deactivate', $code) !== 1) {
                fail(401, '验证码不正确');
            }
        } else {
            fail(400, '请选择密码验证或邮箱验证码验证');
        }

        user_soft_delete($uid, $u);
        app_log('account self-deactivated (soft delete) uid=' . $uid . ' via=' . $method);
        ok(array('deleted' => true, 'method' => $method), '账号已注销');
        break;
    }

    default:
        fail(400, '这个操作暂不支持，请刷新页面后再试');
}
