'use strict';
/* ---------------------------------------------------------------- the cast
   A  the near guy (on the -z side): does the talking, pays.     B  the far guy (+z side): nods.
   S  Sonic: skids in from +x, takes both chili dogs, gone.
   The guys stroll toward +x and stop where the stroll ends (A at x 0, B at x 14); later they turn round and walk off
   toward -x. Units: the guys are ~415 tall. */
const REST_R = [19, -160, 10, 1], REST_L = [-19, -160, 10, 1], POLE_R = [0.55, -0.25, -1], POLE_L = [-0.55, -0.25, -1];
const NOFD = [0, 0, 1, 0];
const HIPS_R = [30, 7, 2, 0], HIPS_L = [-30, 7, 2, 0], HIPPOLE_R = [1, 0.1, -0.25], HIPPOLE_L = [-1, 0.1, -0.25];
const HOLD_R = [16, -96, 40, 1], BITE_R = [4, 40, 66, 1], CHOMP_R = [4, 38, 57, 1];   // the chili dog: at the belly, at the mouth
const POLE_HOLD = [0.6, -0.5, -0.6], POLE_BITE = [0.7, -0.7, -0.1];
const DOG_HOLD = [-0.45, 0.25, 0.86], DOG_BITE = [-0.12, 0.06, -1];                // dog direction (chest frame), fist -> far end
const LOOK_R = [14, -46, 52, 1];                                                      // empty hand held up to look at
const angTo = (from, to) => Math.atan2(to[1] - from[1], to[0] - from[0]);
const mixArr = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
const swingHand = (s, a, k = 1) => [(s === 'R' ? 1 : -1) * 20, -158 + 8 * Math.abs(a) * k, 34 * a * k, 1];
function baseKeys(extra) {
  return Object.assign({ hipH: 189, hipF: 0, hipR: 0, lean: 0.03, roll: 0, roll2: 0, twist: 0, curl: 0.03, ptw: 0, headP: 0.03, headR: 0, headY: 0,
    hR: REST_R, hL: REST_L, pR: POLE_R, pL: POLE_L, fiR: 0, fiL: 0, fdR: NOFD, fdL: NOFD }, extra);
}
function addIdle(k, t, who, seed, amt = 1) {
  k.curl += 0.012 * amt * Math.sin(t * 2 * Math.PI * 0.27 + seed);
  k.hipH += 0.7 * amt * Math.sin(t * 2 * Math.PI * 0.27 + seed + 1.5);
  k.hipR += 2.2 * amt * noise1(t * 0.55, seed);
  k.roll += 0.008 * amt * noise1(t * 0.5, seed + 3);
  if (who) { const tb = talkBob(who, t), ta = talkAmp(who, t); k.headP += 0.07 * tb; k.lean += 0.02 * ta; k.hipH -= 1.2 * tb; }
}
// a walk blended into a pose: position, feet, bob, arm swing
function applyWalk(P, W, t, st) {
  const v = walkV(W, t), vn = clamp(v / W.o.vmax), phi = walkPhi(W, t), pos = walkPos(W, t);
  P.x = pos[0]; P.z = pos[1]; P.th = W.th;
  P.footR = walkFoot(W, 'R', t).p; P.footL = walkFoot(W, 'L', t).p;
  const ofs = W.o.first === 'R' ? 1 : 0, sw = Math.sin(Math.PI * (phi - ofs - 0.5));
  P.hipH += -st.bob * vn * Math.cos(2 * Math.PI * (phi - 0.3)) - st.crouch * vn;
  P.lean += st.lean * vn + clamp(walkAcc(W, t) / 6000, -0.25, 0.3) * 0.5;
  P.roll += st.sway * vn * sw; P.hipR += st.hipSide * vn * sw; P.ptw += st.twist * vn * sw; P.twist -= st.twist * 0.8 * vn * sw;
  return { vn, sR: walkArm(W, t, 'R') * Math.min(1, 0.2 + vn), sL: walkArm(W, t, 'L') * Math.min(1, 0.2 + vn) };
}

