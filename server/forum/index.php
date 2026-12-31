<?php
declare(strict_types=1);

// The forum of the site, everything under /forum/ (README.md in this folder). The pages are PHP, but their frame is a page of the
// Hugo site (/forum-shell/, layouts/forum.html), so that header, footer and styles are always the site's own. Without script
// everything works with plain links and forms; assets/js/main/forum.js adds the similar questions while somebody types.
//   /forum/ ?show=open|held ?q=…  ?page=2     the questions
//   /forum/app/  /forum/app/12/               the same questions in the installable discussion view
//   /forum/ask/                               a new one
//   /forum/12/                                a question and its answers
//   /forum/code/  /forum/account/             signing in, one's own account
// Addresses are written from the site's root. Where the site stands in a folder (the preview, /dev/), show(), go() and cookie() add it.
ini_set('display_errors', '0');
require_once __DIR__ . '/Text.php';
require_once __DIR__ . '/Forum.php';
require_once __DIR__ . '/MailStats.php';

use LeadForum\Forum;
use LeadForum\Problem;
use LeadForum\Text;

mb_internal_encoding('UTF-8');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: SAMEORIGIN');
// Origin is required for form POSTs. Referring paths and query strings stay in the browser.
header('Referrer-Policy: strict-origin');
header('Cache-Control: private, no-store');
const SESSION = 'lead_forum', CODE = 'lead_forum_code', NOTE = 'lead_forum_note';
/** what the next page says after something was done (go) */
const NOTES = ['revise' => 'Changes requested. The author can now revise the post.', 'reject' => 'Submission declined.', 'opened' => 'Review updates marked as read.',
    'access' => 'Staff settings updated.', 'backup' => 'Private backup completed.',
    'in-follow' => 'You are signed in. Choose Follow to get updates.',
    'in-report' => 'You are signed in. Choose Report for review on the post to notify the team.',
    'following' => 'Added to Following.', 'unfollowed' => 'Removed from Following.', 'report' => 'The team will review this post.', 'dismiss' => 'Report closed.', 'review' => 'Saved for review before publication.', 'asked' => 'Question posted.', 'asked-held' => 'Thank you. The team will review your post before publication.', 'answered' => 'Answer posted.', 'answered-held' => 'Thank you. The team will review your post before publication.',
    'expired-draft' => 'You are signed in. Your draft expired after 24 hours and was not posted.',
    'in' => 'You are signed in.', 'out' => 'You are signed out.', 'forgotten' => 'Your account is deleted.', 'saved' => 'Saved.', 'again' => 'We sent you a new code.', 'changed' => 'This was changed in the meantime. Here is how it stands now.',
    'follow' => 'We email you about new answers.', 'unfollow' => 'No more emails about this question.', 'approve' => 'Published.', 'hide' => 'Hidden. Only the team can see it.', 'delete' => 'Deleted.', 'solve' => 'Marked as the solution.', 'unsolve' => 'No longer the solution.', 'block' => 'Blocked. Everything they wrote is hidden.', 'unblock' => 'Unblocked. What they wrote stays hidden until you publish it.'];

$root = $_SERVER['DOCUMENT_ROOT'] ?? '';
$e = Text::e(...);

/** Add the account check and the site prefix to partial responses as well as full pages. */
function forum_markup(string $html): string
{
    global $me;
    // every form says for whom it was made (the request, below): somebody else may sign in in another tab. autocomplete="off": "Back" must
    // not put old words into a form that was made anew, for somebody else or from a newer text; forum.js brings them back where they fit
    $html = preg_replace('~<form ([^>]*method="post"[^>]*)>~', '<form autocomplete="off" $1><input type="hidden" name="who" value="' . ($me['id'] ?? '') . '">', $html);
    // our own links, and those that people write to a page of this site (Text::line); their quotes are escaped
    if (BASE !== '') $html = preg_replace('~ (href|(?:form)?action|hx-get|hx-post)="/(?!/)~', ' $1="' . BASE . '/', $html);
    return $html;
}

/** the site's frame around a page of the forum; ends the request */
function show(string $title, string $html, int $status = 200, string $about = '', ?string $path = null, bool $workspace = false): never
{
    global $root, $e, $config, $me;
    $shell = (string) @file_get_contents($root . BASE . '/forum-shell/index.html');
    if (APP_VIEW && !$workspace) {
        // The account, sign-in, moderation and other forms are the same in both views.
        $html = preg_replace('~ (href|(?:form)?action)="/forum/~', ' $1="/forum/app/', $html);
        $html = app_frame('', '<section class="app-page">' . $html . '</section>');
    }
    $html = forum_markup($html);
    $hole = '<div data-forum></div>';
    if (substr_count($shell, $hole) !== 1) {
        http_response_code(503);
        header('Content-Type: text/plain; charset=UTF-8');
        exit('The forum is not available right now. Please try again later.');
    }
    http_response_code($status);
    header('Content-Type: text/html; charset=UTF-8');
    header('Cache-Control: private, no-store');
    if (preg_match('/^([a-z-]+)(?:\.(\d+))?$/D', is_string($_COOKIE[NOTE] ?? null) ? $_COOKIE[NOTE] : '', $note) && isset(NOTES[$note[1]])) {
        cookie(NOTE, '', 0);
        $html .= '<p class="forum-note" role="status" data-done="' . $note[1] . '" data-of="' . ($note[2] ?? '') . '">' . $e(NOTES[$note[1]]) . '</p>';
    }
    $head = '<title>' . $e($title) . ' – Lead-DBS</title>';
    if ($about !== '') $head .= '<meta name="description" content="' . $e($about) . '">';
    $head .= $path === null || $status !== 200 ? '<meta name="robots" content="noindex">' : '<link rel="canonical" href="' . $e(rtrim($config['site'], '/') . $path) . '">';
    // the frame's own title, description, address and pictures for sharing make room for those of the question
    [$top, $rest] = explode('</head>', $shell, 2);
    $top = preg_replace(['~<title>.*?</title>~s', '~<meta [^>]*name="?(?:description|robots)"?[^>]*>~', '~<link [^>]*rel="?canonical"?[^>]*>~', '~<meta [^>]*property="?og:[^>]*>~', '~<script [^>]*type="?application/ld\+json"?[^>]*>.*?</script>~s'], '', $top);
    if (APP_VIEW) {
        $top = preg_replace('~<link [^>]*rel="?manifest"?[^>]*>~', '', $top);
        $head .= app_head();
    }
    $page = $top . $head . '</head>' . $rest;
    // the frame's inline scripts are the only ones that may run here
    preg_match_all('~<script(?![^>]*\ssrc=)[^>]*>(.*?)</script>~s', $page, $scripts);
    $hashes = implode(' ', array_map(static fn($s) => "'sha256-" . base64_encode(hash('sha256', $s, true)) . "'", $scripts[1]));
    header("Content-Security-Policy: default-src 'self'; script-src 'self' $hashes; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'");
    echo str_replace($hole, $html, $page);
    exit;
}

/** @param string $note a key of NOTES, with the number of the question where a draft belongs to one */
function go(string $to, string $note = ''): never
{
    if ($note !== '') cookie(NOTE, $note, 60);
    http_response_code(303);
    header('Cache-Control: no-store');
    if (APP_VIEW && str_starts_with($to, '/forum/')) $to = '/forum/app/' . substr($to, 7);
    header('Location: ' . BASE . $to);
    exit;
}

function cookie(string $name, string $value, int $seconds): void
{
    global $config;
    setcookie($name, $value, ['expires' => $value === '' ? 1 : time() + $seconds, 'path' => BASE . '/forum/', 'secure' => str_starts_with($config['site'], 'https:'), 'httponly' => true, 'samesite' => 'Lax']);
}

/** Stable even when edited. Never copy a title into logs, notifications or browser history. */
function at(int $id): string
{
    return "/forum/$id/";
}

/** an email in plain text; to a folder in the tests and the preview */
function mailto(string $to, string $subject, string $body): bool
{
    global $config;
    $headers = ['From' => 'Lead-DBS forum <' . $config['from'] . '>', 'MIME-Version' => '1.0', 'Content-Type' => 'text/plain; charset=UTF-8', 'Content-Transfer-Encoding' => 'base64', 'Auto-Submitted' => 'auto-generated'];
    $subject = mb_encode_mimeheader(preg_replace('/[\r\n]+/', ' ', $subject), 'UTF-8', 'B', "\r\n");
    $text = $body . "\n\n-- \nLead-DBS forum\n" . rtrim($config['site'], '/') . "/forum/\nNobody reads replies to this email. Please answer on the page.\n";
    if ($config['delivery'] === 'outbox') {
        $lines = "To: $to\r\nSubject: " . mb_decode_mimeheader($subject) . "\r\n";
        $sent = @file_put_contents(rtrim($config['outbox'], '/') . '/' . sprintf('%.6f', microtime(true)) . '-' . bin2hex(random_bytes(3)) . '.eml', "$lines\r\n$text") !== false;
        if (!$sent) { @touch(dirname($config['database']) . '/mail-failed'); error_log('Lead forum: the server did not take an email'); }
        return $sent;
    }
    $sent = @mail($to, $subject, chunk_split(base64_encode($text)), $headers, $config['envelope_sender'] ? '-f' . $config['from'] : '');
    if (!$sent) { @touch(dirname($config['database']) . '/mail-failed'); error_log('Lead forum: the server did not take an email'); }
    return $sent;
}

