// The shelf of journal covers on the home page ([data-shelf], home.css). Fingers and trackpads scroll it as the browser does; a
// mouse drags it, and let go it runs on to a cover. The buttons go one on or back, a click brings a cover to the middle, a
// click on the one in the middle follows its link. Until the reader takes it over, it turns by a few covers as the page passes
// (with a mouse alone, and not with reduced motion). It always comes to rest with a cover in the middle.
// The scroll only says which cover is in the middle (`at`, a cover per slot); where each stands is reckoned from that, so the
// last ones stay inside the page's margins. What the script moves, it reckons in fractions: scrollLeft knows whole pixels only,
// and the covers beside the middle move further than the scroll, so rounding would show.
import { follow } from '../lib/follow.js';
import { pace } from '../lib/pace.js';
import { through } from '../lib/dots.js';

const shelf = document.querySelector('[data-shelf]');
if (shelf) {
  const items = [...shelf.querySelectorAll('.shelf__item')], covers = items.map((item) => item.querySelector('.shelf__cover'));
  const [back, on] = document.querySelectorAll('[data-shelf-controls] button');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)'), mouse = matchMedia('(hover: hover) and (pointer: fine)');
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), last = items.length - 1, first = clamp(Number(shelf.dataset.shelf) - 1, 0, last);
  let slot = 1, beside = 1, stand = null, at = first;   // a slot's width, how many covers stand on a side, how far from the middle each does

  // ---------------------------------------------------------------- where the covers stand
  function measure() {
    slot = items[0].getBoundingClientRect().width;   // offsetWidth is rounded: seven slots on, that is two pixels
    const high = covers[0].offsetHeight, half = shelf.parentElement.clientWidth / 2;
    const reach = .2014 * high * 1200 / (1360 - .322 * high);   // half of a turned cover, seen in perspective (home.css: 58 degrees, 160 px back)
    const edge = half - reach, next = Math.min(edge, .57 * high);
    beside = edge - next < .15 * high ? 1 : 1 + Math.max(1, Math.round((edge - next) / (.27 * high)));
    stand = beside === 1 ? through([0, 1], [0, edge]) : through([0, 1, beside], [0, next, edge]);
  }
  function place() {
    if (reduced.matches) return;
    const scrolled = shelf.scrollLeft;
    items.forEach((item, i) => {
      const off = at - i, far = Math.abs(off), side = Math.sign(off), here = far < beside + 1;
      const seen = here ? clamp(beside + 1 - far, 0, 1) : 0, { style } = item;
      if (!here && item.hiding) return;
      item.hiding = !here;
      style.visibility = here ? '' : 'hidden';
      style.zIndex = items.length - Math.round(far);   // the nearer one covers the other
      style.setProperty('--x', `${(-side * stand(Math.min(far, beside)) - (i * slot - scrolled)).toFixed(2)}px`);
      style.setProperty('--turn', (side * (1 - (1 - Math.min(1, far)) ** 2)).toFixed(4));
      style.setProperty('--away', Math.min(1, far / 4).toFixed(3));
      covers[i].style.opacity = seen < 1 ? seen.toFixed(3) : '';
    });
  }

  // ---------------------------------------------------------------- what moves them: the reader's own scroll, or the script towards `goal`
  const spring = follow(6);
  let goal = null, frame = 0, before = 0;
  const nearest = () => clamp(Math.round(goal ?? at), 0, last);
  const show = () => { back.disabled = nearest() === 0; on.disabled = nearest() === last; };
  function put(to) {   // the script's own move
    at = to;
    shelf.scrollLeft = at * slot;
    place();
  }
  function tick(now) {
    frame = 0;
    if (goal === null) return;
    put(spring.to(goal, Math.min(.05, (now - before) / 1000)));
    before = now;
    if (!spring.rests(goal, .0015)) { frame = requestAnimationFrame(tick); return; }
    put(goal);
    if (!led) { goal = null; shelf.classList.remove('is-moved'); }
  }
  function go(to, smooth = true) {
    goal = clamp(to, 0, last);
    shelf.classList.add('is-moved');
    if (!smooth || reduced.matches) spring.jump(goal); else if (!frame) spring.jump(at);
    if (!frame) { before = performance.now(); frame = requestAnimationFrame(tick); }
    show();
  }
  const halt = () => { cancelAnimationFrame(frame); frame = 0; goal = null; };
  shelf.addEventListener('scroll', () => {
    if (goal !== null || drag) return;   // the script's own
    at = shelf.scrollLeft / slot;
    place();
    show();
  }, { passive: true });

  // ---------------------------------------------------------------- as the page passes: three covers from one end of the window to the other,
  // each a moment in the middle; when the page rests, the nearest one comes to face the reader
  const COVERS = 3;
  let led = !reduced.matches && mouse.matches, seen = false, resting = 0;
  const pass = () => {
    if (!led || !seen) return;
    const box = shelf.getBoundingClientRect(), way = clamp((innerHeight - box.top) / (innerHeight + box.height), 0, 1);
    const wanted = clamp(first + (way - .5) * COVERS, 0, last), whole = Math.floor(wanted), part = clamp((wanted - whole - .2) / .6, 0, 1);
    go(whole + part * part * (3 - 2 * part));
    clearTimeout(resting);
    resting = setTimeout(() => { if (led) go(Math.round(wanted)); }, 160);
  };
  const take = () => { if (!led) return; led = false; clearTimeout(resting); halt(); shelf.classList.remove('is-moved'); };   // from here on it is the reader's

  measure();
  shelf.classList.toggle('is-live', !reduced.matches);
  measure();
  put(first);
  show();
  if (led) {
    new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; pass(); }).observe(shelf);
    addEventListener('scroll', pass, { passive: true });
  }
  shelf.addEventListener('wheel', (event) => { if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) { take(); if (goal !== null) { halt(); shelf.classList.remove('is-moved'); } } }, { passive: true });
  for (const type of ['touchstart', 'keydown', 'focusin']) shelf.addEventListener(type, take, { passive: true });
  // the shelf and the covers grow on their own: in a wide window only the covers still do
  const size = () => `${shelf.clientWidth} ${items[0].getBoundingClientRect().width}`;
  let known = size();
  const resized = new ResizeObserver(() => {
    if (size() === known) return;
    known = size();
    const i = nearest();
    halt();
    measure();
    put(i);
  });
  resized.observe(shelf);
  resized.observe(items[0]);
  reduced.addEventListener('change', () => {
    const i = nearest();
    take();
    halt();
    shelf.classList.toggle('is-live', !reduced.matches);
    items.forEach((item, k) => { item.removeAttribute('style'); item.hiding = false; covers[k].style.opacity = ''; });
    measure();
    put(i);
  });

  // ---------------------------------------------------------------- buttons, clicks, the mouse
  let drag = null, dragged = false;
  for (const [button, way] of [[back, -1], [on, 1]]) button.addEventListener('click', (event) => { const i = nearest(); take(); go(i + way, event.detail); });
  shelf.addEventListener('dragstart', (event) => event.preventDefault());
  shelf.addEventListener('click', (event) => {
    const i = items.indexOf(event.target.closest('.shelf__item')), aside = i >= 0 && event.detail && i !== nearest();
    if (dragged || aside) event.preventDefault();
    if (!dragged && aside) go(i);
  });
  shelf.addEventListener('pointerdown', (event) => {
    dragged = false;
    if (event.pointerType !== 'mouse' || event.button) return;
    take();
    drag = { id: event.pointerId, x: event.clientX, from: at, pace: pace() };
    drag.pace.move(event);
  });
  shelf.addEventListener('pointermove', (event) => {
    if (event.pointerId !== drag?.id) return;
    if (!event.buttons) { release(event); return; }   // let go outside the window
    drag.pace.move(event);
    if (!dragged) {
      if (Math.abs(event.clientX - drag.x) < 6) return;
      dragged = true;
      halt();
      drag.x = event.clientX;   // the first pixels aren't made up in a jump
      drag.from = at;
      shelf.classList.add('is-dragged', 'is-moved');
      shelf.setPointerCapture(event.pointerId);
    }
    put(clamp(drag.from - (event.clientX - drag.x) / stand(1), 0, last));   // the cover in the middle keeps to the mouse
  });
  function release(event) {
    if (event.pointerId !== drag?.id) return;
    const [right] = drag.pace.end(event);
    drag = null;
    if (!dragged) return;
    shelf.classList.remove('is-dragged');
    go(Math.round(at - clamp(right * 260 / slot, -3, 3)));
  }
  for (const type of ['pointerup', 'pointercancel']) shelf.addEventListener(type, release);
}
