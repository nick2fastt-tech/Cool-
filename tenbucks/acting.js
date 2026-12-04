'use strict';
// ---------------------------------------------------------------- the two stickmen: A calls B out, B has A's ten bucks
// A stands at the origin facing +x, B stands 560 units away facing back at him. Units: the guys are ~415 tall.
const A0 = { x: 0, z: 0, th: 0 }, B0 = { x: 560, z: 0, th: Math.PI };
const REST_R = [19, -160, 10, 1], REST_L = [-19, -160, 10, 1], POLE_R = [0.55, -0.25, -1], POLE_L = [-0.55, -0.25, -1];
const NOFD = [0, 0, 1, 0];
function standFoot(o, th, lp) { const fr = headingFrame(th); return [o.x + fr.r[0] * lp[0] + fr.f[0] * lp[1], 0, o.z + fr.r[2] * lp[0] + fr.f[2] * lp[1]]; }
const A_FEET = { R: [28, 8], L: [-28, -8] }, B_FEET = { R: [27, 5], L: [-27, -5] }, B_FEET_GO = { R: [24, -30], L: [-24, 20] };

// ---------------------------------------------------------------- A's acting
const KA = makeTracks([
  [0, { th: 0, hipH: 189, hipF: 0, hipR: -3, lean: 0.05, roll: -0.02, twist: 0, curl: 0.03, headP: 0.04, headR: 0,
        hR: REST_R, hL: REST_L, pR: POLE_R, pL: POLE_L, fiR: 0, fiL: 0, fdR: NOFD, fdL: NOFD }],
  [0.3, { hipR: 2, roll: 0.01 }],
  [0.45, { lean: 0.0, curl: 0.0, hR: [24, -136, 24, 1] }],
  // "Hey" - the arm comes up, then winds back
  [LT.a1 + 0.05, { hR: [27, -42, 66, 1], pR: [0.6, -0.7, -0.4], headP: 0.12, lean: 0.06 }, 'out'],
  [T_YOU - 0.18, { hR: [24, 8, 34, 1], pR: [0.5, -0.5, -0.7], lean: -0.01, headP: 0.0, curl: -0.02 }],
  [T_YOU - 0.04, { hR: [22, 12, 28, 1], lean: -0.03 }],
  // "You!" - straight at the camera
  [T_YOU + 0.07, { hR: [30, 46, 160, 1], fiR: 1, fdR: [-0.42, 0.58, 1, 1], pR: [0.6, -1, 0.1], lean: 0.17, curl: 0.08, headP: 0.15, hipF: 8 }, 'out4'],
  [T_YOU + 0.32, { hR: [30, 44, 159, 1], lean: 0.13, curl: 0.06, headP: 0.1, hipF: 5 }],
  [LT.b1 - 0.275, { fdR: [-0.42, 0.58, 1, 0] }, 'hold'],   // after the cut the finger just follows the arm (aimed at B)
  [T_ME - 0.05, { hR: [30, 44, 159, 1] }],
  [T_ME + 0.06, { hR: [30, 46, 163, 1], headP: 0.16 }, 'out'],            // "yes, YOU"
  [T_ME + 0.3, { hR: [30, 44, 159, 1], headP: 0.1 }],
  [T_UHH, { hR: [30, 42, 157, 1], lean: 0.12, th: 0 }],
  // "Uhh..." - the point loses steam, the hand goes up to scratch his head
  [T_UHH + 0.24, { hR: [16, -40, 118, 1], fiR: 0, fdR: NOFD, lean: 0.06, curl: 0.04, headP: 0.12, hipF: 0 }],
  [T_UHH + 0.5, { hR: [10, 66, -12, 1], pR: [0.75, 0.45, 0.45], headP: 0.17, headR: 0.17, roll: 0.05, hipR: 6, lean: 0.02, th: -0.45 }],
  [T_FORGOT - 0.04, { hR: [10, 64, -10, 1], headR: 0.15 }],
  // "I forgot." - sheepish shrug
  [T_FORGOT + 0.2, { hR: [60, -70, 20, 1], hL: [-60, -70, 20, 1], pR: [0.2, -1, -0.3], pL: [-0.2, -1, -0.3], headR: -0.2, headP: 0.05,
                     lean: -0.02, roll: -0.02, hipR: -2, hipH: 186, th: -0.8 }, 'out'],
  [T_FORGOT + 0.45, { hipH: 188.5, headR: -0.15 }],
  [6.45, { hR: [58, -78, 18, 1], hL: [-58, -78, 18, 1], th: -0.72 }],
  [6.85, { hR: REST_R, hL: REST_L, pR: POLE_R, pL: POLE_L, headR: 0, lean: 0.04, roll: 0, hipR: 0, th: 0 }],
  // he spots the bill
  [7.38, { lean: 0.04, headP: 0.04 }],
  [7.62, { lean: 0.11, headP: 0.14, hipF: 4, curl: 0.05 }, 'out'],
  [8.6, { lean: 0.12, headP: 0.12 }],
  // pats his pockets: front, back, then looks down at them
  [T_PAT1 - 0.12, { hR: [31, -6, 24, 0.15], hL: [-31, -6, 24, 0.15], pR: POLE_R, pL: POLE_L, headP: 0.2 }],
  [T_PAT1, { hR: [25, -30, 12, 0], hL: [-25, -30, 12, 0], hipH: 187.5 }, 'in2'],
  [T_PAT1 + 0.09, { hR: [29, -14, 2, 0], hL: [-29, -14, 2, 0], hipH: 189 }, 'out'],
  [T_PAT2, { hR: [23, -24, -16, 0], hL: [-23, -24, -16, 0], hipH: 187.8 }, 'in2'],
  [T_LOOKDOWN + 0.16, { hR: [27, -20, 22, 0], hL: [-27, -20, 22, 0], headP: 0.6, curl: 0.3, lean: 0.12, hipH: 188 }],
  [T_REALIZE - 0.04, { headP: 0.62, curl: 0.31 }],
  // ...it's HIS ten bucks
  [T_REALIZE + 0.09, { headP: -0.14, curl: -0.05, lean: 0.0, hR: [24, -62, 44, 1], hL: [-24, -62, 44, 1], pR: [0.7, -0.7, -0.2], pL: [-0.7, -0.7, -0.2], hipH: 192 }, 'out4'],
  [T_REALIZE + 0.3, { headP: -0.04, lean: 0.1, hipH: 189, hR: [22, -56, 48, 1], hL: [-22, -56, 48, 1] }],
  [T_LUNGE, { lean: 0.12, hR: [24, -60, 46, 1] }],
]);

