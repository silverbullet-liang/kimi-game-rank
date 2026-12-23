<?php
/**
 * 应用引导：加载配置与全部核心库，统一初始化。
 * 所有入口（index.php / api/*.php / cron.php）都先 require 本文件。
 */
declare(strict_types=1);

define('APP_ROOT', dirname(__DIR__));
define('APP_VERSION', '26.12.24.1');

if (!file_exists(APP_ROOT . '/config/config.php')) {
    http_response_code(500);
    exit('未安装：请先访问 install.php');
}

/* ---------- 致命错误兜底：把裸 500 变成可读诊断页 ---------- */
register_shutdown_function(function () {
    $e = error_get_last();
    if ($e === null) { return; }
    if (!in_array($e['type'], array(E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR), true)) { return; }
    if (headers_sent()) { return; }
    http_response_code(500);
    header('Content-Type: text/html; charset=utf-8');
    $msg  = htmlspecialchars($e['message'], ENT_QUOTES, 'UTF-8');
    $file = htmlspecialchars($e['file'], ENT_QUOTES, 'UTF-8');
    echo '<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
       . '<body style="font-family:-apple-system,sans-serif;background:#f6f7f9;padding:28px">'
       . '<div style="max-width:640px;margin:0 auto;background:#fff;border:1px solid #e3e5e8;border-radius:12px;padding:24px">'
       . '<h2 style="margin:0 0 10px;color:#c62a2f;font-size:18px">启动失败 · 诊断信息</h2>'
       . '<p style="margin:0 0 8px"><b>' . $msg . '</b></p>'
       . '<p style="margin:0;color:#666;font-size:13px">' . $file . ' : 第 ' . $e['line'] . ' 行</p>'
       . '<p style="margin:14px 0 0;color:#999;font-size:12px">将本页截图发送给开发者即可修复；修复后此页自动消失。</p>'
       . '</div></body>';
});

/* ---------- PHP 运行环境预检（InfinityFree 等主机关闭 display_errors 时仍可读） ---------- */
if (!function_exists('mb_strlen')) {
    http_response_code(500);
    header('Content-Type: text/html; charset=utf-8');
    exit('<body style="font-family:sans-serif;background:#f6f7f9;padding:28px"><div style="max-width:640px;margin:0 auto;background:#fff;border:1px solid #e3e5e8;border-radius:12px;padding:24px"><h2 style="color:#c62a2f;font-size:18px;margin:0 0 10px">缺少 mbstring 扩展</h2><p>请到主机面板将 PHP 版本切换为 7.4+（mbstring 默认启用），或启用 mbstring 扩展后刷新。</p></div>');
}

$APP_CONFIG = require APP_ROOT . '/config/config.php';

/* ---------- 永久拒绝名单：比熔断更早，命中直接 403 ---------- */
require_once APP_ROOT . '/app/blocklist.php';
blk_guard();

/* ---------- Cloudflare 安全盾：只接受经过 CF 的请求，直连源站一律拒绝 ----------
 * 必须放在连接数据库之前 —— 它只读请求头与配置，被挡的请求不进业务逻辑、不耗配额。
 * 通过后会把 CF-Connecting-IP 记为真实客户端 IP，供 client_ip() 采用。 */
require_once APP_ROOT . '/app/cf_shield.php';
require_once APP_ROOT . '/app/cf_challenge.php';
cf_shield_guard(isset($APP_CONFIG['cf_shield']) && is_array($APP_CONFIG['cf_shield'])
    ? $APP_CONFIG['cf_shield'] : array());

/* ---------- 流量看门：请求量异常时先出维护页，避免整站被主机停掉 ----------
 * 必须放在连库之前 —— 熔断期间不加载数据库，也不跑迁移与后台任务。
 * storage/breaker.off 存在则永不熔断（调试用）。 */
require_once APP_ROOT . '/app/yanzhen.php';
require_once APP_ROOT . '/app/breaker.php';
brk_guard();


/* ---------- 时区与错误 ---------- */
date_default_timezone_set('UTC');            // 库内全 UTC，展示层再转本地
mb_internal_encoding('UTF-8');

ini_set('display_errors', '0');
ini_set('log_errors', '1');
ini_set('error_log', APP_ROOT . '/storage/logs/php_error.log');
error_reporting(E_ALL);