/** tells the ones who follow a question about a post that is out, and the team (unless it just published it) about a new question or a post that waits */
function tell(array $post, bool $team = true): void
{
    global $config, $forum;
    $site = rtrim($config['site'], '/');
    $where = $site . at($post['topic']) . '#p' . $post['id'];
    // Edits, redactions and deletion must work without having to recall private email copies.
    $words = "Open the discussion on the forum.\n\n$where";
    $told = [];
    if ($post['state'] === 'live' && !$post['question']) {
        foreach ($forum->listeners($post) as $p) {
            $told[] = $p['email'];
            mailto($p['email'], 'New answer on the Lead-DBS forum', $words . "\n\nNo more emails about this question:\n$site/forum/quiet/?q={$post['topic']}&p={$p['id']}&k=" . $forum->pass($p['id'], $post['topic']));
        }
    }
    if ($team && ($post['state'] === 'held' || $post['question'])) {
        foreach (array_diff($config['alerts'], $told) as $to) {
            mailto($to, $post['state'] === 'held' ? 'A forum post needs review' : 'New question on the Lead-DBS forum', $words);
        }
    }
}

/** sends a code and leads to the page that asks for it */
function ask_code(string $email, string $name, ?array $draft, string $next = ''): never
{
    global $forum, $config;
    $forum->reserveCode($email, $_SERVER['REMOTE_ADDR'] ?? '');
    ['id' => $id, 'code' => $code, 'created' => $created] = $forum->code($email, $name, $draft, carried());
    try {
        send_code($email, $code, $created);
    } catch (Problem $wrong) {
        $forum->drop($id);   // the code before, and the text it keeps, stay
        throw $wrong;
    }
    $forum->drop(carried());
    keep_code($id, $next);
    go('/forum/code/' . ($config['demo'] ? "?demo=$code" : ''));
}

/** The optional destination travels with this request, including resends. Old cookies contain just the ID. */
function keep_code(string $id, string $next): void
{
    cookie(CODE, $id . ($next === '' ? '' : '.' . $next), 86400);
}

function code_cookie(): string
{
    return is_string($_COOKIE[CODE] ?? null) ? $_COOKIE[CODE] : '';
}

/** the code this browser waits for, or whose text it keeps */
function carried(): string
{
    return explode('.', code_cookie(), 2)[0];
}

function forget_draft(): void
{
    global $forum;
    $forum->drop(carried());
    cookie(CODE, '', 0);
}

function code_time(int $created): string
{
    return gmdate('H:i:s', $created) . ' UTC';
}

function send_code(string $email, string $code, int $created): void
{
    global $config;
    $when = code_time($created);
    $start = hrtime(true);
    $sent = mailto($email, "$code is your code for the Lead-DBS forum", "Your code: $code\nRequested at $when\n\nEnter it in the browser where you requested it. It works for 20 minutes.\nIf you didn’t ask for it, you can ignore this email.");
    // Time to local acceptance only. Never log the recipient, code or request URL.
    $ms = (int) round((hrtime(true) - $start) / 1e6);
    LeadForum\MailStats::record($config['database'], $sent, $ms);
    header("Server-Timing: mail;dur=$ms");
    if ($ms >= 1000) error_log("Lead forum: slow sign-in mail handoff ($ms ms)");
    if (!$sent) throw new Problem('We couldn’t send the email. Try again later.', 503);
}

/** what somebody wrote goes out, or waits for the team */
function publish(array $me, array $draft, bool $kept = false): never
{
    global $forum;
    $post = isset($draft['topic']) ? $forum->answer($me, (int) $draft['topic'], (string) $draft['body']) : $forum->ask($me, (string) $draft['title'], (string) $draft['body'],
        $draft['category'] ?? '', (bool) ($draft['illustrations'] ?? false));
    if ($kept) forget_draft();   // page_draft
    if (!isset($post['again'])) tell($post);
    go(at($post['topic']) . ($post['question'] ? '' : '#p' . $post['id']), (isset($draft['topic']) ? 'answered' : 'asked') . ($post['state'] === 'held' ? '-held' : '') . '.' . $post['topic']);
}

// ---------------------------------------------------------------- pieces of the pages

function ago(int $time): string
{
    global $e;
    $s = time() - $time;
    $words = match (true) { $s < 90 => 'just now', $s < 5400 => round($s / 60) . ' min ago', $s < 86400 => round($s / 3600) . ' h ago', $s < 86400 * 14 => round($s / 86400) === 1.0 ? 'yesterday' : round($s / 86400) . ' days ago', default => gmdate('j M Y', $time) };
    return '<time datetime="' . gmdate('c', $time) . '" title="' . gmdate('j F Y, H:i', $time) . ' UTC">' . $words . '</time>';
}

function head(string $title, string $more = '', bool $back = true): string
{
    if (APP_VIEW) {
        return '<header class="page-head"><a class="app-return" href="/forum/">' . tabler_icon('arrow-left') . 'Discussions</a>'
            . '<h1>' . Text::e($title) . '</h1>' . $more . '</header>';
    }
    return '<header class="page-head"><div class="wrap page-head__words">' . ($back ? '<nav class="breadcrumb" aria-label="Breadcrumb"><ol><li><a href="/community/">Community</a></li><li class="breadcrumb__parent"><a href="/forum/">Forum</a></li></ol></nav>' : '')
        . '<h1>' . Text::e($title) . '</h1>' . $more . '</div></header>';
}

function field(string $name, string $label, string $value, ?Problem $wrong, string $extra = '', string $hint = '', string $type = 'text', bool $wide = true, bool $must = true): string
{
    global $e;
    $bad = $wrong && $wrong->field === $name;
    $about = trim(($hint ? "$name-hint " : '') . ($bad ? "$name-wrong" : ''));
    $with = "id=\"$name\" name=\"$name\" " . ($must ? 'required ' : '') . $extra . ($about ? " aria-describedby=\"$about\"" : '') . ($bad ? ' aria-invalid="true" autofocus' : '');
    return '<div class="field' . ($wide ? ' field--full' : '') . '"><label for="' . $name . '">' . $label . '</label>'
        . ($type === 'textarea' ? "<textarea $with rows=\"9\">" . $e($value) . '</textarea>' : "<input type=\"$type\" $with value=\"" . $e($value) . '">')
        . ($hint ? "<p class=\"forum-hint\" id=\"$name-hint\">$hint</p>" : '') . ($bad ? "<p class=\"forum-wrong\" id=\"$name-wrong\">" . $e($wrong->getMessage()) . '</p>' : '') . '</div>';
}

/** the text of this form is the one this browser keeps (page_draft): it goes when the form is sent */
function kept(array $said): string
{
    return isset($said['kept']) ? '<input type="hidden" name="kept" value="1">' : '';
}

/** somebody signed in sends something: a new account gets its name first */
function named(array $me, array $said): array
{
    global $forum;
    if ($me['name'] !== 'New member') return $me;
    $forum->call($me['id'], $said['name'] ?? '');
    return ['name' => Forum::name($said['name'] ?? '')] + $me;
}

/** one of several, or none: a list the browser opens */
function choice(string $name, string $label, array $options, string $value): string
{
    $out = '';
    foreach ($options as $key => $o) $out .= '<option value="' . Text::e((string) $key) . '"' . ((string) $key === $value ? ' selected' : '') . '>' . Text::e($o) . '</option>';
    return "<div class=\"field\"><label for=\"$name\">$label</label><select id=\"$name\" name=\"$name\">$out</select></div>";
}

/** what is wrong with a form as a whole */
function alert(?Problem $wrong): string
{
    if ($wrong?->status === 200) return '<p class="forum-state">' . Text::e($wrong->getMessage()) . '</p>';
    return $wrong && $wrong->field === '' ? '<p class="forum-wrong" role="alert">' . Text::e($wrong->getMessage()) . '</p>' : '';
}

const MARKS = 'Put ``` on a line of its own before and after code or an error message.';
const PATIENT = '<p class="forum-patient field--full"><strong>No patient data.</strong> Remove names, dates, IDs and file paths before typing. Published posts are searchable by anyone. <a href="/privacy-policy/#forum-privacy">Forum privacy</a></p>';

/** above a form that also makes an account: for who has one already */
function member(): string
{
    global $me;
    return $me ? '' : '<p class="forum-hint field--full">Already have an account? <a href="/forum/sign-in/">Sign in</a> first.</p>';
}

/** name and email, for somebody we don't know yet; the name alone for a new account that has none */
function who(array $said, ?Problem $wrong): string
{
    global $me;
    if ($me && $me['name'] !== 'New member') return '';
    if ($me) return field('name', 'Name <span class="field__opt">everyone sees it</span>', $said['name'] ?? '', $wrong, 'autocomplete="name" maxlength="60"');
    return field('name', 'Name <span class="field__opt">everyone sees it</span>', $said['name'] ?? '', $wrong, 'autocomplete="name" maxlength="60"')
        . field('email', 'Email <span class="field__opt">only we see it</span>', $said['email'] ?? '', $wrong, 'autocomplete="email" maxlength="254"', 'We send you a code to confirm it, and an email when somebody answers. No password.', 'email')
        . '<p class="forum-trap" aria-hidden="true"><label>Website <input name="website" tabindex="-1" autocomplete="off"></label></p>';
}

