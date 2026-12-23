# Design

The design system and how CI enforces it. Start with the [README](../README.md).

**The tokens are the design system, and CI enforces them** (`.github/scripts/check-design.py`, run on every
pull request by `.github/workflows/checks.yml` and before every deploy):

- type: `--t-xs` 12, `--t-label` 13, `--t-small` 14, `--t-note` 15, `--t-body` 16, `--t-doc` 17/18 (documentation
  text), `--t-lead`, `--t-card`, `--t-sub`, `--t-statement` (the one-sentence lead under a page head), `--t-h3`,
  `--t-h2`, `--t-h1`, `--t-display`; every `font-size` is one of them;
- font families: a named `--font-*` token or `inherit`, including `font:` shorthands; literal family names belong in font-face declarations and token definitions;
- radius: `--r-xs` 4, `--r-sm` 8, `--r-md` 12, `--r-lg` 20, `--r-pill`; every `border-radius` is one of them (or 0, 50%);
- weights 400, 500 and 600, or a named weight token;
- tokens are defined in `assets/css/base.css`, the palette (and `--render`/`--on-render`, the renders' black
  and the white on it) in `assets/css/site.css`;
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
  - `base.css`: the tokens (spacing `--s-1`…`--s-9`, type sizes `--t-*`, radii `--r-*`, the page margin
    `--gut`, the header height `--nav`), element defaults, the 12-column grid (`.grid`, `.span-*`, `.start-*`,
    from 1024 px), buttons (`.btn--primary`, `.btn--secondary`), links with an arrow (`.link`, the
    `svg.m-arrow` in the templates), the elevation scale (`--shadow-1` a small thing lifted off its ground,
    `--shadow-2` a printed sheet such as a flyer, `--shadow-3` what floats over the page: the menu band and
    dialogs; nothing else casts a shadow), form fields, the focus ring, hover and press feedback, the scroll
    lock under a modal dialog (`html:has(dialog:modal)`), and the reduced-motion rules;
  - `site.css`: the fonts and the palette (change colours and fonts here only; run as a Hugo template), the
    labels and figures every page shares, the preview banner;
  - `header.css`: the header, its menu band and sheet, and the menu without script;
  - `page.css`: an inner page's head and breadcrumb, the documentation text (also the manual's), its tables
    and pictures, the sidebar and the table of contents;
  - `components.css`: what several families share: captions, the citation box, buttons in text, videos and
    the video popup, form notes, the notice, "Related", a clip's pause button;
  - `search.css` (the dialog, /search/, the 404 page's doors) and `footer.css`;
- the families, loaded after the shell:
  - `home.css`: the home page alone, its sections in the order of the page;
  - `manual.css`: the manual (three-column reading layout, chapter tree, callouts, previous/next);
  - `gallery.css`: the gallery alone;
  - `content.css`: every other page: the content building blocks (catalogues, cells, hub sections, papers,
    quotes, video cards…) and the pages built from them (news, contributors, community); after it
    `events.css` on the events pages, `download.css` on Download and Contribute, and
    `features.css` on a page with the showcase shortcodes (`jumps`, `chapter`, `capabilities`, `tools`).

A rule for a component goes in its file, never in another family's; a rule a second family starts to need
moves down to `components.css` (or the shell file it belongs to). Sheets load in the order above, so a
family's rules come after the shell's at equal specificity.

The site's own script is one file per concern in `assets/js/main/`, with the helpers they share in
`assets/js/lib/` (`fragment.js`, a fragment as an id; `play-state.js`, the pause/play button of what moves by
itself). Hugo (`js.Build`, no npm) bundles them from the entries in `assets/js/bundles/`, which mirror the
style families; `layouts/baseof.html` loads `main.js` on every page and the family's bundle where there is one,
minified, fingerprinted and deferred:

- `main.js`: `input.js` (keyboard or pointer), `header.js` (the menu sheet, the panels, the header over black), `theme.js` (light and dark),
  `page.js` (the table of contents, links into folds, paper rows, citation tabs, the old forum's addresses),
  `search.js` and `clipboard.js` (copy buttons and page-link copying);
- `home.js`: `home.js` (the hero's entrance and clip, the figure grid, the quotes, the globe's loader),
  `events.js` and `insertion.js` (the electrode insertion); once its section is near, home.js adds the
  globe (`globe.js` after its libraries, built in `layouts/home.html`);
- `content.js`: `videos.js`, `forms.js` and `clips.js` (silent clips);
- `events.js` (events by the visitor's clock, the countdown), `features.js` (the capabilities), `gallery.js`,
  `manual.js` (the chapter drawer, long code examples and the command tabs).

Each concern does nothing on a page without its markup and is a module, so its names stay its own. An atlas
catalogue also loads `atlas-filter.js`.

- **Sections take the height of their content.** The hero is the window's height less about 90 px (so the
  row of figures under it shows on the first screen; at least 540, at most 860 px) and grows with its
  content; the other sections share one vertical rhythm (`--rhythm`).
- **The header over black**: while one of the home page's black bands or the Download page's black head
  lies under it, the header is black (clear over the hero on a desktop) with white words; past it, the
  light bar returns (`main/header.js` sets `.is-dark` on `.nav` for any element marked `data-nav-dark`).
- **Page openings.** Start with a title and a short introduction. Only nested pages need a
  breadcrumb. On a phone, show the nearest parent above the title. About pairs its introduction
  with a fiber render on wide screens. Methods and Atlases open directly onto
  the content. Use `headRender: false` to omit the default group image on a hub or showcase
  (`layouts/_partials/page-head-render.html`). Download keeps its dark header. Event pages put
  the flyer beside the facts and actions on desktop and below them on a phone.
- **"Related" ends a page only where there is a real next step** (front matter `next`). A long doc page has only "On this page" in its
  right rail, sticky, a fixed gap from the text.
- **One short footer** (`layouts/_partials/footer.html`): the logo, Contact, the source code, News and its
  RSS feed, then the legal line (the institute, the research-use statement, Imprint, Privacy). It does not
  repeat the header's menu. The manual has its own one-line footer in the same 13 px muted type.
- **The desktop menu panel follows NetStim's sheet**: a full-width band under the header bar with a dimmed
  scrim (`--scrim`) over the page below in light, dark and `.is-dark` states, and plain large titles
  (`--t-sub`) with no description lines (`params.card` stays in `hugo.toml` for hub and community cards).
  Entries sit in one column aligned under the desktop menu; a group with more than six entries (Methods)
  uses two title-only columns. The band fades in (~200 ms) while the list settles down, crossfades the list
  without re-animating the band when switching between words, and fades out on close.
- **Say it once.** No boxed grid of facts above text that says the same, no line under a title that repeats it, no
  second page for something the manual explains. A page about one tool or atlas (FOCUS, DISTAL, Lead-OR) is a page to
  read: a sentence, its buttons, one picture, a paragraph.
- **Catalogs** are lists of one-line rows; the whole row opens. Mark only the exceptions ("Not included").
- **Page links.** Use illustrated cards for the three starting points on Docs. Their pictures
  become thumbnails on phones. Chapter links, support options and external community resources
  use rows separated by thin rules. About and related pages use compact cards. Methods pairs
  expandable descriptions with the selected figure and links to the manual and original papers.
  Every picture there fills the same 4:3 frame: one scene that reads at phone width, never a sheet
  of panels shrunk to fit. Full journal figures belong in the gallery and on the page in depth.
- **Shared styling.** Lead-DBS and NetStim share Inter, slate text, blue links, coral accents,
  a 1280 px content width and pill buttons. Keep the 500 title and display weights in `site.css`.
- **News** opens like every inner page (the shared `.page-head`), with one line under the title (front matter
  `lead`). Its three newest posts are cards: a landscape picture fills its frame, a portrait one (a flyer)
  stands whole on the surface colour; a post without a picture shows a render.
- **The header switches to its menu sheet below 1024 px**, so the words, search and the button never
  collide. On a desktop the words sit right-aligned beside search, the theme toggle and the short
  Download button. Each expandable phone menu starts with a link to the group overview.
  GitHub is linked from the menu sheet and footer. A word's panel opens after a short hover delay
  (switching between open panels is immediate), or at once from keyboard focus via its chevron toggle or
  Down arrow, and closes with Escape. Panels move with CSS transitions, not keyframes, so one caught
  halfway turns around from where it is (the pointer coming back during the fade reopens it at once);
  opened or closed from the keyboard they don't move at all.
- **The hero's entrance**: the title's words rise out of their lines in under 400 ms while the clip settles;
  the lead and the buttons stand from the first paint, so the main action never looks unavailable. The page
  head hides the title until `main/home.js` starts it, and fades it in anyway after 700 ms; under reduced
  motion nothing moves.

- Palette ("Blend", tokens at the top of `site.css`): white ground `#ffffff`, a grey surface `#f5f6f7`,
  ink `#2f3437`, muted `#62696e`; one action colour, deep blue `#2b5c8a` (buttons, links,
  focus); coral `#e0645a` as the one signal; periwinkle `#c6cdf7` and blush `#f4c6cf` as pale tints. The
  colours come from Wes Anderson films (The Darjeeling Limited, The Grand Budapest Hotel), the family of
  the logo's wedges. The renders sit on black, including the full header on Download.
  Keep each render free of added glow, grain and gradients.
- Main website font: Inter, one variable file per script (`@fontsource-variable/inter` 5.2.5, licence in
  `static/fonts/OFL-inter.txt`) with the weight and optical-size axes, self-hosted in `static/fonts/`, with a
  fallback `@font-face` sized to its metrics so nothing moves when it arrives: two, since Inter narrows at
  large sizes (one for text, one for `--font-display`), each with a face for 400, 500 and 600. Widths that must survive the swap are in `em`, not
  `ch` (a `ch` is the width of the fallback's "0" until Inter arrives). The main website uses one face:
  400 for text, 500 for navigation and titles, 600 for emphasis.
- At 1440 px, the scale in `base.css` uses 72 px for the hero and overview titles, 48 for article
  titles, 32 for Methods chapters, 23 for subsections, 20 for cards and introductions, 18 for
  documentation, 16 for general text and 14 for small print. Labels such as “Release” and
  table headings are 13 px, medium weight, muted
  and in sentence case, one rule in `site.css` (`--font-label`, `--label-*`). Every date and time is a
  `<time>` element and every version or count a `.num` span, with figures of equal width; where the value
  is a line or cell of its own it is also medium weight.
- Text pages: 18 px on a desktop (17 on a phone), lines of about 70 characters.
- The first phone sketch connects the introduction to localization. The four sketches
  animate with the scroll and move with their chapters. Wider screens
  share a single scroll-driven drawing. The globe and desktop figure strip
  have pause controls and respect reduced motion. On touch screens the figures use native
  horizontal scrolling, with no automatic movement. Readers swipe quotes or select a position in the pager.
  Keyboard actions take effect immediately. A dialog closes on a click outside only when
  the press also started outside.
- Nothing loads from other servers (no web fonts, analytics or scripts from elsewhere); YouTube and Vimeo
  players load only when a visitor starts a video.
- The research-use statement is a short line, not a feature: the hero's "Intended use", the
  footer's legal line, and one small-print sentence on /about/ and the download page.
- Icons are inline SVGs in the templates (the header's in `layouts/_partials/header.html`); they take the
  colour of the text around them.
- After a change to a layout, check the home page at 1366×768, 1440×900 and 390×844, and that no page scrolls
  sideways on a phone.

The integrated manual uses the site's Inter, system monospace and palette, with its own compact type scale, open chapter navigation and a single-row header: vercel.com/docs's layout, not its typeface. Details in [manual.md](manual.md#visual-system).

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
Secondary actions stay plain links in both themes and at every breakpoint. A row without a
`text` value uses the title-only layout and never reserves a description track.
Supported browsers are current Chromium, Firefox and Safari with `:has()`, `:modal` and native
`dialog`. Manual chapter navigation remains a native disclosure if its external script fails.

## Motion and touch

The rules come from Emil Kowalski's design-engineering skills (https://github.com/emilkowalski/skills).

- **Every press answers.** The tap flash is off, so `base.css` gives a pressed button `scale: .97` and a pressed link,
  row or summary `opacity: .6`. A button laid out as a row takes the class `press-row` and dims.
- **Hover changes colour, never position**, and only under `(hover: hover) and (pointer: fine)`.
- **Curves are tokens**: `--ease` for a colour or opacity in place, `--ease-out` for what enters or leaves,
  `--ease-drawer` for a sheet from an edge. Interface motion stays under 300 ms.
- **Dialogs** arrive in 220 ms and leave in 150 (the manual's drawer 300 and 200) with transitions and
  `@starting-style`, one rule for all in `base.css`. What a key opens or closes doesn't move (`html.by-key`,
  `main/input.js`), and the search never does. Focus goes to the dialog and back to what opened it.
- **Pictures in a sideways scroller carry their own corner radius.** Do not wrap them in clipped boxes or put a
  filter on them: iOS Safari can leave part of such a picture blank. The row runs to both screen edges.
- **A drag follows the finger one to one** and lets go at its speed: the lightbox, the desktop figure strip, the
  globe. The drifting strip is a transform, not `scrollLeft`, so it moves in steps finer than a pixel.
- **Reduced motion** drops movement and scale and keeps colour and opacity.
- **Nothing makes room late.** A control that needs script has the class `needs-js`: its room is there from the first
  paint, and it is gone without script or when a script fails to arrive (`html.script-lost`, `head.html`). A button
  whose label changes keeps its width.

## Phone hierarchy and touch

Below 640px, actions use their intrinsic width and wrap as a pair; only explicitly block-sized
controls and the menu's download action fill the width. Opening hub renders use 16:9 so the
page's introduction is visible sooner. Page heads use 16px top spacing, and introductions
avoid stacking desktop-sized margins. The download page has one button; the other servers and the standalone builds are in folds.
Small CTA and playback controls retain at least 44px touch height (with a coarse pointer, also the
citation tabs, copy buttons, paper/code pills and the dialogs' close and arrow buttons). There is no grey
tap flash; links that are cards dim while pressed, and long-pressing a control doesn't select its label.
Big titles hyphenate on a phone instead of breaking a word anywhere. The menu locks the root
scroller as well as the body and contains overscroll in a dynamic-viewport-height sheet.
Landscape touch layouts reserve the sensor housing's safe-area inset in their gutters.

## Phone component contract (round 2)

This supersedes the earlier chevron-on-hover and rounded opening-render descriptions.
At widths below 640px the inventory is deliberately small:

| Part | Before | Shared specification |
| --- | --- | --- |
| Header | Separate manual and site chrome | Same `header.html`: 56px bar, 44px icon targets, 18px menu icon; theme in the menu; manual Chapters adds a 44px sticky row |
| Action | Four independently sized pills | `.btn.btn--primary`, 48px high, 24px inline padding, 15px/500; inverse on black; inline compact `.btn--sm` 44px, 12px padding, 13px/500 |
| Internal action | Chevron, arrow, animated stem | Full arrow at rest and focus, 14px square; disclosures keep directional chevrons; external actions use ↗ and never a second arrow |
| Opening | Different breadcrumb lengths and gaps | One linked parent, 44px target; 44px/500 H1; 32px content gap, 24px between introduction and actions; Home retains its own display composition |
| Lead | Four unrelated treatments | Hub/showcase statements 26px/500, 1.2 leading, ink with optional muted continuation; task/editorial introductions use body text; linked video introduction is body text |
| Navigation/content | Rounded cards and rows | Hairline rows for steps, events, manual section/previous/next links and related pages; quiet text actions for copy/edit |
| Code/citation | Unrelated panels | 12px radius, neutral hairline; panels retained because they contain copyable documents rather than navigation |
| Render | Inset rounded black rectangles | Opening renders edge-to-edge, 16:9, no radius; atlas catalogue omits its duplicated decorative opening render; catalogue thumbnails remain illustrations attached to entries |
| Contents | Short pages get large disclosure | At least four sections and 600 words; 44px disclosure that closes on selection, Chapters/contents bar in manual |
| Filters | Wrapped chips | Single horizontal scroll strip, 44px targets, snap and trailing fade; no outlined pills |
| Notice | Grey box and coloured stripe | Thin border on all sides, bold first line, muted 15 px text; research-use wording unchanged |
| Tables/code | Wide technical content | Existing local scroll and code wrapping controls retained; no page-level horizontal scrolling |

Shared changes intentionally affect desktop too: full arrows, 48px default primary,
manual site navigation, quiet manual actions, row section links, simplified notices,
News breadcrumb, stricter contents eligibility and removal of the duplicated catalogue render.
Hover effects are inside hover-capable media queries. Menu opening focuses the container,
not the first navigation link; keyboard Tab still enters the trapped link sequence.
Theme metadata follows the dark opening/header and returns to the page theme when its menu opens.

Visual inventory and comparison evidence: `/tmp/ldbs-audit/phone/round2/` contains
before/after page captures and labelled contact sheets. The test suite guards shared
header/action markup, full-arrow token, narrow layouts, menu containment and manual navigation.

Showcase and hub statement openings now live with their title in `page-head.html`, before
any opening render. `content-page.html` extracts the existing introductory block without
rewriting its text; it is rendered once, not duplicated for breakpoints. Manual installation
and workflow navigation precede the unchanged research notice. This intentionally changes
page composition on desktop as well: the task is readable before the illustration.

On short landscape screens (640–1023px wide, at most 500px high), Home places its
purpose and primary action beside the render. The image must not consume the first screen
before the visitor can read the page's title. Portrait and tablet compositions are unchanged.
