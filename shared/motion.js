// Player movement. Deterministic and side-effect free outside `p`, so the client can predict it and the server can verify it.
import { ACT, BTN, DUR, SHOT, WALK, POSTS, SOCCER, venueOf, clamp, wrap } from './constants.js';

const G = 9.81;
export const inWalk = (x, z) => WALK.some(r => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1);

export function maxSpeed(p, btn) {
  const soccer = venueOf(p.z) === SOCCER, sprint = (btn & BTN.SPRINT) && p.stam > .02;
  let v = sprint ? (soccer ? 7.4 : 6.6) : (soccer ? 4.5 : 4.2);
  if (p.ball >= 0) v *= soccer ? .88 : .92;
  switch (p.act) {
    case ACT.AIM: case ACT.SHOT: v = p.at < .2 ? 1.2 : 0; break;
    case ACT.CHARGE: v *= .62; break;
    case ACT.PASS: case ACT.SPASS: case ACT.STEAL: v *= .55; break;
    case ACT.KICK: v *= .4; break;
    case ACT.BLOCK: v *= .45; break;
    case ACT.CROSS: case ACT.SKILL: v *= 1.12; break;
    case ACT.STUMBLE: v = .5; break;
    case ACT.SAVE: v = 0; break;
  }
  return v;
}

/** Advance one fixed step. inp = {mx, mz, btn, face}: world-space stick (length <= 1), buttons, optional facing (NaN = follow movement). */
export function stepMotion(p, inp, dt) {
  let { mx, mz } = inp; const len = Math.hypot(mx, mz); if (len > 1) { mx /= len; mz /= len; }
  const btn = inp.btn, moving = len > .08, v = maxSpeed(p, btn);
  // stamina
  const run = (btn & BTN.SPRINT) && moving && p.act !== ACT.SAVE;
  p.stam = clamp(p.stam + (run ? -dt / 9 : dt / (moving ? 9 : 5)), 0, 1);

  let tx = mx * v, tz = mz * v, acc = p.y > .02 ? 4 : (moving ? 26 : 32);
  const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
  if (p.act === ACT.TACKLE) { const s = p.at < .4 ? 7.6 : 7.6 * Math.max(0, 1 - (p.at - .4) / .3); tx = fx * s; tz = fz * s; acc = 60; }
  else if (p.act === ACT.LAYUP || p.act === ACT.DUNK) { const t = p.act === ACT.DUNK ? .62 : .56; const k = p.at < t ? 1 / Math.max(t - p.at, dt) : 0; tx = (p.gx - p.x) * k; tz = (p.gz - p.z) * k; const s = Math.hypot(tx, tz); if (s > 8) { tx *= 8 / s; tz *= 8 / s; } acc = 90; }
  else if (p.act === ACT.SAVE) { const s = p.at < .45 ? 1 : 0; tx = p.gx * s; tz = p.gz * s; acc = 80; }
  else if (p.act >= ACT.EMOTE && moving) { p.act = ACT.NONE; p.at = 0; }
  const dx = tx - p.vx, dz = tz - p.vz, d = Math.hypot(dx, dz), a = acc * dt;
  if (d <= a) { p.vx = tx; p.vz = tz; } else { p.vx += dx / d * a; p.vz += dz / d * a; }

  // jumps are part of the action timeline, so prediction and authority agree on the exact tick
  const jump = p.act === ACT.AIM || p.act === ACT.SHOT ? (p.act === ACT.AIM ? SHOT.takeoff : -1) : p.act === ACT.LAYUP ? .22 : p.act === ACT.DUNK ? .20 : p.act === ACT.BLOCK ? .08 : -1;
  const before = p.at; p.pat = before; p.at += dt;
  if (jump >= 0 && before < jump && p.at >= jump && p.y <= 0) p.vy = p.act === ACT.DUNK ? 4.3 : p.act === ACT.LAYUP ? 3.5 : p.act === ACT.BLOCK ? 3.7 : 2.9;
  if (p.y > 0 || p.vy > 0) { p.vy -= G * dt; p.y += p.vy * dt; if (p.y <= 0) { p.y = 0; p.vy = 0; } }

  // walls, then posts
  const nx = p.x + p.vx * dt, nz = p.z + p.vz * dt;
  if (inWalk(nx, nz)) { p.x = nx; p.z = nz; }
  else if (inWalk(nx, p.z)) { p.x = nx; p.vz = 0; }
  else if (inWalk(p.x, nz)) { p.z = nz; p.vx = 0; }
  else { p.vx = 0; p.vz = 0; }
  for (const o of POSTS) { const ox = p.x - o.x, oz = p.z - o.z, r = o.r + .3, q = ox * ox + oz * oz; if (q < r * r && q > 1e-8) { const k = r / Math.sqrt(q); p.x = o.x + ox * k; p.z = o.z + oz * k; } }

  // facing
  let want = p.yaw, rate = 13;
  if (p.act === ACT.TACKLE || p.act === ACT.SAVE || p.act === ACT.STUMBLE) rate = 0;
  else if (Number.isFinite(inp.face)) want = inp.face;
  else if (moving) want = Math.atan2(mx, mz);
  p.yaw = wrap(p.yaw + clamp(wrap(want - p.yaw), -rate * dt, rate * dt));

  const dur = DUR[p.act]; if (dur && p.at >= dur && p.y <= 0) { p.act = ACT.NONE; p.at = 0; }
}

/** Where a controlled ball is, as a function of its carrier. Rendered with the same formula it is simulated with. */
export function carryPos(p, out) {
  const f = p.dph % 1, s = Math.sin(p.yaw), c = Math.cos(p.yaw), sp = Math.hypot(p.vx, p.vz), hand = p.hand ? -1 : 1; // hand 0 = right
  if (venueOf(p.z) === SOCCER) {
    const t = Math.min(1, sp / 5), push = (.40 + .10 * t) + .42 * t * Math.sin(Math.PI * f), side = .10 * hand;
    out.x = p.x + s * push - c * side; out.z = p.z + c * push + s * side; out.y = .11; return out;
  }
  const lift = (fwd, side, y) => { out.x = p.x + s * fwd - c * side; out.z = p.z + c * fwd + s * side; out.y = y + p.y; return out; };
  if (p.act === ACT.AIM) { const k = Math.min(1, p.at / .30), e = k * k * (3 - 2 * k); return lift(.36 - .16 * e, .10 + .02 * e, 1.05 + 1.05 * e); }
  if (p.act === ACT.LAYUP) { const k = Math.min(1, p.at / .5); return lift(.36, .16, 1.15 + 1.15 * k * k); }
  if (p.act === ACT.DUNK) { const k = Math.min(1, p.at / .45); return lift(.34 + .12 * k, .14 * (1 - k), 1.15 + 1.35 * k); }
  if (p.act === ACT.PASS) return lift(.42 + .25 * Math.min(1, p.at / .1), .0, 1.28);
  const h = .92 - .05 * Math.min(1, sp / 6), g = f < .5 ? f * 2 : 2 - f * 2, y = h - (h - .12) * Math.pow(g, 1.45);
  let side = .36; if (p.act === ACT.CROSS) side = .36 * Math.cos(Math.PI * Math.min(1, p.at / .34));   // swings to the other hand
  return lift(.30 + .05 * sp * .6, side, p.act === ACT.CROSS ? .12 + .45 * Math.abs(Math.cos(Math.PI * Math.min(1, p.at / .34))) : y);
}
