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
    $html = '<section class="app-collection admin"><header class="app-heading">'
        . '<a class="icon-button app-mobile" href="#app-sidebar" aria-label="Open navigation" aria-controls="app-sidebar">' . tabler_icon('menu-2') . '</a>'
        . '<h1>Administration</h1><a class="icon-button" href="' . admin_url($page) . '" aria-label="Refresh" title="Refresh">' . tabler_icon('refresh') . '</a></header>'
        . '<div class="app-scroll"><div class="app-reading"><nav class="admin-tabs" aria-label="Admin pages">' . $links . '</nav>';
    $html .= $confirm ?: match ($page) {
        '' => admin_overview(), 'access' => admin_staff(), 'audit' => admin_activity(), 'backups' => admin_backups(),
    };
    show(ADMIN_PAGES[$page] . ' · Administration', app_frame('admin', $html . '</div></div></section>'), workspace: true);
}

function admin_overview(): string
{
    global $forum, $config, $me;
    $health = $forum->health();
    $mail = MailStats::recent($config['database']);
    $copies = $forum->backupHistory($me);
    $issues = $health['issues'];
    $summary = $issues ? '<span class="admin-issue">Needs attention</span>' : '<span class="app-solved">' . tabler_icon('circle-check') . 'Checks passed</span>';
    $html = '<h2>Forum health' . $summary . '</h2>';
    foreach ($issues as $issue) $html .= '<p class="admin-issue">' . Text::e(ucfirst($issue)) . '</p>';
    $row = static fn($url, $icon, $label, $value) => '<a class="admin-line" href="' . $url . '">' . tabler_icon($icon)
        . $label . '<span>' . $value . '</span>' . tabler_icon('chevron-right') . '</a>';
    $html .= $row(app_url('held'), 'inbox', 'Review queue', $health['waiting'] . ' waiting')
        . $row(admin_url('access'), 'users', 'Staff access', $health['enrolled'] . ' active · ' . count($config['alerts']) . ' on alerts')
        . $row(admin_url('backups'), 'database', 'Latest backup', $copies ? admin_time($copies[0]['at']) : 'No backup');
    $html .= '<h2>Sign-in emails<span>Last 24 hours</span></h2><dl class="admin-metrics">';
    foreach (['Accepted' => $mail['sent'], 'Failed' => $mail['failed'], '1 s or longer' => $mail['slow'],
        'Longest handoff' => $mail['last'] ? number_format($mail['max_ms']) . ' ms' : '—'] as $label => $value) {
        $html .= '<div><dt>' . $label . '</dt><dd>' . $value . '</dd></div>';
    }
    $html .= '</dl><p>' . ($config['delivery'] === 'outbox' ? 'Local outbox only. No emails leave this preview.'
        : 'These timings end when the mail server accepts or rejects a message. Inbox delivery can take longer.') . '</p>';
    return $html . admin_activity(true);
}

function admin_time(int $at): string
{
    return '<time datetime="' . gmdate('c', $at) . '">' . gmdate('j M, H:i', $at) . ' UTC</time>';
}

function admin_activity(bool $short = false): string
{
    global $me, $forum;
    $html = $short ? '<h2>Recent activity<a href="' . admin_url('audit') . '">View all' . tabler_icon('chevron-right') . '</a></h2>'
        : '<h2>Staff activity</h2><p>Up to 50 recent actions from the last 30 days. Times are in UTC.</p>';
    $labels = ['sign-in' => 'Signed in', 'backup' => 'Created a backup', 'dismiss' => 'Dismissed report on post', 'approve' => 'Published post',
        'revise' => 'Requested changes on post', 'reject' => 'Declined post', 'hide' => 'Hid post', 'delete' => 'Deleted post', 'unblock' => 'Unblocked member', 'block' => 'Blocked author of post',
        'edit' => 'Edited post', 'solve' => 'Accepted solution on post', 'unsolve' => 'Removed solution on post',
        'pause' => 'Paused access for member', 'resume' => 'Restored access for member', 'mute' => 'Muted alerts for member',
        'notify' => 'Enabled alerts for member', 'signout' => 'Signed out member'];
    foreach ($forum->adminEvents($me, $short ? 4 : 50) as $event) {
        $name = $event['name'] ?: 'Former member';
        $action = $event['action'];
        $label = $labels[$action] ?? 'Updated item';
        if (!in_array($action, ['sign-in', 'backup'], true)) $label .= ' #' . $event['target'];
        $html .= '<div class="admin-line admin-event">' . app_avatar($name) . '<div><b>' . Text::e($name) . '</b> '
            . ($short ? '' : '<small>#' . $event['actor'] . '</small> ') . '<span>' . $label . '</span></div>' . admin_time($event['at']) . '</div>';
    }
    return $html;
}

