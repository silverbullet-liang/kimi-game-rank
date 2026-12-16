<?php
/**
 * 自检：流量看门与冻结保护（app/breaker.php）
 * 纯文件驱动，不连库、不联网： php tools/verify_breaker.php
 */

$tmp = sys_get_temp_dir() . '/brktest_' . getmypid();
@mkdir($tmp . '/storage', 0755, true);
@mkdir($tmp . '/app', 0755, true);
file_put_contents($tmp . '/index.php', "<?php\n/* 原入口 */\nrequire __DIR__ . '/app/bootstrap.php';\n");
file_put_contents($tmp . '/app/bootstrap.php', "<?php\n/* 原引导 */\n");

define('APP_ROOT', $tmp);

function cfg($p, $d = null) { return $d; }

require dirname(__DIR__) . '/app/breaker.php';

$pass = 0; $fail = 0;
function chk($cond, $name)
{
    global $pass, $fail;
    if ($cond) { $pass++; echo "  PASS  $name\n"; }
    else { $fail++; echo "  FAIL  $name\n"; }
}
function wipe()
{
    foreach (array('breaker.json', 'breaker_hb.json', 'breaker_day.json', 'breaker_win.json', 'breaker.off') as $f) {
        $p = brk_dir() . '/' . $f;
        if (is_file($p)) { unlink($p); }
    }
    $fz = brk_dir() . '/' . BRK_FROZEN;
    if (is_dir($fz)) {
        foreach ((array)glob($fz . '/*') as $f) { @unlink($f); }
        @rmdir($fz);
    }
    $d = brk_dir() . '/trap';
    if (is_dir($d)) {
        foreach ((array)glob($d . '/*') as $f) { @unlink($f); }
        @rmdir($d);
    }
    @unlink($GLOBALS['TMP'] . '/index.html');
    /* 清掉冻结时建的 32 位随机数字目录（其中的文件一并丢弃） */
    foreach ((array)glob($GLOBALS['TMP'] . '/*') as $p) {
        if (is_dir($p) && preg_match('/^[0-9]{32}$/', basename($p))) {
            foreach ((array)glob($p . '/{,.}[!.,!..]*', GLOB_BRACE) as $f) {
                if (is_dir($f)) {
                    foreach ((array)glob($f . '/{,.}[!.,!..]*', GLOB_BRACE) as $g) { @unlink($g); }
                    @rmdir($f);
                } else { @unlink($f); }
            }
            @rmdir($p);
        }
    }
    if (!is_dir($GLOBALS['TMP'] . '/app')) { @mkdir($GLOBALS['TMP'] . '/app', 0755, true); }
    @unlink($GLOBALS['TMP'] . '/app/bootstrap.php.never');
    /* 还原入口、引导与根 .htaccess，让每个用例都在同一初始态下跑 */
    file_put_contents($GLOBALS['TMP'] . '/index.php', "<?php\n/* 原入口 */\nrequire __DIR__ . '/app/bootstrap.php';\n");
    file_put_contents($GLOBALS['TMP'] . '/app/bootstrap.php', "<?php\n/* 原引导 */\n");
    file_put_contents($GLOBALS['TMP'] . '/.htaccess', "# 原配置\n");
    $_SERVER['REMOTE_ADDR'] = '203.0.113.9';
    $_SERVER['REQUEST_URI'] = '/api/db_dump.php';
    $_SERVER['HTTP_USER_AGENT'] = 'Mozilla/5.0 test';
    $_SERVER['REQUEST_METHOD'] = 'GET';
}
$GLOBALS['TMP'] = $tmp;

echo "== 阈值判定 ==\n";
wipe();
$r = brk_decide();
chk($r['trip'] === false, '空状态下不冻结');
chk($r['limit'] === 1200, '默认阈值 1200 次/分钟');

wipe();
brk_write(BRK_HB, array('m' => (int)floor(time() / 60), 'n' => 5000));
$r = brk_decide();
chk($r['trip'] === true, '越过阈值即冻结');
chk($r['rate'] >= 5000, '判定时带上实测速率');

wipe();
brk_write(BRK_HB, array('m' => (int)floor(time() / 60) - 5, 'n' => 9000));
$r = brk_decide();
chk($r['trip'] === false, '五分钟前的旧计数不参与判定');

