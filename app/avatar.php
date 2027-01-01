<?php
/**
 * 用户头像：GitHub 同款 5×5 identicon（三列镜像成五列）。
 *
 * 三条规则：
 *  1. 图案由「用户名 + UID（+ 注册时间 + UID8）」决定，改名字或换账号都会换头像；
 *  2. 已登录用户自动重算——头像是每次请求按当前信息生成的 SVG，不存旧文件；
 *  3. 绝不撞车：注册时把唯一 key 写进用户设置，撞了就依次加注册时间、UID8、随机串。
 *
 * 色阶（1–4）由头像主人自己在设置页调整，存在 settings.avatar_levels。
 * 别人看到的也是主人设定的阶数，而不是浏览者自己的偏好。
 */
declare(strict_types=1);

/** 色阶取值：只认 1–4，其余回落 2 */
function avatar_levels_of($row): int
{
    $v = 0;
    if (is_array($row) && !empty($row['settings'])) {
        $s = json_decode((string)$row['settings'], true);
        if (is_array($s) && isset($s['avatar_levels'])) { $v = (int)$s['avatar_levels']; }
    }
    return ($v >= 1 && $v <= 4) ? $v : 2;
}

/** 候选种子：名字必带，UID / 注册时间 / UID8 依次作为冲突时的追加料 */
function avatar_seed_parts($name, int $uid = 0, string $reg = '', string $uid8 = ''): array
{
    $parts = array('n' => norm_username((string)$name));
    if ($uid > 0) { $parts['u'] = 'u' . $uid; }
    if ($reg !== '') { $parts['t'] = 't' . $reg; }
    if ($uid8 !== '') { $parts['i'] = 'i' . $uid8; }
    return $parts;
}

/** 把一个种子集合算成稳定 key */
function avatar_hash(array $parts): string
{
    $s = implode('|', $parts);
    return hash('sha256', $s);
}

/**
 * 确定某个用户的头像 key。
 *
 * 已写入 settings.avatar_key 的直接沿用（保证同一账号长期不变）；
 * 没有的走「基础 → 加注册时间 → 加 UID8 → 加随机串」逐级检测，
 * 用一次 LIKE 查询确认全站没占用后写入。
 */
function avatar_key_ensure(array $row): string
{
    static $cache = array();
    $uid = (int)($row['id'] ?? 0);
    if ($uid > 0 && isset($cache[$uid])) { return $cache[$uid]; }

    $st = user_settings($row);
    if (!empty($st['avatar_key'])) {
        $cache[$uid] = (string)$st['avatar_key'];
        return $cache[$uid];
    }

    $base = avatar_seed_parts(
        (string)($row['username'] ?? ''),
        $uid,
        (string)($row['registered_at'] ?? ''),
        (string)($row['uid8'] ?? '')
    );
    $name = array_shift($base);
    $candidates = array(
        $name,
        $name . '|' . (isset($base['u']) ? $base['u'] : ''),
        $name . '|' . (isset($base['u']) ? $base['u'] : '') . '|' . (isset($base['t']) ? $base['t'] : ''),
        $name . '|' . (isset($base['u']) ? $base['u'] : '') . '|' . (isset($base['t']) ? $base['t'] : '') . '|' . (isset($base['i']) ? $base['i'] : ''),
    );
    $key = '';
    for ($i = 0; $i < count($candidates); $i++) {
        $cand = trim(preg_replace('/\|+/', '|', $candidates[$i]), '|');
        if ($cand === '') { continue; }
        $hashed = avatar_hash(array($cand));
        $hit = 0;
        try {
            /* 只按候选 key 精确查找：命中才算撞车，不扫全表 */
            $hit = (int)db_val('SELECT id FROM users WHERE settings LIKE ? LIMIT 1', array('%' . $hashed . '%'));
        } catch (Throwable $e) { $hit = 0; }
        if (!$hit) { $key = $hashed; break; }
    }
    if ($key === '') { $key = hash('sha256', implode('|', $base) . '|' . bin2hex(random_bytes(12))); }

    if ($uid > 0) {
        $st['avatar_key'] = $key;
        try { db_exec('UPDATE users SET settings = ? WHERE id = ?', array(json_encode($st, JSON_UNESCAPED_UNICODE), $uid)); }
        catch (Throwable $e) { /* 写不进去也不影响展示：下次仍按同一输入算出同一 key */ }
    }
    $cache[$uid] = $key;
    return $key;
}

/**
 * 只有名字、没有用户行时的头像 key。
 * 若站内有同名账号，借用它的唯一 key，避免「外部作者」和真人头像撞车；
 * 找不到就纯名字 hash（官方 AI / 游客 / 作品作者用）。
 */
/** 按名字找站内账号（每请求每名字查一次）；找不到返回 null */
function avatar_row_by_name(string $name)
{
    static $cache = array();
    if (array_key_exists($name, $cache)) { return $cache[$name]; }
    $row = null;
    try {
        $r = db_one('SELECT * FROM users WHERE username_norm = ? LIMIT 1', array(norm_username($name)));
        if (is_array($r)) { $row = $r; }
    } catch (Throwable $e) { $row = null; }
    $cache[$name] = $row;
    return $row;
}

