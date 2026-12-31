<?php
declare(strict_types=1);

use LeadForum\MailStats;
use LeadForum\Problem;
use LeadForum\Text;

const ADMIN_PAGES = ['' => 'Overview', 'access' => 'Access', 'audit' => 'Activity', 'backups' => 'Backups'];
const ADMIN_ACTIONS = ['pause' => 'Pause access', 'resume' => 'Restore access', 'mute' => 'Mute alerts',
    'notify' => 'Enable alerts', 'signout' => 'Sign out everywhere', 'backup' => 'Create backup'];

function admin_url(string $page): string
{
    return '/forum/app/admin/' . ($page ? $page . '/' : '');
}

function admin_page(string $page, string $confirm = ''): never
{
    global $me, $forum;
    $forum->requireAdmin($me);
    $links = '';
    foreach (ADMIN_PAGES as $key => $title) {
        $links .= '<a href="' . admin_url($key) . '"' . ($page === $key ? ' aria-current="page"' : '') . '>' . $title . '</a>';
    }
    $refresh = admin_url($page);
    if ($page === 'audit' && isset($_GET['filter']) && is_string($_GET['filter'])) {
        $refresh .= '?filter=' . rawurlencode($_GET['filter']);
    }
    $html = '<section class="app-collection admin"><header class="app-heading">'
        . '<a class="icon-button app-mobile" href="#app-sidebar" aria-label="Open navigation" aria-controls="app-sidebar">' . tabler_icon('menu-2') . '</a>'
        . '<h1>Administration</h1><a class="icon-button" href="' . $refresh . '" aria-label="Refresh" title="Refresh">' . tabler_icon('refresh') . '</a></header>'
        . '<div class="app-scroll"><div class="app-reading"><nav class="admin-tabs" aria-label="Admin pages">' . $links . '</nav>';
    if (in_array($page, ['access', 'backups'], true) && !$forum->adminWriteReady($me)) {
        $html .= '<p class="admin-warn">Read only. Sign out from <a href="/forum/app/account/">your account</a> and sign in again to make changes.</p>';
    }
    $html .= $confirm ?: match ($page) {
        '' => admin_overview(), 'access' => admin_staff(), 'audit' => admin_activity(), 'backups' => admin_backups(),
    };
    show(ADMIN_PAGES[$page] . ' · Administration', app_frame('admin', $html . '</div></div></section>'), workspace: true);
}

function admin_time(int $at): string
{
    return '<time datetime="' . gmdate('c', $at) . '">' . gmdate('j M, H:i', $at) . ' UTC</time>';
}

function admin_intro(string $title, string $detail, string $action = ''): string
{
    return '<div class="admin-intro"><div><h2>' . $title . '</h2><p>' . $detail . '</p></div>' . $action . '</div>';
}

function admin_line(string $icon, string $label, string $value, bool $warning = false): string
{
    return tabler_icon($icon) . $label . '<span class="admin-value' . ($warning ? ' admin-warn' : '') . '">'
        . $value . '</span>' . tabler_icon('chevron-right');
}

function admin_overview(): string
{
    global $forum, $me;
    $health = $forum->health();
    $waiting = $health['waiting'];
    $reports = $forum->openReports($me);
    $headline = match ($waiting) {
        0 => 'Review queue is clear', 1 => '1 post needs review', default => "$waiting posts need review",
    };
    $detail = $waiting && $health['oldest'] ? 'Oldest item added ' . ago($health['oldest']) : 'No pending submissions or reports.';
    if ($reports) {
        $detail .= ' · <a href="' . app_url('reports') . '">' . $reports . ($reports === 1 ? ' open report' : ' open reports') . '</a>';
    }
    $html = admin_intro($headline, $detail, '<a class="' . ($waiting ? 'admin-primary' : 'app-follow') . '" href="'
        . app_url('held') . '">' . ($waiting ? 'Review posts' : 'View queue') . tabler_icon('chevron-right') . '</a>');
    foreach ($health['issues'] as $issue) {
        if (!str_starts_with($issue, 'inbox ')) $html .= '<p class="admin-warn">' . Text::e(ucfirst($issue)) . '</p>';
    }

    $recipients = $health['on_alerts'];
    $copies = $forum->backupHistory($me);
    $html .= '<h3>Forum operations</h3>' . admin_mail()
        . '<a class="admin-line" href="' . admin_url('access') . '">'
        . admin_line('users', 'Staff coverage', "$recipients receiving alerts", !$recipients) . '</a>'
        . '<a class="admin-line" href="' . admin_url('backups') . '">'
        . admin_line('database', 'Latest backup', $copies ? admin_time($copies[0]['at']) : 'No backup', !$copies || $copies[0]['at'] < time() - 36 * 3600)
        . '</a>';
    return $html . admin_activity(true);
}

