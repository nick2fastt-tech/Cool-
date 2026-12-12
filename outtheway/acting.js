'use strict';
/* ---------------------------------------------------------------- the cast
   A  stands in the middle of the second lane (x = A_X), turned three-quarters to us and toward the right (where B's car
      stops), head down in his phone, both hands on it.
   B  drives in from the right in the same lane, brakes hard and stops with his front bumper a couple of steps from A.
      Gets out of the driver's door (on our side: his car faces left), stands at it, leans back in for a bag of gummy
      bears, shuts the door, throws them at A three handfuls at a time.
   Units: the guys are ~415 tall; the car is 1100 long and 362 high, its near side 205 in front of its lane centre. */
const REST_R = [19, -160, 10, 1], REST_L = [-19, -160, 10, 1], POLE_R = [0.55, -0.25, -1], POLE_L = [-0.55, -0.25, -1];
const NOFD = [0, 0, 1, 0];
const mixArr = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
function baseKeys(extra) {
  return Object.assign({ hipH: 189, hipF: 0, hipR: 0, lean: 0.03, roll: 0, roll2: 0, twist: 0, curl: 0.03, ptw: 0, headP: 0.03, headR: 0, headY: 0,
    hR: REST_R, hL: REST_L, pR: POLE_R, pL: POLE_L, fiR: 0, fiL: 0, fdR: NOFD, fdL: NOFD }, extra);
}
function addIdle(k, t, who, seed, amt = 1) {
  k.curl += 0.012 * amt * Math.sin(t * TAU * 0.27 + seed);
  k.hipH += 0.7 * amt * Math.sin(t * TAU * 0.27 + seed + 1.5);
  k.hipR += 2.2 * amt * noise1(t * 0.55, seed);
  k.roll += 0.008 * amt * noise1(t * 0.5, seed + 3);
  if (who) { const tb = talkBob(who, t), ta = talkAmp(who, t); k.headP += 0.07 * tb; k.lean += 0.02 * ta; k.hipH -= 1.2 * tb; }
}
// a foot stepping from a to b between t0 and t1 (y lerps too, plus an arc of `lift`)
function stepTo(t, a, b, t0, t1, lift) {
  if (t <= t0) return a.slice(); if (t >= t1) return b.slice();
  const u = (t - t0) / (t1 - t0), h = E.inOut(u);
  return [lerp(a[0], b[0], h), lerp(a[1], b[1], h) + lift * Math.sin(PI * Math.pow(u, 0.8)), lerp(a[2], b[2], h)];
}
function footChain(t, start, steps) {   // steps: [[t0, t1, to, lift], ...] in order
  let p = start;
  for (const [t0, t1, to, lift] of steps) { if (t < t1) return stepTo(t, p, to, t0, t1, lift); p = to; }
  return p.slice();
}
const wT = (k, w, end = false) => wordT(k, w, 0, end);

// ---------------------------------------------------------------- B's car
const B_COL = [46, 106, 196];
const XF_STOP = A_X + 230, D_BRAKE = 2690, V_B0 = 2 * D_BRAKE / (T_STOP - T_BRAKE);
function carBX(t) {
  if (t < T_BRAKE) return XF_STOP + D_BRAKE + V_B0 * (T_BRAKE - t);
  if (t < T_STOP) { const u = (t - T_BRAKE) / (T_STOP - T_BRAKE); return XF_STOP + D_BRAKE * (1 - u) * (1 - u); }
  return XF_STOP;
}
function doorAng(t) {
  const o = 1.2 * E.outBack(prog(t, T_DOOR0, T_DOOR1));
  return Math.max(0, o * (1 - E.in2(prog(t, T_SLAM - 0.16, T_SLAM))));
}
function carB(t) {
  const xF = carBX(t), brake = t > T_BRAKE && t < T_STOP ? smooth(prog(t, T_BRAKE, T_BRAKE + 0.2)) : 0;
  let pitch = 0.024 * brake + (t >= T_STOP ? 0.024 * Math.exp(-(t - T_STOP) / 0.2) * Math.cos(TAU * 1.9 * (t - T_STOP)) : 0);
  pitch += 0.006 * decay(t, T_SLAM, 0.1) * Math.sin(TAU * 11 * (t - T_SLAM)) + 0.005 * decay(t, T_HIT, 0.08) * Math.sin(TAU * 13 * (t - T_HIT));
  const lift = 3 * smooth(prog(t, T_UP0, T_UP1)) - 3 * win(t, T_IN0 + 0.2, T_OUT + 0.2, 0.2);   // (his weight off it, and back on)
  return { xF, dir: -1, z: LANE_Z, col: B_COL, pitch, lift, door: doorAng(t), wheelA: -xF / WHEEL_R, crack: t >= T_HIT ? t - T_HIT : -1 };
}
const ZSIDE = LANE_Z - CAR_HW;                              // the car's near side
const onCar = (t, s, y, dz = 0, door = false) => { const p = carWorld(carB(t), s, y, door); p[2] += dz; return p; };