function button(string $what, array $post, string $label, string $class = 'forum-act', bool $sure = false): string
{
    $queue = isset($post['queue']) ? '<input type="hidden" name="queue" value="' . Text::e($post['queue']) . '">' : '';
    return '<form method="post" action="/forum/do/">' . $queue
        . '<input type="hidden" name="post" value="' . $post['id'] . '"><input type="hidden" name="seen" value="' . Forum::seen($post) . '">'
        . ($sure ? '<input type="hidden" name="sure" value="1">' : '')
        . '<button class="' . $class . '" name="what" value="' . $what . '">' . $label . '</button></form>';
}

const TICK = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** @param bool|array $waiting whether the reader may know of answers that wait for the team, or for which questions */
function rows(array $rows, bool|array $waiting = false): string
{
    global $e;
    $out = '';
    foreach ($rows as $t) {
        $n = (int) $t['answers'];
        $out .= '<li><a href="' . at($t['id']) . '"><span class="forum-list__title">' . $e($t['title']) . '</span><span class="forum-list__words">' . $e(Text::plain($t['body'], 150)) . '</span>'
            . '<span class="forum-list__meta">' . ($t['answer'] ? '<span class="forum-solved">' . TICK . 'Solved</span>' : '') . ($t['state'] === 'held' ? '<span>Waiting</span>' : '') . '<span>' . ($t['waiting'] && (is_array($waiting) ? in_array($t['id'], $waiting, true) : $waiting) ? 'An answer waits for the team' : ($n ? $n . ($n === 1 ? ' answer' : ' answers') : 'No answer yet')) . '</span>' . ($t['old'] ? '<span>Old forum, ' . gmdate('Y', $t['created']) . '</span>' : '<span>' . $e($t['name'] ?? 'Former member') . '</span><span>' . ago($t['active']) . '</span>') . '</span></a></li>';
    }
    return "<ol class=\"forum-list\">$out</ol>";
}

/** the common questions of the manual that fit, before the questions of the forum */
function common(string $q, int $most): string
{
    global $root;
    $out = '';
    foreach (Forum::common($root . BASE . '/forum-shell/questions.json', $q, $most) as $c) $out .= '<li><a href="' . Text::e($c['url']) . '"><span class="forum-list__title">' . Text::e($c['title']) . '</span><span class="forum-list__words">' . Text::e($c['text']) . '</span></a></li>';
    return $out === '' ? '' : "<h2 class=\"forum-count\">Common questions</h2><ol class=\"forum-list\">$out</ol>";
}

// ---------------------------------------------------------------- the pages

function page_list(array $input): never
{
    global $forum, $me, $e;
    $q = trim(is_string($input['q'] ?? null) ? mb_substr(mb_scrub($input['q']), 0, 120) : '');
    $which = in_array($input['show'] ?? '', ['open', 'held', 'hidden'], true) ? $input['show'] : 'all';
    if (in_array($which, ['held', 'hidden'], true) && !($me['team'] ?? false)) $which = 'all';
    $page = max(1, min(5000, (int) (is_string($input['page'] ?? null) ? $input['page'] : 1)));
    $found = $q !== '' ? $forum->search($q, $page) : $forum->topics($which, $page);
    $tab = static fn(string $key, string $to, string $label) => '<a href="' . $to . '"' . ($q === '' && $which === $key ? ' aria-current="page"' : '') . ">$label</a>";
    $html = head('Forum', '<p class="page-lead">Check the <a href="/manual/common-questions/">common questions</a> first. For anything else, ask here.</p><div class="btn-row"><a class="btn btn--primary" href="/forum/ask/">Ask a question</a><a class="btn btn--secondary" href="/forum/app/">Open app</a></div>', false)
        . '<div class="wrap forum"><div class="forum-bar' . (($me['team'] ?? false) ? ' forum-bar--team' : '') . '"><nav class="forum-tabs" aria-label="Questions">' . $tab('all', '/forum/', 'All') . $tab('open', '/forum/?show=open', 'Unsolved')
        . (($me['team'] ?? false) ? $tab('held', '/forum/?show=held', 'Waiting <span class="num">' . $forum->waiting() . '</span>') . $tab('hidden', '/forum/?show=hidden', 'Hidden') : '') . '</nav>'
        . '<form id="forum-search" class="forum-search" role="search" method="post" action="/forum/"><button type="submit" hidden>Search</button><label class="sr-only" for="q">Search the questions</label><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4.2-4.2"/></svg><input id="q" type="search" name="q" placeholder="Search the questions" value="' . $e($q) . '" maxlength="120">'
        . ($q === '' ? '' : '<a href="/forum/" aria-label="Clear the search"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></a>') . '</form>'
        . ($me ? '<a class="forum-me" href="/forum/account/">' . $e($me['name']) . '</a>' : '<a class="forum-me" href="/forum/sign-in/">Sign in</a>') . '</div>';
    if ($me && ($updates = $forum->feedbackCount($me))) $html .= '<p class="forum-state"><a class="link" href="/forum/updates/">Review updates (' . $updates . ')</a></p>';
    $common = $q === '' || $page > 1 ? '' : common($q, 4);
    if ($common !== '') $html .= $common . '<h2 class="forum-count">Forum</h2>';
    if ($me && !$me['team'] && $which === 'all' && $q === '' && $page === 1 && $mine = $forum->mine($me)) $html .= '<h2 class="forum-count">Yours, waiting for the team</h2>' . rows($mine, true) . '<h2 class="forum-count">All questions</h2>';
    if ($which === 'hidden' && $q === '' && $blocked = $forum->blocked()) $html .= '<h2 class="forum-count">Blocked</h2><ul class="forum-people">' . implode('', array_map(static fn($p) => '<li><span>' . $e("{$p['name']}, {$p['email']}") . '</span><form method="post" action="/forum/unblock/"><button class="forum-act" name="person" value="' . $p['id'] . '">Unblock</button></form></li>', $blocked)) . '</ul>';
    $html .= $found['rows'] ? rows($found['rows'], $me ? ($me['team'] ?: array_column($forum->mine($me), 'id')) : false) : '<p class="forum-none">' . ($q !== '' ? ($common !== '' ? 'No matching questions in the forum.' : 'No matching questions. <button class="link" form="forum-search" name="prefill" value="1" formaction="/forum/ask/">Ask a new one</button>.') : ($which === 'all' ? 'No questions yet.' : 'Nothing here.')) . '</p>';
    $link = static function (int $n, string $label) use ($q, $which, $e, $page): string {
        $class = $n < $page ? 'class="link link--back"' : 'class="link"';
        if ($q !== '') return '<button ' . $class . ' form="forum-search" name="page" value="' . $n . '">' . $label . '</button>';
        $args = http_build_query(array_filter(['show' => $which === 'all' ? null : $which, 'page' => $n > 1 ? $n : null]));
        return '<a ' . $class . ' href="/forum/' . ($args ? '?' . $e($args) : '') . '">' . $label . '</a>';
    };
    if ($page > 1 || $found['more']) $html .= '<nav class="forum-pages" aria-label="Pages">' . ($page > 1 ? $link($page - 1, $q === '' ? 'Newer' : 'Back') : '<span></span>') . ($found['more'] ? $link($page + 1, $q === '' ? 'Older' : 'More') : '') . '</nav>';
    show('Forum', $html . '</div>', 200, 'Questions and answers about Lead-DBS: installation, errors and analyses.', $q === '' && $which === 'all' && $page === 1 ? '/forum/' : null);
}

/** The two bundled public examples are the only images a post can reference. */
function example_pictures(): string
{
    $out = '<div class="app-pictures">';
    foreach (['front', 'top'] as $angle) {
        $path = '/forum-assets/cohort-' . $angle . '.webp';
        $out .= '<a href="' . $path . '"><img src="' . BASE . $path . '" alt="Example electrodes, ' . $angle . ' view" width="158" height="96" loading="lazy"></a>';
    }
    return $out . '</div>';
}

function question_options(array $said, ?Problem $wrong): string
{
    $topic = $said['category'] ?? (is_string($_GET['category'] ?? null) ? $_GET['category'] : '');
    $checked = !empty($said['illustrations']) ? ' checked' : '';
    return '<div class="field--full">' . choice('category', 'Topic', ['' => 'General'] + Forum::CATEGORIES, $topic)
        . ($wrong?->field === 'category' ? '<p class="forum-wrong" role="alert">' . Text::e($wrong->getMessage()) . '</p>' : '') . '</div>'
        . '<div class="field--full app-examples"><div class="field field--check"><input type="checkbox" id="illustrations" name="illustrations" value="1"' . $checked . '>'
        . '<label for="illustrations">Include the two example views from Lead-DBS</label></div>' . example_pictures() . '</div>';
}

