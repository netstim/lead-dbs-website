# Lead-DBS forum

Launch this service with the public site and keep Slack open alongside it. The password-protected preview is under `/dev/forum/`. Its database, key, moderator devices and mail settings are separate from production. The preview still shares a browser origin and hosting account with WordPress. Before public activation, move the preview to a separate host and service account or retire the preview PHP and its deploy permissions.

If you close the code page, reopen **Sign in** in the same browser and choose **Continue with the code you requested**. Each verification and resend form belongs to one email. An older tab prompts you to check the current request without sending another message or spending an attempt. A resend renews the code for 20 minutes. Unconfirmed drafts expire after 24 hours even if you request another code.

## Signup capacity and delivery checks

Each email address can request up to five codes an hour. Up to 60 requests and 120 code entries can share one public network address each hour. The site accepts up to 200 requests an hour, and each code still has six attempts. A refusal leaves the previous code in place and shows a retry time. Rejected requests do not spend the other allowances.

After each successful preview sync, `tools/forum_deployed.py` checks that both sign-in URLs require a password. The deploy job requires the Actions secrets `HETZNER_DEV_USERNAME` and `HETZNER_DEV_PASSWORD` for a dedicated preview user. The job fails if the login is missing or Apache redirects, form rendering or email validation fail on either route. When rotating the login, preserve the Apache read ACL on the private password file and verify both hostnames. The deploy check submits an empty email and sends no mail.

To measure inbox arrival, use a dedicated, consenting test mailbox with IMAP over TLS on port 993. Store its host, login and application password in `FORUM_IMAP_HOST`, `FORUM_IMAP_USER` and `FORUM_IMAP_PASSWORD`. Set `FORUM_INBOX_ADDRESS` to its recipient address and `FORUM_INBOX_SENDER` to the configured forum sender, both as Actions secrets. Set the Actions variable `FORUM_INBOX_ENABLED=true` to enable **Forum email delivery** on main. Run it manually to check setup. It also runs daily at 06:43 UTC. Disable the variable to stop it. A separate job publishes the elapsed milliseconds or failure to the preview via SSH. The receiver accepts only that bounded result over the CLI. After 36 hours without a new measurement, the app marks the result overdue. When retiring monitoring, also remove the private `inbox-check.json` to return to the unconfigured state.

Each run requests one sign-in code, checks only fresh inbox headers without marking messages read, and never submits a code. Logs report handoff and arrival timings without addresses or codes. The job fails above 60 seconds or after three minutes with no matching message. Check the mailbox’s spam folder and provider logs privately on failure. Use a short mailbox retention policy. Delivery to this inbox does not measure other providers.

## Local checks

With PHP 8.2+, mbstring, pdo_sqlite, Composer, Hugo, Python and OpenSSL 3 installed, run these from the project root.

    composer install --working-dir=server/forum --no-dev --no-plugins --no-scripts
    LEAD_REQUIRE_INTEGRATION=1 python3 -m unittest discover -s tests -p 'test_forum*.py' -v
    node tests/test_forum_browser.mjs
    tools/forum_preview.sh

The browser test uses the project's Playwright browsers and a disposable mailbox. The last command starts the local demo on port 1378. Use synthetic data only. The demo displays the code on the page and sends no real mail. Try `asker@example.org` for followed discussions, `team@example.org` for moderation or `admin@example.org` for administration.