/* ---------- 加载核心库 ---------- */
require_once APP_ROOT . '/app/db.php';
require_once APP_ROOT . '/app/helpers.php';
require_once APP_ROOT . '/app/request_guard.php';   /* 同源校验 / 幂等去重 / 页面安全头 */
require_once APP_ROOT . '/app/avatar.php';   /* 头像：5×5 identicon + 唯一键 */
require_once APP_ROOT . '/app/oid.php';
require_once APP_ROOT . '/app/monitor.php';
require_once APP_ROOT . '/app/mon_srv.php';
require_once APP_ROOT . '/app/theme.php';   /* 内置主题 JSON 的服务端首屏渲染 */
require_once APP_ROOT . '/app/theme_json.php';
require_once APP_ROOT . '/app/theme_submit.php';
require_once APP_ROOT . '/app/beta.php';   /* 内测邀请码 */
require_once APP_ROOT . '/app/temp_festival.php';   /* 临时节日主题：仅管理员，单日生效 */
require_once APP_ROOT . '/app/theme_honour.php';
require_once APP_ROOT . '/app/crypto.php';
require_once APP_ROOT . '/app/scoring.php';
require_once APP_ROOT . '/app/corpus.php';
require_once APP_ROOT . '/app/auth.php';
require_once APP_ROOT . '/app/feed_client.php';
require_once APP_ROOT . '/app/uapis.php';   /* UAPI 聚合服务：IP / OCR / 图片与文本审核 / 天气 / 搜索 */
require_once APP_ROOT . '/app/ocr_space.php';   /* OCR.Space：免费 OCR，先用它省钱 */
require_once APP_ROOT . '/app/zhipu.php';
require_once APP_ROOT . '/app/openrouter.php';
require_once APP_ROOT . '/app/captcha.php';
require_once APP_ROOT . '/app/captcha_chess.php';   /* 五子棋降级验证（主通道 20 秒无响应时） */
require_once APP_ROOT . '/app/image_audit.php';
require_once APP_ROOT . '/app/jev.php';
require_once APP_ROOT . '/app/email.php';
require_once APP_ROOT . '/app/email_code.php';
require_once APP_ROOT . '/app/works_cat.php';
require_once APP_ROOT . '/app/recat.php';
require_once APP_ROOT . '/app/reclassify.php';   /* 分区判定：面板预览与批量重判共用同一套 */
require_once APP_ROOT . '/app/moderation.php';
require_once APP_ROOT . '/app/lunar.php';
require_once APP_ROOT . '/app/festival.php';
require_once APP_ROOT . '/app/chat_media.php';
require_once APP_ROOT . '/app/lobby_ai.php';
require_once APP_ROOT . '/app/lobby_mention.php';   /* @ 提及：真实用户检索 + 消息内提及解析 */
require_once APP_ROOT . '/app/backup.php';
require_once APP_ROOT . '/app/backup_db.php';
require_once APP_ROOT . '/app/link_smart.php';
require_once APP_ROOT . '/app/relink.php';
require_once APP_ROOT . '/app/score_recalc.php';
require_once APP_ROOT . '/app/link_guard.php';
require_once APP_ROOT . '/app/panel.php';   /* 控制面板二次认证：会话判定与指纹 */
require_once APP_ROOT . '/app/upload_guard.php';
require_once APP_ROOT . '/app/integrity.php';
require_once APP_ROOT . '/app/siteinfo.php';
require_once APP_ROOT . '/app/works_list.php';
require_once APP_ROOT . '/app/seo.php';
require_once APP_ROOT . '/app/thanks.php';
require_once APP_ROOT . '/app/web_search.php';
require_once APP_ROOT . '/app/works_tool.php';
require_once APP_ROOT . '/app/works_tool_extra.php';
require_once APP_ROOT . '/app/works_tool_loop.php';
require_once APP_ROOT . '/app/chat_meta.php';
require_once APP_ROOT . '/app/author.php';
require_once APP_ROOT . '/app/bpe.php';
require_once APP_ROOT . '/app/series.php';
require_once APP_ROOT . '/app/canary.php';
require_once APP_ROOT . '/app/bili.php';
require_once APP_ROOT . '/app/docs_tool.php';
require_once APP_ROOT . '/app/checkin.php';
require_once APP_ROOT . '/app/uid.php';
require_once APP_ROOT . '/app/ip_lookup.php';
require_once APP_ROOT . '/app/discipline.php';
require_once APP_ROOT . '/app/devices.php';
require_once APP_ROOT . '/app/qr_login.php';   /* 扫码登录：一次性短票据 */
require_once APP_ROOT . '/app/peer_crypto.php';
require_once APP_ROOT . '/app/peer_sync.php';
require_once APP_ROOT . '/app/audit.php';
require_once APP_ROOT . '/app/gate.php';   /* 访问准入：命中 IP 池的来源强制人机验证 */
require_once APP_ROOT . '/app/sentinel.php';   /* 多维哨兵：单来源速率 / 管理接口探测 / 登录撞库 */
require_once APP_ROOT . '/app/migrate.php';
require_once APP_ROOT . '/app/autoinstall.php';

