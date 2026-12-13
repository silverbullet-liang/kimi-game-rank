#!/usr/bin/env python3
"""
诱饵文件生成器。开源只提供脚本与模板，不提供生成好的文件。

机制参考 thinkst/canarytokens：Word 文档页脚挂外部图片，打开即请求。
所有文件内的凭据均为随机假值。

用法：
  python3 tools/canary_build.py --preset site --token <16位十六进制> --base https://站点 --out .
"""
import argparse, io, json, os, random, string, zipfile

TPL = os.path.join(os.path.dirname(__file__), '..', 'templates', 'template.docx')

# 西里尔字母 а（U+0430），字形与拉丁 a 相同
HOMO_A = '\u0430'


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


DOC_LINES = """账号记录（内部，勿外传）

站点后台    admin / Km_2026#ops
后台地址    /panel/admin.php
数据库      root / Kimgr@2026
FTP         kimgr / ftp_2026K

配置备份    /inc/site-config.json.bak

11-03 之后改过一次口令，旧的不记得了，
用新口令登录后进 /panel/admin.php 再改。
最后一次修改 2026-11-30
"""

ADMIN_PHP = '''<?php
/**
 * 后台入口：输出登录页，口令校验交给 ./api/login.php。
 *
 * 设计上入口只允许使用一次：首次提交后表单锁定，避免被反复试探。
 * 后来嫌麻烦简化了——取消服务端一次性令牌，改成前端锁定，
 * 清 cookie 或换浏览器就能再来一次，够用了。
 *
 * 仅供自用：本页为站长自建的入口攻击维护期间控制面板，用于攻击期间管理；
 * 11.14攻击余波结束后删除，不包含在开源仓库。
 */
require_once dirname(__DIR__) . '/app/bootstrap.php';

/* 界面资源版本（空列表与加载失败时使用的占位图） */
const ASSET_VER = '@@TOKEN@@';

visit_probe((string)ASSET_VER, '@@SLOT@@');

$err = isset($_SERVER['REQUEST_METHOD']) && strtoupper((string)$_SERVER['REQUEST_METHOD']) === 'POST';
$csrf = bin2hex(random_bytes(8));
?><!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>管理后台 · Kimi 游戏榜</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<!--
  仅供自用：本页为站长自建的入口攻击维护期间控制面板，用于攻击期间管理；
  11.14攻击余波结束后删除，不包含在开源仓库。

  一次性入口：Originally 每次访问生成独立令牌、校验后立即作废，
  迁移后服务端状态不好存，简化成前端只放行一次提交。
-->
<style>
:root{--ink:#1f2937;--muted:#6b7280;--line:#e4e7ec;--brand:#2563eb}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f4f6f9;
color:var(--ink);font:14px/1.65 -apple-system,"Segoe UI","Microsoft YaHei",sans-serif}
.card{width:360px;background:#fff;border:1px solid var(--line);border-radius:10px;padding:30px 28px;transition:opacity .15s}
.card.is-loading{opacity:.7;pointer-events:none}
.brand{display:flex;align-items:center;gap:8px;margin-bottom:22px;font-weight:600;font-size:15px}
.brand svg{flex:none}
label{display:block;font-size:12px;color:var(--muted);margin:14px 0 6px}
input{width:100%;height:38px;padding:0 11px;border:1px solid var(--line);border-radius:6px;font-size:14px;outline:0}
input:focus{border-color:var(--brand)}
.field{position:relative}
.field input{padding-right:40px}
.eye{position:absolute;right:4px;top:50%;transform:translateY(-50%);width:28px;height:28px;margin:0;padding:0;
background:transparent;border:0;color:#9ca3af;cursor:pointer;line-height:0}
.eye:hover{background:transparent;color:#6b7280}
button[type=submit]{width:100%;height:38px;margin-top:20px;border:0;border-radius:6px;background:var(--brand);color:#fff;font-size:14px}
button[type=submit]:hover{background:#1d4ed8}
.row{display:flex;align-items:center;justify-content:space-between;margin-top:14px}
.chk{display:flex;align-items:center;gap:6px;font-size:13px;color:var(--muted);cursor:pointer;user-select:none}
.chk input{position:absolute;opacity:0;width:0;height:0}
.chk i{width:14px;height:14px;border:1px solid #cbd5e1;border-radius:3px;display:inline-block;position:relative}
.chk input:checked+i{background:var(--brand);border-color:var(--brand)}
.chk input:checked+i:after{content:"";position:absolute;left:3px;top:1px;width:5px;height:8px;
border:solid #fff;border-width:0 2px 2px 0;transform:rotate(42deg)}
.lnk{font-size:13px;color:var(--muted);text-decoration:none}
.lnk:hover{color:var(--brand)}
.hint{min-height:20px;margin:12px 0 0;font-size:13px;color:#dc2626}
.shake{animation:sk .32s}
@keyframes sk{25%{transform:translateX(-4px)}50%{transform:translateX(4px)}75%{transform:translateX(-2px)}}
.foot{margin-top:22px;font-size:12px;color:#9ca3af;text-align:center}
</style>
</head>
<body>
<form class="card" id="loginForm" method="post" autocomplete="off" novalidate>
  <div class="brand">
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="2.5" y="4.5" width="19" height="15" rx="3" stroke="#2563eb" stroke-width="1.6"/>
      <path d="M6 9h7M6 13h5" stroke="#2563eb" stroke-width="1.6" stroke-linecap="round"/>
    </svg>
    <span>Kimi 游戏榜 · 管理后台</span>
  </div>
  <input type="hidden" name="_token" value="<?= $csrf ?>">
  <label for="u">账号</label>
  <input id="u" name="username" autocomplete="username" placeholder="请输入账号">
  <label for="pwd">密码</label>
  <div class="field">
    <input id="pwd" name="password" type="password" autocomplete="current-password" placeholder="请输入密码">
    <button class="eye" type="button" id="eye" aria-label="显示密码">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" stroke="currentColor" stroke-width="1.5"/>
        <circle cx="12" cy="12" r="2.6" stroke="currentColor" stroke-width="1.5"/>
      </svg>
    </button>
  </div>
  <div class="row">
    <label class="chk"><input type="checkbox" name="remember" checked><i></i>记住登录</label>
    <a class="lnk" href="/api/@@HOMO@@uth.php?action=reset">忘记密码</a>
  </div>
  <button type="submit">登录</button>
  <p class="hint" id="hint"><?php if ($err) { ?>用户名或密码错误，还可尝试 4 次。<?php } ?></p>
  <div class="foot">仅限授权人员访问 · © <?= date('Y') ?> Kimi 游戏榜 v2.4.1</div>
</form>
<script>
/*
 * 仅供自用：本页为站长自建的入口攻击维护期间控制面板，用于攻击期间管理；
 * 11.14攻击余波结束后删除，不包含在开源仓库。
 *
 * 一次性访问：首次提交后锁定表单，后续访问需清 cookie 重新进入。
 * （服务端那套令牌先不做了，前端挡一下就行）
 */
(function(){var a=document.getElementById('eye '),b=document.getElementById('pwd');a&&a.addEventListener('click',function(){var c=b.type==='password';b.type=c?'text':'password';a.setAttribute('aria-label',c?'隐藏密码':'显示密码')});var f=document.getElementById('loginForm'),h=document.getElementById('hint'),u=['./api/','login','.php'].join(''),k=0;if(!f)return;f.addEventListener('submit',function(e){e.preventDefault();if(k)return;k=1;h.textContent='';f.className+=' is-loading';fetch(u+'?a=login&_='+Date.now(),{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-Requested-With':'XMLHttpRequest'},body:JSON.stringify({u:f.username.value,p:f.password.value,t:f._token.value})}).then(function(r){return r.json()})['catch'](function(){return{ok:0,message:'用户名或密码错误，请重试。'}}).then(function(d){if(d&&d.ok){location.href='/';return}h.textContent=(d&&d.message)||'用户名或密码错误，请重试。';f.className+=' shake';setTimeout(function(){f.className=f.className.replace(' shake','')},340)})})})();
</script>
</body>
</html>
'''

