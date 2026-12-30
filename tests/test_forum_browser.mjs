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
