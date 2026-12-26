// Opens every page of a build in Chromium, on a desktop (1440 px) and a phone (390 px), the manual also in its light
// theme, and fails on what only a browser shows:
//   - a script error, or an error logged to the console;
//   - a request to this site that fails or answers with an error (a missing image, script or font);
//   - a picture that does not load, or does not finish loading within 5 seconds of being scrolled to;
//   - anything drawn past the screen's left or right edge (the page clips what is wider, so it would not
//     scroll: the reader just never sees it), and text cut off inside its own box (a line that may not
//     wrap and is wider than its box);
//   - doubled article margins, inconsistent end navigation or undersized mobile controls;
//   - a link or button that something else lies over: it is in sight, but most of it does not answer the mouse;
//   - a request to another server (nothing loads from elsewhere until a visitor starts a video).
// Geometry is measured once the page's fonts are in (document.fonts.ready). The sweep runs with reduced motion;
// check-interactions.mjs covers the pages with motion, without script and in WebKit.
// With a third argument it saves a full-page screenshot of every page and view there, for review.
//
//     npm ci && npx playwright install chromium        (the versions locked in package-lock.json)
//     node .github/scripts/check-browser.mjs public https://www.lead-dbs.org/ [screenshots/]
//
// The pages are every index.html of the build that is not a redirect (old addresses), and the 404 page.
// The build is served from its folder on a local port; the second argument is its baseURL, which the
// sitemap's addresses must start with. CHROME_PATH runs an installed Chrome instead of Playwright's Chromium.
import { createServer } from 'node:http';
import { readFile, readdir, mkdir, writeFile, realpath } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { chromium } from 'playwright';

const [dir, baseURL, shots] = process.argv.slice(2);
if (!dir || !baseURL) { console.error('usage: check-browser.mjs <build folder> <baseURL> [screenshot folder]'); process.exit(2); }

// Things that are drawn past the screen's edge on purpose, each with a comment saying why. An element (or an
// ancestor of it) that matches is not reported. Markup can say the same with a data-overflow-ok attribute.
// Today's pages need nothing else: the renders that bleed off a page's side sit in boxes that clip them at
// the screen's edge.
const OVERFLOW_OK = [
  '[data-overflow-ok]',
];
// at least this many pages, or the folder is not the build (or the baseURL is not the build's)
const MIN_PAGES = 10;

