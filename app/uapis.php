<?php
/**
 * UAPI（uapis.cn）客户端
 * ------------------------------------------------------------
 * · 鉴权：config/api_keys.php 的 uapis.key。填了就用账号额度；没填走匿名访客额度。
 *   带 Key 若被「IP 白名单」拒绝（403 IP not allowed），自动降级匿名重试一次并记日志——
 *   白名单是站长自己设的，沙箱/备用机不该因此直接不可用。
 * · 降级：一切失败都返回 ok=false，绝不抛异常；审核、工具各自决定是否阻断。
 * · 额度：响应头里的 x-uapi-* / x-ratelimit-* 取最近一次留存；本地按积分成本累计当月消耗，
 *   供「我的」页给管理员看。平台没有公开的余额查询端点（实测 /credit 等均 404）。
 */
declare(strict_types=1);

/** 配置（懒加载 api_keys.php，失败返回空数组） */
function uapis_conf(): array
{
    static $c = null;
    if ($c !== null) { return $c; }
    $c = array();
    $f = APP_ROOT . '/config/api_keys.php';
    if (is_file($f)) {
        $all = @include $f;
        if (is_array($all) && isset($all['uapis']) && is_array($all['uapis'])) { $c = $all['uapis']; }
    }
    return $c;
}

function uapis_key(): string
{
    $c = uapis_conf();
    return isset($c['key']) && is_string($c['key']) ? trim($c['key']) : '';
}

function uapis_base(): string
{
    $c = uapis_conf();
    return rtrim(isset($c['base']) && is_string($c['base']) ? $c['base'] : 'https://uapis.cn/api/v1', '/');
}

function uapis_enabled(): bool
{
    $c = uapis_conf();
    return !isset($c['enabled']) || (int)$c['enabled'] === 1;
}

/**
 * 统一请求。返回 array(ok, code, data, err, headers)。
 * $body 为数组时按 JSON 发；$multipart 为真时按表单（文件上传）发。
 */
function uapis_request(string $method, string $path, array $query = array(), $body = null,
                       int $timeout = 12, bool $multipart = false, bool $withAuth = true): array
{
    if (!uapis_enabled()) { return array('ok' => false, 'code' => 0, 'data' => array(), 'err' => 'disabled', 'headers' => array()); }
    if (!function_exists('curl_init')) { return array('ok' => false, 'code' => 0, 'data' => array(), 'err' => 'no_curl', 'headers' => array()); }

    $url = uapis_base() . '/' . ltrim($path, '/');
    if ($query) { $url .= (strpos($url, '?') === false ? '?' : '&') . http_build_query($query); }

    $headers = array('Accept: application/json');
    $key = uapis_key();
    if ($withAuth && $key !== '') { $headers[] = 'Authorization: Bearer ' . $key; }

    $ch = curl_init($url);
    $opt = array(
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT        => $timeout,
        CURLOPT_CONNECTTIMEOUT => min(6, $timeout),
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_HTTPHEADER     => $headers,
        CURLOPT_HEADER         => true,
    );
    if ($method === 'POST') {
        $opt[CURLOPT_POST] = true;
        if ($multipart) {
            $opt[CURLOPT_POSTFIELDS] = (array)$body;            // CURLFile 由调用方组装
        } else {
            $headers[] = 'Content-Type: application/json';
            $opt[CURLOPT_HTTPHEADER] = $headers;
            $opt[CURLOPT_POSTFIELDS] = json_encode((array)$body, JSON_UNESCAPED_UNICODE);
        }
    }
    curl_setopt_array($ch, $opt);
    $raw = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $hsize = (int)curl_getinfo($ch, CURLINFO_HEADER_SIZE);
    $err = curl_error($ch);
    curl_close($ch);

    if ($raw === false) {
        return array('ok' => false, 'code' => 0, 'data' => array(), 'err' => $err !== '' ? $err : 'curl_failed', 'headers' => array());
    }
    $head = substr((string)$raw, 0, $hsize);
    $text = substr((string)$raw, $hsize);
    $hdr = array();
    foreach (preg_split('/\r?\n/', $head) as $line) {
        if (strpos($line, ':') === false) { continue; }
        list($k, $v) = explode(':', $line, 2);
        $k = strtolower(trim($k));
        if (strpos($k, 'x-uapi') === 0 || strpos($k, 'x-ratelimit') === 0) { $hdr[$k] = trim($v); }
    }
    if ($hdr) { uapis_headers_note($hdr); }

    $j = json_decode($text, true);
    if ($code === 403 && $withAuth && $key !== ''
        && stripos($text, 'IP not allowed') !== false) {
        app_log('uapis: key 被 IP 白名单拒绝，本次降级匿名');
        return uapis_request($method, $path, $query, $body, $timeout, $multipart, false);
    }
    if ($code < 200 || $code >= 300) {
        $msg = is_array($j) && isset($j['message']) ? (string)$j['message'] : ('HTTP ' . $code);
        return array('ok' => false, 'code' => $code, 'data' => is_array($j) ? $j : array(), 'err' => $msg, 'headers' => $hdr);
    }
    if (!is_array($j)) {
        return array('ok' => false, 'code' => $code, 'data' => array(), 'err' => 'bad_json', 'headers' => $hdr);
    }
    return array('ok' => true, 'code' => $code, 'data' => $j, 'err' => '', 'headers' => $hdr);
}

