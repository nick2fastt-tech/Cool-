'use strict';
/* ---------------------------------------------------------------- the people at the party
   G  the gamer: in the black chair in front of the TV (the TV wall is at z = 800, he faces +z)
   L  the lady: long wavy hair; walks over, tells him off, later kicks the lighter and the gas can away
   D  the drunk guy: giggling with a lighter and a gas can ("my mac and cheese"); unplugs the TV on his way out
   E1..E5 everybody else: dancing, talking, drinking */
const REST_R = [19, -160, 10, 1], REST_L = [-19, -160, 10, 1], POLE_R = [0.55, -0.25, -1], POLE_L = [-0.55, -0.25, -1];
const NOFD = [0, 0, 1, 0];
const HIPS_R = [30, 7, 2, 0], HIPS_L = [-30, 7, 2, 0], HIPPOLE_R = [1, 0.1, -0.25], HIPPOLE_L = [-1, 0.1, -0.25];
const angTo = (from, to) => Math.atan2(to[1] - from[1], to[0] - from[0]);
const wrapNear = (a, ref) => { while (a - ref > Math.PI) a -= 2 * Math.PI; while (a - ref < -Math.PI) a += 2 * Math.PI; return a; };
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
// a walk blended into a pose: position, feet, bob, arm swing; style: {bob, sway, twist, arm, lean}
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
const swingHand = (s, a, k = 1) => [(s === 'R' ? 1 : -1) * 20, -158 + 8 * Math.abs(a) * k, 34 * a * k, 1];
const pumpHand = (s, a, big = 1) => [(s === 'R' ? 1 : -1) * (13 - 4 * a), -72 + 30 * a * big, 64 * a * big, 1];
const pumpPole = s => [(s === 'R' ? 1 : -1) * 0.25, -0.35, -1];
const mixArr = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));

// ---------------------------------------------------------------- G: the gamer
const G0 = { x: 0, z: 296, th: Math.PI / 2 };
const G_FEET = standFeet(G0.x, G0.z, G0.th, { R: [22, 97], L: [-22, 93] });
const HOLD_R = [11, -78, 50, 1], HOLD_L = [-11, -78, 50, 1], HP_R = [0.4, -0.9, -0.2], HP_L = [-0.4, -0.9, -0.2];
const KG = makeTracks([
  [0, baseKeys({ hipH: 104, hipF: -8, lean: 0.36, curl: 0.12, headP: -0.26, hR: HOLD_R, hL: HOLD_L, pR: HP_R, pL: HP_L, play: 1, push: 0 })],
  [1.6, { push: 0 }], [2.1, { push: 1, lean: 0.46, headP: -0.36 }, 'out'], [3.6, { push: 1 }], [4.3, { push: 0.3, lean: 0.38, headP: -0.28 }],
  [8.6, { push: 0.3 }], [9.2, { push: 1, lean: 0.47, headP: -0.37 }, 'out'], [10.6, { push: 1 }],
  [LT.g1 - 0.06, { headP: -0.37 }], [LT.g1 + 0.1, { headP: -0.25 }, 'out'], [LT.g1 + 0.4, { headP: -0.36 }],   // "Yes." (doesn't look away)
  [15.4, { push: 0.6, lean: 0.42 }], [19.5, { push: 0.6 }], [20.4, { push: 1, lean: 0.48, headP: -0.38 }, 'out'],
  [28.6, { push: 1 }], [29.4, { push: 0.7, lean: 0.43 }], [30.3, { push: 1.15, lean: 0.5, headP: -0.4 }, 'out'],
  // the TV dies: frozen solid, then the controller sinks and his head turns slowly toward the plug
  [T_YANK + 0.02, { play: 1, lean: 0.5 }], [T_YANK + 0.09, { play: 0, lean: 0.46, headP: -0.34 }, 'out'],
  [32.55, { lean: 0.46 }], [33.45, { hR: [12, -122, 34, 1], hL: [-12, -122, 34, 1], headY: -0.55, twist: -0.1, headP: -0.12, lean: 0.33 }, 'sine'],
]);
function poseG(t) {
  const k = sample(KG, t);
  addIdle(k, t, 'G', 2, 0.6);
  const w = k.play, st = noise1(t * 1.25, 2), st2 = noise1(t * 2.7, 5);
  const jit = w * (0.8 + 0.8 * k.push);
  k.hR = [k.hR[0] + 6 * w * st + 1.1 * jit * Math.sin(t * 53), k.hR[1] + 2.5 * w * st2 + 1.3 * jit * Math.sin(t * 61 + 1), k.hR[2] + 3 * w * k.push * Math.sin(t * 4.1), 1];
  k.hL = [k.hL[0] + 6 * w * st + 1.1 * jit * Math.sin(t * 49 + 2), k.hL[1] + 2.5 * w * st2 + 1.3 * jit * Math.sin(t * 57), k.hL[2] + 3 * w * k.push * Math.sin(t * 4.1), 1];
  k.roll2 += 0.06 * w * st; k.twist += 0.05 * w * st; k.headR += 0.06 * w * st; k.headP += 0.03 * w * Math.sin(t * 3.3);
  k.lean += 0.025 * w * noise1(t * 0.7, 7);
  const P = Object.assign({ x: G0.x, z: G0.z, th: G0.th, kneeOut: 0.3 }, k);
  P.footR = G_FEET.R; P.footL = G_FEET.L;
  return P;
}

