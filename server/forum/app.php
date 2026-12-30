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
        . '<meta name="theme-color" content="#101113"><meta name="htmx-config" content="' . Text::e(json_encode($settings)) . '">'
        . '<script defer src="' . BASE . '/forum-assets/htmx-2.0.11.min.js" integrity="sha384-2OatzQy1H+Zd/IIrjr1TcuDGqLXeHhbooAyJY1KdQMKnr4LZ22k31GBLdYKHmVjg"></script>';
}

function app_fragment(string $html): never
{
    global $me;
    header('Content-Type: text/html; charset=UTF-8');
    header('Content-Security-Policy: default-src \'none\'; frame-ancestors \'none\'; form-action \'none\'');
    header('X-Forum-Viewer: ' . ($me['id'] ?? 0));
    echo forum_markup($html);
    exit;
}

function app_avatar(string $name): string
{
    $parts = preg_split('/\s+/u', trim($name));
    $letters = mb_substr($parts[0], 0, 1) . (count($parts) > 1 ? mb_substr(end($parts), 0, 1) : '');
    return '<span class="app-avatar" data-tone="' . (crc32($name) % 5) . '" aria-hidden="true">' . Text::e(mb_strtoupper($letters)) . '</span>';
}

function app_url(?int $id, string $which, int $page): string
{
    $params = http_build_query(array_filter(['show' => $which === 'all' ? null : $which, 'page' => $page > 1 ? $page : null]));
    return '/forum/app/' . ($id !== null ? "$id/" : '') . ($params ? '?' . Text::e($params) : '');
}

function app_rows(array $found, ?int $selected, string $which, int $page, bool $search): string
{
    $out = '<ul class="app-questions">';
    foreach ($found['rows'] as $row) {
        $id = $row['id'];
        $url = app_url($id, $which, $search ? 1 : $page);
        $label = $row['answer'] ? 'Solved' : ($row['state'] === 'held' ? 'Waiting for review' : 'Question');
        $count = $row['answers'];
        $out .= '<li><a href="' . $url . '" hx-get="' . $url . '" hx-target="#app-panel" hx-push-url="true" hx-sync="#app-panel:replace"'
            . ' data-question="' . $id . '" data-activity="' . $row['active'] . '-' . $count . '"' . ($id === $selected ? ' aria-current="page"' : '') . '>'
            . '<span class="app-marker" data-state="' . $label . '"><span class="sr-only">' . $label . '</span>'
            . tabler_icon($row['answer'] ? 'circle-check' : 'message-circle') . '</span>'
            . '<span class="app-subject">' . Text::e($row['title']) . '</span>'
            . '<span class="app-meta">' . ago($row['active']) . '<span>' . Text::e($row['name'] ?? ($row['old'] ? 'Old forum' : 'Former member')) . '</span>'
            . '<span>' . ($row['state'] === 'held' ? 'Waiting for review' : $count . ($count === 1 ? ' reply' : ' replies')) . '</span></span></a></li>';
    }
    $out .= '</ul>';
    if (!$found['rows']) $out .= '<p class="app-empty">' . ($search ? 'No matching questions.' : 'No questions here yet.') . '</p>';
    if ($page > 1 || $found['more']) {
        $out .= '<nav class="app-pages" aria-label="More questions">';
        foreach ([$page - 1 => 'Previous', $page + 1 => 'Next'] as $n => $label) {
            if (!$n || ($n > $page && !$found['more'])) continue;
            $out .= $search ? '<button form="app-search" name="page" value="' . $n . '">' . $label . '</button>'
                : '<a href="' . app_url(null, $which, $n) . '">' . $label . '</a>';
        }
        $out .= '</nav>';
    }
    return $out;
}

