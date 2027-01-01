<?php
/**
 * 2026 CVE 根因深查修复的离线回归自检。
 * 机理对照：CVE-2026-82329/19490（默认常量密钥）、104099/112212（未归一化键）、
 *           41940（行式日志 CRLF 注入）、57827（双上传入口防护不等强）。
 */
declare(strict_types=1);

define('APP_ROOT', dirname(__DIR__));
$pass = 0; $fail = 0;
function ck(bool $ok, string $label) {
    global $pass, $fail;
    if ($ok) { $pass++; echo "  ok   $label\n"; }
    else { $fail++; echo "  FAIL $label\n"; }
}
function src(string $rel): string { return (string)@file_get_contents(APP_ROOT . '/' . $rel); }

require_once APP_ROOT . '/app/helpers.php';
require_once APP_ROOT . '/app/crypto.php';

/* 1. 密钥不得退化为默认常量（CVE-2026-82329 / 19490） */
$GLOBALS['APP_CONFIG'] = array('secrets' => array('aes_key' => '', 'rc4_key' => ''));
$threw = false;
try { aes_key_bytes(); } catch (Throwable $e) { $threw = true; }
ck($threw, 'AES 密钥为空时 fail-closed');
$threw = false;
try { rc4_crypt('', 'plain'); } catch (Throwable $e) { $threw = true; }
ck($threw, 'RC4 空密钥不再返回明文');
$GLOBALS['APP_CONFIG'] = array('secrets' => array('aes_key' => 'unit-test-aes', 'rc4_key' => 'unit-test-rc4'));
$tok = token_encode(array('uid' => 7, 'role' => 'user'));
ck(is_array(token_decode($tok)) && token_decode($tok)['uid'] === 7, '正常配置下令牌加解密往返一致');
ck(strpos(src('app/crypto.php'), "'fallback'") === false, '源码中不再有固定 AES fallback 常量');

/* 2. 幂等作用域归一化（CVE-2026-104099 / 112212） */
$h = src('app/helpers.php');
$seg = (string)substr($h, (int)strpos($h, 'function csrf_verify('), 900);
ck(strpos($seg, "parse_url(\$uri, PHP_URL_PATH)") !== false, '幂等 scope 基于归一化路径');
ck(strpos($seg, "basename(\$p) . '|' . param_str('action')") !== false, '幂等 scope 含动作标识而非原始查询串');
ck(strpos($seg, "rg_replay_ok((string)(\$_SERVER['REQUEST_URI']") === false, '不再直接用原始 REQUEST_URI 作 scope');

/* 3. 行式日志 CRLF 净化（CVE-2026-41940） */
$log = APP_ROOT . '/storage/logs/app.log';
if (!is_dir(dirname($log))) { @mkdir(dirname($log), 0755, true); }
$before = is_file($log) ? (int)filesize($log) : 0;
app_log('UNIT-CVE-DEEP first' . "\r\n" . '[' . gmdate('Y-m-d H:i:s') . '] forged-root-login');
$raw = is_file($log) ? (string)file_get_contents($log) : '';
$added = substr($raw, $before);
ck(strpos($added, 'forged-root-login') !== false, '日志内容仍写入');
ck(strpos($added, "\r") === false && substr_count($added, "\n") === 1, '输入中的 CRLF 被压成单行，无法伪造日志行');
if (is_file($log)) { @ftruncate(fopen($log, 'r+'), $before); }

/* 4. 双上传入口等强（CVE-2026-57827） */
$av = src('app/avatar.php');
ck(strpos($av, 'upload_guard_dims_ok($info)') !== false, '头像上传复用主图片解压炸弹口径');
ck(strpos($av, '$w > 8000') === false, '头像上传不再使用宽松的 8000px 硬上限');

echo "\n通过 " . $pass . "，失败 " . $fail . "\n";
exit($fail > 0 ? 1 : 0);
