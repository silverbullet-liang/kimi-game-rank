<?php
/**
 * 鸣谢榜：把反馈清单换算成分数与名次。
 *
 * 计分口径（公开在页面上，任何人都能自己算一遍）：
 *   P1        = 5     主流程不可用 / 安全与数据一致性
 *   P1/P2     = 5     两类叠加，按重的一类算
 *   P2        = 3     功能异常、数据不可信
 *   P3        = 1.5   体验与建议
 *   P4        = 0.5   明确排到最后
 *   质询/待定 = 1     待量化、信息不足
 *
 * 每人把条目权重相加 → 最高分者固定 100 → 其余 = 自己权重 / 最高权重 × 100，保留一位小数。
 * 站长本人自提的条目不进榜（自己鸣谢自己没有意义）。
 */
declare(strict_types=1);

/** 严重程度 → 权重 */
function thanks_sev_weight(string $sev): float
{
    $map = array(
        'P1' => 5.0, 'P1/P2' => 5.0, 'P1/非缺陷' => 3.0,
        'P2' => 3.0, 'P2/P3' => 3.0, 'P2（预防）' => 3.0,
        'P3' => 1.5, 'P3/P4' => 1.5,
        'P4' => 0.5,
    );
    return isset($map[$sev]) ? $map[$sev] : 1.0;   // 质询、待量化、待定、信息不足
}

/**
 * 反馈清单（编号 / 标题 / 严重程度 / 贡献人）。
 * 贡献人写成规范昵称，同一人的不同写法在这里归一。
 */
function thanks_issues(): array
{
    return array(
        array('id' => 'BUG-001', 'title' => '扫码组件在某些网络下加载不出来', 'sev' => 'P2', 'who' => array('Leaf', '9876')),
        array('id' => 'BUG-002', 'title' => '已退出的设备仍显示为在线', 'sev' => 'P1/P2', 'who' => array('Leaf')),
        array('id' => 'BUG-003', 'title' => '反馈框建议支持 Enter 直接发送', 'sev' => 'P3', 'who' => array('Leaf')),
        array('id' => 'REQ-004', 'title' => '希望调整副管理员权限', 'sev' => 'P3', 'who' => array('Leaf')),
        array('id' => 'BUG-005', 'title' => '评分排序与预期不符', 'sev' => 'P2', 'who' => array('Fiona')),
        array('id' => 'BUG-006', 'title' => '人机验证通过后页面卡死、提示太技术化', 'sev' => 'P2', 'who' => array('FPrsaeer-goto1891')),
        array('id' => 'REQ-007', 'title' => '建议做版本庆典纪念', 'sev' => 'P3', 'who' => array('Fiona')),
        array('id' => 'BUG-008', 'title' => '人机验证在同一页面反复弹窗', 'sev' => 'P1', 'who' => array('Goose', 'lty', '9876')),
        array('id' => 'BUG-011', 'title' => '旧内核缺少 replaceChildren 导致渲染失效', 'sev' => 'P2', 'who' => array('大型讨伐85367728')),
        array('id' => 'Q-012', 'title' => '反复登录退出是否累积残留', 'sev' => '质询', 'who' => array('小李v')),
        array('id' => 'BUG-013', 'title' => '官方 AI 无法联网搜索', 'sev' => 'P2', 'who' => array('小李v')),
        array('id' => 'REQ-014', 'title' => '用户名特殊字符校验是否过激', 'sev' => 'P3', 'who' => array('小李v')),
        array('id' => 'Q-015', 'title' => '服务端渲染每请求实时计算缺缓存', 'sev' => 'P2', 'who' => array('小李v')),
        array('id' => 'BUG-016', 'title' => '注册绑邮箱可被枚举出账号是否存在', 'sev' => 'P2', 'who' => array('小李v')),
        array('id' => 'Q-017', 'title' => '审计日志同步写库、指纹重复哈希', 'sev' => '待量化', 'who' => array('小李v')),
        array('id' => 'Q-018', 'title' => '空捕获吞异常，排障无据可查', 'sev' => '质询', 'who' => array('小李v')),
        array('id' => 'REQ-019', 'title' => '增加登录排队与准入控制', 'sev' => 'P3', 'who' => array('Fiona')),
        array('id' => 'INF-001', 'title' => '会话伪造／权限提升／数据覆盖的疑点', 'sev' => '待定', 'who' => array('小李v')),
        array('id' => 'BUG-020', 'title' => '提交作品后提示「页面不存在」，需刷新重新搜索才能看到', 'sev' => 'P2', 'who' => array('OhShare')),
        array('id' => 'REQ-021', 'title' => '作品上传额度只有两次，希望扩充', 'sev' => 'P3', 'who' => array('OhShare')),
        array('id' => 'BUG-022', 'title' => '远程登出其他设备时，本机也被一起登出', 'sev' => 'P1/P2', 'who' => array('Leaf')),
        array('id' => 'BUG-023', 'title' => '榜单排名数字不在圆圈正中', 'sev' => 'P3', 'who' => array('Leaf')),
        array('id' => 'BUG-024', 'title' => '控制面板访问排行加载慢，反复重算重排序', 'sev' => 'P2', 'who' => array('Leaf')),
    );
}

/** 展示用名称（清单里的原始写法 → 规范昵称） */
function thanks_display_names(): array
{
    return array(
        'Leaf' => 'Leaf🍃（mc小叶）',
        '小李v' => '小李v',
        '9876' => '9876',
        'Goose' => 'Goose',
        'lty' => 'lty',
        'Fiona' => 'Fiona',
        'FPrsaeer-goto1891' => 'FPrsaeer-goto1891',
        '大型讨伐85367728' => '大型讨伐85367728',
        'OhShare' => 'OhShare',
    );
}

/** 榜单：按分数降序，最高者 100 */
function thanks_board(): array
{
    $issues = thanks_issues();
    $names  = thanks_display_names();

    $acc = array();
    foreach ($issues as $it) {
        $w = thanks_sev_weight((string)$it['sev']);
        foreach ($it['who'] as $key) {
            if (!isset($acc[$key])) {
                $acc[$key] = array('key' => $key, 'name' => isset($names[$key]) ? $names[$key] : $key,
                                   'count' => 0, 'weight' => 0.0, 'items' => array());
            }
            $acc[$key]['count']++;
            $acc[$key]['weight'] += $w;
            $acc[$key]['items'][] = array('id' => (string)$it['id'], 'title' => (string)$it['title'],
                                          'sev' => (string)$it['sev'], 'w' => $w);
        }
    }

    $max = 0.0;
    foreach ($acc as $p) { if ($p['weight'] > $max) { $max = $p['weight']; } }

    $rows = array_values($acc);
    foreach ($rows as $i => $p) {
        $rows[$i]['score'] = $max > 0 ? round($p['weight'] / $max * 100, 1) : 0.0;
    }
    usort($rows, function ($a, $b) {
        if ($a['score'] !== $b['score']) { return $a['score'] < $b['score'] ? 1 : -1; }
        if ($a['weight'] !== $b['weight']) { return $a['weight'] < $b['weight'] ? 1 : -1; }
        return strcmp((string)$a['name'], (string)$b['name']);
    });
    foreach ($rows as $i => $p) {
        $rows[$i]['rank'] = $i + 1;
        $rows[$i]['weight'] = round($p['weight'], 1);
    }

    return array(
        'people'  => $rows,
        'max'     => round($max, 1),
        'total'   => count($issues),
        'weights' => array('P1' => 5, 'P2' => 3, 'P3' => 1.5, 'P4' => 0.5, '质询与待定' => 1),
    );
}
