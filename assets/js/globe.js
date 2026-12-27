// The globe of the home page (#worldwide), a shell of glass drawn with the pen of the journey (lib/draft.js). It replays who uses
// Lead-DBS from November 2015 to now, in seven seconds: with its first download a country lights up, coral for a moment and then
// blue, and with the first study two countries published together a fiber grows between them, brighter with every further one. The globe
// turns from Asia to the Atlantic meanwhile and comes to rest. The round button pauses it and plays it again, the bar goes to a month, a
// mouse or a finger turns it and asks a country for its downloads so far. With reduced motion it shows the end, still.
// Without WebGL or the data the section shows its words (.is-unavailable).
// The land: assets/data/globe.json (tools/globe.py), its lines and countries: globe.bin and globe-countries.png (tools/globe_lines.py).
// The downloads: data/downloads.json (tools/downloads.py); the studies and their countries: data/study-countries.json
// (tools/study_countries.py). layouts/home.html publishes both as one file. All are fetched when the section comes near the screen.
import { clamp, mix } from './lib/space.js';
import { drafter } from './lib/draft.js';
import { hand } from './lib/hand.js';
import { showPlayState } from './lib/play-state.js';

const RADIUS = 100, FAR = 620, REPLAY = 7000;  // the globe's radius, the eye's distance; ms the replay takes: nobody waits longer, and the figures at its end are the ones that count
const WEST = -24, NORTH = 41, SWEEP = 118, TILT = 44;   // where it looks at the end (the north Atlantic, between the countries that publish together most); how far east of it it starts; how far it can be tilted
const RAD = Math.PI / 180;
const at = (lon, lat) => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)];
// a turn that starts and stops softly and is even in between
const turning = (x, soft = .12) => (x < soft ? x * x / 2 / soft : x > 1 - soft ? 1 - soft - (1 - x) ** 2 / 2 / soft : x - soft / 2) / (1 - soft);

const SEA = [.3, .36, .45], LAND = [.38, .45, .56], REACHED = [.5, .66, 1], FLASH = [.96, .42, .34], INK = [.86, .9, .95];

const FIBRE = [[.98, .66, .36], [.93, .34, .27], [.78, .27, .52]];