// ---------------------------------------------------------------- B: the keys (x is along his car from its front bumper)
const BAG_HOLD = [6, -88, 46, 1];
const throwKeys = tr => [
  [tr - 0.28, { hL: [-4, -80, 46, 1], pL: [-0.6, -0.6, -0.4], lean: 0.02, twist: 0, headY: 0 }, 'inOut'],
  [tr - 0.13, { hL: [-50, 20, -30, 1], pL: [-0.5, -0.7, -0.5], lean: -0.08, twist: -0.3 }, 'inOut'],
  [tr, { hL: [-22, 20, 150, 1], pL: [-0.6, -0.6, 0.2], lean: 0.16, twist: 0.25 }, 'in2'],
  [tr + 0.11, { hL: [-20, -55, 110, 1], lean: 0.1, twist: 0.12 }, 'out'],
];
const KB = makeTracks([
  [0, baseKeys({ x: 600, z: LANE_Z - 90, th: PI, hipH: 112, lean: -0.16, curl: 0.08, headP: 0.08,
                 hR: [10, -90, 60, 1], hL: [-10, -90, 60, 1], pR: [0.5, -0.6, -0.4], pL: [-0.5, -0.6, -0.4] })],
  // swings his legs out, turning to us...
  [T_SWING1, { th: 1.5 * PI, z: LANE_Z - 160, x: 590, lean: 0.0, curl: 0.12, headP: 0.1, hR: [20, -130, 40, 1] }, 'inOut', T_SWING0],
  // ...and stands up out of it (a hand on the door pillar)
  [T_UP0 + 0.25, { lean: 0.5, curl: 0.15, headP: -0.2 }, 'inOut', T_UP0],
  [T_UP1, { hipH: 189, z: LANE_Z - 310, lean: 0.06, curl: 0.04, headP: 0.0, hR: REST_R, pL: [-0.9, -0.4, 0.1] }, 'inOut', T_UP0],
  // turns to A, an arm up on his door: "Bro, can you get out of the way?"
  [T_TURN1, { th: PI + 0.45, x: 560 }, 'inOut', T_TURN0],
  [LT.b1 + 0.08, { hR: [30, -62, 96, 1], pR: [0.6, -0.6, -0.3], headP: -0.04 }, 'out', LT.b1 - 0.2],
  [wT('b1', 'get'), { hR: [20, -100, 62, 1] }, 'inOut'],
  [wT('b1', 'out'), { hR: [42, -70, 100, 1] }, 'out'],
  [wT('b1', 'way'), { hR: [12, -96, 70, 1] }, 'sine'],
  [wT('b1', 'way', true) + 0.1, { hR: [36, -70, 100, 1] }, 'out'],
  [LT.a1 - 0.1, { hR: [20, -120, 40, 1] }, 'inOut'],
  // "No." ...unbelievable (hand to his forehead)
  [T_FED + 0.25, { headP: -0.3, hR: [8, 18, 48, 1], pR: [0.7, -0.4, -0.4], lean: -0.05 }, 'inOut', T_FED],
  // leans back into the car (over to the passenger seat)...
  [T_IN1, { x: 600, z: LANE_Z - 260, th: PI / 2, lean: 0.85, hipH: 172, curl: 0.25, headP: 0.25, hR: [10, -50, 150, 1], hL: [-14, -40, 150, 1], pR: [0.5, -0.7, -0.3], pL: [-0.5, -0.7, -0.3] }, 'inOut', T_IN0],
  [T_BAG, { hR: [18, -62, 135, 1] }, 'inOut'],
  // ...and comes out with the bag, a step back, shuts the door
  [T_OUT + 0.3, { x: 680, z: LANE_Z - 320, lean: 0.04, hipH: 189, curl: 0.03, headP: 0.02, th: PI + 0.45, hR: BAG_HOLD, pR: [0.6, -0.6, -0.5], hL: [-24, -150, 20, 1], pL: POLE_L }, 'inOut', T_OUT],
  [T_SLAM, { headY: 0.3 }, 'inOut', T_SLAM - 0.3],
  // three handfuls of gummy bears
  ...T_THROWS.flatMap(throwKeys),
  [T_THROWS[2] + 0.35, { hL: [-20, -150, 12, 1], pL: POLE_L, lean: 0.03, twist: 0 }, 'inOut'],
  // A: "Yo, I'm not moving bro, just drive in another lane."
  [11.5, { headR: 0.12 }, 'inOut'],
  [12.9, { lean: -0.06, headP: -0.1, headR: 0 }, 'inOut', 12.6],
  // B: "I am in another lane!" (points at the road under him) "I can't drive, bro!" (arms out)
  [13.35, { hL: [-35, -95, 88, 1], fiL: 1, fdL: [0, -0.7, 0.7, 1], pL: [-0.8, -0.4, -0.2], lean: 0.1, headP: 0.05 }, 'out', 13.1],
  [13.75, { hL: [-35, -112, 80, 1] }, 'sine'],
  [14.05, { hL: [-35, -95, 88, 1] }, 'sine'],
  [14.95, { hL: [-75, -40, 85, 1], fiL: 0, fdL: NOFD, hR: [62, -40, 85, 1], pL: [-0.9, -0.4, -0.1], pR: [0.9, -0.4, -0.1], lean: -0.04, headP: -0.08 }, 'out', 14.65],
  [16.2, { lean: 0.14, headP: 0.1, hL: [-70, -70, 80, 1], hR: [60, -70, 80, 1] }, 'out', 15.95],
  // the phone hits his windshield: jumps, stares at it, hands on his head, looks at A
  [T_HIT + 0.12, { hR: [32, -15, 42, 1], hL: [-32, -15, 42, 1], pR: [0.8, -0.5, -0.2], pL: [-0.8, -0.5, -0.2], lean: -0.12, headP: -0.12 }, 'out', T_HIT],
  [T_HIT + 0.5, { th: PI + 0.95, headP: 0.42, headY: 0.42, lean: 0.12, curl: 0.12 }, 'inOut', T_HIT + 0.15],
  [17.45, { hR: [26, 74, 4, 1], hL: [-26, 74, 4, 1], pR: [1, 0.45, -0.1], pL: [-1, 0.45, -0.1] }, 'inOut', 17.05],
  [17.8, { headP: -0.04, headY: 0, lean: 0.02, curl: 0.05 }, 'inOut', 17.45],
]);
// B's feet (x along the car): in the footwell, out onto the road, then a few steps about
const BFEET = {
  R: [[440, 46, LANE_Z - 74], [
    [T_SWING0 + 0.2, T_SWING0 + 0.5, [550, 0, LANE_Z - 305], 40], [T_TURN0, T_TURN0 + 0.22, [562, 0, LANE_Z - 297], 12],
    [T_IN0, T_IN0 + 0.22, [613, 0, LANE_Z - 250], 12], [T_OUT + 0.1, T_OUT + 0.34, [682, 0, LANE_Z - 307], 14]]],
  L: [[440, 46, LANE_Z - 106], [
    [T_SWING0 + 0.05, T_SWING0 + 0.35, [625, 0, LANE_Z - 312], 40], [T_TURN0 + 0.12, T_TURN0 + 0.34, [556, 0, LANE_Z - 323], 12],
    [T_IN0 + 0.1, T_IN0 + 0.32, [588, 0, LANE_Z - 266], 12], [T_OUT, T_OUT + 0.24, [678, 0, LANE_Z - 333], 14]]],
};
const B_OUT = t => t > T_UP0 + 0.2;                        // past the door sill (drawn in front of the car from here)
function poseB(t) {
  const k = sample(KB, t), car = carB(t), cx = car.xF;
  addIdle(k, t, 'B', 4, smooth(prog(t, T_UP0, T_UP1)));
  const P = Object.assign({ kneeOut: 0.15 }, k);
  P.x = cx + k.x; P.z = k.z; P.th = k.th;
  const seated = 1 - smooth(prog(t, T_UP0, T_UP1));
  P.hipH += car.lift * seated;
  const jolt = clamp(car.pitch / 0.024, -1.2, 1.2) * seated;    // thrown forward by the brakes, and back
  P.lean += 0.14 * jolt; P.headP += 0.12 * jolt;
  for (const s of ['R', 'L']) { const f = footChain(t, BFEET[s][0], BFEET[s][1]); P['foot' + s] = [cx + f[0], f[1] + (f[1] > 1 ? car.lift : 0), f[2]]; }
  // hands on things: the wheel, the door handle, the door pillar, the top of the open door, the door to shut it
  const W = (s, p, w) => { if (w > 0.001) { const o = P['h' + s + 'w']; P['h' + s + 'w'] = o && o[3] > 0 ? [...v3.lerp(o, p, w / (w + o[3])), Math.max(w, o[3])] : [...p, w]; } };
  W('R', onCar(t, 478, 250, LANE_Z - 72 - ZSIDE), 1 - smooth(prog(t, T_SWING0 - 0.1, T_SWING0 + 0.1)));
  W('L', onCar(t, 470, 236, LANE_Z - 108 - ZSIDE), 1 - smooth(prog(t, T_DOOR0 - 0.35, T_DOOR0 - 0.1)));
  W('L', onCar(t, 560, 190, 12, true), win(t, T_DOOR0 - 0.35, T_DOOR0 + 0.5, 0.25));
  W('L', onCar(t, 602, 300, -8), win(t, T_SWING1 - 0.23, T_UP1 + 0.1, 0.2));
  W('L', onCar(t, 520, 324, -6, true), win(t, T_TURN1 - 0.15, T_FED + 0.1, 0.25, 0.3));
  W('L', onCar(t, 560, 240, -8, true), win(t, T_SLAM - 0.4, T_SLAM + 0.1, 0.2));
  // the phone hits: he jumps out of his skin
  const j = bump(t, T_HIT, 0.22); P.hipH += 9 * j;
  return P;
}

