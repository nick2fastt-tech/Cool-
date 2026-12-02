'use strict';
/* Shot list: 22 shots matching the timing and framing of the original scene, staged in one 3D street. */

// ---------------------------------------------------------------- staging
const CAP0 = [-2.0, 0, 6.0], HAWK0 = [-3.3, 0, 4.6], WIDOW0 = [-0.4, 0, 7.2], THOR0 = [2.4, 0, 6.4];
const HULK_P = [1.2, 0, 14.0], HEAD_HIT = [1.0, 2.6, 17.6], T_HIT = 29.27;
const WRECKS = [
  { p: [6.2, 0.95, 19], yaw: 0.4, roll: Math.PI, pivotY: 0.95, wreck: true },
  { p: [-6.4, 0, 24], yaw: -0.7, wreck: true }, { p: [3.6, 0, 33], yaw: 1.2, wreck: true },
  { p: [-4.2, 0, 58], yaw: 0.2, wreck: true }, { p: [7.0, 0, 72], yaw: -0.3, wreck: true },
  { p: [-7.2, 0, -6], yaw: 0.1, wreck: true }, { p: [5.8, 0, -14], yaw: 2.9, col: [92, 96, 104] },
  { p: [-6.8, 0, 96], yaw: 0.5, col: [110, 40, 40] }, { p: [6.4, 0, 128], yaw: -2.8, wreck: true },
];
const FIRES = [[5.4, 0, 20.6, 1.6], [-5.7, 0, 26, 1.2], [3.0, 0, 34.6, 1.4], [-2.5, 0, 44, 1.0], [6.0, 0, 64, 1.8], [-6.0, 0, 90, 1.5], [2.0, 0, 120, 2.2], [-8.2, 0, -4, 1.0], [8.5, 0, 46, 0.9]];
const SMOKES = [[-34, 46, 170], [26, 64, 300], [-22, 32, 420], [32, 90, 640], [5.4, 1, 20.6], [6.0, 1, 64]];
function drawWorld(t, opt = {}) {
  for (const w of WRECKS) if (!(opt.skipCar && opt.skipCar(w))) addCar(w);
  FIRES.forEach((f, i) => { if (vlen(vsub([f[0], 1, f[2]], CAM.pos)) > 6) addFire([f[0], f[1], f[2]], f[3], t, 100 + i); });
  SMOKES.forEach((s, i) => addSmokeColumn(s, t, 300 + i, s[1] > 5 ? 2.2 : 0.8, s[1] > 5 ? 9 : 6));
  if (opt.carcass) addLeviathan(levFlipSpine(60), { jaw: 0.75, hide: p => p[0] < -14.5 });
}
function mouthOf(who, t) {
  for (const d of DIALOGUE) if (d.who === who && t >= d.start - 0.02 && t <= d.end + 0.05) {
    const i = Math.floor((t - d.start) * 100), m = d.mouth;
    return i < 0 || i >= m.length ? 0 : (m[i] + (m[i + 1] ?? m[i])) / 2;
  }
  return 0;
}
function walkPose(phase, base = POSE.stand, stride = 1) {
  const s = Math.sin(phase * 2 * Math.PI), c2 = Math.cos(phase * 2 * Math.PI), p = base.slice();
  p[0] += 4; p[1] = 4 + 24 * s * stride; p[2] = 8 + 22 * Math.max(0, -c2) * stride; p[3] = 92;
  p[4] = 4 - 24 * s * stride; p[5] = 8 + 22 * Math.max(0, c2) * stride; p[6] = 92;
  p[7] = 4 - 22 * s * stride; p[8] = 18; p[9] = 4 + 22 * s * stride; p[10] = 18;
  return p;
}
function flyer(p, v, base) {
  const a = proj(p), b = proj(vadd(p, vmul(vnorm(v), 3)));
  const A = Object.assign({ pos: p, air: true, kind: 'iron', pose: POSE.fly, thrust: 1, noShadow: true }, base);
  if (a && b && Math.hypot(b[0] - a[0], b[1] - a[1]) > a[3] * 1.2) { const dx = b[0] - a[0], dy = b[1] - a[1]; A.absAng = Math.atan2(dx, -dy); A.dir = dx >= 0 ? 1 : -1; }
  else { A.pose = POSE.hover; A.rot = -12; A.dir = A.dir || 1; }
  return A;
}
// the Leviathan flipping over the Hulk after the punch, then collapsing sideways after the missile
const B0 = [0, 0, 1], B1 = vnorm([-0.8, 0, -0.6]);
function flipPhi(t) {
  if (t < T_HIT) return 0;
  if (t < 38.0) return 2.05 * E.inOut(prog(t, T_HIT, 37.6));
  if (t < 40.8) return 2.05 + 0.05 * Math.sin((t - 38) * 3) + (t > 39.35 ? 0.06 * Math.exp(-(t - 39.35) * 2) * Math.sin((t - 39.35) * 30) : 0);
  return lerp(2.05, Math.PI, E.in2(prog(t, 40.8, 41.75)));
}
function levFlipSpine(t) {
  const Phi = flipPhi(t), head = vadd(HEAD_HIT, [0, -0.6 * prog(t, T_HIT, 31), 0]), out = [head];
  let p = head;
  for (let i = 1; i <= LEV_N; i++) {
    const phi = clamp(Phi - (i - 1) * 0.035 * (1 - prog(t, 38, 41.75)), 0, Math.PI);
    const d = phi <= Math.PI / 2 ? vadd(vmul(B0, Math.cos(phi)), vmul([0, 1, 0], Math.sin(phi))) : vadd(vmul(B1, -Math.cos(phi)), vmul([0, 1, 0], Math.sin(phi)));
    p = vadd(p, vmul(d, LEV_SEG));
    if (p[1] < levRadius(i) * 0.7) p = [p[0], levRadius(i) * 0.7, p[2]];
    out.push(p);
  }
  return out;
}
// one straight approach path down the avenue, shared by the shots before the punch
const APPROACH = new Path([[0, 30, 560], [0.4, 26, 330], [0.8, 18, 160], [0.9, 9, 80], [1.0, 3.2, 26], HEAD_HIT]);
function approachHead(t) {   // arc length of the head on APPROACH at time t (arrives at the punch at T_HIT)
  const keys = [[12.7, 220], [16.2, 270], [19.84, 330], [23.28, 420], [26.28, 500], [T_HIT, APPROACH.len]];
  return track(t, keys.map((k, i) => i ? [k[0], k[1], i === keys.length - 1 ? 'in2' : 'lin'] : k));
}

