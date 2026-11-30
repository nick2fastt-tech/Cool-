'use strict';
/*
 * Stickman Shooter — a 6 second 2D animation rendered frame by frame.
 * Everything is designed in a 1920x1080 world and drawn at scale Q (Q=2 -> 3840x2160).
 * Motion blur comes from averaging NSUB sub-frames per frame; muzzle flashes are drawn sharp on top.
 */

// ---------------------------------------------------------------- config
const params = new URLSearchParams(location.search);
const Q = parseFloat(params.get('q') || '2');
const NSUB = Math.max(1, parseInt(params.get('sub') || '8', 10));
const VERT = params.get('layout') === 'vertical';            // 9:16 YouTube Shorts layout
const DW = VERT ? 1080 : 1920, DH = VERT ? 1920 : 1080;
const W = Math.round(DW * Q), H = Math.round(DH * Q);
const FPS = 60, DUR = 21, NFRAMES = FPS * DUR, SHUTTER = 0.5;
const FLOOR = 880, G = 2300, GS = 0.82;
const TORSO = 150, HEAD_R = 33, UPPER = 86, FORE = 82, THIGH = 96, SHIN = 96;
const LIMB_W = 15, TORSO_W = 16, HAND_R = 8.6;
const INK = '#0a0a0a', INK_FAR = '#1f1f1f', OUT = '#0c0d0f';

const cv = document.getElementById('c');
cv.width = W; cv.height = H; cv.style.width = W + 'px'; cv.style.height = H + 'px';
const ctx = cv.getContext('2d');
const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H;
const tctx = tmp.getContext('2d');

// ---------------------------------------------------------------- utils
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rand = mulberry32(20261129);
const R = (a, b) => a + (b - a) * rand();
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const lerp = (a, b, k) => a + (b - a) * k;
const prog = (t, a, b) => clamp((t - a) / (b - a));
const E = {
  lin: x => x,
  inOut: x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2,
  out: x => 1 - Math.pow(1 - x, 3),
  in: x => x * x * x,
  in2: x => x * x,
  sine: x => -(Math.cos(Math.PI * x) - 1) / 2,
  outQ: x => 1 - Math.pow(1 - x, 5),
  outBack: x => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); },
  inBack: x => { const c1 = 1.70158, c3 = c1 + 1; return c3 * x * x * x - c1 * x * x; },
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
function rot(x, y, a) { const c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; }
const lerpPt = (p, q, k) => [lerp(p[0], q[0], k), lerp(p[1], q[1], k)];
const mixPose = (p, q, k) => ({ x: lerp(p.x, q.x, k), y: lerp(p.y, q.y, k), a: lerp(p.a, q.a, k) });
const pulse = (u, d) => (u >= 0 && u < d) ? Math.sin(Math.PI * u / d) : 0;
function liftArc(t, a, b, h) { const p = (t - a) / (b - a); return (p > 0 && p < 1) ? Math.sin(Math.PI * p) * h : 0; }
function norm(x, y) { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; }

