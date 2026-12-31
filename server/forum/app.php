<?php
declare(strict_types=1);

// An alternative view of the same forum. All writes still go through index.php.
use LeadForum\Forum;
use LeadForum\Problem;
use LeadForum\Text;

require_once __DIR__ . '/icons.php';

function app_head(): string
{
    // Do not save private page snapshots or execute scripts in partial responses.
    $settings = ['allowEval' => false, 'allowScriptTags' => false, 'includeIndicatorStyles' => false,
        'historyCacheSize' => 0, 'refreshOnHistoryMiss' => true, 'selfRequestsOnly' => true, 'timeout' => 15000];
    return '<link rel="manifest" crossorigin="use-credentials" href="' . BASE . '/forum-assets/forum.webmanifest">'
        . '<meta name="htmx-config" content="' . Text::e(json_encode($settings)) . '">'
        . '<script defer src="' . BASE . '/forum-assets/htmx-2.0.11.min.js" integrity="sha384-2OatzQy1H+Zd/IIrjr1TcuDGqLXeHhbooAyJY1KdQMKnr4LZ22k31GBLdYKHmVjg"></script>';
}

function app_fragment(string $html): never
{
    global $me, $forum;
    header('Content-Type: text/html; charset=UTF-8');
    header('Content-Security-Policy: default-src \'none\'; frame-ancestors \'none\'; form-action \'none\'');
    header('X-Forum-Viewer: ' . ($me['id'] ?? 0));
    if ($me) {
        header('X-Forum-Following: ' . (int) $forum->unreadFollowing($me));
        header('X-Forum-Updates: ' . $forum->feedbackCount($me));
    }
    if ($me['team'] ?? false) header('X-Forum-Waiting: ' . $forum->waiting());
    echo forum_markup($html);
    exit;
}

const APP_VIEWS = ['all' => 'Discussions', 'following' => 'Following', 'mine' => 'My questions'];
const APP_QUEUES = ['held' => 'Review queue', 'reports' => 'Reports', 'hidden' => 'Hidden'];
const APP_FILTERS = ['all' => 'All discussions', 'unanswered' => 'No replies', 'open' => 'Unsolved', 'solved' => 'Solved'];

/** HTML addresses contain only known navigation keys. Searches always use POST. */
function app_url(string $view, string $filter = 'all', int $page = 1, ?int $id = null): string
{
    $params = http_build_query(array_filter(['view' => $view === 'all' ? null : $view,
        'show' => $filter === 'all' ? null : $filter, 'page' => $page > 1 ? $page : null]));
    return '/forum/app/' . ($id !== null ? "$id/" : '') . ($params ? '?' . Text::e($params) : '');
}

function app_avatar(string $name): string
{
    // Use only the public display name, never an email, account id or external avatar service.
    $tone = hexdec(substr(hash('sha256', $name), 0, 6)) % 6;
    return '<span class="app-avatar" data-tone="' . $tone . '" aria-hidden="true"></span>';
}

function app_time(int $at): string
{
    $age = time() - $at;
    $label = match (true) {
        $age < 60 => 'now', $age < 3600 => intdiv($age, 60) . 'm', $age < 86400 => intdiv($age, 3600) . 'h',
        $age < 604800 => intdiv($age, 86400) . 'd', default => gmdate(gmdate('Y', $at) === gmdate('Y') ? 'j M' : 'j M Y', $at),
    };
    return '<time datetime="' . gmdate('c', $at) . '" title="' . gmdate('j M Y, H:i', $at) . ' UTC">' . $label . '</time>';
}

function app_category(string $key): string
{
    return isset(Forum::CATEGORIES[$key]) ? '<span class="app-category">' . tabler_icon('hash') . Forum::CATEGORIES[$key] . '</span>' : '';
}

