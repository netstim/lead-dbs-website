// The forum (/forum/, server/forum/index.php) works with plain forms. This shows questions like the one somebody is typing, keeps
// what they wrote until it is sent, and warns before patient data goes out with a path.
const debounce = (run, wait) => { let timer; return () => { clearTimeout(timer); timer = setTimeout(run, wait); }; };
const store = {
  clear: () => { try { for (const k of Object.keys(sessionStorage)) if (k.startsWith('forum:')) sessionStorage.removeItem(k); } catch { /* private window */ } },
  get: (k) => { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { if (v) sessionStorage.setItem(k, JSON.stringify(v)); else sessionStorage.removeItem(k); } catch { /* private window */ } } };

// the server says what was done (NOTES in index.php): a draft that is out goes, and nobody's drafts stay behind for the next person
const done = document.querySelector('[data-done]')?.dataset;
if (done?.done.startsWith('asked')) store.set('forum:ask');
if (done?.done.startsWith('answered')) store.set(`forum:answer-${done.of}`);
if (done && ['saved', 'review'].includes(done.done) && done.of) store.set(`forum:edit-${done.of}`);
// signing out ends it in every tab, also for what was written before signing in; a page that was made before that is made anew
const began = Date.now(), left = () => { try { return Number(localStorage.getItem('forum:out')); } catch { return 0; } };
const anew = () => { if (left() > began) { store.clear(); location.replace(location.pathname + location.search); } };
if (done && ['out', 'forgotten'].includes(done.done)) { store.clear(); try { localStorage.setItem('forum:out', began); } catch { /* private window */ } }
addEventListener('storage', (e) => { if (e.key === 'forum:out') anew(); });
// Safari doesn't always tell the other tabs: they look for themselves when somebody comes back to them
addEventListener('focus', anew);
document.addEventListener('visibilitychange', () => { if (!document.hidden) anew(); });
addEventListener('pageshow', (e) => { if (e.persisted) anew(); });
if (done) setTimeout(() => { document.querySelector('[data-done]').hidden = true; }, 8000);

function preparePost(form) {
  if (form.dataset.draft) {
    const key = `forum:${form.dataset.draft}`, who = form.elements.who?.value ?? '', fields = [...form.querySelectorAll('#title, #body')], kept = store.get(key);
    const old = kept && (kept.at ?? 0) <= Math.max(left(), Date.now() - 86400000);
    // an edit comes back only by "Back" or a reload, and with the version it was made from: a newer one then shows, as it does without
    const seen = form.elements.seen, back = ['back_forward', 'reload'].includes(performance.getEntriesByType('navigation')[0]?.type);
    const keep = () => store.set(key, { who, at: Date.now(), seen: seen?.value, category: form.elements.category?.value, illustrations: form.elements.illustrations?.checked, ...Object.fromEntries(fields.map((f) => [f.name, f.value])) });
    // all of it or nothing, and only for who wrote it: another account may have signed in, or nobody, in another tab
    if (old || (kept?.who && kept.who !== who)) store.set(key);
    else if (kept && (seen ? back && !form.previousElementSibling : fields.every((f) => !f.value))) {
      for (const f of fields) f.value = kept[f.name] ?? '';
      if (seen) seen.value = kept.seen;
      if (form.elements.category && kept.category !== undefined) form.elements.category.value = kept.category;
      if (form.elements.illustrations && kept.illustrations !== undefined) form.elements.illustrations.checked = kept.illustrations;
      keep();   // from now on it belongs to who is signed in
    }
    // A discussion can be switched instantly, before a pending save would run.
    form.addEventListener('input', form.closest('.forum-app') ? keep : debounce(keep, 300));
  }
  // a folder of a person's computer often carries the patient's name or number
  for (const field of form.querySelectorAll('#title, #body')) {
    const note = document.createElement('p');
    note.className = 'forum-wrong'; note.setAttribute('role', 'status'); note.hidden = true;
    note.textContent = 'This looks like a file path. Remove identifying details before posting.';
    field.after(note);
    const check = () => { note.hidden = !/(?:[A-Z]:\\|\/(?:Users|home|Volumes|mnt|media|data)\/)\S/i.test(field.value); };
    field.addEventListener('input', debounce(check, 150));
    check();
  }
}
document.querySelectorAll('.page--forum form:has(#body)').forEach(preparePost);
document.addEventListener('htmx:afterSwap', ({ detail: { target } }) => {
  if (target.id === 'app-panel') target.querySelectorAll('form:has(#body)').forEach(preparePost);
});
// A verification and a resend are separate forms but act on the same code. Leave
// the submitter enabled so native form submission includes its name and value.
let release;
document.addEventListener('submit', event => {
  const form = event.target;
  if (event.defaultPrevented || !form.closest('.page--forum') ||
      !form.matches('.forum-account, :has(#email, #code, #body, button[name=again])')) return;
  if (release) { event.preventDefault(); return; }
  const button = event.submitter || form.querySelector('button[type="submit"], button:not([type])');
  const label = [...button.childNodes];
  form.setAttribute('aria-busy', 'true');
  button.textContent = form.querySelector('#email, button[name=again]') ? 'Sending code…' :
    form.querySelector('#code') ? 'Checking code…' : form.matches('.forum-account') ? 'Saving…' : 'Sending…';
  // Stopping a navigation can leave this same page open without a pageshow.
  release = () => {
    clearTimeout(timer);
    form.removeAttribute('aria-busy');
    button.replaceChildren(...label);
    release = null;
  };
  const timer = setTimeout(release, 30000);
});
addEventListener('pageshow', () => release?.());

