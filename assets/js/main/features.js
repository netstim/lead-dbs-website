// {{< capabilities >}} (Methods): a click on a capability's name chooses it: its sentence and links
// open under the name and its picture shows on the stage. The address takes its id, so the chosen one can
// be linked; a link to a capability (from the home page, the search) chooses it too.
// On a phone (below 640px, assets/css/features.css) the stage is a row of landscape pictures that
// scrolls sideways, one per name, above the names: swiping it chooses the name, a tap on a name turns it
// to that name's picture, and a row of segments follows.
// From 640px up nothing of that runs; a phone that turns into a wider window hands its state back.
(() => {
const phone = matchMedia('(max-width: 639px)');
const still = matchMedia('(prefers-reduced-motion: reduce)');

// Only collapse the index once its control works. The links remain ordinary anchors.
const index = document.querySelector('.jumps');
if (index) {
  const button = index.querySelector('button');
  const expand = open => button.setAttribute('aria-expanded', String(open));
  button.addEventListener('click', () => expand(button.getAttribute('aria-expanded') !== 'true'));
  index.addEventListener('click', event => { if (event.target.closest('a')) expand(false); });
  index.addEventListener('keydown', event => {
    if (event.key === 'Escape' && button.offsetHeight) { expand(false); button.focus(); }
  });
}

const carousel = (root, track, items, choose, label) => {
  const slides = [...track.children];
  const segs = [...root.querySelectorAll('.cap-show__segs > span')];
  let current = 0;
  let pending = null;
  const step = () => (slides.length > 1 ? slides[1].offsetLeft - slides[0].offsetLeft : 1);
  const at = () => Math.max(0, Math.min(slides.length - 1, Math.round(track.scrollLeft / step())));
  const mark = (i) => { current = i; segs.forEach((s, k) => s.classList.toggle('is-on', k === i)); };
  const turn = (i, smooth) => {
    const left = i * step();
    if (Math.abs(track.scrollLeft - left) < 1) return;
    const glide = smooth && !still.matches;
    pending = glide ? i : null;
    track.scrollTo({ left, behavior: glide ? 'smooth' : 'instant' });
  };
  const follow = () => { const i = at(); if (i !== current) choose(i); };
  track.addEventListener('scroll', () => {
    if (!phone.matches) return;
    if (pending !== null) { if (Math.abs(track.scrollLeft - pending * step()) < 2) pending = null; return; }
    follow();
  }, { passive: true });
  track.addEventListener('scrollend', () => { if (phone.matches) { pending = null; follow(); } });
  const land = (i, again = true) => {
    if (again && document.readyState !== 'complete') addEventListener('load', () => requestAnimationFrame(() => land(i, false)), { once: true });
    turn(i, false);
    const nav = document.querySelector('.nav')?.offsetHeight || 0;
    const top = track.getBoundingClientRect().top;
    const item = items[i].getBoundingClientRect();
    const y = item.bottom - top + nav + 16 <= innerHeight ? top - nav - 16 : item.top - nav - 8;
    scrollTo({ top: scrollY + y, behavior: 'instant' });
  };
  const setup = () => {
    if (phone.matches) {
      track.tabIndex = 0;
      track.setAttribute('role', 'group');
      track.setAttribute('aria-label', label);
      turn(current, false);
    } else {
      track.removeAttribute('tabindex');
      track.removeAttribute('role');
      track.removeAttribute('aria-label');
    }
  };
  phone.addEventListener('change', setup);
  setup();
  return { turn, mark, land };
};

// a chapter's name, for the label of its row of pictures
const chapterName = (el) => {
  const h = el.closest('.chapter')?.querySelector('h2');
  return h ? h.firstChild.textContent.trim() : '';
};

document.querySelectorAll('[data-cap-show]').forEach((show) => {
  const items = [...show.querySelectorAll('.capability')];
  const figs = [...show.querySelectorAll('[data-cap-fig]')];
  if (items.length < 2) return;
  // Until the bundle runs, every panel and inline figure remains readable.
  for (const item of items) {
    const button = item.querySelector('h3 > button');
    button.disabled = false;
    button.setAttribute('aria-expanded', String(item.classList.contains('is-active')));
  }
  show.classList.add('is-ready');
  let ph = null;
  const open = (item) => {
    items.forEach((it) => {
      it.classList.toggle('is-active', it === item);
      it.querySelector('h3 > button').setAttribute('aria-expanded', String(it === item));
    });
    figs.forEach((f) => f.classList.toggle('is-active', f.dataset.capFig === item.id));
    ph?.mark(items.indexOf(item));
  };
  items.forEach((it, i) => it.querySelector('h3 > button').addEventListener('click', () => {
    if (it.classList.contains('is-active')) {
      it.classList.remove('is-active');
      it.querySelector('button').setAttribute('aria-expanded', 'false');
      if (location.hash === '#' + it.id) history.replaceState(null, '', location.pathname + location.search);
      return;
    }
    open(it);
    history.replaceState(null, '', '#' + it.id);
    if (phone.matches) ph.turn(i, true);
  }));
  ph = carousel(show, show.querySelector('.cap-show__stage'), items, (i) => open(items[i]), `${chapterName(show)}: pictures`);
  const fromHash = () => {
    const it = items.find((x) => '#' + x.id === location.hash);
    if (!it) return;
    open(it);
    if (matchMedia('(min-width: 1024px)').matches) (show.closest('.chapter') || show).scrollIntoView();
    else if (phone.matches) ph.land(items.indexOf(it));
  };
  addEventListener('hashchange', fromHash);
  fromHash();
});
})();
