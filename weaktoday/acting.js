'use strict';
/* ---------------------------------------------------------------- the cast
   A  sits on the east end of the bench (hip over the origin) facing east, a dumbbell in his right hand (his right side
      faces the cameras): hammer curls, and the second rep sticks halfway. Gives up on it, looks up at B, holds the
      dumbbell out to the side (steady as you like) and lets go of it. Stands, grabs B, presses him overhead and throws
      him out of the picture. Brushes off his hands. "Yeah."
   B  strolls in from the right, stops in front of him facing west, hands on hips, and says the wrong thing.
   Units: the guys are ~415 tall, the bench pad is 107 high, G is gravity. */
const REST_R = [19, -160, 10, 1], REST_L = [-19, -160, 10, 1], POLE_R = [0.55, -0.25, -1], POLE_L = [-0.55, -0.25, -1];
const NOFD = [0, 0, 1, 0];
const HIPS_R = [30, -130, 4.5, 1], HIPS_L = [-30, -130, 4.5, 1], HIPPOLE_R = [1, 0.1, -0.25], HIPPOLE_L = [-1, 0.1, -0.25];
const TAU = 2 * Math.PI, PI = Math.PI, DEG = PI / 180;
const mixArr = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
const mixHand = (a, b, k, s) => swingHandTo(a, b, k, s);   // (round the shoulder)
const swingHand = (s, a, k = 1) => [(s === 'R' ? 1 : -1) * 20, -158 + 8 * Math.abs(a) * k, 34 * a * k, 1];
const hermite = (p0, m0, p1, m1, s) => { const s2 = s * s, s3 = s2 * s; return (2 * s3 - 3 * s2 + 1) * p0 + (s3 - 2 * s2 + s) * m0 + (3 * s2 - 2 * s3) * p1 + (s3 - s2) * m1; };
function baseKeys(extra) {
  return Object.assign({ hipH: 189, hipF: 0, hipR: 0, lean: 0.03, roll: 0, roll2: 0, twist: 0, curl: 0.03, ptw: 0, headP: 0.03, headR: 0, headY: 0,
    hR: REST_R, hL: REST_L, pR: POLE_R, pL: POLE_L, fiR: 0, fiL: 0, fdR: NOFD, fdL: NOFD, swing: 0 }, extra);
}
function addIdle(k, t, who, seed, amt = 1) {
  k.curl += 0.012 * amt * Math.sin(t * TAU * 0.27 + seed);
  k.hipH += 0.7 * amt * Math.sin(t * TAU * 0.27 + seed + 1.5);
  k.hipR += 2.2 * amt * noise1(t * 0.55, seed);
  k.roll += 0.008 * amt * noise1(t * 0.5, seed + 3);
  if (who) { const tb = talkBob(who, t), ta = talkAmp(who, t); k.headP += 0.07 * tb; k.lean += 0.02 * ta; k.hipH -= 1.2 * tb; }
}

// ---------------------------------------------------------------- getting about (B's walk in; standing about)
const LP = { R: [13, 2], L: [-13, -2] };
const WALK_STYLE = { bob: 3.5, crouch: 1.5, lean: 0.03, sway: 0.05, hipSide: 4, twist: 0.12 };
const walkOpts = o => Object.assign({ ta: 0.5, td: 0.7, first: 'R', phi0: 0.2,
  cad: v => 1.55 + v / 330, reach: v => 14 + 0.2 * v / (1.55 + v / 330), duty: v => 0.62, halfW: 8, standW: 13, lift: v => 15 + 20 * clamp(v / 300) }, o);
