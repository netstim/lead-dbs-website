// Interactive journeys. Usage: node check-interactions.mjs <build folder> <baseURL> [--manual-only].
// CHROME_PATH selects a local Chromium; CI requires WebKit.
import { createServer } from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { chromium, webkit } from 'playwright';

const [dir, baseURL, filter] = process.argv.slice(2);
if (!dir || !baseURL || (filter && filter !== '--manual-only')) {
  console.error('usage: check-interactions.mjs <build folder> <baseURL> [--manual-only]');
  process.exit(2);
}

// the pages the journeys use
const ATLASES = 'helpsupport/knowledge-base/atlasesresources/atlases-2/';
const DOWNLOAD = 'download/';
const MANUAL = 'manual/';
const GALLERY = 'gallery/';
const VIDEOS = 'helpsupport/knowledge-base/walkthrough-videos/';

const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.xml': 'application/xml',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.pdf': 'application/pdf', '.txt': 'text/plain' };
const root = await realpath(dir);
const basePath = new URL(baseURL).pathname;   // "/" for production, "/lead-dbs-website/" for the preview
const server = createServer(async (req, res) => {
  let path;
  try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  if (!path.startsWith(basePath)) { res.writeHead(404).end(); return; }
  path = normalize(path.slice(basePath.length - 1));
  if (path.endsWith('/')) path += 'index.html';
  try {
    const file = await realpath(join(root, path));
    if (file !== root && !file.startsWith(root + sep)) { res.writeHead(403).end(); return; }
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }).end(await readFile(file));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
const url = (p) => origin + basePath + p;

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const problems = [];
let passed = 0;

// One journey in a fresh page: `steps` gets the page and a function that records a failed expectation.
// Requests to other servers are refused (as in check-browser.mjs); script errors are failures.
// Options: motion (the reader's motion preference, 'reduce' unless set), script (false: script off), engine
// (another browser, WebKit).
async function journey(name, view, steps, { motion = 'reduce', script = true, engine = browser, manual = false } = {}) {
  if (filter === '--manual-only' && !manual) return;
  const context = await engine.newContext({ viewport: { width: view.width, height: view.height }, isMobile: view.mobile, hasTouch: view.mobile,
    reducedMotion: motion, javaScriptEnabled: script });
  const page = await context.newPage();
  const before = problems.length;
  const fail = (what) => problems.push(`${name}: ${what}`);
  page.on('pageerror', (e) => fail(`script error: ${e.message.split('\n')[0]}`));
  await page.route('**/*', (route) => (route.request().url().startsWith(origin) || route.request().url().startsWith('data:') ? route.continue() : route.abort()));
  try {
    await steps(page, fail);
  } catch (e) {
    fail(e.message.split('\n')[0]);
  }
  await context.close();
  if (problems.length === before) passed += 1;
  console.log(`${problems.length === before ? 'ok  ' : 'FAIL'} ${name}`);
}
const manualJourney = (name, view, steps, options) => journey(name, view, steps, { ...options, manual: true });
// waits up to 3 s for a condition in the page; false if it never holds
const until = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 12000, polling: 50 }).then(() => true, () => false);
// what has the focus, as a short description
const focused = (page) => page.evaluate(() => {
  const el = document.activeElement;
  return el && el !== document.body ? `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/)[0] : ''}` : 'nothing';
});

const desktop = { width: 1440, height: 900, mobile: false };
const phone = { width: 390, height: 844, mobile: true };
const tablet = { width: 820, height: 1180, mobile: true };
// text geometry waits for the fonts: a fallback face lays out lines differently
const fonts = (page) => page.evaluate(() => document.fonts.ready.then(() => null));
// A deliberately held deferred script can keep document.fonts.ready pending until
// the very load event we're blocking. Wait for the text face itself in those tests.
const manualFontsBeforeLoad = (page) => page.waitForFunction(() =>
  document.fonts.check('16px Inter', 'Manual') && [...document.fonts].every(face => face.status !== 'loading'),
  null, { timeout: 10000 });

await journey('phone menu: the button opens the sheet, Escape and the close button close it', phone, async (page, fail) => {
  await page.goto(url(''), { waitUntil: 'load' });
  const toggle = page.locator('[data-menu-open]');
  if (!(await toggle.isVisible())) { fail('no menu button on a phone'); return; }
  await toggle.click();
  if (!(await until(page, () => document.getElementById('phone-menu')?.open))) fail('the menu button does not open the sheet');
  if (!(await page.evaluate(() => document.getElementById('phone-menu').contains(document.activeElement)))) fail(`the focus is not in the sheet once it opens (it is on ${await focused(page)})`);
  if (!(await page.locator('#phone-menu .nav-row a').first().isVisible())) fail('the sheet\'s words are not visible');
  await page.keyboard.press('Escape');
  if (!(await until(page, () => !document.getElementById('phone-menu')?.open))) fail('Escape does not close the sheet');
  if (!(await page.evaluate(() => document.activeElement === document.querySelector('[data-menu-open]')))) fail(`after Escape the focus is not on the menu button (it is on ${await focused(page)})`);
  await toggle.click();
  if (!(await until(page, () => document.getElementById('phone-menu')?.open))) { fail('the menu button does not reopen the sheet'); return; }
  await page.locator('#phone-menu [aria-label="Close menu"]').click();
  if (!(await until(page, () => !document.getElementById('phone-menu')?.open))) fail('the close button does not close the sheet');
});

const METHODS = 'helpsupport/knowledge-base/lead-dbs-methods/';
await journey('phone menu reaches each section overview', phone, async (page, fail) => {
  await page.goto(url(''));
  await page.locator('[data-menu-open]').click();
  const groups = page.locator('#phone-menu .nav-group');
  const expected = await page.locator('.desktop-nav .has-sub .nav-link').evaluateAll(links => links.map(a => a.href));
  if (!expected.length || await groups.count() !== expected.length) fail('phone and desktop groups differ');
  for (const [index, href] of expected.entries()) {
    const group = groups.nth(index);
    await group.click();
    const overview = page.locator('#' + await group.getAttribute('aria-controls')).getByRole('link', { name: /^Overview/ });
    if (!await overview.isVisible() || await overview.evaluate(a => a.href) !== href) fail('missing overview for ' + href);
  }
  await page.getByRole('link', { name: 'Overview of Methods' }).click();
  await page.waitForURL(url(METHODS));
});

await journey('Methods links, accordion, figure and manual destination', desktop, async (page, fail) => {
  await page.goto(url(METHODS));
  if (!await page.evaluate(() => {
    const chapters = [...document.querySelectorAll('.chapter > h2')];
    const jumps = [...document.querySelectorAll('.jumps a')];
    return chapters.length === 4 && jumps.length === chapters.length && jumps.every((a, i) => a.hash === '#' + chapters[i].id);
  })) fail('chapter navigation is incomplete');
  const button = page.locator('#localization button');
  await button.click();
  if (!await page.locator('[data-cap-fig="localization"].is-active').isVisible()) fail('figure did not change');
  if (await button.getAttribute('aria-expanded') !== 'true' || !page.url().endsWith('#localization')) fail('selection not reflected in the control and URL');
  await button.click();
  if (await button.getAttribute('aria-expanded') !== 'false') fail('cannot collapse an open method');
  await button.click();
  await page.locator('#localization a[href*="/manual/"]').click();
  await page.waitForURL(url('manual/lead-dbs/step5-optional-reconstruction-of-electrode-trajectories/'));
});

await journey('Methods remains readable when the interactive bundle fails', phone, async (page, fail) => {
  await page.route('**/features.min.*.js', route => route.abort());
  await page.goto(url(METHODS));
  if (!await page.locator('#localization .cap-fig--inline').isVisible() ||
      !await page.locator('#localization .capability__links').isVisible()) fail('method details hidden without JavaScript');
});

