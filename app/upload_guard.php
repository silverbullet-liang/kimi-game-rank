<?php
/**
 * 上传内容守卫（v3.80.0）
 * ------------------------------------------------------------
 * 图片上传的四个风险点，逐一堵住：
 *   1) 解压炸弹（像素极大、字节很小）—— 限制单边与总像素；
 *   2) 图片马（GIF89a + `<?php` 之类多语言文件）—— 区段感知扫描脚本标记；
 *   3) 元数据夹带（EXIF / XMP / 尾部附加数据）—— GD 重编码彻底剥离；
 *   4) 落盘后可执行 —— 由 storage/uploads/.htaccess 关闭引擎并拒绝直接访问。
 *
 * 关键取舍（v3.80.0 修）：扫描只针对「图像数据 + 尾部署加」，
 * 元数据段（JPEG APPn/COM、PNG tEXt/iTXt/eXIf、WebP EXIF/XMP）先剥掉再查。
 * 手机相机与截屏在元数据里写 XML、厂商字段是常态，逐字节全量搜标记会把
 * 正常照片判成图片马（小米 HyperOS 实机复现）。
 * 本文件只放纯函数，便于离线自检。
 */
declare(strict_types=1);

if (!defined('UPLOAD_MAX_SIDE'))   { define('UPLOAD_MAX_SIDE', 12000); }
if (!defined('UPLOAD_MAX_PIXELS')) { define('UPLOAD_MAX_PIXELS', 40000000); }   // 4000 万像素

/** 尺寸是否在安全范围（防解压炸弹：字节数小但解码后占几百 MB） */
function upload_guard_dims_ok(array $info, int $maxSide = UPLOAD_MAX_SIDE, int $maxPixels = UPLOAD_MAX_PIXELS): bool
{
    $w = isset($info[0]) ? (int)$info[0] : 0;
    $h = isset($info[1]) ? (int)$info[1] : 0;
    if ($w <= 0 || $h <= 0) { return false; }
    if ($w > $maxSide || $h > $maxSide) { return false; }
    return ($w * $h) <= $maxPixels;
}

/** 脚本标记：只留真正能在本站执行的形态。
 *  `<svg` 是合法图片格式（矢量水印也常用），`<%` 是 ASP/JSP 标记、对 PHP 站点无威胁，
 *  两者移除——保留它们只会误伤正常图片。 */
function upload_guard_marks(): array
{
    return array('<?php', '<?=', '<script', '#!/', 'eval(', 'base64_decode(');
}

/** 按魔数判断图片类型 */
function upload_guard_kind(string $raw): string
{
    if (strncmp($raw, "\xFF\xD8\xFF", 3) === 0) { return 'jpeg'; }
    if (strncmp($raw, "\x89PNG\r\n\x1a\n", 8) === 0) { return 'png'; }
    if (strncmp($raw, 'GIF8', 4) === 0) { return 'gif'; }
    if (strncmp($raw, 'RIFF', 4) === 0 && substr($raw, 8, 4) === 'WEBP') { return 'webp'; }
    return '';
}

/**
 * 剥掉元数据段，返回 array('payload' => 图像数据, 'tail' => 尾部署加数据)：
 *   - JPEG：丢弃 APP0–APP15（EXIF/XMP/ICC/厂商私有）与 COM；
 *   - PNG ：丢弃 tEXt / zTXt / iTXt / eXIf / tIME / iCCP / gAMA / pHYs / sRGB；
 *   - WebP：丢弃 EXIF / XMP 块；
 *   - GIF ：不剥（扩展块与图像数据交错，剥了容易改坏），只做尾部检查。
 */