function page_ask(array $said = [], ?Problem $wrong = null): never
{
    global $me;
    $said += ['title' => is_string($_GET['title'] ?? null) ? mb_substr(mb_scrub($_GET['title']), 0, Forum::TITLE) : ''];
    show('Ask a question', head('Ask a question') . '<div class="wrap forum forum--form">' . alert($wrong) . '<form class="form" method="post" action="/forum/ask/" data-draft="ask">' . kept($said) . PATIENT . member()
        . (APP_VIEW ? question_options($said, $wrong) : '')
        . field('title', 'Your question in one sentence', $said['title'], $wrong, 'maxlength="' . Forum::TITLE . '" autocomplete="off" placeholder="Why is the VTA not calculated?" aria-description="As you type, the forum searches for similar questions." data-similar="' . BASE . '/forum/similar"')
        . '<div class="forum-similar" data-similar-list hidden aria-live="polite"></div>'
        . field('body', 'What happened?', $said['body'] ?? '', $wrong, 'maxlength="' . Forum::BODY . '"', 'Include the step, the shortest relevant error excerpt, your Lead-DBS and MATLAB versions and operating system. ' . MARKS, 'textarea')
        . who($said, $wrong) . '<div class="btn-row"><button class="btn btn--primary">' . ($me ? 'Ask' : 'Continue') . '</button></div></form></div>', $wrong?->status ?? 200);
}

function post_actions(array $t, array $p, ?string $queue = null): string
{
    global $forum, $me;
    $first = $t['posts'][0];
    $question = $p['id'] === $first['id'];
    $full = ['queue' => $queue, 'question' => $question, 'asker' => $t['person'], 'answer' => $t['answer'], 'about' => $first['state'], 'last' => $t['last']] + $p;
    $solved = $t['answer'] === $p['id'];
    $acts = '';
    if ($forum->may('dismiss', $full, $me)) $acts .= button('dismiss', $full, 'Dismiss report');
    if ($p['state'] === 'live' && $first['state'] === 'live' && !($me['team'] ?? false)) {
        $acts .= $me ? button('report', $full, 'Report for review') : '<a class="forum-act" href="/forum/sign-in/?next=report-' . $t['id'] . '-' . $p['id'] . '">Sign in to report</a>';
    }
    if ($forum->may('revise', $full, $me)) {
        $acts .= button('revise', $full, 'Request changes') . button('reject', $full, 'Decline');
    }
    if ($forum->may('approve', $full, $me)) $acts .= button('approve', $full, 'Publish', 'forum-act forum-act--main');
    if (!$solved && $forum->may('solve', $full, $me)) $acts .= button('solve', $full, 'This solved it');
    if ($forum->may('unsolve', $full, $me)) $acts .= button('unsolve', $full, 'Not the solution');
    if ($forum->may('edit', $full, $me)) $acts .= '<a class="forum-act" href="/forum/edit/?post=' . $p['id'] . '">Edit</a>';
    if ($forum->may('hide', $full, $me)) $acts .= button('hide', $full, 'Hide');
    if ($forum->may('delete', $full, $me)) $acts .= button('delete', $full, 'Delete');
    if ($forum->may('block', $full, $me)) $acts .= button('block', $full, 'Block author');
    return $acts;
}

function page_topic(int $id, string $path, array $said = [], ?Problem $wrong = null): never
{
    global $me, $e, $forum;
    $t = $forum->topic($id, $me);
    $right = at($id);
    if ($path !== $right && $path !== '' && $_SERVER['REQUEST_METHOD'] !== 'POST') go($right);
    $first = $t['posts'][0];
    $post = static function (array $p) use ($t, $first, $me, $e): string {
        $question = $p['id'] === $first['id'];
        $solved = $t['answer'] === $p['id'];
        $acts = post_actions($t, $p);
        return '<article class="forum-post' . ($solved ? ' is-answer' : '') . ($p['state'] === 'hidden' ? ' is-hidden' : '') . '" id="p' . $p['id'] . '">'
            . '<p class="forum-post__who"><b>' . $e($p['name'] ?? ($t['old'] ? ($question ? 'Question' : ($p['team'] ? 'Answer' : 'Reply')) : 'Former member')) . '</b>' . ($p['team'] ? '<span class="forum-team">Lead-DBS team</span>' : '') . '<a href="#p' . $p['id'] . '">' . ago($p['created']) . '</a>' . ($p['edited'] ? '<span>edited</span>' : '') . ($solved ? '<span class="forum-solved">' . TICK . 'Solution</span>' : '') . (($about = implode(', ', array_filter([$p['profile']['degree'], $p['profile']['position'], $p['profile']['institution']]))) !== '' ? '<span class="forum-post__about">' . $e($about) . '</span>' : '') . '</p>'
            . (($me['team'] ?? false) && $p['reported'] ? '<p class="forum-wrong">Reported for review</p>' : '')
            . ($t['old'] && $question ? '<p class="forum-state">From the old forum. Menus and versions may have changed.</p>' : '')
            . ($p['decision'] === 'revise' ? '<p class="forum-state">' . ($me['id'] === $p['person'] ? 'Changes requested. <a class="link" href="/forum/updates/">See review updates</a>' : 'Waiting for the author to revise.') . '</p>' : '')
            . ($p['state'] === 'held' && $p['decision'] !== 'revise' ? '<p class="forum-state">' . ($me['team'] ? 'Check for identifying details before publishing.' : 'Only you and the team can see this until the team approves it.') . '</p>' : '') . ($p['state'] === 'hidden' ? '<p class="forum-state">Hidden from everyone but the team.</p>' : '')
            . '<div class="prose">' . Text::html($p['body']) . '</div>' . ($question && $t['illustrations'] ? example_pictures() : '') . ($acts ? "<div class=\"forum-acts\">$acts</div>" : '') . '</article>';
    };
    $n = count($t['posts']) - 1;
    $answers = array_slice($t['posts'], 1);
    // the solution stands first; the old forum's threads were conversations and keep their order
    if (!$t['old']) usort($answers, static fn($a, $b) => [$b['id'] === $t['answer'], $a['id']] <=> [$a['id'] === $t['answer'], $b['id']]);
    $html = str_replace('class="page-head"', 'class="page-head page-head--topic"', head($t['title'], '<a class="link" href="/forum/app/' . $id . '/">Open in app</a>')) . '<div class="wrap forum forum--topic">' . $post($first)
        . ($n ? '<h2 class="forum-count">' . $n . ($n === 1 ? ' answer' : ' answers') . '</h2>' . implode('', array_map($post, $answers)) : '');
    if ($t['old']) $html .= '<p class="forum-none">Didn’t help? <a href="/forum/ask/">Ask a new question</a>.</p>';
    elseif ($first['state'] !== 'live') $html .= ($me['team'] ?? false) ? '<p class="forum-none">Nobody can answer until the question is published.</p>' : '';
    elseif ($t['closed']) $html .= '<p class="forum-none">This question is closed.</p>';
    else $html .= '<form class="form forum-reply" id="answer" method="post" action="/forum/' . $id . '/answer/" data-draft="answer-' . $id . '">' . kept($said) . PATIENT . member() . alert($wrong)
        . field('body', $n ? 'Your answer' : 'Your answer or follow-up', $said['body'] ?? '', $wrong, 'maxlength="' . Forum::BODY . '"', MARKS, 'textarea')
        . who($said, $wrong) . '<div class="btn-row"><button class="btn btn--primary">' . ($me ? 'Answer' : 'Continue') . '</button></div></form>';
    // beside a text that is not sent yet there is no other button that leaves the page; who answers follows anyway
    if (isset($said['body'])) null;
    elseif ($me && !$t['closed'] && !$me['mail']) $html .= '<p class="forum-hint">Reply emails are off. <a href="/forum/account/">Turn them on</a> to hear about new answers.</p>';
    elseif ($me && !$t['closed']) $html .= '<form class="forum-again" method="post" action="/forum/' . $id . '/follow/"><input type="hidden" name="on" value="' . ($t['follows'] ? 0 : 1) . '">' . ($t['follows'] ? '<p class="forum-hint">You get an email about new answers.</p><button class="forum-act">Stop the emails</button>' : '<button class="forum-act">Email me about new answers</button>') . '</form>';
    show($t['title'], $html . read_form($t) . '</div>', $wrong?->status ?? 200, Text::plain($first['body']), $first['state'] === 'live' ? $right : null);
}

/** Accept only a known list or numeric discussion and post IDs. Never redirect to a supplied URL or submit an action. */
function sign_in_goal(mixed $value): string
{
    return is_string($value) && preg_match('/^(?:mine|following|updates|follow-[1-9][0-9]{0,10}|report-[1-9][0-9]{0,10}-[1-9][0-9]{0,17})$/D', $value) ? $value : '';
}

function pending_goal(): string
{
    return sign_in_goal(explode('.', code_cookie(), 2)[1] ?? '');
}

function resume_sign_in(string $goal): void
{
    if ($goal === '') return;
    $app = APP_VIEW ? '/forum/' : '/forum/app/';  // go() adds the app prefix when already in the app.
    if ($goal === 'updates') go('/forum/updates/', 'in');
    if ($goal === 'mine' || $goal === 'following') go($app . '?view=' . $goal, 'in');
    $parts = explode('-', $goal);
    if ($parts[0] === 'follow') go($app . $parts[1] . '/', 'in-follow');
    go(at((int) $parts[1]) . '#p' . $parts[2], 'in-report');
}

