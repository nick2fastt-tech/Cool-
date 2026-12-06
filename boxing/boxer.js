'use strict';
/* ---------------------------------------------------------------- the boxer
   Orthodox stance, light bounce, then jab - cross - left hook, a slip, a roll under something coming at his head and a
   step out of the way, back to his guard and two taps of the fists. He faces +x (his right is -z, his left +z).
   Everything here runs on animation time A. The roll under is in slow motion, so video time and animation time differ:
   aOf(v) / vOf(A) convert (the clip is DUR seconds of video). */
const DUR = 5.0;
const D2R = Math.PI / 180;

// ---------------------------------------------------------------- slow motion through the roll under
const SLOW = { a0: 2.52, a1: 2.86, ramp: 0.08, k: 0.32 };              // animation speed drops to 32 %
const speedA = A => 1 - (1 - SLOW.k) * win(A, SLOW.a0, SLOW.a1, SLOW.ramp);
const TMAP = (() => {
  const dA = 1 / 4000, V = [0];
  for (let i = 0; V[i] < DUR + 0.3; i++) V.push(V[i] + dA / speedA((i + 0.5) * dA));
  return { dA, V };
})();
function vOf(A) { const i = clamp(Math.floor(A / TMAP.dA), 0, TMAP.V.length - 2), k = A / TMAP.dA - i; return lerp(TMAP.V[i], TMAP.V[i + 1], clamp(k)); }
function aOf(v) {
  const V = TMAP.V; let lo = 0, hi = V.length - 1;
  if (v <= 0) return 0;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (V[m] <= v) lo = m; else hi = m; }
  return (lo + (v - V[lo]) / (V[hi] - V[lo])) * TMAP.dA;
}
const A_END = aOf(DUR);

// ---------------------------------------------------------------- pose keys
const GUARD_L = [-6, 14, 52, 1], GUARD_R = [10, 16, 40, 1];               // fists at the chin (heading frame, from the shoulder)
const JAB = { a0: 0.76, x: 0.86, h: 0.89, r: 1.02 };
const CROSS = { a0: 1.08, x: 1.19, h: 1.23, r: 1.36 };
const HOOK = { a0: 1.36, s: 1.46, x: 1.58, h: 1.62, r: 1.78 };
const DODGE = { slip: 2.40, duck: 2.54, low: 2.70, up: 2.84, out: 3.14, rise: 3.42 };
const TAPS = [3.93, 4.07];
const BXT = makeTracks([
  [0, { ptw: 0.6, twist: 0.1, lean: 0.12, roll: 0, curl: 0.08, hipH: 176, hipF: 0, hipR: 0, headP: 0.22,
        hLb: GUARD_L, hRb: GUARD_R, pL: [-0.25, -1, 0.1], pR: [0.3, -1, 0.1], hkw: 0, hk: 0 }],
  // jab: the lead hand snaps out (aimed past full reach so the arm locks straight), a step in with the lead foot
  [JAB.a0, { hLb: [-8, 11, 47, 1], lean: 0.13, hipH: 174 }],
  [JAB.x, { hLb: [-2, 20, 182, 1], ptw: 0.68, lean: 0.21, hipF: 10, roll: -0.05, headP: 0.3, hipH: 172, pL: [-0.1, -1, 0] }, 'out2'],
  [JAB.h, {}],
  [JAB.r, { hLb: GUARD_L, ptw: 0.6, lean: 0.14, hipF: 2, roll: 0, headP: 0.22, hipH: 175, pL: [-0.25, -1, 0.1] }, 'out'],
  // cross: hips drive square, weight over the lead knee, the rear hand goes straight down the middle
  [CROSS.a0, { hRb: [11, 13, 36, 1], hipF: 0, lean: 0.12 }],
  [CROSS.x, { hRb: [-6, 18, 182, 1], ptw: 0.02, lean: 0.27, hipF: 18, hipR: -4, roll: -0.09, hipH: 168, headP: 0.32, pR: [0.1, -1, 0] }, 'out2'],
  [CROSS.h, {}],
  [CROSS.r, { hRb: GUARD_R, ptw: 0.32, lean: 0.17, hipF: 9, hipR: -2, roll: -0.03, hipH: 171, pR: [0.3, -1, 0.1] }, 'out'],
  // left hook: the lead fist swings round on a bent arm, elbow up, the hips whip back the other way
  [HOOK.s, { hkw: 1, hk: 0, lean: 0.15, roll: -0.06, hipF: 7 }],
  [HOOK.x, { hk: 1, ptw: 0.95, lean: 0.14, hipF: 3, hipR: 7, roll: 0.1, hipH: 170, headP: 0.26 }, 'out2'],
  [HOOK.h, {}],
  [HOOK.r, { hkw: 0, ptw: 0.6, lean: 0.12, hipF: 0, hipR: 0, roll: 0, hipH: 176, headP: 0.22 }, 'out'],
  // slip outside, roll under (a U under the shot) and come up on the other side, step out, back to the guard
  [DODGE.slip, {}],
  [DODGE.duck, { roll: 0.25, hipR: 9, hipH: 165, lean: 0.2, headP: 0.26, ptw: 0.45 }, 'out'],
  [DODGE.low, { hipH: 108, lean: 0.66, roll: 0.02, hipR: 0, curl: 0.26, ptw: 0.22, headP: 0.3, hLb: [-6, 10, 44, 1], hRb: [9, 12, 36, 1] }, 'inOut'],
  [DODGE.up, { roll: -0.28, hipR: -10, hipH: 132, lean: 0.46 }, 'inOut'],
  [DODGE.out, { hipH: 152, roll: -0.1, lean: 0.28, hipR: -3, curl: 0.14, ptw: 0.38 }, 'inOut'],
  [DODGE.rise, { hipH: 176, roll: 0, hipR: 0, lean: 0.12, curl: 0.08, headP: 0.22, ptw: 0.6, hLb: GUARD_L, hRb: GUARD_R }, 'inOut'],
  // two taps of the fists
  [TAPS[0] - 0.08, {}],
  [TAPS[0], { hLb: [-9.6, 5, 40, 1], hRb: [9.6, 5, 40, 1] }, 'in2'],
  [TAPS[0] + 0.07, { hLb: [-22, 7, 40, 1], hRb: [22, 7, 38, 1] }, 'out'],
  [TAPS[1], { hLb: [-9.6, 5, 40, 1], hRb: [9.6, 5, 40, 1] }, 'in2'],
  [TAPS[1] + 0.16, { hLb: GUARD_L, hRb: GUARD_R }, 'out'],
]);
// the hook's path: an arc round the shoulder, from out on his left to across his centre line
const hookArc = k => { const a = lerp(-62, 12, k) * D2R, R = lerp(88, 122, k); return { p: [R * Math.sin(a), 16, R * Math.cos(a)], a }; };

