// The scenes of the home page's journey (story.js), drawn as dots (dots.js) from assets/data/story.bin, which
// tools/line_drawings.py packs: the template's cortex, the nuclei of DISTAL, a slice of the 7 T brain, fibers of the DBS
// Tractography Atlas and the electrodes of nine Lead Tutor cases, all in MNI space.
//   0  the brain with the two electrodes of one patient
//   1  through the cortex to the target: the left electrode among its nuclei, on the MRI (localization)
//   2  its second contact switched on: the lines of a bipolar field (stimulation modeling)
//   3  the fibers that pass the contacts, lit from there outwards (connectivity)
//   4  the brain again, with the electrodes of all nine patients; a contact is the more coral, the better the outcome a
//      published map finds at its place; the map's sweet (coral) and sour (blue) part, and the fibers that pass them (group analysis)
import { dotter, dots, walk, lengthOf, through, mix, clamp, add, sub, dot, cross, unit, BLUE, MIST, CORAL, GREY, WHITE, STEEL, between } from './dots.js';

const ramp = (x, a, b) => clamp((x - a) / (b - a));
const soft = (x, a, b) => { const t = ramp(x, a, b); return t * t * (3 - 2 * t); };
const TURN = 2 * Math.PI, RINGS = [0, 1, 2, 3];
export const LENS = 2 * Math.tan(12.5 * Math.PI / 180);   // the camera's angle: a picture w px wide has the scale w / LENS

// ---------------------------------------------------------------- the file
function read(buffer) {
  const view = new DataView(buffer), length = view.getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)));
  let at = 4 + length;
  const lines = {};
  for (const { name, lines: count, normals } of head.groups) {
    const sizes = Array.from({ length: count }, (_, i) => view.getUint16(at + 2 * i, true));
    at += 2 * count;
    lines[name] = sizes.map((size) => {
      const line = [[0, 2, 4].map((o) => view.getInt16(at + o, true) / 20)];
      at += 6;
      for (let i = 1; i < size; i++, at += 3) line.push(line[i - 1].map((x, c) => x + view.getInt8(at + c) / 20));
      if (normals) for (let i = 0; i < size; i++, at++) line[i].push(view.getInt8(at) / 127);
      return line;
    });
  }
  return { lines, scores: head.scores, leads: head.leads, slice: { ...head.slice, grey: new Uint8Array(buffer, at) } };
}

// ---------------------------------------------------------------- the scene
// an electrode: `at` the centre of its lowest contact, `a` its axis, contacts of 1.5 mm with 0.5 mm between them (`k`
// makes up for the stretch into MNI space), the two in the middle in three segments
function electrode({ at, axis, face, ring, r, out }) {
  const k = ring / 2, b = cross(axis, face);
  const round = (angle) => add(face.map((x) => x * Math.cos(angle)), b, Math.sin(angle));
  return { at, axis, k, r, out, round, ring: (i, angle) => add(add(at, axis, ring * i), round(angle), r) };
}
const segments = (i) => (i % 3 ? RINGS.slice(0, 3).map((s) => [s * TURN / 3 - Math.PI / 4, Math.PI / 2]) : [[0, TURN]]);

