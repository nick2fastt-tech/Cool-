'use strict';
/*
 * "Big Back": 16 s skit with two black stickmen on white.
 * A walks in and says "You're ugly"; B gets mad and throws a pizza; "BIG BACK" pops up; A says "Yum" and eats it.
 * Design space 1920x1080, drawn at scale Q (Q=2 -> 3840x2160). Motion blur from NSUB averaged sub-frames.
 */
const params = new URLSearchParams(location.search);
const Q = parseFloat(params.get('q') || '2');
const NSUB = Math.max(1, parseInt(params.get('sub') || '8', 10));
const DW = 1920, DH = 1080, W = Math.round(DW * Q), H = Math.round(DH * Q);
const FPS = 60, DUR = 16, SHUTTER = 0.5;
const FLOOR = 880, G = 2300;
const TORSO = 150, HEAD_R = 33, UPPER = 86, FORE = 82, THIGH = 96, SHIN = 96, LIMB_W = 15, HAND_R = 8.6;
const INK = '#0a0a0a', INK_FAR = '#1f1f1f';

const cv = document.getElementById('c');
cv.width = W; cv.height = H; cv.style.width = W + 'px'; cv.style.height = H + 'px';
const ctx = cv.getContext('2d');
const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H;
const tctx = tmp.getContext('2d');

// ---------------------------------------------------------------- utils
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rand = mulberry32(4242);
const R = (a, b) => a + (b - a) * rand();
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const lerp = (a, b, k) => a + (b - a) * k;
const prog = (t, a, b) => clamp((t - a) / (b - a));
const E = {
  lin: x => x,
  inOut: x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2,
  out: x => 1 - Math.pow(1 - x, 3),
  in2: x => x * x,
  outQ: x => 1 - Math.pow(1 - x, 5),
  sine: x => -(Math.cos(Math.PI * x) - 1) / 2,
  outBack: x => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); },
};
function track(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const k0 = keys[i], k1 = keys[i + 1];
    if (t <= k1[0]) {
      const p = E[k1[2] || 'inOut'](clamp((t - k0[0]) / (k1[0] - k0[0])));
      const a = k0[1], b = k1[1];
      return Array.isArray(a) ? a.map((v, j) => v + (b[j] - v) * p) : a + (b - a) * p;
    }
  }
  return keys[keys.length - 1][1];
}
const rot = (x, y, a) => { const c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; };
const lerpPt = (p, q, k) => [lerp(p[0], q[0], k), lerp(p[1], q[1], k)];
const add = (p, q) => [p[0] + q[0], p[1] + q[1]];
const norm = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
const pulse = (u, d) => (u >= 0 && u < d) ? Math.sin(Math.PI * u / d) : 0;
function liftArc(t, a, b, h) { const p = (t - a) / (b - a); return (p > 0 && p < 1) ? Math.sin(Math.PI * p) * h : 0; }
function poly(c, pts) { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.closePath(); }
function rrect(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, Math.max(0.01, r), 0, Math.PI * 2); }
function line(c, x0, y0, x1, y1) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
function softShadow(c, x, y, rx, ry, a) {
  if (a <= 0.002 || rx <= 1) return;
  c.save(); c.translate(x, y); c.scale(1, ry / rx);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(0.55, `rgba(0,0,0,${a * 0.55})`); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; circle(c, 0, 0, rx); c.fill(); c.restore();
}
function ik2(A, T, l1, l2, pole) {
  const dx = T[0] - A[0], dy = T[1] - A[1], d = Math.hypot(dx, dy) || 1e-6;
  const dd = clamp(d, Math.abs(l1 - l2) + 0.5, l1 + l2 - 0.5);
  const ux = dx / d, uy = dy / d, end = [A[0] + ux * dd, A[1] + uy * dd];
  const ang = Math.acos(clamp((l1 * l1 + dd * dd - l2 * l2) / (2 * l1 * dd), -1, 1)), base = Math.atan2(uy, ux);
  const m1 = [A[0] + l1 * Math.cos(base + ang), A[1] + l1 * Math.sin(base + ang)];
  const m2 = [A[0] + l1 * Math.cos(base - ang), A[1] + l1 * Math.sin(base - ang)];
  const s1 = (m1[0] - A[0]) * pole[0] + (m1[1] - A[1]) * pole[1], s2 = (m2[0] - A[0]) * pole[0] + (m2[1] - A[1]) * pole[1];
  return { mid: s1 > s2 ? m1 : m2, end };
}
function stroke3(c, a, m, e, w, col) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(m[0], m[1]); c.lineTo(e[0], e[1]); c.stroke(); }
// trapezoid speed profile: accelerate, cruise, decelerate, covering D between t0 and t1
function travel(t, t0, t1, D, acc, dec) {
  if (t <= t0) return 0;
  if (t >= t1) return D;
  const T = t1 - t0, v = D / (T - acc / 2 - dec / 2), u = t - t0;
  if (u < acc) return v * u * u / (2 * acc);
  if (u < T - dec) return v * acc / 2 + v * (u - acc);
  const w = T - u; return D - v * w * w / (2 * dec);
}
function walkFeet(d, L, x0, dir, lift) {
  const phi = d / (2 * L);
  return [0, 0.5].map(o => {
    const c = phi + o, n = Math.floor(c + 1e-9), p = c - n;
    const P = x0 + dir * (2 * L * (n - o) + L / 2);
    if (p < 0.5) return [P, FLOOR];
    const s = (p - 0.5) / 0.5, e = s * s * (3 - 2 * s);
    return [P + dir * 2 * L * e, FLOOR - lift * Math.sin(Math.PI * s)];
  });
}
function blendKeys(t, keys, poses, arg) {   // keys: [[time, poseName], ...] -> interpolated pose
  let i = 0;
  while (i < keys.length - 1 && t > keys[i + 1][0]) i++;
  const pa = poses[keys[i][1]](t, arg);
  if (i === keys.length - 1) return pa;
  const nx = keys[i + 1], pb = poses[nx[1]](t, arg), k = E.inOut(prog(t, keys[i][0], nx[0]));
  return pa.map((v, j) => lerpPt(v, pb[j], k));
}

