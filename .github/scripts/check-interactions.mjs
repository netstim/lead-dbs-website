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

// a machine without a graphics card (CI) draws WebGL in software, which Chromium only does when asked
const args = ['--enable-unsafe-swiftshader'];
const browser = await chromium.launch(process.env.CHROME_PATH ? { args, executablePath: process.env.CHROME_PATH } : { args });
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
// the home page opens without its header: a scroll brings it, and with it the menu button
const past = async (page) => { await page.evaluate(() => scrollTo({ top: innerHeight * .3, behavior: 'instant' })); await page.waitForTimeout(350); };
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
  await past(page);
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
await journey('phone menu: Search closes the menu and opens the search', phone, async (page, fail) => {
  await page.goto(url('about/'), { waitUntil: 'load' });
  await page.locator('[data-menu-open]').click();
  await page.locator('#phone-menu [data-search-open]').click();
  if (!(await until(page, () => document.getElementById('site-search')?.open && !document.getElementById('phone-menu').open))) { fail('the search does not take the place of the menu'); return; }
  await page.waitForTimeout(200);
  if (!(await page.evaluate(() => document.activeElement?.matches('#site-search .search__input')))) fail(`the focus is not in the search box (it is on ${await focused(page)})`);
});
await journey('phone menu: the word opens the section, the arrow unfolds its pages', phone, async (page, fail) => {
  await page.goto(url(''));
  await past(page);
  await page.locator('[data-menu-open]').click();
  const rows = page.locator('#phone-menu .has-sub');
  const expected = await page.locator('.desktop-nav .has-sub .nav-link').evaluateAll(links => links.map(a => a.href));
  if (!expected.length || await rows.count() !== expected.length) fail('phone and desktop groups differ');
  for (const [index, href] of expected.entries()) {
    const row = rows.nth(index);
    if (await row.locator('.nav-link').evaluate(a => a.href) !== href) fail('the word does not lead to ' + href);
    const arrow = row.locator('.nav-group');
    const box = await arrow.boundingBox();
    if (box.width < 44 || box.height < 44) fail('the arrow is too small for a thumb');
    await arrow.tap();
    if (!await row.locator('.nav-sub__link').first().isVisible()) fail('the arrow does not unfold ' + href);
    await arrow.tap();
    if (await row.locator('.nav-sub__link').first().isVisible()) fail('the arrow does not fold ' + href);
  }
  await rows.first().locator('.nav-link').tap();
  await page.waitForURL(url(METHODS));
});

async function methodTiles(page, fail) {
  await page.goto(url(METHODS));
  await fonts(page);
  const issues = await page.evaluate(() => {
    const issues = [];
    const methods = [...document.querySelectorAll('.scenes > li')];
    if (methods.length !== 14) issues.push('methods missing');
    for (const method of methods) if (!method.querySelector('.scene__title') || method.querySelector('.scene__words').textContent.trim().length < 30) issues.push(method.id + ' is incomplete');
    // the picture that builds up has a state for each step, and each frame is as wide as the text or wider
    const stage = document.querySelector('.method__stage');
    if (stage.querySelectorAll('img').length !== stage.closest('.method').querySelectorAll('.scene').length) issues.push('not one state for each step');
    for (const frame of document.querySelectorAll('.method__frame')) if (frame.offsetWidth < Math.min(innerWidth - 48, 1280)) issues.push('a narrow frame');
    // old addresses and the site search lead to these anchors
    for (const id of ['single-patients', 'groups-of-patients', 'operating-theatre', 'tools', 'normalization', 'localization', 'stimulation',
      'visualization', 'connectivity', 'acpc', 'group', 'network-mapping', 'sem', 'lead-or', 'lead-group', 'lead-connectome', 'oss-dbs', 'lead-tutor'])
      if (!document.getElementById(id)) issues.push('no anchor #' + id);
    return issues;
  });
  issues.forEach(fail);
  await page.locator('#localization a').click();
  await page.waitForURL(url('manual/lead-dbs/step5-optional-reconstruction-of-electrode-trajectories/'));
}
await journey('Methods: the picture builds up once, then follows the pointer', desktop, async (page, fail) => {
  await page.goto(url(METHODS));
  const shown = () => page.evaluate(() => document.querySelectorAll('.method__stage img:not(.is-ahead)').length);
  await page.locator('.method__stage').scrollIntoViewIfNeeded();
  if (!await until(page, () => document.querySelector('.method--steps').dataset.step === '2')) fail('does not build up');
  if (!await until(page, () => !document.querySelector('.method--steps').dataset.step)) fail('does not come to rest');
  if (await shown() !== 4) fail('the whole picture should stay');
  await page.locator('#localization a').hover();
  if (await shown() !== 2) fail('the pointer on the second step should show two');
  await page.mouse.move(2, 2);
  if (await shown() !== 4) fail('the whole picture should come back');
}, { motion: 'no-preference' });
await journey('Methods: every method in sight, each a link', desktop, methodTiles);

