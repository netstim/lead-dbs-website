// The globe of the home page (#worldwide, "Lead-DBS worldwide"): the land in dots of light, like the journey and the other
// drawings (lib/dots.js). It replays the downloads of Lead-DBS from November 2015 to now, in seven seconds: with its first
// download a country lights up, coral for a moment and then blue, and grows a small electrode with a coral tip; both grow as
// its downloads add up. The globe turns from Asia to Europe meanwhile and comes to rest. The round button pauses it and plays it again, the
// bar goes to a month, a mouse or a finger turns it and asks a country for its downloads so far. With reduced motion it shows
// the end, still. Without WebGL or the data the section shows its words (.is-unavailable).
// The land: assets/data/globe.json (tools/globe.py). The downloads: data/downloads.json (tools/downloads.py), published by
// layouts/home.html. Both are fetched when the section comes near the screen.
import { dotter, dots, add, clamp, CORAL, GREY, MIST, WHITE, between } from './lib/dots.js';
import { hand } from './lib/hand.js';
import { showPlayState } from './lib/play-state.js';

const RADIUS = 100, FAR = 620, REPLAY = 7000;  // the globe's radius, the eye's distance; ms the replay takes: nobody waits longer, and the figures at its end are the ones that count
const WEST = -1, NORTH = 37, SWEEP = 118, TILT = 44;   // where it looks at the end (Europe, where the electrodes stand closest, with America still at the rim); how far east of it it starts; how far it can be tilted
const RAD = Math.PI / 180;
const at = (lon, lat) => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)];
// a turn that starts and stops softly and is even in between
const turning = (x, soft = .12) => (x < soft ? x * x / 2 / soft : x > 1 - soft ? 1 - soft - (1 - x) ** 2 / 2 / soft : x - soft / 2) / (1 - soft);

