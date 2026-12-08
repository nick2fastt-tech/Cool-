'use strict';
// ---------------------------------------------------------------- shots
const sine = (t, a, b) => E.sine(prog(t, a, b));
const gx1 = t => (walkPos(W_A1, t)[0] + walkPos(W_B1, t)[0]) / 2;   // the guys' middle on the stroll in
const gx2 = t => (walkPos(W_A2, t)[0] + walkPos(W_B2, t)[0]) / 2;   // ...and walking off
const C0 = 2.8, C1 = T_STOP + 0.02, C2 = T_DART, C3 = 4.75, C4 = 6.6, C5 = lineEnd('a2') + 0.04, C6 = T_TURN - 0.02;
const H_SHOTS = [
  // tracking along with them, front three-quarter: the stroll, the dogs go up
  { t0: 0, t1: C0, cam: t => { const x = gx1(t) + 35, d = lerp(1, 0.9, sine(t, 0, C0)); return { pos: [x + 450 * d, 285, -560 * d], tgt: [x, 222, 0], f: 1380 }; } },
  // wide, from the side: a blue blur skids in and stops in front of them
  { t0: C0, t1: C1, cam: t => ({ pos: [40, 330, -900], tgt: [40, 195, 0], f: 1250 }) },
  // low, on him: tsk tsk tsk
  { t0: C1, t1: C2, cam: t => ({ pos: [-190, 105, 6], tgt: [185, 124, 0], f: lerp(1300, 1380, sine(t, C1, C2)) }) },
  // wide again: the snatch, the pose, gone
  { t0: C2, t1: C3, cam: t => ({ pos: [80, 300, -830], tgt: [80, 205, 0], f: 1480 }) },
  // the two of them: "How did he-"
  { t0: C3, t1: C4, cam: t => ({ pos: [440, 255, -400], tgt: [20, 250, 0], f: lerp(1250, 1300, sine(t, C3, C4)) }) },
  // on him: the card. "Let's just get McDonald's."
  { t0: C4, t1: C5, cam: t => ({ pos: [270, 265, -340], tgt: [12, 290, -25], f: lerp(1080, 1140, sine(t, C4, C5)) }) },
  // the other guy nods
  { t0: C5, t1: C6, cam: t => ({ pos: [420, 270, 90], tgt: [40, 300, 40], f: 1300 }) },
  // they turn round and walk off
  { t0: C6, t1: DUR + 0.01, cam: t => ({ pos: [560, 280, -260], tgt: [lerp(-40, -260, sine(t, C6, DUR)), 190, 0], f: 1050 }) },
];
const V_SHOTS = [
  { t0: 0, t1: C0, cam: t => { const x = gx1(t) + 30, d = lerp(1, 0.9, sine(t, 0, C0)); return { pos: [x + 560 * d, 285, -520 * d], tgt: [x, 205, 0], f: 1800 }; } },
  { t0: C0, t1: C1, cam: t => ({ pos: [60, 340, -1150], tgt: [30, 215, 0], f: 1950 }) },
  { t0: C1, t1: C2, cam: t => ({ pos: [-190, 105, 6], tgt: [185, 165, 0], f: lerp(1400, 1480, sine(t, C1, C2)) }) },
  { t0: C2, t1: C3, cam: t => ({ pos: [90, 320, -1050], tgt: [85, 235, 0], f: 2250 }) },
  { t0: C3, t1: C4, cam: t => ({ pos: [560, 250, -250], tgt: [20, 235, 0], f: lerp(1350, 1400, sine(t, C3, C4)) }) },
  { t0: C4, t1: C5, cam: t => ({ pos: [300, 250, -300], tgt: [10, 270, -40], f: lerp(1450, 1520, sine(t, C4, C5)) }) },
  { t0: C5, t1: C6, cam: t => ({ pos: [420, 270, 90], tgt: [36, 290, 40], f: 1500 }) },
  { t0: C6, t1: DUR + 0.01, cam: t => ({ pos: [560, 280, -160], tgt: [lerp(-60, -260, sine(t, C6, DUR)), 200, 0], f: 1300 }) },
];
const SHOTS = VERT ? V_SHOTS : H_SHOTS;
const shotAt = t => t < 0 ? SHOTS[0] : SHOTS.find(s => t >= s.t0 && t < s.t1) || SHOTS[SHOTS.length - 1];

// ---------------------------------------------------------------- camera shake: the skid, the snatch, the take-off
const SHAKES = [[T_SKID, 1.4, 0.08], [T_STOP, 3.0, 0.1], [T_GRAB, 2.2, 0.07], [T_GO, 7.5, 0.18]];
function shakeAt(t) {
  let a = 0; for (const [t0, amp, d] of SHAKES) a += amp * decay(t, t0, d);
  return [1.1 * noise1(t * 0.5, 1) + a * Math.sin(t * 43), 1.1 * noise1(t * 0.45, 2) + a * Math.sin(t * 37 + 2) * 0.8];
}
const sceneCam = (shot, t) => { const sh = shakeAt(t); return makeCam(Object.assign({}, shot.cam(t), { sx: sh[0], sy: sh[1] })); };