function app_frame(string $view, string $content, bool $open = false): string
{
    global $me, $forum, $route;
    $links = static function (array $items, array $icons) use ($view, $me, $forum): string {
        $html = '';
        foreach ($items as $key => $title) {
            $count = $key === 'held' ? '<span class="app-waiting">' . $forum->waiting() . '</span>' : '';
            $unread = $key === 'following' && $me && $forum->unreadFollowing($me);
            $href = !$me && in_array($key, ['mine', 'following'], true) ? '/forum/app/sign-in/?next=' . $key : app_url($key);
            $html .= '<a href="' . $href . '" data-view="' . $key . '"' . ($unread ? ' data-unread' : '') . ($key === $view ? ' aria-current="page"' : '') . '>'
                . tabler_icon($icons[$key] ?? 'hash') . $title . $count . '</a>';
        }
        return $html;
    };
    $staff = ($me['team'] ?? false) ? '<nav aria-label="Moderation queue"><h2>Moderation</h2>'
        . $links(APP_QUEUES, ['held' => 'inbox', 'reports' => 'flag', 'hidden' => 'eye-off']) . '</nav>' : '';
    if ($me['admin'] ?? false) {
        $staff .= '<nav aria-label="Administration"><a href="/forum/app/admin/"' . ($view === 'admin' ? ' aria-current="page"' : '') . '>'
            . tabler_icon('settings-2') . 'Administration</a></nav>';
    }
    $updates = '';
    if ($me) {
        $count = $forum->feedbackCount($me);
        $updates = '<a href="/forum/app/updates/" data-updates' . ($route === 'updates' ? ' aria-current="page"' : '') . '>'
            . tabler_icon('circle-check') . 'Review updates<span class="app-updates">' . ($count ?: '') . '</span></a>';
    }
    $account = $me ? app_avatar($me['name']) . '<span>' . Text::e($me['name']) . '</span>' : tabler_icon('user') . 'Sign in';
    return '<div class="forum-app" id="app-home" hx-history="false" data-viewer="' . ($me['id'] ?? 0) . '" data-view="' . $view . '"' . ($open ? ' data-open' : '') . '>'
        . '<aside class="app-sidebar" id="app-sidebar" aria-label="Community navigation">'
        . '<div class="app-brand"><a href="/forum/" title="Open the forum"><img alt="" width="26" height="19" src="' . BASE . '/forum-assets/lead.png">Lead-DBS</a>'
        . '<a class="icon-button" href="/forum/app/?search=1" data-search-discussions aria-label="Search discussions" title="Search discussions (/)">' . tabler_icon('search') . '</a>'
        . '<a href="#app-home" class="icon-button app-mobile" aria-label="Close navigation">' . tabler_icon('x') . '</a></div>'
        . '<nav aria-label="Discussions">' . $links(APP_VIEWS, ['all' => 'messages', 'following' => 'bell', 'mine' => 'message-2']) . $updates . '</nav>'
        . '<nav class="app-topics" aria-label="Topics"><h2>Topics</h2>' . $links(Forum::CATEGORIES, []) . '</nav>' . $staff
        . '<a class="app-manual" href="/manual/">' . tabler_icon('book-2') . 'Manual' . tabler_icon('arrow-up-right') . '</a>'
        . '<div class="app-account"><a class="forum-me" href="/forum/app/' . ($me ? 'account' : 'sign-in') . '/">' . $account . tabler_icon('chevron-right') . '</a>'
        . '<button type="button" class="icon-button" data-forum-install hidden title="Install app" aria-label="Install app">' . tabler_icon('download') . '</button></div></aside>'
        . '<a href="#app-home" class="app-shade" tabindex="-1" aria-hidden="true"></a>' . $content
        . '<div id="app-status" role="status" hidden></div></div>';
}

function app_heading(string $view, string $filter): string
{
    $title = (APP_VIEWS + Forum::CATEGORIES + APP_QUEUES)[$view];
    $head = '<header class="app-heading"><a href="#app-sidebar" class="icon-button app-mobile" aria-label="Open navigation" aria-controls="app-sidebar">' . tabler_icon('menu-2') . '</a>'
        . '<h1>' . $title . '</h1>';
    if (isset(APP_QUEUES[$view])) return $head . '</header>';
    $links = '';
    foreach (APP_FILTERS as $key => $label) {
        $links .= '<a href="' . app_url($view, $key) . '"' . ($key === $filter ? ' aria-current="page"' : '') . '>'
            . $label . tabler_icon('check') . '</a>';
    }
    $ask = '/forum/app/ask/' . (isset(Forum::CATEGORIES[$view]) ? '?category=' . $view : '');
    return $head . '<details class="app-filter"><summary class="icon-button" aria-label="Filter discussions" title="Filter discussions">' . tabler_icon('adjustments-horizontal') . '</summary>'
        . '<nav class="forum-tabs" aria-label="Filter discussions">' . $links . '</nav></details>'
        . '<a class="app-create" href="' . $ask . '">' . tabler_icon('plus') . 'Ask a question</a></header>';
}

