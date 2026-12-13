<?php
/**
 * 对话消息的 meta（工具卡片 + 深度思考）
 * ------------------------------------------------------------
 * AI 对话（ai_messages）与世界对话的官方 AI 回复（messages）共用同一份打包格式：
 *   {"cards":[...],"thinks":[...],"flow":[{"t":"think"|"tool",...}]}
 * flow 是按真实先后排列的完整过程（思考与工具交错），前端优先按 flow 还原。
 * 落库只存这份精简结构，前端据此还原当时的工具卡片与深度思考块。
 */
declare(strict_types=1);

/** 打包；三者都空则返回空串（不写冗余）。extra 供视频等附加展示信息使用。 */
function chat_meta_pack(array $cards, array $thinks, array $extra = array(), array $flow = array()): string
{
    $cards = array_values(array_filter($cards, function ($c) {
        return isset($c['action']) && (string)$c['action'] !== '';
    }));
    $thinks = array_values(array_filter(array_map(function ($t) {
        return trim((string)$t);
    }, $thinks), function ($t) { return $t !== ''; }));

    /* flow：按真实先后排列，思考与工具交错时也能原样还原 */
    $fl = array();
    foreach ($flow as $it) {
        if (!is_array($it) || !isset($it['t'])) { continue; }
        if ($it['t'] === 'think') {
            $v = mb_substr(trim((string)(isset($it['v']) ? $it['v'] : '')), 0, 4000, 'UTF-8');
            if ($v !== '') { $fl[] = array('t' => 'think', 'v' => $v); }
        } elseif ($it['t'] === 'tool') {
            $fl[] = array(
                't'       => 'tool',
                'action'  => (string)(isset($it['action']) ? $it['action'] : ''),
                'ok'      => isset($it['ok']) ? (bool)$it['ok'] : true,
                'summary' => mb_substr((string)(isset($it['summary']) ? $it['summary'] : ''), 0, 300, 'UTF-8'),
            );
        }
    }

    $m = array();
    if ($cards)  { $m['cards']  = $cards; }
    if ($fl)     { $m['flow']   = $fl; }
    if ($thinks) { $m['thinks'] = array_map(function ($t) { return mb_substr($t, 0, 4000, 'UTF-8'); }, $thinks); }
    foreach ($extra as $k => $v) {
        if (!isset($m[$k]) && $v !== null && $v !== array() && $v !== '') { $m[$k] = $v; }
    }
    if (!$m) { return ''; }
    return (string)json_encode($m, JSON_UNESCAPED_UNICODE);
}

/** 解析；坏数据一律退化为空 */
function chat_meta_unpack($s): array
{
    $empty = array('cards' => array(), 'thinks' => array(), 'flow' => array());
    if (!is_string($s) || $s === '') { return $empty; }
    $j = json_decode($s, true);
    if (!is_array($j)) { return $empty; }
    $out = array(
        'cards'  => (isset($j['cards'])  && is_array($j['cards']))  ? array_values($j['cards'])  : array(),
        'thinks' => (isset($j['thinks']) && is_array($j['thinks'])) ? array_values($j['thinks']) : array(),
        'flow'   => (isset($j['flow'])   && is_array($j['flow']))   ? array_values($j['flow'])   : array(),
    );
    if (isset($j['v']) && is_array($j['v'])) { $out['v'] = $j['v']; }   // 视频展示信息
    return $out;
}