const vFor = (D, T, ta, td) => D / (T - (ta + td) / 2);   // top speed for a walk of length D that takes T seconds
function standSeg(t0, t1, start, pos, th, lp, opt = {}) {
  const lpAt = typeof lp === 'function' ? lp : () => lp;
  const plan = planFeet(Object.assign({ t0, t1, start, thr: 8, dur: 0.24, gap: 0.14, lift: 9,
    target: t => { const p = pos(t); return standFeet(p[0], p[1], th(t), lpAt(t)); } }, opt));
  return { kind: 'stand', t0, t1, pos, th, plan, end: plan.end };
}
function walkSeg(prev, o) {
  o.feet0 = { R: footXZ(prev.end.R), L: footXZ(prev.end.L) };
  const W = buildWalk(o);
  return { kind: 'walk', t0: o.t0, t1: W.t1 + 0.05, W, end: walkEndFeet(W) };
}
function segAt(segs, t) { let s = segs[0]; for (const g of segs) if (t >= g.t0) s = g; return s; }
function locoAt(segs, t) {
  const s = segAt(segs, t);
  if (s.kind === 'walk') { const W = s.W, p = walkPos(W, t); return { s, x: p[0], z: p[1], th: walkTh(W, t), fR: walkFoot(W, 'R', t).p, fL: walkFoot(W, 'L', t).p }; }
  const p = s.pos(t); return { s, x: p[0], z: p[1], th: s.th(t), fR: s.plan.at('R', t), fL: s.plan.at('L', t) };
}
function walkBody(P, W, t, st) {   // the body's bounce, lean and sway on a walk
  const v = walkV(W, t), vn = clamp(v / W.o.vmax), phi = walkPhi(W, t);
  const ofs = W.o.first === 'R' ? 1 : 0, sw = Math.sin(Math.PI * (phi - ofs - 0.5));
  P.hipH += -st.bob * vn * Math.cos(TAU * (phi - 0.3)) - st.crouch * vn;
  P.lean += st.lean * vn + clamp(walkAcc(W, t) / 6000, -0.25, 0.3) * 0.5;
  P.roll += st.sway * vn * sw;
  P.hipR += st.hipSide * vn * sw; P.ptw += st.twist * vn * sw; P.twist -= st.twist * 0.8 * vn * sw;
  return { vn, sR: walkArm(W, t, 'R') * Math.min(1, 0.2 + vn), sL: walkArm(W, t, 'L') * Math.min(1, 0.2 + vn) };
}
function stepWeight(P, k = 0.3) {   // standing about: while one foot is up, the weight goes over the other one
  const w = clamp(P.footR[1] / 6) - clamp(P.footL[1] / 6); if (Math.abs(w) < 0.01) return;
  const sup = w > 0 ? P.footL : P.footR, a = Math.abs(w) * k * 0.5;
  P.x = lerp(P.x, sup[0], a); P.z = lerp(P.z, sup[2], a);
}

// ---------------------------------------------------------------- A: where he is
const A_FT0 = { R: [90, 0, -18], L: [90, 0, 18] };          // sitting: feet flat on the floor in front of the bench
const A_X1 = 84, A_X2 = 134, A_X3 = 148;                    // stood up; after his step in; after the throw
const A_FL1 = [166, 0, 15], A_FR2 = [150, 0, -16];          // the left foot steps in, the right one follows the throw
const T_FOLLOW = T_REL + 0.03;
const stepTo = (t, a, b, t0, t1, lift) => {
  if (t <= t0) return a.slice(); if (t >= t1) return b.slice();
  const u = (t - t0) / (t1 - t0), h = E.inOut(u);
  return [lerp(a[0], b[0], h), lift * Math.sin(PI * Math.pow(u, 0.8)), lerp(a[2], b[2], h)];
};
const aFeet = t => ({ R: stepTo(t, A_FT0.R, A_FR2, T_FOLLOW, T_FOLLOW + 0.26, 13), L: stepTo(t, A_FT0.L, A_FL1, T_STEP0, T_STEP0 + 0.24, 18) });

