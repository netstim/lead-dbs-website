# Taking the new site live on www.lead-dbs.org

The new site replaces the WordPress pages on the same Hetzner web space and the same domain. **The switch has not been
made.** It happens on a day Richard, Andreas (Horn, "Andy") and Philip agree on, and needs Andreas's yes.

**Launch the website and its own forum together. Keep Slack open.** The Community page offers Forum first,
then Slack. The support page keeps both the invitation and workspace links.

On 28 December 2026 both the default package at `007e545` and a rehearsal build with the forum and Slack
passed the file plan against the live Hetzner web root. Each added 2,983 files, replaced only the root
`.htaccess` and had no conflicts. A separate private rehearsal on that host used the current WordPress
rules, preserved the login mappings and restored the starting files byte for byte. It used synthetic forum
data and a test mailbox. A separate real sign-in email from the preview reached Gmail. The public virtual
host still runs WordPress. Repeat the checks with the final approved release and a fresh backup.

## How the switch works

The Hugo build is copied **into the web root beside WordPress**, and a new `.htaccess`
(`server/apache/htaccess`) decides who answers:

| Address | Answered by |
|---|---|
| every page of the site; old WordPress addresses (`/about/citing_leaddbs/`, `/lead-dbs-3-0-out-now/`, `/category/…`) | the Hugo build (old addresses are redirect pages in it) |
| `/forum/` | The new PHP forum, installed separately from the static package |
| `/forums/…` (the retired forum), `/author/…` | HTTP 301 to `/helpsupport/forum/` and `/about/team/` (the build keeps redirect pages for the same addresses, for a host without these rules) |
| `/?na=…`: newsletter sign-up, confirmation, **unsubscribe links in emails already sent**, archive `/?na=view&id=…` | WordPress, which stays installed |
| `/ajax.php?action=tnp&na=…`: the same newsletter links as the live site writes them (its security plugin serves `wp-admin/admin-ajax.php` as `/ajax.php`), and `/newsletter/?nm=…`, the page they end on | WordPress |
| `/?p=…`, `/?page_id=…`, `/?cat=…`, `/?author=…` | WordPress, which redirects them to the post's address (now a Hugo page) |
| `/?sdm_process_download=…` (download buttons on the old site) | WordPress, which starts the download |
| `/storage/…` (the live site's name for `/wp-content/uploads/`; the pictures in sent newsletters use it) | the file in `/wp-content/uploads/` |
| `/2021/08/` and the other archives by date | redirect to `/news/` |
| `/wp-admin/`, `/wp-login.php`, `/wp-json/` | WordPress (needed to send newsletters) |
| `/release/`, `/docs/`, `/forms/`, `/wp-content/` (uploads linked from papers) | untouched, served as they are |
| `/?s=word` | redirect to `/search/?q=word` |
| `/feed/`, `/news/feed/`, `/comments/feed/` | redirect to the news feed `/news/index.xml` |
| `/xmlrpc.php` | 410 Gone |
| private files in any folder: dot-files (except `/.well-known/`), `composer.json`, `vendor/`, `logs/`, `backups/`, `*.log`, `*.bak`, `*.sql`, `*.sqlite`, config and editor copies, PHP in `/wp-content/uploads/` | 403, whatever a folder's own `.htaccess` says |
| anything else | the site's 404 page with status 404 (no longer WordPress) |

WordPress is not removed, so the newsletter, its subscriber list and its unsubscribe links keep working.
Going back to WordPress means taking the new files out again, which `tools/deploy.py rollback` does in
seconds. Going back to an earlier version of the new site means deploying that version's package again (keep
the last two packages, unpacked, outside the web root).

## Ready