function app_search(string $view, string $filter, string $q): string
{
    $url = app_url($view, $filter);
    $open = $q !== '' || isset($_GET['search']);
    return '<form class="forum-search" id="app-search" role="search" method="post" action="' . $url . '" hx-post="' . $url . '" hx-trigger="submit, input delay:300ms" hx-target="#app-results" hx-sync="#app-results:replace"' . ($open ? '' : ' hidden') . '>'
        . '<button class="icon-button" aria-label="Search">' . tabler_icon('search') . '</button><input id="app-query" name="q" type="search" placeholder="Search questions and replies" aria-label="Search discussions" maxlength="120" value="' . Text::e($q) . '"' . ($open ? ' autofocus' : '') . '>'
        . '<a class="icon-button" href="' . $url . '" aria-label="Close search">' . tabler_icon('x') . '</a></form>';
}

function app_summary(array $row, string $url): string
{
    $name = $row['name'] ?? ($row['old'] ? 'Old forum' : 'Former member');
    $count = $row['answers'];
    $avatars = '';
    foreach ($row['participants'] as $participant) $avatars .= '<span title="' . Text::e($participant) . '">' . app_avatar($participant) . '</span>';
    $foot = $count ? '<span class="app-stack">' . $avatars . '</span><span>' . $count . ($count === 1 ? ' reply' : ' replies') . '</span>'
        . '<span>Last reply ' . app_time($row['active']) . '</span>' : '<span>No replies yet</span>';
    if ($row['revise_reply']) $foot .= '<span>Changes requested on your reply</span>';
    if ($row['waiting']) $foot .= '<span>Your reply is in review</span>';
    if ($row['answer']) $foot .= '<span class="app-solved">' . tabler_icon('circle-check') . 'Solved</span>';
    return '<li class="app-row" data-question="' . $row['id'] . '" data-activity="' . $row['active'] . '-' . $count . '"' . ($row['following'] ? ' data-following' : '') . ($row['unread'] ? ' data-unread' : '') . '>'
        . app_avatar($name) . '<div class="app-copy"><div class="app-byline"><b>' . Text::e($name) . '</b>' . app_time($row['created']) . app_category($row['category'])
        . ($row['decision'] === 'revise' ? '<span>Changes requested</span>' : ($row['state'] === 'held' ? '<span>In review</span>' : '')) . '<span class="app-new"><span class="sr-only">New activity</span></span></div>'
        . '<h2><a class="app-link" href="' . $url . '" hx-get="' . $url . '" hx-target="#app-panel" hx-push-url="true" hx-sync="#app-panel:replace">' . Text::e($row['title']) . '</a></h2>'
        . '<p>' . Text::e(Text::plain($row['body'], 240)) . '</p>' . ($row['illustrations'] ? example_pictures() : '')
        . '<div class="app-replies">' . $foot . '</div></div></li>';
}

/** Each entry opens the specific item that needs review, including replies on older threads. */
function app_review(array $row, string $url): string
{
    $name = $row['name'] ?? 'Former member';
    $state = $row['reported'] ? 'Reported' : ($row['state'] === 'hidden' ? 'Hidden' : 'Pending');
    $kind = $row['post'] === $row['first'] ? 'question' : 'reply';
    return '<li class="app-row" data-question="' . $row['id'] . '" data-review="' . $row['post'] . '">' . app_avatar($name) . '<div class="app-copy">'
        . '<div class="app-byline"><b>' . Text::e($name) . '</b>' . app_time($row['submitted']) . '<span class="app-flag">' . $state . ' ' . $kind . '</span></div>'
        . '<h2><a class="app-link" href="' . $url . '#p' . $row['post'] . '">' . Text::e($row['title']) . '</a></h2>'
        . '<p>' . Text::e(Text::plain($row['body'], 300)) . '</p></div></li>';
}