// ---------------------------------------------------------------- A: the curl (hammer curls: elbow at his side, the forearm swinging up in front)
const CURL_E = [30, -80, -10];                              // elbow, chest frame from the shoulder (|E| = the upper arm)
function curlPhi(t) {   // elbow bend, from straight down
  if (t < 0.24) return lerp(104, 128, E.out2(prog(t, -0.05, 0.24))) * DEG;      // rep 1: nearly at the top as we join him
  if (t < 0.4) return 128 * DEG;                                                 // squeeze...
  if (t < T_REP2) return lerp(128, 30, E.inOut(prog(t, 0.4, T_REP2))) * DEG;    // ...and down
  const up = lerp(30, 86, E.out(prog(t, T_REP2, T_REP2 + 1.0)));                 // rep 2: slower and slower...
  const creep = 7 * smooth(prog(t, T_REP2 + 0.85, 2.75)) - 4 * smooth(prog(t, 2.85, 3.55));   // ...inches up, slips back
  return (up + creep) * DEG;
}
const strainAt = t => smooth(prog(t, T_REP2 + 0.55, T_REP2 + 1.2)) * (1 - prog(t, T_GIVE - 0.02, T_GIVE + 0.06));
function curlHand(t) {   // hand target and elbow pole (chest frame), with the shakes
  const st = strainAt(t);
  const phi = curlPhi(t) + st * DEG * (2.3 * Math.sin(TAU * 9.3 * t) + 1.4 * Math.sin(TAU * 13.7 * t + 1.1));
  const rho = lerp(0.26, -0.12, smooth(clamp((phi / DEG - 20) / 120)));      // forearm angled out at the bottom, in at the top
  const d = v3.norm([rho, -Math.cos(phi), Math.sin(phi)]), h = v3.madd(CURL_E, d, RIG.FO);
  return { h: [h[0], h[1], h[2], 1], pole: v3.norm(CURL_E) };              // (the pole is the elbow itself: ik puts it right there)
}

// ---------------------------------------------------------------- A: the keys
const SIDE_HOLD = [130, -62, 18, 1], SIDE_POLE = [0.2, -1, -0.3];
const DUST_R = [9, -84, 48, 1], DUST_L = [-9, -84, 48, 1];
const KNEE_L = [0, 19, -12, 1];                             // left hand on his left knee (pelvis-frame offset from the knee)
const KA = makeTracks([
  [0, baseKeys({ x: 0, hipH: 116, lean: 0.12, curl: 0.06, roll: -0.03, twist: 0.05, headP: 0.3, headR: 0.1, headY: 0.25,
                 hR: SIDE_HOLD, pR: SIDE_POLE, hL: [-24, -140, 50, 1], pL: [-0.8, 0, -0.5], kL: KNEE_L })],
  // rep 2 sticks: hunched over it
  [T_REP2 + 0.45, {}],
  [T_REP2 + 1.15, { lean: 0.17, curl: 0.15, headP: 0.4, roll: -0.05 }],
  // "...today." gives up on it and looks up at him, slowly
  [T_GLARE0, {}],
  [T_GLARE1, { lean: 0.06, curl: 0.0, headP: -0.24, headR: 0, headY: 0, roll: 0, twist: 0 }, 'inOut'],
  // holds the dumbbell out to the side (the curl hands over to these keys, see poseA)
  [T_OUT1, { roll: 0.04 }, 'inOut', T_OUT0],
  // lets go of it: the hand bobs up as the weight leaves it
  [T_DROP, {}],
  [T_DROP + 0.12, { hR: [127, -47, 24, 1] }, 'out'],
  // stands up: forward over his feet, then up, pushing off his knee with the left hand (still glaring)
  [T_RISE0, {}],
  [T_RISE0 + 0.2, { lean: 0.42, curl: 0.08, headP: -0.45 }, 'inOut'],
  [T_RISE1 - 0.05, { x: A_X1 }, 'inOut', T_RISE0],
  [T_RISE1, { hipH: 185, lean: 0.14, curl: 0.04, headP: -0.24, hR: [24, -150, 34, 1], pR: POLE_R, hL: [-24, -150, 30, 1], pL: POLE_L }, 'inOut', T_RISE0 + 0.07],
  [T_RISE1 + 0.02, { kL: [0, 19, -12, 0] }, 'inOut', T_RISE0 + 0.2],
  // a step in, hands on him (see gripPts)
  [T_GRAB, { x: A_X2, hipH: 168, lean: 0.2, curl: 0.1, headP: -0.32, pR: [0.85, -0.45, -0.25], pL: [-0.85, -0.45, -0.25] }, 'inOut', T_STEP0],
  // up he comes...
  [T_LIFT1, { hipH: 188, lean: 0.03, curl: -0.02, headP: -0.45 }, 'inOut'],
  // ...over his head
  [T_OVER, { hipH: 185, lean: -0.07, curl: -0.05, headP: -0.36, pR: [1, -0.25, 0.1], pL: [-1, -0.25, 0.1] }, 'inOut'],
  // held up there, a dip...
  [T_WIND, {}],
  [T_THROW, { hipH: 176, lean: -0.12, curl: -0.06 }, 'inOut'],
  // ...and away he goes
  [T_REL, { hipH: 190, lean: 0.22, curl: 0.06, headP: -0.32 }, 'in2'],
  [T_REL, { hR: [10, 146, 72, 1], hL: [-10, 146, 72, 1] }, 'inOut', T_REL - 0.12],
  // follow-through: arms out after him, watching him go
  [T_REL + 0.26, { hipH: 186, lean: 0.12, curl: 0.03, x: A_X3, headP: -0.28, hR: [14, 112, 104, 1], hL: [-14, 112, 104, 1], pR: [0.6, -0.6, -0.4], pL: [-0.6, -0.6, -0.4] }, 'out'],
  // brushes his hands off
  [T_DUST0 + 0.16, { lean: 0.07, curl: 0.08, headP: 0.32, hR: DUST_R, hL: DUST_L, pR: [0.7, -0.7, -0.2], pL: [-0.7, -0.7, -0.2] }, 'inOut', T_REL + 0.29],
  // "Yeah." (looks up from his hands, chest out, a nod; hands on hips)
  [T_DUST1, {}],
  [LT.a1 + 0.16, { headP: -0.08, lean: -0.03, curl: -0.06 }, 'out', LT.a1 - 0.05],
  [LT.a1 + 0.3, { headP: 0.05 }, 'sine'],
  [LT.a1 + 0.3, { twist: 0.42, ptw: 0.22 }, 'inOut', T_DUST1 - 0.05],              // (turning his chest to us)
  [T_DUST1 + 0.26, { hR: HIPS_R, hL: HIPS_L, pR: HIPPOLE_R, pL: HIPPOLE_L }, 'inOut', T_DUST1],
  [LT.a1 + 0.52, { headP: -0.05 }, 'sine', LT.a1 + 0.3],
]);