async function phoneMethods(page, fail) {
  await page.goto(url(METHODS));
  const index = page.locator('.jumps');
  const group = index.locator('a[href="#groups-of-patients"]');
  if (await group.isVisible()) fail('chapter list starts expanded');
  await index.locator('button').tap();
  await group.tap();
  if (await group.isVisible()) fail('index did not close');
  if (!await until(page, () => {
    const rect = document.querySelector('#groups-of-patients').getBoundingClientRect();
    return rect.top >= document.querySelector('.nav').offsetHeight && rect.bottom < innerHeight;
  })) fail('chapter heading is obscured');
  const references = page.locator('#group .method-papers');
  await references.locator('summary').tap();
  if (await references.locator('a[href^="https://doi.org/"]:visible').count() !== 2) fail('group references unavailable');
  await references.locator('summary').tap();
  await page.locator('#sem button').tap();
  if (!await until(page, () => {
    const frame = document.querySelector('[data-cap-fig="sem"]');
    return frame.classList.contains('is-active') &&
      Math.abs(frame.getBoundingClientRect().left - document.querySelector('#sem').getBoundingClientRect().left) < 2;
  })) fail('chosen method and illustration differ');
  // iOS Safari left part of a picture blank when it sat in a clipped, filtered layer inside the scroller
  if (!await page.evaluate(() => [...document.querySelectorAll('.cap-show__stage .cap-fig')].every(fig => {
    const box = getComputedStyle(fig), img = getComputedStyle(fig.querySelector('img')), rect = fig.querySelector('img').getBoundingClientRect();
    return box.overflow === 'visible' && box.containerType !== 'size' && img.filter === 'none' && Math.abs(rect.width / rect.height - 4 / 3) < .01;
  }))) fail('a method picture is clipped, filtered or not 4:3');
}

async function phoneNews(page, fail) {
  await page.goto(url('news/'));
  await fonts(page);
  const pair = await page.evaluate(() => {
    const groups = [...document.querySelectorAll('.news-year')];
    const header = document.querySelector('.nav').offsetHeight;
    return groups.slice(-2).map(group => {
      const label = group.querySelector('h2');
      const travel = group.offsetHeight - label.offsetHeight;
      return { id: label.id, y: group.getBoundingClientRect().top + scrollY - header + travel / 2 };
    });
  });
  if (pair.length !== 2) return fail('no adjacent years to test');
  for (const { id, y } of [pair[0], pair[1], pair[0]]) {
    await page.evaluate(top => scrollTo({ top, behavior: 'instant' }), y);
    if (!await until(page, id => {
      const label = document.getElementById(id);
      const r = label.getBoundingClientRect();
      return Math.abs(r.top - document.querySelector('.nav').getBoundingClientRect().bottom) < 1 &&
        document.elementFromPoint(innerWidth / 2, r.top + r.height / 2) === label;
    }, id)) fail(id + ' not pinned below the header');
  }
}

async function phoneAtlasHub(page, fail) {
  await page.goto(url('helpsupport/knowledge-base/atlasesresources/'));
  await fonts(page);
  const cards = page.locator('.atlas-tiles:first-child a');
  if (await cards.count() !== 3 || !await cards.evaluateAll(links => links.every(a =>
    a.getBoundingClientRect().bottom <= innerHeight && a.querySelector('img')?.naturalWidth &&
    parseInt(a.querySelector('.atlas-tile__count')?.textContent) > 0
  ))) fail('catalogues, previews and counts should be visible together');
  await cards.first().tap();
  await page.waitForURL(url(ATLASES));
}

await journey('phone Methods index, references and figures', phone, phoneMethods);
await journey('phone News keeps the current year visible', phone, phoneNews);
await journey('phone atlas directory', phone, phoneAtlasHub);

await journey('phone article contents closes and reveals the chosen heading', phone, async (page, fail) => {
  await page.goto(url('about-the-mni-spaces/'));
  if (!await page.evaluate(() => {
    const table = document.querySelector('.table--templates');
    const clip = document.querySelector('video[data-clip]');
    const labels = [...table.querySelectorAll('td:nth-child(2)')];
    return clip.getBoundingClientRect().top < innerHeight && clip.getBoundingClientRect().bottom < table.getBoundingClientRect().top &&
      table.querySelector('tbody td').textContent.includes('2009b') && labels.length === 3 &&
      labels.every(cell => getComputedStyle(cell, '::before').content === 'none');
  })) fail('MNI introduction, template order or repeated field labels');
  await page.locator('.toc--top summary').click();
  await page.locator('.toc--top a').first().click();
  if (!await until(page, () => {
    const heading = document.querySelector('h2:target');
    if (!heading || document.querySelector('.toc--top[open]')) return false;
    const rect = heading.getBoundingClientRect();
    return rect.top >= document.querySelector('.site-header').getBoundingClientRect().bottom && rect.bottom < innerHeight;
  })) fail('the menu or header covers the target');
});

for (const how of ['the "/" key', 'the header\'s button']) {
  await journey(`search: ${how} opens it, a query finds pages, Escape closes it`, desktop, async (page, fail) => {
    await page.goto(url(''), { waitUntil: 'load' });
    const dialog = page.locator('#site-search');
    const opener = page.locator('.nav [data-search-open]');
    if (how.includes('/')) {
      // from a link in the page, which must have the focus again afterwards
      await page.locator('.nav__bar .site-logo').focus();
      await page.keyboard.press('/');
    } else {
      await opener.click();
    }
    if (!(await until(page, () => document.getElementById('site-search')?.open))) { fail('the search dialog does not open'); return; }
    if (!(await page.evaluate(() => document.activeElement?.matches('#site-search .search__input')))) fail(`the focus is not in the search box (it is on ${await focused(page)})`);
    await page.keyboard.type('atlas');
    if (!(await until(page, () => document.querySelectorAll('#site-search .search__results a.search__hit:not(.search__hit--manual)').length > 0))) {
      fail(`"atlas" lists no results (status: ${await dialog.locator('.search__status').textContent()})`);
    }
    // the box is a search field: in Chromium the first Escape empties it (the browser's own behaviour),
    // and the next one closes the dialog
    await page.keyboard.press('Escape');
    if (await page.evaluate(() => document.getElementById('site-search').open)) {
      if (await dialog.locator('.search__input').inputValue() !== '') fail('the first Escape neither closes the dialog nor empties the box');
      await page.keyboard.press('Escape');
    }
    if (!(await until(page, () => !document.getElementById('site-search').open))) { fail('Escape does not close the search dialog'); return; }
    const back = how.includes('/') ? '.nav__bar .site-logo' : '.nav [data-search-open]';
    if (!(await page.evaluate((s) => document.activeElement === document.querySelector(s), back))) fail(`after Escape the focus is not back on ${back} (it is on ${await focused(page)})`);
  });
}

await journey('atlas filter: a word narrows the catalogue, an empty box shows it all', desktop, async (page, fail) => {
  await page.goto(url(ATLASES), { waitUntil: 'load' });
  const input = page.locator('[data-atlas-filter]');
  if (!(await input.isVisible())) { fail(`no visible filter on /${ATLASES}`); return; }
  const shown = () => page.evaluate(() => [...document.querySelectorAll('[data-atlas-entry]')].filter((e) => !e.hidden).length);
  const all = await shown();
  await input.fill('thalamus');
  const some = await shown();
  if (!(some > 0 && some < all)) fail(`"thalamus" leaves ${some} of ${all} entries`);
  const count = (await page.locator('[data-atlas-count]').textContent()).trim();
  if (count !== `${some} of ${all} match`) fail(`the count says "${count}", not "${some} of ${all} match"`);
  if (!(await page.locator('[data-atlas-none]').isHidden())) fail('"nothing matches" shows while entries match');
  await input.fill('qqqzzz');
  if (await shown() !== 0) fail('a word no entry holds leaves entries shown');
  if (!(await page.locator('[data-atlas-none]').isVisible())) fail('"nothing matches" does not show when nothing matches');
  await input.fill('');
  if (await shown() !== all) fail(`an empty box shows ${await shown()} of ${all} entries`);
});