function avatar_key_by_name(string $name): string
{
    static $cache = array();
    if (isset($cache[$name])) { return $cache[$name]; }
    $key = '';
    $row = avatar_row_by_name($name);
    if (is_array($row)) { $key = avatar_key_ensure($row); }
    if ($key === '') { $key = avatar_hash(array(norm_username($name))); }
    $cache[$name] = $key;
    return $key;
}

/** 5×5 网格：sha256 前 15 位 → 左三列，再左右镜像 */
function avatar_grid(string $key): array
{
    $bin = '';
    $hex = substr(hash('sha256', $key), 0, 16);   // 16 hex = 64 bit，够取 15 位
    for ($i = 0; $i < strlen($hex); $i++) { $bin .= str_pad(decbin(hexdec($hex[$i])), 4, '0', STR_PAD_LEFT); }
    $grid = array();
    for ($y = 0; $y < 5; $y++) {
        for ($x = 0; $x < 5; $x++) {
            $src = $x < 3 ? $x : 4 - $x;
            $grid[$y][$x] = $bin[$y * 3 + $src] === '1';
        }
    }
    return $grid;
}

/** 前景色：按用户设定的阶数取 1–4 档，色相由 key 决定 */
function avatar_colours(string $key, int $levels): array
{
    $h = hexdec(substr(hash('sha256', $key), 16, 4)) / 65535 * 360;
    $out = array();
    for ($i = 0; $i < $levels; $i++) {
        $t = $levels === 1 ? 0 : $i / ($levels - 1);
        $out[] = 'hsl(' . round(fmod($h + $t * 26, 360)) . ',' . round(56 + $t * 12) . '%,' . round(44 + $t * 16) . '%)';
    }
    return $out;
}

/** 生成 identicon SVG（viewBox 固定 5×5，size 只控制显示尺寸） */
function avatar_svg(string $key, int $size = 80, int $levels = 2): string
{
    $levels = ($levels >= 1 && $levels <= 4) ? $levels : 2;
    $size = max(16, min(512, $size));
    $grid = avatar_grid($key);
    $colours = avatar_colours($key, $levels);
    $svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' . $size . '" height="' . $size
        . '" viewBox="0 0 5 5" role="img" aria-label="用户头像"><rect width="5" height="5" fill="#f0f2f5"/>';
    for ($y = 0; $y < 5; $y++) {
        for ($x = 0; $x < 5; $x++) {
            if (!$grid[$y][$x]) { continue; }
            $ci = $levels === 1 ? 0 : (($x + $y) % $levels);
            $svg .= '<rect x="' . $x . '" y="' . $y . '" width="1" height="1" fill="' . $colours[$ci] . '"/>';
        }
    }
    return $svg . '</svg>';
}

/** 用户行 → data URI */
function avatar_uri(array $row, int $size = 80): string
{
    static $cache = array();
    static $full = array();

    /* 评论 / 世界对话的列表只 JOIN 了用户名，没带 settings 与注册时间。
       这里按 uid 补全一次（每请求每用户一次），否则同一个人在不同页面
       会算出不同的头像 key 与色阶——头像必须全站一致。 */
    /* 明确认 uid：聊天列表的行主键是「消息 id」，拿它当用户 id 会查出别人 */
    $uid = (int)($row['uid'] ?? $row['user_id'] ?? $row['id'] ?? 0);
    if ($uid > 0 && (!array_key_exists('settings', $row) || !isset($row['registered_at']) || !isset($row['uid8']) || !array_key_exists('avatar_img', $row))) {
        if (!isset($full[$uid])) {
            try {
                $f = db_one('SELECT id, username, registered_at, uid8, settings, avatar_img, is_deleted FROM users WHERE id = ?', array($uid));
            } catch (Throwable $e) {
                try { $f = db_one('SELECT id, username, registered_at, uid8, settings FROM users WHERE id = ?', array($uid)); } catch (Throwable $e2) { $f = null; }
            }
            $full[$uid] = is_array($f) ? $f : $row;
        }
        $row = $full[$uid];
    }

    /* 已注销账号：统一展示中性几何头像，不再展示其自定义上传图 */
    if (!empty($row['is_deleted'])) {
        $dkey = avatar_hash(array('closed-account|' . (string)($row['username'] ?? '')));
        return 'data:image/svg+xml;base64,' . base64_encode(avatar_svg($dkey, $size, 1));
    }

    /* 自定义上传头像：走公开图片端点输出，文件名为随机串，更换即换 URL */
    if (!empty($row['avatar_img']) && function_exists('avatar_custom_url')) {
        return avatar_custom_url($uid, (string)$row['avatar_img']);
    }

    $key = avatar_key_ensure($row);
    $lv = avatar_levels_of($row);
    $ck = $key . '|' . $size . '|' . $lv;
    if (isset($cache[$ck])) { return $cache[$ck]; }
    $uri = 'data:image/svg+xml;base64,' . base64_encode(avatar_svg($key, $size, $lv));
    $cache[$ck] = $uri;
    return $uri;
}

