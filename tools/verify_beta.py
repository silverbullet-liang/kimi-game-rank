#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""离线自检：内测邀请码 / 改名门禁 / 主题单一层

用法：python3 tools/verify_beta.py
不连库、不联网，只校验源码关键结构是否齐备、顺序是否正确。
"""
import io
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ok = 0
bad = 0


def read(rel):
    with io.open(os.path.join(ROOT, rel), encoding='utf-8') as f:
        return f.read()


def ck(name, cond, extra=''):
    global ok, bad
    if cond:
        ok += 1
        print('  ok   ' + name)
    else:
        bad += 1
        print('  FAIL ' + name + ('  ' + extra if extra else ''))


beta = read('app/beta.php')
for fn in ('beta_kinds', 'beta_kind_code', 'beta_code_rand', 'beta_code_new',
           'beta_invite_create', 'beta_invite_list', 'beta_invite_del',
           'beta_invite_check', 'beta_invite_consume'):
    ck('beta.php 定义 ' + fn, ('function ' + fn + '(') in beta)

ck('码长固定 12', "define('BETA_CODE_LEN', 12)" in beta)
ck('字符集为 62 个（数字+大小写字母）', "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz" in beta)
ck('核销用带条件的原子更新', 'uses_used < uses_total' in beta)
ck('核销有分配账号校验', "$row['uid'] > 0 && (int)$row['uid'] !== $uid" in beta)
ck('列表输出剩余次数', "'left'       => max(0, $total_n - $used_n)" in beta)
ck('列表标记已注销账号', "user_gone" in beta)

auth_api = read('api/auth.php')
m_case = re.search(r"case 'rename': \{(.*?)\n    \}", auth_api, re.S)
ck('api/auth.php 有 rename 分支', m_case is not None)
if m_case:
    body = m_case.group(1)
    ck('rename 先校验后核销', body.index('user_rename_check') < body.index('beta_invite_consume'))
    ck('rename 核销后才落库', body.index('beta_invite_consume') < body.index('user_rename_apply'))
    ck('rename 对存量不合规用户名免码', 'beta_rename_need' in body and 'badname' in read('app/beta.php'))
    ck('rename 管理员免码', "fail(428, '请先填写邀请码')" in body and 'admin' in read('app/beta.php'))
ck('rename 的 uid 取自真实用户行（管理员令牌里是 0）', 'current_user_row()' in body)
ck('rename 固化 admin_user_id', "setting_set('admin_user_id'" in body)

chess = read('api/chess.php')
ck('五子棋不再用探活否决降级', "fail(409, '人机验证通道正常" not in chess)

cap = read('assets/js/src/captcha.js')
ck('超时区分「组件已渲染」与「没起来」', 'const mounted = !!host.__cfWidget;' in cap)
ck('已渲染时只给手动切换入口', '换成补位题' in cap)

auth = read('app/auth.php')
ck('auth.php 拆出 user_rename_check', 'function user_rename_check(' in auth)
ck('auth.php 拆出 user_rename_apply', 'function user_rename_apply(' in auth)
ck('auth.php 仍保留 user_rename_self 包装', 'function user_rename_self(' in auth)

adm = read('api/admin.php')
for act in ('beta_list', 'beta_create', 'beta_del'):
    ck('admin.php 有 ' + act, ("case '%s':" % act) in adm)
ck('副管理员可用邀请码动作', "'beta_list', 'beta_create', 'beta_del'" in adm)

mig = read('app/migrate.php')
ck('SCHEMA_VERSION = 59', "define('SCHEMA_VERSION', 59)" in mig)
ck('v58 建 beta_invites', "CREATE TABLE IF NOT EXISTS `beta_invites`" in mig)

ck('schema.sql 含 beta_invites', 'CREATE TABLE IF NOT EXISTS `beta_invites`' in read('sql/schema.sql'))
ck('bootstrap 载入 beta.php', "app/beta.php" in read('app/bootstrap.php'))

panel = read('assets/js/src/pages/panel.js')
ck('panel 定义 betaBlock', 'function betaBlock()' in panel)
ck('panel 定义 bindBeta', 'function bindBeta(container)' in panel)
ck('主管理员布局含邀请码区块', panel.count('${betaBlock()}') == 2, 'count=%d' % panel.count('${betaBlock()}'))
ck('公共区绑定 bindBeta', 'bindBeta(container);' in panel)

mine = read('assets/js/src/pages/mine.js')
ck('我的页有改名按钮', 'id="renameBtn"' in mine)
ck('改名走 auth/rename', "api('auth', 'rename'" in mine)
ck('被要求邀请码时二次重试', '邀请码' in mine and 'code: c' in mine)

# ---------- 主题单一层 ----------
tj = read('assets/js/src/theme-json.js')
ck('theme-json 定义 serverLayerActive', 'function serverLayerActive()' in tj)
ck('theme-json 定义 clearServerLayer', 'function clearServerLayer()' in tj)
m_clear = re.search(r'function clear\(\) \{(.*?)\n\}', tj, re.S)
ck('clear() 先清服务端层', bool(m_clear) and m_clear.group(1).strip().startswith('clearServerLayer();'))
m_restore = re.search(r'function restoreThemeJson\(\) \{(.*?)\n\}', tj, re.S)
ck('恢复本机主题前检查服务端层', bool(m_restore) and 'serverLayerActive()' in m_restore.group(1))

app = read('assets/js/src/app.js')
m_sync = re.search(r'async function syncCloudTheme\(\) \{(.*?)\n\}', app, re.S)
ck('云端主题在节日层生效时跳过', bool(m_sync) and "dataset.festival === '1'" in m_sync.group(1))
ck('皮肤 cookie 回写有节日守卫', "cur !== want && document.documentElement.dataset.festival !== '1'" in app)

th = read('assets/js/src/theme.js')
m_acc = re.search(r"const \{ h, s, l \} = hexToHsl\(a\);(.*?)\n\n", th, re.S)
ck("applyTheme 在节日层生效时不覆写主色", bool(m_acc) and "dataset.festival !== '1'" in m_acc.group(1))

print('\n通过 %d，失败 %d' % (ok, bad))
sys.exit(0 if bad == 0 else 1)
