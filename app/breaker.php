<?php
/**
 * 站点看门与冻结保护
 * ------------------------------------------------------------
 * 每次请求在文件里拍一张轻量快照：本分钟请求数 + 当日累计请求数。请求量越过阈值时，
 * 站点**就地冻结**：入口与引导文件被替换成静态页，所有接口一并失效，
 * 不再加载任何业务代码。
 *
 * 冻结不可自动解除 —— 只有站长在主机商的文件管理器或 FTP 里手动还原文件。
 * 这样即便有人拿到了站内管理权限，也无法把门打开；也不会有「维护 X 分钟后恢复」
 * 这类字样告诉对方「我认得你在攻击我」。
 *
 * 检测参考企业界通用做法：滑动窗口计数（10 分钟行为窗口）、
 * 基线 + 外推（按当前速率预测当日总量，Google SRE 式自适应思路）。
 *
 * 本文件必须自包含：只用常量、$_SERVER、storage 目录，
 * 不 require 其它模块、不查数据库 —— 它跑在一切之前。
 */

define('BRK_STATE', 'breaker.json');
define('BRK_HB', 'breaker_hb.json');
define('BRK_DAY', 'breaker_day.json');
define('BRK_WIN', 'breaker_win.json');
define('BRK_FROZEN', 'frozen');

function brk_dir(): string
{
    $root = defined('APP_ROOT') ? APP_ROOT : dirname(__DIR__);
    return $root . '/storage';
}

function brk_root(): string
{
    return defined('APP_ROOT') ? APP_ROOT : dirname(__DIR__);
}

function brk_read(string $file): array
{
    $p = brk_dir() . '/' . $file;
    if (!is_file($p)) { return array(); }
    $raw = @file_get_contents($p);
    if (!is_string($raw) || $raw === '') { return array(); }
    $d = json_decode($raw, true);
    return is_array($d) ? $d : array();
}

function brk_write(string $file, array $data)
{
    $p = brk_dir() . '/' . $file;
    @file_put_contents($p, json_encode($data, JSON_UNESCAPED_UNICODE), LOCK_EX);
}

function brk_cfg(string $k, $d)
{
    return isset($GLOBALS['APP_CONFIG']['breaker'][$k]) ? $GLOBALS['APP_CONFIG']['breaker'][$k] : $d;
}

/** 是否已经冻结（冻结后按说不该再走到判定，这里只作兜底） */
function brk_frozen(): bool
{
    return is_file(brk_dir() . '/' . BRK_FROZEN . '/index.master.php');
}

/** 最近约 60 秒的请求数（当前分钟 + 上一分钟） */
function brk_rate(): int
{
    $hb  = brk_read(BRK_HB);
    $min = (int)floor(time() / 60);
    if (!isset($hb['m'])) { return 0; }
    if ((int)$hb['m'] === $min || (int)$hb['m'] === $min - 1) { return (int)$hb['n']; }
    return 0;
}

function brk_tick()
{
    $min = (int)floor(time() / 60);
    $hb  = brk_read(BRK_HB);
    if (isset($hb['m']) && (int)$hb['m'] === $min) {
        $hb['n'] = (int)$hb['n'] + 1;
    } else {
        $hb = array('m' => $min, 'n' => 1);
    }
    brk_write(BRK_HB, $hb);

    /* 当日（UTC）累计：防「低速率、长时间」把主机每日点击数刷满 */
    $ymd = gmdate('Ymd');
    $dd  = brk_read(BRK_DAY);
    if (!isset($dd['d']) || (string)$dd['d'] !== $ymd) { $dd = array('d' => $ymd, 'n' => 0); }
    $dd['n'] = (int)$dd['n'] + 1;
    brk_write(BRK_DAY, $dd);
}

/** 当日（UTC）已记的请求数 */
function brk_day(): int
{
    $dd = brk_read(BRK_DAY);
    if (!isset($dd['d']) || (string)$dd['d'] !== gmdate('Ymd')) { return 0; }
    return (int)$dd['n'];
}

/**
 * 未过期的关键异常信号（撞库 / 管理接口探测）。
 * 由 app/sentinel.php 写进 storage/cache/pen_*.txt；这里只读文件，不 require 任何模块 ——
 * 熔断跑在一切之前，必须自包含。
 */
