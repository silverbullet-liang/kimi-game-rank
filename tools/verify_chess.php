<?php
/**
 * 五子棋降级验证自检
 * 用法：php tools/verify_chess.php
 */
declare(strict_types=1);

$GLOBALS['CHESS_IP'] = '203.0.113.9';
$GLOBALS['CHESS_RL_OK'] = true;
$GLOBALS['CHESS_CACHE'] = array();

function cfg($k, $d = null) { return $k === 'secrets.secret_raw' ? 'test-secret' : $d; }
function ip_hash($ip) { return hash('sha256', 'salt|' . $ip); }
function client_ip() { return $GLOBALS['CHESS_IP']; }
function rate_limit($k, $n, $w) { return $GLOBALS['CHESS_RL_OK']; }
function cache_get($k, $ttl) { return isset($GLOBALS['CHESS_CACHE'][$k]) ? $GLOBALS['CHESS_CACHE'][$k] : null; }
function cache_set($k, $v, $ttl) { $GLOBALS['CHESS_CACHE'][$k] = $v; return true; }
function app_log($m) {}

require __DIR__ . '/../app/crypto.php';
require __DIR__ . '/../app/captcha_chess.php';

$pass = 0;
$fail = 0;
function ck(string $label, bool $ok, string $detail = '')
{
    global $pass, $fail;
    if ($ok) { $pass++; echo "  ok   $label\n"; }
    else { $fail++; echo "  FAIL $label" . ($detail !== '' ? "  ($detail)" : '') . "\n"; }
}

echo "1. 题目生成（60 局）\n";
$bad = array();
$seeds = array();
for ($i = 0; $i < 60; $i++) {
    $seed = rand_hex(16);
    $lay  = chess_layout($seed);
    $b    = $lay['board'];
    $a    = $lay['answer'];
    $seeds[] = $seed;
    if (count($b) !== 10) { $bad[] = '行数'; continue; }
    foreach ($b as $row) { if (count($row) !== 10) { $bad[] = '列数'; break; } }
    if ((int)$b[$a['r']][$a['c']] !== 0) { $bad[] = '答案格非空'; }
    if (chess_has_five($b)) { $bad[] = '盘面自带五连'; }
    $sol = chess_solutions($b);
    if (count($sol) !== 1) { $bad[] = '解数=' . count($sol); }
    elseif ((int)$sol[0]['r'] !== (int)$a['r'] || (int)$sol[0]['c'] !== (int)$a['c']) { $bad[] = '解不等于答案'; }
}
ck('60 局全部为 10×10、无现成五连、唯一解且答案格为空', $bad === array(), implode(',', array_slice(array_count_values($bad) ? array_keys(array_count_values($bad)) : array(), 0, 4)));

echo "\n2. 四连是连着的（答案在一端）\n";
$lay = chess_layout(rand_hex(16));
$b = $lay['board']; $a = $lay['answer']; $color = (int)$a['color'];
$n4 = 0;
for ($dr = -1; $dr <= 1; $dr++) {
    for ($dc = -1; $dc <= 1; $dc++) {
        if ($dr === 0 && $dc === 0) { continue; }
        $n = 0;
        $rr = $a['r'] + $dr; $cc = $a['c'] + $dc;
        while ($rr >= 0 && $rr < 10 && $cc >= 0 && $cc < 10 && (int)$b[$rr][$cc] === $color) {
            $n++; $rr += $dr; $cc += $dc;
        }
        if ($n >= 4) { $n4 = $n; }
    }
}
ck('答案格旁边有 ≥4 颗同色棋（补上即五连）', $n4 >= 4, (string)$n4);

echo "\n3. 下发与答案校验\n";
$q = chess_new();
ck('challenge 非空且不是明文 seed', $q['challenge'] !== '' && strpos($q['challenge'], 'chess|') === false);
ck('下发里没有 answer 字段', !isset($q['answer']));
ck('seed 可还原', strlen(chess_seed_of($q['challenge'])) === 32);

$seed = chess_seed_of($q['challenge']);
$truth = chess_layout($seed)['answer'];
$good = chess_answer($q['challenge'], (int)$truth['r'], (int)$truth['c']);
ck('答对 → 通过并给凭证', !empty($good['ok']) && !empty($good['pass']));
ck('凭证可校验', chess_pass_check((string)$good['pass']) === true);
ck('凭证被篡改则不通过', chess_pass_check(substr((string)$good['pass'], 0, -2) . 'AA') === false);

$wrong = chess_answer($q['challenge'], ((int)$truth['r'] + 1) % 10, (int)$truth['c']);
ck('答错 → 拒绝', empty($wrong['ok']));

ck('坏 challenge 被拒', chess_answer('Zm9v', 0, 0)['ok'] === false);

echo "\n4. 凭证绑定 IP 与时限\n";
$passTok = (string)$good['pass'];
$GLOBALS['CHESS_IP'] = '198.51.100.7';
ck('换 IP 后凭证失效', chess_pass_check($passTok) === false);
$GLOBALS['CHESS_IP'] = '203.0.113.9';

$raw = base64_decode($passTok, true);
list($ts, $mac) = explode('.', $raw, 2);
$oldTok = base64_encode(((int)$ts - CHESS_PASS_TTL - 10) . '.' . $mac);
ck('过期凭证失效', chess_pass_check($oldTok) === false);

echo "\n5. 限速闸门\n";
$GLOBALS['CHESS_RL_OK'] = false;
$r = chess_answer($q['challenge'], (int)$truth['r'], (int)$truth['c']);
ck('超限时拒绝并给出 too-many', empty($r['ok']) && ($r['error'] ?? '') === 'too-many');
$GLOBALS['CHESS_RL_OK'] = true;

echo "\n6. 源码闸门\n";
$src = (string)file_get_contents(__DIR__ . '/../app/captcha_chess.php');
ck('答案不在下发结构里', strpos($src, "'answer'     =>") === false);
ck('闸门放行 chess 接口', strpos((string)file_get_contents(__DIR__ . '/../app/gate.php'), '/api/chess.php') !== false);
ck('captcha_verify 认 chess 通道',
    strpos((string)file_get_contents(__DIR__ . '/../app/captcha.php'), "channel === 'chess'") !== false);

echo "\n7. 降级门槛：由服务端探活决定\n";
$apiSrc  = (string)file_get_contents(__DIR__ . '/../api/chess.php');
$coreSrc = (string)file_get_contents(__DIR__ . '/../app/captcha_chess.php');
ck('发题前先探活', strpos($apiSrc, 'chess_channel_probe()') !== false);
ck('通道可达时拒绝发题（409）',
    strpos($apiSrc, "'up'") !== false && strpos($apiSrc, 'fail(409') !== false);
ck('连续两次失败才算故障', strpos($coreSrc, '>= 2') !== false && strpos($coreSrc, "'down' : 'unknown'") !== false);
ck('探活结果有缓存（不每次请求都连外网）', strpos($coreSrc, "'captcha_probe', 30") !== false);
ck('探活只取头部，不下载整份脚本', strpos($coreSrc, 'CURLOPT_NOBODY') !== false);

/* 真实探一次：只断言返回值结构合法，不假设当前网络状况 */
$pr = chess_channel_probe(true);
ck('探活返回结构合法',
    is_array($pr) && isset($pr['state']) && in_array($pr['state'], array('up', 'down', 'unknown'), true),
    (string)($pr['state'] ?? '?'));

echo "\n----------------------------------------\n";
echo "通过 $pass / 失败 $fail\n";
exit($fail === 0 ? 0 : 1);
