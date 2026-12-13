# templates/template.docx

空白 Word 文档，页脚有一条外部图片关系：

```
Type=".../image" Target="HONEYDROP_TOKEN_URL" TargetMode="External"
```

生成诱饵时把 `HONEYDROP_TOKEN_URL` 换成自己的地址。文档被打开时，Word 会去加载页脚这张图，于是访问就发生了 —— 这是 thinkst/canarytokens 的 MS Word token 做法，文件取自其仓库 `templates/template.docx`，按 AGPL-3.0 使用（本项目同样以 AGPL-3.0 发布）。

生成（示例预设，命名仅作参考）：

```
python3 tools/canary_build.py --preset demo --token <16位十六进制> --base https://你的站点 --out .
```

生成物不要提交到仓库；`.gitignore` 已排除。真实部署请自选更像遗留物的文件名，别直接照抄示例。
