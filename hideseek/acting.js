'use strict';
/* ---------------------------------------------------------------- the cast
   A  the seeker: counts at the left with his eyes covered, walks up to the sign, right round it (hands behind his
      back), gives up, then strolls off talking loudly about pizza... and spins round.
   B  the hider: runs about in a panic, stands behind the STOP sign's post (back to it, feet together, hands in front),
      shuffles round it to stay out of A's sight, peeks, and pops out for the pizza.
   Units: the guys are ~415 tall, the post is 25 thick, the sign stands at (300, 0). */
const REST_R = [19, -160, 10, 1], REST_L = [-19, -160, 10, 1], POLE_R = [0.55, -0.25, -1], POLE_L = [-0.55, -0.25, -1];
const NOFD = [0, 0, 1, 0], NOB = [0, 0, 150, 0];
const HIPS_R = [30, -130, 4.5, 1], HIPS_L = [-30, -130, 4.5, 1], HIPPOLE_R = [1, 0.1, -0.25], HIPPOLE_L = [-1, 0.1, -0.25];
const angTo = (from, to) => Math.atan2(to[1] - from[1], to[0] - from[0]);
const mixArr = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
const mixHand = (a, b, k, s) => swingHandTo(a, b, k, s);   // (round the shoulder)
const TAU = 2 * Math.PI;
const unwrapNear = (a, ref) => a + TAU * Math.round((ref - a) / TAU);
const ccw = (from, to) => from + (((to - from) % TAU) + TAU) % TAU;    // turn to `to` with th rising (turning left)
const cw = (from, to) => from - (((from - to) % TAU) + TAU) % TAU;     // ...with th falling (turning right)
const swingHand = (s, a, k = 1) => [(s === 'R' ? 1 : -1) * 20, -158 + 8 * Math.abs(a) * k, 34 * a * k, 1];
const runHand = (s, a) => { const sg = s === 'R' ? 1 : -1; return [sg * (13 - 3 * a), -88 + 22 * a, 6 + 44 * a, 1]; };   // elbows bent, pumping
const RUNPOLE_R = [0.35, -0.35, -1], RUNPOLE_L = [-0.35, -0.35, -1];
function baseKeys(extra) {
  return Object.assign({ hipH: 189, hipF: 0, hipR: 0, lean: 0.03, roll: 0, roll2: 0, twist: 0, curl: 0.03, ptw: 0, headP: 0.03, headR: 0, headY: 0,
    hR: REST_R, hL: REST_L, pR: POLE_R, pL: POLE_L, fiR: 0, fiL: 0, fdR: NOFD, fdL: NOFD, hRb: NOB, swing: 0, runR: 0, runL: 0, grip: 0 }, extra);
}
function addIdle(k, t, who, seed, amt = 1) {
  k.curl += 0.012 * amt * Math.sin(t * TAU * 0.27 + seed);
  k.hipH += 0.7 * amt * Math.sin(t * TAU * 0.27 + seed + 1.5);
  k.hipR += 2.2 * amt * noise1(t * 0.55, seed);
  k.roll += 0.008 * amt * noise1(t * 0.5, seed + 3);
  if (who) { const tb = talkBob(who, t), ta = talkAmp(who, t); k.headP += 0.07 * tb; k.lean += 0.02 * ta; k.hipH -= 1.2 * tb; }
}

// ---------------------------------------------------------------- getting about
const LP = { R: [13, 2], L: [-13, -2] }, LP_HIDE = { R: [4.5, 0], L: [-4.5, 0] };   // feet: normal, and together (behind the post)
const lpMix = (a, b, k) => ({ R: mixArr(a.R, b.R, k), L: mixArr(a.L, b.L, k) });
const WALK_STYLE = { bob: 3.5, crouch: 1.5, lean: 0.03, sway: 0.05, hipSide: 4, twist: 0.12 };
const RUN_STYLE = { bob: 7, crouch: 9, lean: 0.17, sway: 0.03, hipSide: 3, twist: 0.22 };
const walkOpts = o => Object.assign({ ta: 0.5, td: 0.7, first: 'R', phi0: 0.2,
  cad: v => 1.55 + v / 330, reach: v => 14 + 0.2 * v / (1.55 + v / 330), duty: v => 0.62, halfW: 8, standW: 13, lift: v => 15 + 20 * clamp(v / 300) }, o);