await journey('studies filter: accents and co-authors, and years without a match go', desktop, async (page, fail) => {
  await page.goto(url('about/studies/'), { waitUntil: 'load' });
  const input = page.locator('[data-atlas-filter]');
  if (!(await input.isVisible())) { fail('no visible filter on /about/studies/'); return; }
  const shown = () => page.locator('[data-atlas-entry]:visible').count();
  await input.fill('kuhn dystonia');
  const plain = await shown();
  await input.fill('Kühn dystonia');
  if (!plain || await shown() !== plain) fail(`"kuhn" finds ${plain} studies, "Kühn" ${await shown()}`);
  const empty = await page.evaluate(() => [...document.querySelectorAll('[data-atlas-group]')].filter((l) => l.offsetParent && !l.querySelector('[data-atlas-entry]:not([hidden])')).length);
  if (empty) fail(`${empty} years without a match still show`);
});

await journey('dialog by keyboard: "Terms of use" opens with Enter, closes with Escape', desktop, async (page, fail) => {
  await page.goto(url(DOWNLOAD), { waitUntil: 'load' });
  const button = page.locator('[data-terms-open]');
  if (!(await button.isVisible())) { fail(`no "Terms of use" button on /${DOWNLOAD}`); return; }
  await button.focus();
  await page.keyboard.press('Enter');
  if (!(await until(page, () => document.getElementById('terms')?.open))) { fail('Enter on the button does not open the terms'); return; }
  if (!(await page.evaluate(() => document.getElementById('terms').contains(document.activeElement)))) fail(`the focus is not in the open dialog (it is on ${await focused(page)})`);
  await page.keyboard.press('Escape');
  if (!(await until(page, () => !document.getElementById('terms').open))) { fail('Escape does not close the terms'); return; }
  if (!(await page.evaluate(() => document.activeElement?.matches('[data-terms-open]')))) fail(`after Escape the focus is not back on the button (it is on ${await focused(page)})`);
});

// The menu sheet (#phone-menu modal dialog) by keyboard: Tab stays inside the modal sheet.
for (const view of [tablet, phone]) {
  await journey(`menu sheet by keyboard (${view.width}px): Tab stays inside the sheet`, view, async (page, fail) => {
    await page.goto(url(''), { waitUntil: 'load' });
    await page.locator('[data-menu-open]').click();
    if (!(await until(page, () => document.getElementById('phone-menu')?.open))) { fail('the menu button does not open the sheet'); return; }
    if (!(await page.evaluate(() => document.getElementById('phone-menu').contains(document.activeElement)))) fail('Opening must move focus into #phone-menu');
    const seen = new Set();
    for (let i = 0; i < 20; i += 1) {
      await page.keyboard.press('Tab');
      const ok = await page.evaluate(() => {
        const dlg = document.getElementById('phone-menu');
        return dlg.contains(document.activeElement) ? (document.activeElement.textContent.trim() || document.activeElement.getAttribute('aria-label') || document.activeElement.tagName) : null;
      });
      if (!ok) { fail(`Tab left #phone-menu (focus on ${await focused(page)})`); return; }
      seen.add(ok);
    }
    if (seen.size < 4) fail(`Tab only reached ${seen.size} controls inside #phone-menu`);
  });
}

// A dialog over the page holds it: the wheel does not move the page behind, and closing returns to the same place.
await journey('search dialog holds the page: no scrolling behind it, the same place after closing', desktop, async (page, fail) => {
  await page.goto(url(''), { waitUntil: 'load' });
  await page.evaluate(() => scrollTo(0, 1500));
  await page.waitForTimeout(150);
  const y0 = await page.evaluate(() => scrollY);
  await page.locator('.nav [data-search-open]').click();
  if (!(await until(page, () => document.getElementById('site-search')?.open))) { fail('the search dialog does not open'); return; }
  await page.mouse.move(720, 850);
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(300);
  const y1 = await page.evaluate(() => scrollY);
  if (Math.abs(y1 - y0) > 1) fail(`the wheel scrolls the page behind the open search (${y0} → ${y1})`);
  await page.keyboard.press('Escape');
  if (await page.evaluate(() => document.getElementById('site-search').open)) await page.keyboard.press('Escape');
  await until(page, () => !document.getElementById('site-search').open);
  const y2 = await page.evaluate(() => scrollY);
  if (Math.abs(y2 - y0) > 1) fail(`after closing the search the page is at ${y2}, not ${y0}`);
});
for (const view of [desktop, phone]) {
  await journey(`gallery lightbox holds the page (${view.width}px)`, view, async (page, fail) => {
    await page.goto(url(GALLERY), { waitUntil: 'load' });
    const first = page.locator('.g-item__img').first();
    await first.scrollIntoViewIfNeeded();
    await page.evaluate(() => scrollBy(0, 120));
    await page.waitForTimeout(150);
    const y0 = await page.evaluate(() => scrollY);
    await first.focus();
    await page.keyboard.press('Enter');
    if (!(await until(page, () => document.querySelector('.g-box')?.open))) { fail('Enter on a picture does not open the lightbox'); return; }
    const sources = page.locator('.g-box__info .g-info__meta a[href^="https://doi.org/"]');
    if (!(await sources.count())) fail('the gallery omits the render sources');
    await page.mouse.move(view.width / 2, view.height / 2);
    await page.mouse.wheel(0, 500);
    await page.waitForTimeout(300);
    const y1 = await page.evaluate(() => scrollY);
    if (Math.abs(y1 - y0) > 1) fail(`the wheel scrolls the page behind the lightbox (${y0} → ${y1})`);
    await page.keyboard.press('Escape');
    if (!(await until(page, () => !document.querySelector('.g-box').open))) { fail('Escape does not close the lightbox'); return; }
    const y2 = await page.evaluate(() => scrollY);
    if (Math.abs(y2 - y0) > 1) fail(`after closing the lightbox the page is at ${y2}, not ${y0}`);
    if (!(await page.evaluate(() => document.activeElement === document.querySelector('.g-item__img')))) fail(`the focus is not back on the picture (it is on ${await focused(page)})`);
  });
}