// ---------------------------------------------------------------- the walks
const LP = { R: [13, 2], L: [-13, -2] };
const A_END = [0, -50], B_END = [44, 50];          // B a step ahead, so the two of them don't hide each other
const WALK_STYLE = { bob: 3.5, crouch: 1.5, lean: 0.03, sway: 0.05, hipSide: 4, twist: 0.12 };
function walkOpts(t0, p0, p1, vmax, ta, td, first, phi0) {
  const f = standFeet(p0[0], p0[1], angTo(p0, p1), LP);
  return { t0, p0, p1, vmax, ta, td, first, phi0, feet0: { R: footXZ(f.R), L: footXZ(f.L) },
    cad: v => 1.55 + v / 330, reach: v => 14 + 0.2 * v / (1.55 + v / 330), duty: v => 0.62, halfW: 8, standW: 13, lift: v => 15 + 20 * clamp(v / 300) };
}
// the stroll: already under way when the clip starts, slowing to a stop once the dogs are gone
const T1_A = 4.15, T1_B = 4.12;
const DA = (T1_A + 1.6 - (0.5 + 0.85) / 2) * 235, DB = (T1_B + 1.55 - (0.5 + 0.8) / 2) * 232;
const W_A1 = buildWalk(walkOpts(-1.6, [A_END[0] - DA, A_END[1]], A_END, 235, 0.5, 0.85, 'R', 0.3));
const W_B1 = buildWalk(walkOpts(-1.55, [B_END[0] - DB, B_END[1]], B_END, 232, 0.5, 0.8, 'L', 0.1));
// ...and off the other way at the end
const TURN_D = 0.38, T_AWAY_A = T_TURN + TURN_D, T_TURN_B = T_TURN + 0.05, T_AWAY_B = T_TURN_B + TURN_D;
const W_A2 = buildWalk(walkOpts(T_AWAY_A, A_END, [A_END[0] - 1700, A_END[1]], 240, 0.45, 0.6, 'L', 0.35));
const W_B2 = buildWalk(walkOpts(T_AWAY_B, B_END, [B_END[0] - 1700, B_END[1]], 236, 0.45, 0.6, 'R', 0.1));
const TH_A = 0.4, TH_B = -0.44;                                   // turned toward each other while they talk

