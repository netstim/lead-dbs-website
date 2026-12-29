// Lead-DBS in numbers (/about/numbers/). The pictures are drawn when the site is built (layouts/_partials/numbers-spread.html,
// numbers-ring.html); this lets them come in once and answer: the spread says a month's downloads, of all countries or of the one
// under the mouse or finger, the ring shows whom a country published with, and the studies of any two.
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

// The panel beside the ring shows one of three lists: the pairs with the most studies, the partners of a country, the studies of a pair.
// While nothing is chosen it follows the mouse from country to country. A press on a country, a line or a row chooses; from then on
// the mouse only lights the picture, so that the list can be read and reached.
const FOLD = 10;   // rows before "Show all", where the list stands under the ring (numbers.css has the same number)

function ring(figure) {
  arrive(figure);
  const $ = (name) => figure.querySelector(`[data-ring-${name}]`);
  const svg = figure.querySelector('svg'), list = $('list'), title = $('title'), back = $('back'), more = $('more'), tip = document.createElement('p');
  const countries = [...svg.querySelectorAll('.ring__country')], named = new Map(countries.map((c) => [c.dataset.id, c.getAttribute('aria-label').split(':')[0]]));
  const lines = [...svg.querySelectorAll('.ring__line')].map((path) => ({ path, ends: [path.dataset.a, path.dataset.b], n: Number(path.dataset.n), points: curve(path) }));
  const of = (id) => lines.filter((line) => line.ends.includes(id)).sort((a, b) => b.n - a.n);
  const pairName = (line) => line.ends.map((id) => named.get(id)).join(' – ');
  const hint = [...title.childNodes], top = [...list.children].map((row) => lines.find(({ ends: [a, b] }) => a === row.dataset.a && b === row.dataset.b));
  let country = null, pair = null, shown, papers = null, asked = null;
  tip.className = 'numbers-tip'; tip.hidden = true;
  figure.append(tip);

  // ---------------------------------------------------------------- the picture
  // a line as short straight pieces, to find the one next to the mouse
  function curve(path) {
    const [ax, ay, bx, by, cx, cy, dx, dy] = path.getAttribute('d').match(/-?[\d.]+/g).map(Number);
    return Array.from({ length: 25 }, (_, i) => { const t = i / 24, u = 1 - t, w = [u ** 3, 3 * u * u * t, 3 * u * t * t, t ** 3]; return [w[0] * ax + w[1] * bx + w[2] * cx + w[3] * dx, w[0] * ay + w[1] * by + w[2] * cy + w[3] * dy]; });
  }
  function nearest(event) {
    const frame = svg.getScreenCTM();
    if (!frame) return null;
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(frame.inverse());
    let best = null, least = (event.pointerType === 'mouse' ? 7 : 16) / frame.a;
    for (const line of country ? of(country) : lines) for (let i = 1; i < line.points.length; i++) {
      const [ax, ay] = line.points[i - 1], [bx, by] = line.points[i], [dx, dy] = [bx - ax, by - ay];
      const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1), d = Math.hypot(ax + t * dx - x, ay + t * dy - y);
      if (d < least) { least = d; best = line; }
    }
    return best;
  }
  // what is lit: some lines and their countries, the ones asked for by name; nothing: all
  function light(lit, ids = []) {
    svg.classList.toggle('is-asked', Boolean(lit));
    const seen = new Set(lit?.flatMap((line) => line.ends));
    lines.forEach((line) => line.path.classList.toggle('is-on', Boolean(lit?.includes(line))));
    countries.forEach(({ classList, dataset: { id } }) => { classList.toggle('is-on', ids.includes(id)); classList.toggle('is-with', seen.has(id)); });
  }
  const rest = () => { if (pair) light([pair], pair.ends); else if (country) light(of(country), [country]); else light(null); };

  // ---------------------------------------------------------------- the panel
  const words = (first, last) => { const a = document.createElement('b'), b = document.createElement('span'); a.textContent = first; b.className = 'num'; b.textContent = last; return [a, b]; };
  function row(line, name, most) {
    const item = document.createElement('li'), button = document.createElement('button'), [a, b] = [document.createElement('span'), document.createElement('span')];
    item.style.setProperty('--of', line.n / most);
    button.type = 'button'; button.className = 'press-row'; button.setAttribute('aria-label', `${name}: ${studies(line.n)}`);
    a.textContent = name; b.className = 'num'; b.textContent = number.format(line.n);
    button.append(a, b);
    button.addEventListener('click', () => { choose(country, line); focus(back, { preventScroll: true }); });
    item.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') light([line], line.ends); });
    item.append(button);
    return item;
  }
  function paper(study) {
    const item = document.createElement('li'), link = document.createElement('a'), [name, source] = [document.createElement('span'), document.createElement('span')];
    link.className = 'ring__study'; link.href = study.url;
    name.textContent = study.title;
    source.textContent = [study.by && study.by + (study.more ? ' et al.' : ''), study.journal, study.year].filter(Boolean).join('\u00a0· ');
    link.append(name, source);
    item.append(link);
    // the study may have more countries than the two
    item.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') light(lines.filter(({ ends }) => ends.every((id) => study.countries.includes(id))), study.countries); });
    return item;
  }
  function fill(rows) {
    list.replaceChildren(...rows);
    list.scrollTop = 0;
    list.classList.remove('is-all');
    more.hidden = rows.length <= FOLD;
    more.textContent = `Show all ${rows.length}`;
    fade();
  }
  const load = () => (papers ??= fetch(figure.dataset.studies).then((answer) => { if (!answer.ok) throw new Error(answer.status); return answer.json(); }).catch(() => { papers = null; return null; }));
  async function tell(id, line) {
    const partners = id ? of(id) : top;
    line ??= id && partners.length === 1 ? partners[0] : null;   // a country with one partner shows its studies at once
    const key = line ?? id;
    if (shown === key) return;
    shown = key;
    title.replaceChildren(...(line ? words(pairName(line), studies(line.n)) : id ? words(named.get(id), studies(Number(countries.find((c) => c.dataset.id === id).dataset.n))) : hint));
    if (!line) { fill(partners.map((partner) => row(partner, id ? named.get(partner.ends.find((end) => end !== id)) : pairName(partner), partners[0].n))); return; }
    const all = await load();
    if (shown !== key) return;
    if (all) { fill(all.filter((study) => line.ends.every((end) => study.countries.includes(end))).map(paper)); return; }
    const item = document.createElement('li'), link = document.createElement('a');   // no answer: the page with all studies, and the next try loads again
    link.className = 'ring__study'; link.href = figure.dataset.all; link.textContent = 'All studies';
    item.append(link);
    fill([item]);
    shown = null;
  }
  // the focus moves along only for the keyboard: Safari draws its frame after a tap too
  const focus = (node, how) => { if (document.documentElement.classList.contains('by-key')) node?.focus(how); };
  function choose(id, line = null) {
    [country, pair] = [id, line];
    back.hidden = !pair;
    back.setAttribute('aria-label', country ? `Back to ${named.get(country)}` : 'Back to the list');
    countries.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.id === country)));
    tip.hidden = true;
    rest();
    tell(country, pair);
  }
  function leave() {
    const line = pair;
    choose(country);
    const rows = country ? of(country) : top, i = rows.indexOf(line);
    if (i >= FOLD) { list.classList.add('is-all'); more.hidden = true; }
    focus(list.children[i]?.querySelector('button'));
  }
  back.addEventListener('click', leave);
  more.addEventListener('click', () => {
    list.classList.add('is-all');
    more.hidden = true;
    focus(list.children[FOLD]?.querySelector('a, button'), { preventScroll: true });
  });
  const fade = () => list.classList.toggle('has-more', list.scrollHeight - list.clientHeight - list.scrollTop > 2);
  list.addEventListener('scroll', fade, { passive: true });
  new ResizeObserver(fade).observe(list);

  // ---------------------------------------------------------------- a mouse, a finger, the keys
  const on = (event) => event.target.closest?.('.ring__country')?.dataset.id;
  function point(event) {
    if (event.pointerType !== 'mouse') return;
    const id = on(event), line = id ? null : nearest(event), chosen = country || pair;
    svg.classList.toggle('is-near', Boolean(line));
    if (asked !== (id ?? line)) {
      asked = id ?? line;
      if (id) light(of(id), [id]); else if (line) light([line], line.ends); else rest();
      if (!chosen) tell(id ?? null);
    }
    tip.hidden = !(line || (id && chosen));
    if (tip.hidden) return;
    tip.replaceChildren(...words(line ? pairName(line) : named.get(id), ''));
    tip.lastChild.textContent = ` ${studies(line ? line.n : Number(countries.find((c) => c.dataset.id === id).dataset.n))}`;
    const around = figure.getBoundingClientRect(), x = event.clientX - around.left;
    tip.style.transform = `translate(${clamp(x + 14 + tip.offsetWidth > around.width ? x - 14 - tip.offsetWidth : x + 14, 0, around.width - tip.offsetWidth)}px, ${event.clientY - around.top - 40}px)`;
  }
  svg.addEventListener('pointermove', point);
  svg.addEventListener('pointerleave', (event) => {
    if (event.pointerType !== 'mouse') return;
    asked = null; tip.hidden = true;
    rest(); tell(country, pair);
  });
  svg.addEventListener('click', (event) => {
    const id = on(event), line = id ? null : nearest(event);
    if (id) choose(id === country && !pair ? null : id);
    else if (line) choose(country, line === pair ? null : line);
    else choose(null);
  });
  // on the figure: Chrome gives an svg with a listener for the focus a focus of its own
  figure.addEventListener('focusin', (event) => { const id = event.target.matches(':focus-visible') && on(event); if (id) { light(of(id), [id]); if (!country && !pair) tell(id); } });
  figure.addEventListener('focusout', (event) => { if (on(event)) { rest(); tell(country, pair); } });
  svg.addEventListener('keydown', (event) => {
    const i = countries.indexOf(event.target), step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (i < 0) return;
    if (step) { const next = countries[(i + step + countries.length) % countries.length]; countries[i].tabIndex = -1; next.tabIndex = 0; next.focus(); event.preventDefault(); }
    if (event.key === 'Enter' || event.key === ' ') { const id = on(event); choose(id === country && !pair ? null : id); event.preventDefault(); }
  });
  // on the page, since a press on a line leaves the focus there
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !(country || pair) || document.querySelector('dialog[open]')) return;
    if (pair && figure.contains(document.activeElement)) leave(); else choose(pair ? country : null);
  });
  list.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse') rest(); });
  for (const type of ['pointerenter', 'pointerdown', 'focusin']) figure.addEventListener(type, load);
  tell(null);
}

document.querySelectorAll('[data-spread]').forEach(spread);
document.querySelectorAll('[data-ring]').forEach(ring);
