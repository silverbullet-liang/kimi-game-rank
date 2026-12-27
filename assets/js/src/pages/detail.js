/**
 * 作品详情页：雷达图 + 六维明细 + 介绍 + 评论区
 */
import { api, state, esc, toast, dialog, btnLoading, userName, userHonours, isAdminish, isBlocked, captchaFields } from '../core.js';
import { UI_PAGE } from '../config.js';
import { setHeroDst } from '../transitions.js';
import { navigate } from '../router.js';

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

export async function renderDetail(container, ctx) {
  const id = parseInt((ctx.params && ctx.params.id) || '0', 10) || parseInt((ctx.sub || '0'), 10);
  if (!id) { container.innerHTML = '<div class="empty"><p>作品不存在</p></div>'; return; }

  container.innerHTML = '<div class="skeleton" style="height:220px"></div>';
  let d;
  try { d = await api('works', 'detail', { id: id }); }
  catch (e) { container.innerHTML = `<div class="empty"><p>${esc(e.message)}</p></div>`; return; }

  const sd = d.score_detail || {};
  container.innerHTML = `
    <div class="detail-head">
      <button class="back-btn glass-back" id="backBtn">${IC('action.back', 'ico-sm')}<span>${t('返回榜单')}</span></button>
    </div>

    <div class="card detail-hero">
      <div class="dh-head">
        <div class="dh-info">
          <div class="dh-title">${esc(d.title)}</div>
          <div class="rank-meta dh-meta">
            <span class="chip">${esc(d.category_name)}</span>
            <span class="meta-author">${IC('user.avatar', 'ico-xs')}<span>${esc(d.author)}</span>${userHonours(d.author)}</span>
          </div>
        </div>
        <div class="dh-rating-box">
          <span class="rating r-${esc(d.rating)}">${esc(d.rating)}</span>
          <span class="dh-rating-lb">${t('当前评级')}</span>
        </div>
      </div>

      <div class="vote-bar">
        <button type="button" class="btn vote-btn ${d.voted ? 'btn-ghost is-voted' : ''}" id="voteBtn">
          <span class="v-ico" aria-hidden="true"><span class="v-ico-a">${IC('action.like', 'ico-sm')}</span><span class="v-ico-b">${IC('action.like', 'ico-sm')}</span></span>
          <span class="v-txt">${d.voted ? '已点赞' : t('点赞作品')}</span>
        </button>
        <span class="vote-count-pill">${IC('action.like', 'ico-xs')}<span class="vote-pre">${t('共')}</span><b id="voteCount" data-num="${d.votes == null ? 0 : Number(d.votes)}">${d.votes == null ? 0 : Number(d.votes)}</b><span class="vote-unit">${t('票')}</span></span>
        <span class="vote-hint tiny">${t('计入「投票榜」 · 每人每作一票')}</span>
      </div>

      <div class="dh-divider"></div>

      <div class="score-overview">
        <div class="radar-wrap" id="radarWrap"></div>
        <div class="score-summary">
          <span class="ss-label">${t('综合总分')}</span>
          <div class="score-total ss-num">${IC('action.star', 'ico-sm')}<span id="heroTotalNum" data-num="0">${Number(d.total) || 0}</span></div>
          <span class="ss-scale tiny">${t('六维各 200 · 满分 1200')}</span>
          <span class="ss-peak-pill">${IC('action.star', 'ico-xs')}<span>${t('历史峰值')}</span><b>${Number(d.peak_score) || 0}</b></span>
        </div>
      </div>

      <div class="dim-grid dh-dims">
        ${DIMS.map((x, i) => {
          const v = Number(sd[x.k] || 0);
          const pct = Math.max(0, Math.min(100, Math.round(v / 200 * 100)));
          return `<div class="dim" style="--di:${i}"><div class="dim-head"><span class="k">${x.name}</span><span class="g">${gradeOf(v)}</span></div><div class="v">${v}</div><div class="dim-track"><i style="width:${pct}%"></i></div></div>`;
        }).join('')}
      </div>
      <div class="tiny dh-updated">${t('更新于')} ${esc(d.updated_at || '—')}</div>
    </div>

    ${((d.images && d.images.length) || d.cover) ? `
    <div class="card">
      <div class="card-title">
        ${IC('field.image')}
        <span>${t('作品预览')}</span>
      </div>
      <div class="shot-grid">
        ${(d.images && d.images.length ? d.images : [d.cover]).map((u, i) => `<button class="shot" data-i="${i}"><img src="${esc(u)}" alt="${t('预览图')} ${i + 1}" ${i === 0 ? 'loading="eager" fetchpriority="high"' : 'loading="lazy" fetchpriority="low"'} decoding="async" referrerpolicy="no-referrer" draggable="false"></button>`).join('')}
      </div>
      <div class="tiny" style="margin-top:8px">${t('点击图片可查看大图')}</div>
    </div>` : ''}

    <div class="card">
      <div class="card-title">
        ${IC('doc.features')}
        <span>${t('作品详情与介绍')}</span>
      </div>
      <p class="muted" style="white-space:pre-wrap">${esc(d.intro || t('暂无介绍'))}</p>
      ${d.link ? `<button class="btn-link" id="openLink" data-href="${esc(d.link)}">
        ${IC('action.external')}
        <span>${d.html_url ? t('打开作品（CDN 直链）') : t('查看作品分享链接')}</span>
      </button>
      <div class="link-actions">
        <button class="btn-ghost btn-sm" id="copyLink">${IC('action.copy', 'ico-sm')}<span>${t('复制链接')}</span></button>
        <button class="btn-ghost btn-sm" id="shareLink">${IC('action.share', 'ico-sm')}<span>${t('分享')}</span></button>
      </div>
      <div class="tiny" style="margin-top:6px;word-break:break-all">${esc(d.link)}</div>` : ''}
      <div class="tiny" style="margin-top:8px">${t('作品 ID')}：${esc(d.source_id || '')} · ${t('收录于')} ${esc(d.added_at || '')}</div>
    </div>

    <div class="card">
      <div class="card-title">${IC('action.comment')}<span>${t('评论区')}（<span id="cmtTotal">${d.comment_total}</span>）</span></div>
      <div class="comment-tip">
        ${IC('doc.community')}
        <span>${t('文明发言，共建良好社区')}</span>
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
  dfxTweenNum(container.querySelector('#heroTotalNum'), Number(d.total) || 0, 780);

  // 点赞
  const voteBtn = container.querySelector('#voteBtn');
  const voteNum = container.querySelector('#voteCount');

  /* 票数跟着结果即时更新：只改文字与类名，不重建按钮内 SVG（保留图标过渡动画） */
  function paintVote(r, fx) {
    const voted = !!r.voted;
    voteBtn.classList.toggle('btn-ghost', voted);
    voteBtn.classList.toggle('is-voted', voted);
    const txt = voteBtn.querySelector('.v-txt');
    if (txt) { txt.textContent = voted ? '已点赞' : t('点赞作品'); }
    if (voteNum) { dfxTweenNum(voteNum, Number(r.count || 0), fx ? 360 : 0); }
    if (fx && voted) {
      dfxReplayClass(voteBtn, 'vote-hit', 620);
      dfxBurst(voteBtn);
    }
  }

  voteBtn.addEventListener('click', async () => {
    if (!canPost()) { toast('登录后才能点赞', 'err'); return; }
    if (voteBtn.classList.contains('vote-pending')) { return; }
    const prevVoted = voteBtn.classList.contains('is-voted');
    const prevCount = voteNum ? (Number(voteNum.dataset.num) || 0) : 0;
    const isUndo = prevVoted;                                  // 已点赞时是取消，取消不需要验证
    const payload = { id: id };
    if (!isUndo) {
      const cap = await captchaFields(t('验证通过后自动提交点赞'));
      if (cap === null) { return; }                           // 用户取消：不投票
      Object.assign(payload, cap);
    }
    /* 乐观反馈：验证通过后立即动效与计数过渡，接口失败自动回滚 */
    voteBtn.classList.add('vote-pending');
    voteBtn.disabled = true;
    paintVote({ voted: !prevVoted, count: Math.max(0, prevCount + (prevVoted ? -1 : 1)) }, !prevVoted);
    try {
      const r = await api('works', 'vote', payload);
      paintVote(r, r.voted);
      toast(r.voted ? '已点赞' : t('已取消'));
    } catch (e) {
      paintVote({ voted: prevVoted, count: prevCount }, false);
      toast(e.message, 'err');
    } finally {
      voteBtn.classList.remove('vote-pending');
      voteBtn.disabled = false;
    }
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
  const W = 300, H = 276, cx = 150, cy = 140, R = 85;
  const n = 6;
  const angle = i => (-Math.PI / 2) + i * (2 * Math.PI / n);
  const pt = (i, r) => [cx + Math.cos(angle(i)) * r, cy + Math.sin(angle(i)) * r];

  let grid = '';
  [0.25, 0.5, 0.75, 1].forEach(f => {
    const pts = [];
    for (let i = 0; i < n; i++) { const p = pt(i, R * f); pts.push(p[0].toFixed(1) + ',' + p[1].toFixed(1)); }
    grid += `<polygon points="${pts.join(' ')}" fill="${f === 1 ? 'color-mix(in srgb, var(--accent) 5%, transparent)' : 'none'}" stroke="currentColor" stroke-opacity="${f === 1 ? 0.28 : 0.14}" stroke-width="1"/>`;
  });
  let spokes = '';
  for (let i = 0; i < n; i++) {
    const p = pt(i, R);
    spokes += `<line x1="${cx}" y1="${cy}" x2="${p[0].toFixed(1)}" y2="${p[1].toFixed(1)}" stroke="currentColor" stroke-opacity="0.14"/>`;
  }

  const dataPts = values.map((v, i) => {
    const r = R * Math.max(0.04, Math.min(1, v / 200));
    const p = pt(i, r);
    return p[0].toFixed(1) + ',' + p[1].toFixed(1);
  });

  let dots = '', labels = '';
  values.forEach((v, i) => {
    const r = R * Math.max(0.04, Math.min(1, v / 200));
    const p = pt(i, r);
    dots += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="6" fill="var(--accent)" fill-opacity=".16" class="radar-dot" style="--ri:${i}"/><circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3" fill="var(--accent)" stroke="rgba(255,255,255,.9)" stroke-width="1.2" class="radar-dot" style="--ri:${i}"/>`;
    const lp = pt(i, R + 23);
    const anchor = i === 0 || i === 3 ? 'middle' : (i === 1 || i === 2 ? 'start' : 'end');
    const dy = i === 0 ? '-3' : (i === 3 ? '11' : '4');
    labels += `<text x="${lp[0].toFixed(1)}" y="${lp[1].toFixed(1)}" dy="${dy}" text-anchor="${anchor}" class="radar-lb">${esc(DIMS[i] ? DIMS[i].name : '')}</text>`;
  });

  return `<svg viewBox="0 0 ${W} ${H}" class="radar-svg" role="img" aria-label="${t('六维评分雷达图')}" style="color:var(--text-3)">
    <g>${grid}${spokes}</g>
    <polygon points="${dataPts.join(' ')}" fill="color-mix(in srgb, var(--accent) 20%, transparent)" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round" class="radar-poly"/>
    ${dots}
    ${labels}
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
    if (btn.dataset.busy === '1') { return; }
    const numEl = btn.querySelector('.like-n');
    const wasLiked = btn.classList.contains('liked');
    const oldCount = numEl ? (Number(numEl.dataset.num !== undefined ? numEl.dataset.num : numEl.textContent) || 0) : 0;
    btn.dataset.busy = '1';
    btn.classList.add('liking');
    /* 乐观切换图标状态与计数；后端返回后按 liked / count 校准 */
    btn.classList.toggle('liked', !wasLiked);
    if (numEl) { dfxTweenNum(numEl, Math.max(0, oldCount + (wasLiked ? -1 : 1)), 280); }
    if (!wasLiked) { dfxReplayClass(btn, 'like-hit', 560); dfxBurst(btn); }
    try {
      const r = await api('comments', 'vote', { id: cid });
      btn.classList.toggle('liked', !!r.liked);
      if (numEl) { dfxTweenNum(numEl, Number(r.count || 0), 200); }
      if (r.liked && wasLiked) { dfxReplayClass(btn, 'like-hit', 560); }
    } catch (e) {
      btn.classList.toggle('liked', wasLiked);
      if (numEl) { dfxTweenNum(numEl, oldCount, 200); }
      toast(e.message, 'err');
    } finally {
      btn.dataset.busy = '0';
      btn.classList.remove('liking');
    }
  } else if (btn.dataset.act === 'unflag') {
    try {
      await api('comments', 'flag', { id: cid, on: 0 });
      const f = node.querySelector('.msg-flag'); if (f) { f.remove(); }
      toast('已取消标注');
    } catch (e) { toast(e.message, 'err'); }
  } else if (btn.dataset.act === 'del') {
    if (await dialog(t('删除评论'), t('确认删除这条评论吗？删除后会移入回收站，页面不再显示。'), t('删除'), { danger: true })) {
      node.classList.add('cmt-leave');
      await new Promise(r => setTimeout(r, 220));
      try { await api('comments', 'delete', { id: cid }); toast('已移入回收站'); ctx.refresh(false); }
      catch (e) { node.classList.remove('cmt-leave'); toast(e.message, 'err'); }
    }
  } else if (btn.dataset.act === 'block') {
    try {
      const r = await api('comments', 'block', { id: cid, on: btn.dataset.on === '1' ? 0 : 1 });
      toast(r.blocked ? '已屏蔽（折叠显示）' : t('已取消屏蔽'));
      ctx.refresh(false);
    } catch (e) { toast(e.message, 'err'); }
  } else if (btn.dataset.act === 'reply') {
    const text = await promptReply(btn.dataset.user || '');
    if (text) {
      const post = async () => {
        try {
          const rr = await api('comments', 'create', { work_id: ctx.workId, target_type: ctx.ttype, content: text, parent_id: cid }, { timeout: 30000 });
          toast('已回复');
          ctx.refresh(false, { newId: rr && Number(rr.id), unfoldParent: cid });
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

export async function renderComments(container, workId, targetType) {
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
        const res = await api('comments', 'create', { work_id: workId, target_type: ttype, content: v }, { timeout: 30000 });
        ta.value = ''; form.querySelector('#cmtCount').textContent = '0';
        dfxReplayClass(form, 'form-sent', 680);
        await refresh(false, { newId: res && Number(res.id) });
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

  function paint(opts) {
    opts = opts || {};
    const roots = st.roots;
    listBox.innerHTML = '';
    if (!roots.length) {
      listBox.innerHTML = '<div class="empty" style="padding:20px">' + IC('state.empty') + '<p>还没有评论，来抢沙发</p></div>';
      return;
    }
    if (opts && opts.unfoldParent) { unfolded[opts.unfoldParent] = true; }
    if (opts && opts.newId) {
      const idx = roots.findIndex(x => Number(x.id) === Number(opts.newId));
      if (idx >= 0 && idx >= st.shown) { st.shown = idx + 1; }
    }
    roots.slice(0, st.shown).forEach(c => {
      const thread = document.createElement('div');
      thread.className = 'cmt-thread';
      thread.dataset.tid = c.id;
      thread.appendChild(commentNode(c, workId, refresh, ttype));
      listBox.appendChild(thread);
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
          foldBtn.addEventListener('click', () => {
            open = !open; unfolded[c.id] = open; draw();
            wrap.classList.remove('replies-toggle-in'); void wrap.offsetWidth; wrap.classList.add('replies-toggle-in');
          });
          wrap.appendChild(foldBtn);
        }
      };
      draw();
      thread.appendChild(wrap);
    });
    if (st.shown < roots.length) {
      const more = document.createElement('button');
      more.className = 'btn-ghost btn-sm';
      more.style.cssText = 'width:100%;margin-top:8px';
      more.innerHTML = IC('action.more', 'ico-sm') + '<span>' + t('查看更多评论（还有 ') + (roots.length - st.shown) + t(' 条）') + '</span>';
      more.addEventListener('click', () => { st.shown = roots.length; paint(); });
      listBox.appendChild(more);
    }
    if (opts && (opts.newId || opts.unfoldParent)) {
      const cidWanted = opts.newId ? Number(opts.newId) : 0;
      let target = cidWanted ? listBox.querySelector('.comment[data-cid="' + cidWanted + '"]') : null;
      if (!target && opts.unfoldParent) {
        const parentNode = listBox.querySelector('.cmt-thread[data-tid="' + opts.unfoldParent + '"]');
        if (parentNode) {
          const subs = parentNode.querySelectorAll('.replies .comment');
          target = subs.length ? subs[subs.length - 1] : parentNode.querySelector('.comment');
        }
      }
      if (target) {
        target.classList.add('cmt-enter', 'cmt-flash');
        setTimeout(function () {
          try { target.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
        }, 60);
        setTimeout(function () { target.classList.remove('cmt-flash'); }, 2000);
      }
      const tot = container.querySelector('#cmtTotal');
      if (tot && opts.newId && !opts.unfoldParent) { dfxTweenNum(tot, st.total, 340); tot.dataset.num = String(st.total); }
    }
  }

  async function refresh(showSkeleton, opts) {
    opts = opts || {};
    if (showSkeleton) { listBox.innerHTML = '<div class="skeleton" style="height:44px"></div>'; }
    try {
      const d = await api('comments', 'list', { work_id: workId, target_type: ttype }, showSkeleton ? {} : { silent: true });
      st.roots = d.comments || [];
      st.total = Number(d.total || 0);
      if (st.shown < PAGE) { st.shown = PAGE; }
      paint(opts);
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

/* ---------- 细节动效工具（零外部依赖、一次性动画、播完自清理） ---------- */
function dfxTweenNum(el, to, dur) {
  if (!el) { return; }
  const target = Number(to) || 0;
  if (el._dfxRaf) { cancelAnimationFrame(el._dfxRaf); el._dfxRaf = null; }
  const from = el.dataset.num !== undefined ? (Number(el.dataset.num) || 0) : (parseInt(el.textContent, 10) || 0);
  el.dataset.num = String(target);
  if (from === target || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    el.textContent = String(target); return;
  }
  const t0 = performance.now(); const d = dur || 320;
  const step = function (now) {
    const k = Math.min(1, (now - t0) / d);
    const ease = 1 - Math.pow(1 - k, 3);
    el.textContent = String(Math.round(from + (target - from) * ease));
    if (k < 1) { el._dfxRaf = requestAnimationFrame(step); }
    else { el._dfxRaf = null; el.textContent = String(target); }
  };
  el._dfxRaf = requestAnimationFrame(step);
}

/** 一次性粒子飞散（挂在 body 上 fixed 定位，避免被卡片 overflow 裁切；不画扩散光环） */
function dfxBurst(anchor) {
  try {
    if (!anchor || !anchor.getBoundingClientRect) { return; }
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { return; }
    const r = anchor.getBoundingClientRect();
    const layer = document.createElement('div');
    layer.className = 'dfx-burst';
    layer.setAttribute('aria-hidden', 'true');
    layer.style.left = (r.left + r.width * 0.5) + 'px';
    layer.style.top = (r.top + Math.min(r.height * 0.5, 22)) + 'px';
    const cols = ['var(--accent)', '#f59e0b', 'var(--accent)', '#38bdf8', 'var(--accent)', '#f472b6', '#f59e0b', 'var(--accent)'];
    for (let i = 0; i < 8; i++) {
      const ang = (Math.PI * 2 * i) / 8 - Math.PI / 2 + (i % 2 ? 0.18 : -0.12);
      const dist = 26 + (i % 3) * 9;
      const dot = document.createElement('i');
      if (i % 3 === 1) { dot.className = 'sq'; }
      dot.style.setProperty('--dx', (Math.cos(ang) * dist).toFixed(1) + 'px');
      dot.style.setProperty('--dy', (Math.sin(ang) * dist - 8).toFixed(1) + 'px');
      dot.style.setProperty('--clr', cols[i]);
      layer.appendChild(dot);
    }
    document.body.appendChild(layer);
    setTimeout(function () { if (layer.parentNode) { layer.remove(); } }, 640);
  } catch (e) {}
}

function dfxReplayClass(el, cls, ms) {
  if (!el) { return; }
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
  setTimeout(function () { el.classList.remove(cls); }, ms || 700);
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
        <button type="button" data-act="like" class="cmt-like${c.liked ? ' liked' : ''}">${IC('action.like', 'ico-xs')}<span class="like-t">赞 <b class="like-n" data-num="${c.likes || 0}">${c.likes || 0}</b></span></button>
        ${canPost() ? `<button type="button" data-act="reply" data-user="${esc(c.username)}">${IC('action.reply', 'ico-xs')}<span>回复</span></button>` : ''}
        ${(c.mine || canModerate()) ? '<button type="button" data-act="del">' + IC('action.delete', 'ico-xs') + '<span>删除</span></button>' : ''}
        ${canModerate() ? `<button type="button" data-act="block" data-on="${c.blocked ? 1 : 0}">${IC(c.blocked ? 'action.unblock' : 'action.block', 'ico-xs')}<span>${c.blocked ? '取消屏蔽' : t('屏蔽')}</span></button>` : ''}
      </span>
    </span>`;

  return box;
}

function promptReply(toName) {
  return new Promise(resolve => {
    const scrim = document.getElementById('dialogScrim');
    const box = document.getElementById('dialog');
    box.className = 'dialog glass';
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
