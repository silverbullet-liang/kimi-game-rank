#!/usr/bin/env python3
"""
用 DeepSeek 系列开源模型的 tokenizer（BPE，非调用模型）给作品标题分词。

输入：JSON 数组，元素为标题字符串，或 {"title": ...}；也可用 --sql 导出的纯文本（每行一个标题）。
输出：storage/series_tokens.json   {小写标题: [子词片段...]}

用法：
  python3 tools/tokens_build.py --in titles.json --out storage/series_tokens.json
  python3 tools/tokens_build.py --in titles.txt          # 每行一个标题
说明：
  · tokenizer.json 默认取 /tmp/ds_tok.json，可用 --tok 指定；
    下载：https://modelscope.cn/models/deepseek-ai/DeepSeek-V3/resolve/master/tokenizer.json
  · 分词用 offsets 还原成原文片段（星/海/游戏/太空…），不直接用 BPE 的字节 token，
    因为检索要对文本做 LIKE。
"""
import argparse, json, os, re, sys
from tokenizers import Tokenizer

STOP = {'游戏', '作品', '一个', '我的', '全新', '更新', '版本', '小游戏', 'the', 'and'}
MAX_TOKENS = 12


def spans(tok, title):
    enc = tok.encode(title)
    out = []
    for a, b in enc.offsets:
        if b <= a:
            continue
        s = title[a:b].strip()
        if not s or len(s) < 1:
            continue
        if re.fullmatch(r'[\s\W_]+', s, re.UNICODE):
            continue
        if s.lower() in STOP:
            continue
        out.append(s)
    seen, uniq = set(), []
    for s in out:
        if s in seen:
            continue
        seen.add(s)
        uniq.append(s)
    return uniq[:MAX_TOKENS]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--in', dest='inp', required=True)
    ap.add_argument('--out', default='storage/series_tokens.json')
    ap.add_argument('--tok', default='/tmp/ds_tok.json')
    a = ap.parse_args()

    tok = Tokenizer.from_file(a.tok)
    raw = open(a.inp, encoding='utf-8').read().strip()
    titles = []
    if raw.startswith('[') or raw.startswith('{'):
        data = json.loads(raw)
        if isinstance(data, dict) and 'items' in data:
            data = data['items']
        for it in data:
            titles.append(it if isinstance(it, str) else str(it.get('title', it.get('t', ''))))
    else:
        titles = [ln.strip() for ln in raw.splitlines() if ln.strip()]

    out = {}
    for t in titles:
        k = t.strip().lower()
        if not k:
            continue
        sp = spans(tok, t)
        if sp:
            out[k] = sp
    os.makedirs(os.path.dirname(a.out) or '.', exist_ok=True)
    with open(a.out, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    print('titles', len(titles), 'tokenised', len(out), '->', a.out,
          '%.1f KB' % (os.path.getsize(a.out) / 1024))


if __name__ == '__main__':
    sys.exit(main())
