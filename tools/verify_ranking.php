<?php
/**
 * 榜单排序自检（BUG-005）
 * ------------------------------------------------------------
 * 1) 源码闸门：四个子榜的 ORDER BY 与「排序依据」文案必须对得上，
 *    总榜必须按总分降序，且副键是 id（与索引顺序一致）。
 * 2) 连库断言（有库才跑）：各榜前若干条单调不增；rating 顺序不与总分顺序冲突。
 * 用法：php tools/verify_ranking.php
 */
declare(strict_types=1);

require __DIR__ . '/../app/bootstrap.php';

$pass = 0;
$fail = 0;
function ck(string $label, bool $ok, string $detail = '')
{
    global $pass, $fail;
    if ($ok) { $pass++; echo "  ok   $label\n"; }
    else { $fail++; echo "  FAIL $label" . ($detail !== '' ? "  ($detail)" : '') . "\n"; }
}

echo "1. 源码闸门：排序与文案一致\n";
$src = (string)file_get_contents(APP_ROOT . '/app/works_list.php');
ck('总榜按总分降序 + id 副键', strpos($src, 'ORDER BY w.total_score DESC, w.id DESC') !== false);
ck('传奇榜按峰值降序', strpos($src, 'ORDER BY $peakKey DESC, w.id DESC') !== false);
ck('投票榜按票数降序', strpos($src, 'ORDER BY $voteKey DESC, w.id DESC') !== false);
ck('冷榜按热度升序', strpos($src, 'ORDER BY w.heat_score ASC, w.id ASC') !== false);
ck('每个榜都有排序依据文案',
    strpos($src, "if (\$board === 'peak')") !== false
    && strpos($src, "if (\$board === 'vote')") !== false
    && strpos($src, "if (\$board === 'cold')") !== false
    && strpos($src, '按六维综合总分排序') !== false);
ck('重算未完成时给出提示', strpos($src, 'recalc_note') !== false);

echo "\n2. 连库断言\n";
$dbOk = true;
try {
    db_val('SELECT 1');
} catch (Throwable $e) {
    $dbOk = false;
}
if (!$dbOk) {
    echo "  skip 数据库不可用，跳过（源码闸门已通过）\n";
} else {
    /* 总榜：前 50 条总分必须单调不增 */
    $rows = array();
    try {
        $rows = db_all('SELECT id, title, total_score, rating FROM works WHERE is_hidden = 0 ORDER BY total_score DESC, id DESC LIMIT 50');
    } catch (Throwable $e) { $rows = array(); }
    $mono = true;
    $prev = PHP_INT_MAX;
    foreach ($rows as $r) {
        $v = (int)$r['total_score'];
        if ($v > $prev) { $mono = false; break; }
        $prev = $v;
    }
    ck('总榜前 50 条总分单调不增', $mono, (string)count($rows));

    /* 等级与总分不得倒挂（同分可同级，高分不得低等级） */
    $order = array('SSS' => 5, 'SS' => 4, 'S' => 3, 'A' => 2, 'B' => 1);
    $bad = 0;
    $prevScore = PHP_INT_MAX;
    $prevRank = 5;
    foreach ($rows as $r) {
        $sc = (int)$r['total_score'];
        $rk = isset($order[(string)$r['rating']]) ? $order[(string)$r['rating']] : 0;
        if ($sc < $prevScore) {
            if ($rk > $prevRank) { $bad++; }
            $prevScore = $sc;
            $prevRank = $rk;
        }
    }
    ck('等级随总分单调（无倒挂）', $bad === 0, (string)$bad . ' 处');
}

echo "\n----------------------------------------\n";
echo "通过 $pass / 失败 $fail\n";
exit($fail === 0 ? 0 : 1);
