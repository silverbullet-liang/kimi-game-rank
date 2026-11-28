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
 * 校验一律由服务端向 Turnstile 复核，前端说了不算。
 */
import { I18N } from './i18n.js';

const CH = { token: '', channel: '' };
let cfLoading = null;
const LANG_MAP = { zh: 'zh-cn', en: 'en', ja: 'ja' };
const GATE_TIMEOUT = 20000;

export function captchaConfig() {
  return (typeof window !== 'undefined' && window.__CAPTCHA) || { on: false, sitekey: '', script: '' };
}
export function captchaToken() { return CH.token; }
export function captchaChannel() { return CH.channel; }

function loadTurnstile(src) {
  if (window.turnstile) { return Promise.resolve(true); }
  if (cfLoading) { return cfLoading; }
  cfLoading = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.defer = true;
    s.onload = () => resolve(true);
    s.onerror = () => { cfLoading = null; reject(new Error('load-failed')); };
    document.head.appendChild(s);
  });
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

  /* 超时兜底：网络或浏览器把组件拦下时 callback 永不触发，别让用户干等 */
  host.__capTimer = setTimeout(function () {
    if (!CH.token) {
      showRetry(host, t('验证组件没有响应，可能是网络或浏览器拦截'));
    }
  }, GATE_TIMEOUT);

  loadTurnstile(cfg.script).then(() => {
    if (!window.turnstile) {
      showRetry(host, t('验证组件加载失败，请检查网络'));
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
          cb(token, 'turnstile');
        },
        'expired-callback': () => { if (hint) { hint.textContent = t('验证已过期，请重新验证'); } cb('', ''); },
        'timeout-callback': () => { if (hint) { hint.textContent = t('验证超时，请重新验证'); } cb('', ''); },
        'error-callback': () => { showRetry(host, t('验证没能完成')); cb('', ''); }
      });
      if (hint) { hint.textContent = ''; }
    } catch (e) {
      /* 同一 slot 重复 render 会抛错：清掉重来一次 */
      killWidget(host);
      host.dataset.cfMounted = '1';
      showRetry(host, t('验证组件没能启动'));
    }
  }).catch(() => {
    showRetry(host, t('验证组件加载失败，请检查网络'));
  });
}
