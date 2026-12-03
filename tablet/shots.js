'use strict';
// ---------------------------------------------------------------- cameras & shots
const SHOTS = [
  { t0: 0, t1: 1.55, kind: 'world', cam: t => { const u = E.sine(prog(t, 0, 1.55)); return { x: 628 + 10 * u, y: 1222, z: lerp(1.95, 2.15, u), r: 0 }; } },
  { t0: 1.55, t1: 3.72, kind: 'pov', cam: t => ({ x: 540, y: 960, z: lerp(1.0, 1.06, E.sine(prog(t, 1.55, 3.72))), r: 0 }) },
  { t0: 3.72, t1: 4.7, kind: 'world', cam: t => { const B = body(3.72), u = E.sine(prog(t, 3.72, 4.7)); return { x: B.neck[0] + 92, y: B.neck[1] + 32, z: lerp(2.7, 2.9, u), r: 0 }; } },
  { t0: 4.7, t1: 5.6, kind: 'world', cam: t => { const B = body(5.0), u = E.sine(prog(t, 4.7, 5.6)); return { x: B.neck[0] + 92, y: B.neck[1] + 115, z: lerp(2.2, 2.4, u), r: lerp(0, 0.025, u) }; } },
  { t0: 5.6, t1: 6.42, kind: 'pov', cam: t => { const u = prog(t, 5.6, 6.42); return { x: 540, y: 960, z: lerp(1.06, 1.17, E.sine(u)), r: 0.012 * Math.sin(t * 9) }; } },
  { t0: 6.42, t1: T_YELL, kind: 'world', cam: t => { const B = body(t), u = E.inOut(prog(t, 6.42, T_YELL)); return { x: B.head[0] + 66, y: B.head[1] + 100, z: lerp(2.85, 3.35, u), r: lerp(0.03, 0.05, u) }; } },
  { t0: T_YELL, t1: 8.55, kind: 'world', cam: t => { const B = body(7.6), u = prog(t, T_YELL, 8.55); return { x: B.head[0] + 26, y: B.head[1] + 88, z: 3.7 + 0.45 * E.out(1 - Math.min(1, u * 8)) + 0.3 * E.sine(u), r: -0.04 }; } },
  { t0: 8.55, t1: 9.28, kind: 'world', cam: t => { const B = body(8.9), u = E.sine(prog(t, 8.55, 9.28)); return { x: B.neck[0] + 95, y: B.neck[1] + 62, z: lerp(2.55, 2.7, u), r: 0 }; } },
  { t0: 9.28, t1: 11.25, kind: 'world', cam: t => { const u = E.inOut(prog(t, 9.28, 11.25)); return { x: lerp(645, 712, u), y: 1180, z: 1.3, r: 0 }; } },
  { t0: 11.25, t1: 14.01, kind: 'world', cam: t => { const u = E.sine(prog(t, 11.25, 14)); return { x: lerp(645, 632, u), y: 1228, z: lerp(1.92, 2.12, u), r: 0 }; } },
];
const shotAt = t => SHOTS.find(s => t >= s.t0 && t < s.t1) || SHOTS[SHOTS.length - 1];

const KICKS = [[T_PLAY, 3, 0.06], [T_ERR, 4, 0.1], [T_YELL, 20, 0.35], [10.04, 7, 0.08], [T_CRASH, 18, 0.25]];
function shakeAt(t, shot) {
  let a = 0, b = 0;   // a: big low-frequency kicks, b: small fast rumble
  for (const [t0, amp, d] of KICKS) a += amp * decay(t, t0, d);
  if (t > T_YELL && t < 8.45) b += 4;
  if (t > 5.0 && t < T_STOP) b += 2.5 * prog(t, 5.0, 6.8);
  for (let i = 4; i < TAPS.length; i++) b += (shot.kind === 'pov' ? 2.5 : 1.2) * decay(t, TAPS[i], 0.04);
  const hx = 2.2 * noise1(t * 0.55, 1), hy = 2.2 * noise1(t * 0.5, 2);   // gentle handheld drift
  return [hx + a * Math.sin(t * 38) + b * Math.sin(t * 71 + 1), hy + a * Math.sin(t * 33 + 2) * 0.8 + b * Math.sin(t * 63)];
}
function applyCam(c, cam, sh) {
  c.setTransform(1, 0, 0, 1, 0, 0); c.translate(W / 2 + sh[0] * Q, H / 2 + sh[1] * Q); c.rotate(cam.r); c.scale(Q * cam.z, Q * cam.z); c.translate(-cam.x, -cam.y);
}
function toScreen(cam, sh, p) {   // world point -> design-space screen point
  const d = V.rot(V.mul(V.sub(p, [cam.x, cam.y]), cam.z), cam.r); return [DW / 2 + sh[0] + d[0], DH / 2 + sh[1] + d[1]];
}