// ---------------------------------------------------------------- A: the keys
const TH_A = -1.0;
const PH_R = [3, -104, 42, 1], PH_L = [-13, -101, 40, 1], PPR = [0.55, -0.35, -0.75], PPL = [-0.55, -0.35, -0.75];
const KA = makeTracks([
  [0, baseKeys({ x: A_X, hipH: 188, lean: 0.06, curl: 0.12, headP: 0.55, headR: 0.06, hR: PH_R, hL: PH_L, pR: PPR, pL: PPL })],
  // looks up at the car coming... and back down at his phone
  [T_LOOK1, { headP: -0.02, headY: -0.55, headR: 0, curl: 0.05, twist: -0.1 }, 'inOut', T_LOOK0],
  [T_BACK + 0.35, { headP: 0.55, headY: 0, headR: 0.06, curl: 0.12, twist: 0 }, 'inOut', T_BACK],
  // finally looks up at B
  [T_LOOK3, { headP: -0.04, headY: -0.62, curl: 0.04, twist: -0.18, hR: [12, -128, 30, 1], hL: [-24, -120, 30, 1] }, 'inOut', T_LOOK2],
  [LT.a2 + 0.12, { headP: -0.12 }, 'out'],
  [LT.a2 + 0.4, { headP: -0.04 }, 'inOut'],
  [wT('a2', 'not'), { hL: [-40, -98, 58, 1], pL: [-0.8, -0.2, -0.4] }, 'inOut', LT.a2 + 0.3],
  [wT('a2', 'bro', true), { hL: [-66, -102, 44, 1] }, 'inOut'],
  // "...just drive in another lane": a hand out to the side (go round)
  [wT('a2', 'another'), { hL: [-130, -42, 52, 1], pL: [-0.6, -0.7, -0.2], twist: -0.1 }, 'inOut', wT('a2', 'just') - 0.1],
  [wT('a2', 'lane'), { hL: [-112, -60, 78, 1] }, 'sine'],
  [wT('a2', 'lane', true), { hL: [-130, -44, 50, 1] }, 'sine'],
  // B goes off on one: back to his phone...
  [LT.b2 + 1.2, { hL: PH_L, pL: PPL, hR: PH_R, headP: 0.5, headY: 0, twist: 0, curl: 0.12 }, 'inOut', LT.b2 + 0.7],
  // ..."I can't drive, bro!" looks up, fed up with him
  [15.95, { headP: -0.06, headY: -0.6, twist: -0.15, curl: 0.04 }, 'inOut', 15.65],
  // turns to the car, winds up, and lets the phone go
  [T_WIND, { ptw: -0.45, twist: -0.55, headY: -0.05, headP: -0.08, lean: -0.08, hR: [34, 38, -55, 1], pR: [0.7, -0.5, -0.4], hL: [-22, -35, 110, 1], pL: [-0.6, -0.6, -0.2] }, 'inOut', T_TURNA],
  [T_PREL, { ptw: -0.75, twist: -0.75, lean: 0.22, curl: 0.1, hR: [6, 58, 145, 1], hL: [-40, -125, 15, 1] }, 'in2'],
  [T_PREL + 0.2, { lean: 0.3, curl: 0.15, hR: [-22, -112, 82, 1], pR: [0.6, -0.6, -0.4] }, 'out'],
  [17.25, { lean: 0.05, curl: 0.04, ptw: -0.45, twist: -0.35, hR: REST_R, pR: POLE_R, hL: REST_L, pL: POLE_L, headP: 0, headY: 0 }, 'inOut', T_PREL + 0.3],
  // ...whatever
  [17.6, { hR: [44, -118, 34, 1], hL: [-44, -118, 34, 1], pR: [1, 0, -0.3], pL: [-1, 0, -0.3], headR: 0.12 }, 'out'],
  [17.95, {}],
]);
const A_FEET = standFeet(A_X, LANE_Z, TH_A, { R: [16, 0], L: [-16, 0] });
const A_FL2 = v3.add(A_FEET.L, [60, 0, -18]);               // a step toward the car to throw
function poseA(t) {
  const k = sample(KA, t);
  addIdle(k, t, 'A', 1, 1);
  const P = Object.assign({ kneeOut: 0.12 }, k);
  P.th = TH_A; P.z = LANE_Z;
  P.footR = A_FEET.R.slice(); P.footL = stepTo(t, A_FEET.L, A_FL2, T_WIND - 0.12, T_WIND + 0.1, 16);
  P.x += 24 * smooth(prog(t, T_WIND - 0.05, T_PREL + 0.12));            // weight onto the front foot
  // thumb scrolling while both hands are on the phone
  const both = 1 - Math.min(1, v3.len(v3.sub(P.hL.slice(0, 3), PH_L.slice(0, 3))) / 30);
  P.hL = [P.hL[0], P.hL[1] + 2.5 * both * Math.pow(Math.max(0, Math.sin(TAU * 1.4 * t)), 4), P.hL[2], 1];
  // "No.": a little shake of the head
  P.headY += 0.12 * Math.sin(TAU * 4 * (t - LT.a1)) * win(t, LT.a1, LT.a1 + 0.45, 0.1);
  // gummy bears bouncing off him
  for (const h of BEAR_HITS) { const f = decay(t, h.t, 0.12); if (f > 0.001) { P.headP -= 0.07 * f; P.curl -= 0.04 * f; P.hipH -= 3 * f; P.twist += 0.05 * f * h.sg; } }
  return P;
}

