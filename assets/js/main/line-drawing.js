// The dotted drawings outside the home page ([data-lines], layouts/_partials/line-drawing.html): fiber pathways and outlines
// of nuclei from the atlases of Lead-DBS (tools/line_drawings.py writes the files) and an electrode, drawn by lib/dots.js. A
// drawing grows in
// once and turns into place; after that it moves only with the reader: it turns a little as it scrolls through the window,
// and a mouse or a finger turns it (lib/hand.js). With reduced motion it stands still. Without WebGL or script the still
// picture in the figure shows instead (.is-still, components.css).
//   data-shape what it is (see shapes)            data-src   its file, where it has one
//   data-view  "azimuth elevation" of the eye in degrees
//   data-center "x y z" in mm                    data-span  "width height" in mm that must fit into the canvas
//   data-step  mm between two dots               data-alpha how strong a dot is (more where dots rarely overlap)
//   data-light light runs along the lines while the drawing moves (only where the lines carry signals)
import { dotter, dots, walk, lengthOf, clamp, add, cross, unit, BLUE, CORAL, GREY, SLATE, TEAL, OCHRE, BRICK, WHITE } from '../lib/dots.js';
import { hand } from '../lib/hand.js';
import { follow } from '../lib/follow.js';

const FAR = 420, BIRTH = 2400;   // mm from the eye to the middle of a drawing; ms it takes to grow in, as the journey
const numbers = (text) => text.split(' ').map(Number);

const INKS = [BLUE, CORAL, GREY, OCHRE, TEAL, BRICK, SLATE];   // the groups of tools/line_drawings.py
// What can be drawn. Each makes groups of dots with their look; `reach`: how far (mm) a drawing grows before it is whole.
const shapes = {
  // lines from an atlas: uint16 number of lines; per line uint8 colour and uint8 number of points; the points as int16 x y z in 1/100 mm
  lines(pen, step, buffer) {
    const view = new DataView(buffer), count = view.getUint16(0, true), sets = INKS.map(() => []);
    let at = 2 + 2 * count;
    for (let i = 0; i < count; i++) {
      const line = [];
      for (let n = view.getUint8(3 + 2 * i); n; n--, at += 6) line.push([0, 2, 4].map((o) => view.getInt16(at + o, true) / 100));
      sets[view.getUint8(2 + 2 * i)].push(line);
    }
    return { reach: 260, groups: sets.map((lines, i) => {
      const list = dots(lines.reduce((n, line) => n + Math.ceil(lengthOf(line) / step) + 1, 0));
      lines.forEach((line, i) => walk(line, step, (place, mm) => list.at(place, mm, { phase: (i * .618) % 1 })));
      return { group: pen.group(list), look: { tint: INKS[i], light: 1, strong: i === 2 ? .7 : 1 } };
    }) };
  },
  // the nuclei of DISTAL Nano with an electrode in the STN on either side: a shaft and four contacts of 1.5 mm, 0.5 mm apart
  placed(pen, step, buffer) {
    const { reach, groups } = shapes.lines(pen, step, buffer), shaft = dots(24000), contacts = dots(9000), RADIUS = .8, LENGTH = 48;
    for (const side of [-1, 1]) {
      const axis = unit([side * .34, .42, .84]), tip = add([side * 12, -13.5, -7.5], axis, -3.4), face = unit(cross(axis, [0, 1, 0])), aside = cross(axis, face);
      for (let h = -.7; h < LENGTH; h += .34) {
        const contact = h >= .6 && h < 8.6 && (h - .6) % 2 < 1.5, round = h < 0 ? Math.sqrt(1 - (h / .75) ** 2) : 1, ring = Math.round(h / .34) % 2;
        for (let a = 0; a < 18; a++) {
          const angle = (a + .5 * ring) * Math.PI / 9, out = add(face.map((v) => v * Math.cos(angle)), aside, Math.sin(angle));
          (contact ? contacts : shaft).at(add(add(tip, axis, h), out, RADIUS * round), 60 + Math.max(0, h) * 2, { facing: out, weight: h > 20 ? 1 - (h - 20) / (LENGTH - 20) : 1 });
        }
      }
    }
    return { reach, groups: [...groups, { group: pen.group(shaft), look: { tint: WHITE, strong: .5, rim: .75, size: .26 } }, { group: pen.group(contacts), look: { tint: WHITE, strong: 1.3, rim: .3, size: .36 } }] };
  },
  // an electrode in its coordinate system: a floor, the three axes with a mark every 10 mm, four contacts of 1.5 mm
  electrode(pen, step) {
    const floor = dots(9000), axes = dots(3000), shaft = dots(16000), contacts = dots(12000), SIZE = 34;
    for (let i = -8; i <= 8; i++) for (let t = -SIZE; t <= SIZE; t += .7) for (const turned of [false, true]) {
      const a = i * SIZE / 8, [x, y] = turned ? [t, a] : [a, t], far = Math.hypot(x, y) / SIZE;
      if (far < 1) floor.at([x, y, 0], far * SIZE, { weight: 1 - far ** 1.5 });
    }
    for (const axis of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) for (let t = -30; t <= 30; t += .4) {
      axes.at(axis.map((v) => v * t), Math.abs(t), { weight: 1 - Math.abs(t) / 34 });
      if (Math.abs(t % 10) < .2 && Math.abs(t) > 5) for (let m = -1.2; m <= 1.2; m += .4) axes.at(axis.map((v, i) => v * t + (i === (axis[2] ? 0 : 2) ? m : 0)), Math.abs(t), { weight: 1 - Math.abs(t) / 34 });
    }
    const axis = unit([.62, .26, .74]), face = unit(cross(axis, [0, 0, 1])), aside = cross(axis, face), RADIUS = 1.9;
    for (let h = -1.4; h < 50; h += step) {
      const contact = h < 25 && h >= 1 && (h - 1) % 6.4 < 4.4, round = h < 0 ? Math.sqrt(1 - (h / 1.4) ** 2 * .96) : 1;
      if (!contact && h > 26 && Math.round(h / step) % 2) continue;
      for (let a = 0; a < 36; a++) {
        const angle = (a + .5 * (Math.round(h / step) % 2)) * Math.PI / 18, out = add(face.map((v) => v * Math.cos(angle)), aside, Math.sin(angle));
        (contact ? contacts : shaft).at(add(axis.map((v) => v * h), out, RADIUS * round), Math.max(0, h), { facing: out });
      }
    }
    return { reach: 50, groups: [{ group: pen.group(floor), look: { tint: GREY, strong: .7, size: .3 } }, { group: pen.group(axes), look: { tint: BLUE, strong: 1, size: .42 } },
      { group: pen.group(shaft), look: { tint: WHITE, strong: .5, rim: .75, size: .3 } }, { group: pen.group(contacts), look: { tint: CORAL, strong: .85, rim: .35, size: .42 } }] };
  },
};