const runOpts = o => Object.assign({ ta: 0.2, td: 0.25, first: 'R', phi0: 0.1,
  cad: v => 2.2 + v / 650, reach: v => 8 + 0.12 * v / (2.2 + v / 650), duty: v => lerp(0.62, 0.5, clamp(v / 400)), halfW: 6, standW: 12, lift: v => 16 + 42 * clamp(v / 550) }, o);
const vFor = (D, T, ta, td) => D / (T - (ta + td) / 2);   // top speed for a walk of length D that takes T seconds
function smoothPath(pts, n = 12) {   // Catmull-Rom through the points
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < n; k++) {
      const u = k / n, u2 = u * u, u3 = u2 * u;
      out.push([0, 1].map(j => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * u + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * u2 + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * u3)));
    }
  }
  out.push(pts[pts.length - 1].slice());
  return out;
}
/* a character's whereabouts as a chain of segments: standing (the body goes where pos/th say, the feet follow with the
   step planner) or walking/running along a path. Each segment starts from the feet the one before ended on. */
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
function locoAt(segs, t, clock = x => x) {
  const s = segAt(segs, t);
  if (s.kind === 'walk') {
    const W = s.W, tw = clock(t), p = walkPos(W, tw);
    return { s, tw, x: p[0], z: p[1], th: walkTh(W, tw), fR: walkFoot(W, 'R', tw).p, fL: walkFoot(W, 'L', tw).p };
  }
  const p = s.pos(t); return { s, tw: t, x: p[0], z: p[1], th: s.th(t), fR: s.plan.at('R', t), fL: s.plan.at('L', t) };
}
// the body's bounce, lean and sway on a walk or run (position, heading and feet come from locoAt)
function walkBody(P, W, t, st) {
  const v = walkV(W, t), vn = clamp(v / W.o.vmax), phi = walkPhi(W, t);
  const ofs = W.o.first === 'R' ? 1 : 0, sw = Math.sin(Math.PI * (phi - ofs - 0.5));
  P.hipH += -st.bob * vn * Math.cos(TAU * (phi - 0.3)) - st.crouch * vn;
  P.lean += st.lean * vn + clamp(walkAcc(W, t) / 6000, -0.25, 0.3) * 0.5;
  P.roll += st.sway * vn * sw - clamp(0.00018 * v * (walkTh(W, t + 0.02) - walkTh(W, t - 0.02)) / 0.04, -0.15, 0.15);   // leans into a curve
  P.hipR += st.hipSide * vn * sw; P.ptw += st.twist * vn * sw; P.twist -= st.twist * 0.8 * vn * sw;
  return { vn, sR: walkArm(W, t, 'R') * Math.min(1, 0.2 + vn), sL: walkArm(W, t, 'L') * Math.min(1, 0.2 + vn) };
}
// standing about: while one foot is up, the weight goes over the other one
function stepWeight(P, k = 0.3) {
  const w = clamp(P.footR[1] / 6) - clamp(P.footL[1] / 6); if (Math.abs(w) < 0.01) return;
  const sup = w > 0 ? P.footL : P.footR, a = Math.abs(w) * k * 0.5;
  P.x = lerp(P.x, sup[0], a); P.z = lerp(P.z, sup[2], a);
}

// ---------------------------------------------------------------- A: where he goes
const SPOS = [SIGN.x, SIGN.z];
const A0 = [-260, -60];                                                   // where he counts
const ARC_R = 130, ARC_PH0 = Math.PI + 0.15, ARC_PH1 = -0.15;           // his walk round the sign (via the far side)
const arcPt = ph => [SIGN.x + ARC_R * Math.cos(ph), SIGN.z + ARC_R * Math.sin(ph)];
const A1 = arcPt(ARC_PH0), A2 = arcPt(ARC_PH1), A3 = [A2[0] + 235, A2[1]];
const TH_W1 = TAU + angTo(A0, A1);
const A_SEGS = [];
// counting, facing away (west); turns round through the south (toward the camera) to face the sign
A_SEGS.push(standSeg(-1, T_WALK, standFeet(A0[0], A0[1], Math.PI, LP), () => A0,
  t => lerp(Math.PI, TH_W1, E.inOut(prog(t, T_TURN_A, T_TURNED_A))), LP, { dur: 0.22, gap: 0.12 }));
// up to the sign
const A_W1 = walkSeg(A_SEGS[0], walkOpts({ t0: T_WALK, p0: A0, p1: A1, ta: 0.5, td: 0.7, first: 'L', thRef: TH_W1,
  vmax: vFor(Math.hypot(A1[0] - A0[0], A1[1] - A0[1]), T_ARRIVE - T_WALK, 0.5, 0.7) }));
