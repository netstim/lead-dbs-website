// Numbers and vectors of three, for the drawings.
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