// ---------------------------------------------------------------- A's phone: in his hands, then thrown at the windshield
function phoneHeld(t, J) {
  const F = J.F.ch, w = smooth(prog(t, T_TURNA, T_WIND));
  let ax = dirIn(F, [-0.15, 0.5, 0.85]), nrm = dirIn(F, [0, 0.85, -0.5]);
  if (w > 0) { const fa = v3.norm(v3.sub(J.handR, J.elbR)); ax = v3.norm(v3.lerp(ax, fa, w)); nrm = v3.norm(v3.lerp(nrm, F.r, w)); }
  return { ctr: v3.madd(J.handR, ax, 6), ax, nrm };
}
const WIND_DIR = v3.norm([0.664, 0.747, 0]), WIND_N = [-0.747, 0.664, 0];     // up the windshield, and out of it
let PHONE = null;
function phoneSetup() {
  const p0 = phoneHeld(T_PREL, solve(poseA(T_PREL))), tgt = onCar(T_HIT, ...CAR.crackAt, -10), T = T_HIT - T_PREL;
  const v0 = v3.add(v3.mul(v3.sub(tgt, p0.ctr), 1 / T), [0, 0.5 * G * T, 0]);
  const rest = v3.madd(onCar(T_HIT, 338, 196, -10), WIND_N, 5);
  PHONE = { p0, v0, tgt, rest };
}
function phoneAt(t, J) {
  if (t < T_PREL) return phoneHeld(t, J);
  if (!PHONE) phoneSetup();
  const ph = PHONE;
  const spin = (u, a) => { const ang = -26 * u; return [rotAxis(ph.p0.ax, [0, 0, 1], ang), rotAxis(ph.p0.nrm, [0, 0, 1], ang)]; };
  if (t < T_HIT) { const u = t - T_PREL; const [ax, nrm] = spin(u); return { ctr: v3.add(ph.p0.ctr, v3.add(v3.mul(ph.v0, u), [0, -0.5 * G * u * u, 0])), ax, nrm }; }
  const [ax0, n0] = spin(T_HIT - T_PREL), c = smooth(clamp((t - T_HIT) / 0.12));
  const ax = v3.norm(v3.lerp(ax0, WIND_DIR, c)), nrm = v3.norm(v3.lerp(n0, WIND_N, c));
  const u = t - T_HIT;
  if (u < 0.16) { const a = u / 0.16; return { ctr: v3.add(ph.tgt, v3.add(v3.mul(WIND_N, 30 * Math.sin(PI * a)), v3.mul(WIND_DIR, -25 * a))), ax, nrm }; }
  const a = E.inOut(clamp((u - 0.16) / 0.34)), from = v3.madd(ph.tgt, WIND_DIR, -25);
  return { ctr: v3.lerp(from, ph.rest, a), ax, nrm };
}

