'use strict';
/*
 * Scene 2 (6 s - 21 s): the banana walks in, says "You WHAT?", panics because the stickman got good,
 * the stickman rubs his head, apologises ("I'm sorry" / "We can practice together") and they walk off together.
 * Uses the helpers defined in stickman.js.
 */

const T_YW = 8.70;                                   // "You what?" audio starts here
const BAN_X0 = 1060, BAN_STOP = 710, BAN_L = 350 / 6, BAN_Y = 762, BAN_H = 300, BAN_N = 48;
const BAN_OUT = '#3d2a0e';
const TYPE_DT = 0.038;

// ---------------------------------------------------------------- walking helpers
function walkDist(t, t0, v, tau) { const u = t - t0; if (u <= 0) return 0; return u < tau ? v * u * u / (2 * tau) : v * (u - tau / 2); }
// two feet stepping along x: each foot plants L/2 ahead of the body, swings 2L, lands again
function walkFeet(d, L, x0, dir, lift, offs = [0, 0.5]) {
  const phi = d / (2 * L);
  return offs.map(o => {
    const c = phi + o, n = Math.floor(c + 1e-9), p = c - n;
    const P = x0 + dir * (2 * L * (n - o) + L / 2);
    if (p < 0.5) return [P, FLOOR];
    const s = (p - 0.5) / 0.5, e = s * s * (3 - 2 * s);
    return [P + dir * 2 * L * e, FLOOR - lift * Math.sin(Math.PI * s)];
  });
}

// ---------------------------------------------------------------- banana geometry
const BAN_SPECKS = [[0.15, 0.5, 1.4], [0.22, -0.3, 2.2], [0.3, 0.2, 1.6], [0.46, -0.55, 2.6], [0.52, 0.45, 1.8], [0.62, -0.62, 1.7], [0.83, -0.4, 2.0], [0.9, 0.25, 1.5]];
function bananaShape(bow, topLean) {
  const spine = [], nrm = [], width = [], left = [], right = [];
  for (let i = 0; i <= BAN_N; i++) {
    const s = i / BAN_N;
    const x = -bow * Math.sin(Math.PI * s) + topLean * s * s * s, y = -BAN_H * s;
    const dx = -bow * Math.PI * Math.cos(Math.PI * s) + 3 * topLean * s * s, dy = -BAN_H;
    const l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l;
    const w = 38 * Math.pow(Math.max(0, Math.sin(Math.PI * (0.04 + 0.92 * s))), 0.75) + 3;
    spine.push([x, y]); nrm.push([nx, ny]); width.push(w);
    right.push([x + nx * w, y + ny * w]); left.push([x - nx * w, y - ny * w]);
  }
  return { spine, nrm, width, left, right };
}
function smoothThrough(c, pts, first) {
  if (first) c.moveTo(pts[0][0], pts[0][1]); else c.lineTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) c.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
  const L = pts[pts.length - 1]; c.lineTo(L[0], L[1]);
}
function bananaBodyPath(c, sh) { c.beginPath(); smoothThrough(c, sh.right, true); smoothThrough(c, sh.left.slice().reverse(), false); c.closePath(); }
function banAt(sh, s, off) { const i = Math.round(clamp(s) * BAN_N), w = sh.width[i]; return [sh.spine[i][0] + sh.nrm[i][0] * w * off, sh.spine[i][1] + sh.nrm[i][1] * w * off]; }
function banToWorld(B, lx, ly) {
  let x = lx / Math.sqrt(B.sy), y = ly * B.sy;
  [x, y] = rot(x, y, B.lean);
  return [B.x + B.jx + x * B.sx, B.y + B.jy + y];
}
const BAN_SH_F = [14, -152], BAN_SH_B = [-61, -152];

