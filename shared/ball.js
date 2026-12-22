// Ball flight and contact physics for both sports.
import { BALL_R, COURT, FIELD, GYM, YARD, HOOPS, EV } from './constants.js';
const G = 9.81;

export function stepBall(b, dt, emit) {
  const sub = b.sport === HOOPS ? 5 : 7, h = dt / sub;
  for (let i = 0; i < sub; i++) (b.sport === HOOPS ? hoops : soccer)(b, h, emit);
}

function floor(b, r, e, fric, emit) {
  if (b.y >= r || b.vy > 0 && b.y > r - .02) return;
  b.y = r; const hit = -b.vy;
  if (hit > .55) { b.vy = hit * e; b.vx *= fric; b.vz *= fric; emit(EV.BOUNCE, 255, b.x, b.z, hit); b.touched = true; } else b.vy = 0;
}
function sphere(b, px, py, pz, r, e) { // resolve against the closest point (px,py,pz) of a solid
  const dx = b.x - px, dy = b.y - py, dz = b.z - pz, d = Math.hypot(dx, dy, dz); if (d >= r || d < 1e-6) return 0;
  const nx = dx / d, ny = dy / d, nz = dz / d, vn = b.vx * nx + b.vy * ny + b.vz * nz;
  b.x = px + nx * r; b.y = py + ny * r; b.z = pz + nz * r; if (vn >= 0) return 0;
  const k = (1 + e) * vn; b.vx -= k * nx; b.vy -= k * ny; b.vz -= k * nz; return -vn;
}
const box = (v, a, b) => (v < a ? a : v > b ? b : v);

function hoops(b, h, emit) {
  const R = BALL_R[0], py = b.y; b.vy -= G * h; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
  const s = Math.sign(b.x) || 1, rx = s * COURT.rimX, dx = b.x - rx, d = Math.hypot(dx, b.z);
  if (Math.abs(b.x) > 11 && Math.abs(b.z) < 1.4 && b.y > 2.2) {
    // backboard
    let v = sphere(b, box(b.x, Math.min(s * COURT.boardX, s * (COURT.boardX + .05)), Math.max(s * COURT.boardX, s * (COURT.boardX + .05))), box(b.y, COURT.boardY0, COURT.boardY1), box(b.z, -COURT.boardW, COURT.boardW), R, .62);
    if (v > .3) { emit(EV.BOARD, 255, b.x, b.z, v); b.rim = true; }
    // rim: nearest point on the ring; and the bracket that joins it to the board
    if (d > 1e-4) { v = sphere(b, rx + dx / d * COURT.rimR, COURT.rimY, b.z / d * COURT.rimR, R + .009, .52); if (v > .25) { emit(EV.RIM, 255, b.x, b.z, v); b.rim = true; } }
    sphere(b, s * box(Math.abs(b.x), COURT.rimX + COURT.rimR, COURT.boardX), COURT.rimY - .02, box(b.z, -.06, .06), R + .02, .4);
    const d2 = Math.hypot(b.x - rx, b.z);
    if (py > COURT.rimY && b.y <= COURT.rimY && d2 < COURT.rimR - .015 && b.vy < 0) { b.scored = s; emit(b.rim ? EV.NET : EV.SWISH, 255, b.x, b.z, -b.vy); }
  }
  // the net drags and centres the ball
  if (b.y < COURT.rimY && b.y > COURT.rimY - .45 && Math.hypot(b.x - rx, b.z) < COURT.rimR && b.vy < 0) { const k = Math.exp(-9 * h); b.vx *= k; b.vz *= k; if (b.vy < -3.4) b.vy = -3.4; }
  floor(b, R, .76, .94, emit);
  if (b.y <= R + .001 && b.vy === 0) { const k = Math.exp(-.7 * h); b.vx *= k; b.vz *= k; }
  // walls
  if (Math.abs(b.x) > GYM.x - R) { b.x = Math.sign(b.x) * (GYM.x - R); b.vx *= -.6; }
  if (b.z < GYM.bleacherZ + R && b.y < 2.6) { b.z = GYM.bleacherZ + R; b.vz = Math.abs(b.vz) * .5; }
  if (b.z < GYM.z0 + R) { b.z = GYM.z0 + R; b.vz *= -.5; }
  if (b.z > GYM.z1 - R) { b.z = GYM.z1 - R; b.vz = -Math.abs(b.vz) * .6; }   // balls stay in their own venue, doorway included
}

