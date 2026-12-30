# Design

The design system and how CI enforces it. Start with the [README](../README.md).

## One look

Every page, the home page, the manual and the gallery included, is built from the same few parts. A new page or section
uses them; it does not bring its own.

- **Black ground, white words.** The page has the black of the renders, so a render or a drawing needs no frame: its
  edges fade into the page. Two accents only: blue for links in text, coral for the current menu word and the next event.
  The drawings use the same two.
- **The light theme** is the reader's choice in the manual alone, where people read for long (the button in its header, kept in the browser);
  every other page is black. Printed pages are light everywhere.
- **The head of a page** (`layouts/_partials/page-head.html`): the title, one muted line under it whose first words stand in
  the ink (front matter `lead`, the first words in `**bold**`), and up to two actions. A word of the main menu opens with the
  largest title and may carry one picture beside its words (`drawing` or `art` in the front matter); every other page has a
  breadcrumb and a title a size smaller.
- **A section** starts with a wide space (`--sec`), its name and at most one quiet link at the right end (`.sec__head`; in a
  page's text the `##` heading). No line and no mark: the space parts the sections.
- **What a section holds** stands on the page or in **panels** (`.panel`): rounded (`--r-lg`), a step lighter than the page
  (`--surface`), without an outline or a shadow. Code and citations inside a panel use the page's black (`--well`).
- **Say it once**: a logo stands without the name it shows, a number set large without the same number beside it.
- **Logos of institutions take the colour of the words around them** (`layouts/_partials/institution-logo.html`), all with about the
  same area, whatever file there is. They are stencils. Filters with a blend mode, tried first, came out black on an iPhone.
- **People stand in a list**, each with name and place, never as a running paragraph of names: nobody finds themselves in one.
- **An opening is a name, one small gray line and two buttons**, the second a quiet gray pill (`.btn--secondary`), and on the home page the current release in one line (`headline` in
  `data/release.yaml`), as on linear.app; on a phone the home page's picture comes before them, as on vercel.com. The
  logo is not there: it has the name in it and waits in the header.
- **One sentence carries a section**, its first words white, the rest gray (`.sec__second`, the captions of the journey): the figures stand in it instead of a row of their own. Only where
  the gray part is a fact (figures, what something does); "News and events" and "Cite Lead-DBS" have none, and none is written to fill the pattern. From linear.app, superlogical.com/rex and grok.com.
- **On a phone** a render runs from edge to edge and fades into the page, with its words under it and no box around both (the covers on the home page, the
  newest post on News); published figures keep their frame. Things that belong together share one panel instead of a panel each (the ways to contribute), short entries stand
  two in a row (people) or as rows without boxes (funders), and a list shows what one chooses by: News its headlines and dates, not the summaries. Looked up at Linear, Rex and
  Grok in December 2026.
- **Lists of links are rows** in one panel (`.rows`, `layouts/_partials/link-row.html`): an optional small label, the name, an
  optional short line, an arrow. News, publications, the manual's chapters, "Related" and Community all use them.
- **Pictures that lead somewhere** stand in the frame of Methods (`method-scenes`, `layouts/_partials/atlas/frame.html`), on the home page as tiles (`.tiles`): the picture, its name, one line.
- **What opens in place** (folds, atlas entries) is a line in a panel with a plus at its right end.
- **A page shows what most readers came for and folds the rest.** Download is the button and three steps; the requirements, the other
  servers, what runs without MATLAB and the releases open on demand, and a link to one of them opens it (`main/page.js`).
- **Anatomy is drawn** (`assets/js/lib/draft.js`; home-and-media.md, "The journey"): a technical drawing with depth, thin lines, nuclei sketched by a loose hand, the brain a shell of glass, measures where they say
  something. The journey, the globe, the atlas pictures, at most one drawing beside a page's title. Neighbouring pictures are the same object and the same pen; similar is not enough. Methods, where a page shows
  what Lead-DBS computes, has its glass renders.
- **Dots are for what is counted**: a dot per study on About, the map of the workshops. Never for numbers, letters, icons or a pattern that only decorates.
- **A number that stands as a picture** is type: `--t-figure`, in the ink (a version on the home page when its post has no poster).
- **A year is written one way** (`.year` in `.years`, `components.css`): small beside a thin line, with a dot on it (coral: the current one), and
  what belongs to it as open rows, without a panel. It stays in view while they are read, so the dot travels down the line. News, Studies and the
  history on About. Before, large years stood beside panels: they shouted, and most of the panels held one entry.
- **Tiles of one grid** (the funders on About): side by side and close together, a picture or logo, a name, one line; the whole tile is the link.
- **Things with the same parts are rows with straight columns**, parted by hairlines: the credits on Contributors, the
  lists on Download. On a phone the parts of a row stand under one another.
- **The DBS targets have the hues of Lead-DBS** (DISTAL; `NUCLEI` in `lib/anatomy.js`): STN orange, GPi green, GPe blue, red nucleus red. Fibers run warm (orange to magenta) from what is stimulated or helps, blue where
  the outcome is worse.
- **Nothing moves by itself.** A drawing grows in once, then it turns a little with the scroll (less on a phone, where all of the turn is in view), and a mouse or a finger turns it.
  The globe replays the downloads once and rests. Rows of pictures wait to be moved. Why: what drifts or loops pulls the eye away
  from the text, costs a phone its battery and needs a button to stop it. The one exception is a silent clip in an article, which
  has that button.

## Tokens and files

**The tokens are the design system, and CI enforces them** (`.github/scripts/check-design.py`, run on every
pull request by `.github/workflows/checks.yml` and before every deploy):

- type, in rem (here in px at the usual text size; `@media` is in em, so a reader who sets larger letters in the browser gets
  them, with the layout of a narrower window): `--t-xs` 12, `--t-label` 13, `--t-small` 14, `--t-note` 15, `--t-body` 16, `--t-doc` 17/18 (documentation
  text), `--t-lead`, `--t-card`, `--t-sub`, `--t-statement` (the one-sentence lead under a page head), `--t-h3`,
  `--t-h2`, `--t-h1`, `--t-display`, `--t-figure` (a number as a picture); every `font-size` is one of them;
- font families: a named `--font-*` token or `inherit`, including `font:` shorthands; literal family names belong in font-face declarations and token definitions;
- radius: `--r-xs` 4, `--r-sm` 8, `--r-md` 12, `--r-lg` 20, `--r-pill`; every `border-radius` is one of them (or 0, 50%);
- weights 400, 500 and 600, or a named weight token;
- tokens are defined in `assets/css/base.css`, the palette (dark, and light for readers who choose it) in `assets/css/site.css`;
- literal colours, `!important`, px spacing, literal line-heights and letter-spacings have budgets that may
  only go down.

A value that has to break a rule says why on its line: `/* design-exempt: <reason> */`.
`.github/scripts/check-copy.py` reads the built pages' text and fails on template leftovers, text that
describes the interface, and spelling outside the house style. Use fiber, color, modeling, center and email.

The styles are the site's own, one file per component in `assets/css/`, each with its tablet and phone
rules next to it (there are no separate phone sheets). `layouts/_partials/head.html` serves them as a few
minified, fingerprinted, render-blocking sheets (with SRI): the **shell** on every page, then the sheets of
the page's **family** (`layouts/_partials/page-family.html` decides which):

- the shell, one sheet, in this order:
  - `base.css`: the tokens (spacing `--s-1`…`--s-9`, the space between sections `--sec`, type sizes `--t-*`, radii `--r-*`, the
    page margin `--gut`, the header height `--nav`), element defaults, buttons (`.btn--primary`, `.btn--secondary`), links with
    an arrow (`.link`, the `svg.m-arrow` in the templates), shadows (`--shadow-3` for what floats over the page: the menu band
    and dialogs; nothing else casts one), form fields, the focus ring, hover and press feedback, the scroll
    lock under a modal dialog (`html:has(dialog:modal)`), and the reduced-motion rules;
  - `site.css`: the fonts and the palettes (change colours and fonts here only; run as a Hugo template), the
    labels and figures every page shares, the preview banner (on a phone the note is in the footer);
  - `header.css`: the header, its menu band and sheet, and the menu without script;
  - `page.css`: the head of a page, the documentation text (also the manual's), its tables,
    folds and pictures, the sidebar and the table of contents;
  - `components.css`: what several families share: sections, panels, rows, tiles, the drawings, the citation box,
    buttons in text, videos and the video popup, form notes, the notice, "Related", a clip's pause button;
  - `search.css` (the dialog, /search/, the 404 page's doors) and `footer.css`;
- the families, loaded after the shell:
  - `home.css`: the home page alone, its sections in the order of the page;
  - `manual.css`: the manual (three-column reading layout, chapter tree, callouts, previous/next);
  - `gallery.css`: the gallery alone;
  - `content.css`: every other page: the content building blocks (catalogues, papers,
    quotes, video cards…) and the pages built from them (news, contributors, community, methods); after it
    `events.css` on the events pages and `download.css` on Download and Contribute.

A rule for a component goes in its file, never in another family's; a rule a second family starts to need
moves down to `components.css` (or the shell file it belongs to). Sheets load in the order above, so a
family's rules come after the shell's at equal specificity.

The site's own script is one file per concern in `assets/js/main/`, with the helpers they share in
`assets/js/lib/` (`draft.js`, the pen of the drawings; `anatomy.js`, what they are made of; `space.js`, vectors; `hand.js`, turning one; `follow.js`, following the scroll; `pace.js`, the speed of a flick; `unfold.js`, what opens in
place; `enlarge.js`, a picture shown large; `dialog.js`, `backdrop.js`; `copy.js`; `fragment.js`, a fragment as an id;
`play-state.js`, the round pause and play button). Hugo (`js.Build`, no npm) bundles them from the entries in `assets/js/bundles/`, which mirror the
style families; `layouts/baseof.html` loads `main.js` on every page and the family's bundle where there is one,
minified, fingerprinted and deferred:

- `main.js`: `input.js` (keyboard or pointer), `header.js` (the menu sheet, the panels), `theme.js` (dark and light),
  `page.js` (the table of contents, links into folds, paper rows, citation tabs, the old forum's addresses),
  `search.js` and `clipboard.js` (copy buttons and page-link copying);
- `forum.js`: `main/forum.js` (the forum's pages, with `forum.css`; the pages come from `server/forum/index.php`)
- `forum-app.js` bundles `main/forum-app.js` and `main/forum-install.js` alongside `forum-app.css` in the same forum shell.
  Only the app routes add the self-hosted htmx script and app manifest. See [the forum guide](../server/forum/README.md#forum-app).
- `numbers.js`: `main/numbers.js` (the pictures of `/about/numbers/`, with `numbers.css`)
- `home.js`: `globe.js` (it fetches its data once its section is near)
  and `events.js`; the journey has a script of its own (`story.js` with `lib/journey.js`, `lib/journey-wide.js`, `lib/journey-stays.js`, `lib/anatomy.js` and `lib/draft.js`);
- `content.js`: `videos.js`, `forms.js`, `clips.js` (silent clips), `news.js` and `line-drawing.js`;
- `events.js` (events by the visitor's clock, the countdown), `gallery.js`,
  `manual.js` (the chapter drawer, long code examples and the command tabs).

Each concern does nothing on a page without its markup and is a module, so its names stay its own. An atlas
catalogue also loads `atlas-filter.js`.

- **Sections take the height of their content.** The first screen of the home page and the head of a page with a picture fill
  the window, less a little so the next section shows.
- **"Related" ends a page only where there is a real next step** (front matter `next`). A long doc page has only "On this page" in its
  right rail, sticky, a fixed gap from the text.
- **The footer is the map of the site** (`layouts/_partials/footer.html`), as on linear.app: in a wide window a column for each group of
  the menu, drawn from it; on tablets and in the manual a short row of links. Then the legal line (the institute, the research-use
  statement, Imprint, Privacy). A phone has two columns of three links, the legal pages among them, and two small lines; no logo, which the header shows, and Search in the menu.
- **The home page is one argument**: what Lead-DBS does (the story), what comes with it (atlases), who uses it (the globe, its figures, a
  quote), what they made with it (the covers), how to cite it, what is new, and the way in. A section that fits none of these belongs on
  another page. One thing stands in one place; other pages link to it instead of repeating it.
  **The manual has a header of its own** at the window's edges: "Manual" beside the logo, and in place of the website's menu its search, "Ask a question" and the theme button; the logo leads back to the website, and the phone menu stays the same.
- **The home page opens without its header**, on a phone too (`html.lands`, `header.css`): the bar comes in with the
  first scroll or with the keyboard.
- **The manual fills a wide window**: the chapters in a rail at its left edge, the text in the middle of the rest, its outline close beside it. Its page of
  common questions (front matter `questions: true`) shows a question per line that opens its answer.
- **The desktop menu panel follows NetStim's sheet**: a full-width band under the header bar with a dimmed
  scrim (`--scrim`) over the page below, and plain large titles
  (`--t-sub`) with no description lines (`params.card` stays in `hugo.toml` for the rows and tiles of the hubs).
  Entries sit in one column aligned under the desktop menu; a group with more than six entries (Methods)
  uses two title-only columns. The band fades in (~200 ms) while the list settles down, crossfades the list
  without re-animating the band when switching between words, and fades out on close.
- **Loud twice a page**: the title, and on the home page the last words. The name of a section is 34 px (`--t-section`), as on linear.app (32); at 48 px every section
  called for attention and the page felt like a lot. Space parts the sections (168 px in a wide window), not size.
- **Headings are labels**: a section says what it holds in the words a researcher looks for ("Atlases and data"), not in a slogan. Two parts, white and
  gray, only on the home page's covers and last words, where the second part is a fact or the page ends. The title of the home page is
  `--t-title`: the drawing is the large thing there; in a wide window, where it stands beside a drawing as high as the window, `--t-display`.
- **Say it once.** No boxed grid of facts above text that says the same, no line under a title that repeats it, no
  second page for something the manual explains. A page about one tool or atlas (FOCUS, DISTAL, Lead-OR) is a page to
  read: a sentence, its buttons (front matter `lead`, `actions`), beside them one drawing or picture, a paragraph. One that has a website of its own (FOCUS) has one button, which leads there, and a few answers: what it is, where it is published, how it comes
  with Lead-DBS as one column beside its picture (front matter `art`, `beside: true`). No second door to the same place.
- **Catalogs** are lists of one-line rows; the whole row opens. Mark only the exceptions ("Not included").
- **Methods** follows linear.app (`method-scenes`): every section is built alike, a heading (`--t-section`) over one hairline
  frame of equal cells, each cell one link: the name white, its sentence gray, in one size, an arrow. The words in the cells stand in line with the heading, the frame
  a little further out. Over the four steps of a patient one picture builds up with them (`steps.js`: once by itself, in under five seconds; then as far as the
  step under the pointer). Each tool has a small object of the same glass, four in a row, two on a phone; as cells of words alone they looked empty. The pictures are real results and **one rendered set** (home-and-media.md). In December 2026 five layouts with pictures from
  different sources were sent back, frames as well as one large picture: what made them restless was the pictures, not the frame.
- **Is this slop?** In December 2026 every sentence of the site was read with that question (by GPT-6.3 Astra, then decided one by one) and about seventy went. What had crept in: second lines
  written because every heading had one, a line under the title that tells which sections follow, "widely used", "comes with Lead-DBS, so there is nothing else to install". A sentence stays if a
  researcher would miss it: a number, an input, a limit, what to do. Otherwise the heading stands alone.
- **Shared styling.** Lead-DBS and NetStim share Inter, slate text, blue links, coral accents,
  a 1280 px content width and pill buttons. Keep the 500 title and display weights in `site.css`.
- **News**: the three newest posts are cards: a landscape picture fills its frame, a portrait one (a flyer)
  stands whole on a panel; a post without a picture shows a render. The rest are rows by year, the year staying in view.
- **The header switches to its menu sheet below 1024 px**, so the words and the button never
  collide. On a desktop the words sit right-aligned beside the short Download button (the manual has its own, see above). Each expandable phone menu starts with a link to the group overview.
  GitHub is linked from the menu sheet and footer. A word's panel opens after a short hover delay
  (switching between open panels is immediate), or at once from keyboard focus via its chevron toggle or
  Down arrow, and closes with Escape. Panels move with CSS transitions, not keyframes, so one caught
  halfway turns around from where it is (the pointer coming back during the fade reopens it at once);
  opened or closed from the keyboard they don't move at all.
- Palette (tokens at the top of `site.css`): black `#000`, panels `#15181a`, words `#f7f9fa` and muted `#a3abaf`, blue `#8fb8ff`,
  coral `#ec7a70`. Light: white, panels `#f5f6f7`, ink `#2f3437`, muted `#62696e`, blue `#2b5c8a`, coral `#e0645a`.
  Keep each render free of added glow, grain and gradients.
- Main website font: Inter, one variable file per script (`@fontsource-variable/inter` 5.2.5, licence in
  `static/fonts/OFL-inter.txt`) with the weight and optical-size axes, self-hosted in `static/fonts/`, with a
  fallback `@font-face` sized to its metrics so nothing moves when it arrives: two, since Inter narrows at
  large sizes (one for text, one for `--font-display`), each with a face for 400, 500 and 600. Widths that must survive the swap are in `em`, not
  `ch` (a `ch` is the width of the fallback's "0" until Inter arrives). The main website uses one face:
  400 for text, 500 for navigation and titles, 600 for emphasis.
- At 1440 px, the scale in `base.css` uses 80 px for the titles of the home page and the menu's pages, 56 for every other
  title, 48 for the sections of a menu page and 32 for those of an article, 23 for subsections, 20 for cards and introductions, 18 for
  documentation, 16 for general text and 14 for small print. Labels such as “Release” and
  table headings are 13 px, medium weight, muted
  and in sentence case, one rule in `site.css` (`--font-label`, `--label-*`). Every date and time is a
  `<time>` element and every version or count a `.num` span, with figures of equal width; where the value
  is a line or cell of its own it is also medium weight.
- Text pages: 18 px on a desktop (17 on a phone), lines of about 70 characters.
- The journey on the home page is one drawing behind the words on a desktop; on a phone each of its pictures has its place in the page.
  The quotes on the home page are cards to swipe on a phone or a tablet, large, the next one looking in at the side, with name and logo and nothing that moves by itself, as on linear.app.
  In a wide window they stand in one panel beside the globe and take turns every seven seconds (`main/quotes.js`): a mouse or the focus on the panel holds them, its round button stops them, with reduced motion they stand. The panel leads to all quotes. In large type over the whole width with a row of logos they made the section too much: one view, one row.
  Keyboard actions take effect immediately. A dialog closes on a click outside only when
  the press also started outside.
- Nothing loads from other servers (no web fonts, analytics or scripts from elsewhere); YouTube and Vimeo
  players load only when a visitor starts a video.
- The research-use statement is a short line, not a feature: the
  footer's legal line, and one small-print sentence on /about/ and the download page.
- Icons are inline SVGs in the templates (the header's in `layouts/_partials/header.html`); they take the
  colour of the text around them.
- After a change to a layout, check the home page at 1366×768, 1440×900 and 390×844, and that no page scrolls
  sideways on a phone.

The integrated manual uses the site's header, footer, Inter, system monospace and palette, with its own compact type scale and open chapter navigation: vercel.com/docs's layout, not its typeface. Details in [manual.md](manual.md#visual-system).

## Manual regression checks

The manual uses the same design-token lint and unused-selector checks as the main site.
No extra lint exemptions were added for it. Manual Markdown and templates also reject
inline style attributes and style blocks, keeping presentation in the checked stylesheet. `check-browser.mjs` also checks the rendered
cascade on every manual page: opening prose must keep the article's body size, and
nested code must keep its containing block's size. The mobile search control must retain
an accessible name when its visible text is hidden.

The browser suite exercises long-code expansion and complete clipboard contents, drawer
focus containment and Escape/focus return, the introduction's next-page link, and search
excerpts. These tests run automatically in the existing pull-request and pre-deployment
workflows. They complement the full-site desktop/mobile light/dark layout and asset checks.
Visual resemblance and editorial quality still require rendered review; passing lint is
not a substitute for that judgment.

Share cards use Inter 4.001 (`git-66647c0bb`, recorded in each TTF name table), instanced at
weights 500 and 600 and `opsz=32` from the served Latin subset,
`static/fonts/inter-latin-var.woff2` (`@fontsource-variable/inter` 5.2.5). The original notice from
https://github.com/rsms/inter/blob/66647c0bb/LICENSE.txt accompanies both `assets/fonts/` and
`static/fonts/`. Reproduce outside Hugo with FontTools and Brotli:

```sh
fonttools ttLib.woff2 decompress static/fonts/inter-latin-var.woff2 -o /tmp/Inter.ttf
fonttools varLib.instancer /tmp/Inter.ttf wght=500 opsz=32 --output=assets/fonts/inter-share-500.ttf
fonttools varLib.instancer /tmp/Inter.ttf wght=600 opsz=32 --output=assets/fonts/inter-share-600.ttf
```

The resulting glyph outlines and horizontal metrics match the checked-in instances. No font build
runs in Hugo.

The manual opens with the title and the task, without a render: it is the
documentation entry, and an image there only delays the choice.
The second action of a pair is a quiet gray pill, an action on its own in a text or under a section a plain link. A row without a
`text` value uses the title-only layout and never reserves a description track.
Supported browsers are current Chromium, Firefox and Safari with `:has()`, `:modal` and native
`dialog`. Manual chapter navigation remains a native disclosure if its external script fails.

## Motion and touch

The rules come from Emil Kowalski's design-engineering skills (https://github.com/emilkowalski/skills).

- **Every press answers.** The tap flash is off, so `base.css` gives a pressed button `scale: .97` and a pressed link,
  row or summary `opacity: .6`. A button laid out as a row takes the class `press-row` and dims.
- **Hover changes colour, never position**, and only under `(hover: hover) and (pointer: fine)`. Every link in words has one
  underline (`--underline`), faint at rest and in the words' colour under the pointer; the title of a tile or a news card is
  underlined; a panel that is a link gets a shade lighter.
- **Curves are tokens**: `--ease` for a colour or opacity in place, `--ease-out` for what enters or leaves,
  `--ease-drawer` for a sheet from an edge. Interface motion stays under 300 ms.
- **What opens in place grows** (`lib/unfold.js`): a fold and a group of the phone menu take up to 260 ms, less for a short way,
  and what stands under them moves along. The manual's chapter tree opens at once: it is used all the time.
- **Dialogs** arrive in 220 ms and leave in 150 (the manual's drawer 300 and 200) with transitions and
  `@starting-style`, one rule for all in `base.css`. The phone menu's ground is there at once and only its list fades in, or
  the page and the menu would be read through each other. What a key opens or closes doesn't move (`html.by-key`,
  `main/input.js`), and the search never does. Focus goes to the dialog and back to what opened it.
- **Never make anyone wait.** Everything turns around when it is clicked again halfway, and the last click counts. That is why
  dark and light change at once: a fade with a view transition swallows the clicks made meanwhile.
- **Pictures show large at once** (`lib/enlarge.js`): first the small one the page has, then the large one. No white or empty
  frame while it loads, and no frame around a picture in the catalogues.
- **Pictures in a sideways scroller carry their own corner radius.** Do not wrap them in clipped boxes or put a
  filter on them: iOS Safari can leave part of such a picture blank. The row runs to both screen edges.
- **A drag follows the hand one to one** (`lib/hand.js`, the lightbox): it goes on at the speed it is let go
  with, not at all when it is held still first, and a press that stops it opens nothing. A finger that moves up scrolls the page.
- **What follows the scroll has weight and a top speed** (`lib/follow.js`). A wheel moves the page in steps, and a flick of the thumb
  passes three scenes in a second; a drawing that copies that looks choppy.
- **On a phone nothing large is carried by script.** An iPhone in Low Power Mode gives scripts 30 pictures a second, while the page
  itself scrolls at 60: a drawing that a script holds or moves stutters beside the words, however it is smoothed. What stands still is held by the browser (CSS sticky); script only
  changes what is in the picture (`lib/journey-stays.js`). Test motion at 30 pictures a second, not only at 60.
- **Per frame, only the graphics card works.** Drawings run in WebGL and rest when nothing moves. The globe on a 2D canvas
  took 51 ms of script a frame with the processor slowed down four times (17 frames a second), in WebGL it takes 1 (60).
- **Reduced motion** drops movement and scale and keeps colour and opacity.
- **Nothing makes room late.** A control that needs script has the class `needs-js`: its room is there from the first
  paint, and it is gone without script or when a script fails to arrive (`html.script-lost`, `head.html`). A button
  whose label changes keeps its width.
- **No `overflow-x: clip` on the header.** Safari 26 then also cuts off what hangs below it, and the desktop menu was gone
  (`contain: layout` keeps the page from scrolling sideways, as on the NetStim site).
  Checks run in the current engines (`playwright` in `package.json`); raise its version every few months.

## Phones

Below 640px, actions use their intrinsic width and wrap as a pair. Controls keep at least 44px of touch height (with a
coarse pointer also the citation tabs, copy buttons and the dialogs' close and arrow buttons). There is no grey tap
flash; links that are rows or tiles dim while pressed, and long-pressing a control doesn't select its label. Big titles
hyphenate instead of breaking a word anywhere. Page heads show one parent above the title. The menu locks the root
scroller as well as the body and contains overscroll in a dynamic-viewport-height sheet. Landscape touch layouts
reserve the sensor housing's safe-area inset in their gutters. In the manual a sticky row under the header opens the
chapters and the page's contents. Rows put the short line under the name; the three catalogs become rows with a small
picture; renders stand under the words, the width of the screen. No page scrolls sideways.