// ---------------------------------------------------------------- A
const KA = makeTracks([
  [0, baseKeys({ th: 0, hR: HOLD_R, pR: POLE_HOLD, dogD: DOG_HOLD })],
  // the first bite: up it goes
  [T_RAISE_A, { hR: HOLD_R }],
  [T_RAISE_A + 0.52, { hR: BITE_R, pR: POLE_BITE, dogD: DOG_BITE, headP: 0.1, curl: 0.06 }, 'inOut'],
  // a blue blur skids up: frozen mid-bite, rocked back a little
  [T_STOP - 0.1, { lean: 0.03 }],
  [T_STOP + 0.14, { lean: -0.07, headP: 0.0 }, 'out'],
  // chomps down on nothing
  [T_CHOMP_A - 0.07, { headP: 0.0, hR: BITE_R }],
  [T_CHOMP_A, { headP: 0.26, hR: CHOMP_R }, 'in2'],
  [T_CHOMP_A + 0.12, { headP: 0.07 }, 'out'],
  // the blast of dust as he takes off
  [T_GO + 0.1, { lean: -0.07 }],
  [T_GO + 0.24, { lean: -0.15, hR: [6, 44, 44, 1], hL: [-24, -78, 44, 1], pL: [-0.6, -0.6, -0.4], headP: -0.08 }, 'out'],
  [T_GO + 0.5, { lean: 0.0, headP: 0.05 }],
  // ...where's my...
  [T_GO + 0.56, {}],
  [T_GO + 0.84, { hR: LOOK_R, pR: POLE_HOLD, headP: 0.44, curl: 0.12, hL: REST_L, pL: POLE_L }, 'inOut'],
  // looks at B
  [T_HOW - 0.28, {}],
  [T_HOW - 0.08, { th: TH_A, headP: 0.04, curl: 0.03 }, 'inOut'],
  // "How did he-": points after him, then the hands come up
  [T_HOW - 0.04, { hR: LOOK_R }],
  [T_HOW + 0.17, { hR: [26, 36, 150, 1], fiR: 1, pR: [0.6, -0.8, 0], th: 0.1, lean: 0.06 }, 'out'],
  [T_HE - 0.04, {}],
  [T_HE + 0.14, { hR: [58, -78, 40, 1], hL: [-58, -78, 40, 1], fiR: 0, pR: [0.6, -1, -0.5], pL: [-0.6, -1, -0.5], th: 0.34, headR: 0.12, lean: 0.02 }, 'out'],
  [T_HOW + 0.82, { hR: [60, -80, 42, 1], hL: [-60, -80, 42, 1] }],
  // ...sigh
  [T_HOW + 1.2, { hR: REST_R, hL: REST_L, pR: POLE_R, pL: POLE_L, headR: 0, headP: 0.2, curl: 0.12, hipH: 187 }, 'inOut'],
  // the debit card, from his back pocket
  [T_POCKET, {}],
  [T_POCKET + 0.24, { hR: [24, -14, -22, 0], pR: [0.9, 0, -0.45], twist: 0.14, headP: 0.12 }],
  [T_CARD, { hR: [24, -16, -21, 0] }],
  [T_CARD + 0.32, { hR: [24, 2, 62, 1], pR: [0.7, -0.7, -0.3], twist: 0, headP: 0.06, curl: 0.03, hipH: 189, th: TH_A }, 'out'],
  // "Let's just get McDonald's."
  [T_MCD - 0.1, { hR: [24, 4, 62, 1] }],
  [T_MCD + 0.12, { hR: [28, 20, 68, 1], headR: -0.1, lean: 0.05 }, 'out'],
  [T_MCD + 0.6, { hR: [26, 8, 64, 1], lean: 0.03 }],
  // puts it away
  [T_PUT, {}],
  [T_PUT + 0.25, { hR: [24, -14, -22, 0], pR: [0.9, 0, -0.45] }],
  [T_PUT + 0.44, { hR: REST_R, pR: POLE_R, headR: 0, headP: 0.03 }],
  // turns round
  [T_TURN, { th: TH_A }],
  [T_AWAY_A, { th: Math.PI }, 'inOut'],
]);