A_SEGS.push(A_W1);
// a look at it, then right round it
const ARC_PTS = []; for (let i = 0; i <= 64; i++) ARC_PTS.push(arcPt(lerp(ARC_PH0, ARC_PH1, i / 64)));
const TH_ARC0 = unwrapNear(ARC_PH0 - Math.PI / 2, A_W1.W.th1);
A_SEGS.push(standSeg(A_W1.t1, T_ARC0, A_W1.end, () => A1, t => lerp(A_W1.W.th1, TH_ARC0, E.inOut(prog(t, T_ARRIVE + 0.2, T_ARC0 - 0.02))), LP));
const A_W2 = walkSeg(A_SEGS[2], walkOpts({ t0: T_ARC0, path: ARC_PTS, ta: 0.55, td: 0.6, first: 'R', thRef: TH_ARC0,
  vmax: vFor(pathOf(ARC_PTS).D, T_ARC1 - T_ARC0, 0.55, 0.6) }));
A_SEGS.push(A_W2);
// faces it ("Where'd he go?"), then turns away through the south and strolls off
const TH_FACE = unwrapNear(angTo(A2, SPOS), A_W2.W.th1), TH_AWAY = ccw(TH_FACE, angTo(A2, A3));
A_SEGS.push(standSeg(A_W2.t1, T_BAIT0, A_W2.end, () => A2,
  t => t < T_AWAY ? lerp(A_W2.W.th1, TH_FACE, E.inOut(prog(t, T_ARC1 + 0.05, T_FACE))) : lerp(TH_FACE, TH_AWAY, E.inOut(prog(t, T_AWAY, T_BAIT0 - 0.02))), LP,
  { dur: 0.22, gap: 0.1 }));
const A_W3 = walkSeg(A_SEGS[4], walkOpts({ t0: T_BAIT0, p0: A2, p1: A3, vmax: 80, ta: 0.6, td: 0.6, first: 'L', thRef: TH_AWAY }));
A_SEGS.push(A_W3);
const aRoot = t => { const L = locoAt(A_SEGS, t); return [L.x, L.z]; };

// ---------------------------------------------------------------- B: the hiding
/* behind the post he keeps it between himself and A: his angle round it (seen from above) follows the direction from
   A through the post, a beat late. On the side the sign's face is on he has to stand further out (or his head would
   go through the sign), which the post's wider shadow at that distance still allows. */
const PHI_N = Math.atan2(SIGN_N[2], SIGN_N[0]);
const hideDist = ph => 28 + 28 * smooth(clamp((Math.cos(ph - PHI_N) + 0.2) / 1.1));
const S3_T0 = T_WALK + 0.35, S3_T1 = T_ARRIVE - 0.95;     // the over-the-shoulder shot of A walking up (shot 3)...
const S3_CAM = VERT ? a => [a[0] - 470, 340, a[1] + 170] : a => [a[0] - 420, 330, a[1] + 200];   // ...and where its camera is
const PHI_B = (() => {
  const dt = 1 / 240, t0 = T_HIDE - 0.8, t1 = T_POP + 0.5, n = Math.ceil((t1 - t0) / dt), w = 16, out = [];
  const tgt = t => {   // the way from A (or, during shot 3, from that camera: B stays out of our sight too) through the post
    const a = aRoot(t), c = S3_CAM(a), k = win(t, S3_T0 - 0.5, S3_T1 + 0.3, 0.3), wx = lerp(a[0], c[0], k), wz = lerp(a[1], c[2], k);
    return Math.atan2(SIGN.z - wz, SIGN.x - wx);
  };
  let ph = tgt(t0), v = 0;
  for (let i = 0; i <= n; i++) {
    const g = unwrapNear(tgt(t0 + i * dt), ph);
    v += (w * w * (g - ph) - 2 * w * v) * dt; ph += v * dt; out.push(ph);
  }
  return t => { const u = clamp((t - t0) / dt, 0, n), i = Math.min(n - 1, Math.floor(u)); return lerp(out[i], out[i + 1], u - i); };
})();
const hidePos = (t, ph = PHI_B(t), d = hideDist(ph)) => [SIGN.x + d * Math.cos(ph), SIGN.z + d * Math.sin(ph)];

