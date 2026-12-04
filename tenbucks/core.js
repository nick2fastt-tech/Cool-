'use strict';
/* Ten bucks: stickman short in two formats, built as a small 3D scene (perspective camera, 3D stick rigs).
   ?layout=horizontal -> 16:9 video (design space 1920x1080), ?layout=vertical -> 9:16 Short (1080x1920). Drawn at scale Q. */
const PRM = new URLSearchParams(location.search);
const Q = parseFloat(PRM.get('q') || '2'), NSUB = Math.max(1, parseInt(PRM.get('sub') || '6', 10));
const VERT = (PRM.get('layout') || 'horizontal') === 'vertical';
const DW = VERT ? 1080 : 1920, DH = VERT ? 1920 : 1080, W = Math.round(DW * Q), H = Math.round(DH * Q), FPS = 60, DUR = 15, SHUTTER = 0.5;
const cv = document.getElementById('c'); cv.width = W; cv.height = H;
const ctx = cv.getContext('2d');
const mkCanvas = () => { const k = document.createElement('canvas'); k.width = W; k.height = H; return k; };
const tmp = mkCanvas(), tctx = tmp.getContext('2d');

// ---------------------------------------------------------------- helpers
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k;
const prog = (t, a, b) => clamp((t - a) / (b - a));
const E = {
  inOut: x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2,
  out: x => 1 - Math.pow(1 - x, 3), in: x => x * x * x, in2: x => x * x, out2: x => 1 - (1 - x) * (1 - x),
  out4: x => 1 - Math.pow(1 - x, 4), out5: x => 1 - Math.pow(1 - x, 5),
  outBack: x => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); },
  outBig: x => { const c1 = 2.6, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); },
  sine: x => -(Math.cos(Math.PI * x) - 1) / 2, lin: x => x, hold: x => x < 1 ? 0 : 1,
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
/* pose keys: [[t, {field: value, ...}, ease], ...] -> per-field tracks. A key only moves the fields it names, and
   each move happens between that key and the key just before it (the field holds its value until then). */
function makeTracks(keys) {
  const tr = {}, cur = {};
  keys.forEach(([t, o, e], i) => {
    for (const k in o) {
      const tk = (tr[k] = tr[k] || []), tPrev = i > 0 ? keys[i - 1][0] : t;
      if (tk.length && tk[tk.length - 1][0] < tPrev) tk.push([tPrev, cur[k]]);
      tk.push([t, o[k], e]); cur[k] = o[k];
    }
  });
  return tr;
}
function sample(tr, t) { const o = {}; for (const k in tr) o[k] = track(t, tr[k]); return o; }

const noise1 = (t, s = 0) => Math.sin(t * 1.7 + s * 13.1) * 0.5 + Math.sin(t * 3.1 + s * 7.7 + 1.3) * 0.3 + Math.sin(t * 5.9 + s * 3.3 + 2.1) * 0.2;
const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const bump = (t, t0, d) => { const u = (t - t0) / d; return u > 0 && u < 1 ? Math.sin(Math.PI * u) : 0; };
const decay = (t, t0, d) => t >= t0 ? Math.exp(-(t - t0) / d) : 0;
const win = (t, a, b, r = 0.2, ra = r) => E.inOut(prog(t, a, a + ra)) * (1 - E.inOut(prog(t, b - r, b)));
const smooth = x => x * x * (3 - 2 * x);
function circ(c, x, y, r) { c.beginPath(); c.arc(x, y, Math.max(0.01, r), 0, Math.PI * 2); }

// 3D vectors (world: x to the right of the first wide shot, y up, z away from that camera)
const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]), lerp: (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)],
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  madd: (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
};
function rotAxis(v, ax, ang) {   // Rodrigues rotation of v about unit axis ax
  const c = Math.cos(ang), s = Math.sin(ang), d = v3.dot(ax, v), cr = v3.cross(ax, v);
  return [v[0] * c + cr[0] * s + ax[0] * d * (1 - c), v[1] * c + cr[1] * s + ax[1] * d * (1 - c), v[2] * c + cr[2] * s + ax[2] * d * (1 - c)];
}

// ---------------------------------------------------------------- dialogue timing (durations come from the generated voices)
const LT = { a1: 0.55, b1: 1.75, a2: 4.62, b2: 7.55 };
const lineEnd = k => LT[k] + TALK[k].dur;
const clean = w => w.toLowerCase().replace(/[^a-z']/g, '');
function wordT(k, w, n = 0, end = false) {   // absolute start (or end) time of the n-th occurrence of word w in line k
  const ws = TALK[k].words.filter(x => clean(x[0]) === w), x = ws[Math.min(n, ws.length - 1)];
  return LT[k] + (x ? x[end ? 2 : 1] : 0);
}
const partT = (k, p) => LT[k] + TALK[k].parts[p];
function env(k, t) {
  const e = TALK[k].env, u = (t - LT[k]) * 100;
  if (u < 0 || u >= e.length - 1) return 0;
  const i = Math.floor(u); return lerp(e[i], e[i + 1], u - i);
}
const SPEAK = { A: ['a1', 'a2'], B: ['b1', 'b2'] };
const talkAmp = (who, t) => SPEAK[who].reduce((m, k) => Math.max(m, env(k, t)), 0);
// speech "beats": smoothed envelope peaks, for little emphatic head bobs on stressed syllables
function talkBob(who, t) {
  let s = 0;
  for (let k = 0; k < 6; k++) s += talkAmp(who, t - k * 0.018) * (k < 3 ? 1 : -0.5);
  return s / 3;
}

// ---------------------------------------------------------------- story timing
const T_YOU = wordT('a1', 'you');             // the point lands
const T_WHA = partT('b1', 'wha'), T_WHAT = partT('b1', 'rest'), T_ME = wordT('b1', 'me'), T_DID = wordT('b1', 'what', 1);
const T_UHH = partT('a2', 'uhh'), T_FORGOT = partT('a2', 'forgot');
const T_POCKET = 6.62, T_BILL_OUT = 6.98, T_SNAP = 7.3, T_FORGETTING = LT.b2, T_THIS = wordT('b2', 'this');
const T_PAT1 = 9.02, T_PAT2 = 9.22, T_LOOKDOWN = 9.3, T_REALIZE = 9.6;
const T_SPIN = 9.83, T_ZIP = 10.0, T_LUNGE = 10.12;
const T_BRAKE = 12.35, T_PANT = 13.25, T_FRUST = 14.15;