// ---------------------------------------------------------------- banana animation
const BLINKS = [7.25, 8.42, 12.9, 15.1, 19.35];
function bananaExpr(t) {
  const T = T_YW;
  let blink = 0;
  for (const b of BLINKS) blink = Math.max(blink, pulse(t - b, 0.14));
  return {
    open: track(t, [[T - 0.12, 0], [T - 0.02, 0.22], [T + 0.15, 0.28], [T + 0.21, 0.55], [T + 0.40, 0.5], [T + 0.46, 0.15], [T + 0.53, 1.0], [T + 0.84, 0.92], [T + 0.96, 0.3], [T + 1.15, 0.1], [T + 1.4, 0.04], [16.4, 0.04], [16.6, 0]]),
    round: track(t, [[T + 0.14, 0], [T + 0.21, 1], [T + 0.40, 1], [T + 0.48, 0.15], [T + 0.53, 0]]),
    eye: track(t, [[8.5, 1], [8.68, 1.22], [9.9, 1.2], [10.3, 1.15], [16.35, 1.15], [16.6, 1.05]]),
    pupil: track(t, [[8.55, 1], [8.7, 0.78], [10.25, 0.8], [10.4, 0.5], [16.3, 0.55], [16.55, 1.18], [17.0, 1.0]]),
    look: track(t, [[8.0, [-0.6, 0]], [9.95, [-0.7, 0]], [10.08, [0.95, -0.15]], [10.28, [0.95, -0.15]], [10.42, [-0.8, 0.05]], [18.45, [-0.7, 0]], [18.65, [0.6, 0]]]),
    brow: track(t, [[8.5, 0.0], [8.68, 0.6], [10.3, 0.6], [10.45, 1.0], [16.35, 1.0], [16.65, 0.1]]),
    browLift: track(t, [[8.5, 0], [8.68, 6], [10.3, 5], [10.45, 4], [16.4, 4], [16.6, 0]]),
    wavy: track(t, [[10.35, 0], [10.5, 1], [16.35, 1], [16.5, 0]]),
    happy: track(t, [[16.95, 0], [17.05, 1], [18.3, 1], [18.45, 0]]),
    grin: track(t, [[16.9, 0], [17.05, 1], [18.3, 1], [18.45, 0]]),
    smile: track(t, [[8.5, 0.5], [8.65, 0.1], [16.4, 0.1], [16.6, 0.7], [18.4, 0.7], [18.6, 0.85]]),
    sparkle: Math.sin(Math.PI * prog(t, 16.35, 17.0)),
    blink,
  };
}
const ARM_POSES = {
  idle: () => [[22, -82], [-68, -82]],
  walk: (t, B) => { const s = Math.sin(2 * Math.PI * B.phi); return [[16 + 24 * s, -84], [-64 - 24 * s, -84]]; },
  what: t => [[64, -206 + 4 * Math.sin(t * 9)], [-112, -200 + 4 * Math.sin(t * 9 + 1)]],
  worry: t => [[16 + 2 * Math.sin(t * 40), -182], [4, -178 + 2 * Math.sin(t * 37)]],
  dance: t => { const w = (t - 17.0) * 2 * Math.PI * 2.2; return [[44 + 22 * Math.sin(w), -214 + 18 * Math.cos(w)], [-100 - 22 * Math.sin(w), -208 - 18 * Math.cos(w)]]; },
};
const ARM_KEYS = [[6.3, 'walk'], [8.05, 'walk'], [8.3, 'idle'], [8.72, 'idle'], [8.95, 'what'], [9.95, 'what'], [10.4, 'worry'], [16.4, 'worry'], [16.75, 'idle'], [17.0, 'dance'], [18.3, 'dance'], [18.55, 'idle'], [18.85, 'walk']];
function bananaArms(t, B) {
  let i = 0;
  while (i < ARM_KEYS.length - 1 && t > ARM_KEYS[i + 1][0]) i++;
  const pa = ARM_POSES[ARM_KEYS[i][1]](t, B);
  if (i === ARM_KEYS.length - 1) return pa;
  const nx = ARM_KEYS[i + 1], pb = ARM_POSES[nx[1]](t, B), k = E.inOut(prog(t, ARM_KEYS[i][0], nx[0]));
  return [lerpPt(pa[0], pb[0], k), lerpPt(pa[1], pb[1], k)];
}
const HOPS = [17.22, 17.72];
function bananaPose(t) {
  if (t < 6.3) return null;
  let x, feet, sx = -1, phi, walking;
  if (t < 18.75) {
    const d = 350 * E.inOut(prog(t, 6.45, 8.05));
    x = BAN_X0 - d; phi = d / (2 * BAN_L);
    feet = walkFeet(d, BAN_L, BAN_X0, -1, 16);
    walking = t > 6.45 && t < 8.05;
    sx = -Math.cos(Math.PI * prog(t, 18.55, 18.75));      // turn around to face right
  } else {
    const d = walkDist(t, 18.75, 290, 0.3);
    x = BAN_STOP + d; phi = d / (2 * BAN_L);
    feet = walkFeet(d, BAN_L, BAN_STOP, 1, 16, [0.5, 0]);
    walking = true;
  }
  const bob = walking ? 8 * (0.5 - 0.5 * Math.cos(4 * Math.PI * phi)) : 0;
  let hop = 0;
  for (const h of HOPS) { const u = (t - h) / 0.3; if (u > 0 && u < 1) hop += 34 * Math.sin(Math.PI * u); }
  let sy = track(t, [[8.05, 1], [8.12, 0.94], [8.3, 1], [8.62, 1], [8.70, 0.96], [9.22, 1.06], [9.5, 1], [10.55, 1], [10.62, 0.93], [10.75, 1.03], [10.9, 1]]);
  for (const h of HOPS) {
    const u = t - h;
    if (u > -0.08 && u < 0) sy *= 1 - 0.1 * pulse(u + 0.08, 0.08);
    if (u > 0 && u < 0.3) sy *= 1 + 0.08 * Math.sin(Math.PI * u / 0.3);
    if (u > 0.3 && u < 0.42) sy *= 1 - 0.1 * pulse(u - 0.3, 0.12);
  }
  let lean = walking && t < 8.05 ? 0.06 : track(t, [[8.0, 0.06], [8.2, 0], [8.62, 0], [8.70, -0.06], [9.22, 0.12], [9.6, 0.03], [10.3, 0], [10.45, -0.05], [16.4, -0.05], [16.8, 0], [18.4, 0], [18.8, 0.06]]);
  const dw = prog(t, 17.0, 17.15) * (1 - prog(t, 18.2, 18.4));
  lean += dw * 0.16 * Math.sin((t - 17.0) * 2 * Math.PI * 2.2);
  const tw = prog(t, 10.35, 10.5) * (1 - prog(t, 16.35, 16.6));
  const B = {
    x, y: BAN_Y - bob - hop, sx, sy, lean, phi, walking, hop,
    jx: tw * 2.6 * Math.sin(t * 2 * Math.PI * 17), jy: tw * 1.4 * Math.sin(t * 2 * Math.PI * 23 + 1),
    bow: 26 + 1.2 * Math.sin(t * 3.1), topLean: 18,
  };
  B.feet = hop > 0 ? feet.map(f => [f[0], f[1] - hop]) : feet;
  B.expr = bananaExpr(t);
  B.arms = bananaArms(t, B);
  return B;
}

