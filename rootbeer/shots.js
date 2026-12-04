'use strict';
// ---------------------------------------------------------------- cameras & shots: the same beats framed for 16:9 and for 9:16
// kind 'two': the guys in front with the street far behind them (parallax), kind 'st': cut-in on the street only
const C1 = LT.laugh - 0.02, C2 = LT.a2 - 0.05, C3 = LT.b1 - 0.12, C4 = LT.b2 - 0.1, C5 = LT.a3 - 0.08, C6 = 13.8, C7 = 14.55, C8 = 16.18;
const sine = (t, a, b) => E.sine(prog(t, a, b));
const punch = (t, t0, a) => t < t0 ? 0 : a * (1 - Math.exp(-(t - t0) / 0.035)) * Math.exp(-(t - t0) / 0.3);
const robCam = t => robLin(Math.min(t, T_SEE));
const follow = t => Math.tanh((t - T_CAR) / 0.17);
const H_SHOTS = [
  { t0: 0, t1: C1, kind: 'two', cam: t => ({ x: 0, y: -265, z: lerp(1.72, 1.8, sine(t, 0, C1)), r: 0 }) },
  { t0: C1, t1: C2, kind: 'two', cam: t => ({ x: lerp(-150, -142, sine(t, C1, C2)), y: -222, z: lerp(2.45, 2.6, sine(t, C1, C2)), r: 0 }) },
  { t0: C2, t1: C3, kind: 'two', cam: t => ({ x: -40, y: -235, z: lerp(2.05, 2.15, sine(t, C2, C3)), r: 0 }) },
  { t0: C3, t1: C4, kind: 'two', cam: t => ({ x: 26 * follow(t), y: -270, z: 1.72, r: 0.006 * follow(t) }) },
  { t0: C4, t1: C5, kind: 'two', cam: t => ({ x: 150, y: -238, z: lerp(2.35, 2.45, sine(t, C4, C5)), r: 0 }) },
  { t0: C5, t1: C6, kind: 'two', cam: t => ({ x: -150, y: -270, z: lerp(2.08, 2.12, sine(t, C5, C6)), r: 0 }) },
  { t0: C6, t1: C7, kind: 'two', cam: t => ({ x: -40, y: -270, z: lerp(1.72, 1.77, sine(t, C6, C7)), r: 0 }) },
  { t0: C7, t1: C8, kind: 'st', cam: t => ({ x: robCam(t) + 70, y: -235, z: lerp(1.12, 1.2, sine(t, C7, C8)), r: 0 }) },
  { t0: C8, t1: T_BACK, kind: 'st', cam: t => ({ x: lerp(-60, -170, E.inOut(prog(t, T_HIT, T_LAND + 0.3))), y: -255, z: 0.95 + punch(t, T_HIT, 0.07) + 0.03 * sine(t, T_LAND, T_BACK), r: 0 }) },
  { t0: T_BACK, t1: DUR + 0.01, kind: 'two', cam: t => ({ x: -40, y: -270, z: lerp(1.72, 1.82, sine(t, T_BACK, DUR)), r: 0 }) },
];
const V_SHOTS = [
  { t0: 0, t1: C1, kind: 'two', cam: t => ({ x: 0, y: -288, z: lerp(2.0, 2.08, sine(t, 0, C1)), r: 0 }) },
  { t0: C1, t1: C2, kind: 'two', cam: t => ({ x: -138, y: -228, z: lerp(2.85, 3.0, sine(t, C1, C2)), r: 0 }) },
  { t0: C2, t1: C3, kind: 'two', cam: t => ({ x: -15, y: -240, z: lerp(2.08, 2.16, sine(t, C2, C3)), r: 0 }) },
  { t0: C3, t1: C4, kind: 'two', cam: t => ({ x: 14 * follow(t), y: -290, z: 2.02, r: 0.006 * follow(t) }) },
  { t0: C4, t1: C5, kind: 'two', cam: t => ({ x: 145, y: -232, z: lerp(2.75, 2.85, sine(t, C4, C5)), r: 0 }) },
  { t0: C5, t1: C6, kind: 'two', cam: t => ({ x: -145, y: -242, z: lerp(2.75, 2.82, sine(t, C5, C6)), r: 0 }) },
  { t0: C6, t1: C7, kind: 'two', cam: t => ({ x: -20, y: -290, z: lerp(1.9, 1.95, sine(t, C6, C7)), r: 0 }) },
  { t0: C7, t1: C8, kind: 'st', cam: t => ({ x: robCam(t) + 30, y: -260, z: lerp(1.25, 1.32, sine(t, C7, C8)), r: 0 }) },
  { t0: C8, t1: T_BACK, kind: 'st', cam: t => {
    const x = t < T_HIT ? lerp(380, 330, sine(t, C8, T_HIT)) : t < T_LAND ? lerp(330, -420, E.inOut(prog(t, T_HIT, T_LAND + 0.05))) : lerp(-420, -215, E.inOut(prog(t, T_LAND + 0.05, T_BACK)));
    return { x, y: -300, z: 0.85 - 0.01 * sine(t, T_LAND, T_BACK) + punch(t, T_HIT, 0.06), r: 0 };
  } },
  { t0: T_BACK, t1: DUR + 0.01, kind: 'two', cam: t => ({ x: -55, y: -290, z: lerp(2.0, 2.1, sine(t, T_BACK, DUR)), r: 0 }) },
];
const SHOTS = VERT ? V_SHOTS : H_SHOTS;
const shotAt = t => SHOTS.find(s => t >= s.t0 && t < s.t1) || SHOTS[SHOTS.length - 1];