async function phoneNews(page, fail) {
  await page.goto(url('news/'));
  await fonts(page);
  const pair = await page.evaluate(() => {
    const groups = [...document.querySelectorAll('.news-archive .year')];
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
  await page.evaluate(() => document.getElementById('catalogs').scrollIntoView({ behavior: 'instant' }));
  await until(page, () => [...document.querySelectorAll('#catalogs + .method img')].every(img => img.complete));
  const cards = page.locator('#catalogs + .method a');
  if (await cards.count() !== 3 || !await cards.evaluateAll(links => links.every(a =>
    a.getBoundingClientRect().bottom <= innerHeight && a.querySelector('img')?.naturalWidth &&
    parseInt(a.querySelector('.tile__count')?.textContent) > 0
  ))) fail('catalogues, previews and counts should be visible together');
  await cards.first().tap();
  await page.waitForURL(url(ATLASES));
}

await journey('phone Methods: every method in sight, each a link', phone, methodTiles);
await journey('phone News keeps the current year visible', phone, phoneNews);
await journey('phone atlas directory', phone, phoneAtlasHub);
for (const [what, part] of [['catalogues', '.tiles--swipe'], ['news and events', '.pulse']]) await journey(`phone: the ${what} on the home page are one row to swipe`, phone, async (page, fail) => {
  await page.goto(url(''));
  const row = page.locator(part);
  await row.scrollIntoViewIfNeeded();
  const [high, tops, next, wide] = await row.evaluate((el) => { const boxes = [...el.children].map((tile) => tile.getBoundingClientRect()); return [el.offsetHeight, new Set(boxes.map((box) => Math.round(box.top))).size, boxes[1].left, document.documentElement.scrollWidth > innerWidth]; });
  if (tops !== 1 || high > .5 * phone.height) fail(`${tops} rows, ${high} px high`);
  if (next > phone.width - 24) fail('the next one is out of sight');
  if (wide) fail('the page got wider');
  await row.evaluate((el) => el.scrollTo({ left: 1e4, behavior: 'instant' }));
  if (await row.evaluate((el) => el.lastElementChild.getBoundingClientRect().right > innerWidth)) fail('the last one cannot be seen whole');
});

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

for (const how of ['the "/" key', 'the link in the footer', 'the manual\'s button']) {
  await journey(`search: ${how} opens it, a query finds pages, Escape closes it`, desktop, async (page, fail) => {
    const inManual = how.includes('manual'), door = inManual ? '.nav [data-search-open]' : '.footer [data-search-open]';
    await page.goto(url(inManual ? MANUAL : ''), { waitUntil: 'load' });
    const dialog = page.locator('#site-search');
    const opener = page.locator(door);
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
    if (!(await until(page, () => document.querySelectorAll('#site-search .search__results a.search__hit').length > 0))) {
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
    const back = how.includes('/') ? '.nav__bar .site-logo' : door;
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

await journey('Download shows the button and the steps; the rest is a row each, which a link into it opens', phone, async (page, fail) => {
  await page.goto(url(DOWNLOAD));
  if (!await page.locator('[data-copy-text="lead dbs"]').isVisible()) fail('no button to copy the command');
  const rows = await page.locator('.dl-more details').evaluateAll((all) => all.map((row) => ({ id: row.id, open: row.open, lines: row.querySelectorAll('.dl-list > *').length })));
  if (rows.map(({ id }) => id).join() !== 'what-you-need,servers,releases') fail(`other rows than expected: ${rows.map(({ id }) => id)}`);
  for (const { id, open, lines } of rows) if (open || lines < 4) fail(`#${id} ${open ? 'is open before anyone asked' : `holds only ${lines} lines`}`);
  for (const [id, row] of [['what-you-need', 'what-you-need'], ['standalone-version', ''], ['lead-dbs-4', ''], ['releases', 'releases']]) {
    await page.goto(url('contact/'));
    await page.goto(url(`${DOWNLOAD}#${id}`));
    const there = await until(page, ([id, row]) => {
      const { top } = document.getElementById(id).getBoundingClientRect();
      return [...document.querySelectorAll('.dl-more details[open]')].map((open) => open.id).join() === row && top >= document.querySelector('.site-header').getBoundingClientRect().bottom && top < innerHeight - 40;
    }, [id, row]);
    if (!there) fail(`a link to #${id} does not open its row and show it`);
  }
});
await journey('Download on a phone sends the link to the computer; the ZIP stays a link', phone, async (page, fail) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)' });
    navigator.share = (what) => { window.shared = what; return Promise.resolve(); };
  });
  await page.goto(url(`${DOWNLOAD}#install`));
  await page.locator('.page-actions .btn--primary').click();
  const shared = await page.evaluate(() => window.shared);
  if (!shared?.url.endsWith(`/${DOWNLOAD}`)) fail(`it sends ${shared?.url}`);
  if (await page.locator('[data-dl-zip]').count() || !await page.locator('.dl-there').isVisible()) fail('the ZIP is still the button, or is gone');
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
    await past(page);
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
  await page.goto(url(MANUAL + 'installation/'), { waitUntil: 'load' });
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
    const first = page.locator('.g-wall--renders .g-item__img').first();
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
    if (!(await page.evaluate(() => document.activeElement === document.querySelector('.g-wall--renders .g-item__img')))) fail(`the focus is not back on the picture (it is on ${await focused(page)})`);
  });
}

// Every section of the home page starts with its name, the same distance after the one before it; the first one comes up under the drawing, which it covers in part.
async function phoneSpacing(page, fail) {
  await page.goto(url(''));
  await fonts(page);
  for (const width of [320, 375, 393, 430]) {
    await page.setViewportSize({ width, height: phone.height });
    // WebKit can update the viewport a frame ahead of its media queries.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    const issues = await page.evaluate(() => {
      const issues = [];
      const box = el => el.getBoundingClientRect();
      const sections = [...document.querySelectorAll('.home > .sec')];
      if (sections.length !== 7) issues.push(sections.length + ' sections');
      for (const [i, section] of sections.entries()) {
        const before = i ? sections[i - 1] : document.querySelector('.story');
        if ((i || !document.documentElement.classList.contains('story-live')) && Math.abs(box(section).top - box(before).bottom - 64) > 1) issues.push('section ' + i + ' stands ' + (box(section).top - box(before).bottom) + ' px after the one before');
        const head = section.querySelector('.sec__head');
        if (head && Math.abs(box(head).top - box(section).top) > 1) issues.push('section ' + i + ' does not start with its head');
        if (Math.max(...[...section.querySelectorAll('a, p, li')].filter(el => el.offsetHeight).map(el => box(el).bottom)) > box(section).bottom + 1) issues.push('section ' + i + ' overflows');
      }
      const tiles = document.querySelectorAll('.tiles a');
      if (tiles.length !== 3 || [...tiles].some(a => !a.querySelector('img')?.offsetWidth)) issues.push('catalogue previews');
      const links = [...document.querySelectorAll('#events a')].filter(el => el.offsetHeight);
      if (new Set(links.map(a => a.href)).size !== links.length) issues.push('duplicate news destination');
      return issues;
    });
    for (const issue of issues) fail(width + 'px ' + issue);
  }
  await page.goto(url('community/'));
  await fonts(page);
  const tops = await page.evaluate(() => ['.page-head h1', '.page-actions', '#next-event', '.ev-panel', '#ask', '#contribute', '#follow-lead-dbs'].map(s => {
    const { top, bottom } = document.querySelector(s).getBoundingClientRect();
    return { top, bottom };
  }));
  if (tops[1].top - tops[0].bottom < 16 || tops[1].top - tops[0].bottom > 32) fail(`the buttons of Community stand ${tops[1].top - tops[0].bottom} px under the title`);
  if (tops.some((box, i) => i && box.top < tops[i - 1].bottom)) fail('community sections overlap or stand in the wrong order');
  for (const width of [320, 360, 390, 402, 430, 820, 1200, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    if (await page.evaluate(() => {
      const range = document.createRange();
      const flyer = document.querySelector('.ev-panel__flyer')?.getBoundingClientRect();
      return flyer && [...document.querySelectorAll('.ev-panel h3, .ev-panel__when, .ev-panel__go')].some(el => {
        range.selectNodeContents(el);
        return [...range.getClientRects()].some(r => r.right > flyer.left && r.left < flyer.right && r.bottom > flyer.top && r.top < flyer.bottom);
      });
    })) fail('the flyer covers words of the next event at ' + width);
    const names = await page.evaluate(() => {
      const panel = document.querySelector('.cm-line').getBoundingClientRect(), boxes = [...document.querySelectorAll('.ws-map__label')].map((el) => el.getBoundingClientRect());
      // a label's words begin 4px inside its box
      if (boxes.some((b) => b.left + 4 < panel.left || b.right - 4 > panel.right || b.bottom > panel.bottom)) return 'cut off';
      return boxes.some((a, i) => boxes.slice(i + 1).some((b) => a.left < b.right - 4 && b.left < a.right - 4 && a.top < b.bottom - 4 && b.top < a.bottom - 4)) ? 'on top of each other' : '';
    });
    if (names) fail(`names on the map of the workshops are ${names} at ${width}`);
  }
  if (await page.locator('.cm .rows li a').count() < 4 || await page.locator('.cm-way').count() < 4 || await page.locator('.ws-map__city a').count() < 6) fail('the community sections are missing links');
  // the panel of the workshops leads to their page wherever it is pressed, a year on its map to that workshop
  const targets = await page.evaluate(() => {
    const panel = document.querySelector('.cm-line');
    panel.scrollIntoView({ block: 'center', behavior: 'instant' });
    const box = panel.getBoundingClientRect(), at = (x, y) => document.elementFromPoint(x, y)?.closest('a')?.getAttribute('href') || 'nothing';
    return { panel: [[.5, .06], [.35, .75], [.6, .6], [.05, .95]].map(([x, y]) => at(box.left + x * box.width, box.top + y * box.height)),
      years: [...panel.querySelectorAll('.ws-map__city a')].filter((a) => { const r = a.getBoundingClientRect(); return at(r.left + r.width / 2, r.top + r.height / 2) !== a.getAttribute('href'); }).length };
  });
  if (targets.panel.some((href) => !href.endsWith('/helpsupport/workshops/'))) fail(`the panel of the workshops leads to ${targets.panel}`);
  if (targets.years) fail(`${targets.years} years on the map cannot be pressed`);
  // pressed for real: while it is held down the link must not slip under the map
  const map = await page.locator('.cm-line').boundingBox(), here = page.url();
  await page.mouse.click(map.x + map.width * .35, map.y + map.height * .75);
  await page.waitForURL('**/helpsupport/workshops/', { timeout: 5000 }).catch(() => fail('a click on the map does not open the workshops'));
  await page.goto(here);
  // the drawing: it runs, or its still picture stands in for it
  if (!await until(page, () => document.querySelector('.page-head__art').matches('.is-drawn, .is-still'))) fail('the drawing neither starts nor shows its still picture');
  else if (await page.locator('.page-head__art.is-still').count() && !await page.locator('.page-head__art img').evaluate((img) => img.offsetWidth)) fail('the still picture of the drawing is hidden');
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

await journey('phone news retires the next event once it is over', phone, async (page, fail) => {
  await page.goto(url(''));
  const ends = await page.locator('.pulse [data-ev]').evaluateAll(nodes => nodes[0]?.dataset.evEnds);
  if (!ends) return; // no event was upcoming when the site was built
  await page.clock.setFixedTime(new Date(Date.parse(ends) + 1000));
  await page.reload();
  if (await page.locator('.pulse [data-ev-ends="' + ends + '"]:visible').count()) fail('the event that is over is visible');
  if (!await page.locator('.pulse-card:not([data-ev]):visible').count()) fail('the news disappeared with the event');
});

// The journey on the home page (assets/js/story.js). The section names the scene it shows (data-scene); what stands on the
// screen is read from a screenshot, so a blank or a stuck drawing is found.
const scene = (page, n) => until(page, (n) => document.querySelector('.story').dataset.scene === String(n), n);
// where a scene is at rest: in a wide window the place where its caption is in the middle, on a phone the one where it stands under the picture (lib/journey-stays.js)
const BESIDE = '(min-width: 64em), (min-width: 35em) and (orientation: landscape)';
const holds = (page) => page.evaluate((wide) => [...document.querySelectorAll('[data-story-step]')].map((step, i) => {
  if (!i) return 0;
  const text = step.querySelector('.story__text').getBoundingClientRect(), foot = document.querySelector('.nav').offsetHeight + Math.min(innerWidth, .54 * innerHeight);
  return Math.round(scrollY + (matchMedia(wide).matches ? (text.bottom + text.top - innerHeight) / 2 : text.top - foot - 24));
}), BESIDE);
const go = (page, top) => page.evaluate((top) => scrollTo({ top, behavior: 'instant' }), top);
// the light in an 8 x 8 grid over the window, without the words, as it arrives on the screen. A test browser whose screenshots
// leave out every WebGL canvas (some builds of WebKit) reads the drawing itself: a change of the theme's attribute makes it
// draw, and the same frame can be read
const shoots = new Map();
async function photographsWebGL(page) {
  const browser = page.context().browser();
  if (!shoots.has(browser)) {
    const probe = await browser.newPage();
    await probe.setContent('<body style="margin:0;background:#000"><canvas width="50" height="50" style="display:block"></canvas>');
    await probe.evaluate(() => { const gl = document.querySelector('canvas').getContext('webgl'); gl?.clearColor(1, 1, 1, 1); gl?.clear(gl.COLOR_BUFFER_BIT); });
    await probe.waitForTimeout(200);
    const shot = await probe.screenshot({ clip: { x: 0, y: 0, width: 50, height: 50 } });
    shoots.set(browser, await probe.evaluate(async (data) => {
      const image = Object.assign(new Image(), { src: data }), ctx = document.createElement('canvas').getContext('2d');
      await image.decode();
      ctx.drawImage(image, 0, 0);
      return ctx.getImageData(25, 25, 1, 1).data[0] > 200;
    }, 'data:image/png;base64,' + shot.toString('base64')));
    await probe.close();
  }
  return shoots.get(browser);
}
async function light(page) {
  const shot = await photographsWebGL(page) && await page.screenshot({ scale: 'css', style: '.story__text, .story__label, .site-header { visibility: hidden !important; }' });
  return page.evaluate(async (data) => {
    const { innerWidth: width, innerHeight: height } = window, canvas = Object.assign(document.createElement('canvas'), { width, height });
    const ctx = canvas.getContext('2d');   // not willReadFrequently: WebKit would copy nothing from a WebGL canvas
    ctx.fillRect(0, 0, width, height);
    if (data) {
      const image = Object.assign(new Image(), { src: data });
      await image.decode();
      ctx.drawImage(image, 0, 0);
    } else {
      document.documentElement.dataset.theme = String(document.documentElement.dataset.theme);
      await new Promise((resolve) => setTimeout(resolve));
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const drawing = document.querySelector('.story__stage canvas'), box = drawing.getBoundingClientRect();
      ctx.drawImage(drawing, box.left, box.top, box.width, box.height);
    }
    const pixels = ctx.getImageData(0, 0, width, height).data, cells = Array(64).fill(0);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) cells[Math.floor(y * 8 / height) * 8 + Math.floor(x * 8 / width)] += pixels[(y * width + x) * 4 + 2];
    return cells;
  }, shot && 'data:image/png;base64,' + shot.toString('base64'));
}
const sum = (cells) => cells.reduce((total, value) => total + value, 0);
const apart = (a, b) => sum(a.map((value, i) => Math.abs(value - b[i]))) / Math.max(1, sum(a), sum(b));
// a scene that has come to rest: three pictures in a row are alike (a machine without a graphics card needs far longer than a phone)
async function settled(page) {
  let last = await light(page), alike = 0;
  for (let n = 0; n < 60 && alike < 2; n++) {
    await page.waitForTimeout(300);
    const next = await light(page);
    alike = apart(last, next) < .004 ? alike + 1 : 0;
    last = next;
  }
  return last;
}
// where there is no WebGL at all the steps show their pictures, and there is no journey to follow
const drawn = (page) => page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl')));
const pictures = async (page, fail) => { if (!await until(page, () => document.querySelector('.story__still').offsetHeight > 0)) fail('neither the drawing nor its pictures show'); };
async function theJourney(page, fail) {
  await page.goto(url(''));
  await fonts(page);
  if (!await drawn(page)) return pictures(page, fail);
  if (!await page.locator('.story.is-live').waitFor({ timeout: 20000 }).then(() => true, () => false)) return fail('the drawing does not start');
  const still = await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const stops = await holds(page), seenBefore = [], beside = await page.evaluate((wide) => matchMedia(wide).matches, BESIDE);
  if (stops.length !== 5 || stops.some((y, i) => i && y <= stops[i - 1])) return fail('the steps are out of order: ' + stops);
  for (const i of [0, 1, 2, 3, 4, 2, 0]) {
    await go(page, stops[i]);
    if (!await scene(page, i)) return fail(`scene ${i} does not come (it is ${await page.locator('.story').getAttribute('data-scene')})`);
    const seen = await settled(page);
    if (sum(seen) < 20000) fail(`scene ${i} is blank`);
    if (seenBefore[i] && apart(seenBefore[i], seen) > (still ? .08 : .3)) fail(`scene ${i} is another one on the way back`);
    if (i && !seenBefore[i] && apart(seenBefore[i - 1], seen) < .3) fail(`scene ${i} looks like the one before`);
    seenBefore[i] = seen;
    const words = await page.locator('[data-story-step]').nth(i).evaluate((step, i) => {
      const text = step.querySelector('.story__text'), top = () => text.getBoundingClientRect().top, before = top();
      const covered = [...text.querySelectorAll('h1, h2, a')].some((el) => { const r = el.getBoundingClientRect(); return !el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); });
      // the title and its sentence are two blocks in one line: "Title. Sentence", with the space that --minify takes from between them
      const line = document.createRange(), title = text.querySelector('h2')?.firstChild, says = text.querySelector('.story__lead')?.firstChild;
      let joined = false;
      if (title && says) { line.selectNodeContents(title); const end = [...line.getClientRects()].at(-1); line.setStart(says, 0); line.setEnd(says, 1); const next = line.getBoundingClientRect(); joined = Math.abs(end.top - next.top) < 4 && next.left - end.right < .4 * parseFloat(getComputedStyle(title.parentElement).fontSize); }
      scrollBy({ top: 40, behavior: 'instant' });
      const moved = before - top(), { opacity } = getComputedStyle(text);
      scrollBy({ top: -40, behavior: 'instant' });
      return { covered, joined, moved, opacity };
    }, i);
    if (words.joined) fail(`no space between the title and the sentence of step ${i}`);
    if (words.covered) fail(`the words of step ${i} are covered`);
    if (words.opacity !== '1') fail(`the words of step ${i} are faded where they are read (${words.opacity})`);
    // in a wide window the last caption waits for the whole brain; every other one scrolls with the page
    if (!(beside && i === 4) && Math.abs(words.moved - 40) > 1) fail(`the words of step ${i} do not scroll with the page (${words.moved} px)`);
    if (still && apart(seen, await settled(page)) > .08) fail(`scene ${i} moves although the reader wants no motion`);
  }
  await page.evaluate(() => document.getElementById('atlases-h').scrollIntoView({ behavior: 'instant' }));
  // on a phone the lower part of the drawing is empty: its picture ends above the captions
  if (!await until(page, (wide) => { const box = document.querySelector('.story__stage').getBoundingClientRect(); return (matchMedia(wide).matches ? box.bottom : box.top + document.querySelector('.nav').offsetHeight + Math.min(innerWidth, .54 * innerHeight)) < innerHeight / 2; }, BESIDE)) fail('the drawing does not scroll away at its end');
}
await journey('phone: the pictures of the journey come with the scroll, forwards and back', phone, theJourney, { motion: 'no-preference' });
await journey('phone: the pictures of the journey stand still without motion', phone, theJourney);
// On a phone the browser holds the drawing (CSS sticky, no script moves it): wherever the page goes, it covers the window until the journey is over.
// While a caption is read its scene nearly rests, and at the end the whole brain stands there again.
async function standingCanvas(page, fail) {
  await page.goto(url(''));
  await fonts(page);
  if (!await drawn(page)) return pictures(page, fail);
  if (!await page.locator('.story.is-live').waitFor({ timeout: 20000 }).then(() => true, () => false)) return fail('the drawing does not start');
  const { length, high } = await page.evaluate(() => ({ length: document.querySelector('.story').offsetHeight - document.querySelector('.story__stage').offsetHeight, high: innerHeight }));
  if (length > 3 * high) fail(`the drawing holds the page for ${(length / high).toFixed(1)} windows`);
  for (const y of [0, 90, 400, 1300, length, 700, length - 60, 40]) {
    await go(page, y);
    const [top, bottom, moved] = await page.evaluate(() => { const canvas = document.querySelector('.story__stage canvas'), box = canvas.getBoundingClientRect(); return [box.top, box.bottom - innerHeight, canvas.style.transform]; });
    if (Math.abs(top) > 1 || bottom < -1 || moved) fail(`${y} px down the drawing does not stand still over the window (${top}, ${bottom}, ${moved})`);
  }
  const read = (await holds(page))[2];
  await go(page, read - 30);
  if (!await scene(page, 2)) return fail('scene 2 does not come');
  const before = await settled(page);
  await go(page, read + 10);
  const drift = apart(before, await settled(page));
  if (drift > .2) fail(`the picture changes while its caption is read (${drift.toFixed(3)})`);
  await go(page, length);
  if (!await scene(page, 5)) return fail('the brain does not come back at the end');
  const whole = await settled(page), rows = Array.from({ length: 8 }, (_, y) => sum(whole.slice(8 * y, 8 * y + 8)));
  if (sum(whole) < 20000 || sum(rows.slice(5)) > .6 * sum(whole)) fail('the brain is not whole at the end');
  const next = await page.locator('#atlases-h').boundingBox();
  if (next.y < .5 * high || next.y > high) fail(`the next section stands ${Math.round(next.y)} px down, not under the brain`);
}
await journey('phone: the opening shows its buttons and the news on the first screen, and the news leads to its post', phone, async (page, fail) => {
  await page.goto(url(''));
  await fonts(page);
  const line = page.locator('.story__news'), box = await line.boundingBox();
  if (!box || box.y + box.height > phone.height) return fail(`the news stands ${Math.round(box?.y)} px down`);
  if (box.height < 44) fail('the news is hard to press');
  if (!/^New\s+Lead-DBS \d/.test(await line.innerText())) fail(`it says ${await line.innerText()}`);
  await line.click();
  if (!await until(page, () => /Lead-DBS \d/.test(document.querySelector('h1')?.textContent || '') && !document.querySelector('.story'))) fail('it does not lead to the release');
});
await journey('phone: the drawing stands under the header until the brain is whole again', phone, standingCanvas, { motion: 'no-preference' });
await journey('desktop: the journey plays beside its words', desktop, theJourney, { motion: 'no-preference' });
// In a wide window the drawing holds the page for less than three windows, and the picture changes with every part of the way:
// no stretch where the page scrolls and nothing happens (until December 2026 there were four, over five windows).
await journey('desktop: the journey is short and never stands still under the scroll', desktop, async (page, fail) => {
  await page.goto(url(''));
  await fonts(page);
  if (!await drawn(page)) return;
  if (!await page.locator('.story.is-live').waitFor({ timeout: 20000 }).then(() => true, () => false)) return fail('the drawing does not start');
  const long = await page.evaluate(() => document.querySelector('.story').offsetHeight - document.querySelector('.story__stage').offsetHeight), high = await page.evaluate(() => innerHeight);
  if (long > 3 * high) fail(`the drawing holds the page for ${(long / high).toFixed(1)} windows`);
  let before = await settled(page);
  for (let y = 0; y + .2 * high <= long; y += .2 * high) {
    await go(page, Math.round(y + .2 * high));
    const now = await settled(page), changed = apart(before, now);
    if (changed < .18) fail(`between ${Math.round(y)} and ${Math.round(y + .2 * high)} px the picture hardly changes (${changed.toFixed(3)})`);
    before = now;
  }
  // before the page goes on, the whole brain stands where it stood at the start, beside the last caption, which then leaves with it
  await go(page, long);
  if (!await scene(page, 5)) return fail('the brain does not come back at the end');
  const whole = await settled(page), caption = () => page.evaluate(() => { const box = [...document.querySelectorAll('.story__text')].at(-1).getBoundingClientRect(); return { middle: (box.top + box.bottom) / 2, seen: getComputedStyle([...document.querySelectorAll('.story__text')].at(-1)).opacity }; });
  const waits = await caption();
  if (sum(whole) < 20000 || sum(whole.slice(0, 8)) > .02 * sum(whole)) fail('the brain is not whole at the end');
  if (Math.abs(waits.middle - high / 2) > 2 || waits.seen !== '1') fail(`the last caption does not wait beside the brain (${JSON.stringify(waits)})`);
  await go(page, long + 100);
  if (Math.abs(waits.middle - (await caption()).middle - 100) > 2) fail('the last caption does not leave with the brain');
  await go(page, 0);
  if (!await scene(page, 0)) return fail('the opening does not come back');
  const opening = await settled(page), column = (cells) => Array.from({ length: 8 }, (_, x) => sum(cells.filter((_, i) => i % 8 === x))), middle = (cells) => column(cells).reduce((total, light, x) => total + light * x, 0) / sum(cells);
  if (Math.abs(middle(opening) - middle(whole)) > .6) fail(`the brain lands ${(middle(whole) - middle(opening)).toFixed(1)} eighths of the window beside where it started`);
}, { motion: 'no-preference' });

