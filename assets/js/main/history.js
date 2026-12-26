// The history on About ([data-history], layouts/_shortcodes/milestones.html): a plain list whose years are written small, and the
// year of the milestone being read once large. It stays at the top of the window (CSS, content.css) while the list goes on and the
// small years go under it. When the next milestone comes up, the figures that differ roll on to its year, upwards as the page
// goes down. With reduced motion it changes at once. Without script the list stands alone (html.history-live, set in head.html).
const root = document.querySelector('[data-history]');

function start() {
  const large = root.querySelector('.history__year'), rows = [...root.querySelectorAll('.milestones > li')];
  const marks = rows.map((row) => row.querySelector('.milestone__year')), years = marks.map((mark) => mark.textContent.trim());
  const reduced = matchMedia('(prefers-reduced-motion: reduce)'), wide = matchMedia('(min-width: 48em)');
  let read = -1, turns = [], frame = 0, seen = false, stale = true;

  // one place of the year: the old figure leaves, the new one comes in behind it, and the place takes its width (a 1 is narrow)
  const figure = (text) => Object.assign(document.createElement('span'), { textContent: text });
  function roll(place, text, down, late) {
    const before = place.lastElementChild, width = place.offsetWidth, next = figure(text);
    const way = (y) => `translateY(${(down ? y : -y) * 42}%)`, timing = { duration: 380, delay: 40 * late, easing: 'cubic-bezier(.23, 1, .32, 1)', fill: 'backwards' };
    place.append(next);
    if (reduced.matches) { before.remove(); return; }
    before.animate([{ opacity: 1 }, { opacity: 0, transform: way(-1) }], { ...timing, fill: 'both' }).finished.then(() => before.remove(), () => before.remove());
    next.animate([{ opacity: 0, transform: way(1) }, { opacity: 1, transform: 'none' }], timing);
    place.animate([{ width: `${width}px` }, { width: `${next.offsetWidth}px` }], timing);
  }
  // from year to year the figures roll one by one, to a word ("Next") and back the whole
  function write(year, down) {
    const now = [...large.children].map((place) => place.lastElementChild.textContent).join(''), split = (text) => (/^\d+$/.test(now + year) ? [...text] : [text]);
    if (large.children.length !== split(now).length) large.replaceChildren(...split(now).map((text) => { const place = document.createElement('span'); place.append(figure(text)); return place; }));
    split(year).map((text, i) => [large.children[i], text]).filter(([place, text]) => place.lastElementChild.textContent !== text).forEach(([place, text], late) => roll(place, text, down, late));
  }

  // where the page has to be for a milestone to be the one read: on a phone when the last line before it goes under the large year,
  // on a wider screen, where its headline stands beside the year, half way from the one before
  function measure() {
    const line = parseFloat(getComputedStyle(large).top) + (wide.matches ? large.offsetHeight / 2 : large.offsetHeight + 52);
    const middles = (wide.matches ? rows : marks).map((box) => { const { top, height } = box.getBoundingClientRect(); return top + scrollY + height / 2; });
    turns = middles.map((middle, i) => (wide.matches && i ? (middle + middles[i - 1]) / 2 : middle) - line);
    stale = false;
  }
  function tick() {
    frame = 0;
    if (stale) measure();
    const at = Math.max(0, turns.filter((turn) => turn <= scrollY).length - 1);
    if (at === read) return;
    write(years[at], at > read);
    read = at;
    root.dataset.year = years[at];
    rows.forEach((row, i) => row.classList.toggle('is-read', i === at));
  }
  const wake = () => { if (seen && !frame) frame = requestAnimationFrame(tick); };
  new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; wake(); }, { rootMargin: '25%' }).observe(root);
  new ResizeObserver(() => { stale = true; wake(); }).observe(root);
  addEventListener('scroll', wake, { passive: true });
}

if (root) start();