// panting after the chase (feet are wherever the run left them)
const KP = makeTracks([
  [T_PANT - 0.35, { lean: 0.12, curl: 0.0, hipH: 188, hipF: 0, headP: -0.05, kw: 0, hR: REST_R, hL: REST_L, pR: POLE_R, pL: POLE_L, fiR: 0 }],
  [T_PANT + 0.12, { lean: 0.72, curl: 0.32, hipH: 175, hipF: -20, headP: -0.36, kw: 1 }],
  [T_FRUST, { lean: 0.66, curl: 0.3, hipH: 177, hipF: -18, headP: -0.32, kw: 1 }],
  [T_FRUST + 0.32, { lean: 0.02, curl: -0.02, hipH: 189, hipF: 0, headP: -0.06, kw: 0, hR: [30, -40, 60, 1], pR: [0.6, -0.8, -0.2] }, 'inOut'],
  [T_FRUST + 0.46, { hR: [16, 70, 92, 1], pR: [0.7, -0.6, 0.1], lean: 0.08, headP: 0.02 }, 'out'],   // fist up at the horizon
  [DUR, { hR: [16, 72, 94, 1] }],
]);

// ---------------------------------------------------------------- B's acting
const KB = makeTracks([
  [0, { hipH: 189, hipF: 0, hipR: -8, lean: 0.02, roll: 0.05, twist: 0, curl: 0.02, ptw: 0.05, headP: 0.02, headR: 0.06,
        hR: REST_R, hL: REST_L, pR: POLE_R, pL: POLE_L, fiR: 0, fiL: 0, fdR: NOFD, fdL: NOFD }],
  [1.55, { hipR: -8 }],
  // startled: "Wha-"
  [1.66, { hipH: 193, hipR: -2, roll: 0, lean: -0.07, hR: [30, -124, 26, 1], hL: [-30, -124, 26, 1], headP: -0.08, headR: 0 }, 'out'],
  [T_WHA + 0.12, { lean: -0.12, hR: [42, 4, 30, 1], hL: [-42, 4, 30, 1], pR: [0.55, -1, -0.15], pL: [-0.55, -1, -0.15], headP: -0.1, hipH: 190 }, 'out'],
  [T_WHAT - 0.02, { lean: -0.1 }],
  // "what?" - is he talking to someone behind me?
  [T_WHAT + 0.17, { twist: -1.0, ptw: -0.58, headR: -0.1, roll: 0.07, lean: -0.05, hR: [26, -96, 36, 1], hL: [-28, -132, -18, 1], pR: POLE_R, pL: POLE_L }],
  [T_ME - 0.1, { twist: -0.96, ptw: -0.55, roll: 0.06 }],
  // "Me?" - finger on his own chest
  [T_ME + 0.06, { twist: 0.05, ptw: 0, roll: 0, hR: [-4, -38, 25, 1], fiR: 1, fdR: [-0.15, 0.1, -1, 1], pR: [0.85, -0.5, 0.25],
                  hL: [-52, -96, 28, 1], pL: [-0.5, -1, -0.2], headR: 0.15, lean: 0.06, headP: 0.08 }, 'out'],
  [T_DID - 0.12, { twist: 0, hR: [-4, -40, 25, 1], headR: 0.12 }],
  // "What did I do?" - arms out, palms up
  [T_DID + 0.14, { hR: [62, -90, 50, 1], hL: [-62, -90, 50, 1], fiR: 0, fdR: NOFD, pR: [0.6, -1, -0.5], pL: [-0.6, -1, -0.5],
                   lean: 0.1, headR: -0.08, headP: 0.06 }, 'out'],
  [wordT('b1', 'i') + 0.04, { headR: 0.09, hipH: 189 }],
  [wordT('b1', 'do') + 0.1, { hR: [72, -80, 54, 1], hL: [-72, -80, 54, 1], hipH: 186, headR: -0.12, lean: 0.13 }, 'out'],
  [4.5, { hipH: 188, lean: 0.11 }],
  // he waits while A forgets: arms crossed
  [T_UHH + 0.1, { hR: [64, -92, 44, 1], hL: [-64, -92, 44, 1] }],
  [T_UHH + 0.45, { hR: [-24, -72, 27, 1], hL: [24, -66, 21, 1], pR: [0.7, -0.6, 0.4], pL: [-0.7, -0.6, 0.4], headR: 0.14, lean: -0.03,
                   hipR: -8, roll: 0.04, hipH: 189 }],
  [T_FORGOT + 0.1, { lean: -0.03, headP: 0.02 }],
  [T_FORGOT + 0.42, { lean: -0.07, headP: -0.06 }, 'out'],
  // hands on hips, then a sly nod
  [6.12, { hR: [30, 7, 2, 0], hL: [-30, 7, 2, 0], pR: [1, 0.1, -0.25], pL: [-1, 0.1, -0.25], headR: -0.08, lean: -0.02 }],
  [6.38, { headP: 0.13 }],
  [6.55, { headP: -0.02 }],
  // reaches into his back pocket...
  [T_POCKET + 0.22, { hL: [-24, -14, -21, 0], pL: [-0.9, 0.0, -0.45], twist: -0.16, lean: 0.02 }],
  [T_BILL_OUT, { hL: [-24, -16, -20, 0] }],
  // ...out comes a folded ten
  [T_BILL_OUT + 0.2, { hL: [-32, -62, 28, 1], pL: [-0.8, -0.8, -0.1], twist: 0 }, 'out'],
  [T_SNAP - 0.06, { hL: [-35, -50, 31, 1] }],
  [T_SNAP, { hL: [-36, -36, 42, 1] }, 'out'],
  [T_SNAP + 0.18, { hL: [-60, 38, 30, 1], pL: [-0.9, -0.3, 0.2], lean: -0.06, headR: -0.1, roll: 0.05, hipR: -9 }, 'out'],
  // "Forgetting this?"
  [T_THIS - 0.02, { hL: [-60, 36, 32, 1], lean: -0.05 }],
  [T_THIS + 0.13, { hL: [-16, 16, 118, 1], lean: 0.08, headP: 0.05, headR: -0.04 }, 'out'],
  [T_THIS + 0.32, { hL: [-52, 26, 64, 1], lean: 0.0, headP: 0.0 }],
  [T_SPIN, { hL: [-52, 26, 64, 1], hR: [30, 7, 2, 0], hipH: 189, lean: 0.0 }],
  // crouch, spin, gone
  [T_SPIN + 0.06, { hipH: 176, lean: 0.12, hL: [-22, -34, 40, 1], hR: [22, -92, 12, 1], pR: POLE_R, headP: 0.0, headR: 0, roll: 0, hipR: 0 }, 'out'],
]);