// ---------------------------------------------------------------- the chili dogs in Sonic's fists
const DOG_DIR_AT_GRAB = { A: dogInHand(solve(poseA(T_GRAB)), sample(KA, T_GRAB).dogD).dir, B: dogInHand(solve(poseB(T_GRAB)), sample(KB, T_GRAB).dogD).dir };
function sonicDogs(J, t) {   // straight from their hands, then held up high (one in each fist), then tucked back for the run
  if (t < T_GRAB || t >= T_GO + 0.2) return null;
  const up = E.inOut(prog(t, T_GRAB, T_BACK + 0.04)), run = E.inOut(prog(t, T_REV, T_GO + 0.04)), runD = dirIn(J.F.ch, [0, 0.5, -0.85]);
  const d = (sg, g) => v3.norm(v3.lerp(v3.lerp(g, dirIn(J.F.ch, [0.45 * sg, 0.85, 0.2]), up), runD, run));
  return { R: d(1, DOG_DIR_AT_GRAB.B), L: d(-1, DOG_DIR_AT_GRAB.A) };
}

// ---------------------------------------------------------------- one picture
function drawScene(c, C, t) {
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  c.setTransform(Q, 0, 0, Q, 0, 0);
  const PA = poseA(t), PB = poseB(t), JA = solve(PA), JB = solve(PB);
  const sv = sonicVisible(t), SS = sv ? poseS(t) : null, JS = sv ? solveSonic(SS) : null;
  skidMarks(c, C, t);
  bodyShadows(c, C, JA); bodyShadows(c, C, JB);
  if (sv) sonicShadow(c, C, JS, SS.lift);
  const items = [], propsA = [], propsB = [];
  if (dogWith('A', t) === 'A') propsA.push(dogProp(JA, PA.dogD));
  if (dogWith('B', t) === 'B') propsB.push(dogProp(JB, PB.dogD));
  const cp = cardProp(JA, t); if (cp) propsA.push(cp);
  items.push({ z: depth(C, JA.mid), draw: c => drawBody(c, C, JA, { props: propsA }) });
  items.push({ z: depth(C, JB.mid), draw: c => drawBody(c, C, JB, { props: propsB }) });
  if (sv) {
    const grab = t > T_DART - 0.01 && t < T_BACK + 0.01;   // reaching in for the dogs: in front of everything
    items.push({ z: grab ? -1e9 : depth(C, JS.mid), draw: c => { sonicGhosts(c, C, t); sonicTrail(c, C, t); drawSonic(c, C, JS, t, { dogs: sonicDogs(JS, t) }); } });
  }
  for (const d of DUST) { const q = dustAt(d, t); if (q) items.push({ z: depth(C, q.p), draw: c => drawPuff(c, C, q) }); }
  items.sort((a, b) => b.z - a.z);
  for (const it of items) it.draw(c);
  c.setTransform(1, 0, 0, 1, 0, 0);
}

// ---------------------------------------------------------------- a frame: motion-blurred subframes (never across a cut)
/* how many subframes: at least NSUB, more while Sonic is moving fast on screen, so he smears instead of strobing
   (about one subframe per 3 design px his head, quills, body or shoes travel during the shutter, up to 64) */
const SUB_PX = 3, SUB_MAX = 64;
function subsFor(shot, t, lo, hi) {
  if (NSUB < 6) return NSUB;   // quick previews stay quick
  const a = clamp(t - 0.5 * SHUTTER / FPS, lo, hi), b = clamp(t + 0.5 * SHUTTER / FPS, lo, hi), on = p => p[2] > 14 && p[0] > -200 && p[0] < DW + 200 && p[1] > -200 && p[1] < DH + 200;
  let prev = null; const path = [0, 0, 0, 0, 0];
  for (let i = 0; i <= 8; i++) {
    const tk = lerp(a, b, i / 8); if (!sonicVisible(tk)) { prev = null; continue; }
    const C = sceneCam(shot, tk), J = solveSonic(poseS(tk)), pts = [J.head, v3.madd(J.head, J.F.hd.f, -60), J.mid, J.footR, J.footL].map(p => proj(C, p));   // (the second: his quills, when he spins)
    if (prev) pts.forEach((p, j) => { if (on(p) || on(prev[j])) path[j] += Math.hypot(p[0] - prev[j][0], p[1] - prev[j][1]); });
    prev = pts;
  }
  return clamp(Math.ceil(Math.max(...path) / SUB_PX), NSUB, SUB_MAX);
}
// subframes are averaged in groups of up to 8, then the groups are averaged: an 8-bit running average over dozens of
// subframes would round the later (fainter) ones away
const grp = mkCanvas(), grpc = grp.getContext('2d');
window.renderFrame = f => {
  const t = f / FPS, shot = shotAt(t), lo = shot.t0, hi = shot.t1 - 1e-4, n = subsFor(shot, t, lo, hi), ng = Math.ceil(n / 8);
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
  window.LAST_SUBS = n;
};
window.NFRAMES = Math.round(FPS * DUR);