// ---------------------------------------------------------------- B
const KB = makeTracks([
  [0, baseKeys({ th: 0, hR: HOLD_R, pR: POLE_HOLD, dogD: DOG_HOLD })],
  [T_RAISE_B, { hR: HOLD_R }],
  [T_RAISE_B + 0.52, { hR: BITE_R, pR: POLE_BITE, dogD: DOG_BITE, headP: 0.1, curl: 0.06 }, 'inOut'],
  [T_STOP - 0.05, { lean: 0.03 }],
  [T_STOP + 0.16, { lean: -0.06, headP: 0.0 }, 'out'],
  [T_CHOMP_B - 0.07, { headP: 0.0, hR: BITE_R }],
  [T_CHOMP_B, { headP: 0.26, hR: CHOMP_R }, 'in2'],
  [T_CHOMP_B + 0.12, { headP: 0.07 }, 'out'],
  [T_GO + 0.12, { lean: -0.06 }],
  [T_GO + 0.27, { lean: -0.16, hR: [8, 44, 46, 1], hL: [-22, -60, 50, 1], pL: [-0.6, -0.6, -0.4], headP: -0.1 }, 'out'],
  [T_GO + 0.52, { lean: 0.0, headP: 0.05 }],
  [T_GO + 0.62, {}],
  [T_GO + 0.9, { hR: LOOK_R, pR: POLE_HOLD, headP: 0.44, curl: 0.12, hL: REST_L, pL: POLE_L }, 'inOut'],
  [T_HOW - 0.24, {}],
  [T_HOW - 0.04, { th: TH_B, headP: 0.04, curl: 0.03 }, 'inOut'],
  // both hands on his head
  [T_HOW + 0.17, {}],
  [T_HOW + 0.49, { hR: [20, 78, 8, 1], hL: [-20, 78, 8, 1], pR: [1, 0.25, 0.1], pL: [-1, 0.25, 0.1], headP: -0.06, lean: -0.04, th: -0.2 }, 'out'],
  [T_HOW + 1.25, { hR: [20, 76, 8, 1], hL: [-20, 76, 8, 1] }],
  [T_HOW + 1.67, { hR: REST_R, hL: REST_L, pR: POLE_R, pL: POLE_L, headP: 0.05, lean: 0.02, th: TH_B }, 'inOut'],
  // eyes on the card
  [T_CARD + 0.2, {}],
  [T_CARD + 0.5, { headP: 0.16, lean: 0.04 }],
  // two nods
  [T_NOD, { headP: 0.06 }],
  [T_NOD + 0.13, { headP: 0.36, lean: 0.06 }, 'inOut'],
  [T_NOD + 0.27, { headP: 0.02, lean: 0.03 }, 'inOut'],
  [T_NOD + 0.41, { headP: 0.34, lean: 0.06 }, 'inOut'],
  [T_NOD + 0.6, { headP: 0.04, lean: 0.03 }, 'inOut'],
  [T_TURN_B, { th: TH_B }],
  [T_AWAY_B, { th: -Math.PI }, 'inOut'],
]);

// ---------------------------------------------------------------- the guys' poses
function standAt(P, at, t, tTurn) {   // standing where the stroll ended, feet pivoting with the heading (little steps on the turn)
  P.x = at[0]; P.z = at[1];
  const fs = standFeet(at[0], at[1], P.th, LP); P.footR = fs.R; P.footL = fs.L;
  const u = prog(t, tTurn, tTurn + TURN_D);
  if (u > 0 && u < 1) { P.footR[1] += 7 * bump(u, 0.0, 0.55); P.footL[1] += 7 * bump(u, 0.42, 0.58); }
}
function poseGuy(t, K, who, seed, W1, W2, at, tTurn, dogHand) {
  const k = sample(K, t);
  addIdle(k, t, who, seed);
  const P = Object.assign({ kneeOut: 0.18 }, k);
  if (t < W1.t1 + 0.1) {
    const sw = applyWalk(P, W1, t, WALK_STYLE), wl = win(t, W1.o.t0, W1.t1 + 0.1, 0.25, 0.15);
    P.hL = mixArr(P.hL, swingHand('L', sw.sL, 0.6), wl * 0.9);
    if (t > T_GRAB + 0.9) P.hR = mixArr(P.hR, swingHand('R', sw.sR, 0.6), wl * 0.9);
    else P.hR = [P.hR[0], P.hR[1] + 2.5 * sw.vn * Math.sin(2 * Math.PI * walkPhi(W1, t) * 2), P.hR[2], P.hR[3]];   // the dog rides the walk
    P.th = k.th;
  } else if (t < W2.o.t0) {
    standAt(P, at, t, tTurn);
  } else {
    const sw = applyWalk(P, W2, t, WALK_STYLE), wl = win(t, W2.o.t0, 99, 0.3, 0.3);
    P.hL = mixArr(P.hL, swingHand('L', sw.sL, 0.7), wl * 0.9); P.hR = mixArr(P.hR, swingHand('R', sw.sR, 0.7), wl * 0.9);
  }
  return P;
}
const poseA = t => poseGuy(t, KA, 'A', 1, W_A1, W_A2, A_END, T_TURN);
const poseB = t => poseGuy(t, KB, 'B', 4, W_B1, W_B2, B_END, T_TURN_B);

// a chili dog in a fist: where it sits and which way it points (world)
function dogInHand(J, dogD) { return { grip: J.handR, dir: dirIn(J.F.ch, dogD) }; }
const DOG_LEN = 50;
const dogCentre = d => v3.madd(d.grip, d.dir, 0.2 * DOG_LEN);