function admin_control(string $what, ?array $person = null, bool $confirm = false): string
{
    return '<form method="post" action="' . admin_url($person ? 'access' : 'backups') . '">'
        . ($person ? '<input type="hidden" name="person" value="' . $person['id'] . '"><input type="hidden" name="version" value="' . $person['version'] . '">' : '')
        . ($confirm ? '<input type="hidden" name="sure" value="1">' : '')
        . '<button class="app-follow" name="what" value="' . $what . '">' . ADMIN_ACTIONS[$what] . '</button></form>';
}

function admin_staff(): string
{
    global $me, $forum;
    $html = '<h2>Staff access</h2><p>Staff sign in with an authenticator on the live site. Keep at least one person on alerts.</p>';
    foreach ($forum->staffRoster($me) as $row) {
        $role = !$row['paired'] ? 'Awaiting pairing' : ($row['admin'] ? 'Administrator' : ($row['active'] ? 'Moderator' : 'Access paused'));
        $controls = '';
        foreach ($row['actions'] as $what) $controls .= admin_control($what, $row);
        $html .= '<div class="admin-person"><div class="admin-line">' . app_avatar($row['name']) . '<div><b>' . Text::e($row['name']) . '</b>'
            . ($row['id'] ? ' <small>#' . $row['id'] . '</small>' : '') . ($me['id'] === $row['id'] ? ' · You' : '')
            . '<span>' . Text::e($row['email']) . '</span></div><div>' . $role . ($row['active'] ? '<span>Alerts ' . ($row['alerts'] ? 'on' : 'off') . '</span>' : '')
            . '</div></div>' . ($controls ? '<div class="admin-actions">' . $controls . '</div>' : '') . '</div>';
    }
    return $html . '<p>New staff, administrator assignments and authenticator changes require a server operator.</p>';
}

function admin_backups(): string
{
    global $me, $forum, $config;
    $html = '<h2>Private backups' . ($config['backups'] ? admin_control('backup') : '<span>Disabled</span>') . '</h2>'
        . '<p>Daily copies stay on the server for about a week. They exclude sessions, codes and unconfirmed drafts. Contact a server operator to restore a copy.</p>';
    $copies = $forum->backupHistory($me);
    foreach ($copies as $copy) {
        $html .= '<div class="admin-line">' . tabler_icon('database') . admin_time($copy['at']) . '<span>' . number_format($copy['size'] / 1024) . ' KB</span></div>';
    }
    return $html . ($copies ? '' : '<p>No copies yet.</p>');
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
        admin_page($page, '<h2>' . ADMIN_ACTIONS[$what] . '?</h2>' . ($target ? '<b>' . Text::e($target['email']) . '</b>' : '') . '<p>' . $about . '</p>'
            . '<div class="admin-actions">' . admin_control($what, $target, true) . '<a href="' . admin_url($page) . '">Cancel</a></div>');
    }
    if ($target) $forum->changeStaff($me, $target['id'], $what, $target['version']);
    else $forum->backupNow($me);
    go('/forum/admin/' . $page . '/', $target ? 'access' : 'backup');
}
