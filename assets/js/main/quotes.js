// What researchers say (home page, beside the globe): one quote at a time, the next one every seven seconds while the panel is in
// view and neither a mouse nor the focus rests on it. The round button stops them and lets them go on. With reduced motion they
// stand until it is pressed. That is a wide window; on a phone or a tablet they are cards in a row to swipe and nothing takes turns.
// How they change: home.css.
import { showPlayState } from '../lib/play-state.js';

const box = document.querySelector('[data-quotes]');
if (box) {
  const quotes = [...box.querySelectorAll('.voice')], button = box.querySelector('[data-quotes-pause]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)'), wide = matchMedia('(min-width: 64em)');
  let playing = !reduced.matches, seen = false, held = false, timer = 0;
  const next = () => {
    const now = quotes.findIndex((quote) => quote.classList.contains('is-said'));
    quotes.forEach((quote, i) => quote.classList.toggle('is-said', i === (now + 1) % quotes.length));
  };
  const go = () => {
    clearInterval(timer);
    if (wide.matches && playing && seen && !held && !document.hidden) timer = setInterval(next, 7000);
  };
  const set = (on) => { playing = on; showPlayState(button, playing, 'the quotes'); go(); };
  const hold = (on) => () => { held = on; go(); };
  button.addEventListener('click', () => { set(!playing); if (playing) { next(); held = false; go(); } });
  box.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') hold(true)(); });
  box.addEventListener('pointerleave', hold(false));
  box.addEventListener('focusin', (event) => { if (event.target.matches(':focus-visible')) hold(true)(); });
  box.addEventListener('focusout', hold(false));
  new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; go(); }, { threshold: .5 }).observe(box);
  document.addEventListener('visibilitychange', go);
  wide.addEventListener('change', go);
  reduced.addEventListener('change', () => set(!reduced.matches));
  set(playing);
}
