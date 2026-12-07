<?php
/* 桩件验证：同一令牌只登记一台设备 / 踢出不误拉黑当前令牌 / 列表认令牌为本机 */
$GLOBALS['ROWS'] = array();
$GLOBALS['BLACK'] = array();
$GLOBALS['XDEV'] = '';
$GLOBALS['FAIL'] = 0;
function ck($name, $ok) { echo ($ok ? 'ok  ' : 'FAIL') . '  ' . $name . "\n"; if (!$ok) { $GLOBALS['FAIL']++; } }
function cfg($k, $d = null) {
    $map = array('secrets.cron_key' => 'testkey', 'security.token_ttl' => 604800,
                 'security.device_recent_hours' => 720, 'security.device_online_minutes' => 30);
    return isset($map[$k]) ? $map[$k] : $d;
}
function table_exists($t) { return true; }
function app_log($s) {}
function client_ip() { return '203.0.113.9'; }
function discipline_dev_of_request() {
    $v = $GLOBALS['XDEV'];
    return $v === '' ? '' : hash('sha256', 'testkey|dev|' . $v);
}
function db_one($sql, $a = array()) {
    if (strpos($sql, 'token_blacklist') !== false) { return null; }
    if (strpos($sql, 'ip_nets FROM login_devices') !== false) {
        foreach ($GLOBALS['ROWS'] as $r) { if ($r['user_id'] == $a[0] && $r['dev_hash'] === $a[1]) { return array('ip_nets' => $r['ip_nets']); } }
        return null;
    }
    $r = db_all($sql, $a);
    return $r ? $r[0] : null;
}
function db_val($sql, $a = array()) {
    if (strpos($sql, 'COUNT(*)') !== false) {
        $n = 0;
        foreach ($GLOBALS['ROWS'] as $r) {
            if ($r['user_id'] == $a[0] && $r['token_hash'] === $a[1] && $r['active'] == 1 && $r['id'] != $a[2]) { $n++; }
        }
        return $n;
    }
    $r = db_one($sql, $a);
    return $r ? reset($r) : null;
}
function db_all($sql, $a = array()) {
    $out = array();
    foreach ($GLOBALS['ROWS'] as $r) {
        if (isset($a[0]) && $r['user_id'] != $a[0]) { continue; }
        if (strpos($sql, "token_hash = ? AND token_hash <> ''") !== false && (empty($a[1]) || $r['token_hash'] !== $a[1])) { continue; }
        if (strpos($sql, 'dev_hash = ?') !== false && strpos($sql, 'SELECT ip_nets') === false && strpos($sql, 'UPDATE') === false) {
            $idx = strpos($sql, "WHERE user_id = ? AND dev_hash = ?") !== false ? 1 : -1;
            if ($idx >= 0 && $r['dev_hash'] !== $a[$idx]) { continue; }
        }
        if (strpos($sql, 'active = 1') !== false && $r['active'] != 1) { continue; }
        $out[] = $r;
    }
    if (strpos($sql, 'ORDER BY last_at DESC') !== false) {
        usort($out, function ($x, $y) { return strcmp($y['last_at'], $x['last_at']); });
    }
    return $out;
}
function db_exec($sql, $a = array()) {
    if (strpos($sql, 'INSERT INTO login_devices') !== false) {
        $byDev = null;
        foreach ($GLOBALS['ROWS'] as $i => $r) {
            if ($r['user_id'] == $a[0] && $r['dev_hash'] === $a[1]) { $byDev = $i; break; }
        }
        $row = array('id' => $byDev !== null ? $GLOBALS['ROWS'][$byDev]['id'] : count($GLOBALS['ROWS']) + 1,
            'user_id' => $a[0], 'dev_hash' => $a[1], 'ua' => $a[2], 'browser' => $a[4],
            'token_hash' => $a[10], 'ip_nets' => '', 'active' => 1, 'fp' => '',
            'last_at' => '2026-12-07 17:00:00', 'last_op_at' => '2026-12-07 17:00:00', 'pages' => 1, 'ops' => 1);
        if ($byDev !== null) { $GLOBALS['ROWS'][$byDev] = $row; }
        else { $GLOBALS['ROWS'][] = $row; }
        return true;
    }
    if (strpos($sql, 'DELETE FROM login_devices') !== false) {
        foreach ($GLOBALS['ROWS'] as $i => $r) { if ($r['id'] == $a[0]) { unset($GLOBALS['ROWS'][$i]); break; } }
        $GLOBALS['ROWS'] = array_values($GLOBALS['ROWS']);
        return true;
    }
    if (strpos($sql, 'UPDATE login_devices SET dev_hash') !== false) {
        foreach ($GLOBALS['ROWS'] as $i => $r) { if ($r['id'] == $a[1]) { $GLOBALS['ROWS'][$i]['dev_hash'] = $a[0]; } }
        return true;
    }
    if (strpos($sql, 'SET active = 0') !== false) {
        foreach ($GLOBALS['ROWS'] as $i => $r) { if ($r['id'] == $a[1]) { $GLOBALS['ROWS'][$i]['active'] = 0; } }
        return true;
    }
    if (strpos($sql, 'SET active = 1, token_hash') !== false) {
        foreach ($GLOBALS['ROWS'] as $i => $r) { if ($r['id'] == $a[1]) { $GLOBALS['ROWS'][$i]['active'] = 1; $GLOBALS['ROWS'][$i]['token_hash'] = $a[0]; } }
        return true;
    }
    if (strpos($sql, 'UPDATE login_devices SET active = 1, token_hash') !== false) {
        foreach ($GLOBALS['ROWS'] as $i => $r) { if ($r['id'] == $a[1]) { $GLOBALS['ROWS'][$i]['active'] = 1; $GLOBALS['ROWS'][$i]['token_hash'] = $a[0]; } }
        return true;
    }
    if (strpos($sql, 'token_blacklist') !== false) { $GLOBALS['BLACK'][$a[0]] = true; }
    return true;
}
require __DIR__ . '/../app/devices.php';

