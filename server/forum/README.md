# Lead-DBS forum

Launch this service with the public site and keep Slack open alongside it. The password-protected preview is under `/dev/forum/`. Its database, key, moderator devices and mail settings are separate from production. The preview still shares a browser origin and hosting account with WordPress. Before public activation, move the preview to a separate host and service account or retire the preview PHP and its deploy permissions.

## Local checks

With PHP 8.2+, mbstring, pdo_sqlite, Composer, Hugo, Python and OpenSSL 3 installed, run these from the project root.

    composer install --working-dir=server/forum --no-dev --no-plugins --no-scripts
    LEAD_REQUIRE_INTEGRATION=1 python3 -m unittest discover -s tests -p test_forum_http.py -v
    node tests/test_forum_browser.mjs
    tools/forum_preview.sh

The browser test uses the project's Playwright browsers and a disposable mailbox. The last command starts the local demo on port 1378. Use synthetic data only. It displays the code on the page and grants demo moderator access to `team@example.org`. Real mail and demo mode cannot be combined.

The preview deploy runs the HTTP tests and `python3 tests/test_forum_preview.py "$RUNNER_TEMP/dev"` before every upload. The latter runs the packaged PHP and Hugo shell on loopback. It checks both hostnames, requests a code in a temporary outbox, enters it and opens the new account. To check Apache routing after a deploy, open [the bare-domain sign-in link](https://lead-dbs.org/dev/forum/sign-in/) and confirm the address changes to `https://www.lead-dbs.org/dev/forum/sign-in/` before entering an email. Only the configured origin may submit forms.

For a delayed code, compare the UTC request time in the email with the receiving server’s `Received` timestamps. The sign-in or resend POST reports the time spent handing off the email in the `Server-Timing` header. The PHP error log also records handoffs taking at least a second, in milliseconds, without the email address or code. A successful handoff says nothing about when the message reached the inbox. Share only timings when reporting delays. Keep codes, addresses and full headers private.

## Forum app

Choose **Open app** at the top of the forum, or **Open in app** on a question. The app lives at `/forum/app/` (under `/dev/` on the preview). On wide screens the list and the selected question sit side by side. On phones the back arrow returns to the list. The bell controls the same email subscription as the question page. The shield in the sidebar opens the team’s existing review queue. The menu on a post offers the actions permitted for that person. The app uses the same accounts, approval rules, database and sign-out as the ordinary forum.

**Install app** uses the browser prompt where available or shows instructions. The app needs a connection. It does not cache private pages for offline use. The manifest opens the discussion list and stays within the forum. The copy button shares the original question URL. A private question is still visible only to its author and team.

With JavaScript, press `/` to search discussions, even when the sidebar is hidden. On a phone, returning from a thread brings back the search and scroll position. Search uses POST so terms stay out of URLs. Select text in a reply to format it with the toolbar. Hold Command or Control and press `B` for bold, `I` for italics, `K` for a link or `Enter` to submit. Plain Enter starts a new line. Without JavaScript, links, search and submission still use full pages.

The visible list and thread check for updates every 20 seconds when JavaScript is on. The thread refresh leaves the composer alone. Background requests do not extend a session. A dot marks discussions that have changed in this tab. The app keeps only question numbers and activity markers for this feature in session storage.

The two-pane layout uses the site's own CSS and Tabler icons. Hugo publishes the app manifest, pinned htmx script and license notices from `static/forum-assets/`. Keep the script filename and integrity hash in `app.php` in sync when upgrading. The forum assets and forms use the configured site prefix. Test both a root install and the preview path.

## Review and access

Readers can see public posts and search engines can index them. A member submits a name and email and signs in with a six-digit code valid for 20 minutes. The account page controls display name, profile, subscriptions, sign-out on all devices and deletion with or without posts. Member sessions expire after 7 days idle or 30 days total.

The **Waiting** tab contains all member submissions, edits and open reports. Check the title, error text and paths for identifiers before publishing. A reported post stays visible until a moderator hides it. Hide sensitive material promptly, restrict access to any evidence and involve the lab's privacy contact. Edit or delete it as appropriate. Dismiss a report only when the post has been reviewed. The team can see hidden material under **Hidden**. Review every imported thread before launch, including closed ones. Email alerts identify the forum or discussion without copying the post or author.

1. Agree who covers the queue and who covers absences. Verify each person's identity, intended mailbox and acceptance privately. Set `team` to those candidates. Set `alerts` to the subset on duty. If omitted it defaults to the enrolled team. An empty list turns off moderator alerts and prevents public operation.
2. In a private interactive terminal in the installed forum directory, run `php moderator.php pair`. Check the displayed site. Enter the confirmed email, add the setup key to that person's authenticator and verify the current six digits. Do not send the key in chat or log the terminal. The file `authenticators.json` lives beside the database with mode 0600. A candidate has ordinary member access until paired.
3. Sign in with email, open **Moderator sign-in** and enter a fresh app code with the email code. Reuse of an app code is refused. Moderator sessions end after 30 minutes idle or 8 hours total. Blocking, unblocking or deleting requires sign-in within the last 10 minutes.
4. To remove access or replace a lost device, use `php moderator.php revoke` and remove the address from the private lists if appropriate. Moderator sessions stop working on the next request. Verify the person again before pairing a replacement. Review successful moderator actions in the private SQLite `audit` table by actor ID, action, object ID and time. Daily cleanup removes entries older than 30 days. Account deletion and device removal are separate operations.

## Installing a release

1. Restrict HTTP access to operators while staging. Record the site and PHP revision. Use the same revision for the Hugo shell and the forum. The ordinary site deployer leaves `forum/` untouched. Install only `index.php`, `app.php`, `icons.php`, `Forum.php`, `Text.php`, `care.php`, `import.php`, `moderator.php`, `.htaccess` and the locked Composer `vendor/` tree. Only the front controller serves requests. Test that private scripts, dependencies and settings cannot be fetched.
2. Make a separate private folder outside every web root, mode 0700. Put `config.json` there with mode 0600, following `config.example.json`. Use a fresh key for each environment from `php -r 'echo bin2hex(random_bytes(32));'`. Set the exact HTTPS site and origin. Point `LEAD_FORUM_CONFIG` or the server-only `forum/where.php` at that file. Keep `enabled` false and `review_all` true. Use an existing verified domain sender.
3. Before upgrading, make a private recovery copy with the existing release and verify it. Run `php care.php` from the installed release to initialize or migrate the database and make a fresh copy. Schema 9 upgrades versions 5–8, preserving posts and signing everybody out. Review imported content. Pair moderators separately in each environment.
4. Schedule daily `php /path/to/forum/care.php` and hourly `php /path/to/forum/care.php check`. Route nonzero exits to the on-call operator. The check covers missing/stale copies and journals, disk space, a queue older than 48 hours, alert coverage and recent mail handoff failures. A successful handoff does not establish inbox delivery. With consenting testers, verify sign-in, alerts, replies and unsubscribe in Gmail and a hospital mailbox. Check spam placement and SPF/DKIM results.
5. Review the [privacy notice](../../layouts/_shortcodes/forum-privacy.html), legal basis, retention and deletion process with the lab. Only after approval, build with `forum = "own"` and `forumPrivacyApproved = true`. The launch check rejects a missing approval. Production also requires the matching shell and notice, a populated configuration with an enrolled alert recipient, installed dependencies, backups and an initialized database. After testing behind the access restriction, explicitly enable production and verify it before removing that restriction.

## Backups and recovery

Daily copies stay private for about a week. They omit sign-in codes, unconfirmed drafts, sessions and rate counters. Keep the current deletion journal and highest ID with every recovery copy. After care, seal the latest snapshot with the lab's **public** recovery certificate. Keep the matching private key offline on another machine.

    python3 tools/forum_backup.py /private/forum /private/recovery.crt /private/export/forum-YYYY-MM-DD.cms

Use a fresh destination name. The export contains only the sanitized SQLite copy, `gone.log` and `ids`. Transfer it to the approved independent store and monitor successful delivery and expiry. Preserve the newest journal separately after changes. Keep configuration and device recovery procedures in the lab's secret store. A copy on this host alone cannot recover from losing the host.

To close the service, create `maintenance` beside the database. Verify HTTP 503, block external access at the host and let in-flight requests finish. Stop scheduled jobs while restoring. Keep the original data and code private. A site rollback alone does not roll back PHP. For a code rollback, use a compatible PHP and shell pair. Never run pre-migration PHP against schema 9.

Rehearse data recovery in an empty private folder using a separate configuration, a fresh key, local outbox delivery and disabled outbound mail. On the recovery machine, decrypt successfully before extracting.

    umask 077
    openssl cms -decrypt -binary -inform DER -in forum-YYYY-MM-DD.cms -recip recovery.crt -inkey recovery.key -out recovery.tar.gz
    tar -tzf recovery.tar.gz

Check the three expected filenames before extraction. Supply the newest complete journal and ID record. Reconcile activity after the last export before reopening. Run `php care.php restore /private/forum/backup-YYYY-MM-DD.sqlite` with that isolated configuration. Recovery replays deletions, hides edits for review, restores blocks and opt-outs, invalidates sessions and advances IDs. Never bypass a journal gap during routine recovery. A failed file swap leaves the `closed` marker in place for investigation. Verify the database, mail preferences, hidden posts and an actual sign-in before restoring service. Remove `maintenance` deliberately and verify monitoring.
