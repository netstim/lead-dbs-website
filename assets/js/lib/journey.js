// The scenes of the home page's journey (story.js), a technical drawing with depth (draft.js) of assets/data/draft.bin, which
// tools/draft_forms.py packs: the template's cortex, the nuclei of DISTAL, fibers of the DBS Tractography Atlas and the
// electrodes of nine Lead Tutor cases, all in MNI space.
//   0  the brain with the two electrodes of one patient
//   1  through the cortex to the target: the left electrode among its nuclei, with its measures (localization)
//   2  its second contact switched on: the lines of a bipolar field (stimulation modeling)
//   3  the fibers that pass the contacts, lit from there outwards (connectivity)
//   4  the electrodes of all nine patients; a contact is the more coral, the better the outcome a published map finds at its
//      place; the map's sweet (coral) and sour (blue) part, and the fibers that pass them (group analysis)
import { through, mix, clamp, add, sub, dot, cross, unit } from './space.js';
import { drafter } from './draft.js';
import { read, electrode, segments, rod, join, tipped, rims, hatched, TURN, RINGS, INK, CORAL, METAL, BODY, NUCLEI, WARM, COLD, colour } from './anatomy.js';

const ramp = (x, a, b) => clamp((x - a) / (b - a));
const soft = (x, a, b) => { const t = ramp(x, a, b); return t * t * (3 - 2 * t); };
export const LENS = 2 * Math.tan(12.5 * Math.PI / 180);   // the camera's angle: a picture w px wide has the scale w / LENS
const BLUE = colour(70, 140, 235), BRAIN = colour(120, 136, 160);

// ---------------------------------------------------------------- the scene
// the field between the lit segment and the one above it: lines that leave the upper one in a fan and end on the lower
function field({ at, axis, r, k, round, active }) {
  const front = round(active * TURN / 3), aside = cross(axis, front);
  const [low, high] = [2, 4].map((h) => add(add(at, axis, h * k), front, r)), middle = low.map((x, c) => mix(x, high[c], .5));
  const lines = [];
  for (let fan = 0; fan < 13; fan++) for (const tilt of [.34, .42, .5, .58, .66, .74, .82, .9]) {
    const phi = (fan / 12 - .5) * 1.15 * Math.PI, theta = tilt * Math.PI, line = [];
    let p = add(add(add(high, axis, .35 * Math.cos(theta)), front, .35 * Math.sin(theta) * Math.cos(phi)), aside, .35 * Math.sin(theta) * Math.sin(phi));
    for (let i = 0; i < 900; i++) {
      line.push(p);
      const a = sub(p, high), b = sub(p, low), la = Math.hypot(...a), lb = Math.hypot(...b);
      if (lb < .35) { if (line.length > 25) lines.push(line.filter((_, j) => !(j % 3))); break; }
      p = add(p, unit(a.map((x, c) => x / la ** 3 - b[c] / lb ** 3)), .1);
      const v = sub(p, at);
      if (Math.hypot(...sub(p, middle)) > 10 || Math.hypot(...sub(v, axis.map((x) => x * dot(v, axis)))) < .9 * r) break;
    }
  }
  return lines;
}

// ---------------------------------------------------------------- the camera
// time: what it looks at (mm), from how far (mm), from which side and how high (degrees)
const STN = [-11.5, -13.5, -7.5];
const VIEWS = [
  [0, [0, -16, 10], 430, 140, 18],
  [1, add(STN, [1, 1, 2.6]), 84, 214, 16],
  [2, add(STN, [.2, 0, 1]), 48, 254, 15],
  [3, [-3, -14, 14], 268, 294, 14],
  [4, [0, -13, -1], 92, 338, 17],
  [5, [0, -16, 10], 430, 372, 20],
];
const PATHS = [0, 1, 2, 3, 4, 5].map((c) => through(VIEWS.map(([time]) => time),
  VIEWS.map(([, target, dist, azimuth, elevation]) => [...target, Math.log(dist), azimuth, elevation][c])));
