// The pen of the home page's drawing (journey.js): a technical drawing with depth, drawn with WebGL. Bodies have an even
// outline, a dark ground in their colour, light from the upper left and fine hatching where they turn away; lines keep their
// width in pixels and thin out with the distance. What stands in front covers what is behind.
import { add, sub, dot, cross, unit, clamp } from './space.js';

const VIEW = `
uniform mat3 turn; uniform vec3 target; uniform vec2 half_, shift; uniform float dist, scale, bias;
vec3 seen(vec3 p) { vec3 v = turn * (p - target); return vec3(v.x, dist + v.y, v.z); }   // right, ahead of the eye, up (mm)
vec4 onto(vec3 v) { float n = dist * .12, f = dist * 5.; return vec4((v.xz * scale + shift * v.y) / half_, (v.y * (f + n) - 2. * f * n) / (f - n) - bias * v.y, v.y); }`;
const ENDS = `
uniform vec3 ends; uniform vec2 half_; uniform float dpr;
float ending() { float y = gl_FragCoord.y / dpr - half_.y; return (1. - smoothstep(ends.x - ends.z, ends.x, y)) * smoothstep(ends.y, ends.y + 90., y); }`;

const BODY = [`
attribute vec3 p, n; attribute float fold; uniform float edge, swell; varying vec3 way, at, spot; varying float deep; ${VIEW}
void main() {
  at = seen(p); way = turn * n; deep = fold; spot = p;
  gl_Position = onto(at);
  if (edge > 0.) gl_Position.xy += normalize(way.xz + 1e-5) * edge * (1. + .5 * sin(dot(p, vec3(.31, .23, .27)) * swell) * sin(dot(p, vec3(-.17, .29, .21)) * swell)) / half_ * gl_Position.w;
}`, `
#extension GL_OES_standard_derivatives : enable
precision highp float; varying vec3 way, at, spot; varying float deep; ${ENDS}
uniform sampler2D places, colours; uniform float mapped;   // a globe: which country lies where, and the colour of each
uniform vec3 tint, ink; uniform vec2 origin; uniform float alpha, ground, light, edge, gap, folds, far, dist, gloss, bend, hatch, glass, rough;
// even lines over the picture that bend around the form, w px wide; a hand presses now more, now less
float line(float deg, float w, vec3 n) {
  vec2 along = vec2(cos(deg), sin(deg)), d = vec2(-along.y, along.x), at = gl_FragCoord.xy / dpr - origin;
  float s = dot(at, d) / gap + bend * dot(n.xz, along), t = dot(at, along), row = floor(s);
  float press = .72 + .28 * sin(t * .045 + row * 2.4) * sin(t * .017 + row * 5.1);
  if (rough > 0.) { float own = fract(sin(row * 12.9898) * 43758.5453); s += rough * .5 * (own - .5); press *= mix(1., smoothstep(.02, .3, abs(fract(t / (34. + 40. * own) + own) - .5)), rough); }
  return press * (1. - smoothstep(w * .5 - .45, w * .5 + .45, abs(fract(s) - .5) / max(fwidth(s) * dpr, 1e-4)));
}
void main() {
  float air = mix(1., .4, smoothstep(-.3, 1., (at.y - dist) / far)) * ending() * alpha;
  if (edge > 0.) { gl_FragColor = vec4(ink, 1.) * air; return; }
  vec3 n = normalize(way), eye = -normalize(at), l = normalize(vec3(-.55, -.6, .62));
  float face = clamp(dot(n, eye), 0., 1.), lam = max(0., dot(n, l)), rim = pow(1. - face, 1.6), tone = .75 * rim + .45 * (1. - lam) * (1. - lam);
  float shine = pow(max(0., dot(reflect(-l, n), eye)), 18.) * gloss;
  vec3 own = tint; float lit = 0.;
  if (mapped > .5) { vec3 q = normalize(spot); vec4 land = texture2D(colours, vec2((texture2D(places, vec2(atan(q.y, q.x) / 6.2831853 + .5, .5 - asin(q.z) / 3.14159265)).r * 255. + .5) / 256., .5)); own = mix(tint, land.rgb, land.a); lit = land.a; }
  vec3 c = own * (ground + .5 * lit * ground + light * pow(lam, 1.5)) + shine;
  float h = 0.;
  if (rough > 0.) {   // strokes that begin and end each a little elsewhere, some of them right over the form
    vec2 q = gl_FragCoord.xy / dpr - origin; float row = floor(dot(q, vec2(-.848, .53)) / gap), own = fract(sin(row * 78.233) * 43758.5453), ragged = tone + .34 * (own - .5);
    h = hatch * (.56 * line(1.012, .85, n) * smoothstep(.2, .3, ragged) + .42 * line(.93, 1.1, n) * smoothstep(.44, .56, ragged) + .2 * line(1.1, .65, n));
  } else if (gap > .5) h = hatch * (.3 * line(1.012, .6, n) * smoothstep(.3, .42, tone) + .28 * line(1.012, 1., n) * smoothstep(.52, .64, tone));
  if (mapped > .5) {   // a globe of glass: a soft light from the upper left, denser towards the rim; the land lies on it as a veil
    float sun = smoothstep(-.15, 1., dot(n, l)), shell = .03 + .1 * sun + .55 * pow(1. - face, 3.2), veil = lit * light * (.12 + .88 * sun);
    vec3 glassy = tint * (.35 + .75 * sun);
    float a = max(shell, veil);
    gl_FragColor = vec4(min(mix(glassy, own, clamp(veil / max(a, 1e-3), 0., 1.)), 1.), 1.) * a * air; return;
  }
  float f = folds * smoothstep(.5, .5 + max(.06, 1.2 * fwidth(deep)), deep) * smoothstep(.05, .3, face);
  c = mix(c, ink, clamp(h + f, 0., 1.));
  // glass: clear where it faces the eye, denser towards its rim; what is drawn on it stays
  float body = mix(1., .15 + .85 * pow(1. - face, 1.8), glass), drawn = clamp(h + f, 0., 1.);
  gl_FragColor = vec4(min(c, 1.), 1.) * air * max(body, drawn);   // a colour brighter than its opacity is no valid pixel, and macOS shows it as black
}`];

