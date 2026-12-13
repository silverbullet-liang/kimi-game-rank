<?php
/**
 * 作者归一化自检（离线部分）
 * 运行：php tools/verify_author.php
 */
declare(strict_types=1);

define('APP_ROOT', dirname(__DIR__));
if (!function_exists('cfg')) { function cfg($p, $d = null) { return $d; } }
if (!function_exists('app_log')) { function app_log($m) {} }
if (!function_exists('now_utc')) { function now_utc() { return gmdate('Y-m-d H:i:s'); } }
if (!function_exists('rand_hex')) { function rand_hex($n = 8) { return bin2hex(random_bytes($n)); } }
if (!function_exists('zhipu_chat')) { function zhipu_chat($m, $model = '', $thinking = false) { return array('text' => '{"kind":"original","original_author":"","confidence":0.9,"reason":"测试"}'); } }
if (!function_exists('kimi_list_feeds')) { function kimi_list_feeds($t, $c = '', $p = '', $n = 0, $u = '') { return array(); } }
if (!function_exists('kimi_call')) { function kimi_call($p, $a, $t) { return array(); } }
if (!function_exists('db_one')) { function db_one($s, $a = array()) { return null; } }
if (!function_exists('db_val')) { function db_val($s, $a = array()) { return '星海小游戏'; } }
if (!function_exists('db_exec')) { function db_exec($s, $a = array()) { $GLOBALS['SQL'][] = array($s, $a); return 0; } }
if (!function_exists('db_insert')) { function db_insert($s, $a = array()) { return 1; } }
require APP_ROOT . '/app/author.php';

$pass = 0; $fail = 0;
function ck($name, $got, $want) {
    global $pass, $fail;
    if ($got === $want) { $pass++; return; }
    $fail++;
    echo "FAIL $name\n  期望: " . var_export($want, true) . "\n  实际: " . var_export($got, true) . "\n";
}

/* ---------- 1. SSRF 白名单 ---------- */
ck('公网 IP 通过', author_ip_public('104.21.72.151'), true);
ck('私网 10.x 拒绝', author_ip_public('10.0.0.5'), false);
ck('私网 192.168 拒绝', author_ip_public('192.168.1.1'), false);
ck('回环拒绝', author_ip_public('127.0.0.1'), false);
ck('链路本地拒绝', author_ip_public('169.254.169.254'), false);
ck('localhost 拒绝', author_host_safe('localhost'), false);
ck('.local 拒绝', author_host_safe('printer.local'), false);

/* ---------- 2. HTML 提取 ---------- */
$html = <<<'HTML'
<html><head>
<title>星海小游戏 - 我的作品</title>
<meta name="description" content="一个用 Canvas 写的小游戏">
<meta name="author" content="小林">
</head><body>
<!-- 基于 @阿澈 的原始版本改编，改动了操作手感与关卡 -->
<!-- build: 2026-12-01 -->
<!-- - - - - -->
<!-- x -->
<script>/* 这段脚本注释不应被当作页面注释 */</script>
</body></html>
HTML;
$p = author_extract_html($html);
ck('网页标题', $p['title'], '星海小游戏 - 我的作品');
ck('网页简介', $p['description'], '一个用 Canvas 写的小游戏');
ck('网页作者', $p['author'], '小林');
ck('注释数量', count($p['comments']), 2);
ck('注释保留改编说明', $p['comments'][0], '基于 @阿澈 的原始版本改编，改动了操作手感与关卡');
ck('非挑战页', $p['challenge'], false);

$ch = author_extract_html('<html><head><title>Just a moment...</title></head><body><!-- 版权归我所有 --></body></html>');
ck('挑战页识别', $ch['challenge'], true);
ck('挑战页不采注释', count($ch['comments']), 0);

/* ---------- 3. 归一化文本 ---------- */
$text = author_normalize_text(
    array('title' => '星海', 'intro' => '一个飞行射击游戏', 'author_name' => '小周'),
    $p
);
ck('含作品标题', strpos($text, '【作品标题】星海') !== false, true);
ck('含社区发布者', strpos($text, '【Kimi 社区发布者】小周') !== false, true);
ck('含页面注释', strpos($text, '【页面注释】') !== false, true);
ck('含改编说明', strpos($text, '基于 @阿澈') !== false, true);

/* ---------- 4. 判定解析 ---------- */
$ok1 = author_judge_parse('{"kind":"derivative","original_author":"阿澈","confidence":0.86,"reason":"注明改编"}');
ck('解析 kind', $ok1['kind'], 'derivative');
ck('解析作者', $ok1['original_author'], '阿澈');
ck('解析置信', $ok1['confidence'], 0.86);

$ok2 = author_judge_parse("好的，结论如下：\n```json\n{\"kind\":\"other\",\"original_author\":\"\",\"confidence\":0.4,\"reason\":\"疑似搬运\"}\n```");
ck('容忍带解释与代码块', $ok2['kind'], 'other');
ck('空作者保持空', $ok2['original_author'], '');