function page_sign_in(array $said = [], ?Problem $wrong = null): never
{
    global $forum;
    $goal = sign_in_goal($_GET['next'] ?? '');
    $action = '/forum/sign-in/' . ($goal === '' ? '' : '?next=' . $goal);
    $resume = $forum->pending(carried()) ? '<p class="forum-hint"><a class="link" href="/forum/code/">Continue with the code you requested</a></p>' : '';
    show('Sign in', head('Sign in') . '<div class="wrap forum forum--form">' . $resume . alert($wrong) . '<form class="form" method="post" action="' . $action . '">'
        . field('email', 'Email', $said['email'] ?? '', $wrong, 'autocomplete="email" maxlength="254"', 'We send you a code. No password. If you are new here, this makes your account.', 'email')
        . '<p class="forum-hint field--full"><a href="/privacy-policy/#forum-privacy">How the forum uses your data</a></p><p class="forum-trap" aria-hidden="true"><label>Website <input name="website" tabindex="-1" autocomplete="off"></label></p><div class="btn-row"><button class="btn btn--primary">Send the code</button></div></form></div>', $wrong?->status ?? 200);
}

function page_code(?Problem $wrong = null, bool $resending = false): never
{
    global $config, $forum;
    $pending = $forum->pending(carried());
    if (!$pending) show('Start again', head('No active code in this browser', '<p class="page-lead">Enter the code in the browser where you requested it. If you’re already there, allow cookies for this site and sign in again.</p><div class="btn-row"><a class="btn btn--primary" href="/forum/sign-in/">Sign in</a><a class="btn btn--secondary" href="/forum/">All questions</a></div>'), 410);
    $to = $pending['email'];
    $challenge = '<input type="hidden" name="challenge" value="' . $pending['challenge'] . '">';
    $goal = pending_goal();
    $change = '<a class="forum-act" href="/forum/sign-in/' . ($goal === '' ? '' : '?next=' . $goal) . '">Use another email</a>';
    if ($pending['expired'] || $pending['exhausted']) {
        $title = $pending['expired'] ? 'Your code expired' : 'Too many incorrect attempts';
        show($title, head($title, '<p class="page-lead">Request a new code for <b>' . Text::e($to) . '</b> to continue.</p>')
            . '<div class="wrap forum forum--form">' . ($wrong && $wrong->status !== 410 && !$wrong->field ? alert($wrong) : '')
            . '<form class="forum-again" method="post" action="/forum/code/">' . $challenge . '<button class="btn btn--primary" name="again" value="1">Send a new code</button>' . $change . '</form></div>', $wrong?->status ?? 200);
    }
    $demo = $config['demo'] && preg_match('/^\d{6}$/', (string) ($_GET['demo'] ?? '')) ? '<p class="forum-state">Preview: no email is sent here. Your code is <b class="num">' . $_GET['demo'] . '</b>.</p>' : '';
    $second = $config['demo'] || !$config['team'] ? '' : '<details class="field--full"' . ($wrong?->field === 'otp' ? ' open' : '') . '><summary>Moderator or administrator sign-in</summary>'
        . field('otp', 'Authenticator app code', '', $wrong, 'inputmode="numeric" autocomplete="off" maxlength="6"', 'Enter the six digits from your app in addition to the email code.', must: false) . '</details>';
    if ($wrong?->status === 429 && $resending) {
        $wrong = new Problem($wrong->getMessage() . ' No new email was sent. You can still enter the current code before it expires.', 429);
    }
    $hint = 'Use the email marked “Requested at ' . code_time($pending['created']) . '”. The code lasts 20 minutes.';
    show('Check your email', head('Check your email', '<p class="page-lead">We sent a six-digit code to <b>' . Text::e($to) . '</b>.</p>') . "<div class=\"wrap forum forum--form\">$demo" . alert($wrong) . '<form class="form" method="post" action="/forum/code/">' . $challenge
        . field('code', 'Code', '', $wrong, 'inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,9}" maxlength="9" class="forum-code num"', $hint)
        . $second . '<div class="btn-row"><button class="btn btn--primary">Continue</button></div></form>'
        . '<form class="forum-again" method="post" action="/forum/code/">' . $challenge . '<p class="forum-hint">Still waiting? Check your spam folder. A new code replaces the previous one.</p><button class="forum-act" name="again" value="1">Send a new code</button>' . $change . '</form></div>', $wrong?->status ?? 200);
}

function page_account(array $said = [], ?Problem $wrong = null): never
{
    global $me, $e, $root, $forum;
    if (!$me) go('/forum/sign-in/');
    $subscribed = $forum->wantsReviewMail($me['id']);
    $notify = isset($said['was_review_mail']) ? ($said['review_mail'] ?? '') === '1' : $subscribed;
    $now = Forum::stored($me);
    // what stood here before: only what somebody changes is changed (another tab may have saved something else)
    $was = implode('', array_map(static fn($k) => "<input type=\"hidden\" name=\"was_$k\" value=\"" . $e($now[$k]) . '">', array_keys($now)));
    $said = array_intersect_key($said, $now) + $now;
    // in words, true whatever is typed; a script shows how each comes out
    $ways = ['full' => 'First and last name', 'title' => 'Title, first and last name', 'initial' => 'First name and initial', 'first' => 'First name only', 'own' => 'Another name'];
    // without a script the browser's own list of institutions; with one, forum.js shows ours
    $names = json_decode((string) @file_get_contents($root . BASE . '/forum-shell/institutions.json'), true) ?: [];
    $names = '<noscript><datalist id="all-institutions">' . implode('', array_map(static fn($n) => '<option value="' . $e($n) . '">', $names)) . '</datalist></noscript>';
    $some = static fn(array $all): array => ['' => ''] + array_combine($all, $all);
    $opt = ' <span class="field__opt">optional</span>';
    show('Your account', head('Your account', '<p class="page-lead">' . $e($me['email']) . '</p>') . '<div class="wrap forum forum--form">' . ($now['first'] === '' && !$wrong ? '<p class="forum-state">Add your name. Everything else is optional.</p>' : '') . alert($wrong) . '<form class="form forum-account" method="post" action="/forum/account/">' . $was
        . field('first', 'First name', $said['first'], $wrong, 'autocomplete="off" maxlength="60"', wide: false) . field('last', 'Last name' . $opt, $said['last'], $wrong, 'autocomplete="off" maxlength="60"', wide: false, must: false)
        . choice('title', 'Title' . $opt, $some(Forum::TITLES), $said['title']) . choice('degree', 'Degree' . $opt, $some(Forum::DEGREES), $said['degree'])
        . choice('position', 'Position' . $opt, $some(Forum::POSITIONS), $said['position'])
        . field('institution', 'Institution' . $opt, $said['institution'], $wrong, 'autocomplete="off" list="all-institutions" maxlength="' . Forum::INSTITUTION . '" data-institutions="' . BASE . '/forum-shell/institutions.json"', wide: false, must: false) . $names
        . choice('shown', 'Name on your posts', $ways, $said['shown']) . '<div class="forum-own">' . field('own', 'Another name', $said['own'], $wrong, 'autocomplete="off" maxlength="60"', wide: false, must: false) . '</div>'
        . '<p class="forum-hint">Your chosen name, degree, position and institution are public on your posts. Your email stays private.</p>'
        . '<div class="field field--check field--full"><input type="checkbox" id="mail" name="mail" value="1"' . ($said['mail'] === '1' ? ' checked' : '') . '><label for="mail">Email me when somebody answers a question I follow</label></div>'
        . '<div class="field field--check field--full"><input type="hidden" name="was_review_mail" value="' . (int) $subscribed . '"><input type="checkbox" id="review_mail" name="review_mail" value="1"' . ($notify ? ' checked' : '') . '><label for="review_mail">Email me when the team reviews my posts</label></div>'
        . '<p class="forum-hint field--full"><a class="link" href="/forum/updates/">Review updates</a></p>'
        . '<div class="btn-row"><button class="btn btn--primary">Save</button></div></form><form class="forum-out" method="post" action="/forum/sign-out/"><button class="btn btn--secondary">Sign out</button> <button class="btn btn--secondary" name="everywhere" value="1">Sign out everywhere</button></form>'
        . '<details class="fold"><summary>Delete the account</summary><form class="form" method="post" action="/forum/forget/"><div class="field field--check field--full"><input type="checkbox" id="posts" name="posts" value="1"><label for="posts">Delete what I wrote as well. Otherwise it stays, without my name.</label></div><div class="btn-row"><button class="btn btn--secondary">Delete my account</button></div></form></details></div>', $wrong?->status ?? 200);
}

/** what somebody typed and we can't take: the words come back, to be copied */
function page_kept(Problem $wrong, array $said, string $back = '/forum/'): never
{
    $words = trim(($said['title'] ?? '') . "\n\n" . ($said['body'] ?? ''));
    show('Not saved', head('This was not saved', '<p class="page-lead">' . Text::e($wrong->getMessage()) . '</p>') . '<div class="wrap forum forum--form"><div class="form"><div class="field field--full"><label for="kept">Your text, to copy</label><textarea id="kept" rows="9" readonly>' . Text::e($words) . '</textarea></div><div class="btn-row"><a class="btn btn--primary" href="' . $back . '">Back</a></div></div></div>', $wrong->status);
}