echo "\n== 每日预算 ==\n";
wipe();
$r = brk_decide();
chk($r['daily'] === 10000, '默认每日预算 10000 次 PHP 请求');
chk($r['trip'] === false, '空状态下不触发每日预算');
wipe();
brk_write(BRK_DAY, array('d' => gmdate('Ymd'), 'n' => 10001));
$r = brk_decide();
chk($r['trip'] === true, '当日累计超过预算即冻结（低速率也可触发）');
chk($r['day'] >= 10000, '判定时带上当日累计');
wipe();
brk_write(BRK_DAY, array('d' => gmdate('Ymd', time() - 86400), 'n' => 99999));
$r = brk_decide();
chk($r['trip'] === false, '昨天的累计不计入今天');
wipe();
brk_tick(); brk_tick();
chk(brk_day() >= 2, 'brk_tick 同时累计当日');
brk_write(BRK_DAY, array('d' => gmdate('Ymd'), 'n' => 10001));
$GLOBALS['APP_CONFIG'] = array('breaker' => array('daily' => 0));
$r = brk_decide();
chk($r['trip'] === false, 'daily=0 时关闭每日预算');
unset($GLOBALS['APP_CONFIG']);

echo "\n== 行为窗口（三次攻击特调）==\n";
wipe();
chk(brk_project(1000, 3600) === 24000, '按当前速率外推当日总量（24 倍）');

/* 12·14 型：低速率消耗 —— 按当前速率外推，今天会超预算就提前冻结 */
wipe();
brk_write(BRK_DAY, array('d' => gmdate('Ymd'), 'n' => 2000));
$r = brk_decide();
$el = (int)gmdate('G') * 3600 + (int)gmdate('i') * 60 + (int)gmdate('s');
$expect = brk_project(2000, $el) >= 10000;
chk($r['trip'] === $expect, '外推超预算时触发（与预算外推一致）');
chk(isset($r['proj']) && $r['proj'] === brk_project((int)$r['day'], $el), '判定结果带外推值');

/* 11·14 型：10 分钟内 20 次注册类 POST → 熔断 */
wipe();
$_SERVER['REQUEST_URI'] = '/api/auth.php?action=register';
$_SERVER['REQUEST_METHOD'] = 'POST';
for ($i = 0; $i < 19; $i++) { brk_decide(); }
$r = brk_decide();
chk($r['win']['reg'] >= 20 && $r['trip'] === true, '10 分钟内 20 次注册请求 → 熔断（11·14 型）');

/* 11·3 型：10 分钟内 60 次管理接口调用 → 熔断 */
wipe();
$_SERVER['REQUEST_URI'] = '/api/admin.php?action=users';
$_SERVER['REQUEST_METHOD'] = 'POST';
for ($i = 0; $i < 59; $i++) { brk_decide(); }
$r = brk_decide();
chk($r['win']['admin'] >= 60 && $r['trip'] === true, '10 分钟内 60 次管理接口调用 → 熔断（11·3 型）');

/* 11·3 型：10 分钟内 20 次删除类操作 → 熔断 */
wipe();
$_SERVER['REQUEST_URI'] = '/api/admin.php?action=work_delete';
$_SERVER['REQUEST_METHOD'] = 'POST';
for ($i = 0; $i < 19; $i++) { brk_decide(); }
$r = brk_decide();
chk($r['win']['del'] >= 20 && $r['trip'] === true, '10 分钟内 20 次删除类操作 → 熔断（11·3 批量删除型）');

/* 未达阈值不触发 */
wipe();
$_SERVER['REQUEST_URI'] = '/api/auth.php?action=register';
$_SERVER['REQUEST_METHOD'] = 'POST';
for ($i = 0; $i < 8; $i++) { brk_decide(); }
chk(brk_decide()['trip'] === false, '8 次注册请求未达阈值不熔断');
unset($GLOBALS['APP_CONFIG']);

echo "\n== 计数 ==\n";
wipe();
brk_tick(); brk_tick();
chk(brk_rate() === 2, '两次请求计数为 2');

