<?php
/**
 * 联网搜索：给 AI 用的聚合搜索通道。
 *
 * 三家引擎都是公开匿名接口，不需要 Key：
 *   yuanbao   腾讯元宝 SSR（中文，可分页 1–6，带 AI 摘要与引用）
 *   anysearch AnySearch 结构化 JSON（≤10 条，英文查询更准）
 *   shenma    神马极速版（中文，可分页 1–5；机房 IP 常被降级成空壳）
 *
 * 约定：
 *  1. 任何失败都不抛异常，返回 engine 与 note 由调用方转述给用户；
 *  2. 结果统一 {title,url,snippet,site}，广告位一律过滤；
 *  3. auto 依次尝试 yuanbao → anysearch，谁先返回有效结果用谁。
 */
declare(strict_types=1);

define('WEB_SEARCH_UA', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36');
define('WEB_SEARCH_TIMEOUT', 10);

/** 引擎清单（提示词与参数校验共用一份） */
function web_search_engines(): array
{
    return array(
        'yuanbao'   => '腾讯元宝（中文首选，可分页 1–6，附 AI 摘要与引用）',
        'anysearch' => 'AnySearch（结构化结果，最多 10 条，英文查询更准）',
        'shenma'    => '神马极速版（中文，可分页 1–5；机房出口常被降级）',
    );
}

/** 抓一个 URL，返回 array(code, body, err) */
function web_search_fetch(string $url, $postBody = null): array
{
    if (!function_exists('curl_init')) { return array(0, '', 'no curl'); }
    $ch = curl_init($url);
    curl_setopt_array($ch, array(
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_MAXREDIRS      => 3,
        CURLOPT_TIMEOUT        => WEB_SEARCH_TIMEOUT,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_USERAGENT      => WEB_SEARCH_UA,
        CURLOPT_ENCODING       => '',
        CURLOPT_HTTPHEADER     => array('Accept-Language: zh-CN,zh;q=0.9,en;q=0.6'),
    ));
    if ($postBody !== null) {
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, $postBody);
        curl_setopt($ch, CURLOPT_HTTPHEADER, array(
            'Accept-Language: zh-CN,zh;q=0.9,en;q=0.6',
            'Content-Type: application/json',
        ));
    }
    $body = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err  = curl_error($ch);
    curl_close($ch);
    return array($code, is_string($body) ? $body : '', $err);
}

/**
 * 把 Next.js RSC 的分块流拼回一份文本。
 * push 的形式固定为 self.__next_f.push([1,"<JSON 字符串>"])，
 * 取引号内那段交给 json_decode 还原转义，再顺序拼接——页面越大块越多，
 * 数据也常被切在两块之间，必须拼完再找字段。
 */
function web_search_rsc_stream(string $html): string
{
    $parts = explode('self.__next_f.push([1,', $html);
    array_shift($parts);
    $buf = '';
    foreach ($parts as $c) {
        $end = strpos($c, '"])');
        if ($end === false) { continue; }
        $lit = substr($c, 0, $end + 1);
        $s = json_decode($lit, true);
        if (is_string($s)) { $buf .= $s; }
    }
    return $buf;
}

/** 从字符串里按括号配对取出一个 JSON 数组/对象（RSC 里的数据是内嵌片段，不能整体 decode） */
function web_search_slice_json(string $buf, int $pos): string
{
    $open = $buf[$pos];
    $close = $open === '[' ? ']' : '}';
    $depth = 0;
    $len = strlen($buf);
    $inStr = false;
    $esc = false;
    for ($i = $pos; $i < $len; $i++) {
        $c = $buf[$i];
        if ($inStr) {
            if ($esc) { $esc = false; }
            elseif ($c === '\\') { $esc = true; }
            elseif ($c === '"') { $inStr = false; }
            continue;
        }
        if ($c === '"') { $inStr = true; continue; }
        if ($c === $open) { $depth++; }
        elseif ($c === $close) { $depth--; if ($depth === 0) { return substr($buf, $pos, $i - $pos + 1); } }
    }
    return '';
}

