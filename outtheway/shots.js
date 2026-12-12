'use strict';
// ---------------------------------------------------------------- shots: side-on, long lenses (it plays flat, like 2D)
const sine = (t, a, b) => E.sine(prog(t, a, b));
const CZ = -2600, CY = 800;
const side = (cx, ty, f) => ({ pos: [cx, CY, CZ], tgt: [cx, ty, 200], f });
const S_CUTS = [0, 2.0, 3.4, 6.6, 7.35, 10.2, 13.1, 15.95, 16.95, DUR + 0.01];
const mkShots = defs => defs.map((d, i) => ({ t0: S_CUTS[i], t1: S_CUTS[i + 1], cam: t => d(t, sine(t, S_CUTS[i], S_CUTS[i + 1])) }));
const H_SHOTS = mkShots([
  (t, s) => side(lerp(-230, -270, s), 215, lerp(2600, 2750, s)),     // A in the road on his phone, the traffic going past
  (t, s) => side(lerp(300, 340, s), 210, 2700),                       // a car comes in and stops right by him
  (t, s) => side(lerp(140, 165, s), 215, lerp(3500, 3650, s)),       // the guy gets out: "Bro, can you get out of the way?"
  (t, s) => side(-305, 222, lerp(5100, 5300, s)),                     // "No."
  (t, s) => side(lerp(190, 215, s), 215, 3300),                       // the bag, the door, the gummy bears
  (t, s) => side(lerp(-170, -195, s), 220, lerp(4250, 4400, s)),     // "Yo, I'm not moving bro..."
  (t, s) => side(lerp(560, 580, s), 222, lerp(4250, 4400, s)),       // "I AM in another lane!"
  (t, s) => side(180, 215, 3300),                                     // the phone
  (t, s) => side(lerp(555, 570, s), 230, lerp(5000, 5200, s)),       // the windshield
]);
const V_SHOTS = mkShots([
  (t, s) => side(lerp(-330, -300, s), 235, lerp(3300, 3450, s)),
  (t, s) => side(lerp(-60, -20, s), 240, 2700),
  (t, s) => side(lerp(130, 150, s), 245, lerp(2650, 2750, s)),
  (t, s) => side(-318, 228, lerp(5600, 5800, s)),
  (t, s) => side(lerp(170, 190, s), 245, 2550),
  (t, s) => side(lerp(-300, -310, s), 228, lerp(5000, 5200, s)),
  (t, s) => side(lerp(560, 575, s), 232, lerp(4700, 4900, s)),
  (t, s) => side(160, 245, 2450),
  (t, s) => side(lerp(455, 470, s), 240, lerp(4000, 4200, s)),
]);
const SHOTS = VERT ? V_SHOTS : H_SHOTS;
const shotAt = t => t < 0 ? SHOTS[0] : SHOTS.find(s => t >= s.t0 && t < s.t1) || SHOTS[SHOTS.length - 1];

// a slow handheld drift, a bump as the car stops, and a jolt when the phone hits the glass
const shake = (t, t0, a, d, fr) => a * decay(t, t0, d) * Math.sin(TAU * fr * (t - t0));
const driftAt = t => [1.1 * noise1(t * 0.5, 1) + shake(t, T_HIT, 7, 0.07, 13), 1.1 * noise1(t * 0.45, 2) + shake(t, T_HIT, 9, 0.07, 11) + shake(t, T_STOP, 2, 0.08, 9)];
const sceneCam = (shot, t) => { const d = driftAt(t); return makeCam(Object.assign({}, shot.cam(t), { sx: d[0], sy: d[1] })); };

