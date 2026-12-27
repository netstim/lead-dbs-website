# The forum: ready, not deployed

The forum of lead-dbs.org as pages of the site itself, under `/forum/`. Decided on 27 December 2026 instead of a hosted Discourse, whose
free plan allows neither an address nor a design of our own. Try it on your computer:

    tools/forum_preview.sh            # http://127.0.0.1:1378/forum/, with three examples; the code is shown on the page

## What it does

- Everybody reads; search engines too (`/forum/sitemap.xml`). Who asks or answers gives a name and an email address and enters the code we
  send there. There are no passwords. The browser stays signed in for 180 days.
- While somebody types a question, similar ones appear (`/forum/similar`), so that the same question is not asked again. The manual's
  [common questions](../../content/manual/common-questions/_index.md) come first, there and in the forum's search; the site's build writes them
  to `/forum-shell/questions.json` (`layouts/forum.html`).
- Questions of the old forum can be brought in (`import.php`): without names, closed, marked with their year.
- Nobody publishes, overwrites, deletes or marks as the solution a text they have not seen, and nothing goes out under another account than
  the one the form was made for: every form carries what and for whom it was made. A form that is sent twice makes one post.
- The team finds hidden questions under "Hidden", and there too the people it blocked.
- Once a day (`care.php`) a copy of the database is put beside it, kept for a week, and old codes, drafts and sessions go.
- The asker or the team marks the solution, which then stands first. An email tells all who follow a question about an answer; each has a link
  that ends them.
- **The first post of a new member waits for the team**; from then on their posts are public at once. The team gets an email, publishes,
  edits, hides, deletes and blocks on the page. Who is in the team is `team` in the configuration: they sign in like everybody.
- Text only, with a little Markdown: no pictures and no files, because these carry patient data most often. The form warns about file paths.
- Members choose which name stands on their posts (full, with title, first name and initial, or another one), add degree, position and
  institution (suggested from `data/institutions.json`, `tools/institutions.py`), stop all emails, and delete their account, with or without what they wrote.
- Bots: a hidden field, limits per address and person (10 posts and 5 codes an hour), the first post.

`index.php` answers every address, `Forum.php` holds data and rules, `Text.php` turns what people write into HTML. The frame comes from the
site's build (`/forum-shell/`, `layouts/forum.html`), the style from `assets/css/forum.css`. Everything works without script.
Tests: `tests/test_forum_http.py`.

## What is stored

One SQLite file outside the web root: name, email address, title, degree, position and institution if given, posts, which questions somebody follows; codes and sessions only as hashes. For
the limits a keyed hash of the network address and the day, for a day. The log names errors, never what somebody wrote.

## Where it runs

The hosting is Hetzner webspace: Apache, PHP 8.2 with `pdo_sqlite`, `sqlite3` and SSH, all it needs (checked on 27 December 2026). Every
push puts the forum on the password-protected preview, https://www.lead-dbs.org/dev/forum/ (`.github/workflows/deploy-dev.yml`). Its
settings and data are in a folder of the home directory, which no address reaches, and `forum/where.php` there names it. The workflow
leaves that file alone.

## Putting it online

1. PHP 8.2 or newer with `pdo_sqlite` and `mbstring`, and a `mail()` that arrives: **send yourself a code first**, to Gmail and to a hospital
   address too. Without working email nobody can sign in. `from` must be an address of the domain (SPF and DKIM set).
2. Copy the PHP files and `.htaccess` to `forum/` in the web root, all but `examples.php`: only `index.php` answers there, the others are closed. A deploy of the site leaves the folder alone.
3. In the home directory, not in the web root: `lead-forum/` (`chmod 700`) with `config.json` (`chmod 600`) after `config.example.json`. The key:
   `php -r 'echo bin2hex(random_bytes(32));'`. Name it in `forum/where.php`: `<?php return '/…/lead-forum/config.json';`
4. A daily cron job: `17 3 * * * php $HOME/public_html/sites/leaddbs/forum/care.php`. Without it the first visitor of a day sets it off.
   If it fails, it ends with an error and tries again an hour later.
   After a mistake: `php …/forum/care.php restore $HOME/lead-forum/backup-2027-01-31.sqlite`. The forum closes for some seconds, everybody signs in again,
   and what was deleted, hidden or blocked since that copy is so again. What was edited since is hidden, because the copy holds the words from
   before (perhaps a patient's name that somebody took out): read it under "Hidden" and publish it. Who changed their name or profile since is asked for it again. `gone.log` beside the database knows all
   this, as numbers; without it the restore stops, unless you add `anyway`.
5. The privacy policy names the forum (docs/launch/privacy-draft.md).
6. `forum = "own"` in `hugo.toml`, deploy. The menu then says "Forum", and every "Ask a question" leads there.

Somebody has to look in every few days: the first posts wait, and questions want answers. Two people are enough.