function poly(c, pts) { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.closePath(); }
function rrect(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, Math.max(0.01, r), 0, Math.PI * 2); }
function line(c, x0, y0, x1, y1) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
function softShadow(c, x, y, rx, ry, a) {
  if (a <= 0.002) return;
  c.save(); c.translate(x, y); c.scale(1, ry / rx);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(0.55, `rgba(0,0,0,${a * 0.55})`); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; circle(c, 0, 0, rx); c.fill(); c.restore();
}
function randPoly(r, n) {
  const pts = []; const a0 = R(0, 6.28);
  for (let i = 0; i < n; i++) { const a = a0 + i / n * Math.PI * 2 + R(-0.35, 0.35); const rr = r * R(0.55, 1.15); pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
  return pts;
}

// ---------------------------------------------------------------- scene layout
const CR = { x0: 1240, x1: 1400, y0: 760 };                 // crate
const BOT = [1268, 1320, 1372].map(x => ({ x, y: CR.y0 }));  // bottles stand on the crate
const BOT_HIT_Y = CR.y0 - 33;
const PAP = { px: 1640, py: 452, w: 190, h: 240, ry: 116 };  // paper target pivot (top centre) and ring centre offset
const HOLES = [[-15, -10], [12, -17], [-7, 14], [17, 9], [1, 0]];
const SHOT_F = [57, 75, 93, 195, 207, 219, 231, 243];
const SHOTS = SHOT_F.map((f, i) => ({ f, t: f / FPS, i, kind: i < 3 ? 'bottle' : 'paper', idx: i < 3 ? i : i - 3 }));
SHOTS.forEach(s => { s.ti = s.t + 0.012; });
const BLOW_T = 4.53;
const H_ANG = Math.PI / 2 + 0.15;   // holster angle (muzzle down, slightly back)
const BORE = 19;                     // bore height above the grip origin, in gun units
const MAG_C = [-7, 21];              // magazine centroid in gun units
const MAG_AX = norm(-5, 42);         // magazine axis (down the grip)
const MAG_VERT_A = Math.PI / 2 - Math.atan2(MAG_AX[1], MAG_AX[0]);
const PV_SPIN = [16, 2];             // trigger-guard pivot used for the gun spin

// ---------------------------------------------------------------- paper target sway
function paperSway(t) {
  let th = 0, sx = 1;
  for (const s of SHOTS) {
    if (s.kind !== 'paper' || t < s.ti) continue;
    const u = t - s.ti;
    th += 0.05 * Math.exp(-u / 0.45) * Math.sin(13 * u) * (s.idx % 2 ? -1 : 1);
    sx -= 0.06 * Math.exp(-u / 0.05);
  }
  return { th, sx };
}
function paperToWorld(lx, ly, t) { const { th, sx } = paperSway(t); const [x, y] = rot(lx * sx, ly, th); return [PAP.px + x, PAP.py + y]; }

// ---------------------------------------------------------------- body animation
function recoil(t) {
  let r = 0;
  for (const s of SHOTS) { const u = t - s.t; if (u >= 0 && u < 0.6) r += (1 - Math.exp(-u / 0.007)) * Math.exp(-u / 0.075) / 0.728; }
  return r;
}
const S_WALK0 = 18.35, S_WALK_V = 290, S_L = 60;
function stickWalk(t) {
  if (t <= S_WALK0) return null;
  const d = walkDist(t, S_WALK0, S_WALK_V, 0.4);
  return { d, phi: d / (2 * S_L), w: clamp((t - S_WALK0) / 0.3) };
}
function body(t) {
  const wk = stickWalk(t);
  const idleW = clamp(1 - prog(t, 0.25, 0.6) + prog(t, 5.55, 6.0)) * (wk ? 1 - wk.w : 1);
  const breath = Math.sin(t * 2 * Math.PI / 1.7) * 1.6 * idleW;
  const hip = [
    track(t, [[0.36, 420], [0.66, 416], [5.55, 416], [5.85, 419]]),
    track(t, [[0.18, 686], [0.36, 690], [0.66, 699], [4.12, 699], [4.45, 694], [5.55, 694], [5.85, 686]]) + breath,
  ];
  let ff = [track(t, [[0.40, 398], [0.60, 350], [5.56, 350], [5.80, 394]]), FLOOR - liftArc(t, 0.40, 0.60, 13) - liftArc(t, 5.56, 5.80, 10)];
  let nf = [track(t, [[0.46, 444], [0.66, 480], [5.62, 480], [5.86, 446]]), FLOOR - liftArc(t, 0.46, 0.66, 13) - liftArc(t, 5.62, 5.86, 10)];
  if (wk) {
    hip[0] += wk.d;
    hip[1] -= 5 * (0.5 - 0.5 * Math.cos(4 * Math.PI * wk.phi)) * wk.w;
    const [fa, fb] = walkFeet(wk.d, S_L, 419, 1, 14), k = clamp((t - S_WALK0) / 0.12);
    nf = lerpPt(nf, fa, k); ff = lerpPt(ff, fb, k);
  }
  const r = recoil(t);
  const lean = track(t, [[0.30, 0], [0.72, 0.11, 'out'], [1.62, 0.11], [1.85, 0.15], [2.60, 0.15], [2.90, 0.11], [4.12, 0.11], [4.45, 0.03], [4.74, 0.03], [4.92, 0.08], [5.40, 0.08], [5.85, 0.0], [8.70, 0], [8.78, -0.045], [9.15, 0], [12.45, 0], [12.8, 0.05], [13.95, 0.05], [14.3, 0.02], [14.45, 0.09], [14.95, 0.09], [15.35, 0.02], [16.45, 0.02], [16.8, 0.05], [18.2, 0.04], [18.6, 0.06]]) - 0.035 * r;
  const ho = track(t, [[0.36, [0, 0]], [0.74, [5, 3]], [1.62, [5, 3]], [1.85, [6, 8]], [2.60, [6, 8]], [2.90, [5, 3]], [4.12, [5, 3]], [4.42, [1, -1]], [4.49, [1, -1]], [4.56, [9, 2], 'out'], [4.70, [1, -1]], [4.86, [4, 5]], [5.40, [4, 6]], [5.62, [2, 6]], [5.84, [0, -1]], [5.92, [1.5, 2.5]], [6.0, [0, 0]], [7.2, [3, 0]], [8.70, [3, 0]], [8.78, [-3, -2]], [9.2, [2, 1]], [11.9, [3, 2]], [12.6, [6, 8]], [13.95, [6, 8]], [14.3, [3, 3]], [14.45, [7, 9]], [14.95, [7, 9]], [15.4, [3, 1]], [16.5, [4, 0]], [18.3, [3, 0]], [18.6, [2, 0]]]);
  const headOff = [ho[0] - 4 * r, ho[1] - 2.5 * r + breath * 0.3];
  const tor = [Math.sin(lean), -Math.cos(lean)];
  const neck = [hip[0] + tor[0] * TORSO, hip[1] + tor[1] * TORSO];
  const sh = [neck[0] - tor[0] * 15, neck[1] - tor[1] * 15];
  const head = [neck[0] + tor[0] * (HEAD_R + 6) + headOff[0], neck[1] + tor[1] * (HEAD_R + 6) + headOff[1]];
  return { hip, ff, nf, lean, neck, sh, head, r, tor };
}

// ---------------------------------------------------------------- gun animation
function gpt(gp, lx, ly) { const [x, y] = rot(lx * GS, ly * GS, gp.a); return [gp.x + x, gp.y + y]; }
function holsterPose(b) { return { x: b.hip[0] - 3, y: b.hip[1] + 5, a: H_ANG }; }
function liftPose(p, d) { return { x: p.x - Math.cos(p.a) * d, y: p.y - Math.sin(p.a) * d, a: p.a }; }
function aimAt(S, T) {
  const [ux, uy] = norm(T[0] - S[0], T[1] - S[1]);
  const gx = S[0] + ux * 148, gy = S[1] + uy * 148;
  const L = Math.hypot(T[0] - gx, T[1] - gy);
  return { x: gx, y: gy, a: Math.atan2(T[1] - gy, T[0] - gx) + Math.asin(BORE * GS / L), ux, uy };
}
const B_PTS = BOT.map(b => [b.x, BOT_HIT_Y]);
const H_PTS = HOLES.map((h, k) => paperToWorld(h[0], PAP.ry + h[1], SHOTS[3 + k].ti));
function aimPoint(t) {
  return track(t, [
    [0.0, B_PTS[0]], [1.05, B_PTS[0]], [1.19, B_PTS[1]], [1.35, B_PTS[1]], [1.49, B_PTS[2]],
    [2.0, B_PTS[2]], [2.3, H_PTS[0]],
    [3.31, H_PTS[0]], [3.40, H_PTS[1]], [3.51, H_PTS[1]], [3.60, H_PTS[2]], [3.71, H_PTS[2]],
    [3.80, H_PTS[3]], [3.91, H_PTS[3]], [4.00, H_PTS[4]],
  ]);
}
function wkJolt(t) {
  const ins = pulse(t - 2.355, 0.07), rack = Math.sin(Math.PI * prog(t, 2.48, 2.62)), slam = pulse(t - 2.583, 0.08);
  return [-2 * ins + 5 * rack, -3.5 * ins + 1.5 * slam, 0.045 * slam - 0.02 * ins];
}
function slideOff(t) {
  if (t >= SHOTS[2].t + 0.010 && t < 2.57) return -18 - 5 * E.inOut(prog(t, 2.48, 2.57));
  if (t >= 2.57 && t < 2.60) return lerp(-23, 0, E.in2(prog(t, 2.57, 2.585)));
  let s = 0;
  for (const sh of SHOTS) { const u = t - sh.t; if (u >= 0 && u < 0.04) s = u < 0.010 ? -18 * u / 0.010 : -18 * (1 - (u - 0.010) / 0.030); }
  return s;
}
function fingerW(t) { return track(t, [[0.70, 0], [0.84, 1], [1.57, 1], [1.66, 0], [3.02, 0], [3.16, 1], [4.07, 1], [4.16, 0]]); }

function gunPose(t, b) {
  const Hp = holsterPose(b), Hl = liftPose(Hp, 46);
  const A0 = aimAt(b.sh, aimPoint(t)), r = b.r;
  const A = { x: A0.x - A0.ux * 15 * r, y: A0.y - A0.uy * 15 * r - 5 * r, a: A0.a - 0.24 * r };
  const j = wkJolt(t);
  const Wk = { x: b.sh[0] + 86 + j[0], y: b.sh[1] + 44 + j[1], a: -0.45 + j[2] };
  const F = { x: b.neck[0] + 96, y: b.neck[1] + 16, a: -Math.PI / 2 - 0.18 };
  let gp, pv = [0, 0];
  if (t < 0.36) gp = Hp;
  else if (t < 0.47) gp = mixPose(Hp, Hl, E.in2(prog(t, 0.36, 0.47)));
  else if (t < 0.74) gp = mixPose(Hl, A, E.out(prog(t, 0.47, 0.74)));
  else if (t < 1.62) gp = A;
  else if (t < 1.80) gp = mixPose(A, Wk, E.inOut(prog(t, 1.62, 1.80)));
  else if (t < 2.62) gp = Wk;
  else if (t < 2.95) gp = mixPose(Wk, A, E.inOut(prog(t, 2.62, 2.95)));
  else if (t < 4.12) gp = A;
  else if (t < 4.42) gp = mixPose(A, F, E.inOut(prog(t, 4.12, 4.42)));
  else if (t < 4.74) gp = F;
  else {
    const P = [b.sh[0] + 90, b.sh[1] + 72];
    const spinA = track(t, [[4.88, F.a], [5.36, H_ANG + 4 * Math.PI, 'sine']]);
    const o = rot(PV_SPIN[0] * GS, PV_SPIN[1] * GS, spinA);
    const Sp = { x: P[0] - o[0], y: P[1] - o[1], a: spinA };
    if (t < 4.88) { const k = E.inOut(prog(t, 4.74, 4.88)); gp = mixPose(F, Sp, k); pv = [PV_SPIN[0] * k, PV_SPIN[1] * k]; }
    else if (t < 5.36) { gp = Sp; pv = PV_SPIN.slice(); }
    else {
      const H4 = { x: Hp.x, y: Hp.y, a: Hp.a + 4 * Math.PI }, Hl4 = liftPose(H4, 46);
      if (t < 5.48) { const k = E.inOut(prog(t, 5.36, 5.48)); gp = mixPose(Sp, Hl4, k); pv = [PV_SPIN[0] * (1 - k), PV_SPIN[1] * (1 - k)]; }
      else if (t < 5.60) gp = mixPose(Hl4, H4, E.in2(prog(t, 5.48, 5.60)));
      else gp = H4;
    }
  }
  return { x: gp.x, y: gp.y, a: gp.a, pv };
}
function magInGun(gp, d) { const [x, y] = gpt(gp, MAG_C[0] + MAG_AX[0] * d, MAG_C[1] + MAG_AX[1] * d); return { x, y, a: gp.a }; }
function magPt(mp, lx, ly) { const [x, y] = rot(lx * GS, ly * GS, mp.a); return [mp.x + x, mp.y + y]; }
function pouchPose(b) { return { x: b.hip[0] + 25, y: b.hip[1] + 22, a: MAG_VERT_A }; }
function magBPose(t, b, gp) {
  const pp = pouchPose(b);
  if (t < 1.96) return pp;
  if (t >= 2.36) return null;
  const lifted = { x: pp.x + 6, y: pp.y - 44, a: MAG_VERT_A - 0.25 };
  const pre = magInGun(gp, 40), seat = magInGun(gp, 0);
  if (t < 2.05) return mixPose(pp, lifted, E.inOut(prog(t, 1.96, 2.05)));
  if (t < 2.27) return mixPose(lifted, pre, E.inOut(prog(t, 2.05, 2.27)));
  return mixPose(pre, seat, E.in2(prog(t, 2.27, 2.36)));
}
const GRAB_L = [0, -6], BASE_L = [-4.5, 26];
function leftHand(t, b, gp) {
  const relax = [b.sh[0] + 9 + Math.sin(t * 2.9) * 1.6, b.sh[1] + 153];
  const support = gpt(gp, 3, 7);
  const mb = magBPose(t, b, gp);
  let pt = relax, top = false;
  if (t < 0.55) pt = relax;
  else if (t < 0.77) { const k = E.inOut(prog(t, 0.55, 0.77)); pt = lerpPt(relax, support, k); pt[1] -= Math.sin(Math.PI * k) * 10; }
  else if (t < 1.62) pt = support;
  else if (t < 1.96) { const k = E.inOut(prog(t, 1.62, 1.92)); pt = lerpPt(support, magPt(pouchPose(b), GRAB_L[0], GRAB_L[1]), k); pt[1] += Math.sin(Math.PI * k) * 6; }
  else if (t < 2.36) { const loc = lerpPt(GRAB_L, BASE_L, E.inOut(prog(t, 2.06, 2.22))); pt = magPt(mb, loc[0], loc[1]); }
  else if (t < 2.48) {
    const k = E.inOut(prog(t, 2.36, 2.48));
    const seat = magPt(magInGun(gp, 0), BASE_L[0], BASE_L[1]);
    pt = lerpPt(seat, gpt(gp, -13 + slideOff(t), -32), k); pt[0] -= Math.sin(Math.PI * k) * 10; top = k > 0.55;
  }
  else if (t < 2.57) { pt = gpt(gp, -13 + slideOff(t), -32); top = true; }
  else if (t < 2.63) { pt = lerpPt(gpt(gp, -36, -32), gpt(gp, -48, -54), E.out(prog(t, 2.57, 2.63))); top = true; }
  else if (t < 2.82) { const k = E.inOut(prog(t, 2.63, 2.82)); pt = lerpPt(gpt(gp, -48, -54), support, k); top = k < 0.45; }
  else if (t < 4.12) pt = support;
  else if (t < 4.40) pt = lerpPt(support, relax, E.inOut(prog(t, 4.12, 4.40)));
  const wk = stickWalk(t);
  if (wk) pt = lerpPt(pt, [b.sh[0] + 8 + 28 * Math.cos(2 * Math.PI * wk.phi), b.sh[1] + 148], wk.w);
  return { pt, top, magB: mb };
}
function rightHand(t, b, gp) {
  const onGun = gpt(gp, gp.pv[0], gp.pv[1]);
  const relax = [b.sh[0] + 4 + Math.sin(t * 2.3) * 1.4, b.sh[1] + 150];
  if (t < 0.36) return lerpPt(relax, onGun, E.inOut(prog(t, 0.14, 0.34)));
  if (t < 5.62) return onGun;
  let pt = lerpPt(onGun, relax, E.inOut(prog(t, 5.62, 5.86)));
  const rub = E.inOut(prog(t, 12.45, 12.78)) * (1 - E.inOut(prog(t, 13.95, 14.3)));   // sheepish head rub
  if (rub > 0) {
    // the hand travels up in front of the face (quadratic curve), then rubs the back of the head
    const ph = t * 2 * Math.PI * 3.2, P1 = [b.head[0] - HEAD_R * 0.92 + 2.5 * Math.cos(ph), b.head[1] - HEAD_R * 0.2 + 7 * Math.sin(ph)];
    const C = [b.sh[0] + 92, b.sh[1] - 30], k = rub, u = 1 - k;
    pt = [u * u * pt[0] + 2 * u * k * C[0] + k * k * P1[0], u * u * pt[1] + 2 * u * k * C[1] + k * k * P1[1]];
  }
  const offer = E.inOut(prog(t, 16.5, 16.95)) * (1 - E.inOut(prog(t, 17.95, 18.3)));  // open hand towards the banana
  if (offer > 0) pt = lerpPt(pt, [b.sh[0] + 118, b.sh[1] + 36], offer);
  const wk = stickWalk(t);
  if (wk) pt = lerpPt(pt, [b.sh[0] + 6 - 28 * Math.cos(2 * Math.PI * wk.phi), b.sh[1] + 148], wk.w);
  return pt;
}
function pose(t) {
  const b = body(t), gp = gunPose(t, b), lh = leftHand(t, b, gp);
  return { t, b, gp, rh: rightHand(t, b, gp), lh: lh.pt, lhTop: lh.top, magB: lh.magB, rSide: t > 12.35 && t < 14.45 ? 1 : undefined };
}

// ---------------------------------------------------------------- IK
function ik2(A, T, l1, l2, pole, side) {
  const dx = T[0] - A[0], dy = T[1] - A[1], d = Math.hypot(dx, dy) || 1e-6;
  const dd = clamp(d, Math.abs(l1 - l2) + 0.5, l1 + l2 - 0.5);
  const ux = dx / d, uy = dy / d, end = [A[0] + ux * dd, A[1] + uy * dd];
  const ang = Math.acos(clamp((l1 * l1 + dd * dd - l2 * l2) / (2 * l1 * dd), -1, 1)), base = Math.atan2(uy, ux);
  const m1 = [A[0] + l1 * Math.cos(base + ang), A[1] + l1 * Math.sin(base + ang)];
  const m2 = [A[0] + l1 * Math.cos(base - ang), A[1] + l1 * Math.sin(base - ang)];
  const s1 = (m1[0] - A[0]) * pole[0] + (m1[1] - A[1]) * pole[1], s2 = (m2[0] - A[0]) * pole[0] + (m2[1] - A[1]) * pole[1];
  return { mid: side === undefined ? (s1 > s2 ? m1 : m2) : (side > 0 ? m1 : m2), end };
}

// ---------------------------------------------------------------- camera
const CAM_KEYS = [
  [0.00, [610, 650, 1.30]], [0.25, [610, 650, 1.30]], [0.88, [1000, 640, 1.0]],
  [1.62, [1000, 640, 1.0]], [1.98, [640, 640, 1.42]], [2.66, [665, 640, 1.42]], [3.12, [1000, 640, 1.0]],
  [4.12, [1000, 640, 1.0]], [4.55, [560, 610, 1.45]], [6.00, [548, 618, 1.58], 'sine'],
  [6.35, [548, 618, 1.58]], [7.70, [600, 640, 1.2]], [9.80, [610, 640, 1.22]], [11.85, [660, 630, 1.45], 'sine'],
  [12.40, [440, 560, 2.6]], [14.10, [440, 560, 2.6]], [16.25, [445, 575, 2.45], 'sine'], [16.85, [600, 640, 1.2]],
  [18.60, [600, 640, 1.2]], [21.00, [700, 640, 1.2], 'sine'],
];
// vertical: [x, y, zoom]; y is chosen so the floor sits above the Shorts caption area
const CAM_KEYS_V = [
  [0.00, [450, 625, 2.2]], [0.30, [450, 625, 2.2]], [0.85, [520, 601, 1.9]],
  [1.62, [520, 601, 1.9]], [1.95, [452, 606, 2.3]], [2.66, [458, 606, 2.3]], [3.10, [520, 601, 1.9]],
  [4.12, [520, 601, 1.9]], [4.55, [445, 649, 2.6]], [6.00, [440, 662, 2.75], 'sine'],
  [6.35, [440, 662, 2.75]], [7.70, [575, 640, 1.55]], [9.80, [585, 640, 1.58]], [11.85, [655, 632, 1.85], 'sine'],
  [12.40, [430, 575, 3.2]], [14.10, [430, 575, 3.2]], [16.25, [433, 590, 3.0], 'sine'], [16.85, [575, 640, 1.55]],
  [18.60, [575, 640, 1.55]], [21.00, [650, 640, 1.55], 'sine'],
];
const JOLTS = [[2.355, 1.4], [2.583, 2.2], [5.60, 1.2]];
function camera(t) {
  let [x, y, z] = track(t, VERT ? CAM_KEYS_V : CAM_KEYS);
  x += 5 * Math.sin(t * 0.8); y += 3 * Math.sin(t * 1.1 + 1);
  let amp = 0, zp = 0;
  for (const s of SHOTS) { const u = t - s.t; if (u >= 0 && u < 0.5) { const ramp = 1 - Math.exp(-u / 0.006); amp += 7 * Math.exp(-u / 0.07) * ramp; zp += 0.014 * Math.exp(-u / 0.06) * ramp; } }
  for (const [tt, a] of JOLTS) { const u = t - tt; if (u >= 0 && u < 0.4) amp += a * Math.exp(-u / 0.06) * (1 - Math.exp(-u / 0.006)); }
  { const u = t - (T_YW + 0.52); if (u >= 0 && u < 0.6) zp += 0.035 * Math.exp(-u / 0.12) * (1 - Math.exp(-u / 0.01)); }   // punch-in on "WHAT"
  if (VERT) amp *= 0.7;
  const sx = amp * (Math.sin(t * 97.3) + 0.6 * Math.sin(t * 151.7 + 2)) / 1.6;
  const sy = amp * (Math.sin(t * 89.1 + 1) + 0.6 * Math.sin(t * 137.9 + 4)) / 1.6;
  return { x: x + sx, y: y + sy, z: z * (1 + zp), rot: amp * 0.0012 * Math.sin(t * 73.7 + 3) };
}
function applyCam(c, cam) { c.setTransform(1, 0, 0, 1, 0, 0); c.translate(W / 2, H / 2); c.rotate(cam.rot); c.scale(Q * cam.z, Q * cam.z); c.translate(-cam.x, -cam.y); }

// ---------------------------------------------------------------- static decoration
const GROUND_MARKS = [], CRATE_GRAIN = [], BOTTLE_BASES = [];
for (let i = 0; i < 90; i++) GROUND_MARKS.push({ x: R(-700, 2700), y: R(FLOOR + 10, FLOOR + 260), w: R(4, 26) });
for (let p = 0; p < 3; p++) for (let i = 0; i < 4; i++) CRATE_GRAIN.push({ x: CR.x0 + R(18, 60), y: CR.y0 + p * 40 + R(7, 33), l: R(50, 90), d: R(-3, 3) });
for (let i = 0; i < 3; i++) { const pts = []; for (let k = 0; k <= 8; k++) pts.push([12 - k * 3, -R(9, 19)]); BOTTLE_BASES.push(pts); }

// ---------------------------------------------------------------- drawing: environment
function drawFloor(c) {
  const g = c.createLinearGradient(0, FLOOR, 0, FLOOR + 400);
  g.addColorStop(0, '#f3f3f3'); g.addColorStop(1, '#fcfcfc');
  c.fillStyle = g; c.fillRect(-2500, FLOOR, 7000, 900);
  c.strokeStyle = '#d2d2d2'; c.lineWidth = 2.5; line(c, -2500, FLOOR, 4500, FLOOR);
  c.strokeStyle = '#e6e6e6'; c.lineWidth = 1.6; c.lineCap = 'round';
  for (const m of GROUND_MARKS) line(c, m.x, m.y, m.x + m.w, m.y);
}
function drawCrate(c) {
  const { x0, x1, y0 } = CR, w = x1 - x0, h = FLOOR - y0;
  softShadow(c, (x0 + x1) / 2, FLOOR + 1, w * 0.68, 11, 0.17);
  c.save(); c.lineCap = 'butt';
  c.fillStyle = '#cf9f63'; c.fillRect(x0, y0, w, h);
  for (let i = 0; i < 3; i++) {
    const py = y0 + i * h / 3, g = c.createLinearGradient(0, py, 0, py + h / 3);
    g.addColorStop(0, 'rgba(255,236,200,0.28)'); g.addColorStop(1, 'rgba(90,50,10,0.14)');
    c.fillStyle = g; c.fillRect(x0, py, w, h / 3);
  }
  c.strokeStyle = 'rgba(120,74,32,0.35)'; c.lineWidth = 1.1;
  for (const gr of CRATE_GRAIN) { c.beginPath(); c.moveTo(gr.x, gr.y); c.bezierCurveTo(gr.x + gr.l * 0.3, gr.y + gr.d, gr.x + gr.l * 0.6, gr.y - gr.d, gr.x + gr.l, gr.y); c.stroke(); }
  c.strokeStyle = '#7a4f25'; c.lineWidth = 2.6;
  for (let i = 1; i < 3; i++) line(c, x0, y0 + i * h / 3, x1, y0 + i * h / 3);
  c.save(); c.beginPath(); c.rect(x0 + 16, y0, w - 32, h); c.clip();
  const ang = Math.atan2(y0 - FLOOR, (x1 - 16) - (x0 + 16)), len = Math.hypot((x1 - 16) - (x0 + 16), FLOOR - y0);
  c.translate(x0 + 16, FLOOR); c.rotate(ang);
  c.fillStyle = '#c28f53'; c.fillRect(-12, -9, len + 24, 18);
  c.strokeStyle = 'rgba(110,68,30,0.4)'; c.lineWidth = 1; line(c, 0, -2, len, -3); line(c, 10, 4, len - 20, 3);
  c.strokeStyle = '#6e4520'; c.lineWidth = 2; c.strokeRect(-12, -9, len + 24, 18);
  c.restore();
  for (const px of [x0, x1 - 16]) {
    c.fillStyle = '#bd8c4f'; c.fillRect(px, y0, 16, h);
    c.strokeStyle = 'rgba(110,68,30,0.35)'; c.lineWidth = 1; line(c, px + 5, y0 + 4, px + 5, FLOOR - 4);
    c.strokeStyle = '#6e4520'; c.lineWidth = 2; c.strokeRect(px, y0, 16, h);
    c.fillStyle = '#4a4a4a'; for (const y of [y0 + 8, y0 + h / 2, FLOOR - 8]) { circle(c, px + 8, y, 1.9); c.fill(); }
  }
  c.strokeStyle = '#f0cd98'; c.lineWidth = 1.5; line(c, x0 + 2, y0 + 1.6, x1 - 2, y0 + 1.6);
  c.strokeStyle = '#5a3818'; c.lineWidth = 3; c.strokeRect(x0, y0, w, h);
  c.restore();
}
function bottlePath(c) {
  c.beginPath();
  c.moveTo(-12, -4); c.quadraticCurveTo(-12, 0, -8, 0); c.lineTo(8, 0); c.quadraticCurveTo(12, 0, 12, -4);
  c.lineTo(12, -44); c.bezierCurveTo(12, -52, 5, -52, 4.5, -58); c.lineTo(4.5, -69); c.lineTo(5.5, -69.5); c.lineTo(5.5, -74);
  c.lineTo(-5.5, -74); c.lineTo(-5.5, -69.5); c.lineTo(-4.5, -69); c.lineTo(-4.5, -58); c.bezierCurveTo(-5, -52, -12, -52, -12, -44);
  c.closePath();
}
function glassFill(c) {
  const g = c.createLinearGradient(-12, 0, 12, 0);
  g.addColorStop(0, '#15562d'); g.addColorStop(0.3, '#2f8f52'); g.addColorStop(0.42, '#8fe0aa'); g.addColorStop(0.55, '#3a9e5f'); g.addColorStop(1, '#114824');
  return g;
}
function drawBottle(c, x, y) {
  c.save(); c.translate(x, y);
  softShadow(c, 3, 0, 18, 3, 0.25);
  bottlePath(c); c.fillStyle = glassFill(c); c.globalAlpha = 0.95; c.fill(); c.globalAlpha = 1;
  c.lineWidth = 1.8; c.strokeStyle = '#0c3a1d'; c.stroke();
  c.fillStyle = '#f2e6c9'; c.fillRect(-12, -34, 24, 18); c.strokeStyle = '#b49f76'; c.lineWidth = 1; c.strokeRect(-12, -34, 24, 18);
  c.fillStyle = '#c0392b'; c.fillRect(-12, -28, 24, 5);
  c.fillStyle = '#7a6a4a'; c.fillRect(-7, -20.5, 14, 1.4); c.fillRect(-5, -32, 10, 1.4);
  c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 2.2; c.lineCap = 'round';
  line(c, -7, -6, -7, -13); line(c, -7, -37, -7, -44); line(c, -2.3, -60, -2.3, -68);
  c.restore();
}
function drawBottleBase(c, x, y, i) {
  c.save(); c.translate(x, y);
  softShadow(c, 3, 0, 16, 3, 0.2);
  c.beginPath(); c.moveTo(-12, -4); c.quadraticCurveTo(-12, 0, -8, 0); c.lineTo(8, 0); c.quadraticCurveTo(12, 0, 12, -4);
  for (const p of BOTTLE_BASES[i]) c.lineTo(p[0], p[1]);
  c.closePath(); c.fillStyle = glassFill(c); c.globalAlpha = 0.95; c.fill(); c.globalAlpha = 1;
  c.strokeStyle = '#0c3a1d'; c.lineWidth = 1.6; c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 2; c.lineCap = 'round'; line(c, -7, -4, -7, -8);
  c.restore();
}
function drawBottles(c, t) { BOT.forEach((b, i) => { if (t < SHOTS[i].ti) drawBottle(c, b.x, b.y); else drawBottleBase(c, b.x, b.y, i); }); }
function drawTargetStand(c) {
  softShadow(c, PAP.px, FLOOR + 1, 140, 9, 0.12);
  c.save(); c.lineCap = 'butt';
  for (const x of [1552, 1728]) {
    const g = c.createLinearGradient(x - 5, 0, x + 5, 0); g.addColorStop(0, '#b47e47'); g.addColorStop(0.5, '#c99560'); g.addColorStop(1, '#9a6a39');
    c.fillStyle = g; rrect(c, x - 5, 440, 10, FLOOR - 444, 2); c.fill(); c.strokeStyle = '#5a3a1c'; c.lineWidth = 1.8; c.stroke();
    c.fillStyle = '#a87443'; rrect(c, x - 24, FLOOR - 9, 48, 9, 2.5); c.fill(); c.stroke();
  }
  const g = c.createLinearGradient(0, 438, 0, 451); g.addColorStop(0, '#c99560'); g.addColorStop(1, '#9a6a39');
  c.fillStyle = g; rrect(c, 1538, 438, 204, 13, 3); c.fill(); c.strokeStyle = '#5a3a1c'; c.lineWidth = 1.8; c.stroke();
  c.strokeStyle = 'rgba(90,55,25,0.35)'; c.lineWidth = 1; line(c, 1548, 443, 1650, 444); line(c, 1660, 446, 1732, 445);
  c.restore();
}
function drawHole(c, x, y, seed) {
  const dark = Math.hypot(x, y - PAP.ry) < 50;
  if (!dark) { c.fillStyle = 'rgba(0,0,0,0.10)'; circle(c, x, y, 6.5); c.fill(); }
  c.fillStyle = dark ? '#3c3c3c' : '#2a2a2a'; circle(c, x, y, 4.5); c.fill();
  c.fillStyle = '#ffffff'; circle(c, x, y, 3.0); c.fill();
  c.strokeStyle = dark ? '#8a8a8a' : '#4a4a4a'; c.lineWidth = 0.9;
  for (let k = 0; k < 4; k++) { const a = seed * 1.7 + k * 1.57 + 0.4 * Math.sin(seed + k); line(c, x + Math.cos(a) * 4.2, y + Math.sin(a) * 4.2, x + Math.cos(a) * 7, y + Math.sin(a) * 7); }
}
function drawPaper(c, t) {
  const { th, sx } = paperSway(t);
  c.save(); c.translate(PAP.px, PAP.py); c.rotate(th); c.scale(sx, 1);
  const w = PAP.w, h = PAP.h, cy = PAP.ry;
  c.fillStyle = 'rgba(0,0,0,0.08)'; c.fillRect(-w / 2 + 5, 5, w, h);
  c.fillStyle = '#f6f2e9'; c.fillRect(-w / 2, 0, w, h);
  c.strokeStyle = '#c9c1ae'; c.lineWidth = 1.4; c.strokeRect(-w / 2, 0, w, h);
  c.fillStyle = '#1a1a1a'; c.font = 'bold 9px "DejaVu Sans", sans-serif'; c.textBaseline = 'middle';
  c.textAlign = 'left'; c.fillText('PRECISION TARGET', -w / 2 + 8, 13);
  c.textAlign = 'right'; c.fillText('25 M', w / 2 - 8, 13);
  c.strokeStyle = '#a49c8a'; c.lineWidth = 0.9; c.setLineDash([3, 3]);
  line(c, -w / 2 + 4, cy, -94, cy); line(c, 94, cy, w / 2 - 4, cy); line(c, 0, 24, 0, cy - 94); line(c, 0, cy + 94, 0, h - 22);
  c.setLineDash([]);
  for (const r of [92, 78, 64]) { circle(c, 0, cy, r); c.strokeStyle = '#1b1b1b'; c.lineWidth = 1.5; c.stroke(); }
  circle(c, 0, cy, 50); c.fillStyle = '#151515'; c.fill();
  for (const r of [38, 26, 13]) { circle(c, 0, cy, r); c.strokeStyle = '#efe9dc'; c.lineWidth = 1.3; c.stroke(); }
  c.strokeStyle = '#efe9dc'; c.lineWidth = 1.3; line(c, -4, cy - 4, 4, cy + 4); line(c, 4, cy - 4, -4, cy + 4);
  c.font = 'bold 11px "DejaVu Sans", sans-serif'; c.textAlign = 'center';
  for (const [r, s, col] of [[85, '5', '#1b1b1b'], [71, '6', '#1b1b1b'], [57, '7', '#1b1b1b'], [44, '8', '#efe9dc'], [32, '9', '#efe9dc']]) {
    c.fillStyle = col; c.fillText(s, -r, cy); c.fillText(s, r, cy); c.fillText(s, 0, cy - r); c.fillText(s, 0, cy + r);
  }
  c.fillStyle = '#6d6656'; c.font = '9px "DejaVu Sans", sans-serif'; c.fillText('SCORE ______', 0, h - 12);
  SHOTS.forEach(s => { if (s.kind === 'paper' && t >= s.ti) drawHole(c, HOLES[s.idx][0], cy + HOLES[s.idx][1], s.idx + 1); });
  c.restore();
  for (const dx of [-55, 55]) {
    const x = PAP.px + dx, y = PAP.py;
    c.fillStyle = '#2a2a2a'; poly(c, [[x - 9, y + 9], [x + 9, y + 9], [x + 6, y - 4], [x - 6, y - 4]]); c.fill();
    c.strokeStyle = '#a3a9af'; c.lineWidth = 1.8; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(x - 5, y - 4); c.lineTo(x - 7, y - 14); c.lineTo(x + 7, y - 14); c.lineTo(x + 5, y - 4); c.stroke();
  }
}

// ---------------------------------------------------------------- drawing: gun & gear
const GRIP = [[-17, -6], [8, -6], [1, 41], [-22, 41]];
const GRIP_IN = [[-14, -2], [5, -2], [-1, 37], [-19, 37]];
const SLIDE = [[-18, -28.5], [60, -28.5], [63.5, -27], [65, -24], [65, -14.5], [-21, -14.5], [-21, -25.5]];
function strokeDual(c, pathFn, w1, col1, w2, col2) { pathFn(c); c.lineWidth = w1; c.strokeStyle = col1; c.stroke(); pathFn(c); c.lineWidth = w2; c.strokeStyle = col2; c.stroke(); }
function guardPath(c) { c.beginPath(); c.moveTo(7.5, -5.5); c.lineTo(8.5, 5); c.quadraticCurveTo(9.5, 11, 16, 11); c.lineTo(29, 11); c.quadraticCurveTo(35, 11, 35, 4); c.lineTo(35, -5.5); }
function triggerPath(c) { c.beginPath(); c.moveTo(17, -5.5); c.quadraticCurveTo(21.5, 0, 19, 6); }
function drawMagShape(c, loaded) {
  c.save(); c.translate(-MAG_C[0], -MAG_C[1]);
  c.lineJoin = 'round';
  poly(c, [[-13, -2], [3, -2], [-3, 40], [-17, 40]]);
  const g = c.createLinearGradient(-17, 0, 3, 0); g.addColorStop(0, '#24282d'); g.addColorStop(0.5, '#3a4048'); g.addColorStop(1, '#22262b');
  c.fillStyle = g; c.fill(); c.strokeStyle = OUT; c.lineWidth = 1.4; c.stroke();
  c.fillStyle = '#0d0e10';
  for (const yy of [8, 17, 26]) { circle(c, -12.6 - 4 * (yy + 2) / 42 + 2.2, yy, 1.25); c.fill(); }
  if (loaded) {
    const bg = c.createLinearGradient(0, -7, 0, -1); bg.addColorStop(0, '#f6d77f'); bg.addColorStop(0.5, '#d9a63c'); bg.addColorStop(1, '#9c6b1c');
    c.fillStyle = bg; rrect(c, -12, -6.8, 12, 5, 1); c.fill(); c.strokeStyle = '#5e3f0f'; c.lineWidth = 0.8; c.stroke();
    c.fillStyle = '#b8643a'; c.beginPath(); c.moveTo(0, -6.4); c.quadraticCurveTo(6.5, -6, 7, -4.3); c.quadraticCurveTo(6.5, -2.6, 0, -2.2); c.closePath(); c.fill(); c.stroke();
  } else { c.fillStyle = '#7d858f'; rrect(c, -12, -3.6, 14, 2.6, 0.8); c.fill(); }
  rrect(c, -24, 40, 26, 4.6, 1.6); c.fillStyle = '#353a41'; c.fill(); c.strokeStyle = OUT; c.lineWidth = 1.3; c.stroke();
  c.restore();
}
function drawMagFree(c, mp, loaded) { c.save(); c.translate(mp.x, mp.y); c.rotate(mp.a); c.scale(GS, GS); drawMagShape(c, loaded); c.restore(); }
function drawGun(c, gp, t) {
  const s = slideOff(t), magIn = t < 1.71 || t >= 2.36;
  c.save(); c.translate(gp.x, gp.y); c.rotate(gp.a); c.scale(GS, GS);
  c.lineJoin = 'round'; c.lineCap = 'round';
  // barrel (visible when the slide moves back)
  c.fillStyle = '#5b636d'; c.strokeStyle = OUT; c.lineWidth = 1.5; rrect(c, 34, -23.5, 33, 9, 1.5); c.fill(); c.stroke();
  c.fillStyle = '#9aa2ab'; c.fillRect(36, -22.6, 26, 1.2);
  if (magIn) { c.save(); c.translate(MAG_C[0], MAG_C[1]); drawMagShape(c, false); c.restore(); }
  // hammer
  c.fillStyle = '#262a2f'; poly(c, [[-19, -22], [-25, -25.5], [-27.5, -23], [-22.5, -16], [-18, -16]]); c.fill(); c.lineWidth = 1.3; c.stroke();
  // grip
  poly(c, GRIP);
  const gg = c.createLinearGradient(-22, 0, 8, 0); gg.addColorStop(0, '#1a1d21'); gg.addColorStop(0.55, '#2c3036'); gg.addColorStop(1, '#1b1e22');
  c.fillStyle = gg; c.fill(); c.strokeStyle = OUT; c.lineWidth = 1.6; c.stroke();
  c.save(); poly(c, GRIP_IN); c.clip();
  c.lineWidth = 0.8; c.strokeStyle = 'rgba(0,0,0,0.45)';
  for (let i = -70; i < 50; i += 3.2) { line(c, i, -10, i + 52, 46); line(c, i, 46, i + 52, -10); }
  c.restore();
  poly(c, GRIP_IN); c.strokeStyle = 'rgba(255,255,255,0.10)'; c.lineWidth = 1; c.stroke();
  c.fillStyle = '#6a717a'; circle(c, -9, 5, 1.5); c.fill(); circle(c, -16, 31, 1.5); c.fill();
  if (!magIn) { c.fillStyle = '#060708'; poly(c, [[-20.5, 37.5], [-1, 37.5], [0.6, 41], [-22, 41]]); c.fill(); }
  // beavertail
  poly(c, [[-17, -14], [-26, -11], [-25, -7], [-17, -5.5]]); c.fillStyle = '#25292e'; c.fill(); c.strokeStyle = OUT; c.lineWidth = 1.3; c.stroke();
  // frame
  rrect(c, -17, -14.5, 79, 9.5, 2); c.fillStyle = '#30353b'; c.fill(); c.strokeStyle = OUT; c.lineWidth = 1.5; c.stroke();
  c.fillStyle = '#1a1d21'; for (let i = 0; i < 3; i++) c.fillRect(42 + i * 6, -7.6, 3.5, 2.6);
  strokeDual(c, guardPath, 6.4, OUT, 3.8, '#30353b');
  strokeDual(c, triggerPath, 4.6, OUT, 2.4, '#3d434a');
  rrect(c, 3, -17.5, 13, 3.4, 1.4); c.fillStyle = '#1d2024'; c.fill(); c.strokeStyle = OUT; c.lineWidth = 1; c.stroke();
  c.fillStyle = '#646c76'; circle(c, 40, -9.6, 1.7); c.fill();
  c.fillStyle = '#16181b'; circle(c, 7.5, -2.5, 1.8); c.fill();
  // slide
  c.save(); c.translate(s, 0);
  poly(c, SLIDE);
  const sg = c.createLinearGradient(0, -28.5, 0, -14.5); sg.addColorStop(0, '#4c545e'); sg.addColorStop(0.35, '#383e45'); sg.addColorStop(1, '#2a2f35');
  c.fillStyle = sg; c.fill(); c.strokeStyle = OUT; c.lineWidth = 1.6; c.stroke();
  for (let i = 0; i < 7; i++) {
    const x = -18 + i * 2.4;
    c.strokeStyle = '#141619'; c.lineWidth = 1.1; line(c, x, -26, x, -17);
    c.strokeStyle = 'rgba(255,255,255,0.10)'; c.lineWidth = 0.6; line(c, x + 0.9, -26, x + 0.9, -17);
  }
  c.strokeStyle = 'rgba(200,210,220,0.55)'; c.lineWidth = 1.1; line(c, -16, -27.4, 59.5, -27.4);
  c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 1; line(c, -20, -15.6, 64, -15.6);
  rrect(c, 9, -28.5, 18, 6.5, 1); c.fillStyle = '#0e1012'; c.fill();
  c.fillStyle = '#1a1c1f'; poly(c, [[56, -28.5], [57, -31.8], [60, -31.8], [61, -28.5]]); c.fill();
  rrect(c, -18, -32, 7, 3.6, 0.8); c.fill();
  c.fillStyle = '#f2f2f2'; circle(c, 58.5, -30.2, 0.7); c.fill(); circle(c, -16.6, -30.4, 0.6); c.fill(); circle(c, -12.4, -30.4, 0.6); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.2)'; c.lineWidth = 0.9; line(c, 30, -19.8, 48, -19.8); circle(c, 52.5, -19.8, 1.5); c.stroke();
  c.strokeStyle = 'rgba(0,0,0,0.4)'; c.lineWidth = 1; line(c, 64.6, -26, 64.6, -15.5);
  c.restore();
  c.restore();
}
function drawHolster(c, b) {
  const hp = holsterPose(b);
  c.save(); c.translate(hp.x, hp.y); c.rotate(hp.a); c.scale(GS, GS); c.lineJoin = 'round';
  const path = () => { c.beginPath(); c.moveTo(3, -31); c.lineTo(68, -31); c.quadraticCurveTo(76, -31, 76, -23); c.lineTo(76, -11); c.quadraticCurveTo(76, -4, 69, -3); c.lineTo(38, -1); c.quadraticCurveTo(36, 14, 28, 15); c.lineTo(12, 15); c.quadraticCurveTo(4, 15, 3, 6); c.closePath(); };
  path(); const g = c.createLinearGradient(0, -31, 0, 15); g.addColorStop(0, '#5a4532'); g.addColorStop(0.5, '#47372a'); g.addColorStop(1, '#33281e');
  c.fillStyle = g; c.fill(); c.strokeStyle = '#1b130c'; c.lineWidth = 1.8; c.stroke();
  c.setLineDash([2.4, 2.2]); c.strokeStyle = 'rgba(196,164,120,0.75)'; c.lineWidth = 0.9;
  c.beginPath(); c.moveTo(7, -27.5); c.lineTo(67, -27.5); c.quadraticCurveTo(72.5, -27.5, 72.5, -22); c.lineTo(72.5, -12); c.quadraticCurveTo(72.5, -7, 67, -6.5); c.lineTo(35, -4); c.stroke();
  c.setLineDash([]);
  rrect(c, -6, -35, 13, 33, 2.5); c.fillStyle = '#3a2c20'; c.fill(); c.strokeStyle = '#1b130c'; c.lineWidth = 1.4; c.stroke();
  c.strokeStyle = '#21180f'; c.lineWidth = 1.6; line(c, 3.5, -30, 3.5, 13);
  c.restore();
}
function drawPouch(c, b, magB, t) {
  const pp = pouchPose(b);
  if (t < 1.96 && magB) drawMagFree(c, magB, true);
  c.save(); c.translate(pp.x, pp.y); c.rotate(0.04); c.lineJoin = 'round';
  rrect(c, -11, -7, 22, 31, 3);
  const g = c.createLinearGradient(-11, 0, 11, 0); g.addColorStop(0, '#33281e'); g.addColorStop(0.5, '#4a3a2b'); g.addColorStop(1, '#2e241b');
  c.fillStyle = g; c.fill(); c.strokeStyle = '#1b130c'; c.lineWidth = 1.6; c.stroke();
  c.setLineDash([2.2, 2]); c.strokeStyle = 'rgba(196,164,120,0.7)'; c.lineWidth = 0.9; rrect(c, -8, -4, 16, 25, 2); c.stroke(); c.setLineDash([]);
  c.strokeStyle = '#1b130c'; c.lineWidth = 2; line(c, -10, -5.5, 10, -5.5);
  c.restore();
}
function drawBelt(c, b) {
  const [hx, hy] = b.hip;
  c.save(); c.lineCap = 'butt'; c.strokeStyle = '#2a2119'; c.lineWidth = 7; line(c, hx - 19, hy + 7, hx + 30, hy + 7);
  c.strokeStyle = '#9ca3a9'; c.lineWidth = 1.6; c.strokeRect(hx + 21, hy + 3.2, 7.5, 7.6);
  c.restore();
}