// ---------------------------------------------------------------- banana drawing
function drawDrop(c, x, y, r, ang, alpha = 1) {
  c.save(); c.translate(x, y); c.rotate(ang); c.globalAlpha *= alpha;
  c.beginPath(); c.moveTo(0, -r * 1.9); c.bezierCurveTo(r * 0.5, -r * 1.1, r, -r * 0.5, r, 0); c.arc(0, 0, r, 0, Math.PI); c.bezierCurveTo(-r, -r * 0.5, -r * 0.5, -r * 1.1, 0, -r * 1.9); c.closePath();
  const g = c.createLinearGradient(-r, -r, r, r); g.addColorStop(0, '#d8f1ff'); g.addColorStop(1, '#6cc0f5');
  c.fillStyle = g; c.fill(); c.strokeStyle = '#2b7fbf'; c.lineWidth = Math.max(1, r * 0.22); c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.9)'; circle(c, -r * 0.35, -r * 0.25, r * 0.25); c.fill();
  c.restore();
}
function drawBananaShadow(c, B) { if (B) softShadow(c, B.x, FLOOR + 1, 58 * (1 - B.hop / 120), 8, 0.16 * (1 - B.hop / 100)); }
function drawBananaFace(c, B, sh) {
  const X = B.expr, [ax, ay] = banAt(sh, 0.74, 0.25);
  const eyes = [[ax + 13, ay - 2, 12.5, 15], [ax - 14, ay - 4, 10.5, 14]];
  c.lineCap = 'round'; c.lineJoin = 'round';
  eyes.forEach(([ex, ey, rx, ry], k) => {
    const oy = ry * X.eye * (1 - X.blink);
    // eyebrow: the inner end (towards the other eye) lifts when worried
    const top = ey - ry * X.eye - 7 - X.browLift, tilt = X.brow * 6;
    const innerX = k === 0 ? ex - rx * 0.8 : ex + rx * 0.8, outerX = k === 0 ? ex + rx * 0.8 : ex - rx * 0.8;
    c.strokeStyle = BAN_OUT; c.lineWidth = 3.4; line(c, innerX, top - tilt, outerX, top + tilt * 0.3);
    if (X.happy > 0.5) { c.lineWidth = 3.4; c.beginPath(); c.arc(ex, ey + ry * 0.35, rx * 0.8, Math.PI * 1.12, Math.PI * 1.88); c.stroke(); return; }
    if (oy < 1.2) { c.lineWidth = 3; line(c, ex - rx, ey, ex + rx, ey); return; }
    c.beginPath(); c.ellipse(ex, ey, rx, oy, 0, 0, Math.PI * 2); c.fillStyle = '#ffffff'; c.fill(); c.lineWidth = 2.4; c.strokeStyle = BAN_OUT; c.stroke();
    c.save(); c.beginPath(); c.ellipse(ex, ey, rx, oy, 0, 0, Math.PI * 2); c.clip();
    const px = ex + X.look[0] * rx * 0.45, py = ey + X.look[1] * oy * 0.4, pr = rx * 0.47 * X.pupil;
    c.fillStyle = '#141414'; circle(c, px, py, pr); c.fill();
    c.fillStyle = '#ffffff'; circle(c, px - pr * 0.35, py - pr * 0.4, Math.max(1.2, pr * 0.32)); c.fill();
    if (X.sparkle > 0.05) { c.globalAlpha = X.sparkle; circle(c, px + pr * 0.35, py + pr * 0.3, pr * 0.18); c.fill(); c.globalAlpha = 1; }
    c.restore();
  });
  const mx = ax + 5, my = ay + 34;
  c.lineWidth = 3; c.strokeStyle = BAN_OUT;
  if (X.grin > 0.5) {
    c.beginPath(); c.moveTo(mx - 19, my - 5); c.quadraticCurveTo(mx, my - 1, mx + 19, my - 7); c.quadraticCurveTo(mx + 16, my + 20, mx, my + 21); c.quadraticCurveTo(mx - 15, my + 20, mx - 19, my - 5); c.closePath();
    c.fillStyle = '#5a1a0c'; c.fill();
    c.save(); c.clip(); c.fillStyle = '#ff7b8a'; c.beginPath(); c.ellipse(mx + 1, my + 19, 11, 8, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = '#fff'; c.fillRect(mx - 16, my - 6, 32, 4); c.restore();
    c.stroke();
  } else if (X.wavy > 0.5) {
    c.beginPath(); c.moveTo(mx - 14, my + 2);
    for (let i = 1; i <= 8; i++) c.lineTo(mx - 14 + i * 3.5, my + 2 + (i % 2 ? -3.2 : 3.2));
    c.stroke();
  } else if (X.open > 0.04) {
    const rx = lerp(15, 7.5, X.round) * (0.7 + 0.3 * X.open), ry = 3 + 19 * X.open * lerp(1, 0.72, X.round);
    c.beginPath(); c.ellipse(mx, my + ry * 0.4, rx, ry, 0, 0, Math.PI * 2);
    c.fillStyle = '#4a150a'; c.fill();
    if (X.open > 0.35 && X.round < 0.5) { c.save(); c.clip(); c.fillStyle = '#ff7b8a'; c.beginPath(); c.ellipse(mx + 1, my + ry * 1.25, rx * 0.75, ry * 0.5, 0, 0, Math.PI * 2); c.fill(); c.restore(); }
    c.stroke();
  } else {
    c.beginPath(); c.moveTo(mx - 12, my); c.quadraticCurveTo(mx, my + 10 * X.smile, mx + 12, my - 1); c.stroke();
  }
}
function drawBanana(c, B, t) {
  if (!B) return;
  // legs (world space)
  const hipA = banToWorld(B, B.sx < 0 ? 13 : -13, -2), hipB = banToWorld(B, B.sx < 0 ? -13 : 13, -2);
  const pole = [B.sx >= 0 ? 1 : -1, 0.1];
  const lA = ik2(hipA, [B.feet[0][0], B.feet[0][1] - 6], 62, 62, pole), lB = ik2(hipB, [B.feet[1][0], B.feet[1][1] - 6], 62, 62, pole);
  c.lineCap = 'round'; c.lineJoin = 'round';
  stroke3(c, hipB, lB.mid, lB.end, 12, INK_FAR); stroke3(c, hipA, lA.mid, lA.end, 12, INK);
  // body frame
  c.save();
  c.translate(B.x + B.jx, B.y + B.jy); c.scale(B.sx, 1); c.rotate(B.lean); c.scale(1 / Math.sqrt(B.sy), B.sy);
  const sh = bananaShape(B.bow, B.topLean);
  const aB = ik2(BAN_SH_B, B.arms[1], 52, 50, [-0.6, 1]);
  stroke3(c, BAN_SH_B, aB.mid, aB.end, 11, INK_FAR); c.fillStyle = INK_FAR; circle(c, aB.end[0], aB.end[1], 7.5); c.fill();
  // stem
  const top = sh.spine[BAN_N], tdx = (B.bow * Math.PI + 3 * B.topLean), tl = Math.hypot(tdx, BAN_H), tx = tdx / tl, ty = -BAN_H / tl;
  c.beginPath(); c.moveTo(top[0] - 5, top[1] + 4); c.lineTo(top[0] + tx * 22 - 3.5, top[1] + ty * 22); c.lineTo(top[0] + tx * 24 + 3.5, top[1] + ty * 21); c.lineTo(top[0] + 5, top[1] + 4); c.closePath();
  c.fillStyle = '#6b4a20'; c.fill(); c.strokeStyle = BAN_OUT; c.lineWidth = 2.6; c.stroke();
  c.fillStyle = '#2e1f0b'; circle(c, top[0] + tx * 23, top[1] + ty * 21.5, 4.2); c.fill();
  // peel
  bananaBodyPath(c, sh);
  const g = c.createLinearGradient(-72, 0, 32, 0);
  g.addColorStop(0, '#d6950f'); g.addColorStop(0.35, '#f1c22c'); g.addColorStop(0.7, '#ffe065'); g.addColorStop(0.88, '#fff1a8'); g.addColorStop(1, '#f5cf3a');
  c.fillStyle = g; c.fill();
  c.save(); bananaBodyPath(c, sh); c.clip();
  const gt = c.createLinearGradient(0, -BAN_H, 0, -BAN_H * 0.84); gt.addColorStop(0, 'rgba(110,72,18,0.6)'); gt.addColorStop(1, 'rgba(110,72,18,0)');
  c.fillStyle = gt; c.fillRect(-120, -BAN_H - 10, 240, BAN_H * 0.2);
  const gb = c.createLinearGradient(0, 0, 0, -BAN_H * 0.09); gb.addColorStop(0, 'rgba(80,52,12,0.7)'); gb.addColorStop(1, 'rgba(80,52,12,0)');
  c.fillStyle = gb; c.fillRect(-120, -BAN_H * 0.12, 240, BAN_H * 0.13);
  c.lineCap = 'round';
  for (const [off, col, wdt] of [[0.42, 'rgba(176,122,18,0.45)', 1.6], [-0.5, 'rgba(150,100,10,0.4)', 1.6]]) {
    c.beginPath(); for (let s = 0.1; s <= 0.9; s += 0.02) { const p = banAt(sh, s, off); if (s === 0.1) c.moveTo(p[0], p[1]); else c.lineTo(p[0], p[1]); }
    c.strokeStyle = col; c.lineWidth = wdt; c.stroke();
  }
  c.beginPath(); for (let s = 0.25; s <= 0.7; s += 0.02) { const p = banAt(sh, s, 0.68); if (s === 0.25) c.moveTo(p[0], p[1]); else c.lineTo(p[0], p[1]); }
  c.strokeStyle = 'rgba(255,255,232,0.8)'; c.lineWidth = 3; c.stroke();
  c.fillStyle = 'rgba(110,70,15,0.55)';
  for (const [s, off, r] of BAN_SPECKS) { const p = banAt(sh, s, off); c.beginPath(); c.ellipse(p[0], p[1], r, r * 0.75, 0.4, 0, Math.PI * 2); c.fill(); }
  c.restore();
  c.fillStyle = '#4a3216'; c.beginPath(); c.ellipse(sh.spine[0][0], sh.spine[0][1] - 1, 10, 6.5, 0, 0, Math.PI * 2); c.fill();
  bananaBodyPath(c, sh); c.strokeStyle = BAN_OUT; c.lineWidth = 3.4; c.stroke();
  drawBananaFace(c, B, sh);
  // big nervous sweat drop on the side of the head
  const sw = E.outBack(prog(t, 10.45, 10.7)) * (1 - prog(t, 16.3, 16.5));
  if (sw > 0.01) { const [ax, ay] = banAt(sh, 0.74, 0.25), k = E.inOut(prog(t, 10.5, 12.3)); drawDrop(c, ax + 32 + 3 * k, ay - 30 + 34 * k, 7.5 * sw, 0); }
  const aF = ik2(BAN_SH_F, B.arms[0], 52, 50, [0.6, 1]);
  stroke3(c, BAN_SH_F, aF.mid, aF.end, 11, INK); c.fillStyle = INK; circle(c, aF.end[0], aF.end[1], 7.5); c.fill();
  c.restore();
}

// ---------------------------------------------------------------- sweat, head rub marks
const SWEAT = [];
function drawSweat(c, t, P, B) {
  for (const d of SWEAT) {
    const u = t - d.t0;
    if (u < 0 || u > d.life) continue;
    const vy = d.vy + G * 0.55 * u;
    drawDrop(c, d.x0 + d.vx * u, d.y0 + d.vy * u + 0.5 * G * 0.55 * u * u, d.r, Math.atan2(vy, d.vx) - Math.PI / 2, 1 - Math.pow(u / d.life, 3));
  }
  const ss = E.outBack(prog(t, 12.6, 12.8)) * (1 - prog(t, 14.15, 14.35));
  if (ss > 0.01) { const h = P.b.head; drawDrop(c, h[0] + HEAD_R * 1.05, h[1] - HEAD_R * 0.05 + 9 * prog(t, 12.7, 14.1), 6.5 * ss, 0.2); }
  if (t > 12.8 && t < 13.95) {
    const [hx, hy] = P.rh, a = Math.sin(Math.PI * prog(t, 12.8, 13.95)) * (0.55 + 0.45 * Math.sin(t * 41));
    c.save(); c.strokeStyle = `rgba(120,120,120,${0.75 * a})`; c.lineWidth = 2.6; c.lineCap = 'round';
    for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(hx, hy, 16 + k * 7, -2.75 - 0.32, -2.75 + 0.32); c.stroke(); }
    c.restore();
  }
}