// Measure to the first and last content boxes. Padding alone misses nested margins.
async function phoneSpacing(page, fail) {
  await page.goto(url(''));
  await fonts(page);
  for (const width of [320, 375, 393, 430]) {
    await page.setViewportSize({ width, height: phone.height });
    // WebKit can update the viewport a frame ahead of its media queries.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    const issues = await page.evaluate(() => {
      const issues = [];
      const sections = [
        ['#features', '.atlases-band__h', '.atlases-band__more'],
        ['#worldwide', '.worldwide__stats', '.voice'],
        ['#research', '#research-h', '.made-card__link'],
        ['#events', '#events-h', '.pulse__links'],
        ['#help', '.closing__card', '.closing__card'],
        ['.funders-sec', '#funders-h', '.funders'],
      ];
      for (const [selector, first, last] of sections) {
        const section = document.querySelector(selector);
        const box = section.getBoundingClientRect();
        const top = section.querySelector(first).getBoundingClientRect().top - box.top;
        const bottom = box.bottom - Math.max(...[...section.querySelectorAll(last)].map(el => el.getBoundingClientRect().bottom));
        if (Math.abs(top - 48) > 1 || Math.abs(bottom - 48) > 1) issues.push(selector + ' insets ' + [top, bottom]);
      }
      const cards = [...document.querySelectorAll('.closing__card')];
      for (const card of cards) {
        const heading = card.querySelector('h2 a').getBoundingClientRect();
        const actions = card.querySelector('.closing__shortcuts').getBoundingClientRect();
        if (Math.abs(actions.top - heading.bottom - 4) > 1 || Math.abs(actions.left - heading.left) > .5 ||
            heading.height < 43.9 || Math.abs(actions.height - 44) > .5) issues.push('support and citation spacing');
        const shortcuts = [...card.querySelectorAll('.closing__shortcuts a')];
        if (shortcuts.some(link => link.offsetHeight < 44)) issues.push('small closing link');
      }
      const support = cards[0].querySelector('.closing__shortcuts').getBoundingClientRect();
      const divider = cards[1].getBoundingClientRect().top;
      const cite = cards[1].querySelector('h2').getBoundingClientRect();
      if (Math.abs(divider - support.bottom - 24) > 1 || Math.abs(cite.top - divider - 25) > 1) issues.push('unequal space around divider');
      const citeTitle = cards[1].querySelector('h2 a');
      if (citeTitle.innerText.trim() !== 'Cite Lead-DBS' || citeTitle.firstElementChild.offsetWidth > 200) issues.push('citation heading spread apart');
      const catalogues = document.querySelectorAll('.atlases-card__link');
      const more = document.querySelector('.atlases-band__more').getBoundingClientRect();
      if (catalogues.length !== 3 || [...catalogues].some(a =>
        a.getBoundingClientRect().bottom > more.top - 16 || !a.querySelector('img')?.offsetWidth
      )) issues.push('catalogue previews or gap before the browse link');
      const links = [...document.querySelectorAll('#events a')].filter(el => el.offsetHeight);
      if (new Set(links.map(a => a.href)).size !== links.length) issues.push('duplicate news destination');
      const footer = document.querySelector('.voice__footer');
      if (footer.clientHeight > 60) issues.push('quote controls wrapped');
      return issues;
    });
    for (const issue of issues) fail(width + 'px ' + issue);
  }
  await page.goto(url('community/'));
  await fonts(page);
  const [title, lead, caption, heading, cards, links] = await page.evaluate(() =>
    ['.page-head h1', '.cm-hero__lead', '.cm-hero__photo figcaption', '#take-part', '.cm-sections .link-cards', '#follow-lead-dbs'].map(s => {
      const { top, bottom } = document.querySelector(s).getBoundingClientRect();
      return { top, bottom };
    }));
  if (Math.abs(lead.top - title.bottom - 16) > 1) fail('community intro has inconsistent spacing');
  const gap = heading.top - caption.bottom;
  if (Math.abs(gap - 48) > 1) fail('community photo to heading gap is ' + gap);
  if (links.top < cards.bottom) fail('external links separate the workshop photo from participation');
}
async function sectionLinks(page, fail) {
  for (const [path, selector] of [
    ['helpsupport/ask/#what-to-include', '#what-to-include'],
    [DOWNLOAD + '#install', '#install-h'],
    ['develop/#setup', '#setup-h'],
    [GALLERY + '#covers', '#covers h2'],
  ]) {
    await page.goto(url(path));
    await fonts(page);
    const visible = await until(page, (selector) => {
      const heading = document.querySelector(selector)?.getBoundingClientRect();
      const bar = document.querySelector('.site-header').getBoundingClientRect();
      return heading && heading.top >= bar.bottom + 12 && heading.bottom < innerHeight;
    }, selector);
    if (!visible) fail(`${path} does not reveal the heading below the navigation`);
  }
}
await journey('phone links reveal their section below the fixed header', phone, sectionLinks);
await journey('phone section spacing and reading order', phone, phoneSpacing);

await journey('phone news retires the workshop invitation with its event', phone, async (page, fail) => {
  await page.goto(url(''));
  const untilDate = await page.locator('.pulse-next [data-ev-until]').first().evaluateAll(nodes => nodes[0]?.dataset.evUntil);
  if (!untilDate) return; // A build made after the workshop already omitted the invitation.
  await page.clock.setFixedTime(new Date(Date.parse(untilDate) + 1000));
  await page.reload();
  if (await page.locator('.pulse-next [data-ev-until]:visible').count()) fail('expired invitation is visible');
  if (await page.locator('.pulse__row [data-ev-ends="' + untilDate + '"]:visible').count()) fail('expired workshop is visible');
  if (!await page.locator('.pulse-next__text').isVisible()) fail('release note disappeared with the event');
});

// Read the pixels rather than relying on a class or a scroll callback. The
// asynchronous renderer can deliver frames after the initiating gesture.
async function phoneMotion(page, fail) {
  await page.goto(url(''));
  await fonts(page);
  await page.locator('.story.is-live').waitFor();
  const reduced = await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const sketches = page.locator('.story__sketch');
  if (await sketches.count() !== 4) return fail('expected four illustrations');
  for (let i = 0; i < 4; i++) {
    const sketch = sketches.nth(i);
    const start = i ? await sketch.evaluate(el => Math.round(el.getBoundingClientRect().top + scrollY - innerHeight * 0.62)) : 0;
    // Wait until two readings in a row agree: a machine without a GPU (CI) needs far longer than a phone.
    const at = async y => {
      await page.evaluate(top => scrollTo({ top, behavior: 'instant' }), y);
      let last = null;
      for (let n = 0; n < 40; n++) {
        await page.waitForTimeout(180);
        const cells = await read();
        const total = cells.reduce((sum, value) => sum + value, 0);
        if (last && cells.reduce((sum, value, j) => sum + Math.abs(value - last[j]), 0) <= total * 0.002) return cells;
        last = cells;
      }
      return last;
    };
    const read = () => sketch.evaluate(el => {
        // Read a copy. Repeated readback from the live canvas itself can
        // change Chromium's rasterizer halfway through the comparison.
        const copy = document.createElement('canvas');
        copy.width = el.width;
        copy.height = el.height;
        const ctx = copy.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(el, 0, 0);
        const { width, height } = copy;
        const pixels = ctx.getImageData(0, 0, width, height).data;
        const cells = Array(64).fill(0);
        for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
          cells[Math.floor(y * 8 / height) * 8 + Math.floor(x * 8 / width)] += pixels[(y * width + x) * 4 + 3];
        }
        return cells;
      });
    const first = await at(start);
    const next = await at(start + (i ? 265 : 130));
    const settled = i ? null : await at(280);
    const back = await at(start);
    const delta = other => first.reduce((sum, value, j) => sum + Math.abs(other[j] - value), 0);
    const total = first.reduce((sum, value) => sum + value, 0);
    if (!total || !next.some(Boolean)) fail('missing drawing ' + i);
    if (reduced ? delta(next) > total * 0.02 : delta(next) < total * 0.05) fail('unexpected motion in chapter ' + i);
    if (settled && (reduced ? delta(settled) > total * 0.02 :
      settled.reduce((sum, v, j) => sum + Math.abs(v - next[j]), 0) < total * 0.05)) fail('unexpected localization reveal');
    if (delta(back) > total * 0.02) fail('scrolling back did not restore chapter ' + i);
  }
}
await journey('phone drawing tracks scroll in both directions', phone, phoneMotion, { motion: 'no-preference' });
await journey('phone reduced motion keeps drawings still', phone, phoneMotion);
await journey('phone scroll without worker drawing', phone, async (page, fail) => {
  await page.addInitScript(() => { window.Worker = undefined; });
  await phoneMotion(page, fail);
}, { motion: 'no-preference' });