function brk_signals(): int
{
    $dir = brk_dir() . '/cache';
    if (!is_dir($dir)) { return 0; }
    $now = time();
    $n = 0;
    $names = @scandir($dir);
    if (!is_array($names)) { return 0; }
    foreach ($names as $f) {
        if (!is_string($f)) { continue; }
        if (strpos($f, 'pen_auth_all_') !== 0 && strpos($f, 'pen_admin_probe_') !== 0
            && strpos($f, 'pen_auth_dev_') !== 0 && strpos($f, 'pen_reg_all_') !== 0) { continue; }
        $exp = (int)@file_get_contents($dir . '/' . $f);
        if ($exp > $now) { $n++; }
    }
    return $n;
}

/**
 * 请求归类（只看路径 / 方法 / 查询串，不查库、不加载业务代码）。
 * 三种历史攻击各有特征：
 *   11·3 入侵型   —— 管理接口密集调用（admin）、批量删除（del）
 *   11·14 注水型  —— 注册类 POST 密集（reg）
 *   12·14 消耗型  —— 首页/榜单低速率长跑（由 rate × 日预算 × 预测 覆盖）
 * 返回可能命中的多个类别。
 */
function brk_req_kinds(): array
{
    $out = array();
    $uri = isset($_SERVER['REQUEST_URI']) ? (string)$_SERVER['REQUEST_URI'] : '';
    $p   = strpos($uri, '?');
    $path = $p === false ? $uri : substr($uri, 0, $p);
    $qs   = $p === false ? '' : substr($uri, $p + 1);
    $meth = isset($_SERVER['REQUEST_METHOD']) ? strtoupper((string)$_SERVER['REQUEST_METHOD']) : 'GET';

    if (preg_match('#^/api/admin(\.php)?(/|$)#', $path)) {
        $out[] = 'admin';
        /* 11·3 的删除动作：work_delete / user_delete / comment_purge / disc_delete ... */
        if (preg_match('/(^|&)action=([a-z_]*delete|[a-z_]*_del|comment_purge)/i', $qs)) { $out[] = 'del'; }
    }
    if (preg_match('#^/api/comments(\.php)?(/|$)#', $path)
        && preg_match('/(^|&)action=(delete|del)/i', $qs)) { $out[] = 'del'; }
    if ($meth === 'POST' && preg_match('#^/api/(auth|account)(\.php)?(/|$)#', $path)) {
        if (preg_match('/(^|&)action=(register|reg_send|signup|sign_up)/i', $qs)) { $out[] = 'reg'; }
        elseif (preg_match('/(^|&)action=(login|login_send|login_code|login_2fa)/i', $qs)) { $out[] = 'login'; }
    }
    return $out;
}

/** 行为窗口：本次请求计入，返回该类近 10 分钟累计次数 */
function brk_win_bump(string $k): int
{
    $min = (int)floor(time() / 60);
    $w = brk_read(BRK_WIN);
    if (!isset($w['b']) || !is_array($w['b'])) { $w = array('b' => array()); }
    if (!isset($w['b'][$k]) || !is_array($w['b'][$k])) { $w['b'][$k] = array(); }
    $w['b'][$k][$min] = isset($w['b'][$k][$min]) ? (int)$w['b'][$k][$min] + 1 : 1;
    foreach ($w['b'][$k] as $mk => $c) {
        if ((int)$mk < $min - 9) { unset($w['b'][$k][$mk]); }
    }
    brk_write(BRK_WIN, $w);
    $sum = 0;
    foreach ($w['b'][$k] as $c) { $sum += (int)$c; }
    return $sum;
}

/** 近 10 分钟某类行为累计次数（只读） */
function brk_win_sum(string $k): int
{
    $w = brk_read(BRK_WIN);
    if (!isset($w['b'][$k]) || !is_array($w['b'][$k])) { return 0; }
    $min = (int)floor(time() / 60);
    $sum = 0;
    foreach ($w['b'][$k] as $mk => $c) {
        if ((int)$mk >= $min - 9) { $sum += (int)$c; }
    }
    return $sum;
}

/** 按当前速率推算的当日总量（参考「基线 + 外推」的异常检测做法） */
function brk_project(int $day, int $elapsed): int
{
    if ($elapsed < 60) { $elapsed = 60; }
    return (int)round($day / $elapsed * 86400);
}

