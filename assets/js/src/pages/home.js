/**
 * 首页：个性化推流（研发中预告）
 * 功能正在研发中，先提供玻璃拟态预告页与通往榜单 / 对话的快捷入口。
 */
import { api, state, esc, toast } from '../core.js';
import { t } from '../i18n.js';
import { IC } from '../icons.js';
import { navigate } from '../router.js';

export async function renderHome(container, ctx) {
  const feats = [
    { ic: IC('action.like', 'ico-sm'), t: t('口味偏好匹配'), d: t('结合你的投票、收藏与浏览偏好，优先推你更感兴趣的作品类型') },
    { ic: IC('nav.feed', 'ico-sm'), t: t('新作好作发现'), d: t('把刚收录的高潜力新作和口碑上升中的作品推到前面，不再只看总榜头部') },
    { ic: IC('nav.mine', 'ico-sm'), t: t('越刷越懂你'), d: t('后续支持按游戏、工具、文学、二创等分类微调你的推荐权重') },
  ];

  container.innerHTML = `
    <div class="card feed-hero glass-hero">
      <div class="feed-top">
        <div class="feed-logo">${IC('nav.feed')}</div>
        <span class="dev-pill"><i class="dev-dot" aria-hidden="true"></i><span>${t('研发中')}</span></span>
      </div>
      <div class="feed-title">${t('个性化推流')}</div>
      <p class="feed-desc">${t('让首页不只呈现一份固定榜单，而是根据你的喜好，把最对你胃口的好作品推到眼前。这项功能正在全力研发中，先向大家开放这个预告页面。')}</p>
      <div class="feed-actions">
        <button type="button" class="btn" id="homeGoRank">${IC('tab.rank', 'ico-sm')}<span>${t('先去逛逛榜单')}</span></button>
        <button type="button" class="btn-ghost" id="homeGoChat">${IC('tab.chat', 'ico-sm')}<span>${t('去对话看看')}</span></button>
      </div>
    </div>

    <div class="card feed-plan-card">
      <div class="card-title">${IC('doc.features')}<span>${t('推流能力规划')}</span><span class="feed-plan-tag">${t('预告')}</span></div>
      <div class="feed-feats">
        ${feats.map((f, i) => `<div class="feed-feat" style="--fi:${i}">
          <span class="feed-feat-ic">${f.ic}</span>
          <div class="feed-feat-tx"><div class="k">${esc(f.t)}</div><div class="d">${esc(f.d)}</div></div>
        </div>`).join('')}
      </div>
      <p class="tiny muted feed-note">${t('研发期间，首页会保持预告状态。完整排行榜、搜索与六维评分已在「榜单」中正常开放，欢迎先去体验刚升级的详情页与互动动效。')}</p>
    </div>
  `;

  const gr = container.querySelector('#homeGoRank');
  if (gr) gr.addEventListener('click', () => navigate('#/rank'));
  const gc = container.querySelector('#homeGoChat');
  if (gc) gc.addEventListener('click', () => navigate('#/chat'));
}