function camRel(pos, target, df, dr, y = 0) { const f = vnorm([target[0] - pos[0], 0, target[2] - pos[2]]); return [pos[0] + f[0] * df + f[2] * dr, y, pos[2] + f[2] * df - f[0] * dr]; }
const CARC = levFlipSpine(60), CN = [0.6, 0, -0.8];   // the fallen body and its side normal
const carcTop = i => vadd(CARC[i], [0, levRadius(i) * 0.92, 0]);

// ---------------------------------------------------------------- shots
const DEB = {};   // precomputed debris / dust systems
DEB.burst = makeDebris(11, 70, [-14, 64, 146], 6, 15, 0.45, ['rock', 'rock', 'glass']);
DEB.burstDust = makeDust(12, 26, [-12, 64, 146], 8, 12, 0.45, 7, 3.4);
DEB.crash1 = makeDebris(13, 26, [6.0, 1, 33], 2, 7, 11.62, ['metal', 'rock', 'glass']);
DEB.crash2 = makeDebris(14, 26, [2.8, 1, 8], 2, 7, 12.08, ['metal', 'rock', 'glass']);
DEB.crashDust = makeDust(15, 20, [4, 1, 22], 10, 6, 11.6, 3, 2.6);
DEB.punch = makeDebris(16, 60, [1.0, 2.8, 16.6], 2.5, 11, T_HIT, ['metal', 'metal', 'rock']);
DEB.punchDust = makeDust(17, 22, [1.0, 2.0, 16.8], 4, 9, T_HIT, 3.5, 3);
DEB.missile = makeDebris(18, 60, [-2, 18, 12], 6, 14, 39.35, ['metal', 'metal', 'rock']);
DEB.fallDust = makeDust(19, 46, [-9, 1, 6], 26, 10, 41.55, 6, 4);
DEB.fall = makeDebris(20, 50, [-8, 1, 6], 26, 8, 41.6, ['rock', 'metal', 'glass']);
DEB.land = makeDust(21, 8, [1.13, 0.2, 2.65], 1.2, 5, 50.1, 0.9, 1.1, [170, 166, 160]);
const CIVS = Array.from({ length: 14 }, (_, i) => ({ x: R(-8, 8), z: R(24, 70), v: R(4, 6.5), ph: rand() }));
const CRASH_CARS = [
  { p: [6.0, 0, 33], yaw: 0.05, t: 11.62, v: [6, 9, -3], spin: [0.4, 2.2, 3.5] },
  { p: [2.8, 0, 8], yaw: -0.1, t: 12.08, v: [5, 8, -7], spin: [1.2, -1.5, -4.2] },
];
function crashCar(cc, t) {
  const u = t - cc.t; if (u < 0) return { p: cc.p, yaw: cc.yaw };
  let y = cc.v[1] * u - 0.5 * GRAV * u * u; const tl = 2 * cc.v[1] / GRAV;
  if (u > tl) y = Math.max(0, 1.2 * Math.sin(Math.PI * clamp((u - tl) / 0.5)) * Math.exp(-(u - tl)));
  const k = Math.min(u, tl + 0.6);
  return { p: [cc.p[0] + cc.v[0] * k, y, cc.p[2] + cc.v[2] * k], yaw: cc.yaw + cc.spin[1] * k, pitch: cc.spin[0] * k, roll: cc.spin[2] * k, pivotY: 0.9, wreck: u > 0.2 };
}
const TEAM_ANG = { hulk: 0, iron: 60, hawk: 120, thor: 180, widow: 240, cap: 300 }, CIRCLE = [0, 0, 2], CIRCLE_R = 1.3;
const circlePos = who => { const a = TEAM_ANG[who] * D2R; return [CIRCLE[0] + Math.sin(a) * CIRCLE_R, 0, CIRCLE[2] + Math.cos(a) * CIRCLE_R]; };
const circleFace = who => { const a = TEAM_ANG[who] * D2R; return [Math.sin(a), 0, Math.cos(a)]; };
const orbitAng = t => t < 49 ? -8 : -8 + 450 * E.sine(prog(t, 49, 58.4));

