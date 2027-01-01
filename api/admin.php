<?php
/**
 * API：管理后台
 * actions: panel_auth | add_work | community_search | sync | works | search_works | work_save | work_delete
 *          | refresh_plan | refresh_batch | users | user_delete | visits_top | announce_get | announce_set
 *          | token_set | userscript | subs | sub_add | sub_del
 *          | comments_deleted | comment_restore | comment_purge（评论回收站，仅主管理员）
 *          | backup | backup_list | backup_delete | backup_download | backup_db（数据库备份，仅主管理员）
 *          | score_mode（读）| score_mode_set（评分方式：收录与更新是否重算评分）
 *          | disc_create | disc_list | disc_delete | disc_reasons | disc_reasons_set
 *          | （违纪通报：一键通报用户、封停账号与 IP，仅主管理员）
 * 权限：主管理员=全部；副管理员=登录凭证即入场（作品搜索/上传/同步 + 只读数据
 *        + 自备社区凭证与其获取脚本），社区 token 各自加密存储、互不共用
 */
declare(strict_types=1);

require_once dirname(__DIR__) . '/app/bootstrap.php';
require_once dirname(__DIR__) . '/app/reclassify.php';

$action = param_str('action', '');

/* ---------- 二次认证：进入控制面板前需再输管理员密钥 ---------- */
if ($action === 'panel_auth') {
    $ident = require_any_admin();
    if ($ident['role'] === 'subadmin') {
        // 副管理员登录即已用密钥验证，无需二次确认
        panel_grant();
        access_log_put('panel_auth', 'session', 'subadmin', 'ok');
        ok(array('role' => 'subadmin'), '已进入控制面板');
    }
    csrf_verify();
    if (!admin_verify(param_str('key'))) {
        timing_delay();
        fail(401, '管理员密钥错误');
    }
    panel_grant();
    access_log_put('panel_auth', 'session', 'admin', 'ok');
    ok(array('role' => 'admin'), '验证通过，已进入控制面板');
}

/* 除二次认证外，均需后台身份 */
$ACTOR = require_any_admin();
$IS_SUB = $ACTOR['role'] === 'subadmin';

/* 作品写操作结束时清空榜单缓存 */
$WRITE_ACTIONS = array('add_work', 'sync', 'work_save', 'work_delete', 'refresh_batch', 'prune_invalid');
if (in_array($action, $WRITE_ACTIONS, true)) { register_shutdown_function('cache_flush'); }

/* 副管理员可用操作白名单：作品搜索 / 上传 / 同步 + 只读数据（访问排行、用户列表）
   + 自备社区凭证（token_set / userscript —— 副管理员抓取依赖自己的 Token，各存各的） */
$SUB_ALLOWED = array('works', 'search_works', 'add_work', 'community_search', 'sync', 'visits_top', 'users', 'token_set', 'userscript',
                     'score_mode', 'link_mode', 'link_mode_set',
                     /* 内测邀请码：管理员与副管理员都可以发 */ 'beta_list', 'beta_create', 'beta_del');
if ($IS_SUB && !in_array($action, $SUB_ALLOWED, true)) {
    fail(403, '副管理员无权执行该操作');
}

/* 控制面板写操作需已二次认证（副管理员登录即视为已认证）。
   判定与指纹都在 app/panel.php：授权落在独立文件里，不随 session 回收而丢失；
   每通过一次校验就滑动续期，正在用面板的人不会被打断。 */
function require_panel()
{
    $ident = current_identity();
    if ($ident && $ident['role'] === 'subadmin') { return; }
    $st = panel_state();
    if (!$st['ok']) {
        if ($st['reason'] === 'none') {
            access_log_put('panel_deny', 'session', 'no grant', 'deny');
        }
        fail(403, '密钥验证已失效，请重新验证');
    }
    panel_touch();
}

/** 抓取用社区凭证的存储键：副管理员独立，互不共用 */
function actor_token_key(): string
{
    $ident = current_identity();
    if ($ident && $ident['role'] === 'subadmin') { return 'kimi_token:sub:' . (string)$ident['sub']; }
    return 'kimi_token';
}

/** 当前操作者已保存的社区凭证（解密后）；未保存或解密失败返回空串 */
function admin_actor_token(): string
{
    $saved = setting_get(actor_token_key(), '');
    if ($saved === '') { return ''; }
    try { return (string)aes_decrypt((string)$saved); } catch (Exception $e) { return ''; }
}