function app_sidebar(string $rows, string $which, int $page, string $q): string
{
    global $me;
    $tabs = '';
    foreach (['all' => 'All', 'open' => 'Unsolved', 'solved' => 'Solved'] as $key => $name) {
        $tabs .= '<a href="' . app_url(null, $key, 1) . '"' . ($which === $key ? ' aria-current="page"' : '') . '>' . $name . '</a>';
    }
    $url = app_url(null, $which, 1);
    $list = app_url(null, $which, $page);
    $account = $me ? app_avatar($me['name']) . '<span>' . Text::e($me['name']) . '</span>' : tabler_icon('user') . 'Sign in';
    return '<aside class="app-sidebar" aria-label="Questions"><header class="app-brand"><a href="/forum/" title="Back to the forum">'
        . '<img width="40" height="40" alt="" src="' . BASE . '/images/favicon-192x192.png">Lead-DBS Forum</a>'
        . (($me['team'] ?? false) ? '<a class="app-icon" href="/forum/?show=held" title="Moderation queue" aria-label="Moderation queue">' . tabler_icon('shield-check') . '</a>' : '')
        . '<a class="app-icon" href="/forum/app/ask/" aria-label="Ask a question" title="Ask a question">' . tabler_icon('plus') . '</a></header>'
        . '<form id="app-search" role="search" method="post" action="' . $url . '" hx-post="' . $url . '" hx-trigger="submit, input delay:350ms" hx-target="#app-results" hx-sync="#app-results:replace">'
        . '<button aria-label="Search questions">' . tabler_icon('search') . '</button><input id="app-query" name="q" type="search" placeholder="Search questions" aria-label="Search questions" maxlength="120" value="' . Text::e($q) . '"></form>'
        . '<nav class="app-tabs" aria-label="Filter questions">' . $tabs . '</nav>'
        . '<div id="app-results" hx-get="' . $list . (str_contains($list, '?') ? '&amp;' : '?') . 'refresh=1" hx-trigger="forumRefresh" hx-sync="this:drop">' . $rows . '</div>'
        . '<footer class="app-account"><a href="/forum/app/' . ($me ? 'account' : 'sign-in') . '/">' . $account . tabler_icon('chevron-right') . '</a>'
        . '<button type="button" data-forum-install hidden aria-label="Install app" title="Install app">' . tabler_icon('download') . '<span>Install app</span></button></footer></aside>';
}

/** Never use the raw post table for updates. topic() has applied the same visibility rules as the full forum. */
function app_feed(array $t): string
{
    global $me;
    $published = count(array_filter($t['posts'], static fn($p) => $p['state'] === 'live'));
    $activity = $t['active'] . '-' . max(0, $published - 1);
    $out = '<h1 id="app-title" data-activity="' . $activity . '" data-can-reply="' . (int) app_can_reply($t) . '">' . Text::e($t['title']) . '</h1>';
    if ($t['answer']) $out .= '<a class="app-solved" href="#p' . $t['answer'] . '">' . tabler_icon('circle-check') . 'Solved</a>';
    if ($t['old']) $out .= '<p class="forum-hint">From the old forum. Menus and versions may have changed.</p>';
    foreach ($t['posts'] as $i => $p) {
        if ($i === 1) {
            $count = count($t['posts']) - 1;
            $out .= '<h2 class="app-divider">' . $count . ($count === 1 ? ' reply' : ' replies') . '</h2>';
        }
        $name = $p['name'] ?? ($t['old'] ? ($p['team'] ? 'Team' : 'Forum member') : 'Former member');
        $acts = str_replace('="/forum/', '="/forum/app/', post_actions($t, $p));
        $out .= '<article class="app-message" id="p' . $p['id'] . '">' . app_avatar($name)
            . '<div class="app-text"><header><b>' . Text::e($name) . '</b>' . ($p['team'] ? '<span>Lead-DBS team</span>' : '')
            . '<a href="#p' . $p['id'] . '">' . ago($p['created']) . ($p['edited'] ? ' · edited' : '') . '</a>'
            . ($acts ? '<details><summary aria-label="Post actions">' . tabler_icon('dots') . '</summary><div class="forum-acts">' . $acts . '</div></details>' : '') . '</header>';
        if ($p['reported'] && ($me['team'] ?? false)) $out .= '<p class="forum-wrong">Reported for review</p>';
        if ($p['state'] !== 'live') $out .= '<p class="forum-state">' . ($p['state'] === 'held' ? 'Waiting for team review. Only the author and team can see this post.' : 'Hidden from everyone but the team.') . '</p>';
        $out .= '<div class="prose">' . Text::html($p['body']) . '</div>'
            . ($p['id'] === $t['answer'] ? '<span class="app-solution">' . tabler_icon('check') . 'Solution</span>' : '')
            . '</div></article>';
    }
    return $out;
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
    return '<form id="answer" class="app-compose" method="post" action="/forum/app/' . $id . '/answer/" data-draft="answer-' . $id . '">' . kept($said)
        . ($bad ? '<p class="forum-wrong" role="alert">' . Text::e($wrong->getMessage()) . '</p>' : '')
        . '<textarea id="body" name="body" rows="2" placeholder="Write a reply…" aria-label="Write a reply" aria-describedby="app-safety" required maxlength="' . Forum::BODY . '">' . Text::e($said['body'] ?? '') . '</textarea>'
        . (($fields = who($said, $wrong)) ? '<div class="app-fields">' . str_replace('="/forum/', '="/forum/app/', member()) . $fields . '</div>' : '')
        . '<div class="app-send"><a id="app-safety" href="/privacy-policy/#forum-privacy" title="Remove names, dates, IDs and file paths. Published posts are public.">' . tabler_icon('shield-check') . 'No patient data</a>'
        . '<button type="submit">' . ($me ? 'Send' : 'Continue') . tabler_icon('send') . '</button></div></form>';
}