function app_rows(array $found, string $view, string $filter, int $page, bool $search): string
{
    global $forum;
    $staff = isset(APP_QUEUES[$view]);
    $out = '<div class="app-reading">';
    if ($filter !== 'all') $out .= '<a class="app-clear" href="' . app_url($view) . '">' . APP_FILTERS[$filter] . tabler_icon('x') . '</a>';
    $out .= '<ul class="app-questions">';
    foreach ($found['rows'] as $row) {
        $url = app_url($view, $filter, $search ? 1 : $page, $row['id']);
        $out .= $staff ? app_review($row, $url) : app_summary($row, $url);
    }
    $out .= '</ul>';
    if (!$found['rows']) {
        $empty = $search ? 'No matching discussions.' : match ($view) {
            'following' => 'Follow a discussion to find new replies here.',
            'mine' => 'Your questions will appear here.',
            'held' => 'No posts waiting for review.', 'reports' => 'No open reports.', 'hidden' => 'No hidden posts.',
            default => 'No questions here yet.',
        };
        $out .= '<p class="app-empty">' . $empty . '</p>';
        if (!$search && $view === 'all' && $filter === 'all' && $page === 1) $out .= app_guide();
    }
    if ($page > 1 || $found['more']) {
        $out .= '<nav class="forum-pages" aria-label="More questions">';
        foreach ([$page - 1 => 'Previous', $page + 1 => 'Next'] as $n => $label) {
            if (!$n || ($n > $page && !$found['more'])) continue;
            $out .= $search ? '<button class="forum-act" form="app-search" name="page" value="' . $n . '">' . $label . '</button>'
                : '<a href="' . app_url($view, $filter, $n) . '">' . $label . '</a>';
        }
        $out .= '</nav>';
    }
    if ($view === 'hidden' && $page === 1 && $blocked = $forum->blocked()) {
        $out .= '<h2 class="forum-count">Blocked members</h2><ul class="forum-people">';
        foreach ($blocked as $person) {
            $out .= '<li><span>' . Text::e($person['name']) . ' · #' . $person['id'] . '</span><form method="post" action="/forum/app/unblock/">'
                . '<input type="hidden" name="person" value="' . $person['id'] . '"><button class="forum-act">Unblock</button></form></li>';
        }
        $out .= '</ul>';
    }
    return $out . '</div>';
}

function app_guide(): string
{
    global $root;
    $questions = json_decode((string) @file_get_contents($root . BASE . '/forum-shell/questions.json'), true) ?: [];
    $links = '';
    foreach (array_slice($questions, 0, 4) as $question) {
        $links .= '<li><a href="' . Text::e($question['url']) . '">' . Text::e($question['title']) . tabler_icon('chevron-right') . '</a></li>';
    }
    return '<div class="app-guide"><h2>From the manual</h2><ul class="forum-list">' . $links . '</ul>'
        . '<a class="link" href="/manual/common-questions/">All common questions</a></div>';
}

/** topic() applies visibility rules before initial rendering and every update. */
function app_feed(array $t, string $view): string
{
    global $me;
    $published = count(array_filter($t['posts'], static fn($p) => $p['state'] === 'live'));
    $activity = $t['active'] . '-' . max(0, $published - 1);
    $answer = $t['answer'] ? '<a class="app-solved" href="#p' . $t['answer'] . '" title="View solution">' . tabler_icon('circle-check') . 'Solved</a>' : '';
    $out = '';
    foreach ($t['posts'] as $i => $p) {
        if ($i === 1) {
            $count = count($t['posts']) - 1;
            $out .= '<h2 class="forum-count">' . $count . ($count === 1 ? ' reply' : ' replies') . '</h2>';
        }
        $name = $p['name'] ?? ($t['old'] ? ($p['team'] ? 'Team' : 'Forum member') : 'Former member');
        $queue = isset(APP_QUEUES[$view]) ? $view : null;
        $acts = str_replace('="/forum/', '="/forum/app/', post_actions($t, $p, $queue));
        $review = ($me['team'] ?? false) && ($p['reported'] || $p['state'] !== 'live');
        $solved = $p['id'] === $t['answer'];
        $out .= '<article class="forum-post app-message' . ($solved ? ' is-answer' : '') . ($p['state'] === 'hidden' ? ' is-hidden' : '') . '" id="p' . $p['id'] . '">'
            . '<header class="app-byline">' . app_avatar($name) . '<b>' . Text::e($name) . '</b>' . ($p['team'] ? '<span class="forum-team">Lead-DBS team</span>' : '')
            . '<a href="#p' . $p['id'] . '">' . app_time($p['created']) . ($p['edited'] ? ' · edited' : '') . '</a>'
            . ($i === 0 ? app_category($t['category']) . $answer : '')
            . ($solved ? '<span class="app-solved app-solution">' . TICK . 'Solution</span>' : '')
            . ($acts && !$review ? '<details><summary class="icon-button" aria-label="Post actions">' . tabler_icon('dots') . '</summary><div class="forum-acts">' . $acts . '</div></details>' : '') . '</header>';
        if ($i === 0) {
            $out .= '<h1 id="app-title" data-activity="' . $activity . '" data-can-reply="' . (int) app_can_reply($t) . '">' . Text::e($t['title']) . '</h1>';
            if ($t['old']) $out .= '<p class="forum-hint">From the old forum. Menus and versions may have changed.</p>';
        }
        if ($review && $p['reported']) $out .= '<p class="forum-wrong">Reported for review</p>';
        if ($p['state'] !== 'live') {
            $note = $p['state'] === 'hidden' ? 'Hidden from everyone but the team.' : ($review
                ? 'Check for identifying details before publishing.' : 'Waiting for team review. Only you and the team can see this post.');
            if ($p['decision'] === 'revise') {
                $note = $me['id'] === $p['person'] ? 'Changes requested. <a class="link" href="/forum/app/updates/">See review updates</a>' : 'Waiting for the author to revise.';
            }
            $out .= '<p class="forum-state">' . $note . '</p>';
        }
        $out .= '<div class="prose">' . Text::html($p['body']) . '</div>' . (!$i && $t['illustrations'] ? example_pictures() : '')
            . ($review ? '<div class="forum-acts app-review-actions">' . $acts . '</div>' : '') . '</article>';
    }
    return $out . read_form($t);
}

