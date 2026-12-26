// What every drawing of the site is made of: dots of light along the lines of real anatomy, drawn with WebGL. The
// journey on the home page (journey.js), its globe (globe.js) and the drawings at the head of a page (main/line-drawing.js)
// share it, so they look alike. On black the dots add up like light; in the light theme
// they are ink on the page (a colour's .ink).
const colour = (light, ink) => Object.assign(light, { ink });
export const BLUE = colour([.24, .48, 1], [.1, .32, .75]), MIST = colour([.46, .6, .95], [.25, .38, .62]);
export const CORAL = colour([1, .42, .34], [.86, .26, .2]), GREY = colour([.52, .6, .7], [.42, .47, .53]), WHITE = colour([.92, .95, 1], [.18, .2, .22]), STEEL = colour([.84, .88, .96], [.42, .46, .5]);
// the DBS targets in the hues they have in Lead-DBS (DISTAL), as calm as in the renders of the atlases: GPe, GPi, STN, red nucleus
export const SLATE = colour([.38, .5, .68], [.2, .36, .56]), TEAL = colour([.3, .54, .5], [.1, .42, .38]), OCHRE = colour([.74, .57, .36], [.66, .42, .12]), BRICK = colour([.68, .37, .34], [.64, .22, .18]);
export const between = (a, b, t) => colour(a.map((x, i) => mix(x, b[i], t)), a.ink.map((x, i) => mix(x, b.ink[i], t)));

export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const sub = (a, b) => add(a, b, -1);
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// A smooth function through the points (x[i], y[i]) that never swings past one (monotone cubic; x rising).
export function through(x, y) {
  const n = x.length - 1, d = Array.from({ length: n }, (_, i) => (y[i + 1] - y[i]) / (x[i + 1] - x[i]));
  const m = y.map((_, i) => (!i ? d[0] : i === n ? d[n - 1] : d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i])));
  return (at) => {
    let i = 0;
    while (i < n - 1 && at > x[i + 1]) i++;
    const h = x[i + 1] - x[i], t = clamp((at - x[i]) / h), r = 1 - t;
    return y[i] * (1 + 2 * t) * r * r + m[i] * h * t * r * r + y[i + 1] * t * t * (3 - 2 * t) - m[i + 1] * h * t * t * r;
  };
}

// A dot: its place (mm), the way its surface faces, a weight, how far along its line it lies (mm), a phase and an
// order between 0 and 1, and its heat: 0 the group's colour, 1 the group's second colour.
const VERTEX = `
attribute vec3 place; attribute vec3 facing; attribute float weight, along; attribute vec3 more;
uniform mat3 turn, turn0; uniform vec3 target, target0, eye, tint, hot; uniform vec2 half_, shift, shift0, words; uniform vec3 ends;
uniform float dist, dist0, scale, scale0, dpr, blur, alpha, size, least, most, shown, front, rim, far, behind, crowd, light, wave, time, flight, flies;
uniform mediump float day;
varying vec4 color; varying float edge;
void main() {
  vec3 v = turn * (place - target);
  float z = dist + v.y, k = scale / max(z, 1.);   // k: px per mm where the dot is
  vec2 at = v.xz * k + shift;
  float ending = (1. - smoothstep(ends.x - ends.z, ends.x, at.y)) * smoothstep(ends.y, ends.y + 90., at.y);
  if (flight < 1.) {   // a picture comes together from its middle outwards: a dot appears in its place, or flies there from its place in the picture before
    float chance = fract(sin(dot(place, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    float e = clamp(1.8 * flight - .8 * mix(min(1., length(at - shift) / half_.x), chance, .3 * flies), 0., 1.);
    e = e * e * e * (e * (6. * e - 15.) + 10.);
    float way = sin(3.14159 * e) * flies;
    vec3 v0 = turn0 * (place - target0);
    float k0 = scale0 / max(dist0 + v0.y, 1.);
    at = mix(at, mix(v0.xz * k0 + shift0, at, e) + vec2((fract(chance * 57.31) - .5) * 60. * way, 0.), flies);
    k = mix(k, mix(k0, k, e), flies);
    ending *= mix(e, smoothstep(0., .12, e), flies) * (1. - .5 * way);
    ending *= 1. - min(1., 5. * way) * (1. - smoothstep(words.x, words.x + 30., at.y)) * smoothstep(words.y - 30., words.y, at.y);   // behind the words, not through them
  }
  gl_Position = vec4(at / half_, z < 4. ? 9. : 0., 1.);
  float on = ending * weight * clamp((shown * 1.07 - more.y) * 16., 0., 1.) * smoothstep(front, front - 6., along) * smoothstep(4., 30., z);
  float a = alpha * mix(1., behind, smoothstep(-.5, 1., v.y / far));   // what lies behind the target is dimmer
  float turned = 1. - abs(dot(facing, normalize(place - eye)));     // a form is bright at its rim, dark where it faces us
  a *= mix(1., .1 + 1.6 * turned * turned, rim);
  a *= min(1., k / crowd);   // from afar more dots share a pixel
  a *= mix(1., 1.8, day);   // ink on a page needs more than light on black
  float run = light * pow(fract(along / wave + more.x - time), 12.);
  float px = clamp(size * k, least, most), far_ = blur * abs(z - dist) / max(z, 1.), wide = min(sqrt(px * px + far_ * far_), 26.);
  a *= px * px / (wide * wide);   // out of focus: larger and fainter
  gl_PointSize = (wide * (1. + .5 * run) + 1.) * dpr;
  edge = clamp(1.5 / (wide + .5), .08, .6);   // alike on every screen: by the pixels of a coarse one, its dots would be dimmer
  color = vec4(mix(mix(tint, hot, more.z), vec3(1. - day), .55 * run), min(1., a + .8 * run * alpha) * on);
}`;
const FRAGMENT = `
precision mediump float; varying vec4 color; varying float edge; uniform mediump float day;
void main() {
  float a = color.a * smoothstep(1., 1. - 2. * edge, 2. * length(gl_PointCoord - .5));
  // light is as opaque as it is bright: a colour brighter than its alpha is no valid pixel, and macOS shows it as black
  gl_FragColor = vec4(color.rgb, mix(max(color.r, max(color.g, color.b)), 1., day)) * a;
}`;
// what a group of dots looks like unless draw() says otherwise: size and far in mm, least and most in px, crowd in px per mm;
// behind: how much of its light a dot keeps that lies `far` behind the target;
// flies: whether its dots come from the picture before (1) or appear in their place (0)
const LOOK = { alpha: 1, size: .3, least: 1.1, most: 40, shown: 1, front: 1e6, rim: 0, far: 60, behind: .28, crowd: 1e-3, light: 0, wave: 60, flies: 1 };
const STRIDE = 24;

