'use strict';
// ---------------------------------------------------------------- shots: the same beats framed for 16:9 and for 9:16
const C2 = LT.b1 - 0.27, C3 = LT.a2 - 0.2, C4 = 6.5, C5 = 8.8, C6 = 9.75, C7 = 10.75, C8 = 12.22;
const sine = (t, a, b) => E.sine(prog(t, a, b));
// the camera's own follow of A during the chase (lags a little, settles when he stops)
const CAMX = (() => {
  const out = [], dt = 1 / 240; let x = 0, v = 0;
  for (let t = 0; t <= DUR + 0.1; t += dt) {
    const tgt = runX(RUN_A, t), k = 60, d = 2 * Math.sqrt(k) * 0.95;   // critically damped spring
    v += (k * (tgt - x) - d * v) * dt; x += v * dt; out.push(x);
  }
  return t => out[clamp(Math.round(t * 240), 0, out.length - 1)];
})();
const xA = t => runX(RUN_A, t), xB = t => runX(RUN_B, t);
const snap = (t, t0, d = 0.1) => E.out4(prog(t, t0, t0 + d));

const H_SHOTS = [
  { t0: 0, t1: C2, cam: t => ({ pos: [390, 360, -12], tgt: [0, 328, 0], f: lerp(1400, 1490, sine(t, 0, T_YOU)) + 330 * snap(t, T_YOU - 0.02, 0.12) }) },
  { t0: C2, t1: C3, blur: 'A', cam: t => ({ pos: [-520, 415, -360], tgt: [540, 312, 40], f: lerp(2350, 2450, sine(t, C2, C3)) }) },
  { t0: C3, t1: C4, cam: t => ({ pos: [330, 248, -860], tgt: [272, 222, 0], f: lerp(1560, 1640, sine(t, C3, C4)) }) },
  { t0: C4, t1: C5, cam: t => ({ pos: [170, 340, -360], tgt: v3.lerp([560, 296, 0], [548, 330, -16], sine(t, T_SNAP - 0.2, T_SNAP + 0.4)), f: lerp(1450, 1700, sine(t, C4, C5)) }) },
  { t0: C5, t1: C6, cam: t => ({ pos: [390, 330, -340], tgt: [0, 292, 0], f: 1560 + 480 * snap(t, T_REALIZE, 0.11) }) },
  { t0: C6, t1: C7, cam: t => { const x = lerp(560, CAMX(t) + 520, sine(t, T_LUNGE - 0.1, C7 + 0.3)); return { pos: [x + 60, 235, -1400], tgt: [x, 210, 0], f: 1450 }; } },
  // low, behind A: B shrinking into the distance ahead of him
  { t0: C7, t1: C8, cam: t => ({ pos: [CAMX(t) - 470, 168, 78], tgt: [CAMX(t) + 1700, 196, 32], f: 1650 }) },
  // ahead of him: he runs in, skids to a stop, doubles over, shakes his fist after B
  { t0: C8, t1: DUR + 0.01, cam: t => ({ pos: [X_STOP + 540, 248, -430], tgt: [CAMX(t) - 30, 214 - 10 * sine(t, T_PANT - 0.4, T_PANT + 0.3), -20], f: lerp(1330, 1480, sine(t, T_PANT - 0.2, DUR)) }) },
];
const V_SHOTS = [
  { t0: 0, t1: C2, cam: t => ({ pos: [390, 360, -12], tgt: [0, 316, 0], f: lerp(2100, 2230, sine(t, 0, T_YOU)) + 420 * snap(t, T_YOU - 0.02, 0.12) }) },
  { t0: C2, t1: C3, blur: 'A', cam: t => ({ pos: [-470, 420, -290], tgt: [545, 300, 50], f: lerp(2900, 3000, sine(t, C2, C3)) }) },
  // reverse, from above B's left shoulder (his head out of focus in the corner): A small and sheepish while he forgets
  { t0: C3, t1: C4, blur: 'B', blurPx: 7, cam: t => ({ pos: [860, 560, -110], tgt: [-40, lerp(262, 274, sine(t, C3, C4)), 50], f: lerp(2250, 2350, sine(t, C3, C4)) }) },
  { t0: C4, t1: C5, cam: t => ({ pos: [170, 340, -360], tgt: v3.lerp([560, 290, 0], [548, 326, -16], sine(t, T_SNAP - 0.2, T_SNAP + 0.4)), f: lerp(2250, 2600, sine(t, C4, C5)) }) },
  { t0: C5, t1: C6, cam: t => ({ pos: [390, 330, -340], tgt: [16, 298, 0], f: 2300 + 560 * snap(t, T_REALIZE, 0.11) }) },
  // three-quarter front: B is the near figure, he whips round and blows past the lens; A lunges toward us after him
  { t0: C6, t1: C7, lines: false, cam: t => ({ pos: [1100 + 120 * sine(t, T_LUNGE, C7), 240, -420], tgt: [lerp(250, CAMX(t) + 200, sine(t, T_LUNGE - 0.05, C7)), 232, 0], f: lerp(1500, 1900, sine(t, T_LUNGE, C7)) }) },
  { t0: C7, t1: C8, cam: t => ({ pos: [CAMX(t) - 470, 168, 60], tgt: [CAMX(t) + 1700, 205, 12], f: 1600 }) },
  { t0: C8, t1: DUR + 0.01, cam: t => ({ pos: [X_STOP + 540, 248, -430], tgt: [CAMX(t) - 20, 214 - 10 * sine(t, T_PANT - 0.4, T_PANT + 0.3), -20], f: lerp(1750, 1950, sine(t, T_PANT - 0.2, DUR)) }) },
];
const SHOTS = VERT ? V_SHOTS : H_SHOTS;
const shotAt = t => SHOTS.find(s => t >= s.t0 && t < s.t1) || SHOTS[SHOTS.length - 1];