// Check the actual illustration and its text, including backward scroll and rotation.
async function phoneStory(page, fail) {
  await page.goto(url(''));
  await fonts(page);
  await page.locator('.story.is-live').waitFor({ timeout: 5000 });
  const steps = page.locator('[data-story-step]');
  const stops = await steps.evaluateAll(nodes => nodes.map(n => n.offsetTop - nodes[0].offsetTop));
  if (stops.length !== 5 || stops.some((v, i) => i && v <= stops[i - 1])) return fail('chapters overlap');
  for (const i of [0, 1, 2, 3, 4, 3, 1, 0, 3]) {
    await page.evaluate(y => window.scrollTo({ top: y, behavior: 'instant' }), stops[i]);
    if (!await until(page, index => {
      const current = document.querySelectorAll('[data-story-step]')[index];
      const sketch = (index ? current : current.nextElementSibling).querySelector('.story__sketch');
      return sketch.offsetHeight > 0 && sketch.height !== 150 &&
        [...current.querySelectorAll('h1,h2,a')].every(el => {
          const r = el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
        });
    }, i)) return fail(`chapter ${i} or its links are obscured`);
    const moved = await steps.nth(i).evaluate(step => {
      const sketch = (step.matches('.story__step--first') ? step.nextElementSibling : step).querySelector('.story__sketch');
      const positions = () => [sketch, step.querySelector('.story__text')].map(el => el.getBoundingClientRect().top);
      const before = positions();
      scrollBy({ top: 80, behavior: 'instant' });
      return positions().every((y, j) => Math.abs(before[j] - y - 80) <= 1);
    });
    if (!moved) fail('illustration and text do not move together in chapter ' + i);
  }
  await page.evaluate(() => document.getElementById('features').scrollIntoView({ behavior: 'instant' }));
  if (!await until(page, () => document.querySelector('.story').getBoundingClientRect().bottom <= document.querySelector('.nav').offsetHeight + 1)) fail('drawing did not release');
  await page.evaluate(y => window.scrollTo({ top: y, behavior: 'instant' }), stops[3] + 80);
  await page.setViewportSize({ width: phone.height, height: phone.width });
  // Playwright's WebKit for Linux gives a turned phone a 180 x 83 px window: nothing to learn from that.
  if (!await until(page, width => innerWidth === width, phone.height)) return;
  if (!await until(page, () => document.querySelector('.story__still').offsetHeight > 0)) fail('landscape has no fallback');
  const headingVisible = () => {
    const box = document.querySelectorAll('[data-story-step] h2')[2].getBoundingClientRect();
    return box.top >= document.querySelector('.nav').offsetHeight && box.bottom < innerHeight;
  };
  if (!await until(page, headingVisible)) fail('lost the current chapter in landscape');
  await page.setViewportSize({ width: phone.width, height: phone.height });
  if (!await until(page, headingVisible)) fail('lost the current chapter after returning to portrait');
  if (!await until(page, () => document.querySelector('.story.is-live .story__sketch')?.offsetHeight > 0)) fail('portrait did not resume');
}
await journey('phone story scrolls both ways and survives rotation', phone, phoneStory, { motion: 'no-preference' });

await journey('swiping a render changes the picture and caption together', phone, async (page, fail) => {
  await page.goto(url(GALLERY + '#renders'));
  const links = page.locator('.g-wall--renders .g-item__img');
  await links.first().tap();
  const img = page.locator('.g-box__img');
  await img.evaluate(el => el.decode());
  const cdp = await page.context().newCDPSession(page);
  for (const i of [1, 0]) {
    const { x, y, width, height } = await page.locator('.g-box__stage').boundingBox();
    const touch = (type, fraction) => cdp.send('Input.dispatchTouchEvent', {
      type, touchPoints: fraction ? [{ x: x + width * fraction, y: y + height / 2 }] : []
    });
    await touch('touchStart', i ? 0.75 : 0.25);
    for (const f of [0.4, 0.5, 0.6, 0.75]) await touch('touchMove', i ? 1 - f : f);
    await touch('touchEnd');
    if (!await until(page, n => {
      const item = document.querySelectorAll('.g-wall--renders .g-item')[n];
      return document.querySelector('.g-box__img').src === item.querySelector('.g-item__img').href &&
        document.querySelector('.g-box__info').textContent === item.querySelector('.g-item__info').textContent;
    }, i)) return fail(`failed swipe to picture ${i}`);
  }
});

// Touch and motion rules (docs/design.md, "Motion and touch").
await journey('a dragged render follows the finger and springs back from a short drag', phone, async (page, fail) => {
  await page.goto(url(GALLERY + '#renders'));
  await page.locator('.g-wall--renders .g-item__img').first().tap();
  const img = page.locator('.g-box__img');
  await img.evaluate(el => el.decode());
  await page.waitForTimeout(300);
  const src = await img.getAttribute('src');
  const box = await img.boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: box.y + box.height / 2 }] });
  const mid = box.x + box.width / 2;
  await touch('touchStart', mid);
  for (const d of [10, 20, 40, 60]) { await touch('touchMove', mid - d); await page.waitForTimeout(30); }
  const moved = box.x - (await img.boundingBox()).x;
  if (moved < 45 || moved > 60) fail(`a 60px drag moved the picture ${moved.toFixed(0)}px`);
  await page.waitForTimeout(150);   // held still: no flick
  await touch('touchEnd');
  if (!await until(page, x => Math.abs(document.querySelector('.g-box__img').getBoundingClientRect().x - x) < 1, box.x)) fail('the picture did not return');
  if (await img.getAttribute('src') !== src) fail('a short, slow drag changed the picture');
}, { motion: 'no-preference' });
await journey('every control on a phone answers a press and takes a tap without delay', phone, async (page, fail) => {
  const cdp = await page.context().newCDPSession(page);
  for (const path of ['', GALLERY, DOWNLOAD, VIDEOS, 'news/', 'helpsupport/knowledge-base/lead-dbs-methods/', 'manual/installation/']) {
    await page.goto(url(path));
    await page.addStyleTag({ content: '*, ::before, ::after { transition: none !important; }' });
    await cdp.send('DOM.enable'); await cdp.send('CSS.enable'); await cdp.send('DOM.getDocument', { depth: 0 });
    const n = await page.evaluate(() => (window.controls = [...document.querySelectorAll('main :is(a[href], button, summary)')]
      .filter(el => el.getClientRects().length && !el.disabled)).length);
    for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 40))) {
      const { result } = await cdp.send('Runtime.evaluate', { expression: `window.controls[${i}]` });
      const { nodeId } = await cdp.send('DOM.requestNode', { objectId: result.objectId });
      const look = () => page.evaluate(k => { const c = getComputedStyle(window.controls[k]); return [c.opacity, c.scale, c.touchAction, window.controls[k].className]; }, i);
      const rest = await look();
      await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['active'] });
      const pressed = await look();
      if (rest[0] === pressed[0] && rest[1] === pressed[1]) fail(`${path || '/'}: no answer to a press on "${rest[3]}"`);
      if (rest[2] !== 'manipulation') fail(`${path || '/'}: touch-action ${rest[2]} on "${rest[3]}"`);
    }
  }
}, { motion: 'no-preference' });
await journey('a dialog closing under a tap turns around, and the page takes clicks at once', desktop, async (page, fail) => {
  await page.goto(url(GALLERY));
  const box = page.locator('.g-box');
  await page.locator('.g-item__img').first().click();
  await page.waitForTimeout(400);
  await page.locator('.g-box__close').click();
  if (await page.evaluate(() => Boolean(document.elementFromPoint(720, 450)?.closest('dialog')))) fail('the closing lightbox still takes clicks');
  await page.keyboard.press('Enter');   // the focus is back on the picture
  if (!await until(page, () => document.querySelector('.g-box').open)) fail('focus did not return to the picture');
  if (await box.evaluate(el => getComputedStyle(el).opacity) !== '1') fail('opened from the keyboard, the lightbox should not fade');
  await page.keyboard.press('Escape');
  if (await box.evaluate(el => getComputedStyle(el).display) !== 'none') fail('Escape should close it at once');
}, { motion: 'no-preference' });
await journey('search keeps its results while the next letter is looked up', desktop, async (page, fail) => {
  await page.goto(url(''));
  await page.keyboard.press('/');
  const input = page.locator('#site-search .search__input');
  await input.pressSequentially('elec', { delay: 30 });
  if (!await until(page, () => document.querySelectorAll('#site-search .search__results li').length > 3)) { fail('no results'); return; }
  await page.waitForTimeout(250);
  await page.evaluate(() => { const l = document.querySelector('#site-search .search__results'); window.least = 99;
    new MutationObserver(() => { window.least = Math.min(window.least, l.children.length); }).observe(l, { childList: true }); });
  await input.pressSequentially('trode', { delay: 60 });
  await page.waitForTimeout(400);
  if (await page.evaluate(() => window.least) === 0) fail('the list emptied between letters');
});
await journey('Copy keeps its width when it says Copied', desktop, async (page, fail) => {
  await page.goto(url('about/citing_leaddbs/'));
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const copy = page.locator('.cite-snip__copy:visible').first();
  const width = () => copy.evaluate(el => el.offsetWidth);
  const before = await width();
  await copy.click();
  if (!await until(page, () => document.querySelector('.cite-snip__copy [data-copy-label]').textContent === 'Copied')) fail('it does not say Copied');
  if (await width() !== before) fail(`it went from ${before} to ${await width()}px`);
});

