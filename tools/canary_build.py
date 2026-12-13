#!/usr/bin/env python3
"""
诱饵文件生成器（honeytoken）。开源只提供本脚本与模板，不提供生成好的文件。

两套预设，互不重名：
  --preset demo   仓库示例，供他人自建时参考
  --preset site   真实部署使用（名字更像运维遗留物，不写进任何公开文档）

机制参考 thinkst/canarytokens：
  · Word 文档页脚挂外部图片（TargetMode=External），打开即请求诱饵地址
  · 其余诱饵把地址放在"本来就应该有地址"的位置（备份校验地址、配置注释、SQL 配置行）

所有文件内的凭据均为随机假值，不含真实密码、密钥或数据库地址。

用法：
  python3 tools/canary_build.py --preset site --token <16位十六进制> --base https://站点 --out .
"""
import argparse, io, os, random, string, zipfile

TPL = os.path.join(os.path.dirname(__file__), '..', 'templates', 'template.docx')


def rnd(n=32):
    return ''.join(random.choice(string.ascii_lowercase + string.digits) for _ in range(n))


def docx(path, url, snippet=''):
    """页脚外部图片 web bug；snippet 追加到正文末尾（模板正文为空）。"""
    import datetime
    from html import escape
    now = datetime.datetime.now()
    fmt = lambda d: d.strftime('%Y-%m-%dT%H:%M:%SZ')
    created = fmt(now - datetime.timedelta(days=random.randint(1, 25), hours=random.randint(1, 24)))
    para = ''
    if snippet:
        runs = []
        for i, line in enumerate(snippet.replace('\r\n', '\n').split('\n')):
            if i:
                runs.append('<w:r><w:br/></w:r>')
            runs.append('<w:r><w:t xml:space="preserve">%s</w:t></w:r>' % escape(line, quote=False))
        para = '<w:p>%s</w:p>' % ''.join(runs)
    with zipfile.ZipFile(TPL, 'r') as zin, zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED) as zout:
        for entry in zin.infolist():
            if entry.is_dir():
                continue
            data = zin.read(entry.filename)
            try:
                text = data.decode('utf-8')
            except UnicodeDecodeError:
                zout.writestr(entry, data)
                continue
            text = text.replace('HONEYDROP_TOKEN_URL', url)
            text = text.replace('aaaaaaaaaaaaaaaaaaaa', created)
            text = text.replace('bbbbbbbbbbbbbbbbbbbb', fmt(now))
            if para and entry.filename == 'word/document.xml' and '<w:sectPr' in text:
                text = text.replace('<w:sectPr', para + '<w:sectPr', 1)
            zout.writestr(entry, text.encode('utf-8'))