// ---------------------------------------------------------------- speech bubbles (drawn sharp, in screen space)
const BUBBLES = [
  { who: 'banana', text: 'You WHAT?', t0: T_YW + 0.08, t1: 10.15, typed: false, shake: true },
  { who: 'stick', text: "I'm sorry", t0: 14.25, t1: 16.2, typed: true },
  { who: 'stick', text: 'We can practice together', t0: 16.45, t1: 18.45, typed: true },
];
function speakerTop(who, t) {
  if (who === 'stick') { const b = body(t); return [b.head[0], b.head[1] - HEAD_R]; }
  return banToWorld(bananaPose(t), -10, -BAN_H - 10);
}
function wrapText(c, text, maxW) {
  const lines = []; let cur = '';
  for (const w of text.split(' ')) { const tt = cur ? cur + ' ' + w : w; if (c.measureText(tt).width > maxW && cur) { lines.push(cur); cur = w; } else cur = tt; }
  if (cur) lines.push(cur);
  return lines;
}
function drawBubbles(c, t) {
  const cam = camera(t);
  for (const bb of BUBBLES) {
    if (t < bb.t0 || t > bb.t1 + 0.16) continue;
    const s = E.outBack(prog(t, bb.t0, bb.t0 + 0.22)) * (1 - E.in2(prog(t, bb.t1, bb.t1 + 0.15)));
    if (s <= 0.01) continue;
    const fs = (VERT ? 70 : 52) * (bb.shake ? 1.12 : 1);
    c.save(); c.setTransform(Q, 0, 0, Q, 0, 0);
    c.font = `800 ${fs}px InterX, "DejaVu Sans", sans-serif`;
    const lines = wrapText(c, bb.text, VERT ? 720 : 980), lh = fs * 1.16;
    const tw = Math.max(...lines.map(l => c.measureText(l).width));
    const padX = fs * 0.55, padY = fs * 0.42, bw = tw + padX * 2, bh = (lines.length - 1) * lh + fs + padY * 2;
    const [wx, wy] = speakerTop(bb.who, t);
    const hx = (wx - cam.x) * cam.z + DW / 2, hy = (wy - cam.y) * cam.z + DH / 2;
    let jx = 0, jy = 0;
    if (bb.shake) { const k = Math.exp(-(t - bb.t0) / 0.35); jx = 5 * k * Math.sin(t * 83); jy = 4 * k * Math.sin(t * 67 + 1); }
    const tipX = hx, tipY = hy - 22;
    const bx = clamp(hx - bw / 2, 34, DW - 34 - bw) + jx, by = tipY - 36 - bh + jy;
    const baseX = clamp(hx, bx + 46, bx + bw - 46);
    c.translate(tipX, tipY); c.scale(s, s); c.translate(-tipX, -tipY);
    c.lineJoin = 'round';
    poly(c, [[baseX - 22, by + bh - 4], [baseX + 22, by + bh - 4], [tipX, tipY]]); c.lineWidth = 6; c.strokeStyle = '#111'; c.stroke();
    c.save(); c.shadowColor = 'rgba(0,0,0,0.18)'; c.shadowBlur = 18 * Q; c.shadowOffsetY = 6 * Q;
    rrect(c, bx, by, bw, bh, Math.min(38, bh / 2)); c.fillStyle = '#ffffff'; c.fill(); c.restore();
    rrect(c, bx, by, bw, bh, Math.min(38, bh / 2)); c.lineWidth = 6; c.strokeStyle = '#111'; c.stroke();
    poly(c, [[baseX - 17, by + bh - 9], [baseX + 17, by + bh - 9], [tipX, tipY - 8]]); c.fillStyle = '#ffffff'; c.fill();
    let n = bb.typed ? Math.floor((t - bb.t0 - 0.1) / TYPE_DT) + 1 : 1e9;
    c.fillStyle = '#111'; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    let y = by + padY + fs * 0.8;
    for (const ln of lines) {
      const x0 = bx + (bw - c.measureText(ln).width) / 2;
      if (n > 0) c.fillText(ln.slice(0, Math.min(ln.length, n)), x0, y);
      n -= ln.length + 1; y += lh;
    }
    c.restore();
  }
}

