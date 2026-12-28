#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
前端构建：把 assets/js/src/ 下的模块合并为 assets/js/app.js 单文件。

为什么合并：共享主机（如 InfinityFree）限制并发请求，模块化拆分会产生十余个
并发请求，任一被中断都会导致整站脚本失效。单文件加载彻底规避。

用法：python3 tools/build.py
"""
import os
import re
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'assets', 'js', 'src')
OUT = os.path.join(ROOT, 'assets', 'js', 'app.js')

# 刻意不合并的模块：
#   router.js 是「路由桥」（页面模块从它取 navigate），而 app.js 自身定义了 navigate；
#   两者合并会跨文件重名冲突，构建后由 app.js 的实现接管，故列为例外。
ORDER_EXEMPT = {'router.js'}

ORDER = [
    # config.js：集中常量（UI_PAGE / MON_DEFAULT）—— 必须最先合并，其余模块依赖它
    'config.js',
    # base.js：站点路径前缀（SITE_BASE / API_BASE / ASSET_BASE）—— 无依赖，供其余模块引用
    'base.js',
    # i18n.js：界面多语言（key 用中文原文，缺译回退中文）
    'i18n.js',
    # md.js：Markdown 渲染，文档页与 AI 回复共用
    'core.js', 'md.js', 'icons.js', 'theme.js', 'theme-json.js', 'transitions.js', 'captcha.js', 'guard.js', 'eggs.js', 'scan.js',
    'pages/home.js',
    'pages/rank.js', 'pages/detail.js', 'pages/lobby.js', 'pages/mine.js',
    'pages/login.js', 'pages/monitor.js', 'pages/panel.js', 'pages/doc.js', 'pages/feedback.js', 'pages/submit.js', 'pages/claim.js',
    'pages/violation.js', 'pages/history.js', 'pages/today.js', 'pages/theme.js', 'pages/thanks.js',
    'app.js',
]


def strip_module(src):
    out = []
    for line in src.split('\n'):
        s = line.strip()
        if re.match(r'^import\s', s) or re.match(r'^export\s*\{', s):
            continue
        line = re.sub(r'^(\s*)export\s+(async\s+function|function|const|let|var|class)\b', r'\1\2', line)
        out.append(line)
    return '\n'.join(out)


def strip_multiline_imports(src):
    src = re.sub(r"import\s*\{[^}]*\}\s*from\s*'[^']*';?", '', src, flags=re.S)
    src = re.sub(r"import\s+[^;\n]+from\s*'[^']*';?", '', src)
    return src


def check_registered():
    """src 下的每个模块都必须出现在 ORDER 里。
    漏登记 = 该模块根本不进 app.js，引用它导出量的页面会以「X is not defined」白屏，
    而语法检查与重名检查都拦不住 —— 例如 v3.22.0 新增 config.js 时漏登记，
    导致 UI_PAGE / MON_DEFAULT 一直未定义（游客浏览作品详情即报错）。"""
    listed = set(ORDER)
    missing = []
    for dirpath, _dirs, files in os.walk(SRC):
        for fn in files:
            if not fn.endswith('.js'):
                continue
            rel = os.path.relpath(os.path.join(dirpath, fn), SRC).replace(os.sep, '/')
            if rel == 'app.js' or rel in ORDER_EXEMPT:
                continue
            if rel not in listed:
                missing.append(rel)
    return sorted(missing)


def check_sources():
    """构建前静态校验：跨文件/同文件重名会互相覆盖，必须拦下"""
    # 合并器是「整行剥离 import」，因此 `import { A as B }` 的别名会被静默丢弃，
    # 合并产物里只剩对 B 的使用、没有定义 → 线上 ReferenceError，页面脚本失效。
    # 这类错误语法检查与重名检查都拦不住，必须在这里显式拦下。
    missing = check_registered()
    if missing:
        raise SystemExit('❌ 以下模块未登记进 ORDER，会被漏掉（线上将报 X is not defined），构建中止：\n   - '
                         + '\n   - '.join(missing))

    for fn in ORDER:
        p = os.path.join(SRC, fn)
        if not os.path.isfile(p):
            continue
        with open(p, encoding='utf-8') as f:
            for i, line in enumerate(f, 1):
                if re.match(r'^\s*import\s', line) and re.search(r'\bas\b', line):
                    raise SystemExit('构建中止：%s 第 %d 行使用了 import 别名（合并器不支持，会静默丢弃）：%s'
                                     % (fn, i, line.strip()))
    r = subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'jscheck.py')],
                       capture_output=True, text=True)
    out = (r.stdout or '').strip()
    if out:
        print(out)
    if r.returncode != 0:
        raise SystemExit('前端源码校验未通过，构建中止（详见上方报告）')



def check_undecl(path):
    """未声明函数调用 / 未声明 container、root：运行时报 ReferenceError，页面失效。

    为什么放在这里：必须在**合并产物**上检查才能发现「跨文件调用了一个不存在
    的函数」（openEditor 就是这么漏到线上的）；语法检查与重名检查都拦不住。
    传入的是临时产物，因此坏包不会覆盖上一版可用文件。
    """
    r = subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'undecl.py'), path],
                       capture_output=True, text=True)
    out = (r.stdout or '').strip()
    if out:
        print(out)
    if r.returncode != 0:
        raise SystemExit('前端存在未声明的调用，构建中止（未覆盖上一版可用文件）')


def syntax_check(path):
    """真语法闸门：用 node --check 校验合并产物。

    为什么必须做：jscheck 只查标识符重名，查不出「模板字符串被截断」这类
    语法错误——这类错误一旦出包，线上整站脚本直接失效（整页空白）。
    没有 node 时降级为提示，不阻断构建。
    """
    exe = shutil.which('node') or shutil.which('nodejs')
    if not exe:
        print('  语法检查：跳过（未找到 node，建议本地装一个以启用）')
        return
    r = subprocess.run([exe, '--check', path], capture_output=True, text=True)
    if r.returncode != 0:
        err = (r.stderr or r.stdout or '').strip()
        raise SystemExit('❌ 构建产物存在语法错误，已中止（未覆盖上一版可用文件）：\n' + err)
    print('  语法检查：通过（node --check）')


def main():
    check_sources()
    parts = []
    for rel in ORDER:
        path = os.path.join(SRC, rel)
        if not os.path.exists(path):
            raise SystemExit('缺少源文件：' + rel)
        src = open(path, encoding='utf-8').read()
        src = strip_multiline_imports(src)
        src = strip_module(src)
        if rel == 'app.js':
            src = re.sub(r'\n\s*setNavigate\(navigate\);', '', src)
        parts.append('/* ========== %s ========== */\n%s' % (rel, src.strip()))

    header = (
        '/**\n'
        ' * Kimi游戏榜 前端（单文件构建版）\n'
        ' * 由 assets/js/src/ 下模块合并而成，避免共享主机的并发模块加载限制。\n'
        ' * 修改源码后请重新执行 tools/build.py。\n'
        ' */\n'
    )
    merged = header + '\n\n'.join(parts) + '\n'

    # 先写临时文件并做语法校验，通过后才替换正式产物——坏包绝不覆盖好包。
    # 临时文件必须以 .js 结尾，否则 node --check 会因未知扩展名拒绝解析。
    tmp = OUT + '.check.js'
    open(tmp, 'w', encoding='utf-8').write(merged)
    syntax_check(tmp)
    check_undecl(tmp)
    os.replace(tmp, OUT)

    print('构建完成 → assets/js/app.js')
    print('  大小：%.1f KB' % (len(merged.encode('utf-8')) / 1024))

    # 产物压缩：esbuild --minify（只压不改逻辑）。esbuild 不可用时跳过，绝不阻断构建。
    # 首屏最大的浪费就是这 600+ KB 的未压缩脚本；压缩后 SRI 与 ?v= 指纹会自动跟着变。
    try:
        if shutil.which('node'):
            m = OUT + '.min.js'
            env = dict(os.environ)
            env.setdefault('npm_config_registry', 'https://registry.npmmirror.com')
            r = subprocess.run(['npx', '--yes', 'esbuild@0.21.5', OUT, '--minify', '--charset=utf8',
                                '--target=es2018', '--outfile=' + m],
                               capture_output=True, text=True, timeout=240, env=env)
            if r.returncode == 0 and os.path.isfile(m) and os.path.getsize(m) > 0:
                os.replace(m, OUT)
                print('  已压缩：%.1f KB（省 %.0f%%）' % (
                    os.path.getsize(OUT) / 1024,
                    (1 - os.path.getsize(OUT) / max(1, len(merged.encode('utf-8')))) * 100))
            else:
                if os.path.isfile(m): os.remove(m)
                print('  （跳过压缩：%s）' % ((r.stderr or '').strip().splitlines()[-1:] or 'esbuild 失败'))
    except Exception as e:
        print('  （跳过压缩：%s）' % e)
    print('  残留 import：%d，残留 export：%d' % (
        len(re.findall(r'^import\s', merged, re.M)),
        len(re.findall(r'^export\s', merged, re.M)),
    ))


if __name__ == '__main__':
    main()