// ---------------------------------------------------------------- the gummy bears: three handfuls, most of them off A
const BEAR_N = 6;
const bearFlight = i => 0.27 + 0.08 * hash(i * 3.1 + 1);
const bearMiss = i => i % BEAR_N === 4;
const BEAR_HITS = [];
for (let j = 0; j < T_THROWS.length; j++) for (let i = 0; i < BEAR_N; i++) {
  const n = j * BEAR_N + i; if (!bearMiss(n)) BEAR_HITS.push({ t: T_THROWS[j] + 0.012 * (i % 3) + bearFlight(n), sg: hash(n + 9) > 0.5 ? 1 : -1, n });
}
let BEARS = null;
function bearsSetup() {
  BEARS = [];
  const dt = 1 / 480;
  for (let j = 0; j < T_THROWS.length; j++) {
    for (let i = 0; i < BEAR_N; i++) {
      const n = j * BEAR_N + i, tr = T_THROWS[j] + 0.012 * (i % 3), T = bearFlight(n);
      const p0 = v3.add(solve(poseB(tr)).handL, [-8 * hash(n + 2), 8 * (hash(n + 4) - 0.5), 10 * (hash(n + 5) - 0.5)]);
      let tgt;
      if (bearMiss(n)) tgt = [A_X - 260 - 120 * hash(n), 20, LANE_Z + 60 + 80 * hash(n + 1)];
      else {
        const JA = solve(poseA(tr + T)), pick = Math.floor(hash(n + 7) * 5);
        const pts = [JA.head, v3.lerp(JA.mid, JA.neck, 0.6), JA.mid, v3.lerp(JA.hip, JA.mid, 0.3), JA.handR];
        tgt = v3.add(pts[pick], [10 * (hash(n + 11) - 0.5), 18 * (hash(n + 12) - 0.5), -22]);
      }
      let v = v3.add(v3.mul(v3.sub(tgt, p0), 1 / T), [0, 0.5 * G * T, 0]), p = p0.slice(), ang = 0, w = (hash(n + 13) > 0.5 ? 1 : -1) * (9 + 10 * hash(n + 14));
      const tr0 = tr, samples = [];
      let hit = false, rest = false;
      for (let tt = tr0; tt < DUR + 0.05; tt += dt) {
        samples.push([p[0], p[1], p[2], ang]);
        if (rest) continue;
        if (!hit && !bearMiss(n) && tt - tr0 >= T) {   // bounces off him
          hit = true; v = [Math.abs(v[0]) * 0.06 + 50 * (hash(n + 15) - 0.3), 80 + 130 * hash(n + 16), -50 - 90 * hash(n + 17)]; w *= -0.7;
        }
        v[1] -= G * dt; p = v3.madd(p, v, dt); ang += w * dt;
        if (p[1] < 7) { p[1] = 7; if (Math.abs(v[1]) < 90) { rest = true; continue; } v = [v[0] * 0.5, -v[1] * 0.3, v[2] * 0.5]; w *= 0.5; }
      }
      BEARS.push({ n, t0: tr0, samples, dt, ci: n });
    }
  }
}
function bearAt(b, t) {
  if (t < b.t0) return null;
  const u = Math.min(b.samples.length - 1, (t - b.t0) / b.dt), i = Math.floor(u), a = b.samples[i], c = b.samples[Math.min(i + 1, b.samples.length - 1)], k = u - i;
  return { p: [lerp(a[0], c[0], k), lerp(a[1], c[1], k), lerp(a[2], c[2], k)], ang: lerp(a[3], c[3], k) };
}

// ---------------------------------------------------------------- the bag: in his hand, dropped when the windshield goes
const T_BAGDROP = T_HIT + 0.05;
let BAGDROP = null;
function bagAt(t, JB) {
  if (t < T_BAG || !JB) return null;
  if (t < T_BAGDROP) return { p: v3.add(JB.handR, [0, -16, 0]), ang: 0.12 * Math.sin(t * 3), flat: 1 };
  if (!BAGDROP) { const J = solve(poseB(T_BAGDROP)); BAGDROP = { p: v3.add(J.handR, [0, -16, 0]) }; }
  const u = t - T_BAGDROP, tl = Math.sqrt(2 * (BAGDROP.p[1] - 12) / G), a = Math.min(u, tl);
  const y = Math.max(12, BAGDROP.p[1] - 0.5 * G * a * a), k = smooth(clamp(u / tl));
  return { p: [BAGDROP.p[0] - 20 * k, y, BAGDROP.p[2] - 10 * k], ang: 1.4 * k, flat: lerp(1, 0.55, smooth(clamp((u - tl + 0.05) / 0.1))) };
}