/**
 * 判定一次：返回 array(rate, limit, signals, trip)。
 * 只看请求数会被慢速绕开，也容易把正常高峰误判成攻击 —— 所以越线之后还要看信号：
 *   · 速率达到两倍阈值：直接熔断；
 *   · 速率越线且有任一提权信号（撞库 / 探测管理接口）：熔断；
 *   · 信号已有三条以上、速率到六成：熔断。
 */
function brk_decide(): array
{
    brk_tick();
    foreach (brk_req_kinds() as $k) { brk_win_bump($k); }
    $rate  = brk_rate();
    $limit = (int)brk_cfg('rate', 1200);
    if ($limit < 120) { $limit = 120; }
    $hard = (int)brk_cfg('rate_hard', 0);
    if ($hard <= 0) { $hard = $limit * 2; }

    $sig = brk_signals();
    $trip = ($rate >= $hard)
        || ($rate >= $limit && $sig >= 1)
        || ($sig >= 3 && $rate >= (int)round($limit * 0.6));

    /* 每日预算：主机按「日点击数」停站（免费站 50,000/日），只看分钟速率会漏掉
     * 「低速率、长时间」的消耗战（12·14：45 次/分钟，6 小时刷满配额）。
     * 实测主机 hits ≈ 3.45 × PHP 请求，缺省 10,000 次 PHP ≈ 34,500 hits，留在 50,000 以内。 */
    $day    = brk_day();
    $budget = (int)brk_cfg('daily', 10000);
    if ($budget < 0) { $budget = 0; }
    if ($budget > 0 && $day >= $budget) { $trip = true; }

    /* 12·14 型（低速率消耗）：尚未到预算，但按当前速度今天必然超预算 → 提前关门。
     * 类比「基线 + 外推」：day / 已过秒数 × 86400。 */
    $el   = (int)gmdate('G') * 3600 + (int)gmdate('i') * 60 + (int)gmdate('s');
    $proj = brk_project($day, $el);
    if ($budget > 0 && $day >= 300 && $proj >= $budget) { $trip = true; }

    /* 11·3 / 11·14 型（行为特征）：滑动 10 分钟窗口，按类别计数。
     * 阈值来自三次真实事件读数：11·14 注水 180 个/26 分钟（约 70 个/10 分钟）；
     * 11·3 批量删 200 条作品；11·3 管理接口被轮换 IP 密集调用。 */
    $wReg   = brk_win_sum('reg');
    $wAdmin = brk_win_sum('admin');
    $wDel   = brk_win_sum('del');
    $tReg   = (int)brk_cfg('win_reg', 20);
    $tAdmin = (int)brk_cfg('win_admin', 60);
    $tDel   = (int)brk_cfg('win_del', 20);
    if ($tReg > 0 && $wReg >= $tReg) { $trip = true; }
    if ($tAdmin > 0 && $wAdmin >= $tAdmin) { $trip = true; }
    if ($tDel > 0 && $wDel >= $tDel) { $trip = true; }

    return array('rate' => $rate, 'limit' => $limit, 'signals' => $sig,
                 'day' => $day, 'daily' => $budget, 'proj' => $proj,
                 'win' => array('reg' => $wReg, 'admin' => $wAdmin, 'del' => $wDel),
                 'trip' => $trip);
}

/**
 * 32 位数字随机目录名（10^32 种，不可猜）。
 */
function brk_rand_name(): string
{
    $s = '';
    for ($i = 0; $i < 32; $i++) {
        $s .= (string)(function_exists('random_int') ? random_int(0, 9) : mt_rand(0, 9));
    }
    return $s;
}

/**
 * 冻结：把站点文件整体移进一个 32 位随机数字目录，根目录只留说明页 index.html。
 * ------------------------------------------------------------
 * 顺序：先备份（恢复靠 storage/frozen），再建随机目录、把除 storage 外的
 * 全部顶层文件移进去（原根 .htaccess 改名 htaccess.alter 一并移走）、
 * 给随机目录写「拒绝所有访问」的 .htaccess，最后在根目录写 index.html。
 * 移完之后根目录没有 PHP 入口，任何地址都不会再启动业务代码。
 */
