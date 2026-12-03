<?php
/**
 * 改名邀请码入口自检：判定口径 + 前后端接线（离线桩件）
 * 跑法：php tools/verify_rename_invite.php
 */
declare(strict_types=1);
class RIErr extends Exception {}
function fail(int $code, string $msg) { throw new RIErr($msg); }
function table_exists($t) { return true; }
function nfc_normalize($s) { return $s; }
function strip_invisible($s) { return trim($s); }

$GLOBALS['USERS'] = array(
    7 => array('id' => 7, 'username' => '普通用户'),
    8 => array('id' => 8, 'username' => "坏名\xE2\x80\x8B"),   // 含零宽字符的存量账号
);
function db_one($sql, $args = array()) {
    $uid = (int)$args[0];
    return isset($GLOBALS['USERS'][$uid]) ? $GLOBALS['USERS'][$uid] : null;
}
/* helpers.php 的真版：PHP 标识符允许 \x80-\xff，中文紧跟 $var 会被吞，这里按真版实现 */
function username_has_bad_chars($s)
{
    return strpbrk($s, "\n\r") !== false
        || preg_match('/[\x{0300}-\x{036F}\x{200B}-\x{200F}\x{FEFF}]/u', $s) === 1;
}
require_once __DIR__ . '/../app/beta.php';

$okN = 0; $failN = 0;
function ck($c, $l) {
    global $okN, $failN;
    if ($c) { $okN++; echo '  ok   ' . $l . PHP_EOL; }
    else { $failN++; echo '  FAIL ' . $l . PHP_EOL; }
}

$admin = array('role' => 'admin', 'uid' => 0);
$user  = array('role' => 'user', 'uid' => 7);
$bad   = array('role' => 'user', 'uid' => 8);

$r = beta_rename_need($admin);
ck($r['need'] === false && $r['why'] === 'admin', '管理员免码');
$r = beta_rename_need($user);
ck($r['need'] === true && $r['why'] === 'invite', '普通用户必须填码');
$r = beta_rename_need($bad);
ck($r['need'] === false && $r['why'] === 'badname', '用户名本身不合规的老账号免码');
try { beta_rename_need(array('role' => 'user', 'uid' => 999)); ck(false, '查无此账号报错'); }
catch (RIErr $e) { ck(true, '查无此账号报错'); }

$apiBeta = file_get_contents(__DIR__ . '/../api/beta.php');
ck(strpos($apiBeta, "if ($" . "action === 'need')") !== false, '用户侧 need 接口已注册');
ck(strpos($apiBeta, 'beta_rename_need') !== false, 'need 接口使用共享判定');
$apiAuth = file_get_contents(__DIR__ . '/../api/auth.php');
ck(strpos($apiAuth, "fail(428, '请先填写邀请码')") !== false, '缺码回结构化 428');
ck(strpos($apiAuth, 'beta_rename_need($id)') !== false, '提交时复用同一判定');
$js = file_get_contents(__DIR__ . '/../assets/js/src/pages/theme.js') . file_get_contents(__DIR__ . '/../assets/js/src/pages/mine.js');
$iNeed = strpos($js, "api('beta', 'need'");
$iRen  = strpos($js, "api('auth', 'rename', { username: name, code: code })");
ck($iNeed !== false && $iRen !== false && $iNeed < $iRen, '前端先问 need、再一次性带码提交');
ck(strpos($js, 'e.code) !== 428') !== false, '428 兜底补码仍保留');
ck(strpos($js, "msg.indexOf('邀请码')") !== false, '旧文案兜底兼容');

echo PHP_EOL . '通过 ' . $okN . '，失败 ' . $failN . PHP_EOL;
exit($failN > 0 ? 1 : 0);
