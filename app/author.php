<?php
/**
 * 作者归一化与认领
 * ------------------------------------------------------------
 * 目标：作品署名不再默认等于社区发布者。
 *   1. 抓作品网页 → 提取标题/简介/作者/注释 → 归一化文本
 *   2. glm-4-flash 判定 original / derivative / other
 *   3. 二创或他人作品 → 确定原作者 → 是否社区用户 → 认领评论 + 扫码核验
 *
 * 安全：抓取限 http(s)/80/443、校验公网地址、限 2MB、8 秒超时、手动跟随重定向。
 */
declare(strict_types=1);

define('AUTHOR_TEXT_LIMIT', 6000);
define('AUTHOR_HTML_LIMIT', 2097152);
define('AUTHOR_CLAIM_DAYS', 3);

/* ============================================================
 * 安全抓取
 * ============================================================ */

function author_ip_public(string $ip): bool
{
    if (filter_var($ip, FILTER_VALIDATE_IP) === false) { return false; }
    /* NO_PRIV_RANGE 挡 10/172.16-31/192.168；NO_RES_RANGE 挡 0/127/169.254/组播 */
    return filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) !== false;
}

function author_host_safe(string $host): bool
{
    $host = strtolower(trim($host));
    if ($host === '' || $host === 'localhost' || substr($host, -6) === '.local') { return false; }
    $ips = @gethostbynamel($host);
    if (!is_array($ips) || !$ips) {
        $ips = array();
        $aaaa = @dns_get_record($host, DNS_AAAA);
        if (is_array($aaaa)) {
            foreach ($aaaa as $r) { if (!empty($r['ipv6'])) { $ips[] = (string)$r['ipv6']; } }
        }
    }
    if (!$ips) { return false; }
    foreach ($ips as $ip) { if (!author_ip_public($ip)) { return false; } }
    return true;
}

/** 抓页面（手动跟随重定向，每一跳都重新校验地址） */
function author_http_get(string $url, int $hop = 0): array
{
    if ($hop > 3) { return array('ok' => false, 'error' => '重定向过多'); }
    $p = parse_url($url);
    if (!is_array($p) || empty($p['host']) || empty($p['scheme'])) {
        return array('ok' => false, 'error' => '地址无效');
    }
    $scheme = strtolower((string)$p['scheme']);
    if ($scheme !== 'http' && $scheme !== 'https') { return array('ok' => false, 'error' => '只支持 http/https'); }
    if (isset($p['port']) && !in_array((int)$p['port'], array(80, 443), true)) {
        return array('ok' => false, 'error' => '端口不允许');
    }
    if (!author_host_safe((string)$p['host'])) { return array('ok' => false, 'error' => '地址不允许访问'); }

    $buf = '';
    $ch = curl_init($url);
    curl_setopt_array($ch, array(
        CURLOPT_RETURNTRANSFER => false,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_TIMEOUT        => 8,
        CURLOPT_CONNECTTIMEOUT => 4,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_ENCODING       => '',
        CURLOPT_USERAGENT      => 'Mozilla/5.0 (compatible; kimi-game-rank/1.0; +https://kimi-game-rank.de5.net)',
        CURLOPT_HTTPHEADER     => array('Accept: text/html,application/xhtml+xml'),
        CURLOPT_WRITEFUNCTION  => function ($ch, $chunk) use (&$buf) {
            if (strlen($buf) >= AUTHOR_HTML_LIMIT) { return 0; }
            $buf .= substr($chunk, 0, AUTHOR_HTML_LIMIT - strlen($buf));
            return strlen($chunk);
        },
    ));
    curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $loc  = (string)curl_getinfo($ch, CURLINFO_REDIRECT_URL);
    curl_close($ch);

    if ($code >= 300 && $code < 400 && $loc !== '') { return author_http_get($loc, $hop + 1); }
    if ($code !== 200) { return array('ok' => false, 'error' => 'HTTP ' . $code); }
    if ($buf === '') { return array('ok' => false, 'error' => '页面为空'); }
    return array('ok' => true, 'body' => $buf, 'url' => $url, 'code' => $code);
}

/* ============================================================
 * 归一化文本
 * ============================================================ */

function author_clean_text(string $s): string
{
    $s = html_entity_decode(strip_tags($s), ENT_QUOTES | ENT_HTML5, 'UTF-8');
    $s = preg_replace('/\s+/u', ' ', $s);
    return trim((string)$s);
}