// how much the picture moves at a time of the journey, per unit of it: zoom, turn (a radian counts as half) and shift of the camera
function motion(time) {
  const [a, b] = [time - .02, time + .02].map((t) => PATHS.map((path) => path(t))), d = a.map((x, i) => (b[i] - x) / .04);
  return Math.hypot(d[3], (d[4] * Math.PI / 180) * .5, (d[5] * Math.PI / 180) * .5, Math.hypot(d[0], d[1], d[2]) / Math.exp(a[3]) * 2);
}
// The way the camera has come at a time of the journey, and the time at which it has come so far. A scroll that follows the way,
// not the time, moves the picture as much for every pixel.
const EACH = .01, WAY = [0];
for (let i = 0; i < 5 / EACH; i++) WAY.push(WAY[i] + motion((i + .5) * EACH) * EACH);
export const wayAt = (time) => { const i = Math.min(WAY.length - 2, Math.floor(time / EACH)); return mix(WAY[i], WAY[i + 1], time / EACH - i); };
export const timeAt = (way) => { const i = Math.min(WAY.length - 2, Math.max(0, WAY.findLastIndex((w) => w <= way))); return (i + clamp((way - WAY[i]) / (WAY[i + 1] - WAY[i]))) * EACH; };
const LABELS = { GPe: [-22.5, -5, 3], RN: [-5, -19, -10] };   // the STN's stands beside it, under the line of the electrode

