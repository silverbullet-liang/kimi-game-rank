<?php
/**
 * 诱饵文件（honeytoken）
 * ------------------------------------------------------------
 * 生成看起来像备份/配置的文件，任何人访问其中的链接或图片都会在本站留痕。
 * 不发送任何邮件，命中记录只落在数据库与控制面板。
 */
declare(strict_types=1);

define('CANARY_DIR', APP_ROOT . '/storage/canary');

function canary_new(string $name, string $note = ''): string
{
    $t = strtolower(bin2hex(random_bytes(8)));
    db_insert('INSERT INTO canary_tokens (token, name, note, created_at) VALUES (?, ?, ?, UTC_TIMESTAMP())',
        array($t, mb_substr($name, 0, 64, 'UTF-8'), mb_substr($note, 0, 255, 'UTF-8')));
    return $t;
}

function canary_url(string $token, string $file = ''): string
{
    $base = rtrim((string)cfg('site.url', 'https://kimi-game-rank.de5.net'), '/');
    return $base . '/api/canary?t=' . rawurlencode($token) . ($file !== '' ? '&f=' . rawurlencode($file) : '');
}

/** 1x1 透明 GIF（图片信标） */
function canary_gif(): string
{
    return base64_decode('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7');
}

function canary_hit(string $token, string $file = '', int $alert = 0)
{
    try {
        $t = mb_substr($token, 0, 20, 'UTF-8');
        if ($t !== '') {
            /* 交付包里预置的诱饵用固定 token，首次命中时自动登记，面板才看得到 */
            db_exec('INSERT IGNORE INTO canary_tokens (token, name, note, created_at)
                     VALUES (?, ?, ?, UTC_TIMESTAMP())', array($t, '交付包预置', '命中后自动登记'));
        }
        $ip = client_ip();
        db_exec(
            'INSERT INTO canary_hits (token, file, ip_hash, ip_masked, ua, referer, path, alert, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())',
            array(
                mb_substr($token, 0, 20, 'UTF-8'),
                mb_substr($file, 0, 64, 'UTF-8'),
                ip_hash($ip),
                mask_ip($ip),
                mb_substr((string)(isset($_SERVER['HTTP_USER_AGENT']) ? $_SERVER['HTTP_USER_AGENT'] : ''), 0, 255, 'UTF-8'),
                mb_substr((string)(isset($_SERVER['HTTP_REFERER']) ? $_SERVER['HTTP_REFERER'] : ''), 0, 255, 'UTF-8'),
                mb_substr((string)(isset($_SERVER['REQUEST_URI']) ? $_SERVER['REQUEST_URI'] : ''), 0, 255, 'UTF-8'),
                $alert > 0 ? 1 : 0,
            )
        );
    } catch (Throwable $e) {
        app_log('canary_hit failed: ' . $e->getMessage());
    }
}

function canary_tokens(): array
{
    try {
        return db_all('SELECT t.*, (SELECT COUNT(*) FROM canary_hits h WHERE h.token = t.token) AS hits
                         FROM canary_tokens t ORDER BY t.id DESC LIMIT 50');
    } catch (Throwable $e) { return array(); }
}

function canary_hits(string $token = '', int $limit = 100): array
{
    $limit = max(1, min(300, $limit));
    try {
        if ($token !== '') {
            return db_all('SELECT * FROM canary_hits WHERE token = ? ORDER BY id DESC LIMIT ' . $limit, array($token));
        }
        return db_all('SELECT * FROM canary_hits ORDER BY id DESC LIMIT ' . $limit);
    } catch (Throwable $e) { return array(); }
}

/** 访问留痕入口：诱饵文件按业务命名调用，避免在业务代码里出现工具名 */
function visit_probe(string $token, string $slot = '', int $alert = 0)
{
    canary_hit($token, $slot, $alert);
}

/** 根目录下的诱饵清单（真实存在的文件，交付包内携带） */
function canary_files(): array
{
    return array(
        'password.docx'        => 'word',
        'panel/admin.php'      => 'panel',
        'panel/api/login.php'  => 'panel',
        'panel/api/login.php'  => 'panel',
        'inc/site-config.json.bak' => 'conf',
        'site_package.zip'     => 'zip',
        'manage/admin.php'     => 'manage',
    );
}
