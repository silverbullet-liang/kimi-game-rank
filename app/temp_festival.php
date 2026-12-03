<?php
/**
 * 临时节日主题（管理员专用）
 * ------------------------------------------------------------
 * 管理员在「主题目录」直接上传一份 theme/1 JSON，起名、指定一天。
 * 到那天自动生效，次日自动撤下；不占投稿额度、不走审核，副管理员不可用。
 *
 * 存储用独立表而不是 themes/*.theme.json：
 *   · 不污染内置节日目录（59 套的静态自检与文档口径保持不变）；
 *   · 不写主机文件系统（免费主机对运行期写文件不友好）；
 *   · 首屏仍走 theme_load() → theme_first_paint() 的同一次内联渲染，无额外请求。
 */
declare(strict_types=1);

/** 单份上限与普通投稿一致；临时主题额外限制数量，避免管理员误操作堆满库 */
if (!defined('TF_MAX_BYTES')) { define('TF_MAX_BYTES', 1048576); }
if (!defined('TF_MAX_ROWS')) { define('TF_MAX_ROWS', 60); }
if (!defined('TF_MAX_AHEAD')) { define('TF_MAX_AHEAD', 60); }

function tf_table_ok(): bool
{
    return function_exists('table_exists') && table_exists('temp_festivals');
}

/** 北京时间今天（YYYY-MM-DD） */
function tf_today(): string
{
    return gmdate('Y-m-d', time() + 8 * 3600);
}

/** 某天生效的临时主题；同一请求内缓存，避免首屏重复查库 */
function tf_cache_flush()
{
    $GLOBALS['TF_CACHE'] = array();
}