/** A local handoff and arrival at the test inbox are separate observations. */
function admin_mail(): string
{
    global $config;
    $mail = MailStats::recent($config['database']);
    $local = $config['delivery'] === 'outbox';
    $check = MailStats::delivery($config['database']);
    $state = $local ? 'unconfigured' : $check['status'];
    $label = match ($state) {
        'ok', 'slow' => 'Test inbox in ' . number_format($check['ms'] / 1000, 1) . ' s',
        'failed' => 'Inbox check failed', 'stale' => 'Inbox check overdue', default => 'Delivery unverified',
    };
    $html = '<details class="admin-mail"><summary class="admin-line">'
        . admin_line('mail', 'Sign-in email', $mail['failed'] ? 'Handoff failed' : $label, $mail['failed'] || $state !== 'ok') . '</summary>';
    $info = match ($state) {
        'ok', 'slow' => $label . ' · ' . admin_time($check['at']) . '. Target is 60 seconds.',
        'failed' => $check['at'] ? 'The last inbox check failed at ' . admin_time($check['at']) . '. Check the delivery workflow.'
            : 'Could not read the delivery result. Check the email delivery workflow.',
        'stale' => 'Last inbox check ' . admin_time($check['at']) . '. No new result for over 36 hours.',
        default => $local ? 'Local outbox only. No emails leave this preview.' : 'No test inbox result yet. Delivery time is unknown.',
    };
    $html .= '<div class="admin-panel"><p>' . $info . '</p><h4>Mail handoff · Last 24 hours</h4><dl class="admin-metrics">';
    foreach (['Accepted' => $mail['sent'], 'Failed' => $mail['failed'], '1 s or longer' => $mail['slow'],
        'Longest handoff' => $mail['last'] ? number_format($mail['max_ms']) . ' ms' : '—'] as $key => $value) {
        $html .= '<div><dt>' . $key . '</dt><dd>' . $value . '</dd></div>';
    }
    return $html . '</dl><p>Handoff measures how long the server took to accept or reject a message. Inbox delivery can take longer.</p></div></details>';
}

