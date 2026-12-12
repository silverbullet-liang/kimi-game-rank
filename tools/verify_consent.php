<?php
/* 同意闸门自检：法律要件与接线（纯静态 + DOM 桩，不联网） */
declare(strict_types=1);
$root = dirname(__DIR__);
$cs   = (string)file_get_contents($root . '/assets/js/consent.js');
$app  = (string)file_get_contents($root . '/assets/js/src/app.js');
$mon  = (string)file_get_contents($root . '/assets/js/monitor.js');
$idx  = (string)file_get_contents($root . '/index.php');
$integ= (string)file_get_contents($root . '/app/integrity.php');
$priv = (string)file_get_contents($root . '/assets/docs/隐私政策.md');
$privEn=(string)file_get_contents($root . '/assets/docs/en/privacy.md');
$pass=0; $fail=0;
function ck(string $n, bool $ok) { global $pass,$fail; echo ($ok?'ok  ':'FAIL').'  '.$n."\n"; if($ok){$pass++;}else{$fail++;} }

/* 法律要件 */
ck('同意凭证含时间戳（Recital 42 可证明）', strpos($cs, 'at: new Date().toISOString()') !== false);
ck('同意凭证含政策版本', strpos($cs, 'policy: POLICY') !== false && strpos($cs, "POLICY = '2026-12-11'") !== false);
ck('勾选框默认不勾（无预选）', strpos($cs, ".checked = true") === false && strpos($cs, 'checked="checked"') === false);
ck('协议与隐私各自独立勾选', strpos($cs, "id = 'csTerms'") !== false && strpos($cs, "id = 'csPriv'") !== false);
ck('两项都勾才放行', strpos($cs, 'if (!tBox.checked || !pBox.checked)') !== false);
ck('拒绝按钮与同意按钮同级渲染', strpos($cs, "'cs-btn cs-no'") !== false && strpos($cs, "'cs-btn cs-yes'") !== false);
ck('拒绝走 history.back()', strpos($cs, 'history.back()') !== false);
ck('必要 Cookie 不可关闭', strpos($cs, "row(D.needed, D.neededDesc, 'necessary', true)") !== false);
ck('偏好与统计默认关（write 用 !! 强转）', strpos($cs, 'pref: !!pref, stat: !!stat') !== false);
ck('撤回入口重开窗口（Art.7(3)）', strpos($cs, 'open: function ()') !== false && strpos($app, '__Consent.open()') !== false);
ck('彩色饼干 SVG 内联（曲奇+巧克力豆）', strpos($cs, 'cookieSvg') !== false && strpos($cs, '#D9A05B') !== false && strpos($cs, '#6B4226') !== false);
ck('SVG 无外链', strpos($cs, 'aria-hidden="true"') !== false && strpos($cs, '<img') === false);

/* 接线：闸门必须在写存储之前 */
ck('consent.js 在 monitor.js 之前加载', strpos($idx, 'consent.js') < strpos($idx, 'monitor.js'));
ck('app.js 在 boot 前 await 同意闸门', strpos($app, "__Consent.ready()") !== false
    && strpos($app, "await window.__Consent.ready()") < strpos($app, 'await boot()'));
ck('monitor.js 等同意后再启动', strpos($mon, '__Consent.ready().then') !== false);
ck('统计未授权不启动采集', strpos($mon, 'c.cookie.stat === true') !== false);
ck('统计未授权不写 PV', strpos($mon, "push('pv'") > strpos($mon, 'function startMonitor()'));
ck('consent.js 纳入完整性签名', strpos($integ, "'assets/js/consent.js'") !== false);

/* 政策文档同步 */
ck('隐私政策中文写明三类与撤回', strpos($priv, '必要') !== false && strpos($priv, '偏好') !== false
    && strpos($priv, '统计') !== false && strpos($priv, '撤回') !== false);
ck('隐私政策英文同步', strpos($privEn, 'Necessary') !== false && strpos($privEn, 'withdraw') !== false);
ck('隐私政策写明 ePrivacy 与 GDPR 依据', strpos($priv, 'ePrivacy') !== false && strpos($priv, 'GDPR') !== false);
ck('用户协议改为显式勾选', strpos((string)file_get_contents($root . '/assets/docs/用户协议.md'), '明确勾选后') !== false);


/* 阅读白名单：不同意也能读文档 */
ck('弹窗文档链接带阅读参数', strpos($cs, "/docs/用户协议?read=1") !== false && strpos($cs, "/docs/隐私政策?read=1") !== false);
ck('只读文档直接放行不弹窗', strpos($cs, 'if (isReadDoc()) { return Promise.resolve(readonly); }') !== false);
ck('只读凭证不写同意记录', strpos($cs, 'var readonly = { readonly: true, terms: false, priv: false') !== false);
ck('只读凭证不开统计', strpos($cs, "cookie: { necessary: true, pref: false, stat: false }") !== false);
ck('离开文档路由补弹同意窗', strpos($cs, "window.addEventListener('hashchange'") !== false);
echo "\n通过 {$pass}，失败 {$fail}\n";
exit($fail ? 1 : 0);
