-- ============================================================
--  Kimi游戏榜 数据库结构  v1.0
--  MySQL 5.5+ / utf8mb4
--  说明：install.php 会自动执行本文件（主库）；管理员凭证库单独建。
-- ============================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ------------------------------------------------------------
-- 用户表
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `users` (
  `id`              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `username`        VARCHAR(64)  NOT NULL COMMENT 'NFC 归一化后的原始用户名（展示用）',
  `username_norm`   VARCHAR(64)  NOT NULL COMMENT '唯一性规整值（去空格/空白/不可打印）',
  `role`            ENUM('user','admin','subadmin') NOT NULL DEFAULT 'user' COMMENT '身份（徽章/权限）',
  `uid8`            CHAR(8)      NULL COMMENT '8 位可逆 UID（管理员/副管理员为豹子号）',
  `password_hash`   VARCHAR(255) NOT NULL COMMENT 'PBKDF2(md5->sha256+utc->pbkdf2) 链路结果',
  `salt`            VARCHAR(64)  NOT NULL COMMENT '每用户随机盐',
  `registered_at`   DATETIME     NOT NULL COMMENT '注册时间 UTC，参与密码链路',
  `is_banned`       TINYINT(1)   NOT NULL DEFAULT 0,
  `is_deleted`      TINYINT(1)   NOT NULL DEFAULT 0 COMMENT '账号已注销（软删除）',
  `deleted_at`      DATETIME     NULL,
  `avatar_img`      VARCHAR(128) NOT NULL DEFAULT '',
  `settings`        TEXT         NULL COMMENT 'JSON：notify/ip_record/glass_mode/theme/accent',
  `last_login_at`   DATETIME     NULL,
  `created_at`      DATETIME     NOT NULL COMMENT '系统写入时间 UTC',
  `theme_quota`     INT          NOT NULL DEFAULT 1 COMMENT '主题投稿额度（0=禁止，正整数=份数，999999=不限）',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_username_norm` (`username_norm`),
  UNIQUE KEY `uk_uid8` (`uid8`),
  KEY `idx_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户';

-- ------------------------------------------------------------
-- 用户访问记录
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `user_visits` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`    INT UNSIGNED NOT NULL,
  `ip_masked`  VARCHAR(64)  NOT NULL COMMENT '脱敏 IP：前三字符+后两字符',
  `location`   VARCHAR(128) NOT NULL DEFAULT '' COMMENT '归属地（展示用，由下面三列拼成）',
  `country`    VARCHAR(32)  NOT NULL DEFAULT '' COMMENT '国家/地区',
  `province`   VARCHAR(32)  NOT NULL DEFAULT '' COMMENT '省份',
  `city`       VARCHAR(32)  NOT NULL DEFAULT '' COMMENT '城市',
  `created_at` DATETIME     NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_user_time` (`user_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户访问记录';

-- ------------------------------------------------------------
-- IP 归属地缓存（降第三方 QPS）
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `ip_cache` (
  `ip_hash`    CHAR(64)     NOT NULL COMMENT 'sha256(ip)',
  `ip_masked`  VARCHAR(64)  NOT NULL,
  `payload`    TEXT         NOT NULL COMMENT 'API 返回 JSON',
  `created_at` DATETIME     NOT NULL,
  PRIMARY KEY (`ip_hash`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='IP归属地缓存';

-- ------------------------------------------------------------
-- 作品表
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `works` (
  `id`             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `community_id`   VARCHAR(64)  NOT NULL COMMENT 'Kimi 社区作品 ID（feedId/momentId）',
  `title`          VARCHAR(255) NOT NULL,
  `intro`          TEXT         NULL COMMENT '简介',
  `author_name`    VARCHAR(64)  NOT NULL DEFAULT '',
  `author_avatar`  VARCHAR(255) NOT NULL DEFAULT '',
  `category`       ENUM('game','tool','literature','fanart') NOT NULL DEFAULT 'game',
  `share_link`     VARCHAR(255) NOT NULL DEFAULT '',
  `html_url`       VARCHAR(255) NOT NULL DEFAULT '' COMMENT '作品 HTML 直链',
  `link_checked_at` DATETIME     NULL DEFAULT NULL COMMENT '上次重新识别跳转链接的时间',
  `feat`           TEXT         NULL COMMENT '评分特征快照 JSON（供评分体系变更后离线重算）',
  `like_num`       INT UNSIGNED NOT NULL DEFAULT 0,
  `comment_num`    INT UNSIGNED NOT NULL DEFAULT 0,
  `collect_num`    INT UNSIGNED NOT NULL DEFAULT 0,
  `images`         TEXT         NULL COMMENT '图片 URL JSON',
  `score`          TEXT         NULL COMMENT '六维分 JSON {creativity,experience,depth,cost,attitude,heat}',
  `total_score`    INT          NOT NULL DEFAULT 0,
  `heat_score`     INT          NOT NULL DEFAULT 0 COMMENT '热度分（单列便于排序，兼容 MySQL 5.5+）',
  `rating`         VARCHAR(4)   NOT NULL DEFAULT 'C',
  `has_html`       TINYINT(1)   NOT NULL DEFAULT 0,
  `is_hidden`      TINYINT(1)   NOT NULL DEFAULT 0 COMMENT '下架标记',
  `added_by`       INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '录入管理员 1=admin',
  `created_at`     DATETIME     NOT NULL,
  `updated_at`     DATETIME     NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_community` (`community_id`),
  KEY `idx_category_score` (`category`, `total_score`),
  KEY `idx_cold` (`heat_score`, `total_score`),
  KEY `idx_updated` (`updated_at`),
  KEY `idx_title` (`title`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='作品';

-- ------------------------------------------------------------
-- 作品分数历史（诸神榜 = 历史峰値）
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `work_score_history` (
  `id`          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `work_id`     INT UNSIGNED NOT NULL,
  `total_score` INT          NOT NULL,
  `created_at`  DATETIME     NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_work` (`work_id`, `total_score`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='作品历史最高分';

-- ------------------------------------------------------------
-- 作品点赞（单用户唯一）
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `work_votes` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `work_id`    INT UNSIGNED NOT NULL,
  `user_id`    INT UNSIGNED NOT NULL,
  `created_at` DATETIME     NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_work_user` (`work_id`, `user_id`),
  KEY `idx_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='作品投票';

-- ------------------------------------------------------------
-- 评论（支持任意层级楼中楼）
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `comments` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `work_id`    INT UNSIGNED NOT NULL,
  `user_id`    INT UNSIGNED NOT NULL,
  `parent_id`  BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `root_id`    BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `content`    TEXT         NOT NULL,
  `is_deleted` TINYINT(1)   NOT NULL DEFAULT 0,
  `deleted_by` TINYINT(1)   NOT NULL DEFAULT 0 COMMENT '0未删 1用户自删 2管理删除',
  `review_flag` VARCHAR(12) NOT NULL DEFAULT '' COMMENT 'AI 重审标注：空=正常 middle=可能有恶意',
  `created_at` DATETIME     NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_work` (`work_id`, `id`),
  KEY `idx_root` (`root_id`),
  KEY `idx_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='评论';

-- ------------------------------------------------------------
-- 评论点赞（单用户唯一）
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `comment_votes` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `comment_id` BIGINT UNSIGNED NOT NULL,
  `user_id`    INT UNSIGNED NOT NULL,
  `created_at` DATETIME     NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_comment_user` (`comment_id`, `user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='评论点赞';

-- ------------------------------------------------------------
-- 世界对话消息
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `messages` (
  `id`          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`     INT UNSIGNED NOT NULL,
  `content`     TEXT         NOT NULL COMMENT '文本内容；表情以 [名称] 形式内嵌',
  `msg_type`    VARCHAR(12)  NOT NULL DEFAULT 'text' COMMENT 'text | image',
  `media_url`   VARCHAR(255) NOT NULL DEFAULT '' COMMENT '图片消息的地址（本地或代理）',
  `is_recalled` TINYINT(1)   NOT NULL DEFAULT 0,
  `review_flag` VARCHAR(12)  NOT NULL DEFAULT '' COMMENT 'AI 重审标注：空=正常 middle=可能有恶意',
  `meta`        TEXT         NULL COMMENT 'AI 回复的工具卡片 JSON',
  `created_at`  DATETIME     NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_time` (`id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='世界对话';

-- ------------------------------------------------------------
-- AI 对话消息
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `ai_messages` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`    INT UNSIGNED NOT NULL,
  `role`       ENUM('user','assistant') NOT NULL,
  `content`    MEDIUMTEXT   NOT NULL,
  `meta`       TEXT         NULL COMMENT '工具卡片与思考 JSON',
  `created_at` DATETIME     NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_user_time` (`user_id`, `id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='AI对话';

-- ------------------------------------------------------------
-- AI 用量（token/次数/额度统计）
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `ai_usage` (
  `id`               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`          INT UNSIGNED NOT NULL COMMENT '0=管理员',
  `prompt_tokens`    INT UNSIGNED NOT NULL DEFAULT 0,
  `completion_tokens` INT UNSIGNED NOT NULL DEFAULT 0,
  `total_tokens`     INT UNSIGNED NOT NULL DEFAULT 0,
  `created_at`       DATETIME     NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_user_time` (`user_id`, `created_at`),
  KEY `idx_time` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='AI用量';

-- ------------------------------------------------------------
-- 反馈
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `feedback` (
  `id`          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`     INT UNSIGNED NOT NULL,
  `content`     TEXT         NOT NULL,
  `kind`        VARCHAR(12)  NOT NULL DEFAULT 'other' COMMENT 'bug/idea/other',
  `link`        VARCHAR(255) NOT NULL DEFAULT '' COMMENT '证据链接',
  `is_public`   TINYINT(1)   NOT NULL DEFAULT 1 COMMENT '1公开 0私密',
  `admin_reply` TEXT         NULL,
  `replied_at`  DATETIME     NULL,
  `is_deleted`  TINYINT(1)   NOT NULL DEFAULT 0,
  `created_at`  DATETIME     NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_public_time` (`is_public`, `id`),
  KEY `idx_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='反馈';

-- ------------------------------------------------------------
-- 公告
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `announcements` (
  `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `content`    VARCHAR(512) NOT NULL,
  `updated_at` DATETIME     NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='公告';

-- ------------------------------------------------------------
-- 登录尝试（限速用）
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `login_attempts` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `ip_hash`    CHAR(64)     NOT NULL,
  `user_norm`  VARCHAR(191) NOT NULL DEFAULT '' COMMENT '被尝试的账号规整名',
  `success`    TINYINT(1)   NOT NULL DEFAULT 0,
  `created_at` DATETIME     NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_ip_time` (`ip_hash`, `created_at`),
  KEY `idx_norm_time` (`user_norm`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='登录尝试';

-- ------------------------------------------------------------
-- Token 黑名单（退出登录 / 强制下线）
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `token_blacklist` (
  `token_hash` CHAR(64) NOT NULL,
  `expires_at` DATETIME NOT NULL,
  PRIMARY KEY (`token_hash`),
  KEY `idx_expire` (`expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='token黑名单';

-- ------------------------------------------------------------
-- 站点设置 KV
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `settings` (
  `k` VARCHAR(64) NOT NULL,
  `v` TEXT        NULL,
  PRIMARY KEY (`k`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='站点设置';

-- ------------------------------------------------------------
-- 访问/行为统计日聚合（控制面板图表）
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `stats_daily` (
  `day`            DATE         NOT NULL,
  `signups`        INT UNSIGNED NOT NULL DEFAULT 0,
  `logins`         INT UNSIGNED NOT NULL DEFAULT 0,
  `votes`          INT UNSIGNED NOT NULL DEFAULT 0,
  `work_updates`   INT UNSIGNED NOT NULL DEFAULT 0,
  `ai_calls`       INT UNSIGNED NOT NULL DEFAULT 0,
  `ai_tokens`      BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `comment_count`  INT UNSIGNED NOT NULL DEFAULT 0,
  `message_count`  INT UNSIGNED NOT NULL DEFAULT 0,
  `feedback_count` INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (`day`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='日统计';

-- ------------------------------------------------------------
-- 同步日志（自动拉取作品）
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `sync_log` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `mode`       VARCHAR(16) NOT NULL DEFAULT 'manual',
  `found`      INT UNSIGNED NOT NULL DEFAULT 0,
  `inserted`   INT UNSIGNED NOT NULL DEFAULT 0,
  `updated`    INT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='同步日志';

-- 公告默认一条
INSERT IGNORE INTO `announcements` (`id`, `content`, `updated_at`)
VALUES (1, '欢迎来到 Kimi游戏榜 —— 专属六维综合评分，权威榜单。', UTC_TIMESTAMP());

SET FOREIGN_KEY_CHECKS = 1;

-- 结构版本（供自动迁移使用）
INSERT IGNORE INTO `settings` (`k`, `v`) VALUES ('schema_version', '2');


-- 每日签到（AI 额度加成）
CREATE TABLE IF NOT EXISTS `checkins` (
  `user_id` INT UNSIGNED NOT NULL COMMENT '0=管理员',
  `checkin_date` DATE NOT NULL COMMENT '站点本地日期',
  `streak_after` INT UNSIGNED NOT NULL DEFAULT 1 COMMENT '签到后的连续天数',
  `created_at` DATETIME NOT NULL,
  PRIMARY KEY (`user_id`, `checkin_date`),
  KEY `idx_checkins_month` (`user_id`, `checkin_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='每日签到';

-- ------------------------------------------------------------
-- 主题投稿目录（每人默认 1 个额度；在审与已通过都占额度）
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `theme_submissions` (
  `id`            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `oid`           VARCHAR(16)  NOT NULL DEFAULT '' COMMENT '全站对象编号',
  `user_id`       INT UNSIGNED NOT NULL,
  `username`      VARCHAR(64)  NOT NULL DEFAULT '' COMMENT '投稿时的用户名快照',
  `theme_id`      VARCHAR(32)  NOT NULL DEFAULT '' COMMENT '主题 id（theme/1）',
  `theme_name`    VARCHAR(64)  NOT NULL DEFAULT '' COMMENT '展示名（中文优先）',
  `accent`        VARCHAR(9)   NOT NULL DEFAULT '' COMMENT '主色 #RRGGBB',
  `bytes`         INT          NOT NULL DEFAULT 0,
  `body`          MEDIUMTEXT   NOT NULL COMMENT '完整主题 JSON',
  `status`        VARCHAR(10)  NOT NULL DEFAULT 'pending' COMMENT 'pending/approved/rejected',
  `featured`      TINYINT      NOT NULL DEFAULT 0 COMMENT '管理员推荐：置顶并特殊显示',
  `reject_reason` VARCHAR(200) NOT NULL DEFAULT '',
  `created_at`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `reviewed_at`   DATETIME     NULL DEFAULT NULL,
  `reviewed_by`   INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_oid` (`oid`),
  KEY `idx_ts_status` (`status`, `id`),
  KEY `idx_ts_user` (`user_id`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='主题投稿目录';

-- ------------------------------------------------------------
-- 主题征集荣誉（三阶徽标）
--   一阶「勇于参与」落库并全站唯一（uk_kind）；二三阶按投稿实时统计，不落库
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `theme_honours` (
  `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `oid`        VARCHAR(16)  NOT NULL DEFAULT '' COMMENT '全站对象编号',
  `user_id`    INT UNSIGNED NOT NULL,
  `username`   VARCHAR(64)  NOT NULL DEFAULT '' COMMENT '授予时的用户名快照',
  `kind`       VARCHAR(16)  NOT NULL DEFAULT '' COMMENT 'first（全站唯一）',
  `created_at` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_oid` (`oid`),
  UNIQUE KEY `uk_kind` (`kind`),
  KEY `idx_th_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='主题征集荣誉';

-- ------------------------------------------------------------
-- 内测邀请码：给还没开放的「内测功能」发准入码
--   码 12 位：前 2 位是项目识别码（rename = RN），后 10 位随机
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `beta_invites` (
  `id`          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code`        CHAR(12)     NOT NULL COMMENT '12 位：前 2 位项目码，后 10 位随机',
  `kind`        VARCHAR(16)  NOT NULL DEFAULT 'rename' COMMENT '内测项目',
  `uses_total`  INT          NOT NULL DEFAULT 1 COMMENT '可使用次数',
  `uses_used`   INT          NOT NULL DEFAULT 0 COMMENT '已用次数',
  `uid`         INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '分配给谁；0=任意账号',
  `created_by`  INT UNSIGNED NOT NULL DEFAULT 0,
  `created_at`  DATETIME     NULL,
  `last_used_at` DATETIME    NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_beta_code` (`code`),
  KEY `idx_beta_uid` (`uid`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='内测邀请码';

-- 临时节日主题：管理员专用，指定一天，自动生效与撤下，不占投稿额度
CREATE TABLE IF NOT EXISTS `temp_festivals` (
  `id`          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `fkey`        VARCHAR(24)  NOT NULL COMMENT 'tmp_ 前缀 + 随机十六进制',
  `name`        VARCHAR(64)  NOT NULL COMMENT '站长起的展示名',
  `active_date` DATE         NOT NULL COMMENT '生效日期（北京时间，单日）',
  `body`        MEDIUMTEXT   NOT NULL COMMENT 'theme/1 JSON 原文',
  `dark`        TINYINT(1)   NOT NULL DEFAULT 0,
  `created_by`  INT UNSIGNED NOT NULL DEFAULT 0,
  `created_at`  DATETIME     NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_tf_key` (`fkey`),
  KEY `idx_tf_date` (`active_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='临时节日主题';