function admin_activity(bool $short = false): string
{
    global $me, $forum;
    $filter = $short ? 'all' : ($_GET['filter'] ?? 'all');
    $filters = ['all' => 'All', 'moderation' => 'Moderation', 'access' => 'Access', 'backups' => 'Backups'];
    if (!is_string($filter) || !isset($filters[$filter])) throw new Problem('There is no such activity filter.', 400);
    if ($short) {
        $html = '<h3>Recent activity<a href="' . admin_url('audit') . '">Full activity' . tabler_icon('chevron-right') . '</a></h3>';
    } else {
        $html = admin_intro('Staff activity', 'Up to 50 actions from the last 30 days. Times are in UTC.')
            . '<nav class="admin-filters" aria-label="Filter activity">';
        foreach ($filters as $key => $text) {
            $html .= '<a href="' . admin_url('audit') . ($key === 'all' ? '' : '?filter=' . $key) . '"'
                . ($filter === $key ? ' aria-current="page"' : '') . '>' . $text . '</a>';
        }
        $html .= '</nav>';
    }
    $labels = ['sign-in' => 'Signed in', 'backup' => 'Created a backup', 'dismiss' => 'Dismissed report on post', 'approve' => 'Published post',
        'revise' => 'Requested changes on post', 'reject' => 'Declined post', 'hide' => 'Hid post', 'delete' => 'Deleted post', 'unblock' => 'Unblocked member', 'block' => 'Blocked author of post',
        'edit' => 'Edited post', 'solve' => 'Accepted solution on post', 'unsolve' => 'Removed solution on post',
        'pause' => 'Paused access for member', 'resume' => 'Restored access for member', 'mute' => 'Muted alerts for member',
        'notify' => 'Enabled alerts for member', 'signout' => 'Signed out member'];

    // Collapse only consecutive sign-ins by one person on one UTC day. Preserve the timeline and every timestamp.
    $groups = [];
    foreach ($forum->adminEvents($me, $filter) as $event) {
        $i = count($groups) - 1;
        if ($event['action'] === 'sign-in' && ($groups[$i]['action'] ?? '') === 'sign-in'
            && $groups[$i]['actor'] === $event['actor'] && intdiv($groups[$i]['at'], 86400) === intdiv($event['at'], 86400)) {
            $groups[$i]['times'][] = $event['at'];
        } else {
            if ($short && count($groups) === 3) break;
            $groups[] = $event + ['times' => [$event['at']]];
        }
    }
    foreach ($groups as $event) {
        $name = $event['name'] ?: 'Former member';
        $action = $event['action'];
        $count = count($event['times']);
        $label = $labels[$action] ?? 'Updated item';
        if (!in_array($action, ['sign-in', 'backup'], true)) $label .= ' #' . $event['target'];
        if ($count > 1) $label .= " $count times";
        $when = $short ? ago($event['at']) : admin_time($event['at']);
        $line = app_avatar($name) . '<div><b>' . Text::e($name) . '</b> '
            . ($short ? '' : '<small>#' . $event['actor'] . '</small> ') . '<span>' . $label . '</span></div>' . $when;
        if ($count > 1) {
            $html .= '<details class="admin-event"><summary class="admin-line">' . $line . tabler_icon('chevron-right')
                . '</summary><div class="admin-times">' . implode('', array_map('admin_time', $event['times'])) . '</div></details>';
        } elseif ($event['topic']) {
            $html .= '<a class="admin-event admin-line" href="' . app_url('all', id: $event['topic']) . '#p' . $event['target'] . '">' . $line . '</a>';
        } else {
            $html .= '<div class="admin-event admin-line">' . $line . '</div>';
        }
    }
    return $html . ($groups ? '' : '<p>No matching activity in the last 30 days.</p>');
}

function admin_control(string $what, ?array $person = null, bool $confirm = false): string
{
    global $me, $forum;
    if (!$forum->adminWriteReady($me)) return '';
    return '<form method="post" action="' . admin_url($person ? 'access' : 'backups') . '">'
        . ($person ? '<input type="hidden" name="person" value="' . $person['id'] . '"><input type="hidden" name="version" value="' . $person['version'] . '">' : '')
        . ($confirm ? '<input type="hidden" name="sure" value="1">' : '')
        . '<button class="app-follow" name="what" value="' . $what . '">' . ADMIN_ACTIONS[$what] . '</button></form>';
}

function admin_staff(): string
{
    global $me, $forum, $config;
    $n = count($config['alerts']);
    $html = admin_intro('Staff access', match ($n) {
        0 => 'Nobody receives moderation alerts. Ask the server operator to set up coverage.',
        1 => 'One person receives alerts. Keep at least one person on duty.',
        default => "$n people receive moderation alerts.",
    });
    foreach ($forum->staffRoster($me) as $row) {
        $role = !$row['paired'] ? 'Awaiting pairing' : ($row['admin'] ? 'Administrator' : ($row['active'] ? 'Moderator' : 'Access paused'));
        $identity = app_avatar($row['name']) . '<span class="admin-identity"><b>' . Text::e($row['name']) . '</b>'
            . ($row['id'] ? ' <small>#' . $row['id'] . '</small>' : '') . ($me['id'] === $row['id'] ? ' · You' : '')
            . '<span>' . $role . ($row['active'] ? ' · Alerts ' . ($row['alerts'] ? 'on' : 'off') : '') . '</span></span>';
        $email = '<span class="admin-email">' . Text::e($row['email']) . '</span>';
        if (!$row['actions'] || !$forum->adminWriteReady($me)) {
            $html .= '<div class="admin-person"><div class="admin-line">' . $identity . '</div>' . $email . '</div>';
            continue;
        }
        $controls = '';
        foreach (['notify', 'mute', 'resume', 'signout', 'pause'] as $what) {
            if (in_array($what, $row['actions'], true)) $controls .= admin_control($what, $row);
        }
        $html .= '<details class="admin-person"><summary class="admin-line">' . $identity . '<span class="admin-manage">'
            . ($me['id'] === $row['id'] ? 'My alerts' : 'Manage') . tabler_icon('chevron-right') . '</span></summary>'
            . '<div class="admin-panel">' . $email . '<div class="admin-actions">' . $controls . '</div></div></details>';
    }
    return $html . '<h3>Staff setup</h3><p>A server operator pairs authenticators, adds staff and assigns administrators. '
        . 'On the live site, staff sign in with both their email code and authenticator.</p>';
}

