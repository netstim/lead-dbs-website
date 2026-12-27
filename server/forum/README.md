# The forum: ready, not deployed

The forum of lead-dbs.org as pages of the site itself, under `/forum/`. Decided on 27 December 2026 instead of a hosted Discourse, whose
free plan allows neither an address nor a design of our own. Try it on your computer:

    tools/forum_preview.sh            # http://127.0.0.1:1378/forum/, with three examples; the code is shown on the page

## What it does

- Everybody reads; search engines too (`/forum/sitemap.xml`). Who asks or answers gives a name and an email address and enters the code we
  send there. There are no passwords. The browser stays signed in for 180 days.
- While somebody types a question, similar ones appear (`/forum/similar`), so that the same question is not asked again.
- The asker or the team marks the solution, which then stands first. An email tells all who follow a question about an answer; each has a link
  that ends them.
- **The first post of a new member waits for the team**; from then on their posts are public at once. The team gets an email, publishes,
  edits, hides, deletes and blocks on the page. Who is in the team is `team` in the configuration: they sign in like everybody.
- Text only, with a little Markdown: no pictures and no files, because these carry patient data most often. The form warns about file paths.
- Members change their name, stop all emails, and delete their account, with or without what they wrote.
- Bots: a hidden field, limits per address and person (10 posts and 5 codes an hour), the first post.

`index.php` answers every address, `Forum.php` holds data and rules, `Text.php` turns what people write into HTML. The frame comes from the
site's build (`/forum-shell/`, `layouts/forum.html`), the style from `assets/css/forum.css`. Everything works without script.
Tests: `tests/test_forum_http.py`.

## What is stored

One SQLite file outside the web root: name, email address, posts, which questions somebody follows; codes and sessions only as hashes. For
the limits a keyed hash of the network address and the day, for a day. The log names errors, never what somebody wrote.

## Putting it online (with Andreas)

1. PHP 8.2 or newer with `pdo_sqlite` and `mbstring`, and a `mail()` that arrives: **send yourself a code first**, to Gmail and to a hospital
   address too. Without working email nobody can sign in. `from` must be an address of the domain (SPF and DKIM set).
2. Copy `index.php`, `Forum.php`, `Text.php` and `.htaccess` to `forum/` in the web root (not `examples.php`). A deploy of the site leaves the folder alone.
3. Beside the web root, not in it: `lead-forum/` (`chmod 700`, writable for PHP) with `config.json` after `config.example.json`. The key:
   `php -r 'echo bin2hex(random_bytes(32));'`. Or name the file in `LEAD_FORUM_CONFIG`.
4. Nightly backup: `sqlite3 forum.sqlite ".backup forum-$(date +%u).sqlite"` in that folder.
5. The privacy policy names the forum (docs/launch/privacy-draft.md).
6. `forum = "own"` in `hugo.toml`, deploy. The menu then says "Forum", and every "Ask a question" leads there.

Somebody has to look in every few days: the first posts wait, and questions want answers. Two people are enough.