// The home page as most visitors see it, with motion.
await journey('home with motion: the opening words and actions show at once', desktop, async (page, fail) => {
  await page.goto(url(''), { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
  const dim = await page.evaluate(() => {
    const seen = (el) => { let o = 1; for (let a = el; a; a = a.parentElement) o *= Number(getComputedStyle(a).opacity); return o; };
    return ['.story__step--first .story__lead', '.story__step--first .btn-row'].map((s) => [s, document.querySelector(s)]).filter(([, el]) => el && seen(el) < 0.99)
      .map(([s, el]) => `${s} at opacity ${seen(el).toFixed(2)}`);
  });
  for (const d of dim) fail(`500 ms after the page's HTML: ${d}`);
}, { motion: 'no-preference' });
const quoteAt = (page, index) => until(page, i => {
  const stage = document.querySelector('.voice__stage');
  return document.querySelectorAll('.voice__btn')[i].hasAttribute('aria-current') &&
    Math.abs(stage.children[i].getBoundingClientRect().left - stage.getBoundingClientRect().left) < 2;
}, index);
await journey('quote pager selects the requested researcher by mouse and keyboard', desktop, async (page, fail) => {
  await page.goto(url(''));
  await fonts(page);
  const pager = page.locator('.voice__btn');
  await pager.nth(2).click();
  if (!await quoteAt(page, 2)) fail('click did not select the third quote');
  await pager.first().press('Enter');
  if (!await quoteAt(page, 0)) fail('keyboard did not return to first quote');
}, { motion: 'no-preference' });
await journey('phone quotes stay put while the map loads and when tapped rapidly', phone, async (page, fail) => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/globe.bundle.*.js', async route => { await gate; await route.continue(); });
  await page.goto(url(''));
  await fonts(page);
  const panel = page.locator('[data-voice-rotator]');
  const y = () => panel.evaluate(el => el.getBoundingClientRect().top + scrollY);
  const before = await y();
  release();
  await panel.scrollIntoViewIfNeeded();
  await page.locator('[data-globe-pause]').waitFor({ state: 'visible', timeout: 5000 });
  if (Math.abs(await y() - before) > 1) fail('the late globe displaced the quote');
  const buttons = panel.locator('.voice__btn');
  const box = await buttons.first().boundingBox();
  if (box.width < 44 || box.height < 44) fail('small quote button');
  const stage = await panel.locator('.voice__stage').boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, fraction) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: fraction ? [{ x: stage.x + stage.width * fraction, y: stage.y + stage.height / 2 }] : []
  });
  await touch('touchStart', .9);
  for (const f of [.8, .65, .5, .35, .2, .1]) await touch('touchMove', f);
  await page.waitForTimeout(150);
  await touch('touchEnd');
  if (!await quoteAt(page, 1)) fail('swiping did not select the second quote');
  for (const i of [2, 0, 1, 3]) {
    await buttons.nth(i).tap();
    const dy = (await buttons.first().boundingBox()).y - box.y;
    if (Math.abs(dy) > 1) fail(`quote controls moved by ${dy}px after tap ${i}`);
  }
  if (!await quoteAt(page, 3)) fail('last tap did not win');
}, { motion: 'no-preference' });

await journey('phone figures follow a swipe and stay at rest afterward', phone, async (page, fail) => {
  await page.goto(url(''));
  const strip = page.locator('[data-made-strip]');
  await strip.scrollIntoViewIfNeeded();
  if (await strip.locator('li[aria-hidden]').count()) fail('phone contains a duplicate track');
  const box = await strip.boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, x) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: x ? [{ x, y: box.y + box.height / 2 }] : []
  });
  await touch('touchStart', 315);
  for (let x = 300; x >= 60; x -= 20) await touch('touchMove', x);
  await page.waitForTimeout(140);
  await touch('touchEnd');
  if (!await until(page, () => document.querySelector('[data-made-strip]').scrollLeft > 60)) fail('horizontal swipe did not move figures');
  await page.waitForTimeout(700);
  const position = await strip.evaluate(el => el.scrollLeft);
  await page.waitForTimeout(550);
  if (Math.abs(await strip.evaluate(el => el.scrollLeft) - position) > 1) fail('continued gliding without a gesture');
  const news = page.locator('.pulse__row');
  if (await news.evaluate(el => el.scrollWidth > el.clientWidth + 1)) fail('news requires a second sideways scroll');
}, { motion: 'no-preference' });

await journey('home with motion: the gallery strip has a pause button that stops it', desktop, async (page, fail) => {
  await page.goto(url(''), { waitUntil: 'load' });
  const strip = page.locator('[data-made-strip]');
  await strip.scrollIntoViewIfNeeded();
  const btn = page.locator('[data-made-strip-pause]');
  if (!(await until(page, () => { const b = document.querySelector('[data-made-strip-pause]'); return b && !b.hidden && b.checkVisibility(); }))) { fail('no visible pause button by the gallery strip'); return; }
  await page.mouse.move(0, 0);
  await page.evaluate(() => document.activeElement?.blur());
  // drifting is a transform, a reader's own scrolling is scrollLeft: read where the first figure is
  const at = () => strip.evaluate((el) => el.querySelector('li').getBoundingClientRect().left);
  const x0 = await at();
  await page.waitForTimeout(700);
  if (x0 === await at()) fail('gallery strip never moved before pause');
  await btn.click();
  if (await btn.getAttribute('aria-label') !== 'Play the gallery') fail('pause label did not change');
  await page.waitForTimeout(200);
  const a = await at();
  await page.waitForTimeout(900);
  if (a !== await at()) fail('the gallery strip still glides after pause');
  await btn.click();
  await page.mouse.move(0, 0);
  await btn.evaluate((b) => b.blur());
  await page.waitForTimeout(700);
  if (a === await at()) fail('gallery strip did not resume');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  if (!(await until(page, () => document.querySelector('[data-made-strip-pause]').hidden))) { fail('reduced motion leaves pause visible'); return; }
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  if (!(await until(page, () => !document.querySelector('[data-made-strip-pause]').hidden))) fail('Play control does not return');
  const stopped = await strip.evaluate((el) => el.scrollLeft);
  await page.waitForTimeout(700);
  if (stopped !== await strip.evaluate((el) => el.scrollLeft)) fail('preference change restarted glide');
}, { motion: 'no-preference' });

for (const [name, view] of [['phone', phone], ['desktop', desktop]]) {
  await manualJourney(`manual with blocked bundle on ${name}: chapters and landing sections still work`, view, async (page, fail) => {
    await page.route('**/manual.min.*.js', r => r.abort());
    await page.goto(url(MANUAL), { waitUntil: 'load' });
    const browse = page.getByText('Browse chapters', { exact: true });
    if (await browse.isVisible()) await browse.click();
    const deep = page.locator('.manual-nav__tree a[href$="/checking-the-coregistration/"]');
    await page.locator('.manual-nav__tree summary').filter({ hasText: 'Registration subchapters' }).click();
    if (!(await deep.isVisible())) fail('nested chapters are unavailable');
    if (!(await page.locator('.manual-start a[href$="/manual/installation/"]').isVisible())) fail('the first step is missing');
    if (name === 'phone') {
      await page.locator('.manual-toc-fold > summary').click();
      if (!(await page.locator('.manual-toc-fold a[href="#workflows"]').isVisible())) fail('fallback contents are unavailable');
    } else if (!(await page.locator('.manual-outline a[href="#workflows"]').isVisible())) {
      fail('desktop contents are unavailable');
    }
    await page.goto(url(MANUAL + 'installation/'));
    if (!(await page.getByRole('link', { name: 'Suggest an edit' }).isVisible())) fail('a chapter cannot be edited from its page');
  });
}