// ---------------------------------------------------------------- drawing: stickman
function stroke3(c, a, m, e, w, col) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(m[0], m[1]); c.lineTo(e[0], e[1]); c.stroke(); }
function drawArm(c, sh, ik, col) { stroke3(c, sh, ik.mid, ik.end, LIMB_W, col); c.fillStyle = col; circle(c, ik.end[0], ik.end[1], HAND_R); c.fill(); }
function drawFinger(c, P) {
  const t = P.t;
  if (t < 0.44 || t > 5.46 || Math.hypot(P.gp.pv[0], P.gp.pv[1]) > 0.5) return;
  const fw = fingerW(t), tip = lerpPt([25, -9.5], [19.5, 0.5], fw), mid = lerpPt([13, -8.6], [13, -3.5], fw);
  c.save(); c.translate(P.gp.x, P.gp.y); c.rotate(P.gp.a); c.scale(GS, GS);
  c.strokeStyle = INK; c.lineWidth = 5.6; c.lineCap = 'round';
  c.beginPath(); c.moveTo(2, -5); c.quadraticCurveTo(mid[0], mid[1], tip[0], tip[1]); c.stroke();
  c.restore();
}
function drawStickShadow(c, P) {
  const { ff, nf, hip } = P.b;
  const cx = (ff[0] + nf[0]) / 2 * 0.6 + hip[0] * 0.4;
  softShadow(c, cx, FLOOR + 1, Math.abs(nf[0] - ff[0]) / 2 + 42, 9, 0.16);
  softShadow(c, ff[0], FLOOR + 1, 16, 4, 0.25 * (1 - (FLOOR - ff[1]) / 20));
  softShadow(c, nf[0], FLOOR + 1, 16, 4, 0.25 * (1 - (FLOOR - nf[1]) / 20));
}
function drawStick(c, P) {
  const { b, gp, rh, lh, lhTop, magB, t } = P;
  const farLeg = ik2(b.hip, [b.ff[0], b.ff[1] - LIMB_W / 2], THIGH, SHIN, [1, 0.1]);
  const nearLeg = ik2(b.hip, [b.nf[0], b.nf[1] - LIMB_W / 2], THIGH, SHIN, [1, 0.1]);
  const farArm = ik2(b.sh, lh, UPPER, FORE, [-0.35, 1]);
  const nearArm = ik2(b.sh, rh, UPPER, FORE, [-0.35, 1], P.rSide);
  c.lineCap = 'round'; c.lineJoin = 'round';
  stroke3(c, b.hip, farLeg.mid, farLeg.end, LIMB_W, INK_FAR);
  drawPouch(c, b, magB, t);
  if (!lhTop) drawArm(c, b.sh, farArm, INK_FAR);
  c.strokeStyle = INK; c.lineWidth = TORSO_W; line(c, b.hip[0], b.hip[1], b.neck[0], b.neck[1]);
  c.fillStyle = INK; circle(c, b.head[0], b.head[1], HEAD_R); c.fill();
  stroke3(c, b.hip, nearLeg.mid, nearLeg.end, LIMB_W, INK);
  drawBelt(c, b);
  if (magB && t >= 1.96) drawMagFree(c, magB, true);
  drawGun(c, gp, t);
  drawHolster(c, b);
  c.lineCap = 'round'; c.lineJoin = 'round';
  if (lhTop) drawArm(c, b.sh, farArm, INK_FAR);
  const rubEdge = prog(t, 12.5, 12.65) * (1 - prog(t, 14.1, 14.3));   // white edge so the arm reads over the black head
  if (rubEdge > 0) {
    c.save(); c.globalAlpha = rubEdge; stroke3(c, lerpPt(b.sh, nearArm.mid, 0.35), nearArm.mid, nearArm.end, LIMB_W + 6, '#ffffff');
    c.fillStyle = '#ffffff'; circle(c, nearArm.end[0], nearArm.end[1], HAND_R + 3); c.fill(); c.restore();
  }
  drawArm(c, b.sh, nearArm, INK);
  drawFinger(c, P);
}