const B0 = [-170, 40], P1 = [60, 130], P3 = [345, -42];
const T_RUN1 = 0.15;
const B_SEGS = [];
const TH_B0 = angTo(B0, P1);
B_SEGS.push(standSeg(-1, T_RUN1, standFeet(B0[0], B0[1], TH_B0, LP), () => B0, () => TH_B0, LP));
// run one way... stop dead... spot the sign... run for it
const B_W1 = walkSeg(B_SEGS[0], runOpts({ t0: T_RUN1, p0: B0, p1: P1, vmax: 520, first: 'R' }));
B_SEGS.push(B_W1);
const T_SPOT = B_W1.t1 + 0.32, T_RUN2 = T_SPOT + 0.2;
const B_PATH2 = smoothPath([P1, [175, 25], [268, -42], P3]);
const TH_B2 = unwrapNear(pathOf(B_PATH2).th(0), B_W1.W.th1);
B_SEGS.push(standSeg(B_W1.t1, T_RUN2, B_W1.end, () => P1, t => lerp(B_W1.W.th1, TH_B2, E.inOut(prog(t, T_SPOT + 0.04, T_RUN2))), LP, { dur: 0.15, gap: 0.07 }));
const B_W2 = walkSeg(B_SEGS[2], runOpts({ t0: T_RUN2, path: B_PATH2, vmax: 560, first: 'L', thRef: TH_B2 }));
B_SEGS.push(B_W2);
// in behind the post (a sidestep, then backing into it: tonk), shuffling round it, peeking, popping out
const T_SIDE0 = B_W2.t1 - 0.02, T_SIDE1 = T_HIDE - 0.14;
const PH_HIDE = PHI_B(T_HIDE), H_IN = hidePos(T_HIDE, PH_HIDE, hideDist(PH_HIDE) + 8);
const TH_IN = unwrapNear(PH_HIDE, B_W2.W.th1), K_B = TH_IN - PH_HIDE;      // (K_B: whole turns, so his heading never jumps)
const TH_HIDE_END = PHI_B(T_PEEK) + K_B, TH_PEEK = TH_HIDE_END + Math.PI;   // turns round to face the post (through the south)
const PEEK_OFS = 9;                                     // he shifts this far toward the side he peeks round (his right)
const PEEK_POS = (() => { const p = hidePos(T_PEEK), r = headingFrame(TH_PEEK).r; return [p[0] + r[0] * PEEK_OFS, p[1] + r[2] * PEEK_OFS]; })();
const B_OUT = [SIGN.x - 30, -74];                       // where he pops out to (clear of the sign)
const B_PATH3 = smoothPath([B_OUT, [334, -84], [404, -64], [476, -46], [570, -30]]);
const TH_OUT = unwrapNear(pathOf(B_PATH3).th(0), TH_PEEK);
const T_RUN3 = LT.b1 + 0.42;
function bPos(t) {
  if (t < T_SIDE1) return v3.lerp([...P3, 0], [...H_IN, 0], E.inOut(prog(t, T_SIDE0, T_SIDE1))).slice(0, 2);
  if (t < T_PEEK) {                                     // backs into the post, bumps it, settles
    const ph = PHI_B(t), d = hideDist(ph) + 8 * (1 - E.in2(prog(t, T_SIDE1, T_HIDE))) + 1.5 * bump(t, T_HIDE, 0.3);
    return hidePos(t, ph, d);
  }
  if (t < T_POP) return v3.lerp([...hidePos(T_PEEK), 0], [...PEEK_POS, 0], E.inOut(prog(t, T_PEEK, T_PEEK + 0.5))).slice(0, 2);
  return v3.lerp([...PEEK_POS, 0], [...B_OUT, 0], E.out(prog(t, T_POP, T_POP + 0.3))).slice(0, 2);
}
function bTh(t) {
  if (t < T_SIDE1) return lerp(B_W2.W.th1, TH_IN, E.inOut(prog(t, T_SIDE0, T_SIDE1)));
  if (t < T_PEEK) return PHI_B(t) + K_B;
  if (t < T_POP) return lerp(TH_HIDE_END, TH_PEEK, E.inOut(prog(t, T_PEEK, T_PEEK + 0.42)));
  return lerp(TH_PEEK, TH_OUT, E.out(prog(t, T_POP, T_POP + 0.26)));
}
const bLp = t => t < T_SIDE0 ? LP : t < T_POP ? lpMix(LP, LP_HIDE, E.inOut(prog(t, T_SIDE0, T_HIDE))) : lpMix(LP_HIDE, LP, prog(t, T_POP, T_POP + 0.2));
B_SEGS.push(standSeg(B_W2.t1, T_RUN3, B_W2.end, bPos, bTh, bLp, { thr: 6, dur: 0.2, gap: 0.12, lift: 7 }));
const B_W3 = walkSeg(B_SEGS[4], runOpts({ t0: T_RUN3, path: B_PATH3, vmax: 230, ta: 0.22, td: 0.3, first: 'L', thRef: TH_OUT }));
B_SEGS.push(B_W3);
// ...and freezes mid-stride when A spins round: his clock brakes to a dead stop at a moment one foot is down
const FZ_D = 0.08;
const TW_STOP = (() => {
  let best = null;
  for (const s of B_W3.W.steps) if (!s.last) { const c = s.t + 0.03; if (!best || Math.abs(c - (T_FREEZE - FZ_D)) < Math.abs(best - (T_FREEZE - FZ_D))) best = c; }
  return best;
})();
function bClock(t) {
  const a = TW_STOP - FZ_D; if (t <= a) return t;
  const u = Math.min(1, (t - a) / (2 * FZ_D)); return a + 2 * FZ_D * (u - u * u / 2);
}
const B_FROZEN = walkPos(B_W3.W, TW_STOP);
const bRoot = t => { const L = locoAt(B_SEGS, t, bClock); return [L.x, L.z]; };