// ---------------------------------------------------------------- Sonic: his own little rig (world units; ~250 tall with the ears)
const SRIG = { SPL: 28, SPU: 30, NECK: 4, HR: 31, UP: 33, FO: 33, TH: 44, SH: 44, R: 4, RT: 10, SHO: 7, HAND: 9.6, FING: 11 };
const ANKLE = 9;                                    // his ankles ride this high in the big shoes
const S_STOP = [185, 0], SX_FAR = 2700;
const DOGS_AT_GRAB = { A: dogCentre(dogInHand(solve(poseA(T_GRAB)), sample(KA, T_GRAB).dogD)), B: dogCentre(dogInHand(solve(poseB(T_GRAB)), sample(KB, T_GRAB).dogD)) };
const GRAB_MID = v3.lerp(DOGS_AT_GRAB.A, DOGS_AT_GRAB.B, 0.5);
const S_REST_R = [8, -62, 4, 1], S_REST_L = [-8, -62, 4, 1];
const SRUN = { hipH: 88, lean: 0.62, curl: 0.12, headP: -0.45, hR: [7, -44, -26, 1], hL: [-7, -44, -26, 1], pR: [0.3, 0.5, -1], pL: [-0.3, 0.5, -1], wheel: 1 };
const KS = makeTracks([
  [0, Object.assign({ hipF: 0, hipR: 0, roll: 0, roll2: 0, twist: 0, ptw: 0, headR: 0, headY: 0, fiR: 0, fiL: 0, fdR: NOFD, fdL: NOFD,
                      hw: 0, fR: [6, 3], fL: [-6, -3], tuck: 0 }, SRUN)],
  // skid: leaning back on the front foot, arms out
  [T_SKID, {}],
  [T_SKID + 0.05, { wheel: 0, lean: -0.36, hipH: 80, hipF: -7, headP: 0.32, curl: 0.04, hR: [13, -14, 22, 1], hL: [-14, -2, 19, 1],
                    pR: [0.8, -0.6, -0.2], pL: [-0.8, -0.6, -0.2], fR: [7, -10], fL: [-7, 24] }, 'out'],
  // stops: hand on the hip, finger up for the wag
  [T_STOP, { lean: -0.3, hipH: 84 }],
  [T_STOP + 0.14, { lean: 0.02, hipH: 92, hipF: 0, roll: 0.06, hipR: 3, headP: 0.06, headR: -0.08, curl: 0.03,
                    hR: [17, 3, -1, 0], pR: [1, 0.1, -0.25], hL: [-28, 12, 26, 1], pL: [-0.8, -0.5, 0.2], fiL: 1, fdL: [0, 1, 0.15, 1], fR: [12, 3], fL: [-12, -3] }, 'out'],
  // the snatch: a leap at their faces, a dog in each hand
  [T_DART - 0.02, { lean: 0.02, roll: 0.06 }],
  [T_GRAB, { lean: 0.7, hipH: 88, roll: 0, hipR: 0, headP: -0.3, curl: 0.14, fiL: 0, fdL: NOFD, hw: 1, pR: [0.7, -0.6, -0.3], pL: [-0.7, -0.6, -0.3],
             fR: [9, 6], fL: [-9, -4], tuck: 1 }, 'out2'],
  [T_BACK, { lean: 0.08, hipH: 90, headP: 0.0, curl: 0.04, hw: 0, hR: [46, 30, 8, 1], hL: [-46, 30, 8, 1], pR: [1, -0.2, -0.1], pL: [-1, -0.2, -0.1],
             fR: [12, 3], fL: [-12, -3], tuck: 0 }, 'in2'],
  // both dogs held up
  [T_BACK + 0.08, { hipH: 91, lean: -0.04 }, 'out'],
  [T_SPIN - 0.02, { hipH: 92 }],
  // spins round, crouches, gone
  [T_REV, { hR: [30, 8, 16, 1], hL: [-30, 8, 16, 1], fR: [7, -16], fL: [-7, 13] }],
  [T_GO, { lean: 0.74, hipH: 75, curl: 0.2, headP: -0.52, hR: [7, -38, -21, 1], hL: [-7, -38, -21, 1], pR: [0.3, 0.5, -1], pL: [-0.3, 0.5, -1] }, 'out'],
  [T_GO + 0.06, SRUN],
]);
const S_SHOW = Math.PI + 1.0;   // showing off the dogs, turned out toward the wide camera
const sonicTh = t => t < T_BACK ? Math.PI : t < T_SPIN ? lerp(Math.PI, S_SHOW, E.inOut(prog(t, T_BACK, T_BACK + 0.12)))
  : t < T_REV ? lerp(S_SHOW, 2 * Math.PI, E.inOut(prog(t, T_SPIN, T_REV))) : 2 * Math.PI;
