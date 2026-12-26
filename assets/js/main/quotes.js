// What researchers say (home page, under the globe): one quote at a time, the next one every seven seconds while they are in view and
// neither a mouse nor the focus rests on them. The arrow brings the next one and ends the turns. With reduced motion they stand
// until it is pressed. How they change: home.css.
const box = document.querySelector('[data-quotes]');
if (box) {
  const quotes = [...box.querySelectorAll('.voice')], reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let taken = false, seen = false, held = false, timer = 0;
  const next = () => {
    const now = quotes.findIndex((quote) => quote.classList.contains('is-said'));
    quotes.forEach((quote, i) => quote.classList.toggle('is-said', i === (now + 1) % quotes.length));
  };
  const go = () => {
    clearInterval(timer);
    if (!taken && !reduced.matches && seen && !held && !document.hidden) timer = setInterval(next, 7000);
  };
  const hold = (on) => { held = on; go(); };
  box.querySelector('[data-quotes-next]').addEventListener('click', () => {
    taken = true;
    box.querySelector('.voices__said').ariaLive = 'polite';   // a screen reader reads the one that was asked for
    next();
    go();
  });
  box.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') hold(true); });
  box.addEventListener('pointerleave', () => hold(false));
  box.addEventListener('focusin', (event) => { if (event.target.matches(':focus-visible')) hold(true); });
  box.addEventListener('focusout', () => hold(false));
  new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; go(); }, { threshold: .5 }).observe(box);
  document.addEventListener('visibilitychange', go);
  reduced.addEventListener('change', go);
}