function author_extract_html(string $html): array
{
    $out = array('title' => '', 'description' => '', 'author' => '', 'comments' => array(), 'challenge' => false);

    if (preg_match('#<title[^>]*>(.*?)</title>#is', $html, $m)) {
        $out['title'] = author_clean_text($m[1]);
    }

    if (preg_match_all('#<meta\s+[^>]*>#is', $html, $mm)) {
        foreach ($mm[0] as $tag) {
            if (!preg_match('/name\s*=\s*["\']([^"\']+)["\']/i', $tag, $n)) { continue; }
            if (!preg_match('/content\s*=\s*["\']([^"\']*)["\']/i', $tag, $c)) { continue; }
            $name = strtolower(trim($n[1]));
            $val  = author_clean_text($c[1]);
            if ($val === '') { continue; }
            if ($out['description'] === '' && in_array($name, array('description', 'og:description', 'twitter:description'), true)) {
                $out['description'] = $val;
            }
            if ($out['author'] === '' && in_array($name, array('author', 'article:author', 'og:article:author'), true)) {
                $out['author'] = $val;
            }
        }
    }

    /* 反爬 / 挑战页：注释不可信，不参与判定 */
    $head = strtolower(substr($html, 0, 20000));
    foreach (array('cf-challenge', 'just a moment', '__cf_chl', 'aes.js', 'captcha', 'enable javascript') as $sig) {
        if (strpos($head, $sig) !== false) { $out['challenge'] = true; break; }
    }

    if (!$out['challenge'] && preg_match_all('#<!--(.*?)-->#s', $html, $cm)) {
        $seen = array();
        foreach ($cm[1] as $c) {
            $c = author_clean_text($c);
            $len = mb_strlen($c, 'UTF-8');
            if ($len < 4 || $len > 200) { continue; }
            if (preg_match('/^[\[\]{}<>*\/=\-#\s]+$/', $c)) { continue; }
            $k = mb_substr($c, 0, 80, 'UTF-8');
            if (isset($seen[$k])) { continue; }
            $seen[$k] = true;
            $out['comments'][] = $c;
            if (count($out['comments']) >= 30) { break; }
        }
    }
    return $out;
}

function author_normalize_text(array $item, array $page): string
{
    $lines = array();
    $add = function ($label, $val) use (&$lines) {
        $val = trim((string)$val);
        if ($val === '') { return; }
        $lines[] = '【' . $label . '】' . $val;
    };
    $add('作品标题', isset($item['title']) ? $item['title'] : '');
    $add('作品简介', mb_substr((string)(isset($item['intro']) ? $item['intro'] : ''), 0, 600, 'UTF-8'));
    $add('Kimi 社区发布者', isset($item['author_name']) ? $item['author_name'] : '');
    $add('网页标题', isset($page['title']) ? $page['title'] : '');
    $add('网页简介', isset($page['description']) ? $page['description'] : '');
    $add('网页作者', isset($page['author']) ? $page['author'] : '');
    if (!empty($page['comments'])) {
        $lines[] = '【页面注释】';
        foreach ($page['comments'] as $c) { $lines[] = '- ' . $c; }
    }
    $text = implode("\n", $lines);
    if (mb_strlen($text, 'UTF-8') > AUTHOR_TEXT_LIMIT) {
        $text = mb_substr($text, 0, AUTHOR_TEXT_LIMIT, 'UTF-8');
    }
    return $text;
}

/* ============================================================
 * 判定（glm-4-flash）
 * ============================================================ */

function author_prompt(): string
{
    return <<<'TXT'
你是作品来源审核员。用户会给你一段「归一化文本」，它把某个网页作品的标题、简介、作者署名、Kimi 社区发布者名称，以及页面注释整理在一起。

你要判断这个作品属于哪一类，并在必要时指出真正的作者。

三类：
1. original（原创）：作品由发布者本人创作，没有借用他人作品的证据。
2. derivative（二创）：基于他人作品做了修改、改进、重制、续作、换皮、复刻等，但发布者是在做「自己的改编版」，
   通常会在文本里说明改编自谁，署名本身没有冒用他人。
   —— 只要确实基于他人作品并做了改动，即使提到原作者，也判 derivative，不要判 original。
   —— 但仅把某人或某篇文章当作参考、灵感、阅读笔记，并明确说明作品独立完成、与对方作品无关，应判 original。
3. other（他人作品被冒用）：发布者把别人的作品当成自己的。包括：
   —— 完整搬运、转载、代发；
   —— 把他人作品当作自己的作品推荐、介绍、二次发布；
   —— 页面注释、网页作者、元信息里另有署名，而发布者没有说明这是别人的作品。

硬规则：如果页面注释、网页作者或元信息里出现明确的他人署名（例如 Designed by 某人、Developed by 某人、© 某人、作者：某人），
而 Kimi 社区发布者是另一个人，并且文本里没有说明这是「自己的改编版」或「转发/代驾说明」，则必须判 other，并把该署名填入 original_author。

只在这种情况下填写 original_author：kind 为 other 时。规则：
- 只填人名或账号名本身，不要写「原作者是」「by」之类前缀，不要解释；
- 文本里没有明确署名就留空字符串，绝不猜测、不编造。

没有把握时倾向 original，并给出较低的 confidence。不要因为出现「作者」「版权」这类词就判为二创或冒用。

只输出一个 JSON 对象，不要输出 Markdown、代码块或任何其他文字：
{"kind":"original|derivative|other","original_author":"","confidence":0.0,"reason":"20字以内的一句话依据"}
TXT;
}