/** what somebody typed on the account's page, to be copied */
function profile_words(array $said): array
{
    $names = ['first' => 'First name', 'last' => 'Last name', 'title' => 'Title', 'degree' => 'Degree', 'position' => 'Position', 'institution' => 'Institution', 'own' => 'Another name'];
    $lines = array_map(static fn($k, $label) => ($said[$k] ?? '') === '' ? '' : "$label: $said[$k]", array_keys($names), $names);
    $lines[] = 'Name on your posts: ' . (['title' => 'with title', 'initial' => 'first name and initial', 'first' => 'first name only', 'own' => 'another name'][$said['shown'] ?? ''] ?? 'first and last name');
    $lines[] = 'Emails about answers: ' . (($said['mail'] ?? '') === '1' ? 'yes' : 'no');
    if (isset($said['was_review_mail'])) $lines[] = 'Emails about reviews: ' . (($said['review_mail'] ?? '') === '1' ? 'yes' : 'no');
    return ['body' => implode("\n", array_filter($lines))];
}

/** what this browser wrote before somebody signed in: never sent by itself, because they may be somebody else */
function page_draft(): never
{
    global $forum, $me;
    $said = $forum->draft(carried()) ?? throw new Problem('This text is no longer here. It was sent, or a day has passed.', 404);
    $hint = new Problem('You wrote this before you signed in. It has not been sent yet.', 200);
    if (!isset($said['topic'])) page_ask($said, $hint);
    try {
        $t = $forum->topic((int) $said['topic'], $me);
        if ($t['closed'] || $t['posts'][0]['state'] !== 'live') throw new Problem('Nobody can answer this question any more.', 409);
        if (APP_VIEW) app_page((int) $said['topic'], [], $said, $hint);
        page_topic((int) $said['topic'], '', $said, $hint);
    } catch (Problem $wrong) {
        page_kept($wrong, $said);
    }
}

/** asks before something is gone for good */
function page_sure(string $title, string $about, string $form, string $back): never
{
    show($title, head($title, '<p class="page-lead">' . Text::e($about) . '</p>') . '<div class="wrap forum forum--form"><div class="btn-row">' . $form . '<a class="btn btn--secondary" href="' . $back . '">Cancel</a></div></div>');
}

/** Reviewers choose from fixed reasons so an explanation cannot repeat identifying material. */
function review_reason(string $what, array $post, string $back): never
{
    $title = $what === 'revise' ? 'Request changes' : 'Decline submission';
    $hint = $what === 'revise' ? 'The author can edit and resubmit. The post stays private.' : 'The post will be hidden. The author will see the reason in Review updates.';
    $queue = $post['queue'] ? '<input type="hidden" name="queue" value="' . Text::e($post['queue']) . '">' : '';
    show($title, head($title, '<p class="page-lead">' . $hint . '</p>') . '<div class="wrap forum forum--form">'
        . '<form class="form" method="post" action="/forum/do/">' . $queue
        . '<input type="hidden" name="post" value="' . $post['id'] . '"><input type="hidden" name="seen" value="' . Forum::seen($post) . '">'
        . '<fieldset class="forum-reasons field--full"><legend>Reason for the author</legend>'
        . implode('', array_map(static fn($why, $label) => '<label><input type="radio" name="reason" value="' . $why . '" required> ' . Text::e($label) . '</label>',
            array_keys(Forum::REASONS[$what]), Forum::REASONS[$what]))
        . '</fieldset><div class="btn-row"><button class="btn btn--primary" name="what" value="' . $what . '">' . $title . '</button>'
        . '<a class="btn btn--secondary" href="' . $back . '">Cancel</a></div></form></div>');
}

function page_updates(): never
{
    global $me, $forum;
    if (!$me) go('/forum/sign-in/?next=updates');
    $page = max(1, min(5000, (int) ($_GET['page'] ?? 1)));
    $found = $forum->feedback($me, $page);
    $html = head('Review updates') . '<div class="wrap forum forum--form forum-updates"><div class="forum-update-bar"><span>Only visible to you</span>';
    if ($page === 1 && $found['rows'] && $forum->feedbackCount($me)) {
        $html .= '<form method="post" action="/forum/updates/"><button class="forum-act" name="through" value="' . $found['rows'][0]['id'] . '">Mark all as read</button></form>';
    }
    $html .= '</div>';
    if (!$found['rows']) $html .= '<p class="forum-none">No review updates yet.</p>';
    foreach ($found['rows'] as $item) {
        $decision = $item['decision'];
        $label = ['revise' => 'Changes requested', 'approve' => 'Published', 'reject' => 'Declined'][$decision];
        $name = ($item['question'] ? 'Question' : 'Reply') . ' #' . $item['post'];
        $html .= '<article class="forum-post"><p class="forum-post__who">' . (!$item['opened'] ? '<span class="forum-dot"><span class="sr-only">New</span></span>' : '')
            . '<b>' . $label . '</b><span>' . $name . '</span>' . ago($item['at']) . '</p>';
        if ($item['title'] !== null) {
            $html .= '<h2><a href="' . at($item['topic']) . '#p' . $item['post'] . '">' . Text::e($item['title']) . '</a></h2>';
        } else {
            $html .= '<p>Submitted ' . gmdate('j M Y, H:i', $item['created']) . ' UTC</p>';
        }
        if ($item['reason'] !== '') $html .= '<p class="forum-hint">' . Text::e(Forum::REASONS[$decision][$item['reason']]) . '</p>';
        if ($decision === 'revise' && $item['title'] !== null) {
            $html .= '<a class="link" href="/forum/edit/?post=' . $item['post'] . '">Edit and resubmit</a>';
        }
        $html .= '</article>';
    }
    if ($page > 1) $html .= '<a class="link link--back" href="/forum/updates/?page=' . ($page - 1) . '">Newer</a> ';
    if ($found['more']) $html .= '<a class="link" href="/forum/updates/?page=' . ($page + 1) . '">Older</a>';
    show('Review updates', $html . '</div>');
}

/** Readers acknowledge only a displayed revision, using the same account and origin checks as other writes. */
function read_form(array $t): string
{
    if (!$t['serial']) return '';
    $base = APP_VIEW ? '/forum/app/' : '/forum/';
    return '<form method="post" data-read="' . $t['id'] . '" action="' . $base . $t['id'] . '/read/">'
        . '<input type="hidden" name="serial" value="' . $t['serial'] . '"><noscript><button class="forum-act">Mark as read</button></noscript></form>';
}

function page_edit(int $id, array $said = [], ?Problem $wrong = null): never
{
    global $forum, $me;
    $post = $forum->post($id);
    if (!$forum->may('edit', $post, $me)) throw new Problem('You can’t do that here.', 403);
    $said += $post;
    // somebody changed it in the meantime: their text stands below, and saving again is a decision
    $theirs = $wrong?->status === 409 ? '<h2 class="forum-count">The text now</h2><div class="prose">' . ($post['question'] ? '<p><strong>' . Text::e($post['title']) . '</strong></p>' : '') . Text::html($post['body']) . '</div>' : '';
    $resubmit = $post['decision'] === 'revise' && $post['person'] === $me['id'];
    $hint = $resubmit ? '<p class="forum-state">' . Text::e(Forum::REASONS['revise'][$post['reason']]) . '</p>' : '';
    show('Edit', head('Edit') . $hint . '<div class="wrap forum forum--form">' . alert($wrong) . '<form class="form" method="post" action="/forum/edit/?post=' . $id . '" data-draft="edit-' . $id . '"><input type="hidden" name="seen" value="' . $post['rev'] . '">' . PATIENT . ($post['question'] ? field('title', 'Your question in one sentence', $said['title'], $wrong, 'maxlength="' . Forum::TITLE . '"') : '')
        . ($post['question'] && APP_VIEW ? question_options($said, $wrong) : '')
        . field('body', 'Text', $said['body'], $wrong, 'maxlength="' . Forum::BODY . '"', MARKS, 'textarea') . '<div class="btn-row"><button class="btn btn--primary">' . ($resubmit ? 'Resubmit for review' : 'Save') . '</button><a class="btn btn--secondary" href="' . at($post['topic']) . '">Cancel</a></div></form>' . $theirs . '</div>', $wrong?->status ?? 200);
}

