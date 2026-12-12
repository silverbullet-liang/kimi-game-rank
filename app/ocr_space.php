<?php
/**
 * OCR.Space 文字识别（免费额度，优先于收费的 UAPI OCR）
 * ------------------------------------------------------------
 * POST https://api.ocr.space/parse/image（multipart）
 * 成功看 ParsedResults[].ParsedText；IsErroredOnProcessing 为真即失败。
 * 未配置 Key 时用官方 demo key（限速，仅测试）；可在 config/api_keys.php 换成个人 Key。
 * 注意：图片没有文字时也返回 ok=true、text=''，调用方应视为「识别完成」，
 *       不要再往下试收费通道，否则每张无字图都会白花一次额度。
 */
declare(strict_types=1);

function ocr_space_conf(): array
{
    static $c = null;
    if ($c !== null) { return $c; }
    $c = array('key' => 'helloworld', 'language' => 'chs', 'engine' => 2);
    $f = APP_ROOT . '/config/api_keys.php';
    if (is_file($f)) {
        $all = @include $f;
        if (is_array($all) && isset($all['ocr_space']) && is_array($all['ocr_space'])) {
            $c = array_merge($c, $all['ocr_space']);
        }
    }
    return $c;
}

/** 识别一张本地图片。返回 array(ok, text, err)；ok=true 且 text='' 表示图里没有文字。 */
function ocr_space_ocr(string $path, int $timeout = 25): array
{
    if (!is_file($path) || !function_exists('curl_init')) {
        return array('ok' => false, 'text' => '', 'err' => 'unavailable');
    }
    $c = ocr_space_conf();
    $ch = curl_init('https://api.ocr.space/parse/image');
    curl_setopt_array($ch, array(
        CURLOPT_POST           => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT        => $timeout,
        CURLOPT_CONNECTTIMEOUT => 6,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_POSTFIELDS     => array(
            'file'               => new CURLFile($path),
            'apikey'             => (string)$c['key'],
            'language'           => (string)$c['language'],
            'OCREngine'          => (string)$c['engine'],
            'isOverlayRequired'  => 'false',
        ),
    ));
    $raw = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($raw === false || $code !== 200) {
        return array('ok' => false, 'text' => '', 'err' => 'http_' . $code);
    }
    $j = json_decode((string)$raw, true);
    if (!is_array($j) || !empty($j['IsErroredOnProcessing'])) {
        return array('ok' => false, 'text' => '', 'err' => 'api_error');
    }
    $text = '';
    if (isset($j['ParsedResults']) && is_array($j['ParsedResults'])) {
        foreach ($j['ParsedResults'] as $r) {
            if (isset($r['ParsedText'])) { $text .= (string)$r['ParsedText'] . "\n"; }
        }
    }
    return array('ok' => true, 'text' => trim($text), 'err' => '');
}