await manualJourney('desktop chapter rail and controls keep their positions', desktop, async (page, fail) => {
  let release;
  const held = new Promise(resolve => { release = resolve; });
  const bundle = /\/(?:main|manual)\.min\.[^/]+\.js$/;
  const holdBundle = async route => { await held; await route.continue(); };
  const registration = page.locator('.manual-nav__tree summary').filter({ hasText: 'Registration subchapters' });
  const chapter = page.locator('.manual-nav__tree').getByRole('link', { name: 'Surface reconstruction', exact: true });
  const search = page.locator('.manual-header__search');
  const normalisation = MANUAL + 'lead-dbs/step3-volume-registrations/normalization-of-images/';
  const position = async () => (await chapter.boundingBox())?.y;
  const compare = (before, after, message) => {
    if (before == null || after == null || Math.abs(before - after) > 1) fail(`${message}: ${before} → ${after}`);
  };
  try {
    await page.route(bundle, holdBundle);
    await page.goto(url(MANUAL + 'lead-dbs/step0-overview/'), { waitUntil: 'commit' });
    await chapter.waitFor();
    await manualFontsBeforeLoad(page);
    const beforeBundle = await position();
    const searchBefore = (await search.boundingBox())?.x;
    release();
    await page.locator('html.manual-ready').waitFor();
    compare(beforeBundle, await position(), 'the rail moved when the bundle initialized');
    compare(searchBefore, (await search.boundingBox())?.x, 'search moved when the theme control appeared');
    await page.unroute(bundle, holdBundle);

    await page.goto(url(normalisation));
    await fonts(page);
    const beforeNavigation = await position();
    await chapter.click();
    await page.waitForURL('**/step4-optional-surface-reconstruction/');
    await fonts(page);
    compare(beforeNavigation, await position(), 'the selected row moved when switching chapters');
    if (!(await registration.evaluate(summary => summary.parentElement.open))) fail('navigation lost the open branch');
  } finally {
    release();
  }
});

await manualJourney('the Manual landing stays in place when the bundle arrives', phone, async (page, fail) => {
  let release;
  const ready = new Promise(resolve => { release = resolve; });
  await page.route('**/manual.min.*.js', async route => {
    await ready;
    await route.continue();
  });
  try {
    await page.goto(url(MANUAL), { waitUntil: 'commit' });
    await page.locator('.manual-toc-fold > summary').waitFor();
    await manualFontsBeforeLoad(page);
    const before = await page.locator('#workflows').boundingBox();
    release();
    await page.locator('.manual-sections').waitFor();
    const after = await page.locator('#workflows').boundingBox();
    if (!before || !after || Math.abs(before.y - after.y) > 1) fail('workflows moved when the controls initialized');
  } finally {
    release();
  }
});

await manualJourney('manual skip link puts keyboard focus in the article', desktop, async (page, fail) => {
  await page.goto(url(MANUAL + 'installation/'));
  // The preview banner has one link before the skip link.
  for (let i = 0; i < 2 && !(await page.evaluate(() => document.activeElement.matches('.skip-link'))); i += 1) {
    await page.keyboard.press('Tab');
  }
  await page.keyboard.press('Enter');
  if (!(await until(page, () => document.activeElement === document.getElementById('manual-content')))) fail('Skip to content did not focus the article heading');
  await page.keyboard.press('Tab');
  if (await page.evaluate(() => document.activeElement.closest('.manual-nav') !== null)) fail('Tab entered the chapters after skipping them');
});

await manualJourney('manual outline scrolls its active item into view on short desktop windows', { ...desktop, height: 340 }, async (page, fail) => {
  await page.goto(url(MANUAL + 'installation/#useful-tools'));
  await fonts(page);
  if (!(await until(page, () => {
    const outline = document.querySelector('.manual-outline');
    const active = outline.querySelector('a[aria-current="location"][href="#useful-tools"]');
    return active && active.getBoundingClientRect().bottom <= outline.getBoundingClientRect().bottom + 1;
  }))) fail('the active section is missing or clipped by the outline');

  await page.evaluate(() => {
    document.querySelector('#normal-installation').scrollIntoView();
  });
  const outline = page.locator('.manual-outline');
  await page.waitForFunction(() => document.querySelector('.manual-outline a[aria-current="location"][href="#normal-installation"]'));
  const before = await outline.evaluate(el => {
    el.scrollTop = el.scrollHeight;
    return el.scrollTop;
  });
  await page.evaluate(() => scrollBy(0, 1));
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  if ((await outline.evaluate(el => el.scrollTop)) !== before) fail('article scrolling reset the independent outline scroll');
});

await manualJourney('the last section can become active at the end of a chapter', desktop, async (page, fail) => {
  await page.goto(url(MANUAL + 'installation/#useful-tools'));
  await fonts(page);
  await page.evaluate(() => scrollTo(0, document.scrollingElement.scrollHeight));
  if (!(await until(page, () => document.querySelector('.manual-outline a[aria-current="location"][href="#useful-tools"]') !== null))) {
    fail('the final heading never becomes current');
  }
});

const checkManualContents = async (page, fail) => {
  await page.goto(url(MANUAL));
  await page.locator('.manual-sections').click();
  const entries = await page.locator('#manual-contents a').evaluateAll(links => links.map(link => link.hash));
  if (entries.join(' ') !== '#start-here #workflows #help #research-use') fail('the landing outline differs from article order');
  await page.locator('#manual-contents a[href="#workflows"]').click();
  if (!(await until(page, () => {
    const heading = document.getElementById('workflows');
    return location.hash === '#workflows' && document.activeElement === heading &&
      heading.getBoundingClientRect().top >= document.querySelector('.manual-nav').getBoundingClientRect().bottom;
  }))) fail('the selected section is covered or did not receive focus');

  await page.goto(url(MANUAL + 'installation/#troubleshooting'));
  await page.locator('.manual-sections').click();
  const drawer = await page.locator('#manual-contents').boundingBox();
  if (!drawer || drawer.y + drawer.height > page.viewportSize().height + 1) fail('the contents drawer extends below the viewport');
  await page.keyboard.press('Escape');
  if (!(await until(page, () => document.activeElement.matches('.manual-sections')))) fail('Escape did not return focus to the contents button');
};
await manualJourney('manual contents drawer fits a short tablet and focuses its destination', { ...tablet, height: 340 }, checkManualContents);

for (const [name, view] of [['rail', desktop], ['drawer', phone]]) {
  await manualJourney(`manual ${name} leaves room below the last active chapter`, view, async (page, fail) => {
    await page.goto(url(MANUAL + 'appendix/using-slicer/sweet-sour-spot/'));
    if (view.mobile) await page.locator('.manual-menu').click();
    if (!(await until(page, (mobile) => {
      const box = document.querySelector(mobile ? '.manual-drawer__body' : '.manual-nav');
      const row = box.querySelector('[aria-current="page"]');
      return row && box.getBoundingClientRect().bottom - row.getBoundingClientRect().bottom >= 10;
    }, view.mobile))) fail('the active chapter is flush against the lower edge');
  });
}

await manualJourney('manual dark theme paints a matching page canvas and preview banner', desktop, async (page, fail) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(url(MANUAL));
  if (!await page.evaluate(() => {
    const color = (element) => getComputedStyle(element).backgroundColor;
    const root = document.documentElement;
    const banner = document.querySelector('.manual-header .preview-banner');
    return root.dataset.theme === 'dark' && color(root) === color(document.body) &&
      (!banner || color(banner) === color(document.querySelector('.manual-header__search')));
  })) fail('the viewport canvas or banner still uses the light preview color');
});

await manualJourney('manual breadcrumb contains all ancestors of a nested article', desktop, async (page, fail) => {
  await page.goto(url(MANUAL + 'lead-dbs/step5-optional-reconstruction-of-electrode-trajectories/determining-the-orientation-of-directional-leads/automatic-algorithm/'));
  const crumbs = await page.locator('.manual-crumbs a').allTextContents();
  if (crumbs.length !== 4 || crumbs[0] !== 'Manual') fail(`incomplete breadcrumb: ${crumbs.join(' / ')}`);
});
await manualJourney('manual rejected clipboard: explicit failure feedback', phone, async (page, fail) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) } }));
  await page.goto(url(MANUAL + 'installation/'), { waitUntil: 'load' });
  await page.locator('.manual-code__head [data-copy]').first().click();
  if (!(await until(page, () => /could not|couldn.t|unable|failed/i.test(document.querySelector('[role="status"]')?.textContent || '')))) fail('copy rejection has no feedback');
});

