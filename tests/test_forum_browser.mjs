// Local demo, synthetic members and a disposable mailbox. Let the browser supply the Origin on form posts.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { chromium, webkit } from 'playwright';

const socket = createServer().listen(0, '127.0.0.1');
await once(socket, 'listening');
const { port } = socket.address();
socket.close();
const base = 'http://127.0.0.1:' + port;
const alias = 'http://localhost:' + port;
const dir = await mkdtemp(join(tmpdir(), 'forum-ui-'));
const server = spawn('bash', ['tools/forum_preview.sh', String(port)], {
  env: { ...process.env, FORUM_PREVIEW: dir }, detached: true, stdio: 'ignore',
});

async function enterCode(page) {
  await page.waitForURL(/\/forum\/code\//);
  await page.fill('#code', await page.locator('.forum-state b').textContent());
  await page.locator('form:has(#code) button').click();
}

// Hold each POST before PHP sees it. A retry while the browser is waiting must
// neither send another code nor consume the same code a second time.
async function slowSignIn(page, email) {
  const posts = [];
  await page.route(base + '/forum/**', async route => {
    if (route.request().method() === 'POST') {
      posts.push(new URLSearchParams(route.request().postData()));
      await pause(150);
    }
    await route.continue();
  });
  async function submit(name, value) {
    const count = posts.length;
    const selector = name === 'again' ? 'button[name="again"]' : '#' + name;
    if (name !== 'again') await page.fill(selector, value);
    // Collect the state in the submitting document before navigation commits.
    const [state] = await Promise.all([page.evaluate(selector => {
      const form = document.querySelector(selector).form;
      const button = form.querySelector('button');
      form.requestSubmit(button);
      const busy = form.getAttribute('aria-busy');
      let retry;
      form.addEventListener('submit', event => { retry = event; }, { once: true });
      form.requestSubmit(button);
      return { busy, prevented: retry?.defaultPrevented };
    }, selector), page.waitForNavigation()]);
    assert.deepEqual(state, { busy: 'true', prevented: true }, name);
    assert.equal(posts.length, count + 1, 'duplicate POST for ' + name);
    assert.deepEqual(posts[count].getAll(name), [value], name);
  }
  await submit('email', email);
  const second = await page.context().newPage();
  await second.goto(base + '/forum/sign-in/');
  await second.locator('a[href="/forum/code/"]').click();
  const previous = await second.locator('form:has(#code) [name=challenge]').inputValue();
  await submit('again', '1');
  await page.locator('[data-done="again"]').waitFor();
  const current = await page.locator('form:has(#code) [name=challenge]').inputValue();
  assert.notEqual(current, previous);
  const [stale] = await Promise.all([second.waitForNavigation(), second.locator('button[name=again]').click()]);
  assert.equal(stale.status(), 409);
  assert.equal(await second.locator('form:has(#code) [name=challenge]').inputValue(), current);
  await second.close();
  await submit('code', await page.locator('.forum-state b').textContent());
  assert.equal(page.url(), base + '/forum/account/');
  await page.locator('.forum-account').waitFor();
  assert.equal(await page.locator('.page-lead').textContent(), email);
}

async function exercise(browser, name, width) {
  const errors = [];
  async function visit(path, origin = base) {
    const context = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: 'reduce' });
    await context.route(url => url.origin !== base && url.origin !== origin, route => route.abort());
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (/Content Security Policy/i.test(message.text())) errors.push('CSP'); });
    await page.goto(origin + path);
    assert.equal(page.url(), base + path);
    return page;
  }
  const newcomer = await visit('/forum/sign-in/');
  await slowSignIn(newcomer, 'new-' + name + '@example.org');
  await newcomer.context().close();
  const user = await visit('/community/');
  await user.locator('main a[href="/forum/"]').first().click();
  await user.locator('main a[href$="/forum/ask/"]').first().click();
  await user.fill('#title', 'Where is the atlas on ' + name + '?');
  await user.fill('#body', 'Synthetic question for the local test.');
  await user.fill('#name', 'Test Reader');
  await user.fill('#email', name + '@example.org');
  await user.locator('form:has(#body) button').click();
  await enterCode(user);
  await user.locator('.forum-post').waitFor();
  const topic = user.url();
  const guest = await visit('/forum/');
  assert.equal((await guest.goto(topic)).status(), 404);

  // Like lead-dbs.org and www.lead-dbs.org, two names serve the site but only one accepts forms.
  const team = await visit('/forum/sign-in/', alias);
  await team.fill('#email', 'team@example.org');
  await team.locator('form:has(#email) button').click();
  await enterCode(team);
  await team.waitForURL(base + '/forum/');
  const app = base + '/forum/app/';
  const moderate = async (view, action) => {
    await team.goto(app + '?view=' + view);
    await team.locator('.app-link').filter({ hasText: 'Where is the atlas on ' + name }).first().click();
    const flagged = team.locator('.app-message:target');
    assert.match(await flagged.textContent(), view === 'held' ? /Synthetic question/ : /See the installation page/);
    await flagged.locator('.app-review-actions button[value="' + action + '"]').click();
    await team.locator('[data-done="' + action + '"]').waitFor();
    assert.equal(new URL(team.url()).search, '?view=' + view);
  };
  // Request changes, review the private feedback and send the revision back through the queue.
  await team.goto(app + '?view=held');
  await team.locator('.app-link').filter({ hasText: 'Where is the atlas on ' + name }).first().click();
  await team.locator('.app-review-actions button[value=revise]').click();
  await team.locator('input[value=details]').check();
  assert(await team.locator('.forum-reasons').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  await team.locator('button[value=revise]').click();
  await team.locator('[data-done=revise]').waitFor();
  await user.goto(app);
  if (width < 625) await user.locator('[aria-label="Open navigation"]').click();
  await user.locator('a[data-updates]').click();
  await user.getByText('Changes requested', { exact: true }).waitFor();
  await user.getByRole('link', { name: 'Edit and resubmit' }).click();
  await user.fill('#body', 'Synthetic question with the version and steps.');
  await user.getByRole('button', { name: 'Resubmit for review' }).click();
  await user.locator('[data-done=review]').waitFor();
  await moderate('held', 'approve');
  await user.goto(app + 'updates/');
  await user.getByText('Published', { exact: true }).waitFor();
  await user.goto(topic);
  await team.goto(topic);
  await guest.goto(base + '/forum/');
  await guest.fill('.forum-search input[type=search]', 'atlas');
  await Promise.all([guest.waitForNavigation(), guest.press('.forum-search input[type=search]', 'Enter')]);
  assert.equal(guest.url(), base + '/forum/');
  assert.match(await guest.locator('.forum-list').last().textContent(), /Where is the atlas/);
  assert.equal((await guest.goto(topic)).status(), 200);
  assert.match(await guest.locator('.forum-post').textContent(), /Synthetic question/);
  await team.fill('#body', 'See the installation page.');
  await team.locator('form:has(#body) button').click();
  await team.locator('.forum-post').nth(1).waitFor();
  await user.reload();
  await user.locator('button[value="solve"]').click();
  await user.locator('.forum-post.is-answer').waitFor();
  await team.goto(app);
  const waiting = Number(await team.locator('.app-waiting').textContent());
  await user.locator('button[value="report"]').last().click();
  await user.locator('[data-done="report"]').waitFor();
  await team.locator('#app-results').dispatchEvent('forumRefresh');
  await team.waitForFunction(count => Number(document.querySelector('.app-waiting').textContent) === count, waiting + 1);
  await moderate('reports', 'dismiss');
  assert.equal(Number(await team.locator('.app-waiting').textContent()), waiting);
  // One discussion and account in both views. Switch using htmx, with the composer outside refreshes.
  const showNav = async page => {
    if (width < 625) await page.locator('[aria-label="Open navigation"]').click();
    await page.locator('.app-brand').waitFor();
    assert.equal(await page.locator('a[data-view="held"]').count(), 0);
  };
  const discussion = topic.replace('/forum/', '/forum/app/');
  await guest.goto(app);
  for (const [link, field] of [['.app-create', '#title'], ['.app-account .forum-me', '#email']]) {
    if (field === '#email') await showNav(guest);
    await guest.locator(link).click();
    await guest.locator('.app-page ' + field).waitFor();
    assert.equal(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await guest.locator('.app-return').click();
    await guest.waitForURL(app);
  }
  await user.goto(base + '/forum/');
  await user.getByRole('link', { name: 'Open app' }).click();
  await user.locator('.app-heading h1').filter({ hasText: 'Discussions' }).waitFor();
  assert.equal(await user.locator('#app-feed').count(), 0);
  assert(await user.locator('.app-create').isVisible());
  assert.equal(await user.locator('[data-forum-install]').count(), 1);
  assert(await user.locator('#app-results').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  for (const view of ['mine', 'following', 'visualization']) {
    await showNav(user);
    await user.locator('a[data-view="' + view + '"]').click();
    await user.waitForURL(app + '?view=' + view);
    const title = view === 'visualization' ? 'camera angle' : 'Where is the atlas on ' + name;
    await user.locator('.app-link').filter({ hasText: title }).waitFor();
  }
  await user.locator('.app-pictures a').first().click();
  await user.locator('.app-lightbox[open]').waitFor();
  await user.locator('[aria-label="Close image"]').click();
  await user.locator('.app-create').click();
  assert.equal(await user.locator('#category').inputValue(), 'visualization');
  await user.goto(app);
  if (width < 625) {
    await showNav(user);
    await user.locator('[data-search-discussions]').click();
  } else {
    await user.keyboard.press('/');
  }
  assert(await user.locator('#app-query').evaluate(el => el === document.activeElement));
  assert.equal(await user.locator('link[rel=manifest]').count(), 1);
  const manifest = await (await user.request.get(await user.locator('link[rel=manifest]').evaluate(el => el.href))).json();
  assert.equal(new URL(manifest.start_url, base + '/forum-assets/forum.webmanifest').href, app);
  assert.equal(manifest.display, 'standalone');
  assert.equal(await user.evaluate(() => window.htmx?.version), '2.0.11');
  const search = user.locator('#app-query');
  const rows = user.locator('.app-questions .app-link');
  await search.fill('DICOM');
  await user.locator('.app-questions li:only-child').filter({ hasText: 'DICOM' }).waitFor();
  assert.equal(user.url(), app);
  await rows.first().click();
  await user.locator('#app-feed h1').filter({ hasText: 'DICOM' }).waitFor();
  const reply = user.locator('#body');
  await reply.fill('manual');
  await reply.selectText();
  await user.locator('[data-format="link"]').click();
  assert.equal(await reply.inputValue(), '[manual](https://)');
  await reply.fill('a few words');
  await reply.selectText();
  await reply.press('Control+b');
  assert.equal(await reply.inputValue(), '**a few words**');
  await reply.fill('one\ntwo');
  await reply.selectText();
  await user.locator('[data-format="code"]').click();
  assert.equal(await reply.inputValue(), '```\none\ntwo\n```');
  await user.fill('#body', '/Users/example/draft');
  await user.locator('#answer .forum-wrong:visible').waitFor();
  const backToList = async (checkSearch = false) => {
    await user.locator('.app-back').click();
    await user.waitForURL(app);
    await rows.first().waitFor();
    if (checkSearch) {
      assert(await rows.first().evaluate(row => document.activeElement === row));
      assert.equal(await search.inputValue(), 'DICOM');
      assert.equal(await rows.count(), 1);
      await user.locator('.app-filter summary').click();
      await user.locator('.forum-tabs a[href$="?show=solved"]').click();
      await user.locator('#app-results .app-empty').waitFor();
      assert.equal(await search.inputValue(), 'DICOM');
      assert.equal(new URL(user.url()).search, '?show=solved');
      await user.locator('.app-filter summary').click();
      await user.locator('.forum-tabs a[href="/forum/app/"]').click();
      await user.locator('.app-questions li:only-child').filter({ hasText: 'DICOM' }).waitFor();
      assert.equal(new URL(user.url()).search, '');
    }
    if (await search.isVisible()) await search.fill('');
    await rows.filter({ hasText: 'Where is the atlas on ' + name }).first().waitFor();
  };
  await backToList(true);
  await rows.filter({ hasText: 'Where is the atlas on ' + name }).first().click();
  await user.waitForURL(discussion);
  await user.locator('.forum-post.is-answer .app-solution').waitFor();
  assert(await user.locator('.app-scroll').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  assert.equal(await user.inputValue('#body'), '');
  assert.equal(await user.locator('[data-original]').evaluate(el => el.href), topic);
  await user.locator('.app-follow[aria-pressed="true"]').click();
  await user.locator('.app-follow[aria-pressed="false"]').waitFor();
  await user.fill('#body', 'A draft for this question');
  await guest.goto(app);
  await team.goto(discussion);
  await team.fill('#body', 'Another answer from the app.');
  if (width >= 832) await team.locator('#body').press('Control+Enter');
  else await team.locator('.app-send button').click();
  await team.locator('.app-message').nth(2).waitFor();
  assert.equal(await team.inputValue('#body'), '');
  await guest.locator('#app-results').dispatchEvent('forumRefresh');
  await guest.locator('[data-unread]').filter({ hasText: 'Where is the atlas on ' + name }).waitFor();
  await user.bringToFront();
  const read = user.waitForResponse(r => r.url() === discussion + 'read/' && r.status() === 204);
  await user.locator('#app-feed').dispatchEvent('forumRefresh');
  await user.locator('.app-message').filter({ hasText: 'Another answer from the app.' }).waitFor();
  await read;
  assert.match(await user.locator('#app-status').textContent(), /New reply/);
  assert.equal(await user.inputValue('#body'), 'A draft for this question');
  assert.equal(await user.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await backToList();
  await rows.filter({ hasText: 'DICOM' }).first().click();
  await user.locator('#app-feed h1').filter({ hasText: 'DICOM' }).waitFor();
  assert.equal(await user.inputValue('#body'), '/Users/example/draft');
  assert.equal(await user.locator('#answer .forum-wrong').count(), 1);
  await guest.goto(topic);
  assert.match(await guest.locator('.forum-post').last().textContent(), /Another answer from the app/);

  await user.goto(base + '/forum/account/');
  await user.locator('button[name="everywhere"]').click();
  await user.waitForURL(base + '/forum/');
  assert.equal(await user.evaluate(() => Object.keys(sessionStorage).some(k => k.startsWith('forum:'))), false);
  await user.goto(base + '/forum/account/');
  assert(user.url().endsWith('/forum/sign-in/'));

  // Only administrators can change staff access. Restore the demo moderator for the next browser.
  assert.equal(await team.locator('#app-sidebar a[href="/forum/app/admin/"]').count(), 0);
  await team.context().close();
  const admin = await visit('/forum/sign-in/');
  await admin.fill('#email', 'admin@example.org');
  await admin.locator('form:has(#email) button').click();
  await enterCode(admin);
  await admin.waitForURL(base + '/forum/');
  await admin.goto(app);
  if (width < 625) await admin.locator('[aria-label="Open navigation"]').click();
  await admin.getByRole('link', { name: 'Administration', exact: true }).click();
  await admin.waitForURL(app + 'admin/');
  const queue = admin.locator('.admin-intro a[href$="?view=held"]');
  await queue.click();
  await admin.waitForURL(app + '?view=held');
  assert.equal(await admin.locator('.app-heading h1').innerText(), 'Review queue');
  await admin.goto(app + 'admin/');
  const metrics = admin.locator('.admin-metrics');
  assert.equal(await metrics.isVisible(), false);
  await admin.locator('.admin-mail summary').click();
  await metrics.waitFor();
  assert.match(await admin.locator('.admin-mail').innerText(), /Local outbox only/);
  assert.deepEqual(await metrics.locator('dt').allTextContents(), ['Accepted', 'Failed', '1 s or longer', 'Longest handoff']);
  assert(Number(await metrics.locator('dd').first().innerText()) > 0);
  assert(await admin.locator('.admin .app-scroll').evaluate(el => el.scrollWidth <= el.clientWidth + 1));

  const tab = label => admin.locator('.admin-tabs').getByRole('link', { name: label, exact: true }).click();
  await tab('Access');
  const moderator = admin.locator('.admin-person').filter({ hasText: 'team@example.org' });
  assert.equal(await moderator.locator('b').innerText(), 'Jamie Doe');
  const member = await moderator.locator('small').innerText();
  for (const [action, role] of [['Pause access', 'Access paused'], ['Restore access', 'Moderator']]) {
    const change = moderator.getByRole('button', { name: action });
    assert.equal(await change.isVisible(), false);
    await moderator.locator('summary').click();
    await change.click();
    await admin.getByRole('heading', { name: action + '?' }).waitFor();
    await admin.getByText('team@example.org', { exact: true }).waitFor();
    await admin.getByRole('button', { name: action }).click();
    assert((await moderator.locator('.admin-line').innerText()).includes(role));
  }
  await tab('Activity');
  const events = admin.locator('.admin-event div span');
  assert.equal(await events.nth(0).innerText(), 'Restored access for member ' + member);
  assert.equal(await events.nth(1).innerText(), 'Paused access for member ' + member);
  const filter = admin.locator('.admin-filters');
  await filter.getByText('Moderation').click();
  await admin.waitForURL(app + 'admin/audit/?filter=moderation');
  assert.equal(await events.filter({ hasText: 'access for member' }).count(), 0);
  await filter.getByText('Access').click();
  await admin.waitForURL(app + 'admin/audit/?filter=access');
  assert.equal(await events.first().innerText(), 'Restored access for member ' + member);
  await tab('Backups');
  await admin.getByRole('heading', { name: /Private backups/ }).waitFor();
  const backup = admin.getByRole('button', { name: 'Create backup' });
  assert(await backup.isVisible());
  await backup.click();
  await admin.getByRole('heading', { name: 'Create backup?' }).waitFor();
  // The confirmation and list share a URL. Cancel must load the list without submitting the form.
  const [cancel] = await Promise.all([
    admin.waitForResponse(r => r.url() === app + 'admin/backups/' && r.request().isNavigationRequest()),
    admin.getByRole('link', { name: 'Cancel', exact: true }).click(),
  ]);
  assert.equal(cancel.request().method(), 'GET');
  assert.equal(cancel.status(), 200);
  await admin.getByRole('heading', { name: 'Recovery', exact: true }).waitFor();
  assert.equal(await admin.locator('[data-done="backup"]').count(), 0);
  await admin.context().close();
  assert.deepEqual(errors, []);
  console.log(name, 'sign-in, review, reply, solution, report, app navigation, refresh, draft, sign-out and administration passed');
}

try {
  // The demo builds the site before starting PHP. Keep startup separate from interaction timeouts.
  const deadline = Date.now() + 120_000;
  for (;;) {
    if (server.exitCode !== null) throw Error('Forum demo exited during startup with status ' + server.exitCode);
    if (Date.now() > deadline) throw Error('Forum demo was not ready within two minutes');
    if (await fetch(base + '/forum/').then(r => r.ok).catch(() => false)) break;
    await pause(250);
  }
  for (const [name, engine, width] of [['desktop', chromium, 1440], ['phone', webkit, 390]]) {
    const browser = await engine.launch();
    try { await exercise(browser, name, width); } finally { await browser.close(); }
  }
} finally {
  if (server.exitCode === null && server.pid) {
    const stopped = once(server, 'exit');
    process.kill(-server.pid, 'SIGTERM');
    await stopped;
  }
  await rm(dir, { recursive: true, force: true });
}