// Its contacts and its shaft as rings of dots, `step` mm apart. The lit segment of the first one is a group of its own.
function electrodes(leads, step) {
  const each = Math.ceil(.75 / step / 1.25), metal = dots(leads.length * 4 * (2 * each + 1) * Math.ceil(5 / step)), shaft = dots(leads.length * Math.ceil(900 / step)), active = dots(1600);
  leads.forEach((lead, n) => {
    const { at, axis, k, r, out, round, sweet } = lead, order = leads.length > 2 ? Math.floor(n / 2) / (leads.length / 2) : 0;
    const circle = (list, height, from, turn, radius, gap, heat = 0) => {
      const count = Math.max(6, Math.round(turn * radius / gap));
      for (let j = 0; j < count; j++) {
        const facing = round(from + turn * (j + .5) / count);
        list.at(add(add(at, axis, height), facing, radius), height, { facing, order, heat, weight: list === metal && leads.length > 2 ? .4 + .6 * heat : 1 });
      }
    };
    let contact = 0;
    RINGS.forEach((i) => segments(i).forEach(([from, turn], s) => {
      const list = lead.active === s && i === 1 ? active : metal, heat = clamp(sweet[contact++] * 3);
      for (let h = -each; h <= each; h++) circle(list, (2 * i + .75 * h / each) * k, from, turn, r, step, heat);
    }));
    const sides = Math.round(1.6 / step);
    for (let line = 0; line < sides; line++) {
      const facing = round(line * TURN / sides);
      for (let h = -.95; h < out / k; h += h < 9 ? 1.2 * step : 3 * step) {
        if (h < 7 && Math.abs(h - 2 * Math.round(h / 2)) < .75 && h > -.75) continue;
        shaft.at(add(add(at, axis, h * k), facing, r), h, { facing, order });
      }
    }
    for (let h = 7.4; h < out / k; h += h < 20 ? 6 * step : 20 * step) circle(shaft, h * k, 0, TURN, r, 1.4 * step);
    for (let i = 1; i < 6; i++) circle(shaft, -.95 * k - r * .9 * Math.sin(i * Math.PI / 12), 0, TURN, r * Math.cos(i * Math.PI / 12), 1.4 * step);
  });
  return { metal, shaft, active };
}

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

const room = (lines, step) => lines.reduce((n, line) => n + Math.ceil(lengthOf(line) / step) + 1, 0);
function along(lines, step, describe) {
  const list = dots(room(lines, step));
  lines.forEach((line, i) => walk(line, step, (place, mm, way, n) => list.at(place, mm, describe(i / lines.length, i, n, way, mm))));
  return list;
}

