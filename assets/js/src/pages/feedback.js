/**
 * 反馈页：提交反馈（公开/私密）；管理员视角为「回复反馈」
 */
import { api, state, esc, toast, dialog, btnLoading, userName, isAdminish, captchaFields } from '../core.js';
import { navigate } from '../router.js';

export async function renderFeedback(container) {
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