// ---------------------------------------------------------------- B in A's hands, then in the air
const B_X0 = 215, B_X1 = 248;                               // his mark, and where the clank sends him (a step back)
const V_REL = [1420, 640, 0], W_REL = -8.5;                 // how he leaves A's hands: velocity, spin (rad/s)
const CK = [   // B's waist (25 up his spine from the hip) and lean while A has hold of him
  { t: T_GRAB, p: [B_X1 + 2, 212, 0], lam: -0.12, v: [0, 0, 0], w: 0 },
  { t: T_GRAB + 0.13, p: [B_X1 - 6, 262, 0], lam: -0.2 },
  { t: T_LIFT1, p: [A_X2 + 64, 405, 0], lam: -0.55 },
  { t: T_OVER, p: [A_X2 + 4, 486, 0], lam: -PI / 2, v: [0, 0, 0], w: 0 },
  { t: T_WIND, p: [A_X2 + 3, 490, 0], lam: -PI / 2 + 0.03, v: [0, 0, 0], w: 0 },
  { t: T_THROW, p: [A_X2 - 18, 473, 0], lam: -PI / 2 + 0.15, v: [0, 0, 0], w: 0 },
  { t: T_REL, p: [A_X2 + 58, 498, 0], lam: -PI / 2 - 0.28, v: V_REL, w: W_REL },
];
for (let i = 1; i < CK.length - 1; i++) {   // tangents where none are given: Catmull-Rom
  const k = CK[i]; if (k.v) continue;
  const a = CK[i - 1], b = CK[i + 1], dt = b.t - a.t;
  k.v = [0, 1, 2].map(j => (b.p[j] - a.p[j]) / dt); k.w = (b.lam - a.lam) / dt;
}
function carryAt(t) {   // t >= T_GRAB
  const z = CK[CK.length - 1];
  if (t >= T_REL) { const u = t - T_REL; return { W: [z.p[0] + V_REL[0] * u, z.p[1] + V_REL[1] * u - 0.5 * G * u * u, z.p[2]], lam: z.lam + W_REL * u }; }
  let i = 0; while (i < CK.length - 2 && t >= CK[i + 1].t) i++;
  const a = CK[i], b = CK[i + 1], dt = b.t - a.t, s = clamp((t - a.t) / dt);
  return { W: [0, 1, 2].map(j => hermite(a.p[j], a.v[j] * dt, b.p[j], b.v[j] * dt, s)), lam: hermite(a.lam, a.w * dt, b.lam, b.w * dt, s) };
}
const B_GONE = T_REL + 0.9;                                 // long gone (not drawn after this)
/* where A's hands are on B: at his waist (A's right hand on B's left side: they face each other), moving round under his
   back as he's tipped flat (right hand under his shoulder blades, left under his hips) */
