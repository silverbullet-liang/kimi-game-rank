/**
 * Kimi游戏榜 前端（单文件构建版）
 * 由 assets/js/src/ 下模块合并而成，避免共享主机的并发模块加载限制。
 * 修改源码后请重新执行 tools/build.py。
 */
/* ========== config.js ========== */
/**
 * 前端集中常量
 * ------------------------------------------------------------
 * 与后端 app/monitor.php 的 mon_defaults() 保持同一口径：
 * 这里的值只是「接口未返回时的兜底」，调整默认值请优先改后端，两边不要各写一套。
 */

/** 监测模块默认值（对应 monitor.* 系列设置） */
const MON_DEFAULT = {
  sample: 30,          // 服务端采集采样率（%）
  slowMs: 200,         // 慢查询阈值（ms）
  slowAlertMs: 3000,   // 单请求耗时告警阈值（ms）
  apdexT: 1200,        // Apdex 基线（ms）
  keepDays: 7,         // 明细保留天数
  keepMax: 90,         // 保留天数上限（与后端 mon_keep_range 一致）
};

/** 列表分页与超时 */
const UI_PAGE = {
  comments: 5,         // 评论首屏根评论数
  repliesFold: 2,      // 楼中楼默认展开条数
  apiTimeout: 20000,   // 默认请求超时（ms）
};

/* ========== base.js ========== */
/**
 * 站点路径前缀 —— 路径式路由（/detail/12、/doc/入榜规则）下，浏览器会以「当前页面目录」
 * 为基准解析相对地址，`assets/js/app.js` 会变成 `/detail/assets/js/app.js`。
 * 因此静态资源与接口一律走绝对路径，子目录部署时自动带上前缀（由 index.php 下发）。
 */
const SITE_BASE  = (typeof window !== 'undefined' && window.__BASE) ? String(window.__BASE) : '';
const API_BASE   = SITE_BASE + '/api';
const ASSET_BASE = SITE_BASE + '/assets';

/* ========== i18n.js ========== */
/**
 * 界面多语言：中 / 英 / 日。
 *
 * 设计要点（决定了后续维护成本）：
 *  · key 直接用中文原文，例如 t('登录')。译文表里没有的 key 原样返回中文，
 *    所以「漏译」只会退回中文，不会白屏或出现 key。新增文案不必先登记。
 *  · 语言优先级：用户手动选择（localStorage） > 浏览器首选语言 > 中文。
 *  · 文档语言跟随界面：中文看中文文档，英文与日文都看英文文档（日文文档暂不提供）。
 */
const LANGS = [
  { k: 'zh', name: '中文' },
  { k: 'en', name: 'English' },
  { k: 'ja', name: '日本語' }
];

const I18N = { lang: 'zh', dict: {}, ready: false };

const KEY = 'lang';

function valid(k) {
  for (let i = 0; i < LANGS.length; i++) { if (LANGS[i].k === k) { return true; } }
  return false;
}

function i18nDetect() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved && valid(saved)) { return saved; }
  } catch (e) {}
  if (window.__LANG && valid(window.__LANG)) { return window.__LANG; }
  const list = navigator.languages || [navigator.language || ''];
  for (let i = 0; i < list.length; i++) {
    const s = String(list[i] || '').toLowerCase();
    if (s.indexOf('ja') === 0) { return 'ja'; }
    if (s.indexOf('en') === 0) { return 'en'; }
    if (s.indexOf('zh') === 0) { return 'zh'; }
  }
  return 'zh';
}

/* 服务端渲染的骨架文案（顶栏、搜索框、公告）读 cookie；前端语言与它不同步时，
   本次先用 JS 替换，同时把 cookie 写对，下次请求服务端直接输出同语言。 */
function syncLangCookie() {
  try {
    const m = document.cookie.match(/(?:^|;\s*)kimgr_lang=([a-z]{2})/);
    const now = m ? m[1] : 'zh';
    if (now === I18N.lang) { return; }
    document.cookie = 'kimgr_lang=' + I18N.lang + ';path=/;max-age=31536000;samesite=lax';
    /* 用户手动选过语言、且与浏览器首选不同 → 服务端按浏览器渲染的内容必须重取一次 */
    if (sessionStorage.getItem('kimgr_lang_synced') !== I18N.lang) {
      sessionStorage.setItem('kimgr_lang_synced', I18N.lang);
      location.reload();
    }
  } catch (e) {}
}

async function i18nInit() {
  I18N.lang = i18nDetect();
  syncLangCookie();
  document.documentElement.lang = (I18N.lang === 'zh' ? 'zh-CN' : I18N.lang);
  if (I18N.lang === 'zh') { I18N.ready = true; return; }
  try {
    const r = await fetch(ASSET_BASE + '/i18n/' + I18N.lang + '.json', { cache: 'no-cache' });
    if (r.ok) { I18N.dict = await r.json(); }
  } catch (e) { /* 取不到就退回中文 */ }
  I18N.ready = true;
}

/** 取译文；缺译原样返回，保证界面永远有内容 */
function t(s) {
  if (I18N.lang === 'zh') { return s; }
  const v = I18N.dict[s];
  return (v == null || v === '') ? s : v;
}

/** 节日名称：带周年数的节日（如长征胜利 N 周年）服务端已算好三种语言，按界面语言取 */
function festName(x) {
  if (!x) { return ''; }
  if (I18N.lang === 'en') { return String(x.nameEn || x.name || ''); }
  if (I18N.lang === 'ja') { return String(x.nameJa || x.nameEn || x.name || ''); }
  return String(x.name || '');
}

/** 文档页应加载哪种语言的文档 */
function docLangOf(lang) {
  return (lang || I18N.lang) === 'zh' ? 'zh' : 'en';
}

function setLang(k) {
  if (!valid(k) || k === I18N.lang) { return; }
  try {
    localStorage.setItem(KEY, k);
    localStorage.setItem('doclang', docLangOf(k));
    document.cookie = 'kimgr_lang=' + k + ';path=/;max-age=31536000;samesite=lax';
  } catch (e) {}
  location.reload();
}

/* 异步渲染的内容（列表、公告、第三方组件）不经过路由的翻译时机，
   用 MutationObserver 对新增子树补一次；只监听 childList，翻译本身不会触发它自己。 */
let __mo = null;
function watchI18n(root) {
  if (__mo || I18N.lang === 'zh' || typeof MutationObserver !== 'function') { return; }
  __mo = new MutationObserver(function (list) {
    for (let i = 0; i < list.length; i++) {
      const nodes = list[i].addedNodes;
      for (let j = 0; j < nodes.length; j++) {
        const n = nodes[j];
        if (!n) { continue; }
        if (n.nodeType === 3) { applyI18nText(n.parentElement); continue; }   // textContent 赋值会换掉文本节点
        if (n.nodeType !== 1) { continue; }
        applyI18nText(n);
        applyI18nDom(n);
      }
    }
  });
  __mo.observe(root || document.body, { childList: true, subtree: true });
}

/** 把带 data-i18n="中文key" 的静态节点翻译成当前语言（服务端渲染的文案也能换） */
function applyI18nDom(root) {
  const box = root || document;
  const nodes = box.querySelectorAll('[data-i18n]');
  for (let i = 0; i < nodes.length; i++) {
    const k = nodes[i].getAttribute('data-i18n');
    const v = t(k);
    if (v !== k) { nodes[i].textContent = v; }
  }
}

/* 运行时文本翻译：源码里大量 HTML 是模板串（`<span>世界对话</span>`），
   逐处改造成 ${t()} 会踩到「单引号串里插值」的语法坑，改为渲染后按字典替换文本节点。
   只做「整段精确匹配」，且跳过用户内容容器，避免把作品标题、昵称、消息内容译掉。 */
const SKIP_SEL = '.uname,.bubble,.mv-title,.rank-title,.w-title,.doc,.md-body,textarea,input,select,script,style,[data-notrans]';

function applyI18nText(root) {
  if (I18N.lang === 'zh') { return; }
  const box = root || document.body;
  if (!box || !box.querySelectorAll) { return; }
  const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT, null);
  const jobs = [];
  let node;
  while ((node = walker.nextNode())) {
    const raw = node.nodeValue;
    if (!raw) { continue; }
    const core = raw.trim();
    if (core.length < 2 || core.length > 200) { continue; }
    const hit = I18N.dict[core];
    if (hit == null || hit === '') { continue; }
    const el = node.parentElement;
    if (el && el.closest && el.closest(SKIP_SEL)) { continue; }
    jobs.push([node, raw.replace(core, hit)]);
  }
  for (let i = 0; i < jobs.length; i++) { jobs[i][0].nodeValue = jobs[i][1]; }
}

/* ========== core.js ========== */
/**
 * 核心：令牌管理、API 封装、UI 工具、启动引导
 * 信任边界：本层只负责「原样传递数据」，一切规整/校验均在后端完成。
 */

const LS_KEY = 'kimgr_token';
const LS_PREFS = 'kimgr_prefs';

const state = {
  token: '',
  role: 'guest',
  uid: 0,
  uid8: '',          // 8 位可逆 UID
  username: t('游客'),
  avatar: '',
  settings: {},
  csrf: '',
  booted: false,
  nameFix: null,     // 存量用户名待更新：{ current, suggest } | null
  honours: {},       // 主题征集荣誉：用户名 → ['first','volume','mastery']
};

/* ============================================================
 * 图片加载降级
 * ============================================================
 * 本站不再做服务端图片代理（避免被主机判定为代理滥用与流量超支），
 * 所有图片一律浏览器直连。直连失败时不再回源本站重试，只把破损的图隐藏掉，
 * 避免页面留下裂图占位。
 */
function installImageFallback() {
  document.addEventListener('error', function (e) {
    var img = e.target;
    if (!img || img.tagName !== 'IMG') { return; }
    img.style.visibility = 'hidden';
  }, true);
}
installImageFallback();

/* ============================================================
 * 本地存储
 * ============================================================ */
function getToken() {
  try { return localStorage.getItem(LS_KEY) || ''; } catch (e) { return ''; }
}
/* 身份代号：每次令牌变更 +1。
   异步拿到的旧令牌（例如 401 后补发的游客令牌）在回填前要比对代号，
   否则会把用户刚登录成功的新令牌覆盖成游客令牌——表现为「一登录就失效」。 */
let __authEpoch = 0;
function authEpoch() { return __authEpoch; }

function setToken(t) {
  try { t ? localStorage.setItem(LS_KEY, t) : localStorage.removeItem(LS_KEY); } catch (e) {}
  state.token = t || '';
  __authEpoch++;
}

/* ---------- 设备标识 ----------
   localStorage 与 cookie 双写：任意一侧被清掉，另一侧还能认回来。
   仅用于封停匹配，不采集任何可识别个人的信息。 */
const DEV_KEY = 'kimgr_dev';
let __devId = '';

function readCookie(k) {
  try {
    const m = document.cookie.match(new RegExp('(?:^|; )' + k + '=([^;]*)'));
    return m ? decodeURIComponent(m[1]) : '';
  } catch (e) { return ''; }
}

function deviceId() {
  if (__devId) { return __devId; }
  let v = '';
  try { v = localStorage.getItem(DEV_KEY) || ''; } catch (e) {}
  if (!v) { v = readCookie(DEV_KEY); }
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(v)) {
    v = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  __devId = v;
  try { localStorage.setItem(DEV_KEY, v); } catch (e) {}
  try {
    if (readCookie(DEV_KEY) !== v) {
      document.cookie = DEV_KEY + '=' + encodeURIComponent(v) + ';path=/;max-age=63072000;SameSite=Lax';
    }
  } catch (e) {}
  return v;
}
function getPrefs() {
  try { return JSON.parse(localStorage.getItem(LS_PREFS) || '{}') || {}; } catch (e) { return {}; }
}
function setPrefs(p) {
  try { localStorage.setItem(LS_PREFS, JSON.stringify(p)); } catch (e) {}
}

/** 搜索页 AI 总结是否可见：游客取本机偏好、登录用户取账号设置，默认开 */
function searchAiOn() {
  const v = state.role === 'guest'
    ? getPrefs().search_ai
    : ((state.settings || {}).search_ai);
  return Number(v) !== 0;
}

/* ============================================================
 * 限频预检（前端镜像后端的「滑动窗口计数」）
 * ------------------------------------------------------------
 * 后端才是唯一权威（前端可被绕过）。此处只为「提前告知」，避免用户填完内容
 * 才被拒。命中时抛 code=429 的错误，与后端 429 走完全相同的错误通道——
 * 文案、处理路径一致，不做二次提示。
 *
 * 口径必须与后端同构，否则就是「前端误拦」：
 * 后端 cooldown_guard() 只做「窗口内最多 N 次」的滑动计数，
 * 正常使用不受任何间隔限制（见 helpers.php）。若前端按「固定间隔」拦
 * （历史上正是如此：每类操作 60 秒一次），正常发言会被全部挡下，
 * 表现为「点发送后网络面板里根本没有请求」。
 * 数值须与后端 api/*.php 的 rate_limit 保持一致。
 * 主管理员不受限；点赞不在此列（后端区分新增/取消，取消不应被锁）。
 * ============================================================ */
const CD_LIMITS = {
  'lobby:send':           { label: t('发言'),     max: 15, window: 60   },
  'comments:create':      { label: t('发表评论'), max: 20, window: 60   },
  'ai:send_sync':         { label: t('AI 对话'),  max: 6,  window: 60   },
  'feedback:create':      { label: t('提交反馈'), max: 5,  window: 600  },
  'auth:register':        { label: t('注册'),     max: 10, window: 3600 },
};

/** 读写本机该动作的时间戳队列（只在窗口内的才留） */
function cdStore(file, action, hits) {
  const key = 'kimgr_cd_' + (state.uid || 0) + '_t(' + file + '):' + action;
  try {
    if (hits === undefined) {
      const raw = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(raw) ? raw.filter(t => typeof t === 'number') : [];
    }
    localStorage.setItem(key, JSON.stringify(hits));
  } catch (e) {}
  return [];
}

function cdCheck(file, action, data) {
  if (state.role === 'admin') { return; }
  const lim = CD_LIMITS[file + ':' + action];
  if (!lim) { return; }
  if (data && Number(data.fallback) === 1) { return; }   // 同一轮对话的降级重放不重复计
  const now = Math.floor(Date.now() / 1000);
  const hits = cdStore(file, action).filter(t => t > now - lim.window);
  if (hits.length < lim.max) { return; }
  const left = Math.max(1, hits[0] + lim.window - now);   // 最早一次滑出窗口即可再试
  throw new ApiError(429, lim.label + t('过于频繁，请在 ') + left + t(' 秒后再试（每 ')
    + Math.round(lim.window / 60) + t(' 分钟最多 ') + lim.max + t(' 次）'));
}

function cdMark(file, action) {
  if (state.role === 'admin') { return; }
  const lim = CD_LIMITS[file + ':' + action];
  if (!lim) { return; }
  const now = Math.floor(Date.now() / 1000);
  cdStore(file, action, cdStore(file, action).filter(t => t > now - lim.window).concat(now));
}

/* ============================================================
 * 评论屏蔽规则（用户 / 游客均可用）
 * ------------------------------------------------------------
 * 每行一条：以 / 包裹的按正则（/词|词/i），其余按普通子串，统一忽略大小写。
 * 游客存本机 localStorage，登录用户存账号设置；纯前端过滤，不改动他人数据。
 * 单条 ≤ 100 字符、最多 50 条（后端同样清洗，此处再兜一层防卡顿）。
 * ============================================================ */
function blockRules() {
  const raw = state.role === 'guest'
    ? String(getPrefs().block_words || '')
    : String((state.settings || {}).block_words || '');
  const out = [];
  raw.split(/\r?\n/).forEach(line => {
    const rule = line.trim();
    if (!rule || rule.length > 100) { return; }
    if (out.length >= 50) { return; }
    const m = rule.match(/^\/(.+)\/([imsu]*)$/);
    if (m) { try { out.push(new RegExp(m[1], m[2])); } catch (e) {} }
    else { out.push(rule.toLowerCase()); }
  });
  return out;
}

function isBlocked(text) {
  const s = String(text == null ? '' : text);
  if (!s) { return false; }
  const low = s.toLowerCase();
  const rules = blockRules();
  for (let i = 0; i < rules.length; i++) {
    const r = rules[i];
    if (typeof r === 'string') { if (low.indexOf(r) >= 0) { return true; } }
    else if (r.test(s)) { return true; }
  }
  return false;
}

/* ============================================================
 * API
 * ============================================================ */
let onUnauthorized = null;
function setUnauthorizedHandler(fn) { onUnauthorized = fn; }

/* ---------------- 请求并发闸门 ----------------
 * 共享主机对「同一时刻占用的入口进程」有硬顶。控制面板打开时一次放出七八个
 * 请求，总会有一半拿到 508 / 520 这类 HTML 错误页，用户看到的就是「各种接口
 * 返回 508，重试又好了」。
 * 排队比失败好：超出并发额度的请求等一个名额，而不是直接报错。
 */
const API_MAX_CONCURRENCY = 3;
let __apiBusy = 0;
const __apiQueue = [];
function apiSlot() {
  if (__apiBusy < API_MAX_CONCURRENCY) { __apiBusy++; return Promise.resolve(); }
  return new Promise(res => __apiQueue.push(res));
}
function apiRelease() {
  const next = __apiQueue.shift();
  if (next) { next(); }        // 名额直接转交，不减 busy
  else { __apiBusy--; }
}

/* 哪些失败值得再试一次：
 *   code=0      —— 网络层失败（超时、连接被重置）
 *   5xx         —— 网关类瞬时错误。508/520/522/524 是共享主机与 CDN 在压力下的
 *                  标准返回，隔一两秒重试多半就通，不该让用户看见。
 * 4xx（含 401/403/429）与业务错误一律不重试：重试只会放大问题。 */
function apiRetriable(e) {
  const c = Number(e && e.code);
  return c === 0 || (c >= 500 && c <= 599);
}

/* ---------------- 设备指纹上报 ----------------
 * 服务器需要「这台设备确实跑着浏览器」的证据，用来给登录设备判风险
 * （登录后一直没有前端痕迹 = 可能是脚本拿着令牌在跑）。
 * 指纹由 canvas 渲染结果 + 屏幕尺寸算 FNV-1a，不采集任何个人内容，
 * 只在本机算完上传一个 8 位十六进制串。 */
function canvasFp() {
  try {
    const c = document.createElement('canvas');
    c.width = 200; c.height = 40;
    const x = c.getContext('2d');
    if (!x) { return ''; }
    x.textBaseline = 'top';
    x.font = '14px "Arial"';
    x.fillStyle = '#f60';
    x.fillRect(0, 0, 200, 40);
    x.fillStyle = '#069';
    x.fillText('kimi-game-rank|' + (navigator.language || ''), 2, 8);
    x.fillStyle = 'rgba(102,204,0,0.7)';
    x.fillText('kimi-game-rank|' + (navigator.language || ''), 4, 20);
    const data = c.toDataURL();
    let h = 2166136261;
    for (let i = 0; i < data.length; i++) {
      h ^= data.charCodeAt(i);
      h = (h * 16777619) >>> 0;
    }
    const scr = (screen.width || 0) + 'x' + (screen.height || 0);
    let h2 = 2166136261;
    for (let i = 0; i < scr.length; i++) { h2 ^= scr.charCodeAt(i); h2 = (h2 * 16777619) >>> 0; }
    return ('00000000' + h.toString(16)).slice(-8) + ('00000000' + h2.toString(16)).slice(-4);
  } catch (e) { return ''; }
}

/* 每个浏览器会话上报一次即可（localStorage 记 6 小时） */
function reportDevice() {
  if (!state.token) { return; }
  try {
    const k = 'kimgr_dvrep';
    const last = Number(localStorage.getItem(k) || 0);
    if (last && Date.now() - last < 6 * 3600 * 1000) { return; }
    const fp = canvasFp();
    if (!fp) { return; }
    localStorage.setItem(k, String(Date.now()));
    api('device', 'hello', { fp: fp }, { silent: true, retry: false }).catch(() => {});
  } catch (e) {}
}

async function api(file, action, data = null, opts = {}) {
  cdCheck(file, action, data);   // 冷却期内直接拒绝，不发无谓请求
  if (opts.silent !== true) { loading(true); }
  const maxTries = Math.max(1, Number(opts.tries || 3));   // 网络层与网关类失败最多 3 次
  let lastErr = null;
  if (!opts.__noSlot) { await apiSlot(); }
  try {
    for (let i = 0; i < maxTries; i++) {
      try {
        const out = await apiOnce(file, action, data, opts);
        cdMark(file, action);
        return out;
      } catch (e) {
        lastErr = e;
        /* 面板密钥凭证失效：交给面板自己重新验证一次，成功后把这次请求重做。
           只有 panel.js 注册了回调，其它 403 照旧抛出。 */
        if (e && Number(e.code) === 403 && !opts.__reauth
            && typeof window.__panelReauth === 'function'
            && String(e.message || '').indexOf('密钥验证') >= 0) {
          let again = false;
          try { again = await window.__panelReauth(); } catch (err) { again = false; }
          if (again) {
            /* 复用外层已经拿到的并发名额（__noSlot），否则递归那一层再排队，
               几路同时失效就会互相卡住。 */
            return api(file, action, data, Object.assign({}, opts, { __reauth: true, __noSlot: true }));
          }
        }
        /* 网络层失败与网关类 5xx 重试；4xx 与业务错误立即抛出 */
        if (!apiRetriable(e) || opts.retry === false || i === maxTries - 1) { break; }
        try { console.warn(t('[api] 第 ') + (i + 1) + t(' 次失败，准备重试：') + file + '?' + action, e.message); } catch (err) {}
        /* 5xx 是瞬时拥塞，退避短一点；网络层失败稍长 */
        const backoff = (Number(e.code) >= 500 ? 500 : 1200) * (i + 1) + Math.round(Math.random() * 300);
        await new Promise(r => setTimeout(r, backoff));
      }
    }
    throw lastErr;
  } finally {
    if (!opts.__noSlot) { apiRelease(); }
    if (opts.silent !== true) { loading(false); }
  }
}

/**
 * 被远程切号时领取新身份。
 * 旧令牌已经进了黑名单，但它正是领取凭证——只在原设备的本地存储里，
 * 伪造设备号拿不到。领到即换令牌并重载；领不到返回 false，走原本的失效流程。
 */
let __claiming = null;
/* 领到新身份后置真：并发请求里剩下的 401 必须用新令牌重放，
   否则它们会把刚拿到的新令牌当成失效清掉，整页掉回游客。 */
let __switchDone = false;
function claimSwitch(useTok) {
  if (__claiming) { return __claiming; }
  const tok = useTok || state.token;
  if (!tok) { return Promise.resolve(false); }
  __claiming = (async function () {
    try {
      const resp = await fetch(API_BASE + '/device?action=claim', {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + tok,
          'X-Token': tok,
          'X-Device-Id': deviceId(),
        },
        credentials: 'same-origin',
        body: '{}',
      });
      const j = await resp.json();
      if (!j || Number(j.code) !== 0 || !j.data || !j.data.token) { return false; }
      const d = j.data;
      setToken(d.token);
      __switchDone = true;
      state.role = d.role || 'user';
      state.uid = Number(d.uid || 0);
      state.username = d.username || state.username;
      try { toast(t('本机账号已由管理员切换为 ') + state.username); } catch (e) {}
      setTimeout(function () { location.reload(); }, 300);
      return true;
    } catch (e) {
      return false;
    } finally {
      setTimeout(function () { __claiming = null; }, 1500);
    }
  })();
  return __claiming;
}

/** 页面主动触发领取（本机刚被换号时不必等下一次 401） */
function claimSwitchNow() { return claimSwitch(); }

async function apiOnce(file, action, data = null, opts = {}) {
  file = String(file || '').replace(/\.php$/i, '');   // 端点规整化：对外一律无扩展名
  const timeoutMs = opts.timeout || 20000;
  const method = opts.method || (data ? 'POST' : 'GET');
  const url = new URL(API_BASE + '/' + file, location.origin);
  if (action) url.searchParams.set('action', action);

  const headers = { 'Accept': 'application/json' };
  /* 设备标识：与登录态无关，一直带。换 IP 时它不变，
     这样封停才能落到「这台设备的这个浏览器」而不是某个地址段。 */
  const __dev = deviceId();
  if (__dev) { headers['X-Device-Id'] = __dev; }
  if (state.token) {
    headers['Authorization'] = 'Bearer ' + state.token;
    headers['X-Token'] = state.token;   // 部分主机会剥离 Authorization，双通道兜底
  }
  if (state.csrf) headers['X-CSRF-Token'] = state.csrf;
  /* 使用者已授权的定位：随请求带上，供服务端做「同 IP 是否同一个人」的地区判定 */
  const __geo = readGeo();
  if (__geo) { headers['X-Geo-Lat'] = String(__geo.lat); headers['X-Geo-Lng'] = String(__geo.lng); }

  const init = { method, headers, credentials: 'same-origin' };
  if (method === 'POST') {
    headers['Content-Type'] = 'application/json';
    /* 幂等键：服务端对同一 id 只认一次，挡住双击与旧报文重放。
       每次请求都新生成——正常重试不受影响，只有真正的重复提交才会被拒。 */
    headers['X-Req-Id'] = (window.crypto && typeof crypto.randomUUID === 'function')
      ? crypto.randomUUID().replace(/-/g, '')
      : (Date.now().toString(36) + Math.random().toString(36).slice(2, 12));
    init.body = JSON.stringify(data || {});
  } else if (data) {
    Object.keys(data).forEach(k => url.searchParams.set(k, data[k]));
  }

  let resp;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  init.signal = ctrl.signal;
  try {
    resp = await fetch(url, init);
  } catch (e) {
    clearTimeout(timer);
    if (e && e.name === 'AbortError') { throw new ApiError(0, t('等太久了，网络似乎有点慢，请再试一次')); }
    if (navigator && navigator.onLine === false) { throw new ApiError(0, t('当前设备好像断网了，连上网络后再试')); }
    throw new ApiError(0, t('网络连接不稳定，请重试'));   // code=0 标记网络层失败
  }
  clearTimeout(timer);
  if (resp.status === 401) {
    /* 游客令牌失效 → 静默续期一次并重放请求。
       这里刻意不触发「整页重载」：一旦密钥/令牌异常，重载会与轮询叠加成请求风暴，
       在共享主机上表现为「网络连接不稳定」。 */
    if (state.role === 'guest' && !opts._reauth) {
      const renewed = await reauthGuest();
      if (renewed) {
        return await apiOnce(file, action, data, Object.assign({}, opts, { _reauth: true }));
      }
    }
    /* 本机刚被换过号：并发的其它请求拿的还是旧令牌，直接用新令牌重放 */
    if (__switchDone && !opts._claim) {
      return await apiOnce(file, action, data, Object.assign({}, opts, { _claim: true }));
    }
    /* 已登录却 401：先看是不是被管理员在设备列表里换了号 */
    if (state.role !== 'guest' && !opts._claim && await claimSwitch()) {
      return await apiOnce(file, action, data, Object.assign({}, opts, { _claim: true }));
    }
    if (onUnauthorized) { onUnauthorized(); }
    throw new ApiError(401, t('登录态已失效'));
  }
  let json;
  try { json = await resp.json(); } catch (e) {
    /* 拿到的是网页而不是数据：多半被主机/WAF 拦下（例如文件被拒返回 403 错误页）。
       必须说清是「被拦」而不是笼统的「请求失败」，否则排查时无从下手。 */
    const __st = Number(resp.status) || 502;
    /* 5xx 且拿到 HTML：共享主机在并发压力下会吐错误页（508 循环、520 源站错误）。
       这类是瞬时的，交给 api() 去重试；文案不要写「被拦截」，那会把排查带偏。 */
    if (__st >= 500 && __st <= 599) {
      throw new ApiError(__st, t('主机繁忙（HTTP ') + __st + t('），请稍后再试'));
    }
    throw new ApiError(__st,
      t('服务返回了网页而不是数据（HTTP ') + __st + t('），可能被主机拦截，请刷新后重试'));
  }
  if (!json || json.code === undefined || json.code === null) {
    throw new ApiError(resp.status || 502,
      t('服务响应格式异常（HTTP ') + resp.status + t('），请刷新后重试'));
  }
  if (Number(json.code) !== 0) {
    /* 账号被封停：后端已拒绝本次操作，前台立刻拉起全屏封禁说明 */
    const __bm = String(json.msg || json.error || '');
    if (Number(json.code) === 403 && __bm.indexOf(t('封停')) >= 0 && typeof window.__forceBan === 'function') {
      try { window.__forceBan(); } catch (e) {}
    }
    /* 访问准入：当前来源被要求过人机验证。刷新即可看到验证页，验完原地回到原路由 */
    if (Number(json.code) === 403 && __bm.indexOf('人机验证') >= 0) {
      if (!window.__gateReloading) {
        window.__gateReloading = 1;
        setTimeout(() => { location.reload(); }, 120);
      }
    }
    throw new ApiError(Number(json.code) || resp.status,
      json.msg || json.error || (t('请求失败（HTTP ') + resp.status + '）'));
  }
  return json.data;
}

/* 安全 DOM 辅助：元素不存在时不抛错 */
function $(id) { return document.getElementById(id); }
function on(el, ev, fn) {
  if (el && typeof el.addEventListener === 'function') { el.addEventListener(ev, fn); }
  return el;
}

class ApiError extends Error {
  constructor(code, msg) { super(msg); this.code = code; }
}

/* ============================================================
 * 加载反馈（顶部进度条 + 按钮加载态）
 * ============================================================ */
let _loadCount = 0;
function loading(on) {
  _loadCount = Math.max(0, _loadCount + (on ? 1 : -1));
  const bar = document.getElementById('globalBar');
  if (bar) bar.classList.toggle('on', _loadCount > 0);
}

/** 按钮加载态：禁用 + 三点脉冲，不改变宽度 */
function btnLoading(btn, on) {
  if (!btn) { return; }
  btn.classList.toggle('loading', !!on);
  btn.disabled = !!on;
  /* 加载态图标：只在 loading 时插入，避免每次都改 DOM */
  const holder = btn.querySelector('[data-ic="state.loading"]');
  if (on && !holder) {
    const sp = document.createElement('span');
    sp.innerHTML = IC('state.loading', 'ico-sm');
    btn.insertBefore(sp.firstChild, btn.firstChild);
  } else if (!on && holder) {
    holder.remove();
  }
}

/* ============================================================
 * 身份徽章（管理员 / 副管理员）
 * ============================================================ */
const ROLES = {
  admin:    { label: t('管理员'),   cls: 'bd-admin' },
  subadmin: { label: t('副管理员'), cls: 'bd-sub' },
};

/** 是否具备后台身份 */
function isAdminish(role) {
  const r = role || state.role;
  return r === 'admin' || r === 'subadmin';
}

/** 身份徽章（内联 SVG，无表情字符）；普通用户/游客返回空串 */
function badge(role) {
  if (role === 'ai') { return '<span class="badge bd-ai" title="' + t('官方 AI') + '">AI</span>'; }
  const r = ROLES[role];
  if (!r) { return ''; }
  const shield = '<path d="M8 1.35 13.7 3.3v4.45c0 3.1-2.35 5.6-5.7 7-3.35-1.4-5.7-3.9-5.7-7V3.3z" '
    + 'fill="currentColor" opacity=".2"/>'
    + '<path d="M8 1.35 13.7 3.3v4.45c0 3.1-2.35 5.6-5.7 7-3.35-1.4-5.7-3.9-5.7-7V3.3z" '
    + 'fill="none" stroke="currentColor" stroke-width="1.05"/>';
  const mark = role === 'admin'
    ? '<path d="M8 5.1l.98 2 2.2.32-1.59 1.55.38 2.19L8 10.12l-1.97 1.04.38-2.19L4.82 7.42l2.2-.32z" fill="currentColor"/>'
    : '<path d="M6.55 11.4 4.35 9.2l.95-.95 1.25 1.25 3.4-3.4.95.95z" fill="currentColor"/>';
  return '<span class="badge ' + r.cls + '" title="' + r.label + '">'
    + '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">'
    + shield + mark + '</svg>' + r.label + '</span>';
}

/* ============================================================
 * 主题征集荣誉（三阶）——与管理员的身份徽标同一套样式
 * ------------------------------------------------------------
 * 勇于参与：全站第一个投稿（管理员之外），授予即永久
 * 积微成著：累计若干套通过审核
 * 匠心独运：更多套通过，且至少一套被标为推荐
 * 数据来自 api/theme.php?action=honours 的全站映射（按用户名查表），
 * 因此各页渲染用户名时不必再单独取字段。
 * ============================================================ */
const HONOURS = {
  first: { label: '勇于参与', cls: 'bd-h1', hint: '全站第一个提交主题的人（管理员之外）' },
  volume: { label: '积微成著', cls: 'bd-h2', hint: '累计多套主题通过审核' },
  mastery: { label: '匠心独运', cls: 'bd-h3', hint: '更多套通过，且有作品被标为推荐' },
};

const HONOUR_ICON = {
  first: '<path d="M3.2 2.2v9.6" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" fill="none"/>'
    + '<path d="M4 2.7h5.6l-1.2 2.1 1.2 2.1H4z" fill="currentColor"/>',
  volume: '<path d="M6 1.8 10.2 3.9 6 6 1.8 3.9z" fill="currentColor"/>'
    + '<path d="M2.3 6.4 6 8.3l3.7-1.9" stroke="currentColor" stroke-width="1.1" fill="none" stroke-linejoin="round"/>'
    + '<path d="M2.3 8.9 6 10.8l3.7-1.9" stroke="currentColor" stroke-width="1.1" fill="none" stroke-linejoin="round"/>',
  mastery: '<path d="M2.2 9.1 2.9 3.9l2.3 2.1L6 2.4l.8 3.6 2.3-2.1.7 5.2z" fill="currentColor"/>'
    + '<path d="M2.9 10.7h6.2" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" fill="none"/>',
};

/** 更新全站荣誉映射（app.js 启动时拉一次） */
function setHonours(map) {
  state.honours = (map && typeof map === 'object') ? map : {};
}

/** 单枚荣誉徽标；不认识的 key 返回空串 */
function honourBadge(kind) {
  const h = HONOURS[kind];
  if (!h) { return ''; }
  return '<span class="badge ' + h.cls + '" title="' + esc(t(h.label) + '：' + t(h.hint)) + '">'
    + '<svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true" focusable="false">'
    + (HONOUR_ICON[kind] || '') + '</svg>' + esc(t(h.label)) + '</span>';
}

/** 某用户名的全部荣誉徽标（无荣誉返回空串） */
function userHonours(name) {
  const m = state.honours || {};
  const arr = m[String(name)];
  if (!arr || !arr.length) { return ''; }
  let html = '';
  for (let i = 0; i < arr.length; i++) { html += honourBadge(arr[i]); }
  return html;
}

/** 三阶说明（活动弹窗与主题目录页共用） */
function honoursCatalog() {
  return ['first', 'volume', 'mastery'].map(function (k) {
    const h = HONOURS[k];
    return { key: k, label: t(h.label), hint: t(h.hint), html: honourBadge(k) };
  });
}

/** 用户名 + 徽章（统一入口，role 与通报次数由后端下发） */
function userName(name, role, reports, nowName) {
  const n = Number(reports || 0);
  const tag = n > 0
    ? '<span class="badge badge-violation" title="' + t('累计被通报 ') + n + t(' 次') + '">' + t('被通报 ') + n + t(' 次') + '</span>'
    : '';
  const alt = (nowName && String(nowName) !== String(name))
    ? '<span class="tiny muted">' + t('（现名：') + esc(nowName) + t('）') + '</span>' : '';
  return '<span class="uname">' + esc(name) + '</span>' + alt + badge(role) + userHonours(name) + tag;
}

/** 全站对象编号标签：#000000000042；无编号返回空串 */
function oidTag(id) {
  const s = String(id == null ? '' : id).trim();
  return s ? '<span class="oid" title="' + t('对象编号 ') + esc(s) + '">#' + esc(s) + '</span>' : '';
}

/** 通报里的用户名：改过名就同时给出「原名」与「现名」 */
function namePair(snap, now) {
  const a = String(snap == null ? '' : snap);
  const b = String(now == null ? '' : now);
  if (b && b !== a) {
    return '<b>' + esc(a) + '</b> <span class="tiny muted">现名</span> <b>' + esc(b) + '</b>';
  }
  return '<b>' + esc(a || '（未知用户）') + '</b>';
}

/* ============================================================
 * UI 工具
 * ============================================================ */

/** 统一空状态：图标 + 文案（state.empty） */
function emptyState(text, actionHtml) {
  return '<div class="empty">' + IC('state.empty') + '<p>' + esc(text) + '</p>'
    + (actionHtml || '') + '</div>';
}

/** 离线提示条：断网时出现（state.offline） */
function initOfflineBar() {
  if (typeof document === 'undefined' || !document.body) { return; }
  const bar = document.createElement('div');
  bar.className = 'offline-bar';
  bar.hidden = true;
  bar.innerHTML = IC('state.offline', 'ico-sm') + '<span>' + t('网络已断开，连接恢复后会自动同步') + '</span>';
  const app = document.getElementById('app');
  (app || document.body).appendChild(bar);
  const sync = () => { bar.hidden = navigator.onLine !== false; };
  window.addEventListener('online', sync);
  window.addEventListener('offline', sync);
  sync();
}
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function toast(msg, type = '') {
  const wrap = document.getElementById('toastWrap');
  if (!wrap) { return; }
  /* 容器是纵向 flex，新通知追加在末尾即自动向上堆叠。
     同时最多保留 3 条：超出的先移除最旧的一条，避免连点后糊满屏幕。 */
  while (wrap.children.length >= 3) { wrap.firstElementChild.remove(); }
  const el = document.createElement('div');
  el.className = 'toast' + (type === 'err' ? ' err' : '') + (type === 'ok' ? ' ok' : '') + (type === 'warn' ? ' warn' : '');
  /* 状态图标：err=错误 ok=成功 warn=警告，其余不带图标 */
  const slot = type === 'err' ? 'state.error' : type === 'ok' ? 'state.success' : type === 'warn' ? 'state.warn' : '';
  el.innerHTML = (slot ? IC(slot, 'ico-sm') : '') + '<span>' + esc(msg) + '</span>';
  wrap.appendChild(el);
  const life = type === 'err' ? 3200 : 2400;
  setTimeout(() => {
    el.style.transition = 'opacity .24s ease, transform .24s ease';
    el.style.opacity = '0';
    el.style.transform = 'translateY(6px)';
    setTimeout(() => el.remove(), 260);
  }, life);
}

/** 通用对话框，返回 Promise<boolean> */
function dialog(title, text, confirmLabel = t('确定'), opts = {}) {
  return new Promise(resolve => {
    const scrim = document.getElementById('dialogScrim');
    const box = document.getElementById('dialog');
    box.className = 'dialog glass';   // 保留初始的玻璃质感（此前被抹掉）
    const danger = opts.danger ? 'btn-danger' : '';
    box.innerHTML = `<h3>${esc(title)}</h3><p>${text}</p>
      <div class="dialog-actions">
        <button class="btn-ghost" data-r="0">${IC('action.close', 'ico-sm')}<span>取消</span></button>
        <button class="btn ${danger}" data-r="1">${esc(confirmLabel)}</button>
      </div>`;
    scrim.hidden = false;
    const close = v => { scrim.hidden = true; box.innerHTML = ''; resolve(v); };
    box.querySelectorAll('[data-r]').forEach(b => b.addEventListener('click', () => close(b.dataset.r === '1')));
    scrim.onclick = e => { if (e.target === scrim) close(false); };
  });
}

/**
 * 人机验证弹窗闸门：验证通过即 resolve(token)，取消或关闭 resolve('')。
 * 用于投票、反馈这类「一次性写操作」—— 验证不通过就不提交，token 一次性可用。
 */
function captchaGate(title, tip) {
  return new Promise(function (resolve) {
    const scrim = document.getElementById('dialogScrim');
    const box = document.getElementById('dialog');
    if (!scrim || !box) { resolve(''); return; }
    box.className = 'dialog glass';
    box.innerHTML = `<h3>${esc(title)}</h3>`
      + (tip ? `<p class="tiny muted">${esc(tip)}</p>` : '')
      + `<div id="capGateHost" class="cf-box"></div>`
      + `<div class="dialog-actions"><button class="btn-ghost" data-r="0">${t('取消')}</button></div>`;
    scrim.hidden = false;

    let done = false;
    function finish(tok) {
      if (done) { return; }
      done = true;
      try { unmountCaptcha(box.querySelector('#capGateHost')); } catch (e) {}
      scrim.hidden = true;
      box.innerHTML = '';
      scrim.onclick = null;
      resolve(tok || '');
    }
    box.querySelector('[data-r="0"]').addEventListener('click', function () { finish(''); });
    scrim.onclick = function (e) { if (e.target === scrim) { finish(''); } };

    try {
      /* 通过就自动往下走：用户不必再点一次「确定」 */
      mountCaptcha(box.querySelector('#capGateHost'), function (tok) {
        if (tok) { finish(tok); }
      });
    } catch (e) {
      finish('');
    }
  });
}

/** 人机验证是否开启（关闭时调用方直接提交，不弹窗） */
function captchaOn() {
  try { return !!captchaConfig().on; } catch (e) { return false; }
}

/** 一次写操作的验证参数：开启时返回 {cap_token, cap_channel}，关闭或取消返回 null */
async function captchaFields(tip) {
  if (!captchaOn()) { return {}; }
  const tok = await captchaGate(t('人机验证'), tip || t('验证通过后自动提交'));
  if (!tok) { return null; }
  return { cap_token: tok, cap_channel: captchaChannel() };
}

/** 输入型对话框（用于管理员密钥等），返回 Promise<string|null> */
function prompt_(title, text, confirmLabel = t('确定'), defaultValue = '') {
  return new Promise(resolve => {
    const scrim = document.getElementById('dialogScrim');
    const box = document.getElementById('dialog');
    box.className = 'dialog glass';   // 保留初始的玻璃质感（此前被抹掉）
    box.innerHTML = `<h3>${esc(title)}</h3><p>${text}</p>
      <div class="field"><input class="input" id="dlgInput" type="text" autocomplete="off" value="${esc(defaultValue)}"></div>
      <div class="dialog-actions">
        <button class="btn-ghost" data-r="0">取消</button>
        <button class="btn" data-r="1">${esc(confirmLabel)}</button>
      </div>`;
    scrim.hidden = false;
    const input = box.querySelector('#dlgInput');
    input.focus();
    const close = v => { scrim.hidden = true; box.innerHTML = ''; resolve(v); };
    box.querySelectorAll('[data-r]').forEach(b => b.addEventListener('click', () => close(b.dataset.r === '1' ? input.value : null)));
    input.addEventListener('keydown', e => { if (e.key === 'Enter') close(input.value); });
    scrim.onclick = e => { if (e.target === scrim) close(null); };
  });
}

/* ============================================================
 * 启动引导
 * 1) 取 CSRF → 2) 有 token 则 verify，失败则落游客 → 3) 无 token 申请游客令牌
 * ============================================================ */
async function boot() {
  const bootTok = getToken();
  if (bootTok) { setToken(bootTok); }

  /* 启动载荷：一次请求拿回 csrf、登录态（无令牌则顺带下发游客令牌）、
     站内公告、分类计数，以及（榜单页）首屏第一页。
     此前这些要串行走四个请求，而每次请求后端都要重新引导一遍 —— 首屏慢的主因。 */
  const want = window.__firstPayload || null;
  try {
    const q = { first: want ? 1 : 0 };
    if (want) { q.category = want.category; q.board = want.board; q.size = want.size; }
    const d = await api('start', 'app', q, { silent: true, tries: 2 });
    /* 管理员替这台设备换了号：旧令牌已作废，先用它把新身份领回来。
       必须在采用响应里的游客令牌之前判断，否则旧令牌会被覆盖、再也领不回来。 */
    if (d && Number(d.sw) === 1) {
      if (await claimSwitch(bootTok)) { state.booted = true; return state; }
    }
    if (d && d.token) { setToken(d.token); }
    applyIdentity(d);
    state.announce = (d && d.announce !== undefined) ? String(d.announce || '') : '';
    state.categories = (d && d.categories) ? d.categories : {};
    state.firstPage = (d && d.first) ? d.first : null;
    state.ban  = (d && d.ban)  ? d.ban  : null;
    state.disc = (d && d.disc) ? d.disc : null;
    state.booted = true;
    return state;
  } catch (e) {
    /* 落回旧流程：任何情况下都要能进站 */
  }

  // CSRF（会话级）
  await fetchCsrf();

  if (t) {
    try {
      const d = await api('auth', 'verify');
      applyIdentity(d);
      state.booted = true;
      return state;
    } catch (e) {
      // 验证失败 → 清空强制退出，落游客模式
      setToken('');
      state.csrf = state.csrf || '';
      await ensureGuestCsrf();
    }
  }

  // 无有效登录态 → 游客
  try {
    const d = await api('auth', 'guest');
    setToken(d.token);
    state.role = 'guest';
    state.username = d.username || t('游客');
    state.avatar = '';
    state.uid = 0;
    state.uid8 = '';
  } catch (e) {
    state.role = 'guest';
  }
  state.booted = true;
  return state;
}

/** 取一张新的页面令牌（CSRF）：会话被共享主机回收后必须重新拿 */
async function fetchCsrf() {
  try {
    const r = await fetch(API_BASE + '/auth?action=csrf', { credentials: 'same-origin' });
    const j = await r.json();
    if (j && j.data && j.data.csrf) { state.csrf = j.data.csrf; return true; }
  } catch (e) { /* 下面按失败处理 */ }
  return false;
}

/** 静默重新获取游客令牌（失败返回 false，不抛错）
    —— 必须带 X-CSRF-Token：guest 接口同样走 csrf_verify()，
       裸 fetch 会被 419 拒绝，表现为「登出后一直登录态失效、刷新才好」。 */
async function reauthGuest() {
  const ep = __authEpoch;
  const ask = async () => {
    const r = await fetch(API_BASE + '/auth?action=guest', {
      credentials: 'same-origin',
      headers: state.csrf ? { 'X-CSRF-Token': state.csrf } : {}
    });
    return await r.json();
  };
  try {
    if (!state.csrf) { await fetchCsrf(); }
    let j = await ask();
    if (__authEpoch !== ep) { return false; }
    if (j && Number(j.code) === 419 && await fetchCsrf()) {
      j = await ask();                       // 会话被回收：换令牌再来一次
      if (__authEpoch !== ep) { return false; }
    }
    if (j && j.code === 0 && j.data && j.data.token) { setToken(j.data.token); return true; }
  } catch (e) { /* 交给上层处理 */ }
  return false;
}

/** 退出登录后立刻补回游客身份：留空的令牌会让后续每个请求都 401 */
async function ensureGuestSession() {
  if (state.token) { return true; }
  return await reauthGuest();
}

async function ensureGuestCsrf() {
  try {
    const d = await api('auth', 'guest');
    setToken(d.token);
    state.role = 'guest';
  } catch (e) {}
}

function applyIdentity(d) {
  state.role = d.role || 'guest';
  state.uid = d.uid || 0;
  state.uid8 = d.uid8 || '';
  state.username = d.username || t('游客');
  state.nameFix = d.name_fix || null;
  state.avatar = d.avatar || '';
  state.settings = d.settings || {};
  if (d.csrf) state.csrf = d.csrf;
}

/* ============================================================
 * 网页通知
 * ============================================================ */
function notify(title, body) {
  if (!('Notification' in window)) return;
  if (state.settings && Number(state.settings.notify) === 0) return;
  if (Notification.permission === 'granted') {
    try { new Notification(title, { body, icon: state.avatar || undefined }); } catch (e) {}
  }
}
async function askNotifyPermission() {
  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  try { const r = await Notification.requestPermission(); return r === 'granted'; } catch (e) { return false; }
}

/* ============================================================
 * 图片大图查看：点聊天里的图片全屏看细节
 * 点遮罩或关闭按钮退出，Esc 也能关。同一时刻只保留一个查看层。
 * ============================================================ */
function imageViewer(src) {
  if (!src) { return; }
  const old = document.querySelector('.img-viewer');
  if (old) { old.remove(); }

  const scrim = document.createElement('div');
  scrim.className = 'img-viewer';
  scrim.innerHTML = '<button class="iv-close" type="button" aria-label="' + t('关闭') + '">'
    + '<svg viewBox="0 0 24 24" class="ic"><path d="M18.3 5.7 12 12l6.3 6.3-1.4 1.4L10.6 13.4 4.3 19.7 2.9 18.3 9.2 12 2.9 5.7 4.3 4.3l6.3 6.3 6.3-6.3z"/></svg>'
    + '</button>'
    + '<img src="' + esc(src) + '" alt="' + t('图片') + '" referrerpolicy="no-referrer" draggable="false">';
  document.body.appendChild(scrim);

  let closed = false;
  const close = () => {
    if (closed) { return; }
    closed = true;
    document.removeEventListener('keydown', onKey);
    scrim.classList.remove('on');
    setTimeout(() => { try { scrim.remove(); } catch (e) {} }, 180);
  };
  const onKey = e => { if (e.key === 'Escape') { close(); } };

  /* 点图片本身不关闭，点遮罩或关闭按钮才关 —— 免得看细节时误触退出 */
  scrim.addEventListener('click', e => {
    if (e.target === scrim || (e.target.closest && e.target.closest('.iv-close'))) { close(); }
  });
  document.addEventListener('keydown', onKey);
  requestAnimationFrame(() => scrim.classList.add('on'));
  return close;
}

/** 给容器内所有聊天图片挂上「点开看大图」（事件委托，一次绑定管全部） */
function bindImageViewer(container) {
  if (!container) { return; }
  container.addEventListener('click', e => {
    const img = e.target && e.target.closest ? e.target.closest('img.msg-img') : null;
    if (img && img.src) { imageViewer(img.src); }
  });
}

/* ============================================================
 * 违纪通报：全屏封禁说明 + 最新通报弹窗
 * ------------------------------------------------------------
 * 都用「动态创建 + 固定定位」实现，不改 index.php 骨架。
 * 封禁说明不可关闭（强制全屏），但保留「切换账号登录」入口。
 * ============================================================ */
const I_SHIELD = '<svg viewBox="0 0 24 24" class="ic"><path d="M12 2 4 5.2v5.9c0 4.7 3.3 8.8 8 10.9 4.7-2.1 8-6.2 8-10.9V5.2L12 2z"/></svg>';
const I_CROSS  = '<svg viewBox="0 0 24 24" class="ic"><path d="M6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12 19 6.4 17.6 5 12 10.6z"/></svg>';

/** 封禁状态文案：未封停 / 封停中（至某时或永久）/ 已解封 */
function discStatusText(it) {
  const o = it || {};
  if (!o.banned) { return t('未封停账号'); }
  const until = String(o.ban_until || '');
  if (o.alive) { return until ? (t('封停中 · 至 ') + until) : t('封停中 · 永久'); }
  return until ? (t('已解封（原定 ') + until + '）') : t('已解封');
}

/** 封禁天数文案 */
function discDaysText(it) {
  const o = it || {};
  if (!o.banned) { return '—'; }
  const d = Number(o.ban_days || 0);
  return d > 0 ? (d + t(' 天')) : t('永久');
}

/* ============================================================
 * 定位与封禁状态缓存
 * ============================================================ */
const GEO_KEY = 'kimgr_geo';
const BAN_KEY = 'kimgr_ban';

/** 缓存使用者授权的定位（仅 lat/lng，24 小时内复用；不上传明文给展示层） */
function saveGeo(lat, lng) {
  try { localStorage.setItem(GEO_KEY, JSON.stringify({ lat: lat, lng: lng, t: Date.now() })); } catch (e) {}
}

/** 读取已授权的定位；缺失 / 过期 / 非法均返回 null */
function readGeo() {
  try {
    const g = JSON.parse(localStorage.getItem(GEO_KEY) || 'null');
    if (!g || typeof g.lat !== 'number' || typeof g.lng !== 'number') { return null; }
    if (Date.now() - Number(g.t || 0) > 86400000) { return null; }
    return g;
  } catch (e) { return null; }
}

/* ---------- 封禁状态的本地冗余 ----------
 * 同一份状态写入浏览器所有可用的持久位置，读时任一命中即视为封禁：
 *   localStorage  ｜ sessionStorage ｜ Cookie ｜ window.name
 *   IndexedDB     ｜ Cache Storage（异步）
 * 目的是让「随手清一下缓存」不能立刻恢复访问；解封时逐处清除。
 * 全部写入都包在 try/catch 里：任一存储不可用都不影响其余，也不影响主流程。 */
const BAN_COOKIE = 'kimgr_b';
const BAN_IDB = 'kimgr_ban_db';
const BAN_CACHE = 'kimgr-ban-v1';
const BAN_CACHE_URL = '/__kimgr_ban';
const BAN_STORE = 'kv';
const BAN_NAME_RE = /^kimgr-ban\|/;

/** 最小占位对象：Cookie 里只存到期标记，读到后先用它上锁，再由接口补全详情 */
function banStub() {
  return { alive: true, username: '', reasons: [], note: '', ban_until: '', ip_banned: false };
}

function banCookieWrite(b) {
  try {
    if (b) {
      const till = b.ban_until ? Math.floor(new Date(b.ban_until).getTime() / 1000) : 0;
      const d = new Date();
      d.setTime(d.getTime() + 30 * 864e5);
      document.cookie = BAN_COOKIE + '=' + (till > 0 ? till : 'perm')
        + ';expires=' + d.toUTCString() + ';path=/;SameSite=Lax';
    } else {
      document.cookie = BAN_COOKIE + '=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/;SameSite=Lax';
    }
  } catch (e) {}
}

function banCookieRead() {
  try {
    const m = document.cookie.match(/(?:^|;\s*)kimgr_b=([^;]*)/);
    if (!m || !m[1]) { return null; }
    const v = m[1];
    if (v !== 'perm') {
      const till = Number(v);
      if (till > 0 && till * 1000 < Date.now()) { return null; }   // 已到解封时间
    }
    return banStub();
  } catch (e) { return null; }
}

function banIdb(mode, b) {
  return new Promise(function (resolve) {
    try {
      if (!window.indexedDB) { return resolve(null); }
      const req = indexedDB.open(BAN_IDB, 1);
      req.onupgradeneeded = function () {
        try { if (!req.result.objectStoreNames.contains(BAN_STORE)) { req.result.createObjectStore(BAN_STORE); } } catch (e) {}
      };
      req.onerror = function () { resolve(null); };
      req.onsuccess = function () {
        const db = req.result;
        try {
          const st = db.transaction(BAN_STORE, mode === 'read' ? 'readonly' : 'readwrite').objectStore(BAN_STORE);
          const op = (mode === 'read') ? st.get(BAN_KEY) : (b ? st.put(b, BAN_KEY) : st.delete(BAN_KEY));
          op.onsuccess = function () { const r = (mode === 'read') ? (op.result || null) : true; try { db.close(); } catch (e) {} resolve(r); };
          op.onerror = function () { try { db.close(); } catch (e) {} resolve(null); };
        } catch (e) { try { db.close(); } catch (e2) {} resolve(null); }
      };
    } catch (e) { resolve(null); }
  });
}

function banCacheStore(mode, b) {
  return new Promise(function (resolve) {
    try {
      if (!window.caches || !window.Response) { return resolve(null); }
      caches.open(BAN_CACHE).then(function (c) {
        if (mode === 'read') {
          c.match(BAN_CACHE_URL).then(function (r) { return r ? r.text() : null; }).then(function (t) {
            try { resolve(t ? JSON.parse(t) : null); } catch (e) { resolve(null); }
          }).catch(function () { resolve(null); });
        } else {
          const p = b
            ? c.put(BAN_CACHE_URL, new Response(JSON.stringify(b), { headers: { 'Content-Type': 'application/json' } }))
            : c.delete(BAN_CACHE_URL);
          p.then(function () { resolve(true); }).catch(function () { resolve(null); });
        }
      }).catch(function () { resolve(null); });
    } catch (e) { resolve(null); }
  });
}

/** 写入全部可用位置；b 为 null 表示解封，逐处清除 */
function saveBanCache(b) {
  const json = b ? JSON.stringify(b) : '';
  try { if (b) { localStorage.setItem(BAN_KEY, json); } else { localStorage.removeItem(BAN_KEY); } } catch (e) {}
  try { if (b) { sessionStorage.setItem(BAN_KEY, json); } else { sessionStorage.removeItem(BAN_KEY); } } catch (e) {}
  banCookieWrite(b);
  try {
    const cur = String(window.name || '');
    const kept = cur.replace(/^kimgr-ban\|[\s\S]*$/, '');
    window.name = b ? ('kimgr-ban|' + json) : kept;
  } catch (e) {}
  banIdb(b ? 'write' : 'delete', b);
  banCacheStore(b ? 'write' : 'delete', b);
}

/** 同步读取（localStorage / sessionStorage / Cookie / window.name）；任一命中即返回 */
function readBanCache() {
  const found = [];
  try { const v = localStorage.getItem(BAN_KEY); if (v) { found.push(JSON.parse(v)); } } catch (e) {}
  try { const v = sessionStorage.getItem(BAN_KEY); if (v) { found.push(JSON.parse(v)); } } catch (e) {}
  const ck = banCookieRead();
  if (ck) { found.push(ck); }
  try {
    const m = String(window.name || '').match(/^kimgr-ban\|([\s\S]*)$/);
    if (m) { found.push(JSON.parse(m[1])); }
  } catch (e) {}
  for (let i = 0; i < found.length; i++) { if (found[i]) { return found[i]; } }
  return null;
}

/** 异步读取（IndexedDB / Cache Storage），供启动后再补一次校验 */
function readBanCacheAsync() {
  return Promise.all([banIdb('read'), banCacheStore('read')]).then(function (r) {
    return r[0] || r[1] || null;
  }).catch(function () { return null; });
}

/** 向上取整数公里的中文描述 */
function kmText(km) {
  const n = Number(km);
  if (!isFinite(n) || n < 0) { return ''; }
  return (n < 1 ? '不到 1' : String(Math.round(n))) + t(' 公里');
}

/**
 * 「我不是当事人」位置校验：先说明为什么需要定位，用户同意后再申请浏览器定位权限。
 * 服务端按「与封禁锚点的距离」判定：明显不在同一片区域 → 放行。
 */
async function banGeoCheck(lockEl) {
  const okGo = await dialog(
    t('校验你的位置'),
    t('本站按访问来源地址限制违规者。同一个地址常被很多人共用（学校、公司、公共网络），直接封禁可能误伤到与此事无关的你。')
    + '\n\n'
    + t('授权定位后，会用你的大致位置判断你是否与当事人处在同一片区域：相距较远 → 判定为不同的人、立即恢复访问；')
    + t('无明显差别 → 维持限制。位置仅用于本次判断，不保存坐标明文。'),
    t('允许定位并校验')
  );
  if (!okGo) { return; }
  if (!navigator.geolocation) { toast(t('当前浏览器不支持定位'), 'err'); return; }

  toast('正在获取位置…');
  navigator.geolocation.getCurrentPosition(
    async function (pos) {
      const lat = pos.coords.latitude, lng = pos.coords.longitude;
      try {
        const r = await api('discipline', 'geo', { lat: lat, lng: lng }, { silent: true, tries: 1 });
        if (r && r.blocked === false) {
          saveGeo(lat, lng);
          saveBanCache(null);
          state.ban = null;
          toast('已确认你不在限制区域，正在恢复访问');
          /* 此前的接口全部被服务端拒绝，页面数据已不完整，需要重新拉取 —— 这里的整页刷新是必要的 */
          setTimeout(function () { location.reload(); }, 700);
        } else {
          toast('校验结果：你与当事人处在同一区域' + (r && r.distance >= 0 ? t('（相距 ') + kmText(r.distance) + '）' : ''));
        }
      } catch (e) { toast((e && e.message) || t('校验失败'), 'err'); }
    },
    function (err) { toast('未能获取定位：' + ((err && err.message) || t('已拒绝授权')), 'err'); },
    { timeout: 8000, maximumAge: 300000 }
  );
}

let __banEl = null;

/** 全屏封禁说明（不可关闭）。$info 为 start.php 下发的 ban 对象。 */
function showBanLock(info) {
  if (__banEl) { return __banEl; }
  const b = info || {};
  const reasons = (b.reasons && b.reasons.length) ? b.reasons : [];
  const el = document.createElement('div');
  el.className = 'banlock';
  el.innerHTML = `
    <div class="banlock-inner dialog">
      <div class="banlock-ic">${I_SHIELD}</div>
      <h2>访问已被限制</h2>
      <p class="banlock-sub">本站已对相关账号与来源地址作出处理。如有异议，请通过站内反馈或联系管理员。</p>
      <dl class="kv">
        <dt>处理对象</dt><dd>${esc(b.username || t('（未知）'))}</dd>
        <dt>封禁状态</dt><dd>${esc(discStatusText(b))}</dd>
        <dt>封禁天数</dt><dd>${esc(discDaysText(b))}</dd>
        <dt>解封时间</dt><dd>${b.alive ? (b.ban_until ? esc(b.ban_until) : t('不会自动解封（永久）')) : t('已结束')}</dd>
        ${b.ip_banned ? '<dt>来源地址</dt><dd>已一并封禁</dd>' : ''}
      </dl>
      ${reasons.length ? '<div class="banlock-reasons">' + reasons.map(r => '<span class="disc-chip">' + esc(r) + '</span>').join('') + '</div>' : ''}
      ${b.note ? '<div class="disc-note"><span class="disc-note-k">补充说明</span>' + esc(b.note) + '</div>' : ''}
      <div class="banlock-actions">
        <button class="btn-ghost" id="banGeo">我不是当事人 · 校验位置</button>
        <button class="btn-ghost" id="banSwitch">切换账号登录</button>
      </div>
      <p class="tiny muted">解除限制前，本站功能不可用。若你与该地址的其他使用者并非同一人，可用位置校验恢复访问。</p>
    </div>`;
  document.body.appendChild(el);
  __banEl = el;
  const gb = el.querySelector('#banGeo');
  if (gb) { gb.addEventListener('click', function () { banGeoCheck(el); }); }
  const sw = el.querySelector('#banSwitch');
  if (sw) {
    sw.addEventListener('click', function () {
      try { setToken(''); } catch (e) {}
      location.href = ((typeof window !== 'undefined' && window.__BASE) ? String(window.__BASE) : '') + '/login';
    });
  }
  return el;
}

function hideBanLock() {
  if (__banEl) { try { __banEl.remove(); } catch (e) {} __banEl = null; }
}

const DISC_SEEN_KEY = 'kimgr_disc_seen';

/**
 * 节日弹窗：当天有节日主题时提示一次（同一天只弹一次）。
 * 内容只说「今天是什么节、启用了哪套主题」，详情走「关于今天」页面。
 */
function maybeFestivalPopup() {
  const fest = (typeof window !== 'undefined' && window.__FESTIVAL) ? window.__FESTIVAL : null;
  if (!fest || !Array.isArray(fest.today) || !fest.today.length) { return; }
  const sig = String(fest.date || '') + '|' + fest.today.map(function (x) { return x.key; }).join(',');
  try { if (localStorage.getItem('kimgr_fest_pop') === sig) { return; } } catch (e) {}

  const names = fest.today.map(function (x) { return festName(x); }).join(' · ');
  const theme = fest.today.map(function (x) { return t(x.desc); }).join(' ／ ');

  const scrim = document.getElementById('dialogScrim');
  const box = document.getElementById('dialog');
  if (!scrim || !box) { return; }
  box.className = 'dialog glass';
  box.innerHTML = `<h3>${esc(t('今天是') + t('：') + names)}</h3>`
    + `<p class="tiny muted">${esc(theme)}</p>`
    + `<div class="dialog-actions">`
    + `<button class="btn-ghost" data-r="0">${esc(t('知道了'))}</button>`
    + `<button class="btn" data-r="1">${esc(t('看看这个节日'))}</button>`
    + `</div>`;
  scrim.hidden = false;
  const close = function (go) {
    scrim.hidden = true;
    box.innerHTML = '';
    scrim.onclick = null;
    if (go) { document.dispatchEvent(new CustomEvent('kimgr:navigate', { detail: '#/today' })); }
  };
  box.querySelectorAll('[data-r]').forEach(function (b) {
    b.addEventListener('click', function () { close(b.dataset.r === '1'); });
  });
  scrim.onclick = function (e) { if (e.target === scrim) { close(false); } };

  try { localStorage.setItem('kimgr_fest_pop', sig); } catch (e) {}
}

/** 最新通报弹窗（可关闭）。$item 来自 start.php 的 disc。 */
function showDiscPopup(item) {
  const it = item || {};
  const el = document.createElement('div');
  el.className = 'discpop-scrim';
  el.innerHTML = `
    <div class="discpop dialog">
      <div class="discpop-head">
        <span class="discpop-ic">${I_SHIELD}</span>
        <h3>最新违纪通报</h3>
        <button class="discpop-x" id="discX" aria-label="关闭">${I_CROSS}</button>
      </div>
      <div class="discpop-body">
        <div class="discpop-who">${esc(it.username || t('（未知用户）'))} <span class="tiny muted">· ${esc(it.created || '')}</span></div>
        <div class="discpop-status"><span class="disc-chip ${it.alive ? 'on' : (it.banned ? 'off' : '')}">${esc(discStatusText(it))}</span> <span class="tiny muted">封禁 ${esc(discDaysText(it))}</span></div>
        ${it.note ? '<div class="disc-note"><span class="disc-note-k">补充说明</span>' + esc(it.note) + '</div>' : ''}
        ${(it.reasons && it.reasons.length) ? '<ol class="disc-reasons">' + it.reasons.map(r => '<li>' + esc(r) + '</li>').join('') + '</ol>' : ''}
      </div>
      <div class="discpop-actions">
        <button class="btn-ghost" id="discMore">查看全部</button>
        <button class="btn" id="discOk">我知道了</button>
      </div>
    </div>`;
  document.body.appendChild(el);

  const close = function (go) {
    try { localStorage.setItem(DISC_SEEN_KEY, String(it.id)); } catch (e) {}
    try { el.remove(); } catch (e) {}
    if (go && typeof window.__navigate === 'function') { window.__navigate('#/discipline/' + it.id); }
  };
  const x = el.querySelector('#discX'); if (x) { x.addEventListener('click', () => close(false)); }
  const ok = el.querySelector('#discOk'); if (ok) { ok.addEventListener('click', () => close(false)); }
  const more = el.querySelector('#discMore'); if (more) { more.addEventListener('click', () => close(true)); }
  el.addEventListener('click', e => { if (e.target === el) { close(false); } });
}

/** 有新通报才弹（按 id 缓存「已看过」，同一条件不再重复弹） */
function maybeDiscPopup(item) {
  const it = item || {};
  if (!it.id) { return false; }
  let seen = 0;
  try { seen = Number(localStorage.getItem(DISC_SEEN_KEY) || 0); } catch (e) {}
  if (Number(it.id) <= seen) { return false; }
  if (__banEl) { return false; }        // 已被全屏说明盖住，不叠加弹窗
  showDiscPopup(it);
  return true;
}

/* ============================================================
 * 开屏活动提示：主题征集
 * ------------------------------------------------------------
 * 同一设备 14 天内只弹一次；关闭即记时间戳，不依赖登录态。
 * 内容与主题目录页共用 honoursCatalog()，避免两处措辞不一致。
 * ============================================================ */
function maybeCampaignPopup() {
  const KEY = 'kimgr_campaign_themes';
  const COOL = 14 * 86400000;
  let last = 0;
  try { last = Number(localStorage.getItem(KEY) || 0); } catch (e) {}
  const now = Date.now();
  if (last > 0 && now - last < COOL) { return false; }

  const scrim = document.getElementById('dialogScrim');
  const box = document.getElementById('dialog');
  if (!scrim || !box) { return false; }

  const rows = honoursCatalog().map(function (x) {
    return '<li><span class="hd-mark">' + x.html + '</span>'
      + '<span class="hd-txt"><b>' + esc(x.label) + '</b>'
      + '<span class="tiny muted">' + esc(x.hint) + '</span></span></li>';
  }).join('');

  box.className = 'dialog glass';
  box.innerHTML = '<h3>' + t('主题征集进行中') + '</h3>'
    + '<p class="tiny muted">' + t('做一套界面配色交上来，通过后全站可用；够格还有徽标挂在名字旁边，像管理员的标识一样。') + '</p>'
    + '<ul class="honour-list">' + rows + '</ul>'
    + '<p class="tiny muted">' + t('每人默认 1 个投稿名额，被拒不占额度，撤回会把名额还回来。') + '</p>'
    + '<div class="dialog-actions">'
    + '<button class="btn-ghost" data-r="0">' + t('以后再说') + '</button>'
    + '<button class="btn" data-r="1">' + t('去投稿') + '</button>'
    + '</div>';
  scrim.hidden = false;

  const close = function (go) {
    scrim.hidden = true;
    box.innerHTML = '';
    scrim.onclick = null;
    try { localStorage.setItem(KEY, String(Date.now())); } catch (e) {}
    if (go) { document.dispatchEvent(new CustomEvent('kimgr:navigate', { detail: '#/theme' })); }
  };
  box.querySelectorAll('[data-r]').forEach(function (b) {
    b.addEventListener('click', function () { close(b.dataset.r === '1'); });
  });
  scrim.onclick = function (e) { if (e.target === scrim) { close(false); } };
  return true;
}

/* ========== md.js ========== */
/**
 * Markdown 渲染（文档页与 AI 回复共用）
 * ------------------------------------------------------------
 * 行式解析：标题 / 列表 / 引用 / 代码块 / 表格 / 行内语法。
 * 全部内容先转义再拼装，插入的标签固定，用户内容无法逃逸。
 * 第三个环节的 inlineExtra 钩子用于在「已转义的单个行内片段」上追加替换
 * （站内表情、图片链接等），避免调用方重复实现解析。
 */


function mdToHtml(md, inlineExtra) {
  const lines = String(md).split(/\r?\n/);
  let html = '';
  let i = 0;
  let inCode = false, codeBuf = [], inList = '', inTable = false, tableBuf = [];

  /* 先转义 → 再行内语法 → 最后交给调用方的挂载钩子（表情 / 图片等）。
     顺序保证：用户内容永远在转义之后被处理，无法注入标签。 */
  const inline = s => {
    let h = esc(s)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, function (m, text, href) {
        /* 协议白名单：站内相对路径、http(s)、mailto 之外一律降级为纯文本。
           否则 [点我](javascript:...) 会变成一个能执行脚本的链接。 */
        var h = String(href).trim();
        var inside = /^(\/|#|\.\/|\.\.\/)/.test(h);
        var safe = inside || /^(https?:\/\/|mailto:)/i.test(h);
        if (!safe) return text;
        return '<a href="' + h + '"' + (inside ? '' : ' target="_blank" rel="noopener noreferrer"') + '>' + text + '</a>';
      });
    return (typeof inlineExtra === 'function') ? inlineExtra(h) : h;
  };

  const flushTable = () => {
    if (!tableBuf.length) return;
    const rows = tableBuf.filter(r => !/^\s*\|?[\s:\-|]+\|?\s*$/.test(r));
    let tblHtml = '<table>';
    rows.forEach((r, idx) => {
      const cells = r.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      const tag = idx === 0 ? 'th' : 'td';
      tblHtml += '<tr>' + cells.map(c => `<${tag}>${inline(c)}</${tag}>`).join('') + '</tr>';
    });
    tblHtml += '</table>';
    html += tblHtml;
    tableBuf = []; inTable = false;
  };

  const closeList = () => { if (inList) { html += '</' + inList + '>'; inList = ''; } };

  for (i = 0; i < lines.length; i++) {
    let line = lines[i];

    if (/^```/.test(line)) {
      if (inCode) { html += '<pre><code>' + esc(codeBuf.join('\n')) + '</code></pre>'; codeBuf = []; inCode = false; }
      else { closeList(); inCode = true; }
      continue;
    }
    if (inCode) { codeBuf.push(line); continue; }

    if (/^\s*\|.*\|\s*$/.test(line)) { inTable = true; tableBuf.push(line); continue; }
    else if (inTable) { flushTable(); }

    /* 分隔线：--- / *** / ___（独占一行）。须在列表规则之前判定，
       否则会被误当成普通段落而原样显示。 */
    if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { closeList(); html += '<hr>'; continue; }

    if (/^####\s+/.test(line)) { closeList(); html += '<h4>' + inline(line.replace(/^####\s+/, '')) + '</h4>'; continue; }
    if (/^###\s+/.test(line)) { closeList(); html += '<h3>' + inline(line.replace(/^###\s+/, '')) + '</h3>'; continue; }
    if (/^##\s+/.test(line)) { closeList(); html += '<h2>' + inline(line.replace(/^##\s+/, '')) + '</h2>'; continue; }
    if (/^#\s+/.test(line)) { closeList(); html += '<h1>' + inline(line.replace(/^#\s+/, '')) + '</h1>'; continue; }
    if (/^\s*>\s?/.test(line)) { closeList(); html += '<blockquote>' + inline(line.replace(/^\s*>\s?/, '')) + '</blockquote>'; continue; }
    if (/^\s*[-*]\s+/.test(line)) {
      if (inList !== 'ul') { closeList(); html += '<ul>'; inList = 'ul'; }
      html += '<li>' + inline(line.replace(/^\s*[-*]\s+/, '')) + '</li>'; continue;
    }
    if (/^\s*\d+[.)]\s+/.test(line)) {
      if (inList !== 'ol') { closeList(); html += '<ol>'; inList = 'ol'; }
      html += '<li>' + inline(line.replace(/^\s*\d+[.)]\s+/, '')) + '</li>'; continue;
    }
    if (/^\s*$/.test(line)) { closeList(); continue; }

    closeList();
    html += '<p>' + inline(line) + '</p>';
  }
  if (inCode) html += '<pre><code>' + esc(codeBuf.join('\n')) + '</code></pre>';
  flushTable();
  closeList();
  return html;
}

/* ========== icons.js ========== */
/**
 * 图标注册表 —— 全站图标唯一来源
 * ------------------------------------------------------------
 * 三种来源：
 *   ① 内置：24×24 viewBox 的 SVG path（默认值，永远可用）
 *   ② 主题覆盖：主题 JSON 按「位置名」注入 img: / data: / css| 前缀
 *   ③ 静态槽位：页面写死的位置用 <span class="ic-slot" data-ic="位置名">，
 *      主题切换后由 MutationObserver 自动换掉，无需重绘整页。
 * 页面统一走 T(slot, base) 或 IC(slot)。
 */
const I = {
  rank: 'M6 3h12v3h2a3 3 0 0 1 0 6h-1.2A6 6 0 0 1 13 16.9V19h3v2H8v-2h3v-2.1A6 6 0 0 1 5.2 12H4a3 3 0 0 1 0-6h2V3z',
  play: 'M8 5v14l11-7z',
  send: 'M3 20l18-8L3 4v6l12 2-12 2v6z',
  search: 'M10 4a6 6 0 1 0 3.7 10.7l4.3 4.3 1.4-1.4-4.3-4.3A6 6 0 0 0 10 4zm0 2a4 4 0 1 1 0 8 4 4 0 0 1 0-8z',
  vote: 'M12 2l3 6 6.5.9-4.7 4.6 1.1 6.5L12 17l-5.9 3 1.1-6.5L2.5 8.9 9 8z',
  crown: 'M4 8l4 4 4-6 4 6 4-4-1.5 10h-13L4 8z',
  snow: 'M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9',
  mail: 'M3 6h18v12H3V6zm2 2l7 5 7-5',
  rule: 'M6 3h9l4 4v14H6V3zm8 1v4h4',
  list: 'M4 6h16M4 12h16M4 18h10',
  users: 'M9 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm7 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3 3-5 6-5s6 2 6 5H3zm13-5c2.5 0 5 1.4 5 4h-5V15z',
  info: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z',
  login: 'M10 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-8v-2h8V5h-8V3zM3 12l5-5v3h6v4H8v3l-5-5z',
  logout: 'M14 3h6v18h-6v-2h4V5h-4V3zM10 7l-5 5 5 5v-3h6v-4h-6V7z',
  doc: 'M6 2h8l4 4v16H6V2zm7 1.5V7h3.5L13 3.5zM8 11h8v2H8v-2zm0 4h8v2H8v-2z',
  plug: 'M9 2v5H7V2h2zm6 0v5h-2V2h2zM5 9h14v3a7 7 0 0 1-7 7 7 7 0 0 1-7-7V9zm5 11h4v2h-4v-2z',
  heart: 'M12 21s-7.5-4.7-9.3-9A5.5 5.5 0 0 1 12 6.6 5.5 5.5 0 0 1 21.3 12c-1.8 4.3-9.3 9-9.3 9z',
  lock: 'M12 2a5 5 0 0 1 5 5v2h1a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2h1V7a5 5 0 0 1 5-5zm0 2a3 3 0 0 0-3 3v2h6V7a3 3 0 0 0-3-3zm0 9a1.6 1.6 0 0 1 .9 2.9V18h-1.8v-2.1A1.6 1.6 0 0 1 12 13z',
  gear: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm9 4l-2 1.5.3 2.5-2 1-1.8-1.8-2.3.8L12 18l-1.2-2-2.3-.8L6.7 17l-2-1 .3-2.5L3 12l2-1.5L4.7 8l2-1 1.8 1.8 2.3-.8L12 6l1.2 2 2.3.8L17.3 7l2 1-.3 2.5L21 12z',
  shield: 'M12 2 4 5.2v5.9c0 4.7 3.3 8.8 8 10.9 4.7-2.1 8-6.2 8-10.9V5.2L12 2z',
  clock: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm1 3v5.6l4 2.3-1 1.7-5-2.9V7h2z',
  /* —— 以下为 v3.61.3 新增：把 75 个位置全部落到真实图标 —— */
  chevronLeft: 'M15 5l-7 7 7 7 1.4-1.4L10.8 12l5.6-5.6z',
  chevronDown: 'M7 10l5 5 5-5z',
  close: 'M18.3 5.7 12 12l6.3 6.3-1.4 1.4L10.6 13.4 4.3 19.7 2.9 18.3 9.2 12 2.9 5.7 4.3 4.3l6.3 6.3 6.3-6.3z',
  more: 'M12 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm0 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm0 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  star: 'M12 2.6l3 6.1 6.7 1-4.9 4.7 1.2 6.6L12 17.8 5.9 21l1.2-6.6-4.9-4.7 6.7-1z',
  comment: 'M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-5 4V6a2 2 0 0 1 2-2z',
  reply: 'M10 9V5l-7 7 7 7v-4.1c5 0 8.5 1.6 11 5.1-1-5-4-10-11-11z',
  copy: 'M8 3h9a2 2 0 0 1 2 2v11h-2V5H8V3zM5 7h9a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z',
  share: 'M18 16a3 3 0 0 0-2 .8l-7-4a3 3 0 0 0 0-1.6l7-4A3 3 0 1 0 15 5l-7 4a3 3 0 0 0 0 2l7 4A3 3 0 1 0 18 16z',
  edit: 'M3 17.2V21h3.8L17.8 10 14 6.2 3 17.2zM20.7 7.1a1 1 0 0 0 0-1.4l-2.4-2.4a1 1 0 0 0-1.4 0l-1.8 1.8L18.9 8.9l1.8-1.8z',
  trash: 'M6 7h12l-1 13a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L6 7zm3-4h6l1 2h4v2H4V5h4l1-2z',
  flag: 'M5 3h10l4 4v6h-7l-3 3H5V3zm2 2v9h1l3-3h6V8l-3-3H7z',
  stop: 'M6 6h12v12H6z',
  retry: 'M12 5V2L8 6l4 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z',
  download: 'M11 3h2v9l3.5-3.5 1.4 1.4L12 16 6.1 9.9l1.4-1.4L11 12V3zM5 19h14v2H5z',
  expand: 'M4 4h6v2H6v4H4V4zm10 0h6v6h-2V6h-4V4zM4 14h2v4h4v2H4v-6zm14 0h2v6h-6v-2h4v-4z',
  eye: 'M12 5c5 0 9 4.5 9 7s-4 7-9 7-9-4.5-9-7 4-7 9-7zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  eyeOff: 'M2 4.3 3.4 3l17.6 17.6-1.4 1.3-3.2-3.2A9.9 9.9 0 0 1 12 19c-5 0-9-4.5-9-7 0-1.4 1.3-3.4 3.4-4.8L2 5.6V4.3zM12 7c5 0 9 4.5 9 7 0 1.2-.9 2.6-2.4 3.7l-3-3A4 4 0 0 0 12 7z',
  smile: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16zM8.5 9.5a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6zm7 0a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6zM7.6 14.2a1 1 0 0 1 1.4-.1 4.6 4.6 0 0 0 3.4 1.5 4.6 4.6 0 0 0 3.4-1.5 1 1 0 0 1 1.4 1.4A6.6 6.6 0 0 1 12 17a6.6 6.6 0 0 1-4.8-2.8z',
  image: 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm1 12h14l-4.5-6-3.5 4.5-2.5-2.5L5 17zm3.5-7a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2z',
  video: 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm1 2v10h14V7H5zm3.4 1.2 6.2 3.8-6.2 3.8V8.2z',
  upload: 'M12 3l5.4 5.6L16 10l-4-4v8h-2V6l-4 4-1.4-1.4L12 3zM5 19h14v2H5z',
  at: 'M16 12v1.5a4.5 4.5 0 0 1-9 0V12a5 5 0 1 1 10 0v1a2.5 2.5 0 1 1-5 0v-1h2v1a.5.5 0 0 0 1 0V12a3 3 0 1 0-6 0v1.5a2.5 2.5 0 0 0 5 0V12h2z',
  cpu: 'M9 2h2v2h2V2h2v2h3a1 1 0 0 1 1 1v3h2v2h-2v2h2v2h-2v3a1 1 0 0 1-1 1h-3v2h-2v-2h-2v2H9v-2H6a1 1 0 0 1-1-1v-3H3v-2h2v-2H3V8h2V5a1 1 0 0 1 1-1h3V2zm-2 5v10h10V7H7z',
  brain: 'M12 3a7 7 0 0 0-4 12.7V19a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-3.3A7 7 0 0 0 12 3zM9 22h6v1H9v-1z',
  filter: 'M3 5h18l-7 8v6l-4 2v-8L3 5z',
  sort: 'M3 6h13v2H3V6zm0 5h10v2H3v-2zm0 5h7v2H3v-2zM17 8l4 4h-3v6h-2v-6h-3l4-4z',
  refresh: 'M12 5V2L8 6l4 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z',
  pause: 'M7 5h3v14H7V5zm7 0h3v14h-3V5z',
  fullscreen: 'M4 4h6v2H6v4H4V4zm10 0h6v6h-2V6h-4V4zM4 14h2v4h4v2H4v-6zm14 0h2v6h-6v-2h4v-4z',
  mute: 'M4 9h4l5-4v14l-5-4H4V9zm12.5 3 2.8-2.8 1.4 1.4-2.8 2.8 2.8 2.8-1.4 1.4-2.8-2.8-2.8 2.8-1.4-1.4 2.8-2.8-2.8-2.8 1.4-1.4 2.8 2.8z',
  spinner: 'M12 3a9 9 0 1 0 9 9h-2a7 7 0 1 1-7-7V3z',
  inbox: 'M5 3h14l3 10v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6L5 3zm0 2L3 13h5l1.5 2h5L16 13h5L19 5H5z',
  alert: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z',
  check: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-1 14.4-4-4 1.4-1.4 2.6 2.6 5.6-5.6L18 9.4l-7 7z',
  warning: 'M12 2 1 21h22L12 2zm1 15h-2v-2h2v2zm0-4h-2V9h2v4z',
  offline: 'M2.1 3.5 3.5 2.1l18.4 18.4-1.4 1.4-3-3H12v-2h3.6l-2.2-2.2H12v-2h.1L12 10.9A6 6 0 0 0 8.5 17H8v2h1.5A8 8 0 0 0 4.2 12.3L2.1 3.5zM12 4c3.5 0 6.7 1.4 9 3.6l-1.5 1.5A9.9 9.9 0 0 0 12 6 9.9 9.9 0 0 0 4.5 9.1L3 7.6A12.9 12.9 0 0 1 12 4z',
  badge: 'M12 2l2.4 2 3.1-.3.9 3 2.7 1.7-1.4 2.9 1.4 2.9-2.7 1.7-.9 3-3.1-.3L12 22l-2.4-2-3.1.3-.9-3-2.7-1.7L4.3 12 2.9 9.1l2.7-1.7.9-3 3.1.3L12 2zm-1 13.5 5-5-1.4-1.4L11 12.7 8.4 10.1 7 11.5l4 4z',
  palette: 'M12 3a9 9 0 0 0 0 18h1.5a2 2 0 0 0 0-4H12a2 2 0 0 1 0-4h2a7 7 0 0 0 7-7c0-1.7-1.3-3-3-3h-2a1 1 0 0 1-1-1c0-1.1-.9-2-2-2h-1zM7.5 10a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm3-4a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm5 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm3.5 4a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z',
  globe: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm6.9 7h-3a15.6 15.6 0 0 0-1.4-3.6A8 8 0 0 1 18.9 9zM12 4.1c.7 1 1.3 2.4 1.7 4.9h-3.4c.4-2.5 1-3.9 1.7-4.9zM4.1 11h3c.1 1.2.3 2.4.7 3.5H4.5a8 8 0 0 1-.4-3.5zm3.5 5.5h2.4c.4 1.3.9 2.5 1.5 3.3A8 8 0 0 1 7.6 16.5zM9.1 6.4A15.6 15.6 0 0 0 7.7 9h-3a8 8 0 0 1 4.4-2.6zM17 15.5h3a8 8 0 0 1-4.5 2.6c.6-1 1.1-2.1 1.5-3.4.3-1.1.5-2.2.6-3.2h-.1c-.1 1.2-.2 2.4-.5 3.4zM14.4 4.4c.6.8 1.1 2 1.5 3.6h3.3a8 8 0 0 0-3.3-3.3l-1.5-.3z',
  sun: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 1h1.5v3H12V1zm0 19h1.5v3H12v-3zM1 12h3v1.5H1V12zm19 0h3v1.5h-3V12zM4.2 2.8 5.6 4.2 3.4 6.4 2 5zm16.4 12.4 1.4 1.4-2.2 2.2-1.4-1.4zM22 5l-1.4-1.4-2.2 2.2 1.4 1.4zM3.4 17.6l2.2 2.2L7 18.4 4.8 16.2z',
  moon: 'M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9z',
  auto: 'M12 2a10 10 0 1 0 0 20V2zm0 2v16a8 8 0 0 1 0-16z',
  menu: 'M4 7h16v2H4V7zm0 4h16v2H4v-2zm0 4h16v2H4v-2z',
  plus: 'M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6V5z',
  activity: 'M3 12h4l3 8 4-16 3 8h4v2h-5.5l-1.7-4.6L10 20l-3-6H3z',

  /* 登录设备图标：形状差异要一眼能分，不靠颜色 */
  monitor: 'M3 4h18a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-7v3h3v2H7v-2h3v-3H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm1 2v8h16V6H4z',
  phone: 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm0 2v14h8V4H8zm3 15.2h2v1.4h-2v-1.4z',
  tablet: 'M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm0 2v14h12V4H6zm5 15h2v1.4h-2v-1.4z',
  tv: 'M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-6.6l2.6 3-1.6 1.2L11 17.5l-3.4 3.7L6 20l2.6-3H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm0 2v9h16V6H4z',
  car: 'M5.5 6l1.6-3h9.8l1.6 3H20a2 2 0 0 1 2 2v9a1 1 0 0 1-1 1h-1v2h-2v-2H6v2H4v-2H3a1 1 0 0 1-1-1V8a2 2 0 0 1 2-2h1.5zM8 8.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm8 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z',
  kimi: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm-1.2 5.5v9l2.6-2.6 2 2.6 1.7-1.3-2-2.6 3.1-.6-1-2.3-6.4 1.4V7.5z',};

/**
 * 位置 → 内置图标键。共 75 个位置，与 theme-json.js 的 SLOTS 一一对应。
 * 主题 JSON 的 icons 字段用这些键做位置名。
 */
const SLOT_KEYS = {
  'nav.total': 'rank', 'nav.vote': 'vote', 'nav.gods': 'crown', 'nav.cold': 'snow',
  'nav.chat': 'comment', 'nav.submit': 'plus', 'nav.mine': 'users', 'nav.help': 'doc',
  'nav.feedback': 'mail', 'nav.admin': 'shield', 'nav.monitor': 'activity', 'nav.today': 'info',
  'action.back': 'chevronLeft', 'action.close': 'close', 'action.more': 'more',
  'action.vote': 'heart', 'action.star': 'star', 'action.comment': 'comment',
  'action.reply': 'reply', 'action.copy': 'copy', 'action.share': 'share',
  'action.external': 'plug', 'action.edit': 'edit', 'action.delete': 'trash',
  'action.report': 'flag', 'action.send': 'send', 'action.stop': 'stop',
  'action.retry': 'retry', 'action.download': 'download', 'action.expand': 'expand',
  'tab.rank': 'rank', 'tab.chat': 'comment', 'tab.mine': 'users',
  'ui.menu': 'menu', 'ui.theme': 'gear',
  'field.search': 'search', 'field.password': 'eye', 'field.emoji': 'smile',
  'field.image': 'image', 'field.video': 'video', 'field.upload': 'upload',
  'field.mention': 'at', 'field.model': 'cpu', 'field.think': 'brain',
  'field.filter': 'filter', 'field.sort': 'sort', 'field.refresh': 'refresh',
  'media.play': 'play', 'media.pause': 'pause', 'media.fullscreen': 'fullscreen',
  'media.mute': 'mute',
  'state.loading': 'spinner', 'state.empty': 'inbox', 'state.error': 'alert',
  'state.success': 'check', 'state.warn': 'warning', 'state.offline': 'offline',
  'user.login': 'login', 'user.logout': 'logout', 'user.avatar': 'users',
  'user.admin': 'shield', 'user.verified': 'badge',
  'theme.light': 'sun', 'theme.dark': 'moon', 'theme.auto': 'auto',
  'theme.palette': 'palette', 'theme.lang': 'globe',
  'doc.community': 'rule', 'doc.terms': 'doc', 'doc.privacy': 'lock', 'doc.features': 'doc',
  'doc.criteria': 'rule', 'doc.ranking': 'list', 'doc.changelog': 'clock', 'doc.ai': 'info',
};

/** 当前生效的覆盖：slot → img: / data: / css|slot / path */
let OVR = {};

/** 取某位置的图标值；未覆盖时返回内置值 */
function T(slot, base) {
  var v = OVR[slot];
  return (typeof v === 'string' && v) ? v : base;
}

/**
 * 渲染图标。
 *   'img:URL' / 'data:image/...' → <img>
 *   'css|<slot>'                 → <i>（样式由主题注入的 .ti-<slot> 规则提供）
 *   其它（SVG path）              → <svg><path>
 */
function icon(x) {
  var s = (x == null) ? '' : String(x);
  if (s.slice(0, 4) === 'img:') {
    return '<img class="ic ic-img" src="' + escAttrJs(s.slice(4)) + '" alt="" draggable="false" referrerpolicy="no-referrer">';
  }
  if (s.slice(0, 5) === 'data:') {
    return '<img class="ic ic-img" src="' + escAttrJs(s) + '" alt="" draggable="false" referrerpolicy="no-referrer">';
  }
  if (s.slice(0, 4) === 'css|') {
    /* slot 里的点不能进 class 名：nav.total → ti-nav-total */
    return '<i class="ic ti-' + s.slice(4).replace(/\./g, '-') + '"></i>';
  }
  return '<svg viewBox="0 0 24 24" class="ic"><path d="' + escAttrJs(s) + '"/></svg>';
}

/** 属性转义（不依赖 DOM） */
function escAttrJs(s) {
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/'/g, '&#39;');
}

/** 取某位置的覆盖值（没有则空串） */
function TIcon(slot) {
  var v = OVR[slot];
  return (typeof v === 'string') ? v : '';
}

/* 页面上写死的图标（底部 tab、菜单按钮等 HTML 里的 SVG）：
   主题覆盖时才替换，清除主题时还原原样。 */
const STATIC_ORIG = new WeakMap();

/**
 * 生成一个可被主题替换的图标位。
 *   IC('action.vote')            → 内置心形 path
 *   IC('action.vote','tiny')     → 额外加尺寸修饰类
 * 生成的元素带 data-ic，主题切换后由观察器自动换掉，无需重绘整页。
 */
function IC(slot, mod) {
  var key = SLOT_KEYS[slot];
  var inner = '<svg viewBox="0 0 24 24" class="ic"><path d="' + escAttrJs(key ? I[key] : '') + '"/></svg>';
  return '<span class="ic-slot' + (mod ? ' ' + mod : '') + '" data-ic="' + escAttrJs(slot) + '">' + inner + '</span>';
}

/** 给单个节点套用覆盖（有覆盖则替换，无覆盖则还原） */
function icApplyNode(el) {
  if (!el || el.nodeType !== 1) { return; }
  var slot = el.getAttribute('data-ic');
  if (!slot) { return; }
  if (!STATIC_ORIG.has(el)) { STATIC_ORIG.set(el, el.innerHTML); }
  var ovr = TIcon(slot);
  if (ovr) {
    if (el.getAttribute('data-ic-ovr') !== ovr) {
      el.innerHTML = icon(ovr);
      el.setAttribute('data-ic-ovr', ovr);
    }
  } else if (el.getAttribute('data-ic-ovr')) {
    el.innerHTML = STATIC_ORIG.get(el);
    el.removeAttribute('data-ic-ovr');
  }
}

function refreshStaticIcons() {
  var nodes = document.querySelectorAll('[data-ic]');
  for (var i = 0; i < nodes.length; i++) { icApplyNode(nodes[i]); }
}

/* 空状态统一带图标：.empty 里没有 state.empty 时自动补一个，主题可整体替换。
   跳过已经手工加过的（例如评论列表、聊天页）以及空的占位容器。 */
function decorateEmpties(root) {
  var scope = root && root.querySelectorAll ? root : document;
  var nodes = scope.querySelectorAll('.empty');
  for (var i = 0; i < nodes.length; i++) {
    var el = nodes[i];
    if (el.querySelector('[data-ic="state.empty"]')) { continue; }
    if (el.querySelector('[data-ic]')) { continue; }
    el.insertAdjacentHTML('afterbegin', IC('state.empty'));
  }
}

/* 动态插入的节点（聊天、评论、弹窗都是 innerHTML 拼出来的）也要能换图标 */
let _icObserver = null;
function icObserve() {
  if (_icObserver || typeof MutationObserver === 'undefined' || !document.body) { return; }
  _icObserver = new MutationObserver(function (muts) {
    for (var i = 0; i < muts.length; i++) {
      var added = muts[i].addedNodes;
      for (var j = 0; j < added.length; j++) {
        var n = added[j];
        if (n.nodeType !== 1) { continue; }
        icApplyNode(n);
        if (n.classList && n.classList.contains('empty')) { decorateEmpties(n.parentNode || document); }
        if (n.querySelectorAll) {
          var sub = n.querySelectorAll('[data-ic]');
          for (var k = 0; k < sub.length; k++) { icApplyNode(sub[k]); }
        }
      }
    }
  });
  _icObserver.observe(document.body, { childList: true, subtree: true });
  decorateEmpties(document);
}

/** 服务端下发的内置主题图标表：作为基线，自定义主题在其上叠加 */
function themeBaseIcons() {
  if (typeof window === 'undefined' || !window.__THEME_ICONS) { return null; }
  var b = window.__THEME_ICONS;
  return (b && typeof b === 'object') ? b : null;
}

/** 主题应用时注入覆盖表；传空对象即回到服务端基线（没有基线则就是默认图标） */
function applyThemeIcons(map) {
  OVR = {};
  var base = themeBaseIcons();
  if (base) {
    for (var bk in base) {
      if (Object.prototype.hasOwnProperty.call(base, bk) && typeof base[bk] === 'string' && base[bk]) {
        OVR[bk] = base[bk];
      }
    }
  }
  if (map && typeof map === 'object') {
    for (var k in map) {
      if (!Object.prototype.hasOwnProperty.call(map, k)) { continue; }
      if (Object.prototype.hasOwnProperty.call(SLOT_KEYS, k) && typeof map[k] === 'string' && map[k]) {
        OVR[k] = map[k];
      }
    }
  }
  /* 新位置不在 SLOT_KEYS 里也能覆盖（tab.* / ui.* 由 data-ic 直接消费） */
  if (map && typeof map === 'object') {
    for (var k2 in map) {
      if (!Object.prototype.hasOwnProperty.call(map, k2)) { continue; }
      if (typeof map[k2] === 'string' && map[k2] && !OVR[k2]) { OVR[k2] = map[k2]; }
    }
  }
  try { refreshStaticIcons(); icObserve(); } catch (e) {}
}


/* 页面一就绪就开观察：空状态图标与动态插入的槽位不必等主题切换 */
if (typeof document !== 'undefined') {
  var bootIcons = function () { try { applyThemeIcons({}); } catch (e) {} icObserve(); };
  if (document.body) { bootIcons(); }
  else { document.addEventListener('DOMContentLoaded', bootIcons); }
}

/* ========== theme.js ========== */
/**
 * 主题系统：深浅色 / 三主题色（蓝紫、iOS 彩色、自定义）/ 玻璃方案（CSS、WebGL）
 * 两方案共用同一份主题令牌；切换即时生效，不刷新页面。
 */


/* ---------- 限时节日皮肤 ----------
 * 规则只在服务端一处（app/festival.php），这里只读下发结果：
 *   window.__FESTIVAL = { now: 'halloween', list: { halloween: { name, desc, dark }, ... } }
 * now 为空串 = 当前不在任何节日窗口内。每个节日一套独立主题，互不共用。 */
const FEST = (typeof window !== 'undefined' && window.__FESTIVAL) || { now: '', list: {} };

/** 全部节日（含未生效的），键即皮肤 key */
const FESTIVALS = FEST.list || {};
/** 节日皮肤 key 列表 */
const FESTIVAL_KEYS = Object.keys(FESTIVALS);

/** 当前生效的节日 key；无则空串 */
function festivalNow() { return String(FEST.now || ''); }

/** 今天命中的全部节日（可能两个），每项 {key,name,desc,dark} */
function festivalToday() {
  const t = FEST.today;
  return Array.isArray(t) ? t : [];
}

/** 是否处于节日窗口内：节日皮肤是限时项，只在窗口内出现在外观设置里 */
function festivalInWindow() { return festivalNow() !== ''; }

/** 设计风格：只改变「结构语言」（圆角/边框/阴影/背景/字体），主题色仍由下方 ACCENTS 控制。
    节日皮肤由服务端下发并一并并入；窗口外它不会出现在外观设置中。 */
const SKINS = Object.assign({}, FESTIVALS, {
  glass:  { name: '液态玻璃', desc: '磨砂通透' },
  md3:    { name: 'MD3 材质', desc: 'Material You · 色面层级' },
  pixel:  { name: '像素风',   desc: '8-bit 点阵字 · 台阶角' },
  sketch: { name: '手绘风',   desc: '纸纹 · 手绘标题' },
  brutal: { name: '新粗野',   desc: '黑框 · 硬阴影 · 撞色' },
});

const ACCENTS = {
  // 蓝紫色：以紫为主、偏蓝调
  'blue-purple': { name: '蓝紫色', accent: '#6D3BF5', accent2: '#8B5CF6' },
  // 苹果色：Apple 系统色系（系统蓝为主，联动系统绿）
  'ios-colorful': { name: '苹果色', accent: '#007AFF', accent2: '#34C759' },
  'custom': { name: '自定义', accent: '#6D3BF5', accent2: '#8B5CF6' },
};

function hexToHsl(hex) {
  let h = String(hex || '').replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) h = '7C3AED';
  const r = parseInt(h.slice(0, 2), 16) / 255, g = parseInt(h.slice(2, 4), 16) / 255, b = parseInt(h.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let hue = 0, s = 0; const l = (max + min) / 2;
  const d = max - min;
  if (d !== 0) {
    s = l > .5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) hue = ((g - b) / d + (g < b ? 6 : 0));
    else if (max === g) hue = (b - r) / d + 2;
    else hue = (r - g) / d + 4;
    hue *= 60;
  }
  return { h: Math.round(hue), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function hsl(h, s, l) { return `hsl(${h} ${s}% ${l}%)`; }

/** 应用主题到 DOM */
function applyTheme(opts = {}) {
  const prefs = getPrefs();
  const theme = opts.theme || state.settings.theme || prefs.theme || 'light';
  const skin = opts.skin || state.settings.skin || prefs.skin || 'glass';
  const accent = opts.accent || state.settings.accent || prefs.accent || 'blue-purple';
  const custom = opts.custom || state.settings.accent_custom || prefs.accent_custom || '#7C3AED';

  /* JSON 主题可以强制明暗：强制时用户的深浅选择不生效，但切换按钮仍显示 */
  const forced = (typeof window !== 'undefined' && window.__TJSON_FORCE) || '';
  const resolvedTheme = forced === 'dark' ? 'dark'
    : forced === 'light' ? 'light'
      : (theme === 'system'
        ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
        : theme);

  const root = document.documentElement;
  root.dataset.theme = resolvedTheme;
  root.dataset.accent = accent;
  /* 设计风格不由脚本切换：每种风格是独立的 CSS 文件，由服务端按 cookie 加载，
     切换时写入 cookie 并刷新页面（见 mine.js）。这里只读取当前值用于展示。 */
  if (!root.dataset.skin) { root.dataset.skin = SKINS[skin] ? skin : 'glass'; }

  const a = accent === 'custom' ? custom : (ACCENTS[accent] ? ACCENTS[accent].accent : '#7C3AED');
  const { h, s, l } = hexToHsl(a);
  /* 服务端已注入当天节日主题时，这几个变量归那一层所有：这里再写就会串色 */
  if (root.dataset.festival !== '1') {
    root.style.setProperty('--accent', a);
    root.style.setProperty('--accent-2', hsl(h, Math.min(100, s + 6), Math.min(78, l + 12)));
    root.style.setProperty('--toggle-on', a);
    root.style.setProperty('--slider-fill', a);
  }

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', a);

  /* 明暗切换按钮的图标随当前模式走：浅色=太阳、深色=月亮、跟随系统=半圆。
     主题覆盖优先；没有覆盖就用该位置的内置默认图标。 */
  const modeSlot = theme === 'system' ? 'theme.auto' : (resolvedTheme === 'dark' ? 'theme.dark' : 'theme.light');
  const tIcon = document.getElementById('themeIcon');
  if (tIcon) {
    tIcon.setAttribute('data-ic', modeSlot);
    const ovr = (typeof TIcon === 'function') ? TIcon(modeSlot) : '';
    if (ovr) {
      tIcon.innerHTML = icon(ovr);
      tIcon.setAttribute('data-ic-ovr', ovr);
    } else {
      const key = (typeof SLOT_KEYS !== 'undefined') ? SLOT_KEYS[modeSlot] : '';
      if (key && typeof I !== 'undefined') {
        tIcon.innerHTML = '<svg viewBox="0 0 24 24" class="ic"><path d="' + escAttrJs(I[key]) + '"/></svg>';
      }
      tIcon.removeAttribute('data-ic-ovr');
    }
  }

  /* applyTheme 会覆盖 --accent / --radius 等变量；JSON 主题在它之后再补一次，
     否则每次切换深浅色都会把主题色冲回用户偏好色。 */
  if (typeof window !== 'undefined' && typeof window.__TJSON_REAPPLY === 'function') {
    window.__TJSON_REAPPLY();
  }

  return { theme, accent, custom, skin, resolvedTheme };
}

/** 保存偏好（本地 + 登录态同步后端） */
async function saveTheme(patch) {
  const prefs = getPrefs();
  Object.assign(prefs, patch);
  setPrefs(prefs);
  applyTheme();
  if (state.role !== 'guest') {   // 普通用户 / 副管理员 / 管理员均可同步偏好
    try { await api('profile', 'settings', patch); state.settings = Object.assign({}, state.settings, patch); } catch (e) {}
  }
}

function initSystemWatcher() {
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const handler = () => {
    const sysMode = state.settings.theme || getPrefs().theme || 'light';
    if (sysMode === 'system') applyTheme();
  };
  if (mq.addEventListener) mq.addEventListener('change', handler);
  else if (mq.addListener) mq.addListener(handler);
}

/* ========== theme-json.js ========== */
/**
 * 主题 JSON 解析器（schema: theme/1）
 * ------------------------------------------------------------
 * 职责：把一份 JSON 变成「看得见的主题」——CSS 变量、背景图层、图标覆盖、字体、强制明暗。
 * 原则：
 *   1. 任何字段缺失或非法都回退，绝不白屏、绝不抛错打断业务；
 *   2. 主题来自他人，按不可信输入处理：体积、URL、CSS、SVG 全部过滤；
 *   3. 不拼 innerHTML 承载主题内容，一律 createElement + 属性赋值。
 */


const MAX_JSON = 1024 * 1024;      /* 1 MB */
const MAX_LAYERS = 12;
const MAX_LAYER_BYTES = 512 * 1024;
const MAX_BG_BYTES = 2 * 1024 * 1024;
const MAX_PATH = 4000;

/* 66 个合法位置（与规范 §8.1 一致） */
const SLOTS = {
  'nav.total': 1, 'nav.vote': 1, 'nav.gods': 1, 'nav.cold': 1, 'nav.chat': 1, 'nav.submit': 1,
  'nav.mine': 1, 'nav.help': 1, 'nav.feedback': 1, 'nav.admin': 1, 'nav.monitor': 1, 'nav.today': 1,
  'action.back': 1, 'action.close': 1, 'action.more': 1, 'action.vote': 1, 'action.star': 1,
  'action.comment': 1, 'action.reply': 1, 'action.copy': 1, 'action.share': 1, 'action.external': 1,
  'action.edit': 1, 'action.delete': 1, 'action.report': 1, 'action.send': 1, 'action.stop': 1,
  'action.retry': 1, 'action.download': 1, 'action.expand': 1,
  'tab.rank': 1, 'tab.chat': 1, 'tab.mine': 1,
  'ui.menu': 1, 'ui.theme': 1,
  'field.search': 1, 'field.password': 1, 'field.emoji': 1, 'field.image': 1, 'field.video': 1,
  'field.upload': 1, 'field.mention': 1, 'field.model': 1, 'field.think': 1, 'field.filter': 1,
  'field.sort': 1, 'field.refresh': 1,
  'media.play': 1, 'media.pause': 1, 'media.fullscreen': 1, 'media.mute': 1,
  'state.loading': 1, 'state.empty': 1, 'state.error': 1, 'state.success': 1, 'state.warn': 1,
  'state.offline': 1,
  'user.login': 1, 'user.logout': 1, 'user.avatar': 1, 'user.admin': 1, 'user.verified': 1,
  'theme.light': 1, 'theme.dark': 1, 'theme.auto': 1, 'theme.palette': 1, 'theme.lang': 1,
  'doc.community': 1, 'doc.terms': 1, 'doc.privacy': 1, 'doc.features': 1, 'doc.criteria': 1,
  'doc.ranking': 1, 'doc.changelog': 1, 'doc.ai': 1,
};

/* 可覆写的设计变量：只碰观感，不碰布局尺寸 */
const TOKENS = ['--bg-1', '--bg-2', '--surface', '--surface-solid', '--border', '--border-soft',
  '--text', '--text-2', '--text-3', '--accent', '--accent-2', '--accent-ink',
  '--shadow', '--shadow-sm', '--radius-lg', '--radius-md', '--radius-sm',
  '--msg-bg', '--msg-fg', '--msg-mine-bg', '--msg-mine-fg',
  '--tab-active-bg', '--tab-active-fg', '--toast-bg', '--toast-fg',
  '--toggle-on', '--slider-fill',
  '--glass-blur', '--glass-sat', '--glass-alpha'];

/* 装饰层允许的属性：形状/位置/动效，不含 url() 与 content */
const DECO_PROPS = /^(position|top|right|bottom|left|width|height|margin(-[a-z]+)?|padding(-[a-z]+)?|border(-[a-z]+)?|border-radius|background(-color|-image)?|box-shadow|opacity|transform|filter|animation(-[a-z]+)?|display|z-index|mix-blend-mode|pointer-events)$/;

/* 边框作用位置：语义键 → 站内真实选择器。主题只能给声明，不能给选择器。 */
const BORDER_KEYS = {
  card: '.card',
  cardTitle: '.card-title',
  button: '.btn',
  ghost: '.btn-ghost',
  iconButton: '.icon-btn',
  input: 'input:not([type="checkbox"]):not([type="radio"]), textarea, select',
  drawerItem: '.drawer-item',
  tabbar: '.tabbar',
  tab: '.tab',
  avatar: '.avatar',
  bubble: '.bubble',
  announce: '.announce',
  topbar: '.topbar',
  seg: '.seg',
  switch: '.switch',
  chip: '.chip',
  toast: '.toast',
  drawer: '.drawer',
  monCard: '.mon-card',
  panelPlain: '.panel-plain',
  toolCard: '.tool-card',
  empty: '.empty',
};

/* 边框允许的属性：形状与描边，不允许影响布局与定位 */
const BORDER_PROPS = /^(border(-[a-z-]+)?|border-radius|box-shadow|outline|outline-offset|background(-color)?|background-image)$/;

/* 点击特效允许的属性：默认已 fixed + pointer-events:none，主题不可覆盖这两项 */
const FX_PROPS = /^(width|height|margin(-[a-z]+)?|border(-[a-z-]+)?|border-radius|box-shadow|background(-color)?|background-image|transform|opacity|filter|backdrop-filter|animation(-[a-z-]+)?)$/;

const CLICK_BASE = 'position:fixed;z-index:2147483000;pointer-events:none;'
  + 'width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;'
  + 'background:var(--accent);opacity:.45;animation:tj-click-fade .55s ease-out forwards';

const STYLE_ID = 'tjson-style';const BG_ID = 'tjson-bg';
const FONT_LINK_ID = 'tjson-font';

const TJ = { theme: null, force: 'auto', errors: [], warns: [] };
let writtenVars = [];

/* ---------- 基础工具 ---------- */

function utf8Len(s) {
  var n = 0;
  for (var i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i);
    n += c < 0x80 ? 1 : (c < 0x800 ? 2 : (c >= 0xd800 && c <= 0xdbff ? 4 : 3));
  }
  return n;
}

function isHex(c) { return typeof c === 'string' && /^#[0-9A-Fa-f]{6}$/.test(c); }

/** 对话框只接受纯色值：hex / rgb(a) / hsl(a)，禁函数与变量 */
function isColor(v) {
  if (typeof v !== 'string') { return false; }
  var s = v.trim();
  if (!s || s.length > 64) { return false; }
  if (/url\s*\(|expression|javascript:|var\s*\(|[<>{}]/i.test(s)) { return false; }
  return /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$/.test(s)
    || /^rgba?\(\s*[\d.]+%?\s*,\s*[\d.]+%?\s*,\s*[\d.]+%?\s*(,\s*[\d.]+%?\s*)?\)$/.test(s)
    || /^hsla?\(\s*[\d.]+\s*,\s*[\d.]+%\s*,\s*[\d.]+%\s*(,\s*[\d.]+%?\s*)?\)$/.test(s);
}

function escAttr(s) {
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;')
    .replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/'/g, '&#39;');
}

/** 只接受 https 与图片类 data URL；拒绝 http、协议相对、内网地址 */
function safeUrl(u, allowData) {
  if (typeof u !== 'string' || !u) { return ''; }
  if (u.slice(0, 5) === 'data:') {
    if (!allowData) { return ''; }
    return /^data:image\/(svg\+xml|png|jpeg|webp|gif)[;,]/i.test(u) ? u : '';
  }
  if (u.slice(0, 8) !== 'https://') { return ''; }
  var host = u.slice(8).split('/')[0].split(':')[0].toLowerCase();
  if (!host || host === 'localhost' || /\.local$/.test(host)) { return ''; }
  if (/^(10|127)\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host)) { return ''; }
  if (host === '0.0.0.0' || host === '[::1]' || host === '::1') { return ''; }
  return u;
}

/** SVG 过滤：去掉脚本、事件、外链与 foreignObject，保留图形本身 */
function sanitizeSvg(svg) {
  var s = String(svg);
  s = s.replace(/<\s*script[\s\S]*?<\s*\/\s*script\s*>/gi, '');
  s = s.replace(/<\s*script[^>]*\/?>/gi, '');
  s = s.replace(/<\s*foreignObject[\s\S]*?<\s*\/\s*foreignObject\s*>/gi, '');
  s = s.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  s = s.replace(/(xlink:href|href)\s*=\s*("(?:[^"]*)"|'(?:[^']*)')/gi, function (m, a, v) {
    var val = v.slice(1, -1);
    return val.charAt(0) === '#' ? m : '';
  });
  s = s.replace(/javascript\s*:/gi, '');
  s = s.replace(/<!\s*\[CDATA\[[\s\S]*?\]\]\s*>/g, '');
  s = s.replace(/<\s*style[\s\S]*?<\s*\/\s*style\s*>/gi, '');
  return s;
}

/** 解码 data URL 文本（只处理 utf8 / base64 的 svg） */
function dataUrlText(u) {
  var comma = u.indexOf(',');
  if (comma < 0) { return null; }
  var head = u.slice(0, comma), body = u.slice(comma + 1);
  try {
    if (/;base64/i.test(head)) {
      if (typeof atob !== 'function') { return null; }
      var bin = atob(body);
      try {
        if (typeof TextDecoder === 'function') {
          var bytes = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) { bytes[i] = bin.charCodeAt(i); }
          return new TextDecoder('utf-8').decode(bytes);
        }
      } catch (e) {}
      return bin;
    }
    return decodeURIComponent(body);
  } catch (e) { return null; }
}

/** CSS 声明过滤：禁导入、表达式、脚本协议与定位劫持 */
function sanitizeCss(css) {
  var s = String(css || '');
  if (s.length > 1200) { return ''; }
  if (/@import|expression\s*\(|javascript\s*:|-moz-binding|behavior\s*:/i.test(s)) { return ''; }
  if (/position\s*:\s*(fixed|absolute|sticky)/i.test(s)) { return ''; }
  if (/z-index|pointer-events|display\s*:\s*none/i.test(s)) { return ''; }
  if (/[<>{}]/.test(s)) { return ''; }
  return s;
}

/**
 * 按属性白名单筛声明：主题只能给「形状/描边/动效」这类属性，
 * 定位与层级由站点控制，避免盖住按钮或撑破布局。
 */
function sanitizeDecls(css, propRe) {
  if (typeof css !== 'string') { return ''; }
  var out = [], parts = css.split(';');
  for (var i = 0; i < parts.length; i++) {
    var d = parts[i].trim();
    if (!d) { continue; }
    var idx = d.indexOf(':');
    if (idx <= 0) { continue; }
    var prop = d.slice(0, idx).trim().toLowerCase();
    var val = d.slice(idx + 1).trim();
    if (!val || val.length > 160) { continue; }
    if (!propRe.test(prop)) { continue; }
    if (/url\s*\(|expression|@import|javascript:|\/\*|[<>{}]/i.test(val)) { continue; }
    out.push(prop + ':' + val);
  }
  return out.join(';');
}

/** 自定义关键帧：名字必须 tj- 开头，括号配平，禁定位与外链 */
function sanitizeKeyframes(css) {
  var s = String(css || '').trim();
  if (!s || s.length > 1400) { return ''; }
  if (!/^@keyframes\s+tj-[a-z0-9-]+\s*\{/.test(s)) { return ''; }
  if (/url\s*\(|expression|javascript:|@import|position\s*:|pointer-events/i.test(s)) { return ''; }
  var o = (s.match(/\{/g) || []).length, c2 = (s.match(/\}/g) || []).length;
  return o === c2 ? s : '';
}

/* ---------- 装饰层净化 ---------- */

/** 只留 div/span/i、class 必须 fd- 前缀、无内联样式与事件、不嵌套 */
function sanitizeDecoHtml(html) {
  if (typeof html !== 'string' || !html || html.length > 1200) { return ''; }
  if (/<\s*script|\son[a-z]+\s*=|style\s*=|javascript:/i.test(html)) { return ''; }
  var box = document.createElement('div');
  box.innerHTML = html;
  var out = [], ok = true;
  Array.prototype.forEach.call(box.children, function (el) {
    var tag = el.tagName.toLowerCase();
    if (tag !== 'div' && tag !== 'span' && tag !== 'i') { ok = false; return; }
    if (el.children.length) { ok = false; return; }
    var cls = (el.getAttribute('class') || '').trim();
    if (!cls) { ok = false; return; }
    var parts = cls.split(/\s+/);
    for (var i = 0; i < parts.length; i++) {
      if (parts[i].indexOf('fd-') !== 0) { ok = false; }
    }
    var d = document.createElement(tag);
    d.className = cls;
    out.push(d.outerHTML);
  });
  return (ok && out.length) ? out.join('') : '';
}

/** 装饰 CSS：选择器只能是 .fd-*（或包在 prefers-reduced-motion 的 @media 里） */
function sanitizeDecoCss(css) {
  if (typeof css !== 'string' || !css || css.length > 4000) { return ''; }
  if (/url\s*\(|@import|expression|javascript:|content\s*:|<\/?[a-z]/i.test(css)) { return ''; }
  var out = '', i = 0;
  while (i < css.length) {
    var lb = css.indexOf('{', i);
    if (lb < 0) { break; }
    var sel = css.slice(i, lb).trim();
    var depth = 1, j = lb + 1;
    while (j < css.length && depth > 0) {
      if (css[j] === '{') { depth++; } else if (css[j] === '}') { depth--; }
      j++;
    }
    var body = css.slice(lb + 1, j - 1);
    i = j;
    if (/^@media/.test(sel)) {
      var inner = sanitizeDecoCss(body);
      if (inner && /prefers-reduced-motion/.test(sel)) { out += sel + '{' + inner + '}'; }
      continue;
    }
    if (!/^\.[A-Za-z0-9_.:\- ]+$/.test(sel) || sel.indexOf('.fd-') < 0) { continue; }
    var decl = sanitizeDecls(body, DECO_PROPS);
    if (decl) { out += sel + '{' + decl + '}'; }
  }
  return out;
}

/* ---------- 校验 ---------- */

function parseI18n(v, field, warns) {
  if (typeof v === 'string') { return v.trim() ? { zh: v.trim() } : null; }
  if (!v || typeof v !== 'object') { return null; }
  var out = {}, ok = false;
  ['zh', 'en', 'ja'].forEach(function (k) {
    if (typeof v[k] === 'string' && v[k].trim()) {
      out[k] = v[k].trim().slice(0, 32);
      ok = true;
    }
  });
  if (!ok) { return null; }
  Object.keys(v).forEach(function (k) {
    if (['zh', 'en', 'ja'].indexOf(k) < 0) { warns.push(field + ' 含未知语种 ' + k + '（忽略）'); }
  });
  return out;
}

function validate(data, rawLen) {
  var errors = [], warns = [];
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { errors: ['JSON 顶层必须是对象'], warns: warns };
  }
  if (rawLen > MAX_JSON) { errors.push('文件超过 1 MB'); }
  if (data.schema !== 'theme/1') { errors.push('schema 必须是 "theme/1"'); }
  if (typeof data.id !== 'string' || !/^[a-z0-9][a-z0-9_-]{1,31}$/.test(data.id)) {
    errors.push('id 非法（小写字母数字与连字符，2~32 位）');
  }

  var name = parseI18n(data.name, 'name', warns);
  if (!name) { errors.push('缺少或非法的 name'); }

  var colour = data.colour;
  if (typeof colour === 'string') { colour = { accent: colour }; }
  if (!colour || typeof colour !== 'object' || !isHex(colour.accent)) {
    errors.push('colour.accent 必须是 #RRGGBB');
  } else {
    if (colour.accent2 != null && !isHex(colour.accent2)) { errors.push('colour.accent2 必须是 #RRGGBB'); }
    if (colour.ink != null && !isHex(colour.ink)) { errors.push('colour.ink 必须是 #RRGGBB'); }
  }

  var desc = null;
  if (data.colourDesc != null) {
    desc = parseI18n(data.colourDesc, 'colourDesc', warns);
    if (!desc) { errors.push('colourDesc 非法'); }
  }

  var radius = null;
  var r = data.radius;
  if (r != null) {
    if (typeof r === 'number') { r = { lg: r }; }
    if (!r || typeof r !== 'object') {
      errors.push('radius 必须是数字或对象');
    } else {
      radius = {};
      ['lg', 'md', 'sm'].forEach(function (k) {
        if (r[k] != null) {
          if (typeof r[k] !== 'number' || r[k] < 0 || r[k] > 40) { errors.push('radius.' + k + ' 必须在 0~40'); }
          else { radius[k] = Math.round(r[k]); }
        }
      });
      if (radius.lg != null && radius.md == null) { radius.md = Math.round(radius.lg * 0.73); }
      if (radius.lg != null && radius.sm == null) { radius.sm = Math.round(radius.lg * 0.5); }
    }
  }

  /* 背景 */
  var bg = [], bgBytes = 0;
  if (data.background != null) {
    if (!Array.isArray(data.background)) {
      errors.push('background 必须是数组');
    } else if (data.background.length > MAX_LAYERS) {
      errors.push('background 最多 ' + MAX_LAYERS + ' 层');
    } else {
      data.background.forEach(function (layer, i) {
        if (!layer || typeof layer !== 'object') { errors.push('background[' + i + '] 必须是对象'); return; }
        var type = layer.type;
        if (['css', 'image', 'svg'].indexOf(type) < 0) { errors.push('background[' + i + '].type 非法'); return; }
        var one = { type: type };
        if (type === 'css') {
          one.css = sanitizeCss(layer.css);
          if (!one.css) { errors.push('background[' + i + '].css 为空或含危险语句'); return; }
        } else {
          var src = safeUrl(layer.src, true);
          if (!src) { errors.push('background[' + i + '].src 必须是 https 或图片 data URL'); return; }
          if (src.slice(0, 5) === 'data:') {
            if (utf8Len(src) > MAX_LAYER_BYTES) { errors.push('background[' + i + '] 单层超过 512 KB'); return; }
            bgBytes += utf8Len(src);
            if (/^data:image\/svg\+xml/i.test(src)) {
              var txt = dataUrlText(src);
              if (txt) {
                /* 含脚本或内联事件的 SVG 不做修补，直接拒绝：
                   与云端的准入口径保持一致，也免得用户以为自己用的是「净化过」的图。 */
                if (/(<\s*script|\son[a-z]+\s*=|foreignObject|javascript\s*:)/i.test(txt)) {
                  errors.push('background[' + i + '] 的 SVG 含脚本或事件，已拒绝');
                  return;
                }
                var clean = sanitizeSvg(txt);
                if (!clean || clean.indexOf('<svg') < 0) { errors.push('background[' + i + '] SVG 非法'); return; }
                one.svgText = clean;
              }
            }
          }
          one.src = src;
        }
        one.position = cssToken(layer.position) || 'center';
        one.size = cssToken(layer.size) || (type === 'css' ? 'auto' : 'cover');
        one.repeat = ['no-repeat', 'repeat', 'repeat-x', 'repeat-y'].indexOf(layer.repeat) >= 0 ? layer.repeat : 'no-repeat';
        one.opacity = (typeof layer.opacity === 'number' && layer.opacity >= 0 && layer.opacity <= 1) ? layer.opacity : 1;
        one.blend = cssToken(layer.blend) || 'normal';
        one.mask = layer.mask ? sanitizeCss(layer.mask) : '';
        one.animate = layer.animate === 'drift' || layer.animate === 'float' || layer.animate === 'pulse' ? layer.animate : '';
        one.fixed = layer.fixed === true;
        one.rect = parseRect(layer.rect);
        bg.push(one);
      });
      if (bgBytes > MAX_BG_BYTES) { errors.push('背景 data URL 合计超过 2 MB'); }
    }
  }

  /* 图标 */
  var icons = {}, iconCss = {};
  if (data.icons != null) {
    if (!data.icons || typeof data.icons !== 'object' || Array.isArray(data.icons)) {
      errors.push('icons 必须是对象');
    } else {
      Object.keys(data.icons).forEach(function (slot) {
        if (!SLOTS[slot]) { errors.push('图标位置 ' + slot + ' 不在命名表内'); return; }
        var v = data.icons[slot];
        if (v === null) { return; }
        if (typeof v === 'string') {
          var path = v.trim();
          if (!path || path.length > MAX_PATH || !/^[MmZzLlHhVvCcSsQqTtAa0-9eE,.\-\s]+$/.test(path)) {
            errors.push('图标 ' + slot + ' 的 path 非法'); return;
          }
          icons[slot] = path;
          return;
        }
        if (!v || typeof v !== 'object') { errors.push('图标 ' + slot + ' 必须是字符串、对象或 null'); return; }
        if (v.type === 'css') {
          var css = sanitizeCss(v.css);
          if (!css) { errors.push('图标 ' + slot + ' 的 css 非法'); return; }
          icons[slot] = 'css|' + slot;
          iconCss[slot] = css;
        } else if (v.type === 'url' || v.type === 'data') {
          var u = safeUrl(v.src, v.type === 'data');
          if (!u) { errors.push('图标 ' + slot + ' 的地址非法'); return; }
          if (u.slice(0, 5) === 'data:' && /^data:image\/svg\+xml/i.test(u)) {
            var t2 = dataUrlText(u);
            if (t2 && /(<\s*script|\son[a-z]+\s*=|foreignObject|javascript\s*:)/i.test(t2)) {
              errors.push('图标 ' + slot + ' 的 SVG 含脚本或事件，已拒绝'); return;
            }
            var c2 = t2 ? sanitizeSvg(t2) : '';
            if (!c2 || c2.indexOf('<svg') < 0) { errors.push('图标 ' + slot + ' 的 SVG 非法'); return; }
          }
          icons[slot] = (v.type === 'url') ? 'img:' + u : u;
        } else {
          errors.push('图标 ' + slot + ' 的 type 非法');
        }
      });
    }
  }

  /* 字体 */
  var font = null;
  if (data.font != null) {
    if (!data.font || typeof data.font !== 'object') {
      errors.push('font 必须是对象');
    } else {
      var body = data.font.body;
      font = { family: '', url: '', kind: 'stylesheet', weight: '', fallback: [] };
      if (body && typeof body === 'object') {
        if (body.url) {
          var fu = safeUrl(body.url, false);
          if (!fu) { errors.push('font.body.url 必须是 https'); }
          else { font.url = fu; }
        }
        if (typeof body.family === 'string' && /^[A-Za-z0-9 _\-.]{1,64}$/.test(body.family)) {
          font.family = body.family;
        }
        if (body.kind === 'font' || body.kind === 'stylesheet') { font.kind = body.kind; }
        if (typeof body.weight === 'string' && /^[0-9 ]{1,20}$/.test(body.weight)) { font.weight = body.weight; }
        if (font.url && !font.family) { errors.push('font.body 给了 url 却没有合法的 family'); }
      }
      if (Array.isArray(data.font.fallback)) {
        font.fallback = data.font.fallback.filter(function (x) {
          return typeof x === 'string' && /^[A-Za-z0-9 _\-,.]{1,48}$/.test(x);
        }).slice(0, 6);
      }
    }
  }

  /* 对话框配色：只接受纯色值，不接受函数与变量 */
  var dialog = null;
  if (data.dialog != null) {
    if (!data.dialog || typeof data.dialog !== 'object' || Array.isArray(data.dialog)) {
      errors.push('dialog 必须是对象');
    } else {
      dialog = {};
      ['bg', 'fg', 'border', 'backdrop'].forEach(function (k) {
        if (data.dialog[k] == null) { return; }
        if (!isColor(data.dialog[k])) { errors.push('dialog.' + k + ' 必须是颜色值'); return; }
        dialog[k] = String(data.dialog[k]).trim();
      });
      /* 可选：深色模式下另给一套（只写要变的键，其余沿用浅色） */
      if (data.dialog.dark != null) {
        if (!data.dialog.dark || typeof data.dialog.dark !== 'object') {
          errors.push('dialog.dark 必须是对象');
        } else {
          var dk = {};
          ['bg', 'fg', 'border', 'backdrop'].forEach(function (k) {
            if (data.dialog.dark[k] == null) { return; }
            if (!isColor(data.dialog.dark[k])) { errors.push('dialog.dark.' + k + ' 必须是颜色值'); return; }
            dk[k] = String(data.dialog.dark[k]).trim();
          });
          if (Object.keys(dk).length) { dialog.dark = dk; }
        }
      }
      if (!Object.keys(dialog).length) { dialog = null; }
    }
  }

  /* 边框：语义键 → 声明串，只作用于站内既有元素 */
  var borders = {};
  if (data.borders != null) {
    if (!data.borders || typeof data.borders !== 'object' || Array.isArray(data.borders)) {
      errors.push('borders 必须是对象');
    } else {
      Object.keys(data.borders).forEach(function (k) {
        if (!BORDER_KEYS[k]) { warns.push('borders 忽略未知位置 ' + k); return; }
        var decl = sanitizeDecls(data.borders[k], BORDER_PROPS);
        if (decl) { borders[k] = decl; }
        else { warns.push('borders.' + k + ' 没有可用声明，已忽略'); }
      });
    }
  }

  /* 点击特效：作用于站点在点击处生成的 .tj-click 元素 */
  var effects = null;
  if (data.effects != null) {
    if (!data.effects || typeof data.effects !== 'object' || Array.isArray(data.effects)) {
      errors.push('effects 必须是对象');
    } else {
      var click = data.effects.click;
      if (click != null) {
        if (typeof click === 'string') { click = { css: click }; }
        if (!click || typeof click !== 'object') {
          errors.push('effects.click 必须是字符串或对象');
        } else {
          var fx = sanitizeDecls(click.css, FX_PROPS);
          var kf = click.keyframes ? sanitizeKeyframes(click.keyframes) : '';
          if (fx || kf) { effects = { click: { css: fx, keyframes: kf } }; }
          else { errors.push('effects.click 没有可用的样式'); }
        }
      }
    }
  }

  /* force / tokens */
  var force = 'auto';
  if (data.force != null) {
    if (['auto', 'light', 'dark'].indexOf(data.force) < 0) { errors.push('force 只能是 auto / light / dark'); }
    else { force = data.force; }
  }

  var tokens = { light: {}, dark: {}, flat: {} };
  if (data.tokens != null) {
    if (!data.tokens || typeof data.tokens !== 'object') {
      errors.push('tokens 必须是对象');
    } else {
      var pickTokens = function (src, bucket, label) {
        Object.keys(src).forEach(function (k) {
          if (TOKENS.indexOf(k) < 0) { warns.push('tokens 忽略白名单外的键 ' + k); return; }
          var val = String(src[k] == null ? '' : src[k]);
          if (!val || val.length > 120 || /important|var\(|url\(|[{}<>]/i.test(val)) {
            warns.push('tokens.' + label + k + ' 值不合法，已忽略');
            return;
          }
          bucket[k] = val;
        });
      };
      var nested = (data.tokens.light && typeof data.tokens.light === 'object')
        || (data.tokens.dark && typeof data.tokens.dark === 'object');
      if (nested) {
        if (data.tokens.light) { pickTokens(data.tokens.light, tokens.light, 'light.'); }
        if (data.tokens.dark) { pickTokens(data.tokens.dark, tokens.dark, 'dark.'); }
      } else {
        pickTokens(data.tokens, tokens.flat, '');
      }
    }
  }

  /* 装饰层：只允许 div/span/i 与 fd- 前缀的 class；任何不合规就整块丢弃 */
  var deco = null;
  if (data.deco != null) {
    if (typeof data.deco !== 'object' || Array.isArray(data.deco)) {
      warns.push('deco 必须是对象，已忽略');
    } else {
      var dHtml = typeof data.deco.html === 'string' ? data.deco.html : '';
      var dCss = typeof data.deco.css === 'string' ? data.deco.css : '';
      var safeHtml = sanitizeDecoHtml(dHtml);
      var safeCss = dCss ? sanitizeDecoCss(dCss) : '';
      if (safeHtml) { deco = { html: safeHtml, css: safeCss }; }
      else if (dHtml) { warns.push('deco.html 不合规，已忽略'); }
    }
  }

  var known = ['schema', 'id', 'name', 'colour', 'colourDesc', 'radius', 'background',
    'icons', 'font', 'force', 'tokens', 'borders', 'effects', 'dialog', 'deco', 'meta'];
  Object.keys(data).forEach(function (k) {
    if (known.indexOf(k) < 0) { warns.push('忽略未知字段 ' + k); }
  });

  if (errors.length) { return { errors: errors, warns: warns }; }

  return {
    errors: [], warns: warns,
    theme: {
      id: data.id, name: name, desc: desc, colour: colour, radius: radius,
      background: bg, icons: icons, iconCss: iconCss, font: font, force: force,
      tokens: tokens, borders: borders, effects: effects, dialog: dialog, deco: deco,
      meta: data.meta || null,
    },
  };
}

/** CSS 值令牌：只允许字母数字、空格、百分号、点、斜杠与常见单位 */
function cssToken(v) {
  if (typeof v !== 'string' || !v.trim() || v.length > 64) { return ''; }
  var s = v.trim();
  return /^[A-Za-z0-9 %.,\/\-()#]+$/.test(s) ? s : '';
}

/** 图层矩形：用 CSS 长度定位，拒绝任何函数与表达式 */
function parseRect(r) {
  if (!r || typeof r !== 'object') { return null; }
  var out = {}, hit = false;
  ['top', 'right', 'bottom', 'left', 'width', 'height'].forEach(function (k) {
    var v = r[k];
    if (v == null) { return; }
    var s = String(v).trim();
    if (s === 'auto' || /^-?\d+(\.\d+)?(px|%|vh|vw|rem|em)$/.test(s)) { out[k] = s; hit = true; }
  });
  return hit ? out : null;
}

/* ---------- 应用 ---------- */

function lighten(hex, n) {
  var r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
  r = Math.min(255, r + n * 2); g = Math.min(255, g + n * 2); b = Math.min(255, b + n * 2);
  return '#' + [r, g, b].map(function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
}

/** 主色上的文字色：按相对亮度选黑或白 */
function contrastInk(hex) {
  var r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255;
  var f = function (c) { return c <= .03928 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); };
  var L = .2126 * f(r) + .7152 * f(g) + .0722 * f(b);
  return (L + .05) / .05 > 4.5 ? '#000000' : '#FFFFFF';
}

function setVar(k, v) {
  /* 节日皮肤用 !important 锁了 --accent 等变量，只有 inline 的 !important 能压过去 */
  document.documentElement.style.setProperty(k, v, 'important');
  if (writtenVars.indexOf(k) < 0) { writtenVars.push(k); }
}

function buildLayers(list) {
  var box = document.createElement('div');
  box.id = BG_ID;
  box.setAttribute('aria-hidden', 'true');
  list.forEach(function (l) {
    var d = document.createElement('div');
    d.className = 'tj-layer';
    if (l.rect) {
      ['top', 'right', 'bottom', 'left', 'width', 'height'].forEach(function (k) {
        if (l.rect[k]) { d.style[k] = l.rect[k]; }
      });
    }
    if (l.type === 'css') {
      d.style.backgroundImage = l.css;
    } else {
      var src = l.src;
      /* SVG 走过滤后的结果，重新编码为 data URL */
      if (l.svgText) {
        src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(l.svgText);
      }
      d.style.backgroundImage = 'url("' + src.replace(/"/g, '%22') + '")';
    }
    d.style.backgroundPosition = l.position;
    d.style.backgroundSize = l.size;
    d.style.backgroundRepeat = l.repeat;
    d.style.opacity = String(l.opacity);
    d.style.mixBlendMode = l.blend;
    if (l.mask) { d.style.webkitMaskImage = l.mask; d.style.maskImage = l.mask; }
    if (l.animate) { d.className += ' tj-anim-' + l.animate; }
    if (l.fixed) { d.style.backgroundAttachment = 'fixed'; }
    box.appendChild(d);
  });
  document.body.appendChild(box);
}

function applyDeco(theme) {
  var old = document.getElementById('tjson-deco');
  if (old) { old.remove(); }
  if (!theme.deco || !theme.deco.html) { return; }
  var box = document.createElement('div');
  box.id = 'tjson-deco';
  box.className = 'festival-deco';
  box.setAttribute('aria-hidden', 'true');
  box.innerHTML = theme.deco.html;
  document.body.appendChild(box);
  document.documentElement.setAttribute('data-festival', '1');
  if (theme.deco.css) {
    var st = document.createElement('style');
    st.id = 'tjson-deco-css';
    st.textContent = theme.deco.css;
    document.head.appendChild(st);
  }
}

function injectStyle(theme) {
  var css = [];
  /* 图标 CSS 型：按 slot 生成独立规则，不用 style 属性 */
  Object.keys(theme.iconCss).forEach(function (slot) {
    css.push('html[data-tjson] .ti-' + slot.replace(/\./g, '-') + '{' + theme.iconCss[slot] + '}');
  });
  /* 边框：按语义键映射到站内既有元素，一律 !important 才压得过皮肤 */
  Object.keys(theme.borders || {}).forEach(function (k) {
    css.push('html[data-tjson] ' + BORDER_KEYS[k] + '{' + theme.borders[k] + ' !important}');
  });
  /* 点击特效：基础层由站点固定（fixed + 穿透），主题只往上叠形状与动效 */
  if (theme.effects && theme.effects.click) {
    var fx = theme.effects.click;
    if (fx.keyframes) { css.push(fx.keyframes); }
    css.push('@keyframes tj-click-fade{to{opacity:0;transform:scale(1.9)}}');
    css.push('html[data-tjson] .tj-click{' + CLICK_BASE + (fx.css ? ';' + fx.css : '') + '}');
  }

  /* 字体：只改字族，不动字号与行高 */
  if (theme.font && theme.font.family) {
    var fam = '"' + theme.font.family + '"';
    var fb = theme.font.fallback.length ? ', ' + theme.font.fallback.join(', ') : '';
    css.push('html[data-tjson] body,html[data-tjson] button,html[data-tjson] input,'
      + 'html[data-tjson] textarea,html[data-tjson] select,html[data-tjson] .doc-body{'
      + 'font-family:' + fam + fb + ' !important}');
  }
  if (!css.length) { return; }
  var el = document.createElement('style');
  el.id = STYLE_ID;
  el.textContent = css.join('\n');
  document.head.appendChild(el);
}

let clickBound = false;

function onClickFx(e) {
  if (e && typeof e.button === 'number' && e.button !== 0) { return; }
  var d = document.createElement('i');
  d.className = 'tj-click';
  d.setAttribute('aria-hidden', 'true');
  d.style.left = (e.clientX | 0) + 'px';
  d.style.top = (e.clientY | 0) + 'px';
  document.body.appendChild(d);
  setTimeout(function () { if (d.parentNode) { d.parentNode.removeChild(d); } }, 1500);
}

function bindClickFx(on) {
  if (on && !clickBound) {
    document.addEventListener('pointerdown', onClickFx, true);
    clickBound = true;
  } else if (!on && clickBound) {
    document.removeEventListener('pointerdown', onClickFx, true);
    clickBound = false;
    var old = document.querySelectorAll('.tj-click');
    for (var i = 0; i < old.length; i++) { if (old[i].parentNode) { old[i].parentNode.removeChild(old[i]); } }
  }
}

function injectFont(theme) {
  var f = theme.font;
  if (!f || !f.url || !f.family) { return; }
  if (f.kind === 'stylesheet') {
    var link = document.createElement('link');
    link.id = FONT_LINK_ID;
    link.rel = 'stylesheet';
    link.href = f.url;
    link.crossOrigin = 'anonymous';
    document.head.appendChild(link);
    return;
  }
  var css = '@font-face{font-family:"' + f.family + '";src:url("' + f.url + '")'
    + (f.weight ? ';font-weight:' + f.weight : '')
    + ';font-display:swap}';
  var el = document.createElement('style');
  el.id = FONT_LINK_ID;
  el.textContent = css;
  document.head.appendChild(el);
}

/** 只重写变量（明暗切换后 applyTheme 会覆盖掉主题色，需要补一次） */
function applyVars(theme) {
  var c = theme.colour;
  setVar('--accent', c.accent);
  setVar('--accent-2', c.accent2 || lighten(c.accent, 12));
  setVar('--accent-ink', c.ink || contrastInk(c.accent));
  setVar('--toggle-on', c.accent);
  setVar('--slider-fill', c.accent);
  if (theme.radius) {
    if (theme.radius.lg != null) { setVar('--radius-lg', theme.radius.lg + 'px'); }
    if (theme.radius.md != null) { setVar('--radius-md', theme.radius.md + 'px'); }
    if (theme.radius.sm != null) { setVar('--radius-sm', theme.radius.sm + 'px'); }
  }
  var darkMode = document.documentElement.dataset.theme === 'dark';
  var tok = theme.tokens || { light: {}, dark: {}, flat: {} };
  var set = Object.assign({}, tok.flat, darkMode ? tok.dark : tok.light);
  Object.keys(set).forEach(function (k) { setVar(k, set[k]); });
  if (theme.dialog) {
    var dark = document.documentElement.dataset.theme === 'dark';
    var dlg = Object.assign({}, theme.dialog, dark && theme.dialog.dark ? theme.dialog.dark : {});
    delete dlg.dark;
    if (dlg.bg) { setVar('--dlg-bg', dlg.bg); }
    if (dlg.fg) { setVar('--dlg-fg', dlg.fg); }
    if (dlg.border) { setVar('--dlg-border', dlg.border); }
    if (dlg.backdrop) { setVar('--dlg-scrim', dlg.backdrop); }
  }
}

/* ---------- 服务端首屏层（节日 / 内置主题）与前端 JSON 主题互斥 ----------
 * 服务端把当天节日主题内联进 :root，并把背景层与装饰层渲染进 DOM。
 * 前端若再应用一次用户主题，两套背景、装饰与变量会同时存在，视觉上叠成三层、
 * 颜色互相串。规则：任一时刻只允许一层主题 —— 服务端层在时不叠加；
 * 用户主动应用主题时先清掉服务端层，由新主题独占。 */
function serverLayerActive() {
  var h = document.documentElement;
  return h.dataset.festival === '1' || h.dataset.tjbg === '1' || !!document.getElementById('theme-json');
}

function clearServerLayer() {
  var h = document.documentElement;
  var st = document.getElementById('theme-json');
  if (st) { st.remove(); }
  var bg = document.querySelector('.tj-bg');
  if (bg && bg.parentNode) { bg.parentNode.removeChild(bg); }
  var dc = document.querySelector('.festival-deco');
  if (dc) { dc.innerHTML = ''; }
  h.removeAttribute('data-festival');
  h.removeAttribute('data-tjbg');
}

function apply(theme) {
  clear();
  document.documentElement.setAttribute('data-tjson', theme.id);
  applyVars(theme);
  if (theme.background && theme.background.length) {
    /* 站点 body 自带三层渐变背景，会盖住 z-index:-1 的图层。
       主题自带背景时把 body 背景让位（由主题的第一层充当底色）。 */
    document.documentElement.setAttribute('data-tjbg', '1');
    buildLayers(theme.background);
  }
  applyThemeIcons(theme.icons);
  applyDeco(theme);
  injectStyle(theme);
  injectFont(theme);
  bindClickFx(!!(theme.effects && theme.effects.click));
  TJ.theme = theme;
  TJ.force = theme.force || 'auto';
  window.__TJSON_FORCE = TJ.force;
  if (TJ.force !== 'auto') {
    document.documentElement.dataset.theme = TJ.force;
  }
  /* 常驻 UI（抽屉）不会自己重绘：图标换了要让它立刻反映出来 */
  try { if (typeof window.__rerenderDrawer === 'function') { window.__rerenderDrawer(); } } catch (e) {}
  try { window.dispatchEvent(new CustomEvent('tjson:applied', { detail: { id: theme.id, force: TJ.force } })); } catch (e) {}
  return true;
}

function clear() {
  clearServerLayer();
  writtenVars.forEach(function (k) { document.documentElement.style.removeProperty(k); });
  writtenVars = [];
  delete document.documentElement.dataset.tjson;
  delete document.documentElement.dataset.tjbg;
  delete window.__TJSON_FORCE;
  var bg = document.getElementById(BG_ID);
  if (bg) { bg.remove(); }
  ['tjson-style', 'tjson-font', 'tjson-deco-css'].forEach(function (id) {
    var n = document.getElementById(id);
    if (n) { n.remove(); }
  });
  bindClickFx(false);
  var dc = document.getElementById('tjson-deco');
  if (dc) { dc.remove(); }
  document.documentElement.removeAttribute('data-festival');
  applyThemeIcons({});
  try { if (typeof window.__rerenderDrawer === 'function') { window.__rerenderDrawer(); } } catch (e) {}
  TJ.theme = null;
  TJ.force = 'auto';
}

/* ---------- 对外 ---------- */

/** 解析并校验；返回 { ok, theme, errors, warns } */
function parse(raw) {
  var text = (typeof raw === 'string') ? raw : JSON.stringify(raw || {});
  var len = utf8Len(text);
  var data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { ok: false, errors: ['JSON 解析失败：' + e.message], warns: [] };
  }
  var r = validate(data, len);
  if (r.errors.length) { return { ok: false, theme: null, errors: r.errors, warns: r.warns }; }
  return { ok: true, theme: r.theme, errors: [], warns: r.warns };
}

/** 解析 + 应用；失败时不改动现有主题 */
function applyRaw(raw) {
  var r = parse(raw);
  if (!r.ok) { TJ.errors = r.errors; TJ.warns = r.warns; return r; }
  apply(r.theme);
  TJ.errors = [];
  TJ.warns = r.warns;
  return r;
}

/** 应用主题并记住：刷新后仍生效（数据同样过校验，可被篡改的本地副本也要拦） */
function applySave(raw) {
  var r = applyRaw(raw);
  if (!r.ok) { return r; }
  try { localStorage.setItem('kimgr_tjson', raw); localStorage.setItem('kimgr_tjson_on', '1'); } catch (e) {}
  return r;
}

/** 读取当前主题的摘要，供 UI 展示 */
function current() {
  if (!TJ.theme) { return null; }
  return {
    id: TJ.theme.id,
    name: TJ.theme.name,
    desc: TJ.theme.desc,
    accent: TJ.theme.colour.accent,
    force: TJ.theme.force,
    layers: TJ.theme.background.length,
    icons: Object.keys(TJ.theme.icons).length,
    font: TJ.theme.font ? TJ.theme.font.family : '',
    borders: Object.keys(TJ.theme.borders || {}).length,
    click: !!(TJ.theme.effects && TJ.theme.effects.click),
    dialog: !!TJ.theme.dialog,
  };
}

/** 启动时恢复本机保存的主题；数据来自 localStorage，同样要过校验（可被篡改） */
function restoreThemeJson() {
  var text = '';
  /* 服务端已注入当天节日主题：不再恢复本机主题，一层就够 */
  if (serverLayerActive()) { return; }
  try {
    /* 用户选了内置皮肤就把开关关掉：文件仍留着，但不该在刷新后又盖回来 */
    if (localStorage.getItem('kimgr_tjson_on') !== '1') { return; }
    text = localStorage.getItem('kimgr_tjson') || '';
  } catch (e) { return; }
  if (!text) { return; }
  var r = applyRaw(text);
  if (!r.ok) {
    try { localStorage.removeItem('kimgr_tjson'); } catch (e2) {}
  }
}

/* ---------- 自定义主题统一用液态玻璃皮肤 ----------
 * 皮肤是一份独立的 CSS 文件，由服务端按 cookie 选择加载，前端只改 dataset.skin
 * 换不掉整套样式。所以用户主动「应用主题」时把 kimgr_skin 写成 glass，并把原
 * 皮肤记在 kimgr_skin_prev，清除主题时再还原。
 * 启动恢复（restore）不触发这里，否则刷新会来回打转。 */
var SKIN_PREV_KEY = 'kimgr_skin_prev';

function readCookieVal(name) {
  try {
    var m = document.cookie.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
    return m ? decodeURIComponent(m[1]) : '';
  } catch (e) { return ''; }
}

function writeCookieVal(name, val, maxAge) {
  try {
    document.cookie = name + '=' + encodeURIComponent(val) + '; path=/; max-age='
      + (maxAge === undefined ? 31536000 : maxAge) + '; SameSite=Lax';
  } catch (e) {}
}

/** 自定义主题一律按液态玻璃渲染；返回 true 表示刚改了 cookie、需要刷新一次 */
function ensureSkin() {
  var cur = readCookieVal('kimgr_skin') || document.documentElement.dataset.skin || 'glass';
  document.documentElement.dataset.skin = 'glass';
  if (cur === 'glass') { return false; }
  if (!readCookieVal(SKIN_PREV_KEY)) { writeCookieVal(SKIN_PREV_KEY, cur); }
  writeCookieVal('kimgr_skin', 'glass');
  return true;
}

/** 清除自定义主题后，把用户原来选的皮肤还回去 */
function restoreSkin() {
  var prev = readCookieVal(SKIN_PREV_KEY);
  writeCookieVal(SKIN_PREV_KEY, '', 0);
  if (!prev || prev === 'glass') { return false; }
  writeCookieVal('kimgr_skin', prev);
  document.documentElement.dataset.skin = prev;
  return true;
}

const ThemeJSON = {
  parse: parse,
  apply: apply,
  applyRaw: applyRaw,
  applySave: applySave,
  clear: clear,
  current: current,
  reapply: function () { if (TJ.theme) { applyVars(TJ.theme); } },
  restore: restoreThemeJson,
  ensureSkin: ensureSkin,
  restoreSkin: restoreSkin,
  slots: SLOTS,
  limits: { json: MAX_JSON, layers: MAX_LAYERS, layerBytes: MAX_LAYER_BYTES, bgBytes: MAX_BG_BYTES },
};
window.ThemeJSON = ThemeJSON;
window.__TJSON_REAPPLY = ThemeJSON.reapply;
window.restoreThemeJson = restoreThemeJson;

/* ========== transitions.js ========== */
/**
 * 页面转场、页面缓存与预见式返回
 * ------------------------------------------------------------
 * 三件事：
 * 1) 页面缓存：已渲染的页面连同滚动位置一起留住。返回时直接恢复，
 *    不重新请求接口、不重建 DOM，因此不会「自动刷新」、不会丢滚动位置。
 * 2) 方向转场：用浏览器原生 View Transitions 实现前进/返回两套动画，
 *    返回时上一页从左侧滑回（「从哪来回哪去」）。
 * 3) 预见式返回：从左边缘右滑时页面实时跟手位移，同时把上一页从缓存
 *    取出铺在身后一起位移 —— 手指拖到哪儿就能看到上一页。
 *
 * 全部能力都做了降级：浏览器不支持时退化为无动画的普通切换，不影响功能。
 */

/* ============================================================
 * 页面缓存（LRU）
 * ============================================================ */
const cache = new Map();
const CACHE_MAX = 8;

function cacheGet(key) { return cache.get(key) || null; }

function cacheSet(key, node, scrollTop) {
  cache.delete(key);                                   // 重新插入，维持 LRU 顺序
  cache.set(key, { node: node, scrollTop: scrollTop || 0 });
  while (cache.size > CACHE_MAX) {
    const oldest = cache.keys().next().value;
    cache.delete(oldest);
  }
}

function cacheTouch(key) {
  const v = cache.get(key);
  if (v) { cache.delete(key); cache.set(key, v); }
}

function cacheDrop(key) { cache.delete(key); }

/** 找最近一次访问过的其它页面（用于返回预览） */
function cachePrev(key) {
  const keys = Array.from(cache.keys());
  for (let i = keys.length - 1; i >= 0; i--) {
    if (keys[i] !== key) { return cache.get(keys[i]); }
  }
  return null;
}

/* ============================================================
 * 转场
 * ============================================================ */
let animOn = true;
function setNavAnim(on) { animOn = !!on; }
function navAnimOn() { return animOn; }

function reduceMotion() {
  return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

/**
 * 带方向地执行一次页面切换。
 * dir: 'fwd'（前进） | 'back'（返回）
 * update: 返回 Promise 或同步完成 DOM 更新的函数
 */
async function runTransition(dir, update) {
  /* 文档隐藏时开转场必然被跳过，浏览器会以 InvalidStateError 拒绝 ready —— 直接走无动画切换 */
  if (!animOn || document.hidden || reduceMotion() || typeof document.startViewTransition !== 'function') {
    await update();
    return;
  }
  const root = document.documentElement;
  root.dataset.navDir = dir;
  const done = function () { try { delete root.dataset.navDir; } catch (e) {} };

  /* 新签名支持 types（Chrome 125+）；老实现只接受回调 */
  let vt = null;
  try {
    vt = document.startViewTransition({ update: update, types: [dir] });
  } catch (e1) {
    try { vt = document.startViewTransition(update); } catch (e2) { vt = null; }
  }

  if (vt) {
    /* ready 在「转场被跳过」时会 reject（InvalidStateError: Document hidden 等）。
       我们从不 await 它 —— 不接住就会冒成「未处理的 Promise 错误」；
       而转场被跳过根本不是错误，页面照样完成切换。 */
    if (vt.ready && typeof vt.ready.catch === 'function') { vt.ready.catch(function () {}); }
    if (vt.finished && typeof vt.finished.then === 'function') {
      await vt.finished.catch(function () {});      // 中途被中止同样不该冒泡
    } else {
      await update();
    }
  } else {
    await update();                                 // 原生 API 不可用：退化为无动画切换
  }
  done();
}

/* ============================================================
 * 预见式返回：左边缘右滑跟手 + 上一页预览
 * ============================================================ */
/**
 * @param view       主内容容器（被拖动的元素）
 * @param opts.canBack   () => boolean，当前是否允许返回（主标签页不允许）
 * @param opts.onPreview () => node|null，取出上一页节点用于预览
 * @param opts.onCommit  () => void，手势达到阈值、真正执行返回
 */
function enablePredictiveBack(view, opts) {
  const EDGE = 36;      // 触发边缘宽度
  const THRESH = 78;    // 提交阈值
  let tracking = false, startX = 0, startY = 0, dx = 0, decided = false;
  let preview = null, holder = null;

  function cleanup() {
    view.style.transition = '';
    view.style.transform = '';
    view.style.willChange = '';
    if (holder && holder.parentNode) { holder.parentNode.removeChild(holder); }
    holder = null; preview = null;
    tracking = false; decided = false; dx = 0;
  }

  view.addEventListener('touchstart', function (e) {
    if (!opts.canBack || !opts.canBack()) { return; }
    if (e.touches.length !== 1) { return; }
    const touch0 = e.touches[0];
    if (touch0.clientX > EDGE) { return; }
    tracking = true; decided = false; dx = 0;
    startX = touch0.clientX; startY = touch0.clientY;
    view.style.transition = 'none';
    view.style.willChange = 'transform';
  }, { passive: true });

  view.addEventListener('touchmove', function (e) {
    if (!tracking) { return; }
    const touchMove = e.touches[0];
    const mx = touchMove.clientX - startX;
    const my = touchMove.clientY - startY;

    /* 先判断意图：纵向滑动为主则放弃（避免与页面滚动打架） */
    if (!decided) {
      if (Math.abs(my) > Math.abs(mx) && Math.abs(my) > 8) { cleanup(); return; }
      if (Math.abs(mx) > 6) { decided = true; } else { return; }
    }

    dx = Math.max(0, mx);
    view.style.transform = dx > 0 ? 'translateX(' + dx + 'px)' : '';

    /* 首次拖动时把上一页铺到身后 */
    if (!holder && dx > 4 && opts.onPreview) {
      preview = opts.onPreview();
      if (preview && preview.node) {
        holder = document.createElement('div');
        holder.className = 'back-preview';
        const clone = preview.node.cloneNode(true);
        /* 预览是「影子副本」：必须清掉 id 与交互标记，否则与当前页 DOM 冲突 */
        clone.querySelectorAll('[id]').forEach(function (n) { n.removeAttribute('id'); });
        clone.removeAttribute('id');
        clone.setAttribute('aria-hidden', 'true');
        clone.style.pointerEvents = 'none';
        holder.appendChild(clone);
        document.body.appendChild(holder);
        /* 用负边距把预览放在当前页左侧，形成「从哪来回哪去」的层次 */
        holder.style.transform = 'translateX(-30%) scale(.94)';
      }
    }
    if (holder) {
      const p = Math.min(dx / 260, 1);
      holder.style.transform = 'translateX(' + (-30 + p * 30) + '%) scale(' + (0.94 + p * 0.06) + ')';
      holder.style.opacity = String(0.55 + p * 0.45);
    }
  }, { passive: true });

  view.addEventListener('touchend', function () {
    if (!tracking) { return; }
    const commit = dx >= THRESH;
    if (commit) {
      /* 手势达成：动画退出后真正返回 */
      view.style.transition = 'transform .22s cubic-bezier(.2,.8,.2,1)';
      view.style.transform = 'translateX(100%)';
      if (holder) {
        holder.style.transition = 'transform .22s cubic-bezier(.2,.8,.2,1), opacity .22s';
        holder.style.transform = 'translateX(0) scale(1)';
        holder.style.opacity = '1';
      }
      setTimeout(function () {
        cleanup();
        if (opts.onCommit) { opts.onCommit(); }
      }, 200);
    } else {
      view.style.transition = 'transform .24s cubic-bezier(.2,.8,.2,1)';
      view.style.transform = '';
      if (holder) {
        holder.style.transition = 'transform .24s cubic-bezier(.2,.8,.2,1), opacity .24s';
        holder.style.transform = 'translateX(-30%) scale(.94)';
        holder.style.opacity = '0';
      }
      setTimeout(cleanup, 240);
    }
  }, { passive: true });

  view.addEventListener('touchcancel', cleanup, { passive: true });
}

/* ============================================================
 * 共享元素（「从哪来回哪去」的空间连续）
 * ------------------------------------------------------------
 * 列表项封面与详情页首图共用同一个 view-transition-name，
 * 于是进入时封面「长大」成详情图，返回时沿原路径缩回原处。
 * 两个槽位分别记录列表侧与详情侧的元素：同一时刻各页只有一个同名元素，
 * 符合 View Transitions 的唯一性要求；换一个作品时旧元素自动摘名。
 * ============================================================ */
let heroSrc = null, heroDst = null;

function namer(slot) {
  return function (el) {
    if (slot.prev && slot.prev !== el) {
      try { slot.prev.style.viewTransitionName = ''; } catch (e) {}
    }
    if (el) { try { el.style.viewTransitionName = 'hero'; } catch (e) {} }
    slot.prev = el || null;
  };
}
const setSrc = namer({ prev: null });
const setDst = namer({ prev: null });

function setHeroSrc(el) { heroSrc = el; setSrc(el); }
function setHeroDst(el) { heroDst = el; setDst(el); }
function clearHero() {
  if (heroSrc) { try { heroSrc.style.viewTransitionName = ''; } catch (e) {} }
  if (heroDst) { try { heroDst.style.viewTransitionName = ''; } catch (e) {} }
  heroSrc = null; heroDst = null;
}

/* ========== captcha.js ========== */
/**
 * 人机验证：只用 Cloudflare Turnstile，没有备用通道。
 * ------------------------------------------------------------
 * 为什么不留备通道：备通道都是更弱的验证（纯计算题，脚本几十毫秒可解），
 * 一旦存在「主通道不通就自动退到弱通道」的路径，攻击者只要想办法让主通道
 * 加载失败，就等于关掉了整道门。宁可登不进去，也不退到弱验证。
 *
 * v3.80.0 修的两处循环/卡死：
 *   1) widget 与 host 绑定。以前只有一个全局 cfWidget，登录页同时存在
 *      密码框与验证码框两个挂载点时，B 的 render 会覆盖 A 的 id，
 *      reset 时 remove 掉的是别人的组件 —— 表现为「验证反复弹、一直过不去」。
 *   2) 超时兜底。组件被网络或浏览器拦下时 callback 永不触发，弹窗就无限转圈；
 *      现在 20 秒没结果就给一个明确的重试入口，而不是让用户干等。
 * 3) 降级：主通道 20 秒没有响应时，换成 10×10 五子棋补位题。
 *    题目与答案都由服务端生成，前端只拿棋盘；答对后服务端签一张通行凭证，
 *    登录/注册与准入闸门认这张凭证，Turnstile 仍然是默认通道。
 * 校验一律由服务端复核，前端说了不算。
 */


const CH = { token: '', channel: '' };
let cfLoading = null;
const LANG_MAP = { zh: 'zh-cn', en: 'en', ja: 'ja' };
const GATE_TIMEOUT = 20000;
const CAP_FAIL_KEY = 'kimgr_cap_fail';
const CAP_FAIL_LIMIT = 8;
function cfFailCount() {
  try { return parseInt(localStorage.getItem(CAP_FAIL_KEY) || '0', 10) || 0; } catch (e) { return 0; }
}
function cfFailBump() {
  const n = cfFailCount() + 1;
  try { localStorage.setItem(CAP_FAIL_KEY, String(n)); } catch (e) {}
  return n;
}
function cfFailClear() {
  try { localStorage.removeItem(CAP_FAIL_KEY); } catch (e) {}
}
function captchaConfig() {
  return (typeof window !== 'undefined' && window.__CAPTCHA) || { on: false, sitekey: '', script: '' };
}
function captchaToken() { return CH.token; }
function captchaChannel() { return CH.channel; }

const CF_LOAD_TRIES = 3;
function loadTurnstileOnce(src) {
  return new Promise(function (resolve, reject) {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.defer = true;
    s.onload = function () { resolve(true); };
    s.onerror = function () { reject(new Error('load-failed')); };
    document.head.appendChild(s);
  });
}
/* 脚本加载自动重试：先原地址，再带破缓存参数重试，避免一次抖动或坏缓存直接判死。
   window.turnstile 一旦出现就成功，后续重试会跳过。 */
function loadTurnstile(src) {
  if (window.turnstile) { return Promise.resolve(true); }
  if (cfLoading) { return cfLoading; }
  cfLoading = (async function () {
    for (let i = 0; i < CF_LOAD_TRIES; i++) {
      if (window.turnstile) { return true; }
      const u = i === 0 ? src : src + (src.indexOf('?') >= 0 ? '&' : '?') + '_r=' + Date.now();
      try {
        await loadTurnstileOnce(u);
        if (window.turnstile) { return true; }
      } catch (e) { /* 继续下一次 */ }
      if (i < CF_LOAD_TRIES - 1) {
        await new Promise(function (r) { setTimeout(r, 500 * (i + 1)); });
      }
    }
    cfLoading = null;
    return !!window.turnstile;
  })();
  return cfLoading;
}

/** 销毁挂在某个 host 上的 widget（只动它自己的，不碰别人的） */
function killWidget(host) {
  if (!host) { return; }
  if (host.__capTimer) { clearTimeout(host.__capTimer); host.__capTimer = null; }
  if (window.turnstile && host.__cfWidget !== undefined && host.__cfWidget !== null) {
    try { window.turnstile.remove(host.__cfWidget); } catch (e) { /* 已销毁则忽略 */ }
  }
  host.__cfWidget = null;
  if (host.dataset) { delete host.dataset.cfMounted; }
}

/** 给 host 挂一条可点重试的提示 —— 加载失败与验证失败用不同措辞 */
function showRetry(host, msg) {
  if (!host) { return; }
  const hint = host.querySelector('#capHint');
  if (!hint) { return; }
  hint.innerHTML = '<span>' + msg + '</span> '
    + '<a href="javascript:void(0)" id="capRetry" style="text-decoration:underline">' + t('点这里重试') + '</a>';
  const a = hint.querySelector('#capRetry');
  if (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      resetCaptcha(host);
    });
  }
}

/** 反复验证不过：到 8 次就主动给出补位入口（一次性提示，不打扰第一次失败的人） */
function cfFailed(host) {
  const n = cfFailBump();
  if (n < CAP_FAIL_LIMIT) { return; }
  const hint = host && host.querySelector ? host.querySelector('#capHint') : null;
  if (!hint) { return; }
  hint.innerHTML = '<span>' + t('验证多次未通过') + '</span> '
    + '<a href="javascript:void(0)" id="capChess" style="text-decoration:underline">' + t('换成补位题') + '</a>';
  const a = hint.querySelector('#capChess');
  if (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      if (host.__capTimer) { clearTimeout(host.__capTimer); host.__capTimer = null; }
      killWidget(host);
      useChess();
    });
  }
}

/** 只销毁不重建：弹窗关闭时用，避免在已销毁的容器里留下组件 */
function unmountCaptcha(host) {
  killWidget(host);
  CH.token = '';
  CH.channel = '';
}

/** 重置：提交失败后 token 已失效，必须重新取一个 */
function resetCaptcha(host) {
  killWidget(host);
  CH.token = '';
  CH.channel = '';
  if (host) {
    host.innerHTML = '';
    mountCaptcha(host, host.__onCfToken);
  }
}

/**
 * 把验证组件挂到 host 里。onChange(token, channel) 在验证通过后被调用
 * （token 为空串表示尚未通过 / 已过期）。
 */
function mountCaptcha(host, onChange) {
  if (!host) { return; }
  host.__onCfToken = onChange || host.__onCfToken;
  const cb = (tok, ch) => { CH.token = tok; CH.channel = ch; if (host.__onCfToken) { host.__onCfToken(tok, ch); } };

  const cfg = captchaConfig();
  if (!cfg.on) { host.innerHTML = ''; return; }

  /* 同一个 host 正在用当前 widget 且已有 token：保持不动（避免每次重绘都重新验证） */
  if (host.dataset.cfMounted === '1' && CH.token) { return; }
  killWidget(host);
  host.dataset.cfMounted = '1';
  CH.token = '';
  CH.channel = '';
  cb('', '');

  if (!cfg.sitekey || !cfg.script) {
    host.innerHTML = '<div class="tiny muted">' + t('人机验证暂时不可用，请稍后再试') + '</div>';
    return;
  }

  host.innerHTML = '<div class="cap-box">'
    + '<div class="cap-slot"></div>'
    + '<div class="tiny muted" id="capHint" style="margin-top:6px">' + t('正在加载人机验证…') + '</div>'
    + '</div>';
  const hint = host.querySelector('#capHint');
  const slot = host.querySelector('.cap-slot');

  /* 超时兜底：组件被网络/浏览器拦下时 callback 永不触发，不能让用户干等。
     但「已经渲染出来」和「根本没起来」要区别对待：
     前者可能只是用户正在点、challenge 还在跑，这时自动换掉会打断验证
     （表现为「验证验到一半突然变成五子棋提示」）。 */
  host.__capTimer = setTimeout(function () {
    if (CH.token) { return; }
    const mounted = !!host.__cfWidget;
    if (mounted) {
      /* 组件在、只是慢：只给提示与手动切换入口，不动当前组件 */
      if (hint) {
        hint.innerHTML = '<span>' + t('验证组件没有响应') + '</span> '
          + '<a href="javascript:void(0)" id="capSwitch" style="text-decoration:underline">'
          + t('换成补位题') + '</a>';
        const a = hint.querySelector('#capSwitch');
        if (a) {
          a.addEventListener('click', function (e) {
            e.preventDefault();
            if (host.__capTimer) { clearTimeout(host.__capTimer); host.__capTimer = null; }
            killWidget(host);
            useChess();
          });
        }
      }
      return;
    }
    /* 组件压根没起来：直接自动回退 */
    fallbackChess();
  }, GATE_TIMEOUT);

  const useChess = function () {
    killWidget(host);
    mountChess(host, function (pass) {
      CH.token = pass;
      CH.channel = 'chess';
      cfFailClear();
      if (host.__onCfToken) { host.__onCfToken(pass, 'chess'); }
    });
  };
  /* 重试耗尽仍起不来：直接自动回退补位题。
     不再做任何线路探测 —— 服务端与客户端的探测都判断不了用户浏览器里
     这个组件到底能不能加载；脚本三次加载失败本身就是唯一可靠依据。 */
  const fallbackChess = function () {
    killWidget(host);
    useChess();
    const tip = host && host.querySelector ? host.querySelector('#chessHint') : null;
    if (tip) { tip.textContent = t('验证组件加载失败，已自动切换补位题'); }
  };

  loadTurnstile(cfg.script).then((ok) => {
    if (!ok || !window.turnstile) {
      fallbackChess();          /* 重试耗尽，自动回退 */
      return;
    }
    const dark = document.documentElement.dataset.theme === 'dark';
    try {
      host.__cfWidget = window.turnstile.render(slot, {
        sitekey: cfg.sitekey,
        theme: dark ? 'dark' : 'light',
        language: LANG_MAP[I18N.lang] || 'zh-cn',
        size: 'flexible',
        callback: (token) => {
          if (host.__capTimer) { clearTimeout(host.__capTimer); host.__capTimer = null; }
          if (hint) { hint.textContent = t('验证通过'); }
          cfFailClear();
          cb(token, 'turnstile');
        },
        'expired-callback': () => { if (hint) { hint.textContent = t('验证已过期，请重新验证'); } cfFailed(host); cb('', ''); },
        'timeout-callback': () => { if (hint) { hint.textContent = t('验证超时，请重新验证'); } cfFailed(host); cb('', ''); },
        'error-callback': () => { cfFailed(host); showRetry(host, t('验证没能完成')); cb('', ''); }
      });
      if (hint) { hint.textContent = ''; }
    } catch (e) {
      /* 同一 slot 重复 render 会抛错：清掉重来一次 */
      killWidget(host);
      host.dataset.cfMounted = '1';
      cfFailed(host);
      fallbackChess();
    }
  }).catch(function () {
    fallbackChess();
  });
}

/* ---------- 降级通道：10×10 五子棋补位 ---------- */

let CSRF = '';

async function chessCsrf() {
  if (CSRF) { return CSRF; }
  try {
    const base = (window.__BASE || '') + '/api/auth?action=csrf';
    const r = await fetch(base, { credentials: 'same-origin' });
    const j = await r.json();
    CSRF = (j && j.data && j.data.csrf) || '';
  } catch (e) { CSRF = ''; }
  return CSRF;
}

async function chessApi(action, body) {
  const csrf = await chessCsrf();
  const url = (window.__BASE || '') + '/api/chess.php?action=' + encodeURIComponent(action);
  const r = await fetch(url, {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrf
    },
    body: JSON.stringify(body || {})
  });
  const j = await r.json().catch(() => null);
  if (!j) { throw new Error('网络异常'); }
  if (j.code !== 0 && j.code !== 200) {
    const err = new Error(j.error || j.msg || '验证失败');
    err.code = j.code || 0;
    throw err;
  }
  return j.data || {};
}

/** 在 host 里渲染五子棋；答对后回调 (pass, 'chess') */
function mountChess(host, onPass) {
  if (!host) { return; }
  killWidget(host);
  host.dataset.cfMounted = 'chess';
  host.innerHTML = '<div class="chess-wrap">'
    + '<div class="tiny muted chess-tip">' + t('四子已连，补上最后一格') + '</div>'
    + '<div class="chess-board" role="grid"></div>'
    + '<div class="tiny muted chess-hint" id="chessHint"></div>'
    + '</div>';
  const boardEl = host.querySelector('.chess-board');
  const hint = host.querySelector('#chessHint');
  let data = null;
  let busy = false;

  const setHint = (msg, cls) => {
    hint.textContent = msg || '';
    hint.className = 'tiny chess-hint' + (cls ? ' ' + cls : '');
  };

  const paint = () => {
    boardEl.innerHTML = '';
    if (!data || !Array.isArray(data.board)) { return; }
    data.board.forEach((row, r) => {
      row.forEach((v, c) => {
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = 'chess-cell' + (v === 1 ? ' bw' : (v === 2 ? ' bb' : ''));
        cell.setAttribute('role', 'gridcell');
        if (v === 0) {
          cell.addEventListener('click', () => submit(r, c, cell));
        } else {
          cell.disabled = true;
        }
        boardEl.appendChild(cell);
      });
    });
  };

  const load = async () => {
    setHint('');
    try {
      data = await chessApi('new', {});
      paint();
    } catch (e) {
      setHint(t('棋盘加载失败，请重试'), 'bad');
    }
  };

  const submit = async (r, c, cell) => {
    if (busy || !data || !data.challenge) { return; }
    busy = true;
    cell.classList.add('picked');
    setHint(t('验证中…'));
    try {
      const res = await chessApi('answer', { challenge: data.challenge, r: r, c: c });
      if (res && res.pass) {
        setHint(t('验证通过'), 'ok');
        if (typeof onPass === 'function') { onPass(res.pass, 'chess'); }
        return;
      }
      throw new Error('no pass');
    } catch (e) {
      cell.classList.remove('picked');
      setHint(t('这一格连不成五子，换一局再试'), 'bad');
      busy = false;
      setTimeout(load, 700);
    }
  };

  load();
}

/* ========== guard.js ========== */
/**
 * 运行时完整性守卫（v3.51.0）
 * ------------------------------------------------------------
 * 借鉴「反反广告」的两条经典手法，用途相反 —— 它们用 bait 与 DOM 观测抓拦截器，
 * 这里用同样的观测能力抓「我们自己被改」：
 *   1) 关键节点被移除 / 被替换（减法监控）；
 *   2) 原生 API 被 hook（fetch / XHR / localStorage.setItem 不再是 native code）。
 *
 * 刻意**只做减法**：页面上新增的第三方节点（图片下载器、翻译、样式管理器等扩展注入）
 * 一律不记录、不干预 —— 正常扩展照常工作，这是白名单，而不是黑名单。
 * 命中只上报一次，不阻断任何功能：真正的权限判断始终在服务端。
 */


const WATCH_NODES = ['#app', '#view', '.tabbar', '#btnMenu'];

const WATCH_NATIVES = [
  ['fetch', function () { return window.fetch; }],
  ['XMLHttpRequest.open', function () { return XMLHttpRequest.prototype.open; }],
  ['XMLHttpRequest.send', function () { return XMLHttpRequest.prototype.send; }],
  ['localStorage.setItem', function () { return Storage.prototype.setItem; }],
];

let reported = false;
let timer = null;

function isNative(fn) {
  try {
    return /\{\s*\[native code\]\s*\}[\s\S]*$/.test(Function.prototype.toString.call(fn));
  } catch (e) {
    return true;                     // 取不到描述就当作正常，避免误报
  }
}

/** 扫描一次：返回 {nodes: [缺失的选择器], natives: [被替换的 API]} */
function guardScan() {
  const nodes = [];
  for (let i = 0; i < WATCH_NODES.length; i++) {
    const sel = WATCH_NODES[i];
    if (!document.querySelector(sel)) { nodes.push(sel); }
  }
  const natives = [];
  for (let i = 0; i < WATCH_NATIVES.length; i++) {
    const pair = WATCH_NATIVES[i];
    let fn = null;
    try { fn = pair[1](); } catch (e) { fn = null; }
    if (typeof fn !== 'function') { continue; }
    /* 自家埋点（monitor.js 对 fetch / XHR 的包装）带 __kimgr 标记：区分「我们自己的包装」与「外来 hook」 */
    if (fn.__kimgr) { continue; }
    if (!isNative(fn)) { natives.push(pair[0]); }
  }
  return { nodes: nodes, natives: natives };
}

function report(hit) {
  if (reported) { return; }
  if (!hit.nodes.length && !hit.natives.length) { return; }
  reported = true;
  try {
    const body = JSON.stringify({
      nodes: hit.nodes.slice(0, 6),
      natives: hit.natives.slice(0, 6),
      ua: String(navigator.userAgent || '').slice(0, 180),
      at: Date.now(),
    });
    const url = API_BASE + '/site?action=harden';
    if (navigator.sendBeacon) {
      navigator.sendBeacon(url, new Blob([body], { type: 'application/json' }));
    } else {
      fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, keepalive: true })
        .catch(function () {});
    }
  } catch (e) { /* 上报失败不影响任何功能 */ }
  try { window.__HARDEN = hit; } catch (e) {}
}

function guardStart() {
  const once = function () {
    const hit = guardScan();
    report(hit);
    if (reported && timer) { clearInterval(timer); timer = null; }
  };
  setTimeout(once, 1200);                                  // 等首屏渲染完再看
  timer = setInterval(function () {
    if (document.visibilityState === 'visible') { once(); }
  }, 60000);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') { once(); }
  });
}

/* ========== eggs.js ========== */
/**
 * 彩蛋（v3.54.0）
 * ------------------------------------------------------------
 * 五个不打扰的小东西，全部满足三条约束：
 *   · 不影响任何功能，随时可关闭；
 *   · 移动端与桌面端都能遇到（键盘类彩蛋另有触屏等价操作）；
 *   · 每个彩蛋只触发一次（本机记住），不反复骚扰。
 *
 *   1. 开发者工具：打开 F12 时提示本站开源与仓库地址（不阻止、不对抗）
 *   2. 控制台：打印版本与仓库（打开控制台才看得到）
 *   3. 方向键密码：↑↑↓↓←→←→BA 撒一次星
 *   4. 连点站名七次：报出版本号与一句手记
 *   5. 凌晨访问：一句问候（0–5 点，每天一次）
 */



const REPO = 'https://github.com/silverbullet-liang/kimi-game-rank';
const VER = (typeof window !== 'undefined' && window.__SITE__ && window.__SITE__.ver) ? String(window.__SITE__.ver) : '';

/* ============================================================
 * 通用：一次性弹窗（自带关闭，点遮罩关闭）
 * ============================================================ */
function eggDialog(title, html, actions) {
  const scrim = document.getElementById('dialogScrim');
  const box = document.getElementById('dialog');
  if (!scrim || !box) { return; }
  box.className = 'dialog glass';
  box.innerHTML = '<h3>' + title + '</h3>' + html
    + '<div class="dialog-actions">' + (actions || []).map(function (a, i) {
      return '<button class="' + (i === 0 ? 'btn-ghost' : 'btn') + '" data-e="' + i + '">' + a.label + '</button>';
    }).join('') + '</div>';
  scrim.hidden = false;
  const close = function () {
    scrim.hidden = true;
    box.innerHTML = '';
    scrim.onclick = null;
  };
  box.querySelectorAll('[data-e]').forEach(function (b) {
    b.addEventListener('click', function () {
      const act = (actions || [])[Number(b.dataset.e)] || {};
      if (typeof act.onClick === 'function') { act.onClick(); }
      close();
    });
  });
  scrim.onclick = function (e) { if (e.target === scrim) { close(); } };
}

function once(key) {
  try {
    if (localStorage.getItem(key) === '1') { return false; }
    localStorage.setItem(key, '1');
  } catch (e) { /* 存储不可用就当没记过 */ }
  return true;
}

/* ============================================================
 * 一、开发者工具 → 提示开源
 * 只在视口被明显压缩时判定（双侧合计 > 160px），移动端不会误触发。
 * 不对抗：不写 debugger、不阻断、不隐藏内容，只是把仓库地址告诉你。
 * ============================================================ */
function watchDevTools() {
  let done = false;
  const check = function () {
    if (done || document.visibilityState !== 'visible') { return; }
    const dw = Math.abs((window.outerWidth || 0) - (window.innerWidth || 0));
    const dh = Math.abs((window.outerHeight || 0) - (window.innerHeight || 0));
    if (dw <= 160 && dh <= 160) { return; }
    done = true;
    if (!once('kimgr_egg_devtools')) { return; }
    eggDialog(
      esc(t('你打开了开发者工具')),
      '<p class="tiny muted">' + esc(t('本站全部源码以 AGPL-3.0 公开。想看清怎么算的分、主题怎么做，仓库里都有。')) + '</p>'
        + '<p class="tiny" style="user-select:all;word-break:break-all">' + esc(REPO) + '</p>',
      [
        { label: esc(t('继续浏览')) },
        { label: esc(t('去仓库看看')), onClick: function () { window.open(REPO, '_blank', 'noopener'); } },
      ]
    );
  };
  check();
  setInterval(check, 1200);
}

/* ============================================================
 * 二、控制台留言
 * ============================================================ */
function consoleNote() {
  try {
    const css = 'color:#7C3AED;font-weight:700';
    console.log('%c Kimi 游戏榜 ' + (VER ? 'v' + VER : ''), 'color:#fff;background:#7C3AED;padding:2px 6px;border-radius:4px');
    console.log('%c六维评分 · 全部源码 AGPL-3.0 公开', css);
    console.log('%c' + REPO, 'color:#666');
    console.log('%c如果你在做类似的站，欢迎对照实现或提 issue。', 'color:#888');
  } catch (e) { /* 控制台不可用则跳过 */ }
}

/* ============================================================
 * 三、方向键密码 → 撒一次星
 * ============================================================ */
const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];

function watchKonami() {
  let idx = 0;
  document.addEventListener('keydown', function (e) {
    const k = e.key && e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === KONAMI[idx]) {
      idx++;
      if (idx === KONAMI.length) {
        idx = 0;
        starBurst();
      }
    } else {
      idx = (k === KONAMI[0]) ? 1 : 0;
    }
  }, true);
}

/** 满屏撒一次星：纯 CSS 动画，3 秒后自动清理，不残留节点 */
function starBurst() {
  if (!once('kimgr_egg_stars')) { return; }
  const box = document.createElement('div');
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:90;overflow:hidden';
  let html = '';
  for (let i = 0; i < 60; i++) {
    const left = Math.round(Math.random() * 1000) / 10;
    const delay = Math.round(Math.random() * 900);
    const dur = 1600 + Math.round(Math.random() * 1200);
    const size = 2 + Math.round(Math.random() * 4);
    html += '<i style="position:absolute;top:-10px;left:' + left + '%;width:' + size + 'px;height:' + size + 'px;'
      + 'border-radius:50%;background:#FFD873;box-shadow:0 0 8px #FFD873;'
      + 'animation:eggStar ' + dur + 'ms linear ' + delay + 'ms forwards"></i>';
  }
  box.innerHTML = html;
  const style = document.createElement('style');
  style.textContent = '@keyframes eggStar{to{transform:translateY(105vh) rotate(220deg);opacity:0}}';
  box.appendChild(style);
  document.body.appendChild(box);
  setTimeout(function () { box.remove(); }, 3600);
  toast(t('找到密码了'));
}

/* ============================================================
 * 四、连点站名七次
 * ============================================================ */
function watchBrandTaps() {
  let n = 0;
  let last = 0;
  document.addEventListener('click', function (e) {
    const el = e.target && e.target.closest ? e.target.closest('.brand-name, .topbar .logo') : null;
    if (!el) { return; }
    const now = Date.now();
    if (now - last > 1600) { n = 0; }      // 间隔太久重新计
    last = now;
    n++;
    if (n < 7) { return; }
    n = 0;
    if (!once('kimgr_egg_taps')) { return; }
    eggDialog(
      esc(t('第七下')),
      '<p class="tiny muted">' + esc(t('你连点了七次站名。当前版本 v') + (VER || '?') + t('，站点仍在迭代。')) + '</p>'
        + '<p class="tiny muted">' + esc(t('一句话手记：把地址写成普通路径那天，最难的是让每一处相对引用都别断。')) + '</p>'
        + '<p class="tiny" style="user-select:all;word-break:break-all">' + esc(REPO) + '</p>',
      [{ label: esc(t('知道了')) }, { label: esc(t('看看更新日志')), onClick: function () {
        document.dispatchEvent(new CustomEvent('kimgr:navigate', { detail: '#/doc/更新日志' }));
      } }]
    );
  }, true);
}

/* ============================================================
 * 五、凌晨访问
 * ============================================================ */
function lateNight() {
  const h = new Date().getHours();
  if (h < 0 || h >= 5) { return; }
  const day = new Date().toISOString().slice(0, 10);
  try {
    if (localStorage.getItem('kimgr_egg_late') === day) { return; }
    localStorage.setItem('kimgr_egg_late', day);
  } catch (e) { return; }
  setTimeout(function () {
    toast(t('凌晨了，早点休息。') + (h > 0 ? t('（现在 ') + h + t(' 点）') : ''));
  }, 2600);
}

/* ============================================================
 * 启动（延迟到首屏渲染之后，不抢主线程）
 * ============================================================ */
function startEggs() {
  setTimeout(function () {
    consoleNote();
    watchDevTools();
    watchKonami();
    watchBrandTaps();
    lateNight();
  }, 1800);
}

/* ========== scan.js ========== */
/**
 * 站内扫一扫：调用摄像头解码二维码，只认本站的登录码。
 *
 * 为什么要有它：扫码登录的流程是「电脑出码 → 已登录的手机扫 → 手机上确认」。
 * 手机端如果只能靠系统相机扫，等于把用户请出浏览器；这里把「扫」也放进站内。
 *
 * 安全边界：
 *  - 解码结果只提取 16–32 位十六进制的 qr id，绝不按原样跳转（防任意链接跳转）；
 *  - 摄像头流在关闭时立刻停止，不后台常驻；
 *  - 不支持摄像头（http、旧 WebView、权限被拒）时给手输与相册两条退路。
 */




/** jsQR 按需加载：只有点了「扫一扫」才拉 256KB，首屏不受影响 */
function loadJsQr() {
  return new Promise(function (resolve, reject) {
    if (window.jsQR) { resolve(); return; }
    const s = document.createElement('script');
    s.src = ASSET_BASE + '/js/vendor/jsqr.js';
    s.async = true;
    s.onload = function () { if (window.jsQR) { resolve(); } else { reject(new Error('jsQR 未就绪')); } };
    s.onerror = function () { reject(new Error('解码组件加载失败')); };
    document.head.appendChild(s);
  });
}

/** 只接受「本站登录码」：16–32 位十六进制，前面可带 ?qr= / #/login?qr= */
function qrIdOf(text) {
  const s = String(text == null ? '' : text).trim();
  if (!s || s.length > 512) { return ''; }
  /* 服务端签发的是 16 位；32 位一并接受。长度必须精确，
     且后面不能再接字母数字（qr=xxxzz 这种不是合法 id，不能截前 16 位凑合）。 */
  const ID = '((?:[a-f0-9]{32}|[a-f0-9]{16}))';
  const m = s.match(new RegExp('[?&#]qr=' + ID + '(?![0-9a-zA-Z])', 'i'))
         || s.match(new RegExp('^' + ID + '$', 'i'));
  return m ? m[1].toLowerCase() : '';
}

function scanQrLogin() {
  const media = navigator.mediaDevices;
  if (!media || typeof media.getUserMedia !== 'function') {
    manualOnly(t('这台设备不支持调用摄像头（或页面不是 https），请用系统相机扫码，或粘贴链接。'));
    return;
  }

  const mask = document.createElement('div');
  mask.className = 'scan-mask';
  mask.innerHTML = `
    <div class="scan-bar">
      <span class="scan-title">${t('扫一扫')}</span>
      <button class="scan-close" id="scanClose" aria-label="${t('关闭')}">${t('关闭')}</button>
    </div>
    <video class="scan-video" id="scanVideo" playsinline muted autoplay></video>
    <div class="scan-frame"><i></i><i></i><i></i><i></i></div>
    <div class="scan-tip" id="scanTip">${t('把登录二维码放进框内')}</div>
    <div class="scan-foot">
      <label class="scan-pill" for="scanFile">${t('从相册选择')}</label>
      <input type="file" id="scanFile" accept="image/*" hidden>
      <div class="scan-manual">
        <input id="scanPaste" type="url" inputmode="url" placeholder="${t('或粘贴登录链接 / 编号')}" autocomplete="off">
        <button class="scan-pill" id="scanGo">${t('打开')}</button>
      </div>
    </div>`;
  document.body.appendChild(mask);
  document.body.style.overflow = 'hidden';

  const video = mask.querySelector('#scanVideo');
  const tip = mask.querySelector('#scanTip');
  let stream = null, raf = 0, dead = false, loading = false;

  const close = function () {
    dead = true;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (stream) {
      try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) { /* 已停止 */ }
      stream = null;
    }
    if (video) { try { video.srcObject = null; } catch (e) { /* ignore */ } }
    mask.remove();
    document.body.style.overflow = '';
  };

  const fail = function (msg) {
    close();
    manualOnly(msg);
  };

  const hit = function (text) {
    const id = qrIdOf(text);
    if (!id) {
      tip.textContent = t('这不是本站的登录码');
      return;
    }
    close();
    navigate('#/login?qr=' + id);   // 只带 id，绝不整串跳转
  };

  mask.querySelector('#scanClose').addEventListener('click', close);
  mask.addEventListener('click', function (e) { if (e.target === mask) { close(); } });

  /* 手输 / 相册：摄像头不可用时的退路 */
  const goManual = function (raw) {
    const id = qrIdOf(raw);
    if (!id) { fail(t('这不是本站的登录码')); return; }
    close();
    navigate('#/login?qr=' + id);
  };
  mask.querySelector('#scanGo').addEventListener('click', function () {
    const el = mask.querySelector('#scanPaste');
    goManual(el ? el.value : '');
  });
  mask.querySelector('#scanPaste').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); goManual(e.target.value); }
  });
  mask.querySelector('#scanFile').addEventListener('change', function (e) {
    const f = e.target.files && e.target.files[0];
    if (!f) { return; }
    const img = new Image();
    const url = URL.createObjectURL(f);
    img.onload = function () {
      URL.revokeObjectURL(url);
      try {
        const w = Math.min(1280, img.naturalWidth || 1280);
        const h = Math.round(w * (img.naturalHeight || 1) / (img.naturalWidth || 1)) || w;
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const cx = c.getContext('2d');
        cx.drawImage(img, 0, 0, w, h);
        const d = cx.getImageData(0, 0, w, h);
        const code = window.jsQR ? window.jsQR(d.data, w, h, { inversionAttempts: 'attemptBoth' }) : null;
        if (code && code.data) { hit(code.data); } else { tip.textContent = t('图片里没读出二维码'); }
      } catch (err) {
        tip.textContent = t('图片里没读出二维码');
      }
    };
    img.onerror = function () { URL.revokeObjectURL(url); tip.textContent = t('图片读取失败'); };
    img.src = url;
  });

  loadJsQr().then(function () {
    if (dead) { return; }
    return media.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
  }).then(function (s) {
    if (dead) { if (s) { s.getTracks().forEach(function (t) { t.stop(); }); } return; }
    if (!s) { return; }
    stream = s;
    video.srcObject = s;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const tick = function () {
      if (dead) { return; }
      if (video.readyState >= 2 && video.videoWidth) {
        const w = video.videoWidth, h = video.videoHeight;
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        try {
          ctx.drawImage(video, 0, 0, w, h);
          const data = ctx.getImageData(0, 0, w, h);
          const code = window.jsQR ? window.jsQR(data.data, w, h, { inversionAttempts: 'dontInvert' }) : null;
          if (code && code.data) { hit(code.data); return; }
        } catch (e) { /* 帧读取偶发失败，下一帧继续 */ }
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
  }).catch(function (e) {
    if (dead) { return; }
    const name = (e && e.name) || '';
    if (name === 'NotAllowedError') { fail(t('摄像头权限被拒绝，可在浏览器设置里允许后重试。')); }
    else if (name === 'NotFoundError') { fail(t('没有可用的摄像头。')); }
    else { fail(t('摄像头打不开，请用系统相机扫码。')); }
  });
}

/** 摄像头不可用时的兜底：只留手输 + 相册，不再请求权限 */
function manualOnly(msg) {
  const wrap = document.createElement('div');
  wrap.className = 'scan-mask';
  wrap.innerHTML = `
    <div class="scan-bar">
      <span class="scan-title">${t('扫一扫')}</span>
      <button class="scan-close" id="scanClose">${t('关闭')}</button>
    </div>
    <div class="scan-alt">
      <div class="tiny">${esc(msg)}</div>
      <label class="scan-pill" for="scanFile2" style="margin-top:14px">${t('从相册选择')}</label>
      <input type="file" id="scanFile2" accept="image/*" hidden>
      <div class="scan-manual" style="margin-top:12px">
        <input id="scanPaste2" type="url" inputmode="url" placeholder="${t('或粘贴登录链接 / 编号')}" autocomplete="off">
        <button class="scan-pill" id="scanGo2">${t('打开')}</button>
      </div>
    </div>`;
  document.body.appendChild(wrap);
  document.body.style.overflow = 'hidden';
  const done = function () { wrap.remove(); document.body.style.overflow = ''; };
  const go = function (raw) {
    const id = qrIdOf(raw);
    if (!id) { wrap.querySelector('.tiny').textContent = t('这不是本站的登录码'); return; }
    done();
    navigate('#/login?qr=' + id);
  };
  wrap.querySelector('#scanClose').addEventListener('click', done);
  wrap.querySelector('#scanGo2').addEventListener('click', function () { go(wrap.querySelector('#scanPaste2').value); });
  wrap.querySelector('#scanPaste2').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); go(e.target.value); }
  });
  wrap.querySelector('#scanFile2').addEventListener('change', function (e) {
    const f = e.target.files && e.target.files[0];
    if (!f) { return; }
    const img = new Image();
    const u = URL.createObjectURL(f);
    img.onload = function () {
      URL.revokeObjectURL(u);
      const w = Math.min(1280, img.naturalWidth || 1280);
      const h = Math.round(w * (img.naturalHeight || 1) / (img.naturalWidth || 1)) || w;
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const cx = c.getContext('2d');
      cx.drawImage(img, 0, 0, w, h);
      const d = cx.getImageData(0, 0, w, h);
      const code = window.jsQR ? window.jsQR(d.data, w, h, { inversionAttempts: 'attemptBoth' }) : null;
      if (code && code.data) { go(code.data); } else { wrap.querySelector('.tiny').textContent = t('图片里没读出二维码'); }
    };
    img.src = u;
  });
}

/* ========== pages/rank.js ========== */
/**
 * 榜单页
 */





const CATS = [
  { k: 'game', name: t('游戏榜') },
  { k: 'tool', name: t('工具榜') },
  { k: 'literature', name: t('文学榜') },
  { k: 'fanart', name: t('二创榜') },
];
const BOARDS = [
  { k: 'total', name: t('总榜') },
  { k: 'vote', name: t('投票榜') },
  { k: 'gods', name: t('诸神榜') },
  { k: 'cold', name: t('冷门榜') },
];
const AI_SUM_FOLD = 240;      // AI 总结折叠阈值（纯文本字数）
const PAGE_SIZE = 20;  // 每页 20 件（服务端按此值返回）：首屏够快，滚动时自动续拉

/* 刚在榜单里点开的作品：从详情返回时用它自动定位（见 locateFocus）。
   带时间戳，避免很久之后的一次返回把页面跳走。 */
let pendingFocus = 0;
let pendingFocusAt = 0;

async function renderRank(container, ctx) {
  const params = (ctx && ctx.params) || {};
  let cat = params.category || 'all';
  let board = params.board || 'total';
  const q = params.q || '';
  let page = 1;
  let loading = false;
  let done = false;
  let errored = false;
  let totalCount = 0;
  let shownCount = 0;

  /* 搜索页顶部的 AI 总结：仅在有关键词、且用户没关掉时出现 */
  const showAi = q !== '' && searchAiOn();

  container.innerHTML = `
    ${showAi ? `<div class="ai-sum" id="aiSum" hidden>
      <div class="ai-sum-head">
        <span class="ai-sum-tag">AI</span>
        <span class="ai-sum-title">关于「${esc(q)}」的总结</span>
        <span class="tiny muted ai-sum-hint">AI 生成，仅供参考</span>
      </div>
      <div class="ai-sum-body" id="aiSumBody">
        <div class="ai-sum-loading"><i></i><i></i><i></i></div>
      </div>
      <button class="link ai-sum-toggle" id="aiSumToggle" hidden>${IC('action.expand', 'ico-xs')}<span>展开全部</span></button>
    </div>` : ''}
    ${q ? `<div class="search-note">
      <span>搜索「<b>${esc(q)}</b>」的结果</span>
      <button class="link" id="clearSearch" style="border:0;background:0">${IC('action.close', 'ico-xs')}<span>清除搜索</span></button>
    </div>` : ''}
    <div class="seg" id="boardSeg"><span class="ic-slot seg-lead" data-ic="field.sort"><svg viewBox="0 0 24 24" class="ic"><path d="M3 6h13v2H3V6zm0 5h10v2H3v-2zm0 5h7v2H3v-2zM17 8l4 4h-3v6h-2v-6h-3l4-4z"/></svg></span>${BOARDS.map(b => `<button data-b="${b.k}" class="${b.k === board ? 'on' : ''}">${b.name}</button>`).join('')}</div>
    <div class="cat-tabs" id="catTabs"><span class="ic-slot cat-lead" data-ic="field.filter"><svg viewBox="0 0 24 24" class="ic"><path d="M3 5h18l-7 8v6l-4 2v-8L3 5z"/></svg></span>
      <button class="cat-tab ${cat === 'all' ? 'on' : ''}" data-c="all"><span class="n" id="cntAll">·</span><span>全部</span></button>
      ${CATS.map(c => `<button class="cat-tab ${cat === c.k ? 'on' : ''}" data-c="${c.k}"><span class="n" data-cnt="${c.k}">·</span><span>${c.name}</span></button>`).join('')}
    </div>
    <div class="rank-list" id="rankList"></div>
    <div class="rank-more" id="rankMoreBox">
      <button class="btn btn-sm" id="rankMore" hidden>${IC('action.expand', 'ico-sm')}<span>加载更多</span></button>
      <div class="tiny" id="rankFoot"></div>
    </div>
  `;

  if (showAi) { loadSearchAi(container, q); }   // 与榜单并行，不阻塞首屏

  const list = container.querySelector('#rankList');
  const foot = container.querySelector('#rankFoot');
  const moreBox = container.querySelector('#rankMoreBox');
  const moreBtn = container.querySelector('#rankMore');

  function paintFoot() {
    /* 自动加载为主；「加载更多」按钮保留作手动兜底 */
    if (moreBtn) {
      moreBtn.hidden = done || totalCount <= 0;
      moreBtn.disabled = loading;
      moreBtn.textContent = loading ? '加载中…' : t('加载更多');
    }
    if (totalCount <= 0) { foot.textContent = ''; return; }
    if (loading) { foot.textContent = t('加载中…'); return; }
    foot.textContent = done
      ? (t('已显示全部 ') + shownCount + t(' 件'))
      : (t('已显示 ') + shownCount + t(' / 共 ') + totalCount + t(' 件 · 下滑自动加载，也可点上方按钮'));
  }

  /* 列表底部是否已进入可视范围（「填满视口」判定）：以视口为准，
     不依赖具体滚动容器，能覆盖「内容不足一屏、根本滚不动」的情况。 */
  function fillIfNeeded() {
    if (done || loading || !list.isConnected) { return; }
    const r = moreBox.getBoundingClientRect();
    const vh = window.innerHeight || document.documentElement.clientHeight;
    if (r.top <= vh + 600) { load(false); }
  }

  async function load(reset) {
    if (loading) return;
    if (reset) { page = 1; done = false; errored = false; list.innerHTML = ''; }
    if (done) return;
    loading = true;
    if (reset) list.innerHTML = '<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>';
    try {
      let d = null;
      /* 首屏：启动载荷已把「同参数的第一页」带回来了，直接用，省掉一次往返 */
      if (reset && q === '' && state.firstPage
          && state.firstPage.cat === cat && state.firstPage.board === board) {
        d = state.firstPage;
        state.firstPage = null;
      }
      if (!d) {
        d = await api('works', 'list', { category: cat, board: board, q: q, page: page, size: PAGE_SIZE });
      }
      if (reset) { list.innerHTML = ''; shownCount = 0; }
      /* 排序口径 + 重算状态：让「分高却排在后面」有解释，而不是看着像 bug */
      if (reset && (d.order_note || d.recalc_note)) {
        let note = '';
        if (d.order_note) { note += '<div class="list-note">' + esc(t(d.order_note)) + '</div>'; }
        if (d.recalc_note) { note += '<div class="list-note warn">' + esc(t(d.recalc_note)) + '</div>'; }
        list.insertAdjacentHTML('beforeend', note);
      }
      const items = d.items || [];
      totalCount = Number(d.total || 0);
      if (!items.length && page === 1) {
        list.innerHTML = '<div class="empty">' + IC('state.empty') + '<p>这里还没有作品</p></div>';
      }
      items.forEach((w, idx) => list.appendChild(rankRow(w, (page - 1) * PAGE_SIZE + idx + 1)));
      shownCount += items.length;
      done = !d.has_more || items.length === 0;   // 返回空页也视作到底，避免自动续拉空转
      page++;
    } catch (e) {
      if (reset) list.innerHTML = `<div class="empty">${IC('state.error')}<p>${esc(e.message)}</p></div>`;
      foot.textContent = t('加载失败：') + e.message;
      errored = true;                     // 暂停自动续拉，可点按钮重试
    } finally {
      loading = false;
      paintFoot();
      if (!errored) { fillIfNeeded(); }   // 底部已进入视口则继续拉（解决「内容不足一屏」）
    }
  }

  /* 分类计数：启动载荷已经带回（服务端 60 秒缓存），直接落屏，不再为首屏多打一个请求。
     万一落到旧后端（没带计数），再补一次查询。 */
  function paintCounts(cats) {
    let total = 0;
    Object.keys(cats || {}).forEach(k => {
      total += Number(cats[k]) || 0;
      const el = container.querySelector(`[data-cnt="${k}"]`);
      if (el) { el.textContent = cats[k]; }
    });
    const all = container.querySelector('#cntAll');
    if (all) { all.textContent = total; }
  }
  paintCounts(state.categories);
  if (!state.categories || !Object.keys(state.categories).length) {
    api('site', 'bootstrap', null, { silent: true }).then(d => paintCounts(d && d.categories)).catch(() => {});
  }

  container.querySelector('#boardSeg').addEventListener('click', e => {
    const b = e.target.closest('[data-b]'); if (!b) return;
    board = b.dataset.b;
    container.querySelectorAll('#boardSeg button').forEach(x => x.classList.toggle('on', x === b));
    load(true);
  });
  const clearBtn = container.querySelector('#clearSearch');
  if (clearBtn) clearBtn.addEventListener('click', () => navigate('#/rank'));

  container.querySelector('#catTabs').addEventListener('click', e => {
    const b = e.target.closest('[data-c]'); if (!b) return;
    cat = b.dataset.c;
    container.querySelectorAll('#catTabs .cat-tab').forEach(x => x.classList.toggle('on', x === b));
    load(true);
  });

  /* 手动兜底：点「加载更多」取下一页 */
  if (moreBtn) { moreBtn.addEventListener('click', () => { errored = false; load(false); }); }

  /* 自动加载三重保障，确保「滚到底一定能续拉」：
     ① 载入后 fillIfNeeded：内容不足一屏时立即继续拉（此前只触发一次就卡住）；
     ② 观察器：盯着列表末尾提前触发；
     ③ 滚动事件：始终挂上，兼容无观察器的旧内核。 */
  const scroller = document.getElementById('view');
  function onScroll() {
    if (!list.isConnected) { scroller.removeEventListener('scroll', onScroll); return; }
    if (done || loading) { return; }
    if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 800) { load(false); }
  }
  if (typeof IntersectionObserver === 'function' && moreBox) {
    const io = new IntersectionObserver(() => {
      if (!list.isConnected) { io.disconnect(); return; }
      if (done || loading) { return; }
      load(false);
    }, { rootMargin: '900px 0px' });
    io.observe(moreBox);
  }
  scroller.addEventListener('scroll', onScroll, { passive: true });

  /* 从作品详情返回时自动定位：滚到那件作品并短暂高亮；若它还没被加载出来，
     按需继续取下一页直到找到（最多 12 页），省掉手动翻找。 */
  let focusTries = 0;
  container.__onResume = function () { locateFocus(); };

  function locateFocus() {
    if (!pendingFocus) { return; }
    if (Date.now() - pendingFocusAt > 600000) { pendingFocus = 0; return; }
    const row = list.querySelector('.rank-item[data-cid="' + pendingFocus + '"]');
    if (row) { focusRow(row); return; }
    if (done || loading || focusTries > 12) { pendingFocus = 0; return; }
    focusTries++;
    load(false).then(function () { if (list.isConnected) { locateFocus(); } });
  }
  function focusRow(row) {
    pendingFocus = 0; focusTries = 0;
    try { row.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    catch (e) { row.scrollIntoView(); }
    row.classList.remove('rank-flash');
    void row.offsetWidth;                        // 重置动画：连点多次也能再次高亮
    row.classList.add('rank-flash');
    setTimeout(function () { row.classList.remove('rank-flash'); }, 1800);
  }

  await load(true);
}

function rankRow(w, rank) {
  const el = document.createElement('button');
  el.className = 'rank-item';
  el.type = 'button';
  el.dataset.cid = w.id;                           // 返回定位靠它反查
  const medal = rank <= 3 ? `m${rank}` : '';
  el.innerHTML = `
    <span class="medal ${medal}">${rank}</span>
    ${w.cover
      ? `<span class="thumb"><img src="${esc(w.cover)}" alt="" ${rank <= 4 ? 'loading="eager" fetchpriority="high"' : 'loading="lazy" fetchpriority="low"'} decoding="async" referrerpolicy="no-referrer" draggable="false"></span>`
      : '<span class="thumb ph" aria-hidden="true"></span>'}
    <span class="rank-main">
      <span class="rank-title">${esc(w.title)}</span>
      <span class="rank-meta">
        <span class="chip">${esc(w.category_name)}</span>
        <span>${esc(w.author)}${userHonours(w.author)}</span>
        <span>口碑 ${w.heat}</span>
      </span>
    </span>
    <span class="rank-score">
      <span class="rating r-${esc(w.rating)}">${esc(w.rating)}</span>
      <span class="total">${w.total}</span>
    </span>`;
  el.addEventListener('click', () => {
    pendingFocus = w.id;                           // 返回榜单时自动定位到这一条
    pendingFocusAt = Date.now();
    setHeroSrc(el.querySelector('.thumb'));        // 共享元素：卡片封面
    navigate('#/detail/' + w.id);
  });
  return el;
}

/* ============================================================
 * 搜索页顶部的 AI 总结卡片
 * ------------------------------------------------------------
 * 单轮生成（模型只看一次站内搜索结果，无工具、无追问），
 * 服务端会缓存同样的关键词，命中缓存秒回且不消耗任何额度。
 * 生成失败 / 站点当日额度用尽 / 无命中条目 → 直接撤掉卡片，
 * 不留空壳、不弹错误，搜索本身不受影响。
 * ============================================================ */
async function loadSearchAi(container, q) {
  const card = container.querySelector('#aiSum');
  const body = container.querySelector('#aiSumBody');
  const toggle = container.querySelector('#aiSumToggle');
  if (!card || !body || !toggle) { return; }

  let d;
  try {
    d = await api('ai', 'search_ai', { q: q }, { silent: true, timeout: 40000 });
  } catch (e) { card.remove(); return; }

  const answer = String((d && d.answer) || '').trim();
  if (answer === '') { card.remove(); return; }

  body.innerHTML = mdToHtml(answer);
  card.hidden = false;

  /* 折叠判定按纯文本字数，与字体加载、屏幕宽度无关，结果稳定 */
  const plain = body.textContent.replace(/\s+/g, '');
  if (plain.length <= AI_SUM_FOLD) { return; }

  card.classList.add('collapsed');
  toggle.hidden = false;
  toggle.textContent = t('展开全部');
  toggle.addEventListener('click', () => {
    const folded = card.classList.toggle('collapsed');
    toggle.textContent = folded ? '展开全部' : t('收起');
    if (!folded) { card.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
  });
}

/* ========== pages/detail.js ========== */
/**
 * 作品详情页：雷达图 + 六维明细 + 介绍 + 评论区
 */





/** 具备发言资格：普通用户 / 管理员 / 副管理员 */
const canPost = () => state.role === 'user' || isAdminish();
/** 可删除任意评论 */
const canModerate = () => isAdminish();

const DIMS = [
  { k: 'experience', name: t('可玩性') },
  { k: 'creativity', name: t('创意') },
  { k: 'depth', name: t('深度') },
  { k: 'cost', name: t('体量') },
  { k: 'attitude', name: t('用心') },
  { k: 'heat', name: t('口碑') },
];

async function renderDetail(container, ctx) {
  const id = parseInt((ctx.params && ctx.params.id) || '0', 10) || parseInt((ctx.sub || '0'), 10);
  if (!id) { container.innerHTML = '<div class="empty"><p>作品不存在</p></div>'; return; }

  container.innerHTML = '<div class="skeleton" style="height:220px"></div>';
  let d;
  try { d = await api('works', 'detail', { id: id }); }
  catch (e) { container.innerHTML = `<div class="empty"><p>${esc(e.message)}</p></div>`; return; }

  const sd = d.score_detail || {};
  container.innerHTML = `
    <div class="detail-head">
      <button class="back-btn" id="backBtn">
        <span class="ic-slot" data-ic="action.back"><svg viewBox="0 0 24 24" class="ic" style="width:18px;height:18px;fill:currentColor"><path d="M15 5l-7 7 7 7 1.4-1.4L10.8 12l5.6-5.6z"/></svg></span>
        返回榜单
      </button>
    </div>

    <div class="card">
      <div class="radar-wrap" id="radarWrap"></div>
      <div style="text-align:center;margin-top:6px">
        <div class="score-total" style="font-size:30px;font-weight:800;color:var(--accent)">${IC('action.star', 'ico-lg')}<span>${d.total}</span></div>
        <span class="rating r-${esc(d.rating)}">${esc(d.rating)}</span>
      </div>
      <div style="margin-top:12px">
        <div style="font-weight:700;font-size:17px">${esc(d.title)}</div>
        <div class="rank-meta" style="margin-top:5px">
          <span class="chip">${esc(d.category_name)}</span>
          <span>${esc(d.author)}${userHonours(d.author)}</span>
        </div>
      </div>
    </div>

    ${((d.images && d.images.length) || d.cover) ? `
    <div class="card">
      <div class="card-title">
        <span class="ic-slot" data-ic="field.image"><svg viewBox="0 0 24 24" class="ic"><path d="M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm1 12h14l-4.5-6-3.5 4.5-2.5-2.5L5 17zm3.5-7a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2z"/></svg></span>
        作品预览
      </div>
      <div class="shot-grid">
        ${(d.images && d.images.length ? d.images : [d.cover]).map((u, i) => `<button class="shot" data-i="${i}"><img src="${esc(u)}" alt="${t('预览图')} ${i + 1}" ${i === 0 ? 'loading="eager" fetchpriority="high"' : 'loading="lazy" fetchpriority="low"'} decoding="async" referrerpolicy="no-referrer" draggable="false"></button>`).join('')}
      </div>
      <div class="tiny" style="margin-top:8px">点击图片可查看大图</div>
    </div>` : ''}

    <div class="card">
      <div class="card-title">
        <span class="ic-slot" data-ic="doc.features"><svg viewBox="0 0 24 24" class="ic"><path d="M7 6h10a5 5 0 0 1 5 5v3a4 4 0 0 1-4 4h-1a3 3 0 0 1-2.4-1.2l-.6-.8a2 2 0 0 0-3.2 0l-.6.8A3 3 0 0 1 7.4 18H7a4 4 0 0 1-4-4v-3a5 5 0 0 1 5-5z"/></svg></span>
        作品详情与介绍
      </div>
      <p class="muted" style="white-space:pre-wrap">${esc(d.intro || t('暂无介绍'))}</p>
      ${d.link ? `<button class="btn-link" id="openLink" data-href="${esc(d.link)}">
        <span class="ic-slot" data-ic="action.external"><svg viewBox="0 0 24 24" class="ic" style="width:15px;height:15px;fill:currentColor"><path d="M10.6 13.4a1 1 0 0 1 0-1.4l4.2-4.2a3 3 0 1 1 4.2 4.2l-1.8 1.8-1.4-1.4 1.8-1.8a1 1 0 0 0-1.4-1.4l-4.2 4.2a1 1 0 0 1-1.4 0zm2.8-2.8a1 1 0 0 1 0 1.4l-4.2 4.2a1 1 0 0 0 1.4 1.4l1.8-1.8 1.4 1.4-1.8 1.8a3 3 0 0 1-4.2-4.2l4.2-4.2a1 1 0 0 1 1.4 0z"/></svg></span>
        ${d.html_url ? '打开作品（CDN 直链）' : t('查看作品分享链接')}
      </button>
      <div class="link-actions">
        <button class="btn-ghost btn-sm" id="copyLink">${IC('action.copy', 'ico-sm')}<span>复制链接</span></button>
        <button class="btn-ghost btn-sm" id="shareLink">${IC('action.share', 'ico-sm')}<span>分享</span></button>
      </div>
      <div class="tiny" style="margin-top:6px;word-break:break-all">${esc(d.link)}</div>` : ''}
      <div class="tiny" style="margin-top:8px">作品 ID：${esc(d.source_id || '')} · 收录于 ${esc(d.added_at || '')}</div>
    </div>

    <div class="card">
      <div class="card-title">${esc(d.category_name)} 六维评分明细</div>
      <div class="dim-grid">
        ${DIMS.map(x => `<div class="dim"><div class="k">${x.name}</div><div class="v">${Number(sd[x.k] || 0)}</div><div class="g">${gradeOf(Number(sd[x.k] || 0))}</div></div>`).join('')}
      </div>
      <div class="tiny" style="margin-top:10px">历史峰值总分 ${d.peak_score} · 更新于 ${esc(d.updated_at)}</div>
      <div style="display:flex;gap:8px;margin-top:12px;align-items:center">
        <button class="btn ${d.voted ? 'btn-ghost' : ''}" id="voteBtn">${IC('action.vote', 'ico-sm')}<span>${d.voted ? '已点赞' : t('点赞作品')}</span></button>
        <span class="tiny" id="voteCount">${d.votes == null ? '' : (t('共 ') + Number(d.votes) + t(' 票'))}</span>
        <span class="tiny">点赞计入「投票榜」，每人每作品限一次</span>
      </div>
    </div>

    <div class="card">
      <div class="card-title">${IC('action.comment')}评论区（<span id="cmtTotal">${d.comment_total}</span>）</div>
      <div class="comment-tip">
        <span class="ic-slot" data-ic="doc.community"><svg viewBox="0 0 24 24" class="ic"><path d="M12 2l8 4v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10V6l8-4z"/></svg></span>
        文明发言，共建良好社区
      </div>
      <div id="cmtForm"></div>
      <div id="cmtList"></div>
    </div>
  `;

  /* 共享元素：详情页首图与榜单卡片封面同名 → 进入时长出、返回时缩回原处 */
  setHeroDst(container.querySelector('.shot'));

  container.querySelector('#backBtn').addEventListener('click', () => history.length > 1 ? history.back() : navigate('#/rank'));
  const link = container.querySelector('#openLink');
  if (link) link.addEventListener('click', () => window.open(link.dataset.href || d.link, '_blank', 'noopener'));

  /* 复制 / 分享：都只针对作品链接本身，不改任何后端行为 */
  const copyBtn = container.querySelector('#copyLink');
  if (copyBtn) copyBtn.addEventListener('click', async () => {
    const url = String(d.link || '').trim();
    if (!url) { return; }
    try { await navigator.clipboard.writeText(url); toast('链接已复制'); }
    catch (e) { toast('复制失败，请长按选择链接', 'err'); }
  });
  const shareBtn = container.querySelector('#shareLink');
  if (shareBtn) shareBtn.addEventListener('click', async () => {
    const url = String(d.link || '').trim();
    if (!url) { return; }
    if (navigator.share) {
      try { await navigator.share({ title: String(d.title || ''), url: url }); } catch (e) {}
      return;
    }
    try { await navigator.clipboard.writeText(url); toast('链接已复制'); }
    catch (e) { toast('复制失败，请长按选择链接', 'err'); }
  });

  // 预览图灯箱（自绘，非原生 dialog）
  const shots = container.querySelectorAll('.shot');
  if (shots.length) {
    const gallery = (d.images && d.images.length) ? d.images : [d.cover];
    shots.forEach(b => b.addEventListener('click', () => openLightbox(gallery, Number(b.dataset.i))));
  }

  // 雷达图
  container.querySelector('#radarWrap').innerHTML = radarSvg(DIMS.map(x => Number(sd[x.k] || 0)));

  // 点赞
  const voteBtn = container.querySelector('#voteBtn');
  const voteNum = container.querySelector('#voteCount');

  /* 票数跟着结果即时更新：投票与取消都会返回最新总数 */
  function paintVote(r) {
    voteBtn.innerHTML = IC('action.vote', 'ico-sm') + '<span>' + (r.voted ? '已点赞' : t('点赞作品')) + '</span>';
    voteBtn.classList.toggle('btn-ghost', r.voted);
    if (voteNum) { voteNum.textContent = t('共 ') + Number(r.count || 0) + t(' 票'); }
  }

  voteBtn.addEventListener('click', async () => {
    if (!canPost()) { toast('登录后才能点赞', 'err'); return; }
    const isUndo = voteBtn.classList.contains('btn-ghost');   // 已点赞时是取消，取消不需要验证
    const payload = { id: id };
    if (!isUndo) {
      const cap = await captchaFields(t('验证通过后自动提交点赞'));
      if (cap === null) { return; }                           // 用户取消：不投票
      Object.assign(payload, cap);
    }
    try {
      const r = await api('works', 'vote', payload);
      paintVote(r);
      toast(r.voted ? '已点赞' : t('已取消'));
    } catch (e) { toast(e.message, 'err'); }
  });

  renderSeries(container, d);
  renderComments(container, id);
}

/** 作品档案：更新日志（访客前 5）+ 分支（前 5）+ 社区数据时间 */
function renderSeries(container, d) {
  const s = d && d.series;
  if (!s) { return; }
  const rel = s.releases || [];
  const forks = s.forks_list || [];
  const box = document.createElement('div');
  box.className = 'card';
  box.innerHTML = `
    <div class="card-title">作品档案</div>
    <p class="tiny muted">${s.parent ? '二创自《' + esc(s.parent.title) + '》（' + esc(s.parent.author) + '） · ' : ''}${Number(s.forks || 0)} 个分支</p>
    <div class="series-stat">
      <span>点赞 ${Number(s.likes || 0)}</span>
      <span>收藏 ${Number(s.collects || 0)}</span>
      <span class="tiny muted">数据时间 ${esc(s.stat_at || '—')}</span>
    </div>
    <div class="card-title" style="margin-top:16px">更新日志</div>
    ${rel.length ? rel.map(r => `<div class="rel-row">
        <span class="rel-v">${esc(r.version || (r.kind === 'fork' ? '分支' : r.kind === 'move' ? '搬运' : '版本'))}</span>
        <b>${esc(r.title)}</b>
        <span class="tiny muted">${esc(r.time)} · ${esc(r.community_id)}</span>
      </div>`).join('') : '<p class="tiny muted">暂无记录。</p>'}
    ${s.release_cut ? '<p class="tiny muted">仅显示最近 5 条。</p>' : ''}
    <div class="card-title" style="margin-top:16px">分支（按评分）</div>
    ${forks.length ? forks.map(f => `<a class="rel-row" href="#/detail/${Number(f.work_id || 0)}">
        <b>${esc(f.title)}</b>
        <span class="tiny muted">${esc(f.author)} · ${Number(f.score || 0)} 分</span>
      </a>`).join('') : '<p class="tiny muted">还没有分支。</p>'}
  `;
  const cmt = container.querySelector('#cmtList');
  const card = cmt ? cmt.closest('.card') : null;
  if (card && card.parentNode) { card.parentNode.insertBefore(box, card); }
  else { container.appendChild(box); }
}

function gradeOf(v) {
  if (v >= 190) return t('超神品');
  if (v >= 160) return t('优秀');
  if (v >= 120) return t('良好');
  if (v >= 80) return t('及格');
  return t('待提升');
}

/* ============================================================
 * 雷达图（纯 SVG 自绘）
 * ============================================================ */
function radarSvg(values) {
  const size = 260, cx = size / 2, cy = size / 2, R = 96;
  const n = 6;
  const angle = i => (-Math.PI / 2) + i * (2 * Math.PI / n);
  const pt = (i, r) => [cx + Math.cos(angle(i)) * r, cy + Math.sin(angle(i)) * r];

  let grid = '';
  [0.25, 0.5, 0.75, 1].forEach(f => {
    const pts = [];
    for (let i = 0; i < n; i++) { const p = pt(i, R * f); pts.push(p[0].toFixed(1) + ',' + p[1].toFixed(1)); }
    grid += `<polygon points="${pts.join(' ')}" fill="none" stroke="currentColor" stroke-opacity="${f === 1 ? 0.35 : 0.14}" stroke-width="1"/>`;
  });
  let spokes = '';
  for (let i = 0; i < n; i++) {
    const p = pt(i, R);
    spokes += `<line x1="${cx}" y1="${cy}" x2="${p[0].toFixed(1)}" y2="${p[1].toFixed(1)}" stroke="currentColor" stroke-opacity="0.16"/>`;
  }

  const dataPts = values.map((v, i) => {
    const r = R * Math.max(0, Math.min(1, v / 200));
    const p = pt(i, r);
    return p[0].toFixed(1) + ',' + p[1].toFixed(1);
  });

  let dots = '';
  values.forEach((v, i) => {
    const r = R * Math.max(0, Math.min(1, v / 200));
    const p = pt(i, r);
    dots += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.2" fill="#f59e0b"/>`;
  });

  return `<svg viewBox="0 0 ${size} ${size}" style="width:min(260px,72vw);height:auto;color:var(--accent)">
    <g>${grid}${spokes}</g>
    <polygon points="${dataPts.join(' ')}" fill="color-mix(in srgb, var(--accent) 22%, transparent)" stroke="#f59e0b" stroke-width="2"/>
    ${dots}
  </svg>`;
}

/* ============================================================
 * 图片灯箱（自绘）
 * ============================================================ */
function openLightbox(images, index) {
  let cur = index || 0;
  const box = document.createElement('div');
  box.className = 'lightbox';
  box.innerHTML = `
    <button class="lb-close" aria-label="${t('关闭')}">
      <span class="ic-slot" data-ic="action.close"><svg viewBox="0 0 24 24" class="ic"><path d="M6.4 5l5.6 5.6L17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4 6.4 19 5 17.6 10.6 12 5 6.4 6.4 5z"/></svg></span>
    </button>
    <img class="lb-img" src="" alt="" draggable="false">
    <div class="lb-bar">
      <button class="lb-prev" aria-label="${t('上一张')}">上一张</button>
      <span class="lb-idx"></span>
      <button class="lb-next" aria-label="${t('下一张')}">下一张</button>
    </div>`;
  document.body.appendChild(box);

  const img = box.querySelector('.lb-img');
  const idx = box.querySelector('.lb-idx');
  function paint() {
    img.src = images[cur];
    idx.textContent = (cur + 1) + ' / ' + images.length;
    const multi = images.length > 1;
    box.querySelector('.lb-prev').style.visibility = multi ? 'visible' : 'hidden';
    box.querySelector('.lb-next').style.visibility = multi ? 'visible' : 'hidden';
  }
  paint();

  const close = () => { box.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = e => {
    if (e.key === 'Escape') { close(); }
    if (e.key === 'ArrowLeft' && cur > 0) { cur--; paint(); }
    if (e.key === 'ArrowRight' && cur < images.length - 1) { cur++; paint(); }
  };
  box.querySelector('.lb-close').addEventListener('click', close);
  box.querySelector('.lb-prev').addEventListener('click', () => { if (cur > 0) { cur--; paint(); } });
  box.querySelector('.lb-next').addEventListener('click', () => { if (cur < images.length - 1) { cur++; paint(); } });
  box.addEventListener('click', e => { if (e.target === box) { close(); } });
  document.addEventListener('keydown', onKey);
}

/* ============================================================
 * 评论区
 * ============================================================ */
/** 评论列表的当前上下文（每次渲染刷新，供事件委托读取，避免闭包过期） */
let __cmtCtx = { workId: 0, ttype: 'work', refresh: null };

/**
 * 评论列表事件委托：整个列表只挂一个监听器。
 * 点赞、回复、删除、屏蔽、取消标注、折叠展开都由它分派 —— 评论再多也不会成倍增加监听器。
 */
async function onCommentClick(ev) {
  const listBox = ev.currentTarget;
  const node = ev.target.closest('.comment');
  if (!node || !listBox.contains(node)) { return; }

  /* 折叠展开：纯前端，不发请求 */
  const rev = ev.target.closest('[data-reveal]');
  if (rev) {
    const body = node.querySelector('.blocked-body');
    if (body) {
      body.hidden = !body.hidden;
      rev.textContent = body.hidden ? (rev.dataset.note || t('点击查看')) : t('收起');
    }
    return;
  }

  const btn = ev.target.closest('[data-act]');
  if (!btn) { return; }
  ev.stopPropagation();

  const cid = Number(node.dataset.cid || 0);
  const ctx = __cmtCtx;

  if (btn.dataset.act === 'like') {
    if (!canPost()) { toast('登录后才能点赞', 'err'); return; }
    try { const r = await api('comments', 'vote', { id: cid }); btn.textContent = t('赞 ') + r.count; } catch (e) { toast(e.message, 'err'); }
  } else if (btn.dataset.act === 'unflag') {
    try {
      await api('comments', 'flag', { id: cid, on: 0 });
      const f = node.querySelector('.msg-flag'); if (f) { f.remove(); }
      toast('已取消标注');
    } catch (e) { toast(e.message, 'err'); }
  } else if (btn.dataset.act === 'del') {
    if (await dialog(t('删除评论'), t('确认删除这条评论吗？删除后会移入回收站，页面不再显示。'), t('删除'), { danger: true })) {
      try { await api('comments', 'delete', { id: cid }); toast('已移入回收站'); ctx.refresh(true); } catch (e) { toast(e.message, 'err'); }
    }
  } else if (btn.dataset.act === 'block') {
    try {
      const r = await api('comments', 'block', { id: cid, on: btn.dataset.on === '1' ? 0 : 1 });
      toast(r.blocked ? '已屏蔽（折叠显示）' : t('已取消屏蔽'));
      ctx.refresh(true);
    } catch (e) { toast(e.message, 'err'); }
  } else if (btn.dataset.act === 'reply') {
    const text = await promptReply(btn.dataset.user || '');
    if (text) {
      const post = async () => {
        try {
          await api('comments', 'create', { work_id: ctx.workId, target_type: ctx.ttype, content: text, parent_id: cid }, { timeout: 30000 });
          toast('已回复');
          ctx.refresh(true);
        } catch (e) {
          if (e && e.code === 422) { commentReject(node, e.message || t('内容未通过审核'), text, post); }
          else { toast(e.message, 'err'); }
        }
      };
      await post();
    }
  }
}

/* 评论区骨架：调用方给一个容器就能用。缺 #cmtForm / #cmtList 时在这里补齐——
   否则空壳容器会让 form 为 null，renderComments 一写 innerHTML 就整页失败。 */
function cmtSlot(container, id) {
  let el = container.querySelector('#' + id);
  if (!el) {
    el = document.createElement('div');
    el.id = id;
    if (id === 'cmtList') { el.style.marginTop = '12px'; }
    container.appendChild(el);
  }
  return el;
}

async function renderComments(container, workId, targetType) {
  if (!container) { return; }
  /* 目标类型三选一，与后端 comment_target_type() 的白名单一致。
     切勿把 discipline_list 降级成 work：列表区固定在 work_id=0，降级后必被后端判为参数错误。 */
  const ttype = ['discipline', 'discipline_list', 'incident'].indexOf(targetType) >= 0 ? targetType : 'work';
  const form = cmtSlot(container, 'cmtForm');
  const listBox = cmtSlot(container, 'cmtList');

  /* 事件委托只挂一次（列表重建时元素本身不变） */
  if (!listBox.dataset.delBound) {
    listBox.dataset.delBound = '1';
    listBox.addEventListener('click', onCommentClick);
  }
  __cmtCtx = { workId: workId, ttype: ttype, refresh: refresh };

  /* ---------- 发表区 ---------- */
  if (canPost()) {
    form.innerHTML = `
      <div class="field">
        <textarea class="input" id="cmtText" maxlength="300" placeholder="${t('写下你的看法…')}"></textarea>
        <div class="tiny" style="text-align:right"><span id="cmtCount">0</span>/300</div>
      </div>
      <button class="btn btn-sm" id="cmtSend">${IC('action.send', 'ico-sm')}<span>发表评论</span></button>`;
    const ta = form.querySelector('#cmtText');
    ta.addEventListener('input', () => { form.querySelector('#cmtCount').textContent = ta.value.length; });
    form.querySelector('#cmtSend').addEventListener('click', async () => {
      const btn = form.querySelector('#cmtSend');
      const v = ta.value.trim();
      if (!v) { toast('请输入内容', 'err'); return; }
      btnLoading(btn, true);
      try {
        await api('comments', 'create', { work_id: workId, target_type: ttype, content: v }, { timeout: 30000 });
        ta.value = ''; form.querySelector('#cmtCount').textContent = '0';
        await refresh(true);
        toast('已发表');
      } catch (e) {
        if (e && e.code === 422) {
          commentReject(form.parentNode, e.message || t('内容未通过审核'), v,
            () => form.querySelector('#cmtSend').click());
        } else { toast(e.message, 'err'); }
      }
      finally { btnLoading(btn, false); }
    });
  } else {
    form.innerHTML = '<p class="tiny">登录后可发表评论 · <span class="link" id="goLogin">去登录</span></p>';
    form.querySelector('#goLogin').addEventListener('click', () => navigate('#/login'));
  }

  /* ---------- 列表状态 ---------- */
  const PAGE = UI_PAGE.comments;        // 首屏展示的根评论数（见 config.js）
  const FOLD = UI_PAGE.repliesFold;     // 楼中楼默认展开条数
  const st = { roots: [], total: -1, shown: PAGE };
  const unfolded = {};   // 根评论 id → 是否展开（自动刷新后保持）

  function paint() {
    const roots = st.roots;
    listBox.innerHTML = '';
    if (!roots.length) {
      listBox.innerHTML = '<div class="empty" style="padding:20px">' + IC('state.empty') + '<p>还没有评论，来抢沙发</p></div>';
      return;
    }
    roots.slice(0, st.shown).forEach(c => {
      listBox.appendChild(commentNode(c, workId, refresh, ttype));
      const reps = c.replies || [];
      if (!reps.length) { return; }
      const wrap = document.createElement('div');
      wrap.className = 'replies';
      let open = !!unfolded[c.id];
      const draw = () => {
        wrap.innerHTML = '';
        (open ? reps : reps.slice(0, FOLD)).forEach(r =>
          wrap.appendChild(commentNode(Object.assign({}, r, { _sub: 1 }), workId, refresh, ttype)));
        if (reps.length > FOLD) {
          const foldBtn = document.createElement('button');
          foldBtn.className = 'fold-toggle';
          foldBtn.innerHTML = IC('action.expand', 'ico-xs') + '<span>' + (open ? t('收起回复') : t('展开全部 ') + reps.length + t(' 条回复')) + '</span>';
          foldBtn.addEventListener('click', () => { open = !open; unfolded[c.id] = open; draw(); });
          wrap.appendChild(foldBtn);
        }
      };
      draw();
      listBox.appendChild(wrap);
    });
    if (st.shown < roots.length) {
      const more = document.createElement('button');
      more.className = 'btn-ghost btn-sm';
      more.style.cssText = 'width:100%;margin-top:8px';
      more.innerHTML = IC('action.more', 'ico-sm') + '<span>' + t('查看更多评论（还有 ') + (roots.length - st.shown) + t(' 条）') + '</span>';
      more.addEventListener('click', () => { st.shown = roots.length; paint(); });
      listBox.appendChild(more);
    }
  }

  async function refresh(showSkeleton) {
    if (showSkeleton) { listBox.innerHTML = '<div class="skeleton" style="height:44px"></div>'; }
    try {
      const d = await api('comments', 'list', { work_id: workId, target_type: ttype }, showSkeleton ? {} : { silent: true });
      st.roots = d.comments || [];
      st.total = Number(d.total || 0);
      if (st.shown < PAGE) { st.shown = PAGE; }
      paint();
      const tot = container.querySelector('#cmtTotal');
      if (tot) { tot.textContent = st.total; }
    } catch (e) {
      if (showSkeleton) {
        listBox.innerHTML = `<div class="empty">${IC('state.error')}<p>${esc(e.message)}</p><button class="btn-ghost btn-sm" id="cmtRetry">${IC('action.retry', 'ico-sm')}<span>重试</span></button></div>`;
        const rb = listBox.querySelector('#cmtRetry');
        if (rb) { rb.addEventListener('click', () => refresh(true)); }
      }
    }
  }

  /* ---------- 自动轮询：仅在"有新评论"时重绘，且不打断正在输入 ----------
     免费主机按「入口进程」计额度：每个请求占一个进程，后台定时刷新是最容易踩线的地方
     （访客不多也会把额度打满）。所以这里不按固定间隔打请求，而是按需要打：
     · 页面不可见 → 直接不打；切回来立刻补一次，并把间隔重置回最短档
     · 连续两轮没有新评论 → 间隔翻倍（45s → 90s → 180s）
     · 一旦有新评论 → 立刻回到 45s
     · 三分钟没有任何操作 → 视为挂着没人看，退到最慢档 */
  let pollMs = 45000;
  let pollTimer = 0;
  let lastAct = Date.now();
  const bumpAct = () => { lastAct = Date.now(); };
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(function (ev) {
    document.addEventListener(ev, bumpAct, { passive: true });
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { return; }
    lastAct = Date.now();
    pollMs = 45000;
    schedulePoll(0);
  });

  function schedulePoll(delay) {
    clearTimeout(pollTimer);
    pollTimer = window.__addPageTimer(setTimeout(pollOnce, typeof delay === 'number' ? delay : pollMs));
  }

  function pollOnce() {
    if (!listBox.isConnected) { return; }
    if (document.hidden) { schedulePoll(); return; }
    const ae = document.activeElement;
    if (ae && (ae.id === 'cmtText' || ae.id === 'rpText')) { schedulePoll(); return; }
    const scrim = document.getElementById('dialogScrim');
    if (scrim && !scrim.hidden) { schedulePoll(); return; }
    if (Date.now() - lastAct > 180000) { pollMs = 180000; }
    api('comments', 'list', { work_id: workId, target_type: ttype }, { silent: true, tries: 1 })
      .then(d => {
        if (Number(d.total || 0) === st.total) {          // 无新评论 → 不重绘，放慢节奏
          pollMs = Math.min(180000, pollMs * 2);
          return;
        }
        st.roots = d.comments || [];
        st.total = Number(d.total || 0);
        paint();
        const tot = container.querySelector('#cmtTotal');
        if (tot) { tot.textContent = st.total; }
        pollMs = 45000;
      })
      .catch(() => { pollMs = Math.min(180000, pollMs * 2); })
      .then(() => { schedulePoll(); });
  }

  schedulePoll();

  await refresh(true);
}

/**
 * 评论被审核拦下时的提示条（与对话区同一套机制）。
 * 带「AI 重审」按钮：点它让模型单独复核一次，返回 true / middle / false；
 * false 维持拦截，true 与 middle 都会自动重发（middle 会在评论旁标注「可能有恶意」）。
 */
function commentReject(host, text, content, onPass) {
  if (!host) { return; }
  const old = host.querySelector('.reject-note');
  if (old) { old.remove(); }
  const bar = document.createElement('div');
  bar.className = 'reject-note';
  bar.innerHTML = '<span class="rn-text">' + esc(text) + '</span>'
    + '<button class="btn btn-sm" data-review="1">' + IC('action.retry', 'ico-sm') + '<span>AI 重审</span></button>';
  host.insertBefore(bar, host.firstChild);

  const btn = bar.querySelector('[data-review]');
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    btn.textContent = t('重审中…');
    try {
      const r = await api('recheck', 'run', { content: content }, { timeout: 30000 });
      const v = (r && r.verdict) || 'false';
      if (v === 'false') {
        bar.querySelector('.rn-text').textContent = t('AI 复核后仍判为违规，未发表');
        btn.remove();
        return;
      }
      bar.remove();
      if (v === 'middle') { toast('AI 复核通过，将标注「可能有恶意」后发表'); }
      onPass();
    } catch (err) {
      btn.disabled = false;
      btn.textContent = t('AI 重审');
      bar.querySelector('.rn-text').textContent = (err && err.message) ? err.message : t('重审失败，请稍后再试');
    }
  });
}

function commentNode(c, workId, reload, ttype) {
  const box = document.createElement('div');
  box.className = 'comment' + (c._sub ? ' sub' : '');
  box.dataset.cid = c.id;
  /* 折叠的两种来源：管理员屏蔽（c.blocked）与你自己的屏蔽词（isBlocked）。
     已删除的评论服务端不会再下发，因此这里完全没有「已删除」分支。 */
  const folded = !!c.blocked || isBlocked(c.content);
  const noteText = c.blocked ? '该评论已被折叠，点击查看' : t('已按你的屏蔽规则收起，点击查看');
  box.innerHTML = `
    <span class="av" data-ic="user.avatar"><img src="${esc(c.avatar)}" alt="" draggable="false"></span>
    <span class="body">
      <span class="head">
        ${userName(c.username, c.role, c.reports)}
        <span class="tiny">${esc(c.time)}</span>
      </span>
      <span class="text">${c.reply_to ? `<span class="reply-to">@${esc(c.reply_to)}</span> ` : ''}${folded
        ? `<span class="blocked-note" data-reveal data-note="${esc(noteText)}">${noteText}</span><span class="blocked-body" hidden>${esc(c.content)}</span>`
        : esc(c.content)}</span>
      ${c.flag === 'middle' ? '<span class="msg-flag" title="' + t('系统认为这条内容可能有恶意，但仍予放行') + '">' + IC('state.warn', 'ico-xs') + '可能有恶意'
        + (canModerate() ? ' · <button class="link" data-act="unflag" style="border:0;background:0;font-size:12px;color:inherit;text-decoration:underline">' + IC('action.close', 'ico-xs') + '<span>取消标注</span></button>' : '')
        + '</span>' : ''}
      <span class="ops">
        <button data-act="like">${IC('action.vote', 'ico-xs')}<span>赞 ${c.likes || 0}</span></button>
        ${canPost() ? `<button data-act="reply" data-user="${esc(c.username)}">${IC('action.reply', 'ico-xs')}<span>回复</span></button>` : ''}
        ${(c.mine || canModerate()) ? '<button data-act="del">' + IC('action.delete', 'ico-xs') + '<span>删除</span></button>' : ''}
        ${canModerate() ? `<button data-act="block" data-on="${c.blocked ? 1 : 0}">${IC('action.report', 'ico-xs')}<span>${c.blocked ? '取消屏蔽' : t('屏蔽')}</span></button>` : ''}
      </span>
    </span>`;

  return box;
}

function promptReply(toName) {
  return new Promise(resolve => {
    const scrim = document.getElementById('dialogScrim');
    const box = document.getElementById('dialog');
    box.innerHTML = `<h3>回复${toName ? ' ' + esc(toName) : ''}</h3>
      <div class="field"><textarea class="input" id="rpText" maxlength="300" placeholder="${t('写下回复…')}"></textarea></div>
      <div class="dialog-actions"><button class="btn-ghost" data-r="0">${IC('action.close', 'ico-sm')}<span>取消</span></button><button class="btn" data-r="1">${IC('action.send', 'ico-sm')}<span>发送</span></button></div>`;
    scrim.hidden = false;
    const ta = box.querySelector('#rpText'); ta.focus();
    const close = v => { scrim.hidden = true; box.innerHTML = ''; resolve(v); };
    box.querySelectorAll('[data-r]').forEach(b => b.addEventListener('click', () => close(b.dataset.r === '1' ? ta.value.trim() : null)));
    scrim.onclick = e => { if (e.target === scrim) close(null); };
  });
}

/* ========== pages/lobby.js ========== */
/**
 * 对话页：世界对话 / AI 对话
 * 文件名曾为 chat.js：主机拦截路径中含 chat 的请求，故改名（页面路由仍为 #/chat）。
 * 布局：固定头部 + 内部滚动消息区 + 固定输入区（不整页滚动）
 * 游客：仅可查看，输入区锁定（后端同样强制校验）
 *
 * 注意：本文件为合并构建的源文件，勿出现重复函数名（tools/jscheck.py 会校验）。
 */




let mode = 'world';        // world | ai
let EMOJI = null;          // { 名称: 图片路径 }
let PACKS = null;          // [ { id, name, items:[{code,file}] } ] 供分组面板使用

/** 加载本地表情索引（表情已本地化，无防盗链问题） */
async function loadPacks() {
  if (PACKS) { return PACKS; }
  try {
    const r = await fetch(ASSET_BASE + '/emoji/index.json', { cache: 'force-cache' });
    const d = await r.json();
    PACKS = (d.packs || []).filter(function (p) { return (p.items || []).length; });
    EMOJI = {};
    PACKS.forEach(function (p) {
      (p.items || []).forEach(function (it) { EMOJI[it.code] = ASSET_BASE + '/emoji/' + it.file; });
    });
  } catch (e) { PACKS = []; EMOJI = {}; }
  return PACKS;
}
async function loadEmoji() { await loadPacks(); return EMOJI; }

/**
 * 展开表情选择面板：顶部分组（常用 / 小黄脸 / tv 小电视），下方网格。
 * 表情已达三百余个，平铺一屏会失去可用性，因此按包切换；
 * 网格采用事件委托，切换分组不重复绑定。
 */
async function mountEmojiPicker(picker, input) {
  const packs = await loadPacks();
  picker.dataset.kind = 'emoji';
  if (!packs.length) {
    picker.innerHTML = '<div class="picker-head">未找到表情资源</div>';
    picker.hidden = false;
    return;
  }
  picker.innerHTML =
    '<div class="picker-head">表情（点击插入）</div>' +
    '<div class="pk-tabs">' + packs.map(function (p, i) {
      return '<button class="pk-tab' + (i === 0 ? ' on' : '') + '" data-pk="' + i + '">' +
        esc(p.name) + '<span class="pk-n">' + (p.items || []).length + '</span></button>';
    }).join('') + '</div>' +
    '<div class="picker-grid"></div>';
  picker.hidden = false;
  picker.scrollTop = 0;

  const grid = picker.querySelector('.picker-grid');
  const draw = function (i) {
    grid.innerHTML = (packs[i].items || []).map(function (it) {
      return '<button class="pk-emoji" data-name="' + esc(it.code) + '" title="' + esc(it.code) + '">' +
        '<img src="' + ASSET_BASE + '/emoji/' + esc(it.file) + '" alt="' + esc(it.code) + '" loading="lazy" draggable="false"></button>';
    }).join('');
    picker.scrollTop = 0;
  };
  draw(0);

  picker.querySelector('.pk-tabs').addEventListener('click', function (e) {
    const b = e.target.closest('[data-pk]'); if (!b) { return; }
    picker.querySelectorAll('[data-pk]').forEach(function (x) { x.classList.toggle('on', x === b); });
    draw(parseInt(b.dataset.pk, 10) || 0);
  });
  grid.addEventListener('click', function (e) {
    const b = e.target.closest('[data-name]'); if (!b) { return; }
    input.value += '[' + b.dataset.name + ']';
    input.dispatchEvent(new Event('input'));
    input.focus();
  });
}

/** 远程图片：默认直连原图（不消耗主机请求数）；直连失败由全局 error 捕获回退到本站代理 */
function imgSrc(u) {
  if (!u) { return ''; }
  if (/^api\/media\.php/i.test(u)) { return u; }
  if (/^https?:\/\//i.test(u)) { return u; }
  return '';
}

/**
 * 行内富化：站内表情 [名称] + 图片链接 → img。
 * 入参必须是「已转义」的 HTML 片段（Markdown 渲染器与纯文本渲染器共用此函数）。
 */
function richInline(html) {
  let h = html;
  if (EMOJI) {
    h = h.replace(/\[([^\[\]\s]{1,12})\]/g, function (m, name) {
      const f = EMOJI[name];
      return f ? ('<img class="emoji" src="' + esc(f) + '" alt="' + esc(name) + '" draggable="false">') : m;
    });
  }
  return h.replace(/(https?:\/\/[^\s<>"']+\.(?:png|jpe?g|gif|webp|avif)(?:\?[^\s<>"']*)?)/gi, function (u) {
    return '<img class="msg-img" src="' + esc(u) + '" alt="' + t('图片') + '" loading="lazy" decoding="async" referrerpolicy="no-referrer" draggable="false">';
  });
}

/** 世界对话消息：纯文本 + 表情 + 图片（刻意不渲染 Markdown，避免消息被格式刷屏） */
function renderRich(text, mentions) {
  /* @ 提及：只高亮后端确认「真实存在」的用户名；命中先换占位符，
     避免长名与短名互相嵌套（@张三 vs @张三丰）把结构刷坏。 */
  let h = esc(text);
  const names = (mentions || []).map(String).filter(Boolean).sort((a, b) => b.length - a.length);
  const spans = [];
  names.forEach(function (n) {
    const en = esc(n);
    const re = new RegExp('@' + en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
    h = h.replace(re, function () { spans.push(en); return '\u0000' + (spans.length - 1) + '\u0000'; });
  });
  h = h.replace(/\u0000(\d+)\u0000/g, function (m, i) {
    return '<span class="reply-to">@' + spans[Number(i)] + '</span>';
  });
  return richInline(h);
}

/** 清洗历史里可能残留的工具标签（旧版本数据），避免裸标签展示 */
/** AI 回复最终渲染：剥离工具标签 → Markdown → 表情 / 图片 */
function renderAiRich(text) {
  return mdToHtml(stripToolTags(text), richInline);
}

/** 流式绘制：以「原始文本」为唯一真源整段重绘（节流调用），额外提示追加在末尾 */
function paintAi(target, raw, tail) {
  const p = aiParts(target);
  p.text.classList.add('md-on');   // Markdown 已渲染，交给块级布局
  p.text.innerHTML = renderAiRich(raw) + (tail || '');
}

function stripToolTags(text) {
  let s = String(text == null ? '' : text);

  /* 裸工具调用（无标签）：模型可能直接输出「工具名 + 空行 + JSON」。
     与后端 works_tool_scan_bare 同规则，作为最后一道兜底，确保指令绝不露出。 */
  const NAMES = 'web_search|websearch|web_open|webopen|search|get|rank|comments|weather|time';
  const fence = '(?:`{3}[a-zA-Z0-9]*[ \\t]*\\r?\\n)?[ \\t]*';
  const gap = '[ \\t]*[:：]?[ \\t]*(?:\\r?\\n[ \\t]*){0,3}';
  const obj = '\\{[^{}]*(?:\\{[^{}]*\\}[^{}]*)*\\}';
  const tail = '[ \\t]*(?:\\r?\\n[ \\t]*`{3})?';
  const bareRe = new RegExp('(?:^|\\r?\\n)[ \\t]*' + fence + '(' + NAMES + ')' + gap + fence + '(' + obj + ')' + tail, 'gi');
  s = s.replace(bareRe, (m, name, body) => {
    try { const j = JSON.parse(body); if (j && j.action) { return '\n'; } } catch (e) {}
    return m;
  });
  /* 单独的裸工具名整行（如只输出 time） */
  s = s.replace(/(^|\r?\n)[ \t]*(web_search|websearch|web_open|webopen|search|get|rank|comments|weather|time)[ \t]*[:：]?[ \t]*(?=\r?\n|$)/gi, '$1');

  return s
    .replace(/<Works\s*[\-_ ]?\s*check\s*>[\s\S]*?(?:<\/Works\s*[\-_ ]?\s*check\s*>|$)/gi, '')
    .replace(/<\/?(?:web_search|websearch|web_open|webopen|search|get|rank|comments|weather|time)\b[^>]*\/?>/gi, '')
    .replace(/<Works\s*[\-_ ]?\s*check\s*>/gi, '')
    .trim();
}

async function renderLobby(container, ctx) {
  container.innerHTML = `
    <div class="seg seg-narrow" id="chatSeg">
      <button data-m="world" class="${mode === 'world' ? 'on' : ''}">世界对话</button>
      <button data-m="ai" class="${mode === 'ai' ? 'on' : ''}">AI 对话</button>
    </div>
    <div id="chatBody" class="chat-body"></div>
  `;
  container.querySelector('#chatSeg').addEventListener('click', e => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    mode = b.dataset.m;
    container.querySelectorAll('#chatSeg button').forEach(x => x.classList.toggle('on', x === b));
    mountBody(container);
  });
  mountBody(container);
}

function mountBody(container) {
  const body = container.querySelector('#chatBody');
  if (mode === 'world') mountWorld(body);
  else mountAi(body);
}

/** 判断消息区是否已接近底部（用户手动上翻时不打扰） */
function atBottom(el) {
  return el.scrollHeight - el.scrollTop - el.clientHeight < 80;
}
function toBottom(el) {
  el.scrollTop = el.scrollHeight;
}

/* ============================================================
 * 世界对话（重构版）
 * ------------------------------------------------------------
 * 与后端 api/lobby.php 的契约：
 *   list   { since_id?, limit? }            → { items:[…], degraded? }
 *   send   { type:'text'|'image', content?, media? } → 单条消息
 *   recall { id }                           → 空
 * 消息对象：{ id, uid, username, role, avatar, content,
 *            msg_type, media, recalled, mine, time }
 *
 * 增量推送由全局轮询触发：window.__chatAppend(items) / window.__setPollCursor(id)
 * 设计要点：
 *   - 以 id 去重，杜绝轮询与本地追加造成重复上屏
 *   - 只在「用户本就在底部」时自动贴底，不打扰上翻阅读
 *   - 失败一律就地给出重试入口，绝不静默
 * ============================================================ */
const W_ICON_SMILE = '<span class="ic-slot" data-ic="field.emoji"><svg viewBox="0 0 24 24" class="ic"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16zM8.5 9.5a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6zm7 0a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6zM7.6 14.2a1 1 0 0 1 1.4-.1 4.6 4.6 0 0 0 6 0 1 1 0 0 1 1.3 1.5 6.6 6.6 0 0 1-8.6 0 1 1 0 0 1-.1-1.4z"/></svg></span>';
const W_ICON_IMAGE = '<span class="ic-slot" data-ic="field.image"><svg viewBox="0 0 24 24" class="ic"><path d="M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm1 12h14l-4.5-6-3.5 4.5-2.5-2.5L5 17zm3.5-7a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2z"/></svg></span>';
const W_ICON_VIDEO = '<span class="ic-slot" data-ic="field.video"><svg viewBox="0 0 24 24" class="ic"><path d="M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm1 2v10h14V7H5zm3.4 1.2l6.2 3.8-6.2 3.8V8.2z"/></svg></span>';
const W_ICON_SEND = '<span class="ic-slot" data-ic="action.send"><svg viewBox="0 0 24 24" class="ic" style="width:18px;height:18px;fill:#fff"><path d="M3 20l18-8L3 4v6l12 2-12 2v6z"/></svg></span>';

/* ---------- 视频消息：卡片（点击才加载播放，省流量） ---------- */
const MV_PLAY_ICON = '<span class="ic-slot" data-ic="media.play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6L19 12z"/></svg></span>';
const MV_FULL_ICON = '<span class="ic-slot" data-ic="media.fullscreen"><svg viewBox="0 0 24 24" class="ic"><path d="M4 4h6v2H6v4H4V4zm10 0h6v6h-2V6h-4V4zM4 14h2v4h4v2H4v-6zm14 0h2v6h-6v-2h4v-4z"/></svg></span>';

function videoCardHtml(bv, v) {
  v = v || {};
  const cover = v.cover
    ? ('<img src="' + esc(v.cover) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" draggable="false">') : '';
  return '<div class="mv-card" data-play="1" data-bv="' + esc(bv) + '">'
    + '<div class="mv-cover">' + cover + '<span class="mv-play">' + MV_PLAY_ICON + '</span>'
    + (v.dur_f ? '<span class="mv-dur">' + esc(v.dur_f) + '</span>' : '') + '</div>'
    + '<div class="mv-meta"><div class="mv-title">' + esc(v.title || ('B站视频 ' + bv)) + '</div>'
    + '<div class="mv-sub">' + (v.author ? esc(v.author) + ' · ' : '') + 'B站视频 · 点击播放</div></div>'
    + '</div>';
}

/* 点击卡片 → 实时解析直链 → 内嵌播放；支持全屏。
   直链带防盗链且有时效，播放前才取一次，本站不代理视频流量。 */
async function playVideo(card, bv) {
  if (card.dataset.loading) { return; }
  card.dataset.loading = '1';
  card.classList.add('mv-loading');
  try {
    const d = await api('video', 'url', { bv: bv }, { timeout: 20000 });
    const url = String((d && d.url) || '');
    if (!url) { throw new Error(t('视频解析失败')); }
    card.classList.remove('mv-loading');
    card.classList.add('mv-on');
    card.innerHTML = '<div class="mv-player"><video class="mv-video" controls playsinline preload="metadata" src="' + esc(url) + '"></video>'
      + '<div class="mv-ov" hidden>' + IC('media.pause', 'ico-lg') + '</div>'
      + '<div class="mv-mute" hidden>' + IC('media.mute', 'ico-sm') + '</div>'
      + '<button class="mv-full" type="button" aria-label="' + t('全屏播放') + '">' + MV_FULL_ICON + '</button></div>'
      + '<div class="mv-fallback">' + t('播放不了？') + '<a href="https://www.bilibili.com/video/' + esc(bv) + '/" target="_blank" rel="noopener">' + t('去 B站观看') + '</a></div>';
    const vd = card.querySelector('video');
    const fb = card.querySelector('.mv-full');
    /* 播放状态指示：暂停时闪一下暂停图标；静音时右上角挂个静音角标（不抢原生控件） */
    const ovPause = card.querySelector('.mv-ov');
    const ovMute = card.querySelector('.mv-mute');
    let ovT = 0;
    vd.addEventListener('pause', () => {
      if (vd.ended) { return; }
      ovPause.hidden = false;
      clearTimeout(ovT);
      ovT = setTimeout(() => { ovPause.hidden = true; }, 900);
    });
    vd.addEventListener('play', () => { ovPause.hidden = true; });
    vd.addEventListener('volumechange', () => { ovMute.hidden = !vd.muted; });
    fb.addEventListener('click', () => {
      try {
        if (vd.webkitEnterFullscreen) { vd.webkitEnterFullscreen(); }        // iOS Safari
        else if (vd.requestFullscreen) { vd.requestFullscreen(); }
        else if (vd.webkitRequestFullscreen) { vd.webkitRequestFullscreen(); }
      } catch (e) { toast('当前浏览器不支持全屏', 'err'); }
    });
    const p = vd.play();
    if (p && p.catch) { p.catch(() => {}); }
  } catch (e) {
    card.dataset.loading = '';
    card.classList.remove('mv-loading');
    card.classList.add('mv-err');
    card.innerHTML = '<div class="mv-errbox">' + esc(e.message || '视频加载失败')
      + '<br><a href="https://www.bilibili.com/video/' + esc(bv) + '/" target="_blank" rel="noopener">去 B站观看</a></div>';
  }
}

async function mountWorld(body) {
  const canSend = state.role === 'user' || isAdminish();
  window.__chatPollEnabled = true;
  window.__aiBusy = false;

  body.innerHTML = `
    <div class="chat-wrap">
      <div class="chat-stream" id="wStream">
        <div class="skeleton" style="height:54px"></div>
        <div class="skeleton" style="height:54px"></div>
      </div>
      <div class="picker" id="wPicker" hidden></div>
      <div class="chat-input">
        <button class="icon-btn pk-btn" id="wEmoji" aria-label="${t('表情')}" ${canSend ? '' : 'disabled'}>${W_ICON_SMILE}</button>
        <button class="icon-btn pk-btn" id="wImage" aria-label="${t('图片')}" ${canSend ? '' : 'disabled'}>${W_ICON_IMAGE}</button>
        <button class="icon-btn pk-btn" id="wVideo" aria-label="${t('视频')}" ${canSend ? '' : 'disabled'}>${W_ICON_VIDEO}</button>
        <button class="icon-btn pk-btn at-txt" id="wAt" aria-label="${t('@ 官方AI')}" ${canSend ? '' : 'disabled'}>${IC('field.mention', 'ico-sm')}</button>
        <div class="cnt" id="wCount">0/500</div>
        <textarea class="input" id="wInput" rows="1" maxlength="500"
          placeholder="${canSend ? t('输入消息…') : t('游客仅可查看，登录后可发言')}" ${canSend ? '' : 'disabled'}></textarea>
        <button class="btn" id="wSend" aria-label="${t('发送')}" ${canSend ? '' : 'disabled'}>${W_ICON_SEND}</button>
      </div>
      <div class="identity-tip">
        <span>当前发言身份：${userName(state.username, state.role)}${canSend ? '' : ' · 游客仅可查看'}</span>
        ${canSend ? '' : '<button class="link" id="wLogin" style="border:0;background:0;font-size:12px">登录后可发言</button>'}
      </div>
    </div>`;

  const stream  = body.querySelector('#wStream');
  bindImageViewer(stream);          /* 点图片看大图 */
  const input   = body.querySelector('#wInput');
  const sendBtn = body.querySelector('#wSend');
  const count   = body.querySelector('#wCount');
  const picker  = body.querySelector('#wPicker');

  const seen = new Set();     // 已上屏的 id
  let cursor = 0;             // 已上屏的最大 id

  function stick() { stream.scrollTop = stream.scrollHeight; }

  function render(m) {
    const el = document.createElement('div');
    el.className = 'msg' + (m.mine ? ' mine' : '') + (m.msg_type === 'ai' ? ' ai' : '');
    let inner;
    if (m.recalled) {
      inner = '<span class="recall">该消息已撤回</span>';
    } else if (m.msg_type === 'image' && m.media) {
      /* src 必须整体转义：media 是用户可控字段，曾有人塞 `" onerror="alert(` 打断脚本 */
      inner = '<img class="msg-img" src="' + esc(imgSrc(m.media)) + '" alt="' + t('图片消息') + '" loading="lazy" decoding="async" referrerpolicy="no-referrer" draggable="false">';
    } else if (m.msg_type === 'video' && m.media) {
      inner = videoCardHtml(m.media, m.video);
    } else if (m.msg_type === 'ai' && m.cards && m.cards.length) {
      inner = cardsHtml(m.cards) + renderRich(m.content, m.mentions);
    } else {
      inner = renderRich(m.content, m.mentions);
    }
    const recallBtn = (m.mine && !m.recalled)
      ? ' · <button class="link" data-recall="1" style="border:0;background:0;font-size:12px">' + IC('action.close', 'ico-xs') + '<span>撤回</span></button>' : '';
    /* 单条删除：本人或管理员都能删；官方 AI 的消息只有管理员看得到这个按钮 */
    const delBtn = (!m.recalled && (m.mine || isAdminish()))
      ? ' · <button class="link" data-del="1" style="border:0;background:0;font-size:12px">' + IC('action.delete', 'ico-xs') + '<span>删除</span></button>' : '';
    el.innerHTML = '<span class="av" data-ic="user.avatar"><img src="' + esc(m.avatar) + '" alt="" draggable="false" style="user-select:none"></span>'
      + '<span class="bubble-wrap">'
      +   '<span class="who">' + userName(m.username, m.role) + ' · ' + esc(m.time)
            + (m.pending ? ' · 发送中…' : '') + recallBtn + delBtn + '</span>'
      +   '<div class="bubble">' + inner + '</div>'
      +   (m.aiPending ? '<span class="ai-thinking"><i></i><i></i><i></i>官方AI 正在思考…</span>' : '')
      +   (m.msg_type === 'ai' && !(m.cards && m.cards.length) && m.tools && m.tools.length
            ? '<span class="tool-note">参考：' + esc(m.tools.join('、')) + '</span>' : '')
      +   (!m.recalled && m.flag === 'middle'
            ? '<span class="msg-flag" title="' + t('系统认为这条内容可能有恶意，但仍予放行') + '">可能有恶意'
              + (isAdminish() ? ' · <button class="link" data-unflag="1" style="border:0;background:0;font-size:12px;color:inherit;text-decoration:underline">取消标注</button>' : '')
              + '</span>' : '')
      + '</span>';

    const rb = el.querySelector('[data-recall]');
    if (rb) {
      rb.addEventListener('click', async () => {
        rb.disabled = true;
        try {
          await api('lobby', 'recall', { id: m.id });
          m.recalled = true;
          const b = el.querySelector('.bubble');
          if (b) { b.innerHTML = '<span class="recall">该消息已撤回</span>'; }
          rb.remove();
        } catch (e) { rb.disabled = false; toast(e.message, 'err'); }
      });
    }

    const db2 = el.querySelector('[data-del]');
    if (db2) {
      db2.addEventListener('click', async () => {
        if (!(await dialog(t('删除这条消息'), t('删除后这条消息在对话里不再显示（对所有人）。确认？'), t('删除'), { danger: true }))) { return; }
        db2.disabled = true;
        try {
          await api('lobby', 'del', { id: m.id });
          m.recalled = true;
          const b = el.querySelector('.bubble');
          if (b) { b.innerHTML = '<span class="recall">该消息已删除</span>'; }
          const rb2 = el.querySelector('[data-recall]'); if (rb2) { rb2.remove(); }
          db2.remove();
        } catch (e) { db2.disabled = false; toast(e.message, 'err'); }
      });
    }

    /* 管理员：一键取消「可能有恶意」标注（系统误标时用） */
    const ub = el.querySelector('[data-unflag]');
    if (ub) {
      ub.addEventListener('click', async () => {
        ub.disabled = true;
        try {
          await api('lobby', 'flag', { id: m.id, on: 0 });
          m.flag = '';
          const f = el.querySelector('.msg-flag'); if (f) { f.remove(); }
          toast('已取消标注');
        } catch (e) { ub.disabled = false; toast(e.message, 'err'); }
      });
    }

    /* 视频卡片：点击才解析直链并内嵌播放 */
    const pv = el.querySelector('[data-play]');
    if (pv) {
      pv.addEventListener('click', () => {
        if (pv.dataset.loading) { return; }
        playVideo(pv, pv.dataset.bv);
      });
    }
    return el;
  }

  function put(m, scroll) {
    if (!m || !(m.id > 0) || seen.has(m.id)) { return; }
    seen.add(m.id);
    if (m.id > cursor) { cursor = m.id; }
    stream.appendChild(render(m));
    if (scroll) { stick(); }
    if (window.__setPollCursor) { window.__setPollCursor(cursor); }
  }

  function emptyNote(text) {
    const d = document.createElement('div');
    d.className = 'empty';
    d.style.padding = '22px';
    d.innerHTML = IC('state.empty') + '<p>' + esc(text) + '</p>';
    return d;
  }

  function errorNote(msg, onRetry) {
    stream.innerHTML = '';
    const d = document.createElement('div');
    d.className = 'empty';
    d.innerHTML = IC('state.error');
    const p = document.createElement('p');
    p.textContent = msg;
    const b = document.createElement('button');
    b.className = 'btn-ghost btn-sm';
    b.innerHTML = IC('action.retry', 'ico-sm') + '<span>' + t('重试') + '</span>';
    b.addEventListener('click', onRetry);
    d.appendChild(p); d.appendChild(b);
    stream.appendChild(d);
  }

  async function load() {
    stream.innerHTML = '<div class="skeleton" style="height:54px"></div><div class="skeleton" style="height:54px"></div>';
    try {
      const d = await api('lobby', 'list', { limit: 30 });
      stream.innerHTML = '';
      if (d && d.degraded) { errorNote(d.hint || t('对话暂时不可用，请稍后重试'), load); return; }
      const items = (d && d.items) || [];
      items.forEach(m => put(m, false));
      if (!items.length) { stream.appendChild(emptyNote(t('还没有人发言，来发第一条吧'))); }
      stick();
    } catch (e) {
      errorNote(e.message || t('加载失败'), load);
    }
  }

  /**
   * 审核未通过的提示条。
   * 刻意不用 toast —— toast 几秒就没了，而这里要留下一个「AI 重审」按钮，
   * 等用户自己决定是否申诉。点它会让模型单独复核一次，返回 true / middle / false。
   */
  function rejectNote(text, payload) {
    const old = stream.parentNode.querySelector('.reject-note');
    if (old) { old.remove(); }
    const bar = document.createElement('div');
    bar.className = 'reject-note';
    const canReview = !(payload && payload.type === 'image');   // 图片外链没有「重审」可言
    bar.innerHTML = '<span class="rn-text">' + esc(text) + '</span>'
      + (canReview ? '<button class="btn btn-sm" data-review="1">AI 重审</button>' : '');
    stream.after(bar);

    const btn = bar.querySelector('[data-review]');
    if (btn) btn.addEventListener('click', async () => {
      btn.disabled = true;
      btn.textContent = t('重审中…');
      try {
        const r = await api('recheck', 'run', { content: payload.content }, { timeout: 30000 });
        const v = (r && r.verdict) || 'false';
        if (v === 'false') {
          bar.querySelector('.rn-text').textContent = t('AI 复核后仍判为违规，未发送');
          btn.remove();
          return;
        }
        bar.remove();
        /* true：直接重发；middle：同样重发，消息会带上「可能有恶意」的标注 */
        if (v === 'middle') { toast('AI 复核通过，将标注「可能有恶意」后发送'); }
        submit(payload.type || 'text', payload);
      } catch (e) {
        btn.disabled = false;
        btn.textContent = t('AI 重审');
        bar.querySelector('.rn-text').textContent = (e && e.message) ? e.message : t('重审失败，请稍后再试');
      }
    });
  }

  function timeNow() {
    const d = new Date(), p = n => (n < 10 ? '0' : '') + n;
    return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  async function submit(type, payload) {
    if (!canSend) { toast('游客仅可查看，登录后可发言', 'err'); return; }
    const aiTag = '@' + t('官方AI');
    const hasAi = type !== 'image' && payload.content && payload.content.indexOf(aiTag) >= 0;
    /* 乐观上屏：消息立刻出现，不必等后端（含 @AI 时后端要跑模型，会等十几秒） */
    const optimistic = {
      id: -Date.now(), uid: state.uid || 0, username: state.username, role: state.role,
      avatar: state.avatar, content: payload.content || '', msg_type: type,
      media: payload.media || '', video: payload.video || null, recalled: false, flag: '', mine: true,
      time: timeNow(), pending: true, aiPending: hasAi,
      mentions: atMentionsIn(payload.content || ''),
    };
    if (stream.querySelector('.empty')) { stream.innerHTML = ''; seen.clear(); }
    const optEl = render(optimistic);
    stream.appendChild(optEl);
    stick();
    btnLoading(sendBtn, true);
    try {
      const m = (type === 'video')
        ? await api('video', 'send', { input: payload.media, content: payload.content || '' }, { timeout: 90000 })
        : await api('lobby', 'send', Object.assign({ type: type }, payload), { timeout: 60000 });
      optEl.remove();
      put(m, true);
      if (m && m.ai) { put(m.ai, true); }
      if (m && m.ai_note) { toast(m.ai_note, 'err'); }
      picker.hidden = true;
      const bar = stream.parentNode.querySelector('.reject-note');
      if (bar) { bar.remove(); }
    } catch (e) {
      optEl.remove();
      if (type === 'text' && input) { input.value = payload.content || ''; input.dispatchEvent(new Event('input')); }
      if (e && e.code === 422) {
        /* 图片同样给一条明确的通知条，而不是静默失败（用户以为发出去了） */
        rejectNote(e.message || t('内容未通过审核'), { type: type, content: payload.content, media: payload.media });
      } else {
        toast(e.message, 'err');
      }
    }
    finally { btnLoading(sendBtn, false); }
  }

  function sendText() {
    const text = input.value.trim();
    if (!text) { return; }
    input.value = '';
    if (count) { count.textContent = '0/500'; }
    input.style.height = 'auto';
    submit('text', { content: text });
  }

  function pickerSendImage(u) { submit('image', { media: u }); }

  function openImagePicker() {
    if (!picker.hidden && picker.dataset.kind === 'image') { picker.hidden = true; return; }
    picker.dataset.kind = 'image';
    picker.innerHTML = '<div class="picker-head">发送图片</div>'
      + '<div class="picker-body">'
      +   '<input class="input" id="wImgUrl" placeholder="' + t('粘贴图片链接（https://…png / jpg）') + '" style="margin-bottom:8px">'
      +   '<div class="row-gap">'
      +     '<button class="btn btn-sm" id="wImgLink">发送链接图片</button>'
      +     '<button class="btn-ghost btn-sm" id="wImgUpBtn">' + IC('field.upload', 'ico-sm') + '<span>上传本地图片</span></button>'
      +     '<input type="file" id="wImgFile" accept="image/*" class="sr-only">'
      +   '</div>'
      +   '<div class="tiny" id="wImgHint" style="margin-top:8px">支持 JPG / PNG / GIF / WebP，最大 2MB</div>'
      + '</div>';
    picker.hidden = false;

    const hint = picker.querySelector('#wImgHint');
    const urlIn = picker.querySelector('#wImgUrl');
    picker.querySelector('#wImgLink').addEventListener('click', () => {
      const u = (urlIn.value || '').trim();
      if (!/^https?:\/\//i.test(u)) { hint.textContent = t('请输入以 http(s) 开头的图片链接'); return; }
      pickerSendImage(u);
    });
    picker.querySelector('#wImgUpBtn').addEventListener('click', () => picker.querySelector('#wImgFile').click());
    picker.querySelector('#wImgFile').addEventListener('change', async ev => {
      const f = ev.target.files && ev.target.files[0];
      if (!f) { return; }
      if (f.size > 2 * 1024 * 1024) { hint.textContent = t('图片不能超过 2MB'); return; }
      hint.textContent = t('上传中…');
      try {
        const fd = new FormData();
        fd.append('file', f);
        const resp = await fetch(API_BASE + '/media?action=upload', {
          method: 'POST',
          headers: { 'X-Token': state.token, 'X-CSRF-Token': state.csrf },
          body: fd,
          credentials: 'same-origin',
        });
        const j = await resp.json();
        if (!j || j.code !== 0) { throw new Error((j && j.msg) || t('上传失败')); }
        pickerSendImage(j.data.url);
      } catch (e) { hint.textContent = t('上传失败：') + (e.message || t('未知错误')); }
    });
  }

  sendBtn.addEventListener('click', sendText);
  input.addEventListener('keydown', e => {
    if (picker.dataset.kind === 'mention' && atItems.length) {
      if (e.key === 'ArrowDown') { e.preventDefault(); atIndex = (atIndex + 1) % atItems.length; atPaint(); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); atIndex = (atIndex - 1 + atItems.length) % atItems.length; atPaint(); return; }
      if (e.key === 'Enter') { e.preventDefault(); atInsertAt(atItems[atIndex].name); return; }
    }
    if (e.key === 'Escape' && picker.dataset.kind === 'mention') { e.preventDefault(); atHide(); return; }
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendText(); }
  });
  input.addEventListener('input', () => {
    input.style.height = 'auto';
    input.style.height = Math.min(108, input.scrollHeight) + 'px';
    if (count) { count.textContent = input.value.length + '/500'; }
  });
  input.addEventListener('focus', () => requestAnimationFrame(stick));

  /* ---------- @ 提及（世界对话）：点 @ 按钮或输入 @ 弹出候选 ----------
     候选 = 官方AI（前缀命中时）+ 后端检索到的真实用户；
     后端没有「列出全部成员」的入口，只按前缀查，空查询直接回空。 */
  const AI_NAME = t('官方AI');
  const atCache = new Map();          /* 查询串 → 结果，本次会话内不重复打扰服务端 */
  const atKnown = new Set();          /* 本会话确认过的用户名：乐观上屏时据此立即高亮 */
  let atTimer = 0, atSeq = 0, atItems = [], atIndex = 0, atQ = '', atFailed = false;

  function atRange() {
    const pos = input.selectionStart;
    if (pos == null) { return null; }
    const m = input.value.slice(0, pos).match(/(?:^|[\s（(【\[>，。！？、,:;])@([^\s@]{0,16})$/);
    return m ? { start: pos - m[1].length - 1, q: m[1] } : null;
  }
  function atHide() {
    if (picker.dataset.kind === 'mention') { picker.hidden = true; picker.dataset.kind = ''; }
    atItems = []; atQ = '';
  }
  function atInsertAt(name) {
    const r = atRange();
    const pos = input.selectionStart, v = input.value;
    const from = r ? r.start : pos;
    const txt = '@' + name + ' ';
    input.value = v.slice(0, from) + txt + v.slice(pos);
    const p = from + txt.length;
    input.setSelectionRange(p, p);
    atHide();
    input.focus();
    input.dispatchEvent(new Event('input'));
  }
  function atPaint() {
    picker.dataset.kind = 'mention';
    if (!atItems.length) {
      const msg = atFailed ? t('搜索失败，可继续输入重试') : t('没有找到该用户');
      picker.innerHTML = '<div class="picker-head">' + t('@ 提及') + '</div>'
        + '<div class="picker-body"><div class="tiny">' + esc(msg) + '</div></div>';
      picker.hidden = false;
      return;
    }
    picker.innerHTML = '<div class="picker-head">' + t('@ 提及（点选插入）') + '</div>'
      + '<div class="at-list">' + atItems.map(function (it, i) {
          const badge = it.role === 'ai'
            ? '<span class="badge bd-ai">AI</span>'
            : (it.role && it.role !== 'user' ? '<span class="badge">' + esc(it.role) + '</span>' : '');
          return '<button class="at-item' + (i === atIndex ? ' on' : '') + '" data-at="' + i + '">'
            + '<span class="at-name">@' + esc(it.name) + '</span>' + badge + '</button>';
        }).join('') + '</div>';
    picker.hidden = false;
    picker.querySelectorAll('[data-at]').forEach(function (btn) {
      btn.addEventListener('mousedown', function (e) { e.preventDefault(); });   /* 别抢焦点，否则光标错位 */
      btn.addEventListener('click', function () { atInsertAt(atItems[Number(btn.dataset.at)].name); });
    });
  }
  async function atQuery(q) {
    const seq = ++atSeq;
    atQ = q;
    let users = [];
    if (q) {
      if (atCache.has(q)) {
        users = atCache.get(q);
      } else {
        try {
          const d = await api('lobby', 'users', { q: q }, { silent: true, tries: 1, timeout: 8000 });
          users = (d && d.items) || [];
        } catch (err) {
          if (seq === atSeq) { atItems = []; atFailed = true; atPaint(); }
          return;
        }
        if (atCache.size > 40) { atCache.clear(); }
        atCache.set(q, users);
      }
    }
    if (seq !== atSeq) { return; }
    users.forEach(function (u) { atKnown.add(u.name); });
    const list = [];
    if (AI_NAME.indexOf(q) === 0) { list.push({ name: AI_NAME, role: 'ai' }); }
    users.forEach(function (u) { if (u.name !== AI_NAME) { list.push(u); } });
    atItems = list;
    atIndex = 0;
    atFailed = false;
    atPaint();
  }
  function atMentionsIn(text) {
    const t2 = String(text || ''), out = [];
    if (t2.indexOf('@' + AI_NAME) >= 0) { out.push(AI_NAME); }
    atKnown.forEach(function (n) { if (t2.indexOf('@' + n) >= 0 && out.indexOf(n) < 0) { out.push(n); } });
    return out;
  }
  function atSync() {
    if (!canSend) { return; }
    const r = atRange();
    if (!r) { atHide(); return; }
    clearTimeout(atTimer);
    atTimer = setTimeout(function () { atQuery(r.q); }, 200);   /* 防抖：连打不在每个键都请求 */
  }
  const atBtn = body.querySelector('#wAt');
  if (atBtn) {
    atBtn.addEventListener('click', function () {
      const pos = input.selectionStart, v = input.value;
      const needSpace = !/(?:^|[\s（(【\[>，。！？、,:;])$/.test(v.slice(0, pos));
      const txt = (needSpace ? ' ' : '') + '@';
      input.value = v.slice(0, pos) + txt + v.slice(pos);
      const p = pos + txt.length;
      input.setSelectionRange(p, p);
      input.focus();
      input.dispatchEvent(new Event('input'));
      atSync();
    });
  }
  input.addEventListener('input', atSync);

  const loginBtn = body.querySelector('#wLogin');
  if (loginBtn) { loginBtn.addEventListener('click', () => navigate('#/login')); }

  const emojiBtn = body.querySelector('#wEmoji');
  if (emojiBtn) {
    emojiBtn.addEventListener('click', async () => {
      if (!picker.hidden && picker.dataset.kind === 'emoji') { picker.hidden = true; return; }
      await mountEmojiPicker(picker, input);
    });
  }
  const imageBtn = body.querySelector('#wImage');
  if (imageBtn) { imageBtn.addEventListener('click', openImagePicker); }

  const videoBtn = body.querySelector('#wVideo');
  if (videoBtn) { videoBtn.addEventListener('click', openVideoPicker); }

  function pickerSendVideo(bv, vinfo) { submit('video', { media: bv, content: '', video: vinfo || null }); }

  function openVideoPicker() {
    if (!picker.hidden && picker.dataset.kind === 'video') { picker.hidden = true; return; }
    picker.dataset.kind = 'video';
    picker.innerHTML = '<div class="picker-head">发送 B站视频</div>'
      + '<div class="picker-body">'
      +   '<input class="input" id="wVidUrl" placeholder="' + t('粘贴 B站链接或 BV 号（如 BV1AinG6fEUo）') + '" style="margin-bottom:8px">'
      +   '<div class="row-gap"><button class="btn btn-sm" id="wVidGo">解析</button></div>'
      +   '<div class="tiny" id="wVidHint" style="margin-top:8px">支持 B站视频；番剧 / 电影 / 电视剧无法解析</div>'
      +   '<div id="wVidPrev"></div>'
      + '</div>';
    picker.hidden = false;

    const hint  = picker.querySelector('#wVidHint');
    const urlIn = picker.querySelector('#wVidUrl');
    const prev  = picker.querySelector('#wVidPrev');

    const doParse = async () => {
      const val = (urlIn.value || '').trim();
      if (!val) { hint.textContent = t('请输入 B站链接或 BV 号'); return; }
      hint.textContent = t('解析中…');
      prev.innerHTML = '';
      try {
        const d = await api('video', 'preview', { input: val }, { timeout: 25000 });
        hint.textContent = t('解析成功，确认后发送（发送时会检查视频标题与简介）');
        prev.innerHTML = videoCardHtml(d.bv, { title: d.title, cover: d.cover, dur_f: d.duration_f, author: d.author }).replace(' data-play="1"', '');
        const b = document.createElement('button');
        b.className = 'btn btn-sm';
        b.style.marginTop = '8px';
        b.textContent = t('发送视频');
        b.addEventListener('click', () => {
          b.disabled = true;
          hint.textContent = t('审核中，请稍候…');
          pickerSendVideo(d.bv, { title: d.title, cover: d.cover, dur_f: d.duration_f, author: d.author });
        });
        prev.appendChild(b);
      } catch (e) { hint.textContent = e.message || t('解析失败'); }
    };
    picker.querySelector('#wVidGo').addEventListener('click', doParse);
    urlIn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); doParse(); } });
  }

  await loadEmoji();
  await load();
}

/* ============================================================
 * AI 对话（流式输出 + 工具调用卡片 + 非流式降级）
 * ============================================================ */
const TOOL_META = {
  search:   { n: t('检索站内作品'), d: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm0 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm6.6 11.2 3.2 3.2-1.4 1.4-3.2-3.2z' },
  get:      { n: t('读取作品详情'), d: 'M4 4h16v16H4V4zm2 2v12h12V6H6zm3 2h6v2H9V8zm0 4h6v2H9v-2z' },
  rank:     { n: t('查询榜单排名'), d: 'M4 20V10h4v10H4zm6 0V4h4v16h-4zm6 0v-7h4v7h-4z' },
  comments: { n: t('读取评论区'),   d: 'M4 5h16a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H9l-4 4V6a1 1 0 0 1 1-1z' },
  web_search: { n: t('联网搜索'), d: 'M10 3a7 7 0 1 0 4.2 12.6l4.6 4.6 1.4-1.4-4.6-4.6A7 7 0 0 0 10 3zm0 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10z' },
  web_open: { n: t('联网读取网页'), d: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm7 9h-3a15 15 0 0 0-1.2-5.4A8 8 0 0 1 19 11zM12 4c1 1.6 1.7 4.2 1.8 7h-3.6C10.3 8.2 11 5.6 12 4zM5 11a8 8 0 0 1 4.2-5.4A15 15 0 0 0 8 11H5zm0 2h3a15 15 0 0 0 1.2 5.4A8 8 0 0 1 5 13zm7 7c-1-1.6-1.7-4.2-1.8-7h3.6c-.1 2.8-.8 5.4-1.8 7zm2.8-1.6A15 15 0 0 0 16 13h3a8 8 0 0 1-4.2 5.4z' },
  weather:  { n: t('查询天气'),     d: 'M6.5 19a4.5 4.5 0 0 1-.7-8.95A5.6 5.6 0 0 1 16.4 9.2 3.9 3.9 0 0 1 16 17H6.5zm-2 2h13v1.6h-13V21z' },
  time:     { n: t('获取当前时间'), d: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1.2 4.6v5.1l3.9 2.3-1.1 1.9-5-3V6.6h2.2z' },
  docs:     { n: t('查阅站内文档'), d: 'M6 2h7l5 5v15H6V2zm2 2v16h8V8h-3V4H8zm2 6h6v2h-6v-2zm0 4h6v2h-6v-2z' },
  stats:      { n: t('查看站点概览'), d: 'M12 3l9 5v3H3V8l9-5zM5 12h2v7H5v-7zm6 0h2v7h-2v-7zm6 0h2v7h-2v-7zM3 20h18v2H3v-2z' },
  categories: { n: t('统计作品分类'), d: 'M4 4h7v7H4V4zm9 0h7v7h-7V4zM4 13h7v7H4v-7zm9 0h7v7h-7v-7z' },
  announce:   { n: t('读取站点公告'), d: 'M4 9h3l7-4v14l-7-4H4V9zm12-1a5 5 0 0 1 0 8v-2a3 3 0 0 0 0-4V8z' },
  calc:       { n: t('精确计算'),     d: 'M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm2 3v3h8V6H8zm0 5h2v2H8v-2zm3 0h2v2h-2v-2zm3 0h2v2h-2v-2zM8 14h2v2H8v-2zm3 0h2v2h-2v-2zm3 0h2v2h-2v-2z' },
  random:     { n: t('随机推荐作品'), d: 'M4 5h4l3 4 3-4h4l-5 7 5 7h-4l-3-4-3 4H4l5-7L4 5z' },
  lunar:      { n: t('查询农历节日'), d: 'M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9z' },
  user:       { n: t('查询用户资料'), d: 'M12 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm0 10c4 0 7 2 7 4v3H5v-3c0-2 3-4 7-4z' },
};

/** 气泡内容分区：工具卡片区 + 思考区（可多块）+ 正文区 */
function aiParts(target) {
  if (!target.querySelector('.ai-text')) {
    target.innerHTML = '<div class="ai-flow"></div>'
      + '<div class="ai-text"><span class="typing"><i></i><i></i><i></i></span></div>';
  }
  return { flow: target.querySelector('.ai-flow'), text: target.querySelector('.ai-text') };
}

/** 已完成的工具卡片（静态渲染：世界对话 AI 回复 / 历史还原） */
function cardsHtml(cards) {
  const rows = (cards || []).map(c => {
    const meta = TOOL_META[c.action] || { n: c.action || t('工具调用'), d: TOOL_META.search.d };
    const ok = c.ok !== false;
    return '<div class="tool-card ' + (ok ? 'ok' : 'err') + '">'
      + '<span class="ic-slot" data-ic="action.more"><svg viewBox="0 0 24 24" class="tc-ic"><path d="' + meta.d + '"/></svg></span>'
      + '<span class="tc-body"><b>' + esc(meta.n) + '</b>'
      + '<span class="tiny">' + (ok ? '已完成 · ' : '失败 · ') + esc(c.summary || '') + '</span></span></div>';
  }).join('');
  return rows ? '<div class="ai-flow">' + rows + '</div>' : '';
}

/* ---------- 深度思考块 ----------
   每轮模型调用各可能产生一段思考（工具调用前后各一次），各开一块 —— 这就是「多次深度思考」。
   点标题可折叠；正文开始输出时自动收起，仍可随时展开回看。内容同样走 markdown 渲染。 */
function addThink(container) {
  if (!container) { return null; }
  const el = document.createElement('div');
  el.className = 'ai-think open live';
  el.innerHTML = '<button type="button" class="tk-head">'
    + '<span class="ic-slot" data-ic="field.think"><svg viewBox="0 0 24 24" class="tk-ic"><path d="M12 3a7 7 0 0 0-4 12.7V19a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-3.3A7 7 0 0 0 12 3zM9 22h6v1H9v-1z"/></svg></span>'
    + '<span class="tk-title">深度思考</span><span class="tk-state">进行中</span>'
    + '<svg viewBox="0 0 24 24" class="tk-chev"><path d="M7 10l5 5 5-5z"/></svg></button>'
    + '<div class="tk-body"></div>';
  container.appendChild(el);
  el.querySelector('.tk-head').addEventListener('click', () => el.classList.toggle('open'));
  return el;
}
function thinkAppend(el, text) {
  if (!el || !text) { return; }
  el.dataset.raw = (el.dataset.raw || '') + text;
  el.querySelector('.tk-body').innerHTML = renderAiRich(el.dataset.raw);
}
function thinkSettle(el) {
  if (!el) { return; }
  el.classList.remove('live');
  el.classList.remove('open');
  const st = el.querySelector('.tk-state');
  if (st) { st.textContent = t('已思考'); }
}
/** 正文开始输出 → 收起本轮所有思考块 */
function closeThinks(target) {
  const box = target.querySelector('.ai-flow');
  if (!box) { return; }
  box.querySelectorAll('.ai-think.live').forEach(thinkSettle);
}

function addToolCall(cards, action) {
  const meta = TOOL_META[action] || { n: action || t('工具调用'), d: TOOL_META.search.d };
  const el = document.createElement('div');
  el.className = 'tool-card call';
  el.dataset.action = action || '';
  el.innerHTML = `<span class="ic-slot" data-ic="action.more"><svg viewBox="0 0 24 24" class="tc-ic"><path d="${meta.d}"/></svg></span>
    <span class="tc-body"><b>${esc(meta.n)}</b><span class="tiny">正在调用…</span></span>
    <span class="tc-dot"><i></i><i></i><i></i></span>`;
  cards.appendChild(el);
}

function resolveTool(cards, ev) {
  const list = cards.querySelectorAll('.tool-card.call');
  const el = list[list.length - 1];
  if (!el) { return; }
  el.classList.remove('call');
  el.classList.add(ev.ok ? 'ok' : 'err');
  const sub = el.querySelector('.tiny');
  if (sub) { sub.textContent = (ev.ok ? '已完成 · ' : t('失败 · ')) + (ev.summary || ''); }
  const dot = el.querySelector('.tc-dot');
  if (dot) { dot.remove(); }
}

const AI_ICON_SEND = '<span class="ic-slot" data-ic="action.send"><svg viewBox="0 0 24 24" class="ic" style="width:18px;height:18px;fill:#fff"><path d="M3 20l18-8L3 4v6l12 2-12 2v6z"/></svg></span>';
const AI_ICON_STOP = '<span class="ic-slot" data-ic="action.stop"><svg viewBox="0 0 24 24" class="ic" style="width:16px;height:16px;fill:#fff"><rect x="6" y="6" width="12" height="12" rx="2"/></svg></span>';

async function mountAi(body) {
  window.__chatPollEnabled = false;         // AI 页不轮询世界对话，避免并发拖累
  if (state.role === 'guest') {
    body.innerHTML = `<div class="block-note">
      <p>AI 对话需要登录后使用</p>
      <button class="btn btn-sm" id="goLogin">去登录</button>
    </div>`;
    body.querySelector('#goLogin').addEventListener('click', () => navigate('#/login'));
    return;
  }

  body.innerHTML = `
    <div class="chat-wrap">
      <div class="chat-stream" id="stream">
        <div class="skeleton" style="height:54px"></div>
      </div>
      <div class="picker" id="pickerAi" hidden></div>
      <div class="model-bar">
        <button type="button" class="model-pick" id="modelBtn" aria-haspopup="listbox" aria-expanded="false">
          <span class="ic-slot" data-ic="field.model"><svg viewBox="0 0 24 24" class="mp-ic"><path d="M12 3l1.9 4.6L18.5 9.5 13.9 11.4 12 16l-1.9-4.6L5.5 9.5l4.6-1.9z"/></svg></span>
          <span class="mp-name" id="modelBtnName">模型</span>
          <svg viewBox="0 0 24 24" class="mp-chev"><path d="M7 10l5 5 5-5z"/></svg>
        </button>
        <button type="button" class="think-toggle" id="thinkBtn" aria-pressed="false" title="${t('开启后 AI 会先推理再回答（本站模型支持）')}">
          <span class="ic-slot" data-ic="field.think"><svg viewBox="0 0 24 24" class="tt-ic"><path d="M12 3a7 7 0 0 0-4 12.7V19a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-3.3A7 7 0 0 0 12 3zM9 22h6v1H9v-1z"/></svg></span>
          <span>深度思考</span>
        </button>
      </div>
      <div class="model-sheet" id="modelPanel" hidden>
        <div class="ms-head">选择模型</div>
        <div class="ms-list" id="modelList"></div>
      </div>
      <div class="chat-input">
        <button class="icon-btn pk-btn" id="emojiBtnAi" aria-label="${t('表情')}">
          <span class="ic-slot" data-ic="field.emoji"><svg viewBox="0 0 24 24" class="ic"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16zM8.5 9.5a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6zm7 0a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6zM7.6 14.2a1 1 0 0 1 1.4-.1 4.6 4.6 0 0 0 6 0 1 1 0 0 1 1.3 1.5 6.6 6.6 0 0 1-8.6 0 1 1 0 0 1-.1-1.4z"/></svg></span>
        </button>
        <div class="cnt" id="aiCount">0/2000</div>
        <textarea class="input" id="aiInput" rows="1" maxlength="2000" placeholder="${t('向 AI 提问，可问榜单规则与作品信息…')}"></textarea>
        <button class="btn" id="aiSend" aria-label="${t('发送')}">
          <span class="ic-slot" data-ic="action.send"><svg viewBox="0 0 24 24" class="ic" style="width:18px;height:18px;fill:#fff"><path d="M3 20l18-8L3 4v6l12 2-12 2v6z"/></svg></span>
        </button>
      </div>
      <div class="identity-tip">
        <span id="quotaText">正在读取用量…</span>
        <span class="tiny" id="usageNow"></span>
        <button class="link" id="clearAi" style="border:0;background:0;font-size:12px">清空对话</button>
      </div>
    </div>`;

  const stream = body.querySelector('#stream');
  bindImageViewer(stream);          /* 点图片看大图 */
  const input = body.querySelector('#aiInput');
  const sendBtn = body.querySelector('#aiSend');
  const quotaTip = body.querySelector('#quotaText');
  const usageNow = body.querySelector('#usageNow');
  const aiCnt = body.querySelector('#aiCount');
  const picker = body.querySelector('#pickerAi');
  const modelBtn = body.querySelector('#modelBtn');
  const modelBtnName = body.querySelector('#modelBtnName');
  const modelPanel = body.querySelector('#modelPanel');
  const modelList = body.querySelector('#modelList');
  let aiModels = [];        // 可选免费模型
  let selModel = '';        // '' = 本站默认模型（按 token 计）
  let defaultModelName = '';// 本站默认模型名（取自配置，如 glm-4-flash）
  let lastState = null;     // 最近一次额度快照，用于切换模型后重算显示
  let controller = null;
  let rawText = '';        // 本轮回答的原始文本（渲染的唯一真源）
  let tailHtml = '';       // 追加在正文之后的系统提示（错误等）
  let lastPaint = 0;
  let thinkOn = false;     // 深度思考开关（本机偏好）
  let curThink = null;     // 本轮正在写入的思考块
  try { thinkOn = localStorage.getItem('kimgr_ai_think') === '1'; } catch (e) {}

  function setSendState(busy) {
    if (busy) {
      sendBtn.innerHTML = AI_ICON_STOP;
      sendBtn.classList.remove('btn');
      sendBtn.classList.add('btn-stop');
    } else {
      sendBtn.innerHTML = AI_ICON_SEND;
      sendBtn.classList.add('btn');
      sendBtn.classList.remove('btn-stop');
    }
  }

  /** 按历史重建消息（清洗旧数据里残留的工具标签） */
  async function loadHistory() {
    try {
      const d = await api('ai', 'history');
      stream.innerHTML = '';
      (d.items || []).forEach(m => {
        const text = m.role === 'user' ? m.content : stripToolTags(m.content);
        const hasMeta = m.role !== 'user'
          && ((m.flow && m.flow.length) || (m.cards && m.cards.length) || (m.thinks && m.thinks.length));
        if (m.role !== 'user' && !text && !hasMeta) { return; }
        stream.appendChild(aiMsg(m.role === 'user' ? 'mine' : 'them', text, m.oid,
          hasMeta ? { cards: m.cards || [], thinks: m.thinks || [], flow: m.flow || [] } : null));
      });
      if (!(d.items || []).length) {
        stream.innerHTML = '<div class="empty" style="padding:22px">开始和 AI 聊聊吧，可问榜单排名、作品详情或让我联网查资料</div>';
      }
      requestAnimationFrame(() => toBottom(stream));
    } catch (e) {
      stream.innerHTML = `<div class="empty"><p>${esc(e.message)}</p></div>`;
    }
  }

  /* ---------- 模型选择与额度（自定义控件，非原生） ----------
     默认使用本站模型（GLM，按 token 计）；选中免费模型才按次数计。 */
  const MODEL_LS = 'kimgr_ai_models';
  function selSave() { try { localStorage.setItem(MODEL_LS, JSON.stringify(selModel ? [selModel] : [])); } catch (e) {} }
  function selLoad() {
    try { const a = JSON.parse(localStorage.getItem(MODEL_LS) || '[]'); return (Array.isArray(a) && a.length) ? String(a[0]) : ''; }
    catch (e) { return ''; }
  }
  function labelOf(id) {
    if (!id) { return defaultModelName || t('默认模型'); }
    const m = aiModels.find(x => x.id === id);
    return m ? m.name : (defaultModelName || t('默认模型'));
  }
  function renderModelBtn() { modelBtnName.textContent = labelOf(selModel); }
  function renderModelPanel() {
    const rows = [{ id: '', name: defaultModelName || t('默认模型'), sub: t('本站默认 · 按 token 计'), ctx: 0 }]
      .concat(aiModels.map(m => ({ id: m.id, name: m.name, sub: t('免费模型 · 按次数计'), ctx: m.ctx })));
    modelList.innerHTML = rows.map(r =>
      '<button type="button" class="ms-row' + (r.id === selModel ? ' on' : '') + '" data-id="' + esc(r.id) + '">'
      + '<span class="ms-check"></span>'
      + '<span class="ms-main"><span class="ms-name">' + esc(r.name) + '</span>'
      + '<span class="ms-sub">' + esc(r.sub) + '</span></span>'
      + '<span class="ms-ctx">' + (r.ctx ? Math.round(r.ctx / 1024) + 'K' : '') + '</span>'
      + '</button>').join('');
  }
  function quotaText(d) {
    const site = t(' · 全站余 ') + d.site.remaining + '/' + d.site.limit;
    if (d.unlimited) { return t('当前身份：') + (state.role === 'subadmin' ? '副管理员' : t('管理员')) + t(' · 无限制') + site; }
    if (selModel && d.online) { return t('今日 你 ') + d.user.used + '/' + d.user.limit + t(' 次') + site; }
    const tk = d.token || {};
    return t('今日 ') + (tk.today || 0) + '/' + (tk.daily_limit || 0) + ' tokens' + site;
  }
  function paintQuota() { if (quotaTip && lastState) { quotaTip.textContent = quotaText(lastState); } }

  async function loadState() {
    try {
      const d = await api('ai', 'models', null, { silent: true, timeout: 40000 });
      aiModels = d.models || [];
      defaultModelName = d.default_name || '';
      const saved = selLoad();
      selModel = (saved && aiModels.some(m => m.id === saved)) ? saved : '';
      lastState = d;
      renderModelBtn();
      paintQuota();
    } catch (e) {
      modelBtnName.textContent = defaultModelName || t('默认模型');
      if (quotaTip) { quotaTip.textContent = ''; }
    }
  }

  const thinkBtn = body.querySelector('#thinkBtn');
  function paintThinkBtn() {
    if (!thinkBtn) { return; }
    thinkBtn.classList.toggle('on', thinkOn);
    thinkBtn.setAttribute('aria-pressed', thinkOn ? 'true' : 'false');
  }
  paintThinkBtn();
  if (thinkBtn) {
    thinkBtn.addEventListener('click', () => {
      thinkOn = !thinkOn;
      try { localStorage.setItem('kimgr_ai_think', thinkOn ? '1' : '0'); } catch (e) {}
      paintThinkBtn();
    });
  }

  modelBtn.addEventListener('click', () => {
    const open = modelPanel.hidden;
    if (open) { renderModelPanel(); }
    modelPanel.hidden = !open;
    modelBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  modelList.addEventListener('click', e => {
    const b = e.target.closest('[data-id]'); if (!b) return;
    selModel = b.dataset.id || '';
    selSave(); renderModelBtn(); renderModelPanel(); paintQuota();
    modelPanel.hidden = true;
    modelBtn.setAttribute('aria-expanded', 'false');
  });

  /** 非流式兜底：返回完整回答文本。counted = 流式那次服务端是否已受理（受理过才算「已计入」，否则必须重新检查并占用额度） */
  async function sendSync(text, target, counted) {
    const d = await api('ai', 'send_sync',
      { content: text, fallback: counted ? 1 : 0, model: selModel, think: thinkOn ? 1 : 0 },
      { timeout: 180000, silent: true });
    const p = aiParts(target);
    if ((d.flow || []).length) {
      d.flow.forEach(it => {
        if (!it) { return; }
        if (it.t === 'think') { const el = addThink(p.flow); if (el) { thinkAppend(el, it.v || ''); thinkSettle(el); } }
        else if (it.t === 'tool') { addToolCall(p.flow, it.action || ''); resolveTool(p.flow, { ok: it.ok !== false, summary: it.summary || '' }); }
      });
    } else {
      (d.tools || []).forEach(t => { addToolCall(p.cards, t.action); resolveTool(p.cards, t); });
      /* 旧格式：先补思考块（多轮就有多段） */
      (d.thinks || []).forEach(t => { const el = addThink(p.thinks); thinkAppend(el, t); thinkSettle(el); });
    }
    return d.text || '';
  }

  async function send() {
    if (controller) { controller.abort(); return; }        // 生成中 → 本次点击为「停止」
    const text = input.value.trim();
    if (!text) { return; }
    input.value = '';
    if (aiCnt) { aiCnt.textContent = '0/2000'; }
    input.style.height = 'auto';
    const mineEl = aiMsg('mine', text);
    stream.appendChild(mineEl);
    toBottom(stream);

    const bubble = aiMsg('them', '');
    stream.appendChild(bubble);
    const target = bubble.querySelector('.bubble');
    aiParts(target);
    let firstChunk = true;
    let gotAny = false;        // 是否已收到可见内容
    let gotDone = false;       // 服务端是否正常收尾
    let stopped = false;       // 用户主动停止
    let gateError = null;      // 被闸门拦下（额度用尽 / 登录态失效）：这一条根本没发出去
    let streamAccepted = false;// 服务端是否受理了本次流式（决定降级重放要不要重算额度）
    let lastUsage = null;
    let errHtml = '';          // 本轮错误提示（人话 + 编号），重绘时随末尾一起输出
    toBottom(stream);

    window.__aiBusy = true;
    controller = new AbortController();
    setSendState(true);

    // 首字守卫：15s 无任何输出 → 中断并转非流式
    const idleTimer = setTimeout(() => { if (!gotAny && controller) { controller.abort(); } }, 15000);

    try {
      const resp = await fetch(API_BASE + '/ai?action=send', {
        signal: controller.signal,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'text/event-stream',
          'Authorization': 'Bearer ' + state.token,
          'X-Token': state.token,
          'X-CSRF-Token': state.csrf,
        },
        body: JSON.stringify({ content: text, model: selModel, think: thinkOn ? 1 : 0 }),
        credentials: 'same-origin',
      });
      if (!resp.ok || !resp.body) {
        /* 闸门被拒（额度用尽 / 登录态失效 …）：这是「不许发」，不是「通道坏了」。
           必须原样报出原因，并且绝不转非流式重发 —— 否则超额也能照发出去。 */
        let why = t('流式通道不可用');
        try { const j = await resp.json(); if (j && j.msg) { why = j.msg; } } catch (e2) {}
        const err = new Error(why);
        err.gate = true;
        throw err;
      }
      streamAccepted = true;     // 服务端已受理：这次的降级才是「已计入额度」的重放

      rawText = ''; tailHtml = ''; lastPaint = 0; curThink = null;
      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      while (true) {
        const r = await reader.read();
        if (r.done) { break; }
        buf += decoder.decode(r.value, { stream: true });
        let idx;
        while ((idx = buf.indexOf('\n\n')) >= 0) {
          const chunk = buf.slice(0, idx);
          buf = buf.slice(idx + 2);
          const line = chunk.trim();
          if (line.indexOf('data:') !== 0) { continue; }
          let ev;
          try { ev = JSON.parse(line.slice(5).trim()); } catch (e) { continue; }

          if (ev.delta) {
            const p = aiParts(target);
            if (firstChunk) { p.text.textContent = ''; firstChunk = false; closeThinks(target); curThink = null; }
            rawText += ev.delta;
            gotAny = true;
            const now = Date.now();
            if (now - lastPaint > 80) {              // 节流：约 12fps 重绘
              lastPaint = now;
              paintAi(target, rawText, tailHtml);
              if (atBottom(stream)) { toBottom(stream); }
            }
          }
          if (ev.think_start) {
            curThink = addThink(aiParts(target).flow);
          }
          if (ev.think) {
            const p = aiParts(target);
            if (!curThink || !curThink.parentNode) { curThink = addThink(p.flow); }
            thinkAppend(curThink, ev.think);
            gotAny = true;
            if (atBottom(stream)) { toBottom(stream); }
          }
          if (ev.tool_call) {
            const p = aiParts(target);
            addToolCall(p.flow, ev.tool_call.action || '');
            gotAny = true;
            toBottom(stream);
          }
          if (ev.tool_result) {
            resolveTool(aiParts(target).flow, ev.tool_result);
            toBottom(stream);
          }
          if (ev.error) {
            errHtml = '<div class="ai-err"><span>' + esc(ev.error) + '</span>'
              + ' <button class="link" data-ai-retry>' + t('重试') + '</button></div>';
            gotAny = true;
            paintAi(target, rawText, tailHtml + errHtml);
            if (atBottom(stream)) { toBottom(stream); }
          }
          if (ev.done) { gotDone = true; paintAi(target, rawText, tailHtml + errHtml); }
          if (ev.usage && ev.usage.total_tokens) { lastUsage = ev.usage; }
        }
      }
    } catch (e) {
      if (e && e.name === 'AbortError') {
        if (!gotAny) {
          stopped = true;
          aiParts(target).text.innerHTML = '<span class="recall">已停止生成</span>';
        }
        // 已有内容的中断 → 交给下面的非流式补齐
      } else if (e && e.gate) {
        gateError = e;           // 被闸门拦下：不做任何兜底
      }
      // 其它网络异常同样走补齐
    } finally {
      clearTimeout(idleTimer);
      controller = null;
      setSendState(false);
    }

    if (gateError) {
      /* 被闸门拦下：这一条根本没发出去，界面不该留下痕迹，内容还给用户 */
      if (mineEl && mineEl.parentNode) { mineEl.parentNode.removeChild(mineEl); }
      bubble.remove();
      input.value = text;
      if (aiCnt) { aiCnt.textContent = text.length + '/2000'; }
      toast(gateError.message, 'err');
    } else if (!stopped && !gotDone) {
      // 未正常收尾（被主机掐断 / 无输出 / 中途断流）→ 非流式补齐完整回答
      try {
        const resSync = await sendSync(text, target, streamAccepted);
        const p = aiParts(target);
        if (resSync) { p.text.innerHTML = renderAiRich(resSync); }
        else if (!gotAny) { p.text.textContent = t('（无内容返回，请稍后重试）'); }
      } catch (e) {
        const p = aiParts(target);
        if (gotAny) {
          p.text.insertAdjacentHTML('beforeend',
            ` <span class="tiny" style="color:var(--danger)">· 回答中断</span> <button class="link" id="aiRetry">重试</button>`);
          const rb = p.text.querySelector('#aiRetry');
          if (rb) rb.addEventListener('click', () => { p.text.textContent = ''; rawText = ''; tailHtml = ''; sendAgain(text, target); });
        } else {
          p.text.innerHTML = `<span style="color:var(--danger)">${esc(e.message || t('发送失败'))}</span>`
            + ' <button class="link" id="aiRetry2">重试</button>';
          const rb = p.text.querySelector('#aiRetry2');
          if (rb) rb.addEventListener('click', () => { p.text.textContent = ''; rawText = ''; tailHtml = ''; sendAgain(text, target); });
        }
      }
    }

    const errBtn = target.querySelector('[data-ai-retry]');
    if (errBtn) {
      errBtn.addEventListener('click', () => {
        const p = aiParts(target);
        p.flow.innerHTML = '';
        rawText = ''; tailHtml = ''; errHtml = '';
        p.text.innerHTML = '';
        sendAgain(text, target);
      });
    }
    if (lastUsage && usageNow) { usageNow.textContent = t('本次 ') + Number(lastUsage.total_tokens) + ' tokens'; }
    window.__aiBusy = false;
    toBottom(stream);
  }

  /** 重试（复用气泡，仅补一次非流式结果） */
  async function sendAgain(text, target) {
    try {
      const resAgain = await sendSync(text, target);
      aiParts(target).text.innerHTML = resAgain ? renderAiRich(resAgain) : t('（无内容返回）');
    } catch (e) {
      aiParts(target).text.innerHTML = `<span style="color:var(--danger)">${esc(e.message || t('发送失败'))}</span>`;
    }
    toBottom(stream);
  }

  sendBtn.addEventListener('click', send);
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
  });
  input.addEventListener('input', () => {
    input.style.height = 'auto';
    input.style.height = Math.min(108, input.scrollHeight) + 'px';
    if (aiCnt) { aiCnt.textContent = input.value.length + '/2000'; }
  });
  input.addEventListener('focus', () => requestAnimationFrame(() => toBottom(stream)));

  // 清空对话：清空后从服务端重新拉取，确保界面与库一致
  body.querySelector('#clearAi').addEventListener('click', async () => {
    if (!(await dialog(t('清空对话'), t('将删除你与 AI 的全部聊天记录，不可恢复。确认？'), t('清空'), { danger: true }))) { return; }
    try {
      await api('ai', 'clear');
      if (usageNow) { usageNow.textContent = ''; }
      await loadHistory();
      toast('已清空对话记录');
    } catch (e) { toast(e.message, 'err'); }
  });

  // AI 输入区表情面板
  const emojiBtnAi = body.querySelector('#emojiBtnAi');
  if (emojiBtnAi) {
    emojiBtnAi.addEventListener('click', async () => {
      if (!picker.hidden && picker.dataset.kind === 'emoji') { picker.hidden = true; return; }
      await mountEmojiPicker(picker, input);
    });
  }

  await loadEmoji();
  await loadHistory();
  await loadState();
}

/** AI 消息气泡 */
function aiMsg(side, text, oid, meta) {
  const el = document.createElement('div');
  el.className = 'msg' + (side === 'mine' ? ' mine' : '');
  const who = side === 'mine' ? esc(state.username) : t('AI 助手');
  const avatar = side === 'mine'
    ? '<img src="' + esc(state.avatar || '') + '" alt="" draggable="false" style="user-select:none">'
    : '<span class="ai-av ic-slot" data-ic="user.avatar"><svg viewBox="0 0 24 24"><path d="M12 3l1.9 4.6L18.5 9.5 13.9 11.4 12 16l-1.9-4.6L5.5 9.5l4.6-1.9z"/><path d="M18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9z"/></svg></span>';
  el.innerHTML = `
    <span class="av">${avatar}</span>
    <span class="bubble-wrap">
      <span class="who">${who}</span>
      <div class="bubble"></div>
    </span>`;
  const bubble = el.querySelector('.bubble');
  /* 有 meta：按当时真实先后还原（思考与工具交错），旧数据回退到「先思考后工具」 */
  const hasFlow = !!(meta && meta.flow && meta.flow.length);
  if (meta && (hasFlow || (meta.thinks && meta.thinks.length) || (meta.cards && meta.cards.length))) {
    const flow = document.createElement('div');
    flow.className = 'ai-flow';
    if (hasFlow) {
      meta.flow.forEach(it => {
        if (!it) { return; }
        if (it.t === 'think') {
          const ti = addThink(flow);
          if (ti) { thinkAppend(ti, it.v || ''); thinkSettle(ti); }
        } else if (it.t === 'tool') {
          addToolCall(flow, it.action || '');
          resolveTool(flow, { ok: it.ok !== false, summary: it.summary || '' });
        }
      });
    } else {
      (meta.thinks || []).forEach(t => {
        const ti = addThink(flow);
        if (ti) { thinkAppend(ti, t); thinkSettle(ti); }
      });
      (meta.cards || []).forEach(c => {
        addToolCall(flow, c.action || '');
        resolveTool(flow, { ok: c.ok !== false, summary: c.summary || '' });
      });
    }
    bubble.appendChild(flow);
    const tx = document.createElement('div');
    tx.className = 'ai-text';
    tx.innerHTML = renderAiRich(text);
    bubble.appendChild(tx);
  } else {
    bubble.innerHTML = renderAiRich(text);
  }
  return el;
}

/* ========== pages/mine.js ========== */
/**
 * 我的页：个人信息 / AI 用量 / IP 与访问记录 / 设置 / 控制面板入口
 */







/* 管理入口按钮图标（内联 SVG，避免额外依赖） */
const G_ICON = 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm9 4l-2 1.5.3 2.5-2 1-1.8-1.8-2.3.8L12 18l-1.2-2-2.3-.8L6.7 17l-2-1 .3-2.5L3 12l2-1.5L4.7 8l2-1 1.8 1.8 2.3-.8L12 6l1.2 2 2.3.8L17.3 7l2 1-.3 2.5L21 12z';
const S_ICON = 'M12 2 4 5.2v5.9c0 4.7 3.3 8.8 8 10.9 4.7-2.1 8-6.2 8-10.9V5.2L12 2z';

/** 配额上限展示（数据缺失时返回空串，不显示占位符） */
function limit(key, d) {
  const n = d && d.quota && d.quota.limits ? Number(d.quota.limits[key]) : 0;
  return n > 0 ? ' / ' + n : '';
}

async function renderMine(container) {
  if (state.role === 'guest') {
    container.innerHTML = `
      <div class="card">
        <div class="profile-head">
          <span class="av" data-ic="user.avatar">${avatarImg('guest')}</span>
          <div><div class="name">游客</div><div class="tiny">当前为游客模式</div></div>
        </div>
        <p class="muted tiny">游客可浏览榜单与世界对话；登录后可评论、点赞、使用 AI 对话。</p>
        <button class="btn" id="goLogin" style="width:100%;margin-top:10px">${IC('user.login', 'ico-sm')}<span>登录 / 注册</span></button>
        <button class="btn-ghost" id="goQrLogin" style="width:100%;margin-top:8px">${t('扫码登录')} · ${t('用已登录的手机扫一扫')}</button>
      </div>
      <div class="card">
        <div class="card-title">外观设置</div>
        <div id="guestAppearance"></div>
      </div>
      <div class="card">
        <div class="card-title">内容屏蔽</div>
        <div id="guestBlock"></div>
      </div>
      <div class="card">
        <div class="card-title">搜索</div>
        <div id="guestSearchAi"></div>
      </div>`;
    container.querySelector('#goLogin').addEventListener('click', () => navigate('#/login'));
    container.querySelector('#goQrLogin').addEventListener('click', () => navigate('#/login?tab=qr'));
    mountAppearance(container.querySelector('#guestAppearance'));
    mountBlockList(container.querySelector('#guestBlock'), true);
    mountSearchAi(container.querySelector('#guestSearchAi'), true);
    return;
  }

  let d;
  try { d = await api('profile', 'info'); }
  catch (e) { container.innerHTML = `<div class="empty">${IC('state.error')}<p>${esc(e.message)}</p></div>`; return; }

  const isAdmin = isAdminish();
  const s = d.settings || {};
  const loadUapisQuota = function () {
    if (!isAdmin) { return; }
    api('admin', 'uapis_quota').then(function (r) {
      const el = container.querySelector('#uapiQuota');
      if (!el) { return; }
      const spent = (r && r.spent) || 0;
      const hdr = (r && r.headers) || {};
      const keys = Object.keys(hdr).filter(function (k) { return /remaining|credit|quota|limit/i.test(k); });
      const rem = keys.map(function (k) { return k + '=' + hdr[k]; }).join(' · ');
      el.innerHTML = '<div>本月本站已用：<b>' + spent + '</b> 积分</div>'
        + '<div class="tiny muted" style="margin-top:4px">'
        + (rem ? '平台返回：' + esc(rem) : '平台未返回余额，仅本站记账') + '</div>'
        + '<div class="tiny muted">最近更新：' + esc((r && r.headers_at) || '—') + '</div>';
    }).catch(function () {
      const el = container.querySelector('#uapiQuota');
      if (el) { el.textContent = '额度信息暂时不可用'; }
    });
  };
  loadUapisQuota();

  container.innerHTML = `
    <div class="card">
      <div class="profile-head">
        <span class="av" data-ic="user.avatar">${avatarImg(d.username, d.avatar)}</span>
        <div>
          <div class="name">${userName(d.username, d.role)}<button class="link name-edit" id="renameBtn" title="${t('改名')}" aria-label="${t('改名')}">${IC('action.edit', 'ico-xs')}</button></div>
          <div class="tiny">${isAdmin ? IC('user.verified', 'ico-xs') + (d.role === 'subadmin' ? '副管理员账号' : t('管理员账号')) : (t('注册于 ') + esc(d.registered_at || ''))}</div>
        </div>
      </div>
      <div class="scan-entry">
        <button class="btn-ghost btn-sm" id="scanBtn">${t('扫一扫')}</button>
        <span class="tiny muted">${t('扫描另一台设备上的登录二维码')}</span>
      </div>
      <div class="uid-row">
        <div class="uid-left">
          <div class="tiny">我的 UID</div>
          <div class="uid8${d.uid8_babao ? ' babao' : ''}">${esc(d.uid8 || '—')}</div>
        </div>
        <button class="btn-ghost btn-sm" id="copyUid">复制</button>
      </div>
      <div class="tiny" style="margin-top:6px">由账号经可逆算法唯一生成${d.uid8_babao ? ' · 管理身份专用豹子号' : ''}，可据此反查账号</div>
      <div class="uid-row" style="margin-top:12px">
        <div class="uid-left">
          <div class="tiny">${t('绑定邮箱')}</div>
          <div class="email-value">
            <img class="mail-icon" id="emailIcon" alt="" hidden draggable="false">
            <div class="uid8" id="emailVal" style="font-size:16px;letter-spacing:0">未绑定</div>
          </div>
        </div>
        <button class="btn-ghost btn-sm" id="bindEmail">绑定邮箱</button>
      </div>
      <div class="tiny" style="margin-top:6px">绑定后可用「邮箱 + 验证码」登录，也可用邮箱 + 密码登录；一个邮箱只能绑定一个账号。</div>
      <div class="uid-row" style="margin-top:12px">
        <div class="uid-left">
          <div class="tiny">${t('登录双重验证')}</div>
          <div class="uid8" id="twofaVal" style="font-size:16px;letter-spacing:0">未开启</div>
        </div>
        <button class="btn-ghost btn-sm" id="twofaBtn">开启</button>
      </div>
      <div class="tiny" style="margin-top:6px">开启后登录要多一步：密码通过之后还要输入邮箱验证码。需要先绑定邮箱。</div>
      ${isAdmin ? '<div class="adm-actions">'
        + '<button type="button" class="adm-btn" id="panelBtn">'
        +   '<span class="ic-slot" data-ic="nav.admin"><svg viewBox="0 0 24 24" class="ic"><path d="' + G_ICON + '"/></svg></span><span>控制面板</span>'
        + '</button>'
        + '<button type="button" class="adm-btn" id="monitorBtn">'
        +   '<span class="ic-slot" data-ic="nav.monitor"><svg viewBox="0 0 24 24" class="ic"><path d="' + S_ICON + '"/></svg></span><span>异常监测</span>'
        + '</button>'
        + '</div>' : ''}
    </div>

    ${isAdmin ? `<div class="card">
      <div class="card-title">UAPI 额度<span class="cap-hint">只读</span></div>
      <div id="uapiQuota" class="tiny muted">加载中…</div>
    </div>` : ''}

    <div class="card">
      <div class="card-title">${t('登录设备')}<span class="cap-hint">${t('最多 3 台同时在线')}</span></div>
      <div id="devList" class="dev-list"><div class="tiny muted">${t('加载中…')}</div></div>
      <div class="dev-foot">
        <button class="btn-ghost btn-sm" id="devSwitch">${t('切换账号')}</button>
      </div>
      <div class="tiny muted" style="margin-top:8px">${t('新设备想登录？在它上面打开本站 → 登录页 →「扫码登录」，再用本机扫一扫。')}</div>
    </div>

    <div class="card">
      <div class="card-title">AI 用量</div>
      <div class="stat-grid">
        <div class="stat-box"><div class="k">累计 tokens</div><div class="v">${d.usage ? d.usage.tokens : 0}</div></div>
        <div class="stat-box"><div class="k">调用次数</div><div class="v">${d.usage ? d.usage.calls : 0}</div></div>
        <div class="stat-box"><div class="k">今日 tokens</div><div class="v">${d.usage ? d.usage.today : 0}<i class="cap">${limit('daily_tokens', d)}</i></div></div>
        <div class="stat-box"><div class="k">本月 tokens</div><div class="v">${d.usage ? d.usage.month : 0}<i class="cap">${limit('monthly_tokens', d)}</i></div></div>
      </div>
      ${d.checkin ? `
      <div class="checkin-row">
        <div>
          <div class="ck-big">连续签到 ${d.checkin.streak} 天</div>
          <div class="tiny">${d.checkin.unlimited ? '管理员额度无上限，签到仅记录连续天数' : '每日签到：当日 AI 额度 +1000 · 每连续满 7 天：本月额度 +100000'}</div>
        </div>
        <button class="btn" id="checkinBtn"${d.checkin.today ? ' disabled' : ''}>${d.checkin.today ? '已签到' : t('签到')}</button>
      </div>` : ''}
      ${isAdmin ? '<div id="top3" style="margin-top:12px"></div>' : ''}
    </div>

    <div class="card">
      <div class="card-title">AI 免费模型</div>
      <div class="stat-grid">
        <div class="stat-box"><div class="k">可选模型</div><div class="v" id="aiModelCount">—</div></div>
        <div class="stat-box"><div class="k">我的今日次数</div><div class="v" id="aiUserQuota">—</div></div>
        <div class="stat-box"><div class="k">全站剩余</div><div class="v" id="aiSiteQuota">—</div></div>
        <div class="stat-box"><div class="k">列表更新于</div><div class="v" id="aiRefreshed">—</div></div>
      </div>
      <div class="tiny muted" style="margin-top:8px">免费模型按次数计：每人每天 2 次、全站每天 50 次；其余情况按 token 额度。</div>
    </div>

    ${isAdmin ? '' : `
    <div class="card">
      <div class="card-title">我的 IP 信息</div>
      <div class="visit-row"><span>脱敏 IP</span><span>${esc(d.ip ? d.ip.masked : '')}</span></div>
      <div class="visit-row"><span>归属地</span><span>${esc(d.ip ? d.ip.location : '')}</span></div>
      <div class="visit-row"><span>运营商</span><span>${esc(d.ip ? d.ip.isp : '')}</span></div>
      <div class="setting-row">
        <span>记录访问信息</span>
        <button class="switch" id="swIp" role="switch" aria-checked="${Number(s.ip_record) === 1}"></button>
      </div>
    </div>

    <div class="card">
      <div class="card-title">访问记录</div>
      <div id="visitList"><div class="skeleton" style="height:40px"></div></div>
    </div>`}

    <div class="card">
      <div class="card-title">外观设置</div>
      <div id="appearance"></div>
    </div>

    <div class="card">
      <div class="card-title">${IC('theme.lang')}语言</div>
      <div id="langSet"></div>
    </div>

    <div class="card">
      <div class="card-title">内容屏蔽</div>
      <div id="blockWrap"></div>
    </div>

    <div class="card">
      <div class="card-title">搜索</div>
      <div id="searchAiSet"></div>
    </div>

    <div class="card">
      <div class="setting-row">
        <span>消息网页通知</span>
        <button class="switch" id="swNotify" role="switch" aria-checked="${Number(s.notify) === 1}"></button>
      </div>
    </div>

    <div class="card">
      <div class="card-title">${t('条款与说明')}</div>
      <div class="setting-row" data-go="#/doc/用户协议" style="cursor:pointer"><span>${t('用户协议')}</span><span class="muted">›</span></div>
      <div class="setting-row" data-go="#/doc/隐私政策" style="cursor:pointer"><span>${t('隐私政策')}</span><span class="muted">›</span></div>
      <div class="setting-row" data-go="#/about" style="cursor:pointer"><span>${t('关于')}</span><span class="muted">›</span></div>
    </div>

    <button class="btn-ghost" id="logoutBtn" style="width:100%;margin-bottom:16px">${IC('user.logout', 'ico-sm')}<span>${t('退出登录')}</span></button>
  `;

  /* 条款与说明：用户协议 / 隐私政策 / 关于 */
  Array.prototype.forEach.call(container.querySelectorAll('[data-go]'), function (row) {
    row.addEventListener('click', function () {
      const to = row.getAttribute('data-go');
      if (to) { navigate(to); }
    });
  });

  mountDevices(container);

  /* AI 免费模型额度卡片：独立拉取，失败静默（不影响页面其它部分） */
  (async () => {
    try {
      const q = await api('ai', 'models', null, { silent: true, timeout: 40000 });
      const set = (sel, v) => { const el = container.querySelector(sel); if (el) { el.textContent = v; } };
      set('#aiModelCount', String((q.models || []).length));
      set('#aiSiteQuota', q.site.remaining + ' / ' + q.site.limit);
      if (q.unlimited) { set('#aiUserQuota', '无限制'); }
      else { set('#aiUserQuota', q.user.used + ' / ' + q.user.limit); }
      set('#aiRefreshed', q.refreshed_at || '—');
    } catch (e) { /* 静默 */ }
  })();

    /* 改名：正式功能，直接提交（后端另有每小时次数限制与内容校验） */
    const renBtn = container.querySelector('#renameBtn');
    if (renBtn) {
      renBtn.addEventListener('click', async () => {
        const v = await prompt_(t('改名'),
          t('2~64 个字符，不能含换行或装饰字符；改名后立刻生效。'),
          t('保存'), d.username);
        if (v === null) { return; }
        const name = String(v).trim();
        if (!name) { toast(t('用户名不能为空'), 'err'); return; }
        if (name === d.username) { toast(t('名字没有变化')); return; }
        let r = null;
        try {
          r = await api('auth', 'rename', { username: name });
        } catch (e) {
          toast(String((e && e.message) || t('改名失败')), 'err');
          return;
        }
        if (!r) { return; }
        state.username = r.username || name;
        toast(t('已改名为「') + state.username + '」');
        setTimeout(() => location.reload(), 500);
      });
    }
  if (isAdmin) {
    const panelBtn = container.querySelector('#panelBtn');
    if (panelBtn) { panelBtn.addEventListener('click', () => navigate('#/panel')); }
    const monBtn = container.querySelector('#monitorBtn');
    if (monBtn) { monBtn.addEventListener('click', () => navigate('#/monitor')); }
    const scanBtn = container.querySelector('#scanBtn');
    if (scanBtn) { scanBtn.addEventListener('click', () => scanQrLogin()); }

    const copyBtn = container.querySelector('#copyUid');
    if (copyBtn) copyBtn.addEventListener('click', async () => {
      const v = String(d.uid8 || '');
      if (!v) { toast('暂无 UID', 'err'); return; }
      try {
        await navigator.clipboard.writeText(v);
        toast('已复制 UID：' + v);
      } catch (e) {
        // 兜底：剪贴板不可用时显示可选中文本
        toast('UID：' + v);
      }
    });
    /* 邮箱：拉一次状态，按是否已绑定决定按钮文案 */
    (function () {
      const val = container.querySelector('#emailVal');
      const btn = container.querySelector('#bindEmail');
      const icon = container.querySelector('#emailIcon');
      if (!val || !btn) { return; }
      let bound = '', grav = '';
      const paint = function () {
        val.textContent = bound || t('未绑定');
        val.style.opacity = bound ? '1' : '.6';
        btn.textContent = bound ? t('更换') : t('绑定邮箱');
        if (icon) {
          if (bound && grav) { icon.src = grav; icon.hidden = false; }
          else { icon.hidden = true; icon.removeAttribute('src'); }
        }
      };
      if (icon) {
        icon.addEventListener('error', function () { icon.hidden = true; });
      }
      api('account', 'email_state').then(function (r) {
        bound = (r && r.masked) || '';
        grav = (r && r.gravatar) || '';
        if (r && r.ready === false) { btn.disabled = true; btn.textContent = '暂未开放'; }
        paint();
      }).catch(function () { paint(); });
      btn.addEventListener('click', function () {
        bindEmailDialog(!!bound, function (masked) {
          bound = masked || '';
          if (!bound) { grav = ''; }
          paint();
          /* 解绑会强制关闭双重验证，这里把开关状态重新对齐 */
          api('account', 'twofa_state').then(function (r) {
            tfOn = !!(r && r.enabled);
            paintTf();
          }).catch(function () {});
        });
      });

      /* 双重验证开关：与邮箱联动 —— 没绑邮箱时按钮直接指向绑定 */
      const tfVal = container.querySelector('#twofaVal');
      const tfBtn = container.querySelector('#twofaBtn');
      let tfOn = false;
      const paintTf = function () {
        tfVal.textContent = tfOn ? t('已开启') : t('未开启');
        tfVal.style.opacity = tfOn ? '1' : '.6';
        tfBtn.textContent = tfOn ? t('关闭') : t('开启');
      };
      api('account', 'twofa_state').then(function (r) {
        tfOn = !!(r && r.enabled);
        paintTf();
      }).catch(function () { paintTf(); });
      tfBtn.addEventListener('click', function () {
        if (!tfOn && !bound) { toast(t('请先绑定邮箱，再开启双重验证'), 'err'); return; }
        twofaDialog(tfOn, function (on) { tfOn = on; paintTf(); });
      });
    })();
    loadTop3(container.querySelector('#top3'));
  }

/* ---------------- 登录设备 ----------------
 * 左：设备类型图标；中：浏览器名 + 品牌·内核（+ 指纹）；右：一键登出。
 * 风险三级：黄=命中一条判据，橙=两条，红=三条。
 *   判据 1 用过多个网段（IP 跨度大）
 *   判据 2 登录后一直没有前端痕迹
 *   判据 3 登录后一直没有任何操作
 */
const DEV_TYPE = {
  desktop: ['monitor', '电脑'], mobile: ['phone', '手机'], tablet: ['tablet', '平板'],
  tv: ['tv', '电视'], car: ['car', '车机'], kimi: ['kimi', 'Kimi App']
};
const DEV_RISK = { yellow: '需留意', orange: '可疑', red: '高危' };

function devIcon(slot) {
  return '<svg viewBox="0 0 24 24" class="ic"><path d="' + (I[slot] || '') + '"/></svg>';
}

function devRowHtml(it) {
  const meta = DEV_TYPE[it.type] || DEV_TYPE.desktop;
  const name = it.type === 'kimi' ? 'Kimi App WebView' : (it.browser || t('未知浏览器'));
  const sub = [it.brand, it.kernel].filter(Boolean).join(' · ');
  const fp = it.fp ? '指纹 ' + esc(it.fp) : '';
  const risk = DEV_RISK[it.risk]
    ? '<span class="dev-risk rk-' + it.risk + '" title="' + esc((it.risk_why || []).join('、')) + '">'
      + esc(t(DEV_RISK[it.risk])) + '</span>'
    : '';
  const why = (it.risk_why && it.risk_why.length)
    ? '<div class="dev-why">' + (it.risk_why || []).map(function (w) { return esc(w); }).join(' · ') + '</div>'
    : '';
  return '<div class="dev-row">'
    + '<span class="dev-ic" title="' + esc(t(meta[1])) + '">' + devIcon(meta[0]) + '</span>'
    + '<div class="dev-main">'
    +   '<div class="dev-name">' + esc(name)
    +     (it.is_current ? '<span class="dev-cur dev-self">' + t('本机') + '</span>' : '')
    +     (it.state === 'recent'
            ? '<span class="dev-cur dev-idle">' + t('最近活跃') + '</span>'
            : '<span class="dev-cur dev-on">' + t('在线') + '</span>')
    +     risk + '</div>'
    +   '<div class="dev-sub">' + esc(sub || t(meta[1])) + (fp ? ' · ' + fp : '') + '</div>'
    +   why
    + '</div>'
    + '<div class="dev-acts">'
    +   '<button class="btn-ghost btn-sm" data-dswitch="' + it.id + '">' + t('切换') + '</button>'
    +   (it.is_current
           ? '<span class="dev-self-tip tiny muted">' + t('当前设备') + '</span>'
           : '<button class="btn-ghost btn-sm dev-out" data-dlogout="' + it.id + '">' + t('登出') + '</button>')
    + '</div>'
    + '</div>';
}

async function mountDevices(container) {
  const box = container.querySelector('#devList');
  if (!box) { return; }
  let d;
  try {
    d = await api('device', 'list', null, { silent: true, retry: false });
  } catch (e) {
    box.innerHTML = '<div class="tiny muted">' + t('设备列表暂时取不到') + '</div>';
    return;
  }
  const list = (d && d.devices) || [];
  if (!list.length) {
    box.innerHTML = '<div class="tiny muted">' + t('暂无设备记录') + '</div>';
  } else {
    box.innerHTML = list.map(devRowHtml).join('');
    box.querySelectorAll('[data-dlogout]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        const id = Number(btn.getAttribute('data-dlogout'));
        if (!(await dialog(t('下线设备'), t('登出后该设备需要重新登录，确定让它下线？'), t('登出')))) { return; }
        btnLoading(btn, true);
        try {
          await api('device', 'logout', { id: id });
          toast(t('已下线'));
          mountDevices(container);
        } catch (e) {
          toast(e.message || '操作失败', 'err');
          btnLoading(btn, false);
        }
      });
    });
    box.querySelectorAll('[data-dswitch]').forEach(function (btn) {
      const id = Number(btn.getAttribute('data-dswitch'));
      const row = list.filter(function (x) { return Number(x.id) === id; })[0];
      if (!row) { return; }
      btn.addEventListener('click', function () {
        switchAccountDialog(row, async function (isCurrent) {
          if (isCurrent) {
            /* 本机换号：旧令牌已作废，立刻用旧令牌领回新身份（领到会自行重载） */
            const got = await claimSwitchNow();
            if (!got) { setToken(''); location.hash = '#/login'; location.reload(); }
          } else {
            mountDevices(container);
          }
        });
      });
    });
  }
  const sw = container.querySelector('#devSwitch');
  if (sw) {
    sw.addEventListener('click', async function () {
      if (!(await dialog(t('本机切换账号'), t('本机将下线并回到登录页，其他设备不受影响。'), t('切换账号')))) { return; }
      try { await api('device', 'forget', null, { silent: true }); } catch (e) {}
      setToken('');
      location.hash = '#/login';
      location.reload();
    });
  }
}

/* 远程切换账号：输入目标账号与密码，由服务端把那台设备换到该账号。
   密码在这一侧校验（与正常登录同一套限速），校验通过后那台设备下一次请求
   就会领着新身份重载 —— 对方不需要任何操作，也不会影响自己的其他设备。 */
function switchAccountDialog(row, onDone) {
  const scrim = document.getElementById('dialogScrim');
  const box = document.getElementById('dialog');
  if (!scrim || !box) { return; }
  const label = [row.browser || t('未知浏览器'), row.brand].filter(Boolean).join(' · ');
  box.className = 'dialog glass';
  box.innerHTML = '<h3>' + t('切换这台设备的账号') + '</h3>'
    + '<p class="tiny muted">' + esc(label) + '　' + t('切换后它将以新账号重新加载，其他设备不受影响。') + '</p>'
    + '<div class="field"><label>' + t('目标账号') + '</label>'
    + '<input class="input" id="swUser" type="text" autocapitalize="off" autocorrect="off" autocomplete="username" placeholder="' + t('用户名 / UID / 邮箱') + '"></div>'
    + '<div class="field"><label>' + t('该账号的密码') + '</label>'
    + '<input class="input" id="swPwd" type="password" autocomplete="current-password" placeholder="' + t('请输入该账号的密码') + '"></div>'
    + '<div class="dialog-actions"><button class="btn-ghost" data-r="0">取消</button>'
    + '<button class="btn" data-r="1">' + t('切换') + '</button></div>';
  scrim.hidden = false;
  const close = function () { scrim.hidden = true; box.innerHTML = ''; scrim.onclick = null; };
  box.querySelector('[data-r="0"]').addEventListener('click', close);
  scrim.onclick = function (e) { if (e.target === scrim) { close(); } };

  const user = box.querySelector('#swUser');
  const pwd = box.querySelector('#swPwd');
  const okBtn = box.querySelector('[data-r="1"]');
  if (user) { user.focus(); }
  const submit = async function () {
    const u = (user.value || '').trim();
    const p = (pwd.value || '');
    if (!u) { toast(t('请输入目标账号'), 'err'); return; }
    if (!p) { toast(t('请输入密码'), 'err'); return; }
    btnLoading(okBtn, true);
    try {
      const r = await api('device', 'switch', { id: row.id, username: u, password: p });
      toast(t('已切换到 ') + ((r && r.to) || u));
      close();
      if (onDone) { onDone(!!row.is_current); }
    } catch (e) {
      toast(e.message || '操作失败', 'err');
      btnLoading(okBtn, false);
    }
  };
  okBtn.addEventListener('click', submit);
  [user, pwd].forEach(function (el) {
    if (!el) { return; }
    el.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
  });
}

/* 开启 / 关闭登录双重验证：需要输入当前密码确认 */
function twofaDialog(enabled, done) {
  const scrim = document.getElementById('dialogScrim');
  const box = document.getElementById('dialog');
  if (!scrim || !box) { return; }
  box.className = 'dialog glass';
  box.innerHTML = '<h3>' + (enabled ? '关闭登录双重验证' : '开启登录双重验证') + '</h3>'
    + '<p class="tiny muted">' + (enabled ? '关闭后登录只需密码，安全性会随之降低。'
        : '开启后登录要多一步：密码通过后还需输入邮箱验证码。') + '请输入当前密码确认。</p>'
    + '<div class="field"><label>' + t('密码') + '</label>'
    + '<input class="input" id="tfPwd" type="password" autocomplete="current-password" placeholder="请输入当前密码"></div>'
    + '<div class="dialog-actions"><button class="btn-ghost" data-r="0">取消</button>'
    + '<button class="btn" data-r="1">' + (enabled ? '关闭' : '开启') + '</button></div>';
  scrim.hidden = false;
  const close = function () { scrim.hidden = true; box.innerHTML = ''; scrim.onclick = null; };
  box.querySelector('[data-r="0"]').addEventListener('click', close);
  scrim.onclick = function (e) { if (e.target === scrim) { close(); } };

  const pwd = box.querySelector('#tfPwd');
  const okBtn = box.querySelector('[data-r="1"]');
  if (pwd) { pwd.focus(); }
  okBtn.addEventListener('click', async function () {
    const v = (pwd.value || '');
    if (!v) { toast(t('请输入密码'), 'err'); return; }
    btnLoading(okBtn, true);
    try {
      const r = await api('account', 'twofa_set', { on: enabled ? 0 : 1, password: v });
      toast(r && r.enabled ? '已开启登录双重验证' : '已关闭登录双重验证');
      close();
      if (done) { done(!!(r && r.enabled)); }
    } catch (e) {
      toast(e.message, 'err');
      btnLoading(okBtn, false);
    }
  });
}

/* 绑定 / 更换邮箱：弹窗上方填邮箱，下方获取并填验证码，通过即绑定 */
function bindEmailDialog(hasBound, done) {
  const scrim = document.getElementById('dialogScrim');
  const box = document.getElementById('dialog');
  if (!scrim || !box) { return; }
  box.className = 'dialog glass';
  box.innerHTML = '<h3>' + (hasBound ? t('更换绑定邮箱') : t('绑定邮箱')) + '</h3>'
    + '<p class="tiny muted">验证码两分钟内有效，只能用一次。绑定后这个邮箱可以用于登录。</p>'
    + '<div class="field"><label>' + t('邮箱') + '</label>'
    + '<input class="input" id="bdMail" type="email" inputmode="email" autocomplete="email" placeholder="you@example.com"></div>'
    + '<div class="field"><label>' + t('验证码') + '</label><div class="input-wrap">'
    + '<input class="input" id="bdCode" type="text" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="6 位数字">'
    + '<button class="icon-btn" id="bdSend" type="button" style="width:auto;padding:0 12px;font-size:13px;white-space:nowrap">' + t('获取验证码') + '</button>'
    + '</div></div>'
    + '<div class="dialog-actions"><button class="btn-ghost" data-r="0">取消</button>'
    + (hasBound ? '<button class="btn-ghost" data-r="2">' + t('解绑') + '</button>' : '')
    + '<button class="btn" data-r="1">绑定</button></div>';
  scrim.hidden = false;

  const mail = box.querySelector('#bdMail');
  const code = box.querySelector('#bdCode');
  const send = box.querySelector('#bdSend');
  const okBtn = box.querySelector('[data-r="1"]');
  let timer = null, left = 0;

  /* 解绑：不需要验证码，点一下就解；若开着双重验证会一并关闭 */
  const unBtn = box.querySelector('[data-r="2"]');
  if (unBtn) {
    unBtn.addEventListener('click', async function () {
      unBtn.disabled = true;
      try {
        const r = await api('account', 'email_unbind', {});
        toast(r && r.twofa_off ? t('邮箱已解绑，双重验证已关闭') : t('邮箱已解绑'));
        close();
        if (done) { done(''); }
      } catch (e) {
        toast(e.message, 'err');
        unBtn.disabled = false;
      }
    });
  }

  function close() {
    clearInterval(timer);
    scrim.hidden = true;
    box.innerHTML = '';
    scrim.onclick = null;
  }
  function wait(n) {
    left = n;
    clearInterval(timer);
    const tick = function () {
      if (left <= 0) { clearInterval(timer); send.disabled = false; send.textContent = t('获取验证码'); return; }
      send.disabled = true;
      send.textContent = left + ' 秒';
      left--;
    };
    tick();
    timer = setInterval(tick, 1000);
  }

  box.querySelector('[data-r="0"]').addEventListener('click', close);
  scrim.onclick = function (e) { if (e.target === scrim) { close(); } };

  send.addEventListener('click', async function () {
    const v = (mail.value || '').trim();
    if (!v) { toast(t('请填写邮箱'), 'err'); mail.focus(); return; }
    send.disabled = true;
    try {
      const lang = (function () { try { return localStorage.getItem('kimgr_lang') || 'zh'; } catch (e) { return 'zh'; } })();
      await api('account', 'email_send', { email: v, lang: lang });
      toast(t('验证码已发送'));
      wait(60);
      code.focus();
    } catch (e) {
      toast(e.message, 'err');
      send.disabled = false;
    }
  });

  okBtn.addEventListener('click', async function () {
    const v = (mail.value || '').trim();
    const c = (code.value || '').replace(/\D/g, '');
    if (!v) { toast('请填写邮箱', 'err'); return; }
    if (c.length !== 6) { toast('请输入 6 位验证码', 'err'); return; }
    btnLoading(okBtn, true);
    try {
      const r = await api('account', 'email_bind', { email: v, code: c });
      toast(r && r.old ? t('邮箱已更换') : t('邮箱已绑定'));
      close();
      if (done) { done((r && r.masked) || ''); }
    } catch (e) {
      toast(e.message, 'err');
      btnLoading(okBtn, false);
    }
  });
}

  const swIp = container.querySelector('#swIp');
  if (swIp) swIp.addEventListener('click', async () => {
    const on = swIp.getAttribute('aria-checked') === 'true' ? 0 : 1;
    swIp.setAttribute('aria-checked', on ? 'true' : 'false');
    try { await api('profile', 'settings', { ip_record: on }); state.settings.ip_record = on; toast('已保存'); }
    catch (e) { toast(e.message, 'err'); }
  });

  const swNotify = container.querySelector('#swNotify');
  if (swNotify) swNotify.addEventListener('click', async () => {
    const on = swNotify.getAttribute('aria-checked') === 'true' ? 0 : 1;
    swNotify.setAttribute('aria-checked', on ? 'true' : 'false');
    try {
      await api('profile', 'settings', { notify: on }, { silent: true });
      state.settings.notify = on;
      toast('已保存');
      if (on) { const g = await askNotifyPermission(); if (!g) toast('浏览器未授予通知权限', 'err'); }
    } catch (e) { toast(e.message, 'err'); }
  });

  mountAppearance(container.querySelector('#appearance'));
  mountLang(container.querySelector('#langSet'));
  mountBlockList(container.querySelector('#blockWrap'), false);
  mountSearchAi(container.querySelector('#searchAiSet'), false);
  loadVisits(container.querySelector('#visitList'));

  const ck = container.querySelector('#checkinBtn');   // 必须在本页容器内查找：渲染时尚未挂载到 document
  if (ck) {
    ck.addEventListener('click', async () => {
      ck.disabled = true;
      try {
        const r = await api('ai', 'checkin', {});
        const wb = Number(r.week_bonus) > 0 ? `！连续满 7 天，本月额度 +${r.week_bonus}` : '';
        toast('签到成功：当日额度 +' + r.daily_bonus + wb);
        renderMine(container);   // 刷新连续天数与配额分母
      } catch (e) {
        ck.disabled = false;
        toast(e.message, 'err');
      }
    });
  }

  container.querySelector('#logoutBtn').addEventListener('click', async () => {
    if (await dialog(t('退出登录'), t('确认退出当前账号吗？'), t('退出'))) {
      try { await api('auth', 'logout'); } catch (e) {}
      setToken('');
      /* 就地切到游客态并重绘，不整页刷新 */
      state.role = 'guest'; state.uid = 0; state.username = t('游客');
      state.settings = {}; state.avatar = '';
      /* 退出后必须重新拿到游客令牌，否则后续请求全部 401 */
      await ensureGuestSession();
      toast('已退出');
      navigate('#/rank');
    }
  });
}

/* ---------- 语言：中 / 英 / 日；文档跟随（日文看英文文档） ---------- */
function mountLang(box) {
  if (!box) { return; }
  box.innerHTML = '<div class="lang-list">' + LANGS.map(function (l) {
    return '<button type="button" class="lang-btn' + (l.k === I18N.lang ? ' on' : '')
      + '" data-lang="' + l.k + '">' + esc(l.name) + '</button>';
  }).join('') + '</div>'
    + '<div class="tiny" style="margin-top:8px">文档会跟随界面语言；日文界面下文档显示英文版。</div>';
  box.querySelectorAll('[data-lang]').forEach(function (b) {
    b.addEventListener('click', function () { setLang(b.getAttribute('data-lang')); });
  });
}

/* ---------- 外观设置（深浅色 + 主题色） ---------- */
/**
 * 内容屏蔽设置：每行一条规则，命中则收起该评论。
 * 游客写本机 localStorage，登录用户写账号设置。
 */
/** 写入皮肤 cookie（服务端据此选择加载哪份皮肤文件） */
function setSkinCookie(skin) {
  try {
    document.cookie = 'kimgr_skin=' + encodeURIComponent(skin) + '; path=/; max-age=31536000; SameSite=Lax';
  } catch (e) {}
}

/** 搜索结果页 AI 总结开关：登录用户写账号设置，游客写本机偏好 */
function mountSearchAi(box, isGuest) {
  if (!box) { return; }
  const cur = isGuest ? getPrefs().search_ai : (state.settings || {}).search_ai;
  box.innerHTML = `
    <div class="setting-row">
      <span>搜索结果顶部的 AI 总结</span>
      <button class="switch" id="swSearchAi" role="switch" aria-checked="${Number(cur) !== 0}"></button>
    </div>
    <div class="tiny muted" style="margin-top:6px;line-height:1.6">
      开启后，搜索关键词时顶部会多出一张 AI 总结卡片；关闭则不再显示。
    </div>`;
  const sw = box.querySelector('#swSearchAi');
  sw.addEventListener('click', async () => {
    const next = sw.getAttribute('aria-checked') === 'true' ? 0 : 1;
    sw.setAttribute('aria-checked', next ? 'true' : 'false');
    if (isGuest) {
      setPrefs(Object.assign({}, getPrefs(), { search_ai: next }));
      toast('已保存到本机浏览器');
      return;
    }
    try {
      const st = await api('profile', 'settings', { search_ai: next });
      state.settings = Object.assign({}, state.settings, st || {});
      toast('已保存');
    } catch (e) {
      sw.setAttribute('aria-checked', next ? 'false' : 'true');   // 回滚，避免界面与库不一致
      toast(e.message, 'err');
    }
  });
}

function mountBlockList(box, isGuest) {
  if (!box) { return; }
  const raw = isGuest ? String(getPrefs().block_words || '') : String((state.settings || {}).block_words || '');
  box.innerHTML = `
    <div class="tiny" style="margin-bottom:8px;line-height:1.6">
      ${t('每行一条规则，命中的评论会自动收起（仅对你生效，不影响他人）。')}<br>
      ${t('普通词语：忽略大小写包含即命中；正则表达式：用斜杠包裹，例如 ')}<b>/广告|引流|私聊/i</b>${t('。')}<br>
      ${t('最多 50 条，每条不超过 100 个字符。')}
    </div>
    <textarea class="input" id="bwText" rows="4" maxlength="2000" placeholder="加微信&#10;/免费|引流|私聊/i"></textarea>
    <button class="btn" id="bwSave" style="margin-top:10px">${t('保存屏蔽规则')}</button>
    <button class="btn-ghost" id="bwClear" style="margin-top:10px;margin-left:8px">${t('清空')}</button>`;
  const ta = box.querySelector('#bwText');
  ta.value = raw;

  const save = async v => {
    if (isGuest) {
      setPrefs(Object.assign({}, getPrefs(), { block_words: v }));
      toast('已保存到本机浏览器');
    } else {
      try {
        const st = await api('profile', 'settings', { block_words: v });
        state.settings = Object.assign({}, state.settings, st || {});
        toast('已保存');
      } catch (e) { toast(e.message, 'err'); }
    }
  };

  box.querySelector('#bwSave').addEventListener('click', () => save(ta.value));
  box.querySelector('#bwClear').addEventListener('click', () => { ta.value = ''; save(''); });
}

/** 外观设置里展示的皮肤：当前的限时节日皮肤排在最前，窗口外不出现 */
/* '__tj' 是虚拟项：代表「用户导入的 JSON 主题」，与内置皮肤并列 */
function skinKeys() {
  const now = festivalNow();
  const keys = Object.keys(SKINS).filter(k => FESTIVAL_KEYS.indexOf(k) < 0);
  /* 服务端下发尚未同步时 now 可能不在 SKINS 里：不认识就不加，避免取 desc 抛错 */
  return (now && SKINS[now] ? [now] : []).concat(keys).concat(['__tj']);
}

function mountAppearance(box) {
  if (!box) return;
  const theme = state.settings.theme || 'light';
  const accent = state.settings.accent || 'blue-purple';
  const skin = document.documentElement.dataset.skin || state.settings.skin || 'glass';
  const navOn = getPrefs().nav_anim !== 0;
  box.innerHTML = `
    <div class="setting-row">
      <span>${IC('ui.theme', 'ico-sm')}深浅色</span>
      <div class="seg" style="max-width:200px" id="themeSeg">
        <button data-t="light" class="${theme === 'light' ? 'on' : ''}">${IC('theme.light', 'ico-sm')}<span>浅色</span></button>
        <button data-t="dark" class="${theme === 'dark' ? 'on' : ''}">${IC('theme.dark', 'ico-sm')}<span>深色</span></button>
        <button data-t="system" class="${theme === 'system' ? 'on' : ''}">${IC('theme.auto', 'ico-sm')}<span>跟随</span></button>
      </div>
    </div>
    <div class="setting-row" style="flex-direction:column;align-items:flex-start;gap:8px">
      <span>${IC('theme.palette', 'ico-sm')}设计风格</span>
      <div class="skin-row" id="skinRow">
        ${skinKeys().map(k => {
          if (k === '__tj') {
            const cur = (window.ThemeJSON && window.ThemeJSON.current()) || null;
            const nm = cur ? tjName(cur.name) : '';
            return `<button class="skin-card ${cur ? 'tj-on' : 'tj-add'}" data-s="__tj">
              <span class="skin-prev tj-prev" aria-hidden="true"${cur ? ` style="background:${esc(cur.accent)}"` : ''}></span>
              <b>${cur ? esc(nm) : t('导入主题')}</b>
              <span class="tiny">${cur ? esc(cur.accent) : t('选择 JSON 文件')}</span>
            </button>`;
          }
          return `<button class="skin-card ${skin === k ? 'on' : ''}" data-s="${k}">
          <span class="skin-prev p-${k}" aria-hidden="true"></span>
          <b>${esc(festName(SKINS[k]))}</b>
          <span class="tiny">${esc(t(SKINS[k] && SKINS[k].desc ? SKINS[k].desc : ''))}</span>
        </button>`;
        }).join('')}
      </div>
      <div class="tj-ops">
        <button class="btn-ghost btn-sm" type="button" id="tjImport">${t('导入文件')}</button>
        <button class="btn-ghost btn-sm" type="button" id="tjPaste">${t('粘贴 JSON')}</button>
        <button class="btn-ghost btn-sm" type="button" id="tjClear">${t('移除导入的主题')}</button>
      </div>
      <input type="file" id="tjFile" accept=".json,application/json" style="display:none">
      <div id="tjPasteBox" style="display:none;width:100%">
        <textarea id="tjText" rows="5" style="width:100%;margin:4px 0;padding:8px;border-radius:8px;border:1px solid var(--border-soft);background:var(--surface-solid);color:var(--text);font:12.5px/1.5 ui-monospace,monospace" placeholder="${t('粘贴主题 JSON（最大 1 MB）')}"></textarea>
        <button class="btn-ghost btn-sm" type="button" id="tjApply">${t('应用')}</button>
      </div>
      <div class="tiny" id="tjState">${t('未启用。可导入他人分享的主题文件，最大 1 MB。')}</div>
      <div class="tj-mine">
        <div class="tj-mine-head">
          <span>${t('我的主题')}</span>
          <span class="tiny" id="tjMineCount"></span>
        </div>
        <div id="tjMineList" class="tj-mine-list"><div class="tiny muted">${t('加载中…')}</div></div>
      </div>
    </div>
    <div class="setting-row ${FESTIVAL_KEYS.indexOf(skin) >= 0 ? 'fj-locked' : ''}" style="flex-direction:column;align-items:flex-start;gap:8px">
      <span>${t('主题色（蓝紫色 / 苹果色 / 自定义）')}</span>
      <div class="swatch-row" id="accentRow">
        <button class="swatch" data-a="blue-purple" title="${t('蓝紫')}" style="background:#7C3AED"></button>
        <button class="swatch" data-a="ios-colorful" title="${t('iOS 彩色')}" style="background:#007AFF"></button>
        <button class="swatch" data-a="custom" title="${t('自定义')}" style="background:conic-gradient(#f43f5e,#f59e0b,#22c55e,#3b82f6,#a855f7,#f43f5e)"></button>
      </div>
      <div id="customBox" hidden>
        <div class="tiny" style="margin:6px 0">${t('自定义颜色（H/S/L 微调）')}</div>
        <div class="swatch-row" style="gap:12px">
          <div class="slider" data-hsl="h" style="width:150px"><div class="rail"><div class="fill"></div><div class="knob"></div></div></div>
          <div class="slider" data-hsl="s" style="width:150px"><div class="rail"><div class="fill"></div><div class="knob"></div></div></div>
          <div class="slider" data-hsl="l" style="width:150px"><div class="rail"><div class="fill"></div><div class="knob"></div></div></div>
        </div>
        <div class="tiny" id="customHex"></div>
        <div style="display:flex;gap:8px;align-items:center;margin-top:8px">
          <input class="input" id="hexInput" placeholder="#6D3BF5" style="max-width:130px;padding:8px 10px;font-size:13px">
          <button class="btn-ghost btn-sm" id="hexApply">应用</button>
        </div>
      </div>
    </div>
    ${state.role === 'guest' ? '' : `<div class="setting-row" style="flex-direction:column;align-items:flex-start;gap:8px">
      <span>${t('头像色阶')}</span>
      <div class="seg-mini" id="avatarLevelSeg">
        ${[1,2,3,4].map(function (n) {
          const on = ((state.settings && state.settings.avatar_levels) || 2) === n;
          return '<button data-l="' + n + '" class="' + (on ? 'on' : '') + '">' + n + ' ' + t('阶') + '</button>';
        }).join('')}
      </div>
      <div class="tiny muted">${t('头像是 5×5 图案，按你的名字与 UID 生成；色阶决定用几种颜色。别人看到的也是你设定的阶数。')}</div>
    </div>`}
    <div class="setting-row">
      <span>返回动画</span>
      <div class="seg" style="max-width:200px" id="navAnimSeg">
        <button data-n="1" class="${navOn ? 'on' : ''}">开启</button>
        <button data-n="0" class="${navOn ? '' : 'on'}">关闭</button>
      </div>
    </div>
    <div class="tiny" style="margin-top:-4px;line-height:1.7">${t('开启后：界面切换有方向感，返回时上一页沿原路径滑回（从哪来回哪去），返回后恢复原来的位置与内容，不重新加载；从左边缘右滑还能跟手预览上一页。')}</div>`;

  const skinRow = box.querySelector('#skinRow');
  if (skinRow) {
    skinRow.addEventListener('click', async e => {
      const b = e.target.closest('[data-s]'); if (!b) return;
      const sk = b.dataset.s;

      /* 导入的 JSON 主题：没有就开文件选择，有就提示已在用 */
      if (sk === '__tj') {
        const cur = window.ThemeJSON && window.ThemeJSON.current();
        if (cur) { toast(t('当前正在使用「') + tjName(cur.name) + t('」')); return; }
        const f = box.querySelector('#tjFile');
        if (f) { f.click(); }
        return;
      }
      if (!SKINS[sk]) { return; }

      /* 切到内置皮肤 = 停用导入的主题（文件保留，随时可切回） */
      try { localStorage.setItem('kimgr_tjson_on', '0'); } catch (e2) {}
      if (window.ThemeJSON) { window.ThemeJSON.clear(); }

      /* 节日皮肤是限时项，不写 kimgr_skin（服务端白名单里没有它们）：
         选中它 = 清除「退出标记」；选其它皮肤 = 记为主动退出，窗口期内不再自动启用。 */
      if (FESTIVAL_KEYS.indexOf(sk) >= 0) {
        try { document.cookie = 'kimgr_skin_optout=; path=/; max-age=0'; } catch (e) {}
        toast(t('正在切换到「') + t(SKINS[sk].name) + t('」…'));
        setTimeout(() => location.reload(), 260);
        return;
      }
      try { document.cookie = 'kimgr_skin_optout=1; path=/; max-age=31536000; SameSite=Lax'; } catch (e) {}

      /* 每种风格是一份独立 CSS 文件，由内联脚本按 cookie 选择加载，
         因此切换动作 = 写 cookie（+ 同步账号偏好）→ 刷新页面。 */
      /* 选了内置皮肤就退出自定义主题：主题自带背景与图标，留着会互相打架 */
      if (sk !== '__tj' && window.ThemeJSON && window.ThemeJSON.current()) {
        window.ThemeJSON.clear();
        try { localStorage.removeItem('kimgr_tjson'); localStorage.setItem('kimgr_tjson_on', '0'); } catch (e) {}
        try { localStorage.removeItem('kimgr_tjson_row'); } catch (e) {}
      }
      setSkinCookie(sk);
      setPrefs(Object.assign({}, getPrefs(), { skin: sk }));
      if (state.role !== 'guest') {
        try { await api('profile', 'settings', { skin: sk }); state.settings.skin = sk; } catch (err) {}
      }
      skinRow.querySelectorAll('.skin-card').forEach(x => x.classList.toggle('on', x === b));
      toast(t('正在切换到「') + t(SKINS[sk].name) + t('」…'));
      setTimeout(() => location.reload(), 260);
    });
  }

  const avSeg = box.querySelector('#avatarLevelSeg');
  if (avSeg) { avSeg.addEventListener('click', async e => {
    const b = e.target.closest('[data-l]'); if (!b) return;
    const n = Number(b.dataset.l);
    if (!n || n < 1 || n > 4) return;
    try {
      await api('profile', 'settings', { avatar_levels: n });
      if (state.settings) { state.settings.avatar_levels = n; }
      box.querySelectorAll('#avatarLevelSeg button').forEach(x => x.classList.toggle('on', x === b));
      toast(t('已保存，刷新后头像更新'));
      setTimeout(() => location.reload(), 320);
    } catch (err) { toast(t('保存失败'), 'err'); }
  }); }

  box.querySelector('#navAnimSeg').addEventListener('click', e => {
    const b = e.target.closest('[data-n]'); if (!b) return;
    const on = b.dataset.n === '1';
    setPrefs(Object.assign({}, getPrefs(), { nav_anim: on ? 1 : 0 }));
    setNavAnim(on);
    box.querySelectorAll('#navAnimSeg button').forEach(x => x.classList.toggle('on', x === b));
    toast(on ? '已开启返回动画' : t('已关闭返回动画'));
  });

  box.querySelector('#themeSeg').addEventListener('click', async e => {
    const b = e.target.closest('[data-t]'); if (!b) return;
    box.querySelectorAll('#themeSeg button').forEach(x => x.classList.toggle('on', x === b));
    await saveTheme({ theme: b.dataset.t });
  });

  const row = box.querySelector('#accentRow');
  markSwatch(row, accent);
  const customBox = box.querySelector('#customBox');
  if (accent === 'custom') { customBox.hidden = false; initHsl(box); }

  row.addEventListener('click', async e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    markSwatch(row, b.dataset.a);
    customBox.hidden = b.dataset.a !== 'custom';
    if (b.dataset.a === 'custom') initHsl(box);
    await saveTheme({ accent: b.dataset.a });
  });
  bindThemeJson(box);
}

/* ---------- 主题 JSON：导入 / 粘贴 / 云同步（7 天）/ 恢复 ---------- */
function tjName(n) {
  if (!n) return '';
  const L = (document.documentElement.lang || 'zh').slice(0, 2);
  return n[L] || n.zh || n.en || n.ja || '';
}

function bindThemeJson(box) {
  const TJ = window.ThemeJSON;
  if (!TJ || !box) return;
  const stateEl = box.querySelector('#tjState');
  const fileEl = box.querySelector('#tjFile');
  const pasteBox = box.querySelector('#tjPasteBox');
  const textEl = box.querySelector('#tjText');
  const listEl = box.querySelector('#tjMineList');
  const countEl = box.querySelector('#tjMineCount');

  const show = () => {
    const clr = box.querySelector('#tjClear');
    const c = TJ.current();
    if (clr) { clr.style.display = c ? '' : 'none'; }
    /* 皮肤列表里的那张卡片跟着变：名字、主色点、选中态 */
    const cards = box.querySelectorAll('#skinRow .skin-card');
    const card = cards.length ? cards[cards.length - 1] : null;
    if (card && card.getAttribute('data-s') === '__tj') {
      const b = card.querySelector('b');
      const tin = card.querySelector('.tiny');
      const prev = card.querySelector('.tj-prev');
      if (b) { b.textContent = c ? tjName(c.name) : t('导入主题'); }
      if (tin) { tin.textContent = c ? c.accent : t('选择 JSON 文件'); }
      if (prev) { prev.style.background = c ? c.accent : ''; }
      card.classList.toggle('tj-on', !!c);
      card.classList.toggle('tj-add', !c);
    }
    if (!stateEl) return;
    if (!c) {
      stateEl.textContent = t('未启用。可导入他人分享的主题文件，最大 1 MB。');
      return;
    }
    const f = c.force === 'auto' ? t('不强制明暗') : (c.force === 'dark' ? t('强制深色') : t('强制浅色'));
    stateEl.textContent = t('已启用') + '：' + tjName(c.name) + '（' + c.accent + ' · '
      + c.layers + t(' 层背景') + ' · ' + c.icons + t(' 个图标') + ' · ' + f + '）';
  };
  show();

  /* ---------- 我的主题：云端最多 10 份，可就地切换 ---------- */
  let mineItems = [];
  const curRow = () => {
    try { return Number(localStorage.getItem('kimgr_tjson_row') || 0); } catch (e) { return 0; }
  };
  const setCurRow = (v) => {
    try { v ? localStorage.setItem('kimgr_tjson_row', String(v)) : localStorage.removeItem('kimgr_tjson_row'); } catch (e) {}
  };

  const renderMine = (d) => {
    if (!listEl) return;
    mineItems = (d && d.items) || [];
    const limit = (d && d.limit) || 0;
    if (countEl) countEl.textContent = mineItems.length + (limit ? ' / ' + limit : '');
    if (!mineItems.length) {
      listEl.innerHTML = '<div class="tiny muted">' + t('还没有保存的主题。导入或粘贴一份，会自动存到这里。') + '</div>';
      return;
    }
    const active = curRow();
    listEl.innerHTML = mineItems.map(function (it) {
      const on = Number(it.row) === active;
      return '<div class="tj-mine-row' + (on ? ' on' : '') + '">'
        + '<div class="tj-mine-main"><div class="tj-mine-name">' + esc(it.name || it.id)
        + (on ? '<span class="tj-mine-on">' + t('使用中') + '</span>' : '') + '</div>'
        + '<div class="tiny muted">' + esc(it.id) + ' · ' + Math.max(1, Math.round(Number(it.bytes || 0) / 1024)) + ' KB</div></div>'
        + '<button class="btn-ghost btn-sm" data-tjapply="' + it.row + '">' + t('应用') + '</button>'
        + '<button class="btn-ghost btn-sm" data-tjdel="' + it.row + '">' + t('删除') + '</button>'
        + '</div>';
    }).join('');
    listEl.querySelectorAll('[data-tjapply]').forEach(function (b) {
      b.addEventListener('click', function () { applyRow(Number(b.getAttribute('data-tjapply')), b); });
    });
    listEl.querySelectorAll('[data-tjdel]').forEach(function (b) {
      b.addEventListener('click', async function () {
        const row = Number(b.getAttribute('data-tjdel'));
        if (!(await dialog(t('删除主题'), t('删除后云端不再保留这一份；若本机正在使用它，也会一并移除。确定？'), t('删除')))) { return; }
        try {
          await api('theme', 'del', { row: row });
          if (curRow() === row) {
            TJ.clear();
            try { localStorage.removeItem('kimgr_tjson'); localStorage.setItem('kimgr_tjson_on', '0'); } catch (e) {}
            setCurRow(0);
            if (TJ.restoreSkin) { TJ.restoreSkin(); }
          }
          toast(t('已删除'));
          show(); loadMine();
        } catch (e) { toast(e.message || '操作失败', 'err'); }
      });
    });
  };

  const loadMine = async () => {
    if (!listEl) { return; }
    if (state.role === 'guest') {
      listEl.innerHTML = '<div class="tiny muted">' + t('登录后可把主题存到云端，换设备也能用。') + '</div>';
      if (countEl) { countEl.textContent = ''; }
      return;
    }
    try {
      renderMine(await api('theme', 'saved', null, { silent: true, retry: false }));
    } catch (e) {
      listEl.innerHTML = '<div class="tiny muted">' + t('主题列表暂时取不到') + '</div>';
    }
  };

  const applyRow = async (row, btn) => {
    if (btn) { btnLoading(btn, true); }
    try {
      const d = await api('theme', 'get', { row: row }, { silent: true });
      if (!d || !d.json) { toast(t('这份主题已失效，请重新导入'), 'err'); if (btn) { btnLoading(btn, false); } return; }
      applyText(String(d.json), { skipSave: true, row: row });
    } catch (e) {
      toast(e.message || '操作失败', 'err');
      if (btn) { btnLoading(btn, false); }
    }
  };

  loadMine();

  const applyText = async (text, opts) => {
    opts = opts || {};
    if (!text) return;
    if (text.length > 1024 * 1024) { toast(t('主题文件超过 1 MB，已拒绝')); return; }
    const r = TJ.applyRaw(text);
    if (!r.ok) {
      toast(t('主题未通过校验') + '：' + (r.errors[0] || ''));
      return;
    }
    try { localStorage.setItem('kimgr_tjson', text); localStorage.setItem('kimgr_tjson_on', '1'); } catch (e) {}
    if (opts.row) { setCurRow(opts.row); }
    show();
    toast(t('主题已应用'));
    if (r.warns.length) { toast(t('提示') + '：' + r.warns[0]); }
    /* 存成「我的主题」里的一份：同一份主题不会重复堆积，最多 10 份 */
    if (!opts.skipSave && state.role !== 'guest') {
      try {
        const nm = (r.theme && r.theme.name) ? tjName(r.theme.name) : '';
        const saved = await api('theme', 'save', { json: text, name: nm }, { silent: true });
        if (saved && saved.row) { setCurRow(saved.row); }
        toast(t('已保存到我的主题'));
        loadMine();
      } catch (e) {
        toast(t('云端保存失败，已在本机生效') + '：' + (e && e.message ? e.message : ''));
      }
    }
    /* 自定义主题一律按液态玻璃呈现：皮肤不一致时写 cookie 并刷新一次 */
    if (TJ.ensureSkin && TJ.ensureSkin()) {
      toast(t('自定义主题统一使用「液态玻璃」风格，正在切换…'));
      setTimeout(function () { location.reload(); }, 500);
    }
  };

  const btnImport = box.querySelector('#tjImport');
  if (btnImport) btnImport.addEventListener('click', () => fileEl && fileEl.click());
  if (fileEl) {
    fileEl.addEventListener('change', () => {
      const f = fileEl.files && fileEl.files[0];
      if (!f) return;
      if (f.size > 1024 * 1024) { toast(t('主题文件超过 1 MB，已拒绝')); fileEl.value = ''; return; }
      const rd = new FileReader();
      rd.onload = () => { applyText(String(rd.result || '')); fileEl.value = ''; };
      rd.onerror = () => { toast(t('读取文件失败')); fileEl.value = ''; };
      rd.readAsText(f);
    });
  }

  const btnPaste = box.querySelector('#tjPaste');
  if (btnPaste) btnPaste.addEventListener('click', () => {
    if (pasteBox) pasteBox.style.display = pasteBox.style.display === 'none' ? 'block' : 'none';
  });
  const btnApply = box.querySelector('#tjApply');
  if (btnApply) btnApply.addEventListener('click', () => {
    applyText(textEl ? textEl.value.trim() : '');
  });

  const btnClear = box.querySelector('#tjClear');
  if (btnClear) btnClear.addEventListener('click', () => {
    TJ.clear();
    try { localStorage.removeItem('kimgr_tjson'); localStorage.setItem('kimgr_tjson_on', '0'); } catch (e) {}
    setCurRow(0);
    const back = TJ.restoreSkin ? TJ.restoreSkin() : false;
    if (textEl) { textEl.value = ''; }
    show(); loadMine();
    toast(t('已从本机移除（云端主题仍保留在「我的主题」里）'));
    if (back) { setTimeout(function () { location.reload(); }, 400); }
  });
}

function markSwatch(row, accent) {
  row.querySelectorAll('.swatch').forEach(s => s.classList.toggle('on', s.dataset.a === accent));
}

function initHsl(box) {
  if (box.dataset.hslInit === '1') return;
  box.dataset.hslInit = '1';
  const cur = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
  const scr = [box.querySelector('[data-hsl="h"]'), box.querySelector('[data-hsl="s"]'), box.querySelector('[data-hsl="l"]')];

  // 简易 HSL：以滑块位置直接映射并实时写入
  const vals = { h: 265, s: 70, l: 55 };
  const render = () => {
    const hex = `hsl(${vals.h} ${vals.s}% ${vals.l}%)`;
    document.documentElement.style.setProperty('--accent', hex);
    document.documentElement.style.setProperty('--accent-2', `hsl(${(vals.h + 18) % 360} ${Math.min(100, vals.s + 5)}% ${Math.min(80, vals.l + 12)}%)`);
    box.querySelector('#customHex').textContent = hex;
  };
  scr.forEach((el, i) => {
    const key = ['h', 's', 'l'][i];
    const set = (ratio) => {
      const r = Math.max(0, Math.min(1, ratio));
      vals[key] = key === 'h' ? Math.round(r * 359) : Math.round(r * 100);
      el.querySelector('.fill').style.width = (r * 100) + '%';
      el.querySelector('.knob').style.left = (r * 100) + '%';
      render();
    };
    set(key === 'h' ? vals.h / 359 : vals[key] / 100);
    const drag = ev => {
      const rect = el.getBoundingClientRect();
      const x = (ev.touches ? ev.touches[0].clientX : ev.clientX) - rect.left;
      set(x / rect.width);
    };
    el.addEventListener('pointerdown', ev => {
      drag(ev);
      const move = e2 => drag(e2);
      const up = async () => {
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
        await saveTheme({ accent: 'custom', accent_custom: `hsl(${vals.h} ${vals.s}% ${vals.l}%)` });
      };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    });
  });
  render();

  // 十六进制输入
  const hexInput = box.querySelector('#hexInput');
  const hexApply = box.querySelector('#hexApply');
  const hexEl = box.querySelector('#customHex');
  if (hexInput) { hexInput.value = (hexEl.textContent || '').trim() || '#6D3BF5'; }
  if (hexApply) hexApply.addEventListener('click', async () => {
    let v = (hexInput.value || '').trim();
    if (v.charAt(0) !== '#') { v = '#' + v; }
    if (!/^#[0-9a-fA-F]{6}$/.test(v)) { toast('请输入合法色值，如 #6D3BF5', 'err'); return; }
    // 反推 HSL 滑块位置
    const { h, s: ss, l } = hexToHsl(v);
    vals.h = h; vals.s = ss; vals.l = l;
    [['h', h / 359], ['s', ss / 100], ['l', l / 100]].forEach(([k, ratio], i) => {
      const el = scr[i];
      el.querySelector('.fill').style.width = (ratio * 100) + '%';
      el.querySelector('.knob').style.left = (ratio * 100) + '%';
    });
    render();
    await saveTheme({ accent: 'custom', accent_custom: v });
    toast('已应用自定义颜色');
  });
}

/* ---------- 访问记录 ---------- */
async function loadVisits(box) {
  if (!box) return;
  try {
    const d = await api('profile', 'visits');
    box.innerHTML = '';
    if (!d.items.length) { box.innerHTML = '<div class="tiny" style="padding:8px 0">暂无访问记录</div>'; return; }
    (d.items || []).forEach(v => {
      const el = document.createElement('div');
      el.className = 'visit-row';
      el.innerHTML = `<span>${esc(v.location || t('未知地区'))} · ${esc(v.ip)}</span><span class="tiny">${esc(v.time)}</span>`;
      box.appendChild(el);
    });
  } catch (e) { box.innerHTML = '<div class="tiny">加载失败</div>'; }
}

/* ---------- 管理员：用量 Top3 ---------- */
async function loadTop3(box) {
  if (!box) return;
  try {
    const d = await api('profile', 'usage');
    const t3 = d.top3 || [];
    if (!t3.length) { box.innerHTML = '<div class="tiny">暂无用量排行</div>'; return; }
    box.innerHTML = '<div class="tiny" style="margin-bottom:6px">全站用量 Top3</div>' + t3.map((u, i) =>
      `<div class="visit-row"><span>${i + 1}. ${esc(u.username)}</span><span class="tiny">${u.tokens} tokens · ${u.calls} 次</span></div>`).join('');
  } catch (e) {}
}

function avatarImg(name, url) {
  if (url) return `<img src="${esc(url)}" alt="" draggable="false" style="user-select:none">`;
  return `<img src="data:image/svg+xml;utf8,${encodeURIComponent(simpleAvatar(name || 'guest'))}" alt="" draggable="false" style="user-select:none">`;
}

/* 前端兜底头像（后端未返回时）；正常由接口下发 SVG */
function simpleAvatar(seed) {
  let h = 0; for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 360;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#eceef2"/><rect x="10" y="10" width="20" height="20" fill="hsl(${h},68%,52%)"/><rect x="30" y="30" width="20" height="20" fill="hsl(${h},68%,52%)"/><rect x="50" y="10" width="20" height="20" fill="hsl(${(h+40)%360},72%,62%)"/><rect x="10" y="50" width="20" height="20" fill="hsl(${(h+40)%360},72%,62%)"/><rect x="50" y="50" width="20" height="20" fill="hsl(${h},68%,52%)"/></svg>`;
}

/* ========== pages/login.js ========== */
/**
 * 登录页：密码登录 / 注册 / 游客模式（无验证码）
 */





async function renderLogin(container, ctx) {
  /* 手机扫码后打开的是 #/login?qr=<id>：已登录则显示确认面板，未登录先登录再自动确认 */
  const qrId = (ctx && ctx.params && ctx.params.qr)
    ? String(ctx.params.qr).replace(/[^a-f0-9]/gi, '').slice(0, 32) : '';
  let pendingQr = '';
  /* ?tab=code 可直接落到验证码登录（邮件里给的入口、或用户从地址栏直达） */
  /* ?tab=code / ?tab=qr … 可从任何入口直达某个页签（hash 路由的参数也要认） */
  const tabQ = (location.search + location.hash).match(/[?&]tab=(password|code|qr|guest)\b/);
  let tab = tabQ ? tabQ[1] : 'password';   // password | code | qr | guest
  let sub = 'login';      // login | register
  let agreed = false;
  /* 个人信息出境的单独同意（《个人信息保护法》第 39 条要求单列，不能并进上面那一条） */
  let crossAgreed = false;

  function paint() {
    container.innerHTML = `
      <div class="login-wrap">
        <div class="login-title">登录 kimi游戏榜</div>
        <div class="login-sub">登录后可投票、评论、参与世界对话并使用 AI 助手；游客仅可浏览榜单</div>

        <div class="card">
          <div class="seg" style="margin-bottom:14px">
            <button data-tab="password" class="${tab === 'password' ? 'on' : ''}">密码登录</button>
            <button data-tab="code" class="${tab === 'code' ? 'on' : ''}">${t('验证码登录')}</button>
            <button data-tab="qr" class="${tab === 'qr' ? 'on' : ''}">${t('扫码登录')}</button>
            <button data-tab="guest" class="${tab === 'guest' ? 'on' : ''}">游客模式</button>
          </div>
          <div id="pane"></div>
        </div>

        <div style="text-align:center;margin-top:14px">
          <button class="btn-ghost btn-sm" id="skipLogin">暂不登录，以游客身份浏览</button>
          <div class="tiny" style="margin-top:8px">不登录默认为游客模式，可随时在「我的」中登录</div>
          <div class="tiny" style="margin-top:10px">
            <span class="link" data-doc="功能说明">《功能说明》</span>
            <span style="opacity:.45;margin:0 4px">·</span>
            <span class="link" data-doc="AI 使用说明">《AI 使用说明》</span>
          </div>
          <div class="tiny muted" style="margin-top:6px">登录后可投票、评论，并使用 AI 助手（免费模型每人每日 2 次）</div>
        </div>
      </div>`;

    container.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { tab = b.dataset.tab; paint(); }));
    container.querySelectorAll('[data-doc]').forEach(l => l.addEventListener('click', () => navigate('#/doc/' + encodeURIComponent(l.dataset.doc))));
    container.querySelector('#skipLogin').addEventListener('click', async () => {
      try { const d = await api('auth', 'guest'); await finishLogin(d, true); }
      catch (e) { toast(e.message, 'err'); }
    });
    const pane = container.querySelector('#pane');
    /* 带着二维码 id 进来：已登录就是「确认登录」，否则先登录、成功后再自动确认 */
    if (qrId) {
      if (state.role !== 'guest' && state.token) { paintQrConfirm(pane); return; }
      pendingQr = qrId;
    }
    if (tab === 'password') paintPassword(pane);
    else if (tab === 'code') paintCode(pane);
    else if (tab === 'qr') paintQr(pane);
    else paintGuest(pane);
  }

  /* 双重验证第二步：密码已通过，等服务端发出的邮件验证码回来换令牌 */
  function paintTwofa(pane, d) {
    pane.innerHTML = `
      <div class="tiny" style="margin-bottom:10px">已向 ${esc(d.masked || '')} 发送验证码，${Math.round((d.ttl || 120) / 60)} 分钟内有效。</div>
      <div class="field">
        <label>${t('验证码')}</label>
        <input class="input" id="tCode" type="text" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="${t('6 位数字')}">
      </div>
      <div id="capBox" style="margin-bottom:12px"></div>
      <button class="btn" id="tSubmit" style="width:100%">验证并登录</button>
      <div class="tiny" style="text-align:center;margin-top:10px">收不到？<span class="link" id="tBack">重新登录</span></div>`;
    const capBox = pane.querySelector('#capBox');
    resetCaptcha(capBox);
    pane.querySelector('#tBack').addEventListener('click', () => { sub = 'login'; paintPassword(pane); });
    pane.querySelector('#tSubmit').addEventListener('click', async function () {
      const c = (pane.querySelector('#tCode').value || '').replace(/\D/g, '');
      if (c.length !== 6) { toast(t('请输入 6 位验证码'), 'err'); return; }
      if (captchaConfig().on && !captchaToken()) { toast('请先完成人机验证', 'err'); return; }
      const btn = this;
      btnLoading(btn, true);
      try {
        const r = await api('auth', 'login_2fa', {
          ticket: d.ticket, code: c,
          cap_token: captchaToken(), cap_channel: captchaChannel(),
        });
        await finishLogin(r);
      } catch (e) {
        toast(e.message, 'err');
        btnLoading(btn, false);
        resetCaptcha(capBox);
      }
    });
    const first = pane.querySelector('#tCode');
    if (first) { first.focus(); }
  }

  /* ---------- 手机端：确认另一台设备登录 ---------- */
  function paintQrConfirm(pane) {
    pane.innerHTML = `
      <div class="tiny" style="margin-bottom:10px">有人在另一台设备上扫码，想用「${esc(state.username)}」这个账号登录。</div>
      <div class="tiny muted" style="margin-bottom:14px">确认后那台设备会立即以你的身份登录。二维码两分钟内有效、只能用一次；不是你本人的操作就点取消。</div>
      <div id="qrCap" class="cf-box" style="margin-bottom:12px"></div>
      <button class="btn" id="qrOk" style="width:100%">确认登录</button>
      <div class="tiny" style="text-align:center;margin-top:10px"><span class="link" id="qrNo">不是我，取消</span></div>`;
    const capHost = pane.querySelector('#qrCap');
    const needCap = captchaConfig().on;
    if (needCap) { mountCaptcha(capHost); }
    pane.querySelector('#qrNo').addEventListener('click', () => navigate('#/mine'));
    pane.querySelector('#qrOk').addEventListener('click', async function () {
      /* 确认方同样要过人机验证：这枚操作会把另一台设备授权成登录态 */
      if (needCap && !captchaToken()) { toast(t('请先完成人机验证'), 'err'); return; }
      btnLoading(this, true);
      try {
        await api('qr', 'confirm', {
          qr_id: qrId, cap_token: captchaToken(), cap_channel: captchaChannel(),
        });
        toast(t('已确认，请回到那台设备继续'));
        navigate('#/mine');
      } catch (e) {
        toast(e.message || '操作失败', 'err');
        btnLoading(this, false);
        if (needCap) { resetCaptcha(capHost); }
      }
    });
  }

  /* ---------- 桌面端：显示二维码并轮询 ---------- */
  function paintQr(pane) {
    pane.innerHTML = `
      <div id="qrCap" class="cf-box" style="margin-bottom:10px"></div>
      <div class="qr-box"><div id="qrCanvas" class="qr-canvas"><div class="tiny muted">${t('先完成上方的人机验证')}</div></div></div>
      <div class="tiny" id="qrHint" style="text-align:center;margin:10px 0 0">${t('通过验证后自动生成二维码')}</div>
      <div class="tiny" style="text-align:center;margin-top:8px"><span class="link" id="qrRefresh">${t('二维码失效？点此刷新')}</span></div>`;

    let dead = false, timer = null, expAt = 0;
    const box = pane.querySelector('#qrCanvas');
    const hint = pane.querySelector('#qrHint');

    const stop = () => {
      dead = true;
      if (timer) { clearTimeout(timer); timer = null; }
    };
    const tickHint = () => {
      if (hint && !dead) {
        const left = Math.max(0, Math.round((expAt - Date.now()) / 1000));
        hint.textContent = t('用已登录的手机扫描二维码') + '（' + left + 's）';
      }
    };

    const capHost = pane.querySelector('#qrCap');
    const needCap = captchaConfig().on;

    const refresh = async () => {
      /* 生成二维码前先过人机验证：没有凭证就不发请求，换一次验证再回来 */
      if (needCap && !captchaToken()) {
        if (hint) { hint.textContent = t('请先完成上方的人机验证'); }
        resetCaptcha(capHost);
        return;
      }
      stop();
      dead = false;
      if (box) { box.innerHTML = '<div class="tiny muted">' + t('正在生成…') + '</div>'; }
      try {
        /* 创建接口按 IP 限速（每小时 8 个），连点几次刷新会先被自己挡住 */
        const d = await api('qr', 'create',
          { cap_token: captchaToken(), cap_channel: captchaChannel() }, { silent: true });
        expAt = Date.now() + Number(d.expires_in || 120) * 1000;
        if (!window.qrcode) { if (box) { box.textContent = t('二维码组件未加载'); } return; }
        const url = location.origin + location.pathname + '#/login?qr=' + d.qr_id;
        const qr = window.qrcode(0, 'M');
        qr.addData(url);
        qr.make();
        if (box) { box.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2 }); }
        /* 人机验证凭证是一次性的，这张已经用掉了：重新挂一枚，
           等二维码失效点刷新时用户只需再点一次，不会带着死凭证去撞墙 */
        if (needCap) { resetCaptcha(capHost); }
        tickHint();

        const step = Math.max(1, Number(d.interval || 2));
        const poll = async () => {
          if (dead) { return; }
          try {
            const r = await api('qr', 'poll', { qr_id: d.qr_id, secret: d.secret }, { silent: true, retry: false });
            if (r && r.status === 'confirmed') {
              stop();
              if (hint) { hint.textContent = t('已确认，正在登录…'); }
              setToken(r.token);
              await finishLogin({ token: r.token, uid: r.uid, role: r.role, username: r.username });
              return;
            }
            if (r && r.status === 'expired') { stop(); if (hint) { hint.textContent = t('二维码已过期，请点下方刷新'); } return; }
          } catch (e) {
            if (e && (Number(e.code) === 404 || Number(e.code) === 410)) {
              stop();
              if (hint) { hint.textContent = t('二维码已失效，请点下方刷新'); }
              return;
            }
          }
          tickHint();
          timer = setTimeout(poll, step * 1000);
          if (window.__addPageTimer) { window.__addPageTimer(timer); }
        };
        timer = setTimeout(poll, step * 1000);
        if (window.__addPageTimer) { window.__addPageTimer(timer); }
      } catch (e) {
        /* 验证凭证被消耗掉之后再刷新会撞在这里：换一枚新凭证，别让用户对着死二维码 */
        if (needCap && e && Number(e.code) === 400 && String(e.message || '').indexOf('人机验证') >= 0) {
          resetCaptcha(capHost);
          if (hint) { hint.textContent = t('请先完成上方的人机验证'); }
        }
        if (box) { box.textContent = (e && e.message) ? e.message : '生成失败'; }
      }
    };

    pane.querySelector('#qrRefresh').addEventListener('click', function () {
      if (needCap && !captchaToken()) {
        if (hint) { hint.textContent = t('请先完成上方的人机验证'); }
        resetCaptcha(capHost);
        return;
      }
      refresh();
    });
    if (needCap) {
      /* 与登录页一致：先过 Cap，拿到凭证再生成；凭证是一次性的，刷新即重新验证 */
      if (box) { box.innerHTML = '<div class="tiny muted">' + t('先完成上方的人机验证') + '</div>'; }
      if (hint) { hint.textContent = t('通过验证后自动生成二维码'); }
      mountCaptcha(capHost, function (tok) { if (tok) { refresh(); } });
    } else {
      refresh();
    }
  }

  /* 邮箱验证码登录：先在「我的」里绑定过邮箱，这里才能收到码 */
  function paintCode(pane) {
    pane.innerHTML = `
      <div class="field">
        <label>${t('邮箱')}</label>
        <input class="input" id="cMail" type="email" autocomplete="email" inputmode="email" placeholder="you@example.com">
      </div>
      <div class="field">
        <label>${t('验证码')}</label>
        <div class="input-wrap">
          <input class="input" id="cCode" type="text" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="6 位数字">
          <button class="icon-btn" id="sendCode" type="button" style="width:auto;padding:0 12px;font-size:13px;white-space:nowrap">${t('获取验证码')}</button>
        </div>
      </div>
      <div class="tiny" style="margin:-4px 0 12px">两分钟有效，只能用一次。没收到先看垃圾邮件；还没绑邮箱的，请到「我的」里绑定后再用这条通道。</div>
      <div id="capBox" style="margin-bottom:12px"></div>
      <button class="btn" id="submitBtn" style="width:100%">登录</button>`;

    const mail = pane.querySelector('#cMail');
    const code = pane.querySelector('#cCode');
    const sendBtn = pane.querySelector('#sendCode');
    const capBox = pane.querySelector('#capBox');
    let left = 0, timer = null;
    resetCaptcha(capBox);

    function rest(n) {
      left = n;
      clearInterval(timer);
      const tick = function () {
        if (left <= 0) { clearInterval(timer); sendBtn.disabled = false; sendBtn.textContent = t('获取验证码'); return; }
        sendBtn.disabled = true;
        sendBtn.textContent = left + ' 秒';
        left--;
      };
      tick();
      timer = setInterval(tick, 1000);
    }

    sendBtn.addEventListener('click', async function () {
      const v = (mail.value || '').trim();
      if (!v) { toast(t('请填写邮箱'), 'err'); mail.focus(); return; }
      sendBtn.disabled = true;
      try {
        await api('auth', 'login_send', { email: v, lang: (function () {
          try { return localStorage.getItem('kimgr_lang') || 'zh'; } catch (e) { return 'zh'; }
        })() });
        toast(t('验证码已发送'));
        rest(60);
        code.focus();
      } catch (e) {
        toast(e.message, 'err');
        sendBtn.disabled = false;
      }
    });

    pane.querySelector('#submitBtn').addEventListener('click', async function () {
      const v = (mail.value || '').trim();
      const c = (code.value || '').replace(/\D/g, '');
      if (!v || c.length !== 6) { toast(t('请输入 6 位验证码'), 'err'); return; }
      if (captchaConfig().enabled && !captchaToken()) { toast('请先完成人机验证', 'err'); return; }
      const btn = this;
      btnLoading(btn, true);
      try {
        const d = await api('auth', 'login_code', {
          email: v, code: c,
          cap_token: captchaToken(), cap_channel: captchaChannel(),
        });
        await finishLogin(d);
      } catch (e) {
        toast(e.message, 'err');
        btnLoading(btn, false);
        resetCaptcha(capBox);
      }
    });
  }

  function paintPassword(pane) {
    pane.innerHTML = `
      <div class="seg" style="margin-bottom:16px">
        <button data-sub="login" class="${sub === 'login' ? 'on' : ''}">登录</button>
        <button data-sub="register" class="${sub === 'register' ? 'on' : ''}">注册</button>
      </div>
      <div class="field">
        <label>${sub === 'register' ? '用户名（即昵称，全站展示，注册后不可更改）' : 'UID / 用户名 / 邮箱'}</label>
        <input class="input" id="uName" type="text" autocomplete="username"
               placeholder="${sub === 'register' ? t('2-64 位，中文、字母、数字或符号均可') : 'UID、用户名或已绑定的邮箱'}">
      </div>
      <div class="field">
        <label>密码${sub === 'register' ? '（8-64 位，建议同时包含数字和字母）' : ''}</label>
        <div class="input-wrap">
          <input class="input" id="uPwd" type="password" autocomplete="${sub === 'register' ? 'new-password' : 'current-password'}" placeholder="${sub === 'register' ? t('设置 8-64 位密码') : t('请输入密码')}">
          <button class="icon-btn eye" id="eyeBtn" type="button" aria-label="${t('显示密码')}">
            <span class="ic-slot" data-ic="field.password"><svg viewBox="0 0 24 24" class="ic"><path d="M12 5c5 0 9 4.5 9 7s-4 7-9 7-9-4.5-9-7 4-7 9-7zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm0 2a2 2 0 1 1 0 4 2 2 0 0 1 0-4z"/></svg></span>
          </button>
        </div>
      </div>
      <div class="agree">
        <span class="box ${agreed ? 'on' : ''}" id="agreeBox"><span class="ic-slot" data-ic="state.success"><svg viewBox="0 0 24 24" class="ic"><path d="M9 16.2L4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/></svg></span></span>
        <span>我已阅读并同意<span class="link" data-doc="用户协议">《用户协议》</span>${t('与')}<span class="link" data-doc="隐私政策">《隐私政策》</span>（本站为个人兴趣分享，请文明互动）</span>
      </div>
      <div class="agree">
        <span class="box ${crossAgreed ? 'on' : ''}" id="crossBox"><span class="ic-slot" data-ic="state.success"><svg viewBox="0 0 24 24" class="ic"><path d="M9 16.2L4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/></svg></span></span>
        <span>我已阅读<span class="link" data-doc="跨境数据传输协议">《跨境数据传输协议》</span>，<span style="font-weight:600;color:var(--accent)">单独同意</span>我的个人信息被传输至境外处理</span>
      </div>
      ${sub === 'register' ? `
      <div class="field">
        <label>邮箱（可选，绑定后可用于验证码登录）</label>
        <div class="input-wrap">
          <input class="input" id="rMail" type="email" autocomplete="email" inputmode="email" placeholder="you@example.com">
          <button class="icon-btn" id="rSend" type="button" style="width:auto;padding:0 12px;font-size:13px;white-space:nowrap">${t('获取验证码')}</button>
        </div>
      </div>
      <div class="field" id="rCodeWrap" style="display:none">
        <label>${t('验证码')}</label>
        <input class="input" id="rCode" type="text" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="${t('6 位数字')}">
      </div>` : ''}
      <div id="capBox" style="margin-bottom:12px"></div>
      <button class="btn" id="submitBtn" style="width:100%">${IC('user.login', 'ico-sm')}<span>${sub === 'register' ? '注册并登录' : t('登录')}</span></button>
      <div class="tiny" style="text-align:center;margin-top:10px">${sub === 'register' ? '密码登录的账号可浏览榜单并参与投票' : t('忘记密码请联系管理员')}</div>
      <div class="reg-video" id="regVideo">
        <button class="reg-video-btn" id="regVideoBtn" type="button">
          <span class="ic-slot" data-ic="media.play"><svg viewBox="0 0 24 24" class="ic"><path d="M8 5v14l11-7z"/></svg></span>
          <span>先看看这是什么 · 8 分钟宣传片</span>
        </button>
        <div class="reg-video-frame" id="regVideoFrame"></div>
      </div>`;

    pane.querySelectorAll('[data-sub]').forEach(b => b.addEventListener('click', () => { sub = b.dataset.sub; paintPassword(pane); }));
    pane.querySelector('#agreeBox').addEventListener('click', () => { agreed = !agreed; pane.querySelector('#agreeBox').classList.toggle('on', agreed); });
    pane.querySelector('#crossBox').addEventListener('click', () => { crossAgreed = !crossAgreed; pane.querySelector('#crossBox').classList.toggle('on', crossAgreed); });
    pane.querySelectorAll('[data-doc]').forEach(l => l.addEventListener('click', () => navigate('#/doc/' + encodeURIComponent(l.dataset.doc))));
    const vBtn = pane.querySelector('#regVideoBtn');
    const vBox = pane.querySelector('#regVideoFrame');
    if (vBtn && vBox) {
      vBtn.addEventListener('click', () => {
        vBox.innerHTML = '<iframe src="https://player.bilibili.com/player.html?bvid=BV1AinG6fEUo&page=1&high_quality=1&danmaku=1&autoplay=0" scrolling="no" frameborder="no" allowfullscreen="true" referrerpolicy="no-referrer-when-downgrade" title="' + t('Kimi 游戏榜宣传视频') + '"></iframe>';
        vBtn.remove();
      });
    }
    pane.querySelector('#eyeBtn').addEventListener('click', () => {
      const p = pane.querySelector('#uPwd');
      p.type = p.type === 'password' ? 'text' : 'password';
    });
    const capBox = pane.querySelector('#capBox');
    mountCaptcha(capBox, () => { /* token 变化时无需额外动作，提交时统一读取 */ });

    /* 注册时的可选邮箱：点了「获取验证码」才展开验证码输入框 */
    const rSend = pane.querySelector('#rSend');
    if (rSend) {
      let rtimer = null, rleft = 0;
      pane.querySelector('#rMail').addEventListener('input', () => {
        const v = (pane.querySelector('#rMail').value || '').trim();
        pane.querySelector('#rCodeWrap').style.display = v ? '' : 'none';
      });
      rSend.addEventListener('click', async () => {
        const v = (pane.querySelector('#rMail').value || '').trim();
        if (!v) { toast(t('请填写邮箱'), 'err'); pane.querySelector('#rMail').focus(); return; }
        rSend.disabled = true;
        try {
          const lang = (function () { try { return localStorage.getItem('kimgr_lang') || 'zh'; } catch (e) { return 'zh'; } })();
          await api('auth', 'reg_send', { email: v, lang: lang });
          toast(t('验证码已发送'));
          pane.querySelector('#rCodeWrap').style.display = '';
          rleft = 60;
          clearInterval(rtimer);
          const tick = function () {
            if (rleft <= 0) { clearInterval(rtimer); rSend.disabled = false; rSend.textContent = t('获取验证码'); return; }
            rSend.disabled = true;
            rSend.textContent = rleft + ' 秒';
            rleft--;
          };
          tick();
          rtimer = setInterval(tick, 1000);
          pane.querySelector('#rCode').focus();
        } catch (e) {
          toast(e.message, 'err');
          rSend.disabled = false;
        }
      });
    }

    pane.querySelector('#submitBtn').addEventListener('click', async () => {
      const btn = pane.querySelector('#submitBtn');
      if (btn.disabled) { return; }          // 防重复提交
      const name = pane.querySelector('#uName').value;
      const pwd = pane.querySelector('#uPwd').value;
      if (!name || !pwd) { toast(sub === 'register' ? '请填写用户名与密码' : '请填写账号与密码', 'err'); return; }
      if (!agreed) { toast('请先勾选同意协议', 'err'); return; }
      if (!crossAgreed) { toast('请先单独同意《跨境数据传输协议》', 'err'); return; }
      const payload = {
        username: name, identifier: name, password: pwd,
        cap_token: captchaToken(), cap_channel: captchaChannel(),
      };
      if (sub === 'register') {
        /* 出境单独同意的凭证：后端据此记录同意时间（协议第六条承诺了「与账号关联保存」） */
        payload.cross_consent = 1;
        const rm = (pane.querySelector('#rMail').value || '').trim();
        const rc = (pane.querySelector('#rCode').value || '').replace(/\D/g, '');
        if (rm !== '') {
          if (rc.length !== 6) { toast(t('请输入 6 位验证码'), 'err'); return; }
          payload.email = rm;
          payload.code = rc;
        }
      }
      if (captchaConfig().on && !captchaToken()) { toast('请先完成人机验证', 'err'); return; }
      btnLoading(btn, true);
      try {
        const d = await api('auth', sub === 'register' ? 'register' : 'login', payload);
        if (d && d.twofa) { paintTwofa(pane, d); return; }
        await finishLogin(d);
      } catch (e) {
        toast(e.message, 'err');
        btnLoading(btn, false);
        /* 最终 token 是一次性的：失败后必须重新验证拿新 token */
        resetCaptcha(capBox);
      }
    });
  }

  function paintGuest(pane) {
    pane.innerHTML = `
      <div class="guest-box">
        <span class="ic-slot" data-ic="user.avatar"><svg viewBox="0 0 24 24" class="ic" style="width:44px;height:44px;fill:var(--text-3);margin:0 auto 10px"><path d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zm0 2c-4 0-8 2-8 5v1h16v-1c0-3-4-5-8-5z"/></svg></span>
        <div style="font-weight:700;margin-bottom:6px">游客模式</div>
        <p class="muted tiny">无需登录即可浏览全部榜单与作品详情；参与投票、评论与 AI 对话需要登录账号。</p>
        <button class="btn" id="guestBtn" style="width:100%;margin-top:14px">以游客身份进入</button>
      </div>`;
    pane.querySelector('#guestBtn').addEventListener('click', async () => {
      const btn = pane.querySelector('#guestBtn');
      if (btn.disabled) { return; }
      btnLoading(btn, true);
      try { const d = await api('auth', 'guest'); await finishLogin(d, true); }
      catch (e) { toast(e.message, 'err'); btnLoading(btn, false); }
    });
  }

  async function finishLogin(d, guest) {
    setToken(d.token);
    state.role = d.role || (guest ? 'guest' : 'user');
    state.uid = d.uid || 0;
    state.username = d.username || t('游客');
    // 重新校验以拉取设置与头像
    try {
      const v = await api('auth', 'verify');
      state.settings = v.settings || {};
      state.avatar = v.avatar || '';
      state.username = v.username || state.username;
      applyTheme();
    } catch (e) {}
    toast(guest ? '已进入游客模式' : (t('欢迎，') + state.username));
    if (Number(state.settings.notify) === 1) askNotifyPermission();
    /* 从二维码链接进来、刚登录完：顺手把那台设备的登录确认掉 */
    if (!guest && pendingQr) {
      try {
        await api('qr', 'confirm', { qr_id: pendingQr });
        toast(t('已确认，另一台设备即将登录'));
      } catch (e) {}
      pendingQr = '';
    }
    // 登录后回「我的」；游客进入回榜单（路由会重绘页面与抽屉，无需整页刷新）
    navigate(guest ? '#/rank' : '#/mine');
    if (!guest && typeof window.__nameFixCheck === 'function') { window.__nameFixCheck(); }
    /* 登录成功即上报一次前端指纹：证明这台设备真的跑着浏览器（风险判据用）。
       顺带提示被挤下线的旧设备——上限 3 台。 */
    if (!guest) {
      reportDevice();
      if (d && d.kicked && d.kicked.length) {
        toast('已下线最久未用的设备：' + d.kicked.join('、'));
      }
    }
  }

  paint();
}

/* ========== pages/monitor.js ========== */
/**
 * 网页异常监测 · 独立页面（仅管理员）
 * ------------------------------------------------------------
 * 与站点主题/皮肤完全隔离：固定「蓝白 / 蓝黑」两套配色，可切换，互不影响。
 * 数据来自 api/monitor.php（stats / events / settings / purge）。
 */



const MON_TABS = [
  ['overview', t('总览')], ['js', t('JS 错误')], ['api', t('接口')], ['srv', t('服务端')],
  ['perf', t('加载性能')], ['resource', t('资源')], ['session', t('会话追踪')],
  ['custom', t('自定义上报')], ['alerts', t('告警')], ['settings', t('设置')],
];
const st = { range: '7d', tab: 'overview', sessOnly: 'all' };

async function renderMonitor(container) {
  if (!isAdminish()) {
    container.innerHTML = '<div class="empty"><p>无权限访问</p></div>';
    return;
  }
  container.innerHTML = `
    <div class="mon-app">
      <div class="mon-top">
        <div class="mon-title">网页异常监测</div>
        <div class="mon-top-r">
          <div class="mon-seg" id="monRange">
            <button data-r="1h">1 时</button>
            <button data-r="24h">24 时</button>
            <button data-r="7d" class="on">7 天</button>
            <button data-r="30d">30 天</button>
          </div>
          <button class="mon-btn ghost" id="monExport" type="button">导出 JSON</button>
        </div>
      </div>
      <div class="mon-seg mon-tabs" id="monTabs">
        ${MON_TABS.map(([k, n]) => `<button type="button" data-t="${k}"${k === 'overview' ? ' class="on"' : ''}>${n}</button>`).join('')}
      </div>
      <div id="monBody"><div class="mon-sk"></div></div>
    </div>`;

  const exportBtn = container.querySelector('#monExport');
  if (exportBtn) { exportBtn.addEventListener('click', () => monExport(exportBtn)); }

  const tabs = container.querySelector('#monTabs');
  tabs.addEventListener('click', e => {
    const b = e.target.closest('[data-t]'); if (!b) { return; }
    st.tab = b.dataset.t;
    tabs.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    monRenderBody(container);
  });
  const rng = container.querySelector('#monRange');
  rng.addEventListener('click', e => {
    const b = e.target.closest('[data-r]'); if (!b) { return; }
    st.range = b.dataset.r;
    rng.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    monRenderBody(container);
  });

  monRenderBody(container);
}

/** 一键导出当前范围的监测数据（JSON 文件） */
async function monExport(btn) {
  btnLoading(btn, true);
  try {
    const url = new URL('api/monitor.php', location.href);
    url.searchParams.set('action', 'export');
    url.searchParams.set('range', st.range);
    const h = { 'Accept': 'application/json' };
    if (state.token) { h['Authorization'] = 'Bearer ' + state.token; h['X-Token'] = state.token; }
    if (state.csrf) { h['X-CSRF-Token'] = state.csrf; }
    const r = await fetch(url, { headers: h, credentials: 'same-origin' });
    if (!r.ok) { throw new Error('导出失败（HTTP ' + r.status + '）'); }
    const blob = await r.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'kimi-game-rank-monitor-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('已导出当前范围数据');
  } catch (e) { toast(e.message, 'err'); }
  finally { btnLoading(btn, false); }
}

async function monRenderBody(container) {
  const box = container.querySelector('#monBody');
  if (!box) { return; }
  box.innerHTML = '<div class="mon-sk"></div>';
  try {
    if (st.tab === 'overview') { return await monOverview(box); }
    if (st.tab === 'settings') { return await monSettings(box); }
    if (st.tab === 'srv') { return await monSrv(box); }
    if (st.tab === 'session') { return await monSessions(box); }
    if (st.tab === 'alerts') { return await monAlerts(box); }
    await monEvents(box, st.tab);
  } catch (e) {
    box.innerHTML = `<div class="mon-empty">${esc(e.message)}</div>`;
  }
}

/** 单个指标卡；tone: '' | 'ok' | 'warn' | 'bad' —— 决定数值配色 */
function monKpi(label, value, tone) {
  const toneCls = tone ? ' mk-' + tone : '';
  return `<div class="mon-kpi${t}"><div class="mk-v">${esc(String(value))}</div><div class="mk-l">${esc(label)}</div></div>`;
}
/** 指标分组（带小标题），一眼分清「流量 / 性能 / 错误」 */
function monKpiGroup(title, items) {
  return `<div class="mon-kgroup"><div class="mon-kgroup-t">${esc(title)}</div>
    <div class="mon-kpis">${items.join('')}</div></div>`;
}
/** 顶部健康总览：把最该关注的指标聚成一句结论 + 状态色 */
function monHealth(kpis) {
  const fmt = (list, cls) => list
    .map(k => `<i class="${cls}">${esc(k.label)} ${esc(String(k.value))}</i>`).join(' · ');
  const bad = kpis.filter(k => k.tone === 'bad');
  const warn = kpis.filter(k => k.tone === 'warn');
  if (bad.length) {
    return `<div class="mon-health bad"><span class="mh-dot"></span>
      <b>需要处理</b><span class="mh-txt">${fmt(bad, 'mh-bad')}${warn.length ? '；' + fmt(warn, 'mh-warn') : ''}</span></div>`;
  }
  if (warn.length) {
    return `<div class="mon-health warn"><span class="mh-dot"></span>
      <b>有波动</b><span class="mh-txt">${fmt(warn, 'mh-warn')}</span></div>`;
  }
  return `<div class="mon-health ok"><span class="mh-dot"></span>
    <b>一切正常</b><span class="mh-txt">当前范围内未发现异常指标</span></div>`;
}
/** 阈值判定：>0 即异常 / 超过阈值即警告 */
function toneOf(v, warnAt, badAt) {
  const n = Number(v) || 0;
  return n >= badAt ? 'bad' : (n >= warnAt ? 'warn' : '');
}
function monCard(title, inner) {
  return `<div class="mon-card"><div class="mon-card-t">${esc(title)}</div>${inner}</div>`;
}
function monListCard(title, rows) {
  const items = (rows && rows.length)
    ? rows.map(r => `<li><span class="mon-li-n" title="${esc(String(r[0]))}">${esc(String(r[0] || '—'))}</span><b>${esc(String(r[1]))}</b></li>`).join('')
    : '<li class="mon-li-n">暂无数据</li>';
  return monCard(title, `<ul class="mon-ul">${items}</ul>`);
}
/** 面积趋势图（网格 + 峰值点 + 均值/峰值副标）—— unit 决定副标单位 */
function monAreaChart(trend, getV, unit) {
  if (!trend || !trend.length) { return '<div class="mon-empty">暂无数据</div>'; }
  const w = 640, h = 140, padX = 6, padT = 14, padB = 10;
  const vals = trend.map(t => Number(getV(t)) || 0);
  const maxV = Math.max(1, ...vals);
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  const step = trend.length > 1 ? (w - padX * 2) / (trend.length - 1) : 0;
  const y = v => (h - padB - (v / maxV) * (h - padT - padB));
  const pts = vals.map((v, i) => (padX + i * step).toFixed(1) + ',' + y(v).toFixed(1));
  const area = 'M' + padX + ',' + (h - padB) + ' L' + pts.join(' L') + ' L' + (padX + (vals.length - 1) * step).toFixed(1) + ',' + (h - padB) + ' Z';
  const grid = [0.25, 0.5, 0.75].map(r => `<line x1="0" y1="${(padT + (h - padT - padB) * r).toFixed(1)}" x2="${w}" y2="${(padT + (h - padT - padB) * r).toFixed(1)}" class="mon-grid"/>`).join('');
  const iMax = vals.indexOf(maxV);
  const px = (padX + iMax * step).toFixed(1), py = y(maxV).toFixed(1);
  return `<svg viewBox="0 0 ${w} ${h}" class="mon-trend" preserveAspectRatio="none">
      <defs><linearGradient id="monArea" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="var(--macc)" stop-opacity=".38"/>
        <stop offset="100%" stop-color="var(--macc)" stop-opacity="0"/></linearGradient></defs>
      ${grid}
      <path d="${area}" fill="url(#monArea)"/>
      <polyline points="${pts.join(' ')}" fill="none" stroke="var(--macc)" stroke-width="2.2" stroke-linejoin="round"/>
      <circle cx="${px}" cy="${py}" r="3.4" class="mon-peak"/>
    </svg>
    <div class="mon-sub"><span>${esc(String(trend[0].d))} → ${esc(String(trend[trend.length - 1].d))}</span>
      <span>峰值 <b>${maxV}${esc(unit)}</b></span><span>均值 <b>${avg.toFixed(1)}${esc(unit)}</b></span></div>`;
}

function monTrend(trend) {
  if (!trend || !trend.length) { return monCard(t('访问趋势（PV）'), '<div class="mon-empty">暂无数据</div>'); }
  return monCard(t('访问趋势（PV）'), monAreaChart(trend, t => t.pv, ''));
}

async function monOverview(box) {
  const d = await api('monitor', 'stats', { range: st.range });
  const k = d.kpi || {};
  const js = Number(k.js || 0), succ = Number(k.api_succ || 100), slowR = Number(k.slow_ratio || 0);
  box.innerHTML = `
    ${monHealth([
      { label: t('JS 错误'), value: js, tone: toneOf(js, 1, 20) },
      { label: t('接口成功率'), value: succ + '%', tone: succ < 95 ? 'bad' : (succ < 99 ? 'warn' : '') },
      { label: t('慢接口占比'), value: slowR + '%', tone: toneOf(slowR, 5, 15) },
    ])}
    ${monKpiGroup(t('流量'), [
      monKpi(t('访问量 PV'), Number(k.pv || 0)),
      monKpi(t('访客 UV'), Number(k.uv || 0)),
      monKpi(t('接口调用'), Number(k.api_total || 0)),
    ])}
    ${monKpiGroup(t('性能'), [
      monKpi(t('平均加载'), Number(k.load || 0) + ' ms'),
      monKpi('Apdex', Number(k.apdex || 0), Number(k.apdex || 1) < 0.85 ? 'warn' : ''),
      monKpi(t('慢接口占比'), slowR + '%', toneOf(slowR, 5, 15)),
    ])}
    ${monKpiGroup(t('错误'), [
      monKpi(t('JS 错误'), js, toneOf(js, 1, 20)),
      monKpi(t('接口成功率'), succ + '%', succ < 95 ? 'bad' : (succ < 99 ? 'warn' : '')),
    ])}
    ${monTrend(d.trend)}
    <div class="mon-cards">
      ${monListCard(t('慢页面 TOP5'), (d.top_slow_page || []).map(x => [x.name, (x.avg_ms || 0) + ' ms']))}
      ${monListCard(t('JS 错误 TOP5'), (d.top_error || []).map(x => [x.msg || x.name, x.n + ' 次']))}
      ${monListCard(t('慢接口 TOP5'), (d.top_slow_api || []).map(x => [x.name, (x.avg_ms || 0) + ' ms']))}
      ${monListCard(t('访问量 TOP5'), (d.top_pv || []).map(x => [x.name, x.n]))}
      ${monListCard(t('浏览器分布'), (d.browsers || []).map(x => [x.name, x.n]))}
      ${monListCard(t('操作系统分布'), (d.systems || []).map(x => [x.name, x.n]))}
      ${monListCard(t('网络分布'), (d.nets || []).map(x => [x.name, x.n]))}
      ${monListCard(t('屏幕分辨率'), (d.screens || []).map(x => [x.name, x.n]))}
      ${monListCard(t('资源加载失败'), (d.res_fail || []).map(x => [x.name, x.n + ' 次']))}
    </div>`;
}

function monSrvTrend(trend, slowMs) {
  if (!trend || !trend.length) { return monCard(t('平均耗时趋势'), '<div class="mon-empty">暂无数据</div>'); }
  return monCard('平均耗时趋势（慢查询阈值 ' + Number(slowMs || 200) + ' ms）',
    monAreaChart(trend, t => t.avg_ms, ' ms'));
}

async function monSrv(box) {
  const d = await api('monitor', 'srv', { range: st.range });
  const k = d.kpi || {};
  const track = d.track_urls || [];
  const routes = d.routes || [];
  const n5 = Number(k.code5 || 0), errs = Number(k.errs || 0), slowR = Number(k.slow_ratio || 0), slowQ = Number(k.slow_q || 0);
  const apdex = Number(k.apdex || 1), apdexT = Number(d.apdex_t || MON_DEFAULT.apdexT);
  box.innerHTML = `
    ${monHealth([
      { label: '5xx', value: n5, tone: toneOf(n5, 1, 5) },
      { label: t('异常'), value: errs, tone: toneOf(errs, 1, 10) },
      { label: t('慢请求占比'), value: slowR + '%', tone: toneOf(slowR, 5, 15) },
      { label: 'Apdex', value: apdex, tone: apdex < 0.85 ? 'warn' : '' },
    ])}
    ${monKpiGroup(t('流量'), [
      monKpi(t('请求数'), Number(k.n || 0)),
      monKpi(t('平均 DB 耗时'), Number(k.db_avg || 0) + ' ms'),
      monKpi(t('平均查询数'), Number(k.db_n || 0)),
    ])}
    ${monKpiGroup(t('性能'), [
      monKpi(t('平均耗时'), Number(k.avg || 0) + ' ms'),
      monKpi(t('P95 耗时'), Number(k.p95 || 0) + ' ms'),
      monKpi(t('最慢'), Number(k.max || 0) + ' ms'),
      monKpi('Apdex T=' + apdexT + 'ms', apdex, apdex < 0.85 ? 'warn' : ''),
    ])}
    ${monKpiGroup(t('错误'), [
      monKpi(t('慢请求占比'), slowR + '%', toneOf(slowR, 5, 15)),
      monKpi(t('慢查询数'), slowQ, toneOf(slowQ, 10, 50)),
      monKpi('5xx', n5, toneOf(n5, 1, 5)),
      monKpi(t('异常'), errs, toneOf(errs, 1, 10)),
    ])}
    ${monSrvTrend(d.trend, d.slow_ms)}
    ${monCard(t('按路由（') + routes.length + '）', `<table class="table"><thead><tr>
        <th>路由</th><th>请求</th><th>平均</th><th>最大</th><th>慢</th><th>5xx</th><th>慢查询</th><th>异常</th></tr></thead>
        <tbody>${routes.length ? routes.map(r => `<tr data-route="${esc(r.route)}" class="mon-click">
          <td class="mon-ell" title="${esc(r.route)}">${track.indexOf(r.route) >= 0 ? '<b class="mon-track">' + esc(r.route) + '</b>' : esc(r.route)}</td>
          <td class="mon-n">${Number(r.n).toLocaleString()}</td><td class="mon-n">${r.avg_ms} ms</td>
          <td class="mon-n">${r.max_ms} ms</td>
          <td class="mon-n">${Number(r.slow) ? '<b class="mon-warnv">' + r.slow + '</b>' : '0'}</td>
          <td class="mon-n">${Number(r.code5) ? '<b class="mon-bad">' + r.code5 + '</b>' : '0'}</td>
          <td class="mon-n">${Number(r.slow_q) ? '<b class="mon-warnv">' + r.slow_q + '</b>' : '0'}</td>
          <td class="mon-n">${Number(r.errs) ? '<b class="mon-bad">' + r.errs + '</b>' : '0'}</td></tr>`).join('')
        : '<tr><td class="mon-empty" colspan="8">暂无数据</td></tr>'}</tbody></table>`)}
    <div class="mon-cards">
      ${monListCard(t('慢查询 TOP'), (d.slow_top || []).map(x => [(x.slow_sql || '').slice(0, 56), x.n + ' 次']))}
      ${monListCard(t('异常 TOP'), (d.errors || []).map(x => [String(x.route || '') + ' · ' + String(x.err || '').slice(0, 36), x.n + ' 次']))}
    </div>
    <div id="monSrvDetail"></div>`;

  box.querySelectorAll('tr[data-route]').forEach(tr =>
    tr.addEventListener('click', () => monSrvList(box, tr.dataset.route)));
}

async function monSrvList(box, route) {
  const el = box.querySelector('#monSrvDetail'); if (!el) { return; }
  el.innerHTML = '<div class="mon-sk"></div>';
  try {
    const d = await api('monitor', 'srvlist', { route: route, range: st.range, page: 1 });
    const items = d.items || [];
    el.innerHTML = monCard('请求明细 · ' + route + '（共 ' + Number(d.total || 0) + '）',
      '<table class="table"><thead><tr><th>时间</th><th>方法</th><th>状态</th><th>耗时</th><th>DB</th><th>查询</th><th>慢</th><th>内存</th><th>信息</th></tr></thead><tbody>' +
      (items.length ? items.map(it => `<tr class="${(it.err || it.code >= 500) ? 'mon-unacked' : ''}">
        <td class="mon-t">${esc(it.time)}</td><td>${esc(it.method)}</td>
        <td class="mon-n">${Number(it.code) >= 500 ? '<b class="mon-bad">' + it.code + '</b>' : it.code}</td>
        <td class="mon-n">${it.dur} ms</td>
        <td class="mon-n">${it.db} ms</td><td class="mon-n">${it.db_n}</td>
        <td class="mon-n">${Number(it.slow_n) ? '<b class="mon-warnv">' + it.slow_n + '</b>' : '0'}</td>
        <td class="mon-n">${Math.round(Number(it.mem || 0) / 1024)} MB</td>
        <td class="mon-ell" title="${esc(it.err || it.slow_sql || '')}">${esc(it.err || it.slow_sql || '')}</td></tr>`).join('')
      : '<tr><td class="mon-empty" colspan="9">暂无数据</td></tr>') + '</tbody></table>');
  } catch (e) {
    el.innerHTML = '<div class="mon-empty">' + esc(e.message) + '</div>';
  }
}

async function monSessions(box) {
  const only = st.sessOnly || 'all';
  /* 显式分页：一页 20 条，翻页即换页，不再靠滚动无限续拉
     （无限续拉在长会话里会越堆越长，滚到哪算哪，回看某条要翻很久） */
  const SIZE = 20;
  let page = Number(st.sessPage || 1), loading = false, total = 0;

  box.innerHTML =
    monCard(t('筛选'), `<div class="mon-seg" id="monSessOnly">
      <button type="button" data-o="all"${only === 'all' ? ' class="on"' : ''}>全部会话</button>
      <button type="button" data-o="bad"${only === 'bad' ? ' class="on"' : ''}>仅异常</button>
    </div>`) +
    monCard(t('会话列表'),
      `<div class="mon-scroll"><table class="table"><thead><tr><th>会话</th><th>用户</th><th>版本</th>
        <th>最近活动</th><th>时长</th><th>PV</th><th>JS</th><th>接口</th><th>慢</th><th>失败</th><th>异常</th>
        <th>浏览器</th><th>屏幕</th></tr></thead>
        <tbody id="monSessBody"></tbody></table></div>`) +
    '<div class="mon-moreline tiny" id="monSessFoot"></div>' +
    '<div id="monSessDetail"></div>';

  const body = box.querySelector('#monSessBody');
  const foot = box.querySelector('#monSessFoot');

  function row(sv) {
    const who = Number(sv.uid) > 0 ? (sv.user || ('#' + sv.uid)) : '游客';
    const userCell = `<td class="mon-ell" title="${esc(sv.uid8 || who)}">${esc(who)}`
      + (sv.uid8 ? ' <span class="mon-mut">' + esc(sv.uid8) + '</span>' : '') + '</td>';
    return `<tr data-sid="${esc(sv.sid)}" class="mon-click">
      <td class="mon-ell" title="${esc(sv.sid)}">${esc(sv.sid)}</td>
      ${userCell}
      <td class="mon-n">${sv.version ? 'v' + esc(sv.version) : '—'}</td>
      <td class="mon-t">${esc(sv.last)}</td><td class="mon-n">${sv.dur}s</td><td class="mon-n">${sv.pv}</td>
      <td class="mon-n">${Number(sv.js) ? '<b class="mon-warnv">' + sv.js + '</b>' : '0'}</td>
      <td class="mon-n">${sv.api}</td>
      <td class="mon-n">${Number(sv.apislow) ? '<b class="mon-warnv">' + sv.apislow + '</b>' : '0'}</td>
      <td class="mon-n">${Number(sv.apifail) ? '<b class="mon-bad">' + sv.apifail + '</b>' : '0'}</td>
      <td class="mon-n">${sv.bad ? '<b class="mon-bad">' + sv.bad + '</b>' : '0'}</td>
      <td>${esc(sv.browser)}</td><td>${esc(sv.screen || '')}</td></tr>`;
  }

  function paintFoot() {
    if (total <= 0) { foot.innerHTML = ''; return; }
    const pages = Math.max(1, Math.ceil(total / SIZE));
    foot.innerHTML = `<span class="mon-mut">共 ${total} 个会话 · 第 ${page} / ${pages} 页</span>
      <button class="mon-btn ghost" type="button" data-pg="prev"${page <= 1 || loading ? ' disabled' : ''}>上一页</button>
      <button class="mon-btn ghost" type="button" data-pg="next"${page >= pages || loading ? ' disabled' : ''}>下一页</button>`;
  }

  async function load(target) {
    if (loading) { return; }
    if (typeof target === 'number') {
      const pages = Math.max(1, Math.ceil(total / SIZE));
      page = Math.min(pages, Math.max(1, target));
    }
    loading = true;
    body.innerHTML = '<tr><td class="mon-empty" colspan="13">加载中…</td></tr>';
    paintFoot();
    try {
      const d = await api('monitor', 'sessions', { range: st.range, only: only, page: page });
      const items = d.items || [];
      total = Number(d.total || 0);
      body.innerHTML = '';
      if (!items.length) {
        body.innerHTML = '<tr><td class="mon-empty" colspan="13">暂无数据</td></tr>';
      } else {
        items.forEach(sv => body.insertAdjacentHTML('beforeend', row(sv)));
      }
      st.sessPage = page;
    } catch (e) {
      body.innerHTML = `<tr><td class="mon-empty" colspan="13">${esc(t('加载失败：') + e.message)}</td></tr>`;
    } finally {
      loading = false; paintFoot();
    }
  }

  const seg = box.querySelector('#monSessOnly');
  seg.addEventListener('click', e => {
    const b = e.target.closest('[data-o]'); if (!b) { return; }
    st.sessOnly = b.dataset.o;
    monSessions(box);
  });
  body.addEventListener('click', e => {
    const tr = e.target.closest('tr[data-sid]'); if (!tr) { return; }
    monSessionDetail(box, tr.dataset.sid);
  });
  foot.addEventListener('click', e => {
    const b = e.target.closest('[data-pg]'); if (!b || b.disabled) { return; }
    load(b.dataset.pg === 'next' ? page + 1 : page - 1);
    const v = document.getElementById('view');
    if (v) { v.scrollTop = 0; }
  });
  await load(page);
}

async function monSessionDetail(box, sid) {
  const el = box.querySelector('#monSessDetail'); if (!el) { return; }
  el.innerHTML = '<div class="mon-sk"></div>';
  const KIND = { pv: t('访问'), js: 'JS', api: t('接口'), resource: t('资源'), perf: t('性能'), custom: t('自定义'), error: t('错误') };
  try {
    const d = await api('monitor', 'session', { sid: sid, range: st.range });
    const items = d.items || [];
    const who = Number(d.uid) > 0 ? (d.user ? esc(d.user) : ('#' + d.uid)) : '游客';
    const meta = '<div class="mon-sess-meta">用户：<b>' + who + '</b>'
      + (d.uid8 ? '（UID ' + esc(d.uid8) + '）' : '')
      + (d.version ? ' · 访问版本：<b>v' + esc(d.version) + '</b>' : '') + '</div>';
    el.innerHTML = monCard('会话时间线 · ' + sid,
      meta + '<ul class="mon-tl">' + (items.length ? items.map(it =>
        `<li class="lvl-${esc(it.level)}">
          <span class="mon-tl-t">${esc(it.time)}</span>
          <span class="mon-tl-k">${esc(KIND[it.kind] || it.kind)}</span>
          <span class="mon-tl-n mon-ell" title="${esc(it.name)}">${esc(it.name)}</span>
          <span class="mon-tl-m mon-ell" title="${esc(it.msg)}">${esc(it.msg || '')}${it.v1 ? ' · ' + it.v1 + (it.kind === 'api' ? ' ms' : '') : ''}${it.version ? ' · v' + esc(it.version) : ''}</span>
        </li>`).join('') : '<li class="mon-empty">暂无数据</li>') + '</ul>');
  } catch (e) {
    el.innerHTML = '<div class="mon-empty">' + esc(e.message) + '</div>';
  }
}

async function monAlerts(box) {
  const d = await api('monitor', 'alerts');
  const items = d.items || [];
  const rows = items.length ? items.map(a => `<tr class="${a.acked ? '' : 'mon-unacked'}">
      <td>${esc(a.time)}</td><td>${esc(a.level)}</td>
      <td class="mon-ell" title="${esc(a.message)}">${esc(a.message)}</td>
      <td>${a.value}</td><td>${a.threshold}</td>
      <td>${a.acked ? '已确认' : `<button class="mon-btn ghost" type="button" data-ack="${a.id}">确认</button>`}</td></tr>`).join('')
    : '<tr><td class="mon-empty" colspan="6">暂无数据</td></tr>';
  box.innerHTML = monCard('告警记录（未确认 ' + (Number(d.unacked) || 0) + '）',
    `<table class="table"><thead><tr><th>时间</th><th>级别</th><th>内容</th><th>实测</th><th>阈值</th><th>操作</th></tr></thead>
      <tbody>${rows}</tbody></table>`);
  box.querySelectorAll('[data-ack]').forEach(b => b.addEventListener('click', async () => {
    try { await api('monitor', 'alert_ack', { id: b.dataset.ack }); toast('已确认'); monAlerts(box); }
    catch (e) { toast(e.message, 'err'); }
  }));
}

async function monEvents(box, kind) {
  const HEADS = {
    api: [t('接口'), t('次数'), t('平均耗时'), '慢', '失败'],
    perf: [t('指标'), t('次数'), t('平均'), t('最大')],
    custom: [t('名称'), t('次数'), t('平均'), t('最大')],
    resource: [t('位置'), t('信息'), t('次数'), t('影响 UV'), t('最近')],
    js: [t('位置'), t('错误信息'), t('次数'), t('影响 UV'), t('最近')],
  };
  const head = HEADS[kind] || HEADS.js;
  const isDetail = (kind !== 'api' && kind !== 'perf' && kind !== 'custom');

  const d = await api('monitor', 'events', { kind: kind, range: st.range, page: 1 });
  const groups = d.groups || [];
  const rows = groups.length ? groups.map(x => {
    if (kind === 'api') { return `<tr><td class="mon-ell" title="${esc(x.name)}">${esc(x.name)}</td><td>${x.n}</td><td>${x.avg_ms} ms</td><td>${x.slow}</td><td>${x.fails}</td></tr>`; }
    if (kind === 'perf') { return `<tr><td>${esc(x.name)}</td><td>${x.n}</td><td>${x.avg_ms} ms</td><td>${x.max_ms} ms</td></tr>`; }
    if (kind === 'custom') { return `<tr><td>${esc(x.name)}</td><td>${x.n}</td><td>${x.avg_v}</td><td>${x.max_v}</td></tr>`; }
    return `<tr><td class="mon-ell" title="${esc(x.name)}">${esc(x.name)}</td><td class="mon-ell" title="${esc(x.msg || '')}">${esc(x.msg || '')}</td><td>${x.n}</td><td>${x.uv || 0}</td><td>${esc(String(x.last || ''))}</td></tr>`;
  }).join('') : `<tr><td class="mon-empty" colspan="${head.length}">暂无数据</td></tr>`;

  box.innerHTML =
    monCard('聚合（TOP ' + groups.length + '）',
      `<div class="mon-scroll"><table class="table"><thead><tr>${head.map(t => '<th>' + t + '</th>').join('')}</tr></thead><tbody>${rows}</tbody></table></div>`) +
    (isDetail ? monCard(t('明细'),
      `<div class="mon-scroll"><table class="table"><thead><tr><th>时间</th><th>位置</th><th>信息</th><th>版本</th><th>浏览器</th></tr></thead>
        <tbody id="monEvtBody"></tbody></table></div><div class="mon-moreline tiny" id="monEvtFoot"></div>`) : '');

  if (!isDetail) { return; }

  const body = box.querySelector('#monEvtBody');
  const foot = box.querySelector('#monEvtFoot');
  let page = 2, loading = false, done = false, shown = 0;
  let total = Number(d.total || 0);

  function detailRow(it) {
    return `<tr><td class="mon-t">${esc(it.time)}</td>
      <td class="mon-ell" title="${esc(it.name)}">${esc(it.name)}</td>
      <td class="mon-ell" title="${esc(it.msg)}">${esc(it.msg)}</td>
      <td class="mon-n">${it.version ? 'v' + esc(it.version) : '—'}</td>
      <td>${esc(it.browser)}</td></tr>`;
  }
  function paintFoot() {
    if (total <= 0) { foot.textContent = ''; return; }
    foot.textContent = done
      ? ('已显示全部 ' + shown + ' 条')
      : (loading ? '加载中…' : ('已显示 ' + shown + ' / 共 ' + total + ' 条 · 继续下滑自动加载'));
  }
  function append(items) {
    if (!items.length) { return; }
    items.forEach(it => body.insertAdjacentHTML('beforeend', detailRow(it)));
    shown += items.length;
  }
  append(d.items || []);
  done = !d.has_more;
  if (shown === 0) { body.innerHTML = '<tr><td class="mon-empty" colspan="5">暂无数据</td></tr>'; }
  paintFoot();

  async function more() {
    if (loading || done) { return; }
    loading = true; paintFoot();
    try {
      const r = await api('monitor', 'events', { kind: kind, range: st.range, page: page });
      append(r.items || []);
      done = !r.has_more;
      page++;
    } catch (e) { foot.textContent = t('加载失败：') + e.message; }
    finally {
      loading = false; paintFoot();
      /* 内容不足一屏时继续拉，直到填满或到底 */
      if (!done && body.isConnected) {
        const r = foot.getBoundingClientRect();
        const vh = window.innerHeight || document.documentElement.clientHeight;
        if (r.top <= vh + 600) { more(); }
      }
    }
  }
  /* 滑动自动分页：贴近底部即续拉下一页（提前 900px） */
  const scroller = document.getElementById('view') || box;
  function onScroll() {
    if (!body.isConnected) { scroller.removeEventListener('scroll', onScroll); return; }
    if (done || loading) { return; }
    if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 900) { more(); }
  }
  scroller.addEventListener('scroll', onScroll, { passive: true });
}

async function monSettings(box) {
  const d = await api('monitor', 'settings');
  box.innerHTML = monCard(t('采集设置'), `
      <div class="mon-row"><span>启用采集</span>
        <div class="mon-seg" id="monEnabled">
          <button type="button" data-v="1"${d.enabled === '1' ? ' class="on"' : ''}>开</button>
          <button type="button" data-v="0"${d.enabled !== '1' ? ' class="on"' : ''}>关</button>
        </div></div>
      <div class="mon-row"><span>采样率（%）</span><input class="mon-input" id="monSample" type="number" min="1" max="100" value="${Number(d.sample || 100)}"></div>
      <div class="mon-row"><span>数据保留（天）</span><input class="mon-input" id="monKeep" type="number" min="1" max="90" value="${Number(d.keep_days || MON_DEFAULT.keepDays)}"></div>
      <div class="mon-row"><span>服务端采样率（%）</span><input class="mon-input" id="monSrvSample" type="number" min="1" max="100" value="${Number(d.srv_sample || MON_DEFAULT.sample)}"></div>
      <div class="mon-row"><span>慢查询阈值（ms）</span><input class="mon-input" id="monSrvSlow" type="number" min="1" max="60000" value="${Number(d.srv_slow_ms || MON_DEFAULT.slowMs)}"></div>
      <div class="mon-row"><span>单请求耗时告警（ms）</span><input class="mon-input" id="monSrvAlert" type="number" min="100" max="60000" value="${Number(d.srv_slow_alert_ms || MON_DEFAULT.slowAlertMs)}"></div>
      <div class="mon-row"><span>Apdex 基线（ms）</span><input class="mon-input" id="monApdexT" type="number" min="100" max="10000" value="${Number(d.apdex_t || MON_DEFAULT.apdexT)}"></div>
      <div class="mon-row"><span>重点接口白名单</span><input class="mon-input" id="monTrack" type="text" placeholder="逗号分隔，如 api/works.php" value="${esc(d.track_urls || '')}"></div>
      <div class="mon-row"><span>JS 错误率告警阈值（%）</span><input class="mon-input" id="monThErr" type="number" min="0" max="100" value="${Number(d.alert_error_rate || 5)}"></div>
      <div class="mon-row"><span>慢接口占比告警阈值（%）</span><input class="mon-input" id="monThSlow" type="number" min="0" max="100" value="${Number(d.alert_slow_ratio || 20)}"></div>
      <div class="mon-actions">
        <button class="mon-btn" id="monSave" type="button">保存</button>
        <button class="mon-btn ghost" id="monPurge" type="button">清理过期明细</button>
      </div>`);

  const enSeg = box.querySelector('#monEnabled');
  let enabled = d.enabled === '1' ? '1' : '0';
  enSeg.addEventListener('click', e => {
    const b = e.target.closest('[data-v]'); if (!b) { return; }
    enabled = b.dataset.v;
    enSeg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
  });
  box.querySelector('#monSave').addEventListener('click', async ev => {
    btnLoading(ev.target, true);
    try {
      await api('monitor', 'settings', {
        save: '1', enabled: enabled,
        sample: Number(box.querySelector('#monSample').value || 100),
        keep_days: Number(box.querySelector('#monKeep').value || 7),
        alert_error_rate: Number(box.querySelector('#monThErr').value || 5),
        alert_slow_ratio: Number(box.querySelector('#monThSlow').value || 20),
        srv_sample: Number(box.querySelector('#monSrvSample').value || MON_DEFAULT.sample),
        srv_slow_ms: Number(box.querySelector('#monSrvSlow').value || MON_DEFAULT.slowMs),
        srv_slow_alert_ms: Number(box.querySelector('#monSrvAlert').value || MON_DEFAULT.slowAlertMs),
        apdex_t: Number(box.querySelector('#monApdexT').value || MON_DEFAULT.apdexT),
        track_urls: String(box.querySelector('#monTrack').value || '').trim(),
      });
      toast('已保存');
    } catch (e) { toast(e.message, 'err'); }
    finally { btnLoading(ev.target, false); }
  });
  box.querySelector('#monPurge').addEventListener('click', async ev => {
    btnLoading(ev.target, true);
    try { const r = await api('monitor', 'purge', {}); toast('已清理 ' + (Number(r.deleted) || 0) + ' 条'); }
    catch (e) { toast(e.message, 'err'); }
    finally { btnLoading(ev.target, false); }
  });
}

/* ========== pages/panel.js ========== */
/**
 * 控制面板：二次认证 + 统计 + 作品/用户管理 + 副管理员
 * 视觉：普通后台风格（不使用液态玻璃）
 * 权限：主管理员=全部；副管理员=作品搜索/上传/同步 + 只读数据（登录即入场，无需二次密钥），
 *       社区凭证自备（含 Token 获取脚本下载），各存各的
 */



const PCATS = [['game', t('游戏')], ['tool', t('工具')], ['literature', t('文学')], ['fanart', t('二创')]];
const PDIMS = [
  { k: 'experience', n: t('可玩性') }, { k: 'creativity', n: t('创意') }, { k: 'depth', n: t('深度') },
  { k: 'cost', n: t('体量') }, { k: 'attitude', n: t('用心') }, { k: 'heat', n: t('口碑') },
];
const catName = c => (PCATS.find(x => x[0] === c) || [, c])[1];

/* 面板密钥凭证到期时自动重验一次，并把刚才那次请求重做 —— 用户不必自己
   退出去再进来。core.js 的 api() 只在 403 且提示含「密钥验证」时调用它。 */
let panelReauthing = false;
function bindPanelReauth() {
  window.__panelReauth = async function () {
    if (panelReauthing) { return false; }
    panelReauthing = true;
    try {
      const key = await prompt_(t('控制面板验证'),
        t('密钥验证已失效（长时间没有操作，或已超过 12 小时），请重新输入管理员密钥。'), t('验证'));
      if (!key) { return false; }
      await api('admin', 'panel_auth', { key: key });
      toast(t('已重新验证'));
      return true;
    } catch (e) {
      toast((e && e.message) || t('验证失败'), 'err');
      return false;
    } finally {
      panelReauthing = false;
    }
  };
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function renderPanel(container) {
  if (!isAdminish()) {
    container.innerHTML = '<div class="empty"><p>无权限访问</p></div>';
    return;
  }
  const isSub = state.role === 'subadmin';

  // 主管理员需二次密钥验证；副管理员登录时已用密钥，直接入场
  if (!isSub) {
    container.innerHTML = '<div class="skeleton" style="height:120px"></div>';
    let ov;
    try { ov = await api('dashboard', 'overview'); }
    catch (e) { container.innerHTML = `<div class="empty"><p>${esc(e.message)}</p></div>`; return; }
    if (!ov.panel_verified) {
      /* 说清楚为什么：笼统一句「请重新验证」会让人以为登录掉了，其实只是这张凭证到期 */
      const why = ov.panel_reason === 'expired'
        ? t('密钥验证已超过 12 小时，请重新输入。')
        : (ov.panel_reason === 'idle'
          ? t('已有 2 小时没有操作，为安全起见请重新输入密钥。')
          : t('请输入管理员密钥（64 位十六进制，由密钥原文经 sha256 计算得出）。'));
      const key = await prompt_(t('控制面板验证'), why, t('验证'));
      if (!key) { container.innerHTML = '<div class="empty"><p>已取消验证</p></div>'; return; }
      try { await api('admin', 'panel_auth', { key: key }); }
      catch (e) { container.innerHTML = `<div class="empty"><p>${esc(e.message)}</p></div>`; return; }
      ov = await api('dashboard', 'overview');
    }
    container.innerHTML = adminLayout();
    renderOverview(container.querySelector('#ovGrid'), ov, container);
    loadStats('7', container);
    loadUsers(container, '');
    loadSubs(container);
    loadVisitsTop(container);
    bindCommentBin(container);
    bindAnnounce(container);
    bindPanelTheme(container);
    bindRefresh(container);
    bindReclassify(container);
    bindCatState(container);
    bindMail(container);
    bindDb(container);
    bindBackup(container);
    loadDisc(container);
    loadPeer(container);
    loadIntegrity(container);
    bindAiRank(container);
  bindBeta(container);
    bindPanelReauth();
    startPanelPolling(container);
  } else {
    container.innerHTML = subLayout();
    /* 副管理员的只读数据：总览、趋势、用户列表（不含 IP 与归属地明细）、访问排行。
       任一接口失败都不影响作品上传这条主线。 */
    try {
      const ov = await api('dashboard', 'overview');
      const ovGrid = container.querySelector('#ovGrid');
      if (ovGrid) { renderOverview(ovGrid, ov, container); }
    } catch (e) { /* 静默 */ }
    loadStats('7', container);
    loadUsers(container, '', true);
    loadVisitsTop(container);
  }

  const uSearchBtn = container.querySelector('#uSearch');
  if (uSearchBtn && !uSearchBtn.dataset.bound) {
    uSearchBtn.dataset.bound = '1';
    uSearchBtn.addEventListener('click', () =>
      loadUsers(container, container.querySelector('#uq').value.trim(), isSub));
  }

  bindCredential(container);
  bindAddWork(container);
  /* 收录/更新相关的开关与只读排行：副管理员同样可用 */
  bindScore(container);
  bindLink(container);
  bindAiRank(container);
  loadWorks(container, '', isSub);
  bindAuthorPending(container);
  bindCanary(container);
  bindSeries(container);
  container.querySelector('#wSearch').addEventListener('click', () => loadWorks(container, container.querySelector('#wq').value.trim(), isSub, 1));
  const sizeSeg = container.querySelector('#wSizeSeg');
  if (sizeSeg) {
    sizeSeg.addEventListener('click', e => {
      const b = e.target.closest('[data-sz]'); if (!b) return;
      sizeSeg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
      loadWorks(container, container.querySelector('#wq').value.trim(), isSub, 1);
    });
  }
}

/* ============================================================
 * 布局
 * ============================================================ */
function adminLayout() {
  return `
    <div class="panel-plain">
      <h3>数据总览</h3>
      <div class="stat-grid" id="ovGrid"></div>
    </div>

    <div class="panel-plain">
      <h3>趋势统计
        <span class="seg" style="float:right;max-width:220px" id="rangeSeg">
          <button data-r="7" class="on">近7天</button>
          <button data-r="30">近30天</button>
          <button data-r="all">全部</button>
        </span>
      </h3>
      <div id="chartArea"><div class="skeleton" style="height:150px"></div></div>
      <div class="legend" id="legend"></div>
    </div>

    <div class="panel-plain">
      <h3>分类分布 / 评级分布</h3>
      <div id="distArea"><div class="skeleton" style="height:120px"></div></div>
    </div>

    ${aiRankBlock()}

    ${credentialBlock()}
    ${addWorkBlock()}
    ${scoreBlock()}
    ${linkBlock()}
    ${refreshBlock()}
    ${reclassifyBlock()}
    ${catStateBlock()}
    ${mailBlock()}
    ${dbBlock()}
    ${backupBlock()}
    ${authorPendingBlock()}
    ${canaryBlock()}
    ${seriesBlock()}
    ${workListBlock(true)}

    <div class="panel-plain">
      <h3>${IC('user.admin', 'ico-sm')}用户管理</h3>
      <div class="prow">
        <input class="input" id="uq" placeholder="搜索用户名 / 8 位 UID">
        <button class="btn btn-sm" id="uSearch">搜索</button>
      </div>
      <div id="userList"><div class="skeleton" style="height:80px"></div></div>
      <div class="pager" id="userPager"></div>
    </div>

    ${discBlock()}

    ${integrityBlock()}

    ${peerBlock()}

    ${commentBinBlock()}
    ${visitsBlock()}

    <div class="panel-plain">
      <h3>副管理员</h3>
      <p class="tiny muted">副管理员拥有普通用户全部权限，可搜索与上传作品、回复反馈。<b>升级现有用户时不需要更改密码</b>——副管理员与普通用户同库同通道登录，只有总管理员凭证独立存放。</p>
      <div class="prow">
        <input class="input" id="subName" placeholder="用户名（可填已存在的用户）" autocomplete="off">
        <input class="input" id="subKey" type="password" placeholder="初始密码（仅新建账号时需要，≥8 位）" autocomplete="new-password">
        <button class="btn btn-sm" id="subAdd">添加 / 升级</button>
      </div>
      <div class="tiny" id="subHint" style="margin:-2px 0 10px"></div>
      <div id="subList"><div class="skeleton" style="height:60px"></div></div>
    </div>

    ${panelThemeBlock()}

    ${betaBlock()}


    <div class="panel-plain">
      <h3>公告设置</h3>
      <div class="field"><textarea class="input" id="annInput" placeholder="首页横幅公告内容"></textarea></div>
      <button class="btn btn-sm" id="annSave">保存公告</button>
    </div>`;
}

/** 主题投稿（仅主管理员）：审核 + 额度 */
function panelThemeBlock() {
  return `
    <div class="panel-plain">
      <h3>${t('主题投稿')}</h3>
      <p class="tiny muted">${t('审核提交到「主题目录」的主题：通过后所有人可一键应用，被拒的可以填原因退回；推荐的主题在目录里置顶并高亮。每个账号默认 1 个投稿额度；可按人设 0（禁止投稿）、正整数（可投几份）或 ∞（不限）。')}</p>
      <div class="row-gap" id="ptSeg" style="margin-bottom:8px">
        <button class="btn-ghost btn-sm on" data-tst="pending">${t('待审核')}</button>
        <button class="btn-ghost btn-sm" data-tst="approved">${t('已通过')}</button>
        <button class="btn-ghost btn-sm" data-tst="rejected">${t('未通过')}</button>
        <button class="btn-ghost btn-sm" data-tst="all">${t('全部')}</button>
        <button class="btn-ghost btn-sm" id="ptRefresh">${IC('field.refresh', 'ico-sm')}<span>${t('刷新')}</span></button>
      </div>
      <div class="th-search">
        <input class="input" id="ptQ" placeholder="${t('搜索主题名、作者或 id')}" autocomplete="off">
      </div>
      <div id="ptList"><div class="skeleton" style="height:80px"></div></div>
    </div>`;
}

/** 内测邀请码板块（管理员与副管理员共用） */
function betaRow(it) {
  const left = Number(it.left || 0);
  const total = Number(it.uses_total || 0);
  const used = Number(it.uses_used || 0);
  const who = Number(it.uid) > 0
    ? esc(it.username || '') + (Number(it.user_gone) === 1
      ? ' <span class="tiny muted">(' + esc(t('已注销')) + ')</span>' : '')
    : '<span class="tiny muted">' + esc(t('任何账号')) + '</span>';
  const ops = left > 0
    ? '<button class="btn-ghost btn-sm" data-del="' + it.id + '">' + esc(t('撤销')) + '</button>'
    : '<span class="tiny muted">' + esc(t('已用完')) + '</span>';
  return '<tr data-bid="' + it.id + '">'
    + '<td><code style="font-size:12px">' + esc(it.code) + '</code></td>'
    + '<td>' + esc(it.kind_name || it.kind) + '</td>'
    + '<td>' + left + ' <span class="tiny muted">(' + used + '/' + total + ')</span></td>'
    + '<td>' + who + '</td>'
    + '<td class="tiny">' + esc(it.created || '') + '</td>'
    + '<td>' + ops + '</td></tr>';
}

function betaBlock() {
  return `
    <div class="panel-plain">
      <h3>内测邀请码</h3>
      <p class="tiny muted">给还没开放的功能发准入码。码共 12 位，前 2 位是项目识别码（改名 = RN），后 10 位随机；剩余次数用完即不可再用。</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0">
        <span class="seg" id="betaKindSeg">
          <button data-k="rename" class="on">改名</button>
        </span>
        <input class="input" id="betaUses" type="text" inputmode="numeric" value="1" style="max-width:120px" placeholder="${t('可用次数')}" autocomplete="off">
        <input class="input" id="betaUser" type="text" style="max-width:240px" placeholder="${t('分配给用户名（留空 = 任何账号）')}" autocomplete="off">
        <button class="btn btn-sm" id="betaCreate">${t('生成邀请码')}</button>
      </div>
      <div id="betaList"><div class="skeleton" style="height:80px"></div></div>
      <div class="pager" id="betaPager"></div>
    </div>`;
}

function bindBeta(container) {
  const box = container.querySelector('#betaList');
  if (!box || box.dataset.betaBound) { return; }
  box.dataset.betaBound = '1';
  const segEl = container.querySelector('#betaKindSeg');
  const usesEl = container.querySelector('#betaUses');
  const userEl = container.querySelector('#betaUser');
  const pager = container.querySelector('#betaPager');
  const PG = 20;
  let kind = 'rename';
  let page = 1;

  if (segEl) {
    segEl.addEventListener('click', e => {
      const b = e.target.closest('[data-k]'); if (!b) return;
      kind = b.dataset.k;
      segEl.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    });
  }

  async function load() {
    box.innerHTML = '<div class="skeleton" style="height:80px"></div>';
    try {
      const r = await api('admin', 'beta_list', { page: page, size: PG });
      const items = r.items || [];
      box.innerHTML = items.length
        ? '<table class="table"><thead><tr><th>邀请码</th><th>项目</th><th>剩余次数</th><th>分配给</th><th>生成时间</th><th>操作</th></tr></thead><tbody>'
          + items.map(betaRow).join('') + '</tbody></table>'
        : '<div class="tiny muted">' + esc(t('还没有邀请码')) + '</div>';
      if (pager) {
        const pages = Math.max(1, Number(r.pages || 0));
        let h = '';
        if (page > 1) { h += '<button class="btn-ghost btn-sm" data-pg="' + (page - 1) + '">' + esc(t('上一页')) + '</button> '; }
        h += '<span class="tiny muted">' + page + ' / ' + pages + '</span>';
        if (page < pages) { h += ' <button class="btn-ghost btn-sm" data-pg="' + (page + 1) + '">' + esc(t('下一页')) + '</button>'; }
        pager.innerHTML = h;
        pager.querySelectorAll('[data-pg]').forEach(b => b.addEventListener('click', () => {
          page = Number(b.dataset.pg) || 1;
          load();
        }));
      }
    } catch (e) {
      box.innerHTML = '<div class="tiny muted">' + esc(e.message || t('读取失败')) + '</div>';
    }
  }

  const createBtn = container.querySelector('#betaCreate');
  if (createBtn) {
    createBtn.addEventListener('click', async () => {
      const uses = Number(String((usesEl && usesEl.value) || '').trim());
      if (!Number.isInteger(uses) || uses < 1 || uses > 9999) { toast(t('可用次数需为 1~9999'), 'err'); return; }
      const uname = String((userEl && userEl.value) || '').trim();
      let uid = 0;
      try {
        if (uname) {
          const d = await api('admin', 'users', { q: uname, page: 1 });
          const hit = (d.items || []).filter(u => String(u.username) === uname)[0];
          if (!hit) { toast(t('找不到这个用户'), 'err'); return; }
          uid = Number(hit.id || 0);
        }
        const r = await api('admin', 'beta_create', { kind: kind, uses: uses, uid: uid });
        toast(t('邀请码已生成：') + r.code);
        if (userEl) { userEl.value = ''; }
        page = 1;
        load();
      } catch (e) { toast(e.message || t('生成失败'), 'err'); }
    });
  }

  box.addEventListener('click', async e => {
    const b = e.target.closest('[data-del]'); if (!b) return;
    const yes = await dialog(t('撤销邀请码'), t('撤销后这个码不能再使用，已经用掉的次数不受影响。'), t('撤销'), { danger: 1 });
    if (!yes) { return; }
    try { await api('admin', 'beta_del', { id: Number(b.dataset.del) }); toast(t('已撤销')); load(); }
    catch (err) { toast(err.message || t('操作失败'), 'err'); }
  });

  load();
}

/** 访问排行板块（管理员与副管理员共用） */
function visitsBlock() {
  return `
    <div class="panel-plain">
      <h3>访问排行</h3>
      <p class="tiny muted">按已记录的访问归属地统计，各维度前十五名。</p>
      <div id="visitsTop"><div class="skeleton" style="height:120px"></div></div>
    </div>`;
}

/** 评论回收站（仅主管理员）：删除 = 入回收站，这里可查看、恢复或彻底清空 */
function commentBinBlock() {
  return `
    <div class="panel-plain">
      <h3>评论回收站</h3>
      <p class="tiny muted">
        被删除的评论会进入这里：<b>页面不再显示</b>，但内容仍保留在库中。
        可以恢复到原处，也可以彻底删除；<b>「清空回收站」不可撤销</b>。
      </p>
      <div class="tiny" id="cmBinHead" style="margin-bottom:8px"></div>
      <div id="cmBinList"><div class="skeleton" style="height:80px"></div></div>
      <div class="row-gap" style="margin-top:10px">
        <button class="btn-ghost btn-sm" id="cmBinRefresh">刷新</button>
        <button class="btn-sm" id="cmBinPurge" style="color:#f87171">清空回收站</button>
      </div>
    </div>`;
}

async function loadCommentBin(container) {
  const box = container.querySelector('#cmBinList');
  if (!box) { return; }
  const head = container.querySelector('#cmBinHead');
  try {
    const d = await api('admin', 'comments_deleted', { page: 1 });
    if (head) { head.innerHTML = '共 <b>' + Number(d.total) + '</b> 条已删除评论'; }
    if (!d.items.length) { box.innerHTML = '<div class="tiny muted">回收站是空的。</div>'; return; }
    box.innerHTML = '<table class="table"><thead><tr><th>作者</th><th>内容</th><th>所属作品</th><th>删除时间</th><th>操作</th></tr></thead><tbody>'
      + (d.items || []).map(c => `<tr data-cid="${Number(c.id)}">
        <td>${esc(c.username)} ${oidTag(c.oid)}<br><span class="tiny muted">${c.by_admin ? '管理员删除' : t('本人删除')}</span></td>
        <td style="max-width:340px;word-break:break-word">${esc(c.content).slice(0, 160)}</td>
        <td class="tiny">${esc(c.title)}</td>
        <td class="tiny">${esc(c.time)}</td>
        <td><button class="btn-ghost btn-sm" data-act="restore">恢复</button></td></tr>`).join('')
      + '</tbody></table>';
    box.querySelectorAll('tr[data-cid]').forEach(tr => {
      const b = tr.querySelector('[data-act="restore"]');
      if (!b) { return; }
      b.addEventListener('click', async () => {
        btnLoading(b, true);
        try { await api('admin', 'comment_restore', { id: tr.dataset.cid }); toast('已恢复'); loadCommentBin(container); }
        catch (e) { toast(e.message, 'err'); btnLoading(b, false); }
      });
    });
  } catch (e) { box.innerHTML = `<div class="tiny">加载失败：${esc(e.message)}</div>`; }
}

function bindCommentBin(container) {
  const refresh = container.querySelector('#cmBinRefresh');
  if (refresh) { refresh.addEventListener('click', () => loadCommentBin(container)); }
  const purge = container.querySelector('#cmBinPurge');
  if (purge) {
    purge.addEventListener('click', async () => {
      if (!(await dialog(t('清空回收站'),
          '将<b>彻底删除</b>回收站中的全部评论（含其点赞），<b>此操作不可撤销</b>。确认继续？', '清空', { danger: true }))) { return; }
      btnLoading(purge, true);
      try {
        const r = await api('admin', 'comment_purge', {});
        toast('已彻底删除 ' + Number(r.purged) + ' 条');
        loadCommentBin(container);
      } catch (e) { toast(e.message, 'err'); }
      finally { btnLoading(purge, false); }
    });
  }
  loadCommentBin(container);
}

function subLayout() {
  return `
    <div class="panel-plain">
      <h3>副管理员工作台</h3>
      <p class="tiny muted">
        你已以副管理员身份登录：可使用作品搜索与上传、回复反馈，并查看<b>全站只读数据</b>。
        用户 IP 与归属地明细仅总管理员可见；改库、账号处置与公告等操作不可用。
      </p>
    </div>

    <div class="panel-plain">
      <h3>数据总览</h3>
      <div class="stat-grid" id="ovGrid"><div class="skeleton" style="height:60px"></div></div>
    </div>

    <div class="panel-plain">
      <h3>趋势统计
        <span class="seg" style="float:right;max-width:220px" id="rangeSeg">
          <button data-r="7" class="on">近7天</button>
          <button data-r="30">近30天</button>
          <button data-r="all">全部</button>
        </span>
      </h3>
      <div id="chartArea"><div class="skeleton" style="height:150px"></div></div>
      <div class="legend" id="legend"></div>
    </div>

    ${credentialBlock()}
    ${addWorkBlock()}
    ${scoreBlock()}
    ${linkBlock()}
    ${workListBlock(false)}
    ${visitsBlock()}
    ${aiRankBlock()}
    ${betaBlock()}

    <div class="panel-plain">
      <h3>用户列表（只读）</h3>
      <div class="prow">
        <input class="input" id="uq" placeholder="搜索用户名 / 8 位 UID">
        <button class="btn btn-sm" id="uSearch">搜索</button>
      </div>
      <div id="userList"><div class="skeleton" style="height:80px"></div></div>
      <div class="pager" id="userPager"></div>
    </div>`;
}

function dbBlock() {
  return `
    <div class="panel-plain">
      <h3>数据库更新</h3>
      <p class="tiny muted">
        新增功能若用到新的数据列，需要这些列真的建好才算生效。升级后通常会自动完成，
        万一没赶上（或数据库改表被拒），这里可以手动补上。更新是幂等的，可反复执行。
      </p>
      <div id="dbStatus" class="tiny" style="line-height:1.9;margin-bottom:10px"></div>
      <div class="row-gap">
        <button class="btn-sm btn-ghost" id="dbCheckBtn">检查状态</button>
        <button class="btn btn-sm" id="dbRunBtn">一键更新</button>
      </div>
      <div id="dbResult" hidden style="margin-top:12px"></div>
    </div>`;
}

function bindDb(container) {
  const checkBtn = container.querySelector('#dbCheckBtn');
  const runBtn   = container.querySelector('#dbRunBtn');
  const status   = container.querySelector('#dbStatus');
  const result   = container.querySelector('#dbResult');
  if (!checkBtn) { return; }

  const paint = (d) => {
    const parts = [
      '当前结构版本 <b>' + esc(d.current) + '</b>',
      '程序期望 <b>' + esc(d.expected) + '</b>'
    ];
    status.innerHTML = '<div>' + parts.join(' · ') + '</div>'
      + (d.healthy
          ? '<div style="color:var(--ok,#0a0)">结构完整，' + d.checked + ' 项检查全部通过。</div>'
          : '<div style="color:var(--danger)">缺少 ' + d.missing.length + ' 项：'
            + esc(d.missing.join('、')) + '</div>');
    if (d.last_run) {
      status.innerHTML += '<div class="muted">上次自动检查：' + esc(d.last_run) + '</div>';
    }
  };

  checkBtn.addEventListener('click', async () => {
    checkBtn.disabled = true;
    status.innerHTML = '<div class="skeleton" style="height:40px"></div>';
    try { paint(await api('admin', 'db_status', {})); }
    catch (e) { status.innerHTML = '<div style="color:var(--danger)">' + esc(e.message) + '</div>'; }
    checkBtn.disabled = false;
  });

  runBtn.addEventListener('click', async () => {
    if (!(await dialog(t('更新数据库'), t('将按当前程序需要补齐缺失的数据表与列。此操作幂等，不会删除已有数据。确定继续？'), t('开始更新')))) { return; }
    runBtn.disabled = true; checkBtn.disabled = true;
    result.hidden = false;
    result.innerHTML = '<div class="skeleton" style="height:48px"></div>';
    try {
      const d = await api('admin', 'db_update', {}, { timeout: 120000 });
      paint(d.after);

      let html = '';
      if (d.error) {
        html += '<div class="tiny" style="color:var(--danger)">执行中断：' + esc(d.error) + '</div>';
      } else if (d.fixed.length) {
        html += '<div class="tiny" style="line-height:1.9">本次补齐 <b>' + d.fixed.length + '</b> 项：'
              + esc(d.fixed.join('、')) + '</div>';
      } else {
        html += '<div class="tiny muted">没有缺失项，结构本来就是完整的。</div>';
      }
      if (d.left.length) {
        html += '<div class="tiny" style="color:var(--danger);margin-top:6px;line-height:1.9">'
              + '仍有 ' + d.left.length + ' 项未能补齐：' + esc(d.left.join('、'))
              + '<br>多半是数据库不允许改表。请联系主机商，或把本页结果发给开发者。</div>';
      } else if (!d.error) {
        html += '<div class="tiny" style="color:var(--ok,#0a0);margin-top:6px">现在结构是完整的。</div>';
      }
      html += '<div class="tiny muted" style="margin-top:6px">耗时 ' + d.elapsed + ' 秒</div>';
      result.innerHTML = html;
      toast(d.left.length ? '更新完成，仍有项目未补齐' : t('数据库已是最新'));
    } catch (e) {
      result.innerHTML = '<div class="tiny" style="color:var(--danger)">' + esc(e.message) + '</div>';
    }
    runBtn.disabled = false; checkBtn.disabled = false;
  });
}

const fmtBytes = (n) => {
  n = Number(n) || 0;
  if (n < 1024) { return n + ' B'; }
  if (n < 1048576) { return (n / 1024).toFixed(1) + ' KB'; }
  return (n / 1048576).toFixed(1) + ' MB';
};

/* 数据库备份：导出全站数据到服务器，再按需下载。仅主管理员可见（副管理员版布局不含本区块） */
function backupBlock() {
  return `
    <div class="panel-plain">
      <h3>数据库备份</h3>
      <p class="tiny muted">
        把全站数据（作品、用户、评论、对话、配置）导出成一个 SQL 文件，存在服务器上
        （该目录已禁止直接用网址访问，下载必须经过管理员鉴权）。备份含账号与评论数据，
        <b>请妥善保管，用完及时删除</b>。
      </p>
      <div id="bkMeta" class="tiny muted" style="margin-bottom:10px"></div>
      <div class="row-gap">
        <button class="btn btn-sm" id="bkRunBtn">立即备份</button>
        <button class="btn-sm btn-ghost" id="bkListBtn">${IC('field.refresh', 'ico-sm')}<span>刷新列表</span></button>
      </div>
      <div id="bkList" style="margin-top:12px"><div class="skeleton" style="height:60px"></div></div>
    </div>`;
}

function bindBackup(container) {
  const runBtn  = container.querySelector('#bkRunBtn');
  const listBtn = container.querySelector('#bkListBtn');
  const meta    = container.querySelector('#bkMeta');
  const box     = container.querySelector('#bkList');
  if (!runBtn) { return; }

  const paint = (d) => {
    meta.innerHTML = d.writable
      ? '共 <b>' + d.items.length + '</b> 份备份 · 单份上限 ' + d.limit_text
      : '<span style="color:var(--danger)">服务器上的备份目录不可写，请检查该目录权限</span>';
    if (!d.items.length) {
      box.innerHTML = '<div class="tiny muted">还没有备份。点「立即备份」生成第一份。</div>';
      return;
    }
    let h = '<table class="table"><thead><tr><th>文件</th><th>大小</th><th>时间</th><th>操作</th></tr></thead><tbody>';
    (d.items || []).forEach(function (it) {
      h += '<tr><td class="tiny">' + esc(it.name) + '</td>'
        + '<td class="tiny">' + fmtBytes(it.bytes) + '</td>'
        + '<td class="tiny">' + esc(it.time) + '</td>'
        + '<td><button class="btn-ghost btn-sm" style="padding:4px 10px" data-dl="' + esc(it.name) + '">下载</button> '
        + '<button class="btn-ghost btn-sm" style="padding:4px 10px" data-del="' + esc(it.name) + '">删除</button></td></tr>';
    });
    box.innerHTML = h + '</tbody></table>';

    box.querySelectorAll('[data-dl]').forEach(function (b) {
      b.addEventListener('click', function () { download(b.getAttribute('data-dl'), b); });
    });
    box.querySelectorAll('[data-del]').forEach(function (b) {
      b.addEventListener('click', async function () {
        const name = b.getAttribute('data-del');
        if (!(await dialog(t('删除备份'), '将永久删除 ' + name + t('，无法恢复。确定继续？'), t('删除')))) { return; }
        b.disabled = true;
        try { await api('admin', 'backup_delete', { name: name }); toast('已删除'); load(); }
        catch (e) { toast(e.message, 'err'); b.disabled = false; }
      });
    });
  };

  const load = async () => {
    box.innerHTML = '<div class="skeleton" style="height:60px"></div>';
    try { paint(await api('admin', 'backup_list')); }
    catch (e) { box.innerHTML = '<div class="tiny" style="color:var(--danger)">' + esc(e.message) + '</div>'; }
  };

  /* 与「下载 Token 脚本」同一套做法：带鉴权头取回，再交给浏览器落盘 */
  const download = async (name, btn) => {
    btn.disabled = true;
    const old = btn.textContent;
    btn.textContent = t('准备中…');
    try {
      const headers = { 'Accept': 'application/octet-stream' };
      if (state.token) {
        headers['Authorization'] = 'Bearer ' + state.token;
        headers['X-Token'] = state.token;
      }
      const resp = await fetch(API_BASE + '/admin?action=backup_download&name=' + encodeURIComponent(name),
        { headers: headers, credentials: 'same-origin' });
      const type = resp.headers.get('Content-Type') || '';
      if (!resp.ok || type.indexOf('json') >= 0) {   // 被拦或鉴权失败时返回的是 JSON
        let msg = '下载失败（HTTP ' + resp.status + '）';
        try { const j = await resp.json(); if (j && j.msg) { msg = j.msg; } } catch (err) {}
        throw new Error(msg);
      }
      const url = window.URL.createObjectURL(await resp.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 5000);
      toast('已开始下载 ' + name);
    } catch (e) { toast(e.message, 'err'); }
    btn.disabled = false;
    btn.textContent = old;
  };

  runBtn.addEventListener('click', async () => {
    runBtn.disabled = true; listBtn.disabled = true;
    btnLoading(runBtn, true);
    meta.innerHTML = '<span class="muted">正在导出，请勿关闭页面…</span>';
    try {
      const d = await api('admin', 'backup', {}, { timeout: 300000, silent: true });
      toast('备份完成');
      meta.innerHTML = '刚生成 <b>' + esc(d.name) + '</b> · ' + fmtBytes(d.bytes)
        + ' · ' + d.tables + ' 张表 / ' + d.rows + ' 行 · 耗时 ' + d.seconds + ' 秒'
        + (d.consistent ? '' : ' · 未启用一致性快照');
    } catch (e) {
      meta.innerHTML = '<span style="color:var(--danger)">' + esc(e.message) + '</span>';
    }
    btnLoading(runBtn, false);
    runBtn.disabled = false; listBtn.disabled = false;
    load();
  });

  listBtn.addEventListener('click', load);
  load();
}

/* 社区凭证：粘贴与「取得」放在同一区块，主管理员与副管理员通用。
   副管理员各存各的（服务端按身份分库），互不共用。 */
function credentialBlock() {
  return `
    <div class="panel-plain">
      <h3>社区凭证</h3>
      <div class="field"><label>Kimi 社区 cookie / token（加密存储，独立不共用）</label>
        <div class="tok-row">
          <input class="input" id="tokInput" placeholder="粘贴社区登录态 token">
          <button class="btn-ghost btn-sm" id="tokScanBtn" type="button">扫码填写</button>
        </div>
      </div>
      <div id="tokQR" hidden>
        <div class="qr-wrap">
          <div class="qr-box" id="tokQRBox"><span class="muted tiny">正在获取二维码…</span></div>
          <div class="qr-hint" id="tokQRHint"></div>
          <button class="btn-ghost btn-sm" id="tokQRRefresh" type="button">刷新二维码</button>
        </div>
        <p class="tiny muted">用 <b>微信</b> 或 <b>Kimi App</b> 扫码并在手机上确认，登录态会自动填入上方输入框，
        再点「仅保存凭证」完成。二维码有效期较短，过期后点「刷新二维码」。</p>
      </div>
      <button class="btn-ghost btn-sm" id="saveTokBtn">仅保存凭证</button>
      <button class="btn-ghost btn-sm" id="tokenScriptBtn">下载 Token 脚本</button>
      <p class="tiny muted" style="margin-top:8px">
        Token 脚本是运行在浏览器里的<b>第三方用户脚本</b>（Tampermonkey），
        用于在社区页面获取你自己的 Token。本站仅提供下载中转，<b>不校验其内容</b>，安装前请自行核对。
      </p>
    </div>`;
}

function addWorkBlock() {
  return `
    <div class="panel-plain">
      <h3>添加作品</h3>
      <div class="seg" style="margin-bottom:10px" id="addModeSeg">
        <button data-m="manual" class="on">手动（按作品 ID）</button>
        <button data-m="auto">自动（同步信息流）</button>
      </div>
      <div class="field" id="workIdField">
        <label>作品 ID</label>
        <input class="input" id="workIdInput" placeholder="输入 Kimi 社区作品 ID" autocomplete="off">
        <div class="sug" id="workSug" hidden></div>
      </div>
      <button class="btn" id="addBtn">开始</button>
      <p class="tiny muted" data-link-state style="margin-top:8px"></p>

      <div class="cs-box">
        <label class="cs-label">从社区搜索并一键收录</label>
        <div class="cs-tabs" id="csTabs">
          <button type="button" class="cs-tab on" data-mode="work">${t('搜作品')}</button>
          <button type="button" class="cs-tab" data-mode="user">${t('按作者找')}</button>
        </div>
        <div class="tok-row">
          <input class="input" id="csq" placeholder="输入关键词，搜索 Kimi 社区作品" autocomplete="off">
          <button class="btn btn-sm" id="csBtn" type="button">搜索</button>
        </div>
        <p class="tiny muted" id="csHint">需先在上方「社区凭证」保存 cookie/token。每页 10 条，滚到列表底部自动加载下一页。</p>
        <div class="cs-users" id="csUsers" hidden></div>
        <button class="btn btn-sm" id="csBack" type="button" hidden>← ${t('返回用户列表')}</button>
        <div class="cs-list" id="csList" hidden></div>
        <div class="cs-more" id="csMore" hidden><span class="tiny muted" id="csMoreText"></span></div>
      </div>
    </div>`;
}

/* 从社区搜索并一键收录（管理员 / 副管理员均可用）。
   每页 10 条；列表滚到底自动取下一页；「添加」直接走既有 add_work 的手动分支。 */
function bindCommunitySearch(container) {
  const qEl = container.querySelector('#csq');
  const btn = container.querySelector('#csBtn');
  const list = container.querySelector('#csList');
  const more = container.querySelector('#csMore');
  const moreText = container.querySelector('#csMoreText');
  const tabs = container.querySelector('#csTabs');
  const usersEl = container.querySelector('#csUsers');
  const backBtn = container.querySelector('#csBack');
  if (!qEl || !btn || !list || !more) { return; }

  const PAGE = 10;
  let pool = [], shown = 0, cursor = '', q = '', busy = false;
  let mode = 'work', selectedUser = null;

  const rowHtml = it => {
    const cover = it.cover
      ? '<img src="' + esc(it.cover) + '" alt="" loading="lazy" referrerpolicy="no-referrer" draggable="false">'
      : '<span class="cs-noimg"></span>';
    const meta = [(it.author || t('未知作者')), '点赞 ' + (it.like_num || 0), '评论 ' + (it.comment_num || 0)].join(' · ');
    return '<div class="cs-item">'
      + '<span class="cs-cover">' + cover + '</span>'
      + '<span class="cs-meta"><span class="cs-title">' + esc(it.title) + '</span>'
      + '<span class="tiny muted">' + esc(meta) + '</span></span>'
      + '<button class="btn btn-sm cs-add"' + (it.exists ? ' disabled' : '')
      + ' data-id="' + esc(it.community_id) + '" data-title="' + esc(it.title) + '">'
      + (it.exists ? '已收录' : t('添加')) + '</button></div>';
  };

  function paintMore() {
    if (busy) { more.hidden = false; moreText.textContent = t('正在加载…'); return; }
    if (cursor || pool.length > shown) { more.hidden = false; moreText.textContent = t('滚动到此处自动加载'); return; }
    if (shown > 0) { more.hidden = false; moreText.textContent = t('— 没有更多了 —'); return; }
    more.hidden = true;
  }

  function append() {
    const end = Math.min(shown + PAGE, pool.length);
    for (; shown < end; shown++) { list.insertAdjacentHTML('beforeend', rowHtml(pool[shown])); }
    paintMore();
    /* 池子不足一页且还有下一页 → 自动续拉，保证滚动不间断 */
    if (pool.length - shown < PAGE && cursor) { fetchMore(); }
  }

  async function fetchMore() {
    if (busy || !cursor) { return; }
    busy = true; paintMore();
    try {
      const d = await api('admin', 'community_search',
        { q: q, page_token: cursor, user_id: selectedUser ? selectedUser.user_id : '' }, { timeout: 30000 });
      (d.items || []).forEach(it => pool.push(it));
      cursor = d.next_page_token || '';
      busy = false;
      append();
    } catch (e) {
      busy = false;
      moreText.textContent = t('加载失败：') + e.message;
    }
  }

  async function searchUsers(val) {
    usersEl.hidden = false; usersEl.innerHTML = '<p class="tiny muted">' + t('搜索用户中…') + '</p>';
    list.hidden = true; backBtn.hidden = true; more.hidden = true;
    btnLoading(btn, true);
    try {
      const d = await api('admin', 'community_users', { q: val }, { timeout: 30000 });
      const us = d.users || [];
      if (!us.length) { usersEl.innerHTML = '<p class="tiny muted" style="padding:8px">' + t('没有找到这个用户') + '</p>'; return; }
      usersEl.innerHTML = us.map(u =>
        '<div class="cs-user" data-id="' + esc(u.user_id) + '" data-name="' + esc(u.name) + '">'
        + (u.avatar ? '<img src="' + esc(u.avatar) + '" alt="" loading="lazy" referrerpolicy="no-referrer" draggable="false">' : '<span class="cs-noimg"></span>')
        + '<span>' + esc(u.name) + '</span></div>').join('');
    } catch (e) {
      usersEl.innerHTML = '<p class="tiny muted" style="padding:8px">' + esc(e.message) + '</p>';
    } finally { btnLoading(btn, false); }
  }

  function pickUser(id, name) {
    selectedUser = { user_id: id, name: name };
    qEl.value = name; qEl.readOnly = true;
    q = name; pool = []; shown = 0; cursor = '';
    usersEl.hidden = true; list.innerHTML = ''; list.hidden = false; backBtn.hidden = false;
    loadWorks();
  }

  async function loadWorks() {
    pool = []; shown = 0; cursor = '';
    list.innerHTML = '<p class="tiny muted" style="padding:8px">' + t('正在加载作品…') + '</p>';
    more.hidden = true;
    btnLoading(btn, true);
    try {
      const d = await api('admin', 'community_search',
        { q: q, user_id: selectedUser.user_id }, { timeout: 30000 });
      pool = (d.items || []).slice();
      cursor = d.next_page_token || '';
      if (!pool.length) {
        list.innerHTML = '<p class="tiny muted" style="padding:8px">' + t('这位作者没有可收录的作品') + '</p>';
        paintMore();
      } else { list.innerHTML = ''; append(); }
    } catch (e) {
      list.innerHTML = '<p class="tiny muted" style="padding:8px">' + esc(e.message) + '</p>';
      paintMore();
    } finally { btnLoading(btn, false); }
  }

  function resetMode(next) {
    mode = next; selectedUser = null; pool = []; shown = 0; cursor = ''; qEl.readOnly = false;
    list.innerHTML = ''; list.hidden = true; usersEl.hidden = true;
    backBtn.hidden = true; more.hidden = true;
    tabs.querySelectorAll('.cs-tab').forEach(el => el.classList.toggle('on', el.dataset.mode === mode));
    qEl.placeholder = mode === 'user' ? t('输入用户名，搜索 Kimi 社区作者') : t('输入关键词，搜索 Kimi 社区作品');
  }

  async function search() {
    const val = qEl.value.trim();
    if (!val) { toast(mode === 'user' ? '请输入用户名' : '请输入搜索关键词', 'err'); return; }
    q = val;
    if (mode === 'user' && !selectedUser) { await searchUsers(val); return; }
    await loadWorks();
  }

  tabs.addEventListener('click', e => {
    const b = e.target.closest('.cs-tab');
    if (b) { resetMode(b.dataset.mode); qEl.value = ''; }
  });
  usersEl.addEventListener('click', e => {
    const row = e.target.closest('.cs-user');
    if (row) { pickUser(row.dataset.id, row.dataset.name); }
  });
  backBtn.addEventListener('click', () => {
    selectedUser = null; qEl.readOnly = false; list.innerHTML = ''; list.hidden = true;
    backBtn.hidden = true; usersEl.hidden = false;
  });

  btn.addEventListener('click', search);
  qEl.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); search(); } });

  /* 滚到列表底部自动加载下一页；more 提示条也可点击（触屏/键盘友好） */
  const atEnd = () => list.scrollTop + list.clientHeight >= list.scrollHeight - 40;
  list.addEventListener('scroll', () => {
    if (atEnd()) { if (pool.length > shown) { append(); } else { fetchMore(); } }
  });
  more.addEventListener('click', () => {
    if (pool.length > shown) { append(); } else { fetchMore(); }
  });

  /* 一键收录：复用 add_work 的手动分支（服务端会先拉取该作品的完整信息再入库） */
  list.addEventListener('click', async e => {
    const b = e.target.closest('.cs-add');
    if (!b || b.disabled) { return; }
    const id = b.dataset.id || '';
    b.disabled = true; b.textContent = t('添加中…');
    try {
      const r = await api('admin', 'add_work', { mode: 'manual', work_id: id }, { timeout: 60000 });
      b.textContent = t('已收录');
      toast('已收录：' + (b.dataset.title || id) + (r.scored === false ? '（未改动评分）' : ''));
      loadWorks(container, container.querySelector('#wq').value.trim(), state.role === 'subadmin');
    } catch (e2) {
      b.disabled = false; b.textContent = t('添加');
      toast(e2.message, 'err');
    }
  });
}

/* 评分方式：收录与「全部更新」是否重算评分。
   默认「只更新信息」——站长常按实际情况手动调分，自动重算会把这些改动抹掉，
   所以默认不覆盖评分；且只有总管理员能切换。 */
function scoreBlock() {
  return `
    <div class="panel-plain">
      <h3>评分方式</h3>
      <p class="tiny muted">
        默认「只更新信息」：<b>已收录作品</b>在更新时只改信息（标题、简介、图片、互动数等），
        <b>不覆盖评分</b>，方便按实际情况调分；<b>新收录的作品一律照常评分</b>，不受影响。
        需要把老作品的分数按算法重算时，由总管理员切到「自动评分」再点一次「全部更新」。
        （<b>副管理员只能查看，不能切换</b>。）
      </p>
      <div class="seg" id="scoreSeg" style="margin:10px 0 8px">
        <button data-a="1">自动评分</button>
        <button data-a="0">只更新信息</button>
      </div>
      <p class="tiny" id="scoreNote"></p>
    </div>`;
}

function bindScore(container) {
  const seg = container.querySelector('#scoreSeg');
  const note = container.querySelector('#scoreNote');
  if (!seg) { return; }
  const readonly = (state.role === 'subadmin');   // 副管理员只能看，不能切

  const paint = (auto) => {
    seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.a === (auto ? '1' : '0')));
    note.innerHTML = (auto
      ? '<span style="color:var(--ok,#0a0)">当前：自动评分</span> · 收录与更新都会按算法重算'
      : '<span style="color:var(--accent)">当前：只更新信息</span> · 已收录作品<b>不重算评分</b>（新收录的仍会自动评分）')
      + (readonly ? ' · <b>仅总管理员可切换</b>' : '');
  };
  const lock = (on) => seg.querySelectorAll('button').forEach(b => { b.disabled = on; });
  if (readonly) { lock(true); }

  seg.addEventListener('click', async (e) => {
    if (readonly) { return; }
    const b = e.target.closest('[data-a]');
    if (!b || b.classList.contains('on') || b.disabled) { return; }
    const auto = b.dataset.a === '1';
    lock(true);
    try {
      const d = await api('admin', 'score_mode_set', { auto: auto ? 1 : 0 });
      paint(d.auto === true);
      toast(d.auto === true ? '已恢复自动评分' : t('已关闭自动评分，之后不再改动评分'));
    } catch (e2) {
      toast(e2.message, 'err');
      try { paint((await api('admin', 'score_mode', {}, { silent: true })).auto === true); } catch (e3) {}
    }
    lock(false);
  });

  api('admin', 'score_mode', {}, { silent: true })
    .then(d => paint(d.auto === true))
    .catch(() => { note.textContent = t('读取评分方式失败，刷新页面再试'); });
}

/* 智能链接识别：原页面只是个跳转页时，改用其中的真实地址。默认开启。
   一个开关、三处可见——开关区块本身，以及收录区与批量更新区的状态行。 */
const linkStateText = (on) => '智能链接识别：<b>' + (on ? '已开启' : t('已关闭')) + '</b>';

function paintLinkState(container, on) {
  container.querySelectorAll('[data-link-state]').forEach(function (el) { el.innerHTML = linkStateText(on); });
  const seg = container.querySelector('#linkSeg');
  if (seg) { seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === (on ? '1' : '0'))); }
  const note = container.querySelector('#linkNote');
  if (note) {
    note.innerHTML = on
      ? '<span style="color:var(--accent)">当前：已开启</span> · 收录与更新时会尝试把跳转页换成真实地址'
      : '<span class="muted">当前：已关闭</span> · 作品页一律按原始地址收录';
  }
}

async function refreshLinkState(container, force) {
  if (container.__linkOn !== undefined && force !== true) { paintLinkState(container, container.__linkOn); return; }
  try {
    const d = await api('admin', 'link_mode', {}, { silent: true });
    container.__linkOn = d.on === true;
    paintLinkState(container, container.__linkOn);
  } catch (e) { /* 读不到就不显示，不打扰操作 */ }
}

function linkBlock() {
  return `
    <div class="panel-plain">
      <h3>智能链接识别</h3>
      <p class="tiny muted">
        有些作品的「页面地址」只是个跳转页（一句「正在前往…」，真正的作品在别处）。
        本功能默认开启：收录与批量更新会尝试从这类页面里找出<b>真实地址</b>并替换，
        标题与评分也改按真实页面来算。
      </p>
      <p class="tiny muted">
        判定刻意保守：先确认这页确实像跳转页，再排除常见大站与站内地址，
        <b>只认唯一一个候选链接</b>；识别不出就保持原样，不会乱改。
      </p>
      <div class="seg" id="linkSeg" style="margin:10px 0 8px">
        <button data-v="0">关闭</button>
        <button data-v="1">开启</button>
      </div>
      <p class="tiny" id="linkNote"></p>
      <button class="btn btn-sm" id="relinkBtn" style="margin-top:8px">重新识别已上线作品</button>
      <p class="tiny muted" id="relinkNote" style="margin-top:6px">
        对已收录的作品重新检查链接：识别出跳转页的会自动换成真实地址（标题一并纠正）。
        已按作品宿主直链收录的作品会自动跳过。
      </p>
    </div>`;
}

function bindLink(container) {
  const seg = container.querySelector('#linkSeg');
  if (!seg) { return; }
  const lock = (on) => seg.querySelectorAll('button').forEach(b => { b.disabled = on; });

  seg.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-v]');
    if (!b || b.classList.contains('on') || b.disabled) { return; }
    const on = b.dataset.v === '1';
    lock(true);
    try {
      const d = await api('admin', 'link_mode_set', { on: on ? 1 : 0 });
      container.__linkOn = d.on === true;
      paintLinkState(container, container.__linkOn);
      toast(d.on === true ? '已开启智能链接识别' : t('已关闭智能链接识别'));
    } catch (e2) {
      toast(e2.message, 'err');
      await refreshLinkState(container, true);
    }
    lock(false);
  });

  refreshLinkState(container);
  relinkBind(container);
}

/* 重新识别已上线作品的链接：循环调用后端，直到没有更多可处理（或达到抓取预算）。 */
function relinkBind(container) {
  const btn = container.querySelector('#relinkBtn');
  const note = container.querySelector('#relinkNote');
  if (!btn) { return; }
  const LIMIT = 8;
  btn.addEventListener('click', async () => {
    if (btn.disabled) { return; }
    btn.disabled = true;
    let scanned = 0, changed = 0, more = false, rounds = 0;
    try {
      for (; rounds < 60; rounds++) {
        const r = await api('admin', 'relink', { limit: LIMIT });
        scanned += r.scanned || 0; changed += r.changed || 0;
        note.innerHTML = '已检查 <b>' + scanned + '</b> 个，替换 <b>' + changed + '</b> 个…';
        if ((r.scanned || 0) < LIMIT) { break; }
        if (rounds === 59) { more = true; }
      }
      note.innerHTML = '完成：检查 <b>' + scanned + '</b> 个，替换 <b>' + changed + '</b> 个。'
        + (more ? ' 仍有待处理，稍后再点一次可继续。' : '');
      toast('重新识别完成：替换 ' + changed + ' 个');
    } catch (e) {
      note.innerHTML = t('出错：') + e.message;
      toast(e.message, 'err');
    }
    btn.disabled = false;
  });
}

function refreshBlock() {
  return `
    <div class="panel-plain">
      <h3>一键更新全部作品</h3>
      <p class="tiny muted">按社区最新数据更新全部作品（含 CDN 直链）。按排名从高到低分批抓取，可随时停止。</p>
      <p class="tiny muted" data-link-state style="margin-top:6px"></p>
      <div class="setting-row" style="border:0;padding:4px 0">
        <span class="muted tiny">评分</span>
        <div class="seg seg-mini" id="rfScoreSeg" style="margin-left:8px">
          <button data-s="1" class="on">按最新算法重算六维</button>
          <button data-s="0">只更新信息</button>
        </div>
      </div>
      <p class="tiny muted" id="rfScoreNote" style="margin:0 0 8px">重算会按当前算法刷新六维与总分（会覆盖手工调分）。</p>
      <p class="tiny muted" id="recalcNote" style="margin:0 0 8px"></p>
      <div class="prog" id="refreshProg" hidden><div class="prog-bar"><i style="width:0%"></i></div><span class="tiny" id="refreshText"></span></div>
      <button class="btn btn-sm" id="refreshBtn">开始更新</button>
      <button class="btn-ghost btn-sm" id="refreshStop" hidden>停止</button>
      <button class="btn-ghost btn-sm" id="pruneBtn" style="margin-left:8px">清理无效作品</button>
    </div>`;
}

function reclassifyBlock() {
  return `
    <div class="panel-plain">
      <h3>一键更换分区</h3>
      <p class="tiny muted">
        由 AI 模型读作品的标题与简介，判断它更接近 <b>游戏 / 工具 / 文学 / 二创</b> 中的哪一类。
        模型把握不大时保持原分区不动；模型不可用时回退关键词规则，每条都会标出判定来源。
      </p>
      <p class="tiny muted" id="rcChannel" style="margin-top:6px"></p>
      <div class="prog" id="rcProg" hidden><div class="prog-bar"><i style="width:0%"></i></div><span class="tiny" id="rcText"></span></div>
      <div class="row-gap">
        <button class="btn btn-sm" id="rcPreviewBtn">预览变更</button>
        <button class="btn-sm btn-ghost" id="rcApplyBtn" disabled>执行变更</button>
      </div>
      <div id="rcPreview" hidden style="margin-top:12px"></div>

      <hr style="border:0;border-top:1px solid var(--border-soft);margin:18px 0 14px">

      <h3>手工批量迁移</h3>
      <p class="tiny muted">把某个分区的作品整体并入另一个分区，用于「这个分区不想要了，全部并过去」。</p>
      <div class="setting-row" style="border:0;padding:4px 0">
        <span class="muted">从</span>
        <div class="seg seg-mini" id="mvFrom">
          <button data-c="all" class="on">全部</button>
          <button data-c="game">游戏</button>
          <button data-c="tool">工具</button>
          <button data-c="literature">文学</button>
          <button data-c="fanart">二创</button>
        </div>
      </div>
      <div class="setting-row" style="border:0;padding:4px 0">
        <span class="muted">到</span>
        <div class="seg seg-mini" id="mvTo">
          <button data-c="game" class="on">游戏</button>
          <button data-c="tool">工具</button>
          <button data-c="literature">文学</button>
          <button data-c="fanart">二创</button>
        </div>
      </div>
      <button class="btn btn-sm" id="mvBtn" style="margin-top:8px">执行迁移</button>
    </div>`;
}

/* ---------- 作品档案：按作品（而非社区 ID）编辑 ---------- */
function seriesBlock() {
  return `
    <div class="panel-plain" id="serBlock">
      <h3>${IC('user.admin', 'ico-sm')}作品档案（按作品编辑）</h3>
      <p class="tiny muted">输入作品页 ID，查看它的所有版本与分支；可改名、设父级、断开分支、锁定关系。</p>
      <div class="prow">
        <input class="input" id="serWid" placeholder="作品页 ID（数字）" inputmode="numeric" autocomplete="off">
        <button class="btn btn-sm" id="serGo" type="button">查看</button>
        <button class="btn btn-sm btn-ghost" id="serBackfill" type="button">批量归并一批</button>
      </div>
      <div id="serBody"></div>
    </div>`;
}

function bindSeries(container) {
  const body = container.querySelector('#serBody');
  if (!body) { return; }
  let cur = null;

  async function open() {
    const wid = Number(container.querySelector('#serWid').value.trim());
    if (!wid) { toast('请输入作品页 ID', 'bad'); return; }
    body.innerHTML = '<div class="skeleton" style="height:80px"></div>';
    try {
      cur = await api('admin', 'series_detail', { work_id: wid }, { silent: true });
      paint();
    } catch (e) {
      body.innerHTML = '<p class="tiny muted">' + esc(e.message || '读取失败') + '</p>';
    }
  }

  function paint() {
    const s = cur.series;
    const rel = cur.releases || [];
    const forks = cur.forks || [];
    body.innerHTML = `
      <div class="prow" style="align-items:center;gap:8px;margin-top:10px">
        <span style="flex:1;min-width:0"><b>${esc(s.title)}</b>
          <span class="tiny muted"> · ${esc(s.key)} · ${esc(s.author)} · ${Number(s.forks)} 个分支 · ${s.locked ? '已锁定' : '未锁定'}</span></span>
        <button class="btn btn-sm" data-sop="rename" type="button">改名</button>
        <button class="btn btn-sm" data-sop="${s.locked ? 'lock0' : 'lock1'}" type="button">${s.locked ? '解锁' : '锁定'}</button>
      </div>
      ${cur.parent ? `<div class="prow" style="align-items:center;gap:8px">
        <span class="tiny muted" style="flex:1">二创自《${esc(cur.parent.title)}》（${esc(cur.parent.author)} · ${esc(cur.parent.key)}）</span>
        <button class="btn btn-sm btn-ghost" data-sop="detach" type="button">断开分支</button>
      </div>` : `<div class="prow" style="align-items:center;gap:8px">
        <input class="input" id="serParentKey" placeholder="父作品标识（W + 10 位十六进制）" style="flex:1;min-width:0">
        <button class="btn btn-sm" data-sop="fork" type="button">设为分支</button>
      </div>`}
      <div class="card-title" style="margin-top:12px">版本（${rel.length}）</div>
      ${rel.map(r => `<div class="rel-row"><span class="rel-v">${esc(r.version || r.kind || '版本')}</span>
        <b>${esc(r.title)}</b><span class="tiny muted">${esc(r.time)} · ${esc(r.community_id)} · ${Number(r.score)} 分</span></div>`).join('') || '<p class="tiny muted">暂无版本。</p>'}
      <div class="card-title" style="margin-top:12px">分支（${forks.length}）</div>
      ${forks.map(f => `<div class="rel-row"><b>${esc(f.title)}</b>
        <span class="tiny muted">${esc(f.author)} · ${Number(f.score)} 分 · ${esc(f.series_key)}</span></div>`).join('') || '<p class="tiny muted">暂无分支。</p>'}
    `;
  }

  container.querySelector('#serGo').addEventListener('click', open);
  container.querySelector('#serWid').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); open(); } });

  container.querySelector('#serBackfill').addEventListener('click', async () => {
    const b = container.querySelector('#serBackfill');
    btnLoading(b, true);
    try {
      const r = await api('admin', 'series_backfill', { limit: 20 }, { silent: true });
      toast('已归并 ' + Number(r.done || 0) + ' 条，剩余 ' + Number(r.left || 0) + ' 条');
    } catch (e) { toast(e.message || '归并失败', 'bad'); }
    btnLoading(b, false);
  });

  body.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-sop]');
    if (!b || !cur) { return; }
    const op = b.dataset.sop;
    const wid = Number(container.querySelector('#serWid').value.trim());
    try {
      if (op === 'rename') {
        const t = await prompt_('改名', '新的作品名', '保存', cur.series.title);
        if (!t) { return; }
        await api('admin', 'series_save', { work_id: wid, op: 'rename', title: t });
      } else if (op === 'detach') {
        if (!(await dialog('断开分支', '断开后它将成为独立作品，确定？', '断开'))) { return; }
        await api('admin', 'series_save', { work_id: wid, op: 'detach' });
      } else if (op === 'fork') {
        const key = (container.querySelector('#serParentKey').value || '').trim();
        if (!key) { toast('请填写父作品标识', 'bad'); return; }
        await api('admin', 'series_save', { work_id: wid, op: 'fork', parent_series_key: key });
      } else if (op === 'lock0' || op === 'lock1') {
        await api('admin', 'series_save', { work_id: wid, op: 'lock', locked: op === 'lock1' ? 1 : 0 });
      }
      toast('已保存');
      await open();
    } catch (err) {
      toast(err.message || '操作失败', 'bad');
    }
  });
}

/* ---------- 待认领作品：管理员直接确认归属 ---------- */
function canaryBlock() {
  return `
    <div class="panel-plain" id="cnBlock">
      <h3>${IC('user.admin', 'ico-sm')}异常访问留痕</h3>
      <p class="tiny muted">记录对废弃入口与遗留备份的访问：时间、IP 掩码、User-Agent、来源页。仅记录，不阻断，不发邮件。</p>
      <div id="cnSum" class="tiny muted">读取中…</div>
      <div id="cnFiles" style="margin:8px 0"></div>
      <div id="cnTk" class="prow" style="flex-wrap:wrap;gap:6px;margin-bottom:8px"></div>
      <div id="cnList"><div class="skeleton" style="height:60px"></div></div>
    </div>`;
}

function bindCanary(container) {
  const root = container.querySelector('#cnBlock');
  if (!root) { return; }
  const sum = root.querySelector('#cnSum');
  const files = root.querySelector('#cnFiles');
  const tkBox = root.querySelector('#cnTk');
  const list = root.querySelector('#cnList');
  let cur = '';

  const KIND = { word: '文档', env: '配置', conf: '配置', zip: '压缩包', html: '页面', sh: '脚本' };

  async function loadHits() {
    list.innerHTML = '<div class="skeleton" style="height:40px"></div>';
    try {
      const d = await api('admin', 'canary_hits', { token: cur, limit: 100 }, { silent: true });
      const rows = (d && d.list) || [];
      list.innerHTML = rows.length ? rows.map(h => `
        <div class="prow" style="align-items:flex-start;gap:8px;border-bottom:1px solid var(--line,#eee);padding:6px 0">
          <span class="tiny muted" style="width:132px;flex:none">${esc((h.created_at || '').replace('T', ' ').replace('Z', ''))} UTC</span>
          <span style="flex:1;min-width:0">
            ${Number(h.alert) ? '<span class="sb-tag" style="background:#fee2e2;color:#b91c1c;margin-right:6px">历史凭据</span>' : ''}
            <b>${esc(h.ip_masked || '—')}</b>
            <span class="tiny muted"> · ${esc(h.file || h.token || '')}</span>
            <div class="tiny muted" style="word-break:break-all">${esc(h.ua || '无 UA')}</div>
            ${h.referer ? `<div class="tiny muted" style="word-break:break-all">来源 ${esc(h.referer)}</div>` : ''}
          </span>
        </div>`).join('') : '<p class="tiny muted">还没有命中记录。</p>';
    } catch (e) {
      list.innerHTML = '<p class="tiny muted">' + esc(e.message || '读取失败') + '</p>';
    }
  }

  async function load() {
    try {
      const d = await api('admin', 'canary_list', null, { silent: true });
      const tks = (d && d.tokens) || [];
      sum.innerHTML = `共 <b>${d.total || 0}</b> 次命中` +
        (d.alerts ? `，其中 <b style="color:#b91c1c">${d.alerts}</b> 条使用历史凭据` : '') +
        (d.last ? `，最近一次 ${esc(String(d.last).replace('T', ' ').replace('Z', ''))} UTC` : '。');
      const fl = d.files || {};
      files.innerHTML = Object.keys(fl).map(k =>
        `<span class="sb-tag" style="margin:0 6px 6px 0">${esc(k)}<span class="tiny muted"> · ${esc(KIND[fl[k]] || fl[k])}</span></span>`).join('');
      tkBox.innerHTML = [`<button class="btn btn-sm${cur === '' ? ' btn-pri' : ''}" data-tk="" type="button">全部</button>`]
        .concat(tks.map(t => `<button class="btn btn-sm${cur === t.token ? ' btn-pri' : ''}" data-tk="${esc(t.token)}" type="button">${esc(t.name || t.token)} · ${t.hits}</button>`))
        .join('');
    } catch (e) {
      sum.textContent = e.message || '读取失败';
    }
    loadHits();
  }

  tkBox.addEventListener('click', ev => {
    const b = ev.target.closest('[data-tk]');
    if (!b) { return; }
    cur = b.getAttribute('data-tk') || '';
    tkBox.querySelectorAll('[data-tk]').forEach(x => x.classList.toggle('btn-pri', (x.getAttribute('data-tk') || '') === cur));
    loadHits();
  });

  load();
}

function authorPendingBlock() {
  return `
    <div class="panel-plain" id="apBlock">
      <h3>${IC('user.admin', 'ico-sm')}待认领作品</h3>
      <p class="tiny muted">判定为他人作品冒用、尚未确认归属的作品。可直接搜索作者并指定，指定后立即上线。</p>
      <div id="apList"><div class="skeleton" style="height:60px"></div></div>
      <div id="apPicker" hidden style="margin-top:10px">
        <div class="prow">
          <input class="input" id="apQ" placeholder="搜索 Kimi 社区用户（名称或 ID）" autocomplete="off">
          <button class="btn btn-sm" id="apSearch">搜索</button>
        </div>
        <div id="apUsers"></div>
      </div>
    </div>`;
}

function bindAuthorPending(container) {
  const list = container.querySelector('#apList');
  if (!list) { return; }
  let pickedWork = null;

  async function load() {
    try {
      const d = await api('admin', 'author_pending', null, { silent: true });
      const rows = (d && d.list) || [];
      list.innerHTML = rows.length
        ? rows.map(w => `
          <div class="prow" style="align-items:center;gap:8px">
            <span style="flex:1;min-width:0">
              <b>${esc(w.title || '')}</b>
              <span class="tiny muted"> · ${esc(w.author_name || '')} · ${esc(w.community_id || '')}${w.author_note ? ' · ' + esc(w.author_note) : ''}</span>
            </span>
            <button class="btn btn-sm" data-ap="${w.id}" data-t="${esc(w.title || '')}" type="button">指定作者</button>
          </div>`).join('')
        : '<p class="tiny muted">没有待认领作品。</p>';
    } catch (e) {
      list.innerHTML = '<p class="tiny muted">' + esc(e.message || '读取失败') + '</p>';
    }
  }

  async function searchUsers() {
    const q = container.querySelector('#apQ').value.trim();
    const box = container.querySelector('#apUsers');
    if (!q) { box.innerHTML = '<p class="tiny muted">请输入作者名称或 ID。</p>'; return; }
    box.innerHTML = '<p class="tiny muted">搜索中…</p>';
    try {
      const d = await api('admin', 'community_users', { q }, { silent: true });
      const us = (d && d.users) || [];
      box.innerHTML = us.length ? us.map(u => `
        <div class="sb-user" data-id="${esc(u.user_id)}" data-name="${esc(u.name)}" data-avatar="${esc(u.avatar || '')}">
          ${u.avatar ? `<img src="${esc(u.avatar)}" alt="" loading="lazy" draggable="false">` : '<span class="sb-noimg"></span>'}
          <div class="sb-hit-main"><b>${esc(u.name)}</b><span class="tiny muted">${esc(u.user_id)}</span></div>
          <span class="sb-tag">指定</span>
        </div>`).join('') : '<p class="tiny muted">没有找到这个用户。</p>';
    } catch (e) {
      box.innerHTML = '<p class="tiny muted">' + esc(e.message || '搜索失败') + '</p>';
    }
  }

  list.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ap]');
    if (!b) { return; }
    pickedWork = { id: Number(b.dataset.ap), title: b.dataset.t || '' };
    container.querySelector('#apPicker').hidden = false;
    container.querySelector('#apUsers').innerHTML = '';
    const q = container.querySelector('#apQ');
    q.value = '';
    q.focus();
  });

  container.querySelector('#apSearch').addEventListener('click', searchUsers);
  container.querySelector('#apQ').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); searchUsers(); }
  });

  container.querySelector('#apUsers').addEventListener('click', async (e) => {
    const u = e.target.closest('.sb-user');
    if (!u || !pickedWork) { return; }
    const name = u.dataset.name || '';
    if (!(await dialog('确认归属', '把《' + esc(pickedWork.title) + '》的署名改给「' + esc(name) + '」并立即上线？', '确认'))) { return; }
    try {
      await api('admin', 'author_assign', {
        work_id: pickedWork.id,
        target_user_id: u.dataset.id,
        target_name: name,
        target_avatar: u.dataset.avatar || '',
      });
      toast('已确认归属并上线');
      container.querySelector('#apPicker').hidden = true;
      pickedWork = null;
      load();
    } catch (err) {
      toast(err.message || '操作失败', 'bad');
    }
  });

  load();
}

function workListBlock(editable) {
  return `
    <div class="panel-plain">
      <h3>作品管理</h3>
      <div class="prow">
        <input class="input" id="wq" placeholder="搜索标题 / 作者 / 作品 ID">
        <div class="seg seg-mini" id="wSizeSeg" role="group" aria-label="每页条数">
          <button data-sz="10">10</button>
          <button data-sz="20" class="on">20</button>
          <button data-sz="50">50</button>
        </div>
        <button class="btn btn-sm" id="wSearch">搜索</button>
      </div>
      <div id="workList"><div class="skeleton" style="height:80px"></div></div>
      <div class="pager" id="workPager"></div>
    </div>
    ${editable ? '<div id="editorHost"></div>' : ''}`;
}

/* ============================================================
 * 概览 / 图表
 * ============================================================ */
function renderOverview(box, ov, root) {
  const items = [
    [t('用户总量'), ov.users_total], [t('今日新增'), ov.users_today],
    [t('在榜作品'), ov.works_total], [t('总点赞'), ov.votes_total],
    [t('评论数'), ov.comments_total], [t('消息数'), ov.messages_total],
    [t('反馈数'), ov.feedback_total], [t('累计登录'), ov.logins_total],
    [t('作品更新'), ov.updates_total], [t('AI 调用'), ov.ai_calls_total],
    ['AI tokens', ov.ai_tokens_total],
    [t('本站模型 tokens'), ov.ai_tokens_glm], [t('模型网关 tokens'), ov.ai_tokens_gateway],
  ];
  if (Number(ov.ai_tokens_legacy || 0) > 0) { items.push([t('早期未区分 tokens'), ov.ai_tokens_legacy]); }
  box.innerHTML = items.map(x => `<div class="stat-box"><div class="k">${esc(x[0])}</div><div class="v">${Number(x[1] || 0)}</div></div>`).join('');
  const seg = (root || document).querySelector('#rangeSeg');
  if (seg && !seg.dataset.bound) {
    seg.dataset.bound = '1';
    seg.addEventListener('click', e => {
      const b = e.target.closest('[data-r]'); if (!b) return;
      seg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
      loadStats(b.dataset.r, root || document);
    });
  }
}

/* ============================================================
 * AI 用量排行（按通道分账）
 * 两种通道分开看：glm = 本站模型，gateway = 模型网关（免费模型）。
 * 「选了免费模型但实际回退到本站模型」的账记在本站模型，如实反映真实消耗。
 * ============================================================ */
/* AI 用量排行（按通道分账、可翻页）：主管理员与副管理员都能看 */
function aiRankBlock() {
  return `
    <div class="panel-plain">
      <h3>AI 用量排行</h3>
      <div class="seg" id="aiChSeg" style="margin:10px 0 8px">
        <button data-ch="" class="on">全部</button>
        <button data-ch="glm">本站模型</button>
        <button data-ch="gateway">模型网关</button>
      </div>
      <p class="tiny muted" id="aiChNote" style="margin-bottom:8px"></p>
      <div id="aiRank"><div class="skeleton" style="height:80px"></div></div>
      <div class="pager" id="aiRankPager"></div>
    </div>`;
}

function bindAiRank(container) {
  const seg = container.querySelector('#aiChSeg');
  const box = container.querySelector('#aiRank');
  const note = container.querySelector('#aiChNote');
  const pager = container.querySelector('#aiRankPager');
  if (!seg || !box) { return; }

  let ch = '';

  const paintNote = (s) => {
    if (!note || !s) { return; }
    const parts = ['本站模型 ' + Number(s.glm.tokens).toLocaleString() + ' tokens（' + Number(s.glm.calls) + ' 次）',
                   '模型网关 ' + Number(s.gateway.tokens).toLocaleString() + ' tokens（' + Number(s.gateway.calls) + ' 次）'];
    if (Number(s.legacy.tokens) > 0) { parts.push('分账前的旧记录 ' + Number(s.legacy.tokens).toLocaleString() + ' tokens'); }
    note.textContent = parts.join(' · ');
  };

  const load = async (page) => {
    const pg = Math.max(1, Number(page || 1));
    box.innerHTML = '<div class="skeleton" style="height:80px"></div>';
    if (pager) { pager.innerHTML = ''; }
    let d;
    try { d = await api('dashboard', 'ai_rank', { ch: ch, page: pg }, { silent: true }); }
    catch (e) { box.innerHTML = '<div class="tiny muted">读取失败，稍后再试</div>'; return; }
    paintNote(d.split);
    const items = (d && d.items) || [];
    if (!items.length) {
      box.innerHTML = '<div class="tiny muted">' + (pg > 1 ? '这一页没有记录了。' : t('这条通道还没有用量记录。')) + '</div>';
      if (pager && pg > 1) {
        pager.innerHTML = '<button class="btn-ghost btn-sm" data-pg="' + (pg - 1) + '">上一页</button>';
        pager.querySelectorAll('[data-pg]').forEach(b => b.addEventListener('click', () => load(Number(b.dataset.pg))));
      }
      return;
    }
    const max = Math.max.apply(null, items.map(x => Number(x.tokens) || 0)) || 1;
    const from = (pg - 1) * (Number(d.size) || items.length);   // 序号跨页连续
    box.innerHTML = '<table class="table"><thead><tr><th>#</th><th>账号</th><th>tokens</th><th>调用</th></tr></thead><tbody>'
      + items.map((x, i) => `<tr>
        <td class="tiny">${from + i + 1}</td>
        <td>${userName(x.name, 'user')}</td>
        <td>${Number(x.tokens).toLocaleString()}
          <div style="height:4px;margin-top:4px;border-radius:2px;background:var(--border-soft)">
            <i style="display:block;height:100%;width:${Math.max(4, Math.round(Number(x.tokens) / max * 100))}%;border-radius:2px;background:var(--accent)"></i>
          </div>
        </td>
        <td class="tiny">${Number(x.calls)} 次</td>
      </tr>`).join('') + '</tbody></table>';

    if (pager) {
      const pages = Math.max(1, Number(d.total_pages || 1));
      pager.dataset.page = String(pg);
      pager.innerHTML = pages <= 1 ? ''
        : `<button class="btn-ghost btn-sm" data-pg="${pg - 1}" ${pg <= 1 ? 'disabled' : ''}>上一页</button>
           <span class="tiny">第 ${pg} / ${pages} 页 · 共 ${Number(d.total) || 0} 个账号</span>
           <button class="btn-ghost btn-sm" data-pg="${pg + 1}" ${pg >= pages ? 'disabled' : ''}>下一页</button>
           <button class="btn-ghost btn-sm" data-pg="${pages}" ${pg >= pages ? 'disabled' : ''}>末页</button>`;
      pager.querySelectorAll('[data-pg]').forEach(b => b.addEventListener('click', () => load(Number(b.dataset.pg))));
    }
  };

  seg.addEventListener('click', e => {
    const b = e.target.closest('[data-ch]'); if (!b) return;
    seg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    ch = b.dataset.ch;
    load(1);          // 换通道回到第一页
  });
  load(1);
}

async function loadStats(range, container) {
  const area = container.querySelector('#chartArea');
  if (!area) { return; }
  /* 图例与分布图的容器只有管理员面板才有（副管理员面板不给分布）——
     必须逐个判空。此前只挡了 chartArea，副管理员一进来就因 distArea 为 null
     抛「Cannot set properties of null」，再被 catch 吞成「加载失败」。 */
  const legend = container.querySelector('#legend');
  const dist   = container.querySelector('#distArea');
  try {
    const d = await api('dashboard', 'stats', { range: range });
    const series = d.series || [];
    const metrics = [
      { k: 'signups', n: t('注册'), c: '#7C3AED' }, { k: 'logins', n: t('登录'), c: '#007AFF' },
      { k: 'votes', n: t('点赞'), c: '#f59e0b' }, { k: 'work_updates', n: t('作品更新'), c: '#10b981' },
      { k: 'ai_calls', n: t('AI 调用'), c: '#ef4444' }, { k: 'comments', n: t('评论'), c: '#8b5cf6' },
      { k: 'messages', n: t('消息'), c: '#06b6d4' },
    ];
    if (legend) { legend.innerHTML = metrics.map(m => `<span><i style="background:${m.c}"></i>${esc(m.n)}</span>`).join(''); }
    area.innerHTML = lineChart(d.labels || [], series, metrics);
    if (dist) {
      dist.innerHTML = `
        <div class="tiny" style="margin-bottom:6px">作品分类</div>
        ${barChart((d.category_dist || []).map(c => ({ n: catName(c.category), v: Number(c.n) })))}
        <div class="tiny" style="margin:10px 0 6px">评级分布</div>
        ${barChart((d.rating_dist || []).map(r => ({ n: r.rating, v: Number(r.n) })))}`;
    }
  } catch (e) {
    area.innerHTML = `<div class="tiny">加载失败：${esc(e.message)}</div>`;
  }
}

function barChart(items) {
  const max = Math.max(1, ...items.map(i => i.v));
  return `<div class="chart-row">${items.map(i =>
    `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px" title="${esc(i.n)}：${i.v}">
       <span class="tiny" style="font-weight:700">${i.v}</span>
       <div class="bar" style="width:100%;height:${Math.max(3, Math.round(i.v / max * 104))}px"></div>
       <span class="tiny">${esc(i.n)}</span>
     </div>`).join('')}</div>`;
}

function lineChart(labels, series, metrics) {
  const W = 700, H = 160, pad = 24;
  const max = Math.max(1, ...series.flatMap(s => metrics.map(m => Number(s[m.k]) || 0)));
  const stepX = series.length > 1 ? (W - pad * 2) / (series.length - 1) : 0;
  let out = `<svg viewBox="0 0 ${W} ${H}" class="line-svg" preserveAspectRatio="none">`;
  for (let g = 0; g <= 4; g++) {
    const y = H - pad - (g / 4) * (H - pad * 2);
    out += `<line x1="${pad}" y1="${y.toFixed(1)}" x2="${W - pad}" y2="${y.toFixed(1)}" stroke="#eceef1"/>`;
    out += `<text x="4" y="${(y + 3).toFixed(1)}" font-size="9" fill="#a0a4ad">${Math.round(max * g / 4)}</text>`;
  }
  metrics.forEach(m => {
    const pts = series.map((s, i) => {
      const x = pad + i * stepX;
      const y = H - pad - ((Number(s[m.k]) || 0) / max) * (H - pad * 2);
      return x.toFixed(1) + ',' + y.toFixed(1);
    }).join(' ');
    out += `<polyline points="${pts}" fill="none" stroke="${m.c}" stroke-width="2" stroke-linejoin="round"/>`;
  });
  const every = Math.max(1, Math.ceil(series.length / 8));
  series.forEach((s, i) => {
    if (i % every !== 0) return;
    out += `<text x="${(pad + i * stepX).toFixed(0)}" y="${H - 6}" font-size="9" fill="#8a8f99" text-anchor="middle">${esc(labels[i] || '')}</text>`;
  });
  return out + '</svg>';
}

/* ============================================================
 * 社区凭证 · 扫码填写
 * 仿 Kimi 官方 web 端登录：向 auth.kimi.com 申请登录码 → 渲染官网同款二维码
 *   https://www.kimi.com/wechat/mp/auth?id=<code>&device_id=<webId>
 * 微信与 Kimi App 扫的都是这一张 → 轮询 GetLoginQRCodeStatus，SUCCESS 时取回登录态。
 * 轮询由 Web Worker 心跳驱动：手机确认往往发生在管理员切走标签页之后，而后台标签页
 * 会节流甚至冻结主线程定时器，用 Worker 才不会漏掉那次「已确认」。
 * ============================================================ */
const TOKQR_AUTH = 'https://auth.kimi.com/api/account.gateway.v1.AuthService/';
const TOKQR_LIBS = [
  'https://gcore.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js',
  'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js',
];
let tokqrLibP = null;
let tokqrBeat = null, tokqrBeatUrl = '', tokqrTimer = 0, tokqrActive = false;
let tokqrBusy = false, tokqrLast = 0, tokqrCode = '', tokqrUntil = 0;
let tokqrTick = null;   /* 单独声明：构建闸门只认「let 后第一个标识符」 */
let tokqrOnVis = null;

function tokqrRpc(method, payload) {
  return fetch(TOKQR_AUTH + method, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {}),
    credentials: 'omit',
    cache: 'no-store',
  }).then(r => {
    if (!r.ok) { throw new Error('HTTP ' + r.status); }
    return r.json();
  });
}

function tokqrLib() {
  if (typeof window.qrcode === 'function') { return Promise.resolve(true); }
  if (tokqrLibP) { return tokqrLibP; }
  tokqrLibP = new Promise(resolve => {
    let i = 0;
    const next = () => {
      if (i >= TOKQR_LIBS.length) { resolve(false); return; }
      const s = document.createElement('script');
      s.src = TOKQR_LIBS[i++];
      s.onload = () => resolve(typeof window.qrcode === 'function');
      s.onerror = next;
      document.head.appendChild(s);
    };
    next();
  });
  return tokqrLibP;
}

function tokqrPaint(box, text) {
  box.innerHTML = '';
  if (typeof window.qrcode !== 'function') { box.textContent = text; return false; }
  try {
    const qr = window.qrcode(0, 'M');
    qr.addData(text); qr.make();
    box.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
    const svg = box.querySelector('svg');
    if (svg) { svg.setAttribute('width', '100%'); svg.setAttribute('height', '100%'); }
    return true;
  } catch (e) { box.textContent = text; return false; }
}

/* 设备标识：官网取火山引擎的 webId；本站拿不到，用一个持久化的等价标识 */
function tokqrWid() {
  let id = '';
  try { id = localStorage.getItem('kimi_qr_wid') || ''; } catch (e) {}
  if (id) { return id; }
  const a = new Uint8Array(8);
  try { crypto.getRandomValues(a); } catch (e) { for (let i = 0; i < 8; i++) { a[i] = Math.floor(Math.random() * 256); } }
  id = 'w' + Date.now().toString(36) + Array.from(a).map(x => x.toString(16).padStart(2, '0')).join('');
  try { localStorage.setItem('kimi_qr_wid', id); } catch (e) {}
  return id;
}

function tokqrHint(kind, text) {
  const el = document.getElementById('tokQRHint');
  if (!el) { return; }
  el.className = 'qr-hint' + (kind ? ' ' + kind : '');
  el.textContent = text;
}

function tokqrStop() {
  tokqrActive = false;
  if (tokqrTimer) { clearTimeout(tokqrTimer); tokqrTimer = 0; }
  if (tokqrBeat) { try { tokqrBeat.terminate(); } catch (e) {} tokqrBeat = null; }
  if (tokqrBeatUrl) { try { URL.revokeObjectURL(tokqrBeatUrl); } catch (e) {} tokqrBeatUrl = ''; }
  if (tokqrOnVis) { try { document.removeEventListener('visibilitychange', tokqrOnVis); } catch (e) {} tokqrOnVis = null; }
  tokqrBusy = false;
}

/* Web Worker 心跳；环境禁用 Blob Worker（如严格 CSP）时返回 false，调用方回退主线程 setTimeout */
function tokqrHeartbeat(ms, fn) {
  try {
    const src = 'var t=null;self.onmessage=function(e){if(e.data==="start"){if(t)clearInterval(t);t=setInterval(function(){self.postMessage(1)},' + ms + ');}else if(e.data==="stop"){if(t)clearInterval(t);t=null;}};';
    tokqrBeatUrl = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    tokqrBeat = new Worker(tokqrBeatUrl);
    tokqrBeat.onmessage = () => { try { fn(); } catch (e) {} };
    tokqrBeat.postMessage('start');
    return true;
  } catch (e) {
    if (tokqrBeat) { try { tokqrBeat.terminate(); } catch (e2) {} tokqrBeat = null; }
    if (tokqrBeatUrl) { try { URL.revokeObjectURL(tokqrBeatUrl); } catch (e2) {} tokqrBeatUrl = ''; }
    return false;
  }
}

/* 登录响应里挑 accessToken（字段名不确定，逐层兜底） */
function tokqrToken(d) {
  if (!d || typeof d !== 'object') { return ''; }
  for (const k of Object.keys(d)) {
    const v = d[k];
    if (v && typeof v === 'object') {
      for (const kk of ['accessToken', 'access_token', 'token']) {
        if (typeof v[kk] === 'string' && v[kk]) { return v[kk]; }
      }
    }
  }
  return '';
}

async function tokqrStart() {
  tokqrStop();
  if (!document.getElementById('tokQRBox')) { return; }
  document.getElementById('tokQRBox').innerHTML = '<span class="muted tiny">正在获取二维码…</span>';
  tokqrHint('', '正在获取二维码…');
  if (!(await tokqrLib()) || !document.getElementById('tokQRBox')) {
    tokqrHint('bad', t('二维码组件加载失败，可改用「下载 Token 脚本」'));
    return;
  }
  let code = '';
  try {
    const d = await tokqrRpc('CreateLoginQRCode', {});
    code = (d && d.code) ? String(d.code) : '';
  } catch (e) {
    tokqrHint('bad', t('获取二维码失败：') + (e.message || t('网络错误')));
    return;
  }
  if (!code || !document.getElementById('tokQRBox')) {
    tokqrHint('bad', t('服务端未返回登录码，可改用「下载 Token 脚本」'));
    return;
  }
  tokqrCode = code;
  const url = 'https://www.kimi.com/wechat/mp/auth?id=' + encodeURIComponent(code)
            + '&device_id=' + encodeURIComponent(tokqrWid());
  if (!tokqrPaint(document.getElementById('tokQRBox'), url)) {
    tokqrHint('bad', t('二维码渲染失败，可改用「下载 Token 脚本」'));
    return;
  }
  tokqrHint('', '请用 微信 或 Kimi App 扫码');

  tokqrActive = true;
  tokqrUntil = Date.now() + 5 * 60 * 1000;
  tokqrLast = 0; tokqrBusy = false;
  tokqrTick = async () => {
    if (!tokqrActive) { return; }
    const now = Date.now();
    if (tokqrBusy || now - tokqrLast < 900) { return; }        // 防重入 + 去抖
    if (!document.getElementById('tokQRBox') || !tokqrCode) { tokqrStop(); return; }
    if (now > tokqrUntil) { tokqrHint('bad', t('二维码已过期，点「刷新二维码」重试')); tokqrStop(); return; }
    tokqrLast = now; tokqrBusy = true;
    try {
      const d = await tokqrRpc('GetLoginQRCodeStatus', { code: tokqrCode });
      const st = String((d && d.status) || '');
      if (st.indexOf('SUCCESS') > -1) {
        const tok = (d && (d.accessToken || d.access_token || d.token)) || tokqrToken(d);
        if (tok) {
          const inp = document.getElementById('tokInput');
          if (inp) { inp.value = tok; }
          tokqrHint('ok', t('已填入输入框，点「仅保存凭证」完成'));
          tokqrStop();
          toast('已获取登录态，点「仅保存凭证」保存');
        } else {
          tokqrHint('bad', t('登录成功但未取到令牌，可改用「下载 Token 脚本」'));
          tokqrStop();
        }
        return;
      }
      if (st.indexOf('EXPIRED') > -1) {
        tokqrHint('bad', t('二维码已过期，点「刷新二维码」重试')); tokqrStop(); return;
      }
      const scanned = st.indexOf('SCANNED') > -1;
      tokqrHint(scanned ? 'wait' : '', scanned ? '已扫码，请在手机上确认' : t('请用 微信 或 Kimi App 扫码'));
    } catch (e) {
      tokqrLast = 0;                                           // 网络抖动：保留轮询，下一拍重试
    } finally { tokqrBusy = false; }
  };
  if (!tokqrHeartbeat(1200, tokqrTick)) {                       // 主线程定时器兜底
    const loop = () => {
      if (!tokqrActive) { return; }
      Promise.resolve(tokqrTick()).finally(() => { if (tokqrActive) { tokqrTimer = setTimeout(loop, 1200); } });
    };
    tokqrTimer = setTimeout(loop, 1200);
  }
  tokqrOnVis = () => { if (!document.hidden) { tokqrTick(); } };   // 回到前台立即补一次
  document.addEventListener('visibilitychange', tokqrOnVis);
}

function bindTokenScan(container) {
  const scanBtn = container.querySelector('#tokScanBtn');
  const wrap = container.querySelector('#tokQR');
  if (!scanBtn || !wrap) { return; }
  tokqrStop();                                                 // 重新渲染时先收掉上一次的等待
  scanBtn.addEventListener('click', () => {
    const open = wrap.hidden;
    wrap.hidden = !open;
    scanBtn.classList.toggle('is-open', open);
    if (open) { tokqrStart(); } else { tokqrStop(); }
  });
  const rf = container.querySelector('#tokQRRefresh');
  if (rf) { rf.addEventListener('click', tokqrStart); }
}

/* ============================================================
 * 凭证 / 添加作品（含快捷搜索）
 * ============================================================ */
function bindCredential(container) {
  bindTokenScan(container);
  const btn = container.querySelector('#saveTokBtn');
  if (btn) {
    btn.addEventListener('click', async () => {
      const tokField = container.querySelector('#tokInput').value.trim();
      if (!tokField) { toast('请填写 cookie/token', 'err'); return; }
      try { await api('admin', 'token_set', { kimi_token: tokField }); container.querySelector('#tokInput').value = ''; toast('已加密保存'); }
      catch (e) { toast(e.message, 'err'); }
    });
  }

  /* Token 脚本下载：源站无 CORS 头，跨域下 download 属性会被忽略，故由本站中转取回。
     主管理员与副管理员均可用（各自取得自己的 Token）。 */
  const scriptBtn = container.querySelector('#tokenScriptBtn');
  if (!scriptBtn) return;
  const SCRIPT_SRC = 'https://harbor-ljmr.upma.site/Token_acquisition.js';
  scriptBtn.addEventListener('click', async () => {
    btnLoading(scriptBtn, true);
    try {
      const headers = { 'Accept': 'text/javascript' };
      if (state.token) {
        headers['Authorization'] = 'Bearer ' + state.token;
        headers['X-Token'] = state.token;
      }
      const resp = await fetch(API_BASE + '/admin?action=userscript', { headers, credentials: 'same-origin' });
      if (!resp.ok) { throw new Error('HTTP ' + resp.status); }
      const blob = await resp.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Token_acquisition.js';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 5000);
      toast('脚本已开始下载');
    } catch (e) {
      window.open(SCRIPT_SRC, '_blank', 'noopener');   // 中转不通就直接给出源地址
      toast('中转下载失败，已打开源地址', 'err');
    } finally { btnLoading(scriptBtn, false); }
  });
}

function bindAddWork(container) {
  let addMode = 'manual';
  refreshLinkState(container);      // 收录区显示当前开关状态
  const seg = container.querySelector('#addModeSeg');
  seg.addEventListener('click', e => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    addMode = b.dataset.m;
    seg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    container.querySelector('#workIdField').hidden = addMode !== 'manual';
  });

  // 快捷搜索作品（按标题/作者/ID）
  const idInput = container.querySelector('#workIdInput');
  const sug = container.querySelector('#workSug');
  let timer = null;
  idInput.addEventListener('input', () => {
    clearTimeout(timer);
    const q = idInput.value.trim();
    if (q.length < 1) { sug.hidden = true; sug.innerHTML = ''; return; }
    timer = setTimeout(async () => {
      try {
        const d = await api('admin', 'search_works', { q: q }, { silent: true });
        if (!d.items.length) { sug.hidden = true; sug.innerHTML = ''; return; }
        sug.innerHTML = (d.items || []).map(w =>
          `<button type="button" data-cid="${esc(w.community_id)}"><b>${esc(w.title)}</b>
            <span class="tiny">${esc(w.author)} · ${esc(w.community_id)} · ${w.total}分</span></button>`).join('');
        sug.hidden = false;
        sug.querySelectorAll('[data-cid]').forEach(b => b.addEventListener('click', () => {
          idInput.value = b.dataset.cid; sug.hidden = true;
        }));
      } catch (e) { sug.hidden = true; }
    }, 320);
  });
  idInput.addEventListener('blur', () => setTimeout(() => { sug.hidden = true; }, 160));

  container.querySelector('#addBtn').addEventListener('click', async () => {
    const tokVal = container.querySelector('#tokInput').value.trim();
    const body = { mode: addMode };
    if (tokVal) body.kimi_token = tokVal;
    if (addMode === 'manual') {
      body.work_id = idInput.value.trim();
      if (!body.work_id) { toast('请填写作品 ID', 'err'); return; }
    }
    const btn = container.querySelector('#addBtn');
    btnLoading(btn, true); btn.textContent = t('处理中…');
    try {
      const r = await api('admin', 'add_work', body, { timeout: 60000 });
      const noScore = r.scored === false ? '（未改动评分）' : '';
      const syncNote = r.scored === false ? '（已有作品未重算评分）' : '';
      const linkNote = r.link_real ? '（已改用真实地址）' : '';
      toast(addMode === 'auto'
        ? ('同步完成：新增 ' + r.inserted + '，更新 ' + r.updated + syncNote)
        : (t('收录') + (r.status === 'updated' ? '并更新' : '') + '成功' + noScore + linkNote));
      loadWorks(container, container.querySelector('#wq').value.trim(), state.role === 'subadmin');
    } catch (e) { toast(e.message, 'err'); }
    finally { btnLoading(btn, false); btn.textContent = t('开始'); }
  });

  bindCommunitySearch(container);
}

/* ============================================================
 * 分区：自动判定与批量迁移
 * ------------------------------------------------------------
 * 预览与执行是同一套判定（服务端同一函数），所以「预览看到的」
 * 就是「执行会做的」，不存在预览一次、执行又是另一回事的情况。
 * ============================================================ */
function bindReclassify(container) {
  const pBtn = container.querySelector('#rcPreviewBtn');
  const aBtn = container.querySelector('#rcApplyBtn');
  const prog = container.querySelector('#rcProg');
  const bar  = prog ? prog.querySelector('i') : null;
  const text = container.querySelector('#rcText');
  const box  = container.querySelector('#rcPreview');
  if (!pBtn) { return; }

  const catName = c => ({ game: t('游戏'), tool: t('工具'), literature: t('文学'), fanart: t('二创') }[c] || c);
  const viaName = v => ({ jev: t('模型判定'), rule: t('规则兜底'), low: t('模型不确定'), offline: t('模型不可用') }[v] || v);

  const showChannel = c => {
    const line = container.querySelector('#rcChannel');
    if (!line) { return; }
    if (!c) { line.textContent = ''; return; }
    const head = t('判定通道：') + '<b>' + (c.ok ? t('可用') : t('不可用')) + '</b>';
    const why = c.ok ? (t('最近一次判定：') + viaName(c.reason)) : (t('最近一次失败：') + (c.reason || ''));
    line.innerHTML = head + ' · ' + esc(why) + (c.at ? ' · ' + esc(c.at) : '');
  };

  /* ---------- 预览：逐批判定，逐批累加 ---------- */
  pBtn.addEventListener('click', async () => {
    pBtn.disabled = true;
    aBtn.disabled = true;
    box.hidden = false;
    box.innerHTML = '<div class="skeleton" style="height:64px"></div>';
    prog.hidden = false;
    try {
      let off = 0, total = 0, changed = 0, keep = 0, jev = 0, rule = 0, low = 0, all = [], rules = null;
      while (true) {
        const d = await api('admin', 'reclassify_preview', { offset: off, limit: 30 }, { timeout: 90000, silent: true });
        rules = d.rules || rules;
        showChannel(d.channel);
        total = d.total_rows;
        changed += d.counts.changed; keep += d.counts.keep;
        jev += d.counts.jev; rule += d.counts.rule; low += d.counts.low;
        all = all.concat(d.items);
        const done = Math.min(off + 30, total);
        const pct = total ? Math.round(done / total * 100) : 100;
        bar.style.width = pct + '%';
        text.textContent = pct + '%（' + done + '/' + total + '）· 需要变更 ' + changed + ' 件';
        off += 30;
        if (!d.has_more) { break; }
      }

      let html = '<div class="tiny" style="line-height:1.9">'
        + '共扫描 <b>' + total + '</b> 件 · 需要变更 <b>' + changed + '</b> 件 · '
        + '判定一致 ' + keep + ' 件'
        + '<br>判定来源：模型判定 <b>' + jev + '</b> 件 · 规则兜底 <b>' + rule + '</b> 件 · 模型不确定 <b>' + low + '</b> 件'
        + '</div>';

      if (all.length) {
        const show = all.slice(0, 40);
        html += '<div style="margin-top:10px;max-height:260px;overflow:auto">'
          + '<table class="table"><thead><tr><th>作品</th><th>现在</th><th>将改为</th><th>依据</th></tr></thead><tbody>'
          + show.map(x => '<tr><td>' + esc(x.title) + '</td><td>' + catName(x.from) + '</td><td><b>' + catName(x.to) + '</b></td><td>' + viaName(x.via) + '</td></tr>').join('')
          + '</tbody></table></div>';
        if (all.length > show.length) {
          html += '<div class="tiny muted" style="margin-top:6px">仅列出前 ' + show.length + ' 条，执行时会处理全部。</div>';
        }
      } else {
        html += '<div class="tiny muted" style="margin-top:8px">没有需要变更的作品。</div>';
      }

      if (rules) {
        html += '<details style="margin-top:12px"><summary class="tiny" style="cursor:pointer">判定规则</summary>'
          + '<div class="tiny muted" style="line-height:1.9;margin-top:6px">'
          + Object.keys(rules).map(k => '<div><b>' + esc(k) + '</b>：' + esc(rules[k]) + '</div>').join('')
          + '</div></details>';
      }

      box.innerHTML = html;
      aBtn.disabled = changed === 0;
    } catch (e) {
      box.innerHTML = '<div class="tiny" style="color:var(--danger)">' + esc(e.message) + '</div>';
    }
    pBtn.disabled = false;
  });

  /* ---------- 执行（逐批判定并写回） ---------- */
  let running = false;
  aBtn.addEventListener('click', async () => {
    if (running) { return; }
    if (!(await dialog(t('执行分区变更'), t('将按预览结果修改作品分区，确定继续？'), t('执行')))) { return; }
    running = true; aBtn.disabled = true; pBtn.disabled = true;
    prog.hidden = false;
    let offset = 0, applied = 0, total = 0;

    while (true) {
      let r;
      try { r = await api('admin', 'reclassify_apply', { offset: offset, limit: 30 }, { timeout: 90000, silent: true }); }
      catch (e) { text.textContent = t('中断：') + e.message; break; }

      applied += r.applied;
      total = r.total_rows;
      const pct = total ? Math.round(Math.min(r.scanned, total) / total * 100) : 100;
      bar.style.width = pct + '%';
      text.textContent = pct + '%（' + Math.min(r.scanned, total) + '/' + total + '）· 已变更 ' + applied + ' 件';
      showChannel(r.channel);

      if (r.finished) { text.textContent += ' · 完成'; toast('分区变更完成，共 ' + applied + ' 件'); break; }
      if (r.scanned <= 0) { break; }
      offset = r.scanned;
      await sleep(200);
    }
    running = false; aBtn.disabled = false; pBtn.disabled = false;
    loadWorks(container, container.querySelector('#wq').value.trim(), false);
    bindCatState(container);
  });

  /* ---------- 手工批量迁移 ---------- */
  let mvFrom = 'all', mvTo = 'game';
  const fSeg = container.querySelector('#mvFrom');
  const tSeg = container.querySelector('#mvTo');
  if (fSeg) {
    fSeg.addEventListener('click', e => {
      const b = e.target.closest('[data-c]'); if (!b) { return; }
      mvFrom = b.dataset.c;
      fSeg.querySelectorAll('[data-c]').forEach(x => x.classList.toggle('on', x === b));
    });
  }
  if (tSeg) {
    tSeg.addEventListener('click', e => {
      const b = e.target.closest('[data-c]'); if (!b) { return; }
      mvTo = b.dataset.c;
      tSeg.querySelectorAll('[data-c]').forEach(x => x.classList.toggle('on', x === b));
    });
  }
  const mvBtn = container.querySelector('#mvBtn');
  if (mvBtn) {
    mvBtn.addEventListener('click', async () => {
      if (mvFrom === mvTo) { toast('来源与目标相同', 'err'); return; }
      const fromLabel = mvFrom === 'all' ? '全部作品' : catName(mvFrom) + t('类全部作品');
      if (!(await dialog(t('批量迁移分区'), t('将把「') + fromLabel + t('」迁移到「') + catName(mvTo) + t('」，确定？'), t('迁移')))) { return; }
      mvBtn.disabled = true;
      try {
        const r = await api('admin', 'move_category', { from: mvFrom, to: mvTo });
        toast('已迁移 ' + r.moved + ' 件作品');
        loadWorks(container, container.querySelector('#wq').value.trim(), false);
      } catch (e) { toast(e.message, 'err'); }
      mvBtn.disabled = false;
    });
  }
}

/* ============================================================
 * 分类判定状态：通道可用性、各分区数量、每条作品的判定来源
 * ============================================================ */
function catStateBlock() {
  return `
    <div class="panel-plain">
      <h3>分类判定状态</h3>
      <p class="tiny muted">分区由 AI 模型按标题与简介判定。下面显示判定通道是否可用、各分区有多少件，以及每件作品的判定来源。</p>
      <div id="catState"><div class="skeleton" style="height:70px"></div></div>
    </div>`;
}

function bindCatState(container) {
  const box = container.querySelector('#catState');
  if (!box) { return; }
  const viaName = v => ({ jev: t('模型判定'), rule: t('规则兜底'), api: t('接口给的'), low: t('模型不确定'), offline: t('模型不可用') }[v] || v);
  const catName = c => ({ game: t('游戏'), tool: t('工具'), literature: t('文学'), fanart: t('二创') }[c] || c);
  (async () => {
    try {
      const d = await api('admin', 'cat_state');
      const ch = d.channel || {};
      const src = d.src || {}, cat = d.category || {};
      let html = '<div class="tiny" style="line-height:1.9">'
        + t('判定通道：') + '<b>' + (ch.ok ? t('可用') : t('不可用')) + '</b>'
        + (ch.ok ? ' · ' + esc(t('最近一次判定：') + viaName(ch.reason)) : ' · ' + esc(t('最近一次失败：') + (ch.reason || '')))
        + (ch.at ? ' · ' + esc(ch.at) : '')
        + '<br>' + t('作品总数：') + d.total + ' 件 · ' + t('待判定：') + d.pending + ' 件'
        + '</div>';
      const srcKeys = Object.keys(src);
      if (srcKeys.length) {
        html += '<div class="tiny" style="margin-top:6px">' + t('判定来源：')
          + srcKeys.map(k => esc(viaName(k)) + ' ' + src[k] + ' 件').join(' · ') + '</div>';
      }
      const catKeys = Object.keys(cat);
      if (catKeys.length) {
        html += '<div class="tiny" style="margin-top:6px">' + t('分区分布：')
          + catKeys.map(k => esc(catName(k)) + ' ' + cat[k] + ' 件').join(' · ') + '</div>';
      }
      if (!ch.ok) {
        html += '<div class="tiny" style="margin-top:8px;color:var(--warn)">'
          + t('判定模型当前不可用，模型判定会退化为关键词规则；恢复后重新预览即可。') + '</div>';
      }
      box.innerHTML = html;
    } catch (e) {
      box.innerHTML = '<div class="tiny" style="color:var(--danger)">' + esc(e.message) + '</div>';
    }
  })();
}

/* ============================================================
 * 邮件通道：各通道状态、最近失败原因、测试发送
 * ============================================================ */
function mailBlock() {
  return `
    <div class="panel-plain">
      <h3>邮件通道</h3>
      <p class="tiny muted">验证码邮件按下列顺序尝试各通道。某个通道失败会自动换下一个，并做有限次重试；匿名通道在额度用尽时会自动换一个发信账号。</p>
      <div id="mailState"><div class="skeleton" style="height:70px"></div></div>
      <div class="prow" style="margin-top:10px">
        <input class="input" id="mailTo" placeholder="测试收件邮箱" autocomplete="off">
        <button class="btn btn-sm" id="mailTestBtn">发送测试邮件</button>
        <button class="btn-ghost btn-sm" id="mailReloadBtn">刷新状态</button>
      </div>
      <p class="tiny muted" id="mailNote" style="margin-top:6px"></p>
    </div>`;
}

function bindMail(container) {
  const box = container.querySelector('#mailState');
  const note = container.querySelector('#mailNote');
  const toEl = container.querySelector('#mailTo');
  const testBtn = container.querySelector('#mailTestBtn');
  const reloadBtn = container.querySelector('#mailReloadBtn');
  if (!box) { return; }

  const load = async () => {
    try {
      const d = await api('admin', 'mail_status');
      const chans = d.channels || [];
      let html = '<div class="tiny" style="line-height:1.9">';
      chans.forEach(c => {
        const ok = c.ok;
        html += '<div>' + esc(c.channel) + ' · <b style="color:' + (ok ? 'var(--ok,#1a7f37)' : 'var(--danger)') + '">'
          + esc(ok ? t('可用') : t('不可用')) + '</b> · ' + esc(c.note || '') + '</div>';
      });
      html += '</div>';
      if (d.last_ok_at) {
        html += '<div class="tiny muted" style="margin-top:6px">' + t('最近一次成功：') + esc(d.last_ok_at)
          + (d.last_via ? ' · ' + esc(d.last_via) : '') + '</div>';
      }
      if (d.last_error) {
        html += '<div class="tiny" style="margin-top:6px;color:var(--danger)">' + t('最近一次失败：') + esc(d.last_error)
          + (d.last_error_at ? ' · ' + esc(d.last_error_at) : '') + '</div>';
      }
      if (d.agent_email) {
        html += '<div class="tiny muted" style="margin-top:6px">' + t('当前发信账号：') + esc(d.agent_email)
          + (d.agent_fixed ? ' · ' + t('（固定账号）') : '') + '</div>';
      }
      box.innerHTML = html;
    } catch (e) {
      box.innerHTML = '<div class="tiny" style="color:var(--danger)">' + esc(e.message) + '</div>';
    }
  };
  load();

  if (reloadBtn) { reloadBtn.addEventListener('click', load); }
  if (testBtn) {
    testBtn.addEventListener('click', async () => {
      const to = (toEl ? toEl.value : '').trim();
      if (!to) { toast(t('请填写收件邮箱'), 'err'); return; }
      testBtn.disabled = true;
      if (note) { note.textContent = t('发送中…'); }
      try {
        const r = await api('admin', 'mail_test', { to: to });
        if (note) { note.innerHTML = t('测试邮件已发出，通道：') + '<b>' + esc(r.via) + '</b>'; }
        toast(t('测试邮件已发出'));
        load();
      } catch (e) {
        if (note) { note.innerHTML = '<span style="color:var(--danger)">' + esc(e.message) + '</span>'; }
        toast(e.message, 'err');
        load();
      }
      testBtn.disabled = false;
    });
  }
}

/* ============================================================
 * 一键更新（分批 + 进度条）
 * ============================================================ */
function bindRefresh(container) {
  const btn = container.querySelector('#refreshBtn');
  const pruneBtn = container.querySelector('#pruneBtn');
  if (pruneBtn) {
    pruneBtn.addEventListener('click', async () => {
      if (!(await dialog(t('清理无效作品'),
        '将把「没有标题」或「既无 CDN 直链也无分享链接」的作品下架（可在作品列表恢复）。确认清理？',
        t('清理'), { danger: true }))) { return; }
      btnLoading(pruneBtn, true);
      try {
        const r = await api('admin', 'prune_invalid', {});
        const n = Number(r && r.pruned) || 0;
        toast(n > 0 ? ('已下架 ' + n + ' 件无效作品') : t('没有需要清理的作品'));
      } catch (e) { toast(e.message, 'err'); }
      finally { btnLoading(pruneBtn, false); }
    });
  }
  const stopBtn = container.querySelector('#refreshStop');
  const prog = container.querySelector('#refreshProg');
  const bar = prog ? prog.querySelector('i') : null;
  const text = container.querySelector('#refreshText');

  /* 本次是否重算评分：默认「按最新算法重算六维」 */
  const sSeg = container.querySelector('#rfScoreSeg');
  const sNote = container.querySelector('#rfScoreNote');
  let recalc = true;
  if (sSeg) {
    sSeg.addEventListener('click', e => {
      const b = e.target.closest('[data-s]');
      if (!b || b.classList.contains('on')) { return; }
      recalc = b.dataset.s === '1';
      sSeg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.s === (recalc ? '1' : '0')));
      if (sNote) {
        sNote.textContent = recalc
          ? '重算会按当前算法刷新六维与总分（会覆盖手工调分）。'
          : t('本次只刷新标题 / 简介 / 互动数等信息，不改动评分。');
      }
    });
  }

  if (!btn) return;
  refreshLinkState(container);      // 更新区显示当前开关状态

  /* 评分体系重算：部署后不自动执行，由管理员在此手动启动；启动后服务端分批推进 */
  const rcNote = container.querySelector('#recalcNote');
  if (rcNote) {
    const paintRc = (s) => {
      if (!s) { return; }
      if (!s.needed) {
        rcNote.textContent = t('评分体系 v') + s.ver + t('：全站已按当前算法重算完成。');
        return;
      }
      if (!s.armed) {
        rcNote.innerHTML = t('评分体系已更新到 v') + s.ver + '，全站尚未重算（共 ' + s.total + ' 件）。'
          + ' <button class="btn btn-sm" type="button" id="recalcGo">开始重算</button>';
        const go = rcNote.querySelector('#recalcGo');
        if (go) {
          go.addEventListener('click', () => {
            go.disabled = true;
            api('admin', 'score_recalc_start', {}).then(() => { tick(); })
              .catch(() => { go.disabled = false; });
          });
        }
        return;
      }
      rcNote.textContent = t('正在重算全站：') + s.done + ' / ' + s.total
        + (s.missing > 0 ? '（其中 ' + s.missing + ' 件待联网补齐数据）' : '') + '…';
      setTimeout(tick, 3000);
    };
    const tick = () => {
      api('admin', 'score_recalc_status', {}, { silent: true }).then(paintRc).catch(() => {});
    };
    tick();
  }

  let running = false, stopped = false;

  btn.addEventListener('click', async () => {
    if (running) return;
    running = true; stopped = false;
    btn.disabled = true; stopBtn.hidden = false; prog.hidden = false;
    let plan = [], total = 0, done = 0, okN = 0, failN = 0, links = 0, scoreOn = true;
    const paint = () => {
      const pct = total > 0 ? Math.min(100, Math.round(done / total * 100)) : 100;
      bar.style.width = pct + '%';
      text.textContent = pct + '%（' + done + '/' + total + '）· 成功 ' + okN + ' · 失败 ' + failN
        + (links ? ' · 识别真实链接 ' + links : '')
        + (scoreOn ? '' : ' · 未重算评分');
    };

    /* 第一步：取回按排名（总分从高到低）排好的名单，整轮顺序就此固定 */
    try {
      const p = await api('admin', 'refresh_plan', {}, { timeout: 90000, silent: true });
      plan = p.ids || [];
      total = Number(p.total) || plan.length;
      scoreOn = recalc;
      if (p.capped) { text.textContent = '作品数超过单次上限，本轮先更新前 ' + plan.length + ' 件'; }
    } catch (e) {
      text.textContent = t('中断：') + e.message;
      running = false; btn.disabled = false; stopBtn.hidden = true;
      return;
    }
    paint();

    /* 第二步：按名单分批更新，每批 5 件 */
    for (let i = 0; i < plan.length && !stopped; i += 5) {
      let r;
      try { r = await api('admin', 'refresh_batch', { ids: plan.slice(i, i + 5), auto: scoreOn ? 1 : 0 }, { timeout: 90000, silent: true }); }
      catch (e) { text.textContent = t('中断：') + e.message; stopped = true; break; }

      okN += r.ok; failN += r.fail; done += Number(r.processed) || 0;
      links += Number(r.links) || 0;
      paint();
      await sleep(260);   // 降低共享主机并发压力
    }
    if (stopped) {
      text.textContent += ' · 已停止';
      toast('已停止更新');
    } else {
      done = Math.max(done, total); paint();
      text.textContent += ' · 完成';
      toast(scoreOn ? '全部作品已更新' : t('全部作品已更新（未改动评分）'));
    }
    running = false; btn.disabled = false; stopBtn.hidden = true;
    loadWorks(container, container.querySelector('#wq').value.trim(), false);
  });

  stopBtn.addEventListener('click', () => { stopped = true; });
}

/* ============================================================
 * 作品列表 / 编辑
 * ============================================================ */
/** 当前选择的每页条数 */
function workPageSize(container) {
  const on = container.querySelector('#wSizeSeg button.on');
  return on ? Number(on.dataset.sz) : 20;
}

/**
 * 作品编辑器（仅主管理员）：改标题 / 作者 / 分类 / 简介 / 链接 / 封面图集 /
 * 上下架与六维明细，保存走 admin.php?action=work_save。
 *
 * 弹层复用站点通用的 #dialogScrim + #dialog（配 .dialog.wide 宽度），
 * 分类与上下架用站内的分段控件，不用原生 select。
 */
function openEditor(container, id, onSaved) {
  const scrim = document.getElementById('dialogScrim');
  const box = document.getElementById('dialog');
  if (!scrim || !box) { return; }

  api('admin', 'work_get', { id: id }).then(w => {
    const sc = w.score || {};
    let cat = String(w.category || 'game');
    let hidden = !!w.hidden;

    box.className = 'dialog glass wide';
    box.innerHTML = `
      <h3>编辑作品 #${Number(w.id)}</h3>
      <p class="tiny muted">社区 ID ${esc(w.community_id)} · 改动六维会重算总分与评级（每维 0–200）</p>

      <div class="field"><label>标题</label>
        <input class="input" id="edTitle" type="text" value="${esc(w.title)}" autocomplete="off"></div>

      <div class="field"><label>作者</label>
        <input class="input" id="edAuthor" type="text" value="${esc(w.author)}" autocomplete="off"></div>

      <div class="field"><label>分类</label>
        <div class="seg" id="edCat">
          ${PCATS.map(c => `<button data-c="${c[0]}" class="${c[0] === cat ? 'on' : ''}">${c[1]}</button>`).join('')}
        </div></div>

      <div class="field"><label>简介</label>
        <textarea class="input" id="edIntro" rows="5">${esc(w.intro)}</textarea></div>

      <div class="field"><label>分享链接</label>
        <input class="input" id="edShare" type="text" value="${esc(w.share_link)}" autocomplete="off"></div>

      <div class="field"><label>社区链接</label>
        <input class="input" id="edHtml" type="text" value="${esc(w.html_url)}" autocomplete="off"></div>

      <div class="field"><label>封面图地址</label>
        <input class="input" id="edCover" type="text" value="${esc(w.cover)}" autocomplete="off"></div>

      <div class="field"><label>图集（每行一个地址，最多 9 张）</label>
        <textarea class="input" id="edGallery" rows="3">${esc(w.gallery)}</textarea></div>

      <div class="field"><label>上架状态</label>
        <div class="seg" id="edHidden">
          <button data-h="0" class="${hidden ? '' : 'on'}">在榜</button>
          <button data-h="1" class="${hidden ? 'on' : ''}">已下架</button>
        </div></div>

      <div class="field"><label>六维明细</label></div>
      <div class="ed-grid" id="edDims">
        ${PDIMS.map(d => `<div>
          <label class="tiny">${d.n}</label>
          <input class="input" data-dim="${d.k}" type="text" inputmode="numeric"
                 value="${Number(sc[d.k] || 0)}" autocomplete="off"></div>`).join('')}
      </div>

      <div class="dialog-actions">
        <button class="btn-ghost" id="edCancel">取消</button>
        <button class="btn" id="edSave">保存</button>
      </div>`;

    scrim.hidden = false;

    const close = () => { scrim.hidden = true; box.className = 'dialog glass'; box.innerHTML = ''; };
    scrim.onclick = e => { if (e.target === scrim) { close(); } };

    box.querySelector('#edCat').addEventListener('click', e => {
      const b = e.target.closest('[data-c]');
      if (!b) { return; }
      cat = b.dataset.c;
      box.querySelectorAll('#edCat button').forEach(x => x.classList.toggle('on', x === b));
    });
    box.querySelector('#edHidden').addEventListener('click', e => {
      const b = e.target.closest('[data-h]');
      if (!b) { return; }
      hidden = b.dataset.h === '1';
      box.querySelectorAll('#edHidden button').forEach(x => x.classList.toggle('on', x === b));
    });
    box.querySelector('#edCancel').addEventListener('click', close);

    box.querySelector('#edSave').addEventListener('click', async () => {
      const btn = box.querySelector('#edSave');
      const val = sel => { const el = box.querySelector(sel); return el ? el.value.trim() : ''; };
      const payload = {
        id: id,
        title: val('#edTitle'), author: val('#edAuthor'), intro: val('#edIntro'),
        category: cat, share_link: val('#edShare'), html_url: val('#edHtml'),
        cover: val('#edCover'), gallery: val('#edGallery'), hidden: hidden ? 1 : 0,
      };
      box.querySelectorAll('[data-dim]').forEach(inp => {
        const n = parseInt(String(inp.value).replace(/[^0-9]/g, ''), 10);
        payload['dim_' + inp.dataset.dim] = isNaN(n) ? 0 : Math.max(0, Math.min(200, n));
      });
      btnLoading(btn, true);
      try {
        await api('admin', 'work_save', payload);
        toast('已保存');
        close();
        if (typeof onSaved === 'function') { onSaved(); }
      } catch (e) { toast(e.message, 'err'); btnLoading(btn, false); }
    });
  }).catch(e => toast(e.message, 'err'));
}

async function loadWorks(container, q, readOnly, page) {
  const box = container.querySelector('#workList');
  const pager = container.querySelector('#workPager');
  const pg = Math.max(1, Number(page || 1));
  const size = workPageSize(container);
  try {
    const d = await api('admin', 'works', { q: q || '', page: pg, size: size });
    const total = Number(d.total || 0);
    const pages = Math.max(1, Number(d.total_pages || 1));

    if (!d.items.length) {
      box.innerHTML = '<div class="tiny">没有匹配的作品</div>';
    } else {
      box.innerHTML = `<table class="table"><thead><tr><th>标题</th><th>分类</th><th>总分</th><th>状态</th><th>操作</th></tr></thead><tbody>` +
        (d.items || []).map(w => `<tr data-id="${w.id}">
          <td>${esc(w.title)}<div class="tiny">${esc(w.community_id)} ${oidTag(w.oid)}</div></td>
          <td>${esc(catName(w.category))}</td>
          <td>${Number(w.total_score)}</td>
          <td>${Number(w.is_hidden) === 1 ? '已下架' : t('在榜')}</td>
          <td>${readOnly ? '<span class="tiny">—</span>' : `
            <button class="btn-ghost btn-sm" data-act="edit">${IC('action.edit', 'ico-sm')}<span>编辑</span></button>
            <button class="btn-ghost btn-sm" data-act="toggle">${Number(w.is_hidden) === 1 ? '恢复' : t('下架')}</button>
            <button class="btn-ghost btn-sm" data-act="del">删除</button>`}
          </td></tr>`).join('') + '</tbody></table>';
    }

    if (pager) {
      pager.dataset.page = String(pg);           // 供自动轮询沿用当前页
      pager.innerHTML = total === 0 ? ''
        : `<button class="btn-ghost btn-sm" data-pg="1" ${pg <= 1 ? 'disabled' : ''}>首页</button>
           <button class="btn-ghost btn-sm" data-pg="${pg - 1}" ${pg <= 1 ? 'disabled' : ''}>上一页</button>
           <span class="tiny">第 ${pg} / ${pages} 页 · 共 ${total} 件</span>
           <button class="btn-ghost btn-sm" data-pg="${pg + 1}" ${pg >= pages ? 'disabled' : ''}>下一页</button>
           <button class="btn-ghost btn-sm" data-pg="${pages}" ${pg >= pages ? 'disabled' : ''}>末页</button>`;
      pager.querySelectorAll('[data-pg]').forEach(b => b.addEventListener('click', () => {
        const card = box.closest('.panel-plain');
        loadWorks(container, q, readOnly, Number(b.dataset.pg)).then(() => {
          /* 换页不回到页面头部：仅当列表标题已滚出视口时，回到「作品管理」顶部 */
          if (card) {
            const top = card.getBoundingClientRect().top;
            if (top < 0) { card.scrollIntoView({ block: 'start' }); }
          }
        });
      }));
    }

    if (readOnly || !d.items.length) { return; }
    box.querySelectorAll('tr[data-id]').forEach(tr => {
      const id = tr.dataset.id;
      const hidden = tr.children[3].textContent === t('已下架');
      tr.querySelector('[data-act="edit"]').addEventListener('click', () => openEditor(container, id, () => loadWorks(container, q, false, pg)));
      tr.querySelector('[data-act="toggle"]').addEventListener('click', async () => {
        try { await api('admin', 'work_save', { id: id, hidden: hidden ? 0 : 1 }); toast('已更新'); loadWorks(container, q, false, pg); }
        catch (e) { toast(e.message, 'err'); }
      });
      tr.querySelector('[data-act="del"]').addEventListener('click', async () => {
        if (await dialog(t('删除作品'), t('删除后不可恢复，确认？'), t('删除'), { danger: true })) {
          try { await api('admin', 'work_delete', { id: id }); toast('已删除'); loadWorks(container, q, false, pg); }
          catch (e) { toast(e.message, 'err'); }
        }
      });
    });
  } catch (e) {
    box.innerHTML = `<div class="tiny">加载失败：${esc(e.message)}</div>`;
    if (pager) { pager.innerHTML = ''; }
  }
}

/** 访问排行：国家 / 省份 / 城市 三个维度各前十五。
    结果按次数缓存到本次页面生命周期，服务端另有 10 分钟缓存。 */
let __visitsCache = null;
async function loadVisitsTop(container, force = false) {
  const box = container.querySelector('#visitsTop');
  if (!box || !box.isConnected) { return; }
  if (__visitsCache && !force) { paintVisitsTop(box, __visitsCache); return; }
  try {
    const d = await api('admin', 'visits_top');
    __visitsCache = d;
    paintVisitsTop(box, d);
  } catch (e) {
    box.innerHTML = `<div class="tiny muted">${esc(e.message || t('加载失败'))}</div>`;
  }
}

function paintVisitsTop(box, d) {
    const col = (title, arr) => {
      if (!arr || !arr.length) { return `<div class="tp-col"><div class="tp-h">${title}</div><div class="tiny muted">暂无数据</div></div>`; }
      const max = arr.reduce((m, x) => Math.max(m, Number(x.count) || 0), 1);
      const rows = arr.map((x, i) =>
        `<div class="tp-row"><span class="tp-i">${i + 1}</span><span class="tp-n" title="${esc(x.name)}">${esc(x.name)}</span>
         <span class="tp-bar"><i style="width:${Math.max(3, Math.round((Number(x.count) || 0) / max * 100))}%"></i></span>
         <span class="tp-c">${Number(x.count) || 0}</span></div>`).join('');
      return `<div class="tp-col"><div class="tp-h">${title}</div>${rows}</div>`;
    };
    const total = Number(d.total) || 0;
    const located = Number(d.located) || 0;
    let note;
    if (total === 0) {
      note = '暂无访问记录。只有登录用户在「我的 → 记录访问信息」开启后，登录时才会写入一条记录。';
    } else if (located === 0) {
      note = `共 ${total} 条记录，但归属地服务没有返回地区信息（第三方接口不可用或未配置），因此只显示「未知」。`;
    } else {
      note = `累计 ${total} 条记录，其中 ${located} 条已解析归属地${total - located > 0 ? `，${total - located} 条无归属地` : ''}。`;
    }
    const empty = located === 0;
    box.innerHTML = `<div class="tiny muted" style="margin-bottom:10px;line-height:1.6">${note}</div>
      ${empty ? '' : `<div class="tp-grid">
        ${col(t('国家 / 地区'), d.country)}${col(t('省份'), d.province)}${col(t('城市'), d.city)}
      </div>`}`;
}

/* ============================================================
 * 违纪通报管理
 * ============================================================
 * 列出全部通报，可「设置」二次调整：理由、说明、封禁天数（重算解封时间）、
 * 立即解封、IP 封禁开关。累计被通报（单次封禁 ≥7 天）达 10 次的账号会被永久删除。
 */

/* ============================================================
 * 站点互通（多站互为镜像）
 * ============================================================
 * 站点列表 + 一键互通。数据传输先压缩再用非对称加密（每站一把 64 位私钥），
 * 两边密钥对不上就同步不了；世界对话 / AI 对话等实时数据不参与。
 */
function integrityBlock() {
  return `
    <div class="panel-plain">
      <h3>文件完整性</h3>
      <p class="tiny muted">
        对照发布时签下的清单（<b>sha256 + md5</b>）检查入口、前端产物与安全核心是否被改动。
        清单本身带签名，改文件不改清单、或改清单但不知密钥都能查出来。
        校验只记录与告警，不会让站点停摆。
      </p>
      <div id="integrState" class="tiny muted">读取中…</div>
      <div class="prow" style="margin-top:8px;gap:8px">
        <button class="btn btn-sm" id="integrScan">立即校验</button>
      </div>
      <div id="integrHarden" class="tiny muted" style="margin-top:8px"></div>
    </div>`;
}

async function loadIntegrity(container) {
  const box = container.querySelector('#integrState');
  const hard = container.querySelector('#integrHarden');
  const btn = container.querySelector('#integrScan');
  if (!box) { return; }

  const paint = function (d) {
    const m = (d && d.manifest) || {};
    const st = d && d.state;
    const lines = [];
    lines.push('清单：' + (m.count ? (m.count + ' 个文件') : '未生成') + (m.version ? (' · 签于 ' + esc(m.version)) : '') + (m.at ? (' · ' + esc(m.at) + ' UTC') : ''));
    if (st) {
      const bad = (st.bad || []).join('、');
      const miss = (st.missing || []).join('、');
      lines.push('最近校验：' + esc(String(st.at || '')) + ' · ' + (st.ok ? '<b style="color:var(--ok,#2e7d32)">一致</b>' : '<b style="color:var(--danger,#c62a2f)">有差异</b>')
        + (st.sig_ok === false ? '（清单签名无效）' : ''));
      if (bad) { lines.push('被改动：' + esc(bad)); }
      if (miss) { lines.push('文件缺失：' + esc(miss)); }
    } else {
      lines.push('最近校验：尚未运行（每 10 分钟自动一次）');
    }
    box.innerHTML = lines.join('<br>');
    if (hard) {
      const h = (d && d.harden) || {};
      hard.innerHTML = '前端守卫上报：' + (h.count || 0) + ' 次'
        + (h.last ? ('<br>最近：' + esc(String(h.last))) : '')
        + '<br><span class="muted">只统计「本页关键节点被删 / 原生 API 被替换」；扩展新加的节点不算。</span>';
    }
  };

  const load = async function () {
    try { paint(await api('admin', 'integrity_state', null, { silent: true })); }
    catch (e) { box.textContent = '读取失败'; }
  };

  if (btn) {
    btn.addEventListener('click', async function () {
      btn.disabled = true;
      try {
        const r = await api('admin', 'integrity_scan', {});
        toast(r && r.ok ? '校验通过：文件与清单一致' : '校验发现差异，详见下方');
      } catch (e) { toast(e && e.message ? e.message : '校验失败'); }
      btn.disabled = false;
      load();
    });
  }
  load();
}

function peerBlock() {
  return `
    <div class="panel-plain">
      <h3>站点互通</h3>
      <p class="tiny muted">
        把几个站点配成一组、互为镜像：作品、评分、评论、账号双向同步，最终内容一致。
        站间数据先压缩再加密，两边密钥对不上就同步不了；世界对话、AI 对话等实时数据不参与。
      </p>
      <div class="prow" style="flex-wrap:wrap;gap:8px">
        <span class="tiny">本站公钥：<code id="peerMyKey" style="user-select:all">读取中…</code></span>
      </div>
      <div class="prow" style="margin-top:8px;gap:8px">
        <button class="btn btn-sm" id="peerSyncAll">一键互通</button>
        <button class="btn btn-sm" id="peerAdd">添加站点</button>
      </div>
      <div id="peerForm"></div>
      <div id="peerList" style="margin-top:10px"></div>
    </div>`;
}

async function loadPeer(container) {
  const keyEl   = container.querySelector('#peerMyKey');
  const listEl  = container.querySelector('#peerList');
  const formEl  = container.querySelector('#peerForm');
  const syncBtn = container.querySelector('#peerSyncAll');
  const addBtn  = container.querySelector('#peerAdd');
  if (!listEl) { return; }

  const st = await api('admin', 'peers_state', {}, { silent: true }).catch(() => null);
  if (!st) { listEl.innerHTML = '<div class="tiny muted">读取失败</div>'; return; }
  keyEl.textContent = !st.sodium
    ? '主机未启用 sodium 扩展，互通不可用'
    : (st.my_key_set ? (st.my_pubkey || t('推导失败')) : '未配置私钥（请在 config 的 peers.private_key 填 64 位十六进制）');

  let rows = st.peers || [];
  const drawList = () => {
    if (!rows.length) { listEl.innerHTML = '<div class="tiny muted">还没有配置任何站点。</div>'; return; }
    listEl.innerHTML = rows.map(p => `
      <div class="prow" style="padding:8px 0;align-items:center;flex-wrap:wrap;gap:6px">
        <span class="tiny" style="flex:1;min-width:180px">
          <b>${esc(p.name || p.base_url)}</b> · ${esc(p.base_url)}<br>
          <span class="muted">${p.enabled ? '' : '[已停用] '}${p.last_sync_at ? '上次同步 ' + esc(p.last_sync_at) + ' UTC' : t('尚未同步')}${p.last_status ? ' · ' + esc(p.last_status) : ''}</span>
        </span>
        <button class="btn btn-sm" data-a="test" data-id="${p.id}">测试</button>
        <button class="btn btn-sm" data-a="edit" data-id="${p.id}">${IC('action.edit', 'ico-sm')}<span>编辑</span></button>
        <button class="btn btn-sm" data-a="del" data-id="${p.id}">删除</button>
      </div>`).join('');
  };
  drawList();

  const refresh = async () => {
    const s = await api('admin', 'peers_state', {}, { silent: true }).catch(() => null);
    if (s && s.peers) { rows = s.peers; drawList(); }
  };

  const openForm = p => {
    p = p || { id: 0, name: '', base_url: '', pubkey: '', enabled: 1 };
    formEl.innerHTML = `
      <div class="panel-plain" style="margin-top:10px">
        <div class="prow"><input class="inp" id="pName" placeholder="站点名称" value="${esc(p.name)}"></div>
        <div class="prow"><input class="inp" id="pUrl" placeholder="https://对端域名（不带结尾斜杠）" value="${esc(p.base_url)}"></div>
        <div class="prow"><input class="inp" id="pKey" placeholder="对端公钥（64 位十六进制）" value="${esc(p.pubkey)}"></div>
        <div class="prow" style="gap:8px">
          <label class="tiny"><input type="checkbox" id="pEn" ${p.enabled ? 'checked' : ''}> 启用</label>
          <button class="btn btn-sm" id="pSave">保存</button>
          <button class="btn btn-sm" id="pCancel">取消</button>
        </div>
      </div>`;
    formEl.querySelector('#pCancel').addEventListener('click', () => { formEl.innerHTML = ''; });
    formEl.querySelector('#pSave').addEventListener('click', async () => {
      const payload = {
        id: p.id,
        name: formEl.querySelector('#pName').value.trim(),
        base_url: formEl.querySelector('#pUrl').value.trim(),
        pubkey: formEl.querySelector('#pKey').value.trim(),
        enabled: formEl.querySelector('#pEn').checked ? 1 : 0,
      };
      try { await api('admin', 'peer_save', payload); toast('已保存'); formEl.innerHTML = ''; await refresh(); }
      catch (e) { toast(e.message || t('保存失败'), 'err'); }
    });
  };

  listEl.addEventListener('click', async e => {
    const b = e.target.closest('button[data-a]');
    if (!b) { return; }
    const id = Number(b.dataset.id);
    if (b.dataset.a === 'edit') { openForm(rows.find(r => Number(r.id) === id)); return; }
    if (b.dataset.a === 'del') {
      if (!(await dialog(t('删除站点'), t('将从列表中移除该站点，不影响已同步的数据。确定？'), t('删除')))) { return; }
      try { await api('admin', 'peer_del', { id }); toast('已删除'); await refresh(); }
      catch (e) { toast(e.message || t('删除失败'), 'err'); }
      return;
    }
    if (b.dataset.a === 'test') {
      b.disabled = true; b.textContent = t('测试中…');
      try { await api('admin', 'peer_test', { id }, { timeout: 30000 }); toast('连接正常，密钥校验通过'); }
      catch (e) { toast(e.message || t('连接失败'), 'err'); }
      finally { b.disabled = false; b.textContent = t('测试'); }
    }
  });

  addBtn.addEventListener('click', () => openForm(null));

  syncBtn.addEventListener('click', async () => {
    if (!(await dialog(t('一键互通'), t('将与列表中所有启用站点双向同步数据，期间不要关闭页面。确定继续？'), t('开始')))) { return; }
    syncBtn.disabled = true; syncBtn.textContent = t('互通中…');
    try {
      const r = await api('admin', 'peer_sync', {}, { timeout: 300000 });
      const list = (r.results || []).map(x => x.ok
        ? x.name + '：拉取 ' + x.pulled + ' / 推送 ' + x.pushed + '（' + x.tables + ' 张表'
          + (Number(x.failed || 0) > 0 ? '，跳过 ' + x.failed + ' 行' : '') + '）'
        : x.name + t('：失败') + (x.msg ? '（' + x.msg + '）' : ''));
      toast(list.length ? list.join('；') : '没有启用中的站点');
      await refresh();
    } catch (e) { toast(e.message || t('互通失败'), 'err'); }
    finally { syncBtn.disabled = false; syncBtn.textContent = t('一键互通'); }
  });
}

function discBlock() {
  return `
    <div class="panel-plain">
      <h3>违纪通报</h3>
      <p class="tiny muted">
        被通报过的用户都在这里。可以随时「设置」调整理由、封禁天数或直接解封。
        累计被通报 <b>10 次</b>（单次封禁 ≥ 7 天才计入）的账号会被<b>永久删除</b>。
      </p>
      <div class="prow"><button class="btn btn-sm" id="discRefresh">${IC('field.refresh', 'ico-sm')}<span>刷新列表</span></button></div>
      <div id="discListBox" style="margin-top:12px"><div class="skeleton" style="height:80px"></div></div>
    </div>`;
}

async function discEditDialog(row) {
  let preset = [];
  try { preset = ((await api('admin', 'disc_reasons', {}, { silent: true })).items) || []; } catch (e) { }
  const cur = row.reasons || [];
  const opts = [];
  preset.concat(cur).forEach(r => { if (r && opts.indexOf(r) < 0) { opts.push(r); } });

  return new Promise(resolve => {
    const scrim = document.getElementById('dialogScrim');
    const box = document.getElementById('dialog');
    box.className = 'dialog glass';
    const banState = row.banned ? (row.ban_until ? '封停至 ' + esc(row.ban_until) : t('永久封停')) : t('未封停');

    box.innerHTML = `
      <h3>设置通报 · ${esc(row.username)}</h3>
      <p class="tiny muted">累计 ${Number(row.user_count || 0)} 次 · 当前 ${banState}</p>

      <div class="field">
        <div class="tiny muted" style="margin-bottom:6px">通报理由（可多选）</div>
        <div class="disc-pick" id="edPick">
          ${opts.map(r => `<button type="button" class="disc-opt${cur.indexOf(r) >= 0 ? ' on' : ''}" data-r="${esc(r)}">${esc(r)}</button>`).join('')}
        </div>
        <input class="input" id="edCustom" type="text" maxlength="60" autocomplete="off"
               placeholder="补充一条理由（可留空）" style="margin-top:8px">
      </div>

      <div class="field">
        <textarea class="input" id="edNote" maxlength="500" placeholder="补充说明（可留空）">${esc(row.note || '')}</textarea>
      </div>

      <div class="field">
        <div class="tiny muted" style="margin-bottom:6px">封禁时长（改动会重新计算解封时间）</div>
        <div class="seg" id="edDays">
          <button type="button" data-d="1">1 天</button>
          <button type="button" data-d="7">7 天</button>
          <button type="button" data-d="30">30 天</button>
          <button type="button" data-d="0">永久</button>
          <button type="button" data-d="-1" class="on">不改动</button>
        </div>
        <input class="input" id="edDaysCustom" type="text" inputmode="decimal" autocomplete="off"
               placeholder="或直接填天数，支持小数（如 0.5 = 12 小时、1.5 = 36 小时）" style="margin-top:8px">
      </div>

      <div class="disc-pick">
        <button type="button" class="disc-opt${row.ip_banned ? ' on' : ''}" id="edIp">封禁访问 IP</button>
        <button type="button" class="disc-opt" id="edUnban">立即解封账号</button>
      </div>

      <div class="dialog-actions">
        <button class="btn-ghost" data-r="0">取消</button>
        <button class="btn" data-r="1">保存</button>
      </div>`;

    scrim.hidden = false;
    box.querySelectorAll('#edPick .disc-opt').forEach(b => b.addEventListener('click', () => b.classList.toggle('on')));
    const ipB = box.querySelector('#edIp');
    const unB = box.querySelector('#edUnban');
    ipB.addEventListener('click', () => ipB.classList.toggle('on'));
    unB.addEventListener('click', () => {
      const on = !unB.classList.contains('on');
      unB.classList.toggle('on', on);
      if (on) { box.querySelector('#edDays').querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.d === '-1')); }
    });
    const seg = box.querySelector('#edDays');
    seg.addEventListener('click', e => {
      const b = e.target.closest('[data-d]');
      if (!b) { return; }
      seg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
      if (b.dataset.d !== '-1') { unB.classList.remove('on'); }
    });

    const close = v => { scrim.hidden = true; box.innerHTML = ''; resolve(v); };
    box.querySelectorAll('[data-r]').forEach(b => b.addEventListener('click', () => {
      if (b.dataset.r === '0') { close(null); return; }
      const picked = [];
      box.querySelectorAll('#edPick .disc-opt.on').forEach(x => picked.push(x.dataset.r));
      const custom = String(box.querySelector('#edCustom').value || '').trim();
      if (custom) { picked.push(custom); }
      if (!picked.length) { toast('请至少保留一条理由', 'err'); return; }

      const patch = {
        id: row.id,
        set_reasons: '1', reasons: JSON.stringify(picked),
        set_note: '1', note: String(box.querySelector('#edNote').value || '').trim(),
        set_ip: '1', ip_banned: ipB.classList.contains('on') ? 1 : 0,
      };
      if (unB.classList.contains('on')) {
        patch.set_unban = '1'; patch.unban = 1;
      } else {
        const typed = parseFloat(String(box.querySelector('#edDaysCustom').value || '').trim());
        const cur2 = seg.querySelector('button.on');
        const d = Number.isFinite(typed) && typed >= 0 ? typed : Number(cur2 ? cur2.dataset.d : -1);
        if (d >= 0) { patch.set_days = '1'; patch.ban_days = d; }
      }
      close(patch);
    }));
    scrim.onclick = e => { if (e.target === scrim) close(null); };
  });
}

async function loadDisc(container) {
  const box = container.querySelector('#discListBox');
  if (!box) { return; }
  try {
    const d = await api('admin', 'disc_list', { page: 1 });
    const items = d.items || [];
    if (!items.length) { box.innerHTML = '<div class="tiny muted">还没有通报记录。</div>'; return; }

    box.innerHTML = '<table class="table"><thead><tr><th>用户</th><th>理由</th><th>处理</th><th>累计</th><th>时间</th><th>操作</th></tr></thead><tbody>'
      + items.map(it => `<tr data-rid="${it.id}">
        <td>${userName(it.username, 'user', it.user_count, it.username_now)}${it.user_alive ? '' : ' <span class="tiny muted">（账号已删）</span>'} ${oidTag(it.oid)}</td>
        <td class="tiny">${esc((it.reasons || []).join('；'))}</td>
        <td class="tiny">${it.banned ? (it.ban_until ? '至 ' + esc(it.ban_until) : t('永久')) : t('未封停')}${it.ip_banned ? ' · IP' : ''}</td>
        <td class="tiny">${Number(it.user_count || 0)} 次</td>
        <td class="tiny">${esc(it.created)}</td>
        <td><button class="btn-ghost btn-sm" data-act="edit">${IC('action.edit', 'ico-sm')}<span>设置</span></button>
            <button class="btn-ghost btn-sm" data-act="revoke">撤销</button></td></tr>`).join('')
      + '</tbody></table>';

    box.querySelectorAll('tr[data-rid]').forEach(tr => {
      const row = items.filter(x => String(x.id) === tr.dataset.rid)[0];
      if (!row) { return; }
      tr.querySelector('[data-act="edit"]').addEventListener('click', async () => {
        const patch = await discEditDialog(row);
        if (!patch) { return; }
        try { await api('admin', 'disc_update', patch); toast('已更新该通报'); loadDisc(container); }
        catch (e) { toast(e.message, 'err'); }
      });
      tr.querySelector('[data-act="revoke"]').addEventListener('click', async () => {
        if (!(await dialog(t('撤销通报'), t('将删除该通报并解除其账号与 IP 封禁，确认？'), t('撤销'), { danger: true }))) { return; }
        try { await api('admin', 'disc_delete', { id: row.id }); toast('已撤销'); loadDisc(container); }
        catch (e) { toast(e.message, 'err'); }
      });

    });
  } catch (e) {
    box.innerHTML = '<div class="tiny">加载失败：' + esc(e.message) + '</div>';
  }
}

/* ============================================================
 * 违纪通报（一键封禁）
 * ============================================================
 * 表单全自绘：理由多选、补充理由、说明、封禁时长（可永久）、封 IP、清理内容。
 * 提交后由后端落实封禁与清理；被通报者再访问站点会被 302 到违纪界面。
 */
async function discDialog(ids, names) {
  let preset = [];
  try { preset = ((await api('admin', 'disc_reasons', {}, { silent: true })).items) || []; } catch (e) { }

  return new Promise(resolve => {
    const scrim = document.getElementById('dialogScrim');
    const box = document.getElementById('dialog');
    box.className = 'dialog glass';
    const who = names.map(n => '<b>' + esc(n) + '</b>').join('、');

    box.innerHTML = `
      <h3>违纪通报 · 封禁</h3>
      <p class="tiny muted">对象：${who}</p>

      <div class="field">
        <div class="tiny muted" style="margin-bottom:6px">通报理由（可多选，至少一条）</div>
        <div class="disc-pick" id="discPick">
          ${preset.map((r, i) => `<button type="button" class="disc-opt${i === 0 ? ' on' : ''}" data-r="${esc(r)}">${esc(r)}</button>`).join('')}
        </div>
      </div>

      <div class="field">
        <input class="input" id="discCustom" type="text" maxlength="60" autocomplete="off" placeholder="补充理由（可留空）">
      </div>

      <div class="field">
        <textarea class="input" id="discNote" maxlength="500" placeholder="补充说明（可留空，会显示在通报页上）"></textarea>
      </div>

      <div class="field">
        <div class="tiny muted" style="margin-bottom:6px">封禁时长</div>
        <div class="seg" id="discDays">
          <button type="button" data-d="1">1 天</button>
          <button type="button" data-d="7" class="on">7 天</button>
          <button type="button" data-d="30">30 天</button>
          <button type="button" data-d="0">永久</button>
        </div>
        <input class="input" id="discDaysCustom" type="text" inputmode="decimal" autocomplete="off"
               placeholder="或直接填写天数，支持小数（如 0.5 = 12 小时、1.5 = 36 小时）" style="margin-top:8px">
      </div>

      <div class="disc-pick">
        <button type="button" class="disc-opt on" id="discIp">封禁访问 IP</button>
        <button type="button" class="disc-opt" id="discPurge">删除其全部评论 / 对话 / 图片</button>
      </div>

      <div class="dialog-actions">
        <button class="btn-ghost" data-r="0">取消</button>
        <button class="btn btn-danger" data-r="1">确认通报并封禁</button>
      </div>`;

    scrim.hidden = false;

    /* 多选：理由可多选，开关型按钮独立切换 */
    box.querySelectorAll('#discPick .disc-opt').forEach(b => {
      b.addEventListener('click', () => b.classList.toggle('on'));
    });
    const tog = (id) => box.querySelector('#' + id);
    tog('discIp').addEventListener('click', () => tog('discIp').classList.toggle('on'));
    tog('discPurge').addEventListener('click', () => tog('discPurge').classList.toggle('on'));

    /* 时长：分段按钮单选；自定义输入优先 */
    const seg = box.querySelector('#discDays');
    seg.addEventListener('click', e => {
      const b = e.target.closest('[data-d]');
      if (!b) { return; }
      seg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    });

    const close = v => { scrim.hidden = true; box.innerHTML = ''; resolve(v); };
    box.querySelectorAll('[data-r]').forEach(b => b.addEventListener('click', () => {
      if (b.dataset.r === '0') { close(null); return; }
      const picked = [];
      box.querySelectorAll('#discPick .disc-opt.on').forEach(x => picked.push(x.dataset.r));
      const custom = String(box.querySelector('#discCustom').value || '').trim();
      if (custom) { picked.push(custom); }
      if (!picked.length) { toast('请至少选择或填写一条理由', 'err'); return; }
      const cur = seg.querySelector('button.on');
      const typed = parseFloat(String(box.querySelector('#discDaysCustom').value || '').trim());
      const days = Number.isFinite(typed) && typed >= 0 ? typed : Number(cur ? cur.dataset.d : 7);
      close({
        reasons: picked,
        note: String(box.querySelector('#discNote').value || '').trim(),
        days: days,
        ban_ip: tog('discIp').classList.contains('on') ? 1 : 0,
        purge: tog('discPurge').classList.contains('on') ? 1 : 0,
      });
    }));
    scrim.onclick = e => { if (e.target === scrim) close(null); };
  });
}

/** 一键通报：提交并回显结果（含清理统计） */
async function submitDiscipline(container, ids, names, q, readOnly, pg) {
  const form = await discDialog(ids, names);
  if (!form) { return; }
  try {
    const r = await api('admin', 'disc_create', {
      user_ids: JSON.stringify(ids),
      reasons: JSON.stringify(form.reasons),
      note: form.note,
      ban_days: form.days,
      ban_account: 1,
      ban_ip: form.ban_ip,
      purge: form.purge,
    });
    let extra = '';
    if (form.purge) {
      extra = '<br><br>已清理：评论 <b>' + Number(r.purged_comments || 0) + '</b> 条 · 对话 <b>'
            + Number(r.purged_messages || 0) + '</b> 条 · 图片 <b>' + Number(r.purged_images || 0) + '</b> 张';
    }
    await dialog(t('通报完成'),
      '已通报 <b>' + Number(r.created || 0) + '</b> 个用户。'
      + (r.ips_banned ? '<br>封禁 IP <b>' + Number(r.ips_banned) + '</b> 个。' : '')
      + (r.no_ip ? '<br><span class="tiny">其中 ' + Number(r.no_ip) + ' 个暂无可封的 IP，等其下次访问后再操作即可。</span>' : '')
      + extra, t('知道了'));
    loadUsers(container, q, readOnly, pg);
  } catch (e) {
    toast(e.message, 'err');
  }
}

async function loadUsers(container, q, readOnly, page) {
  const box = container.querySelector('#userList');
  if (!box) return;
  const pager = container.querySelector('#userPager');
  const pg = Math.max(1, Number(page || 1));
  try {
    const d = await api('admin', 'users', { q: q, page: pg });
    if (!d.items.length) {
      box.innerHTML = '<div class="tiny">' + (pg > 1 ? '这一页没有用户了。' : t('暂无用户')) + '</div>';
      if (pager) {
        pager.dataset.page = String(pg);
        pager.innerHTML = pg > 1 ? '<button class="btn-ghost btn-sm" data-pg="' + (pg - 1) + '">上一页</button>' : '';
        pager.querySelectorAll('[data-pg]').forEach(b => b.addEventListener('click',
          () => loadUsers(container, q, readOnly, Number(b.dataset.pg))));
      }
      return;
    }
    const showIp = d.ip_visible === true;
    const opsHead = readOnly ? '' : '<th>操作</th>';
    box.innerHTML = `<div class="tiny" style="margin-bottom:6px">可按用户名或 8 位 UID 搜索${readOnly ? ' · 只读' : ' · 点「通报」可写理由并封禁账号与 IP'}</div>
      <table class="table"><thead><tr><th>用户名</th><th>UID</th><th>注册</th><th>最近登录</th>${showIp ? '<th>最近 IP / 归属地</th>' : ''}<th>AI 用量</th>${opsHead}</tr></thead><tbody>` +
      (d.items || []).map(u => `<tr data-id="${u.id}" data-name="${esc(u.username)}">
        <td>${userName(u.username, u.role, u.reports)}</td>
        <td class="uid-cell">${esc(u.uid8 || '—')}</td>
        <td>${esc(u.created)}</td>
        <td>${esc(u.last_login)}</td>
        ${showIp ? `<td class="tiny">${esc(u.ip_masked || '—')}<br><span class="muted">${esc(u.location || '')}</span></td>` : ''}
        <td>${Number(u.ai_tokens)} tokens / ${Number(u.ai_calls)} 次</td>
        ${readOnly ? '' : `<td>${u.role === 'user'
              ? '<button class="btn-ghost btn-sm" data-act="disc">通报</button>' : ''}
          ${u.role === 'user'
              ? '<button class="btn-ghost btn-sm" data-act="rename">改名</button>' : ''}
          ${u.role === 'user'
              ? '<button class="btn-ghost btn-sm" data-act="promote">设为副管理员</button>' : ''}
          ${u.role === 'user' ? '<button class="btn-ghost btn-sm" data-act="del">删除</button>' : ''}</td>`}</tr>`).join('') + '</tbody></table>';

    box.querySelectorAll('tr[data-id]').forEach(tr => {
      const uname = tr.dataset.name || '';
      const delBtn = tr.querySelector('[data-act="del"]');
      if (delBtn) delBtn.addEventListener('click', async () => {
        if (await dialog(t('删除用户'), t('将删除「') + esc(uname) + t('」及其全部数据，不可恢复。确认？'), t('删除'), { danger: true })) {
          try { await api('admin', 'user_delete', { id: tr.dataset.id }); toast('已删除'); loadUsers(container, q, readOnly, pg); }
          catch (e) { toast(e.message, 'err'); }
        }
      });
      const rnBtn = tr.querySelector('[data-act="rename"]');
      if (rnBtn) rnBtn.addEventListener('click', async () => {
        const nn = await prompt_(t('给用户改名'), t('新用户名（2–64 个字符）。改后，该用户的违纪通报会同时显示原名与新名。'), t('保存'), uname);
        if (nn == null) { return; }
        const v = String(nn).trim();
        if (v.length < 2) { toast('用户名至少 2 个字符', 'err'); return; }
        if (v === uname) { return; }
        try { await api('admin', 'user_rename', { id: tr.dataset.id, username: v }); toast('已改名为「' + v + '」'); loadUsers(container, q, readOnly, pg); }
        catch (e) { toast(e.message, 'err'); }
      });
      const discBtn = tr.querySelector('[data-act="disc"]');
      if (discBtn) discBtn.addEventListener('click', () => {
        submitDiscipline(container, [Number(tr.dataset.id)], [uname], q, readOnly, pg);
      });
      const proBtn = tr.querySelector('[data-act="promote"]');
      if (proBtn) proBtn.addEventListener('click', async () => {
        if (!(await dialog(t('设为副管理员'),
            '将「<b>' + esc(uname) + '</b>」升级为副管理员？<br><br>'
            + '· <b>不需要更改密码</b>，其原密码继续可用<br>'
            + '· 评论、对话等数据全部保留<br>'
            + '· UID 换为专属豹子号<br>'
            + t('· 获得作品搜索/上传与回复反馈权限'), t('确认设立')))) { return; }
        btnLoading(proBtn, true);
        try {
          const r = await api('admin', 'sub_add', { username: uname, secret: '' });
          toast('已升级为副管理员');
          await dialog(t('升级完成'),
            '「<b>' + esc(r.username) + '</b>」现为副管理员：<b>密码保持不变</b>，数据全部保留。<br><br>'
            + '专属 UID（豹子号）：<b>' + esc(r.uid8 || '—') + '</b>', '知道了');
          loadSubs(container);
          loadUsers(container, q, readOnly, pg);
        } catch (e) { toast(e.message, 'err'); }
        finally { btnLoading(proBtn, false); }
      });
    });

    /* 分页：与作品列表同一套控件 */
    if (pager) {
      const pages = Math.max(1, Number(d.total_pages || 1));
      pager.dataset.page = String(pg);
      pager.innerHTML = pages <= 1 ? ''
        : `<button class="btn-ghost btn-sm" data-pg="${pg - 1}" ${pg <= 1 ? 'disabled' : ''}>上一页</button>
           <span class="tiny">第 ${pg} / ${pages} 页 · 共 ${Number(d.total) || 0} 位</span>
           <button class="btn-ghost btn-sm" data-pg="${pg + 1}" ${pg >= pages ? 'disabled' : ''}>下一页</button>
           <button class="btn-ghost btn-sm" data-pg="${pages}" ${pg >= pages ? 'disabled' : ''}>末页</button>`;
      pager.querySelectorAll('[data-pg]').forEach(b => b.addEventListener('click',
        () => loadUsers(container, q, readOnly, Number(b.dataset.pg))));
    }
  } catch (e) { box.innerHTML = `<div class="tiny">加载失败：${esc(e.message)}</div>`; }
}

/* ============================================================
 * 副管理员
 * ============================================================ */
async function loadSubs(container) {
  const box = container.querySelector('#subList');
  if (!box) return;
  try {
    const d = await api('admin', 'subs');
    /* 豹子号余量：池用尽后新副管理员自动改用普通 8 位 UID，身份与权限不受影响，
       这里把余量摆在眼前，免得加人时对着 UID 发懵。 */
    const bTotal = Number(d.babao_total || 0), bLeft = Number(d.babao_left || 0);
    const poolNote = bTotal <= 0 ? '' : `<div class="tiny" style="margin-bottom:8px;line-height:1.6;${bLeft > 0 ? 'opacity:.75' : 'color:var(--danger)'}">
        豹子号已用 ${bTotal - bLeft}/${bTotal}${bLeft > 0
          ? `，还剩 ${bLeft} 个`
          : t('，池已用尽：新加的副管理员会自动改用普通 8 位 UID，身份与权限完全不受影响')}
      </div>`;
    box.innerHTML = poolNote + (d.items.length
      ? `<table class="table"><thead><tr><th>用户名</th><th>UID（豹子号）</th><th>设立时间</th><th>操作</th></tr></thead><tbody>` +
        (d.items || []).map(s => `<tr data-id="${s.id}">
          <td>${userName(s.username, 'subadmin')}</td><td class="uid-cell">${esc(s.uid8 || '—')}</td><td>${esc(s.created)}</td>
          <td>
            <button class="btn-ghost btn-sm" data-act="demote">取消身份</button>
            <button class="btn-ghost btn-sm" data-act="del">删除</button>
          </td></tr>`).join('') + '</tbody></table>'
      : '<div class="tiny">尚未添加副管理员</div>');
    box.querySelectorAll('tr[data-id]').forEach(tr => {
      tr.querySelector('[data-act="demote"]').addEventListener('click', async () => {
        if (await dialog(t('取消副管理员身份'),
            '该账号将变回普通用户：<br>· 评论、对话、反馈等数据<b>全部保留</b><br>· UID 由豹子号换回普通编号<br>· 若该账号是升级而来，仍可用其原密码登录',
            t('取消身份'))) {
          try { await api('admin', 'sub_demote', { id: tr.dataset.id }); toast('已取消副管理员身份'); loadSubs(container); loadUsers(container, container.querySelector('#uq').value.trim()); }
          catch (e) { toast(e.message, 'err'); }
        }
      });
      tr.querySelector('[data-act="del"]').addEventListener('click', async () => {
        if (await dialog(t('删除副管理员'), t('将同时删除其账号与全部数据，不可恢复。若只是收回权限，请用「取消身份」。确认？'), t('删除'), { danger: true })) {
          try { await api('admin', 'sub_del', { id: tr.dataset.id }); toast('已删除'); loadSubs(container); }
          catch (e) { toast(e.message, 'err'); }
        }
      });
    });
  } catch (e) { box.innerHTML = `<div class="tiny">加载失败：${esc(e.message)}</div>`; }

  const nameEl = container.querySelector('#subName');
  const keyEl = container.querySelector('#subKey');
  const hintEl = container.querySelector('#subHint');
  if (!nameEl || nameEl.dataset.bound) return;
  nameEl.dataset.bound = '1';

  /* 输入即预检：判断是升级现有用户还是新建账号 */
  let subTimer = null;
  nameEl.addEventListener('input', () => {
    clearTimeout(subTimer);
    const v = nameEl.value.trim();
    if (hintEl) { hintEl.innerHTML = ''; }
    if (!v) { return; }
    subTimer = setTimeout(async () => {
      try {
        const d = await api('admin', 'users', { q: v, page: 1 }, { silent: true });
        const hit = (d.items || []).find(u => String(u.username) === v);
        if (!hintEl) { return; }
        if (!hit) {
          hintEl.textContent = t('用户名未被占用 → 将创建新账号（需在右侧填写初始密码）');
        } else if (hit.role === 'subadmin') {
          hintEl.innerHTML = '<span style="color:var(--danger)">该账号已是副管理员</span>';
        } else if (hit.role === 'admin') {
          hintEl.innerHTML = '<span style="color:var(--danger)">管理员账号不可转为副管理员</span>';
        } else {
          hintEl.innerHTML = '将<b>升级</b>现有用户「' + esc(hit.username) + '」（UID ' + esc(hit.uid8 || '—')
            + '）→ <b>密码保持不变</b>，数据全部保留，UID 换为豹子号';
        }
      } catch (e) { /* 预检失败静默 */ }
    }, 320);
  });

  container.querySelector('#subAdd').addEventListener('click', async () => {
    const n = nameEl.value.trim(), k = keyEl.value.trim();
    if (!n || !k) { toast('请填写用户名与密钥', 'err'); return; }
    const btn = container.querySelector('#subAdd');
    btnLoading(btn, true);
    try {
      const r = await api('admin', 'sub_add', { username: n, secret: k });
      nameEl.value = ''; keyEl.value = ''; if (hintEl) { hintEl.innerHTML = ''; }
      const modeTxt = {
        promoted:          [t('现有用户已升级为副管理员'), '账号「<b>' + esc(r.username) + '</b>」已升级：<b>密码保持不变</b>（继续用原密码登录），评论、对话等数据全部保留，UID 已换为豹子号。'],
        promoted_resetpwd: [t('已升级并重置密码'), '账号「<b>' + esc(r.username) + '</b>」已升级，登录密码已重置为你刚填写的密码，数据全部保留。'],
        created:           [t('副管理员账号已创建'), '账号「<b>' + esc(r.username) + '</b>」已创建，用「用户名 + 初始密码」登录即可。'],
        repaired:          [t('已修复该副管理员'), t('该账号的凭证此前未同步，已自动修复为副管理员身份。')],
      }[r.mode] || [t('副管理员已设立'), '账号「<b>' + esc(r.username) + '</b>」已设立。'];
      toast(modeTxt[0]);
      await dialog(modeTxt[0],
        modeTxt[1] + '<br><br>专属 UID（豹子号）：<b>' + esc(r.uid8 || '—') + '</b>'
        + '<br><span class="tiny">权限：普通用户全部功能 + 作品搜索/上传 + 回复反馈</span>',
        t('知道了'));
      loadSubs(container);
      loadUsers(container, container.querySelector('#uq').value.trim());
    } catch (e) { toast(e.message, 'err'); }
    finally { btnLoading(btn, false); }
  });
}

/* ============================================================
 * 公告
 * ============================================================ */
/* ---------- 主题投稿审核 ---------- */

const PT_TAG = { pending: ['wait', '待审核'], approved: ['ok', '已通过'], rejected: ['bad', '未通过'] };

const TS_INF = 999999;

/* 额度的人话写法：作者已注销 / ∞ / 禁止 / 数字 */
function ptQuotaText(it) {
  if (Number(it.author_gone) === 1) { return t('作者已注销'); }
  if (Number(it.quota_inf) === 1) { return '∞'; }
  return Number(it.quota || 0) <= 0 ? t('禁止') : String(Number(it.quota));
}

function ptRowHtml(it) {
  const tg = PT_TAG[it.status] || ['wait', it.status];
  const tgText = t(tg[1]);
  const kbv = Math.max(1, Math.round(Number(it.bytes || 0) / 102.4) / 10);
  return `<div class="th-mrow" data-tsid="${it.id}">
    <span class="th-dot" style="background:${esc(it.accent || '#8A8F9C')}"></span>
    <span class="th-body">
      <b>${esc(it.name || it.theme_id)}</b>
      <span class="tiny muted">${esc(it.author)} · ${esc(it.created)} · ${esc(it.theme_id)} · ${kbv} KB</span>
      ${it.status === 'rejected' && it.reason ? '<span class="tiny th-reason">原因：' + esc(it.reason) + '</span>' : ''}
    </span>
    <span class="th-tag ${tg[0]}">${esc(tgText)}</span>
    ${Number(it.featured) === 1 ? '<span class="th-feat">' + esc(t('推荐')) + '</span>' : ''}
    <span class="tiny muted nowrap">${Number(it.author_gone) === 1
      ? t('额度') + ' —'
      : t('额度') + ' ' + Number(it.used || 0) + '/' + esc(ptQuotaText(it))}</span>
    <span class="row-gap">
      <button class="btn-ghost btn-sm" data-pt="get">${t('查看')}</button>
      <button class="btn btn-sm" data-pt="approve">${t('通过')}</button>
      <button class="btn-ghost btn-sm" data-pt="reject">${t('拒绝')}</button>
      ${it.status === 'approved'
        ? `<button class="btn-ghost btn-sm" data-pt="feature">${Number(it.featured) === 1 ? esc(t('取消推荐')) : esc(t('推荐'))}</button>`
        : ''}
      ${Number(it.author_gone) === 1
        ? '<span class="tiny muted">' + esc(t('作者已注销')) + '</span>'
        : `<button class="btn-ghost btn-sm" data-pt="quota" data-uid="${Number(it.uid || 0)}" data-quota="${Number(it.quota_inf) === 1 ? 'inf' : String(Number(it.quota || 0))}">${t('额度')}</button>`}
      <button class="btn-ghost btn-sm" data-pt="delete">${t('删除')}</button>
    </span>
  </div>`;
}

function bindPanelTheme(container) {
  const seg = container.querySelector('#ptSeg');
  const box = container.querySelector('#ptList');
  if (!seg || !box) { return; }
  const qEl = container.querySelector('#ptQ');
  let status = 'pending';
  let q = '';

  async function load() {
    box.innerHTML = '<div class="skeleton" style="height:80px"></div>';
    try {
      const r = await api('admin', 'theme_list', { status: status === 'all' ? '' : status, q: q, size: 30 });
      const items = r.items || [];
      box.innerHTML = items.length ? items.map(ptRowHtml).join('')
        : '<div class="empty">' + IC('state.empty') + '<p>' + esc(t('没有记录')) + '</p></div>';
    } catch (e) {
      box.innerHTML = `<div class="empty">${IC('state.error')}<p>${esc(e.message)}</p></div>`;
    }
  }

  seg.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tst]');
    if (!b) { return; }
    seg.querySelectorAll('[data-tst]').forEach(x => x.classList.toggle('on', x === b));
    status = b.dataset.tst;
    load();
  });
  const rf = container.querySelector('#ptRefresh');
  if (rf) { rf.addEventListener('click', load); }
  let qt = 0;
  if (qEl) {
    qEl.addEventListener('input', () => {
      clearTimeout(qt);
      qt = setTimeout(() => { q = qEl.value.trim(); load(); }, 320);
    });
  }

  box.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-pt]');
    if (!b) { return; }
    const row = b.closest('[data-tsid]');
    const id = Number(row && row.dataset.tsid);
    const act = b.dataset.pt;
    if (!id) { return; }
    try {
      if (act === 'get') {
        const one = await api('admin', 'theme_get', { id: id });
        const head = t('主题') + '：' + (one.name || one.theme_id) + '\n' + t('作者') + '：' + one.author
          + '\n' + t('状态') + '：' + t((PT_TAG[one.status] || [, one.status])[1])
          + '\n' + t('大小') + '：' + one.bytes + ' B' + (one.reason ? '\n' + t('拒绝原因') + '：' + one.reason : '');
        await dialog(t('查看主题'), '<pre class="tiny" style="white-space:pre-wrap;max-height:46vh;overflow:auto">'
          + esc(head + '\n\n' + String(one.json || '').slice(0, 1200)) + (String(one.json || '').length > 1200 ? '\n…' : '') + '</pre>',
          t('关闭'));
        return;
      }
      if (act === 'approve') {
        await api('admin', 'theme_review', { id: id, verdict: 'approve' });
        toast(t('已通过'));
      } else if (act === 'reject') {
        const reason = await prompt_(t('拒绝主题'), t('写一句原因，作者能在主题目录看到。'), t('拒绝'));
        if (reason === null) { return; }
        await api('admin', 'theme_review', { id: id, verdict: 'reject', reason: reason || '' });
        toast(t('已拒绝'));
      } else if (act === 'delete') {
        const yes = await dialog(t('删除这条投稿'), t('删除后不可恢复，作者的投稿额度会被释放。'), t('删除'), { danger: 1 });
        if (!yes) { return; }
        await api('admin', 'theme_review', { id: id, verdict: 'delete' });
        toast(t('已删除'));
      } else if (act === 'feature') {
        const isFeat = (row.querySelector('[data-pt="feature"]') || {}).textContent === '取消推荐';
        await api('admin', 'theme_review', { id: id, verdict: isFeat ? 'unfeature' : 'feature' });
        toast(isFeat ? t('已取消推荐') : t('已推荐（目录里置顶并高亮）'));
      } else if (act === 'quota') {
        const uid = Number(b.dataset.uid || 0);
        if (!uid) { toast(t('这个投稿的作者账号已被删除，无法设置额度'), 'err'); return; }
        const dq = String(b.dataset.quota || '0');
        const cur = dq === 'inf' ? '∞' : dq;
        const v = await prompt_(t('投稿额度'),
          t('填 0 表示禁止投稿，填 ∞ 表示不限，也可填任意正整数。当前：') + cur,
          t('保存'), dq === 'inf' ? '∞' : dq);
        if (v === null) { return; }
        const raw = String(v).trim();
        let n;
        if (raw === '∞' || raw === 'inf' || raw.toLowerCase() === 'infinity') { n = TS_INF; }
        else if (raw === '') { toast(t('请填 0、正整数，或填 ∞ 表示不限'), 'err'); return; }
        else { n = Number(raw); }
        if (!Number.isInteger(n) || n < 0) { toast(t('请填 0、正整数，或填 ∞ 表示不限'), 'err'); return; }
        await api('admin', 'theme_quota', { uid: uid, quota: n });
        toast(t('额度已更新'));
      }
      load();
    } catch (err) {
      toast((err && err.message) || t('操作失败'), 'err');
    }
  });

  load();
}

function bindAnnounce(container) {
  const inp = container.querySelector('#annInput');
  if (!inp) return;
  api('admin', 'announce_get').then(a => { inp.value = a.content || ''; }).catch(() => {});
  container.querySelector('#annSave').addEventListener('click', async () => {
    try { await api('admin', 'announce_set', { content: inp.value }); toast('公告已更新'); }
    catch (e) { toast(e.message, 'err'); }
  });
}

/* ------------------------------------------------------------
 * 控制面板数据自动刷新（默认 30s）
 * 用户正在输入、弹窗打开、标签页不可见时一律跳过，避免打断操作
 * ------------------------------------------------------------ */
function panelBusy(container) {
  const ae = document.activeElement;
  if (ae && container.contains(ae) && /INPUT|TEXTAREA/.test(ae.tagName)) { return true; }
  const scrim = document.getElementById('dialogScrim');
  if (scrim && !scrim.hidden) { return true; }
  return false;
}

function startPanelPolling(container) {
  const tick = async () => {
    if (document.hidden || !container.isConnected || panelBusy(container)) { return; }
    try {
      const qEl  = container.querySelector('#wq');
      const uqEl = container.querySelector('#uq');
      const pgEl = container.querySelector('#workPager');
      const uPgEl = container.querySelector('#userPager');
      const rangeEl = container.querySelector('#rangeSeg button.on');

      const ov = await api('dashboard', 'overview', null, { silent: true });
      const ovGrid = container.querySelector('#ovGrid');
      if (ovGrid) { renderOverview(ovGrid, ov, container); }

      loadStats(rangeEl ? rangeEl.dataset.r : '7', container);
      loadWorks(container, qEl ? qEl.value.trim() : '', false,
                pgEl ? Number(pgEl.dataset.page || '1') : 1);
      /* 轮询时保持当前页；副管理员走只读渲染（此前漏传，会短暂显示不可用的操作按钮） */
      loadUsers(container, uqEl ? uqEl.value.trim() : '', state.role === 'subadmin',
                uPgEl ? Number(uPgEl.dataset.page || '1') : 1);
      loadSubs(container);
      /* 访问排行不进轮询：进面板或手动刷新时才拉一次 */
    } catch (e) { /* 静默：下一轮再试 */ }
  };
  /* 刷新节奏 60s：这一轮要打六个接口（概览、统计、作品、用户、副管理员、分区状态）。
     免费主机按「入口进程」计额度，30s 一轮相当于每分钟十四个进程，纯属浪费。
     面板数据没有秒级时效性，60s 足够，且仍然在标签页不可见 / 正在输入 / 弹窗打开时跳过。 */
  window.__addPageTimer(setInterval(tick, 60000));
}

/* ========== pages/doc.js ========== */
/**
 * 文档页：直接 fetch assets/docs/*.md 并渲染（不在前端硬编码文案）
 */



/* 中文文档名 → 英文文件名（assets/docs/en/<slug>.md） */
const SLUG = {
  '功能说明': 'features', 'AI 使用说明': 'ai', '社区公约': 'community',
  '评分标准': 'scoring', '入榜规则': 'admission', '用户协议': 'terms',
  '隐私政策': 'privacy', '跨境数据传输协议': 'transfer', '更新日志': 'changelog'
};
/* 地址里的段是英文 slug（/docs/scoring），而文档本体按中文名索引。
   这里一次性建反向表，两种写法都能认。 */
const NAME_BY_SLUG = Object.keys(SLUG).reduce((m, k) => { m[SLUG[k]] = k; return m; }, {});
const ALLOWED = Object.keys(SLUG);

/* 文档里的 B站视频：单独一段的 BV 号或视频链接 → 内嵌播放器。
   mdToHtml 全量转义，所以这里只在渲染结果上做定点替换，替换进 DOM 的只有
   我们自己拼的 iframe（BV 号已按 [0-9A-Za-z]{10} 白名单过滤）。 */
function biliEmbed(html) {
  const player = bv =>
    '<div class="bili-embed"><iframe src="https://player.bilibili.com/player.html?bvid=' +
    bv + '&autoplay=0&danmaku=1" scrolling="no" frameborder="0" allowfullscreen loading="lazy"></iframe></div>';
  return html
    .replace(/<p>\s*(?:https?:\/\/)?(?:www\.|m\.)?bilibili\.com\/video\/(BV[0-9A-Za-z]{10})[^\s<]*\s*<\/p>/g,
      (m, bv) => player(bv))
    .replace(/<p>\s*(BV[0-9A-Za-z]{10})\s*<\/p>/g, (m, bv) => player(bv));
}

/* 文档语言跟随界面语言：中文看中文文档，英文与日文都看英文文档 */
function docLang() {
  return docLangOf(I18N.lang);
}

function langBar() {
  return '<div class="doc-lang"><span>' + (docLang() === 'en' ? 'English' : t('中文')) + '</span></div>';
}

async function renderDoc(container, ctx) {
  const raw = decodeURIComponent((ctx.sub || '').trim());
  /* 地址里给的是 slug（/docs/scoring）或中文名（/docs/评分标准），统一归一成中文名 */
  const name = NAME_BY_SLUG[raw.toLowerCase()] || raw || '评分标准';
  if (ALLOWED.indexOf(name) === -1) {
    container.innerHTML = '<div class="empty"><p>' + esc(t('文档不存在')) + '</p></div>';
    return;
  }
  container.innerHTML = '<div class="skeleton" style="height:200px"></div>';
  try {
    const lang = docLang();
    const path = (lang === 'en')
      ? ASSET_BASE + '/docs/en/' + (SLUG[name] || 'features') + '.md'
      : ASSET_BASE + '/docs/' + encodeURIComponent(name) + '.md';
    /* 文档按版本号带 query：版本不变时浏览器直接用缓存，连请求都不发（省 hits 也省
       入口进程）；发版后 __SITE__.ver 变化，缓存自动失效，不会出现「文档还是旧的」。 */
    const ver = (window.__SITE__ && window.__SITE__.ver) ? String(window.__SITE__.ver) : '';
    const resp = await fetch(path + (ver ? '?v=' + encodeURIComponent(ver) : ''), { cache: 'default' });
    if (!resp.ok) throw new Error(lang === 'en' ? 'English version of this document is not available yet' : '文档加载失败');
    const md = await resp.text();
    const box = document.createElement('div');
    box.className = 'card doc';
    let html = mdToHtml(md);
    html = biliEmbed(html);
    html = '<div class="doc-head">' + langBar() + '</div>' + html;

    /* 更新日志页：顶部标出当前站点版本，便于对照是否已部署到最新 */
    if (name === '更新日志') {
      const v = (window.__SITE__ && window.__SITE__.ver) ? String(window.__SITE__.ver) : '';
      const latest = (md.match(/^##\s*v([0-9]+\.[0-9]+\.[0-9]+)/m) || [])[1] || '';
      const same = v !== '' && latest.indexOf(v) >= 0;
      html = `<div class="doc-ver${same ? ' ok' : ''}">当前站点版本 v${esc(v || t('未知'))}`
        + (latest && !same ? ` · 日志最新为 v${esc(latest)}（本站可能尚未更新到该版本）` : '')
        + `</div>` + html;
    }

    box.innerHTML = html;
    box.querySelectorAll('[data-lang]').forEach(function (b) {
      b.addEventListener('click', function () {
        const want = b.getAttribute('data-lang');
        if (want === docLang()) { return; }
        try { localStorage.setItem(LANG_KEY, want); } catch (e) {}
        renderDoc(container, ctx);
      });
    });
    appendDownload(box, name, md);
    container.innerHTML = '';
    container.appendChild(box);
  } catch (e) {
    container.innerHTML = `<div class="empty"><p>${esc(e.message)}</p></div>`;
  }
}

/* 下载（托盘 + 下箭头） */
const ICON_DL = '<span class="ic-slot" data-ic="action.download"><svg viewBox="0 0 24 24" class="ic" style="width:16px;height:16px;fill:none;'
  + 'stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round" aria-hidden="true">'
  + '<path d="M12 3.5v10.5M7.8 10.2 12 14.4l4.2-4.2M5 18.5h14"/></svg></span>';

/**
 * 文档末尾的下载条。原文已在内存中，直接落盘，不产生第二次请求。
 * 文件名取自文档名，内容与页面所见完全一致（未经渲染改写）。
 */
function appendDownload(box, name, md) {
  const bar = document.createElement('div');
  bar.className = 'doc-dl';

  const hint = document.createElement('span');
  hint.className = 'doc-dl-hint';
  const shown = (I18N.lang === 'zh') ? name : (SLUG[name] || 'features');
  hint.textContent = shown + t('.md · 与页面内容一致');

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn-ghost btn-sm';
  btn.setAttribute('aria-label', t('下载 ') + shown + t(' 的原始 md 文件'));
  btn.innerHTML = ICON_DL + t('下载原始 md 文件');
  btn.addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([md], { type: 'text/markdown;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = shown + '.md';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast(t('已开始下载 ') + shown + '.md');
  });

  bar.appendChild(hint);
  bar.appendChild(btn);
  box.appendChild(bar);
}

/* ---------- 轻量 Markdown 渲染（覆盖本文档用到的语法） ---------- */

/* ========== pages/feedback.js ========== */
/**
 * 反馈页：提交反馈（公开/私密）；管理员视角为「回复反馈」
 */



async function renderFeedback(container) {
  const isAdmin = isAdminish();
  container.innerHTML = `
    <div class="card">
      <div class="card-title">${isAdmin ? '回复反馈' : t('反映问题')}</div>
      ${isAdmin || state.role === 'user' ? `
        <div class="field">
          <textarea class="input" id="fbText" maxlength="1000" placeholder="${t('描述你遇到的问题或建议…')}"></textarea>
        </div>
        <div class="setting-row" style="border:0;padding:4px 0">
          <span class="muted">${t('反馈类型')}</span>
          <div class="seg" style="max-width:250px" id="kindSeg">
            <button data-k="bug" class="on">${t('缺陷')}</button>
            <button data-k="idea">${t('建议')}</button>
            <button data-k="other">${t('其他')}</button>
          </div>
        </div>
        <div class="field">
          <input class="input" id="fbLink" maxlength="255" placeholder="${t('证据链接（可选）：出问题的页面地址或截图链接')}">
        </div>
        <div class="setting-row" style="border:0;padding:4px 0">
          <span class="muted">可见范围</span>
          <div class="seg" style="max-width:200px" id="visSeg">
            <button data-v="1" class="on">公开</button>
            <button data-v="0">仅管理员可见</button>
          </div>
        </div>
        <button class="btn btn-sm" id="fbSend" style="margin-top:10px">提交反馈</button>
        <p class="tiny muted" style="margin:6px 0 0">${t('按 Enter 直接提交，Shift + Enter 换行')}</p>
      ` : '<p class="tiny muted">登录后可提交反馈。</p>'}
    </div>
    <div class="fb-list-head">
      <span>${isAdmin ? '全部反馈' : t('反馈记录')}</span>
    </div>
    <div id="fbList"></div>`;

  let vis = 1;
  const seg = container.querySelector('#visSeg');
  if (seg) seg.addEventListener('click', e => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    vis = Number(b.dataset.v);
    container.querySelectorAll('#visSeg button').forEach(x => x.classList.toggle('on', x === b));
  });

  let kind = 'bug';
  const kseg = container.querySelector('#kindSeg');
  if (kseg) kseg.addEventListener('click', e => {
    const b = e.target.closest('[data-k]'); if (!b) return;
    kind = b.dataset.k;
    container.querySelectorAll('#kindSeg button').forEach(x => x.classList.toggle('on', x === b));
  });

  const send = container.querySelector('#fbSend');
  const ta = container.querySelector('#fbText');

  async function submit() {
    const text = ta.value.trim();
    if (text.length < 2) { toast('内容太短', 'err'); return; }
    const linkEl = container.querySelector('#fbLink');
    const link = linkEl ? linkEl.value.trim() : '';
    /* 人机验证通过才提交；取消或验证失败都不发出去 */
    const cap = await captchaFields(t('验证通过后自动提交反馈'));
    if (cap === null) { return; }
    btnLoading(send, true);
    try {
      await api('feedback', 'create', Object.assign({ content: text, is_public: vis, kind, link }, cap));
      toast('已提交');
      ta.value = '';
      if (linkEl) linkEl.value = '';
      load();
    } catch (e) { toast(e.message, 'err'); }
    finally { btnLoading(send, false); }
  }

  if (send) send.addEventListener('click', submit);

  /* Enter 提交、Shift+Enter 换行；中文输入法选词时的回车不能当成提交 */
  if (ta) {
    let composing = false;
    ta.addEventListener('compositionstart', () => { composing = true; });
    ta.addEventListener('compositionend', () => { composing = false; });
    ta.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.shiftKey || composing || e.isComposing) { return; }
      e.preventDefault();
      submit();
    });
  }

  async function load() {
    const list = container.querySelector('#fbList');
    list.innerHTML = '<div class="skeleton" style="height:70px"></div>';
    try {
      const d = await api('feedback', 'list');
      list.innerHTML = '';
      if (!d.items.length) { list.innerHTML = '<div class="empty" style="padding:26px">暂无反馈</div>'; return; }
      (d.items || []).forEach(f => list.appendChild(fbNode(f, isAdmin, load)));
    } catch (e) { list.innerHTML = `<div class="empty"><p>${esc(e.message)}</p></div>`; }
  }

  load();
}

function fbNode(f, isAdmin, reload) {
  const el = document.createElement('div');
  el.className = 'card';
  const badge = f.public ? '<span class="chip">公开</span>' : '<span class="chip" style="background:color-mix(in srgb,#f59e0b 16%,transparent);color:#b45309">私密</span>';
  const KIND = { bug: t('缺陷'), idea: t('建议'), other: t('其他') };
  const kindChip = f.kind && KIND[f.kind] ? `<span class="chip">${KIND[f.kind]}</span>` : '';
  const linkHtml = f.link
    ? `<div class="tiny" style="margin-top:6px"><a href="${esc(f.link)}" target="_blank" rel="noopener noreferrer">${esc(t('查看证据'))}</a></div>`
    : '';
  el.innerHTML = `
    <div class="rank-meta" style="margin:0 0 6px">${kindChip}${badge}${userName(f.username, f.role)}<span class="tiny">${esc(f.time)}</span></div>
    <div style="white-space:pre-wrap">${esc(f.content)}</div>
    ${linkHtml}
    ${f.reply ? `<div style="margin-top:10px;padding:9px 12px;border-radius:11px;background:color-mix(in srgb,var(--accent) 9%,transparent)">
        <div class="tiny" style="color:var(--accent);margin-bottom:3px">管理员回复 · ${esc(f.replied_at)}</div>
        <div style="white-space:pre-wrap">${esc(f.reply)}</div></div>` : ''}
    <div class="ops" style="display:flex;gap:12px;margin-top:9px;font-size:13px">
      ${isAdmin ? '<button class="link" data-act="reply" style="border:0;background:0">回复</button>' : ''}
      ${f.can_deleted ? '<button class="link" data-act="del" style="border:0;background:0;color:var(--danger)">删除</button>' : ''}
    </div>`;

  const reply = el.querySelector('[data-act="reply"]');
  if (reply) reply.addEventListener('click', async () => {
    const replyText = await promptText();
    if (!replyText) return;
    try { await api('feedback', 'reply', { id: f.id, content: replyText }); toast('已回复'); reload(); }
    catch (e) { toast(e.message, 'err'); }
  });
  const del = el.querySelector('[data-act="del"]');
  if (del) del.addEventListener('click', async () => {
    if (await dialog(t('删除反馈'), t('确认删除？'), t('删除'), { danger: true })) {
      try { await api('feedback', 'delete', { id: f.id }); toast('已删除'); reload(); }
      catch (e) { toast(e.message, 'err'); }
    }
  });
  return el;
}

function promptText() {
  return new Promise(resolve => {
    const scrim = document.getElementById('dialogScrim');
    const box = document.getElementById('dialog');
    box.innerHTML = `<h3>回复反馈</h3>
      <div class="field"><textarea class="input" id="fbReply" maxlength="1000" placeholder="${t('输入回复…')}"></textarea></div>
      <div class="dialog-actions"><button class="btn-ghost" data-r="0">取消</button><button class="btn" data-r="1">发送</button></div>`;
    scrim.hidden = false;
    const ta = box.querySelector('#fbReply'); ta.focus();
    const close = v => { scrim.hidden = true; box.innerHTML = ''; resolve(v); };
    box.querySelectorAll('[data-r]').forEach(b => b.addEventListener('click', () => close(b.dataset.r === '1' ? ta.value.trim() : null)));
    scrim.onclick = e => { if (e.target === scrim) close(null); };
  });
}

/* ========== pages/submit.js ========== */
/**
 * 提交作品页（登录用户）
 * 流程：填登录态 → 搜 Kimi 社区 → 选中作品自动填表 → 确认提交
 * 作品 ID 只能由搜索结果带入，不允许手填
 */




/* 二维码库：主备双源。jsDelivr 在部分地区不可用，单源即单点故障 */
const QR_LIBS = [
  'https://gcore.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js',
  'https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js'
];
const KIMI_AUTH = 'https://auth.kimi.com/api/account.gateway.v1.AuthService/';

/* 设备标识：官方扫码链接带 device_id，缺它时手机端可能认不出会话 */
function qrDeviceId() {
  let id = '';
  try { id = localStorage.getItem('kimgr_qrdev') || ''; } catch (e) {}
  if (!id) {
    id = 'web' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    try { localStorage.setItem('kimgr_qrdev', id); } catch (e) {}
  }
  return id;
}

/* 备用通道：本站代理受主机出站限制时，浏览器直连官方认证接口（其 CORS 为 *） */
async function kimiAuth(method, body) {
  const r = await fetch(KIMI_AUTH + method, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  });
  if (!r.ok) { throw new Error('HTTP ' + r.status); }
  return await r.json();
}

function qrContent(code) {
  return 'https://www.kimi.com/wechat/mp/auth?id=' + encodeURIComponent(code)
    + '&device_id=' + encodeURIComponent(qrDeviceId());
}

function sbLoadQR(cb) {
  if (window.QRCode) { cb(true); return; }
  let i = 0;
  const next = () => {
    if (i >= QR_LIBS.length) { cb(false); return; }
    const s = document.createElement('script');
    s.src = QR_LIBS[i++];
    s.onload = () => cb(!!window.QRCode);
    s.onerror = next;          /* 主源失败自动换下一个 */
    document.head.appendChild(s);
  };
  next();
}

/* ---------- 作者确认流（仅「他人作品被冒用」时出现） ---------- */
function authorFlow(container, r, token, workId) {
  const old = container.querySelector('#sbAuthorBox');
  if (old) { old.remove(); }
  const box = document.createElement('div');
  box.className = 'card';
  box.id = 'sbAuthorBox';
  container.appendChild(box);

  const st = {
    stage: 'name',
    author: String(r.suggest_author || '').trim(),
    isMember: null,
    list: [],
    picked: null,
    loading: false,
    result: null,
    err: '',
    done: false,
  };
  const E = (v) => esc(String(v == null ? '' : v));

  async function searchUsers(q) {
    st.loading = true; paint();
    try {
      const d = await api('submit', 'community_users', { q, token }, { silent: true });
      st.list = (d && d.list) || [];
      if (!st.list.length) { st.err = '没有搜到这个用户，换个名字或 ID 试试'; }
      else { st.err = ''; }
    } catch (e) { st.list = []; st.err = e.message || '搜索失败'; }
    st.loading = false; paint();
  }

  async function sendClaim() {
    st.loading = true; st.err = ''; paint();
    try {
      st.result = await api('submit', 'claim_send', {
        work_id: workId, token,
        target_user_id: st.picked.user_id,
        target_name: st.picked.name || '',
        target_avatar: st.picked.avatar || '',
      }, { silent: true });
    } catch (e) { st.err = e.message || '发送失败'; }
    st.loading = false;
    if (st.result) { st.stage = 'done'; }
    paint();
  }

  async function useExternal(name) {
    st.loading = true; st.err = ''; paint();
    try {
      await api('submit', 'author_external', { work_id: workId, author_name: name }, { silent: true });
      st.done = true;
    } catch (e) { st.err = e.message || '保存失败'; }
    st.loading = false; paint();
  }

  function paint() {
    if (st.done) {
      box.innerHTML = '<div class="card-title">已按外部作者收录</div>'
        + '<p class="muted">作者「' + E(st.author) + '」不在 Kimi 社区，作品已按此署名上线。</p>';
      return;
    }
    if (st.stage === 'done' && st.result) {
      const rr = st.result;
      box.innerHTML = '<div class="card-title">认领评论</div>'
        + '<p class="tiny muted">' + (rr.sent
          ? (rr.place === 'author' ? '已发送到该作者最新动态下' : '该作者暂无动态，已发送到作品本身')
          : '评论没有发出去：' + E(rr.error || '接口不支持')) + '</p>'
        + '<pre class="af-copy" id="afText">' + E(rr.comment_text || '') + '</pre>'
        + '<div class="af-actions">'
        + '<button class="btn btn-sm" id="afCopy" type="button">复制认领链接</button>'
        + '<a class="btn btn-sm btn-ghost" href="' + E(rr.url) + '" target="_blank" rel="noopener noreferrer">打开认领页</a>'
        + '</div>'
        + '<p class="tiny muted" style="margin-top:8px">作品会在作者扫码认领后自动上线，链接 7 天内有效。</p>';
      const cp = box.querySelector('#afCopy');
      if (cp) {
        cp.addEventListener('click', async () => {
          try { await navigator.clipboard.writeText(rr.url); toast('链接已复制'); }
          catch (e) { toast('复制失败，请手动选中链接', 'bad'); }
        });
      }
      return;
    }

    const head = '<div class="card-title">确认原作者</div>'
      + '<p class="tiny muted">判定：他人作品 · ' + E(r.author_reason || '') + '</p>';

    if (st.stage === 'name') {
      box.innerHTML = head
        + '<div class="field" style="margin-top:12px"><label>原作者名称 <span class="req">*</span></label>'
        + '<input class="input" id="afName" maxlength="64" placeholder="填作品真正的作者" value="' + E(st.author) + '"></div>'
        + '<div class="af-actions"><button class="btn" id="afNext" type="button">下一步</button></div>'
        + '<p class="tiny muted" style="margin-top:8px">' + (st.err ? E(st.err) : '名字会显示在榜单上，请填写准确。') + '</p>';
      box.querySelector('#afNext').addEventListener('click', () => {
        const v = box.querySelector('#afName').value.trim();
        if (v.length < 2) { st.err = '请填写原作者名称（至少 2 字）'; paint(); return; }
        st.author = v; st.err = ''; st.stage = 'ask'; paint();
      });
      return;
    }

    if (st.stage === 'ask') {
      box.innerHTML = head
        + '<p class="muted" style="margin:8px 0 12px">原作者「<b>' + E(st.author) + '</b>」是 Kimi 社区用户吗？</p>'
        + '<div class="af-actions">'
        + '<button class="btn" id="afYes" type="button">是，搜一下账号</button>'
        + '<button class="btn btn-ghost" id="afNo" type="button">不是，按外部作者收录</button>'
        + '</div>';
      box.querySelector('#afYes').addEventListener('click', () => { st.stage = 'pick'; paint(); });
      box.querySelector('#afNo').addEventListener('click', () => useExternal(st.author));
      return;
    }

    if (st.stage === 'pick') {
      const rows = st.list.map(u => ''
        + '<div class="sb-user" data-id="' + E(u.user_id) + '" data-name="' + E(u.name) + '" data-avatar="' + E(u.avatar || '') + '">'
        + (u.avatar ? '<img src="' + E(u.avatar) + '" alt="" loading="lazy" draggable="false">' : '<span class="sb-noimg"></span>')
        + '<div class="sb-hit-main"><b>' + E(u.name) + '</b><span class="tiny muted">' + E(u.user_id) + '</span></div>'
        + '<span class="sb-tag">选择</span></div>').join('');
      box.innerHTML = head
        + '<div class="sb-row" style="margin:12px 0"><input class="input" id="afQ" style="flex:1;min-width:0" placeholder="作者社区名称或 ID" autocomplete="off">'
        + '<button class="btn btn-sm" id="afGo" type="button">搜索</button></div>'
        + '<div id="afList">' + (rows || '<p class="tiny muted">输入作者名后点搜索。</p>') + '</div>'
        + '<div class="af-actions" style="margin-top:10px"><button class="btn btn-sm btn-ghost" id="afBack" type="button">← 上一步</button></div>'
        + '<p class="tiny muted" style="margin-top:8px">' + E(st.err || (st.loading ? '搜索中…' : '搜索结果来自 Kimi 社区。')) + '</p>';
      const q = box.querySelector('#afQ');
      q.value = st.author;
      box.querySelector('#afGo').addEventListener('click', () => searchUsers(q.value.trim()));
      q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); searchUsers(q.value.trim()); } });
      box.querySelector('#afBack').addEventListener('click', () => { st.stage = 'ask'; paint(); });
      box.querySelector('#afList').addEventListener('click', (e) => {
        const u = e.target.closest('.sb-user');
        if (!u) { return; }
        st.picked = { user_id: u.dataset.id, name: u.dataset.name, avatar: u.dataset.avatar };
        st.stage = 'confirm'; paint();
      });
      return;
    }

    if (st.stage === 'confirm' && st.picked) {
      box.innerHTML = head
        + '<div class="af-picked">'
        + (st.picked.avatar ? '<img src="' + E(st.picked.avatar) + '" alt="" draggable="false">' : '<span class="sb-noimg"></span>')
        + '<div><b>' + E(st.picked.name) + '</b><div class="tiny muted">' + E(st.picked.user_id) + '</div></div>'
        + '</div>'
        + '<p class="tiny muted">确认是这位作者吗？确认后会以你的身份到该作者最新动态下发一条认领评论。</p>'
        + '<div class="af-actions">'
        + '<button class="btn" id="afOk" type="button">' + (st.loading ? '发送中…' : '确认并发送认领评论') + '</button>'
        + '<button class="btn btn-ghost" id="afOther" type="button">不是，从列表重选</button>'
        + '</div>'
        + (st.err ? '<p class="tiny" style="color:var(--danger);margin-top:8px">' + E(st.err) + '</p>' : '');
      const okBtn = box.querySelector('#afOk');
      if (st.loading) { okBtn.disabled = true; }
      okBtn.addEventListener('click', sendClaim);
      box.querySelector('#afOther').addEventListener('click', () => { st.stage = 'pick'; paint(); });
    }
  }

  paint();
}

async function renderSubmit(container) {
  if (state.role === 'guest') {
    container.innerHTML = `
      <div class="card">
        <div class="card-title">提交作品</div>
        <p class="muted">登录后才能提交作品。游客可以先搜索榜单，看看想找的作品在不在。</p>
        <button class="btn" id="sbGoLogin" type="button" style="margin-top:12px">去登录 / 注册</button>
      </div>`;
    container.querySelector('#sbGoLogin').addEventListener('click', () => navigate('#/login'));
    return;
  }

  container.innerHTML = `
    <div class="card">
      <div class="card-title">第一步 · 登录态</div>
      <p class="tiny muted">搜索和读取作品都要用到它。只用于本次操作，不会保存。</p>
      <div class="field">
        <textarea class="input" id="sbToken" rows="3" placeholder="${t('粘贴 Kimi accessToken')}"></textarea>
        <div class="sb-row">
          <button class="btn btn-sm btn-ghost" id="sbQr" type="button">扫码登录</button>
          <span class="tiny muted">扫码或粘贴，二选一</span>
        </div>
        <div id="sbQrBox" class="sb-qr" hidden>
          <div id="sbQrImg" class="sb-qr-img"></div>
          <div class="tiny muted" id="sbQrTip">用 Kimi App 扫码授权</div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-title">第二步 · 搜索作品或作者</div>
      <p class="tiny muted">在 Kimi 社区里搜，选中后自动填好下面的表单。</p>
      <div class="sb-tabs" id="sbTabs">
        <button type="button" class="sb-tab on" data-mode="work">${t('搜作品')}</button>
        <button type="button" class="sb-tab" data-mode="user">${t('按作者找')}</button>
      </div>
      <div class="field">
        <div class="sb-row">
          <input class="input" id="sbSearch" style="flex:1;min-width:0" placeholder="${t('作品名称 / 关键词')}" autocomplete="off">
          <button class="btn btn-sm" id="sbSearchGo" type="button">${t('搜索')}</button>
        </div>
      </div>
      <div id="sbHits"></div>
      <button class="btn btn-sm" id="sbMore" type="button" hidden>${t('加载更多')}</button>
      <button class="btn btn-sm" id="sbBack" type="button" hidden>← ${t('返回用户列表')}</button>
    </div>

    <div class="card">
      <div class="card-title">第三步 · 确认信息</div>
      <div class="field">
        <label>作品名称 <span class="req">*</span></label>
        <input class="input" id="sbName" maxlength="120" placeholder="${t('选中作品后自动填入，可修改')}">
      </div>
      <div class="field">
        <label>作品 ID <span class="req">*</span></label>
        <input class="input" id="sbId" readonly placeholder="${t('由上方搜索结果自动填入')}">
      </div>
      <div class="field">
        <label>封面链接</label>
        <input class="input" id="sbCover" maxlength="500" placeholder="${t('自动带入作品封面，可修改')}" autocomplete="off">
      </div>
      <button class="btn" id="sbSubmit" type="button">提交并收录</button>
      <div class="tiny muted" id="sbHint" style="margin-top:10px">每个账号每天可提交 2 次。提交后立即抓取并评分。</div>
    </div>

    <div class="card">
      <div class="card-title">更新已有作品</div>
      <p class="tiny muted">如果上面选中的作品是榜单里某个作品的新版本或二创，走这里，不要再重复收录成新作品。</p>
      <div class="field">
        <label>目标作品</label>
        <div class="sb-row">
          <input class="input" id="exQ" style="flex:1;min-width:0" placeholder="搜索榜单里的作品名" autocomplete="off">
          <button class="btn btn-sm" id="exSearch" type="button">搜索</button>
        </div>
        <div id="exHits"></div>
      </div>
      <div class="sb-tabs" id="exRel">
        <button type="button" class="sb-tab on" data-r="update">这是它的新版本</button>
        <button type="button" class="sb-tab" data-r="fork">这是它的二创</button>
      </div>
      <button class="btn" id="exSubmit" type="button">提交到已有作品</button>
      <div class="tiny muted" id="exHint" style="margin-top:10px">二创会单独成一支并归到原作品下；新版本会追加到原作品的更新日志。</div>
    </div>`;

  const $ = (id) => container.querySelector('#' + id);
  const hits = $('sbHits');
  const hint = $('sbHint');
  const tokenEl = $('sbToken');

  /* ---------- 扫码登录 ---------- */
  let qrTimer = 0;
  const stopQR = () => { if (qrTimer) { clearInterval(qrTimer); qrTimer = 0; } };

  $('sbQr').addEventListener('click', async () => {
    const box = $('sbQrBox');
    if (!box.hidden) { box.hidden = true; stopQR(); return; }
    btnLoading($('sbQr'), true);
    try {
      let d = null;
      try {
        const r = await api('submit', 'qr_new', null, { silent: true });
        if (r && r.code) { d = { code: r.code, content: qrContent(r.code) }; }   // 统一带 device_id
      } catch (e) { /* 主机侧取不到 → 浏览器直连 */ }
      if (!d) {
        const j = await kimiAuth('CreateLoginQRCode', {});
        if (!j || !j.code) { throw new Error(t('扫码会话创建失败')); }
        d = { code: j.code, content: qrContent(j.code) };
      }
      btnLoading($('sbQr'), false);
      box.hidden = false;
      $('sbQrImg').innerHTML = '';
      $('sbQrTip').textContent = t('用 Kimi App 扫码授权');
      sbLoadQR((ok) => {
        if (ok) {
          new window.QRCode($('sbQrImg'), { text: d.content, width: 168, height: 168, correctLevel: window.QRCode.CorrectLevel.M });
        } else {
          $('sbQrImg').innerHTML = '<div class="tiny muted" style="word-break:break-all">二维码组件加载失败，可打开：' + esc(d.content) + '</div>';
        }
      });
      let left = 60;
      qrTimer = setInterval(async () => {
        left--;
        if (left <= 0) { stopQR(); $('sbQrTip').textContent = t('二维码已过期，请重新生成'); return; }
        try {
          let r = null;
          try { r = await api('submit', 'qr_poll', { code: d.code }, { silent: true }); }
          catch (e) { try { r = await kimiAuth('GetLoginQRCodeStatus', { code: d.code }); } catch (e2) { r = null; } }
          if (!r) { return; }
          if (r.accessToken && !r.token) { r.token = r.accessToken; }
          /* 官方状态值形如 STATUS_PENDING / STATUS_SUCCESS：去掉前缀再比较 */
          const st = String(r.status || '').toUpperCase().replace(/^STATUS_/, '');
          if (st === 'SUCCESS') {
            const tok = String(r.token || r.accessToken || '').trim();
            stopQR();
            box.hidden = true;
            if (tok) {
              tokenEl.value = tok;
              tokenEl.dispatchEvent(new Event('input', { bubbles: true }));   // 让页面上的其它校验感知到已填
              $('sbQrTip').textContent = t('已获取登录态');
              toast(t('登录成功，登录态已自动填入'));
            } else {
              $('sbQrTip').textContent = t('扫码成功，但没取到登录态，请改用粘贴');
            }
          } else if (st === 'SCANNED') {
            $('sbQrTip').textContent = t('已扫码，请在手机上确认');
          } else if (st === 'EXPIRED' || st === 'CANCELLED') {
            stopQR();
            $('sbQrTip').textContent = t('二维码已过期，请重新生成');
          }
        } catch (e) { /* 继续轮询 */ }
      }, 2500);
    } catch (e) {
      btnLoading($('sbQr'), false);
      toast(e.message || t('扫码服务不可用，请粘贴登录态'), 'bad');
    }
  });

  /* ---------- Kimi 社区搜索：搜作品 / 按作者找 ---------- */
  let timer = 0, seq = 0, mode = 'work', selectedUser = null, workCursor = '', workBusy = false;
  const moreBtn = $('sbMore');
  const backBtn = $('sbBack');
  const tabsEl = $('sbTabs');

  const hitHtml = it => `
          <div class="sb-hit${it.exists ? ' is-exists' : ''}" data-id="${esc(it.community_id)}"
               data-title="${esc(it.title)}" data-cover="${esc(it.cover || '')}">
            ${it.cover ? `<img src="${esc(it.cover)}" alt="" loading="lazy" draggable="false">` : '<span class="sb-noimg"></span>'}
            <div class="sb-hit-main">
              <b>${esc(it.title)}</b>
              <span class="tiny muted">${esc(it.author || '')} · ${esc(it.community_id)}</span>
            </div>
            <span class="sb-tag">${it.exists ? '已在榜' : t('选择')}</span>
          </div>`;

  async function runUserSearch(q, token, my) {
    const d = await api('submit', 'community_users', { q, token }, { silent: true });
    if (my !== seq) { return; }
    const us = (d && d.list) || [];
    hits.innerHTML = !us.length ? '<p class="tiny muted">没有找到这个用户。</p>' : us.map(u => `
          <div class="sb-user" data-id="${esc(u.user_id)}" data-name="${esc(u.name)}">
            ${u.avatar ? `<img src="${esc(u.avatar)}" alt="" loading="lazy" draggable="false">` : '<span class="sb-noimg"></span>'}
            <div class="sb-hit-main"><b>${esc(u.name)}</b><span class="tiny muted">${esc(u.user_id)}</span></div>
            <span class="sb-tag">${t('选择')}</span>
          </div>`).join('');
  }

  async function loadWorks(q, token, my, cursor) {
    const d = await api('submit', 'community_search',
      { q, token, user_id: selectedUser ? selectedUser.user_id : '', page_token: cursor }, { silent: true });
    if (my !== seq) { return; }
    const list = (d && d.list) || [];
    workCursor = (d && d.page_token) || '';
    const html = list.map(hitHtml).join('');
    if (cursor) { hits.insertAdjacentHTML('beforeend', html); }
    else { hits.innerHTML = html || '<p class="tiny muted">' + (selectedUser ? '这位作者没有可提交的作品。' : '社区里没有找到匹配的作品。') + '</p>'; }
    moreBtn.hidden = !workCursor;
  }

  const runSearch = async () => {
    const q = $('sbSearch').value.trim();
    const token = tokenEl.value.trim();
    if (!token) { hits.innerHTML = '<p class="tiny muted">请先在上方填写登录态，然后才能搜索社区。</p>'; return; }
    if (!q) { hits.innerHTML = '<p class="tiny muted">' + (mode === 'user' ? '请输入用户名。' : '请输入关键词。') + '</p>'; return; }
    const my = ++seq;
    hits.innerHTML = '<p class="tiny muted">搜索中…</p>';
    moreBtn.hidden = true;
    try {
      if (mode === 'user' && !selectedUser) { await runUserSearch(q, token, my); return; }
      await loadWorks(q, token, my, '');
    } catch (e) {
      if (my === seq) { hits.innerHTML = '<p class="tiny muted">' + esc(e.message || t('搜索失败')) + '</p>'; }
    }
  };
  $('sbSearch').addEventListener('input', () => {
    clearTimeout(timer);
    if (!$('sbSearch').value.trim()) { hits.innerHTML = ''; moreBtn.hidden = true; return; }
    timer = setTimeout(runSearch, 380);
  });
  $('sbSearch').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); clearTimeout(timer); runSearch(); }
  });
  $('sbSearchGo').addEventListener('click', () => { clearTimeout(timer); runSearch(); });

  tabsEl.addEventListener('click', e => {
    const b = e.target.closest('.sb-tab');
    if (!b) { return; }
    mode = b.dataset.mode; selectedUser = null; workCursor = ''; seq++;
    $('sbSearch').readOnly = false;
    hits.innerHTML = ''; moreBtn.hidden = true; backBtn.hidden = true;
    $('sbSearch').value = '';
    $('sbSearch').placeholder = mode === 'user' ? t('用户名 / 昵称') : t('作品名称 / 关键词');
    tabsEl.querySelectorAll('.sb-tab').forEach(el => el.classList.toggle('on', el === b));
  });
  backBtn.addEventListener('click', () => {
    selectedUser = null; workCursor = ''; seq++; $('sbSearch').readOnly = false;
    hits.innerHTML = ''; moreBtn.hidden = true; backBtn.hidden = true;
    $('sbSearch').value = '';
  });
  moreBtn.addEventListener('click', async () => {
    if (workBusy || !workCursor) { return; }
    workBusy = true; moreBtn.textContent = t('加载中…');
    const my = seq;
    try { await loadWorks($('sbSearch').value.trim(), tokenEl.value.trim(), my, workCursor); }
    catch (e) { if (my === seq) { toast(e.message, 'bad'); } }
    finally { workBusy = false; moreBtn.textContent = t('加载更多'); }
  });

  hits.addEventListener('click', (e) => {
    const u = e.target.closest('.sb-user');
    if (u) {
      selectedUser = { user_id: u.dataset.id, name: u.dataset.name };
      $('sbSearch').value = selectedUser.name; $('sbSearch').readOnly = true;
      backBtn.hidden = false;
      hits.innerHTML = ''; moreBtn.hidden = true;
      runSearch();
      return;
    }
    const row = e.target.closest('.sb-hit');
    if (!row) { return; }
    $('sbId').value = row.dataset.id;
    $('sbName').value = row.dataset.title || '';
    $('sbCover').value = row.dataset.cover || '';
    hint.textContent = t('已选择：') + row.dataset.title + t('。确认后提交。');
    hits.querySelectorAll('.sb-hit').forEach((el) => el.classList.toggle('picked', el === row));
    if (row.classList.contains('is-exists')) {
      toast('该作品已在榜，可直接查看详情', 'bad');
    }
  });

  /* ---------- 更新已有作品 ---------- */
  let exTarget = null;
  let exRel = 'update';
  $('exRel').addEventListener('click', (e) => {
    const b = e.target.closest('.sb-tab');
    if (!b) { return; }
    exRel = b.dataset.r;
    $('exRel').querySelectorAll('.sb-tab').forEach(x => x.classList.toggle('on', x === b));
  });
  const exHits = $('exHits');
  const exRun = async () => {
    const q = $('exQ').value.trim();
    if (!q) { exHits.innerHTML = ''; return; }
    exHits.innerHTML = '<p class="tiny muted">搜索中…</p>';
    try {
      const d = await api('submit', 'search', { q }, { silent: true });
      const list = (d && d.list) || [];
      exHits.innerHTML = list.length ? list.map(w => `
        <div class="sb-hit${exTarget && exTarget.key === w.series_key ? ' picked' : ''}" data-key="${esc(w.series_key || '')}" data-title="${esc(w.title)}">
          ${w.cover ? `<img src="${esc(w.cover)}" alt="" loading="lazy" draggable="false">` : '<span class="sb-noimg"></span>'}
          <div class="sb-hit-main"><b>${esc(w.title)}</b><span class="tiny muted">${esc(w.author || '')}</span></div>
          <span class="sb-tag">选择</span>
        </div>`).join('') : '<p class="tiny muted">没有找到。改个关键词试试。</p>';
    } catch (e) { exHits.innerHTML = '<p class="tiny muted">' + esc(e.message || '搜索失败') + '</p>'; }
  };
  $('exSearch').addEventListener('click', exRun);
  $('exQ').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); exRun(); } });
  exHits.addEventListener('click', (e) => {
    const row = e.target.closest('.sb-hit');
    if (!row || !row.dataset.key) { return; }
    exTarget = { key: row.dataset.key, title: row.dataset.title };
    exHits.querySelectorAll('.sb-hit').forEach(el => el.classList.toggle('picked', el === row));
    $('exHint').textContent = '已选择目标：' + exTarget.title;
  });

  $('exSubmit').addEventListener('click', async () => {
    const wid = $('sbId').value.trim();
    const nm = $('sbName').value.trim();
    const cv = $('sbCover').value.trim();
    const tk = tokenEl.value.trim();
    if (!wid) { toast('请先在上方搜索结果里选中你自己的新作品', 'bad'); return; }
    if (!tk) { toast('请填写登录态或扫码登录', 'bad'); return; }
    if (!exTarget) { toast('请先搜索并选择要更新/二创的目标作品', 'bad'); return; }
    if (!(await dialog('确认提交', (exRel === 'update' ? '把《' : '把《') + esc(nm) + '》' +
      (exRel === 'update' ? '作为《' : '作为《') + esc(exTarget.title) + '》的' +
      (exRel === 'update' ? '新版本' : '二创分支') + '？', '提交'))) { return; }
    const btn = $('exSubmit');
    btnLoading(btn, true);
    try {
      await api('submit', 'submit_existing', {
        work_id: wid, name: nm, cover: cv, token: tk,
        target_key: exTarget.key, relation: exRel,
      }, { silent: true });
      toast(exRel === 'update' ? '已作为新版本加入' : '已作为二创分支加入');
      $('exHint').textContent = '提交成功，可回到榜单查看。';
    } catch (e) {
      $('exHint').textContent = e.message || '提交失败';
      toast(e.message || '提交失败', 'bad');
    } finally {
      btnLoading(btn, false);
    }
  });

  /* ---------- 提交 ---------- */
  $('sbSubmit').addEventListener('click', async () => {
    const name = $('sbName').value.trim();
    const wid = $('sbId').value.trim();
    const cover = $('sbCover').value.trim();
    const token = tokenEl.value.trim();

    if (!wid) { toast('请先在上方搜索结果里选择作品', 'bad'); return; }
    if (name.length < 2) { toast('请填写作品名称（至少 2 字）', 'bad'); return; }
    if (!token) { toast('请填写登录态或扫码登录', 'bad'); return; }

    const ok = await dialog(t('确认提交'), '将用你提供的登录态读取 <b>' + esc(wid) + '</b> 的内容并入库。登录态不会保存。', '提交');
    if (!ok) { return; }

    const btn = $('sbSubmit');
    btnLoading(btn, true);
    hint.textContent = t('正在抓取作品并计算评分，可能需要十几秒…');
    try {
      const r = await api('submit', 'submit', { name, work_id: wid, cover, token }, { silent: true });
      if (r && r.needs_author) {
        /* 判定为他人作品被冒用：先确认原作者归属，再放出作品 */
        hint.textContent = '已入库，确认原作者归属后上线';
        btnLoading(btn, false);
        btn.disabled = true;
        authorFlow(container, r, token, wid);
        return;
      }
      const newId = (r && r.id) ? Number(r.id) : 0;
      hint.textContent = t('已收录，正在跳转到作品页…');
      toast('提交成功');
      /* 用后端返回的数字 id 跳转；community_id 是字符串，拿去当 id 会 404 */
      setTimeout(() => navigate(newId > 0 ? '#/detail/' + newId : '#/rank'), 600);
    } catch (e) {
      hint.textContent = e.message || t('提交失败');
      toast(e.message || t('提交失败'), 'bad');
    } finally {
      btnLoading(btn, false);
    }
  });
}

/* ========== pages/claim.js ========== */
/** 加载二维码组件（失败给出直链提示） */
function loadQR(cb) {
  if (window.QRCode) { cb(true); return; }
  const s = document.createElement('script');
  s.src = 'https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js';
  s.onload = () => cb(!!window.QRCode);
  s.onerror = () => cb(false);
  document.head.appendChild(s);
}

function claimQrContent(code) {
  /* 与官方组件一致：origin/wechat/mp/auth?id=code&device_id=webId */
  let wid = '';
  try {
    const info = JSON.parse(localStorage.getItem('volcano-token-info') || 'null');
    if (info && info.webId) { wid = info.webId; }
  } catch (e) {}
  if (!wid) { wid = 'kimgr-' + Math.random().toString(36).slice(2, 10); }
  return location.origin + '/wechat/mp/auth?id=' + encodeURIComponent(code) + '&device_id=' + encodeURIComponent(wid);
}

/**
 * 认领页：/claim/<token>
 * 全流程无需本站账号，用 Kimi App 扫码核验账号归属。
 */
async function renderClaim(container, ctx) {
  const token = String((ctx && ctx.sub) || '').trim();
  const box = document.createElement('div');
  box.className = 'card';
  container.innerHTML = '';
  container.appendChild(box);

  if (!/^[0-9a-f]{32}$/.test(token)) {
    box.innerHTML = '<div class="card-title">认领链接无效</div><p class="muted">这个链接不完整，请向站长重新索取。</p>';
    return;
  }

  box.innerHTML = '<div class="card-title">作者认领</div><p class="tiny muted">正在读取认领信息…</p>';

  let info = null;
  try {
    info = await api('claim', 'info', { token }, { silent: true });
  } catch (e) {
    box.innerHTML = '<div class="card-title">作者认领</div><p class="muted">' + esc(e.message || '读取失败') + '</p>';
    return;
  }

  if (info.status === 'verified') {
    box.innerHTML = '<div class="card-title">认领已完成</div>'
      + '<p class="muted">这个作品的署名已经交还给作者本人，作品已上线。</p>';
    return;
  }
  if (info.status === 'revoked') {
    box.innerHTML = '<div class="card-title">认领已撤销</div><p class="muted">这个认领已被撤销，如需恢复请联系站长。</p>';
    return;
  }
  if (info.expired) {
    box.innerHTML = '<div class="card-title">认领链接已过期</div><p class="muted">链接有效期 7 天，请联系站长重新发起。</p>';
    return;
  }

  box.innerHTML = `
    <div class="card-title">作者认领</div>
    <p class="muted" style="margin:6px 0 14px">
      作品「<b>${esc(info.work_title || '')}</b>」在游戏榜上署名为「<b>${esc(info.target_name || '')}</b>」。
    </p>
    <p class="tiny muted">如果这是你的作品，用 Kimi App 扫码即可完成认领，不需要注册本站账号。核验只比对账号是否与署名一致，不保存登录态。</p>
    <div class="af-actions" style="margin-top:14px">
      <button class="btn" id="clStart" type="button">用 Kimi App 扫码认领</button>
    </div>
    <div id="clQr" class="sb-qr" hidden>
      <div id="clQrImg" class="sb-qr-img"></div>
      <div class="tiny muted" id="clTip">用 Kimi App 扫码</div>
    </div>
    <div id="clResult" style="margin-top:12px"></div>`;

  const $ = (id) => box.querySelector('#' + id);
  let timer = 0;
  let stop = () => { if (timer) { clearInterval(timer); timer = 0; } };

  $('clStart').addEventListener('click', async () => {
    const btn = $('clStart');
    btnLoading(btn, true);
    $('clResult').innerHTML = '';
    try {
      const d = await api('claim', 'qr_new', { token }, { silent: true });
      const content = d.content || claimQrContent(d.code);
      const qrBox = $('clQr');
      qrBox.hidden = false;
      $('clQrImg').innerHTML = '';
      loadQR((ok) => {
        if (ok) {
          new window.QRCode($('clQrImg'), { text: content, width: 176, height: 176, correctLevel: window.QRCode.CorrectLevel.M });
        } else {
          $('clQrImg').innerHTML = '<div class="tiny muted" style="word-break:break-all">二维码组件加载失败，可打开：' + esc(content) + '</div>';
        }
      });
      let left = 90;
      stop();
      timer = setInterval(async () => {
        left--;
        if (left <= 0) { stop(); $('clTip').textContent = '二维码已过期，请重新生成'; return; }
        try {
          const r = await api('claim', 'qr_poll', { token, code: d.code }, { silent: true });
          const st = String(r.status || '').toUpperCase();
          if (st === 'SCANNED') { $('clTip').textContent = '已扫码，请在手机上确认'; return; }
          if (st === 'EXPIRED' || st === 'CANCELLED') { stop(); $('clTip').textContent = '二维码已过期，请重新生成'; return; }
          if (st === 'SUCCESS' && r.result) {
            stop();
            $('clQr').hidden = true;
            $('clResult').innerHTML = '<div class="af-done"><b>认领成功</b><p class="tiny muted">作品「'
              + esc(r.result.title || '') + '」已署名「' + esc(r.result.author || '') + '」，并已上线。</p>'
              + '<a class="btn btn-sm btn-ghost" href="/rankings">去看看榜单</a></div>';
          }
        } catch (e) {
          /* 403：扫码账号不是作者本人 → 停止轮询并提示 */
          if (e && Number(e.code) === 403) {
            stop();
            $('clTip').textContent = '核验未通过';
            $('clResult').innerHTML = '<p class="tiny" style="color:var(--danger)">' + esc(e.message || '扫码的账号不是被认领的作者') + '</p>';
          }
        }
      }, 2500);
    } catch (e) {
      toast(e.message || '扫码服务不可用', 'bad');
    } finally {
      btnLoading(btn, false);
    }
  });

  /* 离开页面时停轮询 */
  container.__onResume = null;
  window.addEventListener('hashchange', stop, { once: true });
}

/* ========== pages/violation.js ========== */
/**
 * 违纪通报页面
 * ------------------------------------------------------------
 * 两个入口共用一套渲染：
 *   · renderViolation —— 被通报者访问站点时被 302 到这里（?violation=<id>），
 *     顶部给出说明，下方逐条列出理由，再往下是评论区；
 *   · renderDiscipline —— 公开的通报列表与单条详情（#/discipline[/id]）。
 */




function reasonList(reasons) {
  if (!reasons || !reasons.length) { return '<p class="tiny muted">（未填写理由）</p>'; }
  return '<ol class="disc-reasons">' + reasons.map(r => '<li>' + esc(r) + '</li>').join('') + '</ol>';
}

/** 一句话封禁状态胶囊 */
function discChip(it) {
  const cls = it.alive ? 'on' : (it.banned ? 'off' : '');
  return '<span class="disc-chip ' + cls + '">' + esc(discStatusText(it)) + '</span>';
}

function banText(row) {
  if (!row.banned) { return t('未封停账号'); }
  if (!row.ban_until) { return t('账号已封停 · 永久'); }
  return t('账号已封停 · 至 ') + esc(row.ban_until);
}

/** 被封禁时给本人的一张说明卡：封禁原因 / 天数 / 解封时间，一眼看全 */
function banCard(row) {
  const days = Number(row.ban_days || 0);
  const until = row.ban_until || '';
  return `
    <div class="card" style="margin-top:12px">
      <h3 style="margin-top:0">封禁信息</h3>
      <dl class="kv">
        <dt>封禁原因</dt><dd>${reasonListInline(row.reasons)}</dd>
        <dt>封禁天数</dt><dd>${days > 0 ? days + ' 天' : t('永久')}</dd>
        <dt>解封时间</dt><dd>${until ? esc(until) : t('不会自动解封（永久）')}</dd>
        ${row.ip_banned ? '<dt>来源地址</dt><dd>已一并封禁</dd>' : ''}
        ${Number(row.user_count || 0) > 0 ? '<dt>累计通报</dt><dd>' + Number(row.user_count) + ' 次</dd>' : ''}
      </dl>
    </div>`;
}

function reasonListInline(reasons) {
  if (!reasons || !reasons.length) { return t('未填写'); }
  return esc(reasons.join('；'));
}

/** 违纪界面 / 通报详情：$mine 为真时是「你被通报了」的口吻 */
async function paintDetail(container, id, mine) {
  const d = await api('discipline', 'get', { id: id }, { silent: true });
  const wrap = document.createElement('div');

  wrap.innerHTML = `
    <div class="violation-hero">
      <p class="vh-tag">${mine ? '你的访问已被限制' : t('公开通报')}</p>
      <h2>违纪通报</h2>
      <p class="tiny">因下列原因，本站已对相关账号与来源地址作出处理。</p>
    </div>

    <div class="card" style="margin-top:14px">
      <div class="row" style="align-items:center;gap:10px">
        <img class="avatar" src="${esc(d.avatar)}" width="40" height="40" draggable="false" alt="">
        <div style="flex:1">
          <div>${namePair(d.username, d.username_now)}</div>
          <div class="tiny muted">通报于 ${esc(d.created)} · 浏览 ${Number(d.views || 0)}</div>
        </div>
      </div>
    </div>

    ${mine ? banCard(d) : ''}

    <div class="card" style="margin-top:12px">
      <h3 style="margin-top:0">通报理由</h3>
      ${reasonList(d.reasons)}
      ${d.note ? '<div class="disc-note"><span class="disc-note-k">补充说明</span>' + esc(d.note) + '</div>' : ''}
      <div class="disc-status">${discChip(d)}<span class="tiny muted">封禁 ${esc(discDaysText(d))}${d.ip_banned ? ' · 来源地址已封禁' : ''}</span></div>
    </div>

    ${mine ? '' : '<p class="tiny muted" style="margin-top:12px">相关讨论在「违纪通报」列表页下方。</p>'}
    ${mine ? '' : '<div class="card" style="margin-top:12px"><h3 style="margin-top:0">评论 <span class="tiny muted" id="cmtTotal">0</span></h3><div id="cmtForm"></div><div id="cmtList" style="margin-top:12px"></div></div>'}
    `;

  container.appendChild(wrap);

  /* 被通报者看的是自己的处理结果，不参与讨论 —— 评论区对他不可见（服务端同样拦）。 */
  if (mine) { return; }

  const cmt = wrap.querySelector('#cmtForm');
  if (cmt) {
    try {
      await renderComments(cmt.parentNode, d.id, 'discipline');
    } catch (e) {
      const box = wrap.querySelector('#cmtList');
      if (box) { box.innerHTML = '<div class="empty tiny">评论加载失败</div>'; }
    }
  }
}

/** 被通报者被拦下后进入的界面：默认取 302 带来的 id */
async function renderViolation(container, ctx) {
  const params = (ctx && ctx.params) || {};
  const id = Number((ctx && ctx.sub) || params.violation || params.id || 0);
  if (id <= 0) {
    container.innerHTML = '<div class="empty"><p>没有可显示的通报</p></div>';
    return;
  }
  await paintDetail(container, id, true);
}

/** 公开的通报列表；带 id 参数时直接看单条 */
async function renderDiscipline(container, ctx) {
  const sub = String((ctx && ctx.sub) || '');
  if (/^\d+$/.test(sub)) { await paintDetail(container, Number(sub), false); return; }

  const box = document.createElement('div');
  box.innerHTML = '<h2 style="margin:0 0 4px">违纪通报</h2>'
    + '<p class="tiny muted" style="margin:0 0 14px">这里记录本站对违规账号的处理，点开可查看详情与讨论。</p>'
    + '<div id="discList"><div class="skeleton" style="height:64px"></div><div class="skeleton"></div></div>';
  container.appendChild(box);

  const list = box.querySelector('#discList');
  try {
    const d = await api('discipline', 'list', { page: 1 }, { silent: true });
    const items = d.items || [];
    if (!items.length) { list.innerHTML = '<div class="empty">还没有通报记录</div>'; return; }
    list.innerHTML = '';
    items.forEach(it => {
      const el = document.createElement('div');
      el.className = 'card disc-item';
      el.innerHTML = `
        <div class="row" style="align-items:center;gap:10px">
          <img class="avatar" src="${esc(it.avatar)}" width="36" height="36" draggable="false" alt="">
          <div style="flex:1;min-width:0">
            <div>${namePair(it.username, it.username_now)} ${discChip(it)}</div>
            <div class="tiny muted">${esc(it.created)} · 封禁 ${esc(discDaysText(it))} · 评论 ${Number(it.comments || 0)}</div>
          </div>
        </div>
        ${reasonList(it.reasons.slice(0, 3))}`;
      el.addEventListener('click', () => navigate('#/discipline/' + it.id));
      list.appendChild(el);
    });

  } catch (e) {
    list.innerHTML = '<div class="empty"><p>' + esc(e.message) + '</p></div>';
  }
}

/* ========== pages/history.js ========== */
/**
 * 铭记历史 · 攻击事件档案
 * ------------------------------------------------------------
 * 列表（#/history）与详情（#/history/<id>）两套渲染。
 * 详情页：上方是标题与起止时间、始作俑者状态，
 *        中间是梳理文档（按二级标题分节，默认折叠），
 *        下方是讨论区（与违纪通报共用同一套评论）。
 */





function sevText(s) {
  if (s === 'severe') { return '严重'; }
  if (s === 'normal') { return '一般'; }
  return '';
}

function spanText(d) {
  const a = d.started || '—';
  const b = d.ended || '至今';
  return a + ' — ' + b;
}

/* 把渲染好的 HTML 按二级标题切成可折叠分节：
   首个 h2 之前的内容作为「摘要」节，默认展开；其余默认收起。 */
function sectionize(html) {
  const parts = String(html).split(/<h2[^>]*>([\s\S]*?)<\/h2>/);
  let out = '';
  const head = (parts[0] || '').trim();
  if (head) {
    out += '<section class="inc-sec open">' +
      '<button class="inc-head" type="button">摘要<i class="inc-ico"></i></button>' +
      '<div class="inc-body"><div class="inc-inner">' + head + '</div></div></section>';
  }
  for (let i = 1; i < parts.length; i += 2) {
    const title = parts[i] || '';
    const body = parts[i + 1] || '';
    out += '<section class="inc-sec">' +
      '<button class="inc-head" type="button">' + title + '<i class="inc-ico"></i></button>' +
      '<div class="inc-body"><div class="inc-inner">' + body + '</div></div></section>';
  }
  return out;
}

function bindFold(box) {
  box.addEventListener('click', function (e) {
    const btn = e.target.closest('.inc-head');
    if (!btn || !box.contains(btn)) { return; }
    const sec = btn.parentNode;
    sec.classList.toggle('open');
  });
}

/* ---------------- 列表 ---------------- */
/* 路由调用约定：fn(container, { sub, params })，第二参是对象不是字符串。 */
function routeSub(ctx) {
  if (ctx && typeof ctx === 'object') { return String(ctx.sub || ''); }
  return String(ctx || '');
}

async function renderHistory(container, ctx) {
  /* #/history 与 #/history/<id> 共用同一个路由名：
     带 id 时直接进详情，避免为「列表/详情」维护两套入口。 */
  const id = routeSub(ctx);
  if (id) { return renderIncident(container, id); }
  container.innerHTML = `
    <div class="inc-hero">
      <p class="inc-tag">档案</p>
      <h2>铭记历史</h2>
      <p class="tiny muted">这个站被攻击过几次，都在这里。每一次都写明发生了什么、影响是什么、查到了什么、还有什么没查清。</p>
    </div>
    <div id="incList" class="inc-list"><div class="skeleton"></div><div class="skeleton"></div></div>`;

  const list = container.querySelector('#incList');
  try {
    const d = await api('incident', 'list', {});
    const items = d.items || [];
    if (!items.length) {
      list.innerHTML = '<div class="empty"><p>还没有记录</p></div>';
      return;
    }
    list.innerHTML = '';
    items.forEach(function (it) {
      const el = document.createElement('div');
      el.className = 'inc-item';
      el.innerHTML = `
        <div class="inc-it-top">
          <span class="inc-it-title">${esc(it.title)}</span>
          ${it.severity ? '<span class="inc-sev ' + esc(it.severity) + '">' + esc(sevText(it.severity)) + '</span>' : ''}
        </div>
        <div class="tiny muted inc-it-time">${esc(spanText(it))}</div>
        <p class="inc-it-sum">${esc(it.summary)}</p>
        <div class="tiny muted inc-it-foot">
          <span>${it.culprit ? '始作俑者：' + esc(it.culprit) : '始作俑者：未记录'}</span>
          <span>讨论 ${Number(it.comments || 0)}</span>
        </div>`;
      el.addEventListener('click', function () { navigate('#/history/' + it.id); });
      list.appendChild(el);
    });
  } catch (e) {
    list.innerHTML = '<div class="empty"><p>' + esc(e.message) + '</p></div>';
  }
}

/* ---------------- 详情 ---------------- */
async function renderIncident(container, ctx) {
  const id = routeSub(ctx);
  if (!id) { return renderHistory(container, { sub: '', params: {} }); }
  let d = null;
  try {
    d = await api('incident', 'get', { id: id }, { silent: true });
  } catch (e) {
    container.innerHTML = '<div class="empty"><p>' + esc(e.message) + '</p></div>';
    return;
  }

  container.innerHTML = `
    <div class="inc-hero">
      <p class="inc-tag">档案 · ${esc(sevText(d.severity) || '记录')}</p>
      <h2>${esc(d.title)}</h2>
      <div class="inc-meta">
        <span class="mono">${esc(d.started || '—')} — ${esc(d.ended || '至今')}</span>
      </div>
      <div class="inc-culprit">始作俑者：${esc(d.culprit || '未确认')}</div>
      ${d.summary ? '<p class="inc-lead">' + esc(d.summary) + '</p>' : ''}
    </div>
    <div class="inc-doc" id="incDoc"></div>
    <div class="card" style="margin-top:18px">
      <h3 style="margin-top:0">讨论 <span class="tiny muted" id="cmtTotal">0</span></h3>
      <div id="incCmt"><div id="cmtForm"></div><div id="cmtList" style="margin-top:12px"></div></div>
    </div>`;

  const doc = container.querySelector('#incDoc');
  doc.innerHTML = sectionize(mdToHtml(d.doc || ''));
  bindFold(doc);

  await renderComments(container.querySelector('#incCmt'), d.id, 'incident');
}

/* ========== pages/today.js ========== */
/**
 * 「关于今天」：当天命中的节日的介绍
 * ------------------------------------------------------------
 * 内容来自站内 Markdown（assets/docs/festivals/<语言>/<节日>.md），
 * 中 / 英 / 日 三份各有完整正文（简介、由来、习俗、故事）；
 * 某语言缺文件时回退英文，再缺则提示，不阻断页面。
 * 同一天可能命中两个节日 —— 按目录顺序逐块渲染。
 */





/** 语言目录：中文用 zh，其余按界面语言；缺失回退 en */
const DOC_DIR = { zh: 'zh', en: 'en', ja: 'ja' };

function docDirs() {
  const first = DOC_DIR[I18N.lang] || 'en';
  return first === 'en' ? ['en'] : [first, 'en'];
}

async function fetchDoc(key) {
  const dirs = docDirs();
  for (let i = 0; i < dirs.length; i++) {
    const url = ASSET_BASE + '/docs/festivals/' + dirs[i] + '/' + encodeURIComponent(key) + '.md';
    try {
      const r = await fetch(url, { cache: 'no-cache' });
      if (r.ok) { return { text: await r.text(), dir: dirs[i] }; }
    } catch (e) { /* 换下一个语言再试 */ }
  }
  return null;
}

async function renderToday(container) {
  container.innerHTML = '<div class="skeleton" style="height:80px"></div><div class="skeleton"></div>';
  const fest = (typeof window !== 'undefined' && window.__FESTIVAL) ? window.__FESTIVAL : {};
  const list = Array.isArray(fest.today) ? fest.today : [];

  if (!list.length) {
    container.innerHTML = `<div class="card">
      <div class="card-title">${esc(t('今天没有节日主题'))}</div>
      <p class="tiny muted">${esc(t('站点在节日当天会自动换上对应主题，这里会显示那个节日的介绍、由来、习俗与故事。'))}</p>
    </div>`;
    return;
  }

  const dateText = String(fest.date || '');
  let html = `<div class="card">
    <div class="card-title">${esc(t('关于今天'))}</div>
    <p class="tiny muted">${esc(dateText)} · ${esc(list.map(function (x) { return festName(x); }).join(' · '))}</p>
  </div>`;

  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    const got = await fetchDoc(it.key);
    const head = `<div class="card doc">
      <div class="doc-head"><div class="doc-title">${esc(festName(it))}</div>
        <div class="doc-lang"><span>${got ? (got.dir === 'zh' ? '中文' : (got.dir === 'ja' ? '日本語' : 'English')) : ''}</span></div>
      </div>`;
    if (!got) {
      html += head + `<p class="tiny muted">${esc(t('这个节日的介绍还没准备好。'))}</p></div>`;
      continue;
    }
    html += head + `<div class="doc-body">${mdToHtml(got.text)}</div></div>`;
  }

  container.innerHTML = html;
}

/* ========== pages/theme.js ========== */
/**
 * 主题目录（独立页面 #/theme）
 * ------------------------------------------------------------
 * 上：提交自己的主题（每账号默认 1 个额度，管理员可提到 3；被拒不计）
 * 下：已通过的主题列表（推荐位置顶高亮）+ 数量 + 搜索
 *     每张卡片两个动作：存为我的（云端，攒成自己的主题）/ 应用（只在本机生效）
 * 审核、推荐与额度在控制面板里做，与本页无关。
 */




const PAGE = 20;
const MAX_BYTES = 1048576;
/* 设计规范：直接指向仓库里的规范文件 */
const SPEC_URL = 'https://github.com/silverbullet-liang/kimi-game-rank/blob/main/themes/SPEC.md';
const tq = { q: '', page: 1, pages: 0, items: [], total: 0, loading: false };

function statusTag(s) {
  const map = { pending: ['wait', t('待审核')], approved: ['ok', t('已通过')], rejected: ['bad', t('未通过')] };
  const x = map[s] || ['wait', s];
  return '<span class="th-tag ' + x[0] + '">' + esc(x[1]) + '</span>';
}

function kb(n) {
  const b = Number(n) || 0;
  return b >= 1024 ? (b / 1024).toFixed(1) + ' KB' : b + ' B';
}

async function renderTheme(container) {
  const logged = state.role !== 'guest';
  tq.q = ''; tq.page = 1; tq.pages = 0; tq.items = []; tq.total = 0;

  container.innerHTML = `
    <div class="th-head">
      <div>
        <div class="th-title">${t('主题目录')}<span class="th-live">${t('征集进行中')}</span></div>
        <div class="tiny muted">${t('把你做好的主题交上来，审核通过后出现在下面，所有人都能一键应用。')}</div>
      </div>
      <div class="th-head-right">
        <a class="th-spec" href="${SITE_BASE}/themes.html">${IC('doc.changelog', 'ico-sm')}<span>${t('活动页')}</span></a>
        <a class="th-spec" href="${SPEC_URL}" target="_blank" rel="noopener">${IC('doc.features', 'ico-sm')}<span>${t('设计规范')}</span></a>
        <div class="th-total"><b id="thTotal">·</b><span>${t('个主题')}</span></div>
      </div>
    </div>

    ${logged ? `
    <div class="card" id="thSubCard">
      <div class="card-title">${IC('theme.palette')}${t('提交主题')}</div>
      <div class="th-quota" id="thQuota">${t('读取投稿额度…')}</div>
      <div class="th-hon" id="thHon"></div>
      <div class="th-mine" id="thMine"></div>
      <div class="th-actions">
        <button class="btn btn-sm" id="thPick">${IC('field.upload', 'ico-sm')}<span>${t('选择 JSON 文件')}</span></button>
        <button class="btn-ghost btn-sm" id="thPasteToggle">${IC('action.edit', 'ico-sm')}<span>${t('粘贴 JSON')}</span></button>
        <input type="file" id="thFile" accept=".json,application/json" hidden>
      </div>
      <div id="thPasteWrap" hidden>
        <textarea class="input" id="thText" rows="7" placeholder='{"schema": "theme/1", "id": "my-theme", "name": "我的主题", "colour": "#7C3AED"}'></textarea>
        <button class="btn btn-sm" id="thSend" style="margin-top:8px">${IC('action.send', 'ico-sm')}<span>${t('提交审核')}</span></button>
      </div>
      <div class="tiny muted" style="margin-top:8px">${t('文件最大 1 MB，需符合主题 JSON 规范；同名的 id 只能出现一次。')}</div>
    </div>

    ${state.role === 'admin' ? `
    <div class="card" id="tfCard">
      <div class="card-title">${IC('theme.palette')}${t('临时节日主题')}</div>
      <div class="tiny muted">${t('管理员专用：上传主题 JSON 并指定一天。当天全站自动启用，次日自动撤下，不占投稿额度、无需审核。')}</div>
      <div class="tf-form">
        <input class="input" id="tfName" type="text" placeholder="${t('主题名称')}" maxlength="32" autocomplete="off">
        <input class="input" id="tfDate" type="text" placeholder="YYYY-MM-DD" autocomplete="off">
        <div class="th-actions">
          <button class="btn btn-sm" id="tfPick">${IC('field.upload', 'ico-sm')}<span>${t('选择 JSON 文件')}</span></button>
          <button class="btn-ghost btn-sm" id="tfPasteToggle">${IC('action.edit', 'ico-sm')}<span>${t('粘贴 JSON')}</span></button>
        </div>
        <input type="file" id="tfFile" accept=".json,application/json" hidden>
      </div>
      <div id="tfPasteWrap" hidden><textarea class="input" id="tfText" rows="6" placeholder='{"schema": "theme/1", "id": "my-fest", "name": "我的节日"}'></textarea></div>
      <button class="btn btn-sm" id="tfSend" style="margin-top:8px">${IC('action.send', 'ico-sm')}<span>${t('添加临时主题')}</span></button>
      <div id="tfList" class="th-mine"></div>
    </div>` : ''}
    ` : `
    <div class="card">
      <p class="muted tiny">${t('登录后可以提交自己的主题。游客也能浏览目录并直接应用别人的主题。')}</p>
      <button class="btn btn-sm" id="thLogin">${IC('user.login', 'ico-sm')}<span>${t('去登录')}</span></button>
    </div>`}

    <div class="card">
      <div class="th-search">
        ${IC('field.search', 'ico-sm')}
        <input class="input" id="thQ" type="search" placeholder="${t('搜索主题名、作者或 id')}" autocomplete="off">
      </div>
      <div id="thList" class="th-list"><div class="skeleton" style="height:64px"></div><div class="skeleton" style="height:64px;margin-top:8px"></div></div>
      <button class="btn-ghost btn-sm" id="thMore" style="width:100%;margin-top:10px" hidden>${IC('action.expand', 'ico-sm')}<span>${t('加载更多')}</span></button>
    </div>`;

  const listBox = container.querySelector('#thList');
  const moreBtn = container.querySelector('#thMore');
  const totalEl = container.querySelector('#thTotal');

  if (!logged) {
    const lb = container.querySelector('#thLogin');
    if (lb) { lb.addEventListener('click', () => navigate('#/login')); }
  }

  /* ---------- 列表 ---------- */

  function card(row) {
    const feat = Number(row.featured) === 1;
    return `<div class="th-card${feat ? ' is-feat' : ''}" data-id="${row.id}">
      <span class="th-dot" style="background:${esc(row.accent || '#8A8F9C')}"></span>
      <span class="th-body">
        <b>${feat ? '<span class="th-feat">' + esc(t('推荐')) + '</span>' : ''}${esc(row.name || row.theme_id)}</b>
        <span class="tiny muted">${esc(row.author)}${userHonours(row.author)} · ${esc(row.created)} · ${kb(row.bytes)} · ${esc(row.theme_id)}</span>
      </span>
      <span class="th-ops">
        <button class="btn btn-sm" data-act="save">${IC('action.download', 'ico-sm')}<span>${t('存为我的')}</span></button>
        <button class="btn-ghost btn-sm" data-act="apply">${IC('field.image', 'ico-sm')}<span>${t('应用')}</span></button>
      </span>
    </div>`;
  }

  function paint() {
    if (!tq.items.length) {
      listBox.innerHTML = '<div class="empty">' + IC('state.empty') + '<p>'
        + esc(tq.q ? t('没有匹配的主题') : t('目录还是空的，来提交第一个主题')) + '</p></div>';
      moreBtn.hidden = true;
      return;
    }
    listBox.innerHTML = tq.items.map(card).join('');
    moreBtn.hidden = tq.page >= tq.pages;
  }

  async function load(reset) {
    if (tq.loading) { return; }
    tq.loading = true;
    if (reset) { tq.page = 1; }
    try {
      const r = await api('theme', 'list', { q: tq.q, page: tq.page, size: PAGE });
      tq.total = Number(r.total || 0);
      tq.pages = Number(r.pages || 0);
      const items = r.items || [];
      tq.items = reset ? items : tq.items.concat(items);
      totalEl.textContent = tq.total;
      paint();
    } catch (e) {
      listBox.innerHTML = '<div class="empty">' + IC('state.error') + '<p>' + esc(e.message) + '</p></div>';
    } finally {
      tq.loading = false;
    }
  }

  listBox.addEventListener('click', async (e) => {
    const btn = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!btn) { return; }
    const row = btn.closest('.th-card');
    const id = Number(row && row.dataset.id);
    if (!id) { return; }
    const act = btn.dataset.act;
    btnLoading(btn, true);
    try {
      const one = await api('theme', 'one', { id: id });
      const TJ = window.ThemeJSON;
      if (!TJ) { toast(t('主题功能未就绪，请刷新页面'), 'err'); return; }
      const r = TJ.applySave ? TJ.applySave(one.json) : TJ.applyRaw(one.json);
      if (!r.ok) { toast(t('主题未通过校验') + '：' + ((r.errors && r.errors[0]) || ''), 'err'); return; }
      if (act === 'save') {
        if (state.role === 'guest') {
          toast(t('已应用到本机；登录后才会存入「我的主题」'), 'warn');
        } else {
          try {
            await api('theme', 'save', { json: one.json });
            toast(t('已存为我的主题，可在「我的 → 外观设置」里切换'));
          } catch (err2) {
            toast(t('已应用到本机，但云端保存失败') + '：' + ((err2 && err2.message) || ''), 'err');
          }
        }
      } else {
        toast(t('已应用该主题'));
      }
      if (r.warns && r.warns.length) { toast(t('提示') + '：' + r.warns[0], 'warn'); }
    } catch (err) {
      toast((err && err.message) || t('操作失败'), 'err');
    } finally {
      btnLoading(btn, false);
    }
  });

  moreBtn.addEventListener('click', () => { tq.page += 1; load(false); });

  const qEl = container.querySelector('#thQ');
  let qt = 0;
  qEl.addEventListener('input', () => {
    clearTimeout(qt);
    qt = setTimeout(() => { tq.q = qEl.value.trim(); load(true); }, 320);
  });

  load(true);

  if (!logged) { return; }

  /* ---------- 管理员：临时节日主题 ---------- */

  if (state.role === 'admin') {
    const tfName = container.querySelector('#tfName');
    const tfDate = container.querySelector('#tfDate');
    const tfText = container.querySelector('#tfText');
    const tfWrap = container.querySelector('#tfPasteWrap');
    const tfListBox = container.querySelector('#tfList');
    const tfSend = container.querySelector('#tfSend');
    if (tfDate) { tfDate.value = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10); }

    function tfRow(it) {
      return '<div class="th-mrow">'
        + '<span class="th-body"><b>' + esc(it.name) + (it.today ? ' <span class="th-tag ok">' + esc(t('今天生效')) + '</span>' : '') + '</b>'
        + '<span class="tiny muted">' + esc(it.date) + ' · ' + esc(it.key) + '</span></span>'
        + '<button class="link th-del" data-tfdel="' + it.id + '">' + IC('action.delete', 'ico-xs') + '<span>' + t('删除') + '</span></button>'
        + '</div>';
    }

    async function loadTemp() {
      try {
        const r = await api('admin', 'temp_list');
        const items = r.items || [];
        tfListBox.innerHTML = items.length ? items.map(tfRow).join('')
          : '<div class="tiny muted th-none">' + t('还没有临时节日主题。') + '</div>';
      } catch (e) {
        tfListBox.innerHTML = '<div class="tiny muted th-none">' + esc(e.message || t('读取失败')) + '</div>';
      }
    }

    const tfPick = container.querySelector('#tfPick');
    if (tfPick) {
      tfPick.addEventListener('click', () => container.querySelector('#tfFile').click());
      container.querySelector('#tfFile').addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) { return; }
        if (f.size > 1048576) { toast(t('文件超过 1 MB'), 'err'); return; }
        const rd = new FileReader();
        rd.onload = () => {
          tfText.value = String(rd.result || '');
          tfWrap.hidden = false;
          if (!tfName.value) {
            try { const j = JSON.parse(tfText.value); const n = j && j.name; tfName.value = typeof n === 'string' ? n : ((n && n.zh) || ''); } catch (err) {}
          }
        };
        rd.readAsText(f);
      });
    }
    const tfToggle = container.querySelector('#tfPasteToggle');
    if (tfToggle) { tfToggle.addEventListener('click', () => { tfWrap.hidden = !tfWrap.hidden; }); }

    tfSend.addEventListener('click', async () => {
      const name = tfName.value.trim();
      const date = tfDate.value.trim();
      const raw = tfText.value.trim();
      if (!name || !date || !raw) { toast(t('名称、日期和主题内容都要填写'), 'err'); return; }
      btnLoading(tfSend, true);
      try {
        const r = await api('admin', 'temp_add', { name: name, date: date, json: raw });
        toast(t('已添加，') + r.date + t(' 当天自动生效'));
        tfText.value = ''; tfWrap.hidden = true;
        loadTemp();
      } catch (e) { toast(e.message || t('添加失败'), 'err'); }
      finally { btnLoading(tfSend, false); }
    });

    tfListBox.addEventListener('click', async (e) => {
      const b = e.target.closest ? e.target.closest('[data-tfdel]') : null;
      if (!b) { return; }
      const yes = await dialog(t('删除临时主题'), t('删除后当天不再自动启用。确认删除？'), t('删除'), { danger: 1 });
      if (!yes) { return; }
      try { await api('admin', 'temp_del', { id: Number(b.dataset.tfdel) }); toast(t('已删除')); loadTemp(); }
      catch (err) { toast(err.message || t('删除失败'), 'err'); }
    });

    loadTemp();
  }

  /* ---------- 我的投稿与额度 ---------- */

  const quotaEl = container.querySelector('#thQuota');
  const mineEl = container.querySelector('#thMine');
  const subCard = container.querySelector('#thSubCard');

  function quotaLine(quota, used) {
    const q = (quota === null || quota === undefined) ? 1 : Number(quota);
    const u = Number(used || 0);
    const inf = q >= 999999;
    const left = inf ? 0 : Math.max(0, q - u);
    let tail;
    if (inf) { tail = t('不限提交份数'); }
    else if (q <= 0) { tail = t('当前账号暂不能投稿主题'); }
    else if (left > 0) { tail = t('还可以提交 ') + left + t(' 个'); }
    else { tail = t('额度已用完，撤回一份后可再提交'); }
    return '<div class="th-qbar">'
      + '<span>' + t('投稿额度') + ' <b>' + u + ' / ' + (inf ? '∞' : q) + '</b></span>'
      + '<span class="tiny muted">' + tail + '</span>'
      + '</div>';
  }

  function mineRow(it) {
    return `<div class="th-mrow">
      <span class="th-dot" style="background:${esc(it.accent || '#8A8F9C')}"></span>
      <span class="th-body">
        <b>${esc(it.name || it.theme_id)}</b>
        <span class="tiny muted">${esc(it.created)} · ${kb(it.bytes)} · ${esc(it.theme_id)}</span>
        ${it.status === 'rejected' && it.reason ? '<span class="tiny th-reason">' + esc(t('原因：')) + esc(it.reason) + '</span>' : ''}
      </span>
      ${statusTag(it.status)}
      <button class="link th-del" data-withdraw="${it.id}">${IC('action.delete', 'ico-xs')}<span>${t('撤回')}</span></button>
    </div>`;
  }

  async function loadMine() {
    try {
      const r = await api('theme', 'mine');
      quotaEl.innerHTML = quotaLine(r.quota, r.used);
      const honEl = container.querySelector('#thHon');
      if (honEl) {
        const ks = r.kinds || [];
        honEl.innerHTML = ks.length
          ? ks.map(function (k) { return honourBadge(k); }).join('')
          : '<span class="tiny muted">' + t('还没有徽章：第一套主题通过审核后就会出现在名字旁边') + '</span>';
      }
      const items = r.items || [];
      mineEl.innerHTML = items.length
        ? items.map(mineRow).join('')
        : '<div class="tiny muted th-none">' + t('还没有提交过主题。') + '</div>';
      subCard.classList.toggle('th-full', Number(r.remaining || 0) <= 0);
    } catch (e) {
      quotaEl.textContent = t('额度读取失败') + '：' + (e.message || '');
    }
  }

  mineEl.addEventListener('click', async (e) => {
    const b = e.target.closest ? e.target.closest('[data-withdraw]') : null;
    if (!b) { return; }
    const id = Number(b.dataset.withdraw || 0);
    if (!id) { return; }
    const yes = await dialog(t('撤回主题'), t('撤回后这份主题会从目录里删除，投稿额度随之释放。确认撤回？'), t('撤回'), { danger: 1 });
    if (!yes) { return; }
    try {
      await api('theme', 'withdraw', { id: id });
      toast(t('已撤回'));
      await loadMine();
      await load(true);
    } catch (err) {
      toast((err && err.message) || t('操作失败'), 'err');
    }
  });

  loadMine();

  /* ---------- 提交 ---------- */

  const fileEl = container.querySelector('#thFile');
  const pasteWrap = container.querySelector('#thPasteWrap');
  const textEl = container.querySelector('#thText');
  const sendBtn = container.querySelector('#thSend');

  container.querySelector('#thPick').addEventListener('click', () => fileEl.click());
  container.querySelector('#thPasteToggle').addEventListener('click', () => {
    pasteWrap.hidden = !pasteWrap.hidden;
  });

  async function doSubmit(text) {
    if (!text) { toast(t('主题内容为空'), 'err'); return; }
    if (text.length > MAX_BYTES) { toast(t('主题文件超过 1 MB'), 'err'); return; }
    sendBtn && btnLoading(sendBtn, true);
    try {
      const r = await api('theme', 'submit', { json: text }, { timeout: 30000 });
      toast(t('已提交，等待审核'));
      textEl.value = '';
      pasteWrap.hidden = true;
      await loadMine();
      if (r && r.remaining !== undefined) { toast(t('剩余额度') + '：' + r.remaining); }
    } catch (e) {
      toast((e && e.message) || t('提交失败'), 'err');
    } finally {
      sendBtn && btnLoading(sendBtn, false);
    }
  }

  if (sendBtn) { sendBtn.addEventListener('click', () => doSubmit(textEl.value.trim())); }

  fileEl.addEventListener('change', () => {
    const f = fileEl.files && fileEl.files[0];
    if (!f) { return; }
    if (f.size > MAX_BYTES) { toast(t('主题文件超过 1 MB'), 'err'); fileEl.value = ''; return; }
    const reader = new FileReader();
    reader.onload = () => { doSubmit(String(reader.result || '')); };
    reader.onerror = () => toast(t('读取文件失败'), 'err');
    reader.readAsText(f);
    fileEl.value = '';
  });
}

/* ========== pages/thanks.js ========== */
/**
 * 鸣谢榜：把反馈清单换算成排名。
 *
 * 分数由服务端算（app/thanks.php），前端只负责画：
 *   前三名颁奖台（银左、金中、铜右，台阶高度不同），第四名起分数条列表。
 * 点任意一行展开该人报的条目。
 */


const MEDAL = {
  gold: '<path d="M12 3.2l2.5 5.1 5.6.8-4.05 3.95.96 5.58L12 15.9l-5.01 2.63.96-5.58L3.9 9.1l5.6-.8L12 3.2z" '
      + 'fill="url(#mg)" stroke="#a3760a" stroke-width="1.1" stroke-linejoin="round"/>',
  silver: '<path d="M12 3.2l2.5 5.1 5.6.8-4.05 3.95.96 5.58L12 15.9l-5.01 2.63.96-5.58L3.9 9.1l5.6-.8L12 3.2z" '
      + 'fill="url(#ms)" stroke="#6f7a88" stroke-width="1.1" stroke-linejoin="round"/>',
  bronze: '<path d="M12 3.2l2.5 5.1 5.6.8-4.05 3.95.96 5.58L12 15.9l-5.01 2.63.96-5.58L3.9 9.1l5.6-.8L12 3.2z" '
      + 'fill="url(#mb)" stroke="#8a4f24" stroke-width="1.1" stroke-linejoin="round"/>'
};

function medalSvg(kind) {
  return `<svg viewBox="0 0 24 24" class="medal medal-${kind}" aria-hidden="true">
    <defs>
      <radialGradient id="mg" cx="0.34" cy="0.26" r="0.85">
        <stop offset="0" stop-color="#fff8d8"/><stop offset="0.45" stop-color="#e8b800"/>
        <stop offset="1" stop-color="#a3760a"/></radialGradient>
      <radialGradient id="ms" cx="0.34" cy="0.26" r="0.85">
        <stop offset="0" stop-color="#ffffff"/><stop offset="0.45" stop-color="#b9c3ce"/>
        <stop offset="1" stop-color="#6f7a88"/></radialGradient>
      <radialGradient id="mb" cx="0.34" cy="0.26" r="0.85">
        <stop offset="0" stop-color="#ffd9b5"/><stop offset="0.45" stop-color="#c47a3f"/>
        <stop offset="1" stop-color="#8a4f24"/></radialGradient>
    </defs>${MEDAL[kind]}</svg>`;
}

async function renderThanks(container) {
  container.innerHTML = `
    <div class="card thanks-head">
      <div class="card-title">${t('鸣谢榜')}</div>
      <p class="muted thanks-lede">${t('这一榜只记一件事：谁先把这个站点的问题说出来。分数按条目数量与严重程度算，最高的那位固定 100 分，其余按比例折算。')}</p>
      <p class="tiny muted" id="thanksMeta">${t('数据加载中…')}</p>
    </div>
    <div id="thanksPodium"></div>
    <div id="thanksList"></div>
    <div class="card thanks-rule" id="thanksRule"></div>`;

  const podium = container.querySelector('#thanksPodium');
  const list = container.querySelector('#thanksList');
  const rule = container.querySelector('#thanksRule');
  const meta = container.querySelector('#thanksMeta');

  let d;
  try {
    d = await api('thanks', 'list');
  } catch (e) {
    meta.textContent = t('加载失败：') + e.message;
    return;
  }

  const people = (d.people || []).slice();
  /* 数字不进词条：中英日语序都是「数字 + 名词」 */
  meta.textContent = people.length + ' ' + t('位反馈者') + ' · ' + (d.total || 0) + ' ' + t('条反馈');
  rule.innerHTML = `
    <div class="card-title" style="font-size:15px">${t('分数怎么来的')}</div>
    <div class="thanks-weights">
      <span><b>P1</b> 5 ${t('分')}</span><span><b>P2</b> 3 ${t('分')}</span>
      <span><b>P3</b> 1.5 ${t('分')}</span><span><b>P4</b> 0.5 ${t('分')}</span>
      <span>${t('质询与待定')} 1 ${t('分')}</span>
    </div>
    <p class="tiny muted" style="margin:8px 0 0">${t('每人把条目权重相加；最高的那位固定 100 分，其余 = 自己的权重 ÷ 最高权重 × 100，保留一位小数。站长本人自提的条目不进榜。')}</p>`;

  const top = people.slice(0, 3);
  const rest = people.slice(3);

  if (top.length) {
    /* 颁奖台：第 2 名在左、第 1 名居中、第 3 名在右；人少于三人时按实际位置排 */
    const order = [top[1], top[0], top[2]].filter(Boolean);
    const kind = p => (p.rank === 1 ? 'gold' : (p.rank === 2 ? 'silver' : 'bronze'));
    podium.innerHTML = `<div class="podium">${order.map(p => `
      <div class="pod pod-${p.rank}">
        <div class="pod-medal">${medalSvg(kind(p))}</div>
        <div class="pod-name">${esc(p.name)}</div>
        <div class="pod-score">${p.score}<span class="pod-unit">${t('分')}</span></div>
        <div class="pod-base"><span class="pod-rank">${p.rank}</span>
          <span class="pod-count">${p.count} ${t('条')}</span></div>
      </div>`).join('')}</div>`;
  }

  function rowHtml(p) {
    const w = Math.max(2, Math.min(100, Number(p.score) || 0));
    return `<div class="thanks-item" data-key="${esc(p.key)}">
      <div class="thanks-line">
        <span class="tr-rank">${p.rank}</span>
        <span class="tr-name">${esc(p.name)}</span>
        <span class="tr-bar"><i style="width:${w}%"></i></span>
        <span class="tr-score">${p.score}</span>
        <span class="tr-count">${p.count} ${t('条')}</span>
        <span class="tr-caret" aria-hidden="true">›</span>
      </div>
      <div class="thanks-detail" hidden></div>
    </div>`;
  }

  list.innerHTML = `<div class="card thanks-list">${rest.map(rowHtml).join('') || ''}</div>`;

  /* 前三名也能点开看明细：把颁奖台三项并入同一个委托处理 */
  const byKey = {};
  people.forEach(p => { byKey[p.key] = p; });

  /* 监听绑在本次新建的节点上：container 是长期存在的，绑它会每次进页面累加一次 */
  function onPick(e) {
    const item = e.target.closest('.thanks-item');
    if (item) {
      const p = byKey[item.dataset.key];
      const box = item.querySelector('.thanks-detail');
      if (!p || !box) { return; }
      if (!box.hidden) { box.hidden = true; item.classList.remove('open'); return; }
      box.innerHTML = (p.items || []).map(it =>
        `<div class="thanks-sub"><span class="sub-id">${esc(it.id)}</span>
          <span class="sub-title">${esc(it.title)}</span>
          <span class="sub-sev">${esc(it.sev)}</span></div>`).join('');
      box.hidden = false;
      item.classList.add('open');
      return;
    }
    const pod = e.target.closest('.pod');
    if (pod) {
      /* 已展开过：只切换显隐，不再重建（否则会一直叠新的块） */
      const exist = pod.querySelector('.pod-detail');
      if (exist) { exist.hidden = !exist.hidden; return; }
      const nameEl = pod.querySelector('.pod-name');
      const p = people.find(x => x.name === (nameEl ? nameEl.textContent : ''));
      if (!p) { return; }
      const box = document.createElement('div');
      box.className = 'pod-detail';
      box.innerHTML = (p.items || []).map(it =>
        `<div class="thanks-sub"><span class="sub-id">${esc(it.id)}</span>
          <span class="sub-title">${esc(it.title)}</span>
          <span class="sub-sev">${esc(it.sev)}</span></div>`).join('');
      pod.appendChild(box);
    }
  }
  list.addEventListener('click', onPick);
  podium.addEventListener('click', onPick);
}

/* ========== app.js ========== */
/**
 * 应用入口：启动引导、路由、底栏、抽屉、搜索、通知轮询
 */


























const view = document.getElementById('view');

/* 开源仓库：目录里的「渗透测试」直接跳这里 */
const REPO_URL = 'https://github.com/silverbullet-liang/kimi-game-rank';

/* 当前页的缓存键：滚动位置实时写回缓存（单一监听，避免重复注册） */
let scrollKey = null;
view.addEventListener('scroll', function () {
  if (!scrollKey) { return; }
  const rec = cacheGet(scrollKey);
  if (rec) { rec.scrollTop = view.scrollTop; }
}, { passive: true });

/* ============================================================
 * 路由
 * ============================================================ */
/** 主 Tab 页面（不需要返回按钮） */
const MAIN_TABS = { rank: 1, chat: 1, mine: 1 };

const routes = {
  rank: renderRank,
  detail: renderDetail,
  chat: renderLobby,
  mine: renderMine,
  login: renderLogin,
  panel: renderPanel,
  monitor: renderMonitor,
  doc: renderDoc,
  feedback: renderFeedback,
  submit: renderSubmit,
  claim: renderClaim,
  about: renderAbout,
  violation: renderViolation,
  discipline: renderDiscipline,
  history: renderHistory,
  incident: renderIncident,
  today: renderToday,
  thanks: renderThanks,
  theme: renderTheme,
};

let currentPage = '';

/* ---------- URL ↔ 路由 ----------
 * 对外一律是普通路径：/rank 、/detail/12 、/doc/入榜规则 、/chat?q=关键词。
 * 部署在子目录时由服务端下发 window.__BASE 作前缀，前端不必猜。
 * 旧地址（?p=detail&arg=12、#/detail/12）仍可打开：服务端 301，前端另有兜底。
 * 敏感参数（控制面板密钥等）一律不写入 URL，只走请求体。 */
const URL_BASE = SITE_BASE;

/* 路由段映射由服务端下发（来源 app/seo.php 的 seo_route_segments / seo_doc_slugs）：
   内部标识 rank/detail/doc… 与对外地址段 rankings/works/docs… 一一对应，前端不再硬编码路径名。 */
const RM = (typeof window !== 'undefined' && window.__ROUTES) ? window.__ROUTES : {};
const SEG_OF   = RM.seg || {};
const NAME_OF  = RM.name || {};
const DOC_SLUG = RM.docSlug || {};
const DOC_NAME = RM.docName || {};

/** 路由（#/name/arg?q）→ 地址（/name/arg?q） */
function routeToUrl(hash) {
  const raw = String(hash || '').replace(/^#\/?/, '');
  const [path, query] = raw.split('?');
  const seg = String(path || '').split('/').filter(Boolean);
  const sp = new URLSearchParams(query || '');
  sp.delete('p');
  sp.delete('arg');
  const name = seg[0] || 'rank';
  let arg = seg.slice(1).join('/');
  /* 文档地址用英文短名：/docs/admission 而不是 /docs/入榜规则 */
  if (name === 'doc' && arg) { arg = DOC_SLUG[arg] || arg; }
  let url = URL_BASE + '/' + encodeURIComponent(SEG_OF[name] || name);
  if (arg) { url += '/' + arg.split('/').map(encodeURIComponent).join('/'); }
  const q = sp.toString();
  return q ? url + '?' + q : url;
}

/* 敏感界面：不接受通过地址参数直达，必须由站内入口进入（控制面板另有二次验证） */
const SENSITIVE_PAGES = ['panel'];

function readRoute() {
  if (location.hash && location.hash.length > 1) { return location.hash; }   // 旧式 #/ 链接优先
  const KNOWN = ['rank', 'detail', 'chat', 'mine', 'login', 'submit', 'doc', 'panel', 'monitor', 'feedback', 'about', 'violation', 'discipline', 'history', 'incident', 'today', 'theme', 'thanks', 'claim'];

  /* 主路径：/rank 、/detail/12 、/doc/入榜规则 */
  let path = location.pathname;
  if (URL_BASE && path.indexOf(URL_BASE) === 0) { path = path.slice(URL_BASE.length); }
  const seg = path.split('/').filter(Boolean).map(s => {
    try { return decodeURIComponent(s); } catch (e) { return s; }
  });
  const seg0 = seg[0] || '';
  let name = NAME_OF[seg0] || (KNOWN.indexOf(seg0) >= 0 ? seg0 : '');   // 段 → 内部名（旧段同名亦可）
  let arg = seg.slice(1).join('/');
  if (name === 'doc' && arg) { arg = DOC_NAME[arg] || arg; }

  /* 兜底：查询式旧地址（服务端已 301，这里只处理脚本内手拼的情况） */
  const qs = new URLSearchParams(location.search);
  if (KNOWN.indexOf(name) < 0) {
    let p = qs.get('p') || '';
    if (!p) {
      for (let i = 0; i < KNOWN.length; i++) {
        const k = KNOWN[i];
        if (qs.has(k)) { p = k; const v = qs.get(k) || ''; if (v) { arg = v; } qs.delete(k); break; }
      }
    }
    if (!p) { return ''; }
    const sp = p.split('/');
    name = sp[0];
    if (!arg && sp.length > 1) { arg = sp[1]; }
  }
  qs.delete('p');
  qs.delete('arg');
  return '#/' + name + (arg ? '/' + arg : '') + (qs.toString() ? '?' + qs.toString() : '');
}

function parseHash() {
  const raw = readRoute().replace(/^#\/?/, '');
  const [path, query] = raw.split('?');
  const seg = path.split('/').filter(Boolean);
  const params = {};
  (query || '').split('&').filter(Boolean).forEach(kv => {
    const [k, v] = kv.split('=');
    params[decodeURIComponent(k)] = decodeURIComponent(v || '');
  });
  return { name: seg[0] || 'mine', sub: seg[1] || '', params };
}

async function navigate(hash) {
  const url = routeToUrl(hash);
  if (location.pathname + location.search === url) { await route('replace'); return; }
  history.pushState({ route: String(hash) }, '', url);
  await route('push');
}

/* 路由序号：用于取消被新导航取代的旧渲染（并发安全） */
let routeSeq = 0;

/* ---------- 页面级定时器：换页/切换视图时统一清理，避免泄漏与并发叠加 ---------- */
window.__pageTimers = [];
function clearPageTimers() {
  (window.__pageTimers || []).forEach(t => { try { clearInterval(t); clearTimeout(t); } catch (e) {} });
  window.__pageTimers = [];
  window.__chatPollEnabled = false;
}
window.__addPageTimer = function (t) { (window.__pageTimers = window.__pageTimers || []).push(t); return t; };

/* 取「上一页」缓存节点用于返回预览；指定 key 时优先跳过它本身 */
function prevPageForKey(key) {
  if (key) { const p = cachePrev(key); if (p) { return p; } }
  return cachePrev('\u0000');
}

/* 页面缓存键：路由名 + 子路径 + 参数 */
function routeKeyOf(name, sub, params) {
  let q = '';
  try { q = new URLSearchParams(params || {}).toString(); } catch (e) {}
  return name + '|' + (sub || '') + '|' + q;
}

/* 替换 #view 的内容：内核对 replaceChildren 的支持不一 —— 旧内核缺失时调用会抛
   「replaceChildren is not a function」，整页切换随之失败（监控里已收到此类上报）。
   能用则用，不能用退回「逐个移除 + 追加」的等效写法。 */
function setViewNode(el, node) {
  if (typeof el.replaceChildren === 'function') { el.replaceChildren(node); return; }
  while (el.firstChild) { el.removeChild(el.firstChild); }
  el.appendChild(node);
}

async function route(navType) {
  clearPageTimers();                            // 离开上一页时清理其轮询定时器
  let { name, sub, params } = parseHash();
  /* 被通报封禁不再改地址，改由「全屏封禁说明」盖住整站（见 syncBanLock）；
     后端同样拒绝所有 API，所以改地址、换设备都绕不过去。管理员不会命中，服务端已排除。 */
  const fn = routes[name] || routes.rank;
  const key = routeKeyOf(name, sub, params);
  currentPage = name;
  setActiveTab(name);
  updateBackBtn(name);
  closeDrawer();
  renderDrawer();               // 身份可能已变（登录 / 退出）：抽屉即时更新，无需整页刷新
  state.ban = readBanCache();   // 同步存储（localStorage / sessionStorage / Cookie / window.name）先上锁
  syncBanLock();          // 封禁状态随时刷新：任何时候都盖住整站（登录页除外）
  /* 异步存储（IndexedDB / Cache Storage）再补一次：任一处留有记录都持续拦截 */
  readBanCacheAsync().then(function (b) {
    if (b && !state.ban) { state.ban = b; syncBanLock(); }
  });

  // 聊天页需要内部独立滚动：锁定外层滚动
  view.classList.toggle('view-locked', name === 'chat');

  /* 返回（traverse）且命中缓存 → 直接恢复缓存节点：
     不请求接口、不重建 DOM、滚动位置原样还原，因此不会「自动刷新」。 */
  if (navType === 'traverse') {
    const hit = cacheGet(key);
    if (hit && hit.node) {
      ++routeSeq;                               // 使进行中的渲染作废
      setViewNode(view, hit.node);
      view.scrollTop = hit.scrollTop || 0;
      cacheTouch(key);
      scrollKey = key;                          // 恢复后滚动位置继续写回缓存
      if (typeof hit.node.__onResume === 'function') {
        try { hit.node.__onResume(); } catch (e) {}   // 页面可选的恢复钩子（重启轮询等）
      }
      return;
    }
  }

  const seq = ++routeSeq;

  // 1) 先展示骨架（消除白屏）
  view.innerHTML = pageSkeleton();
  view.scrollTop = 0;

  // 2) 页面在「独立容器」内渲染，不直接触碰 view——避免并发互相清空 DOM
  const holder = document.createElement('div');

  try {
    await fn(holder, { sub, params });
    applyI18nText(holder);   // 模板串里的界面文案：渲染后按字典替换文本节点
  } catch (e) {
    if (seq !== routeSeq) { return; }            // 已被更新的导航取代，静默丢弃
    view.innerHTML = `<div class="empty">
      <p>页面加载失败</p>
      <p class="tiny">${esc(e && e.message ? e.message : t('未知错误'))}</p>
      <button class="btn btn-sm" id="routeRetry" style="margin-top:12px">重新加载</button>
    </div>`;
    const rb = view.querySelector('#routeRetry');
    if (rb) rb.addEventListener('click', function () { route('replace'); });
    return;
  }

  if (seq !== routeSeq) { return; }              // 渲染期间发生了新导航 → 丢弃本次结果

  // 3) 数据已就绪 → 用转场包裹「原子替换」：一次性换掉骨架，杜绝中间态。
  //    转场只包住替换这一步（毫秒级），因此不会出现「旧页定格等接口」的延迟感。
  await runTransition(navType === 'traverse' ? 'back' : 'fwd', function () {
    setViewNode(view, holder);
    view.scrollTop = 0;
  });

  // 4) 记住滚动位置，供返回时原样恢复
  scrollKey = key;
  cacheSet(key, holder, 0);
}

window.__reRenderCurrent = function () { route(); };

/** 进入页面时的通用骨架（消除白屏） */
function pageSkeleton() {
  return '<div class="skeleton" style="height:72px"></div><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>';
}

function updateBackBtn(name) {
  const btn = document.getElementById('btnBack');
  if (!btn) { return; }
  const show = !MAIN_TABS[name];
  btn.hidden = !show;
  btn.onclick = function () {
    if (history.length > 1) { history.back(); }
    else { navigate('#/' + (name === 'panel' || name === 'monitor' || name === 'feedback' || name === 'login' ? 'mine' : 'rank')); }
  };
}

function setActiveTab(name) {
  const map = { rank: 'rank', detail: 'rank', chat: 'chat', mine: 'mine', panel: 'mine', monitor: 'mine', login: 'mine', feedback: 'mine', doc: 'mine' };
  const tab = map[name] || 'rank';
  document.querySelectorAll('.tabbar .tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
}

/* ============================================================
 * 抽屉
 * ============================================================ */
const drawer = document.getElementById('drawer');
const drawerScrim = document.getElementById('drawerScrim');

function drawerItems() {
  const isAdmin = state.role === 'admin' || state.role === 'subadmin';
  const items = [];
  /* 当天有节日主题时，抽屉顶部给一个入口 —— 介绍、由来、习俗、故事都在里面 */
  const festToday = (typeof window !== 'undefined' && window.__FESTIVAL && Array.isArray(window.__FESTIVAL.today))
    ? window.__FESTIVAL.today : [];
  if (festToday.length) {
    items.push({ k: 'today', label: t('关于今天') + '：' + festToday.map(function (x) { return festName(x); }).join('·'),
      ic: T('nav.today', I.info), go: '#/today' });
  }
  const base = [
    { k: 'total', label: t('总排行榜'), ic: T('nav.total', I.rank), go: '#/rank' },
    { k: 'chat', label: t('世界对话'), ic: T('nav.chat', I.list), go: '#/chat' },
    { k: 'mine', label: t('我的'), ic: T('nav.mine', I.users), go: '#/mine' },
    { k: 'search', label: t('搜索作品'), ic: T('field.search', I.search), act: 'search' },
    { k: 'submit', label: t('提交作品'), ic: T('nav.submit', I.list), go: '#/submit' },
    { k: 'vote', label: t('投票榜'), ic: T('nav.vote', I.vote), go: '#/rank?board=vote' },
    { k: 'gods', label: t('诸神榜'), ic: T('nav.gods', I.crown), go: '#/rank?board=gods' },
    { k: 'cold', label: t('冷门榜'), ic: T('nav.cold', I.snow), go: '#/rank?board=cold' },
    { k: 'feedback', label: isAdmin ? '回复反馈' : t('反映问题'), ic: T('nav.feedback', I.mail), go: '#/feedback' },
    { k: 'theme', label: t('主题目录'), ic: T('theme.palette', I.palette), go: '#/theme' },
    { k: 'help', label: t('功能说明'), ic: T('nav.help', I.doc), go: '#/doc/功能说明' },
    { k: 'aihelp', label: t('AI 使用说明'), ic: T('doc.ai', I.plug), go: '#/doc/AI 使用说明' },
    { k: 'charter', label: t('社区公约'), ic: T('doc.community', I.users), go: '#/doc/社区公约' },
    { k: 'discipline', label: t('违纪通报'), ic: I.shield, go: '#/discipline' },
    { k: 'history', label: t('铭记历史'), ic: I.clock, go: '#/history' },
    { k: 'score', label: t('评分标准'), ic: T('doc.criteria', I.rule), go: '#/doc/评分标准' },
    { k: 'join', label: t('入榜规则'), ic: T('doc.ranking', I.list), go: '#/doc/入榜规则' },
    { k: 'terms', label: t('用户协议'), ic: T('doc.terms', I.doc), go: '#/doc/用户协议' },
    { k: 'privacy', label: t('隐私政策'), ic: T('doc.privacy', I.lock), go: '#/doc/隐私政策' },
    { k: 'transfer', label: t('跨境数据传输协议'), ic: T('doc.transfer', I.globe), go: '#/doc/跨境数据传输协议' },
    { k: 'changelog', label: t('更新日志'), ic: T('doc.changelog', I.doc), go: '#/doc/更新日志' },
    { k: 'pentest', label: t('渗透测试'), ic: I.shield, url: REPO_URL },
    { k: 'admins', label: t('管理者名单'), ic: I.users, go: '#/about' },
    { k: 'thanks', label: t('鸣谢榜'), ic: I.crown, go: '#/thanks' },
    { k: 'about', label: t('关于'), ic: I.info, go: '#/about' },
  ];
  base.forEach(function (x) { items.push(x); });
  if (state.role === 'user' || state.role === 'guest') {
    items.push({ k: 'auth', label: t('用户登录 / 注册'), ic: T('user.login', I.login), go: '#/login' });
  } else {
    items.push({ k: 'panel', label: t('控制面板'), ic: T('nav.admin', I.gear), go: '#/panel' });
    items.push({ k: 'monitor', label: t('异常监测'), ic: T('nav.monitor', I.shield), go: '#/monitor' });
    items.push({ k: 'logout', label: t('退出登录'), ic: T('user.logout', I.logout), act: 'logout' });
  }
  return items;
}

/* 主题 JSON 换图标后需要重绘抽屉（常驻 DOM，不会自己更新） */
window.__rerenderDrawer = renderDrawer;

function renderDrawer() {
  const list = document.getElementById('drawerList');
  list.innerHTML = '';
  drawerItems().forEach(it => {
    const b = document.createElement('button');
    b.className = 'drawer-item';
    b.type = 'button';
    b.innerHTML = icon(it.ic) + `<span>${it.label}</span>`;
    b.addEventListener('click', async () => {
      closeDrawer();
      if (it.go) { navigate(it.go); return; }
      if (it.url) { window.open(it.url, '_blank', 'noopener'); return; }
      if (it.act === 'search') { openSearch(); return; }
      if (it.act === 'logout') {
        if (await dialog(t('退出登录'), t('确认退出当前账号吗？'), t('退出'))) {
          try { await api('auth', 'logout'); } catch (e) {}
          setToken('');
          /* 就地切到游客态：重绘抽屉并跳转，不再整页刷新 */
          state.role = 'guest'; state.uid = 0; state.username = t('游客');
          state.settings = {}; state.avatar = '';
          /* 关键：立刻补一张游客令牌。留空的令牌会让之后的每个请求都 401，
             用户看到的就是「退出后一直登录态失效、要刷新才能再登录」。 */
          await ensureGuestSession();
          toast('已退出');
          renderDrawer();
          navigate('#/rank');
        }
      }
    });
    list.appendChild(b);
  });
}

function openDrawer() { drawer.hidden = false; drawerScrim.hidden = false; }
function closeDrawer() { drawer.hidden = true; drawerScrim.hidden = true; }

/* ============================================================
 * 搜索
 * ============================================================ */
const searchPanel = document.getElementById('searchPanel');
function openSearch() {
  searchPanel.hidden = false;
  document.getElementById('searchInput').focus();
}
function closeSearch() { searchPanel.hidden = true; }

/* ============================================================
 * 事件绑定
 * ============================================================ */
function bindEvents() {
  document.querySelectorAll('.tabbar .tab').forEach(t => {
    on(t, 'click', () => navigate(t.dataset.route));
  });
  on($('btnMenu'), 'click', openDrawer);
  on(drawerScrim, 'click', closeDrawer);
  on($('drawerClose'), 'click', closeDrawer);

  on($('btnSearch'), 'click', openSearch);
  on($('searchClose'), 'click', closeSearch);
  const doSearch = () => {
    const q = document.getElementById('searchInput').value.trim();
    closeSearch();
    if (q) navigate('#/rank?q=' + encodeURIComponent(q));
  };
  on($('searchGo'), 'click', doSearch);
  on($('searchInput'), 'keydown', e => { if (e.key === 'Enter') doSearch(); });

  on($('brandHome'), 'click', () => navigate('#/rank'));

  on($('btnTheme'), 'click', () => {
    const cur = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
    saveTheme({ theme: cur === 'dark' ? 'light' : 'dark' });
    renderDrawer();
  });

  /* 站内链接（文档正文、服务端渲染内容里的 /rank、/doc/xxx 等）走前端路由，
     不再整页刷新；外链、新标签打开、组合键点击一律放行 */
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) { return; }
    const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a || (a.target && a.target !== '_self')) { return; }
    const href = a.getAttribute('href') || '';
    if (href.charAt(0) !== '/') { return; }
    const path = href.slice(URL_BASE.length);
    if (!/^\/(rank|detail|chat|mine|login|doc|feedback|about|violation|discipline|history|incident)(\/|$|\?)/.test(path)) { return; }
    e.preventDefault();
    navigate(path);
  });

  /* 返回：traverse —— 命中缓存直接恢复，不重新加载 */
  window.addEventListener('popstate', function () { route('traverse'); });
  window.addEventListener('hashchange', function () { route('replace'); });    // 兼容旧式 #/ 链接

  /* 预见式返回：左边缘右滑跟手，身后实时预览上一页 */
  enablePredictiveBack(view, {
    canBack: function () { return !MAIN_TABS[currentPage]; },
    onPreview: function () { return prevPageForKey(scrollKey); },
    onCommit: function () {
      if (history.length > 1) { history.back(); }
      else { navigate('#/rank'); }
    }
  });
}

/* ============================================================
 * 公告
 * ============================================================ */
/* 公告已由服务端渲染进页面；启动载荷若带回更新的内容就就地更新。
   这里不再单独发请求 —— 它原本排在首屏关键路径上，白白多一个往返。 */
function applyAnnounce() {
  try {
    if (state.announce === undefined || state.announce === null) { return; }
    const bar = document.getElementById('announceBar');
    const txt = document.getElementById('announceText');
    if (!bar || !txt) { return; }
    const content = String(state.announce || '').trim() || txt.textContent.trim();
    if (content) { txt.textContent = content; bar.hidden = false; }
    else { bar.hidden = true; }
  } catch (e) {}
}

/* ============================================================
 * 世界对话新消息通知（轮询）
 * ============================================================ */
let lastMsgId = 0;
let pollTimer = null;
const POLL_BASE = 30000;      // 基础间隔 30s（共享主机并发敏感，宁可慢一点）
let pollDelay = POLL_BASE;
let pollStarted = false;

/** 聊天页可回写游标，避免首轮重复拉取 */
window.__setPollCursor = function (id) { if (Number(id) > lastMsgId) { lastMsgId = Number(id); } };

function startPolling() {
  if (pollStarted) return;
  pollStarted = true;
  schedulePoll();
}

function schedulePoll() {
  clearTimeout(pollTimer);
  pollTimer = setTimeout(async () => {
    // 仅聊天页 + 页面可见时轮询；其余场景完全不发请求
    const canPoll = !document.hidden && currentPage === 'chat'
      && window.__chatPollEnabled === true && !window.__aiBusy;
    if (canPoll) {
      try {
        const d = await api('lobby', 'list', { since_id: lastMsgId, limit: 20 }, { silent: true, tries: 1 });
        const items = d.items || [];
        if (items.length) {
          const fresh = items.filter(m => m.id > lastMsgId);
          lastMsgId = items[items.length - 1].id;
          if (window.__chatAppend) { window.__chatAppend(fresh); }
        }
        pollDelay = POLL_BASE;                       // 成功 → 恢复基础间隔
      } catch (e) {
        pollDelay = Math.min(90000, Math.round(pollDelay * 1.7));   // 失败 → 退避，上限 90s
      }
    } else {
      pollDelay = POLL_BASE;
    }
    schedulePoll();
  }, pollDelay);
}

/* ============================================================
 * 关于页
 * ============================================================ */
/**
 * 管理者名单的渲染（纯函数，便于单独校验）。
 * 只认服务端给的 label / name 两个字段——uid、凭证之类的字段即使被塞进响应也不会显示。
 */
function adminListHtml(items) {
  if (!items || !items.length) {
    return '<p class="tiny muted">' + t('名单暂时取不到，刷新页面再试。') + '</p>';
  }
  return items.map(function (a) {
    return '<div class="credit-row"><span class="credit-k">' + esc(a.label) + '</span>'
      + '<span class="credit-v">' + esc(a.name) + '</span></div>';
  }).join('');
}

/* 鸣谢：服务提供商。图片是各服务方官方 LOGO（透明底 PNG，统一 360×112 横版），
   放在站点本地避免第三方请求；顺序不分先后，界面上明确说明。 */
const PROVIDERS = [
  ['ima', 'ima copilot', 'https://ima.qq.com/'],
  ['deepseek', 'DeepSeek', 'https://www.deepseek.com/'],
  ['dnshe', 'DNShe', 'https://www.dnshe.com/'],
  ['infinityfree', 'InfinityFree', 'https://infinityfree.com/'],
  ['letsencrypt', "Let's Encrypt", 'https://letsencrypt.org/'],
  ['gts', 'Google Trust Services', 'https://pki.goog/'],
  ['github', 'GitHub', 'https://github.com/'],
  ['cloudflare', 'Cloudflare', 'https://www.cloudflare.com/'],
  ['jsdelivr', 'jsDelivr', 'https://www.jsdelivr.com/'],
  ['unpkg', 'UNPKG', 'https://unpkg.com/'],
  ['uapis', 'UApiPro', 'https://uapis.cn/']
];
function PROVIDER_HTML() {
  const base = (window.__BASE || '') + '/assets/img/providers/';
  return PROVIDERS.map(function (p) {
    return '<a class="provider" href="' + esc(p[2]) + '" data-href="' + esc(p[2]) + '" target="_blank" rel="noopener noreferrer" title="' + esc(p[1]) + '">'
      + '<img class="provider-img" src="' + base + p[0] + '.png" alt="' + esc(p[1]) + '" draggable="false" loading="lazy">'
      + '<span class="provider-name">' + esc(p[1]) + '</span></a>';
  }).join('');
}

function renderAbout(container) {
  const isAdmin = state.role === 'admin' || state.role === 'subadmin';
  container.innerHTML = `
    <div class="card">
      <div class="card-title">${icon(I.info)}${t('关于本站')}</div>
      <p class="muted">${t('Kimi游戏榜 —— 面向 Kimi 社区的六维综合评分排行榜，收录社区优质作品，评分由公开算法自动计算。')}</p>
      <p class="tiny">${t('版本 ')}${window.__SITE__.ver} · <span class="link" id="changelogLink">${t('查看更新日志')}</span> · ${t('数据来源：Kimi 社区公开接口')}</p>
    </div>

    <div class="card">
      <div class="card-title">${icon(I.play)}${t('宣传视频')}</div>
      <div class="video-embed">
        <iframe src="https://player.bilibili.com/player.html?bvid=BV1AinG6fEUo&page=1&high_quality=1&danmaku=1&autoplay=0"
                scrolling="no" frameborder="no" allowfullscreen="true"
                referrerpolicy="no-referrer-when-downgrade" loading="lazy"
                title="${t('Kimi 游戏榜宣传视频')}"></iframe>
      </div>
      <p class="tiny muted">${t('8 分钟讲清楚评分怎么算、等级怎么划、作品怎么收录')} · BV1AinG6fEUo</p>
    </div>

    <div class="card">
      <div class="card-title">${icon(I.rule)}${t('安全与性能')}</div>
      <p class="tiny muted sec-intro">${t('第三方平台对本站的实测结果，点击任一徽章可查看原始报告。')}</p>
      <div class="sec-grid">
        <a class="sec-card" href="https://myssl.com/kimi-game-rank.de5.net" target="_blank" rel="noopener noreferrer">
          <span class="sec-logo"><img src="${(window.__BASE || '')}/assets/img/badge/myssl.png" alt="MySSL" draggable="false" loading="lazy"></span>
          <span class="sec-grade g-aplus">A+</span>
          <span class="sec-title">MySSL</span>
          <span class="sec-sub">SSL/TLS 配置检测</span>
          <span class="sec-go">${t('查看报告')} →</span>
          <span class="sec-meta">v26.12.12.4 · 2026-12-12 22:03</span>
        </a>
        <a class="sec-card" href="https://t.bt.cn/result/http/kimi-game-rank.de5.net.html?utm_campaign=boce_result&utm_source=boce_result" target="_blank" rel="noopener noreferrer">
          <span class="sec-logo"><img src="${(window.__BASE || '')}/assets/img/badge/bt.svg" alt="宝塔" draggable="false" loading="lazy"></span>
          <span class="sec-grade g-b">87.78%</span>
          <span class="sec-title">${t('宝塔拨测')}</span>
          <span class="sec-sub">${t('402 节点网站测速')}</span>
          <span class="sec-go">${t('查看明细')} →</span>
          <span class="sec-meta">v26.12.12.4 · 2026-12-12 22:03</span>
        </a>
        <a class="sec-card" href="https://www.scyscan.com/report/1743596362987098671/" target="_blank" rel="noopener noreferrer">
          <span class="sec-logo"><img src="${(window.__BASE || '')}/assets/img/badge/scyscan.svg" alt="ScyScan" draggable="false" loading="lazy"></span>
          <span class="sec-grade g-b">B</span>
          <span class="sec-title">ScyScan</span>
          <span class="sec-sub">${t('网站安全检测')}</span>
          <span class="sec-go">${t('查看报告')} →</span>
          <span class="sec-meta">v26.12.12.4 · 2026-12-12 22:03</span>
        </a>
        <a class="sec-card" href="${(window.__BASE || '')}/assets/reports/diagnoseo-security-2026-12-12.pdf" target="_blank" rel="noopener noreferrer">
          <span class="sec-logo"><img src="${(window.__BASE || '')}/assets/img/badge/diagnoseo.png" alt="DiagnoSEO" draggable="false" loading="lazy"></span>
          <span class="sec-grade g-c">C</span>
          <span class="sec-title">DiagnoSEO</span>
          <span class="sec-sub">${t('安全检测 64 分')}</span>
          <span class="sec-go">${t('查看报告 PDF')} →</span>
          <span class="sec-meta">v26.12.12.6 · 2026-12-12 22:47</span>
        </a>
        <a class="sec-card" href="https://t.bt.cn/result/dns/kimi-game-rank.de5.net.html?utm_campaign=boce_result&utm_source=boce_result" target="_blank" rel="noopener noreferrer">
          <span class="sec-logo"><img src="${(window.__BASE || '')}/assets/img/badge/bt.svg" alt="宝塔 DNS" draggable="false" loading="lazy"></span>
          <span class="sec-grade g-aplus">99.76%</span>
          <span class="sec-title">${t('宝塔 DNS 测速')}</span>
          <span class="sec-sub sec-dns">A 99.76% · AAAA 98.56% · MX 99.73%<br>TXT 99.24% · NS 99.50% · CNAME 0.24%</span>
          <span class="sec-go">${t('查看明细')} →</span>
          <span class="sec-meta">v26.12.12.8 · 2026-12-12 23:23</span>
        </a>
        <a class="sec-card" href="https://t.bt.cn/ssl/kimi-game-rank.de5.net.html?request=true" target="_blank" rel="noopener noreferrer">
          <span class="sec-logo"><img src="${(window.__BASE || '')}/assets/img/badge/bt.svg" alt="宝塔 SSL" draggable="false" loading="lazy"></span>
          <span class="sec-grade g-aplus">${t('最优')}</span>
          <span class="sec-title">${t('宝塔 SSL 检测')}</span>
          <span class="sec-sub">${t('证书链与 TLS 配置')}</span>
          <span class="sec-go">${t('查看报告')} →</span>
          <span class="sec-meta">v26.12.12.7 · 2026-12-12 23:13</span>
        </a>
        <a class="sec-card" href="https://silverbullet-liang.github.io/kimi-game-status/" target="_blank" rel="noopener noreferrer">
          <span class="sec-logo sec-logo-svg"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8 3v6c0 5.2-3.4 9.4-8 11-4.6-1.6-8-5.8-8-11V5z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M9 12l2.2 2.2L15.5 10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
          <span class="sec-grade g-aplus">${t('实时')}</span>
          <span class="sec-title">${t('安全状态页')}</span>
          <span class="sec-sub">${t('DNS 一致性 · DNSSEC · 证书与域名到期')}</span>
          <span class="sec-go">${t('打开状态页')} →</span>
          <span class="sec-meta">v26.12.13.3 · 2026-12-13 12:35</span>
        </a>
      </div>
    </div>

    <div class="card">
      <div class="card-title">${icon(I.rule)}${t('开源与交流')}</div>
      <p class="tiny muted">${t('全站源码以 AGPL-3.0 公开，欢迎查阅与自行部署。')}</p>
      <div class="row-gap" style="margin-top:10px"><a class="btn btn-sm btn-ghost" href="https://github.com/silverbullet-liang/kimi-game-rank" target="_blank" rel="noopener noreferrer">GitHub ${t('仓库')}</a></div>
      <p class="tiny muted" style="margin-top:12px">${t('内测与交流群（元宝派）：')}409-134-966</p>
      <p class="tiny muted">${t('还没有元宝派？下载元宝，填入内测邀请码 20268 即可。')}</p>
    </div>

    <div class="card">
      <div class="card-title">${icon(I.users)}${t('参考与借鉴')}</div>
      <div class="credit-row"><span class="credit-k">${t('参考 / 借鉴')}</span><span class="credit-v">${t('普普通通的人（Kimi 社区游戏排行榜）')}</span></div>
      <p class="tiny muted">${t('榜单的形态与选题受社区同好整理的游戏榜单启发；本站的抓取、六维评分算法与全部代码均为自行实现。')}</p>
    </div>

    <div class="card">
      <div class="card-title">${icon(I.rule)}${t('规划和制作')}</div>
      <div class="credit-row"><span class="credit-k">${t('规划')}</span><span class="credit-v">银色子弹-silver、glm-5.3-flash</span></div>
      <div class="credit-row"><span class="credit-k">${t('制作')}</span><span class="credit-v">deepseek-v4.1-flash、deepseek-v4-flash、MiniMax-M3.1-Flash、glm-5.3-flash、hunyuan-4-flash</span></div>
    </div>

    <div class="card">
      <div class="card-title">${icon(I.users)}${t('鸣谢')}</div>
      <p class="muted">${t('谢谢经常给本站反馈问题、提建议的伙伴 —— 你们的每一条反馈，都让这个榜单变好一点点。')}</p>
      <div class="credit-row"><span class="credit-k">${t('反馈贡献')}</span><span class="credit-v">小李v</span></div>
      <div class="credit-row"><span class="credit-k">${t('反馈贡献')}</span><span class="credit-v">starclimber</span></div>
      <div class="credit-row"><span class="credit-k">${t('反馈贡献')}</span><span class="credit-v">mc小叶</span></div>
    </div>

    <div class="card">
      <div class="card-title">${icon(I.plug)}${t('服务提供商')}</div>
      <p class="muted">${t('下面这些服务让本站得以运行。LOGO 均为各服务方的官方标识，按官方比例展示；排列顺序不分先后。')}</p>
      <p class="tiny muted">${t('默认黑白显示 —— 点一下看彩色，再点一下打开官网；稍后自动缩回。')}</p>
      <div class="provider-grid" id="providerGrid">${PROVIDER_HTML()}</div>
    </div>

    <div class="card">
      <div class="card-title">${icon(I.doc)}${t('隐私与 Cookie 设置')}</div>
      <p class="muted">${t('你可以随时重新打开同意窗口，修改或撤回对 Cookie 的授权。撤回与同意一样容易。')}</p>
      <div class="row-gap"><button class="btn btn-sm" id="consentOpen">${t('隐私与 Cookie 设置')}</button></div>
    </div>

    <div class="card">
      <div class="card-title">${icon(I.heart)}${t('支持一下')}</div>
      <p class="muted">${t('这个榜单是我利用业余时间、靠 AI 一点点写出来的：作品抓取、六维评分、AI 对话与工具调用，烧的都是我自己的额度。它现在完全免费、也不打算收费。')}</p>
      <p class="muted">${t('如果它帮到了你，欢迎赞助一点，让服务器和 API 能继续跑下去。')}</p>

      <div class="donate-box">
        <div class="donate-head">${t('求助力 · 一起免费领 ima 算力')}</div>
        <p class="tiny">${t('邀你一起创建 ima 专属知识伙伴，免费领新人算力福利 —— 你领到的同时，也等于给这个站点续了命。')}</p>
        <div class="donate-link" id="inviteLink">https://ima.qq.com/copilot-invite-reward-token/assist/V_5sR6nXkLv5CRsf8PTJnQ</div>
        <div class="row-gap">
          <button class="btn btn-sm" id="copyInvite">${t('复制邀请链接')}</button>
          <button class="btn-ghost btn-sm" id="openInvite">${t('打开活动页')}</button>
        </div>
      </div>
      <p class="tiny">${t('谢谢每一个点开这里的人。')}</p>
    </div>

    <div class="card">
      <div class="card-title">${icon(I.users)}${t('管理者名单')}</div>
      <div id="adminList"><div class="skeleton" style="height:56px"></div></div>
      <p class="tiny">${t('名单为实时读取；如需反馈问题，请在「')}<b>${isAdmin ? t('回复反馈') : t('反映问题')}</b>${t('」中提交。')}</p>
    </div>`;

  /* 服务提供商 LOGO：两段式 —— 第一次点击放大变彩，第二次点击才打开官网。
     超时后自动缩回并取消待跳转状态；事件委托一次绑定。 */
  const pGrid = container.querySelector('#providerGrid');
  if (pGrid) {
    let pTimer = null;
    let armed = null;
    const disarm = function () {
      if (pTimer) { clearTimeout(pTimer); pTimer = null; }
      if (armed) { armed.classList.remove('on'); armed = null; }
    };
    pGrid.addEventListener('click', function (e) {
      const card = e.target.closest ? e.target.closest('.provider') : null;
      if (!card) { return; }
      e.preventDefault();                       // 链接跳转由下面显式控制
      if (armed === card) {                     // 第二次点击：打开官网
        const url = card.getAttribute('data-href');
        disarm();
        if (url) { window.open(url, '_blank', 'noopener,noreferrer'); }
        return;
      }
      disarm();
      armed = card;
      card.classList.add('on');
      pTimer = setTimeout(disarm, 1200);
    });
    pGrid.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') { return; }
      const card = e.target.closest ? e.target.closest('.provider') : null;
      if (card) { e.preventDefault(); card.click(); }
    });
  }

  const consentBtn = container.querySelector('#consentOpen');
  if (consentBtn) {
    consentBtn.addEventListener('click', function () {
      if (window.__Consent && typeof window.__Consent.open === 'function') { window.__Consent.open(); }
    });
  }

  const clLink = container.querySelector('#changelogLink');
  if (clLink) { clLink.addEventListener('click', () => navigate('#/doc/更新日志')); }

  /* 管理者名单：实时读取。走公开只读接口，与控制面板那条链路完全分开 */
  const alBox = container.querySelector('#adminList');
  if (alBox) {
    api('site', 'admins')
      .then(function (d) { alBox.innerHTML = adminListHtml(d.items); })
      .catch(function () { alBox.innerHTML = adminListHtml(null); });
  }

  const INVITE = 'https://ima.qq.com/copilot-invite-reward-token/assist/V_5sR6nXkLv5CRsf8PTJnQ';
  const copyBtn = container.querySelector('#copyInvite');
  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(INVITE); toast(t('邀请链接已复制，谢谢支持')); }
      catch (e) { toast(t('复制失败，请手动长按链接复制'), 'err'); }
    });
  }
  const openBtn = container.querySelector('#openInvite');
  if (openBtn) {
    openBtn.addEventListener('click', () => window.open(INVITE, '_blank', 'noopener'));
  }
}

/* ============================================================
 * 回到顶部
 * ============================================================ */
function bindToTop() {
  const btn = document.getElementById('toTop');
  const view = document.getElementById('view');
  if (!btn || !view) { return; }
  view.addEventListener('scroll', () => {
    btn.hidden = view.scrollTop < 400;
  }, { passive: true });
  btn.addEventListener('click', () => view.scrollTo({ top: 0, behavior: 'smooth' }));
}

/* ============================================================
 * 违纪通报：全屏封禁说明 + 最新通报弹窗
 * ============================================================ */
/** 按当前封禁状态显示 / 收起全屏封禁说明（登录页除外，便于换账号登录）。 */
/* ============================================================
 * 存量用户名待更新提醒
 * ------------------------------------------------------------
 * 用户名规范收紧前注册的名字可能含换行或异常装饰字符。后端在身份载荷里下发
 * name_fix = { current, suggest }，这里弹输入框（预填建议名），用户确认后调
 * 自助改名接口。点「取消」= 稍后再说，不阻断任何功能，刷新后仍会再提醒。
 * ============================================================ */
let __nameFixShown = false;
function maybeNameFix() {
  const fix = state.nameFix;
  if (!fix || !fix.suggest || __nameFixShown) { return; }
  if (state.role !== 'user' && state.role !== 'subadmin') { return; }
  __nameFixShown = true;
  prompt_(t('请更新你的用户名'),
    '你现在的用户名是「<b>' + esc(fix.current) + '</b>」，其中含有换行或异常装饰字符，'
    + '不符合当前的用户名规范，可能导致页面显示异常。<br>已为你填好一个建议名，可直接使用或自行修改。',
    t('保存并继续'), fix.suggest).then(async function (v) {
    if (v === null) { return; }                    // 稍后再说
    const name = String(v).trim();
    if (!name) { toast('用户名不能为空', 'err'); __nameFixShown = false; return; }
    try {
      const r = await api('auth', 'rename', { username: name });
      state.username = r.username || name;
      state.nameFix = null;
      try {
        const vv = await api('auth', 'verify');   // 头像按用户名生成，一并刷新
        state.avatar = vv.avatar || '';
        state.settings = vv.settings || state.settings;
        state.nameFix = vv.name_fix || null;
      } catch (e) {}
      toast('用户名已更新为「' + state.username + '」');
      renderDrawer();
      if (typeof window.__reRenderCurrent === 'function') { window.__reRenderCurrent(); }
    } catch (e) {
      toast(e.message, 'err');
      __nameFixShown = false;                      // 失败允许立即重试
    }
  });
}
window.__nameFixCheck = maybeNameFix;             // 登录成功后由登录页调用

function syncBanLock() {
  /* 登录页只在「尚未登录」时豁免 —— 被封的来源地址要能进登录页换账号；
     一旦以被封账号登录成功，就该盖上全屏说明（说明里自带「切换账号登录」）。 */
  const exempt = (currentPage === 'login' && state.role === 'guest');
  if (state.ban && !exempt) { showBanLock(state.ban); }
  else { hideBanLock(); }
}

/** 后端判定封停时由 core.api 触发：补一次最新状态并立刻上锁 */
window.__forceBan = function () { refreshDiscState(true); };

/** 拉最新封禁与通报状态（start.php 在封禁白名单内，被封时也能取到）。
 *  防抖：封禁后页面上会有多个 403，不能让它们各拉一次（共享主机尤其敏感）。 */
let __discLast = 0;
async function refreshDiscState(force) {
  const now = Date.now();
  if (now - __discLast < (force ? 4000 : 8000)) { return; }
  __discLast = now;
  try {
    const d = await api('start', 'app', null, { silent: true, tries: 1 });
    state.ban  = (d && d.ban)  ? d.ban  : null;
    state.disc = (d && d.disc) ? d.disc : null;
    saveBanCache(state.ban);      // 缓存封禁状态：刷新 / 切页立即可见，解封自动清除
    if (force || state.ban) { syncBanLock(); }
    maybeDiscPopup(state.disc);
  } catch (e) {}
}

/* ============================================================
 * 启动
 * ============================================================ */
/**
 * 扩展注入检测：浏览器扩展/油猴脚本可能往页面里塞外部脚本。
 * 只做「发现并上报」，不阻断——误判的代价（白屏）远高于收益。
 * 允许列表只含站点自身与已知 CDN/验证通道；命中的域名进监测的自定义事件。
 */
function scanInjectedScripts() {
  try {
    const allow = ['gcore.jsdelivr.net', 'cdn.jsdelivr.net', 'captcha.gurl.eu.org', 'cap-pow.wuw.li'];
    const seen = {};
    const list = document.querySelectorAll('script[src]');
    for (let i = 0; i < list.length; i++) {
      const u = String(list[i].src || '');
      if (!u) { continue; }
      if (/^(chrome|moz|safari)-extension:\/\//i.test(u)) { seen['extension'] = 1; continue; }
      let h = '';
      try { h = new URL(u, location.href).hostname; } catch (e) { h = ''; }
      if (!h || h === location.hostname || allow.indexOf(h) >= 0) { continue; }
      seen[h] = 1;
    }
    const keys = Object.keys(seen);
    if (!keys.length) { return; }
    try { window.__mon && window.__mon.track && window.__mon.track('ext_script:' + keys.join(',').slice(0, 160), 1); } catch (e) {}
    try { console.warn('[security] 页面里出现了非本站脚本：' + keys.join(', ')); } catch (e) {}
  } catch (e) {}
}

async function main() {
  // 单例守卫：模块被重复加载时只初始化一次（防止双份事件绑定导致的重复提交）
  if (window.__KIMI_BOOTED__) { return; }
  window.__KIMI_BOOTED__ = true;

  /* 同意闸门：用户协议 / 隐私政策 / Cookie 分类授权未通过前，绝不进入 boot()。
     boot() 会写登录凭证、设备标识与偏好，必须等用户明确同意（Recital 32）。 */
  if (window.__Consent && typeof window.__Consent.ready === 'function') {
    try { await window.__Consent.ready(); } catch (e) { return; }
  }

  await i18nInit();        // 语言：本地选择 > 浏览器首选 > 中文；译文取 assets/i18n/
  applyI18nDom(document);  // 服务端渲染的静态文案（底部导航等）
  applyI18nText(document.body); // 首屏已有的文本节点（公告横幅等不在路由容器里）
  watchI18n(document.body);     // 异步插入的内容（列表、公告、人机验证组件）也要翻译
  initSystemWatcher();
  initOfflineBar();      // 断网提示条（state.offline）

  setUnauthorizedHandler(() => {
    if (state.role === 'guest') { return; }        // 游客已在 core.js 内静默续期，走到这里无需处理
    setToken('');
    state.role = 'guest';
    state.username = t('游客');
    state.uid = 0;
    state.uid8 = '';
    state.settings = {};
    toast('登录态已失效，已切换为游客模式', 'err');
    /* 不再 location.reload()：就地重渲染当前页，避免 401 → 重载 → 401 的请求风暴 */
    setTimeout(() => { if (typeof window.__reRenderCurrent === 'function') { window.__reRenderCurrent(); } }, 200);
  });

  /* 首屏参数：榜单页让启动载荷直接把第一页带回来，省掉一次往返 */
  const firstRoute = parseHash();
  if (firstRoute.name === 'rank') {
    window.__firstPayload = {
      category: firstRoute.params.category || 'all',
      board: firstRoute.params.board || 'total',
      size: PAGE_SIZE,
    };
  }

  await boot();
  scanInjectedScripts();
  /* 已登录（含管理员）时补一次前端痕迹上报，用于登录设备的风险判据 */
  if (state.token && state.role !== 'guest') { reportDevice(); }
  await loadHonours();
  applyTheme();
  /* JSON 主题：先恢复本机保存的，再按账号拉一次云端（7 天有效，过期即无） */
  if (typeof window.restoreThemeJson === 'function') { window.restoreThemeJson(); }
  syncCloudTheme();
  /* 返回动画开关（本机偏好，默认开启） */
  setNavAnim(getPrefs().nav_anim !== 0);

  /* 风格由 cookie 决定（服务端据此加载对应皮肤文件）。两种来源需要回写 cookie：
     1) 登录账号里保存的偏好（跨设备同步）
     2) 老版本存在本机偏好里的选择（迁移：旧版用 localStorage 即时切换，不写 cookie）
     回写后下次刷新生效，本次不刷新，避免闪屏。 */
  try {
    const VALID = ['glass', 'md3', 'pixel', 'sketch', 'brutal'];
    let want = (state.settings && state.settings.skin) || '';
    if (VALID.indexOf(want) < 0) {
      const prefs = JSON.parse(localStorage.getItem('kimgr_prefs') || '{}') || {};
      want = VALID.indexOf(prefs.skin) >= 0 ? prefs.skin : '';
    }
    const cur = document.documentElement.dataset.skin || '';
    /* 节日层生效期间不改皮肤 cookie：此时 data-skin 是节日 key，
       写回去会在节日结束后留下一套用户没选过的皮肤 */
    if (want && cur !== want && document.documentElement.dataset.festival !== '1') {
      document.cookie = 'kimgr_skin=' + encodeURIComponent(want) + '; path=/; max-age=31536000; SameSite=Lax';
    }
  } catch (e) {}
  bindEvents();
  renderDrawer();
  applyAnnounce();
  syncBanLock();
  maybeDiscPopup(state.disc);
  /* 回到前台时刷新一次封禁状态与最新通报 —— 不做常驻轮询，省主机请求 */
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) { refreshDiscState(); }
  });
  /* 首屏地址规范化：旧式 hash / 查询参数一律改写为普通路径；根地址即榜单。
     敏感界面不接受通过地址直达（站内入口仍可正常进入）。 */
  const initial = readRoute() || '#/rank';
  const initialPage = String(initial || '').replace(/^#\/?/, '').split('?')[0].split('/')[0];
  const safeInitial = (SENSITIVE_PAGES.indexOf(initialPage) < 0) ? initial : '#/mine';
  history.replaceState({}, '', routeToUrl(safeInitial));
  await route();
  maybeNameFix();          // 存量用户名待更新：提醒并引导改名（不阻断功能）
  startPolling();
  guardStart();            // 运行时完整性守卫：只记录、不干预
  startEggs();             // 五个彩蛋：不打扰、每个只触发一次
  if (!maybeCampaignPopup()) { maybeFestivalPopup(); }   // 活动提示与节日提示不同时叠
  document.addEventListener('kimgr:navigate', function (e) { navigate(e.detail); });

  // 首次交互时请求通知权限
  bindToTop();   // 通知权限改为在「我的 → 设置」中显式开启
}

/** 主题征集荣誉：全站用户名 → 荣誉列表，一次拉齐；失败不影响任何功能 */
async function loadHonours() {
  try {
    const r = await api('theme', 'honours', null, { silent: true, tries: 1 });
    setHonours((r && r.list) || {});
  } catch (e) { /* 拿不到就不显示徽标，不打断启动 */ }
}

/** 云端主题：随账号同步，过期或未登录时什么也不做 */
async function syncCloudTheme() {
  if (state.role === 'guest') { return; }
  /* 节日层生效时不叠加云端主题：当天由服务端注入的那一层独占 */
  if (document.documentElement.dataset.festival === '1') { return; }
  try {
    const d = await api('theme', 'get', null, { silent: true, tries: 1 });
    const text = (d && d.json) ? String(d.json) : '';
    if (!text) { return; }
    let local = '';
    try { local = localStorage.getItem('kimgr_tjson') || ''; } catch (e) {}
    if (text === local) { return; }
    if (window.ThemeJSON && window.ThemeJSON.applyRaw(text).ok) {
      try { localStorage.setItem('kimgr_tjson', text); } catch (e) {}
    }
  } catch (e) { /* 云端不可用不影响本机主题 */ }
}

main();
