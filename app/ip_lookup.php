<?php
/**
 * IP 归属地查询（米人 API）+ 本地缓存
 * ------------------------------------------------------------
 * 接口：GET https://api.mir6.com/api/ip_json?ip={ip}
 * 限流 15 次/秒 → 同 IP 结果落库缓存，避免重复外呼。
 */
declare(strict_types=1);

define('IP_API_ENDPOINT', 'https://api.mir6.com/api/ip_json');
define('IP_CACHE_TTL', 604800);   // 7 天

/**
 * 清理第三方返回的地名：去掉国家/地区代码后缀（「中国[CN]」→「中国」）与多余空白。
 */
function ip_clean_name(string $s): string
{
    $s = trim(preg_replace('/\s+/u', ' ', (string)$s));
    $s = preg_replace('/\[[A-Za-z]{2,3}\]/u', '', $s);
    return trim((string)$s);
}

/**
 * 归一化归属地字段。
 *
 * 关键在于**结构化字段优先**：米人接口原本就分别返回 country / province / city，
 * 但接口同时给了一个拼好的 location（形如「中国[CN] 江苏省 南京市」）。
 * 早先的实现直接用那个拼接串，字段边界就此丢失，统计时只能靠正则去猜省和市 ——
 * 于是出现「城市里是四川省」「省份里是中国[CN]」这类错位。
 * 现在一律由结构字段重拼 location，第三方拼好的串只作最后兜底。
 */
function ip_normalize(array $d): array
{
    if ($d === array()) { return $d; }

    $co = ip_clean_name(isset($d['country'])  ? (string)$d['country']  : '');
    $pr = ip_clean_name(isset($d['province']) ? (string)$d['province'] : '');
    $ci = ip_clean_name(isset($d['city'])     ? (string)$d['city']     : '');

    /* 结构字段全空时才退回文本解析（备用源部分字段缺失的场景） */
    if ($co === '' && $pr === '' && $ci === '') {
        $p = location_parts(isset($d['location']) ? (string)$d['location'] : '');
        if ($p[0] !== '' && $p[0] !== '其他') { $co = $p[0]; }
        $pr = $p[1];
        $ci = $p[2];
    }

    $d['country']  = $co;
    $d['province'] = $pr;
    $d['city']     = $ci;

    /* 去重：直辖市常常省、市同名（北京市/北京市），拼串里只留一份 */
    $segs = array();
    foreach (array($co, $pr, $ci) as $v) {
        if ($v !== '' && !in_array($v, $segs, true)) { $segs[] = $v; }
    }
    $d['location'] = implode(' ', $segs);

    if (empty($d['isp']) && !empty($d['ispName']) && is_string($d['ispName'])) { $d['isp'] = $d['ispName']; }
    if (empty($d['isp']) && !empty($d['operator']) && is_string($d['operator'])) { $d['isp'] = $d['operator']; }
    return $d;
}

/**
 * 落库前的脱敏：第三方会把自己查询的 IP 原样回显在返回体里（ip / query / dec 等字段），
 * 这些一旦跟着缓存写进库，就等于把明文 IP 存了下来。这里按白名单挑字段，
 * 缓存只保留归属地结构，将来第三方新增字段也不会漏进来。
 */
function ip_payload_clean(array $d): array
{
    $keep = array();
    foreach (array('country', 'province', 'city', 'location', 'isp', 'consensus') as $k) {
        if (isset($d[$k]) && $d[$k] !== '') { $keep[$k] = $d[$k]; }
    }
    return $keep;
}

/**
 * 从查询结果中取出结构化归属地：array(国家, 省份, 城市)。
 * 三个字段各自独立，调用方不再需要对拼接串做二次解析。
 */
function ip_fields(array $info): array
{
    $get = function ($k) use ($info) {
        return isset($info[$k]) && is_string($info[$k]) ? trim($info[$k]) : '';
    };
    return array($get('country'), $get('province'), $get('city'));
}

/**
 * 回填历史访问记录的归属地（把旧的 location 拼接串拆成三个独立列）。
 * 优先用 ip_cache 里同一条目的结构字段；匹配不到再退回改进后的文本解析。
 * 返回处理的条数。幂等：只处理 country 仍为空的行。
 */
