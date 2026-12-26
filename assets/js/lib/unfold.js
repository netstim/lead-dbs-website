// A box that opens or closes in place (a fold, a group of the phone menu) grows or shrinks to its new height instead of
// jumping there, and what stands under it moves along. Its state changes with the click; clicked again halfway, it turns
// around from where it is. From the keyboard and with reduced motion it is open or closed at once.
//   box: what grows   change(): opens or closes what it holds
const running = new WeakMap(), reduced = matchMedia('(prefers-reduced-motion: reduce)');
const covers = CSS.supports('selector(::details-content)');   // or a closing fold would stand there empty: then it closes at once

export function unfold(box, change) {
  const height = () => box.getBoundingClientRect().height, from = height();
  running.get(box)?.cancel();
  change();
  const to = height(), way = Math.abs(to - from);
  if (way < 2 || reduced.matches || document.documentElement.classList.contains('by-key') || (to < from && box.matches('details') && !covers)) return;
  box.classList.add('is-unfolding');
  box.classList.toggle('is-closing', to < from);   // what it held stays in sight until it has closed (base.css)
  const run = box.animate({ height: [`${from}px`, `${to}px`] }, { duration: Math.min(260, Math.max(160, way / 2)), easing: 'cubic-bezier(.23, 1, .32, 1)' });
  running.set(box, run);
  run.onfinish = run.oncancel = () => { if (running.get(box) === run) { running.delete(box); box.classList.remove('is-unfolding', 'is-closing'); } };
}