// ---------------------------------------------------------------- timing for the soundtrack (node render.js events cues.json)
const r3 = v => Math.round(v * 1000) / 1000;
function ear(t, p) {   // where a sound at world point p sits in the picture: pan -1..1 and distance from the camera
  const C = makeCam(shotAt(t).cam(t)), q = proj(C, p), d = v3.len(v3.sub(p, C.pos));
  const pan = q[2] > C.near ? (q[0] / DW) * 2 - 1 : Math.sign(v3.dot(v3.sub(p, C.pos), C.right));
  return { pan: r3(clamp(pan, -1, 1)), dist: Math.round(d) };
}
const stepCues = (R, who) => R.steps.map(s => Object.assign({ t: r3(s.t), foot: s.foot, v: Math.round(s.v), last: s.last, who }, ear(s.t, [s.x, 0, s.z])));
const turnCues = (tTurn, at, who) => [0.55, 1.0].map(u => { const t = tTurn + TURN_D * u; return Object.assign({ t: r3(t), who }, ear(t, [at[0], 0, at[1]])); });
const sonicAt = t => { const r = sonicRoot(t); return [r[0], 100 + r[1], 0]; };
const WAG_TICKS = []; for (let k = 0; k < 20; k++) { const t = T_WAG + (0.25 + 0.5 * k) / WAG_HZ; if (t < T_DART - 0.04) WAG_TICKS.push(r3(t)); }
const SONIC_PATH = []; for (let i = 0; i < 260; i++) { const t = T_SON_IN - 0.6 + i * 0.01; SONIC_PATH.push(Object.assign({ t: r3(t), x: Math.round(sonicRoot(t)[0]), y: Math.round(sonicRoot(t)[1]) }, ear(t, sonicAt(t)))); }
const headOf = (P, t) => solve(P(t)).head;
window.CUES = {
  dur: DUR, fps: FPS, lines: LT,
  T: { SON_IN: T_SON_IN, SKID: T_SKID, STOP: T_STOP, WAG: T_WAG, DART: T_DART, GRAB: T_GRAB, BACK: T_BACK, SPIN: T_SPIN, REV: T_REV, GO: T_GO,
       CHOMP_A: T_CHOMP_A, CHOMP_B: T_CHOMP_B, POCKET: T_POCKET, CARD: T_CARD, PUT: T_PUT, NOD: T_NOD, TURN: T_TURN, TURN_B: T_TURN_B,
       AWAY_A: T_AWAY_A, AWAY_B: T_AWAY_B, HOW: T_HOW, HE: T_HE, MCD: T_MCD },
  wagTicks: WAG_TICKS,
  steps: [...stepCues(W_A1, 'A'), ...stepCues(W_B1, 'B'), ...stepCues(W_A2, 'A'), ...stepCues(W_B2, 'B')].filter(s => s.t > -0.1 && s.t < DUR),
  turns: [...turnCues(T_TURN, A_END, 'A'), ...turnCues(T_TURN_B, B_END, 'B')],
  ears: {
    a1: ear(LT.a1 + 0.2, headOf(poseA, LT.a1 + 0.2)), a2: ear(LT.a2 + 0.6, headOf(poseA, LT.a2 + 0.6)),
    chompA: ear(T_CHOMP_A, headOf(poseA, T_CHOMP_A)), chompB: ear(T_CHOMP_B, headOf(poseB, T_CHOMP_B)),
    grab: ear(T_GRAB, GRAB_MID), pocket: ear(T_POCKET + 0.2, solve(poseA(T_POCKET + 0.2)).hip), card: ear(T_CARD + 0.2, solve(poseA(T_CARD + 0.2)).handR),
    put: ear(T_PUT + 0.2, solve(poseA(T_PUT + 0.2)).hip), nod: ear(T_NOD + 0.2, headOf(poseB, T_NOD + 0.2)),
    flinchA: ear(T_GO + 0.24, headOf(poseA, T_GO + 0.24)), flinchB: ear(T_GO + 0.27, headOf(poseB, T_GO + 0.27)),
  },
  sonicPath: SONIC_PATH,
  shots: SHOTS.map(s => ({ t0: r3(s.t0), t1: r3(Math.min(s.t1, DUR)) })),
};

// ---------------------------------------------------------------- design check: EXTRA=test=sonic node render.js stills ... (four views of him at frame f)
if (PRM.get('test') === 'sonic') window.renderFrame = f => {
  const t = f / FPS, S = poseS(t), J = solveSonic(S), ctr = [S.x, 140, S.z];
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.setTransform(Q, 0, 0, Q, 0, 0);
  [0, -0.8, -Math.PI / 2, -2.4].forEach((b, i) => {   // seen from: the front, three-quarter front, his left side, three-quarter back
    const pos = [ctr[0] + 360 * Math.cos(S.th + b), 170, ctr[2] + 360 * Math.sin(S.th + b)];
    const C = makeCam({ pos, tgt: ctr, f: 640, sx: (i % 2 ? 0.25 : -0.25) * DW, sy: (i < 2 ? -0.25 : 0.25) * DH });
    drawSonic(ctx, C, J, t, { dogs: sonicDogs(J, t) });
  });
};