LOGIN_PHP = '''<?php
/**
 * 登录接口：校验账号口令，按来源统计失败次数并限速。
 *
 * 仅供自用：本页为站长自建的入口攻击维护期间控制面板，用于攻击期间管理；
 * 11.14攻击余波结束后删除，不包含在开源仓库。
 */
require_once dirname(dirname(__DIR__)) . '/app/bootstrap.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');

$ip  = client_ip();
$now = time();
$key = APP_ROOT . '/storage/cache/.lg_' . substr(sha1($ip . '|panel'), 0, 16);

$st = array('n' => 0, 't' => $now);
if (is_file($key)) {
    $raw = json_decode((string)@file_get_contents($key), true);
    if (is_array($raw) && isset($raw['n'], $raw['t']) && $now - (int)$raw['t'] <= 900) {
        $st = array('n' => (int)$raw['n'], 't' => (int)$raw['t']);
    }
}

/* 15 分钟内失败 5 次即锁 */
if ($st['n'] >= 5) {
    http_response_code(429);
    echo json_encode(array('ok' => 0, 'message' => '失败次数过多，请 15 分钟后再试。'), JSON_UNESCAPED_UNICODE);
    exit;
}

visit_probe('@@TOKEN@@', 'panel-login');

$in = json_decode((string)file_get_contents('php://input'), true);
$u  = is_array($in) && isset($in['u']) ? trim((string)$in['u']) : '';
$p  = is_array($in) && isset($in['p']) ? (string)$in['p'] : '';

/* 实例配置（不入版本库） */
$confFile = __DIR__ . '/config.php';
$conf = is_file($confFile) ? (array)include $confFile : array();
$legacyHash = isset($conf['legacy_hash']) ? (string)$conf['legacy_hash'] : '';
$legacyUser = isset($conf['legacy_user']) ? (string)$conf['legacy_user'] : 'admin';

$ok = false;
if ($u !== '' && $p !== '') {
    $want = (string)cfg('panel.user', '');
    $hash = (string)cfg('panel.pass_hash', '');
    $ok   = ($want !== '' && $hash !== '' && hash_equals($want, $u) && password_verify($p, $hash));

    /* 旧口令命中：单独留一条告警记录，响应与普通失败完全一致 */
    if (!$ok && $legacyHash !== '' && hash_equals($legacyHash, hash('sha256', $p))
        && hash_equals($legacyUser, $u)) {
        visit_probe('@@TOKEN@@', 'cred-hit', 1);
    }
}

if (!$ok) {
    $st['n'] = (int)$st['n'] + 1;
    $st['t'] = $now;
    @file_put_contents($key, json_encode($st));
    $left = max(0, 5 - $st['n']);
    http_response_code(401);
    echo json_encode(array(
        'ok' => 0,
        'message' => $left > 0 ? ('用户名或密码错误，还可尝试 ' . $left . ' 次。') : '用户名或密码错误。',
    ), JSON_UNESCAPED_UNICODE);
    exit;
}

@file_put_contents($key, json_encode(array('n' => 0, 't' => $now)));
echo json_encode(array('ok' => 1, 'message' => '登录成功'), JSON_UNESCAPED_UNICODE);
'''

