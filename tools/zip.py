#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
打包为 zip（保留真实文件时间戳，避免 1980-01-01 问题）
用法：python3 tools/zip.py  →  生成上级目录 kimi-game-rank.zip

交付包里只放「线上运行需要的东西」：
  · config/config.php 与 config/api_keys.php **随包分发**（完整替换部署需要），
    但打包前会做一次体检：命中本地测试配置特征（localhost / 测试标记）则拒绝打包；
  · 构建脚本、设计文档、独立展示页、仓库配置（.github）都不进包；
  · 仓库文档（README / CHANGELOG / 贡献指南 / 行为准则 / 安全政策 / 字体说明）与安装、
    诊断脚本只留在 GitHub —— 交付包与开源仓库保持完全分开；
  · 前端源码（assets/js/src/）不进包：线上只加载合并后的 assets/js/app.js；
  · storage 下只保留目录骨架（.gitkeep）与访问控制文件（.htaccess），
    锁文件 / 日志 / 缓存 / 时间戳等运行期产物一律排除。
"""
import os
import re
import shutil
import sys
import time
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROJ = os.path.basename(ROOT)
OUT = os.path.join(os.path.dirname(ROOT), PROJ + '.zip')

SKIP = (
    os.path.join(PROJ, 'storage', 'cache') + os.sep,
    os.path.join(PROJ, 'storage', 'logs') + os.sep,
    os.path.join(PROJ, 'tools') + os.sep,          # 构建与校验脚本
    os.path.join(PROJ, 'docs') + os.sep,           # 设计与研究文档
    os.path.join(PROJ, 'standalone') + os.sep,     # 更新日志 / 跳转页独立版（另发）
    os.path.join(PROJ, 'site') + os.sep,           # GitHub Pages 源目录（themes.html 副本）
    os.path.join(PROJ, '.github') + os.sep,        # 仓库配置：只属于 GitHub，不进站点
    os.path.join(PROJ, '.git') + os.sep,
    os.path.join(PROJ, 'assets', 'js', 'src') + os.sep,   # 前端源码：线上只用合并后的 app.js
    os.path.join(PROJ, 'apk') + os.sep,                   # APK 部署工具工程（含构建产物）：不进交付包
    os.path.join(PROJ, '_t') + os.sep,                    # 本地发布/临时脚本（e2e、patch 等）：不进交付包
)

# 单独文件级的排除
SKIP_FILES = (
    os.path.join(PROJ, '.gitignore'),
    os.path.join(PROJ, 'LICENSE'),          # 许可证：只留在仓库，交付包与仓库完全分开
    os.path.join(PROJ, 'install.php'),      # 安装器：站点已装好，不随交付分发
    os.path.join(PROJ, 'diag.php'),         # 诊断入口：运维用，不随交付分发
    # 以下仓库文档只留在 GitHub —— 交付包与开源仓库完全分开
    os.path.join(PROJ, 'README.md'),
    os.path.join(PROJ, 'README.zh-CN.md'),
    os.path.join(PROJ, 'README.zh-TW.md'),
    os.path.join(PROJ, 'README.ja.md'),
    os.path.join(PROJ, 'README.ko.md'),
    os.path.join(PROJ, 'README.it.md'),
    os.path.join(PROJ, 'README.fr.md'),
    os.path.join(PROJ, 'CHANGELOG.md'),
    os.path.join(PROJ, 'CONTRIBUTING.md'),
    os.path.join(PROJ, 'CODE_OF_CONDUCT.md'),
    os.path.join(PROJ, 'SECURITY.md'),
    os.path.join(PROJ, 'FONTS.md'),         # 字体来源与授权：只留在仓库
    os.path.join(PROJ, 'check.php'),        # 环境自检
    os.path.join(PROJ, 'selfcheck.php'),    # 站点自检
    os.path.join(PROJ, 'mimecheck.php'),    # MIME 自检
    os.path.join(PROJ, 'changelog.zip'),    # 更新日志独立版的压缩包
    os.path.join(PROJ, 'jump.zip'),         # 跳转页压缩包
    # 模板文件：只留在仓库。交付包面向「已经部署好的站点」，运行时从不读取它们
    # （实际加载的是 config.php / api_keys.php 与 app/data/ 下的真实文本）。
    os.path.join(PROJ, 'config', 'config.sample.php'),
    os.path.join(PROJ, 'config', 'api_keys.sample.php'),
    os.path.join(PROJ, 'app', 'data', 'moderation_words.sample.txt'),
    os.path.join(PROJ, 'app', 'data', 'moderation_allow.sample.txt'),
)

# 被整目录排除后仍需保留的骨架文件。
# 少了它们，解压出来的包根本没有 storage/cache、storage/logs 这些目录，
# 线上写日志 / 写缓存 / 落迁移锁都会失败（锁写不进 → 每个请求都重跑一遍建表检查）。
# blocklist.txt / gate_pool.txt 是站长自己维护的名单，属于配置而不是运行期产物，
# 必须随包分发；否则新部署上来名单为空，黑名单与准入池都形同没装。
SKELETON = ('.gitkeep', '.htaccess', 'blocklist.txt', 'gate_pool.txt')

RE_STORAGE = re.compile('^' + re.escape(PROJ) + r'/storage/(.+)$')

# 配置体检：以下特征只可能出现在本地测试配置里。
# 事故背景：本地 config.php 曾被测试脚本改成 host=localhost，而打包脚本照单全收，
# 结果这份「连本机 socket」的配置被部署到线上，站点直接报 [2002] 连不上库。
CONFIG_SUSPECTS = (
    '端到端测试用配置',
    "'host' => 'localhost'",
    '"host" => "localhost"',
    "'name' => 'kimi',",
)


def guard_config():
    """config.php 随包分发（部署即用），但绝不允许把「本地测试配置」带进包。"""
    p = os.path.join(ROOT, 'config', 'config.php')
    if not os.path.isfile(p):
        raise SystemExit('打包中止：缺少 config/config.php')
    with open(p, encoding='utf-8', errors='ignore') as f:
        s = f.read()
    for bad in CONFIG_SUSPECTS:
        if bad in s:
            raise SystemExit('打包中止：config/config.php 疑似本地测试配置（命中 %r），拒绝打包。' % bad)


def is_runtime_artifact(arc):
    """storage 下的运行期产物（锁、日志、缓存、时间戳…）不进包，只留骨架。"""
    m = RE_STORAGE.match(arc)
    if not m:
        return False
    return os.path.basename(m.group(1)) not in SKELETON


def ztime(ts):
    t = time.localtime(ts)
    return (t.tm_year, t.tm_mon, t.tm_mday, t.tm_hour, t.tm_min, t.tm_sec)


def main():
    guard_config()
    # 鸣谢清单完整性：用户反馈修了就必须进榜，打包前强制校验一次
    import subprocess
    try:
        r = subprocess.run(['php', 'tools/verify_thanks.php'], cwd=ROOT,
                           capture_output=True, text=True, timeout=60)
        if r.returncode != 0:
            raise SystemExit('鸣谢清单校验未通过，先修 app/thanks.php：\n' + r.stdout + r.stderr)
    except FileNotFoundError:
        print('（跳过鸣谢校验：本机无 php）')
    # md3 皮肤覆盖率：组件视觉必须 100% 由 mdui 令牌驱动
    r = subprocess.run([sys.executable, 'tools/verify_md3_coverage.py'], cwd=ROOT,
                       capture_output=True, text=True, timeout=120)
    if r.returncode != 0:
        raise SystemExit('md3 覆盖率未达 100%，先补 skins/md3.css：\n' + r.stdout + r.stderr)
    # 设备登记：同一令牌只占一台，踢出不误伤当前登录
    if shutil.which('php'):
        r = subprocess.run(['php', 'tools/verify_devices.php'], cwd=ROOT,
                           capture_output=True, text=True, timeout=60)
        if r.returncode != 0:
            raise SystemExit('设备逻辑自检未通过：\n' + r.stdout + r.stderr)
    # 鸣谢 LOGO 与我的页跳转
    if shutil.which('php'):
        r = subprocess.run(['php', 'tools/verify_providers.php'], cwd=ROOT,
                           capture_output=True, text=True, timeout=60)
        if r.returncode != 0:
            raise SystemExit('服务提供商自检未通过：\n' + r.stdout + r.stderr)
    # 同意闸门：法律要件与接线（ePrivacy / GDPR + 启动顺序）
    if shutil.which('php'):
        r = subprocess.run(['php', 'tools/verify_consent.php'], cwd=ROOT,
                           capture_output=True, text=True, timeout=60)
        if r.returncode != 0:
            raise SystemExit('同意闸门自检未通过：\n' + r.stdout + r.stderr)
    # 准入闸门：channel 必须动态传，脚本失败要能回退补位题
    if shutil.which('php'):
        for script in ('tools/verify_gate_chess.php', 'tools/verify_chess.php'):
            r = subprocess.run(['php', script], cwd=ROOT,
                               capture_output=True, text=True, timeout=60)
            if r.returncode != 0:
                raise SystemExit(script + ' 未通过：\n' + r.stdout + r.stderr)
    # UAPI 接入：客户端、IP 五源投票、审核分值、OCR 顺序、我的页与鸣谢
    if shutil.which('php'):
        r = subprocess.run(['php', 'tools/verify_uapis.php'], cwd=ROOT,
                           capture_output=True, text=True, timeout=90)
        if r.returncode != 0:
            raise SystemExit('UAPI 接入自检未通过：\n' + r.stdout + r.stderr)
    # 社区作品搜索：搜用户 / 按作者分页看作品，两个入口都要接线
    if shutil.which('php'):
        r = subprocess.run(['php', 'tools/verify_community_picker.php'], cwd=ROOT,
                           capture_output=True, text=True, timeout=60)
        if r.returncode != 0:
            raise SystemExit('社区作品搜索自检未通过：\n' + r.stdout + r.stderr)
    # 验证通道探测阈值 + 脚本重试 + 8 次失败入口
    for script in ('tools/verify_captcha_probe.js', 'tools/verify_monitor_path.js'):
        r = subprocess.run(['node', script], cwd=ROOT,
                           capture_output=True, text=True, timeout=60)
        if r.returncode != 0:
            raise SystemExit(script + ' 未通过：\n' + r.stdout + r.stderr)
    if os.path.exists(OUT):
        os.remove(OUT)
    n = 0
    base = os.path.dirname(ROOT)          # 工程目录的上一层
    with zipfile.ZipFile(OUT, 'w', zipfile.ZIP_DEFLATED) as z:
        for dp, dns, fns in os.walk(ROOT):
            # dp 是绝对路径，SKIP 里存的是「kimi-game-rank/tools/」这样的相对路径，
            # 必须换算成相对 base 的形式再比较，否则所有排除规则都会静默失效。
            rel = os.path.relpath(dp, base).replace('\\', '/') + '/'
            skipped = any(rel.startswith(s) for s in SKIP)
            for fn in fns:
                p = os.path.join(dp, fn)
                arc = PROJ + '/' + os.path.relpath(p, ROOT).replace('\\', '/')
                if skipped and fn not in SKELETON:
                    continue
                if arc in SKIP_FILES or is_runtime_artifact(arc):
                    continue
                st = os.stat(p)
                zi = zipfile.ZipInfo(arc, ztime(st.st_mtime))
                zi.flag_bits |= 0x800                       # UTF-8 文件名
                zi.compress_type = zipfile.ZIP_DEFLATED
                zi.external_attr = (0o755 if st.st_mode & 0o111 else 0o644) << 16
                with open(p, 'rb') as f:
                    z.writestr(zi, f.read())
                n += 1
    print('打包完成：%s' % OUT)
    print('  文件数：%d' % n)
    print('  大小：%.1f KB' % (os.path.getsize(OUT) / 1024))


if __name__ == '__main__':
    main()