function tf_rows_on(string $date): array
{
    if (!isset($GLOBALS['TF_CACHE']) || !is_array($GLOBALS['TF_CACHE'])) { $GLOBALS['TF_CACHE'] = array(); }
    $cache =& $GLOBALS['TF_CACHE'];
    if (isset($cache[$date])) { return $cache[$date]; }
    if (!tf_table_ok()) { $cache[$date] = array(); return $cache[$date]; }
    try {
        $rows = db_all('SELECT id, fkey, name, active_date, body, dark, created_by, created_at
                        FROM `temp_festivals` WHERE active_date = ? ORDER BY id DESC', array($date));
    } catch (Throwable $e) { $rows = array(); }
    $out = array();
    foreach ((array)$rows as $r) {
        $out[] = array(
            'id'   => (int)$r['id'],
            'key'  => (string)$r['fkey'],
            'name' => (string)$r['name'],
            'body' => (string)$r['body'],
            'dark' => (int)$r['dark'] === 1,
        );
    }
    return $cache[$date] = $out;
}

/** 供 festival_keys_for_date 合并：临时主题排在静态节日之前，当天由它接管 */
function tf_keys_on(int $y, int $m, int $d): array
{
    $date = sprintf('%04d-%02d-%02d', $y, $m, $d);
    $out = array();
    foreach (tf_rows_on($date) as $r) { $out[] = $r['key']; }
    return $out;
}

/** 主题加载：tmp_ 前缀从库里取，其余仍走 themes/*.theme.json */
function tf_load(string $key)
{
    if (strpos($key, 'tmp_') !== 0 || !tf_table_ok()) { return null; }
    try {
        $row = db_one('SELECT body FROM `temp_festivals` WHERE fkey = ? LIMIT 1', array($key));
    } catch (Throwable $e) { return null; }
    if ($row === null) { return null; }
    $d = json_decode((string)$row['body'], true);
    return is_array($d) ? $d : null;
}

/**
 * 上传：仅管理员。名称与日期由站长给，JSON 仍走统一的 theme/1 校验。
 */
function tf_add(array $ident, string $name, string $date, string $raw): array
{
    if ((string)($ident['role'] ?? '') !== 'admin') { fail(403, '只有管理员可以添加临时主题'); }
    if (!tf_table_ok()) { fail(503, '临时主题暂不可用（需要先完成数据库升级）'); }

    $name = function_exists('nfc_normalize') ? strip_invisible(nfc_normalize($name)) : trim($name);
    $len = mb_strlen($name, 'UTF-8');
    if ($len < 2 || $len > 32) { fail(400, '主题名称需为 2-32 个字符'); }
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) { fail(400, '日期格式为 YYYY-MM-DD'); }
    $y = (int)substr($date, 0, 4); $m = (int)substr($date, 5, 2); $d = (int)substr($date, 8, 2);
    if (!checkdate($m, $d, $y)) { fail(400, '这个日期不存在'); }

    $today = tf_today();
    if ($date < $today) { fail(400, '不能添加已经过去的主题'); }
    if ($date > gmdate('Y-m-d', time() + 8 * 3600 + TF_MAX_AHEAD * 86400)) {
        fail(400, '最多提前 ' . TF_MAX_AHEAD . ' 天添加');
    }
    try {
        $n = (int)db_val('SELECT COUNT(*) FROM `temp_festivals`');
    } catch (Throwable $e) { $n = 0; }
    if ($n >= TF_MAX_ROWS) { fail(409, '临时主题已满 ' . TF_MAX_ROWS . ' 份，先删掉旧的'); }

    if (strlen($raw) > TF_MAX_BYTES) { fail(400, '主题文件不能超过 1 MB'); }
    list($ok, $errs, $meta) = theme_json_check($raw);
    if (!$ok) { fail(400, '主题未通过校验：' . $errs[0]); }
    $data = json_decode($raw, true);
    $tok = isset($data['tokens']) && is_array($data['tokens']) ? $data['tokens'] : array();
    $paint = (!empty($tok['light']) || !empty($tok['dark']) || !empty($data['background']) || !empty($data['deco']));
    if (!$paint) { fail(400, '主题里没有配色、背景或装饰内容'); }

    /* key 与投稿主题、内置节日都不可能撞：固定 tmp_ 前缀 + 10 位随机十六进制 */
    for ($i = 0; $i < 8; $i++) {
        $key = 'tmp_' . substr(bin2hex(random_bytes(5)), 0, 10);
        $hit = db_val('SELECT id FROM `temp_festivals` WHERE fkey = ? LIMIT 1', array($key));
        if ($hit === null) { break; }
        $key = '';
    }
    if ($key === '') { fail(503, '主题编号生成失败，请重试'); }

    $dark = !empty($data['force']) && $data['force'] === 'dark' ? 1 : 0;
    $by = (int)($ident['uid'] ?? 0);
    $id = db_insert('INSERT INTO `temp_festivals` (fkey, name, active_date, body, dark, created_by, created_at)
                     VALUES (?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())',
        array($key, $name, $date, $raw, $dark, $by));
    tf_cache_flush();
    app_log('temp festival added: ' . $key . ' on ' . $date . ' by uid=' . $by);
    return array('id' => (int)$id, 'key' => $key, 'name' => $name, 'date' => $date,
                 'dark' => (bool)$dark, 'bytes' => strlen($raw));
}

/** 列表：按生效日期倒序，供主题目录里的管理区展示 */
function tf_list(int $limit = 30): array
{
    if (!tf_table_ok()) { return array(); }
    $limit = max(1, min(60, $limit));
    try {
        $rows = db_all('SELECT id, fkey, name, active_date, dark, created_by, created_at
                        FROM `temp_festivals` ORDER BY active_date DESC, id DESC LIMIT ' . $limit);
    } catch (Throwable $e) { return array(); }
    $out = array();
    foreach ((array)$rows as $r) {
        $out[] = array(
            'id'    => (int)$r['id'],
            'key'   => (string)$r['fkey'],
            'name'  => (string)$r['name'],
            'date'  => (string)$r['active_date'],
            'dark'  => (int)$r['dark'] === 1,
            'today' => (string)$r['active_date'] === tf_today(),
        );
    }
    return $out;
}

/** 删除：仅管理员 */
function tf_del(int $id): array
{
    if (!tf_table_ok()) { fail(503, '临时主题暂不可用'); }
    $row = db_one('SELECT id, fkey FROM `temp_festivals` WHERE id = ? LIMIT 1', array($id));
    if ($row === null) { fail(404, '这条临时主题不存在'); }
    db_exec('DELETE FROM `temp_festivals` WHERE id = ?', array($id));
    tf_cache_flush();
    app_log('temp festival deleted: ' . (string)$row['fkey']);
    return array('id' => $id, 'key' => (string)$row['fkey']);
}