function visits_backfill(int $limit = 2000): int
{
    if (!function_exists('table_exists') || !table_exists('user_visits')) { return 0; }
    if (!column_exists('user_visits', 'country')) { return 0; }

    $locs = db_all("SELECT DISTINCT location FROM user_visits WHERE country = '' AND location <> '' LIMIT $limit");
    if (empty($locs)) { return 0; }

    $hasCache = table_exists('ip_cache');
    $n = 0;
    foreach ($locs as $r) {
        $loc = (string)$r['location'];
        $co = ''; $pr = ''; $ci = '';

        if ($hasCache) {
            $p = db_one("SELECT payload FROM ip_cache WHERE JSON_UNQUOTE(JSON_EXTRACT(payload, '$.location')) = ? LIMIT 1", array($loc));
            if ($p !== null) {
                $d = json_decode((string)$p['payload'], true);
                if (is_array($d)) {
                    $f = ip_fields(ip_normalize($d));
                    $co = $f[0]; $pr = $f[1]; $ci = $f[2];
                }
            }
        }
        if ($co === '' && $pr === '' && $ci === '') {
            $f = location_parts($loc);
            if ($f[0] !== '其他') { $co = $f[0]; }
            $pr = $f[1]; $ci = $f[2];
        }

        db_exec('UPDATE user_visits SET country = ?, province = ?, city = ? WHERE location = ? AND country = ?',
            array(mb_substr($co, 0, 32, 'UTF-8'), mb_substr($pr, 0, 32, 'UTF-8'), mb_substr($ci, 0, 32, 'UTF-8'), $loc, ''));
        $n++;
    }
    return $n;
}

/** 备用归属地源（主源无结果时尝试），失败返回空数组 */
function ip_api_fetch_backup(string $ip): array
{
    $url = 'http://ip-api.com/json/' . urlencode($ip) . '?lang=zh-CN';
    $raw = null;
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, array(
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT        => 4,
            CURLOPT_CONNECTTIMEOUT => 2,
        ));
        $raw = curl_exec($ch);
        curl_close($ch);
    } else {
        $ctx = stream_context_create(array('http' => array('timeout' => 4)));
        $raw = @file_get_contents($url, false, $ctx);
    }
    if (!is_string($raw) || $raw === '') { return array(); }
    $j = json_decode($raw, true);
    if (!is_array($j) || (isset($j['status']) && $j['status'] !== 'success')) { return array(); }
    return array(
        'country'  => isset($j['country']) ? (string)$j['country'] : '',
        'province' => isset($j['regionName']) ? (string)$j['regionName'] : '',
        'city'     => isset($j['city']) ? (string)$j['city'] : '',
        'isp'      => isset($j['isp']) ? (string)$j['isp'] : '',
    );
}

/* ============================================================
 * 五源并行查询 + 加权投票
 * ------------------------------------------------------------
 * 来源与权重：UAPI 3 / 米人 3 / ip-api 2 / ipinfo.io 1 / ipwho.is 1。
 * 投票单位是「省+市」。海外源给的是英文/拼音，统一用审核链路同款
 * MyMemory 翻译成中文后再投票——不维护硬编码映射表，翻译结果缓存 7 天。
 * 平票按来源优先级取前者；单源超时不影响其余源。
 * ============================================================ */

/** 来源定义（顺序即平票优先级） */
function ip_sources(): array
{
    return array(
        'uapi'   => array('weight' => 3, 'label' => 'UAPI'),
        'mir6'   => array('weight' => 3, 'label' => '米人'),
        'ipapi'  => array('weight' => 2, 'label' => 'ip-api'),
        'ipinfo' => array('weight' => 1, 'label' => 'ipinfo.io'),
        'ipwho'  => array('weight' => 1, 'label' => 'ipwho.is'),
    );
}

/** 是否已经全是中文（含中日韩字符即视为无需翻译） */
function ip_is_zh(string $s): bool
{
    return (bool)preg_match('/[\x{3400}-\x{9FFF}\x{F900}-\x{FAFF}]/u', $s);
}

/**
 * 英文 / 拼音 → 中文：复用审核所用的 MyMemory 翻译（免费、无 Key）。
 * 失败或翻不出中文时原样返回——宁可投票对不上，也不把地名丢掉。
 * 结果按原文哈希缓存 7 天，避免同一地名反复外呼。
 */