// ---------------------------------------------------------------- timeline
const T_UGLY = 3.55, T_SHOCK = 4.72, T_STOMP = 5.45, T_POP = 6.5, T_REL = 7.08, T_HIT = 7.62;
const T_TEXT0 = 8.35, T_TEXT1 = 10.0, T_PEEL0 = 8.8, T_PEEL1 = 9.25, T_YUM = 11.52, T_SLAP = 12.55;
const BITES = [{ t: 10.8, off: 0.0, size: 0.42 }, { t: 13.35, off: 0.55, size: 0.45 }, { t: 14.55, off: -0.35, size: 0.62 }];
const T_GONE = 14.85;

// ---------------------------------------------------------------- character bodies
function makeBody(hip, dir, lean, headOff, feet) {
  const tor = [Math.sin(lean) * dir, -Math.cos(lean)];
  const neck = [hip[0] + tor[0] * TORSO, hip[1] + tor[1] * TORSO];
  const sh = [neck[0] - tor[0] * 15, neck[1] - tor[1] * 15];
  const head = [neck[0] + tor[0] * (HEAD_R + 6) + headOff[0] * dir, neck[1] + tor[1] * (HEAD_R + 6) + headOff[1]];
  return { hip, dir, lean, neck, sh, head, feet };
}
const A_X0 = -140, A_X1 = 700, A_L = 105, A_T0 = 0.3, A_T1 = 3.3;
function chew(t) { let s = 0; for (const [a, b] of [[10.9, 11.4], [13.45, 13.95], [14.85, 15.35]]) s += Math.sin((t - a) * 2 * Math.PI * 3.4) * Math.sin(Math.PI * prog(t, a, b)); return s; }
function aBody(t) {
  const d = travel(t, A_T0, A_T1, A_X1 - A_X0, 0.35, 0.55), walking = t > A_T0 && t < A_T1;
  const phi = d / (2 * A_L);
  let feet = walkFeet(d, A_L, A_X0, 1, 16);
  const hit = E.outQ(prog(t, T_HIT, T_HIT + 0.3));
  if (t > T_HIT - 0.02) {
    feet = [[feet[0][0] - 30 * E.inOut(prog(t, 7.72, 7.95)), FLOOR - liftArc(t, 7.72, 7.95, 10)],
            [feet[1][0] - 38 * E.inOut(prog(t, 7.64, 7.86)), FLOOR - liftArc(t, 7.64, 7.86, 14)]];
  }
  const breath = Math.sin(t * 2 * Math.PI / 1.7) * 1.4 * (walking ? 0 : 1);
  const hip = [A_X0 + d - 32 * hit, 690 - (walking ? 6 * (0.5 - 0.5 * Math.cos(4 * Math.PI * phi)) : 0) + breath + 3 * pulse(t - 14.6, 0.5)];
  let lean = walking ? 0.05 * clamp((t - A_T0) / 0.3) : track(t, [[3.3, 0.05], [3.5, 0.07], [4.6, 0.07], [4.9, 0.02], [7.6, 0.02], [7.7, -0.17, 'outQ'], [8.15, 0.0], [10.3, 0], [10.6, 0.06], [11.2, 0.02], [13.0, 0.02], [13.25, 0.06], [13.8, 0.02], [14.2, 0.02], [14.45, 0.07], [15.0, -0.02], [15.4, -0.06], [16, -0.05]]);
  const ho = track(t, [[3.3, [0, 0]], [3.5, [5, 0]], [4.6, [5, 0]], [4.9, [0, 0]], [7.6, [0, 0]], [7.66, [-12, -5], 'outQ'], [8.1, [0, 0]], [10.3, [0, 0]], [10.6, [4, 6]], [10.8, [7, 3]], [11.3, [2, 2]], [11.45, [0, -3]], [12.3, [1, 2]], [13.1, [3, 4]], [13.35, [7, 3]], [13.9, [2, 2]], [14.3, [3, 4]], [14.55, [8, 3]], [15.2, [0, -2]], [16, [0, -2]]]);
  return makeBody(hip, 1, lean, [ho[0], ho[1] + 2 * chew(t)], feet);
}
const B_X = 1250;
function bBody(t) {
  const step = E.inOut(prog(t, 6.95, 7.12));
  const feet = [[B_X - 26 - 44 * step, FLOOR - liftArc(t, 5.25, 5.45, 40) - liftArc(t, 6.95, 7.12, 12)], [B_X + 26, FLOOR]];
  const mad = prog(t, 4.95, 5.1) * (1 - prog(t, 6.25, 6.4));
  const jx = mad * 2.6 * Math.sin(t * 2 * Math.PI * 22), jy = mad * 1.5 * Math.sin(t * 2 * Math.PI * 27 + 1);
  const breath = Math.sin(t * 2 * Math.PI / 1.9 + 1) * 1.4;
  const hip = [B_X - 18 * step + jx, 687 + breath + jy + 4 * prog(t, 14.4, 14.8) * (1 - prog(t, 15.2, 15.4)) + 6 * liftArc(t, 5.38, 5.6, 1)];
  const lean = track(t, [[4.7, 0], [4.76, -0.12, 'outQ'], [5.0, 0.06], [6.3, 0.07], [6.5, -0.05], [6.95, -0.13], [7.1, 0.2, 'outQ'], [7.45, 0.1], [8.0, 0.02], [8.5, 0], [12.3, 0], [12.55, 0.1], [14.4, 0.1], [14.8, 0.04], [15.3, -0.04], [16, -0.03]]);
  const ho = track(t, [[1.0, [0, 0]], [2.0, [4, 0]], [4.7, [4, 0]], [4.76, [-10, -6], 'outQ'], [5.0, [6, 3]], [6.3, [6, 3]], [6.6, [-4, -2]], [7.1, [8, 2]], [8.0, [2, 0]], [8.5, [0, 2]], [8.7, [-3, 5]], [9.8, [-3, 5]], [10.2, [2, 1]], [12.4, [2, 1]], [12.6, [7, 9]], [14.4, [7, 9]], [14.8, [3, 3]], [15.3, [-2, -3]], [16, [-2, -3]]]);
  const shake = 4 * Math.sin((t - 13.6) * 2 * Math.PI * 2.4) * Math.sin(Math.PI * prog(t, 13.6, 14.4));
  return makeBody(hip, -1, lean, [ho[0] + shake, ho[1]], feet);
}

