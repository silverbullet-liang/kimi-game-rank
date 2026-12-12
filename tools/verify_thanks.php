<?php
/**
 * 自检：鸣谢榜清单的完整性
 * ------------------------------------------------------------
 * 这个清单是硬编码的，最容易出的问题就是「改了代码、忘了记鸣谢」。
 * 本脚本不连库、不联网，只校验结构：
 *   1. 每条都有 id / title / sev / who，且 id 唯一；
 *   2. sev 必须能在权重表里查到（否则会静默按 1 分算，容易被忽略）；
 *   3. who 里的每个原始写法都必须在展示名映射里，否则榜上会露出内部键名；
 *   4. 不能出现空标题、空贡献人；
 *   5. 站长本人（silverbullet / 站长）不应出现在 who 里。
 *
 * 跑法：php tools/verify_thanks.php
 */
declare(strict_types=1);

/* app/thanks.php 只定义函数，无顶层依赖，可直接 require */
require_once dirname(__DIR__) . '/app/thanks.php';

$pass = 0; $fail = 0;
function okk($cond, $label) {
    global $pass, $fail;
    if ($cond) { $pass++; echo "  ok   $label\n"; }
    else { $fail++; echo "  FAIL $label\n"; }
}

$issues = thanks_issues();
$names  = thanks_display_names();

/* 权重表：与 thanks_sev_weight 的映射保持一致 */
$sevMap = array('P1', 'P1/P2', 'P1/非缺陷', 'P2', 'P2/P3', 'P2（预防）', 'P3', 'P3/P4', 'P4',
                '质询', '待量化', '待定', '信息不足');

$ids = array();
$allWho = array();
foreach ($issues as $it) {
    $id = isset($it['id']) ? (string)$it['id'] : '';
    okk($id !== '', '条目有 id（' . ($id ?: '空') . '）');
    okk(!isset($ids[$id]), 'id 唯一：' . $id);
    $ids[$id] = true;

    okk(!empty($it['title']), '有标题：' . $id);

    $sev = isset($it['sev']) ? (string)$it['sev'] : '';
    okk(in_array($sev, $sevMap, true), '严重程度在权重表内：' . $id . ' = ' . $sev);

    $who = isset($it['who']) && is_array($it['who']) ? $it['who'] : array();
    okk(count($who) > 0, '有贡献人：' . $id);
    foreach ($who as $w) {
        $allWho[$w] = true;
        okk(!preg_match('/silverbullet|站长/i', (string)$w), '不含站长本人：' . $id . ' / ' . $w);
    }
}

/* who 的每个原始写法都要有展示名 */
foreach (array_keys($allWho) as $w) {
    okk(isset($names[$w]), '贡献人有展示名：' . $w);
}

/* 本次反馈专项：Leaf（即 mc小叶）与 OhShare 的条目确实进榜 */
$hasLeafDev  = false;
$hasOhSubmit = false;
foreach ($issues as $it) {
    if (in_array('Leaf', $it['who'], true)) { $hasLeafDev = true; }
    if (in_array('OhShare', $it['who'], true)) { $hasOhSubmit = true; }
}
okk(in_array('BUG-024', array_column(thanks_issues(), 'id'), true), '鸣谢清单含访问排行反馈');
okk($hasLeafDev, '鸣谢清单含 Leaf（mc小叶）的反馈');
okk($hasOhSubmit, '鸣谢清单含 OhShare 的反馈');

echo "\n----------------------------------------------------\n";
echo "通过 " . $pass . "，失败 " . $fail . "\n";
exit($fail > 0 ? 1 : 0);
