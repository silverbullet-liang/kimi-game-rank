<?php
/**
 * 上传守卫自检：重点验证「元数据里的 XML 不算图片马」与「真马仍被拒」。
 * 用法：php tools/verify_upload_guard.php
 */
declare(strict_types=1);

require __DIR__ . '/../app/upload_guard.php';

$pass = 0;
$fail = 0;

function ck(string $label, bool $ok, string $detail = '')
{
    global $pass, $fail;
    if ($ok) { $pass++; echo "  ok   $label\n"; }
    else { $fail++; echo "  FAIL $label" . ($detail !== '' ? "  ($detail)" : '') . "\n"; }
}

function tmpwrite(string $bytes): string
{
    $p = sys_get_temp_dir() . '/ug_' . bin2hex(random_bytes(4)) . '.bin';
    file_put_contents($p, $bytes);
    return $p;
}

/** 造一个带 APP1 元数据段的 JPEG；$sos 与 $tail 用于模拟图像数据与尾部 */
function jpeg_with(string $meta, string $sos = "\x11\x22\x33", string $tail = ''): string
{
    $seg = "\xFF\xE1" . pack('n', strlen($meta) + 2) . $meta;
    $start = "\xFF\xD8" . $seg . "\xFF\xDA" . pack('n', 8) . "\x01\x01\x00\x00\x3F\x00";
    return $start . $sos . "\xFF\xD9" . $tail;
}

echo "1. 小米式元数据（XMP 里写 XML）不应被判成图片马\n";
$mi = jpeg_with("<x:xmpmeta><rdf:Description><dc:creator><svg xmlns='...'></svg></dc:creator><%asp%></rdf:Description></x:xmpmeta>");
$p = tmpwrite($mi);
ck('APP1 里的 <svg 与 <% 被忽略', upload_guard_scan($p) === '', upload_guard_scan($p));
@unlink($p);

echo "\n2. 真图片马仍要拒绝\n";
$p = tmpwrite(jpeg_with('<x:xmpmeta>ok</x:xmpmeta>', "\x11\x22<?php system(\$_GET['x']); ?>"));
ck('图像数据段里的 <?php 被拒', upload_guard_scan($p) === '<?php', upload_guard_scan($p));
@unlink($p);

$p = tmpwrite(jpeg_with('', "\x11\x22\x33", "<?php echo 1;"));
$d = upload_guard_scan_detail($p);
ck('尾部署加的 <?php 被拒且标为 tail', $d['mark'] === '<?php' && $d['where'] === 'tail', $d['mark'] . '/' . $d['where']);
@unlink($p);

$p = tmpwrite(jpeg_with('', "\x11<script>alert(1)</script>"));
ck('图像数据里的 <script> 被拒', upload_guard_scan($p) === '<script');
@unlink($p);

echo "\n3. PNG 元数据块与图像数据要分开看\n";
function png_chunk(string $type, string $data): string
{
    return pack('N', strlen($data)) . $type . $data . pack('N', crc32($type . $data));
}
$ihdr = png_chunk('IHDR', pack('NNCCCCC', 1, 1, 8, 2, 0, 0, 0));
$text = png_chunk('tEXt', "Comment\x00<script>alert(1)</script>");
$idat = png_chunk('IDAT', "\x78\x9c\x01\x00\x00\xff\xff\x00\x00\x00\x01");
$png  = "\x89PNG\r\n\x1a\n" . $ihdr . $text . $idat . png_chunk('IEND', '');
$p = tmpwrite($png);
ck('tEXt 里的 <script 被忽略', upload_guard_scan($p) === '', upload_guard_scan($p));
@unlink($p);

$png2 = "\x89PNG\r\n\x1a\n" . $ihdr . png_chunk('IDAT', '<?php') . png_chunk('IEND', '');
$p = tmpwrite($png2);
ck('IDAT 里的 <?php 被拒', upload_guard_scan($p) === '<?php');
@unlink($p);

echo "\n4. 标记表本身\n";
$marks = upload_guard_marks();
ck('不再含 <svg', !in_array('<svg', $marks, true));
ck('不再含 <%', !in_array('<%', $marks, true));
ck('仍含 <?php / <script', in_array('<?php', $marks, true) && in_array('<script', $marks, true));

echo "\n5. 尺寸与不可读\n";
ck('尺寸越界被拒', !upload_guard_dims_ok(array(20000, 10)));
ck('像素越界被拒', !upload_guard_dims_ok(array(9000, 9000)));
ck('正常尺寸通过', upload_guard_dims_ok(array(1920, 1080)));
ck('不存在文件返回 missing', upload_guard_scan('/nonexistent/x.jpg') === 'missing');

echo "\n----------------------------------------\n";
echo "通过 $pass / 失败 $fail\n";
exit($fail === 0 ? 0 : 1);