// ---------------------------------------------------------------- B's hands
// poses are relative to the shoulder in B's facing frame (+x = towards A); converted to world with dir
const B_POSES = {
  idle: () => [[6, 150], [-8, 150]],
  shock: () => [[34, 44], [-8, 56]],
  fists: t => [[16 + 2 * Math.sin(t * 61), 122], [-14 + 2 * Math.sin(t * 57), 124]],
  behind: () => [[-58, 110], [12, 140]],
  windup: t => [[lerp(-92, -108, prog(t, 6.5, 6.95)), lerp(-26, 6, prog(t, 6.5, 6.95))], [62, 40]],
  throw: () => [[138, 8], [-42, 120]],
  follow: () => [[96, 96], [-30, 130]],
  hips: () => [[26, 118], [-26, 118]],
  shrug: () => [[62, 66], [-40, 72]],
  facepalm: () => [[0, 0], [-8, 150]],     // near hand replaced by the face position below
  up: () => [[42, -112], [-30, -106]],
};
const B_KEYS = [[0, 'idle'], [4.70, 'idle'], [4.80, 'shock'], [4.95, 'shock'], [5.10, 'fists'], [6.28, 'fists'], [6.45, 'behind'], [6.50, 'windup'], [6.95, 'windup'], [7.12, 'throw'], [7.40, 'follow'], [7.95, 'hips'], [8.55, 'hips'], [8.80, 'shrug'], [9.80, 'shrug'], [10.2, 'hips'], [12.30, 'hips'], [12.50, 'facepalm'], [14.40, 'facepalm'], [14.75, 'idle'], [15.25, 'idle'], [15.50, 'up']];
function bHands(t, b) {
  const ph = blendKeys(t, B_KEYS, B_POSES).map(p => [b.sh[0] + p[0] * b.dir, b.sh[1] + p[1]]);
  const fp = prog(t, 12.3, 12.5) * (1 - prog(t, 14.4, 14.75));
  if (fp > 0) {
    const face = [b.head[0] + b.dir * 18, b.head[1] + 6];
    const from = t < 13 ? [b.sh[0] + 26 * b.dir, b.sh[1] + 118] : [b.sh[0] + 6 * b.dir, b.sh[1] + 150];
    ph[0] = lerpPt(from, face, E.inOut(fp));
  }
  return ph;
}

// ---------------------------------------------------------------- pizza
const PZ_R = 52;
function biteAngle(rotHit) { return Math.PI + 0.35 - rotHit; }   // the side of the pizza facing A's mouth, in pizza coordinates
let ROT_HIT = 0;
function aHoldCenter(t, a) {
  const chest = [a.sh[0] + 64, a.sh[1] + 40], mouth = [a.head[0] + 40, a.head[1] + 22];
  let raise = 0;
  for (const b of BITES) raise = Math.max(raise, prog(t, b.t - 0.42, b.t - 0.08) * (1 - prog(t, b.t + 0.1, b.t + 0.45)));
  const oneHand = prog(t, 11.3, 11.45) * (1 - prog(t, 12.3, 12.5));
  const c = lerpPt(chest, mouth, E.inOut(raise));
  return [c[0] + 6 * oneHand, c[1] + 6 * oneHand];
}
function pizzaState(t, a, b, bh) {
  if (t < T_POP) return null;
  const bites = BITES.filter(x => t >= x.t).map(x => ({ ang: biteAngle(ROT_HIT) + x.off, size: x.size }));
  const scale = t < T_GONE - 0.3 ? 1 : 1 - E.in2(prog(t, T_GONE - 0.3, T_GONE));
  if (t >= T_GONE) return null;
  if (t < T_REL) {   // in B's throwing hand, gripped at the rim
    const ik = ik2(b.sh, bh[0], UPPER, FORE, [0.35, 1]), f = norm(ik.end[0] - ik.mid[0], ik.end[1] - ik.mid[1]);
    const s = E.outBack(prog(t, T_POP, T_POP + 0.16));
    return { x: ik.end[0] + f[0] * PZ_R * 0.82, y: ik.end[1] + f[1] * PZ_R * 0.82, rot: t * 2, scale: s, sx: 1, owner: 'B', bites };
  }
  if (t < T_HIT) {   // spinning through the air
    const P0 = pizzaState(T_REL - 1e-4, aBody(T_REL), bBody(T_REL), bHands(T_REL, bBody(T_REL)));
    const ah = aBody(T_HIT), P1 = [ah.head[0] + 10, ah.head[1] + 4];
    const u = prog(t, T_REL, T_HIT);
    return { x: lerp(P0.x, P1[0], u), y: lerp(P0.y, P1[1], u) - 50 * 4 * u * (1 - u), rot: P0.rot + 22 * (t - T_REL), scale: 1, sx: 1, owner: 'air', bites };
  }
  if (t < T_PEEL0) {   // stuck on A's face
    const w = Math.exp(-(t - T_HIT) / 0.12) * Math.sin((t - T_HIT) * 40);
    return { x: a.head[0] + 10, y: a.head[1] + 4, rot: ROT_HIT, scale: 1, sx: 0.88 + 0.06 * w, owner: 'A', bites };
  }
  const face = [a.head[0] + 10, a.head[1] + 4], hold = aHoldCenter(t, a);
  const p = t < T_PEEL1 ? lerpPt(face, hold, E.inOut(prog(t, T_PEEL0, T_PEEL1))) : hold;
  return { x: p[0], y: p[1], rot: ROT_HIT, scale, sx: lerp(0.88, 1, prog(t, T_PEEL0, T_PEEL1)), owner: 'A', bites };
}
// A's hands depend on the pizza once he is holding it
const A_POSES = {
  idle: () => [[6, 150], [-8, 150]],
  point: () => [[150, -8], [-6, 150]],
  flail: () => [[60, -118], [-52, -108]],
};
function aHands(t, a, pz) {
  const d = travel(t, A_T0, A_T1, A_X1 - A_X0, 0.35, 0.55), phi = d / (2 * A_L);
  const walkW = t > A_T0 && t < A_T1 + 0.25 ? clamp((t - A_T0) / 0.3) * (1 - prog(t, A_T1 - 0.2, A_T1 + 0.25)) : 0;
  const keys = [[0, 'idle'], [3.42, 'idle'], [3.62, 'point'], [4.55, 'point'], [4.9, 'idle'], [7.6, 'idle'], [7.72, 'flail'], [7.95, 'flail']];
  let [hn, hf] = blendKeys(t, keys, A_POSES).map(p => [a.sh[0] + p[0], a.sh[1] + p[1]]);
  if (walkW > 0) {
    const s = Math.cos(2 * Math.PI * phi) * 30 * walkW;
    hn = [hn[0] - s, hn[1]]; hf = [hf[0] + s, hf[1]];
  }
  if (pz && pz.owner === 'A' && t > 7.95) {
    const k = E.inOut(prog(t, 7.95, 8.4)), r = PZ_R * pz.scale;
    const rimN = [pz.x + 12, pz.y + r * 0.93], rimF = [pz.x - 20, pz.y + r * 0.88];   // holding it from underneath like a plate
    hn = lerpPt(hn, rimN, k); hf = lerpPt(hf, rimF, k);
    const rub = prog(t, 11.3, 11.5) * (1 - prog(t, 12.2, 12.45));
    if (rub > 0) { const ph = t * 2 * Math.PI * 3; hf = lerpPt(hf, [a.hip[0] + 12 + 6 * Math.cos(ph), a.hip[1] - 44 + 5 * Math.sin(ph)], E.inOut(rub)); }
  }
  const pat = prog(t, 14.7, 15.0);
  if (pat > 0 && (!pz || t >= T_GONE - 0.05)) {
    const tap = Math.abs(Math.sin((t - 15.0) * 2 * Math.PI * 2.2)) * 6 * prog(t, 15.0, 15.1);
    hn = lerpPt(hn, [a.hip[0] + 30 + tap, a.hip[1] - 50], E.inOut(pat)); hf = lerpPt(hf, [a.hip[0] + 14 + tap * 0.6, a.hip[1] - 40], E.inOut(pat));
  }
  return [hn, hf];
}

