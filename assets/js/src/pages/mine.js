/**
 * 我的页：个人信息 / AI 用量 / IP 与访问记录 / 设置 / 控制面板入口
 */
import { api, state, esc, toast, dialog, prompt_, btnLoading, setToken, claimSwitchNow, ensureGuestSession, askNotifyPermission, userName, isAdminish, getPrefs, setPrefs } from '../core.js';
import { LANGS, I18N, setLang, festName } from '../i18n.js';
import { navigate } from '../router.js';
import { saveTheme, ACCENTS, SKINS, hexToHsl, FESTIVAL_KEYS, festivalNow } from '../theme.js';
import { setNavAnim } from '../transitions.js';
import { scanQrLogin } from '../scan.js';

/* 管理入口按钮图标（内联 SVG，避免额外依赖） */
const G_ICON = 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm9 4l-2 1.5.3 2.5-2 1-1.8-1.8-2.3.8L12 18l-1.2-2-2.3-.8L6.7 17l-2-1 .3-2.5L3 12l2-1.5L4.7 8l2-1 1.8 1.8 2.3-.8L12 6l1.2 2 2.3.8L17.3 7l2 1-.3 2.5L21 12z';
const S_ICON = 'M12 2 4 5.2v5.9c0 4.7 3.3 8.8 8 10.9 4.7-2.1 8-6.2 8-10.9V5.2L12 2z';

/** 配额上限展示（数据缺失时返回空串，不显示占位符） */
function limit(key, d) {
  const n = d && d.quota && d.quota.limits ? Number(d.quota.limits[key]) : 0;
  return n > 0 ? ' / ' + n : '';
}

