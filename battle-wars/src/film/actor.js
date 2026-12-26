// Film acting on top of the hero rig: walking and running with feet that stay planted, sitting, a library of gestures,
// speech that drives the whole body, and listeners who look at whoever is talking.
import * as THREE from 'three';
import { rng, clamp, lerp, smoothstep, noise1, hash } from '../util.js';
import { Hero, K, spring, bump, front, visemes } from '../hd/hero.js';
import { DIM } from '../hd/body.js';
import { packActor, ERR } from './pack.js';
import { L } from './engine.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), P = Math.PI, S = Math.sin, C = Math.cos, mix = lerp;
export const angle = (a) => { a = (a + P) % (2 * P); return a < 0 ? a + P : a - P; };
// ---- arm shapes (one arm; x is always outward). p wrist, f fingers point, n palm faces, g grip
export const A = {
  down: { p: [0.285, -0.275, 0.07], f: [0.02, -1, 0.18], n: [-1, 0, -0.1], sw: 0.1, sh: 0, g: 'relaxed' },
  hip: { p: [0.2, -0.13, 0.06], f: [-0.75, -0.25, 0.62], n: [-0.6, 0.1, -0.75], sw: 0.9, sh: 0.004, g: 'fist' },
  open: { p: [0.33, -0.02, 0.27], f: [0.35, 0.2, 0.9], n: [0, 1, 0.15], sw: 0.1, sh: 0, g: 'open' },
  openHi: { p: [0.37, 0.13, 0.27], f: [0.45, 0.5, 0.72], n: [0, 0.8, 0.5], sw: 0.1, sh: 0.012, g: 'open' },
  shrug: { p: [0.36, 0.03, 0.2], f: [0.65, 0.3, 0.65], n: [0, 1, 0.15], sw: 0.25, sh: 0.05, g: 'open' },
  chest: { p: [0.03, 0.05, 0.215], f: [-0.9, 0.35, 0.05], n: [0, -0.1, -1], sw: 0.3, sh: 0.005, g: 'relaxed' },
  point: { p: [0.17, 0.15, 0.43], f: [-0.05, 0.08, 1], n: [-0.4, -0.9, 0], sw: 0.1, sh: 0.01, g: 'point' },
  pointUp: { p: [0.25, 0.27, 0.28], f: [0.02, 1, 0.12], n: [-0.8, 0, 0.6], sw: 0.1, sh: 0.005, g: 'point' },
  fist: { p: [0.23, 0.08, 0.29], f: [-0.1, 0.7, 0.65], n: [-0.95, 0, 0.2], sw: 0.1, sh: 0.005, g: 'fist' },
  guard: { p: [0.14, 0.19, 0.31], f: [-0.15, 0.85, 0.5], n: [-0.95, 0, 0.1], sw: 0.15, sh: 0.012, g: 'fist' },
  guard2: { p: [0.17, 0.12, 0.23], f: [-0.2, 0.85, 0.45], n: [-0.95, 0, 0.1], sw: 0.15, sh: 0.01, g: 'fist' },
  pump: { p: [0.31, 0.42, 0.15], f: [0, 1, 0.12], n: [-0.9, 0, 0.3], sw: 0.05, sh: 0.02, g: 'fist' },
  up: { p: [0.36, 0.52, 0.08], f: [0.2, 1, 0.1], n: [-0.3, 0, 1], sw: 0, sh: 0.02, g: 'wide' },
  wave: { p: [0.36, 0.36, 0.16], f: [0.15, 1, 0.12], n: [-0.1, 0, 1], sw: 0, sh: 0.012, g: 'open' },
  stop: { p: [0.2, 0.17, 0.42], f: [0.02, 1, 0.2], n: [0, -0.15, 1], sw: 0.1, sh: 0.01, g: 'open' },
  think: { p: [0.045, 0.2, 0.265], f: [-0.28, 0.9, -0.12], n: [-0.25, 0.2, -0.95], sw: 0.25, sh: 0.006, g: [0.5, 1.2, 1.3, 1.35, -0.1, 0] },
  neck: { p: [0.24, 0.37, -0.03], f: [-0.75, 0.5, -0.45], n: [-0.55, 0, 0.8], sw: -0.25, sh: 0.03, g: 'relaxed' },
  behind: { p: [0.17, -0.19, -0.13], f: [-0.8, -0.5, -0.1], n: [0, 0, -1], sw: 0.5, sh: 0, g: 'relaxed' },
  clasp: { p: [0.035, -0.16, 0.25], f: [-0.7, -0.6, 0.25], n: [0, 0.1, -1], sw: 0.05, sh: 0, g: 'relaxed' },
  clasp2: { p: [0.035, -0.19, 0.24], f: [-0.7, -0.6, 0.25], n: [0, 0.1, -1], sw: 0.05, sh: 0, g: 'relaxed' },
  belly: { p: [0.14, -0.12, 0.36], f: [-0.8, 0.02, 0.2], n: [0, 0.1, -1], sw: 0.05, sh: 0, g: 'relaxed' }, // Santa's hands on his round belly
  crossL: { p: [-0.1, -0.02, 0.215], f: [-0.95, 0.25, 0.05], n: [0, -0.1, -1], sw: 0.1, sh: 0.008, g: 'relaxed' },
  crossR: { p: [-0.1, -0.075, 0.195], f: [-0.95, 0.3, 0.05], n: [0, -0.1, -1], sw: 0.1, sh: 0.008, g: 'relaxed' },
  thumb: { p: [0.27, 0.2, 0.34], f: [-0.75, 0.1, 0.65], n: [-0.6, 0, -0.75], sw: 0.25, sh: 0, g: 'thumb' },
  wheel: { p: [0.165, -0.03, 0.44], f: [-0.45, 0.62, 0.64], n: [-0.55, -0.35, -0.6], sw: 0.1, sh: 0, g: 'hold' },
  hat: { p: [0.13, 0.5, 0.05], f: [-0.75, 0.35, 0.3], n: [-0.2, -1, 0.1], sw: 0.1, sh: 0.03, g: 'relaxed' },
  float: { p: [0.4, 0.06, 0.12], f: [0.75, 0.25, 0.45], n: [0, -0.9, 0.35], sw: 0.1, sh: 0.02, g: 'open' },
  knee: { p: [0.14, -0.25, 0.32], f: [-0.12, -0.35, 0.93], n: [0, -1, -0.2], sw: 0.2, sh: 0, g: 'relaxed' },
  mug: { p: [0.2, 0.0, 0.3], f: [-0.45, 0.12, 0.88], n: [-0.9, 0, 0.35], sw: 0.12, sh: 0, g: [0.95, 1.0, 1.05, 1.1, 0.7, 0] },
  sip: { p: [0.07, 0.24, 0.27], f: [-0.6, 0.35, 0.55], n: [-0.7, 0.3, -0.6], sw: 0.35, sh: 0.012, g: [0.95, 1.0, 1.05, 1.1, 0.7, 0] },
  carry: { p: [0.17, -0.02, 0.33], f: [-0.05, 0.3, 0.95], n: [-1, 0.05, 0], sw: 0.25, sh: 0, g: 'hold' },
  carryHi: { p: [0.16, 0.14, 0.33], f: [-0.05, 0.5, 0.85], n: [-1, 0.05, 0], sw: 0.25, sh: 0.01, g: 'hold' },
  push: { p: [0.17, 0.16, 0.4], f: [0.02, 0.95, 0.35], n: [0, -0.2, 1], sw: 0.15, sh: 0.02, g: 'open' },
  back: { p: [0.34, -0.05, -0.12], f: [0.3, -0.7, -0.4], n: [-0.4, 0, -0.9], sw: 0, sh: 0.02, g: 'wide' },
  salute: { p: [0.2, 0.44, 0.17], f: [-0.72, 0.62, -0.1], n: [-0.3, -0.5, 0.75], sw: 0.05, sh: 0.012, g: [0, 0, 0, 0, 0.3, 0] },
  mouth: { p: [0.05, 0.28, 0.28], f: [-0.6, 0.72, -0.05], n: [-0.1, 0, -1], sw: 0.2, sh: 0.015, g: [0.25, 0.25, 0.3, 0.35, 0.2, 0.1] },
  run: { p: [0.23, -0.06, 0.16], f: [-0.1, 0.35, 0.9], n: [-0.95, 0, 0.05], sw: 0.15, sh: 0.01, g: 'fist' },
  reach: { p: [0.2, 0.1, 0.46], f: [0.02, 0.1, 1], n: [-0.1, 0.95, 0.2], sw: 0.1, sh: 0.015, g: 'open' },
  low: { p: [0.2, -0.2, 0.3], f: [0, -0.35, 0.94], n: [-0.3, 0.9, 0.3], sw: 0.1, sh: 0, g: 'open' },
};
// body attitudes
export const B = {
  up: { hip: [0, -0.012, 0], hipR: [0, 0, 0], sp: [0.01, 0, 0], ch: [-0.02, 0, 0], nk: [0, 0, 0] },
  lean: { sp: [0.08, 0, 0], ch: [0.05, 0, 0], nk: [-0.05, 0, 0] }, back: { hip: [0, -0.012, -0.02], sp: [-0.06, 0, 0], ch: [-0.06, 0, 0], nk: [0.04, 0, 0] },
  weightL: { hip: [0.035, -0.02, 0], hipR: [0, 0.05, 0.05], sp: [0.01, 0, -0.05], ch: [-0.02, 0, -0.02], nk: [0, 0, 0.02] }, weightR: { hip: [-0.035, -0.02, 0], hipR: [0, -0.05, -0.05], sp: [0.01, 0, 0.05], ch: [-0.02, 0, 0.02], nk: [0, 0, -0.02] },
  sad: { hip: [0, -0.02, 0], sp: [0.08, 0, 0], ch: [0.12, 0, 0], nk: [0.14, 0, 0.03] }, proud: { hip: [0, -0.005, 0.015], sp: [-0.03, 0, 0], ch: [-0.12, 0, 0], nk: [-0.02, 0, 0] },
  ready: { hip: [0, -0.1, -0.02], hipR: [0.1, 0, 0], sp: [0.08, 0, 0], ch: [0.05, 0, 0], nk: [-0.12, 0, 0] }, crouch: { hip: [0, -0.3, -0.05], hipR: [0.32, 0, 0], sp: [0.2, 0, 0], ch: [0.08, 0, 0], nk: [-0.42, 0, 0] }, kneel: { hip: [0, -0.47, -0.05], hipR: [0.12, 0, 0], sp: [0.08, 0, 0], ch: [0.04, 0, 0], nk: [-0.1, 0, 0], fL: { p: [0.12, 0, 0.26], yaw: 0.1, pitch: 0 }, fR: { p: [0.1, 0.05, -0.34], yaw: 0.05, pitch: 1.25 } },
  laugh: { hip: [0, -0.02, 0], sp: [-0.06, 0, 0], ch: [-0.14, 0, 0], nk: [-0.2, 0, 0] },
};
const arms = (l, r) => ({ L: typeof l === 'string' ? A[l] : l, R: typeof r === 'string' ? A[r] : r }), one = (s, a, rest) => (s === 'L' ? arms(a, rest) : arms(rest, a));
// ---- what faces and hands do for each way of speaking
const FACES = { n: ['neutral', 'happy', 'smirk'], x: ['excited', 'grin', 'happy'], s: ['surprised', 'annoyed', 'excited'], q: ['worried', 'innocent', 'warm'], v: ['annoyed', 'neutral', 'annoyed'], w: ['worried', 'surprised', 'worried'], g: ['warm', 'neutral', 'warm'], l: ['grin', 'happy', 'grin'], u: ['worried', 'worried', 'neutral'], h: ['worried', 'innocent', 'neutral'], m: ['sly', 'smirk', 'annoyed'], r: ['annoyed', 'surprised', 'annoyed'], b: ['annoyed', 'worried', 'annoyed'] };
// people do not all smile the same way: these replace the faces above
const FACEOF = {
  leon: { n: ['neutral', 'annoyed', 'neutral'], v: ['annoyed', 'annoyed', 'neutral'], g: ['neutral', 'warm', 'neutral'], s: ['annoyed', 'surprised'], x: ['happy', 'surprised'] },
  flare: { n: ['neutral', 'smirk', 'annoyed'], x: ['grin', 'excited'], q: ['worried', 'neutral'] },
  eric: { n: ['happy', 'innocent', 'happy'], v: ['neutral', 'worried'] }, aaron: { n: ['neutral', 'happy', 'innocent'], v: ['neutral', 'annoyed', 'warm'] },
  juniper: { n: ['neutral', 'annoyed', 'happy'] }, kid: { n: ['happy'], q: ['worried', 'innocent'] },
};
const AFTER = { leon: { v: 'annoyed', n: 'neutral', g: 'neutral' }, flare: { n: 'neutral' }, aaron: { n: 'happy' }, eric: { n: 'happy' } };
const GEST = {
  aaron: { n: ['open1', 'open2', 'point1', 'shrug', 'chest', 'count'], x: ['openHi2', 'pump', 'open2', 'up2'], s: ['pointFar', 'fist1', 'sweep', 'pointFar'], q: ['chest', 'neck', 'low1', 'open1'], v: ['fist1', 'open1', 'point1', 'chest'] },
  flare: { n: ['shrug1', 'cross', 'open1', 'think'], x: ['pump', 'open2'], s: ['pointFar', 'fist2', 'openHi2'], q: ['neck', 'low1', 'cross'], v: ['cross', 'open1', 'shrug1'], h: ['cross', 'think'] },
  eric: { n: ['open2', 'chest', 'count', 'clasp'], x: ['up2', 'fist2', 'openHi2', 'pump'], q: ['clasp', 'chest', 'low1'], w: ['openHi2', 'mouth', 'fist2'], h: ['clasp', 'mouth'], s: ['stop2', 'openHi2', 'up2'] },
  leon: { n: ['behind', 'open1', 'count', 'cross'], g: ['open1', 'chest', 'behind', 'low1'], s: ['stop1', 'sweep', 'pointFar'], v: ['cross', 'open1', 'count'] },
  greg: { n: ['still', 'still', 'count', 'clasp', 'still'] },
  juniper: { n: ['open1', 'hip2', 'point1', 'shrug', 'count'], s: ['pointFar', 'fist1', 'openHi2'], w: ['openHi2', 'reach1', 'chest'], v: ['point1', 'hip2'], g: ['open1', 'chest', 'low1'] },
  santa: { l: ['belly', 'open2', 'openHi2', 'belly'], g: ['open1', 'chest', 'low1', 'clasp'], u: ['reach1', 'open1', 'chest'] },
  bleak: { m: ['curl', 'open1', 'curl', 'chest'], r: ['fist1', 'openHi2', 'pointFar'] },
  kid: { q: ['clasp', 'low1', 'clasp'], x: ['up2', 'openHi2', 'pump'] },
};
export const eyeH = (sc) => (DIM.hipY + DIM.spineY + DIM.chestY + DIM.neckY + DIM.headY) * sc;