// ---------------------------------------------------------------- pizza drawing (offscreen so bites can be cut out)
const pzc = document.createElement('canvas'); pzc.width = pzc.height = 720;
const pzx = pzc.getContext('2d');
const PEPS = [[-20, -18], [18, -24], [24, 12], [-4, 4], [-26, 16], [4, 30], [-8, -34], [30, -6]];
const CHEESE = Array.from({ length: 24 }, (_, i) => 0.8 + 0.035 * Math.sin(i * 2.7) + 0.02 * Math.cos(i * 5.1));
function pizzaArt(c) {
  const g = c.createRadialGradient(0, 0, PZ_R * 0.7, 0, 0, PZ_R);
  g.addColorStop(0, '#e9b86a'); g.addColorStop(1, '#c4843a');
  circle(c, 0, 0, PZ_R); c.fillStyle = g; c.fill(); c.lineWidth = 2.2; c.strokeStyle = '#7d4f1d'; c.stroke();
  circle(c, 0, 0, PZ_R * 0.86); c.fillStyle = '#c9381f'; c.fill();
  c.beginPath();
  CHEESE.forEach((k, i) => { const a = i / CHEESE.length * Math.PI * 2, r = PZ_R * k; if (i) c.lineTo(Math.cos(a) * r, Math.sin(a) * r); else c.moveTo(Math.cos(a) * r, Math.sin(a) * r); });
  c.closePath(); c.fillStyle = '#f7c948'; c.fill();
  c.fillStyle = 'rgba(255,236,160,0.75)';
  for (const [x, y, rx] of [[-14, 8, 7], [12, -10, 6], [8, 20, 5], [-24, -4, 4]]) { c.beginPath(); c.ellipse(x, y, rx, rx * 0.6, 0.5, 0, Math.PI * 2); c.fill(); }
  c.strokeStyle = 'rgba(160,95,35,0.5)'; c.lineWidth = 1.6;
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; line(c, Math.cos(a) * PZ_R * 0.86, Math.sin(a) * PZ_R * 0.86, -Math.cos(a) * PZ_R * 0.86, -Math.sin(a) * PZ_R * 0.86); }
  for (const [x, y] of PEPS) {
    circle(c, x, y, 8.4); c.fillStyle = '#b8322a'; c.fill(); c.strokeStyle = '#7a1c16'; c.lineWidth = 1.1; c.stroke();
    c.fillStyle = 'rgba(90,15,10,0.55)'; circle(c, x - 2.5, y - 1.5, 1.4); c.fill(); circle(c, x + 2.5, y + 2.2, 1.1); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.35)'; circle(c, x - 3, y - 3.5, 1.6); c.fill();
  }
  c.fillStyle = '#3f8f3a';
  for (const [x, y, a] of [[-12, 22, 0.6], [16, 2, -0.4], [-30, -14, 1.2]]) { c.beginPath(); c.ellipse(x, y, 5.5, 2.6, a, 0, Math.PI * 2); c.fill(); }
}
function drawPizza(c, pz, k) {
  if (!pz || pz.scale <= 0.01) return;
  const rpx = PZ_R * pz.scale * k, S = Math.min(720, Math.ceil(rpx * 2 + 10));
  pzx.setTransform(1, 0, 0, 1, 0, 0); pzx.clearRect(0, 0, S, S);
  pzx.save(); pzx.translate(S / 2, S / 2); pzx.scale(rpx / PZ_R, rpx / PZ_R); pzx.rotate(pz.rot);
  pizzaArt(pzx);
  pzx.globalCompositeOperation = 'destination-out';
  for (const b of pz.bites) {
    const cx = Math.cos(b.ang) * PZ_R * 1.04, cy = Math.sin(b.ang) * PZ_R * 1.04, br = PZ_R * b.size;
    circle(pzx, cx, cy, br); pzx.fill();
    for (let j = -2; j <= 2; j++) {   // scalloped tooth marks along the bite edge
      const a = b.ang + Math.PI + j * 0.42, px = cx + Math.cos(a) * br, py = cy + Math.sin(a) * br;
      circle(pzx, px, py, br * 0.2); pzx.fill();
    }
  }
  pzx.restore(); pzx.globalCompositeOperation = 'source-over';
  const half = S / 2 / k;
  c.save(); c.translate(pz.x, pz.y); c.scale(pz.sx, 1);
  c.drawImage(pzc, 0, 0, S, S, -half, -half, S / k, S / k);
  c.restore();
}

