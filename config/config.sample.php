<?php
/**
 * 主配置文件（示例）
 * ------------------------------------------------------------
 * 复制为 config.php 并填写你自己的连接参数。
 * ⚠️ 本文件只需填「数据库」与「站点」两段；其余密钥由 install.php 自动生成写入。
 */
declare(strict_types=1);

return array(

    /* ---------- 数据库：主库 ----------
     * ssl 设为 true 可启用 TLS 加密连接（云数据库强制 TLS 时使用）；
     * ssl_ca 可填 CA 证书路径（留空自动使用内置 config/isrgrootx1.pem 或系统根证书），
     * ssl_verify 建议保持 true（校验服务器证书链）。 */
    'db' => array(
        'host'      => '127.0.0.1',
        'port'      => 3306,
        'name'      => 'kimi_rank',
        'user'      => 'root',
        'pass'      => '',
        'charset'   => 'utf8mb4',
        'ssl'       => false,
        'ssl_ca'    => '',
        'ssl_verify'=> true,
    ),

    /* ---------- 数据库：管理员凭证库（独立库，物理分离） ---------- */
    'db_admin' => array(
        'host'      => '127.0.0.1',
        'port'      => 3306,
        'name'      => 'kimi_admin_sec',
        'user'      => 'root',
        'pass'      => '',
        'charset'   => 'utf8mb4',
        'ssl'       => false,
        'ssl_ca'    => '',
        'ssl_verify'=> true,
    ),

    /* ---------- 数据库备份目标（控制面板「备份到数据库」） ----------
     * 在控制面板点「立即备份到数据库」时，把源库数据直接写入下面填写的目标数据库。
     *  · sources：要备份的源库，填一个或两个 —— 'db'（主库）/ 'db_admin'（管理员凭证库）
     *  · targets：目标库，最多两个；type 支持 mysql 或 sqlite，两者可混用
     *      mysql  需填 host / port / db（库名）/ user / pass
     *      sqlite 需填 path（服务器上的路径；相对路径以站点根目录为基准）
     *  · 每次备份会先 DROP 再重建目标库里与源库同名的表，目标库其他表不受影响
     *  · 目标 MySQL 库不能与源库是同一个库（会被拒绝）；targets 留空则不启用该功能
     */
    'backup_db' => array(
        'sources' => array('db', 'db_admin'),
        'targets' => array(
            // 目标一：MySQL 备份库
            array(
                'label'   => 'MySQL 备份库',
                'type'    => 'mysql',
                'host'    => '127.0.0.1',
                'port'    => 3306,
                'db'      => 'kimi_rank_backup',
                'user'    => 'root',
                'pass'    => '',
                'charset' => 'utf8mb4',
            ),
            // 目标二：SQLite 备份文件（不需要就把这一项删掉）
            array(
                'label' => 'SQLite 备份',
                'type'  => 'sqlite',
                'path'  => '/home/your-account/kimi_rank_backup.sqlite',
            ),
        ),
    ),

    /* ---------- 站点 ---------- */
    'site' => array(
        'name'        => 'kimi游戏榜',
        'url'         => 'https://your-domain.com',   // 不带结尾斜杠
        'timezone'    => 'Asia/Shanghai',              // 仅展示层；库内全 UTC
        'force_https' => true,
    ),

    /* ---------- Cloudflare 安全盾（源站保护，可通过配置关闭） ----------
     * 作用：只接受经过 Cloudflare 的请求，直连源站一律拒绝。
     * 原理：CF 侧用 Transform Rule 或 Worker 注入一个私有头（下面的 secret），
     *       这个值只有 CF 与本站知道；客户端直连时伪造不出来，所以一秒钟被挡在门外。
     * 关闭方式：enabled 改 false 即可（或把 secret 清空，模块会自动失效并在日志留痕）。
     *
     * hosts 的含义：只在这些域名上生效。主站填自有域名，镜像站留空 ——
     *              一份代码两个站，镜像站天然不启用这套盾。
     * allow 的含义：放行的路径前缀（定时任务、站点互通端点等，它们不打 CF）。
     * deny  的含义：拒绝方式 —— errors404（伪装成 404）/ suspend（伪装成站点已停用）/ http404（直接 404）。
     */
    'cf_shield' => array(
        'enabled' => true,
        'hosts'   => array('your-domain.example'),
        'secret'  => '',                       /* 接入 CF 后填入随机长串（与 CF 侧注入头一致） */
        'header'  => 'HTTP_X_ORIGIN_AUTH',
        'mode'    => 'enforce',                /* enforce = 拦截；observe = 只记录不拦（灰度用） */
        'deny'    => 'suspend',
        'allow'   => array('cron.php', 'api/peer.php'),
    ),


    /* ---------- 站点互通（多站互为镜像） ---------- */
    'peers' => array(
        // 本站私钥：64 位十六进制（32 字节）。留空则互通功能整体不可用。
        // 生成命令：openssl rand -hex 32
        'private_key'   => '',
        // 需要一并互通的 settings 键（默认不同步任何设置；密钥类键永不互通）
        'sync_settings' => array(),

        // 对端站点：几个站点就列几条。已知的那条填上，其余留空即可（留空的不生效）。
        // 全部留空也行，改在控制面板「站点互通」里增删。每个对端只要：地址 + 公钥。
        'sites' => array(
            array('name' => '', 'base_url' => '', 'pubkey' => ''),   // 站点一（已知的填这里）
            array('name' => '', 'base_url' => '', 'pubkey' => ''),   // 站点二（留空）
            array('name' => '', 'base_url' => '', 'pubkey' => ''),   // 站点三（留空）
        ),
    ),

    /* ---------- 密钥（install.php 生成后自动回填，请勿手改） ---------- */
    /* ---------- Cloudflare 挑战层（Managed / Interactive Challenge） ----------
     * 与 cf_shield 是两件事：安全盾管「谁能连到源站」，挑战层管「连到了的人要先过哪一关」。
     * 这里的取值只描述「CF 侧应当有哪些规则」，真正的规则建在 Cloudflare 控制台 / API，
     * 本段是唯一口径：tools/cf_rules.php 会按这里的值生成可直接粘贴的规则清单。
     *
     * enabled   —— 关闭这一段 = CF 侧应当删除对应挑战规则（站点本身不受影响）
     * bots_skip —— 已验证的搜索引擎与监控机器人跳过挑战。必须为 true，
     *              否则爬虫会被反复挑战，站点在搜索引擎里彻底消失。
     * auth      —— 注册与登录接口：managed / interactive / off
     * probe     —— 探测路径（/probe/* 之类）：managed / interactive / off
     * write_api —— 其余写接口：managed / interactive / off
     * exclude   —— 不套挑战的路径前缀（流式 AI、对话、互通、定时任务等，被挑战会直接断流）
     * rate_limit—— 单 IP 每分钟超过多少次后出挑战；action 同上；0 表示不限速
     */
    'cf_challenge' => array(
        'enabled'    => true,
        'bots_skip'  => true,
        'auth'       => 'off',            /* 必须 off：CF 挑战会拦掉 XHR，注册登录由 Turnstile 把关 */
        'probe'      => 'interactive',    /* interactive = Interactive Challenge */
        'write_api'  => 'off',            /* 同上：写接口一律不在 CF 层挑战 */
        'exclude'    => array('/api/ai', '/api/lobby', '/api/peer', '/api/monitor'),
        /* 免费版限速只接受 block，period 只能是 10 秒、mitigation 只能是 10 秒 */
        'rate_limit' => array('requests' => 200, 'period' => 10, 'mitigation' => 10, 'action' => 'block'),
    ),

    'secrets' => array(
        'rc4_key'      => '',   // RC4 密钥（admin密钥sha256 + md5(1970101) + sha256(jgybhjhjh:jji) + 512位随机串）
        'aes_key'      => '',   // AES 密钥（100 位随机）
        'cron_key'     => '',   // 定时同步 key
    ),

    /* ---------- 管理员账户（预置） ---------- */
    'admin' => array(
        'username' => 'admin',
        // 原始密钥文本（sha256 之前）；install.php 会写入管理员库
        'secret_raw' => '',   // 安装时由 install.php 生成真实值，示例留空
    ),

    /* ---------- AI 用量限额 ---------- */
    'ai_limits' => array(
        'daily_tokens'   => 100000,
        'monthly_tokens' => 3000000,
        'per_minute'     => 6,      // 登录用户每分钟调用上限
        /* 开启「深度思考」时改用这个思考型模型（默认模型 glm-4-flash 不支持思考）。
           需确保你的 API Key 有该模型权限；不支持时系统会自动去掉思考参数重试。 */
        'lobby_tool_rounds' => 1,   // 世界对话 @官方AI 的工具轮次上限（0 = 不调用工具）
        'lobby_tool_max'    => 2,   // 世界对话每轮最多执行的工具数
        'think_model'    => 'glm-4-flash',
        'fallback_model' => 'glm-4-flash',
    ),

    /* ---------- 操作频次 ---------- */
    'rate_limits' => array(
        'per_minute' => 50,      // 每位用户（管理员除外）每分钟最多操作次数
    ),

    /* ---------- 安全 ---------- */
    'security' => array(
        'token_ttl'        => 604800,   // 登录 token 有效期（秒，7 天滑动）
        'guest_token_ttl'  => 86400,    // 游客 token 有效期（24h）
        'api_per_minute'   => 120,      // 单 IP 每分钟的 API 请求上限（超限 429 锁 30 秒），防裸脚本打穿源站
        'trusted_proxies'  => array(),  // 受信反向代理网段；留空=只信 REMOTE_ADDR（推荐）
        'login_max_fails'  => 5,        // 同一 IP 在锁定时长内的失败次数上限
        'login_account_max_fails' => 8, // 同一账号在锁定时长内的失败次数上限（跨 IP 累计）
        'login_lock_time'  => 600,      // 锁定时长（秒）
        'fail_delay_us'    => array(60000, 180000),  // 失败随机延迟区间（微秒）
        'request_guard'    => 1,        // 写操作同源校验 + 幂等去重 + 页面安全头；0=全关（排障用）
        'allowed_origins'  => array(),  // 额外信任的来源（如独立前端域名）；镜像站通常无需填
        'dev_online_min'   => 15,       // 设备「在线」判定窗口（分钟）
        'dev_recent_hours' => 24,       // 设备「最近活跃」判定窗口（小时）
    ),

    /* ---------- 链接守卫（发送前的本地初筛） ---------- */
    'link_guard' => array(
        'block_text' => 1,   // 文本消息命中可疑域名时是否拦截；0=只对图片生效
    ),

    'adblock' => array(
        /* 规则源：按顺序尝试，第一个成功的即采用。留空则用内置默认源。 */
        'sources' => array(
            'https://adguardteam.github.io/AdGuardSDNSFilter/Filters/filter.txt',
            'https://ghproxy.net/https://raw.githubusercontent.com/AdguardTeam/AdGuardSDNSFilter/master/Filters/filter.txt',
        ),
    ),

    /* ---------- 熔断（整站冻结，需人工恢复） ----------
     * 只按请求数判定会被慢速绕开，也容易误伤正常高峰；实际判定是
     * 「速率 × 异常信号」组合（撞库 / 管理接口探测 / 批量注册）。
     * rate      每分钟请求数阈值（达到后需要有异常信号才冻结）
     * rate_hard 硬阈值（达到即冻结，默认 rate 的两倍）
     * 站点在正常高峰若被误冻，先上调 rate；调试期可建 storage/breaker.off 关闭。 */
    'breaker' => array(
        'on'        => 1,
        'rate'      => 1200,
        'rate_hard' => 2400,
        'daily'     => 10000,   /* 每日 PHP 请求预算（主机日配额 50,000 的保守换算，0 关闭） */
        'win_reg'   => 20,      /* 10 分钟内注册类 POST 次数上限（11·14 注水型，0 关闭） */
        'win_admin' => 60,      /* 10 分钟内管理接口调用次数上限（11·3 入侵型，0 关闭） */
        'win_del'   => 20,      /* 10 分钟内删除类操作次数上限（11·3 批量删除型，0 关闭） */
    ),

    /* ---------- 雁阵（Yanzhen）边缘防护上报 ----------
     * on 是否上报；url 填 Worker 的 /eb32/site 地址；site_id 与 key
     * 必须与 Worker KV yz:config 中 sites 一项一致。不填则不上报。 */
    'yanzhen' => array(
        'on'       => 0,
        'url'      => '',
        'site_id'  => 1,
        'key'      => '',
    ),

    /* ---------- 液态玻璃 ---------- */
    'glass' => array(
        'default_mode'  => 'css',      // css | webgl
        'default_accent' => 'blue-purple', // blue-purple | ios-colorful | custom
    ),

    /* ---------- 内容审核 ---------- */
    'moderation' => array(
        'enabled' => 1,                // 发送前审核总开关
        // 违规程度分级（10 档制）的处置阈值：误判偏多就上调，漏放偏多就下调。
        // 实测标尺：正常寒暄≈1–2，对作品的差评≈3–4，轻度粗鲁≈5，人身攻击≈6–7。
        'jev_reject_level' => 5.5,     // 达到该档位即拦截
        'jev_flag_level'   => 4.5,     // 达到该档位放行，但在内容旁标注「可能有恶意」
        'jev_sarcasm_level' => 0.95,   // 阴阳怪气 / 讽刺概率达到该值，同样标注（仍放行）
        'jev_inject_prob'   => 0.85,   // 提示词注入的判定概率；命中只标注、不拦截
        'jev_inject_benign' => 0.50,   // 「纯技术讨论」概率达到该值即视为讨论，不标注
    ),
);