SHOTS = [
  // 1. the Leviathan bursts out of a building chasing Iron Man
  { t0: 0, t1: 3.64, shakes: [[0.45, 0.35, 0.3]],
    path: new Path([[-40, 66, 150], [-14, 64, 146], [12, 60, 138], [42, 55, 126], [84, 50, 112], [130, 46, 96]]),
    cam(t, u) { return { pos: [3, 1.8, 62 - u * 0.8], target: vlerp([-6, 70, 150], [16, 56, 128], E.sine(u / 3.64)), fov: 55 }; },
    draw(t, u) {
      drawWorld(t);
      const s = 26 + 34 * (t - 0.45);
      addLeviathan(this.path.spine(s), { jaw: 0.7, hide: p => p[0] < -14.5 });
      const ipAt = tt => { const ss = 26 + 34 * (tt - 0.45); return vadd(this.path.at(ss + 26 + 8 * (tt - this.t0)), [0, 3 - 2 * (tt - this.t0), -14 - 4 * (tt - this.t0)]); };
      const ip = ipAt(t);
      addTrail([0, 0.08, 0.16, 0.24, 0.32, 0.4].map(d => ipAt(t - d)), '255,255,255', 0.9);
      addActor(Object.assign(flyer(ip, vsub(ipAt(t + 0.05), ip), {}), { scale: 1.6 }));
      addDebris(DEB.burst, t); addDust(DEB.burstDust, t);
    } },
  // 2. Cap and Hawkeye look up; Banner in the foreground
  { t0: 3.64, t1: 4.48,
    C: [-0.9, 1.65, 4.6], T: [-2.1, 1.8, 6.1],
    cam(t, u) { return { pos: vadd(this.C, [0.04 * u, 0, 0.12 * u]), target: this.T, fov: 40 }; },
    draw(t, u) {
      drawWorld(t);
      addActor({ kind: 'cap', pos: camRel(this.C, this.T, 1.9, -0.15), face: [0.45, 0, 1], pose: POSE.lookup, shield: 'F' });
      addActor({ kind: 'hawk', pos: camRel(this.C, this.T, 3.4, 0.6), face: [0.4, 0, 1], pose: POSE.lookup });
      addActor({ kind: 'banner', pos: camRel(this.C, this.T, 0.85, 0.52), face: [0.4, 0, 1], pose: POSE.lookup });
    } },
  // 3. Thor looks up
  { t0: 4.48, t1: 5.24,
    cam(t, u) { return { pos: [1.55, 1.42, 5.25 + u * 0.08], target: [2.4, 1.78, 6.4], fov: 38 }; },
    draw(t, u) { drawWorld(t); addActor({ kind: 'thor', pos: THOR0, face: [-0.3, 0, 1], pose: POSE.lookup, t, wind: 0.2 }); } },
  // 4. Black Widow: "I don't see how that's a party."
  { t0: 5.24, t1: 7.36,
    cam(t, u) { return { pos: [0.45 + 0.04 * Math.sin(u * 1.3), 1.58, 5.95 + u * 0.06], target: [-0.4, 1.66, 7.2], fov: 34 }; },
    draw(t, u) {
      drawWorld(t);
      const p = POSE.lookup.slice(); p[11] = 16 + 4 * Math.sin(u * 2); p[7] = 12; p[8] = 30;
      addActor({ kind: 'widow', pos: WIDOW0, face: [0.5, 0, 1], pose: p, mouth: mouthOf('widow', t) });
    } },
  // 5. the Leviathan turns the corner, Iron Man leading it
  { t0: 7.36, t1: 8.88, shakes: [[8.4, 0.12, 0.4]],
    path: new Path([[160, 52, 242], [70, 48, 242], [24, 42, 238], [3, 36, 214], [0, 30, 160], [0, 22, 100], [0, 16, 40], [0, 14, -40]]),
    cam(t, u) { return { pos: [-2, 2.4, 40], target: vlerp([8, 38, 236], [1, 25, 140], E.sine(u / 1.52)), fov: 50 }; },
    draw(t, u) {
      drawWorld(t);
      const s = 85 + 70 * u;
      addLeviathan(this.path.spine(s), { jaw: 0.8 });
      addActor(flyer(this.path.at(s + 34), vsub(this.path.at(s + 38), this.path.at(s + 30)), {}));
    } },
  // 6. it roars right over the camera
  { t0: 8.88, t1: 9.80, shakes: [[9.05, 0.25, 0.5]],
    path: new Path([[0, 15, 300], [0, 15, 0], [0, 15, -300]]),
    cam(t, u) { return { pos: [0, 1.6, 60], target: [0, 14, 92 - u * 10], fov: 72 }; },
    draw(t, u) { drawWorld(t); addLeviathan(this.path.spine(205 + 135 * u), { jaw: 0.9 }); } },
  // 7. street level: it swoops down the avenue, tossing taxis
  { t0: 9.80, t1: 12.72, shakes: [[11.55, 0.18, 0.3], [11.95, 0.3, 0.3]],
    path: new Path([[70, 55, 140], [24, 24, 80], [7, 7, 36], [4, 4.6, 5], [3.5, 5, -35], [3, 6, -90]]),
    cam(t, u) { return { pos: [-5, 1.5, -15], target: vlerp([2, 6, 60], [4, 4.5, 20], E.sine(prog(u, 1.2, 2.92))), fov: 52 }; },
    draw(t, u) {
      drawWorld(t, { skipCar: w => w.p[2] > -20 && w.p[2] < 40 });
      for (const [x, z0, v, col] of [[-6.6, 120, -11, null], [-2.3, 150, -9, [80, 90, 110]], [6.6, 70, 10, null], [2.2, 60, 8, null]]) {
        const z = z0 + v * u; if (z > 40) addCar({ p: [x, 0, z], yaw: v < 0 ? Math.PI : 0, col });
      }
      for (const cc of CRASH_CARS) addCar(crashCar(cc, t));
      addLeviathan(this.path.spine(20 + 67.5 * (t - 10.0)), { jaw: 0.8 });
      addDebris(DEB.crash1, t); addDebris(DEB.crash2, t); addDust(DEB.crashDust, t);
    } },
  // 8. Banner walks toward it; Cap in the foreground
  { t0: 12.72, t1: 16.20,
    cam(t, u) { return { pos: [-1.45, 1.62, 4.5 + u * 0.1], target: VERT ? [-0.2, 1.35, 22] : [0.6, 1.35, 22], fov: 42 }; },
    draw(t, u) {
      drawWorld(t);
      addActor({ kind: 'cap', pos: CAP0, dir: 1, pose: POSE.stand, shield: 'F', mouth: mouthOf('cap', t) });
      const bp = vlerp([0.6, 0, 8.2], [1.0, 0, 12.2], u / 3.48);
      addActor({ kind: 'banner', pos: bp, dir: 1, pose: walkPose(u * 0.85, POSE.stand, 0.8) });
      addLeviathan(APPROACH.spine(approachHead(t)), { jaw: 0.6 });
    } },
  // 9. Cap: "Doctor Banner, now might be a really good time for you to get angry."
  { t0: 16.20, t1: 19.84,
    cam(t, u) { return { pos: [-1.35 + u * 0.03, 1.66, 7.7 - u * 0.05], target: [-2.0, 1.74, 6.0], fov: 36 }; },
    draw(t, u) {
      drawWorld(t);
      const p = POSE.talk.slice(); p[11] = 6 * Math.sin(u * 1.6); p[7] = 14 + 6 * Math.sin(u * 2.2);
      addActor({ kind: 'cap', pos: CAP0, dir: -1, pose: p, shield: 'F', mouth: mouthOf('cap', t) });
      addActor({ kind: 'hawk', pos: HAWK0, dir: -1, pose: POSE.stand });
    } },
  // 10. Banner looks back: "That's my secret, Cap."
  { t0: 19.84, t1: 23.28,
    cam(t, u) { return { pos: [2.3, 1.55, 10.0 + u * 0.15], target: VERT ? [-2.7, 1.6, 30] : [0.2, 1.6, 30], fov: 42 }; },
    draw(t, u) {
      drawWorld(t);
      const look = t > 20.55 && t < 22.35, step = prog(t, 22.5, 23.28);
      const p = step > 0 ? walkPose(step * 0.7, POSE.stand, 0.7) : POSE.stand.slice();
      p[11] = look ? -4 : 4;
      addActor({ kind: 'banner', pos: vlerp([1.1, 0, 13.0], [1.1, 0, 13.7], step), dir: 1, headDir: look ? -1 : 1, pose: p, mouth: mouthOf('banner', t) });
      addLeviathan(APPROACH.spine(approachHead(t)), { jaw: 0.7 });
    } },
  // 11. Banner close-up: "I'm always angry."
  { t0: 23.28, t1: 26.28,
    cam(t, u) { return { pos: [2.6 - u * 0.05, 1.62, 11.4 + u * 0.04], target: [1.1, 1.62, 13.0], fov: 34 }; },
    draw(t, u) {
      drawWorld(t);
      const p = POSE.stand.slice(); p[11] = t < 24.6 ? 18 : 2; p[0] = 2;
      addActor({ kind: 'banner', pos: [1.1, 0, 13.0], dir: -1, pose: p, mouth: mouthOf('banner', t) });
      addLeviathan(APPROACH.spine(approachHead(t)), { jaw: 0.8 });
    } },
  // 12. he turns, transforms into the Hulk and winds up
  { t0: 26.28, t1: 29.20, shakes: [[27.3, 0.05, 0.6], [27.8, 0.06, 0.6]],
    cam(t, u) { const k = E.inOut(prog(t, 26.6, 28.6)); return { pos: vlerp([-1.6, 1.4, 12.0], [-4.2, 1.9, 10.4], k), target: vlerp([1.2, 1.7, 14.0], [1.4, 2.5, 14.4], k), fov: 44 }; },
    draw(t, u) {
      drawWorld(t);
      const g = E.inOut(prog(t, 27.0, 28.1)), hulk = g > 0.45;
      const p = ptrack(t, [[26.3, POSE.stand], [26.8, [24, 14, 20, 92, -12, 16, 88, 40, 30, -30, 30, -10]], [27.4, [20, 18, 24, 92, -16, 18, 88, 60, 20, -60, 20, 10]], [28.1, POSE.hulkstand], [29.0, POSE.windup]]);
      addActor({ kind: hulk ? 'hulk' : 'banner', pos: HULK_P, dir: -1, pose: p, scale: 1 + 0.5 * g, thick: 1 + 1.6 * g, headScale: 1 - 0.15 * g, shirt: prog(t, 27.1, 28.3) * (t < 28.4 ? 1 : 0), mouth: hulk ? 0.25 + 0.2 * Math.sin(t * 9) : 0 });
      addLeviathan(APPROACH.spine(approachHead(t)), { jaw: 0.9 });
    } },
  // 13. the punch
  { t0: 29.20, t1: 30.72, shakes: [[T_HIT, 0.5, 0.25]],
    cam(t, u) { return { pos: [12.0, 1.5, 15.4 - u * 0.3], target: [1.0, 3.0, 16.4], fov: 58 }; },
    draw(t, u) {
      drawWorld(t, { skipCar: w => w.p[2] > 12 && w.p[2] < 24 });
      addActor({ kind: 'hulk', pos: HULK_P, dir: 1, pose: t < T_HIT ? ptrack(t, [[29.2, POSE.windup], [T_HIT, POSE.punch]]) : POSE.punch, scale: 1.5, thick: 2.6, headScale: 0.85, mouth: 0.5 });
      addLeviathan(t < T_HIT ? APPROACH.spine(approachHead(t)) : levFlipSpine(t), { jaw: 1 });
      addDebris(DEB.punch, t); addDust(DEB.punchDust, t);
      const k = t - T_HIT;
      if (k > 0 && k < 0.18) addFlash(0.55 * (1 - k / 0.18));
      if (k > 0 && k < 0.5) { const s = proj(HEAD_HIT); if (s) add(-1e8, c => { c.strokeStyle = `rgba(255,255,255,${0.8 * (1 - k / 0.5)})`; c.lineWidth = 18 * Q * (1 - k / 0.5); c.beginPath(); c.arc(s[0], s[1], s[3] * (2 + 30 * k), 0, 7); c.stroke(); }); }
    } },
  // 14. side view: the body flips over the Hulk
  { t0: 30.72, t1: 33.64, shakes: [[32.6, 0.06, 0.5]],
    cam(t, u) { return { pos: [24 - u * 0.4, 1.6, 8], target: [1.5, 6 + u * 1.5, 16], fov: 60 }; },
    draw(t, u) {
      drawWorld(t);
      addRailing(4, 40, 20.5);
      addActor({ kind: 'hulk', pos: HULK_P, dir: 1, pose: [30, 40, 50, 90, -30, 20, 88, 70, 40, 60, 40, -5], scale: 1.5, thick: 2.6, headScale: 0.85 });
      addLeviathan(levFlipSpine(t), { jaw: 1 }); addDust(DEB.punchDust, t);
    } },
  // 15. overhead: the body arcs over the street, people running
  { t0: 33.64, t1: 35.96,
    cam(t, u) { return { pos: [2 + u * 1.5, 72, -10], target: [0, 0, 22], fov: 50, roll: 0.15 }; },
    draw(t, u) {
      drawWorld(t);
      for (const cv of CIVS) { const z = cv.z - cv.v * (t - 33); addActor({ kind: 'civ', pos: [cv.x, 0, z], face: [0, 0, -1], pose: walkPose(cv.ph + t * 2.4, POSE.stand, 1.3), noShadow: true }); }
      addActor({ kind: 'hulk', pos: HULK_P, face: [0, 0, 1], pose: POSE.hulkstand, scale: 1.5, thick: 2.6, headScale: 0.85 });
      addLeviathan(levFlipSpine(t), { jaw: 1 });
    } },
  // 16. low angle: the body arches against the sky
  { t0: 35.96, t1: 37.68,
    cam(t, u) { return { pos: [-8, 1.8, -14], target: [-1, 30 + u * 3, 16], fov: 55 }; },
    draw(t, u) { drawWorld(t); addLeviathan(levFlipSpine(t), { jaw: 1 }); addDust(DEB.punchDust, t); } },
  // 17. Iron Man along the facade: "Hold on!" and fires the missile
  { t0: 37.68, t1: 39.24,
    cam(t, u) { return { pos: [-11.2, 26, -19 + u * 0.8], target: [-10.2, 26.6, 40], fov: 30 }; },
    draw(t, u) {
      drawWorld(t);
      const z = lerp(6, -15, u / 1.56), p = [-10.5, 26.6 - u * 0.4, z];
      addActor(Object.assign(flyer(p, [0, 0, -1], { mouth: mouthOf('iron', t), palm: t > 38.85 ? 1 : 0 }), { pose: POSE.hover, rot: -18, dir: 1 }));
      if (t > 38.95) addFlash(Math.min(0.9, (t - 38.95) * 4), '235,245,255');
    } },
  // 18. the missile detonates inside the Leviathan
  { t0: 39.24, t1: 40.80, shakes: [[39.35, 0.35, 0.4]],
    cam(t, u) { return { pos: [-30, 6, -20], target: [0, 26, 14], fov: 50 }; },
    draw(t, u) {
      drawWorld(t);
      const sp = levFlipSpine(t), k = t - 39.35;
      addLeviathan(sp, { jaw: 1, glow: i => k > 0 ? Math.max(0, 1 - Math.abs(i - 12) / 7) * Math.exp(-k * 1.2) : 0 });
      if (k < 0) { const m = vlerp([-40, 10, -30], sp[12], prog(t, 39.24, 39.35)); addFireball(m, 0.9, 0.2); }
      else { for (let j = 0; j < 6; j++) addFireball(sp[8 + j], 7, clamp(k / 1.3 - j * 0.05), -2); addDebris(DEB.missile, t); if (k < 0.2) addFlash(0.7 * (1 - k / 0.2), '220,235,255'); }
    } },
  // 19. it crashes down onto the street
  { t0: 40.80, t1: 42.68, shakes: [[41.6, 0.6, 0.35]],
    cam(t, u) { return { pos: [-4.0, 1.0, -3.0 - u * 0.3], target: [-9, 3.5, 9], fov: 52 }; },
    draw(t, u) {
      drawWorld(t);
      const crushed = t > 41.62;
      addCar({ p: [-8.8, 0, 6.2], yaw: 0.3, wreck: crushed, pitch: crushed ? 0.08 : 0, roll: crushed ? 0.05 : 0 });
      addLeviathan(levFlipSpine(t), { jaw: 1, hide: p => p[0] < -14.5 });
      addDust(DEB.fallDust, t); addDebris(DEB.fall, t);
    } },
  // 20. Chitauri soldiers clinging to the armour
  { t0: 42.68, t1: 45.32, shakes: [[42.7, 0.08, 0.6]],
    cam(t, u) { return { pos: vadd(vsub(CARC[0], vmul(B1, 3.2 - u * 0.5)), [0, 8.4, 0]), target: vadd(carcTop(5), [0, 0.4, 0]), fov: 46, roll: -0.36 }; },
    draw(t, u) {
      drawWorld(t);
      const sp = CARC; addLeviathan(sp, { jaw: 0.75, hide: p => p[0] < -14.5 });
      [[2, 0.1, 1], [3, -0.1, -1], [5, 0.2, 1], [6, 0.0, -1]].forEach(([i, off, d], j) => {
        const p = vadd(carcTop(i), [0, off, 0]);
        const fall = j === 1 ? prog(t, 44.2, 45.2) : 0;
        addActor({ kind: 'chit', pos: vadd(p, [0, -6 * fall * fall, 0]), air: true, dir: d, pose: POSE.cling, rot: 25 * Math.sin(t * 2 + j), scale: 0.95, noShadow: true, dz: -3 });
      });
      addSmokeColumn([-10, 3, -4], t, 900, 0.8, 7);
    } },
  // 21. a Chitauri soldier screeches
  { t0: 45.32, t1: 47.36,
    cam(t, u) { const P = carcTop(3); return { pos: vadd(vadd(P, vmul(CN, 2.3)), [0.3, 1.25, 0]), target: vadd(P, [0, 1.15, 0]), fov: 40, roll: -0.12 }; },
    draw(t, u) {
      drawWorld(t);
      addLeviathan(CARC, { jaw: 0.75, hide: p => p[0] < -14.5 });
      const sc = prog(t, 46.0, 46.4) * (1 - prog(t, 47.1, 47.36));
      addActor({ kind: 'chit', pos: carcTop(3), dir: 1, pose: ptrack(t, [[45.4, POSE.cling], [46.0, POSE.stand], [46.4, POSE.screech]]), mouth: sc * (0.8 + 0.2 * Math.sin(t * 40)) });
    } },
  // 22. the Hulk roars, Iron Man lands and the camera circles the assembled team
  { t0: 47.36, t1: DUR + 0.1, shakes: [[50.1, 0.08, 0.3]],
    cam(t, u) {
      if (t < 49) { const k = E.inOut(prog(t, 47.36, 49)), C = CIRCLE, a0 = (orbitAng(49) * D2R + 0.35); return { pos: vlerp(vadd(C, [1.5, 0.9, 6.0]), vadd(C, [Math.sin(a0) * 4.8, 1.0, Math.cos(a0) * 4.8]), k), target: vlerp(vadd(C, [0, 2.1, 1.3]), vadd(C, [0, 1.35, 0]), k), fov: 48 }; }
      const a = orbitAng(t) * D2R, r = 4.8, h = lerp(1.0, 1.45, E.inOut(prog(t, 49, 51)));
      return { pos: [CIRCLE[0] + Math.sin(a + 0.35) * r, h, CIRCLE[2] + Math.cos(a + 0.35) * r], target: [CIRCLE[0], 1.35, CIRCLE[2]], fov: 50 };
    },
    draw(t, u) {
      drawWorld(t);
      const act = (who, a, b) => prog(t, a, b);
      // Hulk: roar, then stands with the team
      addActor({ kind: 'hulk', pos: circlePos('hulk'), face: circleFace('hulk'), pose: t < 49.2 ? POSE.roar : ptrack(t, [[49.2, POSE.roar], [49.9, POSE.hulkstand], [54.3, POSE.hulkstand], [54.7, POSE.roar], [55.4, POSE.hulkstand]]), scale: 1.5, thick: 2.6, headScale: 0.85, mouth: t < 49.1 ? 0.95 + 0.05 * Math.sin(t * 30) : 0.9 * Math.sin(Math.PI * prog(t, 54.3, 55.4)) });
      // Iron Man flies down and lands
      const land = 50.1, ip = circlePos('iron');
      if (t < land) { const k = E.out(prog(t, 47.4, land)); addActor(Object.assign(flyer(vlerp([ip[0] + 3, 24, ip[2] - 8], [ip[0], 0.9, ip[2]], k), [0, -1, 0], {}), { pose: POSE.hover, rot: 0, dir: 1, thrust: 1 })); }
      else addActor({ kind: 'iron', pos: ip, face: circleFace('iron'), pose: ptrack(t, [[land, POSE.land], [50.8, POSE.land], [51.4, POSE.ready]]), palm: 0.6 });
      addDust(DEB.land, t);
      const hk = act('hawk', 50.4, 51.3);
      addActor({ kind: 'hawk', pos: circlePos('hawk'), face: circleFace('hawk'), pose: ptrack(t, [[50.3, POSE.ready], [50.9, POSE.aim]]), draw: hk });
      addActor({ kind: 'thor', pos: circlePos('thor'), face: circleFace('thor'), pose: ptrack(t, [[51.2, POSE.ready], [51.8, POSE.hammer]]), t, wind: 0.5 + 0.3 * Math.sin(t * 2) });
      addActor({ kind: 'widow', pos: circlePos('widow'), face: circleFace('widow'), pose: ptrack(t, [[52.5, POSE.ready], [53.0, POSE.pistol]]), pistol: true, cock: Math.sin(Math.PI * prog(t, 52.9, 53.3)) });
      addActor({ kind: 'cap', pos: circlePos('cap'), face: circleFace('cap'), pose: ptrack(t, [[53.2, POSE.ready], [53.8, POSE.shield]]), shield: 'F' });
    } },
];
