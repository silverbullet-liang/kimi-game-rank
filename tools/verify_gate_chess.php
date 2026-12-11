<?php
/* 准入闸门自检：verify 必须用真实 channel，且脚本失败要回退补位题（纯静态，不联网） */
declare(strict_types=1);
$root = dirname(__DIR__);
$gate = (string)file_get_contents($root . '/app/gate.php');
$api  = (string)file_get_contents($root . '/api/gate.php');
$cap  = (string)file_get_contents($root . '/app/captcha.php');
$boot = (string)file_get_contents($root . '/app/bootstrap.php');
$pass = 0; $fail = 0;
function ck(string $n, bool $ok) { global $pass, $fail; echo ($ok ? 'ok  ' : 'FAIL') . '  ' . $n . "\n"; if ($ok) { $pass++; } else { $fail++; } }

ck('闸门 JS 不再写死 cap_channel=turnstile', strpos($gate, "cap_channel=turnstile") === false);
ck('闸门 verify 用真实 channel 变量', strpos($gate, "cap_channel=' + encodeURIComponent(ch)") !== false);
ck('闸门服务端用动态 channel 校验', strpos($api, "param_str('cap_channel', '')") !== false);
ck('闸门脚本加载带三次重试', strpos($gate, 'loadScript(cfg.script, 3') !== false);
ck('闸门加载失败自动回退补位题', strpos($gate, 'chessFallback()') !== false);
ck('闸门补位题用 chess 通道提交', strpos($gate, "channel = 'chess'") !== false);
ck('闸门补位题调服务端出题接口', strpos($gate, '/api/chess.php?action=') !== false);
ck('后端 captcha_verify 认 chess', strpos($cap, '$channel === \'chess\'') !== false);
ck('chess 凭证校验函数存在', strpos((string)file_get_contents($root . '/app/captcha_chess.php'), 'function chess_pass_check') !== false);
ck('bootstrap 已引入 captcha_chess.php', strpos($boot, "captcha_chess.php") !== false);

echo "\n通过 {$pass}，失败 {$fail}\n";
exit($fail ? 1 : 0);