// Every drawing in dots can be seen in both themes. A pixel brighter than its opacity allows is no valid one: some browsers show
// it, macOS shows black. The dark theme was drawn like that until December 2026: a Mac showed an empty page where the checks,
// which run without a window, saw a brain.
async function visibleDrawings(page, fail) {
  await page.addInitScript(() => {
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (kind, options) { return getContext.call(this, kind, kind === 'webgl' ? { ...options, preserveDrawingBuffer: true } : options); };
  });
  for (const theme of ['dark', 'light']) {   // light on paper alone, but the drawings know both
    for (const [path, part] of [['', '.story__stage canvas'], ['', '[data-globe]'],
      ['community/', '.page-head__art canvas'], [DOWNLOAD, '.page-head__art canvas']]) {
      await page.goto(url(path));
      if (!await drawn(page)) return;
      await page.evaluate((theme) => { document.documentElement.dataset.theme = theme; }, theme);
      await page.locator(part).scrollIntoViewIfNeeded();
      const pixels = () => page.locator(part).evaluate((canvas) => {
        const gl = canvas.getContext('webgl'), { drawingBufferWidth: width, drawingBufferHeight: height } = gl, all = new Uint8Array(width * height * 4);
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, all);
        let drawn = 0, invalid = 0;
        for (let i = 0; i < all.length; i += 4) {
          const light = Math.max(all[i], all[i + 1], all[i + 2]);
          if (light > 24 || all[i + 3] > 24) drawn++;
          if (light > all[i + 3] + 2) invalid++;
        }
        return { drawn: drawn / (width * height), invalid };
      });
      let seen = await pixels();
      for (let n = 0; n < 40 && seen.drawn < .01; n++) { await page.waitForTimeout(300); seen = await pixels(); }
      if (seen.drawn < .01) fail(`/${path} ${part}: nothing is drawn in the ${theme} theme`);
      else if (seen.invalid) fail(`/${path} ${part}: ${seen.invalid} pixels are brighter than their opacity in the ${theme} theme`);
    }
  }
}
await journey('every drawing can be seen, dark and light', desktop, visibleDrawings, { motion: 'no-preference' });

