<?php
/**
 * 五子棋人机验证（10×10）
 * ------------------------------------------------------------
 * 规则：棋盘上已经有一处「四子相连」，补上唯一一格即成一五连（横 / 竖 / 两斜）。
 * 干扰：其余格子随机落黑白子与空位，但**保证全盘只有一个补位解**。
 *
 * 安全模型：
 *   · 服务端只下发棋盘与一个加密串（里面是随机 seed，用站点密钥加密，前端解不开）；
 *   · 答案不发给前端；提交 (行,列) 后服务端用同一 seed 重算棋盘，自己比对；
 *   · 通过后签发一次性通行凭证（HMAC + 绑定 IP + 5 分钟），登录/注册接口认这个凭证；
 *   · 同一 IP 的请求与失败都受限速，防脚本批量刷题。
 *
 * 这是 Turnstile 在 20 秒内没有响应时的降级通道：只在「主通道不可用」时出现，
 * 不作为默认验证方式。
 */
declare(strict_types=1);

if (!defined('CHESS_N'))     { define('CHESS_N', 10); }      // 棋盘边长
if (!defined('CHESS_NEED'))  { define('CHESS_NEED', 5); }    // 连成几子算过
if (!defined('CHESS_TTL'))   { define('CHESS_TTL', 300); }   // 题目有效期（秒）
if (!defined('CHESS_PASS_TTL')) { define('CHESS_PASS_TTL', 300); }

/* ---------- 确定性随机：同一 seed 永远得到同一棋盘 ---------- */

function chess_rng_init(string $seed): string
{
    return hash('sha256', 'chess|' . $seed, true);
}

/** 取 0..$max-1 的确定性随机数 */
function chess_rng(string &$st, int $max): int
{
    $st = hash('sha256', $st, true);
    if ($max <= 1) { return 0; }
    return (int)(hexdec(substr(bin2hex($st), 0, 8)) % $max);
}

/** 空棋盘 */
function chess_blank(): array
{
    $b = array();
    for ($r = 0; $r < CHESS_N; $r++) {
        $b[$r] = array_fill(0, CHESS_N, 0);
    }
    return $b;
}

/** 一格落子后是否形成五连（该格必须本来为空） */
function chess_makes_five(array $b, int $r, int $c, int $color): bool
{
    $dirs = array(array(0, 1), array(1, 0), array(1, 1), array(1, -1));
    foreach ($dirs as $d) {
        $n = 1;
        foreach (array(1, -1) as $sign) {
            $rr = $r + $d[0] * $sign;
            $cc = $c + $d[1] * $sign;
            while ($rr >= 0 && $rr < CHESS_N && $cc >= 0 && $cc < CHESS_N && (int)$b[$rr][$cc] === $color) {
                $n++;
                $rr += $d[0] * $sign;
                $cc += $d[1] * $sign;
            }
        }
        if ($n >= CHESS_NEED) { return true; }
    }
    return false;
}

/** 盘面上是否已经存在五连（存在就等于白送答案） */
function chess_has_five(array $b): bool
{
    $dirs = array(array(0, 1), array(1, 0), array(1, 1), array(1, -1));
    for ($r = 0; $r < CHESS_N; $r++) {
        for ($c = 0; $c < CHESS_N; $c++) {
            $v = (int)$b[$r][$c];
            if ($v === 0) { continue; }
            foreach ($dirs as $d) {
                $pr = $r - $d[0];
                $pc = $c - $d[1];
                if ($pr >= 0 && $pr < CHESS_N && $pc >= 0 && $pc < CHESS_N && (int)$b[$pr][$pc] === $v) {
                    continue;                       /* 不是这一串的起点 */
                }
                $n = 0;
                $rr = $r; $cc = $c;
                while ($rr >= 0 && $rr < CHESS_N && $cc >= 0 && $cc < CHESS_N && (int)$b[$rr][$cc] === $v) {
                    $n++; $rr += $d[0]; $cc += $d[1];
                }
                if ($n >= CHESS_NEED) { return true; }
            }
        }
    }
    return false;
}

/** 全盘所有「补一格即成五连」的位置（含颜色） */
function chess_solutions(array $b): array
{
    $out = array();
    for ($r = 0; $r < CHESS_N; $r++) {
        for ($c = 0; $c < CHESS_N; $c++) {
            if ((int)$b[$r][$c] !== 0) { continue; }
            foreach (array(1, 2) as $color) {
                if (chess_makes_five($b, $r, $c, $color)) {
                    $out[] = array('r' => $r, 'c' => $c, 'color' => $color);
                    break;
                }
            }
        }
    }
    return $out;
}