// ---------------------------------------------------------------- physics (precomputed)
const SIM_HZ = 1200, SAMP_HZ = 480, SUBSTEPS = SIM_HZ / SAMP_HZ;
const BODIES = [], PHYS_EVENTS = [];
function simulate(o) {
  const dt = 1 / SIM_HZ, n = Math.ceil((DUR + 0.05 - o.t0) * SAMP_HZ) + 2, S = new Float32Array(n * 3);
  let { x, y, vx, vy, a, w } = o, t = o.t0, resting = false, ground = false;
  const ext = ang => Math.abs(o.hx * Math.sin(ang)) + Math.abs(o.hy * Math.cos(ang));
  S[0] = x; S[1] = y; S[2] = a;
  for (let i = 1; i < n; i++) {
    for (let s = 0; s < SUBSTEPS; s++) {
      t += dt;
      if (resting) continue;
      const px = x, py = y;
      if (o.flutter) {
        vx += (-4 * vx + Math.sin(t * o.fw + o.fp) * o.fa) * dt;
        vy += (G - 15 * vy) * dt;
        w = Math.cos(t * o.fw + o.fp) * o.fwr;
      } else vy += G * dt;
      x += vx * dt; y += vy * dt; a += w * dt;
      const e = ext(a);
      let fy = FLOOR;
      if (o.crate) {
        if (x > CR.x0 - e * 0.5 && x < CR.x1 + e * 0.5 && py + e <= CR.y0 + 1.5) fy = CR.y0;
        else if (y + e > CR.y0 + 1.5) {
          if (px <= CR.x0 - e * 0.3 && x > CR.x0 - e * 0.3) { x = CR.x0 - e * 0.3; vx = -Math.abs(vx) * 0.3; }
          if (px >= CR.x1 + e * 0.3 && x < CR.x1 + e * 0.3) { x = CR.x1 + e * 0.3; vx = Math.abs(vx) * 0.3; }
        }
      }
      if (y + e >= fy) {
        y = fy - e;
        if (vy > 0) {
          if (o.kind && vy > o.evMin) PHYS_EVENTS.push({ type: o.kind, t: +t.toFixed(4), v: +vy.toFixed(1), x: +x.toFixed(1) });
          if (o.flutter) { vy = 0; vx = 0; w = 0; resting = true; }
          else {
            vy = -vy * o.e; vx *= (1 - o.mu);
            w = w * 0.45 + (o.rng() - 0.5) * o.spin * (Math.abs(vy) / 300 + 0.2);
            if (Math.abs(vy) < 50) vy = 0;
          }
        }
        ground = vy === 0;
      } else ground = false;
      if (ground && !resting) {
        vx *= Math.exp(-7 * dt); w *= Math.exp(-9 * dt);
        if (o.flat) {
          const tg = o.hx >= o.hy ? Math.round(a / Math.PI) * Math.PI : Math.round((a - Math.PI / 2) / Math.PI) * Math.PI + Math.PI / 2;
          a += (tg - a) * (1 - Math.exp(-11 * dt));
        }
        y = fy - ext(a);
        const settled = !o.flat || Math.abs(Math.sin(2 * a)) < 0.01;
        if (Math.abs(vx) < 2 && Math.abs(w) < 0.3 && settled) resting = true;
      }
    }
    S[i * 3] = x; S[i * 3 + 1] = y; S[i * 3 + 2] = a;
  }
  o.S = S; o.n = n;
}
function addBody(o) {
  o = Object.assign({ e: 0.4, mu: 0.3, spin: 20, flat: false, crate: false, evMin: 80, kind: null, w: 0 }, o);
  o.rng = mulberry32(Math.floor(rand() * 1e9));
  simulate(o); BODIES.push(o); return o;
}
function bstate(o, t) {
  if (t < o.t0) return null;
  let f = (t - o.t0) * SAMP_HZ, i = Math.floor(f);
  if (i >= o.n - 1) { i = o.n - 2; f = i + 1; }
  const k = f - i, S = o.S;
  return [lerp(S[i * 3], S[i * 3 + 3], k), lerp(S[i * 3 + 1], S[i * 3 + 4], k), lerp(S[i * 3 + 2], S[i * 3 + 5], k)];
}