function soccer(b, h, emit) {
  const R = BALL_R[1], px = b.x, sp = Math.hypot(b.vx, b.vy, b.vz), k = .0125 * sp;
  b.vy -= G * h; const vx = b.vx, vz = b.vz; b.vx -= (k * vx - b.spin * vz) * h; b.vz -= (k * vz + b.spin * vx) * h; b.vy -= k * b.vy * h; b.spin *= Math.exp(-.8 * h);
  b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
  const F = FIELD, s = Math.sign(b.x) || 1, dz = b.z - F.cz;
  if (Math.abs(b.x) > F.x - 1 && Math.abs(dz) < F.goalW + 2) {
    for (const q of [-1, 1]) { const v = sphere(b, s * F.x, box(b.y, 0, F.goalH), F.cz + q * F.goalW, R + F.postR, .66); if (v > .5) emit(EV.POST, 255, b.x, b.z, v); }
    const v = sphere(b, s * F.x, F.goalH, box(b.z, F.cz - F.goalW, F.cz + F.goalW), R + F.postR, .66); if (v > .5) emit(EV.POST, 255, b.x, b.z, v);
    const inside = Math.abs(b.z - F.cz) < F.goalW && b.y < F.goalH, line = F.x + R;
    if (Math.abs(b.x) > line && Math.abs(px) <= line && inside && Math.sign(px) === s) { b.scored = s; b.inNet = s; }
    const ax = Math.abs(b.x) - F.x;
    if (b.inNet) { // inside the net: soft walls that swallow speed
      const depth = F.goalD - (b.y / F.goalH) * .7; let hit = 0;
      if (ax > depth - R) { b.x = s * (F.x + depth - R); hit = Math.abs(b.vx); b.vx *= -.08; b.vz *= .5; b.vy *= .5; }
      if (Math.abs(dz) > F.goalW - R) { b.z = F.cz + Math.sign(dz) * (F.goalW - R); hit = Math.max(hit, Math.abs(b.vz)); b.vz *= -.08; b.vx *= .5; }
      if (b.y > F.goalH - R) { b.y = F.goalH - R; b.vy *= -.1; }
      if (ax < 0) b.inNet = 0; if (hit > 2) emit(EV.NET, 255, b.x, b.z, hit);
    } else if (ax > 0 && ax < F.goalD && Math.abs(dz) < F.goalW + R && b.y < F.goalH && Math.abs(px) > F.x + .3) { // from behind or the side
      if (Math.abs(dz) > F.goalW - .3) { b.z = F.cz + Math.sign(dz) * (F.goalW + R); b.vz *= -.1; } else { b.x = s * (F.x + F.goalD + R); b.vx = s * Math.abs(b.vx) * .1; }
    }
  } else b.inNet = 0;
  floor(b, R, .58, .82, emit);
  if (b.y <= R + .002 && Math.abs(b.vy) < .01) { const v = Math.hypot(b.vx, b.vz); if (v > 1e-3) { const k2 = Math.max(0, v - (1.1 + .12 * v) * h) / v; b.vx *= k2; b.vz *= k2; } }
  if (Math.abs(b.x) > YARD.x - R) { b.x = Math.sign(b.x) * (YARD.x - R); b.vx *= -.45; }
  if (b.z < YARD.z0 + .6 + R) { b.z = YARD.z0 + .6 + R; b.vz = Math.abs(b.vz) * .45; }
  if (b.z > YARD.z1 - R) { b.z = YARD.z1 - R; b.vz *= -.45; }
}

/** Launch velocity that passes through (tx,ty,tz) after T seconds, ignoring drag. */
export const ballistic = (b, tx, ty, tz, T) => [(tx - b.x) / T, (ty - b.y) / T + .5 * G * T, (tz - b.z) / T];