function app_can_reply(array $t): bool
{
    return !$t['closed'] && !$t['old'] && $t['posts'][0]['state'] === 'live';
}

function app_composer(array $t, array $said, ?Problem $wrong): string
{
    global $me;
    if ($t['old'] || $t['closed']) return '<p class="app-empty">This discussion is closed. <a href="/forum/app/ask/">Ask a new question</a></p>';
    if ($t['posts'][0]['state'] !== 'live') return '<p class="app-empty">Replies open once the team publishes this question.</p>';
    $id = $t['id'];
    $bad = $wrong && ($wrong->field === 'body' || $wrong->field === '');
    $format = '';
    foreach (['bold' => 'Bold', 'italic' => 'Italic', 'link' => 'Insert link', 'code' => 'Code'] as $icon => $label) {
        $format .= '<button type="button" class="icon-button" data-format="' . $icon . '" title="' . $label . '" aria-label="' . $label . '">' . tabler_icon($icon) . '</button>';
    }
    return '<form id="answer" class="app-compose" method="post" action="/forum/app/' . $id . '/answer/" data-draft="answer-' . $id . '">' . kept($said)
        . ($bad ? '<p class="forum-wrong" role="alert">' . Text::e($wrong->getMessage()) . '</p>' : '')
        . '<textarea id="body" name="body" rows="2" placeholder="Write a reply…" aria-label="Write a reply" aria-describedby="app-safety" required maxlength="' . Forum::BODY . '">' . Text::e($said['body'] ?? '') . '</textarea>'
        . (($fields = who($said, $wrong)) ? '<div class="app-fields">' . str_replace('="/forum/', '="/forum/app/', member()) . $fields . '</div>' : '')
        . '<div class="app-actions"><div class="app-format needs-js" role="group" aria-label="Format reply">' . $format . '</div>'
        . '<a id="app-safety" href="/privacy-policy/#forum-privacy" title="Remove names, dates, IDs and file paths. Published posts are public.">' . tabler_icon('shield-check') . 'No patient data</a>'
        . '<div class="app-send"><button type="submit" aria-keyshortcuts="Meta+Enter Control+Enter" title="' . ($me ? 'Send reply' : 'Continue') . ' (Ctrl or ⌘ + Enter)">'
        . ($me ? '<span class="sr-only">Send reply</span>' : '<span>Continue</span>') . tabler_icon('arrow-up') . '</button></div></div></form>';
}