function drawWorld(c, t, cam, sh) {
  const P = pose(t);
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  applyCam(c, cam, sh);
  for (const f of [P.fF, P.fN]) { const up = clamp((FLOOR - LW / 2 - f[1]) / 90); softShadow(c, f[0], FLOOR + 2, 36 * (1 - 0.4 * up), 6, 0.13 * (1 - 0.6 * up)); }
  softShadow(c, P.hip[0] + 15, FLOOR + 3, 100, 9, 0.05);
  drawThrowFX(c, P, t);
  const tab = () => { c.save(); c.translate(P.tab.c[0], P.tab.c[1]); c.rotate(P.tab.a); drawTabletBody(c, t); c.restore(); };
  if (P.tab.vis && P.tab.behind) tab();   // wind-up: tablet goes back over his head, behind him
  drawManBack(c, P);
  if (P.tab.vis && !P.tab.behind) tab();
  drawManFront(c, P);
  drawFX(c, P, t);
  drawCrash(c, t);
}
function drawShot(c, t, shot) {
  const cam = shot.cam(t), sh = shakeAt(t, shot);
  if (shot.kind === 'pov') {
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    applyCam(c, cam, sh); drawPOV(c, t);
  } else drawWorld(c, t, cam, sh);
}

// manga focus lines while he yells (screen space, drawn once per frame)
function drawFocusLines(c, t, shot) {
  const a = prog(t, T_YELL, T_YELL + 0.05) * (1 - prog(t, 8.3, 8.5)); if (a <= 0 || shot.kind !== 'world') return;
  const cam = shot.cam(t), sh = shakeAt(t, shot), [cx, cy] = toScreen(cam, sh, pose(t).head), seed = Math.floor(t * 30);
  c.save(); c.setTransform(Q, 0, 0, Q, 0, 0); c.globalAlpha = a * 0.85; c.fillStyle = '#121212';
  for (let i = 0; i < 72; i++) {
    const ang = (i + 0.8 * hash(seed * 7.1 + i)) / 72 * Math.PI * 2, r0 = 330 + 300 * hash(seed * 13.7 + i), wd = 0.004 + 0.011 * hash(seed * 3.3 + i), r1 = 2600;
    c.beginPath(); c.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
    c.lineTo(cx + Math.cos(ang - wd) * r1, cy + Math.sin(ang - wd) * r1); c.lineTo(cx + Math.cos(ang + wd) * r1, cy + Math.sin(ang + wd) * r1); c.closePath(); c.fill();
  }
  c.restore();
}

window.renderFrame = f => {
  const t = f / FPS, shot = shotAt(t);
  for (let k = 0; k < NSUB; k++) {
    const tk = clamp(t + ((k + 0.5) / NSUB - 0.5) * SHUTTER / FPS, shot.t0, shot.t1 - 1e-4);
    drawShot(tctx, tk, shot);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1 / (k + 1); ctx.drawImage(tmp, 0, 0);
  }
  ctx.globalAlpha = 1;
  drawFocusLines(ctx, t, shot);
};
window.NFRAMES = FPS * DUR;
window.CUES = { taps: TAPS, T_PLAY, T_ERR, T_STOP, T_YELL, T_GRAB, T_TOP, T_REL, T_CRASH, steps: STEPS, claps: CLAPS, cuts: SHOTS.map(s => s.t0) };
