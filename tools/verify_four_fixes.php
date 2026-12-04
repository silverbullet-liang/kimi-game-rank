<?php
/**
 * 四项修复自检：一二·九主题 / 临时主题 desc / 会话追踪身份 / 强制暗色
 * 跑法：php tools/verify_four_fixes.php
 */
declare(strict_types=1);

$okN = 0; $failN = 0;
function ck($c, $l) {
    global $okN, $failN;
    if ($c) { $okN++; echo '  ok   ' . $l . PHP_EOL; }
    else { $failN++; echo '  FAIL ' . $l . PHP_EOL; }
}
function readf($rel) { return (string)file_get_contents(dirname(__DIR__) . '/' . $rel); }

/* ---------- 1. 一二·九运动纪念日（12/9）已在节日目录 ---------- */
require_once dirname(__DIR__) . '/app/lunar.php';
require_once dirname(__DIR__) . '/app/festival.php';
$cat = festival_catalog();
ck(isset($cat['december9']), 'festival_catalog 含 december9');
ck(isset($cat['december9']['day']) && $cat['december9']['day'] === array(12, 9), '日期为 12/9');
ck(festival_key_for_date(2026, 12, 9) === 'december9', '2026-12-09 命中一二·九');
ck(festival_key_for_date(2026, 12, 8) !== 'december9' && festival_key_for_date(2026, 12, 10) !== 'december9', '相邻日期不误命中');
ck(is_file(dirname(__DIR__) . '/themes/december9.theme.json'), '主题 JSON 存在');
foreach (array('zh', 'en', 'ja') as $lang) {
    ck(is_file(dirname(__DIR__) . '/assets/docs/festivals/' . $lang . '/december9.md'), $lang . ' 说明文档存在');
}

/* ---------- 2. 临时主题在「我的」页不再读 undefined.desc ---------- */
$fest = readf('app/festival.php');
ck(strpos($fest, "\$list[\$tr['key']]") !== false, '临时主题进入皮肤列表（SKINS 来源）');
ck(substr_count($fest, "'desc'   => '管理员设置的临时节日主题'") >= 1, '临时主题带 desc 字段');
$mine = readf('assets/js/src/pages/mine.js');
ck(strpos($mine, 'now && SKINS[now] ? [now] : []') !== false, 'skinKeys 只收 SKINS 里存在的 key');
ck(strpos($mine, 'SKINS[k] && SKINS[k].desc ? SKINS[k].desc : \'\'') !== false, 'desc 读取有兜底');

/* ---------- 3. 会话追踪（全部会话）里能认出登录用户 ---------- */
$sdk = readf('assets/js/monitor.js');
ck(strpos($sdk, "localStorage.getItem('kimgr_token')") !== false, 'SDK 每次上报现读登录令牌');
ck(strpos($sdk, 'tk: tokenNow()') !== false, 'sendBeacon 报文带 tk');
ck(strpos($sdk, "xhr.setRequestHeader('Authorization', 'Bearer ' + _tk)") !== false, 'XHR 补 Authorization 头');
$api = readf('api/monitor.php');
ck(strpos($api, 'token_decode($tk)') !== false, '服务端从报文解令牌，不采信前端自报 uid');
ck(strpos($api, 'actor_uid($ident)') !== false, '管理员令牌换成真实用户行');
ck(strpos($api, "param_str('only', 'all')") !== false, '会话列表默认覆盖全部会话，不只异常会话');
$srv = readf('app/mon_srv.php');
ck(strpos($srv, 'function mon_uid_current(): int') !== false && strpos($srv, 'actor_uid($ident)') !== false,
   '服务端指标同样用真实 uid');

/* ---------- 4. 强制暗色的 JSON 主题不再局部浅色 ---------- */
$css = readf('assets/css/app.css');
ck(strpos($css, '--card: rgba(255, 255, 255, .6);') !== false, '浅色定义 --card');
ck(strpos($css, '--line: rgba(0, 0, 0, .08);') !== false, '浅色定义 --line');
ck(strpos($css, '--card: rgba(38, 38, 48, .62);') !== false, '暗色定义 --card');
ck(strpos($css, '--line: rgba(255, 255, 255, .12);') !== false, '暗色定义 --line');
$theme = readf('app/theme.php');
ck(strpos($theme, "'--card', '--line'") !== false, '--card / --line 进入主题可覆写白名单');
$idx = readf('index.php');
ck(strpos($idx, "localStorage.getItem('kimgr_tjson_on')") !== false, '首屏读取本机导入主题');
ck(strpos($idx, 'window.__TJSON_FORCE=f;document.documentElement.dataset.theme=f') !== false, '首屏提前设定强制明暗');
$tjs = readf('assets/js/src/theme-json.js');
ck(strpos($tjs, "document.documentElement.dataset.theme = TJ.force") !== false, '应用主题时同步 data-theme');

echo PHP_EOL . '通过 ' . $okN . '，失败 ' . $failN . PHP_EOL;
exit($failN > 0 ? 1 : 0);
