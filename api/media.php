<?php
/**
 * API：图片上传与读取
 * ------------------------------------------------------------
 * POST（登录用户）：multipart/form-data，字段 file → 返回 {id, url}
 * GET  ?id=YYYYMMDD/hash.ext → 输出图片
 * 安全：真实图片校验 + 大小/类型白名单 + 严格 id 格式（防路径穿越）
 */
declare(strict_types=1);

require_once dirname(__DIR__) . '/app/bootstrap.php';

define('MEDIA_MAX_BYTES', 2 * 1024 * 1024);   // 2MB
define('MEDIA_EXTS', array('jpg', 'jpeg', 'png', 'gif', 'webp'));

$method = isset($_SERVER['REQUEST_METHOD']) ? $_SERVER['REQUEST_METHOD'] : 'GET';

/* ============================================================
 * 上传
 * ============================================================ */
if ($method === 'POST') {
    require_member();        // 登录用户或管理员
    csrf_verify();

    if (!isset($_FILES['file']) || !is_array($_FILES['file'])) { fail(400, '未接收到文件'); }
    $f = $_FILES['file'];
    if (isset($f['error']) && (int)$f['error'] !== UPLOAD_ERR_OK) { fail(400, '上传失败（错误码 ' . (int)$f['error'] . '）'); }
    if ((int)$f['size'] <= 0) { fail(400, '文件为空'); }
    if ((int)$f['size'] > MEDIA_MAX_BYTES) { fail(413, '图片不能超过 2MB'); }

    $tmp = (string)$f['tmp_name'];
    if (!is_uploaded_file($tmp)) { fail(400, '非法上传'); }

    $info = @getimagesize($tmp);
    if ($info === false || empty($info['mime'])) { fail(415, '不是有效的图片'); }
    $mimeToExt = array(
        'image/jpeg' => 'jpg', 'image/png' => 'png', 'image/gif' => 'gif', 'image/webp' => 'webp',
    );
    $mime = strtolower((string)$info['mime']);
    if (!isset($mimeToExt[$mime])) { fail(415, '仅支持 JPG / PNG / GIF / WebP'); }
    $ext = $mimeToExt[$mime];

    /* 原始文件名仅作展示：先净化（去路径与控制字符、限制扩展名），绝不原样落盘或回显 */
    $origin = safe_filename((string)(isset($f['name']) ? $f['name'] : ''), MEDIA_EXTS);

    /* 解压炸弹：字节很小、解码后几百 MB —— 先卡尺寸再落盘 */
    if (!upload_guard_dims_ok($info)) {
        fail(413, '图片尺寸过大（单边不能超过 ' . UPLOAD_MAX_SIDE . ' 像素）');
    }

    /* 先净化、再扫描：GD 重编码剥掉 EXIF / XMP / 尾部附加数据。
       顺序很重要 —— 反过来的话，手机厂商写在元数据里的 XML 会被当成脚本标记，
       正常相机照片与截屏会被误判成图片马（小米 HyperOS 实机复现）。
       GIF 不重编码（保动画帧），仍走原始字节扫描。 */
    if ($ext !== 'gif' && upload_guard_reencode($tmp, $ext)) {
        $re = @getimagesize($tmp);
        if ($re === false || empty($re['mime'])) { fail(415, '不是有效的图片'); }
        $info = $re;
    }

    /* 图片马：GIF89a + `<?php` 这类多语言文件，getimagesize 是能通过的。
       扫描只看图像数据与尾部署加，元数据段已经剥掉。 */
    $scan = upload_guard_scan_detail($tmp);
    if ($scan['mark'] !== '') {
        app_log('upload rejected: marker "' . $scan['mark'] . '" @' . $scan['offset']
            . ' in ' . $scan['where'] . ' of ' . $origin);
        fail(415, '这张图片里带了额外的数据，我们没法确认它是纯图片；可以用系统相册「另存为」一次再上传，或换一张');
    }

    cooldown_guard('upload');

    $day = gmdate('Ymd');
    $dir = APP_ROOT . '/storage/uploads/' . $day;
    if (!is_dir($dir) && !@mkdir($dir, 0775, true)) { fail(500, '存储目录不可写'); }

    $name = bin2hex(random_bytes(8)) . '.' . $ext;
    if (!@move_uploaded_file($tmp, $dir . '/' . $name)) { fail(500, '保存失败'); }

    /* 落盘后再扫一次：tmp 与目标可能被主机改写过；此时内容已是净化后的字节。 */
    $postPath = $dir . '/' . $name;
    $scan2 = upload_guard_scan_detail($postPath);
    if ($scan2['mark'] !== '') {
        @unlink($postPath);
        app_log('upload rejected after save: marker "' . $scan2['mark'] . '" @' . $scan2['offset']
            . ' in ' . $scan2['where']);
        fail(415, '这张图片里带了额外的数据，我们没法确认它是纯图片；可以用系统相册「另存为」一次再上传，或换一张');
    }

    /* 图片审核：先感知（OVHcloud 视觉 OCR + 违规标签）、再判断（Jev），
       任一环不可用自动切智谱视觉作备选。审核不通过就删掉文件再拒绝，
       不留半成品在磁盘上。

       同一张图被重复上传是常态（表情包、转发、失败重试），按**文件内容哈希**
       复用结论：既省下第三方配额（额度本就紧张时这比什么都实在），也省掉用户
       的等待。只缓存**有明确结论**的那次 —— 全部通道不可用时的「降级放行」
       绝不写缓存，否则那张图往后就再也不会被审了。 */
    $sha   = @hash_file('sha256', $dir . '/' . $name);
    $ckey  = $sha !== false ? 'audit_img_' . $sha : '';
    $hit   = $ckey !== '' ? cache_get($ckey, 86400) : null;   // 与 storage_gc 的 1 天窗口一致

    if (is_array($hit) && isset($hit['ok'])) {
        $verdict = array('ok' => !empty($hit['ok']), 'via' => 'cache', 'reason' => (string)($hit['reason'] ?? ''));
    } else {
        try {
            $verdict = image_audit_check($dir . '/' . $name);
        } catch (Throwable $e) {
            app_log('image_audit error: ' . $e->getMessage());
            $verdict = array('ok' => true, 'via' => 'error', 'reason' => '');
        }
        if ($ckey !== '' && !in_array((string)$verdict['via'], array('degraded', 'none', 'error'), true)) {
            cache_set($ckey, array('ok' => !empty($verdict['ok']), 'reason' => (string)$verdict['reason']), 86400);
        }
    }
    if (empty($verdict['ok'])) {
        @unlink($dir . '/' . $name);
        fail(422, (string)$verdict['reason'] !== '' ? (string)$verdict['reason'] : '图片未通过审核，请更换后重试');
    }

    $idv = $day . '/' . $name;
    ok(array(
        'id'   => $idv,
        'name' => $origin,
        'url'  => 'api/media.php?id=' . rawurlencode($idv),
    ), '上传成功');
}

