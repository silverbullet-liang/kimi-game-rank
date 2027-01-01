<?php
/**
 * 密钥池（示例）
 * ------------------------------------------------------------
 * 复制为 config/api_keys.php 后填入你自己的 Key。
 * ⚠️ config/api_keys.php 已在 .gitignore 中——切勿提交真实 Key。
 *
 * 请求时 round-robin 轮询取用；失败自动切下一个，连续失败进入短冷却。
 */
declare(strict_types=1);

return array(
    'endpoint'   => 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
    'model'      => 'glm-4-flash',       // 免费模型，支持 web_search 联网工具
    'enable_web_search' => true,         // 联网搜索：tools 里以 web_search.search_query 传入当前提问
    'cooldown'   => 60,                  // 单 key 失败冷却秒数

    /* 智谱 Key 池：可放多个，轮询使用。格式形如 {id}.{secret} */
    'keys' => array(
        'YOUR_ZHIPU_API_KEY_1',
        'YOUR_ZHIPU_API_KEY_2',
    ),

    /* OpenRouter：免费文本模型 */
    'openrouter' => array(
        'base'            => 'https://openrouter.ai/api/v1',
        'key'             => 'YOUR_OPENROUTER_API_KEY',
        'site_quota'      => 50,      // 全站每日次数；以 API 返回的 limit 优先，失败时用此值兜底
        'per_user_daily'  => 2,       // 每人每日次数
        'title'           => 'kimi游戏榜',
        'reasoning'       => 'low',   // 统一思考等级
        'timeout'         => 90,
    ),

    /* 排障工具口令：check.php / selfcheck.php / mimecheck.php / diag.php 的访问口令，
       形如 /check.php?k=<debug_key>。留空或删除本项 = 这些工具完全不可访问。
       请改成一段随机字符串，不要用容易猜到的词。 */
    'debug_key' => 'CHANGE_ME_DEBUG_KEY',
    /* Cloudflare Turnstile：登录 / 注册的人机验证。
       sitekey 是公开值（会下发到前端）；secret 只在本文件，用于服务端校验。
       未填 secret 时本站会关闭人机验证并在日志里告警，绝不会因此锁死登录。 */
    'turnstile' => array(
        'sitekey' => '',
        'secret'  => '',
    ),

    /* UAPI（uapis.cn）：IP 归属地、OCR、图片/文本审核、天气、智能搜索。
       key 留空 = 匿名访客额度（每月 1500 积分）；填了归属账号。
       控制台可给 key 设 IP 白名单——带上白名单外的 IP 会被 403 拒绝，
       本站遇到这种情况会自动降级匿名重试，不会因此不可用。 */
    'uapis' => array(
        'enabled' => 1,
        'base'    => 'https://uapis.cn/api/v1',
        'key'     => '',
    ),

    /* OCR.Space：免费的图片文字识别，图片审核的 OCR 第一顺位。
       默认 demo key 限速且仅供测试；到 https://ocr.space/ocrapi/freekey 领个人 Key 后替换。 */
    'ocr_space' => array(
        'key'      => 'helloworld',
        'language' => 'chs',
        'engine'   => 2,
    ),

    /* Cloudflare 边缘 0-hits 熔断（Global API Key + 雁阵规则集） */
    'cf_edge' => array(
        'global_key'  => '',
        'email'       => '',
        'zone_id'     => '',
        'ruleset_id'  => '',
        'rule_302_id' => '',
        'rule_301_id' => '',
        'main_host'   => 'kimi-game-rank.de5.net',
        'static_url'  => 'https://kimi-game.gicp.fun/',
    ),

);