function ip_translate_zh(string $text): string
{
    $text = trim($text);
    if ($text === '' || ip_is_zh($text)) { return $text; }

    $ck = 'ipzh_' . md5(strtolower($text));
    if (function_exists('cache_get')) {
        $c = cache_get($ck, 604800);
        if (is_string($c) && $c !== '') { return $c; }
    }

    $raw = '';
    if (function_exists('curl_init')) {
        $url = 'https://api.mymemory.translated.net/get?q=' . rawurlencode($text)
             . '&langpair=' . rawurlencode('en|zh-CN');
        $ch = curl_init($url);
        curl_setopt_array($ch, array(
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT        => 2,
            CURLOPT_CONNECTTIMEOUT => 1,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_USERAGENT      => 'KimiGameRank/' . (defined('APP_VERSION') ? APP_VERSION : '1.0'),
        ));
        $raw = (string)curl_exec($ch);
        curl_close($ch);
    }
    $zh = '';
    if ($raw !== '') {
        $j = json_decode($raw, true);
        if (is_array($j) && isset($j['responseData']['translatedText'])) {
            $zh = trim((string)$j['responseData']['translatedText']);
        }
    }
    if ($zh === '' || !ip_is_zh($zh)) { return $text; }
    if (function_exists('cache_set')) { cache_set($ck, $zh, 604800); }
    return $zh;
}

/** 单源的请求（并行用） */
function ip_source_request(string $id, string $ip): array
{
    switch ($id) {
        case 'uapi':
            $hd = array();
            if (function_exists('uapis_key') && uapis_key() !== '') { $hd[] = 'Authorization: Bearer ' . uapis_key(); }
            return array('url' => uapis_base() . '/network/ipinfo?' . http_build_query(array('ip' => $ip)), 'headers' => $hd);
        case 'mir6':
            return array('url' => IP_API_ENDPOINT . '?ip=' . urlencode($ip), 'headers' => array());
        case 'ipapi':
            return array('url' => 'http://ip-api.com/json/' . urlencode($ip) . '?lang=zh-CN', 'headers' => array());
        case 'ipinfo':
            return array('url' => 'https://ipinfo.io/' . urlencode($ip) . '/json', 'headers' => array());
        case 'ipwho':
            return array('url' => 'https://ipwho.is/' . urlencode($ip), 'headers' => array());
    }
    return array('url' => '', 'headers' => array());
}

/** 单源的响应解析 → array(country, province, city, isp)；解析不出返回空数组 */
function ip_source_parse(string $id, array $j): array
{
    $co = ''; $pr = ''; $ci = ''; $isp = '';
    if ($id === 'uapi') {
        if (empty($j['region'])) { return array(); }
        $p = preg_split('/\s+/u', trim((string)$j['region']));
        $p = array_values(array_filter((array)$p, function ($x) { return $x !== ''; }));
        if ($p) {
            $co = (string)array_shift($p);
            if (count($p) >= 2) { $pr = (string)array_shift($p); $ci = implode(' ', $p); }
            elseif (count($p) === 1) { $ci = (string)$p[0]; }
        }
        $isp = (string)($j['isp'] ?? ($j['llc'] ?? ''));
    } elseif ($id === 'mir6') {
        $d = isset($j['data']) && is_array($j['data']) ? $j['data'] : array();
        $co = (string)($d['country'] ?? ''); $pr = (string)($d['province'] ?? '');
        $ci = (string)($d['city'] ?? ''); $isp = (string)($d['isp'] ?? ($d['ispName'] ?? ''));
        if ($co === '' && $pr === '' && $ci === '') {
            $f = location_parts((string)($d['location'] ?? ''));
            if ($f[0] !== '' && $f[0] !== '其他') { $co = $f[0]; }
            $pr = $f[1]; $ci = $f[2];
        }
    } elseif ($id === 'ipapi') {
        if (isset($j['status']) && $j['status'] !== 'success') { return array(); }
        $co = (string)($j['country'] ?? ''); $pr = (string)($j['regionName'] ?? '');
        $ci = (string)($j['city'] ?? ''); $isp = (string)($j['isp'] ?? '');
    } elseif ($id === 'ipinfo') {
        $co = (string)($j['country'] ?? ''); $pr = (string)($j['region'] ?? '');
        $ci = (string)($j['city'] ?? ''); $isp = (string)($j['org'] ?? '');
    } elseif ($id === 'ipwho') {
        if (isset($j['success']) && !$j['success']) { return array(); }
        $co = (string)($j['country'] ?? ''); $pr = (string)($j['region'] ?? '');
        $ci = (string)($j['city'] ?? ''); $isp = (string)($j['connection']['isp'] ?? '');
    }
    /* 这里只清洗、不翻译：每个源都翻一次会把一次 IP 查询拖到十几秒，
       投票只看「省+市」，中文源权重本来就高于海外源，原文投票即可。
       最终结果若不是中文，再按需翻译一次（见 ip_translate_result）。 */
    $co = ip_clean_name($co);
    $pr = ip_clean_name($pr);
    $ci = ip_clean_name($ci);
    if ($co === '' && $pr === '' && $ci === '') { return array(); }
    return array('country' => $co, 'province' => $pr, 'city' => $ci, 'isp' => trim($isp));
}

