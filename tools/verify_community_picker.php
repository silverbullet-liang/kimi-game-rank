<?php
/**
 * 社区「搜用户 → 选用户 → 分页看作品」自检（不联网）
 * 跑法：php tools/verify_community_picker.php
 *
 * 覆盖面：候选请求体的关键词/用户两条分支、分页游标兼容、
 *         用户字段归一化、两个后端入口与两个前端页面的接线。
 */
declare(strict_types=1);

define('APP_ROOT', dirname(__DIR__));
require dirname(__DIR__) . '/app/feed_client.php';

$pass = 0; $fail = 0;
function ok(string $name, bool $cond) {
    global $pass, $fail;
    $cond ? $pass++ : $fail++;
    printf("%s %s\n", $cond ? 'OK  ' : 'FAIL', $name);
}

/* ---------- 请求体分支 ---------- */
$p = kimi_candidate_payload('小游戏', '', '', 10);
ok('关键词搜索带 query', isset($p['query']) && $p['query'] === '小游戏');
ok('关键词搜索不带 userId', !isset($p['userId']) && !isset($p['category']));
ok('关键词搜索带 pageSize', isset($p['pageSize']) && $p['pageSize'] === 10);

$p = kimi_candidate_payload('', 'tok-2', 'u-123', 10);
ok('按作者取作品走 USER_PUBLISH', isset($p['category']) && $p['category'] === 'FEED_CATEGORY_USER_PUBLISH');
ok('按作者取作品带 userId', isset($p['userId']) && $p['userId'] === 'u-123');
ok('按作者取作品透传分页游标', isset($p['pageToken']) && $p['pageToken'] === 'tok-2');
ok('按作者取作品不带 query', !isset($p['query']));
ok('publish 分类名正确', kimi_feed_category('publish') === 'FEED_CATEGORY_USER_PUBLISH');

/* ---------- 分页游标兼容 ---------- */
ok('游标：nextPageToken', kimi_next_token(array('nextPageToken' => 'a')) === 'a');
ok('游标：_nextPageToken', kimi_next_token(array('_nextPageToken' => 'b')) === 'b');
ok('游标：pageToken', kimi_next_token(array('pageToken' => 'c')) === 'c');
ok('游标：缺失返回空串', kimi_next_token(array()) === '');
ok('游标：空值返回空串', kimi_next_token(array('nextPageToken' => '')) === '');

/* ---------- 用户归一化 ---------- */
$u = kimi_normalize_user(array('userId' => 'u1', 'name' => '小叶', 'avatarImage' => array('url' => 'https://x/y.png')));
ok('用户 ID 映射', $u['user_id'] === 'u1');
ok('用户昵称映射', $u['name'] === '小叶');
ok('用户头像映射', $u['avatar'] === 'https://x/y.png');
$u2 = kimi_normalize_user(array('name' => '无 ID'));
ok('缺 userId 回落空串', $u2['user_id'] === '');

/* ---------- 后端入口接线 ---------- */
$admin = (string)file_get_contents(dirname(__DIR__) . '/api/admin.php');
$submit = (string)file_get_contents(dirname(__DIR__) . '/api/submit.php');
ok('控制面板有 community_users 动作', strpos($admin, "case 'community_users'") !== false);
ok('控制面板接受 user_id', strpos($admin, "param_str('user_id'") !== false);
ok('控制面板调用用户搜索', strpos($admin, 'kimi_search_users(') !== false);
ok('公开提交有 community_users 动作', strpos($submit, "'community_users'") !== false);
ok('公开提交接受 user_id', strpos($submit, "param_str('user_id'") !== false);
ok('公开提交调用公共候选函数', strpos($submit, 'kimi_candidate_items(') !== false);

/* ---------- 前端接线 ---------- */
$panel = (string)file_get_contents(dirname(__DIR__) . '/assets/js/src/pages/panel.js');
$sjs = (string)file_get_contents(dirname(__DIR__) . '/assets/js/src/pages/submit.js');
ok('面板有按作者切换', strpos($panel, 'data-mode="user"') !== false);
ok('面板请求用户列表', strpos($panel, "api('admin', 'community_users'") !== false);
ok('面板作品列表带 user_id', strpos($panel, 'user_id: selectedUser ? selectedUser.user_id') !== false);
ok('面板保留作品搜索', strpos($panel, 'data-mode="work"') !== false);
ok('提交页有按作者切换', strpos($sjs, 'data-mode="user"') !== false);
ok('提交页请求用户列表', strpos($sjs, "api('submit', 'community_users'") !== false);
ok('提交页作品列表带 user_id', strpos($sjs, 'user_id: selectedUser ? selectedUser.user_id') !== false);
ok('提交页保留作品搜索', strpos($sjs, 'data-mode="work"') !== false);
ok('提交页有分页按钮', strpos($sjs, "id=\"sbMore\"") !== false);

printf("\n通过 %d / 失败 %d\n", $pass, $fail);
exit($fail > 0 ? 1 : 0);