export async function renderMine(container) {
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
        <button type="button" class="av av-editable" id="avatarEditBtn" title="${t('更换头像')}" aria-label="${t('更换头像')}">${avatarImg(d.username, d.avatar)}<span class="av-cam">${IC('field.image', 'ico-xs')}</span></button>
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

    <div class="card acct-card">
      <div class="card-title">${IC('nav.mine')}<span>${t('账号管理')}</span></div>
      <div class="acct-list">
        <button type="button" class="acct-row" id="acctAvatar">
          <span class="acct-ic">${IC('field.image', 'ico-sm')}</span>
          <span class="acct-tx"><span class="k">${t('头像与形象')}</span><span class="d">${t('上传图片头像，或换一款几何头像')}</span></span>
          <span class="acct-go">${IC('action.chevronRight', 'ico-sm')}</span>
        </button>
        <button type="button" class="acct-row" id="acctRename">
          <span class="acct-ic">${IC('action.edit', 'ico-sm')}</span>
          <span class="acct-tx"><span class="k">${t('修改昵称')}</span><span class="d">${t('当前：') + esc(d.username)}</span></span>
          <span class="acct-go">${IC('action.chevronRight', 'ico-sm')}</span>
        </button>
      </div>
      ${d.role !== 'admin' ? `<div class="acct-danger">
        <button type="button" class="acct-row danger" id="acctDeactivate">
          <span class="acct-ic danger">${IC('state.warn', 'ico-sm')}</span>
          <span class="acct-tx"><span class="k">${t('注销账号')}</span><span class="d">${t('软删除保留公开内容，需密码或邮箱验证码确认')}</span></span>
          <span class="acct-go">${IC('action.chevronRight', 'ico-sm')}</span>
        </button>
      </div>` : ''}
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

    /* 账号管理：换头像 / 修改昵称 / 注销账号 */
    const runRename = () => acctRunRename(d);
    const renBtn = container.querySelector('#renameBtn');
    if (renBtn) renBtn.addEventListener('click', runRename);
    const acctRen = container.querySelector('#acctRename');
    if (acctRen) acctRen.addEventListener('click', runRename);

    const openAvatar = () => acctOpenAvatarDialog(d);
    const avBtn = container.querySelector('#avatarEditBtn');
    if (avBtn) avBtn.addEventListener('click', openAvatar);
    const acctAv = container.querySelector('#acctAvatar');
    if (acctAv) acctAv.addEventListener('click', openAvatar);

    const acctDeact = container.querySelector('#acctDeactivate');
    if (acctDeact) acctDeact.addEventListener('click', () => acctOpenDeactivateDialog(d));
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
    /* 自定义主题一律按玻璃拟态呈现：皮肤不一致时写 cookie 并刷新一次 */
    if (TJ.ensureSkin && TJ.ensureSkin()) {
      toast(t('自定义主题统一使用「玻璃拟态」风格，正在切换…'));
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


/* ============================================================
 * 账号管理：改名 / 头像设置 / 注销账号（全部自绘玻璃弹窗）
 * ============================================================ */
async function acctRunRename(d) {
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
  d.username = r.username || name;
  state.username = d.username;
  toast(t('已改名为「') + state.username + '」');
  setTimeout(() => location.reload(), 500);
}

function acctSyncProfileAvatar(d, url) {
  if (!url) return;
  d.avatar = url;
  const btn = document.getElementById('avatarEditBtn');
  if (btn) {
    const img = btn.querySelector('img');
    if (img) { img.src = url; }
  }
  if (state) state.avatar = url;
}

/** 本地图片居中裁正方形并缩至 256×256，返回 JPEG dataURL */
function acctCropSquare(file) {
  return new Promise((resolve, reject) => {
    if (!file || ['image/jpeg', 'image/png', 'image/webp'].indexOf(file.type) < 0) {
      reject(new Error(t('仅支持 JPG、PNG 或 WebP 格式的图片'))); return;
    }
    if (file.size > 5 * 1024 * 1024) {
      reject(new Error(t('图片过大，请选择 5MB 以内的原图'))); return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(t('读取图片失败，请换一张试试')));
    reader.onload = () => {
      const im = new Image();
      im.onerror = () => reject(new Error(t('图片解析失败，请换一张试试')));
      im.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width = 256; c.height = 256;
          const g = c.getContext('2d');
          g.fillStyle = '#ffffff';
          g.fillRect(0, 0, 256, 256);
          const side = Math.min(im.naturalWidth || im.width, im.naturalHeight || im.height);
          const sx = Math.round(((im.naturalWidth || im.width) - side) / 2);
          const sy = Math.round(((im.naturalHeight || im.height) - side) / 2);
          g.drawImage(im, sx, sy, side, side, 0, 0, 256, 256);
          resolve(c.toDataURL('image/jpeg', 0.88));
        } catch (e) { reject(e); }
      };
      im.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function acctOpenAvatarDialog(d) {
  const scrim = document.getElementById('dialogScrim');
  const box = document.getElementById('dialog');
  if (!scrim || !box) return;
  box.className = 'dialog glass acct-dialog av-dialog';
  box.innerHTML = `
    <h3>${t('头像设置')}</h3>
    <div class="av-preview-wrap">
      <div class="av-preview"><img id="avPrevImg" src="${esc(d.avatar || '')}" alt="${t('头像预览')}" draggable="false"></div>
      <div class="tiny muted av-prev-tip" id="avPrevTip">${t('当前头像 · 可上传图片或换一款几何头像')}</div>
    </div>
    <div class="av-file-panel" id="avFilePanel" hidden>
      <div class="tiny muted" style="margin-bottom:8px">${t('已裁成方形头像，确认后上传生效：')}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn btn-sm" id="avConfirmUp">${IC('state.success', 'ico-xs')}<span>${t('确认上传')}</span></button>
        <button type="button" class="btn-ghost btn-sm" id="avRepick">${t('重新选择')}</button>
      </div>
    </div>
    <div class="av-op-grid">
      <button type="button" class="btn" id="avPickBtn">${IC('field.image', 'ico-sm')}<span>${t('上传图片')}</span></button>
      <button type="button" class="btn-ghost" id="avRandBtn">${IC('action.retry', 'ico-sm')}<span>${t('随机换一款')}</span></button>
      <button type="button" class="btn-ghost" id="avResetBtn">${t('恢复默认')}</button>
    </div>
    <input type="file" id="avFileInput" accept="image/png,image/jpeg,image/webp" style="display:none" tabindex="-1">
    <div class="dialog-actions"><button type="button" class="btn-ghost" id="avCloseBtn">${t('完成')}</button></div>
  `;
  scrim.hidden = false;

  let curAvatar = String(d.avatar || '');
  let pendingData = '';
  let busy = false;
  let closed = false;

  const close = () => {
    if (closed) return;
    closed = true;
    scrim.hidden = true;
    box.innerHTML = '';
    scrim.onclick = null;
    document.removeEventListener('keydown', onKey);
    acctSyncProfileAvatar(d, curAvatar);
  };
  const onKey = e => { if (e.key === 'Escape' && !busy) close(); };
  document.addEventListener('keydown', onKey);
  scrim.onclick = e => { if (e.target === scrim && !busy) close(); };
  box.querySelector('#avCloseBtn').addEventListener('click', () => { if (!busy) close(); });

  const setPreview = url => {
    curAvatar = url;
    const im = box.querySelector('#avPrevImg');
    if (im) im.src = url;
  };
  const setTip = txt => { const el = box.querySelector('#avPrevTip'); if (el) el.textContent = txt; };

  const fileInput = box.querySelector('#avFileInput');
  const pickBtn = box.querySelector('#avPickBtn');
  const randBtn = box.querySelector('#avRandBtn');
  const resetBtn = box.querySelector('#avResetBtn');
  const panel = box.querySelector('#avFilePanel');
  const confirmBtn = box.querySelector('#avConfirmUp');

  pickBtn.addEventListener('click', () => { if (!busy && fileInput) fileInput.click(); });
  const repick = box.querySelector('#avRepick');
  if (repick) repick.addEventListener('click', () => { if (!busy && fileInput) fileInput.click(); });

  if (fileInput) {
    fileInput.addEventListener('change', async () => {
      const f = fileInput.files && fileInput.files[0];
      if (!f) return;
      try {
        setTip(t('正在处理图片…'));
        pendingData = await acctCropSquare(f);
        setPreview(pendingData);
        setTip(t('预览效果 · 满意后点「确认上传」'));
        panel.hidden = false;
      } catch (err) {
        toast(String((err && err.message) || t('图片处理失败')), 'err');
        setTip(t('当前头像 · 可上传图片或换一款几何头像'));
      }
      fileInput.value = '';
    });
  }

  if (confirmBtn) confirmBtn.addEventListener('click', async () => {
    if (busy || !pendingData) return;
    busy = true;
    btnLoading(confirmBtn, true);
    try {
      const r = await api('account', 'avatar_upload', { data: pendingData });
      if (r && r.avatar) { setPreview(r.avatar); }
      pendingData = '';
      panel.hidden = true;
      setTip(t('自定义头像已生效'));
      toast(t('头像已更新'));
    } catch (err) {
      toast(String((err && err.message) || t('头像上传失败')), 'err');
    } finally {
      busy = false;
      btnLoading(confirmBtn, false);
    }
  });

  if (randBtn) randBtn.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    btnLoading(randBtn, true);
    try {
      const r = await api('account', 'avatar_random');
      if (r && r.avatar) { setPreview(r.avatar); }
      pendingData = '';
      panel.hidden = true;
      setTip(t('几何头像 · 继续点「随机换一款」可挑选喜欢的图案'));
    } catch (err) {
      toast(String((err && err.message) || t('更换失败')), 'err');
    } finally {
      busy = false;
      btnLoading(randBtn, false);
    }
  });

  if (resetBtn) resetBtn.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    btnLoading(resetBtn, true);
    try {
      const r = await api('account', 'avatar_reset');
      if (r && r.avatar) { setPreview(r.avatar); }
      pendingData = '';
      panel.hidden = true;
      setTip(t('已恢复默认头像'));
      toast(t('已恢复默认头像'));
    } catch (err) {
      toast(String((err && err.message) || t('恢复失败')), 'err');
    } finally {
      busy = false;
      btnLoading(resetBtn, false);
    }
  });
}

