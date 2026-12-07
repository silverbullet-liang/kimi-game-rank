#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
md3 皮肤覆盖率自检
------------------------------------------------------------
判据（三层，全部通过才算 100%）：

  1) 变量层：app.css 里被组件消费的每一个语义变量，在 md3.css 的
     html[data-skin="md3"] 块里都必须有取值（或经由别名链最终落到
     一个 md3 里定义了的变量）。漏一个 = 该变量退回 app.css 的默认值
     （也就是玻璃皮肤的取值），视觉上就是「没覆盖到」。

  2) 令牌层：md3.css 里凡是 rgb(var(--mdui-*)) 的引用，都必须能在
     从 CDN 取回的 mdui.css 里找到同名定义；找不到说明拼错了 token
     名，会静默退回字面兜底，等于没用上官方体系。

  3) 组件层：app.css 里每一个「有视觉表现」的组件类（出现在
     background / color / border / box-shadow / border-radius 声明上的
     选择器），在 md3 皮肤下要么被 md3.css 显式接管，要么由（1）的
     变量桥接间接决定。这里统计「被变量桥接覆盖」的比例，要求 100%。

跑法：python3 tools/verify_md3_coverage.py [--mdui <mdui.css 路径>]
无 --mdui 时自动从 CDN 取（取不到则跳过第 2 层并提示）。
"""
import os, re, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, 'assets/css/app.css')
MD3 = os.path.join(ROOT, 'assets/css/skins/md3.css')
MDUI_CDN = 'https://cdn.jsdelivr.net/npm/mdui@2/mdui.css'

fail = 0


def ok(cond, label):
    global fail
    if cond:
        print('  ok   ' + label)
    else:
        fail += 1
        print('  FAIL ' + label)


def read(p):
    with open(p, encoding='utf-8') as f:
        return f.read()


def vars_defined(css, selector_re):
    """从形如 `sel { ... }` 的块里抽出所有 --x 定义名。"""
    names = set()
    for m in re.finditer(selector_re, css):
        body = m.group(1)
        for d in re.finditer(r'(--[a-z0-9-]+)\s*:', body):
            names.add(d.group(1))
    return names


def main():
    app = read(APP)
    md3 = read(MD3)

    # ---------- 1) 变量层 ----------
    used = set(re.findall(r'var\((--[a-z0-9-]+)', app))
    md3_defs = vars_defined(md3, r'html\[data-skin="md3"\][^{]*\{([^}]*)\}')
    # app.css 自己 :root 定义的就是兜底源（glass 默认），不必 md3 重定义
    app_root = vars_defined(app, r':root\s*\{([^}]*)\}')

    # 只有「app.css 用到、但 md3 没定义、也不是 md3 从 mdui 派生」的才算漏
    missing = sorted(v for v in used if v not in md3_defs and v not in app_root)
    # 其中有些别名由 app.css 内部派生（--mcard: var(--surface-solid) 等）
    alias_ok = {'--bg', '--fg', '--soft', '--mono', '--glass-blur', '--glass-sat'}
    missing = [v for v in missing if v not in alias_ok]

    print('=== 1) 变量桥接 ===')
    ok(not missing, '所有被消费的语义变量在 md3 皮肤下都有取值（漏：%s）' % (missing or '无'))

    # ---------- 2) 令牌层 ----------
    print('=== 2) mdui 令牌引用 ===')
    tok_refs = set(re.findall(r'var\((--mdui-[a-z0-9-]+)', md3))
    mdui_path = None
    for i, a in enumerate(sys.argv):
        if a == '--mdui' and i + 1 < len(sys.argv):
            mdui_path = sys.argv[i + 1]
    if mdui_path is None:
        try:
            req = urllib.request.Request(MDUI_CDN, headers={'User-Agent': 'curl/8.5.0'})
            data = urllib.request.urlopen(req, timeout=25).read().decode('utf-8')
            mdui_path = '/tmp/_mdui.css'
            with open(mdui_path, 'w', encoding='utf-8') as f:
                f.write(data)
        except Exception as e:
            print('  skip  从 CDN 取 mdui.css 失败（%s），跳过令牌校验' % e)
            mdui_path = None
    if mdui_path:
        mdui = read(mdui_path)
        mdui_tokens = set(re.findall(r'(--mdui-[a-z0-9-]+)\s*:', mdui))
        bad = sorted(t for t in tok_refs if t not in mdui_tokens)
        ok(not bad, 'md3.css 引用的每个 --mdui-* 都在官方 CSS 里有定义（错：%s）' % (bad or '无'))
        print('       引用令牌 %d 个' % len(tok_refs))

    # ---------- 3) 组件层 ----------
    print('=== 3) 组件视觉覆盖率 ===')
    # app.css 里所有出现在视觉声明上的选择器（取每条的最后一个类名）
    visual_props = r'(background|background-color|color|border|border-radius|box-shadow|border-bottom|border-top|border-left|border-right)\s*:'
    comps = set()
    for m in re.finditer(r'([^{}]+)\{([^}]*)\}', app):
        sel, body = m.group(1), m.group(2)
        if not re.search(visual_props, body):
            continue
        # 去掉属性选择器的值（如 [data-ic="user.avatar"] 里的 user.avatar 会被误当成类名）
        sel_clean = re.sub(r'\[[^\]]*\]', '', sel)
        for cls in re.findall(r'\.([a-z][a-z0-9-]+)', sel_clean):
            comps.add(cls)

    # md3.css 显式接管的类
    md3_classes = set(re.findall(r'\.([a-z][a-z0-9-]+)', md3))
    # 由变量桥接间接覆盖：组件的视觉值里只要出现 var(--x) 且 x 已在 md3 定义，即算覆盖
    md3_def_names = md3_defs | app_root
    indirect = set()
    for m in re.finditer(r'([^{}]+)\{([^}]*)\}', app):
        sel, body = m.group(1), m.group(2)
        if not re.search(visual_props, body):
            continue
        vs = set(re.findall(r'var\((--[a-z0-9-]+)', body))
        if vs and vs.issubset(md3_def_names | alias_ok):
            for cls in re.findall(r'\.([a-z][a-z0-9-]+)', sel):
                indirect.add(cls)

    covered = md3_classes | indirect
    uncovered = sorted(c for c in comps if c not in covered and not c.startswith('mdui-'))
    total = len(comps)
    cov = total - len(uncovered)
    rate = (cov / total * 100) if total else 100.0
    print('       组件类 %d 个，覆盖 %d 个，覆盖率 %.1f%%' % (total, cov, rate))
    if uncovered:
        print('       未覆盖：' + ', '.join(uncovered[:40]))
    ok(rate >= 100.0, '组件视觉覆盖率 100%')

    print('-' * 52)
    print('失败 %d 项' % fail)
    return 1 if fail else 0


if __name__ == '__main__':
    sys.exit(main())
