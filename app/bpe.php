<?php
/**
 * DeepSeek 系开源模型的 BPE 分词（不调用模型，只用其 tokenizer 的 merges 表）
 * ------------------------------------------------------------
 * 词表数据：app/data/bpe_merges.txt（从 tokenizer.json 的 model.merges 导出，127k 行）
 * 与 GPT-2/DeepSeek 一致：字节级映射 → 预切分 → 按 rank 合并 → 还原为文本片段。
 */
declare(strict_types=1);

function bpe_utf8_chr(int $cp): string
{
    if ($cp < 0x80) { return chr($cp); }
    if ($cp < 0x800) { return chr(0xC0 | ($cp >> 6)) . chr(0x80 | ($cp & 0x3F)); }
    if ($cp < 0x10000) {
        return chr(0xE0 | ($cp >> 12)) . chr(0x80 | (($cp >> 6) & 0x3F)) . chr(0x80 | ($cp & 0x3F));
    }
    return chr(0xF0 | ($cp >> 18)) . chr(0x80 | (($cp >> 12) & 0x3F))
        . chr(0x80 | (($cp >> 6) & 0x3F)) . chr(0x80 | ($cp & 0x3F));
}

/** 字节 → 可打印字符（GPT-2 bytes_to_unicode） */
function bpe_byte_map(): array
{
    static $m = null;
    if ($m !== null) { return $m; }
    $bs = array();
    for ($i = 33; $i <= 126; $i++) { $bs[] = $i; }
    for ($i = 161; $i <= 172; $i++) { $bs[] = $i; }
    for ($i = 174; $i <= 255; $i++) { $bs[] = $i; }
    $cs = $bs;
    $n = 0;
    for ($b = 0; $b < 256; $b++) {
        if (!in_array($b, $bs, true)) { $bs[] = $b; $cs[] = 256 + $n; $n++; }
    }
    $m = array();
    foreach ($bs as $k => $b) { $m[$b] = bpe_utf8_chr($cs[$k]); }
    return $m;
}

function bpe_merges(): array
{
    static $r = null;
    if ($r !== null) { return $r; }
    $r = array();
    $f = APP_ROOT . '/app/data/bpe_merges.txt';
    $h = @fopen($f, 'r');
    if (!$h) { return $r; }
    $i = 0;
    while (($ln = fgets($h)) !== false) {
        $ln = rtrim($ln, "\r\n");
        if ($ln !== '') { $r[$ln] = $i++; }
    }
    fclose($h);
    return $r;
}

/** 单个预切分块 → BPE 符号序列 */
function bpe_symbols(string $chunk): array
{
    $map = bpe_byte_map();
    $sym = array();
    $len = strlen($chunk);
    for ($i = 0; $i < $len; $i++) { $sym[] = $map[ord($chunk[$i])]; }
    $ranks = bpe_merges();
    if (!$ranks || count($sym) < 2) { return $sym; }

    while (true) {
        $bestRank = PHP_INT_MAX;
        $bestIdx  = -1;
        $n = count($sym);
        for ($i = 0; $i < $n - 1; $i++) {
            $pair = $sym[$i] . ' ' . $sym[$i + 1];
            if (isset($ranks[$pair]) && $ranks[$pair] < $bestRank) {
                $bestRank = $ranks[$pair];
                $bestIdx  = $i;
            }
        }
        if ($bestIdx < 0) { break; }
        $merged = $sym[$bestIdx] . $sym[$bestIdx + 1];
        $new = array();
        for ($i = 0; $i < $n; $i++) {
            if ($i === $bestIdx) { $new[] = $merged; $i++; }
            else { $new[] = $sym[$i]; }
        }
        $sym = $new;
    }
    return $sym;
}

/** 符号 → 原始字节（不做 UTF-8 校验） */
function bpe_symbol_bytes(string $sym): string
{
    static $inv = null;
    if ($inv === null) {
        $inv = array();
        foreach (bpe_byte_map() as $b => $c) { $inv[$c] = $b; }
    }
    $chars = preg_split('//u', $sym, -1, PREG_SPLIT_NO_EMPTY);
    $out = '';
    foreach ((array)$chars as $c) {
        if (isset($inv[$c])) { $out .= chr($inv[$c]); }
    }
    return $out;
}

/**
 * 标题分词：返回可读的文本片段（如 星 / 海 / 游戏 / 太空）。
 * 太细（单字）与太黏（整句）之间的自然切分由模型 merges 决定。
 */
function bpe_tokens(string $text, int $max = 12): array
{
    $text = trim($text);
    if ($text === '') { return array(); }
    /* GPT-2 预切分：避免跨词合并 */
    $pat = '/\'s|\'t|\'re|\'ve|\'m|\'ll|\'d| ?\p{L}+| ?\p{N}+| ?[^\s\p{L}\p{N}]+|\s+(?!\S)|\s+/u';
    $chunks = preg_split($pat, $text, -1, PREG_SPLIT_NO_EMPTY);
    if (!is_array($chunks) || !$chunks) { $chunks = array($text); }
    $out = array();
    $seen = array();
    foreach ($chunks as $ch) {
        foreach (bpe_symbols($ch) as $sym) {
            $s = bpe_symbol_bytes($sym);
            if ($s === '' || !preg_match('//u', $s)) { continue; }
            $s = trim($s);
            if ($s === '' || preg_match('/^[\s\p{P}\p{S}]+$/u', $s)) { continue; }
            if (isset($seen[$s])) { continue; }
            $seen[$s] = true;
            $out[] = $s;
            if (count($out) >= $max) { return $out; }
        }
    }
    return $out;
}