/** 并行抓 5 源；返回 array(id => 归一化结果) */
function ip_fetch_all(string $ip, int $budget = 4): array
{
    if (!function_exists('curl_multi_init')) { return array(); }
    $mh = curl_multi_init();
    $hs = array();
    foreach (ip_sources() as $id => $meta) {
        $r = ip_source_request($id, $ip);
        if ($r['url'] === '') { continue; }
        $ch = curl_init($r['url']);
        curl_setopt_array($ch, array(
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT        => 3,
            CURLOPT_CONNECTTIMEOUT => 2,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_HTTPHEADER     => $r['headers'],
        ));
        curl_multi_add_handle($mh, $ch);
        $hs[$id] = $ch;
    }
    $deadline = microtime(true) + $budget;
    $running = 0;
    do {
        curl_multi_exec($mh, $running);
        if ($running) {
            if (curl_multi_select($mh, 0.3) === -1) { usleep(100000); }
        }
    } while ($running && microtime(true) < $deadline);

    $out = array();
    foreach ($hs as $id => $ch) {
        $body = (string)curl_multi_getcontent($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_multi_remove_handle($mh, $ch);
        curl_close($ch);
        if ($code !== 200 || $body === '') {
            if (function_exists('app_log')) { app_log('ip: source ' . $id . ' http ' . $code); }
            continue;
        }
        $j = json_decode($body, true);
        if (!is_array($j)) { continue; }
        $p = ip_source_parse($id, $j);
        if ($p) { $out[$id] = $p; }
    }
    curl_multi_close($mh);

    /* UAPI 并行失败（多半是 Key 的 IP 白名单）→ 走客户端，内部会降级匿名重试 */
    if (!isset($out['uapi']) && function_exists('uapis_ipinfo')) {
        $a = uapis_ipinfo($ip);
        if ($a) {
            $p = ip_source_parse('uapi', array('region' => $a['location'], 'isp' => $a['isp']));
            if ($p) { $out['uapi'] = $p; }
        }
    }
    return $out;
}

/**
 * 只对最终结果按需翻译：非中文字段拼成一次请求批量翻。
 * 国内 IP 走中文源，这里通常一次都不外呼。
 */
function ip_translate_result(array $d): array
{
    $todo = array();
    foreach (array('country', 'province', 'city') as $k) {
        if (!empty($d[$k]) && is_string($d[$k]) && !ip_is_zh($d[$k])) { $todo[$k] = $d[$k]; }
    }
    if (!$todo) { return $d; }
    $joined = implode(' | ', array_values($todo));
    $zh = ip_translate_zh($joined);
    if ($zh !== $joined) {
        $parts = array_map('trim', explode('|', $zh));
        if (count($parts) === count($todo)) {
            $i = 0;
            foreach ($todo as $k => $v) { $d[$k] = $parts[$i++]; }
            return $d;
        }
    }
    /* 批量没翻成：直接用原文。宁可地名与企业口径略有出入，也不让一次
       IP 查询因为翻译服务抽风而拖到十几秒——「我的」页会因此整页超时。 */
    return $d;
}

/** 加权投票：按「省+市」累计权重，平票按来源优先级 */
function ip_consensus(array $rows): array
{
    if (!$rows) { return array(); }
    $specs = ip_sources();
    $score = array(); $pick = array();
    foreach ($specs as $id => $meta) {          // 按优先级遍历，保证平票时先到先得
        if (!isset($rows[$id])) { continue; }
        $r = $rows[$id];
        $w = (int)$meta['weight'];
        $key = $r['province'] . '|' . $r['city'];
        if ($r['province'] === '' && $r['city'] === '') { $key = 'C|' . $r['country']; }
        if ($key === '|' || $key === 'C|') { continue; }
        if (!isset($score[$key])) { $score[$key] = 0; $pick[$key] = $r; }
        $score[$key] += $w;
    }
    if (!$score) {
        /* 所有源都没给出省/市（常见于只回了国家或运营商的接口）：
           至少取权重最高的一个有值结果，不让归属地整块空白 */
        foreach ($specs as $id => $meta) {
            if (!isset($rows[$id])) { continue; }
            $r = $rows[$id];
            if ($r['country'] === '' && $r['isp'] === '' && $r['province'] === '' && $r['city'] === '') { continue; }
            $out = ip_normalize(array(
                'country'  => $r['country'],
                'province' => $r['province'],
                'city'     => $r['city'],
                'isp'      => $r['isp'],
                'location' => trim($r['province'] . ' ' . $r['city']),
            ));
            if ($out['country'] !== '' || $out['location'] !== '' || $out['isp'] !== '') {
                $out['consensus'] = array($id => (int)$meta['weight']);
                return $out;
            }
        }
        return array();
    }
    $best = ''; $bestScore = -1;
    foreach ($score as $k => $v) {               // 保持插入顺序，> 严格比较实现平票优先
        if ($v > $bestScore) { $bestScore = $v; $best = $k; }
    }
    $win = $pick[$best];
    $out = ip_normalize(array(
        'country'  => $win['country'],
        'province' => $win['province'],
        'city'     => $win['city'],
        'isp'      => $win['isp'],
        'location' => trim($win['province'] . ' ' . $win['city']),
    ));
    $out['consensus'] = $score;
    return $out;
}

/**
 * 查询 IP 归属地信息（返回 data 数组；失败返回空数组）
 */
function ip_lookup(string $ip, bool $useCache = true): array
{
    try {
        return ip_lookup_do($ip, $useCache);
    } catch (Throwable $e) {
        /* 归属地只是展示信息，任何一环出错都不该让整个页面 500 */
        if (function_exists('app_log')) {
            app_log('ip_lookup failed: ' . get_class($e) . ' ' . $e->getMessage());
        }
        return array();
    }
}

function ip_lookup_do(string $ip, bool $useCache = true): array
{
    if (filter_var($ip, FILTER_VALIDATE_IP) === false && strpos($ip, '.') === false) {
        return array();
    }
    $h = ip_hash($ip);

    if ($useCache) {
        $row = db_one('SELECT payload, created_at FROM ip_cache WHERE ip_hash = ? LIMIT 1', array($h));
        if ($row !== null) {
            $age = time() - strtotime((string)$row['created_at'] . ' UTC');
            if ($age < IP_CACHE_TTL) {
                $d = json_decode((string)$row['payload'], true);
                return is_array($d) ? ip_normalize($d) : array();
            }
        }
    }

    $rows = ip_fetch_all($ip);
    $data = ip_consensus($rows);
    if (!empty($data)) {
        $data = ip_normalize(ip_translate_result($data));
    }
    if (empty($data['location'])) {
        /* 投票没结果：退最早的主源单条结果，保证有值可用 */
        $first = null;
        foreach ($rows as $r) { $first = $r; break; }
        if ($first) { $data = ip_normalize($first); }
    }
    /* 所有外部源都失败时，用 Cloudflare 附带的 IP 国家兜底，至少给出国家 */
    if (empty($data['country']) && empty($data['location'])) {
        $cc = strtoupper(trim((string)(isset($_SERVER['HTTP_CF_IPCOUNTRY']) ? $_SERVER['HTTP_CF_IPCOUNTRY'] : '')));
        if ($cc !== '' && $cc !== 'XX' && $cc !== 'T1' && preg_match('/^[A-Z]{2}$/', $cc)) {
            $data = ip_normalize(array('country' => $cc, 'province' => '', 'city' => '', 'isp' => '', 'location' => ''));
            $data['source_fallback'] = 'cf';
        }
    }
    if (!empty($data)) {
        $sql = 'INSERT INTO ip_cache (ip_hash, ip_masked, payload, created_at) VALUES (?, ?, ?, UTC_TIMESTAMP())
                ON DUPLICATE KEY UPDATE payload = VALUES(payload), created_at = VALUES(created_at)';
        db_exec($sql, array($h, mask_ip($ip), json_encode(ip_payload_clean($data), JSON_UNESCAPED_UNICODE)));
    }
    return $data;
}