// a line: every point twice, once for each side; more: side, mm along it, phase, order; warmth: where on the colours it lies
const LINE = [`
attribute vec3 p, a, b; attribute vec4 more; attribute float warmth; ${VIEW}
uniform float wide, thin, front, shown, reach, wave, time, run, dpr, hand, seed, loose; varying float side, px, on, warm, glow; varying float w_, press;
void main() {
  vec3 v = seen(p); gl_Position = onto(v);
  vec4 s = onto(seen(a)), e = onto(seen(b));
  vec2 d = (e.xy / max(e.w, 1.) - s.xy / max(s.w, 1.)) * half_; d = length(d) < 1e-4 ? vec2(1., 0.) : normalize(d);
  float k = scale / v.y; glow = run * pow(fract(more.y / wave + more.z - time), 10.);
  w_ = clamp(wide * k, thin, thin * 3.4) * (1. + .5 * glow);
  // a hand: the line strays a little from its place and presses now more, now less; both hang on the place, so it does not shiver
  float stray = sin(dot(p, vec3(.61, .47, .53)) + seed * 2.1) + .6 * sin(dot(p, vec3(-.83, 1.07, .71)) + seed * 4.7);
  press = mix(1., smoothstep(-.9, .9, sin(dot(p, vec3(.37, -.45, .52)) + seed * 3.3) + .5 * sin(dot(p, vec3(.9, .33, -.77)) + seed * 1.3) + .25), loose);
  w_ *= mix(1., .55 + .75 * press, loose);
  gl_Position.xy += vec2(-d.y, d.x) * (more.x * (w_ * .5 + 1.) + hand * stray) / half_ * gl_Position.w;
  side = more.x * (w_ * .5 + 1.); px = more.y * k; warm = reach > 0. ? clamp(more.y / reach, 0., 1.) : warmth;
  on = smoothstep(front, front - 5., more.y) * clamp((shown * 1.07 - more.w) * 16., 0., 1.) * (v.y < dist * .13 ? 0. : 1.);
}`, `
precision highp float; varying float side, px, on, warm, glow; varying float w_, press; ${ENDS}
uniform vec3 c0, c1, c2; uniform float alpha; uniform vec4 dash;
void main() {
  float a = alpha * press * on * (1. - smoothstep(w_ * .5 - .5, w_ * .5 + .5, abs(side))) * ending();
  if (dash.x > 0.) { float q = mod(px, dash.x + dash.y + dash.z + dash.w); a *= q < dash.x || (q > dash.x + dash.y && q < dash.x + dash.y + dash.z) ? 1. : 0.; }
  if (a < .02) discard;
  vec3 c = warm < .5 ? mix(c0, c1, warm * 2.) : mix(c1, c2, warm * 2. - 1.);
  gl_FragColor = vec4(mix(c, vec3(1.), .6 * glow), 1.) * min(1., a);
}`];

