// What researchers say (home page, under the globe): one quote at a time, the next one every seven seconds while they are in view and
// neither a mouse nor the focus rests on them. Which one shows is a group of radio buttons (home.css); picking one ends the turns.
// With reduced motion they stand.
const box = document.querySelector('[data-quotes]');
if (box) {
  const picks = [...box.querySelectorAll('input')], reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let picked = false, seen = false, held = false, timer = 0;
  const next = () => { picks[(picks.findIndex((pick) => pick.checked) + 1) % picks.length].checked = true; };
  const go = () => {
    clearInterval(timer);
    if (!picked && !reduced.matches && seen && !held && !document.hidden) timer = setInterval(next, 7000);
  };
  const hold = (on) => { held = on; go(); };
  // a press on the one that shows changes nothing, but it is a choice too
  for (const type of ['change', 'click']) box.querySelector('fieldset').addEventListener(type, () => { picked = true; go(); });
  box.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') hold(true); });
  box.addEventListener('pointerleave', () => hold(false));
  box.addEventListener('focusin', (event) => { if (event.target.matches(':focus-visible')) hold(true); });
  box.addEventListener('focusout', () => hold(false));
  new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; go(); }, { threshold: .5 }).observe(box);
  document.addEventListener('visibilitychange', go);
  reduced.addEventListener('change', go);
}