// ---------------------------------------------------------------- one picture
function drawScene(c, C, t) {
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  c.setTransform(Q, 0, 0, Q, 0, 0);
  drawRoad(c, C);
  const traffic = TRAFFIC.map(T => trafficCar(T, t)).filter(car => carVisible(C, car));
  const lane = L => traffic.filter((car, i) => car.z === LANES[L].z);
  const carB0 = carB(t), JA = solve(poseA(t)), JB = solve(poseB(t)), out = B_OUT(t);
  // far lanes
  for (const L of ['L4', 'L3']) { for (const car of lane(L)) carShadow(c, C, car); for (const car of lane(L)) drawCar(c, C, car); }
  carShadow(c, C, carB0); bodyShadows(c, C, JA); if (out) bodyShadows(c, C, JB);
  // the bears lying about on the road
  if (!BEARS) bearsSetup();
  const bearsNow = BEARS.map(b => [b, bearAt(b, t)]).filter(([, s]) => s);
  for (const [b, s] of bearsNow) if (s.p[1] < 9 && s.p[2] > ZSIDE) drawBear(c, C, s.p, s.ang, b.ci);
  // the bag goes with his hand
  const bag = bagAt(t, JB), bagHeld = bag && t < T_BAGDROP;
  const propsB = bagHeld ? [{ side: 'R', draw: (c2, C2) => drawBag(c2, C2, bag.p, bag.ang, bag.flat), depth: C2 => depth(C2, JB.handR) - 6 }] : [];
  const drawB = c2 => drawBody(c2, C, JB, { props: propsB });
  // B's car (and B, while he's still in it)
  drawCar(c, C, carB0, out ? null : drawB);
  drawDoor(c, C, carB0);
  // A, with his phone
  const ph = phoneAt(t, JA), phHeld = t < T_PREL;
  const propsA = phHeld ? [{ side: 'R', draw: (c2, C2) => drawPhone(c2, C2, ph.ctr, ph.ax, ph.nrm), depth: C2 => depth(C2, ph.ctr) }] : [];
  drawBody(c, C, JA, { props: propsA });
  if (out) drawB(c);
  if (bag && !bagHeld) drawBag(c, C, bag.p, bag.ang, bag.flat);
  for (const [b, s] of bearsNow) if (!(s.p[1] < 9 && s.p[2] > ZSIDE)) drawBear(c, C, s.p, s.ang, b.ci);
  if (!phHeld) drawPhone(c, C, ph.ctr, ph.ax, ph.nrm);
  // the near lane
  for (const car of lane('L1')) { carShadow(c, C, car); drawCar(c, C, car); }
  c.setTransform(1, 0, 0, 1, 0, 0);
}

// ---------------------------------------------------------------- a frame: motion-blurred subframes (never across a cut)
const grp = mkCanvas(), grpc = grp.getContext('2d');
window.renderFrame = f => {
  const t = f / FPS, shot = shotAt(t), lo = shot.t0, hi = shot.t1 - 1e-4, n = NSUB, ng = Math.ceil(n / 8);
  let done = 0;
  for (let g = 0; g < ng; g++) {
    const k0 = Math.round(g * n / ng), k1 = Math.round((g + 1) * n / ng), dst = ng > 1 ? grpc : ctx;
    for (let k = k0; k < k1; k++) {
      const tk = clamp(t + ((k + 0.5) / n - 0.5) * SHUTTER / FPS, lo, hi);
      drawScene(tctx, sceneCam(shot, tk), tk);
      dst.setTransform(1, 0, 0, 1, 0, 0); dst.globalAlpha = 1 / (k - k0 + 1); dst.drawImage(tmp, 0, 0);
    }
    if (ng > 1) { done += k1 - k0; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = (k1 - k0) / done; ctx.drawImage(grp, 0, 0); }
  }
  ctx.globalAlpha = 1;
};
window.NFRAMES = Math.round(FPS * DUR);