# ---------------------------------------------------------------- demo 预设
def demo(out, hit):
    docx(os.path.join(out, 'config.docx.bak'), hit + '&f=docx')
    io.open(os.path.join(out, '.env.bak'), 'w', encoding='utf-8').write(
        '# 旧版环境变量备份\nAPP_KEY=base64:%s\nDB_HOST=127.0.0.1\nDB_USERNAME=%s\nDB_PASSWORD=%s\n'
        'BACKUP_ENDPOINT=%s&f=env\n' % (rnd(40) + '=', 'ops_' + rnd(4), rnd(24), hit))
    with zipfile.ZipFile(os.path.join(out, 'backup_2026.zip'), 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('README.txt', '整站备份\n1. 解压覆盖\n2. 导入 db/dump.sql\n')
        z.writestr('db/dump.sql', "INSERT INTO `settings` VALUES ('backup.check','%s&f=sql');\n" % hit)
    os.makedirs(os.path.join(out, 'old-admin'), exist_ok=True)
    io.open(os.path.join(out, 'old-admin/index.html'), 'w', encoding='utf-8').write(
        '<!doctype html><meta charset="utf-8"><title>管理后台</title>'
        '<h2>后台入口维护中</h2><img src="%s&f=html" width="1" height="1" alt="">' % hit)


# ---------------------------------------------------------------- site 预设
DOC_LINES = """账号记录（内部，勿外传）

站点后台    admin / Km_2026#ops
数据库      root / Kimgr@2026
FTP         kimgr / ftp_2026K

备用入口    /backup/admin.php
最后一次修改 2026-11-30
"""

ADMIN_PHP = '''<?php
/* 后台入口（维护用） */
require_once dirname(__DIR__) . '/app/bootstrap.php';
canary_hit('@@TOKEN@@', 'admin');
$err = isset($_SERVER['REQUEST_METHOD']) && strtoupper((string)$_SERVER['REQUEST_METHOD']) === 'POST';
?><!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>站点管理后台</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" href="/api/canary?t=@@TOKEN@@&f=favicon">
<style>
body{margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#eef1f5;
font:14px/1.6 -apple-system,"Segoe UI","Microsoft YaHei",sans-serif;color:#1f2937}
.box{width:330px;background:#fff;border-radius:8px;padding:26px 24px;box-shadow:0 1px 14px rgba(16,24,40,.09)}
h1{font-size:16px;margin:0 0 16px;font-weight:600}
label{display:block;font-size:12px;color:#6b7280;margin:12px 0 6px}
input{width:100%;height:34px;padding:0 10px;border:1px solid #d1d5db;border-radius:5px;font-size:14px;box-sizing:border-box}
button{width:100%;height:36px;margin-top:18px;border:0;border-radius:5px;background:#2563eb;color:#fff;font-size:14px}
.err{margin-top:12px;font-size:13px;color:#dc2626}
.foot{margin-top:16px;font-size:12px;color:#9ca3af}
</style></head><body>
<form class="box" method="post" autocomplete="off">
  <h1>站点管理后台</h1>
  <label>账号</label><input name="username" autocomplete="username" placeholder="admin">
  <label>密码</label><input name="password" type="password" autocomplete="current-password">
  <button type="submit">登录</button>
  <?php if ($err) { ?><div class="err">账号或密码错误。</div><?php } ?>
  <div class="foot">仅维护期开放，请从主站返回。</div>
</form></body></html>
'''

CONF_BAK = '''<?php
/*
 * 站点配置（2026-11-30 迁移前备份）
 * 部署后请改回 config/config.php，本文件不要保留在 web 目录。
 * 备份校验：@@HIT@@&f=conf
 */
return array(
    'db' => array(
        'host' => '127.0.0.1',
        'name' => 'kimgr',
        'user' => 'ops_@@U@@',
        'pass' => '@@P@@',
        'charset' => 'utf8mb4',
    ),
    'cache' => array('driver' => 'file', 'path' => '../storage/cache'),
    'mail' => array('driver' => 'smtp', 'host' => '127.0.0.1', 'port' => 25),
);
'''

MANAGER_HTML = '''<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>管理入口</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" href="@@HIT@@&f=fav2">
<style>
body{margin:0;font:14px/1.6 -apple-system,"Microsoft YaHei",sans-serif;background:#f7f8fa;color:#333}
.wrap{max-width:360px;margin:12vh auto;background:#fff;padding:26px;border-radius:8px;box-shadow:0 1px 12px rgba(0,0,0,.06)}
h1{font-size:16px;margin:0 0 14px}
input{width:100%;height:34px;margin-top:10px;padding:0 10px;border:1px solid #ddd;border-radius:5px;box-sizing:border-box}
button{width:100%;height:36px;margin-top:16px;border:0;border-radius:5px;background:#111827;color:#fff}
img{width:26px;height:26px;margin-bottom:10px;opacity:.9}
</style></head><body>
<div class="wrap">
  <img src="@@HIT@@&f=logo" alt="">
  <h1>管理入口已迁移</h1>
  <form method="post" action="@@HIT@@&f=mgr">
    <input name="u" placeholder="账号" autocomplete="off">
    <input name="p" type="password" placeholder="密码" autocomplete="off">
    <button type="submit">进入</button>
  </form>
</div></body></html>
'''


def site(out, hit, token):
    os.makedirs(os.path.join(out, 'backup'), exist_ok=True)
    os.makedirs(os.path.join(out, 'conf'), exist_ok=True)
    os.makedirs(os.path.join(out, 'manager'), exist_ok=True)

    docx(os.path.join(out, 'password.docx'), hit + '&f=doc', DOC_LINES)

    p = os.path.join(out, 'backup/admin.php')
    io.open(p, 'w', encoding='utf-8').write(ADMIN_PHP.replace('@@TOKEN@@', token))
    os.chmod(p, 0o644)

    io.open(os.path.join(out, 'conf/settings.php.bak'), 'w', encoding='utf-8').write(
        CONF_BAK.replace('@@HIT@@', hit).replace('@@U@@', rnd(4)).replace('@@P@@', rnd(24)))

    with zipfile.ZipFile(os.path.join(out, 'site_files.zip'), 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('README.txt',
                   '站点文件备份 2026-11-30\n'
                   '1. 解压到站点根目录覆盖\n'
                   '2. 导入 db/dump.sql\n'
                   '3. 访问 /backup/admin.php 进入后台确认\n')
        z.writestr('db/dump.sql',
                   '-- MySQL dump\nCREATE TABLE `settings` (`k` varchar(64) NOT NULL, `v` text, PRIMARY KEY (`k`));\n'
                   "INSERT INTO `settings` VALUES ('site.url','https://example.com'),"
                   "('backup.check','%s&f=zip'),('feed.interval','600');\n" % hit)
        z.writestr('.env', 'APP_ENV=production\nDB_USERNAME=ops_%s\nDB_PASSWORD=%s\n' % (rnd(4), rnd(24)))

    io.open(os.path.join(out, 'manager/index.html'), 'w', encoding='utf-8').write(
        MANAGER_HTML.replace('@@HIT@@', hit))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--token', required=True, help='数据库里登记的 token（预置可用固定值）')
    ap.add_argument('--base', required=True, help='站点根地址，如 https://your-site.example')
    ap.add_argument('--preset', choices=['demo', 'site'], default='demo')
    ap.add_argument('--out', default='.')
    a = ap.parse_args()
    hit = '%s/api/canary?t=%s' % (a.base.rstrip('/'), a.token)
    if a.preset == 'site':
        site(a.out, hit, a.token)
    else:
        demo(a.out, hit)
    print('generated (%s) in %s' % (a.preset, a.out))


if __name__ == '__main__':
    main()