// A's last bit: stops, and spins round (through the south) to face B, who's right there
const TH_SPIN = cw(A_W3.W.th1, angTo(A3, B_FROZEN));
A_SEGS.push(standSeg(A_W3.t1, DUR + 1, A_W3.end, () => A3, t => lerp(A_W3.W.th1, TH_SPIN, E.inOut(prog(t, T_SPIN, T_SPIN + 0.28))), LP,
  { dur: 0.13, gap: 0.05, thr: 6, lift: 6 }));

// ---------------------------------------------------------------- A: what he does
const EYES_R = [9, 46, 47, 1], EYES_L = [-9, 46, 47, 1], EYEPOLE_R = [0.75, -0.65, 0.1], EYEPOLE_L = [-0.75, -0.65, 0.1];
const RUB_R = [3, -34, 34, 1], RUB_L = [-3, -34, 34, 1], RUBPOLE_R = [0.8, -0.6, -0.2], RUBPOLE_L = [-0.8, -0.6, -0.2];
const BACK_R = [5, -106.7, -20.5, 1], BACK_L = [-5, -106.7, -20.5, 1], BACKPOLE_R = [0.85, -0.3, -0.5], BACKPOLE_L = [-0.85, -0.3, -0.5];
const CHIN_R = [7, 30, 32, 1], SCRATCH_L = [-8, 76, -14, 1], SCRATCHPOLE_L = [-0.35, 0.55, 0.75], IDEA_L = [-18, 52, 34, 1];
const BELLY_R = [6, -66, 28, 1], SHRUG_R = [44, -70, 36, 1], SHRUG_L = [-44, -70, 36, 1];
const POINT_B = [-6, 4, 145, 1];
const KA = makeTracks([
  [0, baseKeys({ hR: EYES_R, hL: EYES_L, pR: EYEPOLE_R, pL: EYEPOLE_L, headP: 0.24, curl: 0.08, lean: 0.05 })],
  // ten: hands down, head up
  [T_UNCOVER, {}],
  [T_UNCOVER + 0.2, { hR: [14, -45, 30, 1], hL: [-14, -45, 30, 1] }, 'in2'],   // (down past his chest, not out in front)
  [T_UNCOVER + 0.52, { hR: REST_R, hL: REST_L, pR: POLE_R, pL: POLE_L, headP: 0.02, curl: 0.03, lean: 0.03 }, 'out2', T_UNCOVER],
  // "Ready or not...": rubbing his hands together
  [LT.a2 - 0.25, {}],
  [LT.a2 + 0.05, { hR: RUB_R, hL: RUB_L, pR: RUBPOLE_R, pL: RUBPOLE_L, lean: 0.06, curl: 0.06, headP: 0.06 }],
  // "...here I come!" and off he goes, looking about
  [wordT('a2', 'here') - 0.05, {}],
  [T_WALK + 0.25, { hR: REST_R, hL: REST_L, pR: POLE_R, pL: POLE_L, swing: 1, lean: 0.04, curl: 0.03, headP: 0.03 }],
  [T_WALK + 0.8, { headY: 0.55 }],
  [T_WALK + 1.6, { headY: -0.5 }],
  [T_WALK + 2.3, { headY: 0.0, headP: -0.04 }],
  // at the sign: hmm (a hand to his chin)
  [T_ARRIVE - 0.25, {}],
  [T_ARRIVE + 0.25, { swing: 0, hR: CHIN_R, pR: [0.6, -0.8, -0.1], headP: -0.08, lean: 0.02 }, 'sine'],
  // right round it, hands behind his back, eyeing it (and looking the wrong way at the wrong moment)
  [T_ARC0 - 0.12, {}],
  [T_ARC0 + 0.2, { hR: [21, -128, 12, 1], pR: POLE_R }, 'sine'],
  [T_ARC0 + 0.5, { hR: BACK_R, pR: BACKPOLE_R }, 'inOut'],
  [T_ARC0 + 0.5, { hL: BACK_L, pL: BACKPOLE_L, lean: 0.07, curl: 0.08, headP: 0.04, headY: 0.5 }, 'inOut', T_ARC0 - 0.12],
  [T_ARC0 + 0.9, { headY: 0.5 }],
  [T_ARC0 + 1.3, { headY: -0.55, headP: -0.03 }],
  [T_ARC0 + 1.9, { headY: -0.45 }],
  [T_ARC1 - 0.2, { headY: 0.35, headP: 0.03 }],
  // "Where'd he go?": scratches his head
  [T_ARC1 - 0.08, {}],
  [T_ARC1 + 0.17, { pL: [-0.55, -0.45, 0.7] }],   // (the elbow comes round to the front on the way: it mustn't point along the arm)
  [LT.a3 + 0.14, { hL: SCRATCH_L, pL: SCRATCHPOLE_L, hR: REST_R, pR: POLE_R, headY: 0, headR: -0.14, headP: 0.0, lean: 0.02, curl: 0.04 }, 'inOut', T_ARC1 - 0.08],
  [lineEnd('a3') + 0.15, {}],
  // a finger goes up: idea
  [T_IDEA - 0.18, { hL: SCRATCH_L }],
  [T_IDEA, { hL: IDEA_L, pL: [-0.7, -0.7, -0.1], fiL: 1, fdL: [0, 1, 0.05, 1], headR: 0, headP: -0.05, lean: -0.01 }, 'out'],
  // turns away and strolls off: "Man, I'm starving..." (a hand on his belly)
  [T_AWAY - 0.08, {}],
  [T_AWAY + 0.42, { hR: BELLY_R, pR: [0.6, -0.6, -0.4], hL: REST_L, pL: POLE_L, fiL: 0, fdL: NOFD, headP: -0.08, lean: -0.02, swing: 0.6 }, 'sine'],
  // "...guess I'll get pizza by myself." (a big shrug)
  [wordT('a4', 'guess') - 0.25, {}],
  [wordT('a4', 'guess') + 0.1, { hR: SHRUG_R, hL: SHRUG_L, pR: [0.8, -0.6, 0], pL: [-0.8, -0.6, 0], headR: 0.12, headP: -0.04, swing: 0 }],
  [wordT('a4', 'myself') + 0.2, {}],
  [lineEnd('a4') + 0.1, { hR: REST_R, hL: REST_L, pR: POLE_R, pL: POLE_L, headR: 0, headP: 0.03, swing: 0.8 }],
  // spins round and points
  [T_SPIN + 0.03, {}],
  [T_SPIN + 0.32, { swing: 0, hRb: POINT_B, pR: [0.4, -0.9, 0], fiR: 1, fdR: [0, 0.05, 1, 1], lean: 0.05, headP: 0.02 }],
  // "Found you." (a little jab)
  [LT.a5 - 0.02, {}],
  [LT.a5 + 0.1, { hRb: [-6, 8, 154, 1], lean: 0.07 }, 'out'],
  [lineEnd('a5') + 0.05, { hRb: POINT_B, lean: 0.05 }],
  // and smug: hands on his hips
  [T_SLUMP - 0.1, {}],
  [T_SLUMP + 0.35, { hRb: NOB, hR: HIPS_R, hL: HIPS_L, pR: HIPPOLE_R, pL: HIPPOLE_L, fiR: 0, fdR: NOFD, lean: -0.04, headR: -0.1, headP: -0.03 }],
]);
function poseA(t) {
  const k = sample(KA, t); addIdle(k, t, 'A', 1);
  const L = locoAt(A_SEGS, t), P = Object.assign({ kneeOut: 0.18 }, k);
  P.x = L.x; P.z = L.z; P.th = L.th; P.footR = L.fR; P.footL = L.fL;
  if (L.s.kind === 'walk') {
    const W = L.s.W, sw = walkBody(P, W, t, WALK_STYLE), wl = k.swing * win(t, W.o.t0, W.t1 + 0.1, 0.25, 0.15);
    P.hR = mixHand(P.hR, swingHand('R', sw.sR, 0.65), wl * (t > T_AWAY && t < lineEnd('a4') ? 0 : 1), 'R'); P.hL = mixHand(P.hL, swingHand('L', sw.sL, 0.65), wl, 'L');
  } else stepWeight(P);
  // the little busy bits on top of the keys
  const rub = win(t, LT.a2 + 0.05, wordT('a2', 'here'), 0.1), sr = Math.sin(TAU * 4.2 * t);
  if (rub > 0) { P.hR = [P.hR[0], P.hR[1] + 2 * rub * sr, P.hR[2] + 6 * rub * sr, 1]; P.hL = [P.hL[0], P.hL[1] - 2 * rub * sr, P.hL[2] - 6 * rub * sr, 1]; }
  const scr = win(t, LT.a3 + 0.12, lineEnd('a3') + 0.12, 0.08);
  if (scr > 0) P.hL = [P.hL[0] - 3 * scr * Math.sin(TAU * 6 * t), P.hL[1] + 2.5 * scr * Math.sin(TAU * 6 * t + 1.4), P.hL[2], P.hL[3]];
  const bel = win(t, T_AWAY + 0.3, wordT('a4', 'guess') - 0.2, 0.15);
  if (bel > 0) P.hR = [P.hR[0] + 4 * bel * Math.cos(TAU * 1.6 * t), P.hR[1] + 4 * bel * Math.sin(TAU * 1.6 * t), P.hR[2], P.hR[3]];
  return P;
}

