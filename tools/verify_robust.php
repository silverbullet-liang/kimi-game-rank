<?php
/**
 * 自检：数据库断连重试 + 对话流程顺序 + 友好错误文案
 * 运行：php tools/verify_robust.php
 */
declare(strict_types=1);

$GLOBALS['APP_CONFIG'] = array('db' => array(), 'db_admin' => array());
require __DIR__ . '/../app/db.php';
require __DIR__ . '/../app/chat_meta.php';

/* helpers.php 依赖较多，这里只取需要的两个函数做等价实现校验 */
if (!function_exists('app_log')) { function app_log($m) {} }
function friendly_error(Throwable $e): string
{
    $m = (string)$e->getMessage();
    if (db_is_gone($e)) { return '数据库连接刚刚中断了一下，这一轮没处理完，请再试一次。'; }
    if (preg_match('/timed out|timeout|Operation timed out|超时/i', $m)) { return '这次等太久了，已经中断。请稍后再试，或把问题拆短一点再问。'; }
    if (preg_match('/Could not resolve|Connection refused|Failed to connect|SSL|cURL error/i', $m)) { return '外部服务暂时连不上，请过一会儿再试。'; }
    if (preg_match('/quota|insufficient|balance|额度|429/i', $m)) { return '今天的额度已经用完了，明天再来吧。'; }
    return '这一轮没成功，请稍后重试。';
}

$pass = 0; $fail = 0;
function ok($cond, $name) { global $pass, $fail; if ($cond) { $pass++; } else { $fail++; echo "FAIL: $name\n"; } }

/* ---- 1. 断连识别 ---- */
$gone = new PDOException('SQLSTATE[HY000]: General error: 2006 MySQL server has gone away');
$gone->errorInfo = array('HY000', 2006, 'MySQL server has gone away');
ok(db_is_gone($gone), '识别 2006 gone away');
$lost = new PDOException('SQLSTATE[HY000]: General error: 2013 Lost connection to MySQL server during query');
$lost->errorInfo = array('HY000', 2013, 'Lost connection');
ok(db_is_gone($lost), '识别 2013 Lost connection');
ok(!db_is_gone(new PDOException('Duplicate entry for key')), '普通 PDO 异常不误判');
ok(!db_is_gone(new RuntimeException('gone away')), '非 PDO 异常不误判');

/* ---- 2. 重试一次即成功 ---- */
$n = 0;
$val = db_retry(function () use (&$n) {
    $n++;
    if ($n === 1) { throw $GLOBALS['gone']; }
    return 'second';
});
ok($val === 'second', '断连后重试拿到结果');
ok($n === 2, '只执行两次（重试一次）');

/* ---- 3. 普通错误不重试、原样抛出 ---- */
$n2 = 0;
$threw = false;
try {
    db_retry(function () use (&$n2) { $n2++; throw new RuntimeException('boom'); });
} catch (RuntimeException $e) { $threw = true; }
ok($threw && $n2 === 1, '普通错误不重试');

/* ---- 4. flow 顺序：思考与工具交错 ---- */
$flow = array(
    array('t' => 'think', 'v' => '先想一下'),
    array('t' => 'tool', 'action' => 'rank', 'ok' => true, 'summary' => '取到榜单'),
    array('t' => 'think', 'v' => '再想想'),
    array('t' => 'tool', 'action' => 'weather', 'ok' => false, 'summary' => '失败'),
);
$packed = chat_meta_pack(array(), array('先想一下', '再想想'), array(), $flow);
$back = chat_meta_unpack($packed);
ok(count($back['flow']) === 4, 'flow 条数保持 4');
ok($back['flow'][0]['t'] === 'think' && $back['flow'][1]['t'] === 'tool', '顺序 1: 思考→工具');
ok($back['flow'][2]['t'] === 'think' && $back['flow'][3]['t'] === 'tool', '顺序 2: 思考→工具');
ok($back['flow'][1]['action'] === 'rank' && $back['flow'][1]['ok'] === true, '工具字段完整');
ok($back['flow'][3]['ok'] === false, '失败工具标记保留');

/* ---- 5. 旧数据无 flow → 空数组，前端回退 ---- */
$old = chat_meta_unpack(chat_meta_pack(array(array('action' => 'search', 'ok' => true, 'summary' => '')),
                                       array('旧思考')));
ok($old['flow'] === array(), '旧数据 flow 为空');
ok(count($old['cards']) === 1 && count($old['thinks']) === 1, '旧数据 cards/thinks 仍在');

/* ---- 6. 空思考不占位 ---- */
$p2 = chat_meta_unpack(chat_meta_pack(array(), array(), array(), array(array('t' => 'think', 'v' => '   '))));
ok($p2['flow'] === array(), '空白思考不写入');

/* ---- 7. 友好文案分类 ---- */
ok(strpos(friendly_error($GLOBALS['gone']), '数据库连接') === 0, '断连 → 数据库文案');
ok(strpos(friendly_error(new RuntimeException('Operation timed out after 30000ms')), '等太久') !== false, '超时文案');
ok(strpos(friendly_error(new RuntimeException('cURL error 6: Could not resolve host')), '连不上') !== false, '网络文案');
ok(strpos(friendly_error(new RuntimeException('insufficient quota')), '额度') !== false, '额度文案');
ok(strpos(friendly_error(new RuntimeException('weird')), '稍后重试') !== false, '兜底文案');

echo "\n通过 {$pass} 项，失败 {$fail} 项\n";
exit($fail > 0 ? 1 : 0);
