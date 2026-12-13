<?php
/**
 * 用真实 glm-4-flash 跑判定提示词的边界样本（消耗少量额度）。
 * 运行：php tools/probe_author_ai.php
 */
declare(strict_types=1);

define('APP_ROOT', dirname(__DIR__));
if (!function_exists('cfg')) { function cfg($p, $d = null) { return $d; } }
if (!function_exists('app_log')) { function app_log($m) {} }
if (!function_exists('fail')) { function fail($c, $m) { throw new RuntimeException($m); } }
if (!function_exists('now_utc')) { function now_utc() { return gmdate('Y-m-d H:i:s'); } }
if (!function_exists('rand_hex')) { function rand_hex($n = 8) { return bin2hex(random_bytes($n)); } }
if (!function_exists('cache_get')) { function cache_get($k, $t = 0) { return null; } }
if (!function_exists('cache_set')) { function cache_set($k, $v, $t = 0) {} }
if (!function_exists('json_out')) { function json_out($c, $m) { throw new RuntimeException($m); } }
if (!function_exists('table_exists')) { function table_exists($t) { return false; } }
if (!function_exists('column_exists')) { function column_exists($t, $c) { return false; } }
if (!function_exists('db_one')) { function db_one($s, $a = array()) { return null; } }
if (!function_exists('db_val')) { function db_val($s, $a = array()) { return null; } }
if (!function_exists('db_exec')) { function db_exec($s, $a = array()) { return 0; } }
if (!function_exists('db_insert')) { function db_insert($s, $a = array()) { return 1; } }
if (!function_exists('kimi_list_feeds')) { function kimi_list_feeds($t, $c = '', $p = '', $n = 0, $u = '') { return array(); } }
if (!function_exists('kimi_call')) { function kimi_call($p, $a, $t) { return array(); } }

require APP_ROOT . '/app/zhipu.php';
require APP_ROOT . '/app/author.php';

$samples = array(
    'A. 原创（署名一致，无原作痕迹）' => "【作品标题】深空信标\n【作品简介】一个用 Canvas 做的太空射击小游戏，全部由我独立完成。\n【Kimi 社区发布者】小周\n【网页标题】深空信标\n【网页简介】一个太空射击小游戏\n【网页作者】小周",
    'B. 二创（提到原作者 + 有改动）' => "【作品标题】星海小游戏 改\n【作品简介】在阿澈原版基础上换了操作手感，加了两个关卡。\n【Kimi 社区发布者】小周\n【页面注释】- 基于 @阿澈 的原始版本改编，改动了操作手感与关卡",
    'C. 搬运（明确转载）' => "【作品标题】像素农场\n【作品简介】转载自小林，原作者做的，我只是搬运。\n【Kimi 社区发布者】小周\n【网页作者】小林",
    'D. 只提到作者、无借用' => "【作品标题】读《游戏设计之道》的笔记\n【作品简介】参考了阿澈写的文章，但代码和玩法都是我独立实现的，与他的作品无关。\n【Kimi 社区发布者】小周",
    'F. 注释署名他人且冒用' => "【作品标题】光年之外\n【作品简介】一个跑酷小游戏。\n【Kimi 社区发布者】小周\n【页面注释】- Designed & developed by 阿澈\n- © 2026 阿澈",
    'E. 无任何线索' => "【作品标题】一个方块\n【作品简介】一个方块在屏幕上移动。\n【Kimi 社区发布者】小周\n【网页标题】一个方块",
);

foreach ($samples as $name => $text) {
    $t0 = microtime(true);
    $r = author_judge($text);
    printf("%-24s kind=%-10s author=%-8s conf=%.2f reason=%s  (%.1fs)\n",
        $name, $r['kind'], $r['original_author'] === '' ? '—' : $r['original_author'],
        $r['confidence'], $r['reason'], microtime(true) - $t0);
}