// ---------------------------------------------------------------- smoke & sparks (analytic)
const SMOKE = [], SPARKS = [];
function addSmoke(o) { SMOKE.push(Object.assign({ k: 5, rise: 30, r0: 5, r1: 36, life: 1.2, a0: 0.25, sw: 4, swf: 3, swp: 0, col: '178,178,178', vx: 0, vy: 0, px: 0, py: 0, pushed: false }, o)); }
function smokeBase(p, t) {
  const u = t - p.t0, f = (1 - Math.exp(-p.k * u)) / p.k;
  return [p.x0 + p.vx * f + 16 * u + p.sw * Math.sin(p.swf * u + p.swp) * Math.min(1, u * 2), p.y0 + p.vy * f - p.rise * u];
}
function smokeState(p, t) {
  const u = t - p.t0;
  if (u < 0 || u > p.life) return null;
  let [x, y] = smokeBase(p, t), am = 1;
  if (p.pushed && t > BLOW_T) { const v = t - BLOW_T, g = (1 - Math.exp(-4 * v)) / 4; x += p.px * g; y += p.py * g; am = Math.exp(-5 * v); }
  const lp = u / p.life;
  return { x, y, r: p.r0 + (p.r1 - p.r0) * (1 - Math.exp(-3 * lp)), a: p.a0 * Math.pow(1 - lp, 1.6) * Math.min(1, u / 0.04) * am };
}

