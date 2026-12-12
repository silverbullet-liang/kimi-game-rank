<?php
/* 访问排行性能自检：缓存链路 + 轮询裁剪 */
declare(strict_types=1);
$root = dirname(__DIR__);
$api  = (string)file_get_contents($root . '/api/admin.php');
$panel= (string)file_get_contents($root . '/assets/js/src/pages/panel.js');
$pass=0; $fail=0;
function ck(string $n, bool $ok) { global $pass,$fail; echo ($ok?'ok  ':'FAIL').'  '.$n."\n"; if($ok){$pass++;}else{$fail++;} }

/* 服务端：轻量 COUNT 校验 + 结果缓存 */
ck('先用轻量 COUNT 校验总数', strpos($api, "db_val('SELECT COUNT(*) FROM user_visits')") !== false);
ck('缓存命中直接返回', strpos($api, "cache_get('visits_top', 600)") !== false && strpos($api, '(int)$hit[\'total\'] === $total') !== false);
ck('总数变化才重算分组', strpos($api, 'GROUP BY country, province, city') !== false);
ck('结果写回缓存', strpos($api, "cache_set('visits_top', \$out, 600)") !== false);
ck('缓存里带 total 用于下次校验', strpos($api, "'total' => \$total") !== false);

/* 前端：轮询裁剪 + 内存缓存 */
ck('前端有内存缓存', strpos($panel, 'let __visitsCache = null;') !== false);
ck('缓存命中直接渲染', strpos($panel, 'if (__visitsCache && !force) { paintVisitsTop(box, __visitsCache); return; }') !== false);
ck('渲染逻辑已抽成独立函数', strpos($panel, 'function paintVisitsTop(box, d)') !== false);
ck('访问排行不再进 60 秒轮询', substr_count($panel, 'loadVisitsTop(container)') === 2);
ck('轮询接口数注释同步', strpos($panel, '这一轮要打六个接口') !== false);

echo "\n通过 {$pass}，失败 {$fail}\n";
exit($fail ? 1 : 0);