// ---------------------------------------------------------------- the chase
const RUN_A = buildRun({
  t0: T_LUNGE, x0: A0.x, first: 'L', feet0: { R: [standFoot(A0, 0, A_FEET.R)[0], standFoot(A0, 0, A_FEET.R)[2]], L: [standFoot(A0, 0, A_FEET.L)[0], standFoot(A0, 0, A_FEET.L)[2]] },
  vmax: 1450, tau: 0.3, tBrake: T_BRAKE, brakeDur: 0.85, vStop: 260, closeF: 6, standW: 30, phi0: 0.35, pushDist: 105,
  cad: v => 2.3 + v / 700, reach: v => 18 + 0.2 * v / (2.3 + v / 700), duty: v => lerp(1.25, 0.62, smooth(clamp((v - 250) / 900))),
  halfW: 11, lift: v => 30 + 95 * clamp(v / 1450), lane: t => -22 * smooth(prog(t, T_LUNGE, T_LUNGE + 1.2)),
});
const B_GO_FEET = { R: standFoot(B0, 2 * Math.PI, B_FEET_GO.R), L: standFoot(B0, 2 * Math.PI, B_FEET_GO.L) };
const RUN_B = buildRun({
  t0: T_ZIP, x0: B0.x, first: 'R', feet0: { R: [B_GO_FEET.R[0], B_GO_FEET.R[2]], L: [B_GO_FEET.L[0], B_GO_FEET.L[2]] },
  vmax: 2650, tau: 0.13, tBrake: null, phi0: 0.55, pushDist: 80, lift0: 0,
  cad: v => 3.4 + v / 640, reach: v => 20 + 0.18 * v / (3.4 + v / 640), duty: v => lerp(1.0, 0.6, smooth(clamp(v / 900))),
  halfW: 10, lift: v => 45 + 115 * clamp(v / 2650), lane: t => 75 * smooth(prog(t, T_ZIP, T_ZIP + 1.0)),
});
const X_STOP = RUN_A.xStop;