- `tools/deploy.py package` builds the production site from a fresh clone of the repository at the current
  commit, so nothing untracked or ignored can enter it, checks it, and packs it with the `.htaccess`, the deploy
  tool itself and `MANIFEST.json` (the commit and every file's sha256). It refuses a checkout with uncommitted
  changes and prints the full commit and the manifest's sha256: note both in the switch-day record.
- `tools/deploy.py plan / deploy / rollback`:
  - `plan` changes nothing. It lists every file of the server it would replace. With `--inventory FILE` it
    also writes the lists a deploy by hand needs (below).
  - `plan` and `deploy` refuse a `site/` folder that differs from its `MANIFEST.json` in any way: a changed,
    missing or extra file, or a symbolic link.
  - `deploy` never touches `release/`, `docs/`, `forms/`, `wp-*`, `index.php` or `.well-known/`. It refuses
    when the build would overwrite one of those, when a file or a symbolic link is in the way, and when the
    package, the web root and the state folder overlap.
  - It keeps every file it replaces in a state folder outside the web root. It records itself (with the web
    root it belongs to) before changing anything, so even a deploy cut off halfway can be rolled back; a new
    deploy refuses until that rollback is done. Used with another web root, the state is refused.
  - One deploy or rollback at a time: a second one, from another terminal, is refused while the first holds
    the state folder's lock.
  - It puts files in first, then the pages that use them, and the `.htaccess` last. Each file is written under
    a temporary name and renamed into place, so nobody gets half a file.
  - Fingerprinted files that a new deploy no longer has (old stylesheets, scripts, processed images) stay for
    7 days (`--grace-days`), so pages that were open before the deploy still find them.
  - `rollback` puts the old `.htaccess` back first, then the pages and the rest, and restores the web root
    byte for byte (WordPress as it was before the first deploy).
- `tools/check_launch.py` fails a build that:
  - is a preview (noindex, the banner, links to the preview)
  - has a robots.txt that shuts search engines out, or a sitemap off www.lead-dbs.org
  - shows TODO text
  - lacks its 404 page, feed or search index
  - enables the forum without its approved privacy notice
  - omits either channel when run with `--forum-and-slack`

  It also lists the server addresses the site depends on, so they can be checked after the switch.
- The contact form (`server/forms/`, PR #36) is written but switched off. The page shows the email address until
  the form is checked on the server. The FOCUS request form in the same code is no longer on any page.
- `server/apache/htaccess` on a local Apache (`tests/test_launch_server.py`): the routes in the table above,
  private files refused, gzip with `Vary: Accept-Encoding` for text, a year's caching for fingerprinted files and
  revalidation for pages, the MIME type of every kind of file the build has, byte ranges for videos, and the
  security headers below. `tests/test_csp_browser.mjs` loads every page with the Content Security Policy
  enforced and fails on any violation.
- CI: `.github/workflows/backend.yml` runs every server-side test with none skipped, checks the PHP version
  and extensions, and audits the locked Composer packages (also weekly). The Pages workflow checks the static
  site only.

## Security headers

The `.htaccess` sends `nosniff`, a referrer policy, `X-Frame-Options: SAMEORIGIN` and a permissions policy on
every answer, and the following protections.

- **Enforced Content Security Policy.** On the build's pages only (WordPress and the PHP folders send
  their own): scripts from the site itself plus the sha256 of each inline script of the build (filled in by
  `deploy.py package`, which refuses a page with an inline event handler), styles from the site and inline,
  pictures from the site and `data:`, players only from `www.youtube-nocookie.com` and `player.vimeo.com`, no
  plugins (`object-src 'none'`), `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'self'`. It has no
  report address: collecting reports would be a new processing of visitors' data. Instead
  `tests/test_csp_browser.mjs` runs every page with it enforced on each pull request. Confirm the header and video playback on the rehearsal host.
- **HSTS** (`Strict-Transport-Security`), only on HTTPS answers: `max-age=86400` (a day) at the switch. After
  two weeks without certificate or HTTPS problems raise it to `max-age=31536000`. Add `includeSubDomains`
  only once every subdomain of lead-dbs.org is known to answer on HTTPS, and never `preload` without the lab's
  decision: both are hard to undo.

## Blockers

### Andreas (hosting)

1. **Done: access and method.** SSH works (the key of `.github/workflows/deploy-dev.yml`) and Python 3 is there: `deploy.py` runs
   from the unpacked package. "By hand" below is the fallback.
2. **Done: the login address.** A security plugin has renamed `/wp-login.php`, `/wp-admin/` and the folders of the plugins and themes.
   `tools/keep_wordpress_login.sh` reads the names from the old `.htaccess` right before the switch and leaves them on the server,
   because this repository is public. Without that step nobody can log in to send newsletters.
3. **Done: the old `.htaccess`.** Its redirects of three past workshops are redirect pages of the build. Its rules for private files are covered.
4. **Done: name clashes.** None (see above). Run `plan` again on the day.
5. **Server setup.** Confirm that Apache is 2.4 (the `.htaccess` uses `<If>`), that the web root's
   `.htaccess` is honoured in full (`AllowOverride All`), and that `mod_rewrite`, `mod_headers`, `mod_mime`
   and `mod_deflate` are on. Every block for an optional module is wrapped in `<IfModule>`, so a missing
   module loses its rules silently: the acceptance checks below are what proves them. Keep the release folder's independent log restrictions intact through deployment and rollback.
   The release service writes logs outside the web root and performs no external IP lookup. Check both hostnames
   with `bash tools/check_release.sh` before and after each change. Keep raw logs, copies and any incident evidence private.
6. **HTTPS and www.** The shipped rules use Apache's actual TLS state; client-supplied
   `X-Forwarded-Proto` never disables the redirect or enables HSTS. Record whether Hetzner uses direct TLS
   or a proxy, the tested configuration, test date and responsible operator before launch. If Hetzner's
   domain settings already perform the canonical redirects, remove the matching redirect rules.
   DNS and mail records stay as they are.

   **Proxy alternative (only after confirmation).** Use this only if the origin accepts requests solely
   from the trusted proxy, and that proxy strips and overwrites `X-Forwarded-Proto` with one authoritative
   value. Verify both properties on the rehearsal host; a client must not be able to supply `https` on an
   HTTP request or reach the origin directly. Otherwise keep direct TLS or use an authenticated
   server-set HTTPS indicator agreed with the host. Do not guess Hetzner's topology.

   For that confirmed proxy mode, replace the direct HTTPS redirect block (from `RewriteCond %{HTTPS}`
   through its `RewriteRule`) with these exact lines:

   ```apache
   RewriteCond %{HTTPS} !=on
   RewriteCond %{HTTP:X-Forwarded-Proto} !=https
   RewriteCond %{HTTP_HOST} ^www\.lead-dbs\.org$ [NC]
   RewriteRule ^ https://www.lead-dbs.org%{REQUEST_URI} [R=301,L,NE]
   ```

   Also replace the `Strict-Transport-Security` line with:

   ```apache
   Header always set Strict-Transport-Security "max-age=86400" "expr=%{HTTPS} == 'on' || %{HTTP:X-Forwarded-Proto} == 'https'"
   ```

   The local Apache regression executes these exact two snippets as the trusted proxy-origin hop;
   it does not prove hosting isolation or proxy header sanitation. Rehearse genuine external HTTPS,
   HTTP with a forged header, and direct-origin refusal before selecting this mode. Keep one-day HSTS
   without `includeSubDomains` or `preload` until the existing ramp gates pass.
7. **A full backup** of the web root and the WordPress database on the morning of the switch, besides
   `deploy`'s own.

### The lab (Andreas, with Richard)

1. **Privacy policy and imprint.** Both follow the new netstim.org since 23 December 2026: the same controller and
   address, sections and legal bases (`content/privacy-policy/`, `content/impressum-datenschutzerklarung/`).
   Andreas reads both once before the switch, above all "Downloads", which netstim.org does not have: how long are
   the release download logs kept? The newsletter, the forum and the forms each need their paragraph
   (`docs/launch/privacy-draft.md`) before they are switched on.
2. **Go/no-go.** The date, and who watches the site and the inbox on the first day.

## Should do before or right after the switch

- **A dress rehearsal on Hetzner** (Andreas). Copy the web root to a test subdomain (e.g. `new.lead-dbs.org`),
  run `plan`, `deploy`, the acceptance checks below, the switch-day checks and `rollback` once there.
- **Acceptance of the server's answers** (Andreas, on the rehearsal host; `HOST` is its address). Each line must
  print what its comment says:

      curl -s -D - -o /dev/null --compressed https://HOST/ | grep -iE '^(content-encoding|vary|cache-control|strict-transport|content-security-policy):'
      # content-encoding: gzip, vary: Accept-Encoding, cache-control: no-cache, strict-transport-security: max-age=86400, the policy
      curl -sI https://HOST/css/$(ls site/css | head -1) | grep -i '^cache-control'       # public, max-age=31536000, immutable
      curl -sI https://HOST/sitemap.xml | grep -i '^content-type'                           # application/xml; charset=utf-8
      curl -s -o /dev/null -w '%{http_code}\n' -r 0-99 https://HOST/$(cd site && find . -name '*.mp4' | head -1)   # 206
      curl -s -o /dev/null -w '%{http_code}\n' https://HOST/.htaccess                       # 403
      bash tools/check_release.sh  # both public hostnames, headers only
      curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' https://HOST/forums/topic/x/   # 301 …/helpsupport/forum/
      curl -s -o /dev/null -w '%{http_code}\n' https://HOST/.well-known/acme-challenge/x    # 404, not 403

  On the rehearsal host the redirects point to that host; on the live one, to www.lead-dbs.org.
- **Content check** (Richard). Done up to 23 December 2026: every address in the live sitemap exists on the new
  site, and the workshop, Lead-DBS 3.3 and FOCUS are in. Look again shortly before the switch at what changed on
  WordPress and copy it over by hand; don't rerun the importer, which overwrites edits. Other things to check:
  - The release data (`data/release.yaml`: 3.3) should still be current on the day.
  - The workshop form currently requires Google sign-in. Verify the form and the contact option. If
    registration becomes public, remove the sign-in notice from both event templates.
- **Automatic deploys** (Philip, Andreas). Browser edits (docs/editors.md) reach the previews within minutes, but the live site only
  changes with a deploy. The workflow for that is ready and switched off: see [Automatic deploys](#automatic-deploys).
  Switch it on after the switch day; until then deploy again after every merge and at least weekly, or the next event and
  other dates, which are fixed at build time, grow old.
- **Search Console** (Richard or Andreas). Confirm ownership, submit `https://www.lead-dbs.org/sitemap.xml`,
  and watch the coverage report and 404s for two weeks.
- **Monitoring** (Andreas). Uptime and certificate expiry for the domain, and an alert if
  `/release/download.php` fails. Don't use probes that start downloads or send forms: they skew the
  download statistics and the inbox.

## Later

- **Forms.** Switch them on after their own checks on the server (`server/forms/README.md`): recipients, a
  test address, then `formsEnabled = true` and a new deploy.
- **Newsletter sign-up on the new site.** The subscribers stay in WordPress, and the new form signs people up
  there: `newsletter = "wordpress"` in `hugo.toml`, after the checks in docs/community.md. Until then the
  page points to News and RSS.
- **The analytics collector** (`server/analytics/`) is a separate project and not needed for the switch.

## Who does what

| Who | What |
|---|---|
| Andreas | access and method, the current `.htaccess`, `plan` on the server, backups, the switch and any rollback, monitoring; the privacy policy and imprint, form recipients |
| Philip | merge #36 and the launch PR, tag the deployed commit (`live-YYYY-MM-DD`), later deploys; branch protection for `main` requiring the checks `checks`, `browser` (Checks) and `backend` (Backend) |
| Richard | content check, go/no-go, the first-day check list, Search Console |

## Joint website and forum launch

Before the switch, follow the [forum runbook](../server/forum/README.md). Stage the matching PHP release
outside the live web root. Use the separate production settings, initialize the database, enroll at least
one confirmed moderator who receives alerts, check email and verify recovery and the scheduled maintenance
job. Keep any imported discussions private until reviewed. The preview database must stay separate.

After the lab approves the forum notice, commit `forum = "own"`, `slack = true` and
`forumPrivacyApproved = true` in `hugo.toml` for the release. The PHP service also needs explicit activation.
Keep it restricted during installation. A successful static package alone does not establish forum readiness.

## Switch day

Before, with the site still on WordPress:

1. `git checkout main && git pull && tools/deploy.py package`. It stops on any problem. Note the commit and
   the `MANIFEST.json` sha256 it prints. Run
   `python3 tools/check_launch.py dist/lead-dbs-site-<commit>/site --forum-and-slack` on that build.
   Check the output before copying `dist/lead-dbs-site-<commit>.tar.gz` to the server **outside**
   the web root. Unpack it there. Keep the previous package's folder there too.
2. `bash keep_wordpress_login.sh <webroot>` (from `tools/`): it must say "kept". It doesn't change WordPress as it is.
3. `python3 lead-dbs-site-<commit>/deploy.py plan lead-dbs-site-<commit>/site <webroot> --state <outside>/lead-site-state`,
   and read what it would replace.

The switch, which takes about a minute:

4. Place the matching PHP release under `forum/` with the service restricted. Run the same command with
   `deploy` instead of `plan`. Verify the approved notice, forum shell, mail settings and production
   `php care.php check`. Enable the forum and remove the temporary restriction at the site switch.

Check at once, in a private browser window and then on a phone. **If any of 1–4 fails, roll back first and
investigate afterwards.**

1. `https://www.lead-dbs.org/` shows the new home page, without the "under construction" banner.
2. A **download button** works: `/release/download.php?id=…` starts the download, and the release log grows.
3. `/?na=view&id=33` shows the newsletter, an unsubscribe link from a recent issue opens the plugin's page
   (don't confirm it), and the WordPress login works at its renamed address.
4. A PDF under `/docs/` and a newsletter image under `/storage/` open. Verify both support channels on
   Community. Check sign-in, a held question, moderator approval, reporting and unsubscribe with test accounts.
5. Old addresses work: `/about/citing_leaddbs/`, `/lead-dbs-3-0-out-now/`, `/author/andreashorn/`, `/feed/`,
   `/?s=atlas`, `/?p=1`, `/forums/topic/anything/` (301 to the forum page).
6. `/no-such-page/` shows the site's 404 page, with status 404.
7. Search, the manual, the gallery and a video (click to load) work. The page source has no `noindex`.
8. Run `bash tools/check_release.sh` to confirm both hostnames deny the logs. Repeat after any rollback.

## Rollback

Close the forum first. Put `maintenance` beside its production database and verify the 503 response.
Keep the data and journal private. Remove the PHP release from the web root after outstanding requests
finish. The website rollback leaves the PHP folder untouched. Preserve the existing Slack invitation.

    python3 lead-dbs-site-<commit>/deploy.py rollback <webroot> --state <outside>/lead-site-state

The old `.htaccess` goes back first, so the old rules apply again. Until the build's files are out, an
address that is still a file of the build (the home page among them: the old rules serve any file that
exists) still shows the new site; that takes seconds. Then every file of the build is taken out and every
file the deploy replaced is restored. Check that `https://www.lead-dbs.org/` shows WordPress and a download
button works. Andreas's full backup is the second line of defence.

This goes back to WordPress. To go back to the previous version of the new site instead, deploy its package
again: `python3 <previous package>/deploy.py deploy <previous package>/site <webroot> --state <the same state>`.
`deployed.json` in the state folder lists the commits deployed (`history`).

## Automatic deploys

`.github/workflows/deploy-live.yml` puts every version that passed the preview's checks on www.lead-dbs.org: after an
edit in the browser, a merge and every night. **It is off** and has never run on the server; `tools/live_update.sh`, the part that
runs there, is rehearsed in `tests/test_launch_server.py`. It never makes the switch from WordPress: without the record of a first
deploy by hand it stops and changes nothing.

To turn it on, after the switch day (someone with admin rights on the repository):

1. The first deploy's state folder must be called `state` and stand in a folder outside the web root, for example
   `<home>/lead-site/state`. Python 3 must be on the server.
2. Protect main. Require reviews for server code, deployment tools and workflows, plus successful browser and
   backend checks. Move the literature bot and any direct browser edits to reviewed changes before requiring pull requests.
3. Create a protected GitHub environment named `production` with main-only deployments and required reviewers.
   Put `LIVE_HETZNER_HOST`, `LIVE_HETZNER_PORT`, `LIVE_HETZNER_USER`, `LIVE_HETZNER_SSH_KEY` and
   `LIVE_HETZNER_KNOWN_HOSTS` there. Verify the host key independently and restrict the new account and key to the release target.
   Remove preview access to the production web root at the host. Separate secret names alone do not isolate file permissions.
4. Set `LIVE_WEBROOT` and `LIVE_HOME` in Actions variables. Set `LIVE_DEPLOY` to `on` last. Run the Pages workflow.
   With this switch on, Pages includes browser and content checks even for scheduled or editorial builds. The live
   workflow requires a successful backend run for the same revision, rejects a stale checkout and checks the
   release service before and after uploading. It finally compares four live responses with the package.

If a bad version went online: set `LIVE_DEPLOY` to `off`, then deploy an earlier package again
([Rollback](#rollback)); the last three are in `LIVE_HOME/releases/`. A broken internal link stops live packaging.

## By hand (no SSH)

`tests/test_launch_server.py` rehearses exactly these steps.

1. Make a copy of the web root's file names (empty files will do, but every name must be there), and run
   `plan` on it with `--inventory inventory.json`. The inventory lists `upload` (every file, in order),
   `add` (files that are new), `replace` (files already there that the build replaces, the `.htaccess`
   among them) and `new_folders`.
2. Download every file in `replace` from the server into a folder `originals/`, keeping the paths. Record
   their checksums: `cd originals && find . -type f -exec sha256sum {} + > ../originals.sha256`.
3. Upload the files of `upload` by SFTP in that order: the `.htaccess` comes last.

To roll back by hand:

1. Upload `originals/.htaccess` first.
2. Upload every other file of `originals/` to its place: these are the files the build replaced.
3. Delete every file in `add`, and nothing else.
4. Delete the folders in `new_folders`, deepest first; each is empty by then.
5. Download the replaced files again and check them against `originals.sha256` (`sha256sum -c`), then check
   that the home page shows WordPress and a download button works.

Until step 3 is done, addresses that are still files of the build show the new site (the old rules serve any
file that exists).

## Not checked yet

- whether Hetzner honours every rule of the new `.htaccess` in the web root (it does in `/dev/`); the switch-day checks show it
- the newsletter plugin's version and settings
- which other files on the server are linked from elsewhere

### Manual importer recovery

`tools/import_manual.py` refuses existing editorial manual content/navigation. It stages all downloads,
then records `publication.json` before the final moves. An ordinary publication error undoes those moves;
a process interruption or failed undo retains `.manual-import-*` and its staged navigation. Do not delete
that directory. Stop other imports, run `python3 tools/import_manual.py --recover /absolute/path/to/.manual-import-TOKEN`
from the repository, then retry the normal import. Recovery moves only the journalled destinations back
to staging and refuses to remove nonempty created directories. Keep the source cache for the retry.

Deploy tooling requires POSIX Python 3.6+ (including `fcntl`); use WSL on Windows. The analytics operations
scripts separately require Python 3.10+. Confirm the host's supported runtime during rehearsal.