// a list of dots that grows: at(place, along, {facing, weight, phase, order, heat})
export function dots(count) {
  const buffer = new ArrayBuffer(count * STRIDE), f = new Float32Array(buffer), b = new Uint8Array(buffer), s = new Int8Array(buffer);
  const list = { length: 0, bytes: () => new Uint8Array(buffer, 0, list.length * STRIDE) };
  list.at = (p, along = 0, { facing, weight = 1, phase = 0, order = 0, heat = 0 } = {}) => {
    if (list.length >= count) throw new RangeError('more dots than room');
    const i = list.length++, o = i * STRIDE;
    f[i * 6] = p[0]; f[i * 6 + 1] = p[1]; f[i * 6 + 2] = p[2]; f[i * 6 + 4] = along;
    if (facing) { s[o + 12] = facing[0] * 127; s[o + 13] = facing[1] * 127; s[o + 14] = facing[2] * 127; }
    b[o + 15] = weight * 255; b[o + 20] = phase * 255; b[o + 21] = order * 255; b[o + 22] = heat * 255;
  };
  return list;
}

// Walks along a line (points of three or four numbers) at an equal distance `step`, on a curve through its points, and
// calls each(place, mm along the line, direction, the fourth number).
export function walk(line, step, each) {
  let run = 0, next = 0;
  for (let i = 1; i < line.length; i++) {
    const p = line[Math.max(0, i - 2)], a = line[i - 1], b = line[i], q = line[Math.min(line.length - 1, i + 1)];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (!length) continue;
    for (; next <= run + length; next += step) {
      const t = (next - run) / length, at = [0, 0, 0], way = [0, 0, 0];
      for (let c = 0; c < 3; c++) {
        const u = b[c] - p[c], v = 2 * p[c] - 5 * a[c] + 4 * b[c] - q[c], w = 3 * a[c] - p[c] - 3 * b[c] + q[c];
        at[c] = a[c] + .5 * t * (u + t * (v + t * w));
        way[c] = b[c] - a[c];
      }
      each(at, next, way, a.length > 3 ? mix(a[3], b[3], t) : 0);
    }
    run += length;
  }
}
export const lengthOf = (line) => { let l = 0; for (let i = 1; i < line.length; i++) l += Math.hypot(...sub(line[i], line[i - 1])); return l; };

// where the eye stands, `dist` mm from what it looks at, and which ways are ahead, right and up from there
function stand({ target, azimuth, elevation, dist }) {
  const az = azimuth * Math.PI / 180, el = elevation * Math.PI / 180;
  const eye = add(target, [Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el)], dist);
  const ahead = unit(sub(target, eye)), right = unit(cross(ahead, [0, 0, 1])), up = cross(right, ahead);
  return { eye, ahead, right, up, turn: [0, 1, 2].flatMap((c) => [right[c], ahead[c], up[c]]) };
}