function uapis_get(string $path, array $query = array(), int $timeout = 12): array
{
    return uapis_request('GET', $path, $query, null, $timeout);
}

function uapis_post(string $path, array $body, array $query = array(), int $timeout = 20, bool $multipart = false): array
{
    return uapis_request('POST', $path, $query, $body, $timeout, $multipart);
}

/** 留存最近一次额度相关响应头，供「我的」页显示 */
function uapis_headers_note(array $hdr): void
{
    if (!function_exists('setting_set')) { return; }
    try {
        setting_set('uapis.last_headers', json_encode($hdr, JSON_UNESCAPED_UNICODE));
        setting_set('uapis.last_headers_at', now_utc());
    } catch (Throwable $e) { /* 记录失败不影响调用 */ }
}

/**
 * 本地累计积分消耗（按月）。平台无余额查询端点，只能自己记账。
 * 只统计本站发起的计量调用，不代表账号在平台控制台的真实余额。
 */
function uapis_credit_spend(int $credits, string $feature = ''): void
{
    if ($credits <= 0 || !function_exists('setting_get')) { return; }
    try {
        $k = 'uapis.spend.' . gmdate('Ym');
        $cur = (int)setting_get($k, '0');
        setting_set($k, (string)($cur + $credits));
        if ($feature !== '') {
            $fk = 'uapis.spend.' . gmdate('Ym') . '.' . preg_replace('/[^a-z0-9_]/i', '', $feature);
            setting_set($fk, (string)((int)setting_get($fk, '0') + 1));
        }
    } catch (Throwable $e) { /* 记账失败不影响业务 */ }
}

/** 给「我的」页用的额度视图 */
function uapis_quota_view(): array
{
    $month = gmdate('Ym');
    $hdr = array();
    try {
        $raw = (string)setting_get('uapis.last_headers', '');
        if ($raw !== '') { $d = json_decode($raw, true); if (is_array($d)) { $hdr = $d; } }
    } catch (Throwable $e) { /* 忽略 */ }
    return array(
        'key_set'   => uapis_key() !== '',
        'month'     => $month,
        'spent'     => (int)setting_get('uapis.spend.' . $month, '0'),
        'headers'   => $hdr,
        'headers_at'=> (string)setting_get('uapis.last_headers_at', ''),
    );
}

/* ============================================================
 * 具体能力
 * ============================================================ */

/** 文本敏感词分析（4 积分）。返回 array(ok, hits[], total, err) */
function uapis_sensitive(string $text): array
{
    $text = trim($text);
    if ($text === '') { return array('ok' => false, 'hits' => array(), 'total' => 0, 'err' => 'empty'); }
    $r = uapis_post('/sensitive-word/analyze', array('keyword' => mb_substr($text, 0, 1000, 'UTF-8')), array(), 15);
    if (!$r['ok']) { return array('ok' => false, 'hits' => array(), 'total' => 0, 'err' => $r['err']); }
    uapis_credit_spend(4, 'sensitive');
    $d = $r['data'];
    $hits = isset($d['results']) && is_array($d['results']) ? $d['results'] : array();
    return array('ok' => true, 'hits' => $hits, 'total' => (int)($d['total'] ?? count($hits)), 'err' => '');
}

/** OCR（4 积分）。$file 为本地路径，$url 为公网图片地址，二选一。返回 array(ok, text, err) */
function uapis_ocr(string $file = '', string $url = ''): array
{
    if ($file !== '') {
        if (!is_file($file)) { return array('ok' => false, 'text' => '', 'err' => 'file_missing'); }
        $body = array('file' => new CURLFile($file), 'need_location' => 'false', 'return_markdown' => 'false');
        $r = uapis_post('/image/ocr', $body, array(), 45, true);
    } else {
        $r = uapis_post('/image/ocr', array('url' => $url, 'need_location' => 'false'), array(), 45);
    }
    if (!$r['ok']) { return array('ok' => false, 'text' => '', 'err' => $r['err']); }
    uapis_credit_spend(4, 'ocr');
    $d = $r['data'];
    $text = '';
    foreach (array('plain_text', 'text', 'markdown') as $k) {
        if (!empty($d[$k]) && is_string($d[$k])) { $text = $d[$k]; break; }
    }
    return array('ok' => true, 'text' => trim($text), 'err' => '');
}

