# Privacy policy and imprint: draft for the lab's review

**Update, 23 December 2026.** The published privacy policy and imprint now follow the new netstim.org
(github.com/netstim/netstim-website): the same controller and address, sections and legal bases. The host is Hetzner, not
STRATO as written before. This longer draft is kept for the newsletter, forum and form paragraphs, which go into the
page when those are switched on.

**Not published and not legal advice.** The site's privacy page (`content/privacy-policy/index.md`) describes
only what the repository can confirm. Below is the fuller notice the launch needs, checked against the code,
written so it can replace that page once the lab and the institution's data-protection office have reviewed
it and supplied the facts in square brackets. Publishing an approved notice is a launch gate
(docs/launch.md, The lab).

## Questions to settle first

1. **Controller and provider.** The current imprint and privacy page name Andreas Horn in Hürth. Confirm the
   controller, service address, contact details and whether to name a data protection officer with the lab.
2. **Server logs.** Confirm the host's log retention and handling of query strings, including forum search and unsubscribe links.
3. **Download logs.** The release service keeps IP, time and a request identifier outside the web root. Country
   statistics are calculated offline. Confirm raw retention, legal basis, access and the treatment of historical records.
4. **The Lead-DBS software's own requests.** The access statistics (`docs/analytics.md`) come from requests
   the software makes. That belongs in the software's documentation or here; decide where. [the lab]
5. **Newsletter.** Is double opt-in on in the WordPress Newsletter plugin? Who can see the list?
   [whoever has WordPress access]
6. **Legal bases.** This draft assumes legitimate interests (Art. 6(1)(f) GDPR) for server and download
   logs. If the controller is a public body, that basis may not be available for its tasks; the
   data-protection officer decides the basis for logs, download statistics and the software's optional
   usage statistics. [the institution]
7. **Retention.** Raw server and download logs, the inbox that receives form emails, and backups each
   need a stated period. [Andreas, the lab]

## Draft

### Who is responsible

[Name, postal address, email of the controller, as on the imprint.] [Data-protection officer, if any.]

### Visiting the site

The website is hosted by Hetzner Online GmbH, Industriestr. 25, 91710 Gunzenhausen, Germany, on servers in Germany
[confirm]. When you open a page, the server records what every web server records: your IP address, the
date and time, the page requested, the referring page and your browser's identification. This is needed
to deliver the site and keep it secure (Art. 6(1)(f) GDPR). The logs are deleted after [n] days [Andreas].
We have a data-processing agreement with Hetzner [confirm].

The site uses no advertising trackers or tracking cookies and loads no fonts or scripts
from other companies. If you choose a light or dark theme, your browser stores the choice locally
(`localStorage`, key `theme`). It never leaves your device.

### Counting visits  *(only once `analytics` is switched on, docs/website-analytics.md)*

We count visits with Plausible (Plausible Insights OÜ, Estonia) [confirm]. Your browser tells it the address of the page, the
name of the site you came from, when you start a download, go on to ask a question, or search for something this site does not
have (the words you typed). It uses no cookies and stores nothing in your browser. Your IP address reaches Plausible with the
request; according to Plausible it is not stored. We have a data-processing agreement with Plausible [confirm]. Visitors whose browser sends
Do Not Track or Global Privacy Control are not counted. Legal basis: our legitimate interest in improving the site (Art. 6(1)(f)
GDPR) [the data-protection officer confirms]. The sentence "no analytics in your browser" above then has to go.

### Downloads

When you download Lead-DBS through the download page, the server records the download with your IP
address and the time. We use these records to count downloads and to show, by country, where Lead-DBS
is used. The country is looked up on our own server. Published figures contain no IP addresses.
Legal basis: our legitimate interest in knowing how the software is used (Art. 6(1)(f) GDPR). The raw
records are kept for [n] [the lab, Andreas].

### Videos

Videos from YouTube and Vimeo are **not loaded until you click** them. Until then nothing is sent to
those services. When you click, the video loads from YouTube (through its reduced-data domain
youtube-nocookie.com, operated by Google Ireland Ltd.) or from Vimeo (Vimeo.com, Inc., USA). They then
receive your IP address and may set cookies under their own privacy policies. Legal basis: your consent
by clicking (Art. 6(1)(a) GDPR).

### Contact form and FOCUS requests  *(only once the forms are switched on)*

When you send the contact form, we receive your name, email address and message by email at [recipient].
We use them only to answer you (Art. 6(1)(b) GDPR, or (f) for general questions) and delete them when
the matter is settled, unless we must keep them longer.

When you request the FOCUS atlas, we receive your name, institution and email address, and your
confirmation that you will use it for academic research only. We use them to send you the download link
and to keep a record of who received the atlas under these terms (Art. 6(1)(b) GDPR). [Retention.]

To keep out spam, the server counts submissions per connection for ten minutes. It stores only the
times of the submissions under a keyed one-way code of the IP address that changes every day, never the
address itself. This is still personal data in coded form. An hourly job deletes it within three days
and an hour of the submission.

Until the forms are switched on, the pages give an email address instead.

### Newsletter

The newsletter is sent with [the Newsletter plugin of our WordPress installation, on the same server].
If you subscribe, we store your email address and, if you give them, your name, together with the time
of subscription and confirmation [double opt-in: confirm]. Legal basis: your consent (Art. 6(1)(a)
GDPR). You can withdraw it at any time with the link in every newsletter. Requesting FOCUS does
**not** subscribe you; you can tick a separate box to also receive the newsletter.

### Forum  *(only once the forum is switched on)*

The [forum notice](../../layouts/_shortcodes/forum-privacy.html) appears on the preview and builds with the
site's own forum enabled. Review the rendered privacy page, public profile fields, mail, retention, recovery
copies and deletion choices. Confirm the legal basis, off-site retention and any additional disclosures
with the lab before setting `forumPrivacyApproved`. See the [runbook](../../server/forum/README.md).

*(If the forum is hosted by Discourse instead:)* Our user forum runs at [leaddbs.discourse.group], a separate site hosted for us by Civilized Discourse
Construction Kit, Inc. (Discourse), [USA; server location and transfer basis: confirm]. You can read it without
an account. If you sign up, the forum stores your email address, user name, posts and IP address
[confirm]. What you post is public. Please never post patient data. You can ask us to delete your account
[how, and what happens to the posts]. We have a data-processing agreement with Discourse [confirm].
Legal basis: [the data-protection officer].

### Links to other sites

Links to GitHub, Slack, publishers and other sites take you to services with their own privacy
policies. Nothing is sent to them until you follow a link.

### Your rights

You have the right to access, rectification, erasure, restriction of processing, data portability
and objection (Art. 15–21 GDPR), and to withdraw consent at any time with effect for the future. You
can complain to a data-protection supervisory authority, e.g. [the one responsible for the controller:
for Cologne, the Landesbeauftragte für Datenschutz und Informationsfreiheit Nordrhein-Westfalen].

Updated: [date of publication]
