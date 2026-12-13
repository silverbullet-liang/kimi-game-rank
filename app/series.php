<?php
/**
 * 作品实体（series）、版本与分支
 * ------------------------------------------------------------
 * works 一行 = 一次发布（版本）；work_series = 作品本身（series_key 永不变）。
 * 归并流程：分词 → 候选检索 → 规则/模型判定 → 并入已有系列或新建分支。
 *
 * 规则优先级：管理员锁定 > 强规则（作者/哈希）> 模型判定。
 */
declare(strict_types=1);

define('SERIES_CAND_LIMIT', 12);

/* ============================================================
 * 基础
 * ============================================================ */

function series_key_new(): string
{
    return 'W' . strtoupper(substr(bin2hex(random_bytes(5)), 0, 10));
}

/** 去掉注释后的代码指纹：sha256 + md5（96 位十六进制） */
function series_code_hash(string $html): string
{
    if ($html === '') { return ''; }
    $code = preg_replace('#<!--.*?-->#s', ' ', $html);
    $code = preg_replace('#/\*.*?\*/#s', ' ', (string)$code);
    $code = preg_replace('#(?<!:)//[^\n]*#', ' ', (string)$code);
    $code = preg_replace('/\s+/', ' ', (string)$code);
    $code = trim((string)$code);
    if ($code === '') { return ''; }
    return hash('sha256', $code) . hash('md5', $code);
}

function series_link_host(string $url): string
{
    $h = parse_url($url, PHP_URL_HOST);
    return is_string($h) ? mb_strtolower($h, 'UTF-8') : '';
}

/**
 * 标题分词：优先用 DeepSeek tokenizer 的离线分词结果（storage/series_tokens.json），
 * 未收录的标题退回规则分词，并记入待补算清单。
 */
function series_tokens(string $s): array
{
    $t = bpe_tokens($s, 32);
    if (!$t) { return series_tokens_rule($s); }
    /* 过滤版本号与无检索价值的词，保留实词 */
    $stop = array('游戏', '作品', '一个', '我的', '全新', '更新', '版本', '小游戏',
                  '最终', '正式', '测试', '版', 'demo', 'the', 'and', 'v');
    $out = array();
    foreach ($t as $x) {
        $lx = mb_strtolower($x, 'UTF-8');
        if (in_array($lx, $stop, true)) { continue; }
        if (preg_match('/^[0-9.]+$/', $x)) { continue; }
        if (preg_match('/^[a-z]$/', $lx)) { continue; }
        $out[] = $x;
        if (count($out) >= SERIES_CAND_LIMIT) { break; }
    }
    return $out;
}

/** 规则分词（词表缺失时的极端兜底）：中文二元组 + 英文单词 */
function series_tokens_rule(string $s): array
{
    $s = mb_strtolower($s, 'UTF-8');
    $s = preg_replace('/v?\d+(\.\d+)+|第[0-9一二三四五六七八九十百]+版|最终版|正式版|测试版/iu', ' ', $s);
    $stop = array('游戏', '作品', '一个', '我的', '全新', '更新', '版本', '小游戏', 'demo', 'the', 'and');
    preg_match_all('/[\x{4e00}-\x{9fa5}]{2,}|[a-z][a-z0-9_]{1,}/u', (string)$s, $m);
    $out = array();
    foreach ($m[0] as $t) {
        $t = trim($t);
        if ($t === '' || mb_strlen($t, 'UTF-8') < 2) { continue; }
        if (in_array($t, $stop, true)) { continue; }
        $out[$t] = true;
        /* 4 字以上再切二元组，提高召回 */
        if (preg_match('/^[\x{4e00}-\x{9fa5}]{4,}$/u', $t)) {
            $len = mb_strlen($t, 'UTF-8');
            for ($i = 0; $i + 2 <= $len; $i++) {
                $g = mb_substr($t, $i, 2, 'UTF-8');
                if (!in_array($g, $stop, true)) { $out[$g] = true; }
            }
        }
    }
    return array_slice(array_keys($out), 0, 12);
}

/* ============================================================
 * 候选检索
 * ============================================================ */

