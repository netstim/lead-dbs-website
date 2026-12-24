# Editing pages

Pictures, shortcodes, events, news posts and releases. Start with the [README](../README.md).

## Editing in the browser

[editors.md](editors.md) is the guide for people who edit in the browser (Pages CMS), and says who may edit and how to
invite someone. This section is for whoever looks after the setup, `.pages.yml`.

- **What a save does.** Every save is a commit to `main`. `.github/scripts/scope.sh` sees that only words changed; the
  workflows then publish as soon as the site builds, skip the browser tests, and put what the other checks find (house
  style, a link that leads nowhere) into one GitHub issue, "Website: an edit needs a hand", instead of holding the edit
  back. If the site does not build, nothing is published and the same issue says so. The next clean run closes it.
- **What the editor can hold.** It rewrites a page's whole text when someone saves. It keeps Markdown, tables and shortcodes
  (`{{< … >}}`, `{{% … %}}`), but not raw HTML around Markdown, and it moves a picture or a code block *inside* a
  list item a little further with every save. So pages use shortcodes: `fold` for a `<details>`, `buttons` for a row of
  actions, `notice`, `manual-note`, `anchor`. Pictures and code stand between numbered steps; the next step goes
  on with its number (`4.`). On 24 December 2026 every page in `.pages.yml` was put through the editor's own code
  twice (version 3.8.0) and came back unchanged. About, Methods, Atlases and data and the MNI spaces page did not, so
  they are left out.
- **Fields.** A key without a field is kept, except inside a list (an event, a paper, a quote): there it would be lost, so
  every key of a list entry needs a field in `.pages.yml`. Comments in a file are dropped when it is saved.
- **Manual chapters.** A new chapter appears at the end of its part (`manual_group`) by itself; `data/manual.json` only
  sets the place (`layouts/_partials/manual-groups.html`).