The preview deploy runs the HTTP tests and `python3 tests/test_forum_preview.py "$RUNNER_TEMP/dev"` before every upload. The latter runs the packaged PHP and Hugo shell on loopback. It checks both hostnames, requests a code in a temporary outbox, enters it and opens the new account. To check Apache routing after a deploy, open [the bare-domain sign-in link](https://lead-dbs.org/dev/forum/sign-in/) and confirm the address changes to `https://www.lead-dbs.org/dev/forum/sign-in/` before entering an email. Only the configured origin may submit forms.

For a delayed code, compare the UTC request time in the email with the receiving server’s `Received` timestamps. The sign-in or resend POST reports the time spent handing off the email in the `Server-Timing` header. The PHP error log also records handoffs taking at least a second, in milliseconds, without the email address or code. A successful handoff says nothing about when the message reached the inbox. Share only timings when reporting delays. Keep codes, addresses and full headers private.

## Forum app

Choose **Open app** on the forum or **Open in app** on a question. The app lives at `/forum/app/` (`/dev/forum/app/` on the preview). Both views share accounts, sessions, posts, approval rules and subscriptions. Published discussions are public and search engines can index the ordinary forum pages. **Copy link** shares the original question URL and leaves access restrictions in place.

Browse **Discussions** or choose a topic in the sidebar. Filter by **No replies**, **Unsolved** or **Solved**. Open a discussion to read it and use the back arrow to return to the list. With JavaScript, press `/` to search questions and replies. Search uses POST to keep terms out of URLs. The app remembers the list position while you read a discussion. Links, search and submission also work as full pages without JavaScript.

**Install app** opens the browser prompt or shows installation instructions. The installed app opens the discussion list and needs a connection. With JavaScript, visible discussions and lists check for updates every 20 seconds when idle. Updates leave the reply box alone and do not extend a session. A dot marks new public activity. For signed-in readers, opening a discussion in the app or the ordinary forum shares read progress across devices. A list preview alone does not clear a dot. Without JavaScript, choose **Mark as read**. Guest activity stays in the current tab. The server keeps up to 30 days of public activity for these markers, starting when a member joins or this release is installed. It clears older markers during daily care.

Signing in from **Follow**, **Sign in to report**, **Following** or **My questions** returns you to that discussion, reply or list. You choose whether to follow or report after sign-in. A saved draft takes priority.

The app uses the site's CSS and Tabler icons. Hugo publishes the manifest, logo and example images alongside the pinned htmx script and license notices from `static/forum-assets/`. Keep the script filename and integrity hash in `app.php` in sync when upgrading. Test assets and forms at both the site root and the preview prefix.

## Member workflow

1. Choose **Sign in** or enter a name and email while posting. Enter the six-digit email code in the browser that requested it, with cookies enabled. The code lasts 20 minutes. A first sign-in creates an account. Member sessions expire after 7 days idle or 30 days total.
2. Choose **Ask a question**. In the app, leave **Topic** at **General** or choose one of six categories when asking or editing a question. The categories are **Getting started**, **Imaging**, **Reconstruction**, **Stimulation**, **Visualization** and **Lead Group**. The optional checkbox adds two public Lead-DBS example renders showing the front and top views. There are no photo or file uploads. Avatars use the public display name. Keep patient details, names, dates, IDs and file paths out of posts.
3. Reply to an open, published discussion. In the app, select text to format it as bold, italic, a link or code. With JavaScript, hold Command or Control and press `B`, `I`, `K` or `Enter` for bold, italics, a link or submission. Plain Enter starts a new line.
4. Production holds member submissions and edits for team review. During review, only the author and team can see the post. Check **My questions** for questions you started. Choose **Follow** on an open discussion to add it to **Following**, or click **Following** to remove it. Posting follows a discussion automatically unless you already opted out. Your account controls reply emails separately.
5. Use the post menu to **Edit** your own post or **Report for review** on a published post. You can delete your own replies and questions that have no replies. The question author or team can choose **This solved it** on a published reply and undo it with **Not the solution**.
6. Open your account from the sidebar to choose your public name, edit your profile, manage reply emails, sign out on all devices or delete your account with or without your posts. Deleting posts or an account requires a sign-in within the last 10 minutes.

## Review updates

Open **Review updates** in the app sidebar or from your account in either view. Each decision is private to the author. A number shows unread updates. **Mark all as read** only clears decisions through the latest one shown when you opened the page. A later decision replaces the previous one for the same post.

A publication links to the post. For **Changes requested**, read the reason, choose **Edit and resubmit**, then save the revision for review. A declined submission stays hidden. Its update gives the post number, submission time and reason without repeating the content. Finished updates expire after 30 days. Outstanding requests stay until resolved or removed. To receive a generic email linking to this page, turn on **Email me when the team reviews my posts** in your account. This is separate from reply emails and defaults to off.

## Team moderation

After an operator pairs your device, request an email code. On the code page expand **Moderator or administrator sign-in** and enter both the email code and a fresh authenticator code. Each app code works once. Staff sessions end after 30 minutes idle or 8 hours total. Blocking, unblocking or deleting requires sign-in within the last 10 minutes.

- Under **Moderation**, open **Review queue** for pending posts, edits and open reports, oldest first. **Reports** narrows the list to reported posts. The ordinary forum groups these items by discussion under **Waiting**. Email alerts omit post text and author details.
- Open an entry to jump to the exact question or reply. Review actions appear beneath the post. Check the title, text, errors and paths for identifiers. **Edit** if needed, then **Publish**. Publish a question before publishing replies to it. Team posts go live immediately.
- For an unpublished submission, choose **Request changes** or **Decline**, choose a reason, then confirm. Reasons are predefined so the response cannot repeat identifying material. A request leaves the queue until the author resubmits. Decline moves the submission to **Hidden**. Reserve **Hide** for taking material out of public view without sending a decision. A moderator can publish a revised submission after a fresh review.
- A report leaves the post visible. Use **Hide** promptly for sensitive material, restrict access to evidence and involve the lab's privacy contact. Hiding clears the report. Review the post under **Hidden** before editing, republishing or deleting it. **Delete** on a question also removes its replies. Use **Dismiss report** only after reviewing a post that can stay public.
- **Block author** ends that member’s sessions and hides all their posts. To restore access, open the first page of **Hidden** and choose **Unblock** under **Blocked members**. Review and republish appropriate posts individually.

## Administration

Administrators can moderate and open **Administration** in the app sidebar (`/forum/app/admin/`). Changes require confirmation and a sign-in within the last 10 minutes. After that, Access and Backups become read only until the administrator signs out and signs in again.

- **Overview** shows the oldest waiting item, open reports and direct links to review them. Open **Sign-in email** to compare the latest dedicated inbox test with server handoff counts. No test result means delivery is unverified. Sign-in email statistics cover the current UTC hour and the preceding 23 hours. They show how many handoffs succeeded, failed or took at least one second, plus the longest duration. Timing ends at the local mail server or preview outbox. Counts can be incomplete when storage is busy or unavailable.
- **Access** shows staff roles, pairing and alert status. Open **Manage** to check the address and choose a change. Pause or restore a moderator’s access, or sign them out everywhere. All three actions end sessions and cancel outstanding codes. A paused moderator can still sign in as a member. Administrators are exempt from these controls. Mute or enable alerts for eligible staff while keeping at least one recipient active.
- **Activity** filters moderation, access or backup events before selecting the latest 50. Expand consecutive sign-ins to see each timestamp. Post actions link to the discussion if the post still exists. Daily cleanup removes entries older than 30 days.
- **Backups** lists private server copies by date and size, with a separate result for the most recent isolated restore test. A replacement copy needs its own test. When enabled, **Create backup** replaces today’s UTC copy after the new copy is complete. Earlier days are unaffected. The forum allows three manual attempts per hour across administrators. The app offers no download or restore controls.

## Server operator responsibilities

Only server operators can add staff, assign administrator roles, pair or revoke devices, import data, schedule maintenance, export backups or restore a database. Run these commands in a private terminal in the installed forum directory.

1. Agree who covers the queue and absences. Verify each person's identity, intended mailbox and acceptance privately. In `config.json`, set `team` to those candidates and `admins` to the subset who need administration. The default `admins` list is empty. Only paired team members qualify. Role changes require a fresh sign-in. Set `alerts` to the eligible subset, defaulting to the enrolled team. Production requires at least one active alert recipient.
2. Run `php moderator.php pair` interactively. Check the displayed site. Enter the confirmed email, add the setup key to that person's authenticator and verify the current six digits. Do not send the key in chat or log the terminal. Clear the scrollback. The file `authenticators.json` lives beside the database with mode 0600. A candidate has ordinary member access until paired.
3. To remove access or replace a lost device, use `php moderator.php revoke` and remove the address from the private lists if appropriate. Moderator sessions stop working on the next request. Verify the person again before pairing a replacement. Account deletion and device removal are separate operations.
4. Run `php care.php audit` to review the 50 most recent staff events, including successful staff sign-ins. This read-only command returns JSON with the UTC timestamp, action, actor ID and target ID only.
5. For a legacy import, prepare the anonymized file described in `Forum::import` and run `php import.php /private/old-forum.json`. Have the team review every imported thread before launch, including closed ones.

## Installing a release

1. Restrict HTTP access to operators while staging. Record the site and PHP revision. Use the same revision for the Hugo shell and the forum. The ordinary site deployer leaves `forum/` untouched. Install only `index.php`, `app.php`, `admin.php`, `icons.php`, `Forum.php`, `Administration.php`, `Updates.php`, `MailStats.php`, `Text.php`, `care.php`, `moderator.php`, `import.php`, `.htaccess` and the locked Composer `vendor/` tree. Only the front controller serves requests. Test that private scripts, dependencies and settings cannot be fetched.
2. Make a separate private folder outside every web root, mode 0700. Put `config.json` there with mode 0600, following `config.example.json`. Use a fresh key for each environment from `php -r 'echo bin2hex(random_bytes(32));'`. Set the exact HTTPS site and origin. Point `LEAD_FORUM_CONFIG` or the server-only `forum/where.php` at that file. Keep `enabled` false and `review_all` true. Use an existing verified domain sender.
3. Before upgrading, make a private recovery copy with the existing release and verify it. Run `php care.php` from the installed release to initialize or migrate the database and make a fresh copy. Schema 11 adds public activity, member read markers, review decisions and optional review email settings. Upgrading from schema 9 or 10 preserves posts and active sign-ins. Existing questions default to **General** with no example renders. Upgrades from versions 5–8 also preserve posts but invalidate sessions. Pair moderators separately in each environment.
4. Schedule daily `php /path/to/forum/care.php` and hourly `php /path/to/forum/care.php check`. Route nonzero exits to the on-call operator. The check reports the counts of active admins, pending pairings and alert recipients. It flags missing or stale backups and journals, failed or overdue restore tests, low disk space, a queue older than 48 hours, missing alert coverage, recent mail handoff failures and failed, slow or overdue inbox checks when configured. A successful handoff does not establish inbox delivery. With consenting testers, verify sign-in, alerts, replies and unsubscribe in Gmail and a hospital mailbox. Check spam placement and SPF/DKIM results.
5. Review the [privacy notice](../../layouts/_shortcodes/forum-privacy.html), legal basis, retention and deletion process with the lab. Only after approval, build with `forum = "own"` and `forumPrivacyApproved = true`. The launch check rejects a missing approval. Production also requires the matching shell and notice, a populated configuration with an enrolled alert recipient, installed dependencies, backups and an initialized database. After testing behind the access restriction, explicitly enable production and verify it before removing that restriction.

## Backups and recovery

Daily CLI care runs an isolated restore after creating a backup. Run `php care.php verify` to repeat the test against the latest copy. It replays the journals, migrates the scratch database, checks freshness, SQLite integrity and foreign keys, then removes the scratch folder. It never replaces the live database. A web request can create a copy but cannot run a restore. Separately test recovery from encrypted off-site storage and access to the private key.

Keep these files private beside the database (mode 0600). Database copies and exports exclude them.

- `recovery.json` records the tested copy and when its restore succeeded, or that the last attempt failed.
- `inbox-check.json` contains only the time of the last preview inbox check and the elapsed milliseconds, or null on failure.

- `staff.json` stores staff pauses, alert preferences and access revisions by email. Preserve it separately with the private configuration and verify access before reopening after recovery.
- `mail-stats.json` stores only hourly counters and timings.

The backup exporter accepts copies from schemas 9, 10 and 11. Daily copies stay private for about a week. They omit sign-in codes, unconfirmed drafts, sessions, rate counters, read markers and optional review email settings. A restore clears publication activity and leaves review email disabled until members opt in again. Keep the current deletion journal and highest ID with every recovery copy. After care, seal the latest snapshot with the lab's **public** recovery certificate. Keep the matching private key offline on another machine.

    python3 tools/forum_backup.py /private/forum /private/recovery.crt /private/export/forum-YYYY-MM-DD.cms

Use a fresh destination name. The export contains only the sanitized SQLite copy, `gone.log` and `ids`. Transfer it to the approved independent store and monitor successful delivery and expiry. Preserve the newest journal separately after changes. Keep configuration and device recovery procedures in the lab's secret store. A copy on this host alone cannot recover from losing the host.

To close the service, create `maintenance` beside the database. Verify HTTP 503, block external access at the host and let in-flight requests finish. Stop scheduled jobs while restoring. Keep the original data and code private. A site rollback alone does not roll back PHP. For a code rollback, use a compatible PHP and shell pair. After migration the PHP release must support schema 11.

Rehearse data recovery in an empty private folder using a separate configuration, a fresh key, local outbox delivery and disabled outbound mail. On the recovery machine, decrypt successfully before extracting.

    umask 077
    openssl cms -decrypt -binary -inform DER -in forum-YYYY-MM-DD.cms -recip recovery.crt -inkey recovery.key -out recovery.tar.gz
    tar -tzf recovery.tar.gz

Check the three expected filenames before extraction. Supply the newest complete journal and ID record. Reconcile activity after the last export before reopening. Run `php care.php restore /private/forum/backup-YYYY-MM-DD.sqlite` with that isolated configuration. Recovery replays deletions, hides edits for review, restores blocks and opt-outs, invalidates sessions and advances IDs. Never bypass a journal gap during routine recovery. A failed file swap leaves the `closed` marker in place for investigation. Verify the database, mail preferences, hidden posts and an actual sign-in before restoring service. Remove `maintenance` deliberately and verify monitoring.
