// The shelf of journal covers on the home page ([data-shelf]; how they turn: home.css). Fingers and trackpads scroll it as the
// browser does; a mouse drags it one to one, and let go it runs on to a cover. The buttons go one on or back, a click brings a
// cover to the middle, a click on the one in the middle follows its link. Until the reader takes it over, it turns by a few
// covers as the page passes (with a mouse alone, and not with reduced motion), and a cover always comes to rest in the middle.
import { follow } from '../lib/follow.js';
import { pace } from '../lib/pace.js';

const shelf = document.querySelector('[data-shelf]');
if (shelf) {
  const items = [...shelf.querySelectorAll('.shelf__item')], [back, on] = document.querySelectorAll('[data-shelf-controls] button');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)'), mouse = matchMedia('(hover: hover) and (pointer: fine)');
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), last = items.length - 1, first = clamp(Number(shelf.dataset.shelf) - 1, 0, last);
  const slot = () => items[0].offsetWidth, at = () => shelf.scrollLeft / slot(), nearest = () => clamp(Math.round(at()), 0, last);
  let led = !reduced.matches && mouse.matches, aim = null, drag = null, dragged = false, settled = 0;

  // how each cover stands, from where its slot is in the row
  function turn() {
    const middle = at();
    items.forEach((item, i) => {
      const off = middle - i, turned = clamp(off / 1.2, -1, 1).toFixed(3), away = Math.min(1, Math.abs(off) / 4).toFixed(3);
      item.style.zIndex = items.length - Math.round(Math.abs(off));   // the nearer one covers the other; a shared 3D space would, but WebKit skews it
      if (item.turned !== turned) item.style.setProperty('--turn', item.turned = turned);
      if (item.away !== away) item.style.setProperty('--away', item.away = away);
    });
  }
  const show = () => { const i = aim ?? nearest(); back.disabled = i === 0; on.disabled = i === last; };
  function go(i, smooth = true) {
    aim = clamp(i, 0, last);
    shelf.scrollTo({ left: aim * slot(), behavior: smooth && !reduced.matches ? 'smooth' : 'instant' });
    show();
  }
  shelf.addEventListener('scroll', () => {
    if (!reduced.matches) turn();
    clearTimeout(settled);
    settled = setTimeout(() => { aim = null; if (!drag) shelf.classList.remove('is-dragged'); show(); }, 140);
    show();
  }, { passive: true });

  // ---------------------------------------------------------------- as the page passes
  const lead = follow(8), COVERS = 5;   // how many go by while the shelf crosses the window
  let frame = 0, before = 0, moved = 0, seen = false;
  function tick(now) {
    frame = 0;
    if (!led || !seen) return;
    const box = shelf.getBoundingClientRect(), way = clamp((innerHeight - box.top) / (innerHeight + box.height), 0, 1);
    const wanted = clamp(first + (way - .5) * COVERS, 0, last), goal = now - moved < 160 ? wanted : Math.round(wanted);
    shelf.scrollLeft = lead.to(goal, Math.min(.05, (now - before) / 1000)) * slot();
    before = now;
    if (now - moved < 200 || !lead.rests(goal, .002)) frame = requestAnimationFrame(tick);
  }
  const pass = () => { moved = performance.now(); if (led && seen && !frame) { before = moved; frame = requestAnimationFrame(tick); } };
  const take = () => { if (led) { led = false; shelf.classList.remove('is-led'); } };   // from here on it is the reader's
  shelf.classList.toggle('is-live', !reduced.matches);
  shelf.classList.toggle('is-led', led);
  shelf.scrollLeft = first * slot();
  turn();
  reduced.addEventListener('change', () => { const i = nearest(); take(); shelf.classList.toggle('is-live', !reduced.matches); turn(); go(i, false); });
  if (led) {
    lead.jump(first);
    new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; pass(); }).observe(shelf);
    addEventListener('scroll', pass, { passive: true });
  }
  shelf.addEventListener('wheel', (event) => { if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) take(); }, { passive: true });
  for (const type of ['pointerdown', 'keydown', 'focusin']) shelf.addEventListener(type, take);
  let wide = slot();
  new ResizeObserver(() => { if (slot() === wide) return; const i = Math.round(shelf.scrollLeft / wide); wide = slot(); go(led ? Math.round(lead.at) : i, false); }).observe(items[0]);

  // ---------------------------------------------------------------- buttons, clicks, the mouse
  for (const [button, way] of [[back, -1], [on, 1]]) button.addEventListener('click', (event) => { take(); go((aim ?? nearest()) + way, event.detail); });
  shelf.addEventListener('dragstart', (event) => event.preventDefault());
  shelf.addEventListener('click', (event) => {
    const i = items.indexOf(event.target.closest('.shelf__item'));
    if (dragged || (i >= 0 && event.detail && i !== nearest())) event.preventDefault();
    if (!dragged && i >= 0 && event.detail && i !== nearest()) go(i);
  });
  shelf.addEventListener('pointerdown', (event) => {
    dragged = false;
    if (event.pointerType !== 'mouse' || event.button) return;
    drag = { id: event.pointerId, x: event.clientX, from: shelf.scrollLeft, pace: pace() };
    drag.pace.move(event);
  });
  shelf.addEventListener('pointermove', (event) => {
    if (event.pointerId !== drag?.id) return;
    if (!event.buttons) { release(event); return; }   // let go outside the window
    drag.pace.move(event);
    if (!dragged) {
      if (Math.abs(event.clientX - drag.x) < 6) return;
      dragged = true;
      drag.x = event.clientX;   // the first pixels aren't made up in a jump
      drag.from = shelf.scrollLeft;
      shelf.classList.add('is-dragged');
      shelf.setPointerCapture(event.pointerId);
    }
    shelf.scrollLeft = drag.from - (event.clientX - drag.x);
  });
  function release(event) {
    if (event.pointerId !== drag?.id) return;
    const [right] = drag.pace.end(event);
    drag = null;
    if (dragged) go(Math.round(at() - right * 220 / slot()));
  }
  for (const type of ['pointerup', 'pointercancel']) shelf.addEventListener(type, release);
  show();
}
