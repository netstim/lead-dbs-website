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
    global $me;
    header('Content-Type: text/html; charset=UTF-8');
    header('Content-Security-Policy: default-src \'none\'; frame-ancestors \'none\'; form-action \'none\'');
    header('X-Forum-Viewer: ' . ($me['id'] ?? 0));
    echo forum_markup($html);
    exit;
}

function app_url(?int $id, string $which, int $page): string
{
    $params = http_build_query(array_filter(['show' => $which === 'all' ? null : $which, 'page' => $page > 1 ? $page : null]));
    return '/forum/app/' . ($id !== null ? "$id/" : '') . ($params ? '?' . Text::e($params) : '');
}

function app_rows(array $found, ?int $selected, string $which, int $page, bool $search): string
{
    $out = '<ul class="forum-list app-questions">';
    foreach ($found['rows'] as $row) {
        $id = $row['id'];
        $url = app_url($id, $which, $search ? 1 : $page);
        $count = $row['answers'];
        $name = $row['name'] ?? ($row['old'] ? 'Old forum' : 'Former member');
        $out .= '<li><a href="' . $url . '" hx-get="' . $url . '" hx-target="#app-panel" hx-push-url="true" hx-sync="#app-panel:replace"'
            . ' data-question="' . $id . '" data-activity="' . $row['active'] . '-' . $count . '"' . ($id === $selected ? ' aria-current="page"' : '') . '>'
            . app_initials($name)
            . '<span class="app-byline"><span class="app-author">' . Text::e($name) . '</span>'
            . '<span class="app-new"><span class="sr-only">New</span></span>'
            . ($row['answer'] ? '<span class="app-solved" title="Solved">' . tabler_icon('circle-check') . '<span class="sr-only">Solved</span></span>' : '')
            . ($row['state'] === 'held' ? '<span>In review</span>' : '') . ago($row['active']) . '</span>'
            . '<span class="app-subject">' . Text::e($row['title']) . '</span>'
            . ($count ? '<span class="app-replies">' . tabler_icon('message-circle') . $count . '<span class="sr-only">' . ($count === 1 ? 'reply' : 'replies') . '</span></span>' : '')
            . '</a></li>';
    }
    $out .= '</ul>';
    if (!$found['rows']) {
        $out .= '<p class="app-empty">' . ($search ? 'No matching questions.' : 'No questions here yet.') . ' '
            . ($search || $which !== 'all' || $page > 1 ? '<a href="/forum/app/">See all questions</a>'
                : '<a href="/manual/common-questions/">Browse the manual</a>') . '</p>';
    }
    if ($page > 1 || $found['more']) {
        $out .= '<nav class="forum-pages" aria-label="More questions">';
        foreach ([$page - 1 => 'Previous', $page + 1 => 'Next'] as $n => $label) {
            if (!$n || ($n > $page && !$found['more'])) continue;
            $out .= $search ? '<button class="forum-act" form="app-search" name="page" value="' . $n . '">' . $label . '</button>'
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
    foreach (['all' => 'All', 'open' => 'Open', 'solved' => 'Solved'] as $key => $name) {
        $tabs .= '<a href="' . app_url(null, $key, 1) . '"' . ($which === $key ? ' aria-current="page"' : '') . '>' . $name . '</a>';
    }
    $url = app_url(null, $which, 1);
    $list = app_url(null, $which, $page);
    return '<aside class="app-sidebar" id="app-sidebar" aria-label="Questions"><header class="app-heading">'
        . '<h2>Discussions</h2>'
        . '<a class="app-create" href="/forum/app/ask/">' . tabler_icon('plus') . 'New question</a></header>'
        . '<form id="app-search" class="forum-search" role="search" method="post" action="' . $url . '" hx-post="' . $url . '" hx-trigger="submit, input delay:350ms" hx-target="#app-results" hx-sync="#app-results:replace">'
        . '<button class="icon-button" aria-label="Search discussions">' . tabler_icon('search') . '</button><input id="app-query" name="q" type="search" placeholder="Search discussions" aria-label="Search discussions" aria-keyshortcuts="/" maxlength="120" value="' . Text::e($q) . '"><kbd class="needs-js" aria-hidden="true">/</kbd></form>'
        . '<nav class="forum-tabs" aria-label="Filter questions">' . $tabs . '</nav>'
        . '<div id="app-results" hx-get="' . $list . (str_contains($list, '?') ? '&amp;' : '?') . 'refresh=1" hx-trigger="forumRefresh" hx-sync="this:drop">' . $rows . '</div>'
        . '<footer class="app-account"><a class="forum-me" href="/forum/app/' . ($me ? 'account' : 'sign-in') . '/">' . ($me ? app_initials($me['name']) : tabler_icon('user')) . '<span>' . Text::e($me['name'] ?? 'Sign in') . '</span>' . tabler_icon('chevron-right') . '</a>'
        . (($me['team'] ?? false) ? '<a class="icon-button" href="/forum/?show=held" title="Moderation queue" aria-label="Moderation queue">' . tabler_icon('shield-check') . '</a>' : '')
        . '<button type="button" class="icon-button" data-forum-install hidden title="Install app" aria-label="Install app">' . tabler_icon('download') . '</button></footer></aside>';
}

/** Use only the name chosen for public posts, never a private profile field. */
function app_initials(string $name): string
{
    $words = preg_split('/\s+/u', trim($name));
    $letters = mb_substr($words[0], 0, 1) . (count($words) > 1 ? mb_substr(end($words), 0, 1) : '');
    return '<span class="app-initials" data-tone="' . (crc32($name) % 5) . '" aria-hidden="true">' . Text::e(mb_strtoupper($letters)) . '</span>';
}

/** Never use the raw post table for updates. topic() has applied the same visibility rules as the full forum. */
function app_feed(array $t): string
{
    global $me;
    $published = count(array_filter($t['posts'], static fn($p) => $p['state'] === 'live'));
    $activity = $t['active'] . '-' . max(0, $published - 1);
    $out = '<header class="app-topic"><h1 id="app-title" data-activity="' . $activity . '" data-can-reply="' . (int) app_can_reply($t) . '">' . Text::e($t['title']) . '</h1>'
        . ($t['answer'] ? '<a class="app-solved" href="#p' . $t['answer'] . '" title="View solution">' . tabler_icon('circle-check') . 'Solved</a>' : '') . '</header>';
    if ($t['old']) $out .= '<p class="forum-hint">From the old forum. Menus and versions may have changed.</p>';
    foreach ($t['posts'] as $i => $p) {
        if ($i === 1) {
            $count = count($t['posts']) - 1;
            $out .= '<h2 class="forum-count">' . $count . ($count === 1 ? ' reply' : ' replies') . '</h2>';
        }
        $name = $p['name'] ?? ($t['old'] ? ($p['team'] ? 'Team' : 'Forum member') : 'Former member');
        $acts = str_replace('="/forum/', '="/forum/app/', post_actions($t, $p));
        $solved = $p['id'] === $t['answer'];
        $out .= '<article class="forum-post app-message' . ($solved ? ' is-answer' : '') . ($p['state'] === 'hidden' ? ' is-hidden' : '') . '" id="p' . $p['id'] . '">'
            . app_initials($name) . '<header class="forum-post__who"><b>' . Text::e($name) . '</b>' . ($p['team'] ? '<span class="forum-team">Lead-DBS team</span>' : '')
            . '<a href="#p' . $p['id'] . '">' . ago($p['created']) . ($p['edited'] ? ' · edited' : '') . '</a>'
            . ($solved ? '<span class="app-solved app-solution">' . TICK . 'Solution</span>' : '')
            . ($acts ? '<details><summary class="icon-button" aria-label="Post actions">' . tabler_icon('dots') . '</summary><div class="forum-acts">' . $acts . '</div></details>' : '') . '</header>';
        if ($p['reported'] && ($me['team'] ?? false)) $out .= '<p class="forum-wrong">Reported for review</p>';
        if ($p['state'] !== 'live') $out .= '<p class="forum-state">' . ($p['state'] === 'held' ? 'Waiting for team review. Only the author and team can see this post.' : 'Hidden from everyone but the team.') . '</p>';
        $out .= '<div class="prose">' . Text::html($p['body']) . '</div></article>';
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

function app_panel(?array $t, string $list, array $said, ?Problem $wrong): string
{
    global $me, $root;
    if (!$t) {
        // Give the first visitor real answers, without seeding the forum with example posts.
        $questions = json_decode((string) @file_get_contents($root . BASE . '/forum-shell/questions.json'), true) ?: [];
        $links = '';
        foreach (array_slice($questions, 0, 4) as $question) {
            $links .= '<li><a href="' . Text::e($question['url']) . '">' . Text::e($question['title']) . tabler_icon('chevron-right') . '</a></li>';
        }
        return '<div class="app-scroll app-guide"><p class="label">From the manual</p><h1>Common questions</h1>'
            . '<ul class="forum-list">' . $links . '</ul><a class="link" href="/manual/common-questions/">All common questions</a></div>';
    }
    $id = $t['id'];
    $follow = '';
    if (app_can_reply($t)) {
        if ($me && $me['mail']) {
            $label = $t['follows'] ? 'Stop email updates' : 'Email me new replies';
            $follow = '<form method="post" action="/forum/app/' . $id . '/follow/"><input type="hidden" name="on" value="' . ($t['follows'] ? '0' : '1') . '">'
                . '<button class="app-follow" title="' . $label . '" aria-label="' . $label . '">' . tabler_icon($t['follows'] ? 'bell-ringing' : 'bell') . '<span>' . ($t['follows'] ? 'Following' : 'Follow') . '</span></button></form>';
        } else {
            $label = $me ? 'Enable email in your account' : 'Sign in for email updates';
            $follow = '<a class="app-follow" href="/forum/app/' . ($me ? 'account' : 'sign-in') . '/" title="' . $label . '" aria-label="' . $label . '">' . tabler_icon($me ? 'bell-off' : 'bell') . '<span>Follow</span></a>';
        }
    }
    return '<header class="app-tools"><a href="' . $list . '" class="app-back">' . tabler_icon('arrow-left') . 'Discussions</a>'
        . '<button class="icon-button app-toggle needs-js" type="button" aria-controls="app-sidebar" aria-expanded="true" title="Toggle sidebar" aria-label="Toggle sidebar">' . tabler_icon('layout-sidebar') . '</button>'
        . '<nav class="app-path" aria-label="Breadcrumb"><a href="/forum/">Forum</a>' . tabler_icon('chevron-right') . 'Question #' . $id . '</nav>'
        . $follow . '<button type="button" class="icon-button needs-js" data-copy-link title="Copy discussion link" aria-label="Copy discussion link">' . tabler_icon('link') . '</button>'
        . '<a class="icon-button" data-original href="' . at($id) . '" title="Open in forum" aria-label="Open in forum">' . tabler_icon('external-link') . '</a></header>'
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