// ---------------------------------------------------------------- B: what he does
const HEAD_R = [20, 78, 8, 1], HEAD_L = [-20, 78, 8, 1], HEADPOLE_R = [1, 0.25, 0.1], HEADPOLE_L = [-1, 0.25, 0.1];
const CLASP_R = [3, -118, 26, 1], CLASP_L = [-3, -118, 26, 1], CLASPPOLE_R = [0.05, -0.3, -1], CLASPPOLE_L = [-0.05, -0.3, -1];   // elbows tucked in
const WAIT_B = [14, 132, 6, 1];   // an arm straight up (whichever way he leans): wait!
const KB = makeTracks([
  [0, baseKeys({ hR: HEAD_R, hL: HEAD_L, pR: HEADPOLE_R, pL: HEADPOLE_L, headP: 0.02, lean: 0.04 })],
  // off he runs with his hands on his head (aaah!), stops dead: where?!
  // the sign! (points at it, the other hand still on his head)
  [T_SPOT - 0.03, {}],
  [T_SPOT + 0.14, { hRb: [-4, 14, 150, 1], pR: [0.5, -0.8, 0], fiR: 1, fdR: [0, 0.05, 1, 1], lean: 0.06 }, 'out'],
  [T_RUN2 + 0.02, { hR: REST_R }],                                      // (behind the point: no one sees this)
  // and runs for it, arms pumping (the left hand comes down off his head as he points, the pointing one as he goes)
  [T_RUN2 + 0.3, { runL: 1, hL: REST_L, pL: POLE_L }, 'sine', T_SPOT + 0.06],
  [T_RUN2 + 0.4, { hRb: NOB, fiR: 0, fdR: NOFD, runR: 1, pR: POLE_R }, 'inOut', T_RUN2 + 0.02],
  // behind the post: stiff as a board, feet together, hands in front, chin up
  [B_W2.t1 - 0.12, {}],
  [T_HIDE - 0.05, { runR: 0, runL: 0, hR: CLASP_R, hL: CLASP_L, pR: CLASPPOLE_R, pL: CLASPPOLE_L, lean: -0.03, curl: -0.04, headP: -0.12 }],
  // pizza?! turns round to the post, hands on it, leans out for a look
  [T_PEEK, {}],
  [T_PEEK + 0.45, { grip: 1, hR: [-24, -28, 32, 1], pR: [0.8, -0.5, -0.2], roll: 0.26, headR: 0.22, lean: 0.06, curl: 0.04, headP: 0.0, hipR: -5 }],   // (hR: about where the post is)
  // "Wait!": out he pops, an arm up
  [T_POP - 0.04, {}],
  [T_POP + 0.3, { grip: 0, roll: 0, headR: 0, hRb: WAIT_B, pR: [0.7, -0.2, -0.3], hL: REST_L, pL: POLE_L, lean: 0.06, curl: 0.02, hipR: 0 }, 'out2'],
  // "I want pizza!": after him (the left arm pumping, the right one still up)
  [T_RUN3, {}],
  [T_RUN3 + 0.15, { runL: 1 }],
  // (frozen) ...and gives up
  [T_SLUMP, {}],
  [T_SLUMP + 0.55, { runL: 0, hRb: NOB, hR: [16, -166, 6, 1], hL: [-16, -166, 6, 1], pR: POLE_R, pL: POLE_L, headP: 0.55, curl: 0.24, lean: 0.08, hipH: 184 }],
]);
function poseB(t) {
  const fz = clamp((t - TW_STOP + FZ_D) / (2 * FZ_D));            // 1 once he's frozen
  const k = sample(KB, t), hiding = t > T_HIDE && t < T_PEEK;
  addIdle(k, t, fz > 0.5 ? null : 'B', 4, (hiding ? 0.4 : 1) * (1 - 0.95 * fz));
  const L = locoAt(B_SEGS, t, bClock), P = Object.assign({ kneeOut: 0.18 }, k);
  P.x = L.x; P.z = L.z; P.th = L.th; P.footR = L.fR.slice(); P.footL = L.fL.slice();
  if (L.s.kind === 'walk') {
    const W = L.s.W, tw = L.tw, sw = walkBody(P, W, tw, RUN_STYLE), wl = win(tw, W.o.t0, W.t1 + 0.1, 0.12, 0.25);
    P.hR = mixHand(P.hR, runHand('R', sw.sR), k.runR * wl, 'R'); P.hL = mixHand(P.hL, runHand('L', sw.sL), k.runL * wl, 'L');
    P.pR = mixArr(P.pR, RUNPOLE_R, k.runR * wl); P.pL = mixArr(P.pL, RUNPOLE_L, k.runL * wl);
    if (W === B_W3.W && fz > 0) {                                  // the foot left up in the air comes down as he slumps
      const dn = E.inOut(prog(t, T_SLUMP - 0.1, T_SLUMP + 0.3));
      P.footR[1] *= 1 - dn; P.footL[1] *= 1 - dn;
    }
  } else stepWeight(P, hiding ? 0.15 : 0.3);
  // panicking: head darting about
  const dart = win(t, -1, T_RUN1 + 0.1, 0.05) + win(t, B_W1.t1 - 0.1, T_SPOT, 0.06);
  if (dart > 0) { P.headY += 0.75 * dart * Math.sin(TAU * 2.8 * t); P.hipH += 2.5 * dart * Math.abs(Math.sin(TAU * 2.8 * t)); }
  if (t > T_SPOT - 0.1 && t < T_RUN2 + 0.4) {                    // the pointing arm stays on the sign while he turns under it
    const d = unwrapNear(angTo([L.x, L.z], SPOS) - L.th, 0), c = Math.cos(d), sn = Math.sin(d), h = P.hRb;
    P.hRb = [h[0] * c - h[2] * sn, h[1], h[0] * sn + h[2] * c, h[3]];
  }
  const spot = E.out(prog(t, T_SPOT - 0.04, T_SPOT + 0.08)) * (1 - prog(t, T_RUN2 - 0.1, T_RUN2 + 0.1));
  if (spot > 0) P.headY = lerp(P.headY, clamp(unwrapNear(angTo([L.x, L.z], SPOS) - L.th, 0), -1.2, 1.2) * -1, spot);
  // peeking: hands on the post
  if (k.grip > 0.001) {
    const u = v3.norm([P.x - SIGN.x, 0, P.z - SIGN.z]), at = (a, y) => { const d = rotAxis(u, [0, 1, 0], a); return [SIGN.x + d[0] * (SIGN.pr + 8), y, SIGN.z + d[2] * (SIGN.pr + 8)]; };
    P.hRw = [...at(-0.9, 300), k.grip]; P.hLw = [...at(0.7, 272), k.grip];
  }
  return P;
}
