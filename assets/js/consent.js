/*!
 * consent.js —— 访问前同意闸门（用户协议 / 隐私政策 / Cookie 分类授权）
 * ------------------------------------------------------------
 * 法律依据：GDPR Art.4(11)、Art.7、Recital 32/42/43；ePrivacy 指令 Art.5(3)。
 *  - 同意必须是明确肯定行为：两个勾选项默认不勾，不预选（Recital 32）。
 *  - 拒绝与同意同样容易：拒绝按钮与同意按钮同级、同屏、均可点（Recital 42）。
 *  - 必要 Cookie 属于 ePrivacy Art.5(3) 豁免，不征询但明确告知；偏好 / 统计默认关。
 *  - 同意要可证明：凭证记录时间戳、政策版本、各分类取值（Recital 42）。
 *  - 撤回与给予同样容易：任何时刻可从设置重新打开（Art.7(3)）。
 *
 * 闸门语义：
 *  window.__Consent.ready()  —— 未同意前 Promise 不 resolve；app.js / monitor.js 在写
 *                                任何本地存储或发起统计上报之前必须 await 它。
 *  window.__Consent.open()   —— 重新打开（撤回 / 修改）。
 *  window.__Consent.state()  —— 当前凭证（只读副本）。
 */
(function () {
  'use strict';
  if (window.__Consent && window.__Consent.__v) { return; }

  var KEY = 'kimgr_consent';
  var POLICY = '2026-12-11';          /* 政策版本：正文变更时改这里，旧凭证自动失效 */
  var VERSION = 1;

  /* 三语文案：i18n.js 还没初始化，闸门必须自带。语言取 cookie > navigator > zh */
  var L = (function () {
    var lang = 'zh';
    try {
      var m = document.cookie.match(/(?:^|;\s*)kimgr_lang=([a-z]{2})/);
      if (m) { lang = m[1]; }
      else if (navigator.language) { lang = navigator.language.slice(0, 2).toLowerCase(); }
    } catch (e) {}
    return lang === 'en' ? 'en' : (lang === 'ja' ? 'ja' : 'zh');
  })();
  var D = {
    zh: {
      title: '使用条款与隐私选择',
      lead: '继续访问前，请先阅读并同意以下条款，并选择本站可以使用哪些 Cookie。',
      terms: '我已阅读并同意《用户协议》',
      priv: '我已阅读并同意《隐私政策》',
      needed: '必要',
      neededDesc: '会话、登录凭证与安全风控所必需。按 ePrivacy 指令第 5(3) 条豁免，始终启用，不可关闭。',
      pref: '偏好',
      prefDesc: '记住你选的界面风格、语言与显示偏好。关闭后每次访问都按默认值显示。',
      stat: '统计',
      statDesc: '匿名记录页面异常与加载耗时，帮助我们发现问题。关闭后本站不采集任何统计数据。',
      always: '始终启用',
      agree: '同意并继续',
      decline: '不同意，返回上一页',
      declineNote: '不同意将无法使用本站；我们会带你回到刚才的页面。',
      needBoth: '请先勾选《用户协议》与《隐私政策》',
      saved: '设置已保存',
      reopen: '隐私与 Cookie 设置',
      policyLink: '查看政策全文',
      backFail: '无法返回上一页。你仍可勾选同意后继续，或直接关闭本页面。'
    },
    en: {
      title: 'Terms and privacy choices',
      lead: 'Before continuing, please read and accept the terms below and choose which cookies this site may use.',
      terms: 'I have read and agree to the Terms of Use',
      priv: 'I have read and agree to the Privacy Policy',
      needed: 'Necessary',
      neededDesc: 'Required for sessions, sign-in and security. Exempt under ePrivacy Art. 5(3); always on and cannot be switched off.',
      pref: 'Preferences',
      prefDesc: 'Remembers your skin, language and display choices. If off, every visit starts from the defaults.',
      stat: 'Statistics',
      statDesc: 'Anonymous error and timing data that helps us find problems. If off, no statistics are collected.',
      always: 'Always on',
      agree: 'Agree and continue',
      decline: 'Disagree, go back',
      declineNote: 'Without agreement the site cannot be used; we will take you back to the previous page.',
      needBoth: 'Please accept both the Terms of Use and the Privacy Policy',
      saved: 'Settings saved',
      reopen: 'Privacy and cookie settings',
      policyLink: 'Read the full policies',
      backFail: 'There is no previous page to return to. You can still agree to continue, or simply close this page.'
    },
    ja: {
      title: '利用規約とプライバシーの選択',
      lead: '続ける前に、以下の規約をご確認のうえ同意し、本サイトが使用するCookieを選択してください。',
      terms: '利用規約を読み、同意します',
      priv: 'プライバシーポリシーを読み、同意します',
      needed: '必須',
      neededDesc: 'セッション、ログイン、セキュリティに必要です。ePrivacy指令第5(3)条の例外であり、常に有効で解除できません。',
      pref: '設定',
      prefDesc: 'テーマ、言語、表示設定を記憶します。オフの場合、毎回初期設定から始まります。',
      stat: '統計',
      statDesc: '問題の発見に役立つ匿名のエラー・速度情報です。オフの場合、統計情報は一切収集しません。',
      always: '常に有効',
      agree: '同意して続ける',
      decline: '同意せず戻る',
      declineNote: '同意がないと本サイトはご利用いただけません。前のページへ戻ります。',
      needBoth: '利用規約とプライバシーポリシーの両方に同意してください',
      saved: '設定を保存しました',
      reopen: 'プライバシーとCookieの設定',
      policyLink: '規約全文を見る',
      backFail: '戻る前のページがありません。同意して続けるか、このページを閉じてください。'
    }
  }[L];

  function read() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) { return null; }
      var v = JSON.parse(raw);
      if (!v || v.v !== VERSION || v.policy !== POLICY) { return null; }
      if (v.terms !== true || v.priv !== true) { return null; }
      return v;
    } catch (e) { return null; }
  }
  function write(pref, stat) {
    var v = {
      v: VERSION, policy: POLICY,
      terms: true, priv: true,
      cookie: { necessary: true, pref: !!pref, stat: !!stat },
      at: new Date().toISOString()
    };
    try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {}
    return v;
  }

  /* 阅读白名单：必须先能读到协议与隐私政策，才谈得上「同意」。
     带 read=1 的链接或三个文档页本身只读放行：不写凭证、不启动统计、不弹窗。 */
  var READ_DOCS = ['用户协议', '隐私政策', '关于'];
  function isReadDoc() {
    try {
      var u = new URL(location.href);
      if (u.searchParams.get('read') === '1') { return true; }
      /* 作者认领页：站外作者点链接进来，第一眼不该是条款弹窗。
         该页不写同意凭证、不启动统计，只做一次账号归属核验。 */
      if (/(^|\/)claim\/[0-9a-f]{32}/.test(decodeURIComponent(u.pathname))) { return true; }
      var p = decodeURIComponent(u.pathname + u.hash);
      return READ_DOCS.some(function (d) { return p.indexOf(d) >= 0; });
    } catch (e) { return false; }
  }
  var readonly = { readonly: true, terms: false, priv: false,
                   cookie: { necessary: true, pref: false, stat: false } };

  var current = read();
  var resolvers = [];
  var settled = !!current;
  var overlay = null;

  function finish(v) {
    current = v;
    settled = true;
    if (overlay && overlay.parentNode) { overlay.parentNode.removeChild(overlay); }
    overlay = null;
    resolvers.splice(0).forEach(function (r) { r(v); });
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) { n.className = cls; }
    if (text != null) { n.textContent = text; }
    return n;
  }

  /* 彩色饼干 SVG：曲奇底 + 三颗巧克力豆 + 屑点，纯内联无外链 */
  function cookieSvg() {
    return '<svg viewBox="0 0 96 96" width="76" height="76" aria-hidden="true" focusable="false">'
      + '<ellipse cx="48" cy="82" rx="30" ry="6" fill="rgba(92,58,30,.14)"/>'
      + '<path d="M48 10c11 0 20 4 27 11 7 7 11 16 11 27s-4 20-11 27c-7 7-16 11-27 11s-20-4-27-11C14 75 10 66 10 55s4-20 11-27C28 14 37 10 48 10Z" fill="#D9A05B" stroke="#B87C3D" stroke-width="2.5"/>'
      + '<path d="M48 16c9 0 17 3 23 9" fill="none" stroke="#EFC58C" stroke-width="4" stroke-linecap="round"/>'
      + '<circle cx="35" cy="38" r="8" fill="#6B4226"/><circle cx="61" cy="32" r="6.5" fill="#7A4C2A"/>'
      + '<circle cx="52" cy="58" r="9" fill="#5E3820"/><circle cx="29" cy="62" r="5" fill="#7A4C2A"/>'
      + '<circle cx="69" cy="57" r="4.5" fill="#6B4226"/>'
      + '<circle cx="32.5" cy="35" r="2.4" fill="#9A6B45"/><circle cx="59" cy="30" r="1.8" fill="#A97952"/>'
      + '<circle cx="49" cy="55" r="2.6" fill="#936440"/>'
      + '<circle cx="20" cy="48" r="2" fill="#B87C3D"/><circle cx="76" cy="44" r="1.8" fill="#B87C3D"/>'
      + '</svg>';
  }

  function row(label, desc, key, locked) {
    var wrap = el('label', 'cs-row');
    var left = el('span', 'cs-left');
    var t = el('span', 'cs-label', label);
    var d = el('span', 'cs-desc', desc);
    left.appendChild(t); left.appendChild(d);
    var right = el('span', 'cs-right');
    if (locked) {
      right.appendChild(el('span', 'cs-always', D.always));
    } else {
      var box = el('input');
      box.type = 'checkbox';
      box.className = 'cs-check';
      box.setAttribute('data-cat', key);
      right.appendChild(box);
    }
    wrap.appendChild(left); wrap.appendChild(right);
    return wrap;
  }

  function render() {
    if (overlay && overlay.parentNode) { return; }
    overlay = el('div', 'cs-overlay');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    var card = el('div', 'cs-card');

    var head = el('div', 'cs-head');
    var cookie = el('div', 'cs-cookie');
    cookie.innerHTML = cookieSvg();
    head.appendChild(cookie);
    var titles = el('div');
    titles.appendChild(el('h2', 'cs-title', D.title));
    titles.appendChild(el('p', 'cs-lead', D.lead));
    head.appendChild(titles);
    card.appendChild(head);

    var terms = el('label', 'cs-terms');
    var tBox = el('input'); tBox.type = 'checkbox'; tBox.className = 'cs-check'; tBox.id = 'csTerms';
    terms.appendChild(tBox);
    terms.appendChild(el('span', '', D.terms));
    var priv = el('label', 'cs-terms');
    var pBox = el('input'); pBox.type = 'checkbox'; pBox.className = 'cs-check'; pBox.id = 'csPriv';
    priv.appendChild(pBox);
    priv.appendChild(el('span', '', D.priv));
    card.appendChild(terms); card.appendChild(priv);

    var links = el('div', 'cs-links');
    var a1 = el('a', '', '《用户协议》'); a1.href = '/docs/用户协议?read=1'; a1.target = '_blank'; a1.rel = 'noopener';
    var a2 = el('a', '', '《隐私政策》'); a2.href = '/docs/隐私政策?read=1'; a2.target = '_blank'; a2.rel = 'noopener';
    links.appendChild(a1); links.appendChild(document.createTextNode(' · ')); links.appendChild(a2);
    links.appendChild(el('span', 'cs-muted', ' · ' + D.policyLink));
    card.appendChild(links);

    var cats = el('div', 'cs-cats');
    cats.appendChild(row(D.needed, D.neededDesc, 'necessary', true));
    cats.appendChild(row(D.pref, D.prefDesc, 'pref', false));
    cats.appendChild(row(D.stat, D.statDesc, 'stat', false));
    card.appendChild(cats);

    var note = el('div', 'cs-note', D.declineNote);
    card.appendChild(note);

    var btns = el('div', 'cs-btns');
    var no = el('button', 'cs-btn cs-no', D.decline); no.type = 'button';
    var yes = el('button', 'cs-btn cs-yes', D.agree); yes.type = 'button';
    btns.appendChild(no); btns.appendChild(yes);
    card.appendChild(btns);

    yes.addEventListener('click', function () {
      if (!tBox.checked || !pBox.checked) {
        note.textContent = D.needBoth;
        note.className = 'cs-note cs-bad';
        return;
      }
      var pref = false, stat = false;
      Array.prototype.forEach.call(card.querySelectorAll('input[data-cat]'), function (b) {
        if (b.getAttribute('data-cat') === 'pref') { pref = !!b.checked; }
        if (b.getAttribute('data-cat') === 'stat') { stat = !!b.checked; }
      });
      finish(write(pref, stat));
    });

    no.addEventListener('click', function () {
      /* 拒绝与同意同样容易：同级按钮，立即回退上一页 */
      try {
        if (history.length > 1) { history.back(); }
        else { note.textContent = D.backFail; note.className = 'cs-note cs-bad'; }
      } catch (e) { note.textContent = D.backFail; note.className = 'cs-note cs-bad'; }
    });

    overlay.appendChild(card);
    (document.body || document.documentElement).appendChild(overlay);
    setTimeout(function () { try { yes.focus(); } catch (e) {} }, 0);
  }

  function injectStyle() {
    if (document.getElementById('csStyle')) { return; }
    var s = document.createElement('style');
    s.id = 'csStyle';
    s.textContent = ''
      + '.cs-overlay{position:fixed;inset:0;z-index:2147483000;background:rgba(16,14,20,.62);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:18px;overflow:auto}'
      + '.cs-card{width:min(560px,100%);max-height:92vh;overflow:auto;background:#fff;color:#26232c;border-radius:20px;box-shadow:0 24px 70px -20px rgba(0,0,0,.45);padding:22px 22px 18px;font:14px/1.65 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}'
      + '.cs-head{display:flex;gap:14px;align-items:flex-start;margin-bottom:14px}'
      + '.cs-cookie{flex:0 0 76px;height:76px}'
      + '.cs-title{margin:2px 0 6px;font-size:19px;font-weight:800;letter-spacing:.2px}'
      + '.cs-lead{margin:0;color:#6b6573;font-size:13px}'
      + '.cs-terms{display:flex;gap:9px;align-items:flex-start;padding:8px 10px;border:1px solid #e8e4ee;border-radius:10px;margin-bottom:7px;cursor:pointer;background:#fcfbfe}'
      + '.cs-terms:hover{border-color:#cbb9ea}'
      + '.cs-check{width:17px;height:17px;margin-top:2px;accent-color:#7c4dff;flex:0 0 auto;cursor:pointer}'
      + '.cs-links{font-size:12px;color:#7c4dff;margin:2px 2px 14px}'
      + '.cs-links a{color:#7c4dff;text-decoration:none}'
      + '.cs-muted{color:#8b8593}'
      + '.cs-cats{border-top:1px solid #efecf4;padding-top:8px}'
      + '.cs-row{display:flex;gap:12px;align-items:flex-start;padding:9px 2px;border-bottom:1px solid #f4f1f8;cursor:default}'
      + '.cs-left{flex:1}'
      + '.cs-label{display:block;font-weight:700;font-size:13px}'
      + '.cs-desc{display:block;color:#777181;font-size:12px;margin-top:2px}'
      + '.cs-right{flex:0 0 auto;padding-top:2px}'
      + '.cs-always{font-size:11px;color:#4a9e68;background:#eaf7ef;border-radius:20px;padding:3px 9px;white-space:nowrap}'
      + '.cs-note{font-size:12px;color:#8b8593;margin:12px 2px 8px;min-height:17px}'
      + '.cs-bad{color:#c0392b;font-weight:600}'
      + '.cs-btns{display:flex;gap:10px}'
      + '.cs-btn{flex:1;padding:11px 12px;border-radius:11px;font-size:14px;font-weight:700;cursor:pointer;border:1px solid transparent;font-family:inherit}'
      + '.cs-yes{background:#7c4dff;color:#fff;border-color:#7c4dff}'
      + '.cs-yes:active{background:#6a3ee8}'
      + '.cs-no{background:#fff;color:#5b5570;border-color:#d9d3e6}'
      + '.cs-no:active{background:#f6f3fb}'
      + '@media(prefers-color-scheme:dark){'
      + '.cs-card{background:#211e29;color:#ece9f3}'
      + '.cs-lead,.cs-desc{color:#a8a2b5}'
      + '.cs-terms{background:#272330;border-color:#393345}'
      + '.cs-cats{border-color:#393345}.cs-row{border-color:#322d3e}'
      + '.cs-no{background:#2b2735;color:#d6cfeb;border-color:#453e57}'
      + '.cs-muted{color:#938ca3}'
      + '}'
      + '@media(max-width:420px){.cs-card{padding:18px 16px 15px}.cs-cookie{flex-basis:60px}.cs-cookie svg{width:60px;height:60px}}';
    (document.head || document.documentElement).appendChild(s);
  }

  /* 从文档页跳到站内其它页：只读态失效，补一次同意窗口 */
  window.addEventListener('hashchange', function () {
    if (!settled || !current || !current.readonly) { return; }
    if (isReadDoc()) { return; }
    current = null; settled = false;
    try { localStorage.removeItem(KEY); } catch (e) {}
    injectStyle(); render();
  });

  window.__Consent = {
    __v: VERSION,
    state: function () { return current ? JSON.parse(JSON.stringify(current)) : null; },
    ready: function () {
      if (settled) { return Promise.resolve(current); }
      if (isReadDoc()) { return Promise.resolve(readonly); }
      return new Promise(function (resolve) {
        resolvers.push(resolve);
        injectStyle();
        render();
      });
    },
    open: function () {
      injectStyle();
      current = null; settled = false;
      render();
    },
    policyVersion: POLICY
  };

  /* 有凭证就不弹；没有也不在这里自动弹 —— 由 app.js / monitor.js 各自 ready() 时弹，
     保证两个消费者看到同一份状态与同一张遮罩 */
})();