/* ---------- 自动初始化：首次访问零操作完成建表/密钥/管理员 ---------- */
try {
    auto_install();
} catch (Throwable $e) {
    http_response_code(500);
    header('Content-Type: text/html; charset=utf-8');
    $msg = htmlspecialchars($e->getMessage(), ENT_QUOTES, 'UTF-8');
    exit('<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        . '<body style="font-family:-apple-system,sans-serif;background:#f6f7f9;padding:28px">'
        . '<div style="max-width:680px;margin:0 auto;background:#fff;border:1px solid #e3e5e8;border-radius:12px;padding:24px">'
        . '<h2 style="margin:0 0 10px;color:#c62a2f;font-size:18px">自动初始化未完成</h2>'
        . '<p style="margin:0 0 10px;line-height:1.7">' . $msg . '</p>'
        . '<p style="margin:0;color:#999;font-size:12px">修复后刷新本页即可自动完成剩余步骤。</p>'
        . '</div></body>');
}

/* ---------- 数据库结构自动迁移（首次访问即升级） ---------- */
try {
    run_migrations();
} catch (Throwable $e) {
    app_log('migration error: ' . $e->getMessage());
}

/* ---------- 服务端请求指标采集（P2）：迁移完成后启动 ---------- */
try { mon_srv_init(); } catch (Throwable $e) { /* 静默，绝不影响主流程 */ }

/* ---------- 互通站点：把 config 里已填好的对端登记进列表（留空的跳过） ---------- */
try { peer_seed_from_config(); } catch (Throwable $e) { app_log('peer seed: ' . $e->getMessage()); }

/* ---------- 违纪封禁：API 一律拒绝 ----------
 * 被通报封停的账号或来源，前端会整体锁在封禁通知界面；这里做后端兜底：
 * 除违纪界面自身所需的白名单接口外，所有 API 直接拒绝。
 * 页面入口（index.php）不在此列 —— 否则连封禁通知都显示不出来。
 * 管理员与副管理员永不因此被拦。 */
if (is_api_request()) {
    try {
        if (function_exists('discipline_visitor_blocked') && discipline_visitor_blocked()) {
            $__api = basename((string)(isset($_SERVER['SCRIPT_FILENAME']) ? $_SERVER['SCRIPT_FILENAME'] : ''));
            if (!in_array($__api, array('start.php', 'auth.php', 'discipline.php'), true)) {
                json_out(403, '账号已被封停，暂时无法使用本站功能');
            }
        }
    } catch (Throwable $e) {
        app_log('discipline api guard failed: ' . $e->getMessage());
    }
}

/* ---------- 频率闸门：单 IP 每分钟的 API 请求上限 ----------
 * 防的是「过了 CF 仍能打的裸脚本」把共享主机的入口进程打光，
 * 那类压力在监控里表现为大量 520 / 508，而不是 4xx。
 * 阈值 120/分钟：正常一屏 6–10 个请求，留十余倍余量；
 * 超限锁 30 秒并返回 429，不弹验证 —— XHR 完不成挑战，弹了等于报错。
 * 只对 api/ 下的请求计数，页面请求不受影响。 */
if (is_api_request() && PHP_SAPI !== 'cli') {
    try {
        op_window_guard('rq_' . substr(discipline_ip_hash(client_ip()), 0, 24),
            (int)cfg('security.api_per_minute', 120), 60, 30);
    } catch (Throwable $e) { app_log('req gate: ' . $e->getMessage()); }
}

/* ---------- 访问准入：命中 IP 池的来源强制人机验证 ----------
 * 放在违纪守卫之后 —— 账号已被封停的先去看封禁通知，不必再过一道验证。
 * 命中即拦：API 返回 403（前端据此刷新出验证页），页面直接渲染验证页。
 * 注意：请求走到这里，主机已经记了一次 hit，这道闸门不减少配额消耗，
 * 挡的是裸脚本与批量抓取。 */
try { sen_guard(); } catch (Throwable $e) { app_log('sentinel failed: ' . $e->getMessage()); }

try { gate_guard(); } catch (Throwable $e) { app_log('gate guard failed: ' . $e->getMessage()); }