// ---------------------------------------------------------------- camera shake
const KICKS = [[T_YOU + 0.04, 4, 0.12], [T_SNAP, 1.2, 0.06], [T_REALIZE + 0.05, 3, 0.1], [T_ZIP, 9, 0.18], [T_LUNGE + 0.05, 2.5, 0.12]];
function shakeAt(t) {
  let a = 0;
  for (const [t0, amp, d] of KICKS) a += amp * decay(t, t0, d);
  const hx = 1.5 * noise1(t * 0.5, 1), hy = 1.5 * noise1(t * 0.45, 2);   // gentle handheld drift
  return [hx + a * Math.sin(t * 41), hy + a * Math.sin(t * 35 + 2) * 0.8];
}

// ---------------------------------------------------------------- one picture
function sceneCam(shot, t) {
  const cam = shot.cam(t), sh = shakeAt(t);
  return makeCam(Object.assign({}, cam, { sx: sh[0], sy: sh[1] }));
}
const GHOSTS = [[0.03, 0.26], [0.06, 0.15], [0.09, 0.07]];
function drawShot(c, t, shot, skip = null) {
  const C = sceneCam(shot, t);
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  c.setTransform(Q, 0, 0, Q, 0, 0);
  drawPebbles(c, C); drawSkids(c, C, t);
  const JA = solve(poseA(t)), JB = solve(poseB(t));
  bodyShadows(c, C, JA); bodyShadows(c, C, JB);
  const items = puffItems(C, t);
  if (skip !== 'A') items.push({ z: depth(C, JA.mid), draw: c => drawBody(c, C, JA) });
  const bill = billProp(JB, billState(t));
  if (skip !== 'B') items.push({ z: depth(C, JB.mid), draw: c => drawBody(c, C, JB, { props: bill ? [bill] : [] }) });
  const vB = runV(RUN_B, t), ghost = clamp((vB - 900) / 900) * (t < C7 ? 1 : 0.6);
  if (ghost > 0.01) for (const [dt, a] of GHOSTS) {
    const JG = solve(poseB(t - dt));
    items.push({ z: depth(C, JG.mid) + 1, draw: c => { c.globalAlpha = a * ghost; drawBody(c, C, JG, { color: [120, 120, 120] }); c.globalAlpha = 1; } });
  }
  items.sort((a, b) => b.z - a.z);
  for (const it of items) it.draw(c);
  if (shot.lines !== false) speedLines(c, C, JB, t, clamp((vB - 1300) / 900) * (t < C7 ? 1 : 0));
  c.setTransform(1, 0, 0, 1, 0, 0);
}