async function turnedPhone(page, fail) {
  await page.goto(url(''));
  await fonts(page);
  if (!await drawn(page)) return pictures(page, fail);
  await page.locator('.story.is-live').waitFor({ timeout: 20000 });
  await go(page, (await holds(page))[3]);
  if (!await scene(page, 3)) return fail('scene 3 does not come');
  const visible = () => {
    const box = document.querySelectorAll('[data-story-step] h2')[2].getBoundingClientRect();
    return document.querySelector('.story').dataset.scene === '3' && box.top >= document.querySelector('.nav').offsetHeight && box.bottom < innerHeight;
  };
  // a phone may report a turn in two steps, the width before the height
  const turn = async (width, height) => { await page.setViewportSize({ width, height: width }); await page.waitForTimeout(80); await page.setViewportSize({ width, height }); };
  await turn(phone.height, phone.width);
  // Playwright's WebKit for Linux gives a turned phone a 180 x 83 px window: nothing to learn from that.
  if (!await until(page, (width) => innerWidth === width, phone.height)) return;
  if (!await until(page, visible)) fail('a phone turned on its side loses the scene');
  await turn(phone.width, phone.height);
  if (!await until(page, visible)) fail('a phone turned back loses the scene');
  const dead = await page.evaluate(() => [...document.querySelectorAll('.story__text')].filter((text) => { const { opacity, pointerEvents } = getComputedStyle(text); return text.getBoundingClientRect().top > innerHeight * .75 && (opacity !== '1' || pointerEvents === 'none'); }).length);
  if (dead) fail(`${dead} captions still to come are faded or cannot be tapped after the turn`);
}
await journey('a turned phone keeps the scene of the journey', phone, turnedPhone, { motion: 'no-preference' });
await journey('without WebGL the journey shows its pictures', phone, async (page, fail) => {
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  await page.goto(url(''));
  if (!await until(page, () => document.querySelector('.story__still')?.offsetHeight > 0 && !document.querySelector('.story__stage').offsetHeight)) fail('no picture beside the first step');
});

