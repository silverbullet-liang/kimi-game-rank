#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
空 catch 闸门（Q-018）。

空捕获会静默吞掉异常：功能停摆了，日志里一个字都没有。这条闸门不禁止
空捕获——只要求每一处都「说清楚为什么可以吞」：

  允许两种写法：
    1) catch (...) { /* 失败即降级：…… */ }   ← 写明后果
    2) catch (...) { app_log(...); }           ← 或记下来

  其余（真空的 `{}`、只有空格的 `{ }`）一律报出来，出包前必须逐条处理。

运行：python3 tools/scan_empty_catch.py
退出码：0 = 全部已声明；1 = 有未声明的空捕获
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKIP_DIRS = {'assets', 'storage', 'themes', 'docs', '_t', 'apk', '.git', 'node_modules'}

# catch (...) { ... }：捕获体在同一行内
PAT = re.compile(r'catch\s*\(\s*(?:\\?[A-Za-z_][\w\\]*)\s+\$[A-Za-z_]\w*\s*\)\s*\{([^\n{}]*)\}')

OK_WORDS = ('降级', '不影响', '预期', 'app_log', 'LOG', '忽略', 'best-effort')


def walk():
    for base, dirs, files in os.walk(ROOT):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        for f in files:
            if f.endswith('.php'):
                yield os.path.join(base, f)


def main():
    bad = []
    total = 0
    for path in sorted(walk()):
        rel = os.path.relpath(path, ROOT)
        try:
            lines = open(path, encoding='utf-8', errors='replace').read().splitlines()
        except OSError:
            continue
        for i, line in enumerate(lines, 1):
            for m in PAT.finditer(line):
                body = m.group(1).strip()
                # 只有「空」或「仅注释」才算空捕获；有语句的 catch 是正常处理
                is_comment = body.startswith('/*') or body.startswith('//')
                if body and not is_comment:
                    continue
                total += 1
                # 注释本身就是「为什么可以吞」的说明：够长即可，不要求固定用词
                if is_comment:
                    plain = re.sub(r'[/*\s]', '', body)
                    if len(plain) >= 4:
                        continue
                bad.append((rel, i, line.strip()[:120]))

    for rel, i, line in bad:
        print('  %s:%d  %s' % (rel, i, line))
    print('\n空捕获 %d 处；已声明 %d 处；未声明 %d 处' % (total, total - len(bad), len(bad)))
    return 0 if not bad else 1


if __name__ == '__main__':
    sys.exit(main())