/** 按 token 找相似作品（返回 works 行 + series 信息） */
function series_candidates(array $item, array $tokens): array
{
    if (!$tokens) { return array(); }
    $where = array();
    $args  = array();
    foreach (array_slice($tokens, 0, SERIES_CAND_LIMIT) as $t) {
        $where[] = 'w.title LIKE ?';
        $args[]  = '%' . $t . '%';
    }
    $sql = 'SELECT w.id, w.community_id, w.title, w.author_name, w.intro, w.total_score, w.series_id,
                   w.content_hash, w.link_host, w.html_url,
                   s.series_key, s.title AS series_title, s.root_id, s.relation, s.series_locked
              FROM works w LEFT JOIN work_series s ON s.id = w.series_id
             WHERE (' . implode(' OR ', $where) . ')
             ORDER BY w.total_score DESC
             LIMIT 20';
    try {
        return db_all($sql, $args);
    } catch (Throwable $e) {
        app_log('series_candidates failed: ' . $e->getMessage());
        return array();
    }
}

/* ============================================================
 * 模型判定
 * ============================================================ */

function series_prompt(): string
{
    return <<<'TXT'
你是作品去重与分支审核员。用户会给你一条「新提交的作品」，以及若干「库里已有的相似作品」。

判断新提交与哪一个已有作品的关系：
1. none：库里没有同一作品，按新作品收录。
2. update：同一作者的同一个作品的新版本（改了内容、修了 bug、加了关卡等）。
3. fork：另一个人基于某个已有作品做的二创/衍生/换皮（即使标题相同或几乎相同）。

判断依据：标题相似度、作者是否同一人、简介与更新说明、版本号措辞、发布者与原作者是否一致。
注意：标题相同不等于同一作品；作者不同且内容有改动，通常应判 fork。

只输出一个 JSON 对象，不要输出 Markdown 或其他文字：
{"match":"none|update|fork","target":0,"version":"","confidence":0.0,"reason":"20字以内"}
- target：命中的已有作品序号（从 1 开始），none 时为 0
- version：能看出版本号时填写（如 v1.2、第 3 版），看不出留空
- confidence：0~1
TXT;
}

function series_ai_judge(array $item, array $cands): array
{
    $lines = array();
    $lines[] = '【新提交】';
    $lines[] = '标题：' . (string)$item['title'];
    $lines[] = '作者：' . (string)$item['author_name'];
    $lines[] = '简介：' . mb_substr((string)(isset($item['intro']) ? $item['intro'] : ''), 0, 200, 'UTF-8');
    if (!empty($item['body'])) { $lines[] = '正文：' . mb_substr((string)$item['body'], 0, 200, 'UTF-8'); }
    $lines[] = '';
    $lines[] = '【已有作品】';
    $i = 0;
    foreach ($cands as $c) {
        $i++;
        $lines[] = $i . '. 标题：' . (string)$c['title']
            . ' ｜ 作者：' . (string)$c['author_name']
            . ' ｜ 简介：' . mb_substr((string)$c['intro'], 0, 50, 'UTF-8')
            . ' ｜ 分数：' . (int)$c['total_score'];
        if ($i >= SERIES_CAND_LIMIT) { break; }
    }
    $raw = '';
    try {
        $r = zhipu_chat(array(
            array('role' => 'system', 'content' => series_prompt()),
            array('role' => 'user', 'content' => implode("\n", $lines)),
        ), 'glm-4-flash');
        $raw = isset($r['text']) ? (string)$r['text'] : '';
    } catch (Throwable $e) {
        app_log('series_ai failed: ' . $e->getMessage());
    }
    $s = trim($raw);
    $i1 = strpos($s, '{');
    $i2 = strrpos($s, '}');
    if ($i1 === false || $i2 === false || $i2 <= $i1) {
        return array('match' => 'none', 'target' => 0, 'version' => '', 'confidence' => 0.0, 'reason' => '模型未能判定');
    }
    $j = json_decode(substr($s, $i1, $i2 - $i1 + 1), true);
    if (!is_array($j)) {
        return array('match' => 'none', 'target' => 0, 'version' => '', 'confidence' => 0.0, 'reason' => '解析失败');
    }
    $m = isset($j['match']) ? strtolower(trim((string)$j['match'])) : 'none';
    if (!in_array($m, array('none', 'update', 'fork'), true)) { $m = 'none'; }
    return array(
        'match'      => $m,
        'target'     => isset($j['target']) ? (int)$j['target'] : 0,
        'version'    => isset($j['version']) ? mb_substr(trim((string)$j['version']), 0, 32, 'UTF-8') : '',
        'confidence' => isset($j['confidence']) ? max(0.0, min(1.0, (float)$j['confidence'])) : 0.0,
        'reason'     => isset($j['reason']) ? mb_substr(trim((string)$j['reason']), 0, 60, 'UTF-8') : '',
    );
}