// ---------------------------------------------------------------- particles (precomputed)
const CRUMBS = [], SPLATS = [], TOPPINGS = [], STEAM = [], DUST = [];
function simDrop(o) {   // falling topping with one soft bounce, sampled at 240 Hz
  const S = []; let { x, y, vx, vy, a, w } = o, rest = false;
  for (let t = o.t0; t <= DUR + 0.01; t += 1 / 240) {
    if (!rest) {
      vy += G / 240; x += vx / 240; y += vy / 240; a += w / 240;
      if (y >= FLOOR - 2.5) { y = FLOOR - 2.5; if (vy > 120) { vy *= -0.3; vx *= 0.5; w *= 0.5; } else { rest = true; } }
    }
    S.push([x, y, a]);
  }
  o.S = S; return o;
}
function dropAt(o, t) { if (t < o.t0) return null; const i = Math.min(o.S.length - 1, Math.floor((t - o.t0) * 240)); return o.S[i]; }

// ---------------------------------------------------------------- camera
const CAM_KEYS = [
  [0, [960, 540, 1.0]], [3.3, [960, 540, 1.0]], [3.55, [860, 560, 1.12]], [4.6, [870, 560, 1.14]],
  [4.80, [1180, 600, 1.5], 'outQ'], [6.25, [1190, 600, 1.55]], [6.6, [990, 560, 1.12]], [7.5, [960, 560, 1.1]],
  [8.25, [780, 590, 1.35]], [10.1, [790, 590, 1.38]], [10.6, [790, 600, 1.42]], [12.2, [800, 600, 1.45]],
  [12.55, [975, 560, 1.08]], [16, [975, 560, 1.13], 'sine'],
];
const SHAKES = [[T_STOMP, 5], [T_HIT, 9], [T_TEXT0, 7], [10.8, 1.5], [13.35, 1.5], [14.55, 2], [T_SLAP, 2]];
function camera(t) {
  let [x, y, z] = track(t, CAM_KEYS), amp = 0;
  for (const [t0, a] of SHAKES) { const u = t - t0; if (u >= 0 && u < 0.5) amp += a * Math.exp(-u / 0.08) * (1 - Math.exp(-u / 0.006)); }
  return { x: x + amp * Math.sin(t * 93), y: y + amp * Math.sin(t * 81 + 1), z, rot: amp * 0.001 * Math.sin(t * 71) };
}
function applyCam(c, cam) { c.setTransform(1, 0, 0, 1, 0, 0); c.translate(W / 2, H / 2); c.rotate(cam.rot); c.scale(Q * cam.z, Q * cam.z); c.translate(-cam.x, -cam.y); }