const title = document.querySelector('[data-similar]'), list = document.querySelector('[data-similar-list]');
if (title && list) {
  let last = '';
  // the suggestions stand above the field somebody has gone on to: they stay as they are, or it would move while they write
  const above = () => { const now = document.activeElement; return !list.hidden && title.form.contains(now) && now !== title && Boolean(list.compareDocumentPosition(now) & Node.DOCUMENT_POSITION_FOLLOWING); };
  const look = debounce(async () => {
    const words = title.value.trim();
    if (words === last || above()) return;
    last = words;
    if (words.length < 8 || /[\\/@]/.test(words)) { list.hidden = true; return; }
    try {
      const answer = await fetch(title.dataset.similar, { method: 'POST', body: new URLSearchParams({ q: words }) }), found = answer.ok ? await answer.json() : [];
      if (words !== last) return;
      if (above()) { last = ''; return; }
      if (!found.length) { list.hidden = true; return; }
      // below the field somebody has gone on to, so that it doesn't move while they write
      const now = document.activeElement?.closest('.field, .btn-row');
      if (list.hidden) (title.form.contains(now) ? now : title.closest('.field')).after(list);
      list.hidden = false;
      list.innerHTML = '<p>Has this been answered already?</p><ul></ul>';
      list.lastChild.append(...found.map((t) => {
        const row = document.createElement('li'), link = document.createElement('a'), state = document.createElement('span');
        link.href = t.url; link.target = '_blank'; link.append(t.title, state);
        state.textContent = t.state;
        row.append(link);
        return row;
      }));
    } catch { if (!above()) list.hidden = true; }
  }, 350);
  title.addEventListener('input', look);
  if (title.value) look();
}