/** 图片敏感检测（4 积分）。返回统一分数与建议 */
function uapis_nsfw(string $file = '', string $url = ''): array
{
    if ($file !== '') {
        if (!is_file($file)) { return array('ok' => false, 'score' => 0.0, 'is_nsfw' => false, 'label' => '', 'suggestion' => '', 'err' => 'file_missing'); }
        $r = uapis_post('/image/nsfw', array('file' => new CURLFile($file)), array(), 30, true);
    } else {
        $r = uapis_post('/image/nsfw', array('url' => $url), array(), 30);
    }
    if (!$r['ok']) { return array('ok' => false, 'score' => 0.0, 'is_nsfw' => false, 'label' => '', 'suggestion' => '', 'err' => $r['err']); }
    uapis_credit_spend(4, 'nsfw');
    $d = $r['data'];
    $score = isset($d['nsfw_score']) ? (float)$d['nsfw_score'] : 0.0;
    if ($score > 1) { $score = $score / 100; }   // 兼容 0–100 口径
    return array(
        'ok'         => true,
        'score'      => $score,
        'is_nsfw'    => !empty($d['is_nsfw']),
        'label'      => isset($d['label']) ? (string)$d['label'] : '',
        'suggestion' => isset($d['suggestion']) ? (string)$d['suggestion'] : '',
        'risk'       => isset($d['risk_level']) ? (string)$d['risk_level'] : '',
        'err'        => '',
    );
}

/** IP 归属地（1 或 2 积分）。region 是拼接串，这里拆成 country/province/city 三字段 */
function uapis_ipinfo(string $ip, bool $commercial = false): array
{
    $q = array('ip' => $ip);
    if ($commercial) { $q['source'] = 'commercial'; }
    $r = uapis_get('/network/ipinfo', $q, 8);
    if (!$r['ok']) { return array(); }
    uapis_credit_spend($commercial ? 2 : 1, 'ipinfo');
    $d = $r['data'];
    $region = isset($d['region']) ? trim((string)$d['region']) : '';
    $parts = preg_split('/\s+/u', $region);
    $parts = array_values(array_filter((array)$parts, function ($x) { return $x !== ''; }));
    $country = ''; $province = ''; $city = '';
    if ($parts) {
        $country = (string)array_shift($parts);
        /* 常见形态：国家 省 市 / 国家 州 城市 / 国家 城市 */
        if (count($parts) >= 2) { $province = (string)array_shift($parts); $city = implode(' ', $parts); }
        elseif (count($parts) === 1) { $city = (string)$parts[0]; }
    }
    return array(
        'country'  => $country,
        'province' => $province,
        'city'     => $city,
        'location' => $region,
        'isp'      => isset($d['isp']) ? (string)$d['isp'] : (isset($d['llc']) ? (string)$d['llc'] : ''),
    );
}

/** 天气（按积分档位）。$opts 支持 extended/forecast/hourly/minutely/indices/lang */
function uapis_weather(string $city, array $opts = array()): array
{
    $q = array('city' => $city);
    foreach (array('adcode', 'extended', 'forecast', 'hourly', 'minutely', 'indices', 'lang') as $k) {
        if (isset($opts[$k]) && $opts[$k] !== '' && $opts[$k] !== false) { $q[$k] = is_bool($opts[$k]) ? 'true' : $opts[$k]; }
    }
    $r = uapis_get('/misc/weather', $q, 12);
    if (!$r['ok']) { return array('ok' => false, 'data' => array(), 'err' => $r['err']); }
    uapis_credit_spend(!empty($q['forecast']) || !empty($q['hourly']) || !empty($q['extended']) ? 2 : 1, 'weather');
    return array('ok' => true, 'data' => $r['data'], 'err' => '');
}

/** 智能聚合搜索。$opts 支持 site/filetype/fetch_full/sort/time_range */
function uapis_search(string $query, array $opts = array()): array
{
    $body = array('query' => $query);
    foreach (array('site', 'filetype', 'fetch_full', 'sort', 'time_range') as $k) {
        if (isset($opts[$k]) && $opts[$k] !== '' && $opts[$k] !== false) { $body[$k] = $opts[$k]; }
    }
    $r = uapis_post('/search/aggregate', $body, array(), 25);
    if (!$r['ok']) { return array('ok' => false, 'data' => array(), 'err' => $r['err']); }
    uapis_credit_spend(2, 'search');
    return array('ok' => true, 'data' => $r['data'], 'err' => '');
}

/** Gravatar 地址（本站直接拼官方 cdn，省一次外呼；接口同源：uapis /avatar/gravatar） */
function uapis_gravatar_url(string $email, int $size = 80): string
{
    $e = strtolower(trim($email));
    if ($e === '' || strpos($e, '@') === false) { return ''; }
    $h = md5($e);
    $s = max(16, min(512, $size));
    return 'https://uapis.cn/api/v1/avatar/gravatar?hash=' . $h . '&s=' . $s . '&d=identicon';
}
