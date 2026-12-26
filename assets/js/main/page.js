import { leadFragment } from '../lib/fragment.js';
import { unfold } from '../lib/unfold.js';

// ------------------------------------------------------------------ table of contents
// Collapse the inline list before the browser positions the destination heading.
document.querySelectorAll('details.toc--top').forEach((toc) => {
  toc.addEventListener('click', (event) => {
    if (event.target.closest('a[href^="#"]')) toc.open = false;
  });
});

// The sticky contents on a desktop mark the section being read (the last heading above the top third).
(() => {
  const toc = document.querySelector('[data-toc]');
  if (!toc) return;
  const links = new Map([...toc.querySelectorAll('a[href^="#"]')].filter((a) => a.hash.length > 1).map((a) => [leadFragment(a.hash.slice(1)), a]));
  const heads = [...links.keys()].map((id) => document.getElementById(id)).filter(Boolean);
  if (!heads.length) return;
  let current = null, queued = false;
  const update = () => {
    queued = false;
    const line = window.innerHeight / 3;
    let best = heads[0];
    for (const h of heads) { if (h.getBoundingClientRect().top <= line) best = h; else break; }
    if (best.id === current) return;
    links.get(current)?.removeAttribute('aria-current');
    current = best.id;
    const a = links.get(current);
    a.setAttribute('aria-current', 'location');
    // keep the marked entry in view inside a long list
    const t = a.offsetTop, box = toc;
    if (t < box.scrollTop + 40 || t > box.scrollTop + box.clientHeight - 60) box.scrollTop = t - box.clientHeight / 2;
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  update();
})();

// ------------------------------------------------------------------ folds
// Every fold of a page opens and closes smoothly (lib/unfold.js), except the manual's chapter tree, which is used all the time.
document.addEventListener('click', (event) => {
  const summary = event.target.closest?.('summary'), fold = summary?.parentElement;
  if (!fold?.matches('details') || event.defaultPrevented || event.target.closest('a[href]') || fold.closest('.manual-nav, .manual-drawer')) return;
  event.preventDefault();
  unfold(fold, () => { fold.open = !fold.open; });
});

// ------------------------------------------------------------------ the old forum's addresses
// /?forum=… reached the WordPress forum; a static site serves the home page for it, so say what happened.
(() => {
  const note = document.querySelector('main.home [data-forum-note]');
  if (note && /[?&](forum|topic)=/.test(location.search)) note.hidden = false;
})();

// ------------------------------------------------------------------ links into a fold
// A link to a section that is folded (#releases on /download/, or anything inside a fold) opens the
// fold, so the visitor lands on what the link promised: the fold the address points into, the one
// right after the heading it names, or the one in the block it names (#all-quotes on Publications).
(() => {
  const open = () => {
    const id = leadFragment(location.hash.slice(1));
    const target = id && document.getElementById(id);
    if (!target) return;
    let fold = target.closest('details');
    if (!fold) {
      const next = target.nextElementSibling;
      if (next && next.matches('details')) fold = next;
      else fold = target.querySelector(':scope > details');
    }
    if (!fold || fold.open) return;
    for (let d = fold; d; d = d.parentElement?.closest('details')) d.open = true;
    target.scrollIntoView();
  };
  open();
  addEventListener('hashchange', open);
})();

// Paper rows (Publications): a year is written once, on its first row.
document.querySelectorAll('.paper-rows').forEach((list) => {
  let last = '';
  list.querySelectorAll('.rows__label').forEach((y) => { if (y.textContent === last) y.classList.add('is-repeat'); else last = y.textContent; });
});

// ------------------------------------------------------------------ the citation snippet
// Every citation box (partial cite-box.html): its tabs select a format and point its Copy button at it.
document.querySelectorAll('.cite-snip').forEach((box) => {
  const tabs = [...box.querySelectorAll('.cite-snip__tab')];
  const texts = [...box.querySelectorAll('[data-fmt]')];
  tabs.forEach((tab) => tab.addEventListener('click', () => {
    tabs.forEach((t) => t.setAttribute('aria-pressed', String(t === tab)));
    texts.forEach((t) => { t.hidden = t.dataset.fmt !== tab.dataset.show; });
    box.querySelector('[data-copy]').dataset.copy = texts.find((t) => !t.hidden).id;
  }));

});