// ---------------------------------------------------------------- D: the drunk guy (pose built first: the lady's kick aims at his hands)
const D0 = [-430, -262], D_TH = 0.22, D_LP = { R: [17, 3], L: [-17, -3] };
const D1 = [-238, 714];                                   // in front of the outlet
const W_D = buildWalk({ t0: T_SULK, p0: D0, p1: D1, vmax: 380, ta: 0.5, td: 0.5, first: 'L',
  feet0: (() => { const f = standFeet(D0[0], D0[1], angTo(D0, D1), D_LP); return { R: footXZ(f.R), L: footXZ(f.L) }; })(),
  cad: v => 1.55 + v / 330, reach: v => 10 + 0.2 * v / (1.55 + v / 330), duty: v => 0.62, halfW: 13, standW: 17, lift: v => 14 + 18 * clamp(v / 380), phi0: 0.3 });
const D_WALK_TH = W_D.th;
const CAN_SPOT = [-668, -318];                            // where the kicked can ends up
const KD = makeTracks([
  [0, baseKeys({ ptCan: 0, hipH: 184, lean: 0.06, curl: 0.08, headP: 0.12, th: D_TH, hR: [17, -96, 30, 1], pR: [0.7, -0.6, -0.3], hL: [-24, -38, 4, 0], pL: [-0.6, 0, -1] })],
  // giggling, then the lighter: click, "Huh?" (up it goes), "Huh!" (and the can), bringing them together
  [T_FLICK - 0.3, { hR: [17, -96, 30, 1] }], [T_FLICK - 0.05, { hR: [16, -74, 44, 1], headP: 0.24 }],
  [T_FLICK + 0.03, { hR: [16, -71, 45, 1] }, 'out'],
  [LT.d1 - 0.05, { hR: [16, -72, 44, 1], headP: 0.2 }], [LT.d1 + 0.2, { hR: [44, 30, 30, 1], pR: [0.8, -0.4, -0.3], headP: -0.22, headR: 0.18, lean: -0.05 }, 'out'],
  [LT.d2 - 0.12, { hR: [44, 27, 30, 1], hL: [-24, -38, 4, 0] }], [LT.d2 + 0.18, { hL: [-30, 10, 40, 1], pL: [-0.8, -0.5, -0.2], hR: [22, -40, 40, 1], headR: -0.15, headP: -0.12, lean: -0.02 }, 'out'],
  [LT.dg3 + 0.15, { hL: [-30, 8, 40, 1] }], [T_KICK - 0.12, { hR: [6, -44, 50, 1], hL: [-14, -40, 46, 1], headP: 0.18, headR: 0.05, lean: 0.1 }, 'sine'],
  [T_KICK, { hR: [6, -44, 50, 1], hL: [-14, -40, 46, 1], headP: 0.18, lean: 0.1, hipH: 184 }],
  // kicked: hands fly up, he reels back
  [T_KICK + 0.07, { hR: [32, 50, -8, 1], hL: [-34, 46, -6, 1], lean: -0.3, headP: -0.3, hipH: 186 }, 'out4'],
  [T_KICK + 0.4, { hR: [30, 10, 10, 1], hL: [-32, 6, 10, 1], lean: -0.12, headP: -0.05 }],
  // looks round for his "mac and cheese"
  [T_KICK + 0.55, { th: D_TH }], [T_KICK + 0.95, { th: D_TH + 2.55, headY: -0.45, headP: 0.35, hR: [24, -120, 20, 1], hL: [-24, -120, 20, 1], lean: 0.12 }],
  // "Come on!" (to her), "That was my mac and cheese!" (pointing at it on the floor)
  [LT.d3 - 0.1, { th: D_TH + 2.5 }], [LT.d3 + 0.3, { th: D_TH - 0.15, headY: 0, hR: [52, -88, 46, 1], hL: [-52, -88, 46, 1], pR: [0.6, -1, -0.5], pL: [-0.6, -1, -0.5], headP: 0.05, lean: 0.1, headR: 0.1 }, 'out'],
  [T_CHEESE - 0.45, { th: D_TH - 0.1, ptCan: 0 }], [T_CHEESE - 0.05, { th: D_TH + 0.9, ptCan: 1, headY: -0.5, headP: 0.25, headR: -0.08 }],
  [lineEnd('d3') - 0.2, { th: D_TH + 0.9 }],
  // "you gotta leave": shoulders drop
  [LT.l4 + 0.3, { th: D_TH + 0.5, ptCan: 0, headY: 0, hR: [20, -150, 14, 1], fiR: 0, headP: 0.4, lean: 0.16, curl: 0.18, hipH: 182 }],
  [T_SULK - 0.45, { th: D_TH + 0.5 }], [T_SULK - 0.02, { th: D_WALK_TH }],
  // at the outlet: crouch, grab, yank
  [W_D.t1 + 0.05, { th: D_WALK_TH, lean: 0.16, curl: 0.18, hipH: 182, headP: 0.4 }], [W_D.t1 + 0.45, { th: Math.PI / 2, hipH: 106, lean: 0.55, curl: 0.3, headP: -0.25, hipF: -14, plug: 0 }],
  [T_YANK - 0.15, { plug: 1 }, 'sine'], [T_YANK, { lean: 0.55, hipH: 106, curl: 0.3 }], [T_YANK + 0.1, { lean: 0.3, hipH: 118, curl: 0.1 }, 'out'],
  [T_YANK + 0.55, { hipH: 182, lean: 0.12, curl: 0.12, headP: 0.1, hipF: 0 }],
]);
function poseD(t) {
  const k = sample(KD, t);
  addIdle(k, t, 'D', 6, 1.3);
  // drunk sway (less when he is crouched at the outlet)
  const s = 1 - 0.75 * win(t, W_D.t1, T_YANK + 0.5, 0.3);
  k.roll += 0.07 * s * Math.sin(t * 2 * Math.PI * 0.55); k.hipR += 6 * s * Math.sin(t * 2 * Math.PI * 0.55 + 0.4);
  k.lean += 0.04 * s * Math.sin(t * 2 * Math.PI * 0.37 + 1); k.headR += 0.13 * s * Math.sin(t * 2 * Math.PI * 0.45 + 2); k.headP += 0.06 * s * Math.sin(t * 1.9);
  // giggles shake his shoulders
  const g = talkAmp('DG', t); k.hipH += 2.2 * g * Math.sin(t * 2 * Math.PI * 7); k.curl += 0.05 * g; k.headP += 0.06 * g * Math.sin(t * 2 * Math.PI * 7 + 1);
  const P = Object.assign({ x: D0[0], z: D0[1], kneeOut: 0.22 }, k);
  const fs = standFeet(D0[0], D0[1], P.th, D_LP); P.footR = fs.R; P.footL = fs.L;
  if (k.ptCan > 0.001) {   // pointing at his "mac and cheese" on the floor
    const sh = [P.x, 312, P.z], d = v3.norm(v3.sub([CAN_REST[0], 20, CAN_REST[2]], sh));
    P.hLw = [...v3.madd(sh, d, 150), k.ptCan]; P.fiL = k.ptCan; P.pL = [-0.3, -0.2, -1];
  }
  if (t >= T_SULK) {
    const sw = applyWalk(P, W_D, t, { bob: 4, crouch: 3, lean: 0.12, sway: 0.09, hipSide: 7, twist: 0.08 });
    const wob = Math.sin((t - T_SULK) * 2 * Math.PI * 0.8) * 14 * win(t, T_SULK, W_D.t1, 0.4);   // weaves a little
    P.x += headingFrame(W_D.th).r[0] * wob; P.z += headingFrame(W_D.th).r[2] * wob;
    const wl = win(t, T_SULK, W_D.t1 + 0.1, 0.25);
    P.hR = mixArr(P.hR, swingHand('R', sw.sR, 0.6), wl); P.hL = mixArr(P.hL, swingHand('L', sw.sL, 0.6), wl);
    if (t > W_D.t1) {   // turning to the wall on the spot
      const fe = standFeet(D1[0], D1[1], P.th, { R: [17, 0], L: [-17, 0] }); P.footR = fe.R; P.footL = fe.L; P.x = D1[0]; P.z = D1[1];
    }
    // reaching for the plug, then holding it
    const pl = plugState(t), reach = k.plug || 0;
    if (reach > 0) P.hRw = [pl.p[0], pl.p[1], pl.p[2] - 6, reach];
  }
  return P;
}
// the plug: in the outlet until he yanks it, in his hand for a moment, then dropped on the floor
const PLUG_IN = [OUTLET[0], OUTLET[1], OUTLET[2] - 4.5];
function plugState(t) {
  if (t < T_YANK) return { p: PLUG_IN, plugged: true };
  const u = E.out4(prog(t, T_YANK, T_YANK + 0.18)), held = [PLUG_IN[0] + 12, PLUG_IN[1] + 70, PLUG_IN[2] - 95];
  if (t < T_YANK + 0.75) return { p: v3.lerp(PLUG_IN, held, u), plugged: false };
  const tf = t - (T_YANK + 0.75), y = Math.max(5, held[1] - 0.5 * 2200 * tf * tf);
  return { p: [held[0] + 20 * Math.min(tf, 0.25), y, held[2] - 25 * Math.min(tf, 0.25)], plugged: false };
}