// ---------------------------------------------------------------- footwork
const FEET0 = { L: [38, 12], R: [-40, -18] };                            // world [x, z]: lead (left) foot forward
const STEPS = [
  { foot: 'L', t0: 0.80, t1: 0.88, to: [54, 12], lift: 7, force: 0.7 },            // step in with the jab
  { foot: 'R', t0: 0.90, t1: 1.00, to: [-24, -18], lift: 3, force: 0.45, drag: true },
  { foot: 'R', t0: 1.11, t1: 1.19, to: [-21, -25], lift: 1.5, force: 0.3, pivot: true },   // rear heel turns on the cross
  { foot: 'L', t0: 1.47, t1: 1.57, to: [55, 8], lift: 1.5, force: 0.3, pivot: true },      // lead foot turns on the hook
  { foot: 'R', t0: 1.62, t1: 1.74, to: [-24, -18], lift: 3, force: 0.4 },
  { foot: 'L', t0: 2.86, t1: 3.00, to: [29, 107], lift: 11, force: 1.0 },          // step out to his left
  { foot: 'R', t0: 2.98, t1: 3.12, to: [-49, 77], lift: 8, force: 0.85 },
];
const ORIGIN = [[0, [0, 0]], [0.80, [0, 0]], [1.00, [15, 0], 'inOut'], [2.84, [15, 0]], [3.14, [-10, 92], 'inOut']];
function footAt(sd, A) {
  let p = FEET0[sd];
  for (const st of STEPS) {
    if (st.foot !== sd) continue;
    if (A >= st.t1) { p = st.to; continue; }
    if (A > st.t0) { const u = (A - st.t0) / (st.t1 - st.t0), e = E.inOut(u); return [lerp(p[0], st.to[0], e), st.lift * Math.sin(Math.PI * u), lerp(p[1], st.to[1], e)]; }
    break;
  }
  return [p[0], 0, p[1]];
}

// ---------------------------------------------------------------- bouncing on the balls of his feet between the moves
const BOUNCE_HZ = 2.4;
const IDLE = [[-1, 0.74], [1.80, 2.38], [3.45, 9]];
const idleW = A => IDLE.reduce((m, [a, b]) => Math.max(m, win(A, a, b, 0.08)), 0);

function boxerAt(A) {
  const s = sample(BXT, A), o = track(A, ORIGIN), idle = idleW(A);
  const ph = 2 * Math.PI * BOUNCE_HZ * A, air = Math.max(0, Math.sin(ph));
  const P = {
    x: o[0], z: o[1], th: 0, ptw: s.ptw, twist: s.twist, lean: s.lean + 0.015 * idle * Math.sin(ph + 0.6), roll: s.roll, curl: s.curl,
    hipH: s.hipH + idle * (3.4 * Math.sin(ph) - 1.4), hipF: s.hipF, hipR: s.hipR, headP: s.headP, kneeOut: 0.22,
    hL: [0, 0, 0, 1], hR: [0, 0, 0, 1], pL: s.pL, pR: s.pR,
  };
  const bob = idle * 2.2 * Math.sin(ph - 0.9);                             // the fists ride the bounce a beat late
  P.hLb = [s.hLb[0], s.hLb[1] + bob, s.hLb[2], 1]; P.hRb = [s.hRb[0], s.hRb[1] + bob * 0.8, s.hRb[2], 1];
  if (s.hkw > 0.001) {
    const k = hookArc(s.hk); P.hLb = P.hLb.map((v, i) => i < 3 ? lerp(v, k.p[i], s.hkw) : 1);
    P.pLb = [-Math.cos(k.a), 0.25, Math.sin(k.a), s.hkw * smooth(clamp(s.hk / 0.55))];   // the elbow comes up and out as it swings
  }
  for (const sd of ['L', 'R']) { const f = footAt(sd, A); f[1] += idle * 2.4 * air; P['foot' + sd] = f; }
  return solve(P);
}