function start(section, map, downloads, drawn, image) {
  const $ = (name) => section.querySelector(`[data-globe-${name}]`);
  const canvas = section.querySelector('[data-globe]'), tip = $('tip'), button = $('pause'), bar = $('bar');
  const pen = drafter(canvas), number = new Intl.NumberFormat('en'), reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const months = downloads.months.length;
  const names = downloads.months.map(([month]) => new Date(`${month}-15T00:00Z`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }));

  // per country its running total at the start of every month and at the end; one that the map doesn't have only counts
  const sum = (of) => downloads.months.reduce((list, [, by]) => [...list, list.at(-1) + of(by)], [0]);
  const all = sum((by) => Object.values(by).reduce((a, b) => a + b, 0));
  const countries = downloads.countries.map(([id, name]) => {
    const i = map.ids.indexOf(id);
    return { name, index: i + 1, up: i < 0 ? null : at(map.pins[2 * i], map.pins[2 * i + 1]), sum: sum((by) => by[id] || 0), born: null, share: 0 };
  });
  const of = new Map(countries.map((country) => [country.index, country])), most = Math.log1p(downloads.countries[0][2]);
  const upTo = (list, clock) => { const i = Math.min(months - 1, Math.floor(clock)); return list[i] + (list[i + 1] - list[i]) * (clock - i); };

  // the published studies: only their year is known, so within a year they are spread evenly, in the last one over the months it has had
  const [opens, closes] = [downloads.months[0][0], downloads.months.at(-1)[0]].map((month) => month.slice(0, 4) - -(month.slice(5) - 1) / 12);
  const studiesBy = (time) => Object.entries(downloads.studies).reduce((n, [year, count]) => n + count * clamp((time - year) / Math.min(1, closes + 1 / 12 - year)), 0);

  // the countries that published together: per pair the moment of each study, counted in months as the clock is; within a year the studies are spread evenly
  const inYear = {}, pairs = new Map();
  downloads.joint.forEach(({ year, countries: ids }) => { (inYear[year] ??= []).push(ids); });
  for (const [year, list] of Object.entries(inYear)) list.forEach((ids, n) => {
    const moment = Math.min(months - .01, (year - opens + (n + .5) / list.length * Math.min(1, closes + 1 / 12 - year)) * 12);
    ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => {
      const key = [a, b].sort().join(), [from, to] = key.split(',').map((id) => map.ids.indexOf(id));
      if (from < 0 || to < 0) return;
      if (!pairs.has(key)) pairs.set(key, { ends: [from, to], moments: [], born: null });
      pairs.get(key).moments.push(moment);
    }));
  });
  for (const pair of pairs.values()) pair.moments.sort((a, b) => a - b);

  // what a mouse can ask: a net of points, each with its country
  const owner = [], places = [];
  map.rows.forEach((row, r) => {
    const lat = map.south + r * map.step, around = row.reduce((n, run, i) => n + (i % 2 ? 0 : run), 0);
    for (let i = 0, j = 0; i < row.length; i += 2) for (let n = row[i]; n; n--, j++) if (row[i + 1]) { owner.push(row[i + 1]); places.push(at(360 * (j + .5 * (r % 2)) / around - 180, lat)); }
  });
  // the ball, its grid, the coasts and the borders
  const p = [], f = [], ROWS = 48, COLUMNS = 96;
  for (let r = 0; r <= ROWS; r++) for (let c = 0; c <= COLUMNS; c++) {
    p.push(...at(360 * c / COLUMNS - 180, 180 * r / ROWS - 90).map((x) => x * RADIUS));
    if (r && c) { const n = r * (COLUMNS + 1) + c; f.push(n - COLUMNS - 2, n - COLUMNS - 1, n - 1, n - COLUMNS - 1, n, n - 1); }
  }
  const lift = (lon, lat, by = .15) => at(lon, lat).map((x) => x * (RADIUS + by)), run = (n, each) => Array.from({ length: n + 1 }, (_, i) => each(i / n));
  const head = new Uint16Array(drawn, 0, 2), sizes = new Uint16Array(drawn, 4, head[0] + head[1]), numbers = new Int16Array(drawn, 4 + 2 * sizes.length), traced = [];
  let from = 0;
  for (const size of sizes) { traced.push({ points: Array.from({ length: size }, () => lift(numbers[from++] / 100, numbers[from++] / 100)) }); }
  const grid = [];
  for (let lon = -180; lon < 180; lon += 30) grid.push({ points: run(60, (t) => lift(lon, 160 * t - 80, .05)) });
  for (let lat = -60; lat <= 60; lat += 30) grid.push({ points: run(120, (t) => lift(360 * t - 180, lat, .05)) });
  // a long coast is drawn in as many groups as the graphics card needs
  const inGroups = (list) => { const out = []; let part = [], n = 0; for (const line of list) { if (n + line.points.length > 32000) { out.push(pen.lines(part)); part = []; n = 0; } part.push(line); n += line.points.length; } return [...out, pen.lines(part)]; };
  const groups = { ball: pen.body(Float32Array.from(p), Uint16Array.from(f)), coasts: inGroups(traced.slice(0, head[0])), borders: inGroups(traced.slice(head[0])), grid: pen.lines(grid), ...Object.fromEntries(['strong', 'middle', 'faint', 'ends'].map((name) => [name, pen.lines([{ points: [[0, 0, 0], [0, 0, 1]] }])])) };
  // from one country to the other, the higher the further it is
  const arc = (a, b) => { const angle = Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1)), s = Math.sin(angle) || 1, n = 8 + Math.ceil(angle * 14); return run(n, (t) => { const u = Math.sin((1 - t) * angle) / s, v = Math.sin(t * angle) / s, h = RADIUS * (1.002 + .3 * (angle / Math.PI) ** .9 * Math.sin(Math.PI * t)); return [0, 1, 2].map((c) => (u * a[c] + v * b[c]) * h); }); };
  for (const pair of pairs.values()) pair.arc = arc(...pair.ends.map((i) => at(map.pins[2 * i], map.pins[2 * i + 1])));
  const colours = new Uint8Array(256 * 4), paint = pen.picture(1, colours);
  pen.picture(0, image);

  let clock = reduced.matches ? months : 0, playing = !reduced.matches, seen = false, frame = 0, last = 0, told = 0;
  let asked = null, project = null, eye = null;

  // ---------------------------------------------------------------- a picture
  function light(now) {
    let glowing = false;
    const strong = [], middle = [], faint = [], ends = [];
    colours.fill(0);
    map.ids.forEach((_, i) => colours.set([...LAND.map((v) => 255 * v), 255 * .55], 4 * (i + 1)));
    for (const country of countries) {
      const requests = upTo(country.sum, clock);
      if (requests < .5) { country.born = null; country.share = country.lit = 0; continue; }
      country.born ??= now;
      const age = (now - country.born) / 1000, grown = 1 - (1 - clamp(age / .65)) ** 3;
      if (age < 1.1) glowing = true;
      country.share = Math.log1p(requests) / most;
      country.lit = clamp(age / .45);
      const glow = 1 - clamp(age / 1.1), full = country.lit * (.45 + .55 * country.share);
      if (country.index) colours.set([...LAND.map((v, c) => 255 * mix(mix(v, REACHED[c], full), FLASH[c], .9 * glow)), 255 * mix(.55, 1, full)], 4 * country.index);
      if (!country.up) continue;
      country.tip = country.up.map((x) => x * RADIUS);
      ends.push({ points: [country.tip, country.up.map((x) => x * (RADIUS + .9))] });
    }
    for (const pair of pairs.values()) {
      const studies = pair.moments.filter((moment) => moment <= clock).length;
      if (!studies) { pair.born = null; continue; }
      pair.born ??= now;
      const age = (now - pair.born) / 1000, reach = Math.max(2, Math.ceil(pair.arc.length * (1 - (1 - clamp(age / 1.1)) ** 2)));
      if (age < 1.1) glowing = true;
      (studies >= 10 ? strong : studies >= 3 ? middle : faint).push({ points: pair.arc.slice(0, reach), phase: (pair.ends[0] * .618 + pair.ends[1] * .37) % 1 });
    }
    pen.picture(1, colours, paint);
    for (const [name, list] of Object.entries({ strong, middle, faint, ends })) groups[name] = list.length ? pen.lines(list, groups[name]) : { ...groups[name], count: 0 };
    return glowing;
  }
  const view = () => [WEST + SWEEP * (1 - turning(clock / months)) + held.turned[0], NORTH + held.turned[1]];
  function draw() {
    const [azimuth, elevation] = view();
    eye = at(azimuth, elevation);
    ({ land: project } = pen.frame({ target: [0, 0, 0], dist: FAR, azimuth, elevation, scale: radius() * Math.sqrt(FAR * FAR - RADIUS * RADIUS) / RADIUS }));
    // a shell of glass, as the brain of the journey: the coasts of the far side shine through
    for (const lines of groups.coasts) pen.drawLines(lines, { ink: INK, alpha: .1, wide: 0, thin: .6, through: true });
    pen.drawBody(groups.ball, { tint: [.42, .54, .74], light: .26, ink: INK, gap: 0, far: 900, outline: .7, mapped: 1 });
    for (const lines of groups.coasts) pen.drawLines(lines, { ink: INK, alpha: .62, wide: 0, thin: .8, solid: false });
    const fibre = { colours: FIBRE, solid: false, reach: 170, wide: .2, wave: 150, time: performance.now() / 5200, bias: .0008 };
    pen.drawLines(groups.faint, { ...fibre, alpha: .2, thin: .7 });
    pen.drawLines(groups.middle, { ...fibre, alpha: .5, thin: .85 });
    pen.drawLines(groups.strong, { ...fibre, alpha: .95, thin: 1.3, wide: .32, run: .7 });
    pen.drawLines(groups.ends, { ink: [1, .8, .7], wide: 1.1, thin: 2, bias: .002 });
  }
  const radius = () => pen.width * .41;   // of the globe, in px

  // ---------------------------------------------------------------- the words beside it
  const say = (node, text) => { if (node.firstChild.data !== text) node.firstChild.data = text; };
  function tell(now) {
    $('progress').style.transform = `scaleX(${Math.max(.008, clock / months)})`;
    if (playing && now - told < 60) return;   // the figures change sixteen times a second at most
    told = now;
    say($('total'), number.format(Math.round(upTo(all, clock))));
    say($('countries'), String(countries.filter((country) => country.born !== null).length));
    say($('studies'), number.format(Math.round(studiesBy(opens + clock / 12))));
    say($('now'), names[Math.min(months - 1, Math.floor(clock))]);
    answer();
  }
  const show = () => { button.disabled = false; showPlayState(button, playing, 'the globe'); };

  // ---------------------------------------------------------------- time
  function tick(now) {
    frame = 0;
    if (!seen || document.hidden || !pen.width) return;
    const passed = clamp(now - last, 0, 64);
    last = now;
    if (playing) {
      clock = Math.min(months, clock + passed * months / REPLAY);
      if (clock === months) { playing = false; show(); }
    }
    const running = held.run(passed), glowing = light(now);
    draw();
    tell(now);
    if (playing || glowing || running) wake();
  }
  const wake = () => { if (!frame) frame = requestAnimationFrame(tick); };
  const go = () => { if (!frame) last = performance.now(); wake(); };   // after a rest
  // to another moment: who had downloads by then is lit at once
  function seek(to) {
    clock = to;
    countries.forEach((country) => { country.born = upTo(country.sum, clock) < .5 ? null : country.born ?? -1e6; });
    for (const pair of pairs.values()) pair.born = pair.moments[0] <= clock ? pair.born ?? -1e6 : null;
    told = 0;
    go();
  }

  button.addEventListener('click', () => {
    playing = !playing;
    if (playing && clock >= months) seek(0);
    show();
    go();
  });
  // a press on the bar only counts once it moves sideways or lifts, so a scroll that starts there stays a scroll
  const pull = (event) => { const box = bar.getBoundingClientRect(); seek(clamp((event.clientX - box.left) / box.width) * months); };
  bar.addEventListener('pointerdown', (event) => bar.setPointerCapture(event.pointerId));
  bar.addEventListener('pointermove', (event) => { if (bar.hasPointerCapture(event.pointerId)) pull(event); });
  bar.addEventListener('click', pull);

  // ---------------------------------------------------------------- a hand on it
  // the country under a point of the canvas: its tip, or the nearest dot of land on this side
  function find(x, y) {
    const near = (place, reach) => { const [a, b] = project(place), d = Math.hypot(a - x, b - y); return d < reach && d; };
    const front = (up) => up[0] * eye[0] + up[1] * eye[1] + up[2] * eye[2] > RADIUS / FAR;
    let best = null, least = 12;
    for (const country of countries) if (country.lit && country.up && front(country.up)) { const d = near(country.tip, least); if (d !== false) { best = country; least = d; } }
    if (best || Math.hypot(x - pen.width / 2, y - pen.height / 2) > radius() + 2) return best;
    least = Math.max(8, radius() * map.step * RAD * 1.4);
    places.forEach((up, i) => {
      if (!front(up)) return;
      const d = near(up.map((c) => c * RADIUS), least);
      if (d !== false) { best = of.get(owner[i]); least = d; }
    });
    return best?.lit ? best : null;
  }
  function answer() {
    if (!asked) return;
    const { country, x, y } = asked, requests = Math.round(upTo(country.sum, clock));
    if (!requests) { unask(); return; }
    tip.innerHTML = '<b></b> <span></span>';
    tip.firstChild.textContent = country.name;
    tip.lastChild.textContent = `${number.format(requests)} request${requests === 1 ? '' : 's'} by ${names[Math.min(months - 1, Math.floor(clock))]}`;
    tip.hidden = false;
    const room = canvas.parentElement.clientWidth - tip.offsetWidth - 8;   // on a phone the canvas is wider than its frame
    tip.style.transform = `translate(${clamp(x + canvas.offsetLeft + 14, 8, room)}px, ${Math.max(0, y - 40)}px)`;
  }
  function ask(event) {
    const box = canvas.getBoundingClientRect(), x = event.clientX - box.left, y = event.clientY - box.top, country = project && find(x, y);
    asked = country ? { country, x, y } : null;
    if (asked) answer(); else unask();
  }
  const unask = () => { asked = null; tip.hidden = true; };
  const held = hand(canvas, { degrees: () => 1 / RAD / radius(), tilt: TILT, still: () => reduced.matches, wake: go, tap: ask, grab: unask });
  canvas.addEventListener('pointermove', (event) => { if (event.pointerType === 'mouse' && !held.held) ask(event); });
  canvas.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse') unask(); });

  new ResizeObserver(() => { if (pen.resize()) go(); }).observe(canvas);
  new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; if (seen) go(); }).observe(canvas);
  new MutationObserver(go).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  document.addEventListener('visibilitychange', go);
  reduced.addEventListener('change', () => { if (reduced.matches) { playing = false; seek(months); } show(); });
  canvas.addEventListener('webglcontextlost', () => section.classList.add('is-unavailable'));
  if (reduced.matches) seek(months);
  show();
}

const section = document.getElementById('worldwide');
if (section) {
  const near = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    near.disconnect();
    const get = (address, as) => fetch(address).then((answer) => { if (!answer.ok) throw new Error(answer.status); return answer[as](); });
    const picture = async (address) => { const image = new Image(); image.src = address; await image.decode(); return image; };
    const { map, downloads, lines, places } = section.dataset;
    Promise.all([get(map, 'json'), get(downloads, 'json'), get(lines, 'arrayBuffer'), picture(places)]).then((data) => start(section, ...data))
      .catch(() => section.classList.add('is-unavailable'));
  }, { rootMargin: '800px 0px' });
  near.observe(section);
}