/* ============================================================
 * 读取
 * ============================================================ */
$idv = isset($_GET['id']) ? (string)$_GET['id'] : '';
if (!preg_match('#^(\d{8})/([a-f0-9]{16})\.(jpg|jpeg|png|gif|webp)$#', $idv, $m)) {
    http_response_code(400); exit('bad id');
}
$path = APP_ROOT . '/storage/uploads/' . $m[1] . '/' . $m[2] . '.' . $m[3];
if (!is_file($path)) {
    /* 图片已被清理（撤回 / 沉底 / 整条删除）：返回一张占位图而不是裂图，
       历史消息仍然可读。占位图是常量 SVG，不落盘、不占空间。 */
    header('Content-Type: image/svg+xml; charset=utf-8');
    header('Cache-Control: public, max-age=86400');
    header('X-Content-Type-Options: nosniff');
    exit('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="140" viewBox="0 0 320 140">'
       . '<rect width="320" height="140" rx="12" fill="#f1f2f4"/>'
       . '<path d="M30 98l26-30 20 22 18-16 26 24z" fill="#c9ccd2"/>'
       . '<circle cx="240" cy="46" r="13" fill="#c9ccd2"/>'
       . '<text x="160" y="126" font-size="13" fill="#9aa0a6" text-anchor="middle" font-family="sans-serif">图片已清理</text>'
       . '</svg>');
}

$types = array('jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'gif' => 'image/gif', 'webp' => 'image/webp');
header('Content-Type: ' . $types[$m[3]]);
header('Cache-Control: public, max-age=604800');
header('X-Content-Type-Options: nosniff');
header('Content-Length: ' . (string)filesize($path));
readfile($path);
exit;