/* ---------- 设备活跃与操作痕迹：给「登录设备」的风险判据供数 ----------
 * ① 只要令牌有效就把这台设备补登记进列表（10 分钟节流）——升级前就已登录的会话、
 *    登录时没带上设备标识的会话，都会在下一次请求里自动出现，不必重新登录。
 * ② 写请求记一次业务操作（5 分钟节流），供「有没有任何操作」判据使用。
 * 两处都按 dev_owner_uid 换算，管理员不再被漏掉。device.php 自身不计。 */
if (is_api_request() && PHP_SAPI !== 'cli' && function_exists('dev_ensure')) {
    try {
        $__m = isset($_SERVER['REQUEST_METHOD']) ? strtoupper((string)$_SERVER['REQUEST_METHOD']) : 'GET';
        $__f = basename(isset($_SERVER['SCRIPT_FILENAME']) ? (string)$_SERVER['SCRIPT_FILENAME'] : '');
        $__id = current_identity();
        if ($__id !== null) {
            $__uid = function_exists('dev_owner_uid') ? dev_owner_uid($__id) : (int)$__id['uid'];
            if ($__uid > 0) {
                /* 包括 device.php 自己：打开「我的」页时先把本机补登记，列表里立刻就能看到它 */
                dev_ensure($__uid, bearer_token());
                if ($__m !== 'GET' && $__f !== 'device.php') { dev_op_touch($__uid); }
            }
        }
    } catch (Throwable $e) { /* 失败即降级：本请求的附加启动任务跳过，下轮再试 */ }
}

/* ---------- 全局异常兜底 ---------- */
set_exception_handler(function ($e) {
    $ref = function_exists('err_code') ? err_code() : 'E' . gmdate('ymd');
    app_log('EXCEPTION ' . $ref . ': ' . get_class($e) . ': ' . $e->getMessage()
        . ' @ ' . $e->getFile() . ':' . $e->getLine());
    /* 给用户一句话 + 编号；原文只留在日志里 */
    $msg = function_exists('friendly_error')
        ? friendly_error($e) . '（编号 ' . $ref . '）'
        : '服务刚刚打了个盹，请稍后重试（编号 ' . $ref . '）';
    if (is_api_request()) {
        json_out(500, $msg);
    }
    http_response_code(500);
    exit($msg);
});

/* ---------- 存储自清理（约 2% 请求抽样；失败不阻断请求） ---------- */
try { if (function_exists('storage_gc')) { storage_gc(); } }
catch (Throwable $e) { if (function_exists('app_log')) { app_log('tick storage_gc: ' . $e->getMessage()); } }

/* ---------- 跳转链接重识别（抽检已上线作品，识别出跳转页的换成真实地址；失败不阻断请求） ---------- */
try { if (function_exists('works_relink_tick')) { works_relink_tick(); } }
catch (Throwable $e) { if (function_exists('app_log')) { app_log('tick relink: ' . $e->getMessage()); } }

/* ---------- 评分体系自动重算（评分版本变更后自动全量重算；未变更时零开销） ---------- */
try { if (function_exists('score_recalc_tick_if_due')) { score_recalc_tick_if_due(); } }
catch (Throwable $e) { if (function_exists('app_log')) { app_log('tick recalc: ' . $e->getMessage()); } }

/* ---------- 关键文件完整性：低频抽样校验（默认 10 分钟一次） ----------
   只记录与告警：文件被改动不会让站点停摆，但会在日志与控制面板上立刻可见。 */
if (php_sapi_name() !== 'cli' && function_exists('integrity_tick')) {
    try { integrity_tick(); }
    catch (Throwable $e) { if (function_exists('app_log')) { app_log('tick integrity: ' . $e->getMessage()); } }
}

/* ---------- 会话（仅用于管理面板二次认证等短状态） ---------- */
/* 监测上报接口不需要会话：它在匿名状态下被高频调用，而共享主机的
   session GC 目录（/php_sessions）常无权限，每次 GC 都会写一条 warning。 */
$__noSess = (bool)preg_match('#/api/monitor\.php$#', (string)($_SERVER['SCRIPT_NAME'] ?? ''));
if (!$__noSess && session_status() !== PHP_SESSION_ACTIVE && php_sapi_name() !== 'cli') {
    session_name('kimgr_sess');
    // PHP 7.0 兼容：使用旧版参数签名；SameSite 通过 ini 尽力设置（7.3+ 生效，低版本忽略）
    @ini_set('session.cookie_samesite', 'Lax');
    session_set_cookie_params(0, '/', '', is_https(), true);
    session_start();
}