// ---------------------------------------------------------------- the lighter and the gas can: in his hands, then kicked across the room
const JD_KICK = solve(poseD(T_KICK));
const KICK_TGT = v3.lerp(JD_KICK.handR, JD_KICK.handL, 0.5);
const FLY = (() => {   // projectile + bounce simulation for both, 240 Hz; they tip over onto a flat side once they are sliding
  const g = 2250, dt = 1 / 240, out = { lighter: [], can: [], bounces: { lighter: [], can: [] } };
  const sim = (p0, v0, w0, hx, hy, flatTarget, key) => {
    let p = p0.slice(), v = v0.slice(), a = 0, w = w0;
    for (let t = T_KICK; t <= DUR + 0.1; t += dt) {
      out[key].push({ p: p.slice(), a });
      v[1] -= g * dt; p = v3.madd(p, v, dt); a += w * dt;
      const rest = Math.abs(Math.cos(a)) * hy + Math.abs(Math.sin(a)) * hx;
      if (p[1] < rest) {
        p[1] = rest;
        if (v[1] < -140) { out.bounces[key].push({ t: t + dt, v: -v[1], x: p[0], z: p[2] }); v[1] = -v[1] * 0.3; v[0] *= 0.6; v[2] *= 0.6; w *= 0.45; }
        else {
          v[1] = 0; const f = Math.max(0, 1 - 6 * dt); v[0] *= f; v[2] *= f;
          const tgt = flatTarget(a); w += ((tgt - a) * 400 - w * 40) * dt;
        }
      }
    }
  };
  const Q = Math.PI / 2;
  sim(JD_KICK.handR, [-260, 720, -90], -21, 3.6, 7.5, a => Math.round((a - Q) / Math.PI) * Math.PI + Q, 'lighter');
  sim(v3.add(JD_KICK.handL, [0, -24, 0]), [-200, 560, -30], 13, 16, 19, a => Math.round(a / Q) * Q, 'can');
  return out;
})();
const flyAt = (key, t) => FLY[key][clamp(Math.round((t - T_KICK) * 240), 0, FLY[key].length - 1)];
const CAN_REST = flyAt('can', DUR).p;