function runUpper(R, t, st) {
  const v = runV(R, t), vn = clamp(v / R.o.vmax), acc = runAcc(R, t), phi = runPhi(R, t);
  const bob = st.bob * Math.min(1, vn * 1.6) * Math.cos(2 * Math.PI * (phi - 0.32));
  const sw = s => runArm(R, t, s) * Math.min(1, 0.25 + vn);
  const ofs = R.o.first === 'R' ? 1 : 0, tw = Math.sin(Math.PI * (phi - ofs - 0.5));
  return {
    x: runX(R, t), z: R.o.lane(t), v, vn, phi, sR: sw('R'), sL: sw('L'),
    hipH: st.hipH - st.crouch * vn - bob, lean: st.lean0 + st.leanV * vn + clamp(acc / 7000, -0.3, 0.35) * st.leanA,
    curl: st.curl * vn, headP: -(st.lean0 + st.leanV * vn) * 0.55, ptw: -0.13 * tw * vn, twist: 0.24 * tw * vn,
  };
}
const RUN_STYLE_A = { hipH: 188, crouch: 9, bob: 7, lean0: 0.12, leanV: 0.2, leanA: 0.6, curl: 0.05, arm: 1 };
const RUN_STYLE_B = { hipH: 187, crouch: 13, bob: 8, lean0: 0.2, leanV: 0.32, leanA: 0.5, curl: 0.08, arm: 1.25 };
// pumping arms: hand forward/up in front of the chest, back past the hip, elbows bent
function pumpHand(s, a, big = 1) {
  const sg = s === 'R' ? 1 : -1;
  return [sg * (13 - 4 * a), -72 + 30 * a * big, 64 * a * big, 1];
}
const pumpPole = s => [(s === 'R' ? 1 : -1) * 0.25, -0.35, -1];