export class Actor extends Hero {
  constructor(id, cfg, mkBody, mkHead) { super(id, cfg, mkBody, mkHead); this.rest = ['down', 'down']; this.R = rng((this.seed ?? 1) * 991); this.gi = 0; this.H = eyeH(this.sc); this.hideList = []; }
  // put into a film scene
  join(film) { this.film = film; this.P = packActor(this.root); film.scene.add(this.root, this.P.holder); return this; }
  take(t0, at = [0, 0, 0, 0]) { super.take(t0, at); this.moves = this.active0 = []; const k = this.takes[this.takes.length - 1]; k.moves = this.moves; k.vary = this.vary = []; this.at = { x: at[0], y: at[1], z: at[2], yaw: at[3] ?? 0 }; this.stance = [...this.keys[0].v]; return this; }
  // ---- where the body is
  // a jump to a new place always happens in the gap between two pictures (the stage works out where): time stands still around it
  wt(t) { if (this.warp) for (const w of this.warp) if (t >= w[0] && t < w[1]) return w[2]; return t; }
  placeAt(t) { t = this.wt(t); let p = this.placeAt0(t); if (this.flyF) p = this.flyF(t, p) ?? p; if (this.airs) for (const s of this.airs) if (t >= s.t0 && t < s.t1) return s.pos(t, p) ?? p; return p; }
  // between two times the body follows its own path: pos(t, p) -> [x, y, z, yaw], rot(t) -> [pitch, roll]
  air(t0, t1, pos, rot) { (this.airs ??= []).push({ t0, t1, pos, rot }); this.tumble ??= (x) => this.tumbleAt(x); return this; }
  // fn(t, [x, y, z, yaw]) may move the body anywhere: flying, falling, being thrown
  fly(fn) { this.flyF = fn; return this; }
  // the whole body turned around its middle: held lean (pitch forward, roll sideways) and full flips
  tilt(t, pitch, roll = 0, f = 2) { (this.tl ??= []).push({ t, pitch, roll, f }); this.tl.sort((a, b) => a.t - b.t); this.tumble ??= (x) => this.tumbleAt(x); return this; }
  flip(t, dur, n = 1, o = {}) { (this.fl ??= []).push({ t, dur, n, ax: o.ax ?? 'x' }); this.tumble ??= (x) => this.tumbleAt(x); return this; }
  tumbleAt(t) { let a = 0, b = 0, p0 = 0, r0 = 0; if (this.airs) for (const s of this.airs) if (s.rot && t >= s.t0 && t < s.t1) return s.rot(t); for (const k of this.tl ?? []) { if (t <= k.t) break; const s = spring(t - k.t, k.f, 0.8); a += (k.pitch - p0) * s; b += (k.roll - r0) * s; p0 = k.pitch; r0 = k.roll; } for (const k of this.fl ?? []) { const x = clamp((t - k.t) / k.dur); if (x > 0 && x < 1) { const e = x * x * (3 - 2 * x) * 0.6 + x * 0.4, v = Math.PI * 2 * k.n * e; if (k.ax === 'x') a += v; else b += v; } } return a || b ? [a, b] : null; }
  // a point that moves along with him: x to his left, y up, z in front (metres)
  spot(x, y, z) { return (t) => { const p = this.placeAt(t); return V3(p[0] + x * C(p[3]) + z * S(p[3]), p[1] + y, p[2] + z * C(p[3]) - x * S(p[3])); }; }
  placeAt0(t) {
    let i0 = 0; const pl = this.places; for (let i = pl.length - 1; i > 0; i--) if (t > pl[i].t + 6) { i0 = i; break; } const p = [...pl[i0].p]; for (let i = i0 + 1; i < pl.length; i++) { const k = pl[i]; if (t <= k.t) break; const s = k.hard ? 1 : spring(t - k.t, k.f, k.z); for (let c = 0; c < 4; c++) p[c] += (k.p[c] - pl[i - 1].p[c]) * s; }
    for (const m of this.moves ?? []) { if (t <= m.t0) break; if (t < (m.cut ?? m.t1)) { const q = m.body(t); return [q.x, q.y, q.z, q.yaw]; } } return p;
  }
  headAt(t, dy = 0) { t = this.wt(t); const p = this.placeAt(t), h = this.hipDrop(t), v = V3(p[0] + h[0], p[1] + this.H + h[1] + dy, p[2] + h[2]), tb = this.tumble?.(t); if (tb) { const c = V3(p[0], p[1] + 0.95 * this.sc, p[2]), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tb[0], p[3], tb[1], 'YXZ')).multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), -p[3])); v.sub(c).applyQuaternion(q).add(c); } return v; }
  hipDrop(t) { t = this.wt(t); let k = this.keys[0]; for (const q of this.keys) { if (q.t > t) break; k = q; } const p = this.placeAt(t), x = k.v[K.hx] * this.sc, z = (k.v[K.hz] + S(k.v[K.srx] + k.v[K.crx] + k.v[K.hrx]) * 0.4) * this.sc; return [x * C(p[3]) + z * S(p[3]), k.v[K.hy] * this.sc, z * C(p[3]) - x * S(p[3])]; }
  // out of the picture between two times
  gone(a, b) { (this.offs ??= []).push([a, b]); this.hid = (t) => this.offs.some(([x, y]) => t >= x - 1e-6 && t < y); return this; }
  // a walk that is still going on at time t ends there and then
  stopAt(t) { for (const m of this.moves ?? []) if (m.t0 < t && (m.cut ?? m.t1) > t + 1e-3) { m.cut = t; const i = this.places.indexOf(m.end); if (i >= 0) this.places.splice(i, 1); if (this.steps) this.steps = this.steps.filter((q) => q.m !== m || q.t <= t); return m; } return null; }
  // jump straight to a place (at a cut)
  // stops walking and stays right there
  halt(t) { const m = this.stopAt(t); if (m) { const q = m.body(t); this.at = { x: q.x, y: q.y, z: q.z, yaw: q.yaw }; this.places.push({ t: t - 1e-4, p: [q.x, q.y, q.z, q.yaw], f: 1, z: 1, hard: true }); } return this; }
  put(t, x, z, yaw = this.at.yaw, y = 0) { this.stopAt(t); if (t > -4) (this.jumps ??= []).push(t); this.places.push({ t, p: [x, y, z, yaw], f: 1, z: 1, hard: true }); this.at = { x, y, z, yaw }; return this; }
  // a clean start at a cut: new spot, standing normally, nothing left over from before
  place(t, x, z, yaw = 0, y = 0, o = {}) { for (const s of this.airs ?? []) if (s.t0 < t && s.t1 > t) s.t1 = t; this.put(t, x, z, yaw, y); const r = this.rest; this.pose(t, { ...B.up, ...(o.body ? (typeof o.body === 'string' ? B[o.body] : o.body) : {}), ...arms(o.L ?? r[0], o.R ?? r[1]), fL: { p: [0.1, 0, 0.03], yaw: 0.12, pitch: 0 }, fR: { p: [0.1, 0, -0.03], yaw: 0.12, pitch: 0 }, ...(o.pose ?? {}) }, { f: 30, z: 1 }); if (o.face) this.face(t, o.face, 30); this.busyL = this.busyR = 0; return this; }
  // walk or run; returns the arrival time. to: [x, z, yaw]; o: { via, run, speed, t1, y }
  go(t0, to, o = {}) {
    { const m = this.stopAt(t0); if (m) { const q = m.body(t0); this.at = { x: q.x, y: q.y, z: q.z, yaw: q.yaw }; this.places.push({ t: t0 - 1e-4, p: [q.x, q.y, q.z, q.yaw], f: 1, z: 1, hard: true }); } }
    const a = { ...this.at }, sc = this.sc, y1 = o.y ?? a.y, pts = [V3(a.x, a.y, a.z), ...(o.via ?? []).map((q) => V3(q[0], q[2] ?? lerp(a.y, y1, 0.5), q[1])), V3(to[0], y1, to[1])], S0 = pts[0].distanceTo(pts[pts.length - 1]), cu = S0 > 0.02 || pts.length > 2 ? new THREE.CatmullRomCurve3(pts, false, 'centripetal') : null, len = cu ? cu.getLength() : 0, run = !!o.run, back = !!o.back, yaw1 = to[2] ?? (cu && len > 0.3 ? (() => { const q = cu.getTangentAt(1); return Math.atan2(q.x, q.z) + (back ? P : 0); })() : a.yaw);
    const v = (o.speed ?? (run ? 3.3 : 1.25)) * Math.pow(sc / 0.86, 0.6), sl = (o.step ?? (run ? 0.82 : 0.5)) * sc / 0.86, dy = Math.abs(angle(yaw1 - a.yaw)), n = Math.max(2, Math.round(len / sl), Math.min(4, Math.ceil(dy / 0.9))), T = o.t1 ? o.t1 - t0 : Math.max(len / v + (run ? 0.22 : 0.32), n * (run ? 0.2 : 0.27)), ta = Math.min(0.32, T * 0.3), td = Math.min(run ? 0.3 : 0.42, T * 0.38), vm = 1 / (T - ta / 2 - td / 2);
    const prog = (t) => { const x = clamp(t - t0, 0, T); return clamp(x < ta ? 0.5 * vm * x * x / ta : x < T - td ? vm * (x - ta / 2) : 1 - 0.5 * vm * (T - x) * (T - x) / td); }, d = len / n, long = len > 0.55;
    const pos = (k) => (cu ? cu.getPointAt(clamp(k)) : V3(a.x, a.y, a.z)), head = (k) => { if (!long) return a.yaw + angle(yaw1 - a.yaw) * smoothstep(0, 1, k); const q = cu.getTangentAt(clamp(k, 0.001, 0.999)), h = Math.atan2(q.x, q.z) + (back ? P : 0), s = k * len, w0 = smoothstep(0, Math.min(0.7, len * 0.35), s), w1 = smoothstep(len - Math.min(0.75, len * 0.4), len, s); let y = a.yaw + angle(h - a.yaw) * w0; return y + angle(yaw1 - y) * w1; };
    const v0 = this.keys[this.keys.length - 1].v, foot = (F, x, z, y, yaw) => { const s = F === 'L' ? 1 : -1, lx = s * v0[K['F' + F + 'x']] * sc, lz = v0[K['F' + F + 'z']] * sc; return { x: x + lx * C(yaw) + lz * S(yaw), z: z + lz * C(yaw) - lx * S(yaw), y, yaw: yaw + s * v0[K['F' + F + 'yaw']] }; };
    const side0 = angle(yaw1 - a.yaw) < 0 || (long && angle(head(0.3) - a.yaw) < 0) ? 1 : 0, plants = { L: [], R: [] }, end = { L: foot('L', to[0], to[1], y1, yaw1), R: foot('R', to[0], to[1], y1, yaw1) }, last = { L: foot('L', a.x, a.z, a.y, a.yaw), R: foot('R', a.x, a.z, a.y, a.yaw) }, g0 = run ? -0.28 : 0.04, g1 = run ? 0.98 : 0.94;
    for (let i = 0; i < n; i++) { const F = (side0 + i) % 2 ? 'R' : 'L', s = F === 'L' ? 1 : -1; let to_; if (i >= n - 2) to_ = end[F]; else { const k = Math.min(1, (i + (run ? 1.32 : 1.5)) / n), q = pos(k), y = head(k), w = (run ? 0.055 : 0.075) * sc; to_ = { x: q.x + s * w * C(y), z: q.z - s * w * S(y), y: q.y, yaw: y + s * 0.1 }; } plants[F].push({ a: i + g0, b: i + g1, from: last[F], to: to_ }); last[F] = to_; }
    const m = { t0, t1: t0 + T, n, len, run, prog, body: (t) => { const k = prog(t), q = pos(k); q.yaw = head(k); return q; }, foot: (F, u) => { const l = plants[F]; let cur = l.length ? l[0].from : last[F], sw = null; for (const q of l) { if (u >= q.b) cur = q.to; else if (u > q.a) { sw = q; break; } else { cur = q.from; break; } } if (!sw) return { ...cur, lift: 0, pitch: 0 }; const k = clamp((u - Math.max(sw.a, 0)) / (sw.b - Math.max(sw.a, 0))), e = smoothstep(0.02, 0.98, k), dst = Math.hypot(sw.to.x - sw.from.x, sw.to.z - sw.from.z), h = (run ? 0.17 : 0.035 + 0.06 * clamp(dst / 0.6)) * sc / 0.86; return { x: mix(sw.from.x, sw.to.x, e), z: mix(sw.from.z, sw.to.z, e), y: mix(sw.from.y, sw.to.y, e), yaw: sw.from.yaw + angle(sw.to.yaw - sw.from.yaw) * e, lift: h * Math.pow(S(P * Math.pow(k, 0.85)), 1.2), pitch: (run ? 0.9 : 0.55) * bump(k, -0.1, 0.62, 0.32) * clamp(dst / 0.35) - (run ? 0.15 : 0.28) * bump(k, 0.6, 1.04, 0.2) * clamp(dst / 0.35) }; } };
    this.moves.push(m); this.places.push(m.end = { t: m.t1 - 1e-4, p: [to[0], y1, to[1], yaw1], f: 1, z: 1, hard: true }); this.at = { x: to[0], y: y1, z: to[1], yaw: yaw1 }; this.layers.push((t, v, K_, h) => { if (t > t0 && t < (m.cut ?? m.t1 + 0.4)) h.gait(t, v, m); });
    if (this.steps) for (let i = 0; i < n; i++) { let lo = t0, hi = m.t1; for (let q = 0; q < 18; q++) { const c = (lo + hi) / 2; if (prog(c) * n < i + g1) lo = c; else hi = c; } this.steps.push({ t: hi, run, who: this.id, m }); }
    return m.t1;
  }
  gait(t, v, m) {
    const sc = this.sc, inn = t < m.t1, u = m.prog(Math.min(t, m.t1)) * m.n; if (inn) { const b = m.body(t), cy = C(b.yaw), sy = S(b.yaw); for (const F of ['L', 'R']) { const s = F === 'L' ? 1 : -1, f = m.foot(F, u), dx = (f.x - b.x) / sc, dz = (f.z - b.z) / sc; v[K['F' + F + 'x']] = s * (dx * cy - dz * sy); v[K['F' + F + 'z']] = dx * sy + dz * cy; v[K['F' + F + 'yaw']] = s * angle(f.yaw - b.yaw); v[K['F' + F + 'pitch']] = f.pitch; v[K['F' + F + 'y']] = (f.y - b.y + f.lift) / sc + Math.max(0, f.pitch) * 0.1; } }
    const sp = clamp((m.prog(t + 0.04) - m.prog(t - 0.04)) / 0.08 * (m.t1 - m.t0) / 1.05), w = sp * clamp(m.len / 0.7) * (inn ? 1 : 0), ph = u * P, run = m.run, acc = (m.prog(t + 0.12) + m.prog(t - 0.12) - 2 * m.prog(t)) / 0.0144 * m.len;
    const sg = (Math.floor(u + 1e-6) + (m.n ? 0 : 0)) % 2 ? -1 : 1; v[K.hy] += w * (run ? -0.075 + 0.05 * Math.abs(S(ph + 0.9)) : -0.042 + 0.024 * Math.abs(S(ph))); v[K.hz] += w * (run ? 0.03 : 0.012); v[K.hx] += w * 0.02 * S(ph + P / 2) * (run ? 0.5 : 1); v[K.hry] += w * (run ? 0.16 : 0.11) * C(ph); v[K.hrz] += w * 0.035 * S(ph + P / 2); v[K.cry] -= w * (run ? 0.26 : 0.16) * C(ph); v[K.srx] += w * (run ? 0.16 : 0.03) + clamp(acc * 0.012, -0.1, 0.12); v[K.nrx] -= w * (run ? 0.12 : 0.02); v[K.crx] += 0.02 * w * S(2 * ph);
    const free = this.busy ?? 0; for (const F of ['L', 'R']) { const s = F === 'L' ? 1 : -1, sw = -s * C(ph), k = w * (1 - (this['busy' + F] ?? free)); if (run) { const T = A.run, set = (n, a, b) => { v[K[F + n]] = mix(v[K[F + n]], a + b, k); }; set('px', T.p[0], -0.05 * Math.max(0, sw)); set('py', T.p[1], 0.12 * Math.max(0, sw) - 0.1 * Math.max(0, -sw)); set('pz', T.p[2], 0.2 * sw); set('fx', T.f[0], 0); set('fy', T.f[1], 0.45 * sw); set('fz', T.f[2], 0); set('nx', T.n[0], 0); set('ny', 0, 0); set('nz', T.n[2], 0); for (let i = 0; i < 4; i++) set('g' + i, 1.05, 0); } else { const hang = clamp((-0.02 - v[K[F + 'py']]) / 0.2); v[K[F + 'pz']] += k * 0.17 * sw * hang; v[K[F + 'py']] += k * (0.05 * Math.max(0, sw) + 0.012) * hang; v[K[F + 'px']] -= k * 0.035 * Math.max(0, sw) * hang; v[K[F + 'fz']] += k * 0.35 * Math.max(0, sw) * hang; } }
  }
  face_(t, yaw) { return Math.abs(angle(yaw - this.at.yaw)) > 0.12 ? this.go(t, [this.at.x, this.at.z, yaw]) : t; }
  // turn towards a point
  turn(t, x, z) { return this.face_(t, Math.atan2(x - this.at.x, z - this.at.z)); }
  // body key frames made from the libraries above
  p(t, a, o = {}) { return this.pose(t, a, o); }
  arms(t, l, r, o = {}) { return this.pose(t, { ...arms(l ?? this.rest[0], r ?? this.rest[1]), ...(o.body ? (typeof o.body === 'string' ? B[o.body] : o.body) : {}) }, o); }
  body(t, b, o = {}) { return this.pose(t, typeof b === 'string' ? B[b] : b, o); }
  relax(t, l = 'down', r = 'down', o = {}) { this.rest = [l, r]; return this.arms(t, l, r, { f: 1.6, z: 0.8, ...o }); }
  // sit down on something h metres high that is right behind the feet
  sit(t, h = 0.5, o = {}) { const y = h / this.sc + 0.1 - DIM.hipY, z = -(o.back ?? 0.4); this.seat = [0, y, z]; if (o.now) this.pose(t, { hip: [0, y, z], hipR: [o.lean ?? -0.08, 0, 0], sp: [0.05, 0, 0], ch: [0.02, 0, 0], ...arms(o.L ?? 'knee', o.R ?? 'knee'), fL: { p: [0.12, 0, 0.05] }, fR: { p: [0.12, 0, 0.02] } }, { f: 30 }); else this.pose(t, { sp: [0.35, 0, 0], ch: [0.12, 0, 0], hipR: [0.3, 0, 0], nk: [-0.3, 0, 0], ...arms({ ...A.low, p: [0.2, -0.12, 0.3] }, { ...A.low, p: [0.2, -0.12, 0.3] }) }, { f: 2 }).pose(t + 0.16, { hip: [0, y, z] }, { f: 1.35, z: 0.85 }).pose(t + 0.75, { hipR: [-0.08, 0, 0], sp: [0.05, 0, 0], ch: [0.02, 0, 0], nk: [0, 0, 0], ...arms(o.L ?? 'knee', o.R ?? 'knee') }, { f: 1.7 }); this.rest = [o.L ?? 'knee', o.R ?? 'knee']; return this; }
  rise(t) { this.pose(t, { sp: [0.38, 0, 0], ch: [0.12, 0, 0], hipR: [0.35, 0, 0], nk: [-0.3, 0, 0], ...arms({ ...A.low, p: [0.2, -0.16, 0.34] }, { ...A.low, p: [0.2, -0.16, 0.34] }) }, { f: 2.1 }).pose(t + 0.3, { ...B.up }, { f: 1.4, z: 0.8 }).pose(t + 0.6, arms('down', 'down'), { f: 1.6 }); this.rest = ['down', 'down']; this.seat = null; return this; }
  nod(t, n = 1, a = 0.14) { this.layers.push((x, v) => { const q = x - t; if (q > 0 && q < n * 0.42 + 0.2) v[K.nrx] += a * S(q / 0.42 * 2 * P) * bump(q, -0.05, n * 0.42, 0.1); }); return this; }
  shake(t, n = 2, a = 0.2) { this.layers.push((x, v) => { const q = x - t; if (q > 0 && q < n * 0.36 + 0.2) v[K.nry] += a * S(q / 0.36 * 2 * P) * bump(q, -0.05, n * 0.36, 0.1); }); return this; }
  shiver(t0, t1, a = 1) { this.layers.push((t, v) => { const e = bump(t, t0, t1, 0.3) * a; if (e <= 0) return; const n = S(t * 74) * e, m = S(t * 61 + 1) * e; v[K.crz] += 0.012 * n; v[K.nrz] += 0.012 * m; v[K.Lpx] += 0.004 * n; v[K.Rpx] -= 0.004 * n; v[K.hx] += 0.003 * m; }); return this; }
  laugh(t0, t1, a = 1) { this.layers.push((t, v) => { const e = bump(t, t0, t1, 0.18) * a; if (e <= 0) return; const q = S(t * 27); v[K.crx] += 0.035 * e * q - 0.05 * e; v[K.nrx] += 0.03 * e * q - 0.1 * e; v[K.Lsh] += 0.012 * e * (0.5 + 0.5 * q); v[K.Rsh] += 0.012 * e * (0.5 + 0.5 * q); v[K.hy] -= 0.006 * e * (0.5 + 0.5 * q); }); return this; }
  waving(t0, t1, a = 'R', sp = 12) { this.arms(t0 - 0.25, a === 'L' ? 'wave' : null, a === 'R' ? 'wave' : null, { f: 2.4 }); this.layers.push((t, v) => { const e = bump(t, t0, t1, 0.2); if (e > 0) { v[K[a + 'px']] += e * 0.045 * S(t * sp + this.seed); v[K[a + 'fx']] += e * 0.36 * S(t * sp + this.seed - 0.7); } }); this.arms(t1, null, null, { f: 1.7 }); return this; }
  shake_(t0, dur, a = 1) { this.layers.push((t, v) => { const x = t - t0; if (x > 0 && x < dur) { const e = Math.exp(-x * 5) * a; v[K.hx] += 0.02 * e * S(x * 60); v[K.crz] += 0.05 * e * S(x * 47); v[K.nrz] += 0.06 * e * S(x * 53 + 1); } }); return this; }
  // ---- gestures: a quick wind-up, the stroke right on the word, then a relaxed hold
  gest(name, t, dur = 1.2, o = {}) {
    const R = this.R, sd = o.side ?? (this.hand ?? (R() < 0.55 ? 'R' : 'L')), r = this.rest, rr = sd === 'L' ? r[1] : r[0], F = o.f ?? 2.5, W = (a, b = {}) => { const wind = (q) => ({ ...q, p: [q.p[0] * 0.92, q.p[1] - 0.05, q.p[2] - 0.05] }); return [a, b, wind]; };
    const j = (q, k = 1) => { const a = typeof q === 'string' ? A[q] : q; return { ...a, p: [a.p[0] + (R() - 0.5) * 0.035 * k, a.p[1] + (R() - 0.5) * 0.05 * k, a.p[2] + (R() - 0.5) * 0.035 * k] }; }, tilt = (R() - 0.5) * 0.09, tw = (sd === 'L' ? 1 : -1) * 0.07, bd = (b) => ({ sp: [0.03, 0, 0], ch: [0.0, tw, 0], nk: [0, 0, tilt], ...b });
    const go = (a, b = {}, f = F) => { this.pose(t - 0.17, { ...one2(sd, a, rr, 0.55), ...bd(b) }, { f: f * 0.8 }).pose(t - 0.03, { ...one(sd, a, rr), ...bd(b) }, { f, z: 0.6 }); }, two = (a, b = {}, f = F, c = a) => { this.pose(t - 0.16, { L: half(j(a), 0.55, r[0]), R: half(j(c), 0.55, r[1]), ...bd(b) }, { f: f * 0.8 }).pose(t - 0.02, { L: j(a), R: j(c), ...bd(b) }, { f, z: 0.6 }); };
    const half = (a, k, rest) => { const q = A[rest] ?? A.down; return { ...a, p: a.p.map((v, i) => lerp(q.p[i], v, k)) }; }, one2 = (s, a, rest, k) => one(s, half(a, k, s === 'L' ? r[0] : r[1]), rest);
    switch (name) {
      case 'open1': go(j('open')); break; case 'open2': two('open', { sp: [0.04, 0, 0] }); break; case 'openHi2': two('openHi', { ch: [-0.05, 0, 0] }, 2.9); break; case 'point1': go(j(A.pointUp, 0.6)); break; case 'pointFar': go(j(A.point, 0.6), { sp: [0.08, tw * 1.5, 0], ch: [0.02, tw * 1.5, 0] }, 3.2); break; case 'count': go(j(A.pointUp, 0.5), { nk: [0.02, 0, tilt] }); break;
      case 'shrug': two('shrug', { ch: [-0.03, 0, 0], nk: [0.03, 0, tilt > 0 ? 0.13 : -0.13] }, 2.5); break; case 'shrug1': go(j('shrug'), { nk: [0.02, 0, sd === 'L' ? 0.1 : -0.1] }); break; case 'chest': go(A.chest, { ch: [0.03, tw, 0] }, 2.2); break; case 'fist1': go(j('fist'), { sp: [0.06, 0, 0] }, 3); break; case 'fist2': two('fist', { sp: [0.05, 0, 0] }, 3); break; case 'pump': go(j('pump'), { ch: [-0.08, tw, 0] }, 3.2); break; case 'up2': two('up', { ch: [-0.13, 0, 0], nk: [-0.05, 0, tilt] }, 2.9); break;
      case 'stop1': go(j('stop', 0.5), { ch: [-0.03, tw, 0] }, 3); break; case 'stop2': two('stop', { ch: [-0.05, 0, 0] }, 3); break; case 'sweep': this.pose(t - 0.2, { ...one(sd, { ...A.stop, p: [-0.05, 0.12, 0.32] }, rr), ...bd({}) }, { f: 2.8 }).pose(t, { ...one(sd, { ...A.openHi, p: [0.46, 0.14, 0.2] }, rr), ...bd({ ch: [0, tw * 3, 0] }) }, { f: 2.6 }); break;
      case 'think': go(A.think, { nk: [0.05, 0, 0.08] }, 2); break; case 'neck': go(A.neck, { nk: [0.12, 0, sd === 'L' ? -0.1 : 0.1], ch: [0.05, 0, 0] }, 1.9); break; case 'low1': go(j('low'), {}, 2); break; case 'reach1': go(j('reach'), { sp: [0.12, 0, 0] }, 2.6); break; case 'mouth': go(A.mouth, { nk: [0.04, 0, 0] }, 2.6); break;
      case 'cross': this.pose(t - 0.1, { ...arms('crossL', 'crossR'), ...bd({ ch: [-0.03, 0, 0] }) }, { f: 1.8, z: 0.8 }); break; case 'clasp': this.pose(t - 0.1, { ...arms('clasp', 'clasp2'), ...bd({}) }, { f: 1.9, z: 0.8 }); break; case 'behind': this.pose(t - 0.1, { ...arms('behind', 'behind'), ...bd({ ch: [-0.05, 0, 0] }) }, { f: 1.7, z: 0.85 }); break; case 'hip2': this.pose(t - 0.1, { ...arms('hip', 'hip'), ...bd({ ch: [-0.04, 0, 0] }) }, { f: 2, z: 0.75 }); break;
      case 'belly': this.pose(t - 0.1, { ...arms({ ...A.clasp, p: [0.14, -0.13, 0.36], f: [-0.8, 0.0, 0.2] }, { ...A.clasp, p: [0.14, -0.1, 0.36], f: [-0.8, 0.05, 0.2] }), ...bd({ ch: [-0.08, 0, 0], sp: [-0.04, 0, 0] }) }, { f: 2, z: 0.75 }); break;
      case 'curl': go({ ...A.openHi, p: [0.3, 0.12, 0.33], f: [0.1, 0.65, 0.7], n: [-0.3, 0.85, 0.3], g: [0.2, 0.45, 0.7, 0.9, 0.1, 0.4] }, { nk: [0, 0, tilt * 1.6], ch: [-0.04, tw, 0] }, 1.7); break;
      default: this.pose(t - 0.1, { nk: [0.02, 0, tilt * 1.3], ch: [0, tw * 0.6, 0] }, { f: 1.6 });
    }
    this.gEnd = t + dur; return this;
  }
  // say one recorded line. words: [[word, start, end]...] measured from the recording, loud: loudness 24 times a second
  speak(l, o = {}) {
    const { t0, t1, text, mood } = l, words = l.words?.length ? l.words : null, vis = []; if (words) { for (const [w, a, b] of words) vis.push(...visemes(w, t0 + a, t0 + Math.max(b, a + 0.09)).map((q) => ({ ...q, t: q.t }))); } else vis.push(...visemes(text, t0, t1)); if (l.loud) for (const q of vis) q.amp *= clamp(0.62 + 0.62 * (l.loud[Math.round((q.t - t0) * 24)] ?? 0.6), 0.45, 1.3);
    this.lines.push({ t0, t1, text, vis, mood }); this.vis.push(...vis); if (o.still) return this;
    const fs = o.face ? [].concat(o.face) : FACEOF[this.id]?.[mood] ?? FACES[mood] ?? FACES.n, G = (GEST[this.id] ?? GEST.aaron), gs = o.g ? [].concat(o.g) : G[mood] ?? G.n ?? G.x ?? Object.values(G)[0], R = this.R, dur = t1 - t0;
    // sentences and strong words are where hands move
    const beats = []; if (words) { let start = true; words.forEach(([w, a, b], i) => { const strong = /[A-Z]{2,}/.test(w) || /[!?]$/.test(w) || b - a > 0.36 || start && b - a > 0.12; if (strong) beats.push([t0 + a + 0.05, /[.!?]["']?$/.test(words[i - 1]?.[0] ?? '.')]); start = /[.!?,]$/.test(w); }); } else for (let t = t0 + 0.2; t < t1; t += 1.4) beats.push([t, t < t0 + 0.3]);
    this.face(t0 - 0.12, fs[0]); let fi = 1, lt = -9, gi = (this.gi += 1), used = 0; for (const [t, first] of beats) { if (t - lt < (first ? 0.9 : 1.25) || t > t1 - 0.15) continue; lt = t; if (o.g === null || o.quiet) continue; if (used === 0 || first || R() < 0.42) { this.gest(gs[(gi + used) % gs.length], t, 1.2, { side: o.side }); used++; if (used > 1) this.face(t - 0.08, fs[fi++ % fs.length]); } else this.beat(t, 0.8 + 0.5 * R()); }
    if (this.id === 'santa' && mood === 'l' || /ha ha|ho ho/i.test(text)) { const h = words?.filter(([w]) => /^(ho|ha)\b/i.test(w)); if (h?.length) this.laugh(t0 + h[0][1], t0 + h[h.length - 1][2] + 0.25); }
    if (!o.hold && dur > 0.5) this.pose(t1 + (o.settle ?? 0.35), { ...arms(...this.rest), sp: this.seat ? [0.05, 0, 0] : [0.01, 0, 0], ch: [0, 0, 0], nk: [0, 0, (R() - 0.5) * 0.06] }, { f: 1.35, z: 0.85 }); this.face(t1 + 0.25, o.after ?? AFTER[this.id]?.[mood] ?? { x: 'happy', l: 'happy', s: 'neutral', q: 'worried', w: 'worried', v: 'neutral', m: 'smirk', r: 'annoyed', g: 'warm', u: 'worried', b: 'neutral' }[mood] ?? 'neutral', 3); return this;
  }
  // small downbeat of whatever the hands are already doing
  beat(t, a = 1) { this.layers.push((x, v) => { const q = x - t + 0.12; if (q < 0 || q > 0.75) return; const e = S(clamp(q / 0.2) * P / 2) * Math.exp(-Math.max(0, q - 0.12) * 6) * a; for (const F of ['L', 'R']) if (v[K[F + 'py']] > -0.12) { v[K[F + 'py']] -= 0.05 * e; v[K[F + 'pz']] += 0.025 * e; } v[K.nrx] += 0.03 * e; }); return this; }
  // look at another actor's face (or a point, or 'cam')
  eye(t, who, w = 1, o = {}) { return this.look(t, who?.headAt ? (x) => who.headAt(x) : who, w, o); }
  lookYaw(t) { t = this.wt(t); let y = 0, prev = 0, i0 = 0; const p = this.placeAt(t), lk = this.looks; for (let i = lk.length - 1; i > 0; i--) if (t > lk[i].t + 3) { i0 = i; break; } for (let i = i0; i < lk.length; i++) { const k = lk[i]; if (t <= k.t && i > i0) break; const q = k.fn(t), a = front(angle(Math.atan2(q.x - p[0], q.z - p[2]) - p[3])) * k.w, s = i === i0 ? 1 : spring(t - k.t - 0.16, 1.1, 0.95); y += (a - prev) * s; prev = a; } return y; }
  chan(t) { const v = super.chan(t); if (this.belly) for (const a of ['L', 'R']) { const x = v[K[a + 'px']], y = v[K[a + 'py']] + 0.17, k = 1 - (x / 0.36) ** 2 - (y / 0.38) ** 2; if (k > 0) { const z = this.belly * Math.sqrt(k) + 0.045; if (v[K[a + 'pz']] < z && v[K[a + 'pz']] > -0.03) v[K[a + 'pz']] = z; } v[K[a + 'px']] += 0.05 * clamp((-0.05 - v[K[a + 'py']]) / 0.15) * (x > 0.2 ? 1 : 0); } if (!this.stiff) { const y = clamp(this.lookYaw(t), -1.3, 1.3); v[K.sry] += 0.13 * y; v[K.cry] += 0.2 * y; v[K.hry] += this.seat ? 0 : 0.05 * y; } return v; }
  // pick the detail level from how many pixels one millimetre covers
  detail(S_, W = 2560, max = 0) { const d = Math.max(0.2, S_.pos.distanceTo(this._c ??= V3()) - 0.25), px = 1440 / (2 * Math.tan(S_.fov * P / 360) * d), e = 0.95 / px; let k = ERR.length - 1; while (k > max && ERR[k] > e * 1.15) k--; this.P.setLod(k); return k; }
}
