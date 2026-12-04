'use strict';
/* Root beer: 20 s stickman animation in two formats.
   ?layout=horizontal -> 16:9 video (design space 1920x1080), ?layout=vertical -> 9:16 Short (1080x1920). Drawn at scale Q. */
const PRM = new URLSearchParams(location.search);
const Q = parseFloat(PRM.get('q') || '2'), NSUB = Math.max(1, parseInt(PRM.get('sub') || '6', 10));
const VERT = (PRM.get('layout') || 'horizontal') === 'vertical';
const DW = VERT ? 1080 : 1920, DH = VERT ? 1920 : 1080, W = Math.round(DW * Q), H = Math.round(DH * Q), FPS = 60, DUR = 20, SHUTTER = 0.5;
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
// smooth 0->1->0 window: ramps up over [a, a+r], holds, ramps down over [b-r, b]
const win = (t, a, b, r = 0.2, ra = r) => E.inOut(prog(t, a, a + ra)) * (1 - E.inOut(prog(t, b - r, b)));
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
function softShadow(c, x, y, rx, ry, a) {
  if (a <= 0.002) return;
  c.save(); c.translate(x, y); c.scale(1, ry / rx);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, rx); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; circ(c, 0, 0, rx); c.fill(); c.restore();
}

// ---------------------------------------------------------------- dialogue timing (durations come from the generated voices)
const LT = {};
LT.a1 = 0.45;
LT.laugh = LT.a1 + TALK.a1.dur + 0.04;
LT.a2 = LT.laugh + TALK.laugh.dur + 0.1;
LT.b1 = Math.max(LT.a2 + TALK.a2.dur + 0.14, 8.7);
LT.b2 = 10.2;
LT.a3 = 12.2;
const lineEnd = k => LT[k] + TALK[k].dur;
const clean = w => w.toLowerCase().replace(/[^a-z']/g, '');
function wordT(k, w, n = 0, end = false) {   // absolute start (or end) time of the n-th occurrence of word w in line k
  const ws = TALK[k].words.filter(x => clean(x[0]) === w), x = ws[Math.min(n, ws.length - 1)];
  return LT[k] + (x ? x[end ? 2 : 1] : 0);
}
function env(k, t) {
  const e = TALK[k].env, u = (t - LT[k]) * 100;
  if (u < 0 || u >= e.length - 1) return 0;
  const i = Math.floor(u); return lerp(e[i], e[i + 1], u - i);
}
const SPEAK = { A: ['a1', 'laugh', 'a2', 'a3'], B: ['b1', 'b2'] };
const talkAmp = (who, t) => SPEAK[who].reduce((m, k) => Math.max(m, env(k, t)), 0);
// syllable peaks of the laugh (each "ha"), used for the body bounces and the knee slaps
const LAUGH_PEAKS = (() => {
  const e = TALK.laugh.env, out = [];
  for (let i = 2; i < e.length - 2; i++) if (e[i] > 0.33 && e[i] >= e[i - 1] && e[i] >= e[i + 1] && e[i] >= e[i - 2] && e[i] >= e[i + 2] && (!out.length || i / 100 - out[out.length - 1] > 0.13)) out.push(i / 100);
  return out.map(x => LT.laugh + x);
})();

// ---------------------------------------------------------------- story timing
const T_CAR = lineEnd('b1') + 0.13;   // first pass: the police car flies by behind them (cuts off "Oh well-")
const T_HIT = 16.6, T_SEE = T_HIT - 0.25, T_SIREN = 17.12, T_BACK = 17.95;
