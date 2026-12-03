<?php
/**
 * API：内测邀请码（用户侧）
 * actions:
 *   kinds —— 当前有哪些内测项目（登录后可见）
 *   check —— 只校验不核销，用于「先确认码能用，再让你填内容」
 * 真正的核销发生在具体功能接口里（改名接口内部），这里不扣次数。
 */
declare(strict_types=1);

require_once dirname(__DIR__) . '/app/bootstrap.php';

$action = param_str('action', 'check');
$ident  = require_token();
$uid    = (int)$ident['uid'];

if ($action === 'kinds') {
    $out = array();
    foreach (beta_kinds() as $k => $name) { $out[] = array('kind' => $k, 'name' => $name); }
    ok(array('kinds' => $out));
}

/* 改名前置询问：只回「要不要码」，不核销。前端据此先弹输入框，一次提交。 */
if ($action === 'need') {
    csrf_verify();
    ok(beta_rename_need($ident));
}

csrf_verify();
$kind = (string)param_str('kind', 'rename');
$code = (string)param_str('code', '');
ok(beta_invite_check($code, $kind, $uid));
