// The filter at the top of an atlas catalogue (layouts/_shortcodes/atlas-index.html). The entries on the
// page (shortcode atlas-group) are the index: as you type, the page keeps the entries whose head (name,
// paper, what it covers, "Not included") and description together hold every word typed, hides groups left empty,
// and says how many match. Accents don't matter ("Kuhn" finds Kühn). ?atlas=word in the address fills the box.
// Without script the box stays hidden and every entry shows. The studies on /about/studies/ (shortcode studies)
// use it too; what is searched there but not printed, the co-authors, is in the entry's data-words.
const plain = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
document.querySelectorAll('[data-atlas-index]').forEach((box) => {
  const input = box.querySelector('[data-atlas-filter]');
  if (!input) return; // a short list has no filter
  const count = box.querySelector('[data-atlas-count]');
  const none = box.querySelector('[data-atlas-none]');
  const entries = [...document.querySelectorAll('[data-atlas-entry]')].map((el) => {
    const text = [...el.querySelectorAll('.atlas__head, .atlas__about')].map((part) => part.textContent).join(' ');
    return [el, plain(`${text || el.textContent} ${el.dataset.words || ''}`)];
  });
  // a group: its list of entries, and the heading and intro line written before it
  const groups = [...document.querySelectorAll('[data-atlas-group]')].map((list) => {
    const heading = document.getElementById(list.dataset.atlasGroup);
    const intro = list.previousElementSibling !== heading ? list.previousElementSibling : null;
    // the studies: a year with its panel
    const part = list.closest('[data-atlas-part]');
    return { list, parts: part ? [part] : [list, heading, intro].filter(Boolean) };
  });
  const run = () => {
    const words = plain(input.value).split(/\s+/).filter(Boolean);
    let shown = 0;
    entries.forEach(([el, text]) => {
      const hit = words.every((w) => text.includes(w));
      el.hidden = !hit;
      if (hit) shown += 1;
    });
    groups.forEach(({ list, parts }) => {
      const empty = !list.querySelector('[data-atlas-entry]:not([hidden])');
      parts.forEach((p) => { p.hidden = empty; });
    });
    count.textContent = words.length ? `${shown} of ${entries.length} match` : '';
    none.hidden = shown > 0;
  };
  input.addEventListener('input', run);
  const q = new URLSearchParams(location.search).get('atlas');
  if (q) { input.value = q; run(); }
});

// Every atlas entry folds its text away in a <details>; a link to the entry (from a paper or another
// page, including its older anchors) opens it.
const openAtlasFromHash = () => {
  // a malformed fragment (#%) is taken as it is rather than stopping the filter (see main/page.js)
  let id = location.hash.slice(1);
  try { id = decodeURIComponent(id); } catch { /* keep the raw fragment */ }
  if (!id) return;
  const target = document.getElementById(id);
  const entry = target && target.closest('[data-atlas-entry]');
  const details = entry && entry.querySelector('details');
  if (details) details.open = true;
};
// An opened entry puts its own address in the bar, so it can be copied and sent.
document.querySelectorAll('[data-atlas-entry] summary').forEach((summary) => summary.addEventListener('click', () => {
  const id = summary.querySelector('h3')?.id;
  if (id && !summary.parentElement.open) history.replaceState(null, '', `#${id}`);
}));
openAtlasFromHash();
window.addEventListener('hashchange', openAtlasFromHash);