await journey('home initially reduced: restoring motion exposes a stopped Play control', desktop, async (page, fail) => {
  await page.goto(url(''), { waitUntil: 'load' });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  if (!(await until(page, () => { const b = document.querySelector('[data-made-strip-pause]'); return b && !b.hidden && b.getAttribute('aria-label') === 'Play the gallery'; }))) fail('initially reduced gallery strip has no stopped Play control');
});

// An address with a broken fragment must not stop the page's script.
for (const hash of ['#%', '#%E0%A4%A']) {
  await manualJourney(`manual at ${hash}: no script error, the Chapters button still opens`, phone, async (page, fail) => {
    await page.goto(url(MANUAL) + hash, { waitUntil: 'load' });
    const chapters = page.locator('.manual-menu');
    if (!(await until(page, () => document.querySelector('.manual-menu')?.checkVisibility()))) { fail('the Chapters button is not shown'); return; }
    await chapters.click();
    if (!(await until(page, () => document.getElementById('manual-drawer')?.open))) fail('the Chapters button does not open the chapters');
  });
}

// Without script.
await journey('a failed drawing bundle leaves the story readable', phone, async (page, fail) => {
  await page.route('**/js/story*.js', route => route.abort());
  await page.goto(url(''));
  if (!await page.locator('.story__still img').first().isVisible()) fail('drawing failed without revealing the stills');
});
await journey('without script: the home story shows its still fallbacks', phone, async (page, fail) => {
  await page.goto(url(''), { waitUntil: 'load' });
  if (!(await page.locator('.story__still img').first().isVisible())) fail('no visible story fallback picture without script');
}, { script: false });
await manualJourney('without script: the manual\'s chapters are on the page', phone, async (page, fail) => {
  await page.goto(url(MANUAL), { waitUntil: 'load' });
  await page.locator('.manual-nav__fold > summary').click();
  const n = await page.evaluate(() => [...document.querySelectorAll('.manual-nav a[href*="/manual/"], noscript ~ * a[href*="/manual/"]')].filter((a) => a.checkVisibility()).length);
  if (n < 10) fail(`only ${n} chapter links are visible without script`);
}, { script: false });
await journey('without script: the videos are links to their sites', desktop, async (page, fail) => {
  await page.goto(url(VIDEOS), { waitUntil: 'load' });
  const n = await page.evaluate(() => [...document.querySelectorAll('a.video-embed__start')].filter((a) => /^https:\/\/(www\.)?(youtube(-nocookie)?\.com|youtu\.be|vimeo\.com)\//.test(a.href) && a.checkVisibility()).length);
  if (!n) fail('no video is a visible link to its site without script');
}, { script: false });

// A short run in WebKit, Safari's engine: the parts most likely to differ between engines.
let wk = null;
try { wk = await webkit.launch(); } catch (error) { if (process.env.CI || !/Executable doesn't exist/.test(error.message)) throw error; console.log('skip WebKit smoke: executable missing'); }
if (wk) {
  await journey('WebKit: phone Methods index, references and figures', phone, phoneMethods, { engine: wk });
  await journey('WebKit: phone News keeps the current year visible', phone, phoneNews, { engine: wk });
  await journey('WebKit: phone atlas directory', phone, phoneAtlasHub, { engine: wk });
  await journey('WebKit: phone section links clear the fixed header', phone, sectionLinks, { engine: wk });
  await journey('WebKit: phone section spacing and reading order', phone, phoneSpacing, { engine: wk });
  await journey('WebKit: phone drawing tracks scroll in both directions', phone, phoneMotion, { motion: 'no-preference', engine: wk });
  await journey('WebKit: phone story scrolls both ways and survives rotation', phone, phoneStory, { motion: 'no-preference', engine: wk });
  await journey('WebKit: the phone menu opens and Escape closes it', phone, async (page, fail) => {
    await page.goto(url(''), { waitUntil: 'load' });
    await page.locator('[data-menu-open]').click();
    if (!(await until(page, () => document.getElementById('phone-menu')?.open))) { fail('the menu button does not open the sheet'); return; }
    if (!(await page.locator('#phone-menu .nav-row a').first().isVisible())) fail('the sheet\'s words are not visible');
    await page.keyboard.press('Escape');
    if (!(await until(page, () => !document.getElementById('phone-menu')?.open))) fail('Escape does not close the sheet');
  }, { engine: wk });
  await manualJourney('WebKit: the manual\'s Chapters open in a drawer', phone, async (page, fail) => {
    await page.goto(url(MANUAL), { waitUntil: 'load' });
    await page.locator('.manual-menu').click();
    if (!(await until(page, () => document.getElementById('manual-drawer')?.open))) { fail('the Chapters button does not open the drawer'); return; }
    if (!(await page.locator('#manual-drawer .manual-nav__row a').first().isVisible())) fail('the drawer shows no chapters');
    await page.keyboard.press('Escape');
    if (!(await until(page, () => !document.getElementById('manual-drawer').open))) fail('Escape does not close the drawer');
  }, { engine: wk });
  await manualJourney('WebKit: manual contents fit the viewport and focus their destination', phone, checkManualContents, { engine: wk });
  await manualJourney('WebKit: manual figures enlarge in place and remain dismissible', phone, async (page, fail) => {
    await page.goto(url(MANUAL + 'lead-dbs/step0-overview/'));
    const article = page.url();
    await page.locator('.img-figure .img-zoom').first().click();
    if (!(await until(page, () => document.getElementById('manual-image')?.open && document.querySelector('#manual-image img').naturalWidth > 0))) {
      fail('the figure did not load in a dialog'); return;
    }
    if (page.url() !== article) fail('zoom opened another document');
    const box = await page.locator('#manual-image').boundingBox();
    if (!box || box.y < 0 || box.y + box.height > page.viewportSize().height + 1) fail('viewer is clipped by the viewport');
    await page.getByRole('button', { name: 'Close image' }).click();
    if (!(await until(page, () => !document.getElementById('manual-image').open))) fail('the viewer could not be dismissed');
  }, { engine: wk });
  await journey('WebKit: the search opens and finds pages', desktop, async (page, fail) => {
    await page.goto(url(''), { waitUntil: 'load' });
    await page.locator('.nav [data-search-open]').click();
    if (!(await until(page, () => document.getElementById('site-search')?.open))) { fail('the search dialog does not open'); return; }
    await page.keyboard.type('atlas');
    if (!(await until(page, () => document.querySelectorAll('#site-search .search__results a.search__hit').length > 0))) fail('"atlas" lists no results');
  }, { engine: wk });
  await journey('WebKit: narrow phone actions and root menu lock', { width: 320, height: 667, mobile: true }, async (page, fail) => {
    for (const path of ['', DOWNLOAD, MANUAL, 'contact/', GALLERY]) {
      await page.goto(url(path), { waitUntil: 'load' });
      if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) fail(`${path}: horizontal page overflow`);
      const tiny = await page.locator('input:not([type="hidden"]), textarea, select').evaluateAll(els => els.filter(el => el.getClientRects().length && parseFloat(getComputedStyle(el).fontSize) < 16).length);
      if (tiny) fail(`${path}: input triggers iOS text zoom`);
    }
    await page.goto(url(''), { waitUntil: 'load' });
    await page.locator('[data-menu-open]').click();
    if (!(await until(page, () => document.getElementById('phone-menu')?.open))) { fail('phone menu did not open'); return; }
    const locked = await page.evaluate(() => getComputedStyle(document.documentElement).overflowY === 'hidden');
    if (!locked) fail('root scroller is unlocked while modal menu is open');
    await page.keyboard.press('Escape');
    if (await page.evaluate(() => getComputedStyle(document.documentElement).overflowY === 'hidden')) fail('root remains locked after Escape');
  }, { engine: wk });
  await wk.close();
}

await browser.close();
server.close();
for (const p of problems) console.log(p);
console.log(`${passed} journeys passed, ${problems.length} problems`);
process.exit(problems.length ? 1 : 0);