switch ($action) {

    /* 保存 / 更新社区 cookie（用于抓取） */
    case 'token_set': {
        require_panel();
        csrf_verify();
        $tok = trim(param_str('kimi_token'));
        if ($tok === '') { fail(400, 'cookie/token 不能为空'); }
        setting_set(actor_token_key(), aes_encrypt($tok));
        ok(null, '社区凭证已加密保存');
        break;
    }

    /* 在 Kimi 社区搜索作品（管理员 / 副管理员均可，需已保存自己的社区凭证）。
       返回归一化候选列表 + 翻页游标，供面板「一键收录」；已收录的条目带 exists 标记。 */
    case 'community_search': {
        require_panel();
        $q = trim(nfc_normalize(param_str('q', '')));
        $uid = trim(param_str('user_id', ''));
        if ($q === '' && $uid === '') { fail(400, '请输入搜索关键词'); }
        $token = admin_actor_token();
        if ($token === '') { fail(400, '请先在上方「社区凭证」里填写并保存 cookie/token'); }
        try {
            $r = kimi_candidate_items($token, $q, trim(param_str('page_token', '')), $uid, 10);
        } catch (Exception $e) { fail_raw(400, $e->getMessage()); }
        $items = $r['items'];
        /* 一次性标记哪些已收录，避免重复点「添加」 */
        if ($items) {
            $ids = array_map(function ($x) { return $x['community_id']; }, $items);
            $ph = implode(', ', array_fill(0, count($ids), '?'));
            try {
                $has = db_all('SELECT community_id FROM works WHERE community_id IN (' . $ph . ')', $ids);
                $set = array();
                foreach ((array)$has as $row) { $set[(string)$row['community_id']] = true; }
                foreach ($items as $i => $x) { $items[$i]['exists'] = isset($set[$x['community_id']]); }
            } catch (Throwable $e) { /* 标记失败不阻断搜索 */ }
        }
        ok(array('items' => $items, 'count' => count($items),
                 'next_page_token' => $r['next_page_token'], 'q' => $q, 'user_id' => $uid));
        break;
    }

    /* UAPI 额度：管理员在我的页直接看（只读，Key 在配置文件里，不开放前端填写） */
    case 'uapis_quota': {
        require_panel();
        ok(function_exists('uapis_quota_view') ? uapis_quota_view() : array('spent' => 0));
        break;
    }

    /* 搜索社区用户：选人后按用户列出作品，供面板「按作者找」 */
    case 'community_users': {
        require_panel();
        $q = trim(nfc_normalize(param_str('q', '')));
        if ($q === '') { fail(400, '请输入用户名'); }
        $token = admin_actor_token();
        if ($token === '') { fail(400, '请先在上方「社区凭证」里填写并保存 cookie/token'); }
        try {
            $resp = kimi_search_users($token, $q, trim(param_str('page_token', '')), 20);
        } catch (Exception $e) { fail_raw(400, $e->getMessage()); }
        $users = array();
        foreach ((array)($resp['users'] ?? array()) as $u) {
            if (!is_array($u)) { continue; }
            $x = kimi_normalize_user($u);
            if ($x['user_id'] === '') { continue; }
            if ($x['name'] === '') { $x['name'] = $x['user_id']; }
            $users[] = $x;
        }
        ok(array('users' => $users, 'next_page_token' => kimi_next_token($resp)));
        break;
    }

    /* 添加作品：手动（按 ID）/ 自动（按 cookie 同步） */
    case 'add_work': {
        require_panel();
        csrf_verify();
        $token = '';
        $saved = setting_get(actor_token_key(), '');
        if ($saved !== '') {
            try { $token = aes_decrypt((string)$saved); } catch (Exception $e) { $token = ''; }
        }
        $inputTok = trim(param_str('kimi_token'));
        if ($inputTok !== '') {
            $token = $inputTok;
            setting_set(actor_token_key(), aes_encrypt($token));
        }
        if ($token === '') { fail(400, '请先填写社区 cookie/token'); }

        $mode = param_str('mode', 'manual');
        try {
            if ($mode === 'auto') {
                $r = sync_from_feeds($token, 'recommend', 3, 60, true);
                ok($r, '自动同步完成：新增 ' . $r['inserted'] . '，更新 ' . $r['updated']);
            }
            $workId = trim(param_str('work_id'));
            if ($workId === '') { fail(400, '请填写作品 ID'); }
            $item = find_work_by_id($token, $workId);
            $res = work_upsert($item);
            $msg = ($res['status'] === 'inserted' ? '已收录新作品' : '作品已存在，已更新');
            $msg .= !empty($res['scored']) ? '并重算评分' : '（未改动评分）';
            if (!empty($res['link_real'])) { $msg .= '，已改用真实作品地址'; }
            /* 管理员手动按 ID 收录 = 搬运，记一条 move 版本 */
            try {
            $movedWid = (int)db_val('SELECT id FROM works WHERE community_id = ?', array($workId));
            if ($movedWid > 0 && col_ok('works', 'release_kind')) {
                db_exec("UPDATE works SET release_kind = 'move' WHERE id = ?", array($movedWid));
            }
        } catch (Throwable $e) { app_log('add_work move tag: ' . $e->getMessage()); }

        ok(array('status' => $res['status'], 'scores' => $res['scores'], 'scored' => !empty($res['scored']),
                'link_real' => isset($res['link_real']) ? (string)$res['link_real'] : ''), $msg);
        } catch (Exception $e) {
            fail_raw(400, $e->getMessage());
        }
        break;
    }

    /* 作品管理列表 */
    case 'works': {
        $q = trim(param_str('q', ''));
        $page = max(1, param_int('page', 1));
        $size = max(5, min(100, param_int('size', 20)));
        $off = ($page - 1) * $size;
        $args = array();
        $where = '1=1';
        if ($q !== '') { $where .= ' AND (title LIKE ? OR author_name LIKE ? OR community_id LIKE ?)'; $args[] = "%$q%"; $args[] = "%$q%"; $args[] = "%$q%"; }
        $rows = db_all("SELECT id, community_id, title, author_name, category, total_score, rating, is_hidden, updated_at
                        FROM works WHERE $where ORDER BY updated_at DESC LIMIT $size OFFSET $off", $args);
        $total = (int)db_val("SELECT COUNT(*) FROM works WHERE $where", $args);
        ok(array('items' => $rows, 'total' => $total, 'page' => $page, 'size' => $size,
            'total_pages' => (int)ceil($total / $size), 'has_more' => ($off + count($rows)) < $total));
        break;
    }

    /* 作品快捷搜索（含社区 ID / 标题 / 作者），供上传与编辑选择 */
    case 'search_works': {
        $q = trim(nfc_normalize(param_str('q', '')));
        if ($q === '') { ok(array('items' => array())); }
        $like = '%' . $q . '%';
        $rows = db_all('SELECT id, community_id, title, author_name, category, total_score, rating, is_hidden
                        FROM works WHERE title LIKE ? OR author_name LIKE ? OR community_id LIKE ?
                        ORDER BY total_score DESC LIMIT 30', array($like, $like, $like));
        ok(array('items' => array_map(function ($r) {
            return array(
                'id' => (int)$r['id'], 'community_id' => (string)$r['community_id'],
                'title' => (string)$r['title'], 'author' => (string)$r['author_name'],
                'category' => (string)$r['category'], 'total' => (int)$r['total_score'],
                'rating' => (string)$r['rating'], 'hidden' => (int)$r['is_hidden'] === 1,
            );
        }, $rows)));
        break;
    }

    /* 读取作品全字段（供编辑表单回填，含下架作品） */
    case 'work_get': {
        $wid = param_int('id', 0);
        $w = db_one('SELECT * FROM works WHERE id = ?', array($wid));
        if ($w === null) { fail(404, '这个作品找不到了，可能已被下架'); }
        $imgs = json_decode((string)$w['images'], true);
        $sc   = json_decode((string)$w['score'], true);
        ok(array(
            'id' => (int)$w['id'], 'community_id' => (string)$w['community_id'],
            'title' => (string)$w['title'], 'author' => (string)$w['author_name'],
            'category' => (string)$w['category'], 'intro' => (string)$w['intro'],
            'share_link' => (string)$w['share_link'], 'html_url' => (string)$w['html_url'],
            'cover' => (is_array($imgs) && !empty($imgs)) ? (string)$imgs[0] : '',
            'gallery' => is_array($imgs) ? implode("\n", array_slice($imgs, 1)) : '',
            'hidden' => (int)$w['is_hidden'] === 1,
            'score' => is_array($sc) ? $sc : array(),
        ));
        break;
    }

    /* 编辑 / 下架 / 恢复（主管理员可改任意字段，含六维明细） */
    case 'work_save': {
        require_panel();
        csrf_verify();
        $wid = param_int('id', 0);
        $w = db_one('SELECT * FROM works WHERE id = ?', array($wid));
        if ($w === null) { fail(404, '这个作品找不到了，可能已被下架'); }
        $sets = array(); $args = array();

        if (param('title') !== null) {
            $t = trim(nfc_normalize(param_str('title')));
            if ($t === '') { fail(400, '标题不能为空'); }
            $sets[] = 'title = ?'; $args[] = mb_substr($t, 0, 255, 'UTF-8');
        }
        if (param('author') !== null) {
            $a = trim(strip_invisible(nfc_normalize(param_str('author'))));
            $sets[] = 'author_name = ?'; $args[] = mb_substr($a, 0, 64, 'UTF-8');
        }
        if (param('intro') !== null) {
            $sets[] = 'intro = ?'; $args[] = mb_substr(trim(nfc_normalize(param_str('intro'))), 0, 5000, 'UTF-8');
        }
        if (param('category') !== null) {
            $c = param_str('category', 'game');
            if (!in_array($c, array('game', 'tool', 'literature', 'fanart'), true)) { fail(400, '分类无效'); }
            $sets[] = 'category = ?'; $args[] = $c;
        }
        if (param('share_link') !== null) {
            $sets[] = 'share_link = ?'; $args[] = mb_substr(trim(param_str('share_link')), 0, 255, 'UTF-8');
        }
        if (param('html_url') !== null) {
            $sets[] = 'html_url = ?'; $args[] = mb_substr(trim(param_str('html_url')), 0, 255, 'UTF-8');
        }
        if (param('cover') !== null || param('gallery') !== null) {
            $imgs = array();
            if (param('cover') !== null) {
                $c0 = trim(param_str('cover'));
                if ($c0 !== '') { $imgs[] = mb_substr($c0, 0, 500, 'UTF-8'); }
            }
            if (param('gallery') !== null) {
                foreach (preg_split('/\r\n|\r|\n/', param_str('gallery')) as $line) {
                    $line = trim($line);
                    if ($line !== '' && count($imgs) < 9) { $imgs[] = mb_substr($line, 0, 500, 'UTF-8'); }
                }
            }
            $sets[] = 'images = ?'; $args[] = json_encode($imgs, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        }
        if (param('hidden') !== null) { $sets[] = 'is_hidden = ?'; $args[] = param_int('hidden', 0) === 1 ? 1 : 0; }

        /* 六维明细（任意一项给定即整体重算总分与评级） */
        $dims = array('creativity', 'experience', 'depth', 'cost', 'attitude', 'heat');
        $score = json_decode((string)$w['score'], true);
        if (!is_array($score)) { $score = array(); }
        $hasDim = false;
        foreach ($dims as $d) {
            if (param('dim_' . $d) !== null) {
                /* 每维上限与评分口径一致（config/scoring.php：单维满分 200、总分 1200）。
                   早先这里钳到 100，手工编辑六维时会被静默截断。 */
                $score[$d] = max(0, min(200, param_int('dim_' . $d, 0)));
                $hasDim = true;
            }
        }
        if ($hasDim) {
            /* 总分按评分引擎的层级聚合算（三支柱加权几何），不再把六维直接相加 */
            $dims6 = array();
            foreach ($dims as $d) { $dims6[$d] = (int)(isset($score[$d]) ? $score[$d] : 0); }
            $total = total_from_dims($dims6);
            $rating = rating_of($total, corpus_stats());
            $score['total']  = $total;
            $score['rating'] = $rating;
            $sets[] = 'score = ?';       $args[] = json_encode($score);
            $sets[] = 'total_score = ?'; $args[] = $total;
            $sets[] = 'rating = ?';      $args[] = $rating;
            $sets[] = 'heat_score = ?';  $args[] = (int)(isset($score['heat']) ? $score['heat'] : 0);
        }

        if (empty($sets)) { fail(400, '无可更新字段'); }
        $args[] = $wid;
        db_exec('UPDATE works SET ' . implode(', ', $sets) . ', updated_at = UTC_TIMESTAMP() WHERE id = ?', $args);
        /* 手工改分后同步物化列：peak_score 取历史最高与当前总分的较大者（列未就绪则跳过） */
        if (col_ok('works', 'peak_score')) {
            db_exec('UPDATE works SET peak_score = GREATEST(peak_score, total_score) WHERE id = ?', array($wid));
        }
        ok(null, '已保存');
        break;
    }

    /* 删除作品 */
    case 'work_delete': {
        require_panel();
        csrf_verify();
        $wid = param_int('id', 0);
        access_log_put('work_delete', 'work:' . $wid, '', 'ok');
        db_exec('DELETE FROM comments WHERE work_id = ?', array($wid));
        db_exec('DELETE FROM work_votes WHERE work_id = ?', array($wid));
        db_exec('DELETE FROM work_score_history WHERE work_id = ?', array($wid));
        $n = db_exec('DELETE FROM works WHERE id = ?', array($wid));
        if ($n === 0) { fail(404, '这个作品找不到了，可能已被下架'); }
        ok(null, '已删除');
        break;
    }

    /* 清理无效作品：把没有标题、或无 CDN / 分享链接的作品下架（软删，可在后台恢复） */
    /* ---------- 作品档案：按作品（而非社区 ID）查看与编辑 ---------- */
    case 'series_detail': {
        $wid = param_int('work_id', 0);
        $sd = series_by_work($wid);
        if (!$sd) { fail(404, '这个作品还没有归属记录，可先跑一次批量归并'); }
        $sid = (int)$sd['series']['id'];
        ok(array(
            'series' => array(
                'id'        => $sid,
                'key'       => (string)$sd['series']['series_key'],
                'title'     => (string)$sd['series']['title'],
                'author'    => (string)$sd['series']['author_name'],
                'relation'  => (string)$sd['series']['relation'],
                'parent_id' => (int)$sd['series']['parent_id'],
                'root_id'   => (int)$sd['series']['root_id'],
                'locked'    => (int)$sd['series']['series_locked'] === 1,
                'forks'     => (int)$sd['series']['fork_count'],
            ),
            'releases' => series_releases($sid, 100),
            'forks'    => series_forks($sid, 50),
            'parent'   => $sd['parent'] ? array(
                'key'    => (string)$sd['parent']['series_key'],
                'title'  => (string)$sd['parent']['title'],
                'author' => (string)$sd['parent']['author_name'],
            ) : null,
        ));
        break;
    }

    /* 管理员改关系：设父级（分支）/ 断开 / 改名 / 锁定 */
    case 'series_save': {
        require_panel();
        csrf_verify();
        $wid = param_int('work_id', 0);
        $op  = param_str('op', '');
        $row = db_one('SELECT id, series_id FROM works WHERE id = ?', array($wid));
        if (!$row || (int)$row['series_id'] <= 0) { fail(404, '这个作品还没有归属记录'); }
        $sid = (int)$row['series_id'];
        $s = db_one('SELECT * FROM work_series WHERE id = ?', array($sid));
        if (!$s) { fail(404, '作品档案不存在'); }

        if ($op === 'rename') {
            $t = trim(strip_invisible(nfc_normalize(param_str('title', ''))));
            if (mb_strlen($t, 'UTF-8') < 1 || mb_strlen($t, 'UTF-8') > 120) { fail(400, '标题需 1-120 字'); }
            db_exec('UPDATE work_series SET title = ?, series_locked = 1, updated_at = UTC_TIMESTAMP() WHERE id = ?', array($t, $sid));
            ok(array('title' => $t), '已改名');
        }

        if ($op === 'detach') {
            if ((int)$s['parent_id'] === 0) { fail(400, '它已经是主作品'); }
            $old = (int)$s['parent_id'];
            db_exec('UPDATE work_series SET parent_id = 0, root_id = id, relation = ?, series_locked = 1, updated_at = UTC_TIMESTAMP() WHERE id = ?', array('original', $sid));
            series_refresh($old);
            ok(array(), '已从分支上断开，成为独立作品');
        }

        if ($op === 'fork') {
            $key = strtoupper(trim(param_str('parent_series_key', '')));
            if (!preg_match('/^W[0-9A-F]{10}$/', $key)) { fail(400, '父作品标识格式不正确'); }
            $p = db_one('SELECT id, root_id FROM work_series WHERE series_key = ?', array($key));
            if (!$p) { fail(404, '找不到这个父作品'); }
            if ((int)$p['id'] === $sid) { fail(400, '不能挂到自己下面'); }
            /* 防环：父链上不能出现自己 */
            $cur = (int)$p['id'];
            for ($i = 0; $i < 32 && $cur > 0; $i++) {
                if ($cur === $sid) { fail(400, '这样会形成环，已阻止'); }
                $nx = db_val('SELECT parent_id FROM work_series WHERE id = ?', array($cur));
                $cur = $nx !== null ? (int)$nx : 0;
            }
            $root = (int)$p['root_id'] > 0 ? (int)$p['root_id'] : (int)$p['id'];
            db_exec('UPDATE work_series SET parent_id = ?, root_id = ?, relation = ?, series_locked = 1, updated_at = UTC_TIMESTAMP() WHERE id = ?',
                array((int)$p['id'], $root, 'fork', $sid));
            series_refresh((int)$p['id']);
            series_refresh($sid);
            ok(array(), '已设为该作品的分支');
        }

        if ($op === 'lock') {
            $v = param_int('locked', 1) === 1 ? 1 : 0;
            db_exec('UPDATE work_series SET series_locked = ?, updated_at = UTC_TIMESTAMP() WHERE id = ?', array($v, $sid));
            ok(array('locked' => $v === 1), $v === 1 ? '已锁定：自动归并不再改关系' : '已解锁');
        }

        fail(400, '不支持的操作');
    }

    /* 历史数据批量归并（分批，可反复点） */
    case 'series_backfill': {
        require_panel();
        csrf_verify();
        ok(series_backfill(param_int('limit', 20)));
    }

    /* 诱饵文件（honeytoken）：token 清单与命中记录，只读 */
    case 'canary_list': {
        $rows = canary_tokens();
        $total = 0;
        foreach ($rows as $r) { $total += (int)$r['hits']; }
        $h = db_one('SELECT created_at FROM canary_hits ORDER BY id DESC LIMIT 1');
        $last = $h ? (string)$h['created_at'] : '';
        $alerts = (int)db_val('SELECT COUNT(*) FROM canary_hits WHERE alert = 1');
        ok(array('tokens' => $rows, 'total' => $total, 'alerts' => $alerts, 'last' => $last,
                 'files' => canary_files()));
        break;
    }

    case 'canary_hits': {
        $tk = trim(param_str('token', ''));
        $rows = canary_hits($tk, param_int('limit', 100));
        ok(array('list' => $rows));
        break;
    }

    case 'author_pending': {
        $rows = db_all("SELECT id, community_id, title, author_name, author_kind, author_note, created_at
                          FROM works WHERE author_claimed = 0 ORDER BY id DESC LIMIT 200");
        ok(array('list' => $rows));
        break;
    }

    /* 管理员直接确认归属：指定作者后作品立即上线（用于认领超时或作者联系不上时） */
    case 'author_assign': {
        require_panel();
        csrf_verify();
        $wid = param_int('work_id', 0);
        $tu  = trim(param_str('target_user_id', ''));
        $tn  = trim(strip_invisible(nfc_normalize(param_str('target_name', ''))));
        $ta  = trim(param_str('target_avatar', ''));
        if ($wid <= 0) { fail(400, '请选择作品'); }
        if ($tn === '') { fail(400, '请选择作者'); }
        $w = db_one('SELECT id, community_id, title FROM works WHERE id = ?', array($wid));
        if (!$w) { fail(404, '作品不存在'); }
        db_exec(
            "UPDATE works SET author_name = ?, author_user_id = ?, author_source = 'kimi', author_claimed = 1,
                    is_hidden = 0, author_note = ?, updated_at = UTC_TIMESTAMP() WHERE id = ?",
            array($tn, $tu, mb_substr('管理员手动确认归属', 0, 255, 'UTF-8'), $wid)
        );
        try {
            db_insert(
                "INSERT INTO author_claims (claim_token, work_id, community_id, target_user_id, target_name, target_avatar,
                        requested_by, status, created_at, expires_at, verified_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, 'verified', UTC_TIMESTAMP(), UTC_TIMESTAMP(), UTC_TIMESTAMP())",
                array(rand_hex(16), $wid, (string)$w['community_id'], $tu, $tn, $ta, (int)$ACTOR['uid'])
            );
        } catch (Throwable $e) {
            app_log('author_assign claim row failed: ' . $e->getMessage());
        }
        ok(array('title' => (string)$w['title'], 'author' => $tn), '已确认归属并上线');
        break;
    }

    case 'prune_invalid': {
        require_panel();
        csrf_verify();
        $n = work_prune_invalid();
        ok(array('pruned' => $n), $n > 0 ? ('已下架 ' . $n . ' 件无效作品') : '没有需要清理的作品');
        break;
    }

    /* 一键更新全部作品：分批 5 条，前端据返回进度绘制进度条 */
    /* ---------- 一键更新全部作品 ----------
       分两步，免得「边更新边变」把顺序搅乱：
         refresh_plan   一次性取回按排名（总分降序、并列按 id）排好的作品 id 名单；
         refresh_batch  按名单一批一批更新（每批最多 5 件）。
       名单在开始时固定，中途分数再怎么变也不会漏掉或重复某件作品。 */
    case 'refresh_plan': {
        require_panel();
        csrf_verify();
        if (setting_get(actor_token_key(), '') === '') { fail(400, '请先保存社区 cookie/token'); }

        $total = (int)db_val('SELECT COUNT(*) FROM works');
        $rows  = db_all('SELECT id FROM works ORDER BY total_score DESC, id ASC LIMIT 20000');
        $ids = array();
        foreach ($rows as $r) { $ids[] = (int)$r['id']; }
        ok(array(
            'total'  => $total,
            'ids'    => $ids,
            'capped' => count($ids) < $total,      // 作品数超过单次上限时为 true
            'scored' => score_auto_enabled(),
        ));
        break;
    }

    case 'refresh_batch': {
        require_panel();
        csrf_verify();
        /* 手动「全部更新」默认**重算六维**（$auto=1）：这是管理员的明确动作，
           而「评分方式」开关只用于约束后台自动同步。需要保留手工调分时传 auto=0。 */
        $auto = param_int('auto', 1) === 1;
        /* 批量重算要逐件抓页面与外部脚本，放宽出站额度，避免后段作品抓不到内容被算低分 */
        $GLOBALS['__net_manual'] = true;
        $saved = setting_get(actor_token_key(), '');
        if ($saved === '') { fail(400, '请先保存社区 cookie/token'); }
        try { $token = aes_decrypt((string)$saved); } catch (Exception $e) { fail(400, '社区凭证已失效，请重新填写'); }

        $raw = param('ids', array());
        if (!is_array($raw)) { fail(400, '参数格式错误'); }
        $clean = array();
        foreach ($raw as $v) {
            $n = (int)$v;
            if ($n > 0 && !in_array($n, $clean, true)) { $clean[] = $n; }
        }
        $clean = array_slice($clean, 0, 5);        // 每批最多 5 件
        if (empty($clean)) { fail(400, '缺少待更新的作品'); }

        $byId = array();
        foreach (db_all('SELECT id, community_id FROM works WHERE id IN (' . implode(',', $clean) . ')') as $r) {
            $byId[(int)$r['id']] = (string)$r['community_id'];
        }

        $okN = 0; $failN = 0; $links = 0; $errors = array();
        foreach ($clean as $wid) {                 // 按名单给的顺序处理，IN 不保证顺序
            if (!isset($byId[$wid])) { continue; }  // 名单生成之后被删掉的作品
            try {
                $item = find_work_by_id($token, $byId[$wid]);
                $r = work_upsert($item, '', $auto);
                if (!empty($r['link_real'])) { $links++; }
                $okN++;
            } catch (Throwable $e) {
                $failN++;
                if (count($errors) < 5) { $errors[] = $byId[$wid] . ': ' . $e->getMessage(); }
            }
        }
        ok(array(
            'processed' => $okN + $failN,
            'ok'        => $okN,
            'fail'      => $failN,
            'links'     => $links,
            'errors'    => $errors,
            'auto'      => $auto,
            'scored'    => $auto,
        ));
        break;
    }

    /* ---------- 分区：预览自动判定结果 ----------
       只读不写。返回统计与样例，管理员看过之后再决定是否执行。
       这样「点错了」不会直接改动线上数据。 */
    case 'reclassify_preview': {
        require_panel();
        $offset = param_range('offset', 0, 100000, 0);
        $limit  = param_range('limit', 30, 60, 30);
        $plan = reclassify_plan($offset, $limit);
        ok(array(
            'counts'   => $plan['counts'],
            'items'    => $plan['items'],
            'sample'   => array_slice($plan['items'], 0, 40),
            'offset'   => $plan['offset'],
            'scanned'  => $plan['scanned'],
            'total_rows' => $plan['total_rows'],
            'has_more' => ($plan['offset'] + $limit) < $plan['total_rows'],
            'channel'  => works_cat_channel_state(),
            'rules'    => array(
                'game'       => '游戏类：可操作、有规则与进度的小游戏或互动体验（模型直接判定的一类，不是兜底）',
                'tool'       => '工具类：解决具体问题的实用工具，如计算器、转换器、生成器、脚本、面板',
                'literature' => '文学类：以文字叙事为主体的作品，如小说、散文、诗歌、剧本、世界观设定集',
                'fanart'     => '二创类：基于已有作品或 IP 的二次创作，如同人图、同人文、改编、联动',
                '判定方式'   => '主判定为 Jev 零样本分类（classifier.dev）；模型不可用时回退关键词规则，每条都会标注判定来源',
                '模型不确定' => '模型给出但把握不大时不改分区，保留原判定',
            ),
        ));
        break;
    }

    /* ---------- 分区：按判定结果执行变更（分批，每批 60 条） ---------- */
    case 'reclassify_apply': {
        require_panel();
        csrf_verify();
        $offset = param_range('offset', 0, 100000, 0);
        $limit  = param_range('limit', 30, 60, 30);
        $plan = reclassify_plan($offset, $limit);
        $n = 0;
        foreach ($plan['items'] as $it) {
            /* 来源一并写回：jev = 模型判定，rule = 关键词规则兜底 */
            db_exec('UPDATE works SET category = ?, cat_src = ?, updated_at = UTC_TIMESTAMP() WHERE id = ?',
                array($it['to'], $it['via'] === 'jev' ? 'jev' : 'rule', (int)$it['id']));
            $n++;
        }
        $done = $plan['offset'] + $plan['scanned'];
        ok(array(
            'scanned'   => $plan['scanned'],
            'total_rows' => $plan['total_rows'],
            'applied'   => $n,
            'finished'  => ($plan['offset'] + $limit) >= $plan['total_rows'],
            'channel'   => works_cat_channel_state(),
        ));
        break;
    }

    /* ---------- 邮件通道：状态与测试发送 ---------- */
    case 'mail_status': {
        require_panel();
        ok(mail_status());
        break;
    }

    case 'mail_test': {
        require_panel();
        csrf_verify();
        $to = trim(param_str('to', ''));
        $r = mail_test_send($to);
        if (empty($r['ok'])) {
            app_log('mail test failed: ' . $to . ' ' . json_encode($r, JSON_UNESCAPED_UNICODE));
            fail(502, '测试发送失败：' . (string)$r['reason']);
        }
        ok(array('via' => $r['via'], 'tried' => $r['tried']), '测试邮件已发出：' . $r['via']);
        break;
    }

    /* ---------- 分类判定：通道状态与分布 ---------- */
    case 'cat_state': {
        require_panel();
        $rows = db_all('SELECT COALESCE(cat_src, \'\') AS src, COUNT(*) AS c FROM works WHERE is_hidden = 0 GROUP BY src');
        $srcs = array();
        foreach ($rows as $r) { $srcs[(string)$r['src']] = (int)$r['c']; }
        $cats = db_all('SELECT category, COUNT(*) AS c FROM works WHERE is_hidden = 0 GROUP BY category');
        $dist = array();
        foreach ($cats as $r) { $dist[(string)$r['category']] = (int)$r['c']; }
        ok(array(
            'channel'  => works_cat_channel_state(),
            'src'      => $srcs,
            'category' => $dist,
            'pending'  => works_recat_pending(),
            'total'    => (int)db_val('SELECT COUNT(*) FROM works WHERE is_hidden = 0', array(), 0),
        ));
        break;
    }

    /* ---------- 分区：手工批量更换 ----------
       from 可为 'all'，即把所有作品整体迁移到目标分区。
       用于「这一整个分区不想要了，全部并入另一个」。 */
    case 'move_category': {
        require_panel();
        csrf_verify();
        $from = param_str('from', '');
        $to   = param_str('to', '');
        $VALID = array('game', 'tool', 'literature', 'fanart');
        if (!in_array($to, $VALID, true)) { fail(400, '目标分区无效'); }
        if ($from !== 'all' && !in_array($from, $VALID, true)) { fail(400, '来源分区无效'); }
        if ($from === $to) { fail(400, '来源与目标相同，无需迁移'); }

        if ($from === 'all') {
            $n = db_exec('UPDATE works SET category = ?, updated_at = UTC_TIMESTAMP() WHERE category <> ?', array($to, $to));
        } else {
            $n = db_exec('UPDATE works SET category = ?, updated_at = UTC_TIMESTAMP() WHERE category = ?', array($to, $from));
        }
        ok(array('moved' => (int)$n), '已迁移 ' . (int)$n . ' 件作品到' . reclassify_label($to));
        break;
    }

    /* 用户列表 / 搜索 */
    /* ---------- 数据库：状态体检（只读） ----------
       让管理员在动手之前，先看清数据库到底缺什么。 */
    case 'db_status': {
        require_admin();
        require_panel();          // 涉及库结构，仅总管理员
        ok(db_report());
        break;
    }

    /* ---------- 数据库：一键更新 ----------
       幂等：全部按「列/表在不在」判断，可反复执行。
       前后各取一次报告，好让界面显示这次究竟补了什么。 */
    case 'db_update': {
        require_admin();          // 涉及库结构，仅总管理员
        require_panel();
        csrf_verify();

        $before = db_report();
        $t0 = microtime(true);

        try {
            ensure_schema(true);      // 补列（绕过 10 分钟限流）
            run_migrations(true);     // 补表、补索引、写版本号
            $error = '';
        } catch (Throwable $e) {
            $error = $e->getMessage();
            app_log('db_update error: ' . $error);
        }

        $after = db_report();
        $fixed = array_values(array_diff($before['missing'], $after['missing']));
        $left  = array_values($after['missing']);

        ok(array(
            'before'  => $before,
            'after'   => $after,
            'fixed'   => $fixed,                       // 本次补上的
            'left'    => $left,                        // 仍然缺的
            'error'   => $error,
            'elapsed' => round(microtime(true) - $t0, 2),
        ));
        break;
    }

    /* ---------- 评分方式 ----------
       关闭后，收录与「全部更新」只更新作品信息，不再重算评分——
       管理员按实际情况手动改过的分数不会被覆盖。随时可切换回来。 */
    /* ---------- 评分体系重算：进度（只读）与手动启动 ---------- */
    case 'score_recalc_status': {
        ok(score_recalc_status());
        break;
    }

    case 'score_recalc_start': {
        require_panel();
        ok(score_recalc_start());
        break;
    }

    case 'score_mode': {
        ok(array('auto' => score_auto_enabled()));
        break;
    }

    case 'score_mode_set': {
        require_admin();       // 仅总管理员：评分口径是站长的，副管理员只能看
        require_panel();       // 且需已过控制面板密钥验证
        csrf_verify();
        $auto = param_int('auto', 1) === 1;
        setting_set('score_auto', $auto ? '1' : '0');
        app_log('score_mode set to ' . ($auto ? 'auto' : 'manual') . ' by admin');
        ok(array('auto' => $auto), $auto
            ? '已恢复自动评分：收录与更新都会重算'
            : '已关闭自动评分：收录与更新不再改动评分');
        break;
    }

    /* ---------- 智能链接识别 ----------
       原页面若只是个跳转页，收录/更新时改用其中的真实地址。默认开启。 */
    case 'link_mode': {
        ok(array('on' => smart_link_enabled()));
        break;
    }

    case 'link_mode_set': {
        require_panel();       // 副管理员同样可切换
        csrf_verify();
        $on = param_int('on', 0) === 1;
        setting_set('smart_link', $on ? '1' : '0');
        app_log('smart_link set to ' . ($on ? 'on' : 'off') . ' by admin');
        ok(array('on' => $on), $on
            ? '已开启智能链接识别：收录与更新时会尝试改用真实作品地址'
            : '已关闭智能链接识别：作品页一律按原地址收录');
        break;
    }

    /* ---------- 重新识别已上线作品的链接 ----------
       让存量作品按当前逻辑重走一遍：识别出跳转页的换成真实地址。 */
    case 'relink': {
        require_panel();
        csrf_verify();
        $r = works_relink_scan(param_range('limit', 1, 50, 8), 7);
        ok($r, $r['scanned'] > 0
            ? ('已检查 ' . $r['scanned'] . ' 个，替换 ' . $r['changed'] . ' 个')
            : '暂无需要重新识别的作品');
        break;
    }

    /* ---------- 数据库备份 ----------
       备份含全站数据（账号、评论、对话、配置），只给主管理员。
       backup_download 直接吐文件流（不是 JSON），故内部 exit。 */
    case 'backup': {
        require_admin();
        require_panel();
        csrf_verify();
        @set_time_limit(0);          // 大库导出可能超过默认 30 秒
        try { ok(backup_run(), '备份完成'); }
        catch (Throwable $e) { fail_raw(500, $e->getMessage()); }
        break;
    }

    case 'backup_list': {
        require_admin();
        require_panel();
        ok(array(
            'items'    => backup_list(),
            'writable' => backup_writable(),
            'limit_text' => backup_size_text(BACKUP_MAX_BYTES),
            'db'       => backup_db_status(),
        ));
        break;
    }

    /* 备份到配置文件填写的目标数据库（MySQL / SQLite，1～2 个目标） */
    case 'backup_db': {
        require_admin();
        require_panel();
        csrf_verify();
        @set_time_limit(0);
        try { ok(backup_db_run(), '已备份到数据库'); }
        catch (Throwable $e) { fail_raw(500, $e->getMessage()); }
        break;
    }

    case 'backup_delete': {
        require_admin();
        require_panel();
        csrf_verify();
        try { backup_delete(param_str('name')); ok(null, '已删除该备份'); }
        catch (Throwable $e) { fail_raw(400, $e->getMessage()); }
        break;
    }

    case 'backup_download': {
        require_admin();
        require_panel();
        backup_stream(param_str('name'));   // 内部 exit
        break;
    }

    case 'users': {
        $q = trim(param_str('q', ''));
        $page = max(1, param_int('page', 1));
        $size = 30;
        $off = ($page - 1) * $size;
        $args = array(); $where = '1=1';
        if ($q !== '') {
            $where .= ' AND (username LIKE ? OR username_norm LIKE ? OR uid8 LIKE ?)';
            $args[] = "%$q%"; $args[] = "%$q%"; $args[] = "%$q%";
        }
        $rows = db_all("SELECT id, username, role, uid8, is_banned, ban_until, created_at, last_login_at,
                        (SELECT COUNT(*) FROM discipline_reports d WHERE d.user_id = users.id AND d.ban_days >= 7) reports,
                        (SELECT COUNT(*) FROM ai_usage a WHERE a.user_id = users.id) ai_calls,
                        (SELECT COALESCE(SUM(total_tokens),0) FROM ai_usage a WHERE a.user_id = users.id) ai_tokens
                        FROM users WHERE $where ORDER BY id DESC LIMIT $size OFFSET $off", $args);
        $total = (int)db_val("SELECT COUNT(*) FROM users WHERE $where", $args);
        $adminView = !$IS_SUB;   // 用户 IP / 归属地仅主管理员可见
        $items = array_map(function ($r) use ($adminView) {
            $out = array(
                'id' => (int)$r['id'], 'username' => (string)$r['username'],
                'role' => (string)$r['role'], 'uid8' => (string)$r['uid8'],
                'avatar' => avatar_uri($r, 40),
                'banned' => (int)$r['is_banned'] === 1,
                'ban_until' => $r['ban_until'] === null ? '' : to_local((string)$r['ban_until']),
                'reports' => (int)$r['reports'],
                'created' => to_local((string)$r['created_at'], 'Y-m-d'),
                'last_login' => $r['last_login_at'] === null ? '—' : to_local((string)$r['last_login_at']),
                'ai_calls' => (int)$r['ai_calls'], 'ai_tokens' => (int)$r['ai_tokens'],
            );
            if ($adminView) {
                $v = db_one('SELECT ip_masked, location FROM user_visits WHERE user_id = ? ORDER BY id DESC LIMIT 1', array((int)$r['id']));
                $out['ip_masked'] = $v === null ? '' : (string)$v['ip_masked'];
                $out['location'] = $v === null ? '' : (string)$v['location'];
            }
            return $out;
        }, $rows);
        ok(array('items' => $items, 'total' => $total, 'page' => $page, 'size' => $size,
            'total_pages' => (int)ceil($total / $size), 'has_more' => ($off + count($rows)) < $total,
            'ip_visible' => $adminView));
        break;
    }

    /* 访问排行（国家 / 省份 / 城市 各前十五）：管理员与副管理员均可查看 */
    case 'visits_top': {
        /* 直接按三个结构化列分组。
           早先是对拼接好的 location 串做正则解析，字段边界已丢失，
           于是出现「省份里是中国[CN]」「城市里是四川省」这类错位；
           历史记录已在迁移时回填到这三列，新旧数据同样适用。 */
        /* 访问记录只增不减，全表 GROUP BY 越来越慢；面板却每 60 秒轮询一次。
           先用主键上的轻量 COUNT 校验：总数没变就直接回缓存，变了才重算。 */
        $total = (int)db_val('SELECT COUNT(*) FROM user_visits');
        $hit   = function_exists('cache_get') ? cache_get('visits_top', 600) : null;
        if (is_array($hit) && isset($hit['total']) && (int)$hit['total'] === $total) {
            ok($hit);
            break;
        }
        $rows = db_all('SELECT country, province, city, COUNT(*) c FROM user_visits GROUP BY country, province, city');
        $B = array('co' => array(), 'pr' => array(), 'ci' => array());   // 国家 / 省份 / 城市
        $located = 0; $unknown = 0;
        $bump = function (array &$m, $k, $n) {
            if ($k === '') { return; }
            $m[$k] = (isset($m[$k]) ? $m[$k] : 0) + $n;
        };
        foreach ($rows as $r) {
            $n  = (int)$r['c'];
            $co = trim((string)$r['country']);
            $pr = trim((string)$r['province']);
            $ci = trim((string)$r['city']);
            if ($co === '' && $pr === '' && $ci === '') { $unknown += $n; continue; }
            $located += $n;
            $bump($B['co'], $co, $n);
            $bump($B['pr'], $pr, $n);
            $bump($B['ci'], $ci, $n);
        }
        $top = function ($m) {
            arsort($m);
            $out = array(); $i = 0;
            foreach ($m as $k => $v) {
                $out[] = array('name' => (string)$k, 'count' => (int)$v);
                if (++$i >= 15) { break; }
            }
            return $out;
        };
        if ($unknown > 0) { $B['co']['未知（归属地服务未返回）'] = $unknown; }
        $out = array(
            'country' => $top($B['co']), 'province' => $top($B['pr']), 'city' => $top($B['ci']),
            'total' => $total,
            'located' => $located, 'unknown' => $unknown,
        );
        if (function_exists('cache_set')) { cache_set('visits_top', $out, 600); }
        ok($out);
        break;
    }

    /* 删除用户（连同其数据） */
    case 'user_delete': {
        require_panel();
        csrf_verify();
        $uid = param_int('id', 0);
        access_log_put('user_delete', 'user:' . $uid, '', 'ok');
        if ($uid <= 0) { fail(400, '提交的信息不完整或有误，请检查后重试'); }
        $u = db_one('SELECT id, username, role FROM users WHERE id = ?', array($uid));
        if ($u === null) { fail(404, '用户不存在'); }
        if ((string)$u['role'] === 'admin') { fail(400, '管理员账号不可删除'); }
        if ((string)$u['role'] === 'subadmin') { fail(400, '该账号是副管理员，请在上方「副管理员」中取消身份或删除'); }
        db_exec('DELETE FROM user_visits WHERE user_id = ?', array($uid));
        db_exec('DELETE FROM comments WHERE user_id = ?', array($uid));
        db_exec('DELETE FROM comment_votes WHERE user_id = ?', array($uid));
        db_exec('DELETE FROM work_votes WHERE user_id = ?', array($uid));
        db_exec('DELETE FROM messages WHERE user_id = ?', array($uid));
        db_exec('DELETE FROM ai_messages WHERE user_id = ?', array($uid));
        db_exec('DELETE FROM feedback WHERE user_id = ?', array($uid));
        /* 主题投稿一并清掉：留着就成孤儿行（作者没了，额度按钮永远查不到人） */
        if (table_exists('theme_submissions')) {
            db_exec('DELETE FROM theme_submissions WHERE user_id = ?', array($uid));
            if (function_exists('th_map_flush')) { th_map_flush(); }
        }
        db_exec('DELETE FROM users WHERE id = ?', array($uid));
        ok(null, '用户「' . $u['username'] . '」已删除');
        break;
    }

    /* 给用户改名（仅主管理员）。users 改掉即可；违纪通报里保留的是改名前的快照名，
       前端会把「原名 + 现名」一并显示，方便与通报对上人。（副管理员身份时同步 sub_admins） */
    case 'user_rename': {
        require_panel();
        csrf_verify();
        $uid = param_int('id', 0);
        if ($uid <= 0) { fail(400, '提交的信息不完整或有误，请检查后重试'); }
        $u = db_one('SELECT id, username, role FROM users WHERE id = ?', array($uid));
        if ($u === null) { fail(404, '用户不存在'); }
        $clean = strip_invisible(nfc_normalize(param_str('username', '')));
        $norm  = norm_username($clean);
        $len = mb_strlen($clean, 'UTF-8');
        if ($len < 2 || $len > 64) { fail(400, '用户名长度需为 2-64 个字符'); }
        if (username_has_bad_chars($clean)) { fail(400, '用户名不能包含换行或装饰性特殊字符'); }
        if ($norm === '') { fail(400, '用户名不能为空白'); }
        if (is_reserved_name($norm)) { fail(400, '该用户名为系统保留名'); }
        $dup = db_val('SELECT id FROM users WHERE username_norm = ? AND id <> ? LIMIT 1', array($norm, $uid));
        if ($dup) { fail(409, '这个名字已经有人用了，换一个吧'); }
        /* 用户名也过内容审核（与评论同一套）：只有明确违规才拦，「可能有恶意」放行 */
        $mv = moderate_text($clean, 'username', $uid);
        if (empty($mv['ok'])) { fail(400, '该用户名未通过内容审核，请更换'); }
        if ($clean === (string)$u['username']) {
            ok(array('id' => $uid, 'username' => $clean, 'old' => (string)$u['username']), '名字没有变化');
        }
        db_exec('UPDATE users SET username = ?, username_norm = ? WHERE id = ?', array($clean, $norm, $uid));
        /* 头像按「名字 + UID」生成：改名后清掉旧 key，让头像跟着重算 */
        try {
            $__st = user_settings($u);
            unset($__st['avatar_key']);
            db_exec('UPDATE users SET settings = ? WHERE id = ?', array(json_encode($__st, JSON_UNESCAPED_UNICODE), $uid));
        } catch (Throwable $e) { /* 失败即降级：头像下轮按新名字重算 */ }
        if ((string)$u['role'] === 'subadmin') {
            try { db_admin_exec('UPDATE sub_admins SET username = ?, username_norm = ? WHERE user_id = ?',
                                array($clean, $norm, $uid)); } catch (Throwable $e) { /* 失败即降级：主表已改，副本下轮同步 */ }
        }
        app_log('user renamed: #' . $uid . ' ' . $u['username'] . ' -> ' . $clean);
        ok(array('id' => $uid, 'username' => $clean, 'old' => (string)$u['username']),
           '已改名为「' . $clean . '」');
        break;
    }

    /* 公告读取 */
    /* ---------- 评论回收站（仅主管理员） ----------
       删除 = 软删除入回收站：前端不再展示，但内容仍在库里，
       可在此查看、恢复，或彻底清空。 */

    /* 列出回收站中的评论 */
    case 'comments_deleted': {
        require_panel();
        $page = max(1, param_int('page', 1));
        $size = 30;
        $off  = ($page - 1) * $size;
        $oidCol = col_ok('comments', 'oid') ? 'c.oid' : "'' AS oid";
        $rows = db_all("SELECT c.id, " . $oidCol . ", c.work_id, c.content, c.deleted_by, c.created_at,
                               u.username, w.title
                        FROM comments c
                        LEFT JOIN users u ON u.id = c.user_id
                        LEFT JOIN works w ON w.id = c.work_id
                        WHERE c.is_deleted = 1
                        ORDER BY c.id DESC LIMIT $size OFFSET $off");
        $items = array_map(function ($r) {
            return array(
                'id'       => (int)$r['id'],
                'oid'      => (string)($r['oid'] ?? ''),
                'work_id'  => (int)$r['work_id'],
                'title'    => $r['title'] === null ? '（作品已移除）' : (string)$r['title'],
                'username' => $r['username'] === null ? '（已注销）' : (string)$r['username'],
                'content'  => (string)$r['content'],
                'by_admin' => (int)$r['deleted_by'] === 2,
                'time'     => to_local((string)$r['created_at'], 'Y-m-d H:i'),
            );
        }, $rows);
        ok(array(
            'items'    => $items,
            'total'    => (int)db_val('SELECT COUNT(*) FROM comments WHERE is_deleted = 1'),
            'page'     => $page,
            'has_more' => count($rows) === $size,
        ));
        break;
    }

    /* 从回收站恢复一条评论 */
    case 'comment_restore': {
        require_panel();
        csrf_verify();
        $cid = param_int('id', 0);
        if ($cid <= 0) { fail(400, '提交的信息不完整或有误，请检查后重试'); }
        db_exec('UPDATE comments SET is_deleted = 0, deleted_by = 0 WHERE id = ?', array($workId));
        ok(null, '已恢复');
        break;
    }

    /* 从回收站彻底删除：指定 id 删单条，不带 id 则清空整个回收站 */
    case 'comment_purge': {
        require_panel();
        csrf_verify();
        $cid = param_int('id', 0);
        if ($cid > 0) {
            db_exec('DELETE FROM comment_votes WHERE comment_id = ?', array($workId));
            db_exec('DELETE FROM comments WHERE id = ? AND is_deleted = 1', array($workId));
            ok(null, '已彻底删除');
        }
        $n = (int)db_val('SELECT COUNT(*) FROM comments WHERE is_deleted = 1');
        db_exec('DELETE FROM comment_votes WHERE comment_id IN (SELECT id FROM comments WHERE is_deleted = 1)');
        db_exec('DELETE FROM comments WHERE is_deleted = 1');
        ok(array('purged' => $n), '回收站已清空');
        break;
    }

    /* 「Token 获取」用户脚本：直接 302 到源站，由浏览器自己取。
       以前由服务端取回再原样下发（因源站无 CORS，跨域下 download 属性会失效）——
       但「替访客取第三方内容再转发」正是代理行为，在共享主机上属高风险特征，故改为跳转。 */
    case 'userscript': {
        require_panel();
        header('Location: https://harbor-ljmr.upma.site/Token_acquisition.js', true, 302);
        exit;
    }

    /* ---------- 站点互通 ---------- */
    /* ---------- 关键文件完整性（sha256 + md5） ---------- */
    case 'integrity_state': {
        require_panel();
        $st  = json_decode((string)setting_get('integrity.state', ''), true);
        $man = integrity_manifest();
        ok(array(
            'state'     => is_array($st) ? $st : null,
            'manifest'  => array(
                'at'      => isset($man['at']) ? (string)$man['at'] : '',
                'version' => isset($man['version']) ? (string)$man['version'] : '',
                'count'   => isset($man['files']) && is_array($man['files']) ? count($man['files']) : 0,
            ),
            'harden'    => array(
                'count' => (int)setting_get('integrity.harden.count', 0),
                'last'  => (string)setting_get('integrity.harden.last', ''),
            ),
            'files'     => integrity_files(),
        ));
        break;
    }

    case 'integrity_scan': {
        require_panel();
        csrf_verify();
        $r = integrity_check();
        setting_set('integrity.state', json_encode(array(
            'ok' => $r['ok'], 'sig_ok' => $r['sig_ok'], 'at' => gmdate('Y-m-d H:i:s'),
            'bad' => array_slice($r['bad'], 0, 20), 'missing' => array_slice($r['missing'], 0, 20),
            'count' => $r['count'],
        ), JSON_UNESCAPED_UNICODE));
        app_log('integrity scan by panel: ' . ($r['ok'] ? 'ok' : 'mismatch'));
        ok($r);
        break;
    }

    /* ---------- 主题投稿目录：审核与额度（仅主管理员） ---------- */

    case 'theme_list': {
        require_panel();
        ok(ts_admin_list((string)param_str('status', 'pending'), trim((string)param_str('q', '')),
             param_int('page', 1), param_int('size', 20)));
        break;
    }

    case 'theme_get': {
        require_panel();
        ok(ts_one(param_int('id', 0), $ACTOR));
        break;
    }

    case 'theme_review': {
        require_panel();
        csrf_verify();
        $verdict = (string)param_str('verdict', '');
        $r = ts_review(param_int('id', 0), $verdict, (string)param_str('reason', ''), (int)$ACTOR['uid']);
        th_map_flush();
        app_log('theme review #' . param_int('id', 0) . ' → ' . $verdict . ' by ' . $ACTOR['username']);
        ok($r, '已处理');
        break;
    }

    case 'theme_quota': {
        require_panel();
        csrf_verify();
        $r = ts_set_quota(param_int('uid', 0), param_int('quota', 1));
        app_log('theme quota uid=' . $r['uid'] . ' → ' . $r['quota'] . ' by ' . $ACTOR['username']);
        ok($r, '额度已更新');
        break;
    }

    /* ---------- 临时节日主题：仅总管理员，单日生效 ---------- */
    case 'temp_list': {
        require_admin();
        require_panel();
        ok(array('items' => tf_list(), 'today' => tf_today(), 'max' => TF_MAX_ROWS));
        break;
    }

    case 'temp_add': {
        $ident = require_admin();
        require_panel();
        csrf_verify();
        $date = (string)param_str('date', tf_today());
        $r = tf_add($ident, (string)param_str('name', ''), $date, (string)param_str('json', ''));
        ok($r, '已添加，' . $date . ' 当天自动生效');
        break;
    }

    case 'temp_del': {
        require_admin();
        require_panel();
        csrf_verify();
        ok(tf_del(param_int('id', 0)), '已删除该临时主题');
        break;
    }

    /* ---------- 内测邀请码：管理员与副管理员都可管理 ---------- */

    case 'beta_list': {
        require_panel();
        ok(beta_invite_list(param_int('page', 1), param_int('size', 20)));
        break;
    }

    case 'beta_create': {
        require_panel();
        csrf_verify();
        $kind = (string)param_str('kind', 'rename');
        $uses = param_int('uses', 1);
        $uid  = param_int('uid', 0);
        $r = beta_invite_create($kind, $uses, $uid, (int)$ACTOR['uid']);
        app_log('beta invite created ' . $r['code'] . ' kind=' . $kind . ' uses=' . $uses
                . ' uid=' . $uid . ' by ' . $ACTOR['username']);
        ok($r, '邀请码已生成');
        break;
    }

    case 'beta_del': {
        require_panel();
        csrf_verify();
        $r = beta_invite_del(param_int('id', 0));
        app_log('beta invite deleted ' . $r['code'] . ' by ' . $ACTOR['username']);
        ok($r, '已撤销');
        break;
    }

    case 'peers_state': {
        require_panel();
        ok(array(
            'my_pubkey'  => peer_my_public(),
            'my_key_set' => peer_key_valid(peer_my_private()),
            'sodium'     => peer_crypto_ready(),
            'peers'      => db_all('SELECT id, name, base_url, pubkey, enabled, last_sync_at, last_status FROM peers ORDER BY id'),
        ));
        break;
    }
    case 'peer_save': {
        require_panel();
        $id   = (int)param_str('id');
        $name = trim(param_str('name'));
        $url  = rtrim(trim(param_str('base_url')), '/');
        $pk   = strtolower(trim(param_str('pubkey')));
        $en   = ((int)param_str('enabled', '1')) ? 1 : 0;
        if ($url === '' || !preg_match('#^https?://#i', $url)) { fail(400, '请填写 http(s) 开头的站点地址'); }
        if (!peer_key_valid($pk)) { fail(400, '公钥须为 64 位十六进制'); }
        if ($id > 0) {
            db_exec('UPDATE peers SET name = ?, base_url = ?, pubkey = ?, enabled = ? WHERE id = ?',
                array($name, $url, $pk, $en, $id));
        } else {
            db_exec('INSERT INTO peers (name, base_url, pubkey, enabled, created_at) VALUES (?, ?, ?, ?, ?)',
                array($name, $url, $pk, $en, now_utc()));
        }
        ok(array(), '已保存');
        break;
    }
    case 'peer_del': {
        require_panel();
        db_exec('DELETE FROM peers WHERE id = ?', array((int)param_str('id')));
        ok(array(), '已删除');
        break;
    }
    case 'peer_test': {
        require_panel();
        $peer = db_one('SELECT * FROM peers WHERE id = ? LIMIT 1', array((int)param_str('id')));
        if ($peer === null) { fail(404, '站点不存在'); }
        $r = peer_call($peer, 'hello');
        $m = isset($r['manifest']) && is_array($r['manifest']) ? $r['manifest'] : array();
        ok(array('tables' => count($m)), '连接正常，密钥校验通过');
        break;
    }
    case 'peer_sync': {
        require_panel();
        @set_time_limit(300);
        $res = peer_sync_all();
        ok(array('results' => $res), '互通完成');
        break;
    }

    case 'announce_get': {
        ok(array('content' => (string)db_val('SELECT content FROM announcements ORDER BY id ASC LIMIT 1')));
        break;
    }

    /* 公告保存 */
    case 'announce_set': {
        require_panel();
        csrf_verify();
        $c = trim(strip_invisible(nfc_normalize(param_str('content'))));
        if (mb_strlen($c, 'UTF-8') < 1) { fail(400, '公告不能为空'); }
        $c = mb_substr($c, 0, 512, 'UTF-8');
        $id = db_val('SELECT id FROM announcements ORDER BY id ASC LIMIT 1');
        if ($id === null) {
            if (oid_ready('announcements')) {
                db_insert('INSERT INTO announcements (content, oid, updated_at) VALUES (?, ?, UTC_TIMESTAMP())', array($c, oid_new('announcements')));
            } else {
                db_insert('INSERT INTO announcements (content, updated_at) VALUES (?, UTC_TIMESTAMP())', array($c));
            }
        } else {
            db_exec('UPDATE announcements SET content = ?, updated_at = UTC_TIMESTAMP() WHERE id = ?', array($c, (int)$id));
            db_exec('DELETE FROM announcements WHERE id <> ?', array((int)$id));   // 只保留一条，避免读取歧义
        }
        setting_set('announcement', $c);
        access_log_put('announce_set', 'announcement', mb_substr($c, 0, 120, 'UTF-8'), 'ok');
        ok(null, '公告已更新');
        break;
    }

    /* UID 反查：8 位 UID → 账号（可逆推校验） */
    case 'uid_resolve': {
        $r = uid_resolve(param_str('uid'));
        if (empty($r['ok'])) { fail(404, isset($r['error']) ? $r['error'] : '未找到'); }
        ok($r);
        break;
    }

    /* ---------- 副管理员（仅主管理员） ---------- */
    case 'subs': {
        $rows = db_admin_all('SELECT id, username, user_id, created_at FROM sub_admins ORDER BY id ASC');
        $items = array_map(function ($r) {
            $uid8 = '';
            try { $uid8 = (string)db_val('SELECT uid8 FROM users WHERE id = ? LIMIT 1', array((int)$r['user_id'])); } catch (Throwable $e) { /* 失败即降级：UID8 仅撞车时用于区分 */ }
            return array('id' => (int)$r['id'], 'username' => (string)$r['username'],
                'user_id' => (int)$r['user_id'], 'uid8' => $uid8,
                'created' => to_local((string)$r['created_at'], 'Y-m-d'));
        }, $rows);
        /* 豹子号池余量：池满后新副管理员自动改用普通 8 位 UID（身份与权限不受影响），
           这里只是把「还剩几个」如实报出来，免得加人时莫名其妙。 */
        $pool = uid_babao_pool();
        $used = 0;
        foreach ($pool as $cand) { if (uid_taken($cand, 0)) { $used++; } }
        ok(array(
            'items'       => $items,
            'babao_total' => count($pool),
            'babao_used'  => $used,
            'babao_left'  => max(0, count($pool) - $used),
        ));
        break;
    }

    case 'sub_add': {
        require_panel();
        csrf_verify();
        $r = subadmin_create(param_str('username'), param_str('secret'));
        $msg = (isset($r['mode']) && $r['mode'] === 'promoted')
            ? '已将现有用户「' . $r['username'] . '」升级为副管理员'
            : '副管理员「' . $r['username'] . '」已创建';
        ok($r, $msg);
        break;
    }

    /* 取消副管理员身份（降级为普通用户，保留全部数据） */
    case 'sub_demote': {
        require_panel();
        csrf_verify();
        $sid = param_int('id', 0);
        if (!subadmin_demote($sid)) { fail(404, '副管理员不存在'); }
        ok(null, '已取消其副管理员身份，账号与数据保留');
        break;
    }

    case 'sub_del': {
        require_panel();
        csrf_verify();
        $sid = param_int('id', 0);
        if (!subadmin_delete($sid)) { fail(404, '副管理员不存在'); }
        ok(null, '已删除该副管理员');
        break;
    }

    /* ---------- 违纪通报（仅主管理员）----------
       对用户一键通报：可勾选多条理由、补充说明，并可同时封停账号与访问 IP。
       被封者访问站点会被 302 到违纪界面，界面下方逐条列出理由，并带评论区。 */
    case 'disc_create': {
        require_admin();
        require_panel();
        csrf_verify();
        $ids = json_decode(param_str('user_ids', '[]'), true);
        $rs  = json_decode(param_str('reasons', '[]'), true);
        if (!is_array($ids)) { $ids = array(); }
        if (!is_array($rs))  { $rs = array(); }
        $note    = trim(strip_invisible(nfc_normalize(param_str('note', ''))));
        $banAcc  = param_int('ban_account', 1) === 1;
        $banIp   = param_int('ban_ip', 1) === 1;
        $banDays = (float)param_str('ban_days', '0');     // 支持小数天（如 0.5、1.5）；0 = 永久
        $purge   = param_int('purge', 0) === 1;           // 是否清理其评论 / 对话 / 图片
        try {
            $r = discipline_create($ids, $rs, $note, $banAcc, $banIp, (int)admin_uid(), $banDays, $purge);
        } catch (Throwable $e) {
            fail_raw(400, $e->getMessage());
        }
        $msg = '已通报 ' . (int)$r['created'] . ' 个用户';
        if ((int)$r['accounts_banned'] > 0) {
            $msg .= '，封停账号 ' . (int)$r['accounts_banned'] . ' 个（'
                  . ($banDays > 0 ? $banDays . ' 天后自动解除' : '永久') . '）';
        }
        if ((int)$r['ips_banned'] > 0) { $msg .= '，封禁 IP ' . (int)$r['ips_banned'] . ' 个'; }
        if ((int)$r['no_ip'] > 0)      { $msg .= '；其中 ' . (int)$r['no_ip'] . ' 个暂无可封的 IP，等其下次访问后再通报即可'; }
        if ($purge) {
            $msg .= '；已清理评论 ' . (int)$r['purged_comments'] . ' 条、对话 '
                  . (int)$r['purged_messages'] . ' 条、图片 ' . (int)$r['purged_images'] . ' 张';
        }
        ok($r, $msg);
        break;
    }

    case 'disc_list': {
        require_admin();
        require_panel();
        ok(discipline_list(max(1, param_int('page', 1)), 20));
        break;
    }

    /* 通报的二次设置：改理由 / 说明 / 封禁天数（重算解封时间）/ 解封 / IP 封禁开关 */
    case 'disc_update': {
        require_admin();
        require_panel();
        csrf_verify();
        $id = param_int('id', 0);
        $patch = array();
        if (param_str('set_reasons', '') === '1') {
            $rs = json_decode(param_str('reasons', '[]'), true);
            $patch['reasons'] = is_array($rs) ? $rs : array();
        }
        if (param_str('set_note', '') === '1')    { $patch['note'] = param_str('note', ''); }
        if (param_str('set_unban', '') === '1')   { $patch['unban'] = param_int('unban', 1) === 1; }
        if (param_str('set_days', '') === '1')    { $patch['ban_days'] = (float)param_str('ban_days', '0'); }
        if (param_str('set_ip', '') === '1')      { $patch['ip_banned'] = param_int('ip_banned', 1) === 1; }
        if (!$patch) { fail(400, '没有要修改的内容'); }
        try {
            $row = discipline_update($id, $patch);
        } catch (Throwable $e) {
            fail_raw(400, $e->getMessage());
        }
        ok(array(
            'id'        => (int)$row['id'],
            'reasons'   => discipline_reasons_of($row),
            'note'      => (string)($row['note'] ?? ''),
            'banned'    => (int)$row['banned'] === 1,
            'ban_days'  => (float)$row['ban_days'],
            'ban_until' => $row['ban_until'] === null ? '' : to_local((string)$row['ban_until']),
            'ip_banned' => (int)$row['ip_banned'] === 1,
            'user_count' => discipline_user_count((int)$row['user_id']),
        ), '已更新该通报');
        break;
    }

    case 'disc_delete': {
        require_admin();
        require_panel();
        csrf_verify();
        if (!discipline_delete(param_int('id', 0))) { fail(404, '通报不存在'); }
        ok(null, '已撤销该通报，账号与 IP 一并解封');
        break;
    }

    case 'disc_reasons': {
        require_admin();
        require_panel();
        ok(array('items' => discipline_reasons()));
        break;
    }

    case 'disc_reasons_set': {
        require_admin();
        require_panel();
        csrf_verify();
        $list = json_decode(param_str('items', '[]'), true);
        discipline_reasons_set(is_array($list) ? $list : array());
        ok(array('items' => discipline_reasons()), '理由清单已保存');
        break;
    }

    default:
        fail(400, '这个操作暂不支持，请刷新页面后再试');
}
