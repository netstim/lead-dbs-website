// The journey on the home page ([data-story], layouts/_partials/home-story.html): the opening and the four things Lead-DBS
// does, each with its picture of one drawing in dots (its scenes: lib/journey.js). There are two ways through it:
//   wide windows (lib/journey-wide.js): the drawing stands still behind the words, as large as the window, and moves on as
//     the page scrolls, as much for every pixel; the captions pass over it
//   phones and upright tablets (lib/journey-tall.js): nothing stands still. Each picture has its place in the page above its
//     caption and scrolls with it, and comes together from the dots of the one before
// Nothing takes the scrolling over. The drawing sways and glows on for a few seconds after the last scroll, then it rests and
// costs nothing. With reduced motion the pictures change without moving. Without WebGL, script or the data (asked for in
// head.html) every step shows its picture (html.story-live goes).
import { journey } from './lib/journey.js';
import { clamp } from './lib/dots.js';
import { wide } from './lib/journey-wide.js';
import { tall } from './lib/journey-tall.js';

const root = document.querySelector('[data-story]'), page = document.documentElement;
const stage = root.querySelector('.story__stage'), canvas = stage.querySelector('canvas');
const inner = stage.querySelector('.story__small');   // as high as the window with the browser's bars in view, which a swipe doesn't change
const steps = [...root.querySelectorAll('[data-story-step]')].map((step) => ({ step, text: step.querySelector('.story__text') }));
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const beside = matchMedia('(min-width: 64em), (min-width: 35em) and (orientation: landscape)');   // as in home.css
const parts = { root, stage, canvas, inner, steps, labels: [...stage.querySelectorAll('[data-label]')], nav: document.querySelector('.nav') };
const ways = { wide: wide(parts), tall: tall(parts) };

let scene, way, origin = 0, stood = null, clock = 0, last = 0, begun = 0, touched = 0, frame = 0, seen = false, stale = true, measured = '';
const size = () => [stage.clientWidth, stage.clientHeight, inner.offsetHeight].join();

// where everything stands; only after a change of size. A turned phone or a resized window keeps its place in the journey (0 to
// 5, the scenes at the whole numbers): a turn can come in several steps, the width before the height, the browser's bars last,
// and each of them ends up here
function measure() {
  const before = way, same = measured === size();
  way = beside.matches ? ways.wide : ways.tall;
  origin = root.getBoundingClientRect().top + scrollY;
  if (!way.measure(scene, (box) => box.top + scrollY - origin)) return false;
  measured = size();
  stale = false;
  if (stood > .1 && stood < 4.9 && !(same && way === before)) {
    const y = origin + way.back(way === before ? stood : Math.round(stood));
    if (Math.abs(y - scrollY) > 1) scrollTo({ top: y, behavior: 'instant' });
  }
  return true;
}

function tick(now) {
  frame = 0;
  if (!scene || !seen || document.hidden) return;
  if (measured !== size()) stale = true;   // before anything is drawn for the old places
  if (stale && !measure()) return;
  const still = reduced.matches, passed = Math.min(.05, (now - last) / 1000), idle = now - touched;
  last = now;
  const calm = still ? 1 : clamp((idle - 3500) / 1500), born = still ? 1 : 1 - (1 - clamp((now - begun) / 2400)) ** 2;
  clock += passed * (1 - calm);
  const { at, stood: here, busy } = way.draw(scene, scrollY - origin, { still, passed, idle, born, clock });
  stood = here;
  if (root.dataset.scene !== String(Math.round(at))) root.dataset.scene = Math.round(at);
  if (!still && (calm < 1 || born < 1 || busy)) wake();
}
const wake = () => { if (!frame) frame = requestAnimationFrame(tick); };
const touch = () => { touched = performance.now(); if (!frame) last = touched; wake(); };
const resize = () => { stale = true; wake(); };
const give = () => { page.classList.remove('story-live'); root.classList.remove('is-live'); };

async function begin(buffer) {
  scene = null;
  scene = await journey(canvas, buffer);
  if (!begun) begun = performance.now();
  root.classList.add('is-live');
  stale = true;
  touch();
}

(window.journeyData || Promise.reject()).then((answer) => { if (!answer.ok) throw new Error(answer.status); return answer.arrayBuffer(); }).then(async (buffer) => {
  await begin(buffer);
  new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; if (seen) touch(); }).observe(root);
  for (const box of [stage, inner, ...steps.map(({ text }) => text)]) new ResizeObserver(resize).observe(box);
  new MutationObserver(wake).observe(page, { attributes: true, attributeFilter: ['data-theme'] });
  addEventListener('scroll', () => { if (seen) touch(); }, { passive: true });
  document.addEventListener('visibilitychange', touch);
  reduced.addEventListener('change', resize);
  beside.addEventListener('change', resize);
  // the browser may take the graphics memory back from a page in the background
  canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); scene = null; });
  canvas.addEventListener('webglcontextrestored', () => begin(buffer).catch(give));
}).catch(give);