const BODIES = { alpha: 1, ground: .16, light: .3, gap: 4.2, folds: 0, far: 120, gloss: 0, bias: 0, edge: 0, mapped: 0, bend: 3.2, swell: 1, hatch: 1, glass: 0, rough: 0 };
const LINES = { alpha: 1, wide: .06, thin: 1, front: 1e6, shown: 1, reach: 0, wave: 60, time: 0, run: 0, bias: .0006, hand: 0, seed: 0, loose: 0 };

export function drafter(canvas) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true });
  if (!gl || !gl.getExtension('OES_standard_derivatives')) throw new Error('no WebGL');
  const compile = ([vertex, fragment], names) => {
    const program = gl.createProgram(), places = {};
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, type === gl.VERTEX_SHADER ? `precision highp float;${source}` : source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'shader');
      gl.attachShader(program, shader);
    }
    names.forEach((name, i) => gl.bindAttribLocation(program, i, name));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'program');
    const at = (name) => (name in places ? places[name] : (places[name] = gl.getUniformLocation(program, name)));
    return { program, set: (values) => { for (const name in values) { const v = values[name]; if (typeof v === 'number') gl.uniform1f(at(name), v); else if (!v?.length) continue; else if (v.length === 9) gl.uniformMatrix3fv(at(name), false, v); else gl[`uniform${v.length}fv`](at(name), v); } } };
  };
  const bodies = compile(BODY, ['p', 'n', 'fold']), lines = compile(LINE, ['p', 'a', 'b', 'more', 'warmth']);
  const attributes = (sizes) => { const stride = 4 * sizes.reduce((x, y) => x + y); let at = 0; for (let i = 0; i < 5; i++) { if (i < sizes.length) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, sizes[i], gl.FLOAT, false, stride, at); at += 4 * sizes[i]; } else gl.disableVertexAttribArray(i); } };
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
  let view = null, dpr = 1, w = 0, h = 0, land = null, at = [0, 0, 0];   // at: where the eye is
  const buffers = (points, order, buffer = gl.createBuffer(), index = gl.createBuffer(), use = gl.STATIC_DRAW) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, points, use);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, use);
    return { buffer, index, count: order.length };
  };
  // a picture for a globe, on its own place on the graphics card: an image, or bytes [r, g, b, a …] in one row
  const picture = (unit, source, old = gl.createTexture()) => {
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, old);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if (source instanceof Uint8Array) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, source.length / 4, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, source); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, source);
    for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
    gl.useProgram(bodies.program); gl.uniform1i(gl.getUniformLocation(bodies.program, unit ? 'colours' : 'places'), unit);
    return old;
  };
  const self = {
    picture,
    get width() { return w; }, get height() { return h; },
    resize() {
      const { clientWidth, clientHeight } = canvas; dpr = Math.min(2, devicePixelRatio || 1);
      if (!clientWidth || !clientHeight) return false;
      [w, h] = [clientWidth, clientHeight];
      const size = [Math.round(w * dpr), Math.round(h * dpr)];
      if (canvas.width !== size[0] || canvas.height !== size[1]) [canvas.width, canvas.height] = size;
      gl.viewport(0, 0, ...size);
      return true;
    },
    // a body from its points [x y z …] and triangles; its normals are made here
    body(p, f, fold, soft = 0) {
      const count = p.length / 3, n = new Float32Array(p.length), out = new Float32Array(count * 7), c = [0, 0, 0];
      for (let i = 0; i < f.length; i += 3) {
        const [a, b, d] = [f[i] * 3, f[i + 1] * 3, f[i + 2] * 3], u = [0, 1, 2].map((x) => p[b + x] - p[a + x]), v = [0, 1, 2].map((x) => p[d + x] - p[a + x]), m = cross(u, v);
        for (const q of [a, b, d]) for (let x = 0; x < 3; x++) n[q + x] += m[x];
      }
      for (let pass = 0; pass < soft; pass++) {
        const m = Float32Array.from(n);
        for (let i = 0; i < count; i++) { const l = Math.hypot(m[3 * i], m[3 * i + 1], m[3 * i + 2]) || 1; for (let x = 0; x < 3; x++) n[3 * i + x] = m[3 * i + x] /= l; }
        for (let i = 0; i < f.length; i += 3) for (let k = 0; k < 3; k++) for (let x = 0; x < 3; x++) n[3 * f[i + k] + x] += .35 * (m[3 * f[i + (k + 1) % 3] + x] + m[3 * f[i + (k + 2) % 3] + x]);
      }
      for (let i = 0; i < count; i++) {
        const l = Math.hypot(n[3 * i], n[3 * i + 1], n[3 * i + 2]) || 1;
        for (let x = 0; x < 3; x++) { out[7 * i + x] = p[3 * i + x]; out[7 * i + 3 + x] = n[3 * i + x] / l; c[x] += p[3 * i + x] / count; }
        out[7 * i + 6] = fold ? fold[i] / 255 : 0;
      }
      return { ...buffers(out, Uint16Array.from(f)), middle: c, form: { p, f, out } };
    },
    // some triangles of a body as one of their own, with the light of the whole
    part({ form: { out } }, f) {
      const c = [0, 0, 0];
      for (const i of f) for (let x = 0; x < 3; x++) c[x] += out[7 * i + x] / f.length;
      return { ...buffers(out, f), middle: c, form: { f, out } };
    },
    // where a body turns away from the eye, triangle by triangle: its outline and the bends within it
    contour({ form: { f, out } }) {
      const list = [], side = (i) => { const o = 7 * i; return out[o + 3] * (at[0] - out[o]) + out[o + 4] * (at[1] - out[o + 1]) + out[o + 5] * (at[2] - out[o + 2]); };
      for (let i = 0; i < f.length; i += 3) {
        const d = [side(f[i]), side(f[i + 1]), side(f[i + 2])];
        if (d[0] > 0 === d[1] > 0 && d[1] > 0 === d[2] > 0) continue;
        const points = [null, null];
        for (let k = 0; k < 3; k++) { const j = (k + 1) % 3; if (d[k] > 0 === d[j] > 0) continue; const t = d[k] / (d[k] - d[j]), a = 7 * f[i + k], b = 7 * f[i + j]; points[d[k] > 0 ? 0 : 1] = [0, 1, 2].map((x) => out[a + x] + t * (out[b + x] - out[a + x])); }
        list.push({ points });
      }
      return list;
    },
    // a body as a sketch: loose hatching, and its outline drawn three times, never twice in the same place
    drawSketch(group, { stray = 1, ...look }) {
      self.drawBody(group, { rough: 1, bend: 2.2, glass: 1, ...look, outline: 0 });
      if ((look.alpha ?? 1) < .01) return;
      group.traced = self.lines(self.contour(group), group.traced);
      const k = land(group.middle)[2], hand = stray * Math.min(2.3, .11 * k), few = clamp((k - 2) / 5), line = { ink: look.ink, wide: 0, loose: 1, bias: .004, solid: false };
      self.drawLines(group.traced, { ...line, alpha: .95 * (look.alpha ?? 1), thin: 1.35, hand: .45 * hand, seed: 1, loose: .55 });
      self.drawLines(group.traced, { ...line, alpha: .7 * (look.alpha ?? 1) * few, thin: 1, hand: 1.25 * hand, seed: 2.4 });
      self.drawLines(group.traced, { ...line, alpha: .5 * (look.alpha ?? 1) * few, thin: .85, hand: 2.1 * hand, seed: 5.2 });
    },
    // lines: [{ points: [[x, y, z], …], along: mm at a point (or null: from its start), phase, order, warmth }]
    lines(list, old) {
      const count = list.reduce((s, { points }) => s + points.length, 0), out = new Float32Array(count * 2 * 14), order = [];
      let at = 0;
      for (const { points, along, phase = 0, order: rank = 0, warmth = 0 } of list) {
        let run = 0;
        points.forEach((q, i) => {
          const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
          if (i) run += Math.hypot(...sub(q, a));
          for (const side of [-1, 1]) { out.set([...q, ...a, ...b, side, along ? along(run, i) : run, phase, rank, warmth], at * 14); at++; }
          if (i) order.push(at - 4, at - 3, at - 2, at - 2, at - 3, at - 1);
        });
      }
      if (at > 65535) throw new RangeError('too many points in a group of lines');
      return buffers(out, new Uint16Array(order), old?.buffer, old?.index, old ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    },
    frame({ target, azimuth, elevation, dist, scale, shift = [0, 0], ends = [1e5, -1e5, 1] }) {
      const az = azimuth * Math.PI / 180, el = elevation * Math.PI / 180, eye = add(target, [Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el)], dist);
      at = eye;
      const ahead = unit(sub(target, eye)), right = unit(cross(ahead, [0, 0, 1])), up = cross(right, ahead);
      view = { turn: [0, 1, 2].flatMap((c) => [right[c], ahead[c], up[c]]), target, half_: [w / 2, h / 2], shift, dist, scale, ends, dpr };
      land = (place) => { const v = sub(place, target), k = scale / (dist + dot(v, ahead)); return [w / 2 + shift[0] + dot(v, right) * k, h / 2 - shift[1] - dot(v, up) * k, k]; };
      gl.depthMask(true); gl.colorMask(true, true, true, true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(bodies.program); bodies.set(view); gl.useProgram(lines.program); lines.set(view);
      return { land, eye, right, up, ahead };
    },
    // place: it only takes its place, so that what is behind it is hidden; outline: its width in px; clear: 0 to 1, how much of what is behind shines through
    drawBody(group, { tint, ink = [.9, .93, .96], outline = 1.2, clear = 0, place = false, ...look }) {
      const l = { ...BODIES, ...look };
      if (l.alpha < .004) return;
      gl.useProgram(bodies.program);
      gl.bindBuffer(gl.ARRAY_BUFFER, group.buffer); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, group.index); attributes([3, 3, 1]);
      const [x, y] = land(group.middle);
      bodies.set({ ...l, tint, ink, origin: [x, h - y] });
      const paint = () => gl.drawElements(gl.TRIANGLES, group.count, gl.UNSIGNED_SHORT, 0);
      gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
      gl.colorMask(false, false, false, false); paint(); gl.colorMask(true, true, true, true);   // first only where it is
      if (place) { gl.disable(gl.CULL_FACE); return; }
      if (outline) { gl.cullFace(gl.FRONT); bodies.set({ edge: outline }); paint(); gl.cullFace(gl.BACK); bodies.set({ edge: 0 }); }
      bodies.set({ alpha: l.alpha * (1 - clear) }); paint();
      gl.disable(gl.CULL_FACE);
    },
    drawLines(group, { ink = [.9, .93, .96], colours = [ink, ink, ink], dash = [0, 0, 0, 0], solid = true, through = false, ...look }) {
      const l = { ...LINES, ...look };
      if (l.alpha < .004 || l.shown <= 0 || !group.count) return;
      gl.useProgram(lines.program);
      gl.bindBuffer(gl.ARRAY_BUFFER, group.buffer); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, group.index); attributes([3, 3, 3, 4, 1]);
      lines.set({ ...l, c0: colours[0], c1: colours[1], c2: colours[2], dash });
      if (through) gl.disable(gl.DEPTH_TEST);
      gl.depthMask(solid && !through); gl.drawElements(gl.TRIANGLES, group.count, gl.UNSIGNED_SHORT, 0); gl.depthMask(true); gl.enable(gl.DEPTH_TEST);
    },
  };
  return self;
}