// ---------------------------------------------------------------- the request

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$uri = $_SERVER['REQUEST_URI'] ?? '';
try {
    $config = Forum::config(getenv('LEAD_FORUM_CONFIG') ?: null, $root);
    define('BASE', rtrim((string) parse_url($config['site'], PHP_URL_PATH), '/'));
    $privatePreview = BASE === '/dev' && realpath($root . '/dev/forum') === realpath(__DIR__)
        && str_contains((string) @file_get_contents($root . '/dev/forum-shell/index.html'), 'preview-banner');
    if ($config['delivery'] === 'mail' && !$privatePreview) {
        if (($config['enabled'] ?? false) !== true || !$config['backups'] || !$config['team'] || !$config['alerts']
            || !is_file($config['database']) || !is_file(__DIR__ . '/vendor/autoload.php')
            || !str_contains((string) @file_get_contents($root . BASE . '/forum-shell/index.html'), 'data-forum-active')
            || !preg_match('/data-forum-privacy="?approved\b/', (string) @file_get_contents($root . BASE . '/privacy-policy/index.html'))) {
            throw new RuntimeException('production forum is closed until activated, approved and staffed');
        }
    }
    // The preview also answers without www. Move to the host that accepts POSTs before displaying a form.
    $origin = $config['origins'][0];
    $host = explode('://', $origin, 2)[1];  // includes the port on a local preview
    if (in_array($method, ['GET', 'HEAD'], true) && strcasecmp($_SERVER['HTTP_HOST'] ?? '', $host) !== 0) {
        $target = str_starts_with($uri, BASE . '/forum/') ? $uri : BASE . '/forum/';
        header('Location: ' . $origin . $target, true, 302);
        exit;
    }
    $forum = new Forum($config);
} catch (Throwable $error) {
    error_log('Lead forum: unavailable at startup (' . get_class($error) . ')');
    http_response_code(503);
    header('Content-Type: text/plain; charset=UTF-8');
    exit('The forum is not available right now. Please try again later.');
}
$me = null;
$path = substr((string) parse_url($uri, PHP_URL_PATH), strlen(BASE));
$parts = array_values(array_filter(explode('/', substr($path, strlen('/forum'))), 'strlen'));
define('APP_VIEW', ($parts[0] ?? '') === 'app');
if (APP_VIEW) {
    array_shift($parts);
    require_once __DIR__ . '/app.php';
}
$route = $parts[0] ?? '';
$refresh = APP_VIEW && $method === 'GET' && ($_GET['refresh'] ?? '') === '1' && ($_SERVER['HTTP_HX_REQUEST'] ?? '') === 'true';
$said = array_map(static fn($v) => is_string($v) ? $v : '', $_POST);

