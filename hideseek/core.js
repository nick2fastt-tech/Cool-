'use strict';
/* Hide and Seek: two stickmen, one STOP sign. Two formats, small 3D scene (perspective camera, 3D stick rigs).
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

// 3D vectors (world: y up; the sign stands at x 300 on the z = 0 line, the wide cameras look north (+z) from the south)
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
const SPEAK = { A: ['a1', 'a2', 'a3', 'a4', 'a5'], B: ['b1'] };
const talkAmp = (who, t) => SPEAK[who].reduce((m, k) => Math.max(m, env(k, t)), 0);
function talkBob(who, t) {   // smoothed envelope peaks: little emphatic head bobs on stressed syllables
  let s = 0;
  for (let k = 0; k < 6; k++) s += talkAmp(who, t - k * 0.018) * (k < 3 ? 1 : -0.5);
  return s / 3;
}

// ---------------------------------------------------------------- story timing
/* A (the seeker) counts with his eyes covered while B runs about looking for somewhere, anywhere, to hide. The only
   thing out here is a STOP sign. B stands behind its post, A comes looking and walks right round it (B shuffles round
   the post to stay out of sight), gives up... and baits him: pizza. B can't help himself. */
const DUR = 21.0;
LT.a1 = 0.45;                                              // "Eight... nine... ten!"
const A1_NUM = [0.04, 0.90, 1.81].map(u => LT.a1 + u);    // when each number is said
const T_HIDE = 2.66;                                       // B's back meets the post (tonk)
const T_UNCOVER = lineEnd('a1') + 0.22;                    // A drops his hands...
const T_TURN_A = T_UNCOVER + 0.18, T_TURNED_A = T_TURN_A + 0.55;   // ...and turns round
LT.a2 = T_TURNED_A + 0.02;                                 // "Ready or not, here I come!"
const T_WALK = lineEnd('a2') - 0.12, T_ARRIVE = T_WALK + 2.75;     // the walk up to the sign
const T_ARC0 = T_ARRIVE + 0.5, T_ARC1 = T_ARC0 + 2.75;    // and right round it (B shuffles round the post)
const T_FACE = T_ARC1 + 0.45;                              // turned to face it
LT.a3 = T_FACE - 0.1;                                      // "Where'd he go?"
const T_IDEA = lineEnd('a3') + 0.45;                       // a finger goes up
LT.a4 = T_IDEA + 0.5;                                      // "Man, I'm starving. Guess I'll get pizza by myself."
const T_AWAY = LT.a4 + 0.05, T_BAIT0 = T_AWAY + 0.62;     // turns away, strolls off
const T_PEEK = wordT('a4', 'pizza') - 0.3;                 // B can't help peeking
const T_POP = lineEnd('a4') + 0.08;                        // "Wait!"
LT.b1 = T_POP + 0.02;                                      // "Wait! I want pizza!"
const T_SPIN = wordT('b1', 'pizza') - 0.04;                // A spins round...
const T_FREEZE = T_SPIN + 0.2;                             // ...B freezes mid-stride
LT.a5 = Math.max(lineEnd('b1') + 0.12, T_SPIN + 0.85);    // "Found you." (after a beat)
const T_SLUMP = lineEnd('a5') + 0.35;                      // B gives up