// the lightbox shows the small picture first (lib/enlarge.js): the first render's large one has replaced it
const largeRender = (page) => until(page, () => { const img = document.querySelector('.g-box__img'); return img.complete && img.src === document.querySelector('.g-wall--renders .g-item__img').href; });
await journey('swiping a render changes the picture and caption together', phone, async (page, fail) => {
  await page.goto(url(GALLERY + '#renders'));
  const links = page.locator('.g-wall--renders .g-item__img');
  await links.first().tap();
  await largeRender(page);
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
  await largeRender(page);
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
await journey('Copy is an icon, says Copied to a screen reader and keeps its width', desktop, async (page, fail) => {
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
    return ['.story__step--first h1', '.story__step--first .btn-row'].map((s) => [s, document.querySelector(s)]).filter(([, el]) => el && seen(el) < 0.99)
      .map(([s, el]) => `${s} at opacity ${seen(el).toFixed(2)}`);
  });
  for (const d of dim) fail(`500 ms after the page's HTML: ${d}`);
}, { motion: 'no-preference' });
// What researchers say: one quote at a time in a panel under the figures beside the globe, each whole, in a panel that keeps its height.
await journey('every quote fits its panel, with its name and logo', desktop, async (page, fail) => {
  await page.goto(url(''));
  await fonts(page);
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const quotes = await page.evaluate(() => [...document.querySelectorAll('.voice')].map((voice) => {
      const panel = (matchMedia('(min-width: 64em)').matches ? voice.closest('.voices') : voice).getBoundingClientRect(), button = document.querySelector('[data-quotes-pause] svg').getBoundingClientRect();
      const words = document.createRange(); words.selectNodeContents(voice.querySelector('blockquote'));
      const parts = [words, voice.querySelector('b'), voice.querySelector('.inst-logo')].map((part) => part.getBoundingClientRect());
      return { whole: parts.every((box) => box.left >= panel.left + 16 && box.right <= panel.right - 16 && box.top >= panel.top + 16 && box.bottom <= panel.bottom - 16 && box.width > 20),
        under: parts[1].top >= parts[0].bottom && parts[2].top >= parts[0].bottom, clear: [...words.getClientRects()].every((line) => line.right < button.left || line.top > button.bottom) };
    }));
    if (quotes.length < 2) fail(`${width}px: ${quotes.length} quotes`);
    if (quotes.some((quote) => !quote.whole || !quote.under)) fail(`${width}px: a quote is cut off, or its name and logo do not stand under it`);
    if (quotes.some((quote) => !quote.clear)) fail(`${width}px: a quote runs under the round button`);
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) fail(`${width}px: the page is wider than the window`);
  }
});
await journey('phone: the quotes are cards to swipe, the next one in sight, and hold still', phone, async (page, fail) => {
  await page.goto(url(''));
  const row = page.locator('.voices__row');
  await row.scrollIntoViewIfNeeded();
  const look = () => page.evaluate(() => [...document.querySelectorAll('.voice')].map((voice) => { const { left, right } = voice.getBoundingClientRect(); return right > 24 && left < innerWidth - 24 ? 1 : 0; }).join(''));
  if (await look() !== '110000') fail(`first in sight: ${await look()}`);
  if (await page.locator('[data-quotes-pause]').isVisible()) fail('a button where nothing moves by itself');
  await row.evaluate((el) => el.scrollBy({ left: 300, behavior: 'instant' }));
  await page.waitForTimeout(500);
  const edge = await page.evaluate(() => Math.min(...[...document.querySelectorAll('.voice')].map((voice) => Math.abs(voice.getBoundingClientRect().left - document.querySelector('#worldwide-h').getBoundingClientRect().left))));
  if (edge > 2) fail(`a swipe ends ${Math.round(edge)} px beside the edge of the page`);
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) fail('the page got wider');
}, { motion: 'no-preference' });
const said = () => [...document.querySelectorAll('.voice')].flatMap((voice, i) => (getComputedStyle(voice).visibility === 'visible' ? [i] : [])).join();
await journey('the quotes take turns, hold under the mouse and stop at the button', desktop, async (page, fail) => {
  await page.clock.install();
  await page.goto(url(''));
  await page.locator('[data-quotes]').scrollIntoViewIfNeeded();
  await page.mouse.move(2, 2);
  const after = async (ms) => { await page.waitForTimeout(300); await page.clock.runFor(ms); await page.waitForTimeout(500); return page.evaluate(said); };
  if (await after(100) !== '0') fail('the first quote does not stand first');
  if (await after(7500) !== '1') fail('no second quote after seven seconds');
  await page.locator('[data-quotes] .voice').nth(1).hover({ force: true, position: { x: 40, y: 40 } });
  if (await after(20000) !== '1') fail('they go on under the mouse');
  await page.locator('[data-quotes-pause]').click();
  if (await page.locator('[data-quotes-pause]').getAttribute('aria-label') !== 'Play the quotes') fail('the button does not say what it does next');
  await page.mouse.move(2, 2);
  if (await after(20000) !== '1') fail('they go on after a press on the button');
  await page.locator('[data-quotes-pause]').click();
  if (await after(100) !== '2') fail('a second press does not bring the next one');
  await page.mouse.move(2, 2);
  if (await after(28500) !== '0') fail('they do not go on, or do not start again after the last');
}, { motion: 'no-preference' });
await journey('with reduced motion the quotes stand', desktop, async (page, fail) => {
  await page.clock.install();
  await page.goto(url(''));
  await page.locator('[data-quotes]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.clock.runFor(20000);
  await page.waitForTimeout(500);
  if (await page.evaluate(said) !== '0') fail('they move');
});
await journey('phone: the late globe does not displace the quotes', phone, async (page, fail) => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/data/globe.*.json', async route => { await gate; await route.continue(); });
  await page.goto(url(''));
  await fonts(page);
  const y = () => page.locator('.voices').evaluate(el => el.getBoundingClientRect().top + scrollY);
  const before = await y();
  release();
  await page.locator('#worldwide').scrollIntoViewIfNeeded();
  if (!await until(page, () => !document.querySelector('[data-globe-pause]').disabled)) fail('the globe does not start');
  if (Math.abs(await y() - before) > 1) fail('the late globe displaced the quotes');
}, { motion: 'no-preference' });
await journey('the quotes lead to all of them, open and from the first', phone, async (page, fail) => {
  await page.goto(url(''));
  await page.locator('a[href$="#all-quotes"]').click();
  if (!await until(page, () => document.querySelector('.qwall__more')?.open)) return fail('the quotes stay folded');
  const top = await page.evaluate(() => document.querySelector('.qwall blockquote').getBoundingClientRect().top - document.querySelector('.site-header').getBoundingClientRect().bottom);
  if (top < 0 || top > 200) fail(`the first quote stands ${Math.round(top)} px under the header`);
});
// A logo is a stencil (institution-logo.html): neither blank nor a plain block, and named or beside the name.
async function logos(page, fail) {
  for (const path of ['', 'about/', 'about/publications/']) {
    await page.goto(url(path));
    const found = await page.evaluate(() => Promise.all([...document.querySelectorAll('.inst-logo')].map(async (logo) => {
      const style = getComputedStyle(logo), file = (style.maskImage || style.webkitMaskImage).match(/url\("?([^")]+)/)?.[1], image = new Image();
      image.src = file;
      await image.decode().catch(() => {});
      const name = `${logo.getAttribute('aria-label') || ''} ${file?.split('/').pop()}`, canvas = Object.assign(document.createElement('canvas'), { width: 200, height: 100 }), ctx = canvas.getContext('2d');
      if (!image.naturalWidth) return `${name}: no picture`;
      ctx.drawImage(image, 0, 0, 200, 100);
      const pixels = ctx.getImageData(0, 0, 200, 100).data, dark = Array.from({ length: 20000 }, (_, i) => pixels[i * 4 + 3]).filter((alpha) => alpha > 128).length / 20000;
      if (dark < .04 || dark > .7) return `${name}: ${Math.round(100 * dark)} % of it is filled`;
      return logo.getAttribute('role') === 'img' ? !logo.getAttribute('aria-label') && `${name}: no name` : !logo.ariaHidden && `${name}: neither named nor hidden`;
    })));
    if (found.length < 5) fail(`${path || 'home'}: ${found.length} logos`);
    for (const what of found.filter(Boolean)) fail(`${path || 'home'}: ${what}`);
  }
}
await journey('the logos of institutions are drawn, in one colour', desktop, logos);

