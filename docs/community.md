# Newsletter, forum and Slack

Three lines in `hugo.toml` decide what the site offers. Everything else follows from them: the pages, menus,
event buttons and "updates" links.

```toml
newsletter = ""     # "wordpress" turns the sign-up form on
forum = ""          # "own" (pages of this site), "discourse" or "github"
slack = true        # false retires the Slack
```

Everything on the site links to one page for questions, `/helpsupport/ask/`. The old Slack address redirects
there. The build stops if both `forum` and `slack` are off. To try a combination without editing anything:

    HUGO_PARAMS_NEWSLETTER=wordpress HUGO_PARAMS_FORUM=discourse HUGO_PARAMS_SLACK=false hugo server

## Newsletter

The subscribers and the newsletters stay in WordPress (The Newsletter Plugin), which stays on the server after
the launch (docs/launch.md). Nobody has to be moved. The new form posts to the same address as the form on the
WordPress site, `/ajax.php?action=tnp`, asks for the email address only, as the old footer form did, and shows
the confirmation text written in the plugin. The names of the fields are in `data/newsletter.yaml`.

Rehearsed on 23 December 2026 with WordPress 7.2, plugin 9.5.9 and this repository's `.htaccess` on a local
Apache: sign-up, confirmation email, confirming, signing up twice, a wrong address, unsubscribing from a sent
link. The live server's own settings could not be seen.

To turn it on, after the launch:

1. **WordPress** (someone with admin access): under Newsletter, check that double opt-in is on and that list 1
   is the newsletter's list and public (a private list is ignored without an error). Optional: set the page
   for confirmed subscribers to the URL `https://www.lead-dbs.org/subscribe-to-our-newsletter/`. The new
   site then thanks them itself; otherwise they see the plugin's page in the old design.
2. **Privacy policy**: add the newsletter paragraph (`docs/launch/privacy-draft.md`) once it is approved.
3. Set `newsletter = "wordpress"` and deploy.
4. Sign up with your own address, confirm, and unsubscribe with the link in the email. The subscriber shows up
   in WordPress with the source `website`.

It works only on www.lead-dbs.org: on a preview, sending reports that sign-up didn't work.

**Another service later.** Add an entry to `data/newsletter.yaml` with the address and field names from that
service's own HTML form, and name it in `hugo.toml`. Leave out `send`, and add the service's address to
`form-action` in `server/apache/htaccess`. Export the subscribers from WordPress, and keep WordPress
running until unsubscribe links in old emails no longer matter.

## Forum

The site's own forum runs on the password-protected preview. It launches alongside Slack on day one. Public activation requires an approved notice,
moderator enrollment and a separate server switch. The [runbook](../server/forum/README.md) covers installation,
backup and shutdown. To try it locally, run `tools/forum_preview.sh`.

The two other ways stay prepared. A forum hosted by Discourse (`forum = "discourse"`) needs no care of ours, but its free plan has neither a
design nor an address of our own:

On the [free plan](https://www.discourse.org/pricing)
(as of December 2026) it has two staff seats and unlimited members, and there is no server to look after.

1. **Get the address.** `leaddbs.discourse.group` is registered, but answers with a password prompt (401). That is a
   lock Discourse puts on new free sites it wants to look at; its staff
   [lift it when the owner writes](https://meta.discourse.org/t/created-a-new-free-community-and-cant-login/416233).
   So whoever created it writes to team@discourse.org from the address they signed up with (text in
   `docs/launch/community-texts.md`). If nobody in the lab did, create a forum under another name at
   [discourse.org/free](https://www.discourse.org/free) and change both addresses in `data/forums.yaml`.
2. **Set it up** (admin of the forum; the texts are in `docs/launch/community-texts.md`):
   - Everyone can read without an account (`login required` off) and can sign up.
   - A category "Questions", set as the `default composer category`, so new questions land there.
   - A pinned topic: remove patient names, dates and other identifiers, also from file paths and images.
   - Two people who get an email for every new topic, and who moderate.
3. **Privacy policy**: add the forum paragraph (`docs/launch/privacy-draft.md`) once it is approved.
4. **Check** in a private window: the forum opens without a password, and "Ask a question" on a preview with
   `HUGO_PARAMS_FORUM=discourse` leads, after signing in, to a new topic with the points to fill in.
5. Set `forum = "discourse"` in `hugo.toml` and deploy.

`data/forums.yaml` also describes GitHub Discussions (`forum = "github"`), which needs a GitHub account to
post and has to be turned on by an owner of `netstim/leaddbs`. Another forum is one more entry there.

## If the lab later retires Slack

1. Keep `slack = true` at launch. Any future retirement needs a separate decision and date.
2. Announce the date in Slack (drafts: `docs/launch/community-texts.md`). Save answers worth keeping: Slack's free plan hides messages after 90 days and
   deletes them after a year.
3. Set `slack = false` and deploy. The page says that the Slack has closed; event pages no longer point to it.
   Close the invitation link (inviter.co) as well.