/* ============================================================
 * 建系 / 并入 / 分支
 * ============================================================ */

function series_create(array $item, string $relation = 'original', int $parentId = 0, string $version = ''): int
{
    $key = series_key_new();
    $now = now_utc();
    $sid = db_insert(
        'INSERT INTO work_series (series_key, title, author_name, author_user_id, category, origin,
                root_id, parent_id, relation, score_best, score_latest, like_num, collect_num, stat_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        array(
            $key, mb_substr((string)$item['title'], 0, 255, 'UTF-8'), mb_substr((string)$item['author_name'], 0, 64, 'UTF-8'),
            '', (string)(isset($item['category']) ? $item['category'] : 'game'),
            (string)(isset($item['author_source']) && $item['author_source'] === 'external' ? 'external' : 'kimi'),
            $parentId, $relation,
            (int)(isset($item['total_score']) ? $item['total_score'] : 0),
            (int)(isset($item['total_score']) ? $item['total_score'] : 0),
            (int)(isset($item['like_num']) ? $item['like_num'] : 0),
            (int)(isset($item['collect_num']) ? $item['collect_num'] : 0),
            $now, $now, $now,
        )
    );
    /* 根节点：原创为自己；分支取父的根 */
    $root = $sid;
    if ($parentId > 0) {
        $pr = db_val('SELECT root_id FROM work_series WHERE id = ?', array($parentId));
        $root = $pr !== null && (int)$pr > 0 ? (int)$pr : $parentId;
        db_exec('UPDATE work_series SET fork_count = fork_count + 1 WHERE id = ?', array($parentId));
    }
    db_exec('UPDATE work_series SET root_id = ? WHERE id = ?', array($root, $sid));
    return $sid;
}

/**
 * 把一条 works 归入某个 series（并记录版本信息）。
 * $html 用于计算内容指纹；同一 community_id 幂等。
 */