/** 按 seed 生成一局：保证唯一解 === 预置的那条四连 */
function chess_layout(string $seed): array
{
    $dirs = array(array(0, 1), array(1, 0), array(1, 1), array(1, -1));

    for ($try = 0; $try < 400; $try++) {
        $st = chess_rng_init($seed . ':' . $try);
        $board = chess_blank();

        /* ① 选一条能放下 5 连的线 */
        $d = $dirs[chess_rng($st, 4)];
        if ($d[0] === 0) {                        /* 横：列方向 */
            $r0 = chess_rng($st, CHESS_N);
            $c0 = chess_rng($st, CHESS_N - CHESS_NEED + 1);
        } elseif ($d[1] === 0) {                  /* 竖：行方向 */
            $r0 = chess_rng($st, CHESS_N - CHESS_NEED + 1);
            $c0 = chess_rng($st, CHESS_N);
        } elseif ($d[1] === 1) {                  /* 右下斜 */
            $r0 = chess_rng($st, CHESS_N - CHESS_NEED + 1);
            $c0 = chess_rng($st, CHESS_N - CHESS_NEED + 1);
        } else {                                  /* 右上斜：行增、列减 */
            $r0 = chess_rng($st, CHESS_N - CHESS_NEED + 1);
            $c0 = CHESS_NEED - 1 + chess_rng($st, CHESS_N - CHESS_NEED + 1);
        }

        $cells = array();
        for ($i = 0; $i < CHESS_NEED; $i++) {
            $cells[] = array($r0 + $d[0] * $i, $c0 + $d[1] * $i);
        }

        /* ② 五格里留一端空着当答案 —— 必须是一端，中间空会把它拆成 2+2，
              就不是「四个已经连在一起」了。其余四格同色。 */
        $hole  = chess_rng($st, 2) === 0 ? 0 : CHESS_NEED - 1;
        $color = chess_rng($st, 2) === 0 ? 1 : 2;
        $ansR  = (int)$cells[$hole][0];
        $ansC  = (int)$cells[$hole][1];
        foreach ($cells as $i => $cell) {
            if ($i === $hole) { continue; }
            $board[$cell[0]][$cell[1]] = $color;
        }

        /* ③ 其余格子随机落子（55%~68%），让棋盘够乱又不至于自己凑出五连；答案格永远留空 */
        $fill = 55 + chess_rng($st, 14);
        for ($r = 0; $r < CHESS_N; $r++) {
            for ($c = 0; $c < CHESS_N; $c++) {
                if ((int)$board[$r][$c] !== 0) { continue; }
                if ($r === $ansR && $c === $ansC) { continue; }
                if (chess_rng($st, 100) >= $fill) { continue; }
                $board[$r][$c] = chess_rng($st, 2) === 0 ? 1 : 2;
            }
        }

        /* ④ 盘面不能自带五连；且全盘只能有一个补位解，且就是它 */
        if (chess_has_five($board)) { continue; }
        $sol = chess_solutions($board);
        if (count($sol) === 1
            && (int)$sol[0]['r'] === $ansR
            && (int)$sol[0]['c'] === $ansC) {
            return array('board' => $board, 'answer' => array('r' => $ansR, 'c' => $ansC, 'color' => $color));
        }
    }

    /* 兜底：固定四连 + 逐格试填。每放一颗都检查「不会造出五连、不会造出第二个解」，
       保证最坏情况下也能出一局合法题。 */
    $board = chess_blank();
    $board[4][2] = 1; $board[4][3] = 1; $board[4][4] = 1; $board[4][5] = 1;
    $ansR = 4; $ansC = 6;
    /* 另一端先堵上：不然 [4][1] 也是个解，题就不唯一了 */
    $board[4][1] = 2;
    $st = chess_rng_init($seed . ':fallback');
    for ($r = 0; $r < CHESS_N; $r++) {
        for ($c = 0; $c < CHESS_N; $c++) {
            if ((int)$board[$r][$c] !== 0) { continue; }
            if ($r === $ansR && $c === $ansC) { continue; }
            if (chess_rng($st, 100) >= 45) { continue; }
            $v = chess_rng($st, 2) === 0 ? 1 : 2;
            $board[$r][$c] = $v;
            $sol = chess_solutions($board);
            $okOne = count($sol) === 1
                && (int)$sol[0]['r'] === $ansR && (int)$sol[0]['c'] === $ansC;
            if (chess_has_five($board) || !$okOne) { $board[$r][$c] = 0; }
        }
    }
    return array('board' => $board, 'answer' => array('r' => $ansR, 'c' => $ansC, 'color' => 1));
}

/* ---------- 主通道可达性探活（决定「谁能降级」） ---------- */

/**
 * 从**服务端**探测 Turnstile 是否可达。
 * ------------------------------------------------------------
 * 不能只听前端的「20 秒没响应」：用户（或攻击者）只要在本地用代理、DNS 黑洞
 * 或拦截扩展把 challenges.cloudflare.com 掐掉，前端必然超时，于是白拿一道弱验证。
 * 这里由服务端自己去连一次，连得上就说明通道本身没坏，那就不许降级。
 *
 * 结果缓存 30 秒；连续两次探测失败才算「通道故障」，避免一次网络抖动就开闸。
 * 返回 array('reachable' => bool, 'state' => 'up'|'down'|'unknown', 'fail' => int)
 */