function admin_backups(): string
{
    global $me, $forum, $config;
    $copies = $forum->backupHistory($me);
    $health = $forum->health();
    $verified = $health['recovery'];
    $failure = $health['recovery_failed'];
    $latest = $copies[0]['at'] ?? 0;
    $summary = !$config['backups'] ? 'Automatic backups are disabled.' : ($latest ? 'Latest copy ' . admin_time($latest) : 'No copies yet.');
    $html = admin_intro('Private backups', $summary, $config['backups'] ? admin_control('backup') : '');
    $warning = match (true) {
        $failure => 'Restore test failed',
        !$verified => 'No verified restore',
        $verified['at'] < time() - 36 * 3600 => 'Restore test overdue',
        $verified['backup'] !== $latest => 'New copy awaiting test',
        default => '',
    };
    $html .= '<h3>Recovery</h3><div class="admin-line">' . tabler_icon('history') . 'Restore test'
        . ($warning ? '<span class="admin-value admin-warn">' . $warning . '</span>' : '<span class="admin-value admin-good">Restore verified</span>') . '</div>';
    if ($verified) $html .= '<p>Restored the copy from ' . admin_time($verified['backup']) . ' in isolation at ' . admin_time($verified['at']) . '.</p>';
    $html .= '<p>' . ($failure ? 'Ask the server operator to investigate before relying on this copy.' :
        'Daily maintenance tests recovery in a private folder. Only a server operator can restore the forum.') . '</p>';
    if ($copies) $html .= '<h3>Saved copies</h3>';
    foreach ($copies as $copy) {
        $html .= '<div class="admin-line">' . tabler_icon('database') . admin_time($copy['at'])
            . '<span class="admin-value">' . number_format($copy['size'] / 1024) . ' KB</span></div>';
    }
    return $html . '<p>Daily copies stay on the server for about a week. They exclude sessions, codes and unconfirmed drafts.</p>';
}

function admin_action(string $page, array $input): never
{
    global $me, $forum;
    $forum->requireAdmin($me, true);
    $what = $input['what'] ?? '';
    $target = null;
    if ($page === 'access') {
        $target = $forum->staffTarget($me, (int) ($input['person'] ?? 0), $what, $input['version'] ?? '');
    } elseif ($page !== 'backups' || $what !== 'backup') {
        throw new Problem('There is no such action.', 400);
    }
    if (($input['sure'] ?? '') !== '1') {
        $about = match ($what) {
            'pause' => 'This ends their sessions and removes moderation tools and alerts. They can still sign in as a member.',
            'resume' => 'They will regain moderation tools after signing in again.',
            'signout' => 'This ends all their sessions and cancels outstanding sign-in codes. Their access level stays the same.',
            'mute' => 'They will stop receiving moderation emails. Their permissions stay the same.',
            'notify' => 'They will receive email alerts about new submissions and reports.',
            'backup' => 'This replaces today’s private server copy with a fresh one. Earlier days are unaffected.',
        };
        admin_page($page, admin_intro(ADMIN_ACTIONS[$what] . '?', $target ? Text::e($target['email']) : 'Private server copy')
            . '<p>' . $about . '</p><div class="admin-actions">' . admin_control($what, $target, true)
            . '<a class="app-follow" href="' . admin_url($page) . '">Cancel</a></div>');
    }
    if ($target) $forum->changeStaff($me, $target['id'], $what, $target['version']);
    else $forum->backupNow($me);
    go('/forum/admin/' . $page . '/', $target ? 'access' : 'backup');
}