/** 只有名字 → data URI（兼容旧调用点） */
function avatar_uri_by_name(string $name, int $size = 80): string
{
    static $cache = array();
    $key = avatar_key_by_name($name);
    /* 有站内同名账号时用主人自己的色阶——否则作品列表、视频、评论里的
       头像会是 2 阶，主页是 4 阶，看上去像两个人。 */
    $row = avatar_row_by_name($name);
    $lv = is_array($row) ? avatar_levels_of($row) : 2;
    $ck = $key . '|' . $size . '|' . $lv;
    if (isset($cache[$ck])) { return $cache[$ck]; }
    $uri = 'data:image/svg+xml;base64,' . base64_encode(avatar_svg($key, $size, $lv));
    $cache[$ck] = $uri;
    return $uri;
}

/* ============================================================
 * 自定义上传头像：存 storage/avatars/，经 api/avatar.php 公开读取
 * ============================================================ */
function avatar_storage_dir(): string
{
    $dir = APP_ROOT . '/storage/avatars';
    if (!is_dir($dir)) { @mkdir($dir, 0755, true); }
    $idx = $dir . '/index.html';
    if (!is_file($idx)) { @file_put_contents($idx, ''); }
    return $dir;
}

/** 严格文件名校验并返回绝对路径；不合法一律返回空串（防目录穿越） */
function avatar_file_path(string $file): string
{
    if (!preg_match('/^u[1-9][0-9]*_[a-f0-9]{12}\.jpg$/', $file)) { return ''; }
    return avatar_storage_dir() . '/' . $file;
}

function avatar_delete_file(string $file)
{
    $p = avatar_file_path($file);
    if ($p !== '' && is_file($p)) { @unlink($p); }
}

function avatar_custom_url(int $uid, string $file): string
{
    return 'api/avatar.php?u=' . $uid . '&v=' . substr(hash('sha256', $file), 0, 10);
}

/**
 * 保存用户上传的头像：接受 data URL base64，服务端二次解码、验证真实图片格式、
 * 居中裁正方形缩至 256×256 并重编码为 JPEG（彻底剥离 EXIF 与任何嵌入内容）。
 */
function avatar_upload_save(int $uid, string $dataUrl, string $oldFile): array
{
    $pos = strpos($dataUrl, 'base64,');
    if ($pos !== false) { $dataUrl = substr($dataUrl, $pos + 7); }
    $dataUrl = preg_replace('/\s+/', '', $dataUrl);
    if ($dataUrl === '' || strlen($dataUrl) > 3 * 1024 * 1024) { fail(400, '图片数据为空或过大，请选择不超过 2MB 的图片'); }
    $raw = base64_decode($dataUrl, true);
    if ($raw === false || strlen($raw) < 32 || strlen($raw) > 2 * 1024 * 1024) { fail(400, '图片数据无法识别，请换一张图片'); }
    $info = @getimagesizefromstring($raw);
    if (!is_array($info) || empty($info['mime']) || !in_array($info['mime'], array('image/jpeg', 'image/png', 'image/webp'), true)) {
        fail(400, '仅支持 JPG、PNG 或 WebP 格式的图片');
    }
    $src = @imagecreatefromstring($raw);
    if ($src === false) { fail(400, '图片读取失败，请换一张图片试试'); }
    $w = imagesx($src);
    $h = imagesy($src);
    /* 与主图片上传共用同一解压炸弹口径（40M 像素上限），避免两个入口防护不等强 */
    if ($w < 16 || $h < 16 || !function_exists('upload_guard_dims_ok') || !upload_guard_dims_ok($info)) {
        imagedestroy($src);
        fail(400, '图片尺寸过大或过小，请换一张图片');
    }
    $side = min($w, $h);
    $dst = imagecreatetruecolor(256, 256);
    $white = imagecolorallocate($dst, 255, 255, 255);
    imagefill($dst, 0, 0, $white);
    imagecopyresampled($dst, $src, 0, 0, (int)(($w - $side) / 2), (int)(($h - $side) / 2), 256, 256, $side, $side);

    $name = 'u' . $uid . '_' . bin2hex(random_bytes(6)) . '.jpg';
    $path = avatar_file_path($name);
    $okWrite = $dst !== false && imagejpeg($dst, $path, 87);
    imagedestroy($src);
    if ($dst !== false) { imagedestroy($dst); }
    if (!$okWrite || !is_file($path)) { fail(500, '头像保存失败，请稍后再试'); }

    db_exec('UPDATE users SET avatar_img = ? WHERE id = ?', array($name, $uid));
    if ($oldFile !== '') { avatar_delete_file($oldFile); }
    return array('avatar' => avatar_custom_url($uid, $name));
}