function upload_guard_payload(string $raw): array
{
    $kind = upload_guard_kind($raw);
    $len  = strlen($raw);
    $out  = '';
    $tail = '';

    if ($kind === 'jpeg') {
        $i = 2;                               /* 跳过 SOI */
        $out = substr($raw, 0, 2);
        while ($i + 4 <= $len) {
            if ($raw[$i] !== "\xFF") { break; }
            $m = ord($raw[$i + 1]);
            if ($m === 0xDA) {                /* SOS：之后是熵编码图像数据，直到 EOI */
                $end = strpos($raw, "\xFF\xD9", $i);
                if ($end === false) { $out .= substr($raw, $i); $i = $len; break; }
                $out .= substr($raw, $i, $end + 2 - $i);
                $tail = substr($raw, $end + 2);
                $i = $len;
                break;
            }
            $segLen = unpack('n', substr($raw, $i + 2, 2));
            $segLen = (int)$segLen[1];
            if ($segLen < 2 || $i + 2 + $segLen > $len) { break; }
            $isMeta = ($m >= 0xE0 && $m <= 0xEF) || $m === 0xFE;   /* APPn / COM */
            if (!$isMeta) { $out .= substr($raw, $i, 2 + $segLen); }
            $i += 2 + $segLen;
        }
        return array('payload' => $out, 'tail' => $tail);
    }

    if ($kind === 'png') {
        $out = substr($raw, 0, 8);
        $i = 8;
        while ($i + 12 <= $len) {
            $l    = unpack('N', substr($raw, $i, 4));
            $l    = (int)$l[1];
            $type = substr($raw, $i + 4, 4);
            $total = 12 + $l;
            if ($total <= 12 || $i + $total > $len) { break; }
            $meta = in_array($type, array('tEXt', 'zTXt', 'iTXt', 'eXIf', 'tIME', 'iCCP', 'gAMA', 'pHYs', 'sRGB'), true);
            if (!$meta) { $out .= substr($raw, $i, $total); }
            $i += $total;
            if ($type === 'IEND') { $tail = substr($raw, $i); break; }
        }
        return array('payload' => $out, 'tail' => $tail);
    }

    if ($kind === 'webp') {
        $out = substr($raw, 0, 12);
        $i = 12;
        while ($i + 8 <= $len) {
            $type = substr($raw, $i, 4);
            $l = unpack('V', substr($raw, $i + 4, 4));
            $l = (int)$l[1];
            $total = 8 + $l + ($l % 2);
            if ($l < 0 || $i + $total > $len) { break; }
            if ($type !== 'EXIF' && $type !== 'XMP ') { $out .= substr($raw, $i, $total); }
            $i += $total;
        }
        $tail = substr($raw, $i);
        return array('payload' => $out, 'tail' => $tail);
    }

    return array('payload' => $raw, 'tail' => '');
}

/**
 * 扫描并返回命中的标记；空串表示干净。
 * 返回 'missing' / 'size' / 'unreadable' 表示无法检查（调用方按需处理）。
 */
function upload_guard_scan(string $path): string
{
    $d = upload_guard_scan_detail($path);
    return (string)$d['mark'];
}

/** 扫描详情：mark / offset / where（payload 或 tail），便于日志一眼分辨误报与真马 */
function upload_guard_scan_detail(string $path): array
{
    $miss = array('mark' => '', 'offset' => -1, 'where' => '');
    if (!is_file($path)) { return array('mark' => 'missing', 'offset' => -1, 'where' => ''); }
    $size = (int)@filesize($path);
    if ($size <= 0 || $size > 8 * 1024 * 1024) { return array('mark' => 'size', 'offset' => -1, 'where' => ''); }
    $raw = (string)@file_get_contents($path);
    if ($raw === '') { return array('mark' => 'unreadable', 'offset' => -1, 'where' => ''); }

    $parts = upload_guard_payload($raw);
    $marks = upload_guard_marks();
    foreach (array('payload', 'tail') as $where) {
        $blob = strtolower((string)$parts[$where]);
        if ($blob === '') { continue; }
        foreach ($marks as $m) {
            $p = strpos($blob, $m);
            if ($p !== false) {
                return array('mark' => $m, 'offset' => $p, 'where' => $where);
            }
        }
    }
    return $miss;
}

/**
 * 用 GD 重编码，彻底剥离 EXIF / XMP / 尾部附加数据，并统一输出格式。
 * GIF 不重编码（会丢动画帧），由 upload_guard_scan + 目录禁执行兜底。
 * GD 不可用时返回 false，由调用方决定是否拒绝（当前策略：放行但已扫描过内容）。
 */
function upload_guard_reencode(string $path, string $ext): bool
{
    if ($ext === 'gif') { return false; }                        // 保动画，靠扫描与目录禁执行兜底
    if (!function_exists('imagecreatefromstring') || !function_exists('imagepng')) { return false; }

    $raw = @file_get_contents($path);
    if ($raw === false || $raw === '') { return false; }
    $img = @imagecreatefromstring($raw);
    if ($img === false) { return false; }

    /* 透明的 PNG / WebP 需要保留 alpha 通道 */
    if ($ext === 'png' || $ext === 'webp') {
        @imagealphablending($img, false);
        @imagesavealpha($img, true);
    }

    $tmp = $path . '.re';
    $ok  = false;
    if ($ext === 'jpg' || $ext === 'jpeg') {
        $ok = @imagejpeg($img, $tmp, 92);
    } elseif ($ext === 'png') {
        $ok = @imagepng($img, $tmp, 6);
    } elseif ($ext === 'webp' && function_exists('imagewebp')) {
        $ok = @imagewebp($img, $tmp, 92);
    }
    @imagedestroy($img);

    if (!$ok || !is_file($tmp) || (int)@filesize($tmp) <= 0) {
        @unlink($tmp);
        return false;
    }
    if ((int)@filesize($tmp) > 4 * 1024 * 1024) {                 // 重编码后不应膨胀
        @unlink($tmp);
        return false;
    }
    $moved = @rename($tmp, $path);
    if (!$moved) {
        @unlink($tmp);
        return false;
    }
    return true;
}