// ---------------------------------------------------------------- drawing
const GROUND_MARKS = [];
for (let i = 0; i < 70; i++) GROUND_MARKS.push([R(-400, 2400), R(FLOOR + 12, FLOOR + 230), R(5, 24)]);
function drawFloor(c) {
  const g = c.createLinearGradient(0, FLOOR, 0, FLOOR + 400); g.addColorStop(0, '#f2f2f2'); g.addColorStop(1, '#fcfcfc');
  c.fillStyle = g; c.fillRect(-1500, FLOOR, 5000, 900);
  c.strokeStyle = '#d2d2d2'; c.lineWidth = 2.5; line(c, -1500, FLOOR, 3500, FLOOR);
  c.strokeStyle = '#e6e6e6'; c.lineWidth = 1.6; c.lineCap = 'round';
  for (const [x, y, w] of GROUND_MARKS) line(c, x, y, x + w, y);
}
function drawChar(c, b, hands, beforeNearArm, skipFar) {
  const pole = [b.dir, 0.1], apole = [-0.35 * b.dir, 1];
  const legF = ik2(b.hip, [b.feet[0][0], b.feet[0][1] - LIMB_W / 2], THIGH, SHIN, pole);
  const legB = ik2(b.hip, [b.feet[1][0], b.feet[1][1] - LIMB_W / 2], THIGH, SHIN, pole);
  const armN = ik2(b.sh, hands[0], UPPER, FORE, apole), armF = ik2(b.sh, hands[1], UPPER, FORE, apole);
  c.lineCap = 'round'; c.lineJoin = 'round';
  stroke3(c, b.hip, legB.mid, legB.end, LIMB_W, INK_FAR);
  if (!skipFar) { stroke3(c, b.sh, armF.mid, armF.end, LIMB_W, INK_FAR); c.fillStyle = INK_FAR; circle(c, armF.end[0], armF.end[1], HAND_R); c.fill(); }
  c.strokeStyle = INK; c.lineWidth = 16; line(c, b.hip[0], b.hip[1], b.neck[0], b.neck[1]);
  c.fillStyle = INK; circle(c, b.head[0], b.head[1], HEAD_R); c.fill();
  stroke3(c, b.hip, legF.mid, legF.end, LIMB_W, INK);
  if (beforeNearArm) beforeNearArm();
  stroke3(c, b.sh, armN.mid, armN.end, LIMB_W, INK); c.fillStyle = INK; circle(c, armN.end[0], armN.end[1], HAND_R); c.fill();
}
function drawFarHandOver(c, b, hand) {   // A's far hand gripping the pizza rim is drawn on top of the pizza
  const arm = ik2(b.sh, hand, UPPER, FORE, [-0.35 * b.dir, 1]);
  stroke3(c, b.sh, arm.mid, arm.end, LIMB_W, INK_FAR); c.fillStyle = INK_FAR; circle(c, arm.end[0], arm.end[1], HAND_R); c.fill();
}
function drawAnger(c, b, t) {
  const s = E.outBack(prog(t, 5.0, 5.2)) * (1 - prog(t, 7.7, 7.9)) * (1 + 0.12 * Math.sin(t * 18));
  if (s <= 0.01) return;
  const [hx, hy] = b.head, x = hx - b.dir * 30, y = hy - 34;
  c.save(); c.translate(x, y); c.scale(s, s); c.rotate(0.3);
  c.strokeStyle = '#e53935'; c.lineWidth = 5; c.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    c.save(); c.rotate(i * Math.PI / 2);
    c.beginPath(); c.moveTo(4, -15); c.quadraticCurveTo(4, -4, 15, -4); c.stroke();
    c.restore();
  }
  c.restore();
}
function drawParticles(c, t) {
  for (const s of STEAM) {
    const u = t - s.t0; if (u < 0 || u > s.life) continue;
    const k = u / s.life, x = s.x + s.vx * u + 6 * Math.sin(u * 9 + s.ph), y = s.y - 130 * (1 - Math.exp(-2.4 * u)) - 20 * u, r = lerp(7, 24, Math.sqrt(k));
    c.save(); c.globalAlpha = (1 - k) * Math.min(1, u / 0.06);
    c.fillStyle = '#f1f1f1'; c.strokeStyle = '#b9b9b9'; c.lineWidth = 2;
    c.beginPath(); c.arc(x - r * 0.55, y + r * 0.15, r * 0.6, 0, 7); c.arc(x + r * 0.5, y + r * 0.2, r * 0.55, 0, 7); c.arc(x, y - r * 0.25, r * 0.7, 0, 7);
    c.fill(); c.stroke(); c.fillStyle = '#f1f1f1'; circle(c, x, y + r * 0.05, r * 0.62); c.fill();
    c.restore();
  }
  for (const d of DUST) {
    const u = t - d.t0; if (u < 0 || u > d.life) continue;
    const k = u / d.life, x = d.x + d.vx * (1 - Math.exp(-4 * u)) / 4, y = FLOOR - 6 - 18 * u, r = lerp(d.r0, d.r1, 1 - Math.pow(1 - k, 2));
    const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(170,165,155,${0.35 * (1 - k)})`); g.addColorStop(1, 'rgba(170,165,155,0)');
    c.fillStyle = g; circle(c, x, y, r); c.fill();
  }
  for (const p of CRUMBS.concat(SPLATS)) {
    const u = t - p.t0; if (u < 0 || u > p.life) continue;
    const x = p.x + p.vx * u, y = Math.min(FLOOR - 2, p.y + p.vy * u + 0.5 * G * u * u);
    c.globalAlpha = 1 - Math.pow(u / p.life, 2); c.fillStyle = p.col; circle(c, x, y, p.r); c.fill(); c.globalAlpha = 1;
  }
  for (const o of TOPPINGS) {
    const s = dropAt(o, t); if (!s) continue;
    c.save(); c.translate(s[0], s[1]); c.rotate(s[2]);
    if (o.kind === 'pep') { circle(c, 0, 0, 8.4); c.fillStyle = '#b8322a'; c.fill(); c.strokeStyle = '#7a1c16'; c.lineWidth = 1.1; c.stroke(); }
    else { c.fillStyle = '#f7c948'; c.beginPath(); c.ellipse(0, 0, 9, 4.5, 0, 0, Math.PI * 2); c.fill(); }
    c.restore();
  }
}
function drawImpact(c, t) {
  const u = t - T_HIT; if (u < 0 || u > 0.16) return;
  const a = aBody(T_HIT), k = u / 0.16;
  c.save(); c.strokeStyle = `rgba(20,20,20,${1 - k})`; c.lineWidth = 4; c.lineCap = 'round';
  for (let i = 0; i < 9; i++) { const ang = i / 9 * Math.PI * 2 + 0.2, r0 = 70 + 40 * k, r1 = r0 + 26; line(c, a.head[0] + Math.cos(ang) * r0, a.head[1] + Math.sin(ang) * r0, a.head[0] + Math.cos(ang) * r1, a.head[1] + Math.sin(ang) * r1); }
  c.restore();
}
function drawPopSparkle(c, t, pz) {
  const u = t - T_POP; if (u < 0 || u > 0.3 || !pz) return;
  const k = u / 0.3, s = Math.sin(Math.PI * k) * 26;
  c.save(); c.translate(pz.x, pz.y); c.rotate(k * 1.5); c.fillStyle = '#ffd23f'; c.strokeStyle = '#d19a00'; c.lineWidth = 2;
  c.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? s * 0.35 : s; const a = i / 8 * Math.PI * 2; c.lineTo(Math.cos(a) * r * 2.2, Math.sin(a) * r * 2.2); } c.closePath(); c.fill(); c.stroke();
  c.restore();
}

// ---------------------------------------------------------------- scene
function sceneState(t) {
  const a = aBody(t), b = bBody(t), bh = bHands(t, b), pz = pizzaState(t, a, b, bh), ah = aHands(t, a, pz);
  return { t, a, b, bh, pz, ah };
}
function drawScene(c, t) {
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, H);
  const cam = camera(t); applyCam(c, cam);
  const k = Q * cam.z, S = sceneState(t);
  drawFloor(c);
  for (const ch of [S.a, S.b]) {
    const fx = (ch.feet[0][0] + ch.feet[1][0]) / 2;
    softShadow(c, fx, FLOOR + 1, Math.abs(ch.feet[0][0] - ch.feet[1][0]) / 2 + 40, 8, 0.16);
  }
  if (S.pz && S.pz.owner === 'air') softShadow(c, S.pz.x, FLOOR + 1, 40, 5, 0.12);
  drawChar(c, S.b, S.bh, () => { if (S.pz && S.pz.owner === 'B') drawPizza(c, S.pz, k); });
  const holding = S.pz && S.pz.owner === 'A';
  drawChar(c, S.a, S.ah, () => { if (holding) drawPizza(c, S.pz, k); }, holding);
  if (holding) drawFarHandOver(c, S.a, S.ah[1]);
  if (S.pz && S.pz.owner === 'air') drawPizza(c, S.pz, k);
  drawParticles(c, t);
  drawAnger(c, S.b, t);
  drawImpact(c, t);
  drawPopSparkle(c, t, S.pz);
}

// ---------------------------------------------------------------- speech bubbles and the BIG BACK text (sharp overlay)
const BUBBLES = [{ text: "You're ugly", t0: T_UGLY - 0.04, t1: 4.75 }, { text: 'Yum', t0: T_YUM - 0.04, t1: 12.45 }];
function toScreen(p, cam) { return [(p[0] - cam.x) * cam.z + DW / 2, (p[1] - cam.y) * cam.z + DH / 2]; }
function drawBubbles(c, t) {
  const cam = camera(t);
  for (const bb of BUBBLES) {
    if (t < bb.t0 || t > bb.t1 + 0.16) continue;
    const s = E.outBack(prog(t, bb.t0, bb.t0 + 0.2)) * (1 - E.in2(prog(t, bb.t1, bb.t1 + 0.15)));
    if (s <= 0.01) continue;
    const a = aBody(t), [hx, hy] = toScreen([a.head[0] + 6, a.head[1] - HEAD_R], cam);
    c.save(); c.setTransform(Q, 0, 0, Q, 0, 0);
    const fs = 64; c.font = `800 ${fs}px InterX, sans-serif`;
    const tw = c.measureText(bb.text).width, bw = tw + fs * 1.1, bh = fs * 1.75;
    const tipX = hx + 10, tipY = hy - 18, bx = clamp(hx - bw * 0.35, 30, DW - 30 - bw), by = tipY - 34 - bh;
    const baseX = clamp(tipX, bx + 44, bx + bw - 44);
    c.translate(tipX, tipY); c.scale(s, s); c.translate(-tipX, -tipY); c.lineJoin = 'round';
    poly(c, [[baseX - 20, by + bh - 4], [baseX + 20, by + bh - 4], [tipX, tipY]]); c.lineWidth = 6; c.strokeStyle = '#111'; c.stroke();
    c.save(); c.shadowColor = 'rgba(0,0,0,0.18)'; c.shadowBlur = 16 * Q; c.shadowOffsetY = 5 * Q;
    rrect(c, bx, by, bw, bh, 36); c.fillStyle = '#fff'; c.fill(); c.restore();
    rrect(c, bx, by, bw, bh, 36); c.lineWidth = 6; c.strokeStyle = '#111'; c.stroke();
    poly(c, [[baseX - 15, by + bh - 9], [baseX + 15, by + bh - 9], [tipX, tipY - 8]]); c.fillStyle = '#fff'; c.fill();
    c.fillStyle = '#111'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(bb.text, bx + bw / 2, by + bh / 2 + 3);
    c.restore();
  }
}
function drawBigBack(c, t) {
  if (t < T_TEXT0 || t > T_TEXT1 + 0.14) return;
  const s = t < T_TEXT1 ? E.outBack(prog(t, T_TEXT0, T_TEXT0 + 0.18)) : 1 - E.in2(prog(t, T_TEXT1, T_TEXT1 + 0.14));
  if (s <= 0.01) return;
  const cam = camera(t), a = aBody(t), [hx, hy] = toScreen(a.head, cam);
  const cx = clamp(hx + 360, 470, DW - 470), cy = 175 + 4 * Math.sin(t * 5);
  c.save(); c.setTransform(Q, 0, 0, Q, 0, 0);
  // curved arrow from under the text down to A's head
  const ax0 = hx + 175, ay0 = cy + 88, ax1 = hx + 34, ay1 = hy - HEAD_R * cam.z - 16;
  const qx = ax0 + 6, qy = ay1 - 14, ang = Math.atan2(ay1 - qy, ax1 - qx);
  c.globalAlpha = clamp(s); c.lineCap = 'round'; c.lineJoin = 'round';
  for (const [w, col] of [[17, '#111'], [8, '#ff3b30']]) {
    c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(ax0, ay0); c.quadraticCurveTo(qx, qy, ax1 - Math.cos(ang) * 24, ay1 - Math.sin(ang) * 24); c.stroke();
  }
  c.save(); c.translate(ax1, ay1); c.rotate(ang);
  poly(c, [[8, 0], [-38, -25], [-38, 25]]); c.fillStyle = '#ff3b30'; c.fill(); c.lineWidth = 6; c.strokeStyle = '#111'; c.stroke();
  c.restore();
  c.globalAlpha = 1;
  c.translate(cx, cy); c.rotate(-0.07); c.scale(s, s);
  c.font = '800 172px InterX, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.lineWidth = 22; c.strokeStyle = '#111'; c.strokeText('BIG BACK', 0, 0);
  c.fillStyle = '#ff3b30'; c.fillText('BIG BACK', 0, 0);
  c.fillStyle = 'rgba(255,255,255,0.28)'; c.fillText('BIG BACK', -3, -5);
  c.restore();
}
function drawOverlay(c, t) { drawBubbles(c, t); drawBigBack(c, t); }

// ---------------------------------------------------------------- precompute
function init() {
  ROT_HIT = pizzaState(T_HIT - 1e-4, aBody(T_HIT), bBody(T_HIT), bHands(T_HIT, bBody(T_HIT))).rot;
  const hitA = aBody(T_HIT), hp = [hitA.head[0] + 10, hitA.head[1] + 4];
  for (let i = 0; i < 16; i++) { const ang = R(0, Math.PI * 2), sp = R(150, 480); SPLATS.push({ t0: T_HIT, x: hp[0], y: hp[1], vx: Math.cos(ang) * sp - 60, vy: Math.sin(ang) * sp - 150, life: R(0.35, 0.6), r: R(2.5, 5), col: rand() < 0.7 ? '#c9381f' : '#f7c948' }); }
  TOPPINGS.push(simDrop({ kind: 'pep', t0: T_HIT + 0.02, x: hp[0] - 20, y: hp[1] + 20, vx: -90, vy: -260, a: 0, w: 9 }));
  TOPPINGS.push(simDrop({ kind: 'pep', t0: T_HIT + 0.05, x: hp[0] + 25, y: hp[1] + 10, vx: 120, vy: -320, a: 0, w: -11 }));
  TOPPINGS.push(simDrop({ kind: 'cheese', t0: T_HIT + 0.1, x: hp[0], y: hp[1] + 30, vx: 30, vy: -120, a: 0.3, w: 4 }));
  for (const bt of BITES) {
    const S = sceneState(bt.t), pz = S.pz; if (!pz) continue;
    const ang = biteAngle(ROT_HIT) + bt.off + pz.rot, bx = pz.x + Math.cos(ang) * PZ_R, by = pz.y + Math.sin(ang) * PZ_R;
    for (let i = 0; i < 12; i++) CRUMBS.push({ t0: bt.t, x: bx, y: by, vx: R(-160, 200), vy: R(-280, -40), life: R(0.4, 0.75), r: R(1.8, 3.6), col: rand() < 0.6 ? '#d9a24f' : (rand() < 0.5 ? '#c9381f' : '#f7c948') });
  }
  { const S = sceneState(T_GONE - 0.3); for (let i = 0; i < 16; i++) CRUMBS.push({ t0: T_GONE - 0.25 + R(0, 0.2), x: S.a.head[0] + 30, y: S.a.head[1] + 20, vx: R(-120, 200), vy: R(-260, -30), life: R(0.4, 0.8), r: R(1.8, 3.6), col: rand() < 0.6 ? '#d9a24f' : '#c9381f' }); }
  for (let k = 0; k < 10; k++) {
    const te = 5.1 + k * 0.11, b = bBody(te), side = k % 2 ? 1 : -1;
    STEAM.push({ t0: te, x: b.head[0] + side * 20, y: b.head[1] - HEAD_R + 6, vx: side * R(30, 70), life: R(0.6, 0.85), ph: R(0, 6) });
  }
  const sb = bBody(T_STOMP);
  for (let i = 0; i < 10; i++) { const s = rand() < 0.5 ? -1 : 1; DUST.push({ t0: T_STOMP, x: sb.feet[0][0], vx: s * R(60, 220), r0: R(6, 11), r1: R(22, 40), life: R(0.45, 0.8) }); }

  // sound cues
  const cues = [];
  const stepFn = t => travel(t, A_T0, A_T1, A_X1 - A_X0, 0.35, 0.55) / (2 * A_L);
  const prev = [0, 0.5].map(o => Math.floor(stepFn(A_T0) + o + 1e-9));
  for (let t = A_T0; t <= A_T1 + 0.01; t += 1 / 480) [0, 0.5].forEach((o, i) => { const n = Math.floor(stepFn(t) + o + 1e-9); if (n > prev[i]) { prev[i] = n; cues.push({ type: 'step', t: +t.toFixed(4) }); } });
  cues.push(
    { type: 'tts_ugly', t: T_UGLY }, { type: 'shock', t: T_SHOCK }, { type: 'growl', t: 5.0, dur: 1.3 },
    { type: 'stomp', t: T_STOMP }, { type: 'pop', t: T_POP }, { type: 'swish', t: 6.6 }, { type: 'whoosh', t: 6.98 },
    { type: 'spin', t: T_REL, dur: T_HIT - T_REL }, { type: 'splat', t: T_HIT }, { type: 'stagger', t: 7.66 }, { type: 'stagger', t: 7.9 },
    { type: 'boom', t: T_TEXT0 }, { type: 'peel', t: T_PEEL0 }, { type: 'tts_yum', t: T_YUM }, { type: 'rub', t: 11.6 },
    { type: 'slap', t: T_SLAP }, { type: 'sigh', t: 14.45 }, { type: 'swish', t: 15.3 }, { type: 'pat', t: 15.05 }, { type: 'pat', t: 15.28 }, { type: 'pat', t: 15.5 },
  );
  for (let k = 0; k < 10; k++) cues.push({ type: 'hiss', t: +(5.1 + k * 0.11).toFixed(3) });
  for (const bt of BITES) cues.push({ type: 'chomp', t: bt.t, big: bt.size > 0.5 });
  cues.push({ type: 'chomp', t: T_GONE - 0.12, big: true });
  for (const [a, b] of [[10.9, 11.4], [13.45, 13.95], [14.85, 15.35]]) for (let t = a; t < b; t += 1 / 3.4) cues.push({ type: 'munch', t: +t.toFixed(3) });
  for (const o of TOPPINGS) { let last = 0; for (let i = 1; i < o.S.length; i++) if (o.S[i][1] >= FLOOR - 2.5 && o.S[i - 1][1] < FLOOR - 2.5 && i - last > 20) { cues.push({ type: 'plop', t: +(o.t0 + i / 240).toFixed(3) }); last = i; } }
  window.EVENTS = cues.sort((x, y) => x.t - y.t);
  window.NFRAMES = FPS * DUR;
}

window.renderFrame = function (f) {
  const t = f / FPS;
  if (NSUB <= 1) drawScene(ctx, t);
  else for (let k = 0; k < NSUB; k++) {
    drawScene(tctx, t + ((k + 0.5) / NSUB - 0.5) * SHUTTER / FPS);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1 / (k + 1); ctx.drawImage(tmp, 0, 0);
  }
  ctx.globalAlpha = 1;
  drawOverlay(ctx, t);
  return true;
};