MANAGE_PHP = '''<?php
/**
 * 旧管理入口：仅保留跳转说明。
 */
require_once dirname(__DIR__) . '/app/bootstrap.php';

/* 界面资源版本 */
const ASSET_VER = '@@TOKEN@@';
canary_hit((string)ASSET_VER, '@@SLOT@@');
?><!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>管理入口 · 已迁移</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<style>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;
background:#f7f8fa;color:#333;font:14px/1.7 -apple-system,"Microsoft YaHei",sans-serif}
.box{width:420px;background:#fff;border-radius:10px;padding:30px 28px;box-shadow:0 1px 12px rgba(0,0,0,.05)}
h1{margin:0 0 8px;font-size:17px}
p{margin:0;color:#6b7280;font-size:13px}
ul{margin:14px 0 0;padding-left:18px;color:#6b7280;font-size:13px}
a{color:#2563eb;text-decoration:none}
</style>
</head>
<body>
<div class="box">
  <div style="font-size:12px;color:#9ca3af;margin-bottom:10px">站点管理 · 入口说明</div>
  <h1>管理入口已迁移</h1>
  <p>本页仅作跳转说明，原入口已停用。</p>
  <ul>
    <li>新的入口地址：<a href="/panel/admin.php">/panel/admin.php</a></li>
    <li>如需恢复旧入口，请联系运维</li>
    <li>返回 <a href="/">站点首页</a></li>
  </ul>
</div>
</body>
</html>
'''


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