function app_panel(array $t, string $view, string $list, array $said, ?Problem $wrong): string
{
    global $me;
    $id = $t['id'];
    $label = (APP_VIEWS + Forum::CATEGORIES + APP_QUEUES)[$view];
    $follow = '';
    if (app_can_reply($t)) {
        if ($me) {
            $help = $t['follows'] ? 'Unfollow discussion' : ($me['mail'] ? 'Follow and receive replies by email' : 'Follow without email');
            $follow = '<form method="post" action="/forum/app/' . $id . '/follow/"><input type="hidden" name="on" value="' . ($t['follows'] ? '0' : '1') . '">'
                . '<button class="app-follow" aria-pressed="' . ($t['follows'] ? 'true' : 'false') . '" title="' . $help . '">'
                . tabler_icon($t['follows'] ? 'check' : 'bell') . ($t['follows'] ? 'Following' : 'Follow') . '</button></form>';
        } else {
            $follow = '<a class="app-follow" href="/forum/app/sign-in/?next=follow-' . $id . '" title="Sign in to follow">' . tabler_icon('bell') . 'Follow</a>';
        }
    }
    return '<header class="app-tools"><a href="' . $list . '" class="app-back">' . tabler_icon('arrow-left') . '<span>' . $label . '</span></a>'
        . $follow . '<details><summary class="icon-button" aria-label="Discussion actions">' . tabler_icon('dots') . '</summary>'
        . '<div class="app-more"><button type="button" class="needs-js" data-copy-link>' . tabler_icon('link') . 'Copy link</button>'
        . '<a data-original href="' . at($id) . '">' . tabler_icon('external-link') . 'Open in forum</a></div></details></header>'
        . '<div class="app-scroll" tabindex="0" aria-labelledby="app-title"><div id="app-feed" class="app-reading" data-topic="' . $id . '" hx-get="/forum/app/' . $id . '/?refresh=1&amp;view=' . $view . '" hx-trigger="forumRefresh" hx-sync="this:drop">'
        . app_feed($t, $view) . '</div></div>' . app_composer($t, $said, $wrong);
}

function app_page(?int $id, array $input = [], array $said = [], ?Problem $wrong = null): never
{
    global $forum, $me, $refresh;
    $hx = ($_SERVER['HTTP_HX_REQUEST'] ?? '') === 'true';
    $target = $hx ? ($_SERVER['HTTP_HX_TARGET'] ?? '') : '';
    $view = is_string($_GET['view'] ?? null) ? $_GET['view'] : 'all';
    if (!isset((APP_VIEWS + Forum::CATEGORIES + APP_QUEUES)[$view])) throw new Problem('There is no such discussion list.', 404);
    $staff = isset(APP_QUEUES[$view]);
    if ($staff && !($me['team'] ?? false)) throw new Problem('Only moderators can open this list.', 403);
    if (!$me && in_array($view, ['mine', 'following'], true)) {
        if ($hx) throw new Problem('Sign in to open this list.', 403);
        go('/forum/sign-in/?next=' . $view);
    }
    $filter = !$staff && is_string($_GET['show'] ?? null) && isset(APP_FILTERS[$_GET['show']]) ? $_GET['show'] : 'all';
    $page = max(1, min(5000, (int) ($input['page'] ?? $_GET['page'] ?? 1)));
    $q = trim(mb_substr(mb_scrub($input['q'] ?? ''), 0, 120));
    $list = app_url($view, $filter, $page);
    $home = $panel = '';
    if ($id !== null) {
        $t = $forum->topic($id, $me);
        if ($refresh) app_fragment(app_feed($t, $view));
        $panel = app_panel($t, $view, $list, $said, $wrong);
        if ($target === 'app-panel' && !$wrong) app_fragment($panel);
    } else {
        $found = $staff ? $forum->reviewQueue($view, $page, $me) : $forum->discussions($view, $filter, $q, $page, $me);
        $rows = app_rows($found, $view, $filter, $page, $q !== '');
        if ($refresh || $target === 'app-results') app_fragment($rows);
        $home = '<section class="app-collection" aria-label="Discussion list">' . app_heading($view, $filter)
            . ($staff ? '' : app_search($view, $filter, $q))
            . '<div id="app-results" hx-get="' . $list . (str_contains($list, '?') ? '&amp;' : '?') . 'refresh=1" hx-trigger="forumRefresh" hx-sync="this:drop">'
            . $rows . '</div></section>';
    }
    $content = $home . '<section id="app-panel" aria-label="Discussion">' . $panel . '</section>';
    show('Lead-DBS community', app_frame($view, $content, $id !== null), $wrong?->status ?? 200, workspace: true);
}
