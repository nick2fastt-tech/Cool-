'use strict';
/* Weak Today: a guy curling a dumbbell on a gym bench, and a guy who shouldn't have said anything. Two formats, small
   3D scene (perspective camera, 3D stick rigs).
   ?layout=horizontal -> 16:9 video (design space 1920x1080), ?layout=vertical -> 9:16 Short (1080x1920). Drawn at scale Q. */
const PRM = new URLSearchParams(location.search);
const Q = parseFloat(PRM.get('q') || '2'), NSUB = Math.max(1, parseInt(PRM.get('sub') || '6', 10));
const VERT = (PRM.get('layout') || 'horizontal') === 'vertical';
const DW = VERT ? 1080 : 1920, DH = VERT ? 1920 : 1080, W = Math.round(DW * Q), H = Math.round(DH * Q), FPS = 60, SHUTTER = 0.5;
const cv = document.getElementById('c'); cv.width = W; cv.height = H;
const ctx = cv.getContext('2d');
const mkCanvas = (w = W, h = H) => { const k = document.createElement('canvas'); k.width = w; k.height = h; return k; };
const tmp = mkCanvas(), tctx = tmp.getContext('2d');

// ---------------------------------------------------------------- helpers
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k;
const prog = (t, a, b) => clamp((t - a) / (b - a));
const E = {
  inOut: x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2,
  out: x => 1 - Math.pow(1 - x, 3), in: x => x * x * x, in2: x => x * x, out2: x => 1 - (1 - x) * (1 - x),
  out4: x => 1 - Math.pow(1 - x, 4), out5: x => 1 - Math.pow(1 - x, 5),
  outBack: x => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); },
  sine: x => -(Math.cos(Math.PI * x) - 1) / 2, lin: x => x, hold: x => x < 1 ? 0 : 1,
};
/* a hand target moving from a to b (vectors from the shoulder) swings round the shoulder instead of cutting straight
   past it (which folds the arm right up and flips the elbow). Its direction follows a curve through the halfway
   direction or, when a and b point more or less opposite ways, out through `side` (the outside of that arm); its
   distance from the shoulder is lerped. */
function swingVec(a, b, p, side) {
  const la = Math.hypot(a[0], a[1], a[2]), lb = Math.hypot(b[0], b[1], b[2]);
  if (la < 1e-6 || lb < 1e-6) return [0, 1, 2].map(j => lerp(a[j], b[j], p));
  const da = [a[0] / la, a[1] / la, a[2] / la], db = [b[0] / lb, b[1] / lb, b[2] / lb];
  const cs = da[0] * db[0] + da[1] * db[1] + da[2] * db[2], k = 1.5 * smooth(clamp((-0.65 - cs) / 0.3));   // (only for > 130 deg)
  const m = [0, 1, 2].map(j => da[j] + db[j] + k * side[j]), lm = Math.hypot(m[0], m[1], m[2]) || 1;
  const c = [0, 1, 2].map(j => 2 * m[j] / lm - 0.5 * (da[j] + db[j]));
  const q = (1 - p) * (1 - p), r = 2 * p * (1 - p), w = p * p;
  const d = [0, 1, 2].map(j => q * da[j] + r * c[j] + w * db[j]), ld = Math.hypot(d[0], d[1], d[2]) || 1, l = lerp(la, lb, p);
  return [d[0] / ld * l, d[1] / ld * l, d[2] / ld * l];
}
const SIDE = { R: [0.94, 0, 0.33], L: [-0.94, 0, 0.33] };   // the outside of each arm, in its frame [r, u, f]
const swingHandTo = (a, b, p, s) => { const v = swingVec(a, b, p, SIDE[s]); return [v[0], v[1], v[2], lerp(a[3], b[3], p)]; };
const isHandField = k => k === 'hR' || k === 'hL' || k === 'hRb' || k === 'hLb';   // [r, u, f, sp or weight]
function track(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (t <= b[0]) {
      const p = E[b[2] || 'inOut'](clamp((t - a[0]) / (b[0] - a[0])));
      if (keys.side) {
        if (keys.b && (a[1][3] === 0 || b[1][3] === 0)) {   // a heading-frame target fading in or out: only its weight moves
          const v = a[1][3] === 0 ? b[1] : a[1]; return [v[0], v[1], v[2], lerp(a[1][3], b[1][3], p)];
        }
        return swingHandTo(a[1], b[1], p, keys.side);
      }
      return Array.isArray(a[1]) ? a[1].map((v, j) => v + (b[1][j] - v) * p) : a[1] + (b[1] - a[1]) * p;
    }
  }
  return keys[keys.length - 1][1];
}
/* pose keys: [[t, {field: value, ...}, ease, from], ...] -> per-field tracks. A key only moves the fields it names, and
   each move happens between that key and the key just before it, or from the time `from` if given (the field holds its
   value until then). Hand fields swing round the shoulder (all hand targets are shoulder-relative: sp = 1). */
