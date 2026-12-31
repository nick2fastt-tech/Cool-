// Even movement: curves between the pictures of a movement, changes that keep the swing of the body, feet that stay in step, a body that leans and breathes.
import { clamp } from './util.js';

const GAIT = /^(walk\d?|stroll|run|jog|sneak|swagger|drunk|hurt|scared|march|zombie|zw\d)$/, FAST = /kick|punch|flip|spin|cart|soccer|bat$|chop|golf|pitch|throw|box|jab|swipe|slam|shove|stomp|yank|hoop/;
const T1 = new Float32Array(88), T2 = new Float32Array(88), R1 = [0, 0, 0], R2 = [0, 0, 0], V = [0, 0, 0];

/** the first time a movement is used: single pictures that jump are pulled into line, and steps find their beat */
function even(c, fps) {
  c.sm = 1; const A = c.q, n = c.n; if (n > 5) {
    /* how much one joint may change its speed from picture to picture (as length of the second difference) */
    const L = (FAST.test(c.name) ? 1500 : GAIT.test(c.name) ? 420 : 300) / (2 * fps * fps) * 32767, ix = f => c.loop ? (f + n) % n : f, a = c.loop ? 0 : 1, z = c.loop ? n : n - 1; const D = new Float32Array(4);
    for (let b = 0; b < 22; b++) for (let k = 0; k < 6; k++) { let hit = 0; for (let g = 0; g < 2; g++) for (let f = a + g; f < z; f += 2) { const o = (f * 22 + b) * 4, p = (ix(f - 1) * 22 + b) * 4, q = (ix(f + 1) * 22 + b) * 4; let s = 0, r = 0, e = 0; for (let i = 0; i < 4; i++) { s += A[o + i] * A[p + i]; r += A[o + i] * A[q + i]; } s = s < 0 ? -1 : 1; r = r < 0 ? -1 : 1; for (let i = 0; i < 4; i++) { D[i] = s * A[p + i] - 2 * A[o + i] + r * A[q + i]; e += D[i] * D[i]; } e = Math.sqrt(e); if (e <= L) continue; hit = 1; const w = .5 * (1 - L / e) * .9; for (let i = 0; i < 4; i++) A[o + i] += D[i] * w; } if (!hit) break; }
  }
  if (c.loop && GAIT.test(c.name)) { let m = -1e9; for (let f = 0; f < n; f++) { const v = leg(A, f, 14) - leg(A, f, 18); if (v > m) { m = v; c.ph = f / n; } } }
}
/** how far forward a thigh points */
const leg = (A, f, b) => { const i = (f * 22 + b) * 4, x = A[i], y = A[i + 1], z = A[i + 2], w = A[i + 3]; return -2 * (y * z + w * x) / (32767 * 32767); };