function brk_trip(int $rate)
{
    $dir  = brk_dir();
    $fz   = $dir . '/' . BRK_FROZEN;
    $root = brk_root();

    if (is_file($fz . '/index.master.php')) { return; }   /* 已经冻结过，不做第二次 */
    if (!is_dir($fz)) { @mkdir($fz, 0755, true); }

    $html = brk_page();

    /* 1. 备份原件（恢复靠它） */
    $okIdx = @copy($root . '/index.php', $fz . '/index.master.php');
    $okApp = @copy($root . '/app/bootstrap.php', $fz . '/bootstrap.master.php');
    if (!$okIdx || !$okApp) {
        /* 备份失败就绝不替换 —— 保住可恢复性优先 */
        brk_write(BRK_STATE, array('state' => 'degraded', 'at' => time(), 'rate' => $rate));
        return;
    }

    /* 2. 32 位随机数字目录 */
    $rand = brk_rand_name();
    $safe = $root . '/' . $rand;
    if (!@mkdir($safe, 0755, true)) {
        brk_write(BRK_STATE, array('state' => 'degraded', 'at' => time(), 'rate' => $rate));
        return;
    }

    /* 3. 把除 storage / index.html 外的顶层条目全部移进去 */
    $skip  = array('.', '..', 'storage', 'index.html', $rand);
    $moved = 0;
    foreach ((array)@scandir($root) as $it) {
        if (in_array($it, $skip, true)) { continue; }
        $to = $safe . '/' . ($it === '.htaccess' ? 'htaccess.alter' : $it);
        if (@rename($root . '/' . $it, $to)) { $moved++; }
    }
    if ($moved === 0) {
        brk_write(BRK_STATE, array('state' => 'degraded', 'at' => time(), 'rate' => $rate, 'dir' => $rand));
        return;
    }

    /* 4. 随机目录拒绝一切外部访问（名字不可猜，再加一层） */
    @file_put_contents($safe . '/.htaccess',
        "# 目录整体禁止外部访问\n"
        . "<IfModule mod_authz_core.c>\n    Require all denied\n</IfModule>\n"
        . "<IfModule !mod_authz_core.c>\n    Order allow,deny\n    Deny from all\n</IfModule>\n", LOCK_EX);

    /* 5. 根目录只留说明页 */
    @file_put_contents($root . '/index.html', $html, LOCK_EX);

    /* 6. 边缘 0-hits 引流：302 到当期 32 位随机子域，该子域 301 到雁阵预托管静态页。
          失败静默降级，源站冻结照常生效，绝不影响可恢复性。 */
    brk_edge_push($rand, true);

    brk_write(BRK_STATE, array('state' => 'frozen', 'at' => time(), 'rate' => $rate, 'dir' => $rand));

    @file_put_contents($fz . '/RECOVER.txt',
        "手动恢复步骤（主机商文件管理器 / FTP）\n"
        . "1. 把根目录里 " . $rand . '/ 下的全部内容移回站点根目录\n'
        . "   （该目录里的 htaccess.alter 改名为 .htaccess；它自己的 .htaccess 不要移回去）\n"
        . "2. 删除站点根目录的 index.html\n"
        . "3. 删除随机目录 " . $rand . " 与 storage/frozen\n"
        . "恢复前请先确认攻击已经停止，否则会再次冻结。\n");
}

/** 冻结后对外呈现的页面：与边缘熔断页共用同一份静态 HTML。 */
function brk_page(): string
{
    $f = APP_ROOT . '/app/data/breach.html';
    if (is_file($f)) {
        $html = (string)@file_get_contents($f);
        if ($html !== '') { return $html; }
    }
    $name = 'Kimi 游戏榜';
    if (isset($GLOBALS['APP_CONFIG']['site']['name'])) {
        $n = trim((string)$GLOBALS['APP_CONFIG']['site']['name']);
        if ($n !== '') { $name = $n; }
    }
    $name = htmlspecialchars($name, ENT_QUOTES, 'UTF-8');
    return '<!DOCTYPE html><html lang="zh-CN"><meta charset="utf-8"><title>' . $name . '</title>'
        . '<body style="background:#f6f5f9;color:#1c1c1e;font:15px/1.8 -apple-system,sans-serif;'
        . 'display:flex;align-items:center;justify-content:center;height:100vh;margin:0">'
        . '<div><h1>站点请求数已达到顶峰，怀疑攻击</h1><p>请联系管理员 silverbullet_liang@qq.com，确认无事后恢复。</p></div></body></html>';
}

/**
 * 入口调用：需要拦就当场冻结并退出；放行则返回。
 * 冻结后不只是这一条请求 —— 入口与引导文件都已被替换，
 * 后续任何请求（页面、接口、定时任务）都只会拿到这张静态页。
 */
