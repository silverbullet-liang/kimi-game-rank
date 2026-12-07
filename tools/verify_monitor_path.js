/* 本地验证：monitor.js 的资源失败上报是否带出外部 CDN 域名（纯桩件，不联网） */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const jsdir = 'js', target = 'monitor.js';
const src = fs.readFileSync((() => { const a = path.join(__dirname, '..', 'assets', jsdir, target); return fs.existsSync(a) ? a : path.join(__dirname, '..', 'kimi-game-rank', 'assets', jsdir, target); })(), 'utf8');
const listeners = {};
const sent = [];
const win = {
  __MON_CFG__: { endpoint: '/api/monitor', interval: 999999, maxBatch: 999 },
  addEventListener: (t, f) => { (listeners[t] = listeners[t] || []).push(f); },
  navigator: { userAgent: 'Mozilla/5.0 Chrome/120' },
  location: { hostname: 'kimi-game-rank.de5.net', pathname: '/', search: '' },
  XMLHttpRequest: function () { this.open = () => {}; this.send = (b) => sent.push(b); }
};
function anchor() {
  return {
    set href(v) {
      const m = String(v).match(/^(https?:)?\/\/([^/]+)(\/[^?]*)/);
      this._host = m ? m[2] : '';
      this._path = m ? m[3] : String(v);
    },
    get hostname() { return this._host || ''; },
    get pathname() { return this._path || ''; }
  };
}
const doc = {
  createElement: (t) => t.toLowerCase() === 'a' ? anchor() : {},
  addEventListener: (t, f) => { (listeners['doc:' + t] = listeners['doc:' + t] || []).push(f); },
  visibilityState: 'visible',
  documentElement: { dataset: {} },
  body: { appendChild() {} },
  readyState: 'complete'
};
const ctx = {
  window: win, document: doc, navigator: win.navigator, location: win.location,
  console, setTimeout, clearTimeout, setInterval: () => 0, clearInterval,
  Date, Math, JSON, encodeURIComponent, String, Number, Object, Array, RegExp, Error,
  fetch: (u, o) => { sent.push(o && o.body); return Promise.resolve({ ok: true }); },
  XMLHttpRequest: function () { this.open = () => {}; this.send = (b) => sent.push(b); },
  localStorage: { getItem: () => null, setItem() {} },
  sessionStorage: { getItem: () => null, setItem() {} }
};
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(src, ctx);
const fire = (type, ev) => (listeners[type] || []).forEach((f) => f(ev));
const cases = [
  ['LINK', 'https://gcore.jsdelivr.net/npm/misans@5.0.0/lib/Normal/MiSansVF.min.css', 'gcore.jsdelivr.net/npm/misans@5.0.0/lib/Normal/MiSansVF.min.css'],
  ['SCRIPT', 'https://static.cloudflareinsights.com/beacon.min.js/vabc', 'static.cloudflareinsights.com/beacon.min.js/vabc'],
  ['SCRIPT', 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit', 'challenges.cloudflare.com/turnstile/v0/api.js'],
  ['SCRIPT', 'https://kimi-game-rank.de5.net/assets/js/app.js', '/assets/js/app.js']
];
cases.forEach(function (c) {
  fire('error', { target: { tagName: c[0], href: c[1] } });
});
if (!win.__mon || typeof win.__mon.flush !== 'function') { console.error('FAIL: monitor 未启动'); process.exit(1); }
win.__mon.flush(true);
const body = sent.filter(Boolean).join('\n');
let fail = 0;
cases.forEach(function (c) {
  const ok = body.indexOf(c[2]) >= 0;
  console.log((ok ? 'ok  ' : 'FAIL') + '  ' + c[2]);
  if (!ok) { fail++; }
});
console.log('失败 ' + fail + ' 项');
process.exit(fail ? 1 : 0);
