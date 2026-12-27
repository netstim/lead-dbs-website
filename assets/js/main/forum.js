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
if (done && ['out', 'forgotten'].includes(done.done)) store.clear();
if (done) setTimeout(() => { document.querySelector('[data-done]').hidden = true; }, 8000);

for (const form of document.querySelectorAll('.page--forum form:has(#body)')) {
  if (form.dataset.draft) {
    const key = `forum:${form.dataset.draft}`, who = form.elements.who?.value ?? '', fields = [...form.querySelectorAll('#title, #body')], kept = store.get(key);
    // all of it or nothing, and only for who wrote it: another account may have signed in, or nobody, in another tab
    if (kept?.who && kept.who !== who) store.set(key);
    else if (kept && fields.every((f) => !f.value)) for (const f of fields) f.value = kept[f.name] ?? '';
    form.addEventListener('input', debounce(() => store.set(key, { who, ...Object.fromEntries(fields.map((f) => [f.name, f.value])) }), 300));
  }
  // a folder of a person's computer often carries the patient's name or number
  const body = form.querySelector('#body'), note = document.createElement('p');
  note.className = 'forum-wrong'; note.setAttribute('role', 'status'); note.hidden = true;
  note.textContent = 'This text holds a file path. Check it for patient names, numbers and dates.';
  body.after(note);
  const check = () => { note.hidden = !/(?:[A-Z]:\\|\/(?:Users|home|Volumes|mnt|media|data)\/)\S/.test(body.value); };
  body.addEventListener('input', debounce(check, 400));
  check();
  const button = form.querySelector('button');
  form.addEventListener('submit', () => { button.setAttribute('aria-busy', 'true'); });
  addEventListener('pageshow', () => { button.removeAttribute('aria-busy'); });
}

const title = document.querySelector('[data-similar]'), list = document.querySelector('[data-similar-list]');
if (title && list) {
  let last = '';
  const look = debounce(async () => {
    const words = title.value.trim();
    if (words === last) return;
    last = words;
    if (words.length < 8) { list.hidden = true; return; }
    try {
      const answer = await fetch(title.dataset.similar, { method: 'POST', body: new URLSearchParams({ q: words }) }), found = answer.ok ? await answer.json() : [];
      if (words !== last) return;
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
    } catch { list.hidden = true; }
  }, 350);
  title.addEventListener('input', look);
  if (title.value) look();
}