function brk_guard()
{
    if (PHP_SAPI === 'cli') { return; }
    if ((int)brk_cfg('on', 1) !== 1) { return; }
    if (is_file(brk_dir() . '/breaker.off')) { return; }
    if (brk_frozen()) { return; }

    $r = brk_decide();
    $total = (int)$r['day'];
    $perMin = (int)$r['rate'];
    $hard = (int)brk_cfg('rate_hard', 0);
    if ($hard <= 0) { $hard = (int)$r['limit'] * 2; }

    if (!empty($r['trip'])) {
        if (function_exists('yanzhen_report')) { yanzhen_report(3, $total, $perMin); }
        brk_trip($perMin);
        if (!headers_sent()) { header('Content-Type: text/html; charset=utf-8'); }
        echo brk_page();
        exit;
    }

    if ($perMin >= $hard || ((int)$r['signals'] >= 3 && $perMin >= (int)round((int)$r['limit'] * 0.6))) {
        if (function_exists('yanzhen_report')) { yanzhen_report(2, $total, $perMin); }
    } elseif ($perMin >= (int)$r['limit'] || (int)$r['signals'] >= 1) {
        if (function_exists('yanzhen_report')) { yanzhen_report(1, $total, $perMin); }
    }
}

/**
 * 工具接口的访问登记（供 api/_trap.php 调用）
 * ------------------------------------------------------------
 * 记一条流水，并把来源指纹并入访问准入池，让后续请求走人机验证。
 * 只记录，不做任何反制动作。
 */
function brk_trap_log(string $tag)
{
    $ip   = isset($_SERVER['REMOTE_ADDR']) ? (string)$_SERVER['REMOTE_ADDR'] : '';
    $key  = '';
    if (isset($GLOBALS['APP_CONFIG']['secrets']['cron_key'])) {
        $key = (string)$GLOBALS['APP_CONFIG']['secrets']['cron_key'];
    }
    $hash = $ip === '' ? '' : hash('sha256', $key . '|' . $ip);

    $dir = brk_dir() . '/trap';
    if (!is_dir($dir)) { @mkdir($dir, 0755, true); }

    $row = array(
        'ts'     => date('c'),
        'tag'    => $tag,
        'ip'     => $hash,
        'ua'     => isset($_SERVER['HTTP_USER_AGENT']) ? substr((string)$_SERVER['HTTP_USER_AGENT'], 0, 120) : '',
        'uri'    => isset($_SERVER['REQUEST_URI']) ? substr((string)$_SERVER['REQUEST_URI'], 0, 200) : '',
        'method' => isset($_SERVER['REQUEST_METHOD']) ? (string)$_SERVER['REQUEST_METHOD'] : '',
        'ref'    => isset($_SERVER['HTTP_REFERER']) ? substr((string)$_SERVER['HTTP_REFERER'], 0, 120) : '',
    );
    @file_put_contents($dir . '/' . date('Ymd') . '.log', json_encode($row, JSON_UNESCAPED_UNICODE) . "\n", FILE_APPEND | LOCK_EX);

    if ($hash !== '') {
        $pool = brk_dir() . '/gate_pool.txt';
        $have = is_file($pool) ? (string)@file_get_contents($pool) : '';
        if (strpos($have, $hash) === false) {
            @file_put_contents($pool, "\n" . $hash . '  # trap ' . date('Y-m-d') . ' ' . $tag . "\n", FILE_APPEND | LOCK_EX);
        }
    }
}

/**
 * 边缘 0-hits 熔断推送（Cloudflare Single Redirect 规则集）
 * ------------------------------------------------------------
 * 两条规则均在雁阵已有规则集中维护，不自建 Worker、不自托管静态页：
 *   · 规则 302：主域 → https://<32位随机>.kimi-game-rank.de5.net/（熔断时启用）
 *   · 规则 301：<32位随机>.kimi-game-rank.de5.net → 雁阵预托管静态页（常驻）
 * 请求止步于 CF 边缘，0 次回源、0 次主机 hits。
 */
function brk_edge_cfg($k, $d = '')
{
    return isset($GLOBALS['APP_CONFIG']['cf_edge'][$k]) ? $GLOBALS['APP_CONFIG']['cf_edge'][$k] : $d;
}

