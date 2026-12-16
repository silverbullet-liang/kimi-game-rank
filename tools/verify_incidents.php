<?php
/**
 * 铭记历史（incidents）自检
 * ------------------------------------------------------------
 * 铭记历史不是某一事件专用：每起攻击事件各自一条 incidents 记录、各自独立成篇。
 * 新增事件的规矩（防止再把新事件「追加」进旧档案）：
 *   1) app/data/incident-<MMDD>.md —— 放复盘文档原文，直接复用，不二次创作；
 *   2) app/migrate.php 新增一版 if ($cur < N)：读该文件、INSERT 或补写 incidents 行；
 *   3) SCHEMA_VERSION 跟着 +1。
 * 用法：php tools/verify_incidents.php
 */
declare(strict_types=1);

$root = dirname(__DIR__);
$fail = 0;
$n    = 0;

function vic_chk(bool $ok, string $msg): void
{
    global $fail, $n;
    $n++;
    if (!$ok) { $fail++; echo "FAIL: {$msg}\n"; }
}

$mig = (string)file_get_contents($root . '/app/migrate.php');

/* 每个事件：标题（incidents.title）→ 文档文件（11·3 内嵌在 migrate 里，历史原因无此文件） */
$events = array(
    '11·3 攻击事件'  => '',
    '11·14 攻击事件' => 'incident-1114.md',
    '12·14 攻击事件' => 'incident-1214.md',
);

foreach ($events as $title => $file) {
    vic_chk(strpos($mig, "'" . $title . "'") !== false, "migrate.php 缺少事件「{$title}」");
    if ($file !== '') {
        $path = $root . '/app/data/' . $file;
        vic_chk(is_file($path), "缺少事件原文 app/data/{$file}");
        vic_chk(is_file($path) && filesize($path) > 4096, "app/data/{$file} 内容过短（应直接放完整复盘文档）");
        vic_chk(strpos($mig, $file) !== false, "migrate.php 未引用 app/data/{$file}");
    }
}

/* 12·14 必须有独立的迁移版本段（不是追加进别的档案） */
vic_chk(preg_match('/if\s*\(\$cur\s*<\s*64\)/', $mig) === 1, '缺少 v64（12·14 档案）迁移段');
vic_chk(strpos($mig, "WHERE title = ? ORDER BY id LIMIT 1', array('12·14 攻击事件')") !== false,
    'v64 未按 title=12·14 攻击事件 独立查找');
vic_chk(preg_match("/INSERT INTO incidents[^;]+'12·14 攻击事件'/s", $mig) === 1,
    'v64 未独立 INSERT 一条 12·14 事件（不得更新到旧事件上）');

/* 12·14 原文不得含「追加进 11·3」式的写法；面向所有人，不写站内视角的建议清单 */
$doc1214 = is_file($root . '/app/data/incident-1214.md')
    ? (string)file_get_contents($root . '/app/data/incident-1214.md') : '';
vic_chk($doc1214 !== '' && strpos($doc1214, '总结与建议') === false, '12·14 复盘不应含「总结与建议」章节（面向所有人）');
vic_chk($doc1214 !== '' && mb_strpos($doc1214, '11·4 属于 11·3') !== false, '12·14 复盘缺少「11·4 属于 11·3」的口径说明');
vic_chk($doc1214 !== '' && mb_strpos($doc1214, '为什么熔断机制没有触发') !== false, '12·14 复盘缺少「熔断为什么没有触发」整节');

echo "共 {$n} 项，失败 {$fail} 项\n";
exit($fail === 0 ? 0 : 1);