function acctConfirmWord() {
  const lg = (typeof I18N !== 'undefined' && I18N.lang) || 'zh';
  return lg === 'en' ? 'DELETE' : (lg === 'ja' ? '削除' : '注销');
}
function acctMatchConfirm(val) {
  const w = acctConfirmWord();
  const v = String(val || '').trim();
  return w === 'DELETE' ? v.toUpperCase() === w : v === w;
}

function acctEyeHtml(id) {
  return `<button type="button" class="pw-eye" id="${id}" aria-label="${t('显示或隐藏密码')}" tabindex="-1">${IC('field.password', 'ico-xs')}</button>`;
}

function acctOpenDeactivateDialog(d) {
  const scrim = document.getElementById('dialogScrim');
  const box = document.getElementById('dialog');
  if (!scrim || !box) return;
  box.className = 'dialog glass acct-dialog deact-dialog';
  box.innerHTML = `<h3>${t('注销账号')}</h3><div id="deactBody"><div class="tiny muted" style="padding:12px 0">${t('加载中…')}</div></div>`;
  scrim.hidden = false;

  let step = 1;
  let method = 'password';
  let emailBound = false;
  let emailMasked = '';
  let closed = false;
  let busy = false;
  let cdLeft = 0;
  let cdTimer = null;

  const clearCd = () => { if (cdTimer) { clearInterval(cdTimer); cdTimer = null; } };
  const close = () => {
    if (closed) return;
    closed = true;
    clearCd();
    scrim.hidden = true;
    box.innerHTML = '';
    scrim.onclick = null;
    document.removeEventListener('keydown', onKey);
  };
  const onKey = e => { if (e.key === 'Escape' && !busy) close(); };
  document.addEventListener('keydown', onKey);
  scrim.onclick = e => { if (e.target === scrim && !busy) close(); };

  const bodyEl = () => box.querySelector('#deactBody');

  const renderStep1 = () => {
    step = 1;
    bodyEl().innerHTML = `
      <div class="deact-warn">
        <div class="deact-warn-t">${IC('state.warn', 'ico-sm')}<span>${t('注销前请务必了解以下后果')}</span></div>
        <p>1. ${t('注销后账号会立即退出所有设备，之后无法再用此账号登录。')}</p>
        <p>2. ${t('你的用户名与绑定邮箱会被释放，之后可以被他人注册或绑定。')}</p>
        <p>3. ${t('你公开发布的作品、评论与对话记录会保留在站内（数据库为软删除标记，不物理抹除数据行）。')}</p>
        <p>4. ${t('数据库中仅保留注销标记记录，如需恢复需联系站长人工评估。')}</p>
      </div>
      <div class="deact-confirm-box">
        <label class="tiny muted" for="deactWord">${t('请输入确认词以继续：')}<b class="deact-word-badge">${esc(acctConfirmWord())}</b></label>
        <input class="input" id="deactWord" maxlength="8" autocomplete="off" placeholder="${esc(acctConfirmWord())}">
      </div>
      <div class="dialog-actions">
        <button type="button" class="btn-ghost" id="deactCancel1">${t('取消')}</button>
        <button type="button" class="btn btn-danger" id="deactNext1" disabled>${t('下一步')}</button>
      </div>
    `;
    const word = bodyEl().querySelector('#deactWord');
    const next = bodyEl().querySelector('#deactNext1');
    word.addEventListener('input', () => { next.disabled = !acctMatchConfirm(word.value); });
    word.addEventListener('keydown', e => { if (e.key === 'Enter' && acctMatchConfirm(word.value)) { e.preventDefault(); renderStep2(); } });
    bodyEl().querySelector('#deactCancel1').addEventListener('click', close);
    next.addEventListener('click', () => { if (acctMatchConfirm(word.value)) renderStep2(); });
    setTimeout(() => { if (!closed && word) word.focus(); }, 40);
  };

  const startCd = (sec) => {
    clearCd();
    cdLeft = sec;
    const b = bodyEl().querySelector('#deactSend');
    if (!b) return;
    b.disabled = true;
    b.textContent = cdLeft + t(' 秒后重发');
    cdTimer = setInterval(() => {
      cdLeft -= 1;
      const btn = bodyEl() ? bodyEl().querySelector('#deactSend') : null;
      if (!btn || closed) { clearCd(); return; }
      if (cdLeft <= 0) { clearCd(); btn.disabled = false; btn.textContent = t('重新获取'); return; }
      btn.textContent = cdLeft + t(' 秒后重发');
    }, 1000);
  };

  const renderStep2 = () => {
    step = 2;
    const mailBtnDisabled = !emailBound || !emailMasked;
    bodyEl().innerHTML = `
      <p class="tiny muted" style="margin-bottom:10px">${t('密码或邮箱验证码任选其一完成身份验证：')}</p>
      <div class="deact-seg" role="tablist">
        <button type="button" class="${method === 'password' ? 'on' : ''}" data-m="password">${t('密码验证')}</button>
        <button type="button" class="${method === 'email' ? 'on' : ''}" data-m="email" ${mailBtnDisabled ? 'disabled' : ''}>${t('邮箱验证码')}</button>
      </div>
      ${!emailBound ? `<div class="tiny muted" style="margin:-4px 0 10px">${t('当前未绑定邮箱，请使用密码验证（或先前往邮箱设置绑定）。')}</div>` : ''}
      <div id="deactMethodBox"></div>
      <div class="dialog-actions">
        <button type="button" class="btn-ghost" id="deactBack2" ${busy ? 'disabled' : ''}>${t('上一步')}</button>
        <button type="button" class="btn btn-danger" id="deactSubmit2">${t('确认注销账号')}</button>
      </div>
    `;
    bodyEl().querySelectorAll('.deact-seg button[data-m]').forEach(b => {
      b.addEventListener('click', () => {
        if (busy || b.disabled) return;
        method = b.dataset.m === 'email' ? 'email' : 'password';
        renderStep2();
      });
    });
    renderMethodBox();
    bodyEl().querySelector('#deactBack2').addEventListener('click', () => { if (!busy) { clearCd(); renderStep1(); } });
    const sb = bodyEl().querySelector('#deactSubmit2');
    sb.addEventListener('click', submit);
    sb.disabled = busy;
  };

  const renderMethodBox = () => {
    const mb = bodyEl().querySelector('#deactMethodBox');
    if (!mb) return;
    if (method === 'password') {
      mb.innerHTML = `
        <div class="pw-field">
          <input class="input" type="password" id="deactPw" maxlength="128" autocomplete="current-password" placeholder="${t('输入当前登录密码')}">
          ${acctEyeHtml('deactPwEye')}
        </div>
      `;
      const inp = mb.querySelector('#deactPw');
      mb.querySelector('#deactPwEye').addEventListener('click', () => { inp.type = inp.type === 'password' ? 'text' : 'password'; });
    } else {
      mb.innerHTML = `
        <div class="tiny muted" style="margin-bottom:8px">${t('验证码将发送至绑定邮箱：')}<b class="deact-mail">${esc(emailMasked)}</b></div>
        <div class="deact-code-row">
          <input class="input" id="deactCode" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="${t('输入 6 位验证码')}">
          <button type="button" class="btn-ghost btn-sm deact-send" id="deactSend">${t('获取验证码')}</button>
        </div>
      `;
      const sendBtn = mb.querySelector('#deactSend');
      if (cdLeft > 0) { sendBtn.disabled = true; sendBtn.textContent = cdLeft + t(' 秒后重发'); }
      sendBtn.addEventListener('click', async () => {
        if (busy || sendBtn.disabled) return;
        sendBtn.disabled = true;
        try {
          const r = await api('account', 'deact_send', { lang: (I18N && I18N.lang) || 'zh' });
          if (r && r.masked) emailMasked = r.masked;
          toast(t('验证码已发送至绑定邮箱'));
          startCd(60);
        } catch (err) {
          toast(String((err && err.message) || t('发送失败')), 'err');
          sendBtn.disabled = false;
        }
      });
    }
  };

  const submit = async () => {
    if (busy) return;
    const payload = { method: method };
    if (method === 'password') {
      const pw = (bodyEl().querySelector('#deactPw') || {}).value || '';
      if (!pw) { toast(t('请输入当前登录密码'), 'err'); return; }
      payload.password = pw;
    } else {
      const code = ((bodyEl().querySelector('#deactCode') || {}).value || '').trim();
      if (!/^\d{6}$/.test(code)) { toast(t('请输入 6 位数字验证码'), 'err'); return; }
      payload.code = code;
    }
    const sb = bodyEl().querySelector('#deactSubmit2');
    busy = true;
    btnLoading(sb, true);
    try {
      await api('account', 'deactivate', payload);
      clearCd();
      close();
      setToken('');
      state.role = 'guest';
      state.username = t('游客');
      toast(t('账号已注销，历史公开作品与评论保留'));
      try { await ensureGuestSession(); } catch (e) {}
      navigate('#/rank');
    } catch (err) {
      busy = false;
      btnLoading(sb, false);
      toast(String((err && err.message) || t('注销失败，请核对验证信息')), 'err');
    }
  };

  renderStep1();
  /* 异步获取邮箱绑定状态，供二选一切换 */
  api('account', 'email_state').then(st => {
    if (closed) return;
    emailBound = !!(st && st.email && st.at);
    emailMasked = (st && st.masked) || '';
    if (step === 2) renderStep2();
  }).catch(() => {});
}