// The journal covers on the home page: one photograph, and all of it leads to the covers in the gallery.
await journey('the photograph of the covers leads to all of them', phone, async (page, fail) => {
  await page.goto(url(''));
  const picture = page.locator('.made__row');
  await picture.scrollIntoViewIfNeeded();
  if (!await until(page, () => { const img = document.querySelector('.made__row'); return img.complete && img.naturalWidth > 0; })) fail('the picture does not load');
  const box = await picture.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForURL('**/gallery/#covers').catch(() => fail('a press on it does not open the covers'));
});

// The funders' logos pass by on a phone, hold under a finger and can be pulled; a wide window and reduced motion have them standing (main/funders.js).
await journey('phone: the logos of the funders pass by and hold under a finger', phone, async (page, fail) => {
  await page.goto(url(''));
  await page.locator('.funders').scrollIntoViewIfNeeded();
  const at = () => page.evaluate(() => Math.round(document.querySelector('.funders li').getBoundingClientRect().left)), wait = (ms) => page.waitForTimeout(ms);
  await wait(500);
  const first = await at(); await wait(900);
  if (Math.abs(await at() - first) < 8) fail('they stand');
  const box = await page.locator('.funders__row').boundingBox(), y = box.y + box.height / 2;
  await page.mouse.move(300, y); await page.mouse.down(); await wait(80);
  const held = await at(); await wait(600);
  if (Math.abs(await at() - held) > 1) fail('they do not hold under a finger');
  await page.mouse.move(220, y, { steps: 6 });
  if (Math.abs(held - await at() - 80) > 3) fail(`pulled 80 px they moved ${held - await at()}`);
  await page.mouse.up();
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) fail('the page got wider');
}, { motion: 'no-preference' });
await journey('phone: without motion the logos of the funders stand', phone, async (page, fail) => {
  await page.goto(url(''));
  if (await page.locator('.funders ul').count() !== 1 || await page.evaluate(() => { const row = document.querySelector('.funders__row'); return row.scrollWidth <= row.clientWidth; })) fail('no row to scroll by hand');
});