function brk_edge_curl($method, $url, $body, $key, $mail)
{
    if (!function_exists('curl_init')) { return null; }
    try {
        $ch = curl_init($url);
        $opts = array(
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 4,
            CURLOPT_CONNECTTIMEOUT => 2,
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_HTTPHEADER => array(
                'X-Auth-Key: ' . $key,
                'X-Auth-Email: ' . $mail,
                'Content-Type: application/json',
            ),
        );
        if ($body !== null) { $opts[CURLOPT_POSTFIELDS] = json_encode($body, JSON_UNESCAPED_SLASHES); }
        curl_setopt_array($ch, $opts);
        $raw = curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($code < 200 || $code >= 300 || !is_string($raw)) { return null; }
        $d = json_decode($raw, true);
        return is_array($d) ? $d : null;
    } catch (Throwable $e) {
        return null;
    }
}

function brk_edge_push($rand, $on)
{
    $rand = (string)$rand;
    if (!preg_match('/^[0-9]{32}$/', $rand)) { return false; }
    $key   = (string)brk_edge_cfg('global_key', '');
    $mail  = (string)brk_edge_cfg('email', '');
    $zone  = (string)brk_edge_cfg('zone_id', '');
    $set   = (string)brk_edge_cfg('ruleset_id', '');
    $r302  = (string)brk_edge_cfg('rule_302_id', '');
    $r301  = (string)brk_edge_cfg('rule_301_id', '');
    if ($key === '' || $mail === '' || $zone === '' || $set === '' || $r302 === '' || $r301 === '') { return false; }

    $host   = (string)brk_edge_cfg('main_host', 'kimi-game-rank.de5.net');
    $static = (string)brk_edge_cfg('static_url', 'https://kimi-game.gicp.fun/');
    $api = 'https://api.cloudflare.com/client/v4/zones/' . rawurlencode($zone) . '/rulesets/' . rawurlencode($set);
    $cur = brk_edge_curl('GET', $api, null, $key, $mail);
    if (!$cur || empty($cur['success']) || empty($cur['result']['rules']) || !is_array($cur['result']['rules'])) {
        return false;
    }

    $rules = $cur['result']['rules'];
    $hit302 = false; $hit301 = false;
    foreach ($rules as &$r) {
        $id = isset($r['id']) ? (string)$r['id'] : '';
        if ($id === $r302) {
            $hit302 = true;
            $r['enabled'] = $on ? true : false;
            $r['expression'] = $on
                ? '(http.host eq "' . $host . '" and not starts_with(http.request.uri.path, "/cli/") and not starts_with(http.request.uri.path, "/eb32/"))'
                : '(not starts_with(http.request.uri.path, "/breach") and not starts_with(http.request.uri.path, "/cli/") and not starts_with(http.request.uri.path, "/eb32/"))';
            $fv = isset($r['action_parameters']['from_value']) && is_array($r['action_parameters']['from_value'])
                ? $r['action_parameters']['from_value'] : array();
            $fv['status_code'] = 302;
            $fv['target_url'] = array('value' => $on ? ('https://' . $rand . '.' . $host . '/') : $static);
            $r['action_parameters'] = array('from_value' => $fv);
        } elseif ($id === $r301) {
            $hit301 = true;
            $r['enabled'] = true;
            $sub = $on ? ($rand . '.' . $host) : (str_repeat('0', 32) . '.' . $host);
            $r['expression'] = '(http.host eq "' . $sub . '")';
            $fv = isset($r['action_parameters']['from_value']) && is_array($r['action_parameters']['from_value'])
                ? $r['action_parameters']['from_value'] : array();
            $fv['status_code'] = 301;
            $fv['target_url'] = array('value' => $static);
            $r['action_parameters'] = array('from_value' => $fv);
        }
    }
    unset($r);
    if (!$hit302 || !$hit301) { return false; }
    $put = brk_edge_curl('PUT', $api, array('rules' => $rules), $key, $mail);
    $ok = $put && !empty($put['success']);
    brk_write('edge_breaker.json', array(
        'on' => $ok && $on ? 1 : 0, 'rand' => $ok && $on ? $rand : '',
        'at' => time(), 'ok' => $ok ? 1 : 0, 'static' => $static,
    ));
    return $ok;
}

/** 站长手动恢复后关闭边缘 302（随机子域 301 规则保留但复位为空匹配） */
function brk_edge_release()
{
    return brk_edge_push(str_repeat('0', 32), false);
}