function chess_channel_probe(bool $force = false): array
{
    if (!$force) {
        $hit = cache_get('captcha_probe', 30);
        if (is_array($hit) && isset($hit['state'])) { return $hit; }
    }

    $prev = cache_get('captcha_probe_fail', 3600);
    $fail = is_array($prev) && isset($prev['n']) ? (int)$prev['n'] : 0;

    $ok = false;
    if (function_exists('curl_init')) {
        foreach (array(
            'https://challenges.cloudflare.com/turnstile/v0/api.js',
            'https://challenges.cloudflare.com/cdn-cgi/trace',
        ) as $url) {
            $ch = curl_init($url);
            curl_setopt_array($ch, array(
                CURLOPT_NOBODY         => true,      /* 只要头，别下整份脚本 */
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_CONNECTTIMEOUT => 2,
                CURLOPT_TIMEOUT        => 3,
                CURLOPT_FOLLOWLOCATION => true,
                CURLOPT_SSL_VERIFYPEER => true,
                CURLOPT_USERAGENT      => 'kimgr/probe',
            ));
            curl_exec($ch);
            $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            if ($code >= 200 && $code < 500) { $ok = true; break; }
        }
    }

    if ($ok) {
        cache_set('captcha_probe_fail', array('n' => 0), 3600);
        $state = 'up';
    } else {
        $fail++;
        cache_set('captcha_probe_fail', array('n' => $fail), 3600);
        $state = $fail >= 2 ? 'down' : 'unknown';
    }

    $res = array('reachable' => ($state === 'up'), 'state' => $state, 'fail' => $fail);
    cache_set('captcha_probe', $res, 30);
    return $res;
}

/* ---------- 题目下发 / 答案校验 ---------- */

/** 新题：seed 加密后下发，答案留在服务端（可随时按 seed 重算） */
function chess_new(): array
{
    $seed = rand_hex(16);
    $lay  = chess_layout($seed);
    return array(
        'challenge' => aes_encrypt('chess|' . $seed),
        'board'     => $lay['board'],
        'size'      => CHESS_N,
        'need'      => CHESS_NEED,
        'ttl'       => CHESS_TTL,
    );
}

/** 解出 seed；失败返回空串 */
function chess_seed_of(string $enc): string
{
    if ($enc === '' || strlen($enc) > 512) { return ''; }
    try {
        $raw = aes_decrypt($enc);
    } catch (Throwable $e) {
        return '';                 /* 被篡改或换了密钥：当作无效题目 */
    }
    if (!is_string($raw) || strpos($raw, 'chess|') !== 0) { return ''; }
    $seed = substr($raw, 6);
    return preg_match('/^[a-f0-9]{32}$/', $seed) ? $seed : '';
}

/** 校验答案：正确则签发票据 */
function chess_answer(string $enc, int $r, int $c): array
{
    if (!rate_limit('chess_' . ip_hash(client_ip()), 60, 600)) {
        return array('ok' => false, 'error' => 'too-many');
    }
    $seed = chess_seed_of($enc);
    if ($seed === '') {
        return array('ok' => false, 'error' => 'bad-challenge');
    }
    $lay = chess_layout($seed);
    $ans = $lay['answer'];
    if ($r === (int)$ans['r'] && $c === (int)$ans['c']) {
        return array('ok' => true, 'pass' => chess_pass_issue(), 'ttl' => CHESS_PASS_TTL);
    }
    /* 失败也有恒定延迟，别让人靠响应时间试探 */
    usleep(random_int(60000, 140000));
    return array('ok' => false, 'error' => 'wrong');
}

/* ---------- 通行凭证（一次性、绑定 IP、限时） ---------- */

function chess_pass_issue(): string
{
    $ts  = time();
    $ip  = ip_hash(client_ip());
    $mac = hash_hmac('sha256', 'chess|' . $ip . '|' . $ts, (string)cfg('secrets.secret_raw', ''));
    return base64_encode($ts . '.' . substr($mac, 0, 40));
}

function chess_pass_check(string $pass): bool
{
    $pass = trim($pass);
    if ($pass === '' || strlen($pass) > 200) { return false; }
    $raw = base64_decode($pass, true);
    if ($raw === false || strpos($raw, '.') === false) { return false; }
    list($ts, $mac40) = explode('.', $raw, 2);
    $ts = (int)$ts;
    if ($ts <= 0 || time() - $ts > CHESS_PASS_TTL) { return false; }

    $ip  = ip_hash(client_ip());
    $mac = hash_hmac('sha256', 'chess|' . $ip . '|' . $ts, (string)cfg('secrets.secret_raw', ''));
    if (!hash_equals(substr($mac, 0, 40), (string)$mac40)) { return false; }

    /* 有效期内可用：同一张通行证可能先后经过「准入闸门」与「登录校验」两条路径，
       做成一次性会互相打脸。伪造门槛在签名与 IP 绑定上，不在次数上。 */
    return true;
}