/** a movement at any time, on a curve through four pictures */
export function pose(c, time, fps, o) {
  const n = c.n, A = c.q; let f = c.loop ? time * fps % n : Math.min(time * fps, n - 1.001); if (f < 0) f = c.loop ? f + n : 0; const a = Math.min(f | 0, n - 1), b = c.loop ? (a + 1) % n : Math.min(a + 1, n - 1), k = f - a, z = c.loop ? (a + n - 1) % n : Math.max(a - 1, 0), e = c.loop ? (a + 2) % n : Math.min(a + 2, n - 1), k2 = k * k, k3 = k2 * k, h0 = -.5 * k3 + k2 - .5 * k, h1 = 1.5 * k3 - 2.5 * k2 + 1, h2 = -1.5 * k3 + 2 * k2 + .5 * k, h3 = .5 * k3 - .5 * k2;
  for (let i = 0, p = a * 88, q = b * 88, r = z * 88, u = e * 88; i < 88; i += 4, p += 4, q += 4, r += 4, u += 4) {
    const x1 = A[p], y1 = A[p + 1], z1 = A[p + 2], w1 = A[p + 3], sr = A[r] * x1 + A[r + 1] * y1 + A[r + 2] * z1 + A[r + 3] * w1 < 0 ? -h0 : h0, s = A[q] * x1 + A[q + 1] * y1 + A[q + 2] * z1 + A[q + 3] * w1 < 0 ? -1 : 1, su = (A[u] * x1 + A[u + 1] * y1 + A[u + 2] * z1 + A[u + 3] * w1 < 0 ? -1 : 1) * h3, sq = s * h2, x = A[r] * sr + x1 * h1 + A[q] * sq + A[u] * su, y = A[r + 1] * sr + y1 * h1 + A[q + 1] * sq + A[u + 1] * su, Z = A[r + 2] * sr + z1 * h1 + A[q + 2] * sq + A[u + 2] * su, w = A[r + 3] * sr + w1 * h1 + A[q + 3] * sq + A[u + 3] * su, l = 1 / Math.sqrt(x * x + y * y + Z * Z + w * w); o[i] = x * l; o[i + 1] = y * l; o[i + 2] = Z * l; o[i + 3] = w * l;
  }
}
/** where the hip is, on the same curve (metres) */
export function root(c, time, fps, o) {
  const n = c.n, p = c.p; let f = c.loop ? time * fps % n : Math.min(time * fps, n - 1.001); if (f < 0) f = c.loop ? f + n : 0; const a = Math.min(f | 0, n - 1), b = c.loop ? (a + 1) % n : Math.min(a + 1, n - 1), k = f - a, z = c.loop ? (a + n - 1) % n : Math.max(a - 1, 0), e = c.loop ? (a + 2) % n : Math.min(a + 2, n - 1), k2 = k * k, k3 = k2 * k, h0 = -.5 * k3 + k2 - .5 * k, h1 = 1.5 * k3 - 2.5 * k2 + 1, h2 = -1.5 * k3 + 2 * k2 + .5 * k, h3 = .5 * k3 - .5 * k2; for (let i = 0; i < 3; i++) o[i] = (p[z * 3 + i] * h0 + p[a * 3 + i] * h1 + p[b * 3 + i] * h2 + p[e * 3 + i] * h3) * .001; return o;
}
/** starts a movement. steps go on with the same leg, everything else starts at its beginning */
export const LIFE = { lean: 1, breath: 1, speed: 1, fade: 1 };
export function start(b, c, fade, speed, restart) {
  fade *= LIFE.fade; if (c.ph === undefined) speed *= LIFE.speed;
  const a = b.anim, F = b.H.fps, o = a.a; if (!c.sm) even(c, F); if (a.a === c && !restart) { a.sp = speed; return c; }
  let t = c.loop && !restart && c.name === 'stand' ? Math.random() * c.dur : 0; if (c.ph !== undefined && !restart) t = (o && o.ph !== undefined ? ((a.at * F / o.n - o.ph + c.ph) % 1 + 1) % 1 : (c.ph + .25) % 1) * c.dur;
  if (o) { a.b = o; a.bt = a.at; a.w = 0; a.fade = fade; a.bs = a.sp; const f = b.fl; if (f) { if (o.n === 1) f.on = 0; f.go = fade > .015 ? fade : 0; if (!f.go) f.t = 9; } else if (fade > .015) b.fg = fade; } else a.w = 1; a.a = c; a.at = t; a.sp = speed; return c;
}
const log = (A, i, B, j, o, k) => { /* the turn from A to B, as axis times angle */ const ax = -A[i], ay = -A[i + 1], az = -A[i + 2], aw = A[i + 3], x = B[j], y = B[j + 1], z = B[j + 2], w = B[j + 3]; let X = aw * x + ax * w + ay * z - az * y, Y = aw * y - ax * z + ay * w + az * x, Z = aw * z + ax * y - ay * x + az * w, W = aw * w - ax * x - ay * y - az * z; if (W < 0) { X = -X; Y = -Y; Z = -Z; W = -W; } const s = Math.sqrt(X * X + Y * Y + Z * Z), g = s < 1e-6 ? 2 : 2 * Math.atan2(s, W) / s; o[k] = X * g; o[k + 1] = Y * g; o[k + 2] = Z * g; };
const D0 = new Float32Array(66), D1 = new Float32Array(66);
/** from the last pose into the new movement: what is left of the old one swings out, with the speed it had. nothing jumps, even when changes come one after the other */
export function flow(b, Q, r, dt) {
  const a = b.anim, F = b.H.fps; let f = b.fl; if (!f) { if (b.fg === undefined && b.calm) return; f = b.fl = { q: new Float32Array(88), p: new Float32Array(88), r: [0, 0, 0], s: [0, 0, 0], x: new Float32Array(66), v: new Float32Array(66), y: [0, 0, 0], w: [0, 0, 0], t: 9, l: 20, go: b.fg, on: 0, dt: 0 }; }
  if (f.go !== undefined) {
    const g = f.go; f.go = undefined; f.l = 3.5 / Math.max(g, .03); f.t = 0; f.T = g * 3.2; let h = f.dt; if (!f.on || h < .001 || h > .12) { if (a.b) { pose(a.b, a.bt, F, f.q); root(a.b, a.bt, F, f.r); h = .02; pose(a.b, a.bt - h * (a.bs || 1), F, f.p); root(a.b, a.bt - h * (a.bs || 1), F, f.s); if (!a.b.loop) { f.r[0] = f.r[2] = f.s[0] = f.s[2] = 0; } } else { f.t = 9; h = 0; } }
    if (h) { const e = .016 * (a.sp || 1); pose(a.a, a.at + e, F, T1); root(a.a, a.at + e, F, R1); for (let i = 0, k = 0; i < 88; i += 4, k += 3) { log(Q, i, f.q, i, f.x, k); log(f.p, i, f.q, i, D0, k); log(Q, i, T1, i, D1, k); for (let j = k; j < k + 3; j++) f.v[j] = clamp(D0[j] / h - D1[j] / .016, -9, 9); } for (let j = 0; j < 3; j++) { f.y[j] = f.r[j] - r[j]; f.w[j] = clamp((f.r[j] - f.s[j]) / h - (R1[j] - r[j]) / .016 * (j === 1 || a.a.loop ? 1 : 0), -1.5, 1.5); } if (Math.abs(f.y[0]) + Math.abs(f.y[2]) > .6) f.y[0] = f.y[2] = f.w[0] = f.w[2] = 0; }
  }
  if (f.t < f.T) {
    f.t += dt; const l = f.l, e = Math.exp(-l * dt), x = f.x, v = f.v; for (let i = 0, k = 0; i < 88; i += 4, k += 3) {
      for (let j = k; j < k + 3; j++) { const u = (v[j] + l * x[j]) * dt; x[j] = (x[j] + u) * e; v[j] = (v[j] - l * u) * e; } const X = x[k], Y = x[k + 1], Z = x[k + 2], n = X * X + Y * Y + Z * Z; if (n < 1e-8) continue; const m = Math.sqrt(n), s = Math.sin(m * .5) / m, bx = X * s, by = Y * s, bz = Z * s, bw = Math.cos(m * .5), qx = Q[i], qy = Q[i + 1], qz = Q[i + 2], qw = Q[i + 3]; Q[i] = qw * bx + qx * bw + qy * bz - qz * by; Q[i + 1] = qw * by - qx * bz + qy * bw + qz * bx; Q[i + 2] = qw * bz + qx * by - qy * bx + qz * bw; Q[i + 3] = qw * bw - qx * bx - qy * by - qz * bz;
    }
    for (let j = 0; j < 3; j++) { const u = (f.w[j] + l * f.y[j]) * dt; f.y[j] = (f.y[j] + u) * e; f.w[j] = (f.w[j] - l * u) * e; r[j] += f.y[j]; }
  }
  if (dt > 0 || !f.on) { const q = f.p; f.p = f.q; f.q = q; q.set(Q); const s = f.s; f.s = f.r; f.r = s; s[0] = r[0]; s[1] = r[1]; s[2] = r[2]; f.dt = f.on ? dt : 0; f.on = 1; }
}
const turn = (Q, i, x, y, z) => { /* a small turn in the space of the parent */ const l = Math.sqrt(1 + x * x + y * y + z * z), X = Q[i], Y = Q[i + 1], Z = Q[i + 2], W = Q[i + 3]; Q[i] = (X + x * W + y * Z - z * Y) / l; Q[i + 1] = (Y + y * W + z * X - x * Z) / l; Q[i + 2] = (Z + z * W + x * Y - y * X) / l; Q[i + 3] = (W - x * X - y * Y - z * Z) / l; };
/** the body leans into starts, stops and turns, and breathes, deeper after a run */
export function life(b, Q, dt) {
  if (b.calm || !(dt > 0) || dt > .2) return; const R = b.root, p = R.position, ry = R.rotation.y; let s = b.lv; if (!s) { b.lv = { x: p.x, z: p.z, r: ry, vx: 0, vz: 0, f: 0, s: 0, y: 0, e: 0, t: Math.random() * 6 }; return; }
  let vx = (p.x - s.x) / dt, vz = (p.z - s.z) / dt; s.x = p.x; s.z = p.z; let dr = ry - s.r; s.r = ry; dr -= Math.round(dr / 6.2832) * 6.2832; const v2 = vx * vx + vz * vz; if (v2 > 900) { vx = s.vx; vz = s.vz; } const k = 1 - Math.exp(-dt * 11), ox = s.vx, oz = s.vz; s.vx += (vx - ox) * k; s.vz += (vz - oz) * k; const C = Math.cos(ry), S = Math.sin(ry), ax = (s.vx - ox) / dt, az = (s.vz - oz) / dt, h = 1 / Math.max(.4, R.scale.x), af = clamp((ax * S + az * C) * h, -7, 7), sp = Math.min(6, Math.sqrt(s.vx * s.vx + s.vz * s.vz) * h), tr = clamp(dr / dt, -5, 5), q = 1 - Math.exp(-dt * 7);
  s.f += (af * .019 - s.f) * q; s.y += (clamp(tr * sp * .017, -.15, .15) - s.y) * q; s.e += ((sp > 2.6 ? 1 : 0) - s.e) * (1 - Math.exp(-dt * (sp > 2.6 ? .22 : .09))); s.t += dt * (1.45 + 2.6 * s.e); const br = Math.sin(s.t) * (.0055 + .017 * s.e) * LIFE.breath, f = s.f * .5 * LIFE.lean, y = -s.y * .5 * LIFE.lean;
  /* half the angle, in the space of the hip */ turn(Q, 4, f * .45, 0, y * .45); turn(Q, 8, f * .35, 0, y * .35); turn(Q, 12, f * .2 - br, 0, y * .2); turn(Q, 16, br * .7 - f * .6, 0, -y * .5); turn(Q, 24, 0, 0, br * .8); turn(Q, 40, 0, 0, -br * .8);
}