// ---------------------------------------------------------------- drawing: dynamic objects
function drawCasing(c, x, y, a) {
  c.save(); c.translate(x, y); c.rotate(a);
  const g = c.createLinearGradient(0, -2.6, 0, 2.6); g.addColorStop(0, '#f8dc86'); g.addColorStop(0.35, '#d9a63c'); g.addColorStop(1, '#9c6b1c');
  c.fillStyle = g; rrect(c, -5.5, -2.6, 11, 5.2, 1.1); c.fill(); c.strokeStyle = '#5e3f0f'; c.lineWidth = 0.9; c.stroke();
  c.fillStyle = '#b5853a'; c.fillRect(-5.5, -2.6, 1.7, 5.2);
  c.fillStyle = '#3d2a0a'; c.fillRect(4.6, -1.8, 0.9, 3.6);
  c.strokeStyle = 'rgba(255,255,255,0.65)'; c.lineWidth = 0.8; line(c, -3.2, -1.5, 4, -1.5);
  c.restore();
}
function drawShard(c, o, st) {
  c.save(); c.translate(st[0], st[1]); c.rotate(st[2]); c.lineJoin = 'round';
  if (o.type === 'neck') {
    c.translate(0, 66);
    c.beginPath(); c.moveTo(-6.5, -52); c.lineTo(-4.5, -58); c.lineTo(-4.5, -69); c.lineTo(-5.5, -69.5); c.lineTo(-5.5, -74); c.lineTo(5.5, -74); c.lineTo(5.5, -69.5); c.lineTo(4.5, -69); c.lineTo(4.5, -58); c.lineTo(7, -53); c.lineTo(3, -55); c.lineTo(0, -51); c.lineTo(-3, -54); c.closePath();
    c.fillStyle = glassFill(c); c.globalAlpha = 0.95; c.fill(); c.globalAlpha = 1; c.strokeStyle = '#0c3a1d'; c.lineWidth = 1.5; c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 1.8; c.lineCap = 'round'; line(c, -2.3, -60, -2.3, -68);
  } else {
    poly(c, o.poly); c.fillStyle = o.fill; c.fill(); c.strokeStyle = o.stroke; c.lineWidth = 1; c.stroke();
    if (o.type === 'shard') { c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 1; line(c, o.poly[0][0], o.poly[0][1], o.poly[1][0], o.poly[1][1]); }
  }
  c.restore();
}
function drawBodies(c, t) {
  for (const o of BODIES) {
    const st = bstate(o, t);
    if (!st) continue;
    if (o.type !== 'paper' && st[1] > FLOOR - 80 && (!o.crate || st[0] < CR.x0 || st[0] > CR.x1)) {
      const hgt = FLOOR - st[1];
      softShadow(c, st[0], FLOOR + 1, (o.type === 'mag' ? 22 : 8) * (1 - hgt / 160), 2.5, 0.22 * (1 - hgt / 80));
    }
    if (o.type === 'casing') drawCasing(c, st[0], st[1], st[2]);
    else if (o.type === 'mag') drawMagFree(c, { x: st[0], y: st[1], a: st[2] }, false);
    else if (o.type === 'paper') {
      c.save(); c.translate(st[0], st[1]); c.rotate(st[2]); poly(c, o.poly);
      c.fillStyle = o.fill; c.fill(); c.strokeStyle = 'rgba(80,72,60,0.6)'; c.lineWidth = 0.7; c.stroke(); c.restore();
    } else drawShard(c, o, st);
  }
}
function drawSparks(c, t) {
  c.lineCap = 'round';
  for (const p of SPARKS) {
    const u = t - p.t0;
    if (u < 0 || u > p.life) continue;
    const x = p.x0 + p.vx * u, y = p.y0 + p.vy * u + 0.5 * G * u * u, vy = p.vy + G * u;
    const a = 1 - u / p.life;
    c.strokeStyle = `rgba(${p.col},${a})`; c.lineWidth = p.w;
    line(c, x - p.vx * 0.012, y - vy * 0.012, x, y);
  }
}
function drawSmoke(c, t) {
  for (const p of SMOKE) {
    const s = smokeState(p, t);
    if (!s || s.a < 0.004) continue;
    const g = c.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r);
    g.addColorStop(0, `rgba(${p.col},${s.a})`); g.addColorStop(0.6, `rgba(${p.col},${s.a * 0.45})`); g.addColorStop(1, `rgba(${p.col},0)`);
    c.fillStyle = g; circle(c, s.x, s.y, s.r); c.fill();
  }
}
function drawSpinArcs(c, P) {
  const t = P.t;
  if (t < 4.90 || t > 5.36) return;
  const k = Math.sin(Math.PI * prog(t, 4.90, 5.36));
  const [px, py] = P.rh, a = P.gp.a;
  c.save(); c.lineCap = 'round';
  for (const [lx, ly, al] of [[67, -19, 0.32], [-11, 43, 0.2]]) {
    const dx = (lx - PV_SPIN[0]) * GS, dy = (ly - PV_SPIN[1]) * GS, rr = Math.hypot(dx, dy), ang = a + Math.atan2(dy, dx);
    for (let i = 0; i < 6; i++) {
      c.strokeStyle = `rgba(110,110,110,${al * k * (1 - i / 6)})`; c.lineWidth = 3.2 - i * 0.35;
      c.beginPath(); c.arc(px, py, rr, ang - 0.25 * (i + 1), ang - 0.25 * i); c.stroke();
    }
  }
  c.restore();
}
function drawBlow(c, P, t) {
  const p = prog(t, 4.49, 4.68);
  if (p <= 0 || p >= 1) return;
  const head = P.b.head, mz = gpt(P.gp, 67, -19);
  const from = [head[0] + HEAD_R * 0.92, head[1] + 7];
  const [ux, uy] = norm(mz[0] - from[0], mz[1] - from[1]), L = Math.hypot(mz[0] - from[0], mz[1] - from[1]) + 26, nx = -uy, ny = ux;
  c.save(); c.lineCap = 'round'; c.strokeStyle = `rgba(130,130,130,${Math.sin(Math.PI * p) * 0.9})`; c.lineWidth = 2.6;
  for (let i = -1; i <= 1; i++) {
    const o = i * 7, s0 = 0.08 + p * 0.6, s1 = s0 + 0.3;
    const ax = from[0] + ux * L * s0 + nx * o, ay = from[1] + uy * L * s0 + ny * o;
    const bx = from[0] + ux * L * s1 + nx * o * 1.35, by = from[1] + uy * L * s1 + ny * o * 1.35;
    c.beginPath(); c.moveTo(ax, ay); c.quadraticCurveTo((ax + bx) / 2 + nx * 3, (ay + by) / 2 + ny * 3, bx, by); c.stroke();
  }
  c.restore();
}