function author_judge_parse(string $raw): array
{
    $s = trim($raw);
    $i = strpos($s, '{');
    $j = strrpos($s, '}');
    if ($i === false || $j === false || $j <= $i) { return array(); }
    $j2 = json_decode(substr($s, $i, $j - $i + 1), true);
    if (!is_array($j2)) { return array(); }
    $kind = isset($j2['kind']) ? strtolower(trim((string)$j2['kind'])) : '';
    if (!in_array($kind, array('original', 'derivative', 'other'), true)) { return array(); }
    return array(
        'kind'            => $kind,
        'original_author' => isset($j2['original_author']) ? trim((string)$j2['original_author']) : '',
        'confidence'      => isset($j2['confidence']) ? max(0.0, min(1.0, (float)$j2['confidence'])) : 0.0,
        'reason'          => isset($j2['reason']) ? mb_substr(trim((string)$j2['reason']), 0, 60, 'UTF-8') : '',
    );
}

function author_judge(string $text): array
{
    $raw = '';
    try {
        $r = zhipu_chat(array(
            array('role' => 'system', 'content' => author_prompt()),
            array('role' => 'user', 'content' => $text),
        ), 'glm-4-flash');
        $raw = isset($r['text']) ? (string)$r['text'] : '';
    } catch (Throwable $e) {
        app_log('author_judge failed: ' . $e->getMessage());
    }
    $p = author_judge_parse($raw);
    if (!$p) {
        $p = array('kind' => 'original', 'original_author' => '', 'confidence' => 0.0, 'reason' => '模型未能判定');
    }
    $p['raw'] = mb_substr($raw, 0, 500, 'UTF-8');
    return $p;
}

/**
 * 规则兜底：页面元信息或注释里出现明确他人署名、且与发布者不同 → 强制 other。
 * 模型偶发把「Designed by 别人」判成原创，这一层不依赖模型。
 */
function author_signature_override(array $item, array $page, array $judge): array
{
    if (!empty($judge['kind']) && $judge['kind'] === 'derivative') { return $judge; }
    $publisher = trim((string)(isset($item['author_name']) ? $item['author_name'] : ''));
    $pool = array();
    if (!empty($page['author'])) { $pool[] = (string)$page['author']; }
    foreach ((array)(isset($page['comments']) ? $page['comments'] : array()) as $c) { $pool[] = (string)$c; }

    $cands = array();
    $pat = '/(?:designed\s*(?:&|and)?\s*developed\s*by|designed\s*by|developed\s*by|created\s*by|made\s*by|built\s*by|author\s*[:：]\s*|©\s*(?:\d{4}\s*)?|copyright\s*(?:©\s*)?(?:\d{4}\s*)?|版权(?:所有)?\s*[:：]?\s*|作者\s*[:：]\s*)([A-Za-z0-9_@.\-]{2,24}|[\x{4e00}-\x{9fa5}]{2,12})/iu';
    foreach ($pool as $t) {
        if (preg_match_all($pat, $t, $m)) {
            foreach ($m[1] as $x) { $cands[] = trim((string)$x); }
        }
    }
    /* 过滤年份、纯数字与通用词 */
    $cands = array_values(array_filter(array_map('trim', $cands), function ($c) {
        if ($c === '' || preg_match('/^\d+$/', $c)) { return false; }
        return !in_array(mb_strtolower($c, 'UTF-8'), array('copyright', 'all', 'rights', 'reserved', 'the', 'and'), true);
    }));
    if (!$cands) { return $judge; }

    $norm = function ($v) { return mb_strtolower(preg_replace('/[\s@_\-.]+/u', '', (string)$v), 'UTF-8'); };
    $pubN = $norm($publisher);
    foreach ($cands as $c) {
        $cn = $norm($c);
        if ($cn === '' || $cn === $pubN) { continue; }
        if ($pubN !== '' && (mb_strpos($pubN, $cn) !== false || mb_strpos($cn, $pubN) !== false)) { continue; }
        return array(
            'kind'            => 'other',
            'original_author' => mb_substr($c, 0, 32, 'UTF-8'),
            'confidence'      => max(0.75, (float)(isset($judge['confidence']) ? $judge['confidence'] : 0)),
            'reason'          => '页面注释署名他人，与发布者不一致',
            'raw'             => (string)(isset($judge['raw']) ? $judge['raw'] : ''),
            'override'        => true,
        );
    }
    return $judge;
}