// the account: the ways to show the name, as somebody types it, and the institutions of the studies as suggestions
const account = document.querySelector('.forum-account');
if (account) {
  const { first, last, title: rank, shown } = account.elements;
  const names = () => {
    const [f, l, t] = [first, last, rank].map((x) => x.value.trim()), full = `${f} ${l}`.trim();
    const ways = { full: full || 'First and last name', ...(t && { title: `${t} ${full}`.trim() }), initial: f && l ? `${f} ${[...l][0].toUpperCase()}.` : f || 'First name and initial', first: f || 'First name only', own: 'Another name' };
    const now = ways[shown.value] ? shown.value : 'full';
    // two ways that come out the same are one
    shown.replaceChildren(...Object.entries(ways).filter(([v, label], i, all) => v === now || !all.some(([w, same], k) => same === label && (w === now || k < i))).map(([value, label]) => new Option(label, value, false, value === now)));
  };
  for (const x of [first, last, rank]) x.addEventListener('input', names);
  names();

  const field = account.elements.institution, box = document.createElement('ul'), plain = (s) => ` ${s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()}`;
  let all, at = -1;
  box.id = 'institutions'; box.className = 'forum-pick'; box.hidden = true; box.setAttribute('role', 'listbox'); box.setAttribute('aria-label', 'Institutions');
  field.after(box);
  for (const [k, v] of Object.entries({ role: 'combobox', 'aria-autocomplete': 'list', 'aria-controls': box.id, 'aria-expanded': 'false', autocomplete: 'off' })) field.setAttribute(k, v);
  const mark = (n) => { at = n; [...box.children].forEach((o, i) => o.setAttribute('aria-selected', i === n)); if (n < 0) field.removeAttribute('aria-activedescendant'); else { field.setAttribute('aria-activedescendant', box.children[n].id); box.children[n].scrollIntoView({ block: 'nearest' }); } };
  const open = (on) => {
    // on a phone the keyboard takes the lower half: the field goes up, so that the list has room
    if (on && box.hidden) { box.hidden = false; if (box.getBoundingClientRect().bottom > (visualViewport?.height ?? innerHeight)) field.closest('.field').scrollIntoView({ block: 'start' }); }
    box.hidden = !on; field.setAttribute('aria-expanded', on); if (!on) mark(-1);
  };
  const take = (o) => { field.value = o.textContent; open(false); };
  const suggest = async () => {
    try { all ??= (await (await fetch(field.dataset.institutions)).json()).map((name) => [name, plain(name)]); } catch { return; }   // the field takes any text
    // every word somewhere; first the names where words begin so, then the ones with more studies
    const words = plain(field.value).split(' ').filter(Boolean), found = all.filter(([, p]) => words.every((w) => p.includes(w)));
    const begin = (p) => words.filter((w) => p.includes(` ${w}`)).length;
    found.sort(([, a], [, b]) => begin(b) - begin(a));
    box.replaceChildren(...found.slice(0, 40).map(([name], i) => { const o = document.createElement('li'); o.id = `institution-${i}`; o.setAttribute('role', 'option'); o.textContent = name; return o; }));
    open(document.activeElement === field && found.length > 0 && found[0][0] !== field.value);
    if (!box.hidden) { mark(-1); box.scrollTop = 0; }
  };
  field.addEventListener('focus', suggest);
  field.addEventListener('input', suggest);
  field.addEventListener('blur', () => open(false));
  box.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') e.preventDefault(); });   // the field keeps the focus
  box.addEventListener('mousedown', (e) => e.preventDefault());
  box.addEventListener('click', (e) => { const o = e.target.closest('li'); if (o) take(o); });
  field.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') open(false);
    else if (box.hidden) { if (e.key === 'ArrowDown') suggest(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = box.children.length; mark((at + (e.key === 'ArrowDown' ? 1 : at < 0 ? 0 : -1) + n) % n); }
    else if (e.key === 'Enter' && at >= 0) { e.preventDefault(); take(box.children[at]); }
  });
}

// Only acknowledge a discussion after the signed-in page or partial response is visible.
// This POST does not renew the session. A stale tab can't acknowledge a later publication.
let lastRead;
async function markDiscussionRead() {
  const form = document.querySelector('form[data-read]');
  if (!form || document.hidden || !form.getClientRects().length) return;
  const marker = [form.elements.who.value, form.dataset.read, form.elements.serial.value].join('-');
  if (marker === lastRead) return;
  lastRead = marker;
  try {
    const body = new FormData(form);
    body.set('background', '1');
    const response = await fetch(form.action, { method: 'POST', body, redirect: 'error' });
    if (response.status !== 204) throw new Error();
    if (lastRead === marker) document.dispatchEvent(new CustomEvent('forum:read', {
      detail: { topic: form.dataset.read, following: response.headers.get('X-Forum-Following') === '1' },
    }));
  } catch {
    // The next visit or refresh can retry without interrupting a reply.
    if (lastRead === marker) lastRead = null;
  }
}
function afterRender() { requestAnimationFrame(markDiscussionRead); }
document.addEventListener('htmx:afterSwap', afterRender);
document.addEventListener('visibilitychange', afterRender);
addEventListener('pageshow', afterRender);
afterRender();
