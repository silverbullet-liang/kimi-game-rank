/**
 * 鸣谢榜：把反馈清单换算成排名。
 *
 * 分数由服务端算（app/thanks.php），前端只负责画：
 *   前三名颁奖台（银左、金中、铜右，台阶高度不同），第四名起分数条列表。
 * 点任意一行展开该人报的条目。
 */
import { api, esc } from '../core.js';

const MEDAL = {
  gold: '<path d="M12 3.2l2.5 5.1 5.6.8-4.05 3.95.96 5.58L12 15.9l-5.01 2.63.96-5.58L3.9 9.1l5.6-.8L12 3.2z" '
      + 'fill="url(#mg)" stroke="#a3760a" stroke-width="1.1" stroke-linejoin="round"/>',
  silver: '<path d="M12 3.2l2.5 5.1 5.6.8-4.05 3.95.96 5.58L12 15.9l-5.01 2.63.96-5.58L3.9 9.1l5.6-.8L12 3.2z" '
      + 'fill="url(#ms)" stroke="#6f7a88" stroke-width="1.1" stroke-linejoin="round"/>',
  bronze: '<path d="M12 3.2l2.5 5.1 5.6.8-4.05 3.95.96 5.58L12 15.9l-5.01 2.63.96-5.58L3.9 9.1l5.6-.8L12 3.2z" '
      + 'fill="url(#mb)" stroke="#8a4f24" stroke-width="1.1" stroke-linejoin="round"/>'
};

function medalSvg(kind) {
  return `<svg viewBox="0 0 24 24" class="medal medal-${kind}" aria-hidden="true">
    <defs>
      <radialGradient id="mg" cx="0.34" cy="0.26" r="0.85">
        <stop offset="0" stop-color="#fff8d8"/><stop offset="0.45" stop-color="#e8b800"/>
        <stop offset="1" stop-color="#a3760a"/></radialGradient>
      <radialGradient id="ms" cx="0.34" cy="0.26" r="0.85">
        <stop offset="0" stop-color="#ffffff"/><stop offset="0.45" stop-color="#b9c3ce"/>
        <stop offset="1" stop-color="#6f7a88"/></radialGradient>
      <radialGradient id="mb" cx="0.34" cy="0.26" r="0.85">
        <stop offset="0" stop-color="#ffd9b5"/><stop offset="0.45" stop-color="#c47a3f"/>
        <stop offset="1" stop-color="#8a4f24"/></radialGradient>
    </defs>${MEDAL[kind]}</svg>`;
}

