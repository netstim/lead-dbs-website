// What the drawings of the site are made of (journey.js, main/line-drawing.js, with the pen of draft.js): the files of
// tools/draft_forms.py, the shape of an electrode and the colours.
import { mix, add, cross } from './space.js';

export const TURN = 2 * Math.PI, RINGS = [0, 1, 2, 3];
export const colour = (r, g, b) => [r / 255, g / 255, b / 255];
export const INK = colour(232, 237, 243), CORAL = colour(244, 108, 88), METAL = colour(200, 210, 222), BODY = colour(120, 134, 152);
// the nuclei in the hues they have in Lead-DBS; the fibers from the contact outwards, warm where they help, cold where they do not
export const NUCLEI = { STN: colour(240, 150, 40), GPi: colour(60, 170, 110), GPe: colour(80, 130, 215), RN: colour(220, 70, 70) };
export const WARM = [colour(250, 160, 80), colour(232, 72, 62), colour(196, 62, 130)], COLD = [colour(60, 120, 235), colour(50, 160, 230), colour(60, 195, 205)];

// ---------------------------------------------------------------- the file
export function read(buffer) {
  const view = new DataView(buffer), length = view.getUint32(0, true), even = (n) => Math.ceil(n / 4) * 4;
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)));
  let at = 4 + length;
  const places = (count) => { const p = Float32Array.from(new Int16Array(buffer, at, 3 * count), (v) => v / 100); at += even(6 * count); return p; };
  const meshes = {};
  for (const { name, points, faces, folds } of head.meshes) {
    const p = places(points), fold = folds ? new Uint8Array(buffer, at, points) : null;
    if (folds) at += even(points);
    meshes[name] = [p, new Uint16Array(buffer, at, 3 * faces), fold];
    at += even(6 * faces);
  }
  if (!head.fibres) return { meshes };
  const sizes = new Uint16Array(buffer, at, head.fibres.lines);
  at += even(2 * sizes.length);
  const p = places(head.fibres.points), fibres = [];
  let i = 0;
  for (const size of sizes) { fibres.push(Array.from({ length: size }, () => [p[i++], p[i++], p[i++]])); }
  return { meshes, fibres, scores: head.scores, leads: head.leads };
}

// ---------------------------------------------------------------- an electrode
// an electrode: `at` the centre of its lowest contact, `a` its axis, contacts of 1.5 mm with 0.5 mm between them (`k`
// makes up for the stretch into MNI space), the two in the middle in three segments
export function electrode({ at, axis, face, ring, r, out }) {
  const k = ring / 2, b = cross(axis, face);
  const round = (angle) => add(face.map((x) => x * Math.cos(angle)), b, Math.sin(angle));
  return { at, axis, k, r, out, round, ring: (i, angle) => add(add(at, axis, ring * i), round(angle), r) };
}
export const segments = (i) => (i % 3 ? RINGS.slice(0, 3).map((s) => [s * TURN / 3 - Math.PI / 4, Math.PI / 2]) : [[0, TURN]]);

// A round body along the axis: rings of points at the heights [h, radius], over the angles from `from` over `turn`.
export function rod({ at, axis, round }, rings, sides = 28, from = 0, turn = TURN) {
  const p = [], f = [];
  rings.forEach(([h, r], i) => { for (let j = 0; j <= sides; j++) p.push(...add(add(at, axis, h), round(from + turn * j / sides), r)); if (i) for (let j = 0; j < sides; j++) { const a = (i - 1) * (sides + 1) + j, b = a + sides + 1; f.push(a, a + 1, b, a + 1, b + 1, b); } });
  return [p, f];
}
export const join = (parts) => { const p = [], f = []; for (const [q, g] of parts) { const n = p.length / 3; for (const v of q) p.push(v); for (const i of g) f.push(i + n); } return [p, f]; };
export const tipped = (lead, top, k = lead.k, r = lead.r) => [...[0, 15, 30, 45, 60, 75].map((deg) => [-.95 * k - r * .9 * Math.cos(deg * Math.PI / 180), Math.max(.02, r * Math.sin(deg * Math.PI / 180))]), [-.95 * k, r], [-.6 * k, r], [8 * k, r], ...[.25, .5, .75, 1].map((t) => [mix(8 * k, top, t), r])];
// a contact as it is hatched: lines along the axis, none as long as the next
export function hatched(lead, i, from, turn) {
  const { at, axis, k, r, round } = lead, count = Math.round(34 * turn / TURN), own = (j) => { const x = Math.sin((j + 40 * i) * 12.9898) * 43758.5453; return x - Math.floor(x); };
  return Array.from({ length: count }, (_, j) => { const out = round(from + turn * (j + .5) / count), place = (h) => add(add(at, axis, (2 * i + h) * k), out, r * 1.016); return { points: [place(-.72 + .3 * own(j)), place(.72 - .3 * own(j + 17))] }; });
}
// the outline of a contact, of a ring its two rims; a little above the metal
export function rims(lead, i, from, turn) {
  const { at, axis, k, r, round } = lead, place = (h, angle) => add(add(at, axis, (2 * i + h) * k), round(angle), r * 1.02), arc = (h) => Array.from({ length: 33 }, (_, j) => place(h, from + turn * j / 32));
  return turn === TURN ? [arc(-.75), arc(.75)] : [[...arc(-.75), ...arc(.75).reverse(), place(-.75, from)]];
}