/** 完整分析：抓页面 → 归一化 → 判定 */
function author_analyze(array $item): array
{
    $page = array('title' => '', 'description' => '', 'author' => '', 'comments' => array(), 'challenge' => false);
    $fetch = array('ok' => false, 'error' => '没有页面地址');
    $url = trim((string)(isset($item['html_url']) ? $item['html_url'] : ''));
    if ($url !== '') {
        $fetch = author_http_get($url);
        if (!empty($fetch['ok'])) { $page = author_extract_html((string)$fetch['body']); }
    }
    $text  = author_normalize_text($item, $page);
    $judge = author_judge($text);
    $judge = author_signature_override($item, $page, $judge);
    return array(
        'kind'            => $judge['kind'],
        'original_author' => $judge['original_author'],
        'confidence'      => $judge['confidence'],
        'reason'          => $judge['reason'],
        'category'        => $judge['kind'] === 'derivative' ? 'fanart' : '',
        'text'            => $text,
        'fetched'         => !empty($fetch['ok']),
        'fetch_error'     => empty($fetch['ok']) ? (string)(isset($fetch['error']) ? $fetch['error'] : '') : '',
        'challenge'       => !empty($page['challenge']),
        'judge_raw'       => $judge['raw'],
    );
}

/* ============================================================
 * 认领
 * ============================================================ */

function author_claim_url(string $token): string
{
    $base = rtrim((string)cfg('site.url', 'https://kimi-game-rank.de5.net'), '/');
    return $base . '/claim/' . $token;
}

/**
 * 认领评论：返回 array('text' => 正文, 'links' => 富文本链接)
 * links 只带 type/text/displayText/offset/length/url —— 社区接口的 Link.id 不需要传。
 */
function author_claim_comment(string $title, string $author, string $url): array
{
    $t    = $title !== '' ? '《' . $title . '》' : '一条作品';
    $site = 'Kimi 游戏榜';
    $home = rtrim((string)cfg('site.url', 'https://kimi-game-rank.de5.net'), '/');
    $text = '你好，我在「' . $site . '」提交了 ' . $t . '，当时的署名写的是「' . $author . '」。' . "\n\n"
        . '如果这确实是你做的，点下面的链接就能把署名认回你名下：' . "\n"
        . $url . "\n\n"
        . '用 Kimi App 扫一下码就行，不用注册，也不会保存你的登录状态。'
        . '链接 3 天内有效，过期作废。';
    $offset = mb_strpos($text, $site, 0, 'UTF-8');
    $links  = array();
    if ($offset !== false) {
        $links[] = array(
            'type'        => 'LINK_TYPE_WEB',
            'text'        => $site,
            'displayText' => $site,
            'offset'      => (int)$offset,
            'length'      => mb_strlen($site, 'UTF-8'),
            'url'         => $home,
        );
    }
    return array('text' => $text, 'links' => $links);
}

/** 目标作者最新一条动态；取不到返回空串 */
function author_latest_moment_id(string $token, string $userId): string
{
    if ($userId === '') { return ''; }
    try {
        $r = kimi_list_feeds($token, 'publish', '', 5, $userId);
    } catch (Throwable $e) {
        app_log('author_latest_moment failed: ' . $e->getMessage());
        return '';
    }
    $feeds = isset($r['feeds']) && is_array($r['feeds']) ? $r['feeds'] : array();
    foreach ($feeds as $f) {
        $m = (isset($f['moment']) && is_array($f['moment'])) ? $f['moment'] : $f;
        if (!empty($m['id'])) { return (string)$m['id']; }
    }
    return '';
}

/**
 * 发认领评论：优先发在目标作者最新动态下，没有动态再退回作品本身。
 * 返回 place=author|work|none，便于前端如实说明。
 */