function series_attach(int $workId, array $item, string $html = '', bool $useAi = true): int
{
    $row = db_one('SELECT id, community_id, title, author_name, intro, series_id, total_score, like_num, collect_num FROM works WHERE id = ?', array($workId));
    if (!$row) { return 0; }
    if ((int)$row['series_id'] > 0) { return (int)$row['series_id']; }

    $item['title']       = isset($item['title']) ? $item['title'] : (string)$row['title'];
    $item['author_name'] = isset($item['author_name']) ? $item['author_name'] : (string)$row['author_name'];
    $item['intro']       = isset($item['intro']) ? $item['intro'] : (string)$row['intro'];
    $item['total_score'] = (int)$row['total_score'];
    $item['like_num']    = (int)$row['like_num'];
    $item['collect_num'] = (int)$row['collect_num'];

    $hash = series_code_hash($html);
    $host = series_link_host((string)(isset($item['html_url']) ? $item['html_url'] : ''));
    $tokens = series_tokens((string)$item['title']);
    $cands  = series_candidates($item, $tokens);

    $sid = 0;
    $kind = 'new';
    $version = '';
    $reason = '';
    $pending = false;

    if ($cands) {
        $judge = $useAi
            ? series_ai_judge($item, $cands)
            : array('match' => 'none', 'target' => 0, 'version' => '', 'confidence' => 0.0, 'reason' => '未调用模型');
        $pick  = null;
        if ($judge['target'] > 0 && isset($cands[$judge['target'] - 1])) {
            $pick = $cands[$judge['target'] - 1];
        }
        /* 强规则：内容指纹相同 → 同作者判更新，不同作者判分支 */
        if ($pick === null && $hash !== '') {
            foreach ($cands as $c) {
                if ((string)$c['content_hash'] === $hash) { $pick = $c; break; }
            }
            if ($pick !== null) {
                $judge['match'] = ((string)$pick['author_name'] === (string)$item['author_name']) ? 'update' : 'fork';
                $judge['reason'] = '内容指纹相同';
            }
        }
        /* 四证据校正：作者 / 地址 host / 内容指纹 / 模型 */
        if ($pick !== null) {
            $authorDiff = mb_strtolower((string)$pick['author_name'], 'UTF-8') !== mb_strtolower((string)$item['author_name'], 'UTF-8');
            $hostDiff   = ($host !== '' && (string)$pick['link_host'] !== '' && $host !== (string)$pick['link_host']);
            $hashDiff   = ($hash !== '' && (string)$pick['content_hash'] !== '' && $hash !== (string)$pick['content_hash']);
            $locked     = ((int)$pick['series_locked'] === 1);

            if ($authorDiff) {
                /* 作者不同：只有模型明确判二创才算分支；
                   判「更新」或「无相似」都可能是搬运/冒用，转「待确认作者」，既不并入也不上榜 */
                if ($judge['match'] === 'fork') {
                    /* 二创：新建分支 */
                } elseif ($locked) {
                    $pending = true;
                    $judge['reason'] = '作者不同，系列已锁定，待确认';
                } else {
                    $pending = true;
                    $wasUpdate = ($judge['match'] === 'update');
                    $judge['match'] = 'none';
                    $judge['reason'] = $wasUpdate ? '作者不同，疑似搬运，待确认原作者' : '标题相似但作者不同，待确认原作者';
                }
            } elseif (!$hashDiff && !$hostDiff) {
                $judge['match'] = 'update';
                $judge['reason'] = '作者、地址与内容均一致';
            } elseif ($locked) {
                $judge['match'] = 'update';
                $judge['reason'] = '系列已由管理员锁定';
            }
        }
        if ($pick !== null && $judge['match'] === 'update') {
            $sid = (int)$pick['series_id'];
            $kind = 'update';
            $version = $judge['version'];
            $reason = $judge['reason'];
        } elseif ($pick !== null && $judge['match'] === 'fork') {
            $parentSid = (int)$pick['series_id'];
            /* 分支挂在父系列的根上，保证多级 fork 的树形 */
            $sid = series_create($item, 'fork', $parentSid, $judge['version']);
            $kind = 'fork';
            $version = $judge['version'];
            $reason = $judge['reason'];
        }
    }

    if ($sid <= 0) {
        $sid = series_create($item, 'original', 0, '');
        $kind = 'new';
        $reason = '未命中相似作品';
    }

    if ($pending) {
        /* 待确认作者：作品照建一条独立档案，但不上榜，等确认归属后再放出 */
        db_exec(
            "UPDATE works SET series_id = ?, release_kind = 'move', version_label = '', version_source = 'community',
                    content_hash = ?, link_host = ?, is_current = 1,
                    is_hidden = 1, author_claimed = 0, author_kind = 'other', author_note = ?
              WHERE id = ?",
            array($sid, $hash, $host, mb_substr('自动归并待确认：' . $reason, 0, 255, 'UTF-8'), $workId)
        );
    } else {
        db_exec(
            'UPDATE works SET series_id = ?, release_kind = ?, version_label = ?, version_source = ?,
                    content_hash = ?, link_host = ?, is_current = 1 WHERE id = ?',
            array($sid, $kind, (string)$version, $kind === 'update' && $version !== '' ? 'ai' : 'community',
                  $hash, $host, $workId)
        );
    }
    series_refresh($sid);
    return $sid;
}

/** 重算系列的聚合指标（分数、fork 数、社区数据） */
function series_refresh(int $sid)
{
    if ($sid <= 0) { return; }
    try {
        $agg = db_one(
            'SELECT MAX(total_score) AS best, AVG(total_score) AS avg_score,
                    SUM(like_num) AS lk, SUM(collect_num) AS cl, MAX(updated_at) AS at
               FROM works WHERE series_id = ? AND is_hidden = 0',
            array($sid)
        );
        $fork = (int)db_val('SELECT COUNT(*) FROM work_series WHERE parent_id = ? AND merged_into = 0', array($sid));
        db_exec(
            'UPDATE work_series SET score_best = ?, score_latest = ?, like_num = ?, collect_num = ?,
                    fork_count = ?, stat_at = ?, updated_at = UTC_TIMESTAMP() WHERE id = ?',
            array(
                (int)(isset($agg['best']) ? $agg['best'] : 0),
                (int)round((float)(isset($agg['avg_score']) ? $agg['avg_score'] : 0)),
                (int)(isset($agg['lk']) ? $agg['lk'] : 0),
                (int)(isset($agg['cl']) ? $agg['cl'] : 0),
                $fork,
                (string)(isset($agg['at']) ? $agg['at'] : now_utc()),
                $sid,
            )
        );
    } catch (Throwable $e) {
        app_log('series_refresh failed: ' . $e->getMessage());
    }
}