- **Old addresses** of merged news posts are in `content/moved/`, so the editor lists only real posts.
- **A release** changes three things that must agree: Current release, a new first row in Release history (same
  version, date and announcement) and the news post; see [Cut a release](#cut-a-release).

## What keeps itself current

Nobody needs to start any of this; each can be run at once with "Run workflow" under
[Actions](https://github.com/netstim/lead-dbs-website/actions).

| What | Where it comes from | When | How |
|---|---|---|---|
| The studies on `/about/studies/` and the newest five on Publications | the lab's Zotero library [Lead-DBS-publications](https://www.zotero.org/groups/5193749/lead-dbs-publications/library) | every night | `keep-current.yml`, `tools/bibliography.py studies` |
| Authors, title and journal of a paper added with only its DOI | Crossref | after the edit | `keep-current.yml`, `tools/bibliography.py papers` |
| The next event, dates | `data/events.yaml` | every night | the rebuild in `pages.yml` and `deploy-dev.yml` |
| The live site, once it is switched on | every version that passed the checks | after each edit | `deploy-live.yml`, see [launch.md](launch.md#automatic-deploys) |

- **Studies.** Zotero is the source: never edit `data/studies.json`. The run's summary lists the entries it leaves out
  (no author, no date, second copies), with links, so that they can be put right in Zotero. An unreachable or suddenly much smaller
  library changes nothing.
- **What goes stale.** Every Monday `weekly-check.yml` looks for a new Lead-DBS version the site does not know, retracted
  papers and preprints that were published, events without a next date, and dead links. The result is in the run's
  summary. To get it as a GitHub issue (GitHub then emails whoever watches the repository), set the repository variable
  `WEEKLY_ISSUE` to `on` under Settings → Secrets and variables → Actions → Variables.

## Pictures in pages

Put the file next to the page's `index.md` and write `![alt](file.png)`; add a title in quotes to put
a caption under it: `![alt](file.png "Caption")`. The alt text says what the picture shows (or, for a
picture that is a link, where it leads); leave it empty only for a picture that is pure decoration.

You can put the original file there as it is, at any size: the site shows resized WebP copies
(480 to 1600 px wide, the browser picks one) and links a picture that is wider than the text to the
original, so readers can open it large. Pictures load only when they come near the screen, and every
one carries its width and height, so the text never jumps. SVGs and small GIFs are shown as they are.
A figure with large labels that should not fill the text column gets `{.fig-medium}` on the line right
after it (at most 600px wide). Every caption has one style (small, muted): write it as the title, also for
numbered figures (`![alt](fig.png "Fig. 2: What it shows.")`), and give a clip its `caption=`.

**An animation** (instead of an animated GIF, which is many times larger): convert it to a muted MP4 with a
poster frame, put both next to the page, and use the `clip` shortcode. The clip loads only when it comes
near the screen and plays while it is in view; visitors who ask for reduced motion get the poster and the
player's controls.

```bash
ffmpeg -i anim.gif -an -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p" -c:v libx264 -preset veryslow -crf 26 -movflags +faststart anim.mp4
ffmpeg -i anim.mp4 -frames:v 1 -q:v 3 anim-poster.jpg
```

```markdown
{{< clip src="anim.mp4" poster="anim-poster.jpg" alt="What it shows" caption="Optional caption" >}}
```

(A GIF wider than about 1000 px: use `-vf "scale=960:-2:flags=lanczos,format=yuv420p"`.)

Videos: `{{< youtube id="VIDEO_ID" title="What the video shows" >}}` (or `{{< vimeo … >}}`). Give a
title: it is printed on the player and names it for screen readers; say what the video shows and, for an
old recording, which version of Lead-DBS it shows. Nothing is loaded from YouTube or Vimeo until the
visitor presses play. The build stops if an id is not a plain video id.

## Long pages: the table of contents

A `doc` page with three or more `##` sections gets "On this page" by itself:
at the top of the text on a phone and a tablet, and in the right sidebar on a desktop, where it stays in view
while the text scrolls and marks the section being read; the threshold is `tocMinHeadings` in `hugo.toml`. It lists the `##` sections, so give long
pages real headings in order: the page's title is its only `h1` (a `#` heading in the Markdown is
drawn as `h2`).

## Writing for the site

- **Short and scannable**: a sentence or two on what the page is for, then `##` headings and lists. Put a
  long list that only some readers need (old fees, early papers) in a fold:
  `{{% fold "What is inside" %}}` … `{{% /fold %}}` (blank lines around the
  Markdown inside). Every fold is as wide as the text column, and folds that follow each other share one line.
- **Contribute** (`/develop/`) has its own template, `layouts/contribute.html` (front matter `layout: contribute`):
  the ways to contribute and the set-up steps are lists in the page's front matter.
- **An event's page** is of the type `event` (front matter `layout: event`, `event:` the entry's id in
  `data/events.yaml`; `hugo new content --kind event`): one line of text, the facts as cells, Register or
  Get notified with "Add to calendar", and the flyer named in front matter `flyer:` (see [Events](#events)).
  A program, fees and the like go after a line `<!--more-->` and stand below.
- **What to cite**: the paper's citation box, written with `{{< paper id "full" >}}` on a line of its own, where
  the paper is in `data/papers.yaml` (atlas pages, method articles, Lead-OR, Lead Tutor, Cite Lead-DBS).
- **"Lead-DBS" never breaks at its hyphen**: the templates wrap it in a no-wrap span
  (`layouts/_partials/nobreak-html.html`; headings, links, tables, menus, cards, news and atlas entries).
  Write the ordinary hyphen.
- **House style** (`.github/scripts/check-copy.py` fails the build on the objective part): American spelling
  (color, fiber, modeling, center, millimeter, gray, behavior, labeled, catalog, program, license, pediatric;
  normalize, localize, visualize, organize, analyze; *practice* as noun and verb; operating room), sentence
  case, and the product names Lead-DBS, Lead Tutor, Lead Group, Lead Connectome, OSS-DBS and WarpDrive. Quotations, paper titles and
  literal software labels keep their own spelling: in the manual, write interface labels in **bold** and the
  checker leaves them alone; elsewhere add a literal to `EXEMPT` in the checker. The checker also prints warnings that never fail: hype words, a sentence repeated on several
  pages, a paragraph with several dash pairs, a menu name that differs from its page's title. Read them
  before a release. A repetition that each page needs (the research-use notice, a prerequisite shared by
  the connectomic explorers) goes into `REPEATS` in the checker, with the exact sentence and the exact pages it
  stands on; fix a repetition that is only padding. Dated news posts keep their published spelling and
  names but get the tone warnings; only a page marked `archived: true` in its front matter (its head says
  "kept for the record") is left entirely as published. The manual uses the same house spelling. Preserve existing
  heading IDs when updating a chapter so links to older versions still work.
- **Claims carry their source**: an accuracy or clinical claim names the study it comes from ("The study
  proposed…", "The paper compares…"), not a universal "outperforms" or "perfectly".
- **The quotes on Publications**: `{{< quote-wall limit="1" >}}` shows the first quote of `data/quotes.yaml`
  (by `wall` number) and folds the rest. Every quote is shown whole, on the wall and in the home page's rows
  (the quotes with a `row`); never cut a phrase out of one.
- **The privacy policy** (`content/privacy-policy/`) describes only what the site's code does (its front matter
  names the files). When a form, analytics or a video host changes, change the policy in the same commit;
  what is still open for the lab is in `docs/launch/privacy-draft.md`.
- **Old material says it is old**: a news post older than three years shows an archive note with the
  current version above its text (`layouts/news/single.html`); give older recordings and change-logs a
  date in their text.

## Events

`data/events.yaml` lists developer meetings and workshops; the file's head explains every field. The next
event shows in four places: as the fifth fact in the home page's hero, in the home page's "Workshop and
developer meeting" block (every upcoming event), the home page's chip, and `/events/`
(menu: Community › Events), which lists upcoming events soonest first and past ones latest first. An event that is
over moves to "Past events" by itself; entries can stay in the file.

An event with more to say than its card (a flyer, the facts known so far) gets a page of its own in
`content/events/`, such as `/events/developer-meeting/` and `/events/hands-on-workshop-2027/`; its entry links
it under `links`, and other pages link the page rather than a news post about the event.

**To add an event**, copy an entry and change it:

```yaml
  - id: "developer-meeting"        # never changes: the event's #id on /events/ and its page's event:
    title: "Lead-DBS Developer Meeting"
    start: "2027-06-16T15:00"      # in the event's own time zone
    end: "2027-06-16T16:30"        # optional; without it the event counts as over at midnight
    timezone: "Europe/Berlin"
    also_in: "America/New_York"    # optional second zone, printed in brackets
    where: "Online (Zoom)"
    online: true
    text: "One or two sentences."
    register_url: "/events/developer-meeting/"
```

- The build checks every entry and stops with its name on an unknown field, a missing `id`, `title`,
  `start`, `timezone`, `where` or `text`, an id used twice, a date in another format or one that does not
  exist (30 February, or a time the clock skips when summer time begins), an `end` that is not after
  `start`, a `timezone` or `also_in` that is not an IANA zone, an `online` that is not `true` or `false`
  (without quotes), a link without `label` and `url`, and a Zoom join link (`zoom.us/j/`, `/wc/`, `/s/`,
  `/w/`, `/my/`) in `register_url` or `links`.
- "Add to calendar" (on `/events/` and the event's page) is a calendar file made from the entry: a meeting
  with a start time and no end lasts an hour; one whose `end` is a day runs to the end of that day; an event
  whose `start` is a day is entered as whole days. Each date of the monthly meeting is its own calendar entry.
- The time zone is printed from `timezone` and the date: this entry reads "15:00 CEST (09:00 EDT)",
  a winter one "15:00 CET (09:00 EST)"; without `also_in` just "15:00 CEST". Visitors elsewhere also see the
  start in their own time. (`tz_label` replaces the printed zone; it is rarely needed.)
- **No meeting links on the site.** An online meeting gets `register_url`: the page where people leave their
  email address and are sent the link. For the developer meeting that is its Zoom registration page
  (`…zoom.us/meeting/register/…`); `/events/developer-meeting/` (`content/events/developer-meeting/index.md`)
  links it and offers the meeting's flyer for download. While `register_url` is empty, the event says that
  registration opens soon and that the link is shared in the user Slack; an event on site says that details
  and registration will follow. Never put the meeting's own join link in the file.
- The past workshops of 2016 to 2020 are one page, `/helpsupport/workshops/` ("Past workshops"): one list,
  newest first, with the same parts for every workshop: an `##` heading "City, Month Year" (`/events/` turns
  each into a tile, from the picture named under `pictures:` in the page's front matter), one line of facts
  (name · dates · venue · programme), a sentence or two, and its flyer or photos in a fold. A related event
  on the same trip is a dated line inside that entry, not a heading (the 2019 deep learning workshop,
  `#deep-learning-2019`). Anchors: `#brisbane-2020`, `#berlin-2019`, `#deep-learning-2019`, `#hamburg-2019`,
  `#shanghai-2018`, `#berlin-2016`. Their old pages are redirect stubs that lead to these sections; keep the
  anchors.

**How it stays current.** A static site does not know today's date, so two things work together:

1. The templates leave out events that were over when the site was built, and
   `.github/workflows/pages.yml` rebuilds the site every night (`schedule`, 02:17 UTC) as well as on every push.
   GitHub pauses scheduled workflows in a repository with no activity for 60 days, which would freeze the
   "next event": a push, or "Run workflow" on the Actions tab, starts them again.
2. A few lines in `assets/js/main/events.js` check again by the visitor's clock: they hide an event that has ended since
   the build and show the next one, and on `/events/` move it to "Past events". Without script, the build's
   choice shows.

An event's own page stays when the event is over: Register and "Add to calendar" give way to a line that says
when it took place and leads to `/events/` (by the build's time, and again by the visitor's clock).

To see the site as it will look on another day: `hugo server --clock 2026-11-20T10:00:00+01:00`.

## Add a news post

```bash
mkdir content/news/my-post
```

`content/news/my-post/index.md`:

```markdown
---
title: "Lead-DBS 3.3 released"
date: 2026-12-01
slug: "lead-dbs-3-3-released"   # the address: /lead-dbs-3-3-released/ (without it, made from the title)
image: "teaser.png"   # optional, a file in the same folder
image_alt: "What the picture shows"   # its alt text, for the top of the post
image_in_post: false  # optional: do not show the teaser at the top of the post
description: "One sentence on what the post says (the news list and search engines show it)."
---

Text in Markdown …
```

The news list shows each post's date, title and its front matter `description` (write one, at most 155
characters: it is also the search snippet). The teaser is the post's share picture and is shown at the top of
the post unless the text shows the same file already.

A post appears on its `date`: one dated in the future is left out of the build (Hugo prints no warning)
until the nightly build of that day. `hugo server -F` shows it now. Pictures in the post: see
[Pictures in pages](editing.md#pictures-in-pages).

## Cut a release

1. `data/release.yaml`: `version`, `date`, `summary` (one or two sentences for the home page), `notes`
   (the post about the release), and `matlab`, `toolboxes`, `memory`, `standalone` and the rest if they changed (the manual's
   [installation page](https://netstim.gitbook.io/leaddbs/installation) is the reference for the requirements). Every current version, date and requirement
   on the site comes from this file: the home page, the download page (and its browser title),
   the structured data, and the archive note on old news posts.
2. `data/releases.yaml`: the same version, date and announcement as a new first row of the release history
   (the table at `/download/#releases`); the build stops if its first row differs from `release.yaml` in version,
   date or `notes`.
3. A news post about the release (above), titled "Lead-DBS 3.3 released" (a few words may follow after a
   colon when there is something urgent to say), and its address in `notes`. The post's date is the day it
   was announced; when that differs from the release date, the post's head and the release history show both.
4. The download links on `/download/` if the files' names changed (they point to `/release/download.php` on
   the current server; see [Deployment](../README.md#deployment)).
5. Search the content for the old version number (`grep -rn "3\.2\.1" content/`): old news posts keep theirs;
   change any other mention by hand.

## Building blocks

Besides normal Markdown, pages can use these shortcodes:

```markdown
{{< button href="/download/" >}}Download Lead-DBS{{< /button >}}

{{% row %}}
{{% col "2/3" %}}
Text on the left …
{{% /col %}}
{{% col "1/3" %}}
![What it shows](figure.png)
{{% /col %}}
{{% /row %}}

{{< youtube id="VIDEO_ID" title="…" >}}      {{< vimeo id="VIDEO_ID" title="…" >}}
{{< form "contact" >}}            {{< newsletter >}}

{{% copybox label="Copy the paragraph" %}}A text with a button that copies it.{{% /copybox %}}
{{< clip src="anim.mp4" poster="anim-poster.jpg" alt="What it shows" >}}

![Alt text](figure.png "A caption under the picture.")
```

- `chapters` lists a video's chapters, one `Title: hh:mm:ss` per line, the time on the left.
- **Citations** are never written as text: every paper to cite is an entry of `data/papers.yaml` and is shown with
  one component, the citation box (`layouts/_partials/cite-box.html`): the reference with its DOI linked once,
  Reference and BibTeX tabs and a Copy button that copies the format shown. It is used on the home page, by
  `{{< paper id "full" >}}` and by the Cite lists of the atlas catalogues.
- **Papers about Lead-DBS, its methods and tools** are written once, in `data/papers.yaml`: `{{< paper ewert2019 >}}`
  links one by its short name ("Ewert 2019", as in the tools table on Features), `{{< paper ewert2019 "full" >}}`
  prints its citation box (Cite, Lead-OR, Lead Tutor, method articles), and `{{% papers %}}` lists them all by group
  (Publications). A paper added there appears on Publications by itself, unless its group is `cited` (the
  papers the atlas, connectome and dependency pages ask you to cite, `listed: false`). An entry with only `doi` and `group`
  is filled in by `python3 tools/bibliography.py papers`, or by itself after a push.
- **Studies by others that used Lead-DBS** are not written by hand: `{{% studies %}}` prints the whole list,
  `{{% studies limit="5" %}}` the newest, `{{% studies "count" %}}` their number.
- The download page has its own template, `layouts/download.html` (front matter `layout: download`): what Lead-DBS
  needs and how to install it come from `data/release.yaml` and `data/install.yaml`, the servers and the standalone
  builds from the page's front matter.
- On Methods, wrap each section in `{{% chapter n="1" %}}` and `{{% /chapter %}}`. Put a Markdown
  `##` heading inside with a stable anchor such as `{#single-patients}`. Even chapters place the
  figure on the left on desktop. The chapter number controls the layout and stays out of the text.
- Inside `capabilities`, add a `capability` for each method. Give it a stable `id`, a title, an
  explanation and a picture with alt text. Link to the relevant manual chapter and papers.
  The shortcode lists the parameters. Use `fit="contain"` for a paper figure that must stay
  uncropped. Gallery credits come from `data/gallery.yaml`.
- Selecting a method opens its description and links. Selecting it again closes the description.
  A direct link such as `#stimulation` opens that method. Desktop shows a large figure alongside
  the list. Tablets show the image inline and phones let readers swipe through the figures.
  Without JavaScript, the descriptions, links and images remain visible.
- `tools` reads the page’s front matter. Give each tool a stable ID and link to its manual,
  source code, article or papers as applicable. Keep explanations in the corresponding methods.
- `copybox` holds a text to copy as a whole (the methods paragraph on `/about/citing_leaddbs/`; a paper to cite uses its citation box instead); the button
  copies it as plain text and is hidden where the browser cannot copy. All copy buttons use
  `assets/js/clipboard.js`: `data-copy` names an element ID; `data-copy-text` holds a literal command.
  Citation tabs update the target ID. Success and failure are announced through a status element;
  page templates and shortcodes do not install their own clipboard handlers.
- `video-grid` and `video-card` lay videos out as a grid of cards (Walkthrough videos): the video, a small tag, a
  heading and a sentence; `lead="true"` makes a card span the grid.
- `clip` is a short silent animation (see [Pictures in pages](editing.md#pictures-in-pages)).
- Place `{{< jumps >}}` below the introduction on Methods. Hugo builds the chapter links from the
  page’s `##` headings. Edit the headings to rename links and retain their IDs for old bookmarks.
- `button` labels may be long: they wrap on a phone.
- A retired address is kept as `aliases:` in the front matter of the page that replaces it; Hugo writes a
  redirect page there (`layouts/alias.html`, marked `noindex`). When the content now lives in one section of
  another page, keep the old page as a stub with `layout: redirect` and `redirect: "/path/#anchor"`
  (`layouts/redirect.html`; see `/about/deep-brain-stimulation-2/`).

**Videos** get a poster: save a still of the video next to the page as `video-<id>.jpg` (the YouTube or
Vimeo id), and the player shows it before it is started; nothing loads from the video site until then.

### Atlas catalogues

The subcortical atlases, the cortical parcellations and the normative connectomes are catalogues: the page's own `atlases.yaml`
(next to its `index.md`) holds one entry per atlas, and the page only places them:

```markdown
{{< atlas-index >}}            at the top: a filter box and one link per group
{{% atlas-group "thalamus" %}}  one group: its heading (in the table of contents), then its atlases
```

Every entry is drawn in the same order: a small thumbnail, name and paper, what it covers, "Preinstalled";
then, folded away under "About, get it, cite" so the page stays short, a few lines, "Get it", "Cite" and the
picture on a light mat. The entries are the index: the filter keeps those whose head matches every word
typed (`?atlas=word` in the address fills it in), and a link to an entry's `#id` opens it. The header of `atlases.yaml` lists the fields. To add an atlas,
add an entry with a new `id` to the right group and put its picture next to the page; to add a group, add it
under `groups` and a `{{% atlas-group %}}` line on the page. The site search finds every atlas by itself and
opens the page at its entry. Never change an existing `id`: it is the entry's address (`#id`). The build stops
when an id (of a group, an atlas or an older anchor under `also`) is used twice in one file, and when a group
has no `{{% atlas-group %}}` line on its page.

**An atlas page of its own** (DISTAL, FOCUS; Lead-OR is built the same way) is an ordinary page: one sentence, its
buttons in `<div class="btn-row">`, one picture, then the text; long background goes into folds.

Such an atlas is also an entry in the catalogue, with `page:` pointing to its page.

Column widths: `1/2`, `1/3`, `2/3`, `1/4`, `3/4`, `1/5`, `2/5`, `3/5`, `4/5`. Columns stack on a phone.