function author_send_claim_comment(string $token, string $targetUserId, string $cid, $text, array $links = array()): array
{
    $mid   = author_latest_moment_id($token, $targetUserId);
    $place = 'author';
    if ($mid === '') { $mid = $cid; $place = 'work'; }
    if ($mid === '') {
        return array('ok' => false, 'error' => '没有可发送评论的动态', 'place' => 'none', 'moment_id' => '', 'comment_id' => '');
    }
    try {
        $payload = array(
            'momentId' => $mid,
            'content'  => array('text' => (string)$text),
        );
        if ($links) { $payload['links'] = $links; }
        $r = kimi_call('moment.v1.CommentService/CreateComment', $payload, $token);
    } catch (Throwable $e) {
        return array('ok' => false, 'error' => $e->getMessage(), 'place' => $place, 'moment_id' => $mid, 'comment_id' => '');
    }
    $cmid = '';
    if (isset($r['comment']['id'])) { $cmid = (string)$r['comment']['id']; }
    return array('ok' => true, 'error' => '', 'place' => $place, 'moment_id' => $mid, 'comment_id' => $cmid);
}

function author_claim_create(int $workId, string $cid, array $target, int $by): array
{
    $token = rand_hex(16);
    db_insert(
        'INSERT INTO author_claims (claim_token, work_id, community_id, target_user_id, target_name, target_avatar, requested_by, status, created_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(), DATE_ADD(UTC_TIMESTAMP(), INTERVAL ' . AUTHOR_CLAIM_DAYS . ' DAY))',
        array(
            $token, $workId, $cid,
            (string)(isset($target['user_id']) ? $target['user_id'] : ''),
            mb_substr((string)(isset($target['name']) ? $target['name'] : ''), 0, 64, 'UTF-8'),
            (string)(isset($target['avatar']) ? $target['avatar'] : ''),
            $by, 'pending',
        )
    );
    return array('token' => $token, 'url' => author_claim_url($token));
}

function author_claim_row(string $token)
{
    if (!preg_match('/^[0-9a-f]{32}$/', $token)) { return null; }
    return db_one('SELECT * FROM author_claims WHERE claim_token = ?', array($token));
}

/** 认领页展示信息（不回显 token 之外的东西） */
function author_claim_public(array $row): array
{
    $now = now_utc();
    $exp = (string)$row['expires_at'];
    $expired = ($exp !== '' && $exp < $now);
    if ($expired && (string)$row['status'] === 'pending') {
        /* 3 天内没核验：作品保持不上榜，并把「认领超时」记到作者备注，便于管理员回查 */
        db_exec(
            "UPDATE works SET author_note = ?, updated_at = UTC_TIMESTAMP() WHERE id = ? AND author_claimed = 0",
            array(mb_substr('认领链接已过期（3 天内未核验）：' . (string)$row['target_name'], 0, 255, 'UTF-8'), (int)$row['work_id'])
        );
    }
    return array(
        'status'      => (string)$row['status'],
        'expired'     => $expired,
        'work_title'  => (string)db_val('SELECT title FROM works WHERE id = ?', array((int)$row['work_id'])),
        'target_name' => (string)$row['target_name'],
        'target_avatar' => (string)$row['target_avatar'],
        'expires_at'  => $exp,
    );
}

/** 扫码核验通过后完成认领 */
function author_claim_verify(string $token, string $kimiUserId): array
{
    $row = author_claim_row($token);
    if (!$row) { return array('ok' => false, 'error' => '这个认领链接不存在'); }
    if ((string)$row['status'] === 'verified') { return array('ok' => false, 'error' => '这个认领已经完成过了'); }
    if ((string)$row['status'] === 'revoked') { return array('ok' => false, 'error' => '这个认领已被撤销'); }
    $exp = (string)$row['expires_at'];
    if ($exp !== '' && $exp < now_utc()) { return array('ok' => false, 'error' => '这个认领链接已过期，请联系站长重新发起'); }
    if ($kimiUserId === '' || !hash_equals((string)$row['target_user_id'], $kimiUserId)) {
        return array('ok' => false, 'error' => '扫码的账号不是被认领的作者，请换成作者本人的账号');
    }
    $workId = (int)$row['work_id'];
    $name = (string)$row['target_name'];
    db_exec(
        'UPDATE works SET author_name = ?, author_user_id = ?, author_claimed = 1, is_hidden = 0, updated_at = UTC_TIMESTAMP() WHERE id = ?',
        array($name !== '' ? $name : $kimiUserId, $kimiUserId, $workId)
    );
    db_exec('UPDATE author_claims SET status = ?, verified_at = UTC_TIMESTAMP() WHERE id = ?', array('verified', (int)$row['id']));
    return array('ok' => true, 'error' => '', 'title' => (string)db_val('SELECT title FROM works WHERE id = ?', array($workId)), 'author' => $name);
}