// ---------------------------------------------------------------- the camera
// time: what it looks at (mm), from how far (mm), from which side and how high (degrees)
const STN = [-11.5, -13.5, -7.5];
const VIEWS = [
  [0, [0, -16, 10], 430, 140, 18],
  [1, add(STN, [.5, 1, 1]), 112, 206, 34],
  [2, add(STN, [.2, 0, 1]), 48, 254, 15],
  [3, [-8, -15, 8], 175, 272, 12],
  [4, [0, -13, -1], 106, 338, 32],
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
export const LABELS = { STN: [-13.6, -13, -12.6], GPi: [-24, -6, -6.5], RN: [-5, -20.5, -12.5] };

// builds the scene on a canvas; it takes a rest between its groups, so a page that is still loading stays quick
export async function journey(canvas, buffer) {
  const pen = dotter(canvas), { lines, scores, leads: all, slice } = read(buffer), groups = {};
  const rest = () => new Promise((resolve) => setTimeout(resolve));
  const leads = all.map((lead) => ({ ...electrode(lead), sweet: lead.sweet }));
  // the lit segment is the one that faces the view of the second scene
  const eye = [-.65, -.7, .22];
  leads[0].active = [0, 1, 2].sort((a, b) => dot(eye, leads[0].round(b * TURN / 3)) - dot(eye, leads[0].round(a * TURN / 3)))[0];

  // the cortex, slice by slice from left to right; the line and the x of the normal give the way it faces
  groups.cortex = along(lines.cortex, 1.7, (order, i, x, way) => {
    const flat = unit([0, -way[2], way[1]]), s = Math.sqrt(1 - Math.min(1, x * x));
    return { facing: [x, flat[1] * s, flat[2] * s], order };
  });
  await rest();
  const fine = { STN: .22, GPi: .3, GPe: .4, RN: .3 };
  for (const name in fine) groups[name] = along(lines[name], fine[name], (order) => ({ order }));
  Object.assign(groups, electrodes(leads.slice(0, 2), .1));
  const others = electrodes(leads.slice(2), .2);
  groups.metals = others.metal; groups.shafts = others.shaft;
  await rest();
  groups.field = along(field(leads[0]), .2, (order, i) => ({ phase: (i * .618) % 1, order: (i * .382) % 1 }));
  // the slice: a dot in offset rows for every grey value
  const { z, x, y, gap, rows, cols, grey } = slice, middle = [x + gap * cols / 2, y + gap * .866 * rows / 2];
  groups.slice = dots(rows * cols);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const g = grey[r * cols + c] / 255;
    if (g < .12) continue;
    const place = [x + gap * (c + .5 * (r % 2)), y + gap * .866 * r, z];
    const rim = Math.hypot((place[0] - middle[0]) / (middle[0] - x), (place[1] - middle[1]) / (middle[1] - y));
    groups.slice.at(place, 0, { weight: g ** 1.8 * (1 - soft(rim, .45, 1)) });
  }
  await rest();
  // the fibers, each measured from where it passes its side's second contact; order: how closely it does
  const contacts = leads.slice(0, 2).map((lead) => add(lead.at, lead.axis, 2 * lead.k));
  const passes = lines.fibres.map((line) => {
    const contact = contacts[line[0][0] < 0 ? 0 : 1];
    let best = 1e9, where = 0, run = 0;
    line.forEach((p, i) => {
      if (i) run += Math.hypot(...sub(p, line[i - 1]));
      const d = Math.hypot(...sub(p, contact));
      if (d < best) { best = d; where = run; }
    });
    return [where, clamp(best / 12)];
  });
  const fibres = dots(room(lines.fibres, .9));
  lines.fibres.forEach((line, i) => walk(line, .9, (place, mm) => {
    const from = Math.abs(mm - passes[i][0]);
    fibres.at(place, from, { phase: (i * .618) % 1, order: passes[i][1], heat: 1 - soft(from, 3, 46) });
  }));
  groups.fibres = fibres;
  // the map: its two parts, and the fibers that pass them, brightest there
  groups.sweet = along(lines.sweet, .16, (order) => ({ order })); groups.sour = along(lines.sour, .26, (order) => ({ order }));
  const judged = dots(room(lines.fibres, .7));
  lines.fibres.forEach((line, i) => {
    if (Math.abs(scores[i]) > .25) walk(line, .7, (place, mm) => judged.at(place, Math.abs(mm - passes[i][0]), { heat: scores[i] > 0 ? 1 : 0, phase: (i * .618) % 1, weight: Math.abs(scores[i]) ** .5 * (1 - soft(Math.abs(mm - passes[i][0]), 10, 60)) }));
  });
  groups.judged = judged;
  await rest();
  for (const name in groups) groups[name] = pen.group(groups[name]);

  const camera = ({ time, scale, shift, sway = 0 }) => {
    const [x, y, z, dist, azimuth, elevation] = PATHS.map((path) => path(time));
    return { target: [x, y, z], dist: Math.exp(dist), azimuth: azimuth + sway, elevation, scale, shift };
  };
  return {
    resize: pen.resize,
    // place: { time: where in the journey (0 to 5), scale, shift, sway: degrees it is turned by }; born: how far the first
    // picture has grown (0 to 1); clock: seconds, for the light on the fibers and in the field; before: the place of the picture
    // this one comes from, flight: how far it has come, over, ends and words: see dots.js; glow: the
    // whole brain brighter and nearly white (0 to 1), as it opens a phone. Returns where the labels stand
    draw(place, { born = 1, clock = 0, before = null, flight = 1, over, ends, words, glow = 0 } = {}) {
      const { time } = place;
      const land = pen.frame({ ...camera(place), blur: 9, time: clock, over, ends, words, flight, before: before && camera(before) });
      const grown = before ? soft(flight, .5, 1) : 1;   // what grows in this picture alone, once the electrode is there
      const inside = soft(time, .3, .95), stimulated = soft(time, 1.6, 2), leave = soft(time, 2.5, 3), group = soft(time, 3.28, 3.78), away = soft(time, 4.45, 4.95);
      const { draw } = pen;
      draw(groups.cortex, { tint: glow ? between(MIST, WHITE, .45 * glow) : MIST, alpha: (.9 + .5 * glow) * (1 - soft(time, .16, .86) + away), size: .56, least: 1.15, rim: 1, far: 110, shown: born * 1.4, crowd: 3.2 });
      draw(groups.slice, { flies: 0, tint: MIST, alpha: 1.3 * soft(time, .36, .9) * (1 - stimulated) + .8 * group * (1 - away), size: .4, least: 1, far: 80, crowd: 7 });
      const nuclei = mix(.75, 1, inside) * (1 - .55 * leave + .35 * group) * ramp(born, .3, 1);
      draw(groups.STN, { tint: between(CORAL, GREY, group * (1 - away)), alpha: .8 * nuclei * (1 - .7 * stimulated * (1 - group)) * (1 - .75 * group * (1 - away)), size: .13, far: 14, crowd: 9 });
      draw(groups.GPi, { alpha: .62 * nuclei * (1 - .6 * stimulated), size: .14, far: 18, crowd: 9 });
      draw(groups.GPe, { alpha: .42 * nuclei * (1 - .6 * stimulated), size: .14, far: 22, crowd: 9 });
      draw(groups.RN, { tint: GREY, alpha: .5 * nuclei * (1 - .6 * stimulated), size: .14, far: 14, crowd: 9 });
      const seen = ramp(born, .45, .9), cool = between(WHITE, GREY, group), warm = between(WHITE, CORAL, group);
      // from afar the shafts are solid, in a grey of their own, to stand out from the brain; close by they are clear as glass
      draw(groups.shaft, { tint: between(STEEL, WHITE, inside), alpha: mix(.9, .62, inside) * seen, size: mix(.12, .1, inside), least: mix(1.3, 1, inside), rim: mix(.6, .88, inside), far: 90, crowd: 10 });
      draw(groups.metal, { tint: cool, hot: warm, alpha: .85 * seen, size: .1, rim: .66, far: 90, crowd: 10 });
      draw(groups.active, { tint: between(cool, CORAL, stimulated * (1 - group)), hot: between(warm, CORAL, stimulated * (1 - group)), alpha: .9 * seen, size: mix(.1, .13, stimulated), rim: mix(.66, .1, stimulated), far: 90, crowd: 10 });
      draw(groups.shafts, { flies: 0, tint: WHITE, alpha: mix(.3, .5, away) * group, size: .16, least: 1, rim: .88, far: 90, shown: group * grown, crowd: 8 });
      draw(groups.metals, { flies: 0, tint: GREY, hot: CORAL, alpha: .8 * group, size: .16, rim: .4, far: 90, shown: group * grown, crowd: 8 });
      draw(groups.field, { flies: 0, tint: CORAL, alpha: .85 * soft(time, 1.55, 1.85) * (1 - leave), size: .07, light: .9, wave: 7, far: 9, shown: soft(time, 1.55, 2.05) * grown, crowd: 14 });
      const web = soft(time, 2.28, 2.62) * (1 - soft(time, 3.34, 3.8));
      draw(groups.fibres, { flies: 0, alpha: .3 * web, size: .3, most: 2.6, far: 80, front: grown < 1 ? 260 * grown : 1e6, crowd: 3.2 });
      draw(groups.fibres, { flies: 0, hot: CORAL, alpha: .46 * web, size: .34, most: 3, far: 90, shown: .36, front: 150 * ramp(time, 2.26, 2.84) * grown, light: .8, wave: 90, crowd: 3.4 });
      // the map comes once the electrodes stand: first where it says well and badly, then the fibers from there
      const map = soft(time, 3.5, 3.86) * (1 - soft(time, 4.36, 4.8)) * grown;
      draw(groups.sour, { flies: 0, tint: BLUE, alpha: .5 * map, size: .11, least: 1, far: 26, shown: map, crowd: 9 });
      draw(groups.sweet, { flies: 0, tint: CORAL, alpha: 1.1 * map, size: .15, least: 1.2, far: 26, shown: map, crowd: 9 });
      draw(groups.judged, { flies: 0, tint: BLUE, hot: CORAL, alpha: .62 * map, size: .24, least: 1, most: 2.6, far: 90, front: 90 * soft(time, 3.6, 4.05) * grown, light: .5, wave: 60, crowd: 4 });
      return Object.fromEntries(Object.entries(LABELS).map(([name, place]) => [name, land(place)]));
    },
  };
}
