// Lead-DBS in numbers (/about/numbers/). The pictures are drawn when the site is built (layouts/_partials/numbers-spread.html,
// numbers-ring.html); this lets them come in once and answer: the spread says a month's downloads, of all countries or of the one
// under the mouse or finger, the ring shows whom a country published with.
const number = new Intl.NumberFormat('en'), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const studies = (n) => `${number.format(n)} ${n === 1 ? 'study' : 'studies'}`;

function arrive(figure) {
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  figure.classList.add('is-waiting');
  const near = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { figure.classList.remove('is-waiting'); near.disconnect(); } }, { threshold: .2 });
  near.observe(figure);
}

function spread(figure) {
  arrive(figure);
  const order = figure.dataset.order.split(' '), tip = document.createElement('p'), cross = document.createElement('i');
  let months = null, names = null, asked = false;
  tip.className = 'numbers-tip'; cross.className = 'spread__cross'; tip.hidden = cross.hidden = true;
  figure.append(cross, tip);
  const load = () => {
    if (asked) return;
    asked = true;
    fetch(figure.dataset.figures).then((answer) => answer.json()).then((d) => {
      names = new Map(d.countries.map(([id, name]) => [id, name]));
      months = d.months.map(([month, by]) => ({ by, name: new Date(`${month}-15T00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }), all: Object.values(by).reduce((a, b) => a + b, 0) }));
    }).catch(() => { asked = false; });
  };
  const hide = () => { tip.hidden = cross.hidden = true; };
  const ask = (event) => {
    load();
    const plot = event.target.closest('[data-plot]');
    if (!months || !plot) { hide(); return; }
    const box = plot.getBoundingClientRect(), around = figure.getBoundingClientRect();
    const month = clamp(Math.floor((event.clientX - box.left) / box.width * months.length), 0, months.length - 1), { by, name, all } = months[month];
    const id = plot.dataset.plot === 'rows' && order[clamp(Math.floor((event.clientY - box.top) / box.height * order.length), 0, order.length - 1)];
    const requests = id ? by[id] || 0 : all;
    tip.innerHTML = '<b></b> <span></span>';
    tip.firstChild.textContent = id ? names.get(id) : name;
    tip.lastChild.textContent = `${number.format(requests)} request${requests === 1 ? '' : 's'}${id ? ` in ${name}` : ''}`;
    tip.hidden = cross.hidden = false;
    cross.style.setProperty('--x', 100 * (month + .5) / months.length);
    const x = event.clientX - around.left, y = event.clientY - around.top;
    tip.style.transform = `translate(${clamp(x + 14 + tip.offsetWidth > around.width ? x - 14 - tip.offsetWidth : x + 14, 0, around.width - tip.offsetWidth)}px, ${y - 40}px)`;
  };
  figure.addEventListener('pointerenter', load);
  figure.addEventListener('pointermove', ask);
  figure.addEventListener('pointerdown', ask);
  figure.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse') hide(); });
  figure.addEventListener('pointercancel', hide);
}

function ring(figure) {
  arrive(figure);
  const svg = figure.querySelector('svg'), list = figure.querySelector('[data-ring-list]'), title = figure.querySelector('[data-ring-title]');
  const lines = [...svg.querySelectorAll('.ring__line')], countries = [...svg.querySelectorAll('.ring__country')], named = new Map(countries.map((c) => [c.dataset.id, c.getAttribute('aria-label').split(':')[0]]));
  const [first, words] = [list.innerHTML, title.innerHTML];
  let held = null;
  // the lines and countries that are lit; none: all
  function light(lit, of) {
    svg.classList.toggle('is-asked', Boolean(lit));
    const seen = new Set(lit?.flatMap((line) => [line.dataset.a, line.dataset.b]));
    lines.forEach((line) => line.classList.toggle('is-on', Boolean(lit?.includes(line))));
    countries.forEach((c) => { c.classList.toggle('is-on', c.dataset.id === of); c.classList.toggle('is-with', seen.has(c.dataset.id)); c.setAttribute('aria-pressed', String(c.dataset.id === held)); });
  }
  function show(id) {
    if (!id) { light(null); if (list.innerHTML !== first) { list.innerHTML = first; title.innerHTML = words; } return; }
    const mine = lines.filter(({ dataset: d }) => d.a === id || d.b === id).sort((a, b) => b.dataset.n - a.dataset.n);
    light(mine, id);
    title.innerHTML = '<b></b><span class="num"></span>';
    title.firstChild.textContent = named.get(id);
    title.lastChild.textContent = studies(countries.find((c) => c.dataset.id === id).dataset.n);
    list.replaceChildren(...mine.slice(0, 10).map(({ dataset: d }) => {
      const row = document.createElement('li');
      row.innerHTML = '<span></span><span class="num"></span>';
      row.firstChild.textContent = named.get(d.a === id ? d.b : d.a);
      row.lastChild.textContent = d.n;
      row.dataset.a = d.a; row.dataset.b = d.b;
      row.style.setProperty('--of', d.n / mine[0].dataset.n);
      return row;
    }));
  }
  const of = (event) => event.target.closest?.('.ring__country')?.dataset.id;
  svg.addEventListener('pointerover', (event) => { if (event.pointerType === 'mouse') show(of(event) || held); });
  svg.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse') show(held); });
  svg.addEventListener('click', (event) => { const id = of(event); held = id === held ? null : id || null; show(held); });
  svg.addEventListener('focusin', (event) => { if (event.target.matches(':focus-visible')) show(of(event)); });
  svg.addEventListener('focusout', () => show(held));
  svg.addEventListener('keydown', (event) => {
    const i = countries.indexOf(event.target), step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (i < 0) return;
    if (step) { const next = countries[(i + step + countries.length) % countries.length]; countries[i].tabIndex = -1; next.tabIndex = 0; next.focus(); event.preventDefault(); }
    if (event.key === 'Enter' || event.key === ' ') { held = held === of(event) ? null : of(event); show(of(event)); event.preventDefault(); }
  });
  list.addEventListener('pointerover', (event) => {
    const row = event.target.closest('li');
    if (event.pointerType === 'mouse' && row) light(lines.filter(({ dataset: d }) => d.a === row.dataset.a && d.b === row.dataset.b), held);
  });
  list.addEventListener('pointerleave', () => show(held));
}

document.querySelectorAll('[data-spread]').forEach(spread);
document.querySelectorAll('[data-ring]').forEach(ring);