// The drawings move only with the reader (lib/hand.js, globe.js).
const pull = async (page, x, y, by, { hold = 0 } = {}) => {
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) { await page.mouse.move(x + by * i / 10, y); await page.waitForTimeout(12); }
  if (hold) await page.waitForTimeout(hold);
  await page.mouse.up();
};
// a flick: ten moves 12 ms apart by their own clock, however slowly this machine takes them in
const flick = async (page, x, y, by) => {
  const cdp = await page.context().newCDPSession(page), start = Date.now() / 1000;
  const send = (type, i) => cdp.send('Input.dispatchMouseEvent', { type, x: x + by * Math.min(i, 10) / 10, y, button: 'left', buttons: i > 10 ? 0 : 1, clickCount: 1, timestamp: start + i * .012 });
  await Promise.all([send('mousePressed', 0), ...Array.from({ length: 10 }, (_, i) => send('mouseMoved', i + 1)), send('mouseReleased', 11)]);
};
const globeSays = (page) => page.evaluate(() => ['total', 'countries', 'studies', 'now'].map((name) => document.querySelector(`[data-globe-${name}]`).textContent).join(' · '));
await journey('the globe replays the downloads once, pauses, and answers a finger', phone, async (page, fail) => {
  await page.goto(url(''), { waitUntil: 'load' });
  const end = await globeSays(page), canvas = page.locator('[data-globe]'), button = page.locator('[data-globe-pause]');
  await canvas.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  if (!(await until(page, () => document.querySelector('[data-globe-pause]').getAttribute('aria-label') === 'Pause the globe'))) { fail('it does not play'); return; }
  if (!(await until(page, () => { const n = Number(document.querySelector('[data-globe-countries]').textContent); return n > 5 && n < 100; }))) fail('no country lights up');
  await button.tap();
  await page.waitForTimeout(250);
  const paused = await globeSays(page);
  await page.waitForTimeout(500);
  if (paused === end || paused !== await globeSays(page)) fail(`paused, it goes on: ${paused} → ${await globeSays(page)}`);
  await page.locator('[data-globe-bar]').scrollIntoViewIfNeeded();
  const bar = await page.locator('[data-globe-bar]').boundingBox();
  await page.touchscreen.tap(bar.x + bar.width - 1, bar.y + bar.height / 2);
  await page.waitForTimeout(200);
  if ((await globeSays(page)).split(' · ')[1] !== end.split(' · ')[1]) fail(`the end of the bar says ${await globeSays(page)}, the page ${end}`);
  // a finger turns it without moving the page; an upward swipe is the page's
  await canvas.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.waitForTimeout(400);
  const box = await canvas.boundingBox(), cdp = await page.context().newCDPSession(page), top = await page.evaluate(() => scrollY);
  const swipe = async (dx, dy) => {
    const at = (i) => [{ x: box.x + box.width / 2 + dx * i, y: box.y + box.height * .6 + dy * i }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
    for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(i) }); await page.waitForTimeout(15); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const picture = () => canvas.screenshot();
  const before = await picture();
  await swipe(-12, 0);
  await page.waitForTimeout(300);
  if (await page.evaluate(() => scrollY) !== top) fail('turning the globe scrolls the page');
  if (before.equals(await picture())) fail('a finger does not turn the globe');
  await swipe(0, -14);
  if (!(await until(page, (y) => scrollY > y + 40, top))) fail('the page cannot be scrolled from the globe');
}, { motion: 'no-preference' });
await journey('without motion the globe shows its end, and a country can be asked', desktop, async (page, fail) => {
  await page.goto(url(''), { waitUntil: 'load' });
  const end = await globeSays(page), canvas = page.locator('[data-globe]');
  await canvas.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  if (!(await until(page, () => !document.querySelector('[data-globe-pause]').disabled))) { fail('the globe does not start'); return; }
  await page.waitForTimeout(400);
  const now = await globeSays(page);
  if (now.split(' · ').slice(0, 2).join() !== end.split(' · ').slice(0, 2).join()) fail(`it says ${now}, the page ${end}`);
  if (await page.locator('[data-globe-pause]').getAttribute('aria-label') !== 'Play the globe') fail('it plays');
  const box = await canvas.boundingBox();
  let told = '';
  for (let x = .2; x < .85 && !told; x += .05) {
    await page.mouse.move(box.x + box.width * x, box.y + box.height * .36);
    await page.waitForTimeout(40);
    told = await page.locator('[data-globe-tip]').evaluate((el) => (el.hidden ? '' : el.textContent));
  }
  if (!/\S \d[\d,]* requests? by /.test(told)) fail(`no country answers the mouse: “${told}”`);
});
await journey('the numbers answer: a month of a country, whom a country published with, and their studies', desktop, async (page, fail) => {
  await page.goto(url('about/numbers/'), { waitUntil: 'load' });
  const rows = page.locator('[data-plot="rows"] svg'), tip = page.locator('.spread .numbers-tip'), australia = page.locator('.ring__country[aria-label^="Australia:"]'), title = page.locator('[data-ring-title]');
  await rows.scrollIntoViewIfNeeded();
  const box = await rows.boundingBox();
  if (!(await until(page, () => { const plot = document.querySelector('[data-plot="rows"] svg'), at = plot.getBoundingClientRect(); plot.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', clientX: at.left + at.width / 2, clientY: at.top + 2 })); return document.querySelector('.spread .numbers-tip')?.hidden === false; }))) fail(`no month answers (${Math.round(box.width)}px wide)`);
  else if (!/^\S.* \d[\d,]* requests? in \w+ 20\d\d$/.test(await tip.textContent())) fail(`it says “${await tip.textContent()}”`);
  const before = await title.textContent();
  // The ranking changes with each literature update. Follow the first displayed pair.
  const pairs = page.locator('[data-ring-list] button');
  if (await pairs.count() !== 10) return fail('the pairs with the most studies cannot be pressed');
  const pair = pairs.first(), label = await pair.locator('span').first().textContent();
  const studyCount = async (button) => Number((await button.locator('.num').textContent()).replaceAll(',', ''));
  const together = await studyCount(pair);
  await pair.click();
  if (!await until(page, (n) => document.querySelectorAll('[data-ring-list] a[href^="https://doi.org/"]').length === n, together)) fail(`not the ${together} studies of ${label} but ${await page.locator('[data-ring-list] a').count()}`);
  if (await title.locator('b').textContent() !== label) fail(`the selected pair is not ${label}`);
  await page.keyboard.press('Escape');
  if (await title.textContent() !== before) fail('Escape does not lead back to the pairs');
  // Exercise the leading zero through Australia's partners regardless of its position in the top ten.
  if (await australia.getAttribute('data-id') !== 'c036') fail('Australia lost its leading zero in the drawing');
  await australia.locator('.ring__touch').click();
  if (!/^Australia\d+ studies$/.test(await title.textContent())) fail(`the ring says “${await title.textContent()}”`);
  const lit = await page.locator('.ring__line.is-on').count(), named = await page.locator('[data-ring-list] li').count();
  if (lit < 2 || named !== lit) return fail(`${lit} lines are lit, ${named} countries are named`);
  // a partner leads to the studies of the two, and back
  const partner = pairs.nth(1), many = await studyCount(partner);
  await partner.focus();
  await page.keyboard.press('Enter');
  if (!await until(page, (many) => document.querySelectorAll('[data-ring-list] a[href^="https://doi.org/"]').length === many, many)) fail(`not the ${many} studies of two countries but ${await page.locator('[data-ring-list] a').count()}`);
  if (await page.locator('.ring__line.is-on').count() !== 1) fail('the studies of two countries light more than their line');
  await page.keyboard.press('Enter');   // the focus is on the arrow
  if (await page.locator('[data-ring-list] button').count() !== lit || !await partner.evaluate((el) => el === document.activeElement)) fail('the arrow does not lead back to the partner');
  await page.mouse.move(2, 2);
  await australia.locator('.ring__touch').click();
  await page.mouse.move(2, 2);
  if (await title.textContent() !== before) fail('a second click does not let go');
  // a press on a line itself; a country with one partner shows the study at once
  const spot = await page.locator('.ring__line[data-n="1"]').first().evaluate((line) => { const { x, y } = line.getPointAtLength(line.getTotalLength() * .04).matrixTransform(line.getScreenCTM()); return [x, y]; });
  await page.mouse.click(...spot);
  if (!await until(page, () => /^\S.* – \S.*\d (study|studies)$/.test(document.querySelector('[data-ring-title]').textContent) && document.querySelector('[data-ring-list] a'))) fail(`a line shows “${await title.textContent()}”`);
  await page.keyboard.press('Escape');
  await page.mouse.move(2, 2);
  if (await title.textContent() !== before) fail('Escape does not let go of a line');
  // A single paper can involve several countries. Pick a country with exactly one link.
  const single = await page.locator('.ring__country[data-n="1"]').evaluateAll((countries) => {
    const lines = [...document.querySelectorAll('.ring__line')].map((line) => line.dataset);
    return countries.map((country) => country.dataset.id).find((id) => lines.filter(({ a, b }) => a === id || b === id).length === 1);
  });
  if (!single) return fail('no country with one study and one partner to test');
  await page.locator(`.ring__country[data-id="${single}"] .ring__touch`).hover();
  if (!await until(page, () => document.querySelectorAll('[data-ring-list] a').length === 1) || !/1 study$/.test(await title.textContent())) fail(`${single} shows “${await title.textContent()}”`);
  await page.mouse.move(2, 2);
  await page.locator('.ring__country').first().focus();
  await page.keyboard.press('ArrowRight');
  if (await page.locator('.ring__country').nth(1).evaluate((el) => el !== document.activeElement)) fail('the arrow keys do not go round the ring');
});
await journey('a drawing at the head of a page follows the mouse, runs on after a flick and holds when it is let go at rest', desktop, async (page, fail) => {
  // the angle it is seen from, out of the turn of the camera that lib/draft.js gives the graphics card with every picture
  await page.addInitScript(() => {
    const give = WebGLRenderingContext.prototype.uniformMatrix3fv;
    WebGLRenderingContext.prototype.uniformMatrix3fv = function (place, turned, v) {
      if (this.canvas.closest('.page-head')) window.angle = Math.atan2(v[3], v[0]) * 180 / Math.PI;
      return give.call(this, place, turned, v);
    };
  });
  await page.goto(url('community/'), { waitUntil: 'load' });
  const angle = () => page.evaluate(() => window.angle), canvas = page.locator('.page-head [data-lines] canvas');
  if (!(await until(page, () => document.querySelector('.page-head [data-lines].is-drawn') && window.angle))) { fail('it is not drawn'); return; }
  let rest = null;
  for (let i = 0; i < 20 && rest !== await angle(); i++) { rest = await angle(); await page.waitForTimeout(900); }
  const box = await canvas.boundingBox(), x = box.x + box.width * .6, y = box.y + box.height * .5;
  await pull(page, x, y, -150, { hold: 700 });
  const held = await angle();
  if (Math.abs(held - rest) < 15) fail(`the mouse turns it by ${held - rest} degrees`);
  await page.waitForTimeout(900);
  if (Math.abs(await angle() - held) > .5) fail(`held still and let go, it runs on by ${await angle() - held} degrees`);
  const before = await angle();
  await flick(page, x, y, -150);
  await page.waitForTimeout(2500);
  const far = Math.abs(await angle() - before);   // the drag alone turned it by about as much as the one before
  if (far < Math.abs(held - rest) * 1.2) fail(`let go in motion, it stops dead: ${far} degrees`);
}, { motion: 'no-preference' });

// What opens in place grows to its height, and a click halfway turns it around (lib/unfold.js).
const folds = async (page, fail) => {
  await page.goto(url('about/publications/'), { waitUntil: 'load' });
  const summary = page.locator('.fold > summary').first(), state = () => page.evaluate(() => { const f = document.querySelector('.fold'); return [f.open, Math.round(f.getBoundingClientRect().height)]; });
  await summary.scrollIntoViewIfNeeded();
  const [, shut] = await state();
  await summary.click();
  const early = (await state())[1];
  await page.waitForTimeout(500);
  const [open, high] = await state();
  if (!open || high < shut + 40) fail('it does not open');
  if (early > high - 10) fail(`it jumps open: ${early} of ${high}px at once`);
  for (let i = 0; i < 3; i++) await summary.click({ force: true });
  await page.waitForTimeout(500);
  if (String(await state()) !== String([false, shut])) fail(`three quick clicks end with ${await state()}`);
  await summary.focus();
  await page.keyboard.press('Enter');
  if ((await state())[1] !== high) fail('opened from the keyboard it still grows');
};
await journey('a fold opens smoothly, turns around halfway, and opens at once from the keyboard', desktop, folds, { motion: 'no-preference' });
await journey('a group of the phone menu opens smoothly and closes again', phone, async (page, fail) => {
  await page.goto(url('about/'), { waitUntil: 'load' });
  await page.locator('[data-menu-open]').tap();
  const row = page.locator('.phone-menu .nav-item.has-sub').first(), group = row.locator('.nav-group'), high = () => row.evaluate((el) => Math.round(el.getBoundingClientRect().height));
  const shut = await high();
  await group.tap();
  await page.waitForTimeout(500);
  const open = await high();
  if (open < shut + 80 || !(await row.locator('.nav-sub__link').first().isVisible())) fail('its pages do not show');
  await group.tap();
  await page.waitForTimeout(500);
  if (await high() !== shut || await row.locator('.nav-sub__link').first().isVisible()) fail('its pages stay');
}, { motion: 'no-preference' });
await journey('the gallery opens a picture without an empty frame', desktop, async (page, fail) => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  await page.goto(url(GALLERY), { waitUntil: 'load' });
  const picture = page.locator('.g-item__img').nth(1);
  await page.route(await picture.evaluate((a) => a.href), async (route) => { await gate; await route.fallback(); });
  await picture.click();
  await page.waitForTimeout(400);
  if (!(await page.evaluate(() => { const img = document.querySelector('.g-box__img'); return img.complete && img.naturalWidth > 100; }))) fail('nothing shows until the large picture has arrived');
  release();
  if (!(await until(page, () => document.querySelector('.g-box__img').src === document.querySelectorAll('.g-item__img')[1].href))) fail('the large picture never comes');
});
// A browser set to larger letters (24 instead of 16px): everything grows with them, and nothing runs out of the window.
if (filter !== '--manual-only') {
  const large = await chromium.launch({ args: [...args, '--blink-settings=defaultFontSize=24'], ...(process.env.CHROME_PATH && { executablePath: process.env.CHROME_PATH }) });
  for (const [name, view] of [['desktop', desktop], ['phone', phone]]) {
    await journey(`larger letters on a ${name}: the pages grow and stay inside the window`, view, async (page, fail) => {
      for (const path of ['', 'about/', 'community/', 'news/', DOWNLOAD, 'events/', ATLASES, 'helpsupport/knowledge-base/lead-dbs-methods/', MANUAL, 'manual/installation/']) {
        await page.goto(url(path), { waitUntil: 'load' });
        const [size, side] = await page.evaluate(() => [parseFloat(getComputedStyle(document.body).fontSize), document.documentElement.scrollWidth - innerWidth]);
        if (size < 23) fail(`/${path}: the text stays at ${size}px`);
        if (side > 1) fail(`/${path}: ${side}px wider than the window`);
      }
    }, { engine: large });
  }
  await large.close();
}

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
  const search = page.locator('.manual-search');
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

await journey('the site is dark; in the manual a reader can turn it light, and only there', desktop, async (page, fail) => {
  const ground = () => page.evaluate(() => {
    const colour = getComputedStyle(document.body).backgroundColor;
    return [document.documentElement.dataset.theme, colour, document.querySelector('meta[name="theme-color"]').content === colour];
  });
  const dark = 'dark,rgb(0, 0, 0),true', light = 'light,rgb(255, 255, 255),true';
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto(url(MANUAL));
  if (String(await ground()) !== dark) fail('the manual does not start black: ' + await ground());
  await page.locator('.site-header [data-theme-toggle]').click();
  if (String(await ground()) !== light) fail('the button does not turn it light: ' + await ground());
  await page.goto(url(MANUAL + 'installation/'));
  if (String(await ground()) !== light) fail('the next chapter forgets the choice: ' + await ground());
  if (await page.locator('.site-header [data-theme-toggle]').getAttribute('aria-label') !== 'Switch to dark mode') fail('the button does not say what it does');
  for (const path of ['', 'about/', 'news/']) {
    await page.goto(url(path));
    if (String(await ground()) !== dark) fail(`/${path} is not black: ` + await ground());
    if (await page.locator('.site-header :is([data-theme-toggle], [data-search-open])').count()) fail(`/${path} has the manual's buttons in its header`);
  }
});
for (const [where, size] of [['', desktop], ['phone: ', phone]]) await journey(`${where}the home page opens without its header; the scroll and the keyboard bring it`, size, async (page, fail) => {
  await page.goto(url(''), { waitUntil: 'load' });
  const shown = () => page.evaluate(() => getComputedStyle(document.querySelector('.nav__bar')).opacity === '1');
  const hidden = () => page.evaluate(() => getComputedStyle(document.querySelector('.nav__bar')).opacity === '0');
  if (!await hidden()) fail('the header stands over the opening');
  if (await page.locator('#hero-h > :first-child, #hero-h').first().innerText().then((name) => !name.startsWith('Lead-DBS'))) fail('the opening does not say whose page it is');
  await page.evaluate(() => scrollTo({ top: innerHeight * .5, behavior: 'instant' }));
  if (!await until(page, () => getComputedStyle(document.querySelector('.nav__bar')).opacity === '1')) fail('the scroll does not bring the header');
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  if (!await until(page, () => getComputedStyle(document.querySelector('.nav__bar')).opacity === '0')) fail('it stays at the top of the page');
  await page.locator('.site-header .site-logo').focus();
  await page.waitForTimeout(400);
  if (!await shown()) fail('the keyboard does not bring the header');
});
await manualJourney('the manual fills a wide window: the rail at its edge, the outline beside the text', { width: 2000, height: 1100 }, async (page, fail) => {
  await page.goto(url(MANUAL + 'installation/'));
  const boxes = await page.evaluate(() => ['.manual-nav', '.manual-body', '.manual-outline', '.site-header .site-logo'].map((part) => document.querySelector(part).getBoundingClientRect()).map(({ left, right }) => ({ left, right })));
  const [rail, text, outline, logo] = boxes;
  if (rail.left > 1 || logo.left > 40) fail('the rail or the logo does not stand at the edge of the window');
  if (text.left - rail.right < 80) fail('the text has no room beside the rail');
  if (await page.locator('.desktop-nav').count()) fail('the menu of the website stands over the manual');
  const doors = await page.evaluate(() => ['.site-section', '.manual-search', '.nav__ask'].map((part) => document.querySelector(`.nav__bar ${part}`)?.checkVisibility()));
  if (!doors.every(Boolean)) fail(`the header misses the manual's own links: ${doors}`);
  if (outline.left - text.right > 90 || outline.left < text.right) fail(`the outline stands ${Math.round(outline.left - text.right)} px from the text`);
});
await manualJourney('common questions: a press opens an answer, and a link to a question lands on its open answer', phone, async (page, fail) => {
  await page.goto(url(MANUAL + 'common-questions/#the-vta-is-not-calculated'), { waitUntil: 'load' });
  if (!await until(page, () => document.getElementById('the-vta-is-not-calculated').closest('details').open)) fail('a link to a question does not open it');
  const first = page.locator('.question').first();
  if (await first.evaluate((el) => el.open)) fail('the questions stand open');
  await first.locator('summary').click();
  if (!await until(page, () => document.querySelector('.question').open)) fail('a press does not open the answer');
  const odd = await page.evaluate(() => [...document.querySelectorAll('.question h3')].map((h) => h.textContent.trim()).filter((text) => !text.endsWith('?')));
  if (odd.length) fail('not a question: ' + odd.join(', '));
});

await manualJourney('manual breadcrumb: every page above a nested article, except the manual, which the header names', desktop, async (page, fail) => {
  await page.goto(url(MANUAL + 'lead-dbs/step5-optional-reconstruction-of-electrode-trajectories/determining-the-orientation-of-directional-leads/automatic-algorithm/'));
  const crumbs = await page.locator('.manual-crumbs a').allTextContents();
  if (crumbs.length !== 3 || crumbs[0] !== 'Single-patient analysis') fail(`incomplete breadcrumb: ${crumbs.join(' / ')}`);
});
await manualJourney('manual rejected clipboard: explicit failure feedback', phone, async (page, fail) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) } }));
  await page.goto(url(MANUAL + 'installation/'), { waitUntil: 'load' });
  await page.locator('.manual-code__head [data-copy]').first().click();
  if (!(await until(page, () => /could not|couldn.t|unable|failed/i.test(document.querySelector('[role="status"]')?.textContent || '')))) fail('copy rejection has no feedback');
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

