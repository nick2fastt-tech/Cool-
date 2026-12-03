'use strict';
/* "No WiFi" Short (v2): 14 s vertical stickman animation. Design space 1080x1920, drawn at scale Q. */
const PRM = new URLSearchParams(location.search);
const Q = parseFloat(PRM.get('q') || '2'), NSUB = Math.max(1, parseInt(PRM.get('sub') || '6', 10));
const DW = 1080, DH = 1920, W = Math.round(DW * Q), H = Math.round(DH * Q), FPS = 60, DUR = 14, SHUTTER = 0.5;
const cv = document.getElementById('c'); cv.width = W; cv.height = H;
const ctx = cv.getContext('2d'), tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H;
const tctx = tmp.getContext('2d');

// ---------------------------------------------------------------- helpers
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k;
const prog = (t, a, b) => clamp((t - a) / (b - a));
const E = {
  inOut: x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2,
  out: x => 1 - Math.pow(1 - x, 3), in: x => x * x * x, in2: x => x * x, out2: x => 1 - (1 - x) * (1 - x),
  outBack: x => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); },
  sine: x => -(Math.cos(Math.PI * x) - 1) / 2, lin: x => x,
};
function track(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (t <= b[0]) {
      const p = E[b[2] || 'inOut'](clamp((t - a[0]) / (b[0] - a[0])));
      return Array.isArray(a[1]) ? a[1].map((v, j) => v + (b[1][j] - v) * p) : a[1] + (b[1] - a[1]) * p;
    }
  }
  return keys[keys.length - 1][1];
}
const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1]], sub: (a, b) => [a[0] - b[0], a[1] - b[1]], mul: (a, k) => [a[0] * k, a[1] * k],
  lerp: (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)], len: a => Math.hypot(a[0], a[1]),
  rot: (a, r) => [a[0] * Math.cos(r) - a[1] * Math.sin(r), a[0] * Math.sin(r) + a[1] * Math.cos(r)],
  norm: a => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; },
};
const noise1 = (t, s = 0) => Math.sin(t * 1.7 + s * 13.1) * 0.5 + Math.sin(t * 3.1 + s * 7.7 + 1.3) * 0.3 + Math.sin(t * 5.9 + s * 3.3 + 2.1) * 0.2;
const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const bump = (t, t0, d) => { const u = (t - t0) / d; return u > 0 && u < 1 ? Math.sin(Math.PI * u) : 0; };
const decay = (t, t0, d) => t >= t0 ? Math.exp(-(t - t0) / d) : 0;
function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
function circ(c, x, y, r) { c.beginPath(); c.arc(x, y, Math.max(0.01, r), 0, Math.PI * 2); }
function line(c, a, b) { c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }
function ik(A, T, l1, l2, pole) {
  const dx = T[0] - A[0], dy = T[1] - A[1], d = Math.hypot(dx, dy) || 1e-6, dd = clamp(d, Math.abs(l1 - l2) + 0.5, l1 + l2 - 0.5);
  const ux = dx / d, uy = dy / d, ang = Math.acos(clamp((l1 * l1 + dd * dd - l2 * l2) / (2 * l1 * dd), -1, 1)), b = Math.atan2(uy, ux);
  const m1 = [A[0] + l1 * Math.cos(b + ang), A[1] + l1 * Math.sin(b + ang)], m2 = [A[0] + l1 * Math.cos(b - ang), A[1] + l1 * Math.sin(b - ang)];
  const s1 = (m1[0] - A[0]) * pole[0] + (m1[1] - A[1]) * pole[1], s2 = (m2[0] - A[0]) * pole[0] + (m2[1] - A[1]) * pole[1];
  return { mid: s1 > s2 ? m1 : m2, end: [A[0] + ux * dd, A[1] + uy * dd] };
}
function catmull(pts, k) {   // Catmull-Rom through pts, k in [0, n-1]
  const n = pts.length - 1, i = Math.min(n - 1, Math.max(0, Math.floor(k))), f = clamp(k - i);
  const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n, i + 2)], f2 = f * f, f3 = f2 * f;
  return [0, 1].map(j => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * f + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * f2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * f3));
}
function softShadow(c, x, y, rx, ry, a) {
  if (a <= 0.002) return;
  c.save(); c.translate(x, y); c.scale(1, ry / rx);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, rx); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; circ(c, 0, 0, rx); c.fill(); c.restore();
}