function sonicFeet(P, k, x, z, th, lift) {
  const fs = standFeet(x, z, th, { R: k.fR, L: k.fL }); P.footR = fs.R; P.footL = fs.L;
  P.footR[1] += ANKLE + lift + 20 * k.tuck; P.footL[1] += ANKLE + lift + 16 * k.tuck;
}
// where his root has to be on the leap so his shoulder ends up just in front of (and a little under) the two dogs
const GRAB = (() => {
  const k = sample(KS, T_GRAB), P = Object.assign({ x: 0, z: 0, th: Math.PI, kneeOut: 0.2 }, k);
  sonicFeet(P, k, 0, 0, Math.PI, 0);
  const J = solve(P, SRIG);
  return { x: GRAB_MID[0] + 34 - J.sh[0], lift: Math.max(0, GRAB_MID[1] - 24 - J.sh[1]) };
})();
const SPATH = [
  [T_SON_IN, [SX_FAR, 0]], [T_SKID, [330, 0], 'lin'], [T_STOP, [S_STOP[0], 0], 'out'],
  [T_DART, [S_STOP[0], 0]], [T_GRAB, [GRAB.x, GRAB.lift], 'out2'], [T_BACK, [S_STOP[0], 0], 'in2'],
  [T_GO, [S_STOP[0], 0]], [T_GO + 0.16, [SX_FAR, 0], 'in2'],
];
const sonicRoot = t => track(t, SPATH);
const sonicVisible = t => t > T_SON_IN - 0.01 && t < T_GO + 0.2;
function poseS(t) {
  const k = sample(KS, t), r = sonicRoot(t), x = r[0], z = S_STOP[1], lift = r[1], th = sonicTh(t);
  if (t > T_WAG && t < T_DART - 0.02) {   // tsk tsk tsk
    const w = win(t, T_WAG, T_DART - 0.02, 0.06), s = Math.sin(2 * Math.PI * WAG_HZ * (t - T_WAG));
    k.hL = [k.hL[0] + 4.5 * w * s, k.hL[1], k.hL[2], k.hL[3]]; k.fdL = [0.5 * w * s, 1, 0.15, 1]; k.headR += 0.07 * w * s;
  }
  if (t > T_BACK && t < T_SPIN) k.hipH += 3 * Math.sin(Math.PI * prog(t, T_BACK + 0.02, T_BACK + 0.16));   // a happy little hop
  const P = Object.assign({ x, z, th, kneeOut: 0.2 }, k);
  P.hipH += lift;
  sonicFeet(P, k, x, z, th, lift);
  if (k.hw > 0.001) { P.hRw = [...DOGS_AT_GRAB.B, k.hw]; P.hLw = [...DOGS_AT_GRAB.A, k.hw]; }   // his right takes B's dog, his left A's
  return { P, x, z, lift, wheel: k.wheel, th };
}
// dogs: in the guys' hands until the grab, then in Sonic's fists
const dogWith = (who, t) => t < T_GRAB ? who : (t < T_GO + 0.2 ? 'S' : null);