// ---------------------------------------------------------------- timing for the soundtrack (node render.js events cues.json)
const r3 = v => Math.round(v * 1000) / 1000;
function ear(t, p) {   // where a sound at world point p sits: pan -1..1 (by the picture at that moment) and distance
  const C = makeCam(shotAt(t).cam(t)), q = proj(C, p), d = v3.len(v3.sub(p, C.pos));
  const pan = q[2] > C.near ? (q[0] / DW) * 2 - 1 : Math.sign(v3.dot(v3.sub(p, C.pos), C.right));
  return { pan: r3(clamp(pan, -1, 1)), dist: Math.round(d) };
}
function bSteps() {
  const out = [];
  for (const s of ['R', 'L']) for (const [, t1, to] of BFEET[s][1]) out.push({ t: r3(t1), foot: s, who: 'B', ...ear(t1, [carBX(t1) + to[0], 0, to[2]]) });
  out.push({ t: r3(T_WIND + 0.1), foot: 'L', who: 'A', ...ear(T_WIND + 0.1, A_FL2) });
  return out.sort((a, b) => a.t - b.t);
}
function bearCues() {
  if (!BEARS) bearsSetup();
  const out = [];
  for (const b of BEARS) {   // every bounce: a hit on A, then the road
    let prevVy = 0;
    for (let i = 1; i < b.samples.length - 1; i++) {
      const p0 = b.samples[i - 1], p1 = b.samples[i], p2 = b.samples[i + 1], t = b.t0 + i * b.dt;
      const vy0 = (p1[1] - p0[1]) / b.dt, vy1 = (p2[1] - p1[1]) / b.dt, vx0 = (p1[0] - p0[0]) / b.dt, vx1 = (p2[0] - p1[0]) / b.dt;
      const road = p1[1] <= 7.5 && vy0 < -60 && vy1 >= 0, body = p1[1] > 7.5 && Math.abs(vx1 - vx0) > 400;
      if (road || body) out.push({ t: r3(t), kind: body ? 'body' : 'road', v: Math.round(Math.hypot(vx0, vy0)), ...ear(t, p1.slice(0, 3)) });
      prevVy = vy1;
    }
  }
  return out.sort((a, b) => a.t - b.t);
}
window.CUES = {
  dur: DUR, fps: FPS, lines: LT,
  T: { BRAKE: T_BRAKE, STOP: T_STOP, DOOR0: T_DOOR0, DOOR1: T_DOOR1, SWING0: T_SWING0, UP0: T_UP0, UP1: T_UP1, FED: T_FED, IN0: T_IN0, IN1: T_IN1,
       BAG: T_BAG, OUT: T_OUT, SLAM: T_SLAM, THROWS: T_THROWS, LOOK2: T_LOOK2, TURNA: T_TURNA, WIND: T_WIND, PREL: T_PREL, HIT: T_HIT, BAGDROP: T_BAGDROP },
  carB: { v0: Math.round(V_B0), xStop: XF_STOP, z: LANE_Z, ear: ear(T_STOP, [XF_STOP + 550, 60, ZSIDE]) },
  traffic: TRAFFIC.map(T => ({ lane: T.lane, z: LANES[T.lane].z, dir: LANES[T.lane].dir, tc: T.tc, v: T.v, honk: T.honk })),
  shotsX: SHOTS.map(s => ({ t0: r3(s.t0), t1: r3(Math.min(s.t1, DUR)), x: Math.round(s.cam((s.t0 + s.t1) / 2).pos[0]) })),
  steps: bSteps(),
  bears: bearCues(),
  ears: {
    a1: ear(LT.a1 + 0.2, solve(poseA(LT.a1 + 0.2)).head), a2: ear(LT.a2 + 1, solve(poseA(LT.a2 + 1)).head),
    b1: ear(LT.b1 + 1, solve(poseB(LT.b1 + 1)).head), b2: ear(LT.b2 + 1.5, solve(poseB(LT.b2 + 1.5)).head),
    door: ear(T_DOOR0, onCar(T_DOOR0, 560, 190)), hit: ear(T_HIT, onCar(T_HIT, ...CAR.crackAt)), bag: ear(T_BAG, onCar(T_BAG, 560, 200)),
    throwA: ear(T_PREL, solve(poseA(T_PREL)).handR), throwsB: T_THROWS.map(tr => ear(tr, solve(poseB(tr)).handL)),
  },
  shots: SHOTS.map(s => ({ t0: r3(s.t0), t1: r3(Math.min(s.t1, DUR)) })),
};