/* A：同一令牌、设备标识变了 → 仍只有一行 */
$GLOBALS['XDEV'] = 'browser-A';
dev_register(7, 'token-one');
$GLOBALS['XDEV'] = 'browser-B';
dev_register(7, 'token-one');
ck('同令牌换标识只留一行设备', count($GLOBALS['ROWS']) === 1);
ck('留下的行采用新标识', $GLOBALS['ROWS'][0]['dev_hash'] === hash('sha256', 'testkey|dev|browser-B'));

/* B：同令牌的另一行被踢时不拉黑仍在线的令牌 */
$GLOBALS['ROWS'] = array();
$GLOBALS['BLACK'] = array();
$shared = hash('sha256', 'token-shared');
$GLOBALS['ROWS'] = array(
    array('id' => 1, 'user_id' => 7, 'dev_hash' => 'h1', 'ua' => '', 'browser' => 'Old',
          'token_hash' => $shared, 'ip_nets' => '', 'active' => 1, 'fp' => '',
          'last_at' => '2026-12-07 16:00:00', 'last_op_at' => '2026-12-07 16:00:00', 'pages' => 1, 'ops' => 1),
    array('id' => 2, 'user_id' => 7, 'dev_hash' => 'h2', 'ua' => '', 'browser' => 'Second',
          'token_hash' => $shared, 'ip_nets' => '', 'active' => 1, 'fp' => '',
          'last_at' => '2026-12-07 16:10:00', 'last_op_at' => '2026-12-07 16:10:00', 'pages' => 1, 'ops' => 1),
    array('id' => 3, 'user_id' => 7, 'dev_hash' => 'h3', 'ua' => '', 'browser' => 'Third',
          'token_hash' => hash('sha256', 'other-1'), 'ip_nets' => '', 'active' => 1, 'fp' => '',
          'last_at' => '2026-12-07 16:20:00', 'last_op_at' => '2026-12-07 16:20:00', 'pages' => 1, 'ops' => 1),
    array('id' => 4, 'user_id' => 7, 'dev_hash' => 'h4', 'ua' => '', 'browser' => 'Fourth',
          'token_hash' => hash('sha256', 'other-2'), 'ip_nets' => '', 'active' => 1, 'fp' => '',
          'last_at' => '2026-12-07 16:30:00', 'last_op_at' => '2026-12-07 16:30:00', 'pages' => 1, 'ops' => 1),
);
dev_enforce_limit(7, 4);
ck('令牌仍被在线设备持有就不拉黑', empty($GLOBALS['BLACK']));

/* C：列表按令牌也能认出本机 */
$GLOBALS['XDEV'] = 'browser-E';
$tok = 'token-current';
dev_register(7, $tok);
$GLOBALS['XDEV'] = 'browser-F';   // 服务端此刻认不出设备标识，但令牌没变
$list = dev_list(7, $tok);
$self = array_filter($list, function ($r) { return !empty($r['is_current']); });
ck('列表按令牌标出本机', count($self) === 1);

echo '失败 ' . $GLOBALS['FAIL'] . " 项\n";
exit($GLOBALS['FAIL'] ? 1 : 0);