/** 历史数据批量归并：每次处理一批未归入系列的作品（只用强规则，不调模型） */
function series_backfill(int $limit = 20): array
{
    $limit = max(1, min(100, $limit));
    $rows = db_all('SELECT id FROM works WHERE series_id = 0 ORDER BY id ASC LIMIT ' . $limit);
    $n = 0;
    foreach ($rows as $r) {
        try { series_attach((int)$r['id'], array(), '', false); $n++; }
        catch (Throwable $e) { app_log('series_backfill failed: ' . $e->getMessage()); }
    }
    $left = (int)db_val('SELECT COUNT(*) FROM works WHERE series_id = 0');
    return array('done' => $n, 'left' => $left);
}

/* ============================================================
 * 读取：版本与分支
 * ============================================================ */

function series_releases(int $sid, int $limit = 5): array
{
    $rows = db_all(
        'SELECT id, community_id, title, images, version_label, release_kind, created_at, updated_at, total_score, is_hidden
           FROM works WHERE series_id = ? ORDER BY COALESCE(updated_at, created_at) DESC LIMIT ' . max(1, min(200, $limit)),
        array($sid)
    );
    $out = array();
    foreach ($rows as $r) {
        $imgs = json_decode((string)$r['images'], true);
        $out[] = array(
            'id'            => (int)$r['id'],
            'community_id'  => (string)$r['community_id'],
            'title'         => (string)$r['title'],
            'cover'         => is_array($imgs) && isset($imgs[0]) ? (string)$imgs[0] : '',
            'version'       => (string)$r['version_label'],
            'kind'          => (string)$r['release_kind'],
            'score'         => (int)$r['total_score'],
            'hidden'        => (int)$r['is_hidden'] === 1,
            'time'          => to_local((string)(isset($r['updated_at']) && $r['updated_at'] ? $r['updated_at'] : $r['created_at']), 'Y-m-d'),
        );
    }
    return $out;
}

function series_forks(int $sid, int $limit = 5): array
{
    $rows = db_all(
        'SELECT s.id, s.series_key, s.title, s.author_name, s.score_best, s.fork_count, s.relation,
                (SELECT w.id FROM works w WHERE w.series_id = s.id AND w.is_hidden = 0 ORDER BY w.total_score DESC LIMIT 1) AS work_id
           FROM work_series s
          WHERE s.parent_id = ? AND s.merged_into = 0
          ORDER BY s.score_best DESC LIMIT ' . max(1, min(50, $limit)),
        array($sid)
    );
    $out = array();
    foreach ($rows as $r) {
        $out[] = array(
            'series_key' => (string)$r['series_key'],
            'title'      => (string)$r['title'],
            'author'     => (string)$r['author_name'],
            'score'      => (int)$r['score_best'],
            'forks'      => (int)$r['fork_count'],
            'work_id'    => (int)$r['work_id'],
        );
    }
    return $out;
}

function series_by_work(int $workId): array
{
    $row = db_one('SELECT series_id FROM works WHERE id = ?', array($workId));
    if (!$row || (int)$row['series_id'] <= 0) { return array(); }
    $sid = (int)$row['series_id'];
    $s = db_one('SELECT * FROM work_series WHERE id = ?', array($sid));
    if (!$s) { return array(); }
    $parent = (int)$s['parent_id'] > 0 ? db_one('SELECT series_key, title, author_name, score_best FROM work_series WHERE id = ?', array((int)$s['parent_id'])) : null;
    return array(
        'series'   => $s,
        'releases' => series_releases($sid, 5),
        'forks'    => series_forks($sid, 5),
        'parent'   => $parent,
    );
}