/** 元宝 SSR：RSC flight 分块 → 拼回文档流 → 取 sup_list */
function web_search_yuanbao_items(string $html): array
{
    $buf = web_search_rsc_stream($html);
    if ($buf === '') { return array(); }
    $at = strpos($buf, '"sup_list":');
    if ($at === false) { return array(); }
    $bracket = strpos($buf, '[', $at);
    if ($bracket === false) { return array(); }
    $json = web_search_slice_json($buf, $bracket);
    if ($json === '') { return array(); }
    $list = json_decode($json, true);
    if (!is_array($list)) { return array(); }

    $out = array();
    foreach ($list as $it) {
        if (!is_array($it)) { continue; }
        $title = (string)($it['sup_title'] ?? '');
        $url   = (string)($it['sup_url'] ?? '');
        if ($title === '' || $url === '') { continue; }
        $out[] = array(
            'title'   => $title,
            'url'     => $url,
            'snippet' => (string)($it['sup_passage'] ?? ''),
            'site'    => (string)($it['sup_source'] ?? ''),
        );
    }
    return $out;
}

/** 元宝 AI 摘要（问句式查询才有） */
function web_search_yuanbao_answer(string $html): string
{
    $buf = web_search_rsc_stream($html);
    if ($buf === '') { return ''; }
    $at = strpos($buf, '"longanswer":"');
    if ($at === false) { return ''; }
    $start = $at + strlen('"longanswer":');
    $json = web_search_slice_json($buf, $start);
    $s = json_decode($json, true);
    return is_string($s) ? $s : '';
}

function web_search_yuanbao(string $q, int $page): array
{
    $page = max(1, min(6, $page));
    $url = 'https://so.qq.com/isearch?query=' . urlencode($q) . '&quick=1&page=' . $page;
    list($code, $body, $err) = web_search_fetch($url);
    if ($code !== 200 || $body === '') {
        return array('items' => array(), 'note' => '元宝搜索没连上' . ($err !== '' ? '（' . $err . '）' : ''));
    }
    $items = web_search_yuanbao_items($body);
    if (!$items) { return array('items' => array(), 'note' => '元宝这一页没有可引用的网页结果'); }
    return array('items' => $items, 'note' => '', 'answer' => web_search_yuanbao_answer($body));
}