function start(section, map, downloads) {
  const $ = (name) => section.querySelector(`[data-globe-${name}]`);
  const canvas = section.querySelector('[data-globe]'), tip = $('tip'), button = $('pause'), bar = $('bar');
  const pen = dotter(canvas), number = new Intl.NumberFormat('en'), reduced = matchMedia('(prefers-reduced-motion: reduce)');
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

  // the land; a country too small for a dot of its own has its electrode
  const count = map.rows.reduce((n, row) => n + row.reduce((m, run, i) => m + (i % 2 || !row[i + 1] ? 0 : run), 0), 0);
  const land = dots(count), owner = new Uint16Array(count), places = [];
  map.rows.forEach((row, r) => {
    const lat = map.south + r * map.step, around = row.reduce((n, run, i) => n + (i % 2 ? 0 : run), 0);
    for (let i = 0, j = 0; i < row.length; i += 2) for (let n = row[i]; n; n--, j++) if (row[i + 1]) {
      const up = at(360 * (j + .5 * (r % 2)) / around - 180, lat);
      owner[land.length] = row[i + 1];
      places.push(up);
      land.at(up.map((x) => x * RADIUS));
    }
  });
  // the water: a few faint dots on every third circle, so that the globe stays round where there is no land
  const sea = dots(4000);
  for (let r = 0; r < map.rows.length + 20; r += 3) {
    const lat = -82.5 + r * map.step;
    for (let j = 0, n = Math.round(360 * Math.cos(lat * RAD) / map.step / 3); j < n; j++) sea.at(at(360 * (j + .5 * (r % 2)) / n - 180, lat).map((x) => x * RADIUS));
  }
  const STEM = 1.15, flash = dots(count), stems = dots(countries.length * 16), tips = dots(countries.length);
  const groups = { land: pen.group(land), sea: pen.group(sea), flash: pen.group(flash), stems: pen.group(stems), tips: pen.group(tips) };
  const bytes = land.bytes(), STRIDE = bytes.length / count;

  let clock = reduced.matches ? months : 0, playing = !reduced.matches, seen = false, frame = 0, last = 0, told = 0;
  let asked = null, project = null, eye = null;

  // ---------------------------------------------------------------- a picture
  const lamp = [-.12, .5, .86];   // where the light comes from, as the eye sees it: from the left, from above, from the front
  function light(now) {
    let glowing = false;
    const [azimuth, elevation] = view(), front = at(azimuth, elevation), right = at(azimuth + 90, 0), top = at(azimuth, elevation + 90);
    const sun = front.map((x, c) => lamp[0] * right[c] + lamp[1] * top[c] + lamp[2] * x);
    const facing = (up, way) => up[0] * way[0] + up[1] * way[1] + up[2] * way[2];
    // soft light on a ball: bright towards the lamp, dark away from it, and quiet at the rim, where the dots crowd
    const shade = (up) => clamp(-.08 + 1.15 * facing(up, sun)) * clamp(.12 + 1.8 * facing(up, front));
    flash.length = stems.length = tips.length = 0;
    for (const country of countries) {
      const requests = upTo(country.sum, clock);
      if (requests < .5) { country.born = null; country.share = country.lit = 0; continue; }
      country.born ??= now;
      const age = (now - country.born) / 1000, grown = 1 - (1 - clamp(age / .65)) ** 3;
      if (age < 1.1) glowing = true;
      country.share = Math.log1p(requests) / most;
      country.lit = clamp(age / .45);
      country.glow = 1 - clamp(age / 1.1);
      if (!country.up) continue;
      const tall = (3.5 + 11.5 * country.share) * grown;
      for (let h = STEM; h < tall - 1; h += STEM) stems.at(country.up.map((x) => x * (RADIUS + h)));
      country.tip = country.up.map((x) => x * (RADIUS + tall));
      tips.at(country.tip, 0, { weight: (.35 + .65 * country.share) * country.lit * clamp(.15 + 1.1 * shade(country.up)) });
    }
    for (let i = 0; i < count; i++) {
      const country = of.get(owner[i]), lit = country?.lit || 0;
      bytes[i * STRIDE + 15] = 255 * shade(places[i]) * (lit ? .26 + lit * (.14 + .6 * country.share) : .26);
      bytes[i * STRIDE + 22] = 255 * lit;
      if (lit && country.glow) flash.at(places[i].map((x) => x * RADIUS), 0, { weight: country.glow });
    }
    pen.group(land, groups.land);
    for (const [name, list] of Object.entries({ flash, stems, tips })) groups[name] = pen.group(list, groups[name]);
    return glowing;
  }
  const view = () => [WEST + SWEEP * (1 - turning(clock / months)) + held.turned[0], NORTH + held.turned[1]];
  function draw() {
    const [azimuth, elevation] = view();
    eye = at(azimuth, elevation);
    project = pen.frame({ target: [0, 0, 0], dist: FAR, azimuth, elevation, scale: radius() * Math.sqrt(FAR * FAR - RADIUS * RADIUS) / RADIUS });
    const look = { far: RADIUS, behind: .1, least: 1.2 };
    pen.draw(groups.sea, { ...look, tint: GREY, size: .8, alpha: .14 });
    pen.draw(groups.land, { ...look, tint: GREY, hot: between(WHITE, MIST, .55), size: 1.25, alpha: 1.9 });
    pen.draw(groups.flash, { ...look, tint: CORAL, size: 1.25, alpha: .8 });
    pen.draw(groups.stems, { ...look, tint: WHITE, size: .5, alpha: .3, behind: 0 });
    pen.draw(groups.tips, { ...look, tint: CORAL, size: 1.7, least: 2.6, alpha: 1, behind: 0 });
  }
  const radius = () => pen.width * .43;   // of the globe, in px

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
    const json = (address) => fetch(address).then((answer) => { if (!answer.ok) throw new Error(answer.status); return answer.json(); });
    Promise.all([json(section.dataset.map), json(section.dataset.downloads)]).then((data) => start(section, ...data))
      .catch(() => section.classList.add('is-unavailable'));
  }, { rootMargin: '800px 0px' });
  near.observe(section);
}