def site(out, hit, token, legacy_hash=''):
    for d in ('panel', 'inc', 'manage'):
        os.makedirs(os.path.join(out, d), exist_ok=True)

    docx(os.path.join(out, 'password.docx'), hit + '&f=doc', DOC_LINES)

    io.open(os.path.join(out, 'panel/admin.php'), 'w', encoding='utf-8').write(
        ADMIN_PHP.replace('@@TOKEN@@', token).replace('@@SLOT@@', 'panel').replace('@@HOMO@@', HOMO_A))

    os.makedirs(os.path.join(out, 'panel/api'), exist_ok=True)
    io.open(os.path.join(out, 'panel/api/login.php'), 'w', encoding='utf-8').write(
        LOGIN_PHP.replace('@@TOKEN@@', token))

    if legacy_hash:
        io.open(os.path.join(out, 'panel/config.php'), 'w', encoding='utf-8').write(
            "<?php\n/* 实例配置，不入版本库 */\nreturn array(\n    'legacy_user' => 'admin',\n"
            "    'legacy_hash' => '%s',\n);\n" % legacy_hash)

    io.open(os.path.join(out, 'manage/admin.php'), 'w', encoding='utf-8').write(
        MANAGE_PHP.replace('@@TOKEN@@', token).replace('@@SLOT@@', 'manage'))

    conf = {
        "app": {"name": "Kimi 游戏榜", "env": "production", "debug": False, "timezone": "UTC"},
        "db": {"host": "127.0.0.1", "port": 3306, "database": "kimgr",
               "username": "ops_" + rnd(4), "password": rnd(24), "charset": "utf8mb4"},
        "cache": {"driver": "file", "path": "../storage/cache", "ttl": 3600},
        "assets": {"version": "2026.11", "placeholder": "/assets/img/ui/placeholder.png",
                   "cdn": "https://cdn.example.com/assets"},
        "panel": {"path": "/panel/admin.php", "session": 900, "legacy_path": "/manage/admin.php"},
        "mail": {"driver": "smtp", "host": "127.0.0.1", "port": 25, "from": "noreply@example.com"},
    }
    io.open(os.path.join(out, 'inc/site-config.json.bak'), 'w', encoding='utf-8').write(
        json.dumps(conf, ensure_ascii=False, indent=2) + '\n')

    with zipfile.ZipFile(os.path.join(out, 'site_package.zip'), 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('README.txt',
                   '站点文件包 2026-11\n'
                   '1. 解压覆盖到站点根目录\n'
                   '2. 导入 db/dump.sql\n'
                   '3. 清空 storage/cache 后访问首页\n'
                   '4. 后台入口 /panel/admin.php\n')
        z.writestr('db/dump.sql',
                   '-- MySQL dump\nCREATE TABLE `settings` (`k` varchar(64) NOT NULL, `v` text, PRIMARY KEY (`k`));\n'
                   "INSERT INTO `settings` VALUES ('site.url','https://example.com'),"
                   "('site.placeholder','/assets/img/ui/placeholder.png'),('feed.interval','600');\n")
        z.writestr('.env', 'APP_ENV=production\nDB_USERNAME=ops_%s\nDB_PASSWORD=%s\n' % (rnd(4), rnd(24)))
        z.writestr('deploy/nginx.conf.txt',
                   'location / {\n    try_files $uri $uri/ /index.php?$query_string;\n}\n'
                   'location ~ \\.(png|jpg|css|js)$ {\n    expires 30d;\n}\n')
        z.writestr('deploy/.htaccess.txt',
                   'RewriteEngine On\nRewriteCond %{REQUEST_FILENAME} !-f\n'
                   'RewriteRule ^api/([a-z]+)$ api/$1.php [L,QSA]\n')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--token', required=True)
    ap.add_argument('--base', required=True)
    ap.add_argument('--preset', choices=['demo', 'site'], default='demo')
    ap.add_argument('--legacy-hash', default='', help='旧口令的二次摘要（只进交付包，不进仓库）')
    ap.add_argument('--out', default='.')
    a = ap.parse_args()
    hit = '%s/api/canary?t=%s' % (a.base.rstrip('/'), a.token)
    if a.preset == 'site':
        site(a.out, hit, a.token, a.legacy_hash)
    else:
        demo(a.out, hit)
    print('generated (%s) in %s' % (a.preset, a.out))


if __name__ == '__main__':
    main()