function makeTracks(keys) {
  const tr = {}, cur = {};
  keys.forEach(([t, o, e, from], i) => {
    for (const k in o) {
      const tk = (tr[k] = tr[k] || []), tPrev = from ?? (i > 0 ? keys[i - 1][0] : t);
      if (isHandField(k)) { tk.side = k[1]; tk.b = k.endsWith('b'); if (!k.endsWith('b') && o[k][3] !== 1) throw new Error('hand target not shoulder-relative: ' + k); }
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

// 3D vectors (world: y up; A sits at the east end of the bench at the origin facing east (+x), the cameras look north (+z))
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
const LT = {};
const lineEnd = k => LT[k] + TALK[k].dur;
const clean = w => w.toLowerCase().replace(/[^a-z0-9']/g, '');
function wordT(k, w, n = 0, end = false) {   // absolute start (or end) time of the n-th occurrence of word w in line k
  const ws = TALK[k].words.filter(x => clean(x[0]) === w), x = ws[Math.min(n, ws.length - 1)];
  return LT[k] + (x ? x[end ? 2 : 1] : 0);
}
function env(k, t) {
  if (LT[k] === undefined) return 0;
  const e = TALK[k].env, u = (t - LT[k]) * 100;
  if (u < 0 || u >= e.length - 1) return 0;
  const i = Math.floor(u); return lerp(e[i], e[i + 1], u - i);
}
const SPEAK = { A: ['a1'], B: ['b1'] };
const talkAmp = (who, t) => SPEAK[who].reduce((m, k) => Math.max(m, env(k, t)), 0);
function talkBob(who, t) {   // smoothed envelope peaks: little emphatic head bobs on stressed syllables
  let s = 0;
  for (let k = 0; k < 6; k++) s += talkAmp(who, t - k * 0.018) * (k < 3 ? 1 : -0.5);
  return s / 3;
}

// ---------------------------------------------------------------- story timing
/* A sits on a gym bench grinding out curls (badly: the second rep sticks halfway). B strolls up: "Wow, (a beat) you're
   feeling really weak today." A stops, looks up at him, holds the dumbbell out to the side and lets go of it. Stands
   up, picks B up, puts him over his head and throws him out of the picture. Brushes off his hands. "Yeah." */
const DUR = 8.0;
const G = 2325;                                            // gravity (units/s^2: the guys are 415 tall, ~1.75 m)
const T_B_STOP = 1.35;                                     // B walks up and stops in front of the bench
LT.b1 = 1.25;                                              // "Wow, ... you're feeling really weak today."
const T_REP2 = 1.0;                                       // A's second rep starts... and sticks
const T_GIVE = wordT('b1', 'today', 0, true) + 0.05;      // A stops straining
const T_GLARE0 = T_GIVE, T_GLARE1 = T_GLARE0 + 0.36;      // and looks up at B
const T_OUT0 = T_GLARE1 - 0.1, T_OUT1 = T_OUT0 + 0.3;     // holds the dumbbell out to the side...
const T_DROP = T_OUT1 + 0.2;                               // ...and lets go of it (it lands at T_CLANK, see the dumbbell)
const T_RISE0 = T_DROP + 0.17, T_RISE1 = T_RISE0 + 0.45;  // stands up
const T_STEP0 = T_RISE1 - 0.1, T_GRAB = T_STEP0 + 0.28;   // a step in, hands on B
const T_LIFT1 = T_GRAB + 0.3;                              // B up off the floor in front of him
const T_OVER = T_LIFT1 + 0.27;                             // B tipped flat and pressed up over his head
const T_WIND = T_OVER + 0.15, T_THROW = T_WIND + 0.11;    // held up there... a dip back...
const T_REL = T_THROW + 0.13;                              // ...and away he goes
const T_DUST0 = T_REL + 0.45, T_DUST1 = T_DUST0 + 0.5;    // brushes off his hands
const T_CRASH = T_REL + 0.6;                               // (somewhere off to the right, out of the picture)
LT.a1 = T_CRASH + 0.25;                                    // "Yeah."