// ---------------------------------------------------------------- L: the lady
const L_LP = { R: [11, 2], L: [-11, -2] };
const LA = [205, -470], LB = [136, 352], LC = [258, -395];
const TH_LA = -0.95, TH_LB = -2.86, TH_LC = -0.9;
const runHeadingLD = angTo(LC, [KICK_TGT[0] + 140, KICK_TGT[2] - 2]);
const LD = [KICK_TGT[0] + 138, KICK_TGT[2] - 2];          // where she plants to kick
const W_L1 = buildWalk({ t0: T_WALK_IN, p0: LA, p1: LB, vmax: 380, ta: 0.45, td: 0.55, first: 'R',
  feet0: (() => { const f = standFeet(LA[0], LA[1], angTo(LA, LB), L_LP); return { R: footXZ(f.R), L: footXZ(f.L) }; })(),
  cad: v => 1.7 + v / 300, reach: v => 12 + 0.2 * v / (1.7 + v / 300), duty: v => 0.6, halfW: 5, standW: 11, lift: v => 16 + 20 * clamp(v / 380), phi0: 0.35 });
const W_L2 = buildWalk({ t0: T_WALK_OFF, p0: LB, p1: LC, vmax: 360, ta: 0.4, td: 0.55, first: 'L',
  feet0: (() => { const f = standFeet(LB[0], LB[1], angTo(LB, LC), L_LP); return { R: footXZ(f.R), L: footXZ(f.L) }; })(),
  cad: v => 1.7 + v / 300, reach: v => 12 + 0.2 * v / (1.7 + v / 300), duty: v => 0.6, halfW: 5, standW: 11, lift: v => 16 + 20 * clamp(v / 360), phi0: 0.35 });
