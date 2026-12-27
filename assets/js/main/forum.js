// The forum (/forum/, server/forum/index.php) works with plain forms. This shows questions like the one somebody is typing, keeps
// what they wrote until it is sent, warns before patient data goes out with a path, and asks before something is deleted.
const debounce = (run, wait) => { let timer; return () => { clearTimeout(timer); timer = setTimeout(run, wait); }; };
const store = { get: (k) => { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { if (v) sessionStorage.setItem(k, JSON.stringify(v)); else sessionStorage.removeItem(k); } catch { /* private window */ } } };

const title = document.querySelector('[data-similar]'), list = document.querySelector('[data-similar-list]');
if (title && list) {
  let last = '';
  const look = debounce(async () => {
    const words = title.value.trim();
    if (words === last) return;
    last = words;
    if (words.length < 8) { list.hidden = true; return; }
    try {
      const answer = await fetch(`/forum/similar?q=${encodeURIComponent(words)}`), found = answer.ok ? await answer.json() : [];
      if (words !== last) return;
      list.hidden = !found.length;
      if (!found.length) return;
      list.innerHTML = '<p>Has this been answered already?</p><ul></ul>';
      list.lastChild.append(...found.map((t) => {
        const row = document.createElement('li'), link = document.createElement('a'), state = document.createElement('span');
        link.href = t.url; link.target = '_blank'; link.append(t.title, state);
        state.textContent = t.solved ? 'Solved' : t.answers ? `${t.answers} answer${t.answers === 1 ? '' : 's'}` : 'No answer yet';
        row.append(link);
        return row;
      }));
    } catch { list.hidden = true; }
  }, 350);
  title.addEventListener('input', look);
  if (title.value) look();
}

for (const form of document.querySelectorAll('form[data-draft]')) {
  const key = `forum:${form.dataset.draft}`, fields = [...form.querySelectorAll('#title, #body')], kept = store.get(key);
  if (kept) for (const f of fields) if (!f.value && kept[f.name]) f.value = kept[f.name];
  form.addEventListener('input', debounce(() => store.set(key, Object.fromEntries(fields.map((f) => [f.name, f.value]))), 300));
  // a folder of a person's computer often carries the patient's name or number
  const body = form.querySelector('#body'), note = document.createElement('p');
  note.className = 'forum-wrong'; note.setAttribute('role', 'status'); note.hidden = true;
  note.textContent = 'This text holds a file path. Check it for patient names, numbers and dates.';
  body?.after(note);
  const check = () => { note.hidden = !/(?:[A-Z]:\\|\/(?:Users|home|Volumes|mnt|media|data)\/)\S/.test(body.value); };
  body?.addEventListener('input', debounce(check, 400));
  if (body) check();
  form.addEventListener('submit', () => { form.querySelector('button').setAttribute('aria-busy', 'true'); });
}
// once it is out, the kept copy goes: a post is on the page
if (document.querySelector('.forum--topic') && location.hash.startsWith('#p')) { store.set('forum:ask'); store.set(`forum:answer-${location.pathname.split('/')[2]}`); }

for (const form of document.querySelectorAll('form[data-sure]')) form.addEventListener('submit', (event) => { if (!confirm(form.dataset.sure)) event.preventDefault(); });