// ---------------------------------------------------------------- precompute sweat + sound cues
function stepsFrom(cues, type, phiFn, t0, t1, offs, xFn) {
  const prev = offs.map(o => Math.floor(phiFn(t0) + o + 1e-9));
  for (let t = t0; t <= t1; t += 1 / 480) {
    const ph = phiFn(t);
    offs.forEach((o, i) => { const n = Math.floor(ph + o + 1e-9); if (n > prev[i]) { prev[i] = n; cues.push({ type, t: +t.toFixed(4), x: +xFn(t).toFixed(1) }); } });
  }
}
function scene2Init(cues) {
  for (let k = 0; k < 12; k++) {
    const te = 10.5 + k * 0.16, side = k % 2 ? 1 : -1, B = bananaPose(te), p0 = banToWorld(B, side * 36 - 10, -238);
    SWEAT.push({ t0: te, x0: p0[0], y0: p0[1], vx: side * B.sx * R(90, 170), vy: -R(130, 230), life: 0.55, r: R(3.5, 5.5) });
    if (k % 3 === 0) cues.push({ type: 'drip', t: te, x: p0[0] });
  }
  cues.push({ type: 'youwhat', t: T_YW, x: 760 });
  cues.push({ type: 'gulp', t: 10.62, x: 720 });
  for (let tk = 10.5; tk < 12.3; tk += 0.115) cues.push({ type: 'knock', t: +tk.toFixed(3), x: 720 });
  cues.push({ type: 'whoosh', t: 11.86, x: 600, dur: 0.6 });
  cues.push({ type: 'rustle', t: 12.45, x: 420, v: 0.8 });
  cues.push({ type: 'scratch', t: 12.78, x: 420, dur: 1.15 });
  for (const bb of BUBBLES) {
    cues.push({ type: 'pop', t: bb.t0, x: 540 });
    if (bb.typed) [...bb.text].forEach((ch, i) => { if (ch !== ' ') cues.push({ type: 'type', t: +(bb.t0 + 0.1 + i * TYPE_DT).toFixed(4), x: 450 }); });
  }
  cues.push({ type: 'chime', t: 16.4, x: 700 });
  cues.push({ type: 'rustle', t: 16.5, x: 450, v: 0.6 });
  cues.push({ type: 'music', t: 16.45, x: 960, dur: +(DUR - 16.45).toFixed(3) });
  for (const h of HOPS) { cues.push({ type: 'boing', t: h, x: 710 }); cues.push({ type: 'land', t: h + 0.3, x: 710 }); }
  cues.push({ type: 'swish', t: 18.56, x: 710 });
  cues.push({ type: 'rustle', t: 18.35, x: 430, v: 0.6 });
  stepsFrom(cues, 'bstep', t => 350 * E.inOut(prog(t, 6.45, 8.05)) / (2 * BAN_L), 6.45, 8.06, [0, 0.5], t => bananaPose(t).x);
  stepsFrom(cues, 'bstep', t => walkDist(t, 18.75, 290, 0.3) / (2 * BAN_L), 18.75, DUR, [0.5, 0], t => bananaPose(t).x);
  stepsFrom(cues, 'step', t => { const w = stickWalk(t); return w ? w.phi : 0; }, S_WALK0, DUR, [0, 0.5], t => body(t).hip[0]);
}