// ---------------------------------------------------------------- effects (drawn sharp, not motion blurred)
function drawFlash(c, s, gp, stage) {
  const rr = mulberry32(s.seed);
  const [mx, my] = gpt(gp, 67, -19), k = stage === 1 ? 1 : 0.55;
  c.save();
  const glow = c.createRadialGradient(mx, my, 0, mx, my, (stage === 1 ? 300 : 210));
  glow.addColorStop(0, `rgba(255,196,80,${stage === 1 ? 0.26 : 0.10})`); glow.addColorStop(0.35, `rgba(255,180,70,${stage === 1 ? 0.08 : 0.03})`); glow.addColorStop(1, 'rgba(255,170,60,0)');
  c.fillStyle = glow; c.fillRect(mx - 320, my - 320, 640, 640);
  c.translate(mx, my); c.rotate(gp.a);
  c.globalAlpha = stage === 1 ? 1 : 0.75;
  const L = (70 + rr() * 30) * k, N = 18, pts = [];
  for (let i = 0; i < N; i++) {
    const th = i / N * Math.PI * 2, spike = i % 2 === 0 ? 1 : 0.5 + rr() * 0.15, j = 0.8 + rr() * 0.4;
    pts.push([L * 0.45 + Math.cos(th) * L * 0.55 * spike * j, Math.sin(th) * 17 * k * spike * j]);
  }
  const fg = c.createRadialGradient(4, 0, 0, L * 0.4, 0, L * 0.85);
  fg.addColorStop(0, '#ffffff'); fg.addColorStop(0.22, '#fff6c4'); fg.addColorStop(0.5, '#ffc43d'); fg.addColorStop(0.8, 'rgba(255,120,20,0.85)'); fg.addColorStop(1, 'rgba(255,90,0,0.2)');
  poly(c, pts); c.fillStyle = fg; c.fill(); c.strokeStyle = 'rgba(255,128,0,0.95)'; c.lineWidth = 2; c.stroke();
  for (const sgn of [-1, 1]) {
    const a = sgn * (1.05 + rr() * 0.25), l = (20 + rr() * 10) * k;
    poly(c, [[2, -4 * sgn], [Math.cos(a) * l, Math.sin(a) * l], [6, 3 * sgn]]);
    c.fillStyle = '#ffd25a'; c.fill(); c.strokeStyle = 'rgba(255,128,0,0.9)'; c.lineWidth = 1.5; c.stroke();
  }
  c.fillStyle = '#ffffff'; circle(c, 6, 0, 9 * k); c.fill();
  c.strokeStyle = '#ffb22e'; c.lineCap = 'round'; c.lineWidth = 2;
  for (let i = 0; i < 6; i++) { const a = (rr() - 0.5) * 0.7, l0 = 20 + rr() * 30, l1 = l0 + (20 + rr() * 50) * k; line(c, Math.cos(a) * l0, Math.sin(a) * l0, Math.cos(a) * l1, Math.sin(a) * l1); }
  c.restore();
}
function drawFx(c, t) {
  c.lineCap = 'round';
  for (const s of SHOTS) {
    const u = t - s.t;
    if (u > -1e-4 && u < 0.025) {
      const stage = u < 0.008 ? 1 : 2;
      if (stage === 1) {
        const g = c.createLinearGradient(s.muzzle[0], s.muzzle[1], s.hit[0], s.hit[1]);
        g.addColorStop(0, 'rgba(255,214,90,0)'); g.addColorStop(0.55, 'rgba(255,200,70,0.55)'); g.addColorStop(1, 'rgba(255,170,40,0.95)');
        c.strokeStyle = g; c.lineWidth = 3; line(c, s.muzzle[0] + s.dir[0] * 40, s.muzzle[1] + s.dir[1] * 40, s.hit[0], s.hit[1]);
      }
      drawFlash(c, s, pose(t).gp, stage);
    }
    if (u >= 0 && u < 0.11) {
      const p = u / 0.11;
      c.strokeStyle = `rgba(160,160,160,${0.2 * (1 - p)})`; c.lineWidth = 3 * (1 - p) + 0.8;
      circle(c, s.muzzle[0], s.muzzle[1], 12 + 100 * E.out(p)); c.stroke();
    }
    const ui = t - s.ti;
    if (ui >= 0 && ui < 0.13) {
      const p = ui / 0.13;
      c.strokeStyle = `rgba(120,120,120,${0.28 * (1 - p)})`; c.lineWidth = 2.5 * (1 - p) + 0.6;
      circle(c, s.hit[0], s.hit[1], 6 + 44 * E.out(p)); c.stroke();
    }
  }
}

// ---------------------------------------------------------------- target cam inset (vertical layout)
const INSET = { x: 50, y: 96, w: 980, h: 520, r: 30 };
const INSET_KEYS = [[0, [1352, 745, 1.8]], [1.70, [1352, 745, 1.8]], [2.90, [1640, 575, 1.8]]];
function insetScale(t) {
  if (!VERT || t < 0.55) return 0;
  if (t < 0.85) return E.outBack(prog(t, 0.55, 0.85));
  if (t < 4.30) return 1;
  if (t < 4.55) return Math.max(0, 1 - E.inBack(prog(t, 4.30, 4.55)));
  return 0;
}
function insetCam(t) {
  const [x, y, z] = track(t, INSET_KEYS);
  let amp = 0;
  for (const s of SHOTS) { const u = t - s.ti; if (u >= 0 && u < 0.4) amp += 4 * Math.exp(-u / 0.06) * (1 - Math.exp(-u / 0.004)); }
  return { x: x + amp * Math.sin(t * 91.3), y: y + amp * Math.sin(t * 83.1 + 1.3), z };
}
function insetFrame(c, s) {   // design-unit transform including the pop-in scale
  const cx = INSET.x + INSET.w / 2, cy = INSET.y + INSET.h / 2;
  c.setTransform(Q, 0, 0, Q, 0, 0); c.translate(cx, cy); c.scale(s, s); c.translate(-cx, -cy);
}
function insetWorld(c, t) {
  const ic = insetCam(t), cx = INSET.x + INSET.w / 2, cy = INSET.y + INSET.h / 2;
  c.translate(cx, cy); c.scale(ic.z, ic.z); c.translate(-ic.x, -ic.y);
}
function insetPath(c) { rrect(c, INSET.x, INSET.y, INSET.w, INSET.h, INSET.r); }
function drawInset(c, t, P) {
  const s = insetScale(t);
  if (s <= 0.001) return;
  c.save(); insetFrame(c, s);
  c.save(); c.shadowColor = 'rgba(0,0,0,0.28)'; c.shadowBlur = 34 * Q * s; c.shadowOffsetY = 10 * Q * s;
  insetPath(c); c.fillStyle = '#ffffff'; c.fill(); c.restore();
  insetPath(c); c.clip(); insetWorld(c, t); drawWorld(c, t, P);
  c.restore();
}
function drawInsetChrome(c, t, s) {
  c.save(); insetFrame(c, s);
  insetPath(c); c.lineWidth = 6; c.strokeStyle = '#151515'; c.stroke();
  const px = INSET.x + 22, py = INSET.y + 22;
  c.font = 'bold 25px "DejaVu Sans", sans-serif'; c.textBaseline = 'middle';
  rrect(c, px, py, 252, 48, 24); c.fillStyle = 'rgba(14,14,14,0.86)'; c.fill();
  c.fillStyle = Math.floor(t * 2.4) % 2 === 0 ? '#ff3b30' : 'rgba(255,59,48,0.3)'; circle(c, px + 26, py + 24, 9.5); c.fill();
  c.fillStyle = '#ffffff'; c.textAlign = 'left'; c.fillText('TARGET CAM', px + 46, py + 25);
  let hits = 0, last = -9;
  for (const sh of SHOTS) if (t >= sh.ti) { hits++; last = sh.ti; }
  const pop = 1 + 0.22 * pulse(t - last, 0.2), bw = 196;
  c.translate(INSET.x + INSET.w - 22 - bw / 2, py + 24); c.scale(pop, pop);
  rrect(c, -bw / 2, -24, bw, 48, 24); c.fillStyle = hits === SHOTS.length ? 'rgba(24,150,64,0.94)' : 'rgba(14,14,14,0.86)'; c.fill();
  c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.fillText(`HITS ${hits}/${SHOTS.length}`, 0, 1);
  c.restore();
}
function drawEffects(c, t) {
  const s = insetScale(t);
  c.save();
  if (s > 0.001) {   // keep main-view flashes off the inset
    const cx = INSET.x + INSET.w / 2, cy = INSET.y + INSET.h / 2, p = new Path2D();
    p.rect(0, 0, DW, DH); p.roundRect(cx - INSET.w * s / 2, cy - INSET.h * s / 2, INSET.w * s, INSET.h * s, INSET.r * s);
    c.setTransform(Q, 0, 0, Q, 0, 0); c.clip(p, 'evenodd');
  }
  applyCam(c, camera(t)); drawFx(c, t);
  c.restore();
  if (s > 0.001) {
    c.save(); insetFrame(c, s); insetPath(c); c.clip(); insetWorld(c, t); drawFx(c, t); c.restore();
    drawInsetChrome(c, t, s);
  }
  drawBubbles(c, t);
}

// ---------------------------------------------------------------- scene
function drawWorld(c, t, P) {
  drawFloor(c);
  drawTargetStand(c); drawPaper(c, t);
  drawCrate(c); drawBottles(c, t);
  const B = bananaPose(t);
  drawStickShadow(c, P);
  drawBananaShadow(c, B);
  drawStick(c, P);
  drawBanana(c, B, t);
  drawSweat(c, t, P, B);
  drawBodies(c, t);
  drawSparks(c, t);
  drawSmoke(c, t);
  drawSpinArcs(c, P);
  drawBlow(c, P, t);
}
function drawScene(c, t) {
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1;
  c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, H);
  const P = pose(t);
  applyCam(c, camera(t));
  drawWorld(c, t, P);
  drawInset(c, t, P);
}