function web_search_anysearch(string $q, int $n): array
{
    $n = max(1, min(10, $n));
    $payload = json_encode(array(
        'query'       => $q,
        'max_results' => $n,
        'zone'        => 'cn',
    ), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    list($code, $body, $err) = web_search_fetch('https://api.anysearch.com/v1/search', $payload);
    if ($code !== 200 || $body === '') {
        return array('items' => array(), 'note' => 'AnySearch 没连上' . ($err !== '' ? '（' . $err . '）' : ''));
    }
    $j = json_decode($body, true);
    if (!is_array($j) || (int)($j['code'] ?? -1) !== 0) {
        return array('items' => array(), 'note' => 'AnySearch 返回了错误：' . (string)($j['message'] ?? '未知'));
    }
    $out = array();
    foreach ((array)($j['data']['results'] ?? array()) as $r) {
        $title = (string)($r['title'] ?? '');
        $url   = (string)($r['url'] ?? '');
        if ($title === '') { continue; }
        $out[] = array(
            'title'   => $title,
            'url'     => $url,
            'snippet' => (string)($r['snippet'] ?? ''),
            'site'    => '',
        );
    }
    if (!$out) { return array('items' => array(), 'note' => 'AnySearch 没有命中结果'); }
    return array('items' => $out, 'note' => '');
}

function web_search_shenma(string $q, int $page): array
{
    $page = max(1, min(5, $page));
    $url = 'https://m.sm.cn/s/lite?q=' . urlencode($q) . '&page=' . $page;
    list($code, $body, $err) = web_search_fetch($url);
    if ($code !== 200 || $body === '') {
        return array('items' => array(), 'note' => '神马没连上' . ($err !== '' ? '（' . $err . '）' : ''));
    }
    /* 广告卡（cpc-card / adclick）先剔掉，否则 AI 会把广告当结果 */
    $body = preg_replace('#<[^>]*class="[^"]*cpc-card[^"]*"[^>]*>.*?</[a-z]+>#is', '', $body);
    $out = array();
    if (preg_match_all('#<a[^>]*href="(https?://[^"]+)"[^>]*>(.*?)</a>#is', $body, $m, PREG_SET_ORDER)) {
        foreach ($m as $x) {
            $href = $x[1];
            if (strpos($href, 'm.sm.cn/adclick') !== false || strpos($href, 'disguise_click_url') !== false) { continue; }
            $html = $x[2];
            if (strpos($html, 'qk-title-text') === false) { continue; }
            $title = trim(preg_replace('/\s+/u', ' ', strip_tags($html)));
            if ($title === '') { continue; }
            $out[] = array('title' => $title, 'url' => $href, 'snippet' => '', 'site' => '');
            if (count($out) >= 12) { break; }
        }
    }
    if (!$out) {
        return array('items' => array(), 'note' => '神马这次没给出结果（机房出口 IP 常被降级成空壳页）');
    }
    return array('items' => $out, 'note' => '');
}

/**
 * 统一入口。
 * @return array{engine:string,page:int,items:array,note:string,answer:string}
 */
function web_search_do(string $q, string $engine = 'auto', int $page = 1, int $n = 8): array
{
    $q = trim($q);
    if ($q === '') { return array('engine' => '', 'page' => 1, 'items' => array(), 'note' => '没有给关键词', 'answer' => ''); }
    if (mb_strlen($q, 'UTF-8') > 120) { $q = mb_substr($q, 0, 120, 'UTF-8'); }

    $order = $engine === 'auto' ? array('yuanbao', 'anysearch') : array($engine);
    $notes = array();
    foreach ($order as $eng) {
        $r = $eng === 'yuanbao' ? web_search_yuanbao($q, $page)
           : ($eng === 'anysearch' ? web_search_anysearch($q, $n)
           : ($eng === 'shenma' ? web_search_shenma($q, $page)
           : array('items' => array(), 'note' => '不认识的引擎：' . $eng)));
        if (!empty($r['items'])) {
            return array(
                'engine' => $eng,
                'page'   => $page,
                'items'  => array_slice($r['items'], 0, 10),
                'note'   => '',
                'answer' => (string)($r['answer'] ?? ''),
            );
        }
        $notes[] = $r['note'];
    }
    return array('engine' => implode('→', $order), 'page' => $page, 'items' => array(),
                 'note' => implode('；', array_filter($notes)) ?: '没搜到结果', 'answer' => '');
}

/** 给模型的文本：标题 + 链接 + 摘要片段 */
function web_search_result_text(array $r): string
{
    if (empty($r['items'])) {
        return '搜索没有拿到结果：' . (string)$r['note'] . '。可以换个关键词、换引擎（yuanbao / anysearch / shenma）或翻页再试。';
    }
    $lines = array('引擎=' . $r['engine'] . ' 第' . (int)$r['page'] . '页 共' . count($r['items']) . '条');
    if (!empty($r['answer'])) { $lines[] = 'AI 摘要：' . mb_substr((string)$r['answer'], 0, 600, 'UTF-8'); }
    $i = 0;
    foreach ($r['items'] as $it) {
        $i++;
        $line = $i . '. ' . $it['title'];
        if ($it['url'] !== '') { $line .= ' — ' . $it['url']; }
        if ($it['snippet'] !== '') { $line .= "\n   " . mb_substr($it['snippet'], 0, 200, 'UTF-8'); }
        $lines[] = $line;
    }
    return implode("\n", $lines);
}