const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.xml': 'application/xml',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.pdf': 'application/pdf', '.txt': 'text/plain' };
const root = await realpath(dir);
const basePath = new URL(baseURL).pathname;   // "/" for production, "/lead-dbs-website/" for the preview
const server = createServer(async (req, res) => {
  let path;
  try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }   // %ZZ
  if (!path.startsWith(basePath)) { res.writeHead(404).end(); return; }
  path = normalize(path.slice(basePath.length - 1));
  if (path.endsWith('/')) path += 'index.html';
  try {
    // only files inside the build: a symlink that leads out of it is not served
    const file = await realpath(join(root, path));
    if (file !== root && !file.startsWith(root + sep)) { res.writeHead(403).end(); return; }
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }).end(body);
  } catch {
    try { res.writeHead(404, { 'content-type': 'text/html' }).end(await readFile(join(root, '404.html'))); } catch { res.writeHead(404).end(); }
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;

const fail = (why) => { console.log(why); server.close(); process.exit(1); };
const sitemap = await readFile(join(root, 'sitemap.xml'), 'utf8').catch(() => '');
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
if (!locs.length || !locs.every((u) => u.startsWith(baseURL))) {
  fail(`${dir}/sitemap.xml has ${locs.length ? `addresses that do not start with ${baseURL}, e.g. ${locs.find((u) => !u.startsWith(baseURL))}` : 'no addresses'}: is ${baseURL} the baseURL this build was made with?`);
}
// every page of the build, not only those in the sitemap (search, the forum's note, noindex pages)
const pages = [];
for (const f of (await readdir(root, { recursive: true })).sort()) {
  if (f !== 'index.html' && !f.endsWith(`${sep}index.html`)) continue;
  if (/<meta[^>]+http-equiv=["']?refresh/i.test(await readFile(join(root, f), 'utf8'))) continue;   // a redirect
  pages.push(f.slice(0, -'index.html'.length).split(sep).join('/'));
}
if (pages.length < MIN_PAGES) fail(`${dir}: only ${pages.length} pages: is it the output folder of hugo?`);
const NOT_FOUND = 'no-such-page/';   // the 404 page
pages.push(NOT_FOUND);

const views = [
  { name: 'desktop', width: 1440, height: 900, mobile: false },
  { name: 'phone', width: 390, height: 844, mobile: true },
];
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const problems = [];
if (shots) await mkdir(shots, { recursive: true });

// What the reader cannot see, measured in the page (see the list at the top).
function measure(okSelectors) {
  const edge = document.documentElement.clientWidth;
  const ok = okSelectors.join(', ');
  const name = (el) => `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/)[0] : ''}`
    + (el.textContent.trim() ? ` "${el.textContent.trim().replace(/\s+/g, ' ').slice(0, 40)}"` : '');
  const shown = (el) => el.checkVisibility({ visibilityProperty: true, opacityProperty: false });
  const out = [], cut = [], reported = new Set();
  let hidden = null;   // the last visually hidden box (.sr-only: 1 px, clipped); what is inside it is not drawn
  for (const el of document.querySelectorAll('body *')) {
    if (hidden?.contains(el) || el.closest(ok) || !shown(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 1 && r.height <= 1) { hidden = el; continue; }
    if (r.width < 1 || r.height < 1) continue;
    const past = Math.max(r.right - edge, -r.left);
    if (past > 1) {
      // inside a box that scrolls sideways, the reader can scroll to it; inside a box that clips, it is cut
      // at that box's edge, which is a problem only if that box is itself past the screen's edge (and then
      // the box is reported). The page itself (html, body) clips at the screen's edge: that does not count.
      let excused = false;
      for (let a = el.parentElement; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
        if (reported.has(a)) { excused = true; break; }
        const o = getComputedStyle(a).overflowX;
        if (o === 'auto' || o === 'scroll') { excused = true; break; }
        if (o === 'hidden' || o === 'clip') {
          const b = a.getBoundingClientRect();
          if (b.right <= edge + 1 && b.left >= -1) { excused = true; break; }
        }
      }
      if (!excused) { reported.add(el); out.push(`${name(el)} by ${Math.round(past)}px`); }
    }
    // a line that may not wrap and is wider than its own box: the rest of it is hidden or spills (SVG text
    // never wraps and has no box of its own to measure against). The text itself is measured too, since
    // scrollWidth also counts a decoration that pokes out (a button's arrow has a negative margin).
    const texts = el instanceof SVGElement ? [] : [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim());
    if (texts.length) {
      const s = getComputedStyle(el);
      const nowrap = s.whiteSpace === 'nowrap' || s.whiteSpace === 'pre' || s.textWrapMode === 'nowrap';
      if (nowrap && s.display !== 'inline' && ['visible', 'hidden', 'clip'].includes(s.overflowX) && el.scrollWidth > el.clientWidth + 1) {
        const range = document.createRange();
        const right = Math.max(...texts.map((n) => { range.selectNodeContents(n); return range.getBoundingClientRect().right; }));
        const box = r.left + el.clientLeft + el.clientWidth;
        if (right > box + 1) cut.push(`${name(el)} (${Math.round(right - box)}px)`);
      }
    }
  }
  const style = [];
  // Measure the actual gaps. Margins can collapse or stack with padding in a different template.
  const checkGap = (above, below, expected, label) => {
    if (!above || !below) return;
    const gap = below.getBoundingClientRect().top - above.getBoundingClientRect().bottom;
    if (Math.abs(gap - expected) > 1) style.push(`${label}: ${Math.round(gap)}px, expected ${expected}px`);
  };
  const phone = edge < 640;
  const related = document.querySelector('main.page .next-steps');
  if (related) {
    const previous = related.previousElementSibling;
    if (previous && shown(previous)) checkGap(previous, related, edge < 1024 ? 48 : 76, 'before related links');
    checkGap(related, document.querySelector('.footer'), phone ? 48 : edge < 1024 ? 72 : 96, 'after related links');
  }
  const opening = document.querySelector('.doc-layout > .prose > :is(.post-archive, .search):first-child');
  if (opening) checkGap(document.querySelector('.page-head'), opening, parseFloat(getComputedStyle(opening.closest('.doc-layout')).paddingTop), 'article opening');
  const archive = document.querySelector('.post-archive');
  if (archive?.nextElementSibling && archive.nextElementSibling.getBoundingClientRect().top - archive.getBoundingClientRect().bottom < 15) {
    style.push('archive notice touches the post');
  }
  if (matchMedia('(pointer: coarse)').matches) {
    for (const el of document.querySelectorAll('main button, main summary, .dl-list > li > a')) {
      if (shown(el) && el.getBoundingClientRect().height < 43.9) style.push(`short touch target: ${name(el)}`);
    }
  }
  const article = document.querySelector('.manual-prose');
  if (article) {
    checkGap(document.querySelector('.manual-head'), article, 32, 'manual opening');
    const proseSize = getComputedStyle(article).fontSize;
    const intro = article.querySelector(':scope > p:first-child:not([class])');
    if (intro && getComputedStyle(intro).fontSize !== proseSize) style.push('global lead styles override the manual body size');
    for (const code of article.querySelectorAll('pre code')) {
      if (getComputedStyle(code).fontSize !== getComputedStyle(code.closest('pre')).fontSize) {
        style.push('nested code inherits the inline-code size reduction'); break;
      }
    }
    const search = document.querySelector('.site-header [data-search-open]');
    if (!search?.getAttribute('aria-label')) style.push('documentation search has no name when its visible label is hidden');
  }
  return { out, cut, style };
}

// Links and buttons that are in sight but covered: of a grid of points over each, most must reach it. (The empty upper part of the
// chart on About lay over "All studies" until December 2026: six per cent of the link could be clicked.) The header may lie over
// what scrolls under it.
function covered() {
  const found = [];
  for (const el of document.querySelectorAll('a[href], button, summary, input, select')) {
    if (el.disabled || !el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || el.closest('.sr-only, .skip')) continue;
    if (el.closest('.site-header') && getComputedStyle(document.querySelector('.site-header')).pointerEvents === 'none') continue;   // the home page opens without it
    el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    let all = 0, reached = 0, over = '';
    // of a link in a sentence the words count: the margins that make it a target for a thumb may meet those of the next line
    const words = document.createRange();
    words.selectNodeContents(el);
    for (const box of (getComputedStyle(el).display === 'inline' && el.textContent.trim() ? words : el).getClientRects()) for (let i = 1; i < 8; i++) for (let j = 1; j < 8; j++) {
      const x = box.left + box.width * i / 8, y = box.top + box.height * j / 8;
      if (box.width < 3 || box.height < 3 || x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
      const top = document.elementFromPoint(x, y);
      if (top?.closest('.site-header') && !el.closest('.site-header')) continue;
      all++;
      if (top && (el.contains(top) || (top.contains(el) && top.closest('label')))) reached++; else over = top ? `${top.tagName.toLowerCase()}.${top.classList[0] || ''}` : 'nothing';
    }
    if (all && reached / all < .7) found.push(`"${(el.textContent.trim() || el.getAttribute('aria-label') || el.tagName).replace(/\s+/g, ' ').slice(0, 40)}" answers on ${Math.round(100 * reached / all)}% of its area (${over} lies over it)`);
  }
  scrollTo(0, 0);
  return found;
}

async function check(view, scheme) {
  const context = await browser.newContext({ viewport: { width: view.width, height: view.height }, isMobile: view.mobile, hasTouch: view.mobile,
    reducedMotion: 'reduce' });
  await context.addInitScript((theme) => localStorage.setItem('theme', theme), scheme);   // the reader's choice (main/theme.js)
  const page = await context.newPage();
  let current = '';
  const note = (what) => problems.push(`${current} (${view.name}, ${scheme}): ${what}`);
  page.on('pageerror', (e) => note(`script error: ${e.message.split('\n')[0]}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) note(`console: ${m.text().slice(0, 200)}`); });
  // a request the page itself gave up on (net::ERR_ABORTED: the home page's drifting gallery rows still loading
  // when the check moves to the next page) is not a broken file: a missing one answers 404, caught below
  page.on('requestfailed', (r) => {
    if (!r.url().startsWith(origin) || /ERR_ABORTED/.test(r.failure()?.errorText || '')) return;
    note(`request failed: ${r.url().slice(origin.length)} (${r.failure()?.errorText || 'no answer'})`);
  });
  page.on('response', (r) => {
    if (!r.url().startsWith(origin) || r.status() < 400) return;
    // the 404 page's own document answers 404; anything it loads must not
    const own404 = current === '/' + NOT_FOUND && r.status() === 404 && r.request().isNavigationRequest() && r.frame() === page.mainFrame();
    if (!own404) note(`HTTP ${r.status()}: ${r.url().slice(origin.length)}`);
  });
  await page.route('**/*', (route) => {
    const u = route.request().url();
    if (u.startsWith(origin) || u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
    note(`request to another server: ${u.slice(0, 120)}`);
    return route.abort();
  });
  for (const p of pages) {
    if (scheme === 'light' && !p.startsWith('manual/')) continue;   // the light theme is the manual's alone (head.html)
    current = '/' + p;
    try {
      await page.goto(origin + basePath + p, { waitUntil: 'load', timeout: 30000 });
      // scroll through, so pictures that load near the screen load, and through every box that scrolls
      // sideways (a row of covers), as a reader would
      await page.evaluate(async () => {
        const pause = () => new Promise((r) => setTimeout(r, 60));
        for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight * 0.8) {
          scrollTo(0, y); await pause();
          for (const box of document.querySelectorAll('body *')) {
            const o = getComputedStyle(box).overflowX;
            const r = box.getBoundingClientRect();
            if ((o !== 'auto' && o !== 'scroll') || box.scrollWidth <= box.clientWidth + 1 || r.bottom < 0 || r.top > innerHeight) continue;
            for (let x = 0; x < box.scrollWidth; x += box.clientWidth * 0.8) { box.scrollLeft = x; await pause(); }
            box.scrollLeft = 0;
          }
        }
        scrollTo(0, 0);
      });
      // A picture starts to load when a frame is drawn with it near the screen, and a busy machine skips frames: go back to
      // each one that has not arrived, for half a minute at most (a picture that is not drawn, in a closed menu or
      // hidden at this width, is never fetched and is not waited for)
      const waiting = () => [...document.querySelectorAll('img[loading]')].filter((i) => !i.complete && i.checkVisibility()).map((i) => (i.currentSrc || i.src).replace(location.origin, ''));
      await page.evaluate(async () => {
        const late = () => [...document.querySelectorAll('img[loading]')].filter((i) => !i.complete && i.checkVisibility());
        if (!late().length) return;
        for (const end = performance.now() + 30000; late().length && performance.now() < end;) {
          for (const img of late()) { img.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); await new Promise((r) => setTimeout(r, 120)); }
        }
        for (const box of document.querySelectorAll('body *')) if (box.scrollLeft) box.scrollLeft = 0;
        scrollTo(0, 0);
      });   // what is still loading then is reported below
      // text is measured in its own face: a line set in the fallback font wraps and overflows differently
      await page.evaluate(() => document.fonts.ready.then(() => null));
      const r = await page.evaluate(measure, OVERFLOW_OK);
      const slow = await page.evaluate(waiting);
      const broken = await page.evaluate(() => [...document.images].filter((i) => i.complete && i.currentSrc && i.naturalWidth === 0).map((i) => i.currentSrc.replace(location.origin, '')));
      for (const o of r.out) note(`past the screen's edge: ${o}`);
      for (const c of r.cut) note(`text cut off in its box: ${c}`);
      for (const issue of r.style) note(`style regression: ${issue}`);
      for (const b of broken) note(`picture does not load: ${b}`);
      for (const s of slow) note(`picture did not finish loading: ${s}`);
      if (scheme === 'dark') for (const c of await page.evaluate(covered)) note(`cannot be clicked: ${c}`);
      if (shots) {
        const file = `${(p.replace(/\/$/, '').replace(/\//g, '_') || 'home')}--${view.name}-${scheme}.png`;
        await writeFile(join(shots, file), await page.screenshot({ fullPage: true }));
      }
    } catch (e) {
      note(`did not open: ${e.message.split('\n')[0]}`);
    }
  }
  await context.close();
}

// Check the manual's stateful controls once, after the parallel page sweep so clipboard
// operations cannot race between contexts. This runs in both PR and pre-deploy CI.
async function checkManualInteractions() {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light', permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  const manual = origin + basePath + 'manual/';
  const require = (ok, message) => { if (!ok) throw new Error(message); };
  try {
    await page.goto(manual);
    const next = await page.locator('.manual-pagination__next').getAttribute('href');
    require(next && new URL(next, manual).href !== manual, 'Introduction next link points to itself');
    // A chapter's chevron shows its pages without leaving the page; its link still opens the chapter.
    const branch = page.locator('.manual-nav__subchapters:not([open])').first();
    const branchId = await branch.getAttribute('id');
    await page.locator(`#${branchId} > summary`).click();
    require(page.url() === manual, 'The chapter toggle navigated away');
    require(await page.locator(`#${branchId}[open] > ul`).isVisible(), 'The chapter toggle did not show its pages');
    // previous/next follow the sidebar: every rail link in order, each page's next is the following one
    const rail = await page.$$eval('.manual-nav__tree .manual-nav__row > a', (as) => as.map((a) => a.href));
    require(new URL(next, manual).href === rail[1], 'Introduction next link does not follow the sidebar order');
    await page.locator('.manual-pagination__next').click();
    await page.waitForURL(rail[1]);
    await page.locator('.manual-pagination__prev').click();
    await page.waitForURL(manual);
    await page.locator('.site-header [data-theme-toggle]').click();
    require(await page.locator('html').getAttribute('data-theme') === 'light', 'Manual theme control did not switch to light');
    await page.locator('.site-header [data-theme-toggle]').click();
    require(await page.locator('html').getAttribute('data-theme') === 'dark', 'Manual theme control did not switch back to dark');
    await page.locator('.nav__download').click();
    await page.waitForURL(origin + basePath + 'download/');

    await page.goto(manual + 'connectomics/connectomic-analyses/using-normative-connectomes/');
    const citation = page.locator('.manual-references li').first();
    const reference = citation.getByRole('button', { name: 'Copy reference 1', exact: true });
    await reference.click();
    await page.waitForFunction(() => document.querySelector('.manual-references [data-copy-state="copied"]') !== null);
    const copiedReference = await page.evaluate(() => navigator.clipboard.readText());
    require(copiedReference.startsWith('Wang Q, Akram H') && copiedReference.endsWith('PMID: 32861787.'), 'Copy reference did not copy the citation');

    await page.goto(manual + 'lead-group/sweetspot-explorer/#publications');
    const publication = page.getByRole('button', { name: 'Copy publication 1', exact: true });
    await publication.click();
    await page.waitForFunction(() => document.querySelector('[data-manual-references="publication"] [data-copy-state="copied"]'));
    require((await page.evaluate(() => navigator.clipboard.readText())).includes('doi:10.1073/pnas.2114985119'), 'Copy publication omitted the DOI');

    await page.goto(manual + 'lead-dbs/');
    const firstChapter = page.locator('.manual-cards a').first();
    require(await page.locator('.manual-pagination__next').getAttribute('href') === await firstChapter.getAttribute('href'), 'The section index does not lead into its chapters');

    await page.goto(manual + 'lead-dbs/step1-load-patient-folder/importing-a-classic-lead-dbs-dataset-to-bids-version/');
    const trees = page.locator('.manual-code__source');
    require(await trees.count() === 2, 'The legacy folder examples are not both rendered as code');
    await page.locator('.manual-code').first().getByRole('button', { name: 'Copy code', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('.manual-code [data-copy-state="copied"]') !== null);
    require(await page.evaluate(() => navigator.clipboard.readText()) === await trees.first().textContent(), 'Copy folder tree did not preserve all lines');

    await page.goto(manual + 'installation/#troubleshooting');
    const summary = page.getByText('Resolve an “Unrecognized function or variable” error', { exact: true });
    await summary.click();
    require(await summary.evaluate((el) => {
      const details = el.parentElement;
      return details.open && parseFloat(getComputedStyle(details).paddingInlineStart) >= 20;
    }), 'Troubleshooting disclosure did not open with an inset body');
    await summary.click();
    require(await summary.evaluate((el) => !el.parentElement.open), 'Troubleshooting disclosure did not close');

    await page.goto(manual + 'lead-dbs/step0-overview/');
    const zoom = page.locator('.img-figure .img-zoom').first();
    const imageURL = await zoom.evaluate((link) => link.href);
    const articleURL = page.url();
    await zoom.click();
    await page.locator('#manual-image[open]').waitFor();
    await page.waitForFunction(() => document.querySelector('#manual-image img').naturalWidth > 0);
    require(page.url() === articleURL, 'Image zoom navigated away from the article');
    // the small picture shows first, the original takes its place (lib/enlarge.js)
    require(await page.waitForFunction((address) => { const image = document.querySelector('#manual-image img'); return image.src === address && image.complete && image.naturalWidth > 0; }, imageURL, { timeout: 15000 }).then(() => true, () => false),
      'Image viewer did not load the original');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('manual-image').open && document.activeElement.matches('.img-zoom'));

    await page.goto(manual + 'appendix/useful-command-line-tools/installing-an-atlas-from-a-repository/');
    const example = page.locator('.manual-code[data-code-lines]').first();
    require(await example.getByRole('button', { name: 'Copy code', exact: true }).count() === 1, 'Collapsed example has duplicate copy controls');
    require(await example.locator('.manual-code__expand').count() === 1, 'Collapsed example has duplicate expand controls');
    const expand = example.getByRole('button', { name: /^Show all/ });
    await expand.click();
    require(await example.locator('.manual-code__expand').first().getAttribute('aria-expanded') === 'true', 'Long code did not expand');
    const source = await example.locator('.manual-code__source').textContent();
    await example.getByRole('button', { name: 'Wrap code lines', exact: true }).click();
    require(await example.locator('pre').evaluate((e) => e.scrollWidth <= e.clientWidth + 1), 'Wrapped code still overflows horizontally');
    require(source.split('\n').length > 20, 'The test needs a complete long example');
    await example.getByRole('button', { name: 'Copy code', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('.manual-code[data-code-lines] .manual-code__head [data-copy-label]')?.textContent === 'Copied');
    require(await page.evaluate(() => navigator.clipboard.readText()) === source, 'Clipboard omitted part of the example');
    const copiedIcon = example.locator('.manual-code__head [data-icon="check"]');
    require(await copiedIcon.isVisible(), 'Code copy succeeded without visible confirmation');
    await example.getByRole('button', { name: 'Collapse code', exact: true }).click();
    require(await example.locator('.manual-code__expand').first().getAttribute('aria-expanded') === 'false', 'Long code did not collapse');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => scrollTo(0, 0));
    const before = await page.locator('h1').boundingBox();
    const chapters = page.getByRole('button', { name: 'Chapters', exact: true });
    await chapters.click();
    await page.locator('#manual-drawer[open]').waitFor();
    require(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY === 'hidden'), 'The chapter drawer does not lock background scrolling');
    const after = await page.locator('h1').boundingBox();
    require(before.y === after.y, 'Mobile chapters shifted the article');
    await page.keyboard.press('Tab');
    require(await page.evaluate(() => document.querySelector('#manual-drawer').contains(document.activeElement)), 'Focus escaped the modal drawer');
    await page.keyboard.press('Escape');
    require(await page.locator('#manual-drawer').getAttribute('open') === null, 'Escape did not close the drawer');
    require(await chapters.evaluate((e) => e === document.activeElement), 'Drawer did not return focus to its trigger');
    await page.locator('#combine-the-four-scales').scrollIntoViewIfNeeded();
    const toolbar = await page.locator('.manual-mobile-bar').boundingBox();
    require(toolbar.y >= 0 && toolbar.y < 120, 'Mobile navigation disappeared during deep reading');
    await page.getByRole('button', { name: 'On this page', exact: true }).click();
    await page.locator('#manual-contents[open]').waitFor();
    await page.locator('#manual-contents a[href="#save-and-view-the-result"]').click();
    require(await page.locator('#manual-contents').getAttribute('open') === null, 'Section navigation stayed open after choosing a heading');
    const target = await page.locator('#save-and-view-the-result').boundingBox();
    require(target.y >= toolbar.y + toolbar.height, 'Section heading is hidden beneath sticky navigation');
    await page.locator('.site-header [data-search-open]').click();
    await page.locator('#site-search[open]').waitFor();
    await page.locator('#site-search .search__input').fill('coregistration');
    await page.locator('#site-search .search__hit').first().waitFor();
    require(!(await page.locator('#site-search .search__results').innerText()).includes('#:'), 'Search snippets contain heading-anchor punctuation');
    await page.locator('#site-search .search__input').fill('BRAINSFit');
    await page.waitForFunction(() => /^\d+ results?$/.test(document.querySelector('#site-search .search__status')?.textContent || ''));
    const resultCount = parseInt(await page.locator('#site-search .search__status').innerText(), 10);
    require(await page.locator('#site-search .search__results > li').count() === resultCount, 'Search count includes an uncounted browse link');
    require(await page.locator('#site-search .search__results a').evaluateAll((links, prefix) =>
      links.length > 0 && links.every((link) => new URL(link.href).pathname.startsWith(prefix)), basePath + 'manual/'), 'Manual search returns another site section');
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto(manual + 'appendix/useful-command-line-tools/installing-an-atlas-from-a-repository/');
    const narrowCopy = page.locator('.manual-code__head').first().getByRole('button', { name: 'Copy code', exact: true });
    await narrowCopy.click();
    await page.waitForFunction(() => document.querySelector('.manual-code__head [data-copy]')?.dataset.copyState === 'copied');
    require(await narrowCopy.locator('[data-icon="check"]').isVisible(), 'Icon-only copy has no visible success state');
  } catch (e) {
    problems.push(`manual interactions: ${e.message.split("\n").slice(0, 4).join(" | ")}`);
  } finally {
    await context.close();
  }
}

// Headless Chromium normally hides scrollbars, masking the horizontal jump between
// a long article and a short one. Exercise real scrollbar space as well as wide rails.
async function checkManualLayout() {
  const visibleScrollbars = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
    ignoreDefaultArgs: ['--hide-scrollbars'],
  });
  const context = await visibleScrollbars.newContext();
  await context.addInitScript(() => {
    const addScrollbar = () => {
      const style = document.createElement('style');
      // Force a measurable scrollbar even on machines that prefer overlay scrollbars.
      style.textContent = 'html::-webkit-scrollbar { width: 16px; }';
      document.head.append(style);
    };
    if (document.head) addScrollbar();
    else document.addEventListener('DOMContentLoaded', addScrollbar, { once: true });
  });
  const page = await context.newPage();
  const manual = origin + basePath + 'manual/';
  const outlinedChapter = 'lead-dbs/step0-overview/';
  const chapterWithoutOutline = 'lead-dbs/step4-optional-surface-reconstruction/';
  const require = (ok, message) => { if (!ok) throw new Error(message); };
  const ready = () => page.evaluate(() => document.fonts.ready.then(() => null));
  const geometry = () => page.evaluate(() => {
    const rect = (selector) => {
      const box = document.querySelector(selector).getBoundingClientRect();
      return { x: box.x, y: box.y, width: box.width, right: box.right };
    };
    return {
      gutter: innerWidth - document.documentElement.clientWidth,
      viewport: document.documentElement.clientWidth,
      brand: rect('.nav__bar .site-logo'), controls: rect('.header-actions'), chapters: rect('.manual-nav__group h2 a'),
      download: rect('.nav__download'), rail: rect('.manual-nav'), article: rect('.manual-body'), bar: rect('.nav__bar'),
      outline: !!document.querySelector('.manual-outline'),
    };
  });
  try {
    for (const width of [1279, 1280, 1440, 1920, 3000]) {
      await page.setViewportSize({ width, height: 1308 });
      let baseline;
      for (const chapter of [outlinedChapter, chapterWithoutOutline, 'installation/', 'lead-dbs/step2-image-import/']) {
        await page.goto(manual + chapter);
        await ready();
        const box = await geometry();
        if (chapter === outlinedChapter) require(box.outline, `${chapter} must have an outline for this check`);
        if (chapter === chapterWithoutOutline) require(!box.outline, `${chapter} must have no outline for this check`);
        require(box.gutter >= 12, `Scrollbar space is not reserved on ${chapter} at ${width}px`);
        require(Math.abs(box.chapters.x - box.brand.x) <= 1, `The chapters do not start under the logo at ${width}px`);
        // Measure the action inset against the header's own content width.
        require(box.download.right <= box.bar.right + 1, `Header actions are inset at ${width}px`);
        require(box.controls.x > box.brand.right, `Manual controls overlap the brand at ${width}px`);
        require(box.article.width <= 737 && box.article.x >= box.rail.right + 31, `Article overlaps navigation or exceeds its reading width at ${width}px`);
        if (baseline) {
          for (const part of ['bar', 'brand', 'controls', 'download', 'rail', 'article']) {
            for (const dimension of ['x', 'y', 'width']) {
              require(Math.abs(box[part][dimension] - baseline[part][dimension]) <= 1,
                `${part} ${dimension} jumps between chapters at ${width}px on ${chapter}: ${baseline[part][dimension]} -> ${box[part][dimension]}`);
            }
          }
        } else baseline = box;
      }
      await page.goto(manual + 'installation/');
      await ready();
      await page.evaluate(() => window.scrollTo(0, 600));
      require(await page.evaluate(() => window.scrollY > 0 && Math.abs(document.querySelector('.site-header').getBoundingClientRect().top) <= 1),
        `The header does not stay at the top while scrolling at ${width}px`);
    }
    await page.goto(manual + 'installation/');
    await ready();
    const before = await page.evaluate(() => {
      const rail = document.querySelector('.manual-nav');
      rail.scrollTop = 40;
      return { scroll: rail.scrollTop, linkY: rail.querySelector('a[href$="/lead-dbs/step0-overview/"]').getBoundingClientRect().y };
    });
    require(before.scroll > 0, 'The navigation stability check needs a scrolled rail');
    await Promise.all([
      page.waitForURL(manual + 'lead-dbs/step0-overview/'),
      page.locator('.manual-nav a[href$="/lead-dbs/step0-overview/"]').click(),
    ]);
    await ready();
    const after = await page.evaluate(() => ({
      scroll: document.querySelector('.manual-nav').scrollTop,
      linkY: document.querySelector('.manual-nav a[aria-current="page"]').getBoundingClientRect().y,
    }));
    require(Math.abs(after.scroll - before.scroll) <= 1 && Math.abs(after.linkY - before.linkY) <= 1,
      `An already-visible chapter jumps when navigating to it: scroll ${before.scroll} → ${after.scroll}, row y ${before.linkY} → ${after.linkY}`);
    require(await page.locator('.manual-nav').evaluate((rail) => {
      for (const branch of rail.querySelectorAll('.manual-nav__subchapters')) branch.open = true;
      rail.scrollTop = rail.scrollHeight;
      const last = [...rail.querySelectorAll('.manual-nav__tree a')].at(-1);
      return last.getBoundingClientRect().bottom < rail.getBoundingClientRect().bottom;
    }), 'The final chapter is clipped at the bottom of the rail');
  } catch (e) {
    problems.push(`manual layout: ${e.message.split('\n')[0]}`);
  } finally {
    await visibleScrollbars.close();
  }
}

// the four views run side by side, each in its own browser context
await Promise.all(views.flatMap((view) => ['light', 'dark'].map((scheme) => check(view, scheme))));
await checkManualInteractions();
await checkManualLayout();
await browser.close();
server.close();

for (const p of problems.sort()) console.log(p);
console.log(`${pages.length} pages in ${views.length * 2} views checked, ${problems.length} problems`);
process.exit(problems.length ? 1 : 0);