// ---------------------------------------------------------------- poses
function addIdle(k, t, who, seed) {
  k.curl += 0.012 * Math.sin(t * 2 * Math.PI * 0.27 + seed);
  k.hipH += 0.7 * Math.sin(t * 2 * Math.PI * 0.27 + seed + 1.5);
  k.hipR += 2.2 * noise1(t * 0.55, seed);
  k.roll += 0.008 * noise1(t * 0.5, seed + 3);
  const tb = talkBob(who, t), ta = talkAmp(who, t);
  k.headP += 0.07 * tb; k.lean += 0.02 * ta; k.hipH -= 1.2 * tb;
}
// heaving breaths while he is bent over (+1 = lungs full); the panting sounds follow the same curve
const pantBreath = t => Math.sin(2 * Math.PI * (2.35 * (t - T_PANT) - 0.12 * (t - T_PANT) * (t - T_PANT))) * decay(t, T_PANT - 0.2, 2.2) * win(t, T_PANT - 0.2, T_FRUST + 0.25, 0.15);
function poseA(t) {
  const k = sample(KA, t);
  addIdle(k, t, 'A', 1);
  if (t > T_UHH + 0.42 && t < T_FORGOT - 0.02) {   // scratching
    const w = win(t, T_UHH + 0.42, T_FORGOT - 0.02, 0.08), ph = (t - T_UHH) * 2 * Math.PI * 6.5;
    k.hR = [k.hR[0] + 3 * w * Math.sin(ph * 0.5), k.hR[1] + 5 * w * Math.sin(ph), k.hR[2] + 6 * w * Math.cos(ph), k.hR[3]];
  }
  if (t > T_REALIZE && t < T_LUNGE + 0.2) {          // fists trembling
    const w = win(t, T_REALIZE + 0.1, T_LUNGE + 0.2, 0.1);
    k.hR = [k.hR[0], k.hR[1] + 2.2 * w * Math.sin(t * 90), k.hR[2], 1]; k.hL = [k.hL[0], k.hL[1] + 2.2 * w * Math.sin(t * 83 + 1), k.hL[2], 1];
  }
  const P = Object.assign({ x: A0.x, z: A0.z, ptw: 0, kneeOut: 0.18 }, k);
  P.footR = standFoot(A0, 0, A_FEET.R); P.footL = standFoot(A0, 0, A_FEET.L);
  if (t < T_LUNGE) return P;
  // running (blend in the upper body over the lunge)
  const U = runUpper(RUN_A, t, RUN_STYLE_A), b = E.inOut(prog(t, T_LUNGE, T_LUNGE + 0.22));
  P.x = U.x; P.z = U.z; P.footR = runFoot(RUN_A, 'R', t).p; P.footL = runFoot(RUN_A, 'L', t).p;
  P.hipH = lerp(P.hipH, U.hipH, b); P.lean = lerp(P.lean, U.lean, b); P.curl = lerp(P.curl, U.curl, b); P.headP = lerp(P.headP, U.headP, b);
  P.th = lerp(P.th, 0, b); P.ptw = U.ptw * b; P.twist = U.twist * b; P.hipR = lerp(P.hipR, 0, b); P.roll = lerp(P.roll, 0, b); P.hipF = lerp(P.hipF, 6, b);
  const reach = win(t, T_LUNGE, T_LUNGE + 0.55, 0.25, 0.1);   // grabs at the air where B was
  for (const s of ['R', 'L']) {
    let h = pumpHand(s, s === 'R' ? U.sR : U.sL);
    if (s === 'R') h = h.map((v, i) => lerp(v, [6, 30, 158, 1][i], reach));
    P['h' + s] = P['h' + s].map((v, i) => lerp(v, h[i], b));
    P['p' + s] = P['p' + s].map((v, i) => lerp(v, pumpPole(s)[i], b));
  }
  if (t < T_PANT - 0.35) return P;
  // stopped: hands on knees, panting, then shakes a fist at where B went
  const p = sample(KP, t), bb = E.inOut(prog(t, T_PANT - 0.35, T_PANT + 0.05));
  const breath = pantBreath(t);
  for (const f of ['lean', 'curl', 'hipH', 'hipF', 'headP']) P[f] = lerp(P[f], p[f], bb);
  P.curl += 0.05 * breath; P.hipH += 2.4 * breath; P.headP -= 0.05 * breath; P.lean += 0.02 * breath;
  P.ptw *= 1 - bb; P.twist *= 1 - bb;
  for (const s of ['R', 'L']) {
    P['h' + s] = P['h' + s].map((v, i) => lerp(v, p['h' + s][i], bb)); P['p' + s] = P['p' + s].map((v, i) => lerp(v, p['p' + s][i], bb));
    P['k' + s] = [0, 14, 9, p.kw * bb];
  }
  if (t > T_FRUST + 0.4) {   // fist shake
    const w = win(t, T_FRUST + 0.4, DUR + 1, 0.06);
    P.hR = [P.hR[0] + 3 * w * Math.sin(t * 52), P.hR[1] + 8 * w * Math.sin(t * 52), P.hR[2] + 4 * w * Math.cos(t * 52), 1];
    P.headP += 0.05 * w * Math.sin(t * 52 + 0.6);
  }
  P.fiR = 0;
  return P;
}