ck('非法 kind 拒绝', author_judge_parse('{"kind":"maybe"}'), array());
ck('非 JSON 拒绝', author_judge_parse('我觉得是原创'), array());

$hi = author_judge_parse('{"kind":"derivative","original_author":"A","confidence":9,"reason":"x"}');
ck('置信度钳制上限', $hi['confidence'], 1.0);
$lo = author_judge_parse('{"kind":"derivative","original_author":"A","confidence":-3,"reason":"x"}');
ck('置信度钳制下限', $lo['confidence'], 0.0);

/* ---------- 5. 认领文案与链接 ---------- */
$cm = author_claim_comment('星海小游戏', '阿澈', 'https://kimi-game-rank.de5.net/claim/abc');
$c = $cm['text'];
ck('文案含作品名', strpos($c, '《星海小游戏》') !== false, true);
ck('第一人称提交者口吻', strpos($c, '我在「Kimi 游戏榜」提交了') !== false, true);
ck('不再自称官方助手', strpos($c, '助手') === false, true);
ck('文案含作者', strpos($c, '「阿澈」') !== false, true);
ck('文案含链接', strpos($c, '/claim/abc') !== false, true);
ck('文案含扫码说明', strpos($c, 'Kimi App') !== false, true);
ck('文案写 3 天有效', strpos($c, '3 天内有效') !== false, true);
ck('文案不再写 7 天', strpos($c, '7 天') === false, true);
ck('无作品名时有兜底', strpos(author_claim_comment('', '阿澈', 'https://x/claim/a')['text'], '一条作品') !== false, true);
ck('links 只一条', count($cm['links']), 1);
ck('links 不带 id', isset($cm['links'][0]['id']), false);
ck('links 类型 WEB', $cm['links'][0]['type'], 'LINK_TYPE_WEB');
ck('links 指向主站', $cm['links'][0]['url'], 'https://kimi-game-rank.de5.net');
ck('links 文字为站点名', $cm['links'][0]['text'], 'Kimi 游戏榜');
ck('links offset 正确', $cm['links'][0]['offset'], 6);
ck('links length 正确', $cm['links'][0]['length'], 8);
ck('链接形态', author_claim_url('abc'), 'https://kimi-game-rank.de5.net/claim/abc');

/* ---------- 6. token 格式校验（防注入/遍历） ---------- */
ck('非法 token 拒绝', author_claim_row("abc' OR 1=1"), null);
ck('短 token 拒绝', author_claim_row('deadbeef'), null);

/* ---------- 7. 签名兜底：注释署名他人且冒用 ---------- */
$item = array('author_name' => '小周');
$page = array('title' => '', 'description' => '', 'author' => '', 'challenge' => false,
    'comments' => array('Designed & developed by 阿澈', '© 2026 阿澈'));
$base = array('kind' => 'original', 'original_author' => '', 'confidence' => 0.8, 'reason' => '模型说原创', 'raw' => '');
$ov = author_signature_override($item, $page, $base);
ck('署名他人被纠正为 other', $ov['kind'], 'other');
ck('提取署名人', $ov['original_author'], '阿澈');
ck('标记 override', isset($ov['override']) ? $ov['override'] : false, true);

$same = author_signature_override($item, array('title'=>'','description'=>'','author'=>'小周','challenge'=>false,'comments'=>array('© 2026 小周')), $base);
ck('署名与发布者一致不纠正', $same['kind'], 'original');

$deriv = array('kind' => 'derivative', 'original_author' => '阿澈', 'confidence' => 0.9, 'reason' => '改编', 'raw' => '');
$keep = author_signature_override($item, $page, $deriv);
ck('二创不被兜底覆盖', $keep['kind'], 'derivative');

/* ---------- 8. 认领 3 天有效 + 过期标记 ---------- */
$row = array('id' => 9, 'status' => 'pending', 'work_id' => 1, 'target_name' => '阿澈', 'target_avatar' => '',
    'expires_at' => gmdate('Y-m-d H:i:s', time() - 3600));
$GLOBALS['SQL'] = array();
$pub = author_claim_public($row);
ck('过期判定', $pub['expired'], true);
$hit = false;
foreach ($GLOBALS['SQL'] as $q) {
    if (strpos($q[0], 'author_note') !== false && strpos((string)$q[1][0], '认领链接已过期') !== false) { $hit = true; }
}
ck('过期写入作者备注', $hit, true);

$row['expires_at'] = gmdate('Y-m-d H:i:s', time() + 3 * 86400 - 60);
$GLOBALS['SQL'] = array();
$pub2 = author_claim_public($row);
ck('3 天内不算过期', $pub2['expired'], false);
ck('未过期不写备注', count($GLOBALS['SQL']), 0);

echo "\n通过 {$pass} 项，失败 {$fail} 项\n";
exit($fail > 0 ? 1 : 0);