// The labels stand over the canvas. One that would reach past an edge moves in as far as it has to; one whose place is out of the picture is gone.
const halves = new WeakMap();
export const measureLabels = (labels) => labels.forEach((label) => halves.set(label, label.offsetWidth / 2));
export function setLabel(label, [x, y], strength, { left = 0, right, top = -1e5 }) {
  const half = halves.get(label) || 0, seen = strength > 0 && x > left - 16 && x < right + 16 && y > top;
  label.style.visibility = seen ? 'visible' : 'hidden';
  if (!seen) return;
  label.style.opacity = strength.toFixed(3);
  label.style.transform = `translate(${clamp(x, left + half + 8, right - half - 8).toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
}

// builds the scene on a canvas; it takes a rest between its groups, so a page that is still loading stays quick
export async function journey(canvas, buffer) {
  const pen = drafter(canvas), { meshes, fibres, scores, leads: all } = read(buffer), forms = {};
  const rest = () => new Promise((resolve) => setTimeout(resolve));
  for (const name in meshes) { forms[name] = pen.body(...meshes[name], name === 'cortex' ? 3 : 1); if (name === 'cortex') await rest(); }
  const leads = all.map((lead) => ({ ...electrode(lead), sweet: lead.sweet }));
  // the lit segment is the one that faces the view of the second scene
  const eye = [-.65, -.7, .22], first = leads[0];
  first.active = [0, 1, 2].sort((a, b) => dot(eye, first.round(b * TURN / 3)) - dot(eye, first.round(a * TURN / 3)))[0];
  const patch = (lead, i, from, turn) => rod(lead, [[(2 * i - .75) * lead.k, lead.r * 1.012], [(2 * i + .75) * lead.k, lead.r * 1.012]], turn === TURN ? 28 : 12, from, turn);
  const metal = (some, take = () => true) => pen.body(...join(some.flatMap((lead) => RINGS.flatMap((i) => segments(i).flatMap(([from, turn], s) => (take(lead, i, s) ? [patch(lead, i, from, turn)] : []))))));
  const edges = (some) => pen.lines(some.flatMap((lead, n) => RINGS.flatMap((i) => segments(i).flatMap(([from, turn]) => rims(lead, i, from, turn).map((points) => ({ points, order: some.length > 2 ? Math.floor(n / 2) / (some.length / 2) : 0 }))))));
  const pair = leads.slice(0, 2), others = leads.slice(2), lit = (lead, i, s) => lead === first && i === 1 && s === first.active;
  const good = (lead, i, s) => lead.sweet[[0, 1, 4, 7][i] + s] > .14;
  const parts = { shafts: pair.map((lead) => pen.body(...rod(lead, tipped(lead, lead.out)))), metal: metal(pair, (...q) => !lit(...q)), active: metal(pair, lit), rims: edges(pair), strokes: pen.lines(pair.flatMap((lead) => RINGS.flatMap((i) => segments(i).flatMap(([from, turn]) => hatched(lead, i, from, turn))))),
    othershafts: pen.body(...join(others.map((lead) => rod(lead, tipped(lead, lead.out), 14)))), othermetal: metal(others, (...q) => !good(...q)), warm: metal(others, good), pairwarm: metal(pair, good), otherrims: edges(others),
    axis: pen.lines([{ points: [add(first.at, first.axis, -11), add(first.at, first.axis, 40)] }]) };
  await rest();
  parts.field = pen.lines(field(first).map((points, i) => ({ points, phase: (i * .618) % 1, order: (i * .382) % 1 })));
  // the fibers, each measured from where it passes its side's second contact; order: how closely it does
  const contacts = pair.map((lead) => add(lead.at, lead.axis, 2 * lead.k)), length = (line, to) => { let run = 0; for (let i = 1; i <= to; i++) run += Math.hypot(...sub(line[i], line[i - 1])); return run; };
  const passes = fibres.map((line) => { const c = contacts[line[0][0] < 0 ? 0 : 1], d = line.map((p) => Math.hypot(...sub(p, c))), i = d.indexOf(Math.min(...d)); return { near: d[i], from: length(line, i) }; });
  const curved = (line) => {   // four points for every one, on a curve through them
    const out = [];
    for (let i = 0; i < line.length - 1; i++) { const [p, a, b, q] = [line[Math.max(0, i - 1)], line[i], line[i + 1], line[Math.min(line.length - 1, i + 2)]];
      for (let s = 0; s < 3; s++) { const t = s / 3; out.push(a.map((v, c) => v + .5 * t * (b[c] - p[c] + t * (2 * p[c] - 5 * v + 4 * b[c] - q[c] + t * (3 * v - p[c] - 3 * b[c] + q[c]))))); } }
    return [...out, line.at(-1)];
  };
  const smooth = fibres.map(curved), web = (take, rank) => pen.lines(smooth.flatMap((points, i) => (take(i) ? [{ points, along: (run) => Math.abs(run - passes[i].from), phase: (i * .618) % 1, order: rank(i) }] : [])));
  const near = passes.map(({ near: d }, i) => [d, i]).sort((a, b) => a[0] - b[0]), place = new Map(near.map(([, i], n) => [i, n / near.length]));
  parts.quiet = web((i) => i % 5 === 0 && place.get(i) >= .3, () => 0);
  parts.reached = web((i) => place.get(i) < .3 && i % 5 < 4, (i) => place.get(i) / .3);
  await rest();
  parts.helps = web((i) => scores[i] > .3 && i % 2 === 0, () => 0); parts.harms = web((i) => scores[i] < -.25 && i % 2 === 0, () => 0);
  parts.measures = pen.lines([{ points: [[0, 0, 0], [0, 0, 1]] }]);

  const camera = ({ time, scale, shift, sway = 0 }) => {
    const [x, y, z, dist, azimuth, elevation] = PATHS.map((path) => path(time));
    return { target: [x, y, z], dist: Math.exp(dist), azimuth: azimuth + sway, elevation, scale, shift };
  };
  // the measures of the electrode, as on a drawing: they lie across it, always flat to the eye; returns where their words stand
  function measures({ eye: from, land }, grown) {
    const { at, axis, k, r } = first, across = unit(cross(axis, unit(sub(from, at)))), side = land(add(at, across, 9))[0] < land(at)[0] ? 1 : -1, list = [], words = {};
    const off = (h, m) => add(add(at, axis, h * k), across, side * m * r), line = (...points) => list.push({ points });
    const arrow = (tip, way, across_, size = .42) => { for (const s of [-.32, .32]) line(tip, add(add(tip, way, size), across_, s * size)); };
    const measure = (name, low, high, far, outside) => {
      for (const h of [low, high]) line(off(h, 1.3), off(h, far + .5));
      const [a, b] = [off(low, far), off(high, far)], tail = 1.1;
      if (outside) { line(add(a, axis, -tail), a); line(b, add(b, axis, tail)); arrow(a, axis.map((v) => -v), across); arrow(b, axis, across); }
      else { line(a, b); arrow(a, axis, across); arrow(b, axis.map((v) => -v), across); }
      words[name] = off((low + high) / 2, far + 3.4);
    };
    measure('contact', -.75, .75, 4.4); measure('gap', 6.75, 7.25, 4.4, true);
    const [a, b] = [off(12, 1), off(12, -1)], way = across.map((v) => v * side);
    line(add(a, way, 1.8), a); line(b, add(b, way, -2.4)); arrow(a, way, axis); arrow(b, way.map((v) => -v), axis);
    words.wide = off(12, -8.6);
    parts.measures = pen.lines(list, parts.measures);
    pen.drawLines(parts.measures, { alpha: .85 * grown, wide: 0, thin: .9, bias: .002 });
    return Object.fromEntries(Object.entries(words).map(([name, p]) => [name, land(p)]));
  }
  const beside = ([x, y, k], [right, up]) => [x + right * k, y - up * k];   // mm on the picture
  return {
    resize: pen.resize,
    // place: { time: where in the journey (0 to 5), scale, shift, sway: degrees it is turned by }; born: how far the first
    // picture has grown (0 to 1); clock: seconds, for the signal on the fibers and in the field; ends: see draft.js. Returns where the labels stand
    draw(place, { born = 1, clock = 0, ends } = {}) {
      const { time } = place, view = pen.frame({ ...camera(place), ends }), { land } = view;
      const inside = soft(time, .3, .95), stimulated = soft(time, 1.6, 2), leave = soft(time, 2.5, 3), group = soft(time, 3.28, 3.78), away = soft(time, 4.45, 4.95);
      const whole = 1 - soft(time, .16, .8) + away, seen = ramp(born, .35, .85), close = inside * (1 - away), web = soft(time, 2.28, 2.62) * (1 - soft(time, 3.34, 3.8)), map = soft(time, 3.5, 3.86) * (1 - soft(time, 4.36, 4.8)), told = soft(time, 3.5, 3.86);   // the fibers of the map stay, in the end inside the whole brain
      const { drawBody, drawLines } = pen;
      // the electrodes
      const shaft = { tint: BODY.map((v) => mix(v, 1, .55 * whole)), ground: mix(.12, .5, whole), light: .62, gloss: .35, gap: 0, far: 140, outline: mix(1, 1.3, close), alpha: seen };
      // drawn as the rest: a dark body, its outline gone over by a loose hand, the contacts hatched along the axis
      const drawn = { tint: BODY.map((v) => mix(v, 1, .55 * whole)), ink: INK, ground: mix(.07, .42, whole), light: .22, glass: 0, rough: 0, hatch: .55, gap: 4.2, bend: 0, far: 140, stray: .75 };
      parts.shafts.forEach((body, i) => pen.drawSketch(body, { ...drawn, alpha: seen * (i ? 1 - .7 * close * (1 - group) : 1) }));
      drawBody(parts.metal, { tint: METAL, ground: mix(.16, .5, whole), light: .3, gap: 0, outline: 0, alpha: seen });
      drawBody(parts.active, { tint: METAL.map((v, c) => mix(v, CORAL[c], stimulated * (1 - group))), ground: mix(.16, .6, stimulated), light: .35, gap: 0, outline: 0, alpha: seen });
      const loose = { alpha: seen * close, bias: .0014, hand: .5, loose: .6 };
      drawLines(parts.strokes, { ...loose, alpha: .62 * loose.alpha, wide: 0, thin: .8, solid: false, seed: 2 });
      drawLines(parts.rims, { ...loose, wide: .04, thin: .95, seed: 1 });
      drawLines(parts.rims, { ...loose, alpha: .5 * loose.alpha, wide: 0, thin: .7, hand: 1.1, loose: 1, seed: 4, solid: false });
      if (group > 0) drawBody(parts.pairwarm, { tint: CORAL, ground: .6, light: .6, gap: 0, outline: 0, alpha: group });
      const named = soft(time, .72, 1) * (1 - soft(time, 1.3, 1.55));
      drawLines(parts.axis, { alpha: .55 * inside * (1 - soft(time, 1.5, 1.9)), wide: 0, thin: .9, dash: [14, 4, 2, 4], solid: false });
      // the field and the fibers
      drawLines(parts.field, { colours: WARM, reach: 16, alpha: soft(time, 1.55, 1.85) * (1 - leave), wide: .05, thin: .9, shown: soft(time, 1.55, 2.05), run: .9, wave: 7, time: clock });
      drawLines(parts.quiet, { alpha: .2 * web, wide: .1, thin: .7, front: 260 * ramp(time, 2.2, 2.7) });
      drawLines(parts.reached, { colours: WARM, reach: 90, alpha: .95 * web, wide: .2, thin: 1, front: 160 * ramp(time, 2.26, 2.84), run: .8, wave: 90, time: clock });
      drawLines(parts.harms, { colours: COLD, reach: 80 + 40 * away, alpha: .75 * told, wide: .16, thin: .9, front: 100 * soft(time, 3.6, 4.05) + 90 * away, run: .5, wave: 60, time: clock });
      drawLines(parts.helps, { colours: WARM, reach: 80 + 40 * away, alpha: .9 * told, wide: .16, thin: .9, front: 100 * soft(time, 3.6, 4.05) + 90 * away, run: .5, wave: 60, time: clock });
      // the other patients stand faded around the one, and the fibers show through them
      if (group > 0) {
        const faded = group * mix(.34, .42, away);
        drawBody(parts.othershafts, { ...shaft, alpha: faded, glass: 1, outline: .7 });
        for (const [body, tint] of [[parts.othermetal, METAL], [parts.warm, CORAL]]) drawBody(body, { tint, ground: .3, light: .6, gap: 0, outline: 0, alpha: faded * 1.5 });
        drawLines(parts.otherrims, { alpha: .8 * faded * (1 - away), wide: .03, thin: .7, shown: group, bias: .0012 });
      }
      // the map and the nuclei, the furthest first
      const list = [];
      for (const name of ['sweet', 'sour']) for (const side of ['lh', 'rh']) list.push([forms[`${name}-${side}`], { tint: name === 'sweet' ? CORAL : BLUE, ink: name === 'sweet' ? [1, .8, .74] : [.75, .86, 1], ground: .5, light: .6, clear: .1, gap: 0, alpha: map, outline: 1 }]);
      const nuclei = ramp(born, .3, 1), dim = 1 - .55 * leave * (1 - group);
      for (const name in NUCLEI) for (const side of ['lh', 'rh']) {
        const tint = NUCLEI[name], stn = name === 'STN', here = stn ? 1 : mix(.8, 1, inside) * (1 - .6 * group * (1 - away)) * (1 - .4 * stimulated * (1 - away));
        list.push([forms[`${name}-${side}`], { sketched: true, tint, ink: tint.map((v) => mix(v, 1, .45)), ground: mix(.34, .6, whole), light: .6, swell: 3, glass: 1, clear: stn ? .1 : .2, hatch: .9, alpha: nuclei * here * dim, outline: mix(.9, 1.3, close), far: 60, gap: 4.2 }]);
      }
      list.map(([body, look]) => [body, look, dot(sub(body.middle, view.eye), view.ahead)]).sort((a, b) => b[2] - a[2]).forEach(([body, look]) => (look.sketched ? pen.drawSketch : drawBody)(body, look));
      const spots = { ...Object.fromEntries(Object.entries(LABELS).map(([name, p]) => [name, land(p)])), STN: beside(land(forms['STN-lh'].middle), [-3.1, -2.6]), ...(named > 0 ? measures(view, named) : { contact: [-99, 0], gap: [-99, 0], wide: [-99, 0] }) };
      // the brain, clear enough to see what stands in it; around the fibers it is no more than a hint, and only once the camera
      // is out of it (about 2.48): seen from inside, its surface showed as a few large grey facets
      const hint = .3 * web * soft(time, 2.48, 2.62), shown = Math.max(whole * ramp(born, 0, .6), hint);
      drawBody(forms.cortex, { tint: BRAIN, ink: [.78, .84, .92], ground: .3, light: .55, glass: 1, folds: .5, bend: 1.7, hatch: .5, gap: 4.6, clear: .35, far: 150, outline: .85, alpha: .86 * shown });
      return spots;
    },
  };
}