const SPIN0 = T_SPIN + 0.06, SPIN1 = T_ZIP - 0.005;
function poseB(t) {
  const k = sample(KB, t);
  addIdle(k, t, 'B', 4);
  if (t > T_POCKET + 0.2 && t < T_BILL_OUT) {        // digging in the pocket
    const w = win(t, T_POCKET + 0.2, T_BILL_OUT, 0.05);
    k.hL = [k.hL[0] + 2 * w * Math.sin(t * 60), k.hL[1] + 3 * w * Math.sin(t * 47), k.hL[2], k.hL[3]];
  }
  if (t > T_THIS + 0.3 && t < T_SPIN + 0.02) {       // taunting wave
    const w = win(t, T_THIS + 0.3, T_SPIN + 0.02, 0.12);
    k.hL = [k.hL[0] + 15 * w * Math.sin((t - T_THIS - 0.3) * 2 * Math.PI * 3.1), k.hL[1] + 4 * w * Math.sin((t - T_THIS) * 2 * Math.PI * 6.2), k.hL[2], 1];
    k.headR += 0.06 * w * Math.sin((t - T_THIS - 0.3) * 2 * Math.PI * 3.1);
  }
  const P = Object.assign({ x: B0.x, z: B0.z, th: B0.th, kneeOut: 0.18 }, k);
  // spin on the spot (a little hop), then run
  const u = E.inOut(prog(t, SPIN0, SPIN1)), hop = 13 * Math.sin(Math.PI * prog(t, SPIN0, SPIN1));
  P.th = Math.PI + Math.PI * u;
  const lf = s => { const a = B_FEET[s], b2 = B_FEET_GO[s]; return [lerp(a[0], b2[0], u), lerp(a[1], b2[1], u)]; };
  P.footR = standFoot(B0, P.th, lf('R')); P.footL = standFoot(B0, P.th, lf('L'));
  P.footR[1] += hop; P.footL[1] += hop; P.hipH += hop;
  if (t < T_ZIP) return P;
  const U = runUpper(RUN_B, t, RUN_STYLE_B), b = E.out(prog(t, T_ZIP, T_ZIP + 0.12));
  P.th = 0; P.x = U.x; P.z = U.z; P.footR = runFoot(RUN_B, 'R', t).p; P.footL = runFoot(RUN_B, 'L', t).p;
  P.hipH = lerp(P.hipH, U.hipH, b); P.lean = lerp(P.lean, U.lean, b); P.curl = lerp(P.curl, U.curl, b); P.headP = lerp(P.headP, U.headP, b);
  P.ptw = U.ptw * b; P.twist = U.twist * b; P.hipF = lerp(P.hipF, 8, b);
  for (const s of ['R', 'L']) {
    const h = pumpHand(s, s === 'R' ? U.sR : U.sL, RUN_STYLE_B.arm);
    P['h' + s] = P['h' + s].map((v, i) => lerp(v, h[i], b));
    P['p' + s] = P['p' + s].map((v, i) => lerp(v, pumpPole(s)[i], b));
  }
  return P;
}

// ---------------------------------------------------------------- the ten dollar bill (in B's left hand)
function billState(t) {
  if (t < T_BILL_OUT - 0.02) return null;
  return {
    fold: 1 - E.out(prog(t, T_SNAP - 0.035, T_SNAP + 0.05)),
    show: E.inOut(prog(t, T_SNAP - 0.05, T_SNAP + 0.2)) * (1 - E.inOut(prog(t, T_SPIN, T_SPIN + 0.1))),
    run: E.inOut(prog(t, T_SPIN, T_ZIP + 0.1)),
    wig: t > T_FORGETTING && t < T_THIS ? 0.17 * Math.sin((t - T_FORGETTING) * 2 * Math.PI * 4.6) * win(t, T_FORGETTING, T_THIS, 0.08) : 0,
    wave: t > T_THIS + 0.3 && t < T_SPIN ? 0.22 * Math.sin((t - T_THIS - 0.3) * 2 * Math.PI * 3.1 - 0.6) * win(t, T_THIS + 0.3, T_SPIN, 0.12) : 0,
    flap: t > T_ZIP ? Math.sin(t * 41) * 0.5 + Math.sin(t * 67 + 1) * 0.25 : 0,
  };
}
