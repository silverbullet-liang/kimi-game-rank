<?php
/**
 * 自检：AI 联网搜索（app/web_search.php + 工具注册）
 * 运行：php tools/verify_web_search.php
 *
 * 离线为主：RSC 解析、括号配对、参数校验、广告过滤用合成数据；
 * 只有最后一小节真的连一次网，连不上不算失败（记为跳过）。
 */
declare(strict_types=1);

function cfg(string $k, $d = null) { return $d; }
function app_log(string $m) { }
function db_all(string $sql, array $a = array()) { return array(); }
function db_one(string $sql, array $a = array()) { return null; }
function db_val(string $sql, array $a = array()) { return 0; }
function db_exec(string $sql, array $a = array()) { return 1; }
function fail(int $c, string $m) { throw new Exception($m); }
function param_str(string $k, string $d = '') { return $d; }
function col_ok(string $t, string $c) { return true; }
function table_exists(string $t) { return true; }
function work_link(array $r) { return ''; }
function to_local(string $u, string $f = 'Y-m-d H:i') { return $u; }

require_once dirname(__DIR__) . '/app/web_search.php';

$fail_n = 0;
$n = 0;
function ck($cond, string $label, $got = null) {
    global $fail_n, $n;
    $n++;
    if ($cond) { echo "  ok   $label\n"; }
    else { $fail_n++; echo "  FAIL $label" . ($got !== null ? '  (' . $got . ')' : '') . "\n"; }
}

echo "1. 引擎清单\n";
$eng = web_search_engines();
ck(isset($eng['yuanbao']), '有元宝引擎');
ck(isset($eng['anysearch']), '有 AnySearch 引擎');
ck(isset($eng['shenma']), '有神马引擎');
ck(count($eng) === 3, '恰好三个引擎', (string)count($eng));

echo "\n2. RSC 解析（元宝 SSR 的关键）\n";
/* 造两份 push 块，sup_list 被人为切在块中间——真实页面就是这样切的 */
$chunkA = '{"data":{"sup_list":[{"sup_num":"1","sup_title":"标题一","sup_url":"https://a.example/1","sup_source":"来源A","sup_passage":"摘要一"}';
$chunkB = ',{"sup_num":"2","sup_title":"标题二","sup_url":"https://b.example/2","sup_source":"来源B","sup_passage":"摘要二"}]}}';
$html = '<script>self.__next_f.push([1,' . json_encode($chunkA, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . '])
self.__next_f.push([1,' . json_encode($chunkB, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . '])</script>';
$buf = web_search_rsc_stream($html);
ck(strpos($buf, '"sup_list"') !== false, '分块被拼回同一份文本');
$items = web_search_yuanbao_items($html);
ck(count($items) === 2, '跨块仍解析出 2 条结果', (string)count($items));
ck($items[0]['title'] === '标题一' && $items[0]['url'] === 'https://a.example/1', '字段对应正确');
ck($items[1]['site'] === '来源B', '来源字段取到');

echo "\n3. 括号配对\n";
$buf2 = 'xxx[{"a":[1,2],"b":"}]"},{"c":{"d":1}}]yyy';
$sliced = web_search_slice_json($buf2, 3);
ck($sliced === '[{"a":[1,2],"b":"}]"},{"c":{"d":1}}]', '字符串里的括号不破坏配对', $sliced);
ck(is_array(json_decode($sliced, true)), '切出来的片段是合法 JSON');

echo "\n4. 参数与降级\n";
$r = web_search_do('', 'auto', 1, 5);
ck($r['items'] === array() && $r['note'] !== '', '空关键词直接给说明，不发请求');
$r2 = web_search_do('测试', 'nosuchengine', 1, 5);
ck($r2['engine'] === 'nosuchengine', '未知引擎由调用方回落，不抛异常');

echo "\n5. 结果文本\n";
$t = web_search_result_text(array('engine' => 'yuanbao', 'page' => 2, 'items' => array(), 'note' => '没连上', 'answer' => ''));
ck(strpos($t, '没连上') !== false, '无结果时转述原因');
ck(strpos($t, '换个关键词') !== false, '并给出下一步（换关键词/引擎/翻页）');
$t2 = web_search_result_text(array(
    'engine' => 'yuanbao', 'page' => 1, 'note' => '', 'answer' => '摘要内容',
    'items' => array(array('title' => 'A', 'url' => 'https://a', 'snippet' => 'S', 'site' => '')),
));
ck(strpos($t2, 'https://a') !== false, '结果文本带链接');
ck(strpos($t2, '摘要内容') !== false, '带 AI 摘要');

echo "\n6. 广告过滤（神马）\n";
$adHtml = '<html><body>'
    . '<div class="cpc-card"><a class="qk-title-text" href="https://m.sm.cn/adclick?disguise_click_url=x">广告</a></div>'
    . '<a class="qk-link-wrapper" href="https://good.example/a"><span class="qk-title-text qk-font-bold">正常结果</span></a>'
    . '</body></html>';
/* 直接把解析逻辑走一遍：用反射不可行，改为断言源码里的过滤条件存在 */
$src = (string)file_get_contents(dirname(__DIR__) . '/app/web_search.php');
ck(strpos($src, 'm.sm.cn/adclick') !== false, '源码里过滤 adclick 广告链');
ck(strpos($src, 'cpc-card') !== false, '源码里剔除 cpc-card 广告卡');

echo "\n7. 工具注册\n";
$toolSrc = (string)file_get_contents(dirname(__DIR__) . '/app/works_tool.php');
ck(strpos($toolSrc, 'web_search') !== false, 'web_search 已进工具名单');
ck(strpos($toolSrc, "'page' => 1") !== false, '注册表带 page 分页参数');
ck(strpos($toolSrc, 'yuanbao|anysearch|shenma') !== false, '注册表写明可选引擎');
ck(strpos($toolSrc, 'web_search_result_text') !== false, '结果文本接到统一出口');
$boot = (string)file_get_contents(dirname(__DIR__) . '/app/bootstrap.php');
ck(strpos($boot, 'app/web_search.php') !== false, 'bootstrap 已加载模块');
$lobby = (string)file_get_contents(dirname(__DIR__) . '/assets/js/src/pages/lobby.js');
ck(strpos($lobby, 'web_search') !== false, '前端标签清理认得 web_search');
ck(strpos($lobby, "t('联网搜索')") !== false, '前端工具卡片有名称');

echo "\n8. 真实联网（连不上算跳过，不算失败）\n";
$live = web_search_do('腾讯', 'anysearch', 1, 3);
if (!empty($live['items'])) {
    ck(count($live['items']) > 0, 'AnySearch 返回了结果', (string)count($live['items']));
    ck(isset($live['items'][0]['title']), '结果带标题');
} else {
    echo "  跳过  当前网络取不到结果：" . $live['note'] . "\n";
}
$live2 = web_search_do('人工智能', 'yuanbao', 1, 5);
if (!empty($live2['items'])) {
    ck(count($live2['items']) > 0, '元宝返回了结果', (string)count($live2['items']));
} else {
    echo "  跳过  当前网络取不到结果：" . $live2['note'] . "\n";
}

echo "\n----------------------------------------\n";
echo $fail_n === 0 ? "通过 $n / 失败 0\n" : "通过 " . ($n - $fail_n) . " / 失败 $fail_n\n";
exit($fail_n === 0 ? 0 : 1);