// ---------------------------------------------------------------- timing (seconds)
const T_PLAY = 1.7, T_ERR = 3.0, T_STOP = 7.0, T_YELL = 7.25, T_YELL_END = 8.5;
const T_GRAB = 9.3, T_TOP = 9.95, T_REL = 10.22, T_CRASH = 10.85;
const TAPS = [T_PLAY, 3.45, 3.85, 4.2];   // finger contact times
{ let t = 4.75, dt = 0.3; while (t < 6.95) { TAPS.push(+t.toFixed(3)); t += dt; dt = Math.max(0.085, dt * 0.86); } }
const STEPS = [{ t: 10.04, heavy: 1 }, { t: 10.72, heavy: 0.35 }, { t: 11.78, heavy: 0.3 }];
const CLAPS = [11.5, 11.72, 11.94, 12.16];

// finger hover factor: 1 = hovering, 0 = touching the glass; idx = tap the finger is working on
function fingerAt(t) {
  let i = -1; while (i + 1 < TAPS.length && TAPS[i + 1] <= t) i++;
  const cur = i >= 0 ? TAPS[i] : -99, nxt = i + 1 < TAPS.length ? TAPS[i + 1] : 99;
  const gapN = i >= 0 ? nxt - cur : 1, gapP = i > 0 ? cur - TAPS[i - 1] : 1;
  const liftN = Math.min(1, 0.35 + gapN * 1.6), liftC = Math.min(liftN, 0.35 + gapP * 1.6);   // fast taps barely leave the glass
  const ap = Math.min(0.13, 0.5 * gapN), rel = Math.min(0.16, 0.5 * gapN);
  const from = Math.max(i, 0), to = Math.min(i + 1, TAPS.length - 1);
  if (nxt < 99 && t >= nxt - ap) return { h: liftN * (1 - E.in2(prog(t, nxt - ap, nxt))), from, to, s: 1, i };
  if (i >= 0 && t < cur + rel) return { h: liftC * E.out(prog(t, cur, cur + rel)), from, to, s: 0, i };
  const s = i >= 0 && nxt < 99 ? E.inOut(prog(t, cur + rel, nxt - ap)) : 0;
  return { h: i < 0 ? 1 : lerp(liftC, liftN, s), from, to, s, i };
}
// where on the screen each tap lands (tablet-local, -0.5..0.5)
function tapUV(i) {
  if (i <= 0) return [0, 0];
  const k = clamp((TAPS[i] - 4.6) / 2.3);
  return [(hash(i * 3.1) - 0.5) * (0.06 + 0.42 * k), 0.31 + (hash(i * 7.3 + 2) - 0.5) * (0.04 + 0.3 * k)];
}
function fingerUV(t) {
  const F = fingerAt(t), a = tapUV(F.from), b = tapUV(F.to);
  return { uv: [lerp(a[0], b[0], F.s), lerp(a[1], b[1], F.s)], h: F.h, i: F.i };
}

// what the video app shows
function screenState(t) {
  const s = { thumb: t < T_PLAY + 0.07, press: bump(t, T_PLAY - 0.03, 0.16), dim: 0, spin: 0, err: 0, pop: 1, shake: 0, btn: 0 };
  if (s.thumb) return s;
  s.dim = t < T_ERR ? 0.45 * E.out(prog(t, T_PLAY + 0.07, T_PLAY + 0.3)) : 0.45 + 0.33 * prog(t, T_ERR, T_ERR + 0.2);
  if (t < T_ERR) { s.spin = 1; return s; }
  let tr = -1, tn = 99;
  for (const x of TAPS) { if (x > T_ERR && x <= t) tr = x; if (x > t) { tn = x; break; } }
  if (tr < 0) { s.err = 1; s.pop = E.outBack(prog(t, T_ERR, T_ERR + 0.3)); return s; }
  const u = t - tr, gap = tn - tr;
  s.btn = Math.exp(-u / 0.09);
  const spinDur = gap > 0.25 ? Math.min(0.22, 0.5 * gap) : 0;   // slow retries show a spinner, fast mashing just gets rejected
  if (u < spinDur) { s.spin = 1; return s; }
  s.err = 1; s.pop = spinDur ? 0.8 + 0.2 * E.outBack(prog(u, spinDur, spinDur + 0.14)) : 1;
  s.shake = Math.sin((u - spinDur) * 75) * Math.exp(-(u - spinDur) / 0.09);
  return s;
}
