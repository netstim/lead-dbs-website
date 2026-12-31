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
  await team.goto(topic);
  await team.locator('button[value="approve"]').click();
  await team.locator('button[value="hide"]').first().waitFor();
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
  await user.locator('button[value="report"]').last().click();
  await team.goto(base + '/forum/?show=held');
  await team.locator('main a').filter({ hasText: 'Where is the atlas on ' + name }).first().click();
  await team.locator('button[value="dismiss"]').click();
  await team.locator('[data-done="dismiss"]').waitFor();
  await user.goto(base + '/forum/account/');
  await user.locator('button[name="everywhere"]').click();
  await user.waitForURL(base + '/forum/');
  await user.goto(base + '/forum/account/');
  assert(user.url().endsWith('/forum/sign-in/'));
  assert.deepEqual(errors, []);
  console.log(name, 'sign-in, review, reply, solution, report and sign-out passed');
}

try {
  for (let tries = 0; ; ++tries) {
    if (server.exitCode !== null || tries > 240) throw Error('Could not start the local demo');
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
