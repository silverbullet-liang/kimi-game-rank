import { api, state, esc, t, toast, btnLoading } from '../core.js';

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
export async function renderClaim(container, ctx) {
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