const lay = mkCanvas(), lctx = lay.getContext('2d');
const BLUR_STOPS = [];
window.renderFrame = f => {
  const t = f / FPS, shot = shotAt(t);
  let lo = shot.t0, hi = shot.t1 - 1e-4;
  for (const b of BLUR_STOPS) { if (b <= t) lo = Math.max(lo, b); else hi = Math.min(hi, b - 1e-4); }
  for (let k = 0; k < NSUB; k++) {
    const tk = clamp(t + ((k + 0.5) / NSUB - 0.5) * SHUTTER / FPS, lo, hi);
    drawShot(tctx, tk, shot, shot.blur || null);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1 / (k + 1); ctx.drawImage(tmp, 0, 0);
  }
  ctx.globalAlpha = 1;
  if (shot.blur) {   // the near character of an over-the-shoulder shot: out of focus
    const C = sceneCam(shot, t);
    lctx.setTransform(1, 0, 0, 1, 0, 0); lctx.clearRect(0, 0, W, H); lctx.setTransform(Q, 0, 0, Q, 0, 0);
    if (shot.blur === 'A') drawBody(lctx, C, solve(poseA(t)));
    else { const JB = solve(poseB(t)), bill = billProp(JB, billState(t)); drawBody(lctx, C, JB, { props: bill ? [bill] : [] }); }
    ctx.filter = `blur(${((shot.blurPx || 4.5) * Q).toFixed(1)}px)`; ctx.drawImage(lay, 0, 0); ctx.filter = 'none';
  }
};
window.NFRAMES = FPS * DUR;
// ---------------------------------------------------------------- timing for the soundtrack (node render.js events cues.json)
const r3 = v => Math.round(v * 1000) / 1000;
const stepCues = R => R.steps.map(s => ({ t: r3(s.t), foot: s.foot, x: Math.round(s.x), z: Math.round(s.z), v: Math.round(s.v), last: s.last }));
const samp = (fn, k = 10) => Array.from({ length: Math.round(DUR * 100) + 1 }, (_, i) => Math.round(fn(i / 100) * k) / k);
window.CUES = {
  dur: DUR, fps: FPS, lines: LT,
  T: { YOU: T_YOU, WHA: T_WHA, WHAT: T_WHAT, ME: T_ME, DID: T_DID, DO: wordT('b1', 'do'), UHH: T_UHH, FORGOT: T_FORGOT,
       POCKET: T_POCKET, BILL_OUT: T_BILL_OUT, SNAP: T_SNAP, FORGETTING: T_FORGETTING, THIS: T_THIS, PAT1: T_PAT1, PAT2: T_PAT2,
       LOOKDOWN: T_LOOKDOWN, REALIZE: T_REALIZE, SPIN: T_SPIN, SPIN0, SPIN1, ZIP: T_ZIP, LUNGE: T_LUNGE, BRAKE: T_BRAKE, PANT: T_PANT, FRUST: T_FRUST },
  cuts: [C2, C3, C4, C5, C6, C7, C8],
  stepsA: stepCues(RUN_A), stepsB: stepCues(RUN_B),
  pushA: RUN_A.contacts[RUN_A.o.first === 'R' ? 'L' : 'R'][0].tOff, pushB: RUN_B.contacts[RUN_B.o.first === 'R' ? 'L' : 'R'][0].tOff,
  skids: SKIDS.map(s => ({ t: r3(s.t), len: Math.round(s.len) })),
  xA: samp(xA), xB: samp(xB), camX: samp(CAMX), breath: samp(pantBreath, 1000),
};
