/* 白盒桩件：验证 captcha.js 的多线路降级阈值与 8 次失败入口（不联网） */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const jsdir = 'js/src', target = 'captcha.js';
let src = fs.readFileSync((() => { const a = path.join(__dirname, '..', 'assets', jsdir, target); return fs.existsSync(a) ? a : path.join(__dirname, '..', 'kimi-game-rank', 'assets', jsdir, target); })(), 'utf8');
src = src.replace(/^import .*$/m, '').replace(/export (function|const)/g, '$1');
src += '\nglobalThis.__T = { mountCaptcha, cfProbeCloudflare, cfFailCount, cfFailed, CF_PROBE_URLS, CAP_FAIL_LIMIT };';

let failMode = 'all-down';      // all-down | all-up
function makeFetch() {
  return function (url) {
    const down = failMode === 'all-down' ? true : false;
    return down ? Promise.reject(new Error('offline')) : Promise.resolve({ ok: true });
  };
}
const store = {};
const hints = [];
function makeHost() {
  const hint = { id: 'capHint', textContent: '', innerHTML: '', querySelector: (s) => s === '#capHint' ? hint : null };
  const slot = { className: 'cap-slot' };
  const host = {
    dataset: {}, innerHTML: '', __onCfToken: null,
    querySelector: (s) => (s === '#capHint' ? hint : (s === '.cap-slot' ? slot : null)),
    appendChild() {}
  };
  host._hint = hint;
  hints.push(hint);
  return host;
}
const ctx = {
  window: {
    __CAPTCHA: { on: true, sitekey: 'test-sitekey', script: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit' },
    turnstile: null
  },
  document: {
    createElement: () => ({ style: {}, addEventListener() {} }),
    head: { appendChild(s) { setTimeout(() => s.onload && s.onload(), 0); } }
  },
  localStorage: { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } },
  fetch: makeFetch(), AbortController: function () { this.abort = () => {}; this.signal = {}; },
  setTimeout, clearTimeout, Promise, Math, Date, String, Number, JSON, Error, parseInt, encodeURIComponent,
  I18N: { lang: 'zh' }, t: (s) => s, console
};
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(src, ctx);
const T = ctx.__T;
let fail = 0;
function ck(name, ok) { console.log((ok ? 'ok  ' : 'FAIL') + '  ' + name); if (!ok) { fail++; } }

(async function () {
  ck('探测线路为五条独立地址', T.CF_PROBE_URLS.length === 5);

  failMode = 'all-down';
  ck('全部连不上 → 判定可降级', await T.cfProbeCloudflare() === true);

  failMode = 'all-up';
  ck('全部连通 → 不降级', await T.cfProbeCloudflare() === false);

  /* 3/5 失败：刚好六成，应降级；2/5 失败：四成，不降级 */
  let n = 0;
  ctx.fetch = (u) => (++n <= 3 ? Promise.reject(new Error('x')) : Promise.resolve({ ok: true }));
  ck('3/5 失败触发降级', await T.cfProbeCloudflare() === true);
  n = 0;
  ctx.fetch = (u) => (++n <= 2 ? Promise.reject(new Error('x')) : Promise.resolve({ ok: true }));
  ck('2/5 失败不触发降级', await T.cfProbeCloudflare() === false);

  /* 8 次失败后出现补位入口 */
  for (const k of Object.keys(store)) { delete store[k]; }
  const host = makeHost();
  for (let i = 0; i < 7; i++) { T.cfFailed(host); }
  ck('7 次失败不打扰', host._hint.innerHTML.indexOf('capChess') < 0);
  T.cfFailed(host);
  ck('第 8 次失败给出补位入口', host._hint.innerHTML.indexOf('capChess') >= 0);
  ck('计数达到阈值', T.cfFailCount() === 8 && T.CAP_FAIL_LIMIT === 8);

  console.log('失败 ' + fail + ' 项');
  process.exit(fail ? 1 : 0);
})();