// A year is written one way on News, Studies and About: beside its line, left of its entries in a wide window, over them on a phone.
await journey('years look alike on News, Studies and About', desktop, async (page, fail) => {
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    await page.setViewportSize({ width, height });
    const looks = [];
    for (const path of ['news/', 'about/studies/', 'about/']) {
      await page.goto(url(path));
      looks.push(await page.evaluate(() => {
        const year = [...document.querySelectorAll('.year > :is(h2, h3)')].find((el) => /^\d{4}$/.test(el.textContent.trim())), { left, bottom } = year.getBoundingClientRect(), panel = year.nextElementSibling.getBoundingClientRect(), { fontSize, fontWeight, color } = getComputedStyle(year);
        return [fontSize, fontWeight, color, Math.round(left), Math.round(panel.left - left), panel.top >= bottom - 1].join();
      }));
    }
    if (new Set(looks).size !== 1) fail(`at ${width}px: ${looks.join(' | ')}`);
  }
});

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
  await journey('WebKit: phone Methods', phone, methodTiles, { engine: wk });
  await journey('WebKit: phone News keeps the current year visible', phone, phoneNews, { engine: wk });
  await journey('WebKit: phone atlas directory', phone, phoneAtlasHub, { engine: wk });
  await journey('WebKit: phone section links clear the fixed header', phone, sectionLinks, { engine: wk });
  await journey('WebKit: phone section spacing and reading order', phone, phoneSpacing, { engine: wk });
  await journey('WebKit: the pictures of the journey come with the scroll, forwards and back', phone, theJourney, { motion: 'no-preference', engine: wk });
  await journey('WebKit: the drawing stands under the header until the brain is whole again', phone, standingCanvas, { motion: 'no-preference', engine: wk });
  await journey('WebKit: every drawing can be seen, dark and light', desktop, visibleDrawings, { motion: 'no-preference', engine: wk });
  await journey('WebKit: a turned phone keeps the scene of the journey', phone, turnedPhone, { motion: 'no-preference', engine: wk });
  await journey('WebKit: the logos of institutions are drawn, in one colour', phone, logos, { engine: wk });
  await journey('WebKit: a fold opens smoothly, turns around halfway, and opens at once from the keyboard', desktop, folds, { motion: 'no-preference', engine: wk });
  await journey('WebKit: the desktop menu opens under the pointer', desktop, async (page, fail) => {
    await page.goto(url('about/'), { waitUntil: 'load' });
    await page.locator('.desktop-nav .has-sub .nav-link').first().hover();
    if (!(await until(page, () => document.querySelector('.desktop-nav .is-open .nav-sub__link')?.checkVisibility()))) fail('it does not open');
  }, { engine: wk });
  await journey('WebKit: the phone menu opens and Escape closes it', phone, async (page, fail) => {
    await page.goto(url(''), { waitUntil: 'load' });
    await past(page);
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
    await page.goto(url(MANUAL), { waitUntil: 'load' });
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
    await past(page);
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