try {
    $reading = $method === 'POST' && ctype_digit($route) && ($parts[1] ?? '') === 'read';
    try { if (!$refresh && !$reading) $forum->care(); } catch (Throwable $error) { error_log('Lead forum: no backup, ' . $error->getMessage()); }
    $me = $forum->person(is_string($_COOKIE[SESSION] ?? null) ? $_COOKIE[SESSION] : '', !$refresh && !$reading);
    if (!in_array($method, ['GET', 'HEAD', 'POST'], true)) { header('Allow: GET, HEAD, POST'); throw new Problem('This doesn’t work here.', 405); }
    if (APP_VIEW && $route === 'admin') {
        $forum->requireAdmin($me);
        require_once __DIR__ . '/admin.php';
        if (count($parts) > 2 || !isset(ADMIN_PAGES[$parts[1] ?? ''])) throw new Problem('There is no such page.', 404);
    }
    if ($method === 'POST') {
        // a form of another site must not act for somebody who is signed in here; a browser always names where a form comes from
        if (!in_array($_SERVER['HTTP_ORIGIN'] ?? '', $config['origins'], true)) throw new Problem('This form was not sent from the forum. Open the page again.', 403);
        // a bot fills the field people never see
        if (($said['website'] ?? '') !== '') go('/forum/');
        $other = $me && !in_array($route, ['similar', 'quiet', 'sign-in', 'code', 'sign-out'], true) && ($said['who'] ?? '') !== (string) $me['id'];
        try {
            if ($reading) {
                if (!$me || $other) throw new Problem('Sign in again to mark this discussion as read.', 403);
                $forum->markRead($me, (int) $route, (int) ($said['serial'] ?? 0));
                if (isset($said['background'])) {
                    header('X-Forum-Following: ' . (int) $forum->unreadFollowing($me));
                    http_response_code(204);
                    exit;
                }
                go(at((int) $route));
            }
            if ($other) throw new Problem("You are signed in as {$me['name']} now. Check this, then send it again.", 409);
            switch (true) {
                case APP_VIEW && $route === 'admin':
                    admin_action($parts[1] ?? '', $said);
                case $route === '' && isset($said['q']):
                    if (APP_VIEW) app_page(null, $said);
                    page_list($said);
                case $route === 'ask' && ($said['prefill'] ?? '') === '1':
                    page_ask(['title' => mb_substr(mb_scrub($said['q'] ?? ''), 0, Forum::TITLE)]);
                case $route === 'ask':
                    $draft = ['title' => Forum::title($said['title'] ?? ''), 'body' => Forum::body($said['body'] ?? '')];
                    if (APP_VIEW) {
                        $draft['category'] = Forum::category($said['category'] ?? '');
                        $draft['illustrations'] = ($said['illustrations'] ?? '') === '1';
                    }
                    if ($me) publish(named($me, $said), $draft, isset($said['kept']));
                    ask_code(Forum::email($said['email'] ?? ''), Forum::name($said['name'] ?? ''), $draft);
                case ctype_digit($route) && ($parts[1] ?? '') === 'answer':
                    $draft = ['topic' => $forum->topic((int) $route, $me)['id'], 'body' => Forum::body($said['body'] ?? '')];
                    if ($me) publish(named($me, $said), $draft, isset($said['kept']));
                    ask_code(Forum::email($said['email'] ?? ''), Forum::name($said['name'] ?? ''), $draft);
                case $route === 'quiet':
                    if (!$forum->quiet((int) ($said['p'] ?? 0), (int) ($said['q'] ?? 0), $said['k'] ?? '')) throw new Problem('This link doesn’t work. Sign in to choose which emails you get.', 404);
                    show('Emails', head('You get no more emails about this question'));
                case $route === 'sign-in':
                    ask_code(Forum::email($said['email'] ?? ''), '', null, sign_in_goal($_GET['next'] ?? ''));
                case $route === 'similar':
                    // by POST, so that words that nobody sent off are not in the server's log
                    header('Content-Type: application/json; charset=UTF-8');
                    header('Cache-Control: no-store');
                    $q = mb_scrub($said['q'] ?? '');
                    $rows = array_map(static fn($c) => ['title' => $c['title'], 'url' => BASE . $c['url'], 'state' => 'Common question'], Forum::common($root . BASE . '/forum-shell/questions.json', $q, 3));
                    foreach ($forum->search($q, 1, 4)['rows'] as $t) $rows[] = ['title' => $t['title'], 'url' => BASE . at($t['id']), 'state' => $t['answer'] ? 'Solved' : ($t['answers'] ? $t['answers'] . ((int) $t['answers'] === 1 ? ' answer' : ' answers') : 'No answer yet')];
                    exit(json_encode(array_slice($rows, 0, 5), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
                case $route === 'code' && ($said['again'] ?? '') === '1':
                    $code = $forum->again(carried(), send_code(...), $said['challenge'] ?? '', $_SERVER['REMOTE_ADDR'] ?? '');
                    keep_code(carried(), pending_goal());
                    go('/forum/code/' . ($config['demo'] ? "?demo=$code" : ''), 'again');
                case $route === 'code':
                    ['person' => $me, 'session' => $session, 'draft' => $draft] = $forum->enter(carried(), $said['code'] ?? '', $said['otp'] ?? '',
                        $said['challenge'] ?? '', $_SERVER['REMOTE_ADDR'] ?? '');
                    cookie(SESSION, $session, $me['team'] ? Forum::TEAM_MAX : Forum::MEMBER_MAX);
                    if ($draft['kept'] ?? false) go('/forum/draft/', 'in');
                    cookie(CODE, '', 0);
                    if ($draft['expired'] ?? false) go($me['name'] === 'New member' ? '/forum/account/' : '/forum/', 'expired-draft');
                    if ($draft) try {
                        publish($me, $draft);
                    } catch (Problem $wrong) {
                        // the code is used up, and the question they answered may be gone
                        page_kept($wrong, $draft);
                    }
                    resume_sign_in(pending_goal());
                    go($me['name'] === 'New member' ? '/forum/account/' : '/forum/', 'in');
            }
            // the session has ended, or they signed out in another tab
            if (!$me && $route === 'edit') page_kept(new Problem('You are no longer signed in. Copy your text, sign in and edit again.', 403), $said, '/forum/sign-in/');
            if (!$me && $route === 'account') page_kept(new Problem('You are no longer signed in. Copy this, sign in and enter it again.', 403), profile_words($said), '/forum/sign-in/');
            if (!$me) go('/forum/sign-in/');
            if (($route === 'forget' || ($route === 'do' && in_array($said['what'] ?? '', ['block', 'delete'], true)) || $route === 'unblock') && $me['started'] <= time() - 600) {
                page_sure('Please sign in again', 'This action needs a sign-in within the last ten minutes. Sign out, sign in again and repeat the action.', '<form method="post" action="/forum/sign-out/"><button class="btn btn--primary">Sign out</button></form>', '/forum/');
            }
            switch (true) {
                case $route === 'updates':
                    $forum->acknowledge($me, (int) ($said['through'] ?? 0));
                    go('/forum/updates/', 'opened');
                case $route === 'do':
                    [$id, $seen, $what] = [(int) ($said['post'] ?? 0), $said['seen'] ?? '', $said['what'] ?? ''];
                    if ($what === 'report') {
                        if ($forum->report($me, $id)) {
                            foreach ($config['alerts'] as $to) mailto($to, 'A forum post was reported', "Review the post in the moderation queue.\n\n" . rtrim($config['site'], '/') . '/forum/?show=held');
                        }
                        go(at($forum->post($id)['topic']) . "#p$id", 'report');
                    }
                    $post = $forum->post($id);
                    $queue = APP_VIEW && $me['team'] && isset(APP_QUEUES[$said['queue'] ?? '']) ? $said['queue'] : null;
                    $post['queue'] = $queue; // preserve the return path through block and delete confirmations
                    $here = at($post['topic']) . ($queue ? '?view=' . $queue : '');
                    if (isset(Forum::REASONS[$what]) && !isset($said['reason']) && $seen === Forum::seen($post) && $forum->may($what, $post, $me)) {
                        review_reason($what, $post, "$here#p$id");
                    }
                    if (in_array($what, ['delete', 'block'], true) && ($what !== 'delete' || $seen === Forum::seen($post)) && ($said['sure'] ?? '') !== '1' && $forum->may($what, $post, $me)) {
                        if ($what === 'block') page_sure('Block ' . $post['name'] . '?', 'They can no longer post, and everything they wrote is hidden.', button('block', $post, 'Block', 'btn btn--primary', true), "$here#p$id");
                        page_sure($post['question'] ? 'Delete this question with all its answers?' : 'Delete this answer?', $post['question'] ? $post['title'] : Text::plain($post['body'], 200), button('delete', $post, 'Delete', 'btn btn--primary', true), "$here#p$id");
                    }
                    try {
                        $post = $forum->act($what, $id, $me, $seen, ['reason' => $said['reason'] ?? '']);
                    } catch (Problem $wrong) {
                        if ($wrong->status === 409) go("$here#p$id", 'changed');
                        throw $wrong;
                    }
                    // what was hidden and comes back is not new to anybody
                    if ($what === 'approve' && $post['state'] === 'held') tell($forum->post($id), false);
                    if (in_array($what, ['approve', 'reject', 'revise'], true) && ($to = $forum->feedbackRecipient($id))) {
                        $site = rtrim($config['site'], '/');
                        mailto($to, 'Your Lead-DBS forum review', "The team reviewed your submission. Sign in to see the result.\n\n$site/forum/updates/\n\nManage review emails in your account.\n$site/forum/account/");
                    }
                    if ($queue) go('/forum/?view=' . $queue, $what);
                    go($what === 'delete' && $post['question'] ? '/forum/' : $here . ($what === 'delete' ? '' : "#p$id"), $what);
                case $route === 'edit':
                    $id = (int) ($_GET['post'] ?? 0);
                    if (APP_VIEW && isset($said['category'])) $said['illustrations'] ??= '0';
                    $before = $forum->act('edit', $id, $me, $said['seen'] ?? '', $said);
                    $post = $forum->post($id);
                    if (($before['state'] === 'live' || ($before['decision'] === 'revise' && !$post['decision'])) && $post['state'] === 'held') tell($post);
                    go(at($post['topic']) . "#p$id", ($post['state'] === 'held' ? 'review.' : 'saved.') . $id);
                case ctype_digit($route) && ($parts[1] ?? '') === 'follow':
                    $forum->follow($me, (int) $route, ($said['on'] ?? '') === '1');
                    // a kept answer stands in the form beside this button: back to it
                    $on = ($said['on'] ?? '') === '1';
                    go(at((int) $route), APP_VIEW ? ($on ? 'following' : 'unfollowed') : ($on ? 'follow' : 'unfollow'));
                case $route === 'account':
                    $forum->change($me, $said);
                    go('/forum/', 'saved');
                case $route === 'unblock':
                    if (!$me['team']) throw new Problem('You can’t do that here.', 403);
                    $forum->unblock($me, (int) ($said['person'] ?? 0));
                    go(APP_VIEW ? '/forum/?view=hidden' : '/forum/?show=hidden', 'unblock');
                case $route === 'sign-out':
                    if (($said['everywhere'] ?? '') === '1') {
                        if (($said['who'] ?? '') !== (string) $me['id']) throw new Problem('Check the signed-in account and try again.', 409);
                        $forum->leaveEverywhere($me);
                    } else $forum->leave((string) $_COOKIE[SESSION]);
                    cookie(SESSION, '', 0);
                    forget_draft();   // whoever comes next must not find it
                    go('/forum/', 'out');
                case $route === 'forget':
                    $all = ($said['posts'] ?? '') === '1';
                    // the page that asks belongs to one account: somebody else may have signed in since
                    if (($said['sure'] ?? '') !== (string) $me['id']) page_sure('Delete your account?', $me['email'] . '. ' . ($all ? 'What you wrote is deleted as well.' : 'What you wrote stays, without your name.'), '<form method="post" action="/forum/forget/"><input type="hidden" name="sure" value="' . $me['id'] . '"><input type="hidden" name="posts" value="' . (int) $all . '"><button class="btn btn--primary">Delete my account</button></form>', '/forum/account/');
                    $forum->forget($me, ($said['posts'] ?? '') === '1');
                    cookie(SESSION, '', 0);
                    forget_draft();
                    go('/forum/', 'forgotten');
            }
            throw new Problem('There is no such page.', 404);
        } catch (Problem $wrong) {
            if ($wrong->retryAfter) header('Retry-After: ' . $wrong->retryAfter);
            // back to the form, with what they had typed
            if ($route === 'ask') page_ask($said, $wrong);
            if ($route === 'sign-in') page_sign_in($said, $wrong);
            if ($route === 'code') page_code($wrong, ($said['again'] ?? '') === '1');
            if ($route === 'account' && $other) page_kept($wrong, profile_words($said), '/forum/account/');
            if ($route === 'account' && $me) $me = $forum->person((string) $_COOKIE[SESSION]) ?? $me;   // as it stands now
            if ($route === 'account' && $me) page_account(Forum::merged($said, $me), $wrong);
            if ($route === 'edit' && $me && in_array($wrong->status, [400, 409, 503], true)) try {
                page_edit((int) ($_GET['post'] ?? 0), $said, $wrong);
            } catch (Problem) {
                // whoever is signed in now can't edit it
            }
            if (ctype_digit($route) && ($parts[1] ?? '') === 'answer') {
                try { $t = $forum->topic((int) $route, $me); } catch (Problem) { $t = null; }
                if (!$t || $t['closed'] || $t['posts'][0]['state'] !== 'live') page_kept($wrong, $said, $t ? "/forum/$route/" : '/forum/');
                if (APP_VIEW) app_page((int) $route, [], $said, $wrong);
                page_topic((int) $route, $path, $said, $wrong);
            }
            if ($route === 'edit' && $me && isset($said['body'])) page_kept($wrong, $said);
            throw $wrong;
        }
    }

    if (APP_VIEW && $route === 'admin') admin_page($parts[1] ?? '');
    if (APP_VIEW && ($route === '' || (ctype_digit($route) && strlen($route) < 12 && count($parts) === 1))) {
        app_page($route === '' ? null : (int) $route);
    }
    if (APP_VIEW && (ctype_digit($route) || $route === 'sitemap.xml')) throw new Problem('There is no such page.', 404);
    if ($route === '') page_list($_GET);  // older search bookmarks still work
    if (ctype_digit($route) && strlen($route) < 12) page_topic((int) $route, $path);
    if ($route === 'ask') page_ask();
    if ($route === 'sign-in') {
        if (!$me) page_sign_in();
        resume_sign_in(sign_in_goal($_GET['next'] ?? ''));
        go('/forum/account/');
    }
    if ($route === 'code') page_code();
    if ($route === 'updates') page_updates();
    if ($route === 'account') page_account();
    if ($route === 'draft' && $me) page_draft();
    if ($route === 'edit' && $me) page_edit((int) ($_GET['post'] ?? 0));
    if ($route === 'quiet') {
        // a button, not the link alone: mail programs open links on their own to look for viruses
        $hidden = implode('', array_map(static fn($k) => '<input type="hidden" name="' . $k . '" value="' . $e(is_string($_GET[$k] ?? null) ? $_GET[$k] : '') . '">', ['q', 'p', 'k']));
        show('Emails', head('Emails about this question', '<form method="post" action="/forum/quiet/">' . $hidden . '<div class="btn-row"><button class="btn btn--primary">Stop these emails</button></div></form>'));
    }
    if ($route === 'sitemap.xml') {
        header('Content-Type: application/xml; charset=UTF-8');
        echo '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">';
        foreach ($forum->addresses() as $t) echo '<url><loc>', $e(rtrim($config['site'], '/') . at($t['id'])), '</loc><lastmod>', gmdate('Y-m-d', $t['active']), '</lastmod></url>';
        exit('</urlset>');
    }
    throw new Problem('There is no such page.', 404);
} catch (Problem $wrong) {
    show('Forum', head($wrong->getMessage(), '<div class="btn-row"><a class="btn btn--primary" href="/forum/">All questions</a></div>'), $wrong->status);
} catch (Throwable $error) {
    // no words of anybody in the log
    error_log('Lead forum: ' . get_class($error) . ' in ' . basename($error->getFile()) . ':' . $error->getLine());
    show('Forum', head('Something went wrong', '<p class="page-lead">Please try again in a moment.</p>'), 500);
}
