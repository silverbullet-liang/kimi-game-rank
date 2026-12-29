<?php
/* 鸣谢服务提供商 + 我的页跳转自检 */
declare(strict_types=1);
$root = dirname(__DIR__);
$pass=0; $fail=0;
function ck(string $n, bool $ok) { global $pass,$fail; echo ($ok?'ok  ':'FAIL').'  '.$n."\n"; if($ok){$pass++;}else{$fail++;} }

$names = array('ima','deepseek','dnshe','infinityfree','letsencrypt','gts','github','cloudflare','jsdelivr','unpkg','uapis','tidb','moonshot');
$dir = $root . '/assets/img/providers';
$all = true;
foreach ($names as $n) {
    $f = $dir . '/' . $n . '.png';
    if (!is_file($f)) { $all = false; echo '  MISS ' . $n . "\n"; continue; }
    $info = @getimagesize($f);
    if (!$info || $info[0] !== 360 || $info[1] !== 112 || $info['mime'] !== 'image/png') {
        $all = false; echo '  BAD ' . $n . ' ' . json_encode($info) . "\n";
    }
}
ck('全部官方 LOGO 均为 360×112 透明 PNG', $all);
ck('目录内无临时文件且数量与名单一致', count(glob($dir . '/_*.png')) === 0 && count(glob($dir . '/*.png')) === count($names));

$app = (string)file_get_contents($root . '/assets/js/src/app.js');
$mine = (string)file_get_contents($root . '/assets/js/src/pages/mine.js');
$css = (string)file_get_contents($root . '/assets/css/app.css');
$integ = (string)file_get_contents($root . '/app/integrity.php');

ck('十三家清单齐全', strpos($app, "'unpkg', 'UNPKG'") !== false && strpos($app, "'ima', 'ima copilot'") !== false && strpos($app, "'tidb', 'TiDB Cloud'") !== false && strpos($app, "'moonshot', 'Moonshot AI'") !== false);
ck('LOGO 取站点本地（不依赖第三方）', strpos($app, "'/assets/img/providers/'") !== false);
ck('界面说明顺序不分先后', strpos($app, '排列顺序不分先后') !== false);
ck('默认黑白 grayscale', strpos($css, 'grayscale(1)') !== false);
ck('点击变彩色', strpos($css, '.provider.on .provider-img') !== false && strpos($css, 'grayscale(0)') !== false);
ck('两段式：链接地址存 data-href', strpos($app, "data-href=\"' + esc(p[2])") !== false);
ck('两段式：首次点击阻止默认跳转', strpos($app, "e.preventDefault();                       // 链接跳转由下面显式控制") !== false);
ck('两段式：再次点击才打开官网', strpos($app, "window.open(url, '_blank', 'noopener,noreferrer')") !== false);
ck('两段式：超时自动解除待跳转状态', strpos($app, 'pTimer = setTimeout(disarm, 1200)') !== false);
ck('放大后自动缩回（1.2 秒）', strpos($app, 'setTimeout(disarm, 1200)') !== false && strpos($css, 'transform: scale(1.14)') !== false);
ck('移动端两列', strpos($css, '.provider-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr))') !== false);
ck('减少动态效果时禁用放大', strpos($css, 'prefers-reduced-motion') !== false);
ck('事件委托一次绑定', strpos($app, "pGrid.addEventListener('click'") !== false);
ck('LOGO 纳入完整性签名', strpos($integ, "'assets/img/providers/ima.png'") !== false);
ck('UApiPro LOGO 已登记', strpos($app, "['uapis', 'UApiPro'") !== false);
ck('UApiPro LOGO 文件存在', is_file($dir . '/uapis.png'));
ck('TiDB Cloud 与 Moonshot AI LOGO 登记且文件存在', is_file($dir . '/tidb.png') && is_file($dir . '/moonshot.png'));
ck('两枚新 LOGO 纳入完整性签名', strpos($integ, "'assets/img/providers/tidb.png'") !== false && strpos($integ, "'assets/img/providers/moonshot.png'") !== false);
ck('关于页有安全与性能区块', strpos($app, '安全与性能') !== false);
ck('MySSL 评级 A+ 已展示', strpos($app, 'g-aplus') !== false && strpos($app, '>A+<') !== false);
ck('MySSL 二维码文件存在', is_file($root . '/assets/img/security/myssl-qr.png'));
ck('宝塔测速成功率与链接', strpos($app, '87.78%') !== false && strpos($app, 't.bt.cn/result/http/kimi-game-rank.de5.net.html') !== false);
ck('ScyScan 报告链接', strpos($app, 'scyscan.com/report/1743596362987098671') !== false);
ck('DiagnoSEO C 级已展示', strpos($app, 'DiagnoSEO') !== false && strpos($app, '安全检测 64 分') !== false);
ck('宝塔 SSL 检测已展示', strpos($app, '宝塔 SSL 检测') !== false && strpos($app, 't.bt.cn/ssl/kimi-game-rank.de5.net.html') !== false);
ck('每项标注版本与时间', substr_count($app, 'sec-meta') >= 5);
ck('宝塔 DNS 测速已展示', strpos($app, '宝塔 DNS 测速') !== false && strpos($app, 't.bt.cn/result/dns/kimi-game-rank.de5.net.html') !== false);
ck('DiagnoSEO 指向站内 PDF', strpos($app, '/assets/reports/diagnoseo-security-2026-12-12.pdf') !== false);
ck('DiagnoSEO PDF 文件存在', is_file($root . '/assets/reports/diagnoseo-security-2026-12-12.pdf'));
foreach (array('myssl.png','bt.svg','scyscan.svg','diagnoseo.png') as $b) {
    ck('机构徽章文件存在 ' . $b, is_file($root . '/assets/img/badge/' . $b));
}
$up = @getimagesize($dir . '/uapis.png');
ck('UApiPro LOGO 为 360×112 横版', is_array($up) && (int)$up[0] === 360 && (int)$up[1] === 112);

/* 我的页三跳转 */
ck('我的页有用户协议跳转', strpos($mine, "data-go=\"#/doc/用户协议\"") !== false);
ck('我的页有隐私政策跳转', strpos($mine, "data-go=\"#/doc/隐私政策\"") !== false);
ck('我的页有关于跳转', strpos($mine, "data-go=\"#/about\"") !== false);
ck('跳转用 navigate 而非硬编码 location', strpos($mine, "navigate(to)") !== false);

echo "\n通过 {$pass}，失败 {$fail}\n";
exit($fail ? 1 : 0);
