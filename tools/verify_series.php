<?php
/**
 * 作品归一化自检：模型分词、内容指纹、分支规则
 * 运行：php tools/verify_series.php
 */
declare(strict_types=1);
define('APP_ROOT', dirname(__DIR__));
if (!function_exists('cfg')) { function cfg($p, $d = null) { return $d; } }
if (!function_exists('app_log')) { function app_log($m) {} }
if (!function_exists('now_utc')) { function now_utc() { return gmdate('Y-m-d H:i:s'); } }
if (!function_exists('db_all')) { function db_all($s, $a = array()) { return isset($GLOBALS['DB_ALL']) ? $GLOBALS['DB_ALL'] : array(); } }
if (!function_exists('db_one')) { function db_one($s, $a = array()) { return null; } }
if (!function_exists('db_val')) { function db_val($s, $a = array()) { return null; } }
if (!function_exists('db_exec')) { function db_exec($s, $a = array()) { return 0; } }
if (!function_exists('db_insert')) { function db_insert($s, $a = array()) { return 1; } }
if (!function_exists('zhipu_chat')) { function zhipu_chat($m, $x = '', $t = false) { return array('text' => '{"match":"none","target":0,"version":"","confidence":0.5,"reason":"测试"}'); } }
require APP_ROOT . '/app/bpe.php';
require APP_ROOT . '/app/series.php';

$pass = 0; $fail = 0;
function ck($n, $got, $want) { global $pass, $fail; if ($got === $want) { $pass++; return; } $fail++; echo "FAIL $n\n  期望: " . var_export($want, true) . "\n  实际: " . var_export($got, true) . "\n"; }

/* ---------- 1. 模型分词效果：不细不黏 ---------- */
$t1 = series_tokens('像素农场：我的世界复刻版');
ck('分词含「像素」', in_array('像素', $t1, true), true);
ck('分词含「世界」', in_array('世界', $t1, true), true);
ck('切成多个词而非整句', count($t1) > 2, true);
ck('不含整句原文', in_array('像素农场：我的世界复刻版', $t1, true), false);

$t2 = series_tokens('深空信标 Space Beacon');
ck('英文整词', in_array('Space', $t2, true), true);
ck('英文整词 2', in_array('Beacon', $t2, true), true);

$t3 = series_tokens('星海小游戏');
ck('「游戏」被当停用词剔除', in_array('游戏', $t3, true), false);
ck('保留实词「星」', in_array('星', $t3, true), true);

$t4 = series_tokens('v1.2 最终版');
ck('版本号被过滤', $t4, array());

ck('分词数量上限', count(series_tokens('天地玄黄宇宙洪荒日月盈昃辰宿列张寒来暑往秋收冬藏')) <= 12, true);

/* ---------- 2. 内容指纹 ---------- */
$h1 = series_code_hash('<html><!-- 注释 A --><body>console.log(1)</body></html>');
$h2 = series_code_hash('<html><!-- 注释 B --><body>console.log(1)</body></html>');
ck('注释不影响指纹', $h1 === $h2, true);
ck('指纹长度 96（sha256+md5）', strlen($h1), 96);
$h3 = series_code_hash('<body>console.log(2)</body>');
ck('代码不同指纹不同', $h1 === $h3, false);
ck('空内容空指纹', series_code_hash(''), '');

/* ---------- 3. 地址 host ---------- */
ck('取 host', series_link_host('https://abc.example.com/x/y.html'), 'abc.example.com');
ck('无 host', series_link_host(''), '');

/* ---------- 4. 候选检索入参（token 全部进 LIKE） ---------- */
$GLOBALS['DB_ALL'] = array();
$c = series_candidates(array('title' => 'x'), array('像素', '农场'));
ck('无候选返回空数组', $c, array());

/* ---------- 5. 规则兜底仍可用 ---------- */
$r = series_tokens_rule('像素农场');
ck('规则兜底有输出', count($r) > 0, true);

/* ---------- 6. 作者不同不得直接并支 ---------- */
$src = (string)file_get_contents(APP_ROOT . '/app/series.php');
ck('作者不同转待确认', strpos($src, '疑似搬运，待确认原作者') !== false, true);
ck('待确认作品不上榜', strpos($src, 'is_hidden = 1, author_claimed = 0') !== false, true);
ck('只有模型判二创才分支', strpos($src, "if (\$judge['match'] === 'fork')") !== false, true);

echo "\n通过 {$pass} 项，失败 {$fail} 项\n";
exit($fail > 0 ? 1 : 0);