function start(figure, buffer) {
  const canvas = figure.querySelector('canvas'), pen = dotter(canvas), { dataset } = figure;
  const { reach, groups } = shapes[dataset.shape || 'lines'](pen, Number(dataset.step), buffer);
  const [azimuth, elevation] = numbers(dataset.view), [across, high] = numbers(dataset.span), center = numbers(dataset.center);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0, last = 0, begun = 0, seen = false, lost = false, light = 0, clock = 0;
  const leans = follow(), narrow = matchMedia('(max-width: 40em)');   // on a phone all of the turn is seen at once: less of it, or the drawing leaves its best side

  // how far it leans for its place in the window: straight at the top of the page, or in the middle of the window
  const lean = () => {
    const { top, height } = canvas.getBoundingClientRect();
    return (narrow.matches ? 12 : 26) * clamp(dataset.quiet === undefined ? scrollY / Math.max(1, top + scrollY + height) : (innerHeight - 2 * top - height) / innerHeight, -1, 1);
  };
  function draw(now) {
    const still = reduced.matches, passed = clamp((now - last) / 1000, 0, .05), grown = still ? 1 : clamp((now - begun) / BIRTH), to = still ? 0 : lean();
    last = now;
    const leaning = still ? leans.jump(to) : leans.to(to, passed, 40);   // degrees a second
    const running = held?.run(passed * 1000), moving = grown < 1 || held?.held || running || !leans.rests(to, .02);
    light += ((moving && !still ? 1 : 0) - light) * (1 - Math.exp(-passed / .5));
    clock += passed;
    const settle = 1 - (1 - grown) ** 3;
    const { width, height } = pen, fit = Math.min(width / across, height / high);   // px per mm
    const alpha = Number(dataset.alpha) * clamp(fit / 5, .85, 1.4);   // drawn large, its dots stand further apart
    pen.frame({ target: center, dist: FAR, azimuth: azimuth + (held?.turned[0] || 0) + leaning - 24 * (1 - settle), elevation, scale: fit * FAR, blur: 5, time: clock * .16 });
    groups.forEach(({ group, look: { strong, light: lit, ...look } }) => pen.draw(group, { size: .42, least: 1.15, most: 3, far: 80, wave: 120, front: reach * settle, ...look,
      alpha: alpha * strong, light: lit && dataset.light !== undefined ? .8 * light : 0 }));
    return moving || light > .02;
  }
  const tick = (now) => {
    frame = 0;
    if (seen && !lost && !document.hidden && pen.width && draw(now)) wake();
  };
  const wake = () => { if (!frame) frame = requestAnimationFrame(tick); };
  // a drawing inside a link is only looked at
  const held = dataset.quiet === undefined ? hand(canvas, { degrees: () => 57.3 / (.4 * Math.min(pen.width, pen.height)), still: () => reduced.matches, wake }) : null;

  new ResizeObserver(() => { if (pen.resize()) wake(); }).observe(canvas);
  new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    if (seen) { last = performance.now(); begun ||= last; figure.classList.add('is-drawn'); wake(); }
  }).observe(figure);
  addEventListener('scroll', () => { if (seen) wake(); }, { passive: true });
  document.addEventListener('visibilitychange', wake);
  reduced.addEventListener('change', wake);
  new MutationObserver(wake).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  canvas.addEventListener('webglcontextlost', () => { lost = true; figure.classList.add('is-still'); });
}

for (const figure of document.querySelectorAll('[data-lines]')) {
  const near = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    near.disconnect();
    const { src } = figure.dataset;
    (src ? fetch(src).then((answer) => { if (!answer.ok) throw new Error(answer.status); return answer.arrayBuffer(); }) : Promise.resolve())
      .then((buffer) => start(figure, buffer)).catch(() => figure.classList.add('is-still'));
  }, { rootMargin: '400px 0px' });
  near.observe(figure);
}
