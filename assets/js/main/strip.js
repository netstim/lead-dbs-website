// A row of pictures wider than its place ([data-strip]: the covers on Publications). It moves only
// with the reader. A finger or a trackpad scrolls it as the browser does; a mouse drags it one to one, past an end with
// resistance, and let go in motion it runs on and slows down.
import { pace } from '../lib/pace.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

for (const strip of document.querySelectorAll('[data-strip]')) {
  const track = strip.firstElementChild, end = () => strip.scrollWidth - strip.clientWidth;
  let drag = null, dragged = false, caught = false, frame = 0;

  const stop = () => { cancelAnimationFrame(frame); frame = 0; };
  function run(speed) {
    let last = performance.now(), at = strip.scrollLeft;
    const step = (now) => {
      const passed = clamp(now - last, 0, 32);
      last = now;
      at = clamp(at + speed * passed, 0, end());
      speed *= .997 ** passed;
      strip.scrollLeft = at;
      frame = Math.abs(speed) > .02 && at > 0 && at < end() ? requestAnimationFrame(step) : 0;
    };
    frame = requestAnimationFrame(step);
  }
  strip.addEventListener('wheel', stop, { passive: true });
  strip.addEventListener('dragstart', (event) => event.preventDefault());
  // a press that dragged the row, or stopped it, opens nothing
  strip.addEventListener('click', (event) => { if (dragged || caught) { event.preventDefault(); event.stopPropagation(); } }, true);
  strip.addEventListener('pointerdown', (event) => {
    dragged = false;
    caught = Boolean(frame);
    if (event.pointerType !== 'mouse' || event.button || end() < 2) return;
    stop();
    drag = { id: event.pointerId, x: event.clientX, from: strip.scrollLeft, over: 0, pace: pace() };
    drag.pace.move(event);
  });
  strip.addEventListener('pointermove', (event) => {
    if (event.pointerId !== drag?.id) return;
    if (!event.buttons) { release(event); return; }   // let go outside the window
    drag.pace.move(event);
    if (!dragged) {
      if (Math.abs(event.clientX - drag.x) < 6) return;
      dragged = true;
      drag.x = event.clientX;   // the first pixels aren't made up in a jump
      strip.classList.add('is-dragged');
      strip.setPointerCapture(event.pointerId);
    }
    const to = drag.from - (event.clientX - drag.x), over = to - clamp(to, 0, end());
    strip.scrollLeft = to;
    drag.over = -over * 90 / (90 + Math.abs(over));
    track.style.translate = over ? `${drag.over}px` : '';
  });
  function release(event) {
    if (event.pointerId !== drag?.id) return;
    const { over } = drag, [right] = drag.pace.end(event);
    drag = null;
    if (!dragged) return;
    strip.classList.remove('is-dragged');
    track.style.translate = '';
    if (over) track.animate({ translate: [`${over}px`, '0px'] }, { duration: reduced.matches ? 0 : 260, easing: 'cubic-bezier(.23, 1, .32, 1)' });
    else if (right && !reduced.matches) run(-right);
  }
  for (const type of ['pointerup', 'pointercancel']) strip.addEventListener(type, release);
}
