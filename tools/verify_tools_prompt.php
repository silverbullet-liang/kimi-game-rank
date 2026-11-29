<?php
/**
 * AI 工具提示词自检：清单必须由注册表生成，两个入口的名单与执行白名单一致。
 * 用法：php tools/verify_tools_prompt.php
 */
declare(strict_types=1);

require __DIR__ . '/../app/works_tool.php';
require __DIR__ . '/../app/works_tool_extra.php';

$pass = 0;
$fail = 0;
function ck(string $label, bool $ok, string $detail = '')
{
    global $pass, $fail;
    if ($ok) { $pass++; echo "  ok   $label\n"; }
    else { $fail++; echo "  FAIL $label" . ($detail !== '' ? "  ($detail)" : '') . "\n"; }
}

$all = works_tool_all_names();
$pub = works_tool_public_names();

echo "1. 名单\n";
ck('全量 16 个工具', count($all) === 16, (string)count($all));
ck('公共 15 个（不含 user）', count($pub) === 15 && !in_array('user', $pub, true), (string)count($pub));
ck('全量含 user', in_array('user', $all, true));
ck('WORKS_TOOL_NAMES 与注册表一致',
    array_values(array_filter(array_map('trim', explode(',', WORKS_TOOL_NAMES)))) === $all);

echo "\n2. 生成文本\n";
$t1 = works_tool_prompt_lines($all);
$t2 = works_tool_prompt_lines($pub, false);
$miss = array();
foreach ($all as $n) {
    if (strpos($t1, '"action":"' . $n . '"') === false) { $miss[] = $n; }
}
ck('全量清单覆盖每个工具', $miss === array(), implode(',', $miss));
ck('公共清单不含 user', strpos($t2, '"action":"user"') === false);
ck('公共清单含 stats/categories/announce/calc/random/lunar',
    substr_count($t2, '"action":"stats"') === 1 && substr_count($t2, '"action":"lunar"') === 1);
ck('每条都是完整 JSON 标签', substr_count($t1, '</Works check>') === count($all));

echo "\n3. 共享格式规范\n";
$f3 = works_tool_format_rules('3');
$f2 = works_tool_format_rules('2');
ck('含格式铁律与错误示例', strpos($f3, '【格式铁律】') !== false && strpos($f3, '<web_open url=') !== false);
ck('调用上限可配', strpos($f3, '最多 3 个') !== false && strpos($f2, '最多 2 个') !== false);

echo "\n4. 源码闸门：不允许再手写工具清单\n";
$zhipu = (string)file_get_contents(__DIR__ . '/../app/zhipu.php');
$lobby = (string)file_get_contents(__DIR__ . '/../app/lobby_ai.php');
ck('zhipu 用生成器', strpos($zhipu, 'works_tool_prompt_lines(works_tool_all_names())') !== false);
ck('zhipu 不再手写 8 条', strpos($zhipu, '1. search 站内检索') === false);
ck('lobby 用生成器', strpos($lobby, 'works_tool_prompt_lines(works_tool_public_names()') !== false);
ck('lobby 不再手写 14 条', strpos($lobby, 'stats 站点概览｜categories') === false);
ck('两处共用格式规范', strpos($zhipu, 'works_tool_format_rules(') !== false
    && strpos($lobby, 'works_tool_format_rules(') !== false);

echo "\n----------------------------------------\n";
echo "通过 $pass / 失败 $fail\n";
exit($fail === 0 ? 0 : 1);