// ---------------------------------------------------------------- precompute physics, particles, sound cues
function init() {
  for (const s of SHOTS) {
    const P = pose(s.t);
    s.gp0 = P.gp; s.muzzle = gpt(P.gp, 67, -19);
    s.hit = s.kind === 'bottle' ? B_PTS[s.idx] : H_PTS[s.idx];
    s.dir = norm(s.hit[0] - s.muzzle[0], s.hit[1] - s.muzzle[1]);
    s.seed = Math.floor(rand() * 1e9);
  }
  // shell casings
  for (const s of SHOTS) {
    const te = s.t + 0.009, P0 = pose(te), P1 = pose(te - 0.004);
    const port = gpt(P0.gp, 18 + slideOff(te), -29), q0 = gpt(P0.gp, 18, -29), q1 = gpt(P1.gp, 18, -29);
    const dl = norm(...rot(-0.30, -1, P0.gp.a)), sp = R(480, 610);
    addBody({ type: 'casing', kind: 'clink', t0: te, x: port[0], y: port[1], vx: dl[0] * sp + (q0[0] - q1[0]) / 0.004 * 0.4 + R(-30, 30), vy: dl[1] * sp + (q0[1] - q1[1]) / 0.004 * 0.4, a: P0.gp.a + R(-0.3, 0.3), w: R(-50, -32), hx: 5.5, hy: 2.6, e: 0.5, mu: 0.25, spin: 40, flat: true, evMin: 70 });
  }
  // empty magazine drop
  {
    const te = 1.71, P0 = pose(te), P1 = pose(te - 0.01), m0 = magInGun(P0.gp, 3), m1 = magInGun(P1.gp, 3), ax = rot(MAG_AX[0], MAG_AX[1], P0.gp.a);
    addBody({ type: 'mag', kind: 'clunk', t0: te, x: m0.x, y: m0.y, vx: (m0.x - m1.x) / 0.01 * 0.5 + ax[0] * 230, vy: (m0.y - m1.y) / 0.01 * 0.5 + ax[1] * 230, a: P0.gp.a, w: R(-4, -2), hx: 8.2, hy: 19.7, e: 0.3, mu: 0.35, spin: 12, flat: true, evMin: 60 });
  }
  // bottles: shards, label scraps, the neck, sparkles, dust
  for (const s of SHOTS.filter(x => x.kind === 'bottle')) {
    const bx = BOT[s.idx].x, by = CR.y0, T = s.ti, d = s.dir;
    for (let k = 0; k < 15; k++) {
      const label = k >= 13, px = bx + R(-10, 10), py = label ? by - R(16, 34) : by - R(13, 56), rr = label ? R(5, 8) : R(3.5, 9);
      const [rx, ry] = norm(px - bx, py - (by - 33)), spd = R(150, 650);
      addBody({
        type: label ? 'label' : 'shard', kind: 'tink', t0: T, x: px, y: py,
        vx: d[0] * spd * R(0.5, 1.2) + rx * R(80, 380), vy: d[1] * spd * 0.5 + ry * R(80, 380) - R(150, 520),
        a: R(0, 6.28), w: R(-30, 30), hx: rr * 0.7, hy: rr * 0.7, e: 0.3, mu: 0.45, spin: 25, crate: true, evMin: 140,
        poly: randPoly(rr, label ? 4 : 3 + Math.floor(R(0, 2.99))),
        fill: label ? '#f1e3c4' : `rgba(${Math.floor(R(30, 70))},${Math.floor(R(130, 175))},${Math.floor(R(70, 100))},0.86)`, stroke: label ? '#b49f76' : '#11462a',
      });
    }
    addBody({ type: 'neck', kind: 'tink', t0: T, x: bx, y: by - 64, vx: d[0] * R(240, 340), vy: -R(430, 560), a: 0, w: R(16, 26), hx: 5.5, hy: 10, e: 0.35, mu: 0.4, spin: 20, crate: true, evMin: 100 });
    for (let k = 0; k < 22; k++) {
      const ang = Math.atan2(d[1], d[0]) + R(-1.4, 1.4) + (rand() < 0.25 ? Math.PI : 0), spd = R(300, 950);
      SPARKS.push({ t0: T, x0: bx + R(-6, 6), y0: by - 33 + R(-14, 14), vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - R(0, 250), life: R(0.18, 0.42), col: rand() < 0.5 ? '38,130,70' : '120,200,150', w: R(1.2, 2.2) });
    }
    for (let k = 0; k < 6; k++) {
      const ang = R(0, 6.28), sp = R(80, 260);
      addSmoke({ t0: T, x0: bx, y0: by - 33, vx: Math.cos(ang) * sp + 60, vy: Math.sin(ang) * sp, k: 7, rise: 20, r0: 6, r1: R(22, 34), life: R(0.4, 0.6), a0: 0.16, col: '120,150,128' });
    }
  }
  // paper scraps
  for (const s of SHOTS.filter(x => x.kind === 'paper')) {
    const [hx, hy] = HOLES[s.idx], inBlack = Math.hypot(hx, hy) < 50, hw = H_PTS[s.idx];
    for (let j = 0; j < 6; j++) {
      const ang = R(0, 6.28), sp = R(90, 260), sz = R(2.2, 4.5);
      addBody({ type: 'paper', t0: s.ti, x: hw[0], y: hw[1], vx: Math.cos(ang) * sp + 50, vy: Math.sin(ang) * sp - 70, a: R(0, 6.28), hx: sz * 0.5, hy: sz * 0.5, flutter: true, fw: R(7, 12), fp: R(0, 6.28), fa: R(500, 900), fwr: R(4, 9), poly: randPoly(sz, 4), fill: inBlack && rand() < 0.7 ? '#171717' : '#efe9dc' });
    }
    for (let k = 0; k < 4; k++) {
      const ang = R(0, 6.28), sp = R(60, 180);
      addSmoke({ t0: s.ti, x0: hw[0], y0: hw[1], vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, k: 8, rise: 10, r0: 3, r1: R(10, 16), life: R(0.35, 0.5), a0: 0.22, col: '190,182,165' });
    }
  }
  // gun smoke
  for (const s of SHOTS) {
    const gp = pose(s.t + 0.003).gp, mz = gpt(gp, 67, -19), d = [Math.cos(gp.a), Math.sin(gp.a)], n = [-d[1], d[0]];
    for (let k = 0; k < 10; k++) {
      const sp = R(150, 620), side = R(-90, 90), st = s.t + R(0, 0.03);
      addSmoke({ t0: st, x0: mz[0] + d[0] * R(0, 12), y0: mz[1] + d[1] * R(0, 12), vx: d[0] * sp + n[0] * side, vy: d[1] * sp + n[1] * side - R(0, 60), k: R(5, 8), rise: R(20, 45), r0: R(4, 8), r1: R(30, 58), life: R(0.8, 1.5), a0: R(0.12, 0.22), sw: R(2, 8), swf: R(2, 5), swp: R(0, 6.28) });
    }
    const port = gpt(gp, 18, -29);
    for (let k = 0; k < 3; k++) addSmoke({ t0: s.t + 0.01, x0: port[0], y0: port[1], vx: R(-60, 20), vy: R(-140, -60), k: 4, rise: 30, r0: 3, r1: R(12, 20), life: R(0.6, 1.0), a0: 0.18 });
  }
  // barrel wisps after the last shot, then pushed away by the blow
  for (let te = 4.06; te < BLOW_T; te += 1 / 160) {
    const mz = gpt(pose(te).gp, 67, -19);
    addSmoke({ t0: te, x0: mz[0], y0: mz[1], vx: R(-12, 12), vy: R(-40, -15), k: 2.5, rise: R(30, 55), r0: R(3, 4.5), r1: R(11, 18), life: R(0.9, 1.4), a0: R(0.07, 0.12), sw: R(3, 9), swf: R(2, 4), swp: R(0, 6.28), col: '172,172,172' });
  }
  const headB = pose(BLOW_T).b.head;
  for (const p of SMOKE) {
    if (p.t0 >= BLOW_T || BLOW_T - p.t0 > p.life) continue;
    const [x, y] = smokeBase(p, BLOW_T), [dx, dy] = norm(x - headB[0], y - headB[1]), dist = Math.hypot(x - headB[0], y - headB[1]);
    const mag = 560 * Math.exp(-dist / 150);
    p.pushed = true; p.px = dx * mag + 40; p.py = dy * mag - 70;
  }
  // sound cues
  const cues = [
    { type: 'rustle', t: 0.16, x: 420, v: 0.6 }, { type: 'draw', t: 0.37, x: 415 },
    { type: 'step', t: 0.60, x: 350 }, { type: 'step', t: 0.66, x: 480 },
    { type: 'rustle', t: 1.62, x: 450, v: 0.8 }, { type: 'magrelease', t: 1.705, x: 520 },
    { type: 'pouch', t: 1.95, x: 440 }, { type: 'rustle', t: 2.05, x: 450, v: 0.5 },
    { type: 'maginsert', t: 2.355, x: 520 }, { type: 'slidepull', t: 2.48, x: 520 }, { type: 'sliderelease', t: 2.583, x: 520 },
    { type: 'rustle', t: 2.64, x: 470, v: 0.6 }, { type: 'rustle', t: 4.13, x: 450, v: 0.7 },
    { type: 'blow', t: 4.49, x: 470 }, { type: 'rustle', t: 4.74, x: 470, v: 0.5 },
    { type: 'spin', t: 4.88, x: 500, dur: 0.48, total: H_ANG + 4 * Math.PI - (-Math.PI / 2 - 0.18) },
    { type: 'holster', t: 5.595, x: 415 }, { type: 'rustle', t: 5.62, x: 430, v: 0.5 },
    { type: 'step', t: 5.80, x: 390 }, { type: 'step', t: 5.86, x: 450 },
  ];
  for (const s of SHOTS) { cues.push({ type: 'shot', t: s.t, x: s.muzzle[0] }); cues.push({ type: s.kind === 'bottle' ? 'glass' : 'paper', t: s.ti, x: s.hit[0] }); }
  scene2Init(cues);
  window.EVENTS = cues.concat(PHYS_EVENTS).sort((a, b) => a.t - b.t);
}

// ---------------------------------------------------------------- frame entry point
window.renderFrame = function (f) {
  const t = f / FPS;
  if (NSUB <= 1) drawScene(ctx, t);
  else {
    for (let k = 0; k < NSUB; k++) {
      drawScene(tctx, t + ((k + 0.5) / NSUB - 0.5) * SHUTTER / FPS);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1 / (k + 1); ctx.drawImage(tmp, 0, 0);
    }
    ctx.globalAlpha = 1;
  }
  drawEffects(ctx, t);
  return true;
};
// boot happens in index.html once scene2.js and the fonts are loaded
