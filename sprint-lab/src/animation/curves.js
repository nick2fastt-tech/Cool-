// Small maths helpers shared by the animation system.
export const TAU = Math.PI * 2;
export const RAD = Math.PI / 180;
export const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const wrap = (v) => v - Math.floor(v);
/** Frame-rate independent easing factor. */
export const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

/** Piecewise blend through [[at, value], ...] with smooth joins. */
export function track(points, t) {
  if (t <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    if (t <= points[i][0]) return mix(points[i - 1][1], points[i][1], (t - points[i - 1][0]) / (points[i][0] - points[i - 1][0]));
  }
  return points[points.length - 1][1];
}

/**
 * Cubic spline through (x[i], y[i]) with fixed end slopes: continuous position,
 * speed and acceleration, i.e. no visible kinks in a joint's motion.
 */
export function clampedSpline(x, y, slope0, slope1, at) {
  const n = x.length;
  const m = new Array(n); // slopes
  const c = new Array(n);
  m[0] = slope0;
  c[0] = 0;
  for (let i = 1; i < n - 1; i++) {
    const h0 = x[i] - x[i - 1], h1 = x[i + 1] - x[i];
    const a = h1, b = 2 * (h0 + h1), k = h0;
    const r = 3 * ((h1 * (y[i] - y[i - 1])) / h0 + (h0 * (y[i + 1] - y[i])) / h1);
    const w = b - a * c[i - 1];
    c[i] = k / w;
    m[i] = (r - a * m[i - 1]) / w;
  }
  m[n - 1] = slope1;
  for (let i = n - 2; i > 0; i--) m[i] -= c[i] * m[i + 1];
  let i = 0;
  while (i < n - 2 && at > x[i + 1]) i++;
  const h = x[i + 1] - x[i];
  const t = clamp((at - x[i]) / h);
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * y[i] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * y[i + 1] + (t3 - t2) * h * m[i + 1];
}

/**
 * A swing between -1 and +1 locked to the running clock. `snap` changes how
 * quickly it travels between the ends without changing its frequency:
 * 1 is a pure sine, above 1 whips through the middle, below 1 drifts.
 */
export function swingWave(phase, snap) {
  const s = Math.cos(phase * TAU);
  if (snap >= 1) {
    const k = (snap - 1) * 2.6 + 1e-3;
    return Math.tanh(k * s) / Math.tanh(k);
  }
  const tri = (Math.asin(s * 0.985) / Math.asin(0.985));
  return mix(tri, s, clamp((snap - 0.6) / 0.4));
}
/** Fastest rate of change of swingWave, relative to a pure sine. */
export function snapFactor(snap) {
  if (snap >= 1) { const k = (snap - 1) * 2.6 + 1e-3; return k / Math.tanh(k); }
  return mix(0.985 / Math.asin(0.985), 1, clamp((snap - 0.6) / 0.4));
}