function app_panel(?array $t, string $list, array $said, ?Problem $wrong): string
{
    global $me;
    if (!$t) return '<div class="app-empty"><h1>Discussions</h1><p>Choose a question or <a href="/forum/app/ask/">ask a new one</a>.</p></div>';
    $id = $t['id'];
    $follow = '';
    if (app_can_reply($t)) {
        if ($me && $me['mail']) {
            $label = $t['follows'] ? 'Stop email updates' : 'Email me new replies';
            $follow = '<form method="post" action="/forum/app/' . $id . '/follow/"><input type="hidden" name="on" value="' . ($t['follows'] ? '0' : '1') . '">'
                . '<button class="app-icon" title="' . $label . '" aria-label="' . $label . '">' . tabler_icon($t['follows'] ? 'bell-ringing' : 'bell') . '</button></form>';
        } else {
            $label = $me ? 'Enable email in your account' : 'Sign in for email updates';
            $follow = '<a class="app-icon" href="/forum/app/' . ($me ? 'account' : 'sign-in') . '/" title="' . $label . '" aria-label="' . $label . '">' . tabler_icon($me ? 'bell-off' : 'bell') . '</a>';
        }
    }
    return '<header class="app-tools"><a href="' . $list . '" class="app-back" aria-label="All questions">' . tabler_icon('arrow-left') . '</a>'
        . '<span>' . tabler_icon('message-circle') . 'Discussion</span>'
        . '<button type="button" class="app-icon needs-js" data-copy-link title="Copy discussion link" aria-label="Copy discussion link">' . tabler_icon('copy') . '</button>'
        . '<a class="app-icon" data-original href="' . at($id) . '" title="Open in forum" aria-label="Open in forum">' . tabler_icon('external-link') . '</a>' . $follow . '</header>'
        . '<div class="app-scroll" tabindex="0" aria-labelledby="app-title"><div id="app-feed" data-topic="' . $id . '" hx-get="/forum/app/' . $id . '/?refresh=1" hx-trigger="forumRefresh" hx-sync="this:drop">' . app_feed($t) . '</div></div>'
        . app_composer($t, $said, $wrong);
}

function app_page(?int $id, array $input = [], array $said = [], ?Problem $wrong = null): never
{
    global $forum, $me, $refresh;
    $hx = ($_SERVER['HTTP_HX_REQUEST'] ?? '') === 'true';
    $target = $hx ? ($_SERVER['HTTP_HX_TARGET'] ?? '') : '';
    $which = in_array($_GET['show'] ?? '', ['open', 'solved'], true) ? $_GET['show'] : 'all';
    $page = max(1, min(5000, (int) ($input['page'] ?? $_GET['page'] ?? 1)));
    $q = trim(mb_substr(mb_scrub($input['q'] ?? ''), 0, 120));
    $list = app_url(null, $which, $page);
    if ($id !== null && $refresh) app_fragment(app_feed($forum->topic($id, $me)));
    if ($id !== null && $target === 'app-panel' && !$wrong) app_fragment(app_panel($forum->topic($id, $me), $list, [], null));

    $found = $q === '' ? $forum->topics($which, $page) : $forum->search($q, $page, 20, $which);
    if ($me && $which === 'all' && $page === 1 && $q === '') {
        $mine = array_filter($forum->mine($me), static fn($r) => $r['state'] === 'held');
        $found['rows'] = array_merge($mine, $found['rows']);
    }
    $selected = $id ?? ($found['rows'][0]['id'] ?? null);
    $rows = app_rows($found, $selected, $which, $page, $q !== '');
    if ($refresh || $target === 'app-results') app_fragment($rows);
    $t = $selected !== null ? $forum->topic($selected, $me) : null;
    $html = '<div class="forum-app" hx-history="false" data-viewer="' . ($me['id'] ?? 0) . '"' . ($id !== null ? ' data-open' : '') . '>'
        . app_sidebar($rows, $which, $page, $q) . '<section id="app-panel" aria-label="Discussion">' . app_panel($t, $list, $said, $wrong) . '</section>'
        . '<div id="app-status" role="status" hidden></div></div>';
    show('Forum app', $html, $wrong?->status ?? 200, workspace: true);
}