const KICKS = [[T_CAR - 0.05, 7, 0.16], [T_HIT, 20, 0.2], [T_LAND, 8, 0.12], [T_STOP, 3, 0.1], [T_BAGLAND, 2.5, 0.08]];
function shakeAt(t) {
  let a = 0;   // a: big low-frequency kicks, b: fast rumble while the car flies past
  for (const [t0, amp, d] of KICKS) a += amp * decay(t, t0, d);
  const b = 3.2 * win(t, T_CAR - 0.35, T_CAR + 0.35, 0.25);
  const hx = 1.6 * noise1(t * 0.5, 1), hy = 1.6 * noise1(t * 0.45, 2);   // gentle handheld drift
  return [hx + a * Math.sin(t * 38) + b * Math.sin(t * 71 + 1), hy + a * Math.sin(t * 33 + 2) * 0.8 + b * Math.sin(t * 63)];
}
function applyCam(c, cam, sh) {
  c.setTransform(1, 0, 0, 1, 0, 0); c.translate(W / 2 + sh[0] * Q, H / 2 + sh[1] * Q); c.rotate(cam.r); c.scale(Q * cam.z, Q * cam.z); c.translate(-cam.x, -cam.y);
}

function drawShot(c, t, shot) {
  const cam = shot.cam(t), sh = shakeAt(t);
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  applyCam(c, cam, sh);
  if (shot.kind === 'two') {
    // far street: a plane further from the camera, so it is smaller and pans slower (perspective about the camera's eye point)
    c.save(); c.translate(cam.x, -HC); c.scale(BG_S, BG_S); c.translate(-cam.x, HC);
    drawStreet(c, t);
    c.restore();
    drawGuys(c, t);
    if (t > T_SIREN) {   // red / blue light washing over everything
      const L = strobe(t); c.setTransform(1, 0, 0, 1, 0, 0);
      if (L[0]) { c.fillStyle = 'rgba(255,45,45,0.05)'; c.fillRect(0, 0, W, H); }
      if (L[1]) { c.fillStyle = 'rgba(45,100,255,0.055)'; c.fillRect(0, 0, W, H); }
    }
  } else drawStreet(c, t);
}

const BLUR_STOPS = [T_HIT, T_LAND];   // the shutter never straddles these (pose jumps), like a cut
window.renderFrame = f => {
  const t = f / FPS, shot = shotAt(t);
  let lo = shot.t0, hi = shot.t1 - 1e-4;
  for (const b of BLUR_STOPS) { if (b <= t) lo = Math.max(lo, b); else hi = Math.min(hi, b - 1e-4); }
  for (let k = 0; k < NSUB; k++) {
    const tk = clamp(t + ((k + 0.5) / NSUB - 0.5) * SHUTTER / FPS, lo, hi);
    drawShot(tctx, tk, shot);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1 / (k + 1); ctx.drawImage(tmp, 0, 0);
  }
  ctx.globalAlpha = 1;
};
window.NFRAMES = FPS * DUR;
{
  // sound cues for audio.py
  const steps = [];
  for (let n = Math.ceil(11.5 / PER); n * PER < T_SEE; n++) { steps.push({ t: n * PER, foot: 'good' }); if ((n + 0.5) * PER < T_SEE) steps.push({ t: (n + 0.5) * PER, foot: 'bad' }); }
  window.CUES = {
    lines: LT, T_CAR, T_HIT, T_SEE, T_LAND, T_STOP, T_BRAKE, T_SIREN, T_BACK, T_BAGLAND, slaps: [SLAP1, SLAP2], sips: SIPS,
    steps, bills: BILLS.map(b => T_HIT + b.land).sort((a, b) => a - b), cuts: SHOTS.map(s => [s.t0, s.kind]),
    creaks: [[LT.laugh + 0.08, 'A'], [SLAP1 - 0.12, 'A'], [SLAP2 + 0.22, 'A'], [LAUGH_END + 0.05, 'A'], [T_CAR - 0.12, 'B'], [T_CAR - 0.06, 'A'], [LT.b2 + 0.06, 'B'], [wordT('b2', 'bro') - 0.05, 'B'], [18.95, 'A'], [19.0, 'B']],
    car: { VC1, VC2, XC_HIT, XB, XC_STOP, X_HIT, CAR_A, T_ENTER2: T_BRAKE - (9000 - XB) / VC2 },
  };
}