function gripPts(t, JB) {
  const Fp = JB.F.pel, Fc = JB.F.ch, Wst = v3.madd(JB.hip, Fp.u, 12);
  const c = smooth(prog(t, T_LIFT1 - 0.12, T_OVER - 0.04));
  const sideR = v3.madd(Wst, Fp.r, -17.5), sideL = v3.madd(Wst, Fp.r, 17.5);
  const backR = v3.add(v3.lerp(JB.mid, JB.neck, 0.05), v3.add(v3.mul(Fc.f, -17.5), v3.mul(Fc.r, -5)));
  const backL = v3.add(v3.lerp(JB.hip, JB.mid, -0.25), v3.add(v3.mul(Fp.f, -17.5), v3.mul(Fp.r, 5)));
  return { R: v3.lerp(sideR, backR, c), L: v3.lerp(sideL, backL, c) };
}
// after he lets go, the hands carry on a little way (then the follow-through keys take over)
let GRIP_REL = null;
function gripAt(t) {
  if (t <= T_REL) return gripPts(t, solve(poseB(t)));
  if (!GRIP_REL) {
    const a = gripPts(T_REL, solve(poseB(T_REL))), b = gripPts(T_REL - 0.004, solve(poseB(T_REL - 0.004)));
    GRIP_REL = { a, v: { R: v3.mul(v3.sub(a.R, b.R), 1 / 0.004), L: v3.mul(v3.sub(a.L, b.L), 1 / 0.004) } };
  }
  const u = t - T_REL, k = 0.05 * (1 - Math.exp(-u / 0.05));
  return { R: v3.madd(GRIP_REL.a.R, GRIP_REL.v.R, k), L: v3.madd(GRIP_REL.a.L, GRIP_REL.v.L, k) };
}