const W_L3 = buildWalk({ t0: T_RUN, p0: LC, p1: LD, vmax: 760, ta: 0.22, td: 0.28, first: 'R',
  feet0: (() => { const f = standFeet(LC[0], LC[1], angTo(LC, LD), L_LP); return { R: footXZ(f.R), L: footXZ(f.L) }; })(),
  cad: v => 2.2 + v / 520, reach: v => 18 + 0.2 * v / (2.2 + v / 520), duty: v => lerp(0.9, 0.6, clamp(v / 700)), halfW: 7, standW: 11, lift: v => 30 + 70 * clamp(v / 760), phi0: 0.5 });
const L_STYLE = { bob: 3.5, crouch: 2, lean: 0.03, sway: 0.07, hipSide: 6, twist: 0.16 };
const L_RUN = { bob: 7, crouch: 9, lean: 0.25, sway: 0.03, hipSide: 3, twist: 0.12 };
// heading while standing (the walks set their own)
function thL(t) {
  const h1 = W_L1.th, h2 = W_L2.th, h3 = W_L3.th;
  if (t < T_WALK_IN) return lerp(TH_LA, wrapNear(h1, TH_LA), E.inOut(prog(t, T_WALK_IN - 0.4, T_WALK_IN)));
  if (t < T_WALK_OFF) return lerp(h1, wrapNear(TH_LB, h1), E.inOut(prog(t, W_L1.t1 - 0.05, W_L1.t1 + 0.4)));
  const thB = wrapNear(TH_LB, h1);
  if (t < W_L2.t1) return lerp(thB, wrapNear(h2, thB), E.inOut(prog(t, T_WALK_OFF - 0.38, T_WALK_OFF)));
  if (t < T_RUN) {
    const a = lerp(h2, wrapNear(TH_LC, h2), E.inOut(prog(t, W_L2.t1 - 0.05, W_L2.t1 + 0.4)));
    return lerp(a, wrapNear(h3, a), E.inOut(prog(t, T_RUN - 0.28, T_RUN)));
  }
  return h3;
}
const KICK_PATH = [   // her right foot (world): chamber, strike his hands, follow through, retract, down
  [T_KICK - 0.2, null], [T_KICK - 0.09, 'chamber'], [T_KICK, 'strike'], [T_KICK + 0.11, 'through'], [T_KICK + 0.36, 'chamber'], [T_KICK + 0.62, 'down'],
];
function kickFoot(t) {
  const fr = headingFrame(W_L3.th), base = [LD[0], 0, LD[1]];
  const pts = {
    chamber: v3.add(base, v3.add(v3.mul(fr.f, 45), v3.add(v3.mul(fr.r, 10), [0, 92, 0]))),
    strike: v3.add(KICK_TGT, v3.mul(fr.f, 4)),
    through: v3.add(KICK_TGT, v3.add(v3.mul(fr.f, 18), [0, 48, 0])),
    down: v3.add(base, v3.mul(fr.r, 11)),
  };
  let i = 1; while (i < KICK_PATH.length - 1 && t > KICK_PATH[i][0]) i++;
  const [ta, na] = KICK_PATH[i - 1], [tb, nb] = KICK_PATH[i];
  const pa = na ? pts[na] : walkFoot(W_L3, 'R', KICK_PATH[0][0]).p;
  return v3.lerp(pa, pts[nb], E.inOut(prog(t, ta, tb)));
}
const KL = makeTracks([
  [0, baseKeys({ hipH: 190, hipR: 7, roll: 0.05, headR: -0.08, hR: [24, -150, 18, 1], hL: HIPS_L, pL: HIPPOLE_L, headY: 0, kick: 0 })],
  // chatting with the dancers
  [1.2, { hR: [26, -110, 40, 1] }], [1.8, { hR: [30, -116, 34, 1], headR: 0.06 }], [3.1, { hR: [24, -150, 18, 1], hipR: -6, roll: -0.04 }], [4.3, { hR: [28, -112, 38, 1] }],
  [T_WALK_IN - 0.1, { hR: REST_R, hL: REST_L, pL: POLE_L, hipR: 0, roll: 0, headR: 0 }],
  // arrives, hand on her hip
  [W_L1.t1 + 0.05, { hL: REST_L }], [W_L1.t1 + 0.45, { hL: HIPS_L, pL: HIPPOLE_L, hipR: -8, roll: -0.05, headR: 0.06 }],
  // "This is what's keeping you from getting your grades up?" - points at the TV, then at him
  [LT.l1 - 0.15, { hRw: [0, 0, 0, 0], fiR: 0 }], [LT.l1 + 0.2, { hRw: [70, 250, 560, 1], fiR: 1, headY: 0.45 }, 'out'],
  [wordT('l1', 'keeping'), { hRw: [72, 246, 556, 1] }], [wordT('l1', 'you') + 0.05, { hRw: [40, 262, 318, 1], headY: 0 }, 'out'],
  [wordT('l1', 'grades'), { hRw: [42, 258, 320, 1], fiR: 1 }], [wordT('l1', 'up') + 0.08, { hRw: [72, 330, 360, 1], fiR: 0, headP: -0.06 }, 'out'],
  [lineEnd('l1') + 0.3, { hRw: [72, 320, 360, 0], hR: HIPS_R, pR: HIPPOLE_R, headP: 0.03 }],
  // "Yes." - she leans back and tilts her head
  [LT.g1 + 0.25, { lean: -0.06, headR: 0.18, hipR: 8, roll: 0.05 }],
  // "Hmm... okay." - arms crossed, a slow nod
  [LT.l2, { hR: [-24, -70, 27, 1], hL: [24, -64, 21, 1], pR: [0.7, -0.6, 0.4], pL: [-0.7, -0.6, 0.4], headR: 0.2, lean: -0.04 }],
  [T_OKAY, { headP: 0.03, headR: 0.12 }], [T_OKAY + 0.18, { headP: 0.17 }], [T_OKAY + 0.42, { headP: 0.02 }],
  // "Don't come crying to me when you fail." - finger wagging at him
  [LT.l3 + 0.1, { hR: [26, -36, 64, 1], fiR: 1, pR: [0.8, -0.7, -0.2], hL: HIPS_L, pL: HIPPOLE_L, headR: -0.06, lean: 0.04 }, 'out'],
  [T_FAIL - 0.05, { hR: [28, -30, 66, 1] }], [T_FAIL + 0.12, { hR: [24, -42, 70, 1], headP: 0.12 }, 'out'],
  // turns her back on him (hair flip) and walks off
  [T_WALK_OFF - 0.3, { hR: [24, -40, 68, 1], fiR: 1 }], [T_WALK_OFF, { hR: REST_R, hL: REST_L, pR: POLE_R, pL: POLE_L, fiR: 0, headR: 0, lean: 0.02, headP: 0.02, hipR: 0, roll: 0 }],
  // back with the others ... what is HE doing
  [W_L2.t1 + 0.4, { hL: HIPS_L, pL: HIPPOLE_L, hipR: 7, roll: 0.04 }],
  [LT.d2 + 0.1, { headY: 0, twist: 0 }], [LT.d2 + 0.45, { headY: 1.05, twist: 0.35, headP: -0.05 }],
  [T_RUN - 0.15, { hL: REST_L, pL: POLE_L, headY: 1.05, twist: 0.35, hipR: 0, roll: 0 }], [T_RUN + 0.12, { headY: 0, twist: 0 }],
  // the kick
  [T_KICK - 0.2, { kick: 0 }], [T_KICK - 0.1, { kick: 1, lean: -0.22, hipH: 192, ptw: 0.25, hR: [44, -40, -20, 1], hL: [-50, -30, 10, 1], pR: [0.5, -0.5, -1], pL: [-0.5, -0.5, -1], headP: 0.2 }],
  [T_KICK + 0.04, { lean: -0.38, ptw: 0.32, hR: [58, -10, -30, 1], hL: [-58, -6, 20, 1] }, 'out'],
  [T_KICK + 0.55, { lean: -0.1, ptw: 0.1 }], [T_KICK + 0.72, { kick: 0, lean: 0.02, ptw: 0, hipH: 190, hR: HIPS_R, hL: HIPS_L, pR: HIPPOLE_R, pL: HIPPOLE_L, headP: 0.04 }],
  [T_KICK + 1.0, { hipR: -8, roll: -0.05 }],
  // "Oh no, you gotta leave, dude." - points him to the door
  [LT.l4 + 0.1, { headR: 0.12, headP: -0.04 }],
  [T_LEAVE - 0.25, { hR: HIPS_R }], [T_LEAVE + 0.05, { hR: [58, 18, 64, 1], fiR: 1, pR: [0.8, -0.6, -0.2], headY: 0.25, twist: 0.12 }, 'out'],
  [lineEnd('l4') + 0.6, { hR: [58, 16, 62, 1] }], [lineEnd('l4') + 1.2, { hR: HIPS_R, fiR: 0, pR: HIPPOLE_R, headY: 0, twist: 0 }],
]);
function poseL(t, noHair) {
  const k = sample(KL, t);
  addIdle(k, t, 'L', 9, 1);
  const P = Object.assign({ x: LA[0], z: LA[1], kneeOut: 0.12 }, k);
  P.th = thL(t);
  let at = LA, W = null;
  if (t >= W_L3.o.t0) { at = LD; W = W_L3; } else if (t >= W_L2.o.t0) { at = LC; W = W_L2; } else if (t >= W_L1.o.t0) { at = LB; W = W_L1; }
  const fs = standFeet(at[0], at[1], P.th, L_LP); P.footR = fs.R; P.footL = fs.L; P.x = at[0]; P.z = at[1];
  if (W && t < W.t1 + 0.1) {
    const run = W === W_L3, th = P.th, sw = applyWalk(P, W, t, run ? L_RUN : L_STYLE); P.th = th;
    const wl = win(t, W.o.t0, W.t1 + 0.1, 0.25, 0.15);
    for (const s of ['R', 'L']) {
      const a = s === 'R' ? sw.sR : sw.sL, h = run ? pumpHand(s, a, 1.1) : swingHand(s, a, 0.55);
      P['h' + s] = mixArr(P['h' + s], h, wl * (run ? 1 : 0.85)); if (run) P['p' + s] = mixArr(P['p' + s], pumpPole(s), wl);
    }
  } else if (W) {   // standing at the end of a walk: feet where the closing step put them, pivoting with her heading
    const fe = standFeet(at[0], at[1], P.th, { R: [11, 0], L: [-11, 0] }); P.footR = fe.R; P.footL = fe.L;
  }
  if (k.kick > 0.001) {   // the right leg kicks; the left foot stays planted
    const fr = headingFrame(W_L3.th);
    P.footL = v3.lerp(P.footL, [LD[0] - fr.r[0] * 11, 0, LD[1] - fr.r[2] * 11], k.kick);
    P.footR = v3.lerp(P.footR, kickFoot(t), k.kick);
    P.x = lerp(P.x, LD[0] - fr.f[0] * 10, k.kick); P.z = lerp(P.z, LD[1] - fr.f[2] * 10, k.kick);
  }
  if (!noHair) {   // hair trails the head's motion
    const J0 = solve(poseL(t - 0.07, true)), J1 = solve(P), d = v3.sub(J1.head, J0.head), L = v3.len(d);
    P.hairSway = v3.add(v3.mul(d, -0.75 * Math.min(1, 40 / (L + 1e-6))), [0, 0, 0]);
  }
  return P;
}

