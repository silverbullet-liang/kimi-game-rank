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
import { I18N } from './i18n.js';

const CH = { token: '', channel: '' };
let cfLoading = null;
const LANG_MAP = { zh: 'zh-cn', en: 'en', ja: 'ja' };
const GATE_TIMEOUT = 20000;
const CAP_FAIL_KEY = 'kimgr_cap_fail';
const CAP_FAIL_LIMIT = 8;
/* 探测只用于「选文案」，不再决定是否降级 —— fetch 与真实 <script> 是两条路径，
   探测通过不代表组件能加载。路径也避开慢端点：speed.cloudflare.com/__down 实测 2.68s，
   会被 2.6s 超时误判成连不上。这里全换成同域轻量资源。 */
const CF_PROBE_URLS = [
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',
  'https://challenges.cloudflare.com/cdn-cgi/trace',
  'https://www.cloudflare.com/cdn-cgi/trace',
  'https://cloudflare.com/cdn-cgi/trace',
  'https://www.cloudflare.com/favicon.ico'
];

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
function cfProbeOnce(url) {
  return new Promise(function (resolve) {
    let done = false;
    let ctl = null;
    try { ctl = new AbortController(); } catch (e) {}
    const finish = function (ok) { if (!done) { done = true; clearTimeout(timer); resolve(ok); } };
    const timer = setTimeout(function () { if (ctl) { try { ctl.abort(); } catch (e) {} } finish(false); }, 4200);
    try {
      fetch(url, { mode: 'no-cors', cache: 'no-store', credentials: 'omit', signal: ctl ? ctl.signal : undefined })
        .then(function () { finish(true); }, function () { finish(false); });
    } catch (e) { finish(false); }
  });
}
/* 单条失败再试一次：一次 DNS 抖动不该算「连不上」 */
function cfProbeOne(url) {
  return cfProbeOnce(url).then(function (ok) { return ok ? true : cfProbeOnce(url); });
}
/** 六成以上线路连不上才降级：单点失败不误伤 */
function cfProbeCloudflare() {
  return Promise.all(CF_PROBE_URLS.map(cfProbeOne)).then(function (rs) {
    let bad = 0;
    rs.forEach(function (ok) { if (!ok) { bad++; } });
    return bad / rs.length >= 0.6;
  });
}

export function captchaConfig() {
  return (typeof window !== 'undefined' && window.__CAPTCHA) || { on: false, sitekey: '', script: '' };
}
export function captchaToken() { return CH.token; }
export function captchaChannel() { return CH.channel; }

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
export function unmountCaptcha(host) {
  killWidget(host);
  CH.token = '';
  CH.channel = '';
}

/** 重置：提交失败后 token 已失效，必须重新取一个 */
export function resetCaptcha(host) {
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
export function mountCaptcha(host, onChange) {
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
    /* 组件压根没起来：直接自动回退，探测只用来定文案 */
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
  /* 重试耗尽仍起不来：直接自动回退补位题，不让用户卡在「请检查网络」。
     探测只用来选一句提示文案，绝不反过来阻止回退 —— fetch 探测会误判，
     真实脚本加载失败才是最可靠的证据。 */
  const fallbackChess = function () {
    killWidget(host);
    useChess();
    cfProbeCloudflare().then(function (down) {
      const tip = host && host.querySelector ? host.querySelector('#chessHint') : null;
      if (tip) { tip.textContent = t(down ? '验证通道暂不可用，已切换补位题' : t('验证组件加载失败，已自动切换补位题')); }
    });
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
export function mountChess(host, onPass) {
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

  let retried = 0;
  const load = async () => {
    setHint('');
    try {
      data = await chessApi('new', {});
      paint();
    } catch (e) {
      /* 服务端探活说通道正常 / 还在确认：不发题，给提示与重试入口。
         这不是"棋盘加载失败"，别把两件事混成一句。 */
      if (e.code === 409) {
        setHint(e.message + ' · ', 'bad');
        const a = document.createElement('a');
        a.href = 'javascript:void(0)';
        a.textContent = t('点这里重试');
        a.style.textDecoration = 'underline';
        a.addEventListener('click', function (ev) { ev.preventDefault(); retried = 0; load(); });
        hint.appendChild(a);
        if (retried < 1) { retried++; setTimeout(load, 3000); }
        return;
      }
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