export async function renderThanks(container) {
  container.innerHTML = `
    <div class="card thanks-head">
      <div class="card-title">${t('鸣谢榜')}</div>
      <p class="muted thanks-lede">${t('这一榜只记一件事：谁先把这个站点的问题说出来。分数按条目数量与严重程度算，最高的那位固定 100 分，其余按比例折算。')}</p>
      <p class="tiny muted" id="thanksMeta">${t('数据加载中…')}</p>
    </div>
    <div id="thanksPodium"></div>
    <div id="thanksList"></div>
    <div class="card thanks-rule" id="thanksRule"></div>`;

  const podium = container.querySelector('#thanksPodium');
  const list = container.querySelector('#thanksList');
  const rule = container.querySelector('#thanksRule');
  const meta = container.querySelector('#thanksMeta');

  let d;
  try {
    d = await api('thanks', 'list');
  } catch (e) {
    meta.textContent = t('加载失败：') + e.message;
    return;
  }

  const people = (d.people || []).slice();
  /* 数字不进词条：中英日语序都是「数字 + 名词」 */
  meta.textContent = people.length + ' ' + t('位反馈者') + ' · ' + (d.total || 0) + ' ' + t('条反馈');
  rule.innerHTML = `
    <div class="card-title" style="font-size:15px">${t('分数怎么来的')}</div>
    <div class="thanks-weights">
      <span><b>P1</b> 5 ${t('分')}</span><span><b>P2</b> 3 ${t('分')}</span>
      <span><b>P3</b> 1.5 ${t('分')}</span><span><b>P4</b> 0.5 ${t('分')}</span>
      <span>${t('质询与待定')} 1 ${t('分')}</span>
    </div>
    <p class="tiny muted" style="margin:8px 0 0">${t('每人把条目权重相加；最高的那位固定 100 分，其余 = 自己的权重 ÷ 最高权重 × 100，保留一位小数。站长本人自提的条目不进榜。')}</p>`;

  const top = people.slice(0, 3);
  const rest = people.slice(3);

  if (top.length) {
    /* 颁奖台：第 2 名在左、第 1 名居中、第 3 名在右；人少于三人时按实际位置排 */
    const order = [top[1], top[0], top[2]].filter(Boolean);
    const kind = p => (p.rank === 1 ? 'gold' : (p.rank === 2 ? 'silver' : 'bronze'));
    podium.innerHTML = `<div class="podium">${order.map(p => `
      <div class="pod pod-${p.rank}">
        <div class="pod-medal">${medalSvg(kind(p))}</div>
        <div class="pod-name">${esc(p.name)}</div>
        <div class="pod-score">${p.score}<span class="pod-unit">${t('分')}</span></div>
        <div class="pod-base"><span class="pod-rank">${p.rank}</span>
          <span class="pod-count">${p.count} ${t('条')}</span></div>
      </div>`).join('')}</div>`;
  }

  function rowHtml(p) {
    const w = Math.max(2, Math.min(100, Number(p.score) || 0));
    return `<div class="thanks-item" data-key="${esc(p.key)}">
      <div class="thanks-line">
        <span class="tr-rank">${p.rank}</span>
        <span class="tr-name">${esc(p.name)}</span>
        <span class="tr-bar"><i style="width:${w}%"></i></span>
        <span class="tr-score">${p.score}</span>
        <span class="tr-count">${p.count} ${t('条')}</span>
        <span class="tr-caret" aria-hidden="true">›</span>
      </div>
      <div class="thanks-detail" hidden></div>
    </div>`;
  }

  list.innerHTML = `<div class="card thanks-list">${rest.map(rowHtml).join('') || ''}</div>`;

  /* 前三名也能点开看明细：把颁奖台三项并入同一个委托处理 */
  const byKey = {};
  people.forEach(p => { byKey[p.key] = p; });

  /* 监听绑在本次新建的节点上：container 是长期存在的，绑它会每次进页面累加一次 */
  function onPick(e) {
    const item = e.target.closest('.thanks-item');
    if (item) {
      const p = byKey[item.dataset.key];
      const box = item.querySelector('.thanks-detail');
      if (!p || !box) { return; }
      if (!box.hidden) { box.hidden = true; item.classList.remove('open'); return; }
      box.innerHTML = (p.items || []).map(it =>
        `<div class="thanks-sub"><span class="sub-id">${esc(it.id)}</span>
          <span class="sub-title">${esc(it.title)}</span>
          <span class="sub-sev">${esc(it.sev)}</span></div>`).join('');
      box.hidden = false;
      item.classList.add('open');
      return;
    }
    const pod = e.target.closest('.pod');
    if (pod) {
      /* 已展开过：只切换显隐，不再重建（否则会一直叠新的块） */
      const exist = pod.querySelector('.pod-detail');
      if (exist) { exist.hidden = !exist.hidden; return; }
      const nameEl = pod.querySelector('.pod-name');
      const p = people.find(x => x.name === (nameEl ? nameEl.textContent : ''));
      if (!p) { return; }
      const box = document.createElement('div');
      box.className = 'pod-detail';
      box.innerHTML = (p.items || []).map(it =>
        `<div class="thanks-sub"><span class="sub-id">${esc(it.id)}</span>
          <span class="sub-title">${esc(it.title)}</span>
          <span class="sub-sev">${esc(it.sev)}</span></div>`).join('');
      pod.appendChild(box);
    }
  }
  list.addEventListener('click', onPick);
  podium.addEventListener('click', onPick);
}