// ---------------------------------------------------------------- everybody else
const EXTRAS = [
  { id: 'E1', x: 330, z: -650, th: angTo([330, -650], [425, -575]), kind: 'dance', seed: 1 },
  { id: 'E2', x: 425, z: -575, th: angTo([425, -575], [330, -650]), kind: 'dance', seed: 2.3 },
  { id: 'E3', x: -140, z: -770, th: angTo([-140, -770], [-45, -815]), kind: 'talk', seed: 3, cup: 'R' },
  { id: 'E4', x: -45, z: -815, th: angTo([-45, -815], [-140, -770]), kind: 'talk', seed: 4.4, cup: 'L' },
  { id: 'E5', x: 560, z: -900, th: angTo([560, -900], [0, 0]), kind: 'bob', seed: 5, cup: 'R' },
];
const BEAT = 1.86;   // party groove (beats per second)
function poseE(e, t) {
  const s = e.seed, k = baseKeys({ hipH: 188, kneeOut: 0.2 });
  addIdle(k, t, null, s, 1);
  const ph = 2 * Math.PI * BEAT * t + s;
  let sip = 0;
  if (e.kind === 'dance') {
    k.hipH = 182 - 6 * Math.abs(Math.sin(ph / 2)); k.roll = 0.08 * Math.sin(ph / 2); k.twist = 0.2 * Math.sin(ph / 4); k.headP = 0.08 * Math.sin(ph); k.lean = 0.06;
    const a = Math.sin(ph / 2);
    k.hR = [26 + 10 * a, -40 + 50 * Math.max(0, a) * (s > 2 ? 1 : 0.4), 40, 1]; k.hL = [-26 + 10 * a, -40 + 50 * Math.max(0, -a) * (s > 2 ? 1 : 0.4), 40, 1];
    k.pR = [0.8, -0.6, -0.2]; k.pL = [-0.8, -0.6, -0.2];
  } else if (e.kind === 'talk') {
    const g = noise1(t * 0.9, s);
    k.hR = e.cup === 'R' ? [16, -95, 30, 1] : [22 + 14 * g, -84 + 18 * Math.max(0, g), 40, 1];
    k.hL = e.cup === 'L' ? [-16, -95, 30, 1] : [-22 + 14 * g, -84 + 18 * Math.max(0, -g), 40, 1];
    k.pR = [0.7, -0.6, -0.3]; k.pL = [-0.7, -0.6, -0.3];
    k.headP = 0.05 + 0.06 * Math.sin(t * 2.1 + s); k.headR = 0.08 * noise1(t * 0.6, s + 2);
    const cyc = ((t + s * 2.7) % 7.3) / 7.3; sip = bump(cyc, 0.55, 0.16);
    if (sip > 0) { const h = e.cup === 'R' ? 'hR' : 'hL'; k[h] = mixArr(k[h], [e.cup === 'R' ? 6 : -6, -12, 22, 1], Math.min(1, sip * 1.6)); k.headP -= 0.25 * sip; }
    k.hipH += 2 * Math.max(0, Math.sin(t * 9)) * bump(((t + s) % 5.1) / 5.1, 0.2, 0.15);   // laughs
  } else {
    k.headP = 0.1 * Math.sin(ph); k.hipH = 186 - 3 * Math.abs(Math.sin(ph / 2)); k.hR = [16, -95, 30, 1]; k.pR = [0.7, -0.6, -0.3];
    const cyc = ((t + 1.3) % 6.1) / 6.1; sip = bump(cyc, 0.5, 0.18);
    if (sip > 0) { k.hR = mixArr(k.hR, [6, -12, 22, 1], Math.min(1, sip * 1.6)); k.headP -= 0.25 * sip; }
  }
  const P = Object.assign({ x: e.x, z: e.z, th: e.th }, k);
  const fs = standFeet(e.x, e.z, e.th, { R: [16, 2], L: [-16, -2] }); P.footR = fs.R; P.footL = fs.L;
  P.sip = sip;
  return P;
}
