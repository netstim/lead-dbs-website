// The drawings outside the home page ([data-lines], layouts/_partials/line-drawing.html): fiber pathways and nuclei from the atlases
// of Lead-DBS, with the pen of the home page (lib/draft.js). A drawing grows in once and turns into place; after that it moves only with
// the reader: it turns a little as it scrolls through the window, and a mouse or a finger turns it (lib/hand.js). With reduced motion it
// stands still. Without WebGL or script the still picture in the figure shows instead (.is-still, components.css).
//   data-shape what it is (see shapes)            data-src   its file
//   data-view  "azimuth elevation" of the eye in degrees
//   data-center "x y z" in mm                    data-span  "width height" in mm that must fit into the canvas
import { clamp, cross, unit, add, mix } from '../lib/space.js';
import { drafter } from '../lib/draft.js';
import { read, rod, join, tipped, rims, hatched, TURN, RINGS, NUCLEI, METAL, BODY, INK, WARM } from '../lib/anatomy.js';
import { hand } from '../lib/hand.js';
import { follow } from '../lib/follow.js';

const FAR = 420, BIRTH = 2400;   // mm from the eye to the middle of a drawing; ms it takes to grow in, as the journey
const numbers = (text) => text.split(' ').map(Number), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const PALE = [[.62, .74, .95], [.5, .63, .88], [.42, .53, .76]];

// What can be drawn. Each returns draw(view, how far it has grown, seconds)
const shapes = {
  // fibers: uint16 number of lines; per line uint8 group (1: the motor pathway) and uint8 number of points; the points as int16 x y z in 1/100 mm
  lines(pen, buffer) {
    const view = new DataView(buffer), count = view.getUint16(0, true), sets = [[], []];
    let at = 2 + 2 * count;
    for (let i = 0; i < count; i++) {
      const points = [];
      for (let n = view.getUint8(3 + 2 * i); n; n--, at += 6) points.push([0, 2, 4].map((o) => view.getInt16(at + o, true) / 100));
      sets[view.getUint8(2 + 2 * i) === 1 ? 1 : 0].push({ points, phase: (i * .618) % 1 });
    }
    const [others, motor] = sets.map((list) => pen.lines(list));
    return (_, grown, clock, light) => {
      pen.drawLines(others, { colours: PALE, reach: 160, alpha: .5, wide: .16, thin: .8, front: 260 * grown, run: .5 * light, wave: 120, time: clock });
      pen.drawLines(motor, { colours: WARM, reach: 130, alpha: .95, wide: .24, thin: 1.1, front: 260 * grown, run: .8 * light, wave: 120, time: clock });
    };
  },
  nuclei(pen, buffer, placed = false) {
    const { meshes } = read(buffer), forms = Object.entries(meshes).map(([name, mesh]) => [pen.body(...mesh, 1), NUCLEI[name.slice(0, -3)], name.startsWith('STN')]), leads = [];
    // an electrode in the STN on either side: four contacts of 1.5 mm, 0.5 mm apart
    if (placed) for (const side of [-1, 1]) {
      const axis = unit([side * .34, .42, .84]), face = unit(cross(axis, [0, 1, 0])), aside = cross(axis, face);
      leads.push({ at: add([side * 12, -13.5, -7.5], axis, -2.4), axis, k: 1, r: .68, round: (angle) => add(face.map((v) => v * Math.cos(angle)), aside, Math.sin(angle)) });
    }
    const shafts = leads.map((lead) => pen.body(...rod(lead, tipped(lead, 44)))), metal = placed && pen.body(...join(leads.flatMap((lead) => RINGS.map((i) => rod(lead, [[2 * i - .75, lead.r * 1.012], [2 * i + .75, lead.r * 1.012]], 28))))), edges = placed && pen.lines(leads.flatMap((lead) => RINGS.flatMap((i) => rims(lead, i, 0, TURN).map((points) => ({ points })))));
    const strokes = placed && pen.lines(leads.flatMap((lead) => RINGS.flatMap((i) => hatched(lead, i, 0, TURN))));
    return (view, grown) => {
      const seen = clamp(grown * 1.6);
      for (const shaft of shafts) pen.drawSketch(shaft, { tint: BODY, ink: INK, ground: .08, light: .22, glass: 0, rough: 0, hatch: .5, gap: 4.2, bend: 0, stray: .7, alpha: seen });
      if (placed) {
        pen.drawBody(metal, { tint: METAL, ground: .18, light: .3, gap: 0, outline: 0, alpha: seen });
        pen.drawLines(strokes, { alpha: .6 * seen, wide: 0, thin: .75, bias: .0014, hand: .4, loose: .6, solid: false });
        pen.drawLines(edges, { alpha: seen, wide: .04, thin: .9, bias: .0014, hand: .4, loose: .5 });
      }
      forms.map(([body, tint, stn]) => [body, tint, stn, dot(body.middle.map((v, c) => v - view.eye[c]), view.ahead)]).sort((a, b) => b[3] - a[3])
        .forEach(([body, tint, stn]) => pen.drawSketch(body, { tint, ink: tint.map((v) => mix(v, 1, .45)), ground: stn ? .5 : .36, light: .62, clear: .08, gap: 4.6, far: 60, alpha: seen }));
    };
  },
  distal: (pen, buffer) => shapes.nuclei(pen, buffer, true),
};

function start(figure, buffer) {
  const canvas = figure.querySelector('canvas'), pen = drafter(canvas), { dataset } = figure, paint = shapes[dataset.shape](pen, buffer);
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
    paint(pen.frame({ target: center, dist: FAR, azimuth: azimuth + (held?.turned[0] || 0) + leaning - 24 * (1 - settle), elevation, scale: fit * FAR }), settle, clock * .16, light);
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