// ---------------------------------------------------------------- A: the pose
function poseA(t) {
  const k = sample(KA, t);
  addIdle(k, t, 'A', 1, lerp(0.35, 1, smooth(prog(t, T_RISE0, T_RISE0 + 0.3))));
  const P = Object.assign({ kneeOut: 0.1 }, k);
  P.th = 0; P.z = 0;
  const ft = aFeet(t); P.footR = ft.R; P.footL = ft.L;
  // the curl (handing over to the keys as the arm goes out to the side)
  const cw = 1 - E.inOut(prog(t, T_OUT0, T_OUT1));
  if (cw > 0) { const c = curlHand(t); P.hR = mixHand(P.hR, c.h, cw, 'R'); P.pR = mixArr(P.pR, c.pole, cw); }
  // straining: shoulders and head shaking; a little heave with each rep
  const st = strainAt(t);
  if (st > 0) { P.headR += 0.03 * st * Math.sin(TAU * 8.1 * t); P.roll += 0.012 * st * Math.sin(TAU * 9.3 * t + 0.5); P.curl += 0.012 * st * Math.sin(TAU * 7.3 * t); }
  const heave = bump(t, -0.2, 0.55) + 0.6 * bump(t, T_REP2 + 0.05, 0.9);
  P.lean -= 0.035 * heave; P.curl -= 0.025 * heave;
  const fume = bump(t, T_GLARE0 + 0.05, 0.75);                    // a long breath in through the nose as he looks up at B
  P.hipH += 2.5 * fume; P.curl -= 0.05 * fume;
  // hands on B
  if (t > T_GRAB - 0.24 && t < T_REL + 0.2) {
    const g = gripAt(t), w = E.inOut(prog(t, T_GRAB - 0.22, T_GRAB)) * (1 - E.inOut(prog(t, T_REL, T_REL + 0.16)));
    P.hRw = [...g.R, w]; P.hLw = [...g.L, w];
  }
  // dusting off: the hands slide past each other
  const du = win(t, T_DUST0 + 0.1, T_DUST1, 0.1);
  if (du > 0) {
    const s = Math.sin(TAU * 4.6 * (t - T_DUST0 - 0.1));
    P.hR = [P.hR[0], P.hR[1] + 4 * du * s, P.hR[2] + 17 * du * s, 1]; P.hL = [P.hL[0], P.hL[1] - 4 * du * s, P.hL[2] - 17 * du * s, 1];
  }
  return P;
}

// ---------------------------------------------------------------- the dumbbell: in his fist, then dropped
function dbHeld(t, J) {   // the bar across the fist, square to the forearm
  const F = J.F, fd = v3.norm(v3.sub(J.handR, J.elbR));
  const sag = v3.norm(v3.cross(fd, F.ch.r));                     // hammer grip: the bar in the plane the forearm swings in
  const out = smooth(prog(t, T_OUT0 + 0.05, T_OUT1));            // out to the side: turned over, the bar along his line
  let a = v3.lerp(sag, F.base.f, out); a = v3.norm(v3.sub(a, v3.mul(fd, v3.dot(a, fd))));
  return { ctr: J.handR, a, e1: fd };
}
const DROP = (() => {
  const t0 = T_DROP, h = 1 / 480;
  const d0 = dbHeld(t0, solve(poseA(t0))), dm = dbHeld(t0 - h, solve(poseA(t0 - h)));
  const v0 = v3.mul(v3.sub(d0.ctr, dm.ctr), 1 / h), a0 = d0.a, aL = v3.norm([a0[0], 0, a0[2]]);   // (the bar levels out as it falls)
  const upOf = a => { const u = v3.norm(v3.sub([0, 1, 0], v3.mul(a, a[1]))); return [u, v3.cross(a, u)]; };
  const rollOf = D => { const [u1, u2] = upOf(D.a); return Math.atan2(v3.dot(D.e1, u2), v3.dot(D.e1, u1)); };
  const r0 = rollOf(d0), dr = rollOf(d0) - rollOf(dm), w0 = Math.atan2(Math.sin(dr), Math.cos(dr)) / h + 1.4;   // (a little tumble off the fingers)
  const low = r => { const m = ((r % (PI / 3)) + PI / 3) % (PI / 3); return DBL.R * Math.cos(Math.min(m, PI / 3 - m)); };   // corner or face down
  let tl = 0.6, pl = d0.ctr, rl = r0;
  for (let u = 0; u < 1.5; u += 1 / 4000) {
    const p = [d0.ctr[0] + v0[0] * u, d0.ctr[1] + v0[1] * u - 0.5 * G * u * u, d0.ctr[2] + v0[2] * u], r = r0 + w0 * u;
    if (p[1] <= low(r)) { tl = u; pl = p; rl = r; break; }
  }
  const vImp = G * tl - v0[1], rFlat = PI / 6 + (PI / 3) * Math.round((rl - PI / 6) / (PI / 3)), hop = 0.12 * vImp;
  const frame = (ctr, a, r) => { const [u1, u2] = upOf(a); return { ctr, a, e1: v3.add(v3.mul(u1, Math.cos(r)), v3.mul(u2, Math.sin(r))) }; };
  function at(t) {
    const u = Math.max(0, t - t0);
    if (u <= tl) {
      const a = v3.norm(v3.lerp(a0, aL, smooth(u / tl)));
      return frame([d0.ctr[0] + v0[0] * u, d0.ctr[1] + v0[1] * u - 0.5 * G * u * u, d0.ctr[2] + v0[2] * u], a, r0 + w0 * u);
    }
    const v = u - tl, rr = rFlat + (rl - rFlat) * Math.exp(-v / 0.035) * Math.cos(v * 38);
    const yb = v < 2 * hop / G ? hop * v - 0.5 * G * v * v : 0, sl = 0.3 * 0.05 * (1 - Math.exp(-v / 0.05));
    return frame([pl[0] + v0[0] * sl, low(rr) + yb, pl[2] + v0[2] * sl], aL, rr);
  }
  return { t0, tl, tLand: t0 + tl, at, vImp, hop, start: d0.ctr };
})();
const T_CLANK = DROP.tLand;
const dbAt = (t, JA) => t < T_DROP ? dbHeld(t, JA) : DROP.at(t);

