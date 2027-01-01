<?php
/**
 * 2026 CVE 逻辑对照修复的离线回归自检。
 * 覆盖：CIDR 边界、限流原子性、验证码主体绑定与原子消费、重审凭证一次性、
 *       登录通道封禁硬门一致性、管理写操作二次认证、作品页抓取 SSRF 校验。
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

/* --- 纯函数：CIDR 参数边界 --- */
require_once APP_ROOT . '/app/helpers.php';
ck(ip_in_cidr('1.2.3.4', '0.0.0.0/2560') === false, '超范围 CIDR 前缀被拒绝');
ck(ip_in_cidr('1.2.3.4', '0.0.0.0/-8') === false, '负数 CIDR 前缀被拒绝');
ck(ip_in_cidr('10.0.0.1', '10.0.0.0/8') === true, '合法 CIDR 仍正常命中');

/* --- 限流原子性：源码闸门 + 行为 --- */
$rl = src('app/helpers.php');
$seg = (string)substr($rl, (int)strpos($rl, 'function rate_limit('), 900);
ck(strpos($seg, "fopen(\$file, 'c+')") !== false, 'rate_limit 使用 c+ 句柄');
ck(strpos($seg, 'flock($fp, LOCK_EX)') !== false, 'rate_limit 持排他锁读写');
ck(strpos($seg, 'ftruncate($fp, 0)') !== false && strpos($seg, 'fwrite($fp') !== false, 'rate_limit 锁内完成读改写');
$tmp = APP_ROOT . '/storage/cache';
if (!is_dir($tmp)) { @mkdir($tmp, 0775, true); }
$bucket = 'verify_cve_logic_' . getmypid();
ck(rate_limit($bucket, 2, 3600) === true, '限流第 1 次放行');
ck(rate_limit($bucket, 2, 3600) === true, '限流第 2 次放行');
ck(rate_limit($bucket, 2, 3600) === false, '限流第 3 次拒绝');
foreach (glob($tmp . '/rl_' . $bucket . '_*.txt') as $f) { @unlink($f); }

/* --- 验证码主体绑定与原子消费 --- */
$GLOBALS['TST_ROW'] = array(
    'id' => 7, 'email_norm' => 'a@example.com', 'purpose' => 'bind',
    'code_hash' => '', 'user_id' => 1, 'tries' => 0,
    'expires_at' => gmdate('Y-m-d H:i:s', time() + 120),
);
$GLOBALS['TST_SQL'] = array();
$GLOBALS['APP_CONFIG'] = array('secrets' => array('cron_key' => 'test-salt'));
function mail_norm(string $s): string { return strtolower(trim($s)); }
function column_exists(string $t, string $c, bool $r = false): bool { return true; }
function table_exists(string $t): bool { return true; }
function db_one(string $sql, array $args = array()) { return $GLOBALS['TST_ROW']; }
function db_exec(string $sql, array $args = array()): int { $GLOBALS['TST_SQL'][] = array($sql, $args); return 1; }
require_once APP_ROOT . '/app/email_code.php';
$GLOBALS['TST_ROW']['code_hash'] = email_code_hash('123456', 'a@example.com');
ck(email_code_check('a@example.com', 'bind', '123456', 2)['reason'] === 'not_owner', '他人账号不能复用绑定验证码');
ck(email_code_check('a@example.com', 'bind', '123456', 1)['ok'] === true, '申请者本人可正常通过校验');
$GLOBALS['TST_SQL'] = array();
ck(email_code_consume('a@example.com', 'bind', '123456') === 1, '带码条件消费返回影响行数');
ck(strpos($GLOBALS['TST_SQL'][0][0], 'AND code_hash = ?') !== false, '消费 SQL 带码哈希条件');
ck(count($GLOBALS['TST_SQL'][0][1]) === 3, '消费参数=邮箱+用途+码哈希');

/* --- 重审凭证一次性 --- */
require_once APP_ROOT . '/app/crypto.php';
require_once APP_ROOT . '/app/moderation.php';
$k = moderation_pass_key(42, '一次性凭证测试');
cache_set($k, array('flag' => 'middle', 'at' => now_utc()), 900);
ck(is_array(moderation_pass_take(42, '一次性凭证测试')), '重审凭证首次可取');
ck(moderation_pass_take(42, '一次性凭证测试') === null, '重审凭证消费后不可再取');
@unlink(cache_dir() . '/' . preg_replace('/[^a-z0-9_]/i', '', $k) . '.json');

/* --- 源码闸门：登录 / 管理 / 抓取 --- */
$auth = src('api/auth.php');
$lc = (string)substr($auth, (int)strpos($auth, "case 'login_code':"), 500);
ck(strpos($lc, 'discipline_login_blocked') !== false, '邮箱验证码登录补封禁硬门');
$l2 = (string)substr($auth, (int)strpos($auth, "case 'login_2fa':"), 600);
ck(strpos($l2, 'break;') !== false, 'login_2fa 分支有 break');

$admin = src('api/admin.php');
$need = array('series_save', 'series_backfill', 'author_assign', 'score_recalc_start',
              'db_status', 'db_update', 'backup_list', 'sub_add', 'sub_demote', 'sub_del');
foreach ($need as $name) {
    $at = (int)strpos($admin, "case '" . $name . "': {");
    $body = (string)substr($admin, $at, 220);
    ck(strpos($body, 'require_panel();') !== false, '管理写操作需二次认证: ' . $name);
}

$fc = src('app/feed_client.php');
$fetch = (string)substr($fc, (int)strpos($fc, 'function fetch_work_html('), 1800);
ck(strpos($fetch, 'smart_link_url_safe') !== false, '作品页抓取校验目标公网地址');
ck(strpos($fetch, 'CURLOPT_FOLLOWLOCATION => false') !== false, '作品页抓取关闭自动跟随');
ck(strpos($fetch, 'CURLOPT_HEADER         => true') !== false, '作品页抓取逐跳读取 Location');

$ec = src('app/email_code.php');
ck(strpos($ec, "if (email_code_consume(\$email, 'login', \$code) !== 1)") !== false, '验证码登录按影响行数挡并发重放');
$acc = src('api/account.php');
ck(strpos($acc, "email_code_check(\$email, 'bind', \$code, \$uid)") !== false, '邮箱绑定校验申请主体');

echo "\n通过 " . $pass . "，失败 " . $fail . "\n";
exit($fail > 0 ? 1 : 0);