echo "\n== 冻结动作（全部文件移入 32 位随机目录）==\n";
wipe();
chk(brk_frozen() === false, '冻结前状态为未冻结');
brk_trip(9999);
chk(brk_frozen() === true, '冻结后留下标记');
chk(is_file(brk_dir() . '/frozen/index.master.php'), '备份了原入口');
chk(is_file(brk_dir() . '/frozen/bootstrap.master.php'), '备份了原引导文件');
chk(strpos((string)@file_get_contents(brk_dir() . '/frozen/index.master.php'), '原入口') !== false, '备份内容正确');
chk(is_file($tmp . '/index.html'), '根目录只留说明页 index.html');
$st = brk_read(BRK_STATE);
$rand = isset($st['dir']) ? (string)$st['dir'] : '';
chk(preg_match('/^[0-9]{32}$/', $rand) === 1, '随机目录名是 32 位数字');
chk($rand !== '' && is_dir($tmp . '/' . $rand), '随机目录已建在根下');
chk(!is_file($tmp . '/index.php'), '原入口已从根目录移走');
chk(!is_file($tmp . '/app/bootstrap.php'), '业务代码已从根目录移走');
chk(is_file($tmp . '/' . $rand . '/index.php'), '原入口已移入随机目录');
chk(strpos((string)@file_get_contents($tmp . '/' . $rand . '/index.php'), '原入口') !== false, '移入的原入口内容完整');
chk(is_file($tmp . '/' . $rand . '/app/bootstrap.php'), '引导文件已移入随机目录');
chk(is_file($tmp . '/' . $rand . '/.htaccess'), '随机目录有 .htaccess 拒绝访问');
chk(strpos((string)@file_get_contents($tmp . '/' . $rand . '/.htaccess'), 'Require all denied') !== false, '随机目录 .htaccess 拒绝所有访问');
chk(is_file($tmp . '/' . $rand . '/htaccess.alter'), '原根 .htaccess 改名 htaccess.alter 一并移走');
chk(!is_file($tmp . '/.htaccess'), '根目录不再保留原 .htaccess');
chk(is_dir(brk_dir()), 'storage 留在根目录（状态与备份在这里）');
chk(is_file(brk_dir() . '/frozen/RECOVER.txt'), '留下手动恢复说明');
chk(strpos((string)@file_get_contents(brk_dir() . '/frozen/RECOVER.txt'), $rand) !== false, '恢复说明里写着随机目录名');
chk(isset($st['state']) && $st['state'] === 'frozen', '状态记为 frozen');

echo "\n== 幂等与不可自动解除 ==\n";
$before = (string)@file_get_contents($tmp . '/index.html');
$dirsBefore = (array)glob($tmp . '/[0-9]*');
brk_trip(9999);
chk((string)@file_get_contents($tmp . '/index.html') === $before && count((array)glob($tmp . '/[0-9]*')) === count($dirsBefore),
    '重复冻结不重复改写、不再建第二个随机目录');
$html = (string)@file_get_contents($tmp . '/index.html');
chk(strpos($html, '维护') === false && strpos($html, '拦截') === false, '静态页不提「维护」「拦截」');
chk(strpos($html, '内容正在整理') !== false, '静态页像正常站点文案');
chk(strpos($html, 'http://') === false && strpos($html, 'https://') === false, '零外部资源');
$src = (string)@file_get_contents(dirname(__DIR__) . '/app/breaker.php');
chk(strpos($src, 'until') === false, '源码里没有「到期自动恢复」的字段');
chk(strpos($src, 'opskey') === false, '源码里没有站内自救口令');

echo "\n== 备份失败则拒绝替换 ==\n";
wipe();
@unlink($tmp . '/app/bootstrap.php');   /* 引导文件缺失，备份必然失败 */
brk_trip(9999);
$idx2 = (string)@file_get_contents($tmp . '/index.php');
chk(strpos($idx2, '原入口') !== false, '备份失败时入口保持原样');
$st2 = brk_read(BRK_STATE);
chk(isset($st2['state']) && $st2['state'] === 'degraded', '状态记为 degraded（降级未冻结）');

/* 复原，供后续用例 */
file_put_contents($tmp . '/app/bootstrap.php', "<?php\n/* 原引导 */\n");

echo "\n== 工具接口登记 ==\n";
wipe();
brk_trap_log('db_dump.php');
$log = (array)glob(brk_dir() . '/trap/*.log');
chk(count($log) === 1, '写入当日流水文件');
$row = json_decode(trim((string)@file_get_contents($log[0])), true);
chk(is_array($row) && $row['tag'] === 'db_dump.php', '流水含来源标记');
chk(is_array($row) && strlen($row['ip']) === 64, '只存指纹不存明文 IP');
chk(strpos((string)@file_get_contents(brk_dir() . '/gate_pool.txt'), $row['ip']) !== false, '指纹并入准入池');
brk_trap_log('db_dump.php');
chk(substr_count((string)@file_get_contents(brk_dir() . '/gate_pool.txt'), '# trap') === 1, '同一指纹不重复灌池');

echo "\n----------------------------------------\n";
echo "通过 $pass 项，失败 $fail 项\n";

wipe();
@rmdir(brk_dir());
@rmdir($tmp . '/app');
@rmdir($tmp);
exit($fail > 0 ? 1 : 0);