// A canvas that draws dots. resize() after its box changed; frame(camera) starts a picture, draw(group, look) adds to it.
export function dotter(canvas) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false });
  if (!gl) throw new Error('no WebGL');
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'shader');
  gl.useProgram(program);
  gl.enable(gl.BLEND);
  const places = {}, u = (name) => (places[name] ??= gl.getUniformLocation(program, name));
  const inputs = [['place', 3, gl.FLOAT, false, 0], ['facing', 3, gl.BYTE, true, 12], ['weight', 1, gl.UNSIGNED_BYTE, true, 15],
    ['along', 1, gl.FLOAT, false, 16], ['more', 3, gl.UNSIGNED_BYTE, true, 20]].map(([name, ...rest]) => [gl.getAttribLocation(program, name), ...rest]);
  inputs.forEach(([place]) => gl.enableVertexAttribArray(place));
  let bound = null, day = false;
  const self = {
    width: 0, height: 0,
    resize() {
      const { clientWidth: w, clientHeight: h } = canvas, dpr = Math.min(2, devicePixelRatio || 1);
      if (!w || !h) return false;
      const size = [Math.round(w * dpr), Math.round(h * dpr)];
      if (canvas.width !== size[0] || canvas.height !== size[1]) [canvas.width, canvas.height] = size;
      gl.viewport(0, 0, ...size);
      gl.uniform1f(u('dpr'), dpr);
      gl.uniform2f(u('half_'), w / 2, h / 2);
      self.width = w; self.height = h;
      return true;
    },
    // the dots of a list on the graphics card; a list that changed goes into the group it had
    group(list, { buffer = gl.createBuffer() } = {}) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, list.bytes(), gl.STATIC_DRAW);
      bound = null;
      return { buffer, length: list.length };
    },
    // target: the point (mm) that lies `shift` px right of and above the canvas's middle; dist mm in front of it the eye;
    // scale: px per mm at 1 mm from the eye; returns where a point lands on the canvas (px). For more than one picture on a
    // canvas: over: the picture comes on top of what is there; ends: [upper, lower, soft], px above the canvas's middle where it
    // fades out, at the upper end over `soft` px; flight: how far it has come together (0 to 1) from the picture whose camera is
    // `before`; words: [upper, lower], the text between the two, which the dots pass behind
    frame({ target, azimuth, elevation, dist, scale, shift = [0, 0], blur = 0, time = 0, over = false, ends = [1e5, -1e5, 1], flight = 1, before = null, words = [1e5, 1e5] }) {
      const { eye, ahead, right, up, turn } = stand({ target, azimuth, elevation, dist });
      day = document.documentElement.dataset.theme === 'light';
      gl.blendFunc(gl.ONE, day ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE);   // ink covers, light adds up
      gl.uniformMatrix3fv(u('turn'), false, turn);
      gl.uniform3fv(u('target'), target);
      gl.uniform3fv(u('eye'), eye);
      gl.uniform2f(u('shift'), ...shift);
      gl.uniform3f(u('ends'), ...ends);
      gl.uniform2f(u('words'), ...words);
      Object.entries({ dist, scale, blur, time, day: day ? 1 : 0, flight: before ? flight : 1 }).forEach(([name, value]) => gl.uniform1f(u(name), value));
      if (before && flight < 1) {
        gl.uniformMatrix3fv(u('turn0'), false, stand(before).turn);
        gl.uniform3fv(u('target0'), before.target);
        gl.uniform2f(u('shift0'), ...before.shift);
        gl.uniform1f(u('dist0'), before.dist);
        gl.uniform1f(u('scale0'), before.scale);
      }
      if (!over) gl.clear(gl.COLOR_BUFFER_BIT);
      return (place) => {
        const v = sub(place, target), k = scale / (dist + dot(v, ahead));
        return [self.width / 2 + shift[0] + dot(v, right) * k, self.height / 2 - shift[1] - dot(v, up) * k];
      };
    },
    draw(group, look) {
      const l = { ...LOOK, tint: BLUE, ...look }, hot = l.hot || l.tint;
      if (l.alpha < .003 || l.shown <= 0 || !group.length) return;
      if (bound !== group) {
        gl.bindBuffer(gl.ARRAY_BUFFER, group.buffer);
        inputs.forEach(([place, count, type, normalized, offset]) => gl.vertexAttribPointer(place, count, type, normalized, STRIDE, offset));
        bound = group;
      }
      gl.uniform3fv(u('tint'), day ? l.tint.ink : l.tint);
      gl.uniform3fv(u('hot'), day ? hot.ink : hot);
      for (const name in LOOK) gl.uniform1f(u(name), l[name]);
      gl.drawArrays(gl.POINTS, 0, group.length);
    },
  };
  return self;
}
