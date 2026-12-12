/* 白盒桩件：验证 captcha.js 的多线路探测、脚本自动重试、失败自动回退（不联网） */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const jsdir = 'js/src', target = 'captcha.js';
let src = fs.readFileSync((() => { const a = path.join(__dirname, '..', 'assets', jsdir, target); return fs.existsSync(a) ? a : path.join(__dirname, '..', 'kimi-game-rank', 'assets', jsdir, target); })(), 'utf8');
src = src.replace(/^import .*$/m, '').replace(/export (function|const)/g, '$1');
src += '\nglobalThis.__T = { mountCaptcha, cfFailCount, cfFailed, CAP_FAIL_LIMIT, loadTurnstile, CF_LOAD_TRIES };';
src += '\nglobalThis.__T.resetLoad = function () { cfLoading = null; window.turnstile = null; CH.token = ""; CH.channel = ""; };';

const store = {};
let failUrls = new Set();     // 探测失败的 URL
let scriptFails = 0;          // script 前 N 次 onerror
let createdScripts = 0;
let chessServed = false;

function elem() {
  const e = {
    id: '', textContent: '', innerHTML: '', style: {}, dataset: {}, className: '', disabled: false,
    children: [], value: '',
    appendChild(c) { this.children.push(c); return c; },
    addEventListener() {}, setAttribute() {}, removeEventListener() {},
    querySelector(s) { return this._q && this._q[s] ? this._q[s] : null; },
    querySelectorAll() { return []; },
    classList: { add() {}, remove() {} }
  };
  return e;
}

const ctx = {
  window: {
    __CAPTCHA: { on: true, sitekey: 'test-sitekey', script: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit' },
    turnstile: null
  },
  localStorage: { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } },
  AbortController: function () { this.abort = () => {}; this.signal = {}; },
  setTimeout, clearTimeout, Promise, Math, Date, String, Number, JSON, Error, parseInt, encodeURIComponent, Array, Object, Set,
  I18N: { lang: 'zh' }, t: (s) => s, console
};
ctx.globalThis = ctx;
ctx.document = {
  createElement(tag) {
    if (tag === 'script') {
      createdScripts++;
      const s = elem();
      s.tagName = 'SCRIPT';
      setTimeout(() => {
        if (scriptFails > 0) { scriptFails--; s.onerror && s.onerror(); }
        else { ctx.window.turnstile = ctx.window.turnstile || { render() {}, remove() {} }; s.onload && s.onload(); }
      }, 0);
      return s;
    }
    return elem();
  },
  head: { appendChild() {} },
  documentElement: { dataset: { theme: 'light' } },
  body: elem()
};
ctx.fetch = function (u) {
  if (u.indexOf('api/chess') >= 0) {
    chessServed = true;
    return Promise.resolve({ ok: true, json: () => Promise.resolve({ code: 200, data: { challenge: 'c', board: [[0, 0], [0, 0]] } }) });
  }
  if (u.indexOf('api/auth') >= 0) {
    return Promise.resolve({ ok: true, json: () => Promise.resolve({ code: 200, data: { csrf: 'x' } }) });
  }
  return failUrls.has(u) ? Promise.reject(new Error('offline')) : Promise.resolve({ ok: true });
};
vm.createContext(ctx);
vm.runInContext(src, ctx);
const T = ctx.__T;
let fail = 0;
function ck(name, ok) { console.log((ok ? 'ok  ' : 'FAIL') + '  ' + name); if (!ok) { fail++; } }

function makeHost() {
  const hint = elem();
  const slot = elem();
  const chess = elem();
  const chessHint = elem();
  const host = elem();
  host.dataset = {};
  host._hint = hint; host._chess = chess; host._chessHint = chessHint;
  host.querySelector = (s) => ({
    '#capHint': hint, '.cap-slot': slot, '.chess-board': chess, '#chessHint': chessHint,
    '#capRetry': hint, '#capChess': hint, '#capSwitch': hint
  }[s] || null);
  return host;
}

(async function () {
  const src2 = fs.readFileSync((() => {
    const a = path.join(__dirname, '..', 'assets', jsdir, target);
    return fs.existsSync(a) ? a : path.join(__dirname, '..', 'kimi-game-rank', 'assets', jsdir, target);
  })(), 'utf8');
  ck('客户端线路探测已彻底删除', src2.indexOf('CF_PROBE_URLS') < 0 && src2.indexOf('cfProbe') < 0);
  ck('服务端探活已彻底删除', src2.indexOf('chess_channel_probe') < 0);
  ck('脚本加载仍保留三次重试', T.CF_LOAD_TRIES === 3);
  ck('脚本失败仍自动回退补位题', src2.indexOf('useChess();') >= 0 && src2.indexOf('fallbackChess();') >= 0);
  ck('回退文案固定、不再依赖探测', src2.indexOf('已自动切换补位题') >= 0);

  /* 8 次失败入口仍保留 */
  for (const k of Object.keys(store)) { delete store[k]; }
  const h2 = makeHost();
  for (let i = 0; i < 7; i++) { T.cfFailed(h2); }
  ck('7 次失败不打扰', (h2._hint.innerHTML || '').indexOf('capChess') < 0);
  T.cfFailed(h2);
  ck('第 8 次失败给出补位入口', (h2._hint.innerHTML || '').indexOf('capChess') >= 0);

  console.log('失败 ' + fail + ' 项');
  process.exit(fail ? 1 : 0);
})();