// ---------------------------------------------------------------- B: where he goes
const B_P0 = [960, 0];
const B_T0 = -0.85;
const B_W1 = walkSeg({ end: standFeet(B_P0[0], B_P0[1], PI, LP) }, walkOpts({ t0: B_T0, p0: B_P0, p1: [B_X0, 0], thRef: PI, ta: 0.4, td: 0.55, first: 'L',
  vmax: vFor(B_P0[0] - B_X0, T_B_STOP - B_T0, 0.4, 0.55) }));
const B_S1 = standSeg(B_W1.t1, DUR + 1, B_W1.end, t => [lerp(B_X0, B_X1, E.inOut(prog(t, T_CLANK - 0.02, T_CLANK + 0.3))), 0], () => PI, LP);
const B_SEGS = [B_W1, B_S1];

// ---------------------------------------------------------------- B: what he does
const KB = makeTracks([
  [0, baseKeys({ swing: 1, lean: 0.04, headP: 0.04, flail: 0 })],
  // "Wow," (a look down at the dumbbell as he walks up)
  [LT.b1 - 0.2, {}],
  [LT.b1 + 0.2, { headP: 0.3, headR: -0.06, curl: 0.06 }, 'inOut'],
  // stops in front of him, hands on hips
  [T_B_STOP - 0.12, {}],
  [T_B_STOP + 0.38, { swing: 0, hR: HIPS_R, hL: HIPS_L, pR: HIPPOLE_R, pL: HIPPOLE_L }, 'inOut'],
  // "...you're feeling really weak today." (leans over him, head on one side)
  [wordT('b1', "you're") - 0.12, {}],
  [wordT('b1', 'feeling') + 0.15, { lean: 0.13, curl: 0.09, headR: 0.15, headP: 0.24 }, 'inOut'],
  [wordT('b1', 'weak') - 0.06, {}],
  [wordT('b1', 'weak') + 0.14, { lean: 0.18, headP: 0.3 }, 'out'],
  [T_GIVE + 0.25, { lean: 0.08, curl: 0.05, headP: 0.22 }, 'inOut'],
  [T_GIVE + 0.65, { lean: 0.04, curl: 0.03, headR: 0.1, headP: 0.17 }, 'inOut'],
  // CLANK: jumps out of his skin, hands up
  [T_CLANK - 0.01, {}],
  [T_CLANK + 0.13, { hR: [24, -30, 30, 1], hL: [-24, -30, 30, 1], pR: [0.8, -0.6, -0.1], pL: [-0.8, -0.6, -0.1], lean: -0.08, curl: -0.03, headP: 0.0, headR: 0 }, 'out'],
  // A gets up: whoa, whoa (palms out, leaning away)
  [T_RISE1 + 0.02, { hR: [26, 0, 46, 1], hL: [-26, 0, 46, 1], pR: [0.7, -0.7, 0], pL: [-0.7, -0.7, 0], lean: -0.13, headP: -0.12 }, 'inOut'],
  // grabbed: arms and legs everywhere
  [T_GRAB - 0.02, {}],
  [T_GRAB + 0.22, { flail: 1, headP: -0.1 }, 'inOut'],
]);
function flail(P, t, w) {   // arms windmilling, head going about
  if (w <= 0) return;
  const arm = (s, ph) => {
    const sg = s === 'R' ? 1 : -1, a = TAU * 2.0 * t + ph;
    const d = v3.norm([sg * (0.6 + 0.25 * Math.sin(a)), 0.5 + 0.5 * Math.sin(a + 1.1), 0.5 * Math.cos(a)]);
    return [d[0] * 152, d[1] * 152, d[2] * 152, 1];
  };
  P.hR = mixHand(P.hR, arm('R', 0), w, 'R'); P.hL = mixHand(P.hL, arm('L', 2.2), w, 'L');
  P.pR = mixArr(P.pR, [0.4, -1, -0.3], w); P.pL = mixArr(P.pL, [-0.4, -1, -0.3], w);   // (never along the arm: it stays above his shoulders)
  P.headP += w * 0.16 * Math.sin(TAU * 1.9 * t + 0.4); P.headR += w * 0.2 * Math.sin(TAU * 2.3 * t + 1);
  P.curl += w * 0.1 * Math.sin(TAU * 2.1 * t); P.roll += w * 0.07 * Math.sin(TAU * 1.7 * t + 2);
}
function poseB(t) {
  const k = sample(KB, t), carried = t > T_GRAB;
  addIdle(k, t, 'B', 4, 1 - k.flail);
  const L = locoAt(B_SEGS, t), P = Object.assign({ kneeOut: 0.18 }, k);
  P.x = L.x; P.z = L.z; P.th = L.th; P.footR = L.fR.slice(); P.footL = L.fL.slice();
  if (L.s.kind === 'walk') {
    const W = L.s.W, sw = walkBody(P, W, t, WALK_STYLE), wl = k.swing * win(t, W.o.t0, W.t1 + 0.1, 0.25, 0.2);
    P.hR = mixHand(P.hR, swingHand('R', sw.sR, 0.7), wl, 'R'); P.hL = mixHand(P.hL, swingHand('L', sw.sL, 0.7), wl, 'L');
  } else stepWeight(P);
  const j = bump(t, T_CLANK, 0.2); P.hipH += 8 * j; P.headP -= 0.1 * j;   // the clank: jumps out of his skin
  if (carried) {
    const c = carryAt(t), u = smooth(prog(t, T_GRAB, T_GRAB + 0.12));
    const standHip = inFrame(headingFrame(P.th), [P.x, 0, P.z], [P.hipR, P.hipH, P.hipF]);
    P.th = PI; P.lean = lerp(P.lean, c.lam, u);
    flail(P, t, k.flail);
    const F = bodyFrames(P), hip = v3.lerp(standHip, v3.madd(c.W, F.pel.u, -25), u);
    P.x = hip[0]; P.z = hip[2]; P.hipH = hip[1]; P.hipR = 0; P.hipF = 0;
    const lf = smooth(prog(t, T_GRAB + 0.02, T_GRAB + 0.18));   // feet off the floor, kicking...
    const tuck = win(t, T_LIFT1 - 0.12, T_OVER + 0.25, 0.14);   // ...knees up as he goes over A's head
    for (const s of ['R', 'L']) {
      const sg = s === 'R' ? 1 : -1, ph = TAU * 3.2 * t + (s === 'R' ? 0 : PI);
      const kick = [sg * 11, lerp(-170 + 18 * Math.sin(ph), -116 + 10 * Math.sin(ph), tuck), lerp(22 + 34 * Math.sin(ph + 1.3), 64 + 16 * Math.sin(ph + 1.3), tuck)];
      P['foot' + s] = v3.lerp(P['foot' + s], inFrame(F.pel, hip, kick), lf);
    }
  }
  return P;
}
