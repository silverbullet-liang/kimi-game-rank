<?php
/* 鸣谢服务提供商 + 我的页跳转自检 */
declare(strict_types=1);
$root = dirname(__DIR__);
$pass=0; $fail=0;
function ck(string $n, bool $ok) { global $pass,$fail; echo ($ok?'ok  ':'FAIL').'  '.$n."\n"; if($ok){$pass++;}else{$fail++;} }

$names = array('ima','deepseek','dnshe','infinityfree','letsencrypt','gts','github','cloudflare','jsdelivr','unpkg');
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
ck('十家官方 LOGO 均为 360×112 透明 PNG', $all);
ck('目录内无临时文件', count(glob($dir . '/_*.png')) === 0 && count(glob($dir . '/*.png')) === 10);

$app = (string)file_get_contents($root . '/assets/js/src/app.js');
$mine = (string)file_get_contents($root . '/assets/js/src/pages/mine.js');
$css = (string)file_get_contents($root . '/assets/css/app.css');
$integ = (string)file_get_contents($root . '/app/integrity.php');

ck('十家清单齐全', strpos($app, "'unpkg', 'UNPKG'") !== false && strpos($app, "'ima', 'ima copilot'") !== false);
ck('LOGO 取站点本地（不依赖第三方）', strpos($app, "'/assets/img/providers/'") !== false);
ck('界面说明顺序不分先后', strpos($app, '排列顺序不分先后') !== false);
ck('默认黑白 grayscale', strpos($css, 'grayscale(1)') !== false);
ck('点击变彩色', strpos($css, '.provider.on .provider-img') !== false && strpos($css, 'grayscale(0)') !== false);
ck('放大后自动缩回（1.2 秒）', strpos($app, '}, 1200)') !== false && strpos($css, 'transform: scale(1.14)') !== false);
ck('移动端两列', strpos($css, '.provider-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr))') !== false);
ck('减少动态效果时禁用放大', strpos($css, 'prefers-reduced-motion') !== false);
ck('事件委托一次绑定', strpos($app, "pGrid.addEventListener('click'") !== false);
ck('LOGO 纳入完整性签名', strpos($integ, "'assets/img/providers/ima.png'") !== false);

/* 我的页三跳转 */
ck('我的页有用户协议跳转', strpos($mine, "data-go=\"#/doc/用户协议\"") !== false);
ck('我的页有隐私政策跳转', strpos($mine, "data-go=\"#/doc/隐私政策\"") !== false);
ck('我的页有关于跳转', strpos($mine, "data-go=\"#/about\"") !== false);
ck('跳转用 navigate 而非硬编码 location', strpos($mine, "navigate(to)") !== false);

echo "\n通过 {$pass}，失败 {$fail}\n";
exit($fail ? 1 : 0);
