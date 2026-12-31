// HD acting. Everything is a pure function of time: poses are blended with springs (so moves overshoot and settle),
// hands and feet are placed with inverse kinematics, eyes lead the head, and lips follow the words being said.
import * as THREE from 'three';
import { rng, clamp, lerp, smoothstep, noise1, hash } from '../util.js';
import { V3 } from './geo.js';
import { buildBody, DIM, GRIPS } from './body.js';
import { buildHead } from './head.js';
import { HDCAST } from './cast.js';

const P = Math.PI, Q = () => new THREE.Quaternion(), S = Math.sin, C = Math.cos;
export const spring = (x, f = 2.2, z = 0.62) => { // 0 -> 1 with overshoot
  if (x <= 0) return 0; const w = 2 * P * f; if (z >= 0.999) return 1 - Math.exp(-w * x) * (1 + w * x);
  const d = w * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w * x) * (C(d * x) + (z * w / d) * S(d * x));
};
// how far a head turns towards something at angle a: nobody can look straight behind
export const front = (a) => { const b = Math.abs(a); return Math.sign(a) * Math.min(b, 1.6) * (1 - smoothstep(2.35, 3.05, b)); };
export const bump = (x, a, b, f = 0.12) => smoothstep(a, a + f, x) * (1 - smoothstep(b - f, b, x));

// ------------------------------------------------------------ channels
const NAMES = ['hx', 'hy', 'hz', 'hrx', 'hry', 'hrz', 'srx', 'sry', 'srz', 'crx', 'cry', 'crz', 'nrx', 'nry', 'nrz'];
const ARM = ['px', 'py', 'pz', 'fx', 'fy', 'fz', 'nx', 'ny', 'nz', 'sw', 'sh', 'g0', 'g1', 'g2', 'g3', 'g4', 'g5'], LEG = ['x', 'y', 'z', 'yaw', 'pitch'];
for (const s of ['L', 'R']) { for (const a of ARM) NAMES.push(s + a); for (const l of LEG) NAMES.push('F' + s + l); }
export const K = Object.fromEntries(NAMES.map((n, i) => [n, i]));
const LAG = NAMES.map((n) => /^h[xyz]|^hr|^F/.test(n) ? 0 : /^sr/.test(n) ? 0.02 : /^cr/.test(n) ? 0.045 : /^nr/.test(n) ? 0.07 : /^[LR](p|s)/.test(n) ? 0.05 : /^[LR][fn]/.test(n) ? 0.085 : 0.1);
const FREQ = NAMES.map((n) => /^h[xyz]|^hr/.test(n) ? 0.85 : /^F/.test(n) ? 1.5 : /^nr/.test(n) ? 1.05 : /^[LR]g/.test(n) ? 1.5 : 1);
const DAMP = NAMES.map((n) => /^F/.test(n) ? 1.5 : /^[LR]g/.test(n) ? 1.25 : 1);

const G3 = (o, k, a) => { if (a) for (let i = 0; i < 3; i++) o[K[k[i]]] = a[i]; };
function writePose(v, p) {
  G3(v, ['hx', 'hy', 'hz'], p.hip); G3(v, ['hrx', 'hry', 'hrz'], p.hipR); G3(v, ['srx', 'sry', 'srz'], p.sp); G3(v, ['crx', 'cry', 'crz'], p.ch); G3(v, ['nrx', 'nry', 'nrz'], p.nk);
  for (const s of ['L', 'R']) {
    const a = p[s]; if (a) { G3(v, [s + 'px', s + 'py', s + 'pz'], a.p); G3(v, [s + 'fx', s + 'fy', s + 'fz'], a.f); G3(v, [s + 'nx', s + 'ny', s + 'nz'], a.n); if (a.sw != null) v[K[s + 'sw']] = a.sw; if (a.sh != null) v[K[s + 'sh']] = a.sh; if (a.g) { const g = typeof a.g === 'string' ? GRIPS[a.g] : a.g; for (let i = 0; i < 6; i++) v[K[s + 'g' + i]] = g[i]; } }
    const f = p['f' + s]; if (f) { G3(v, ['F' + s + 'x', 'F' + s + 'y', 'F' + s + 'z'], f.p); if (f.yaw != null) v[K['F' + s + 'yaw']] = f.yaw; if (f.pitch != null) v[K['F' + s + 'pitch']] = f.pitch; }
  }
  return v;
}
export const POSE = {
  idle: { hip: [0, -0.012, 0], hipR: [0, 0, 0], sp: [0.01, 0, 0], ch: [-0.02, 0, 0], nk: [0, 0, 0], L: { p: [0.285, -0.275, 0.07], f: [0.02, -1, 0.18], n: [-1, 0, -0.1], sw: 0.1, sh: 0, g: 'relaxed' }, R: { p: [0.285, -0.275, 0.07], f: [0.02, -1, 0.18], n: [-1, 0, -0.1], sw: 0.1, sh: 0, g: 'relaxed' }, fL: { p: [0.115, 0, 0.03], yaw: 0.22, pitch: 0 }, fR: { p: [0.115, 0, -0.02], yaw: 0.26, pitch: 0 } },
};

// ------------------------------------------------------------ faces
//            up   lo   browL browR tiltL tiltR cheek smile width skew open lidTilt
const FACE = {
  neutral:   [33, -21, 0, 0, 0, 0, 0.15, 0.05, 0.235, 0, 0, 0],
  happy:     [35, -18, 0.035, 0.035, -0.04, -0.04, 0.8, 0.105, 0.285, 0, 0, 0],
  grin:      [36, -18, 0.045, 0.045, -0.04, -0.04, 0.95, 0.115, 0.3, 0, 0.055, 0],
  excited:   [41, -23, 0.085, 0.085, -0.05, -0.05, 0.85, 0.11, 0.295, 0, 0.09, 0],
  smirk:     [28, -18, 0.07, -0.015, 0.0, 0.1, 0.5, 0.07, 0.25, 0.055, 0, 0],
  sly:       [26, -17, 0.02, 0.02, 0.14, 0.14, 0.55, 0.085, 0.265, 0.03, 0, 3],
  surprised: [44, -30, 0.11, 0.11, -0.08, -0.08, 0, -0.01, 0.16, 0, 0.1, 0],
  annoyed:   [23, -20, -0.045, -0.045, 0.3, 0.3, 0.1, -0.06, 0.215, 0, 0, 4],
  worried:   [38, -24, 0.055, 0.055, -0.34, -0.34, 0.05, -0.05, 0.22, 0, 0.012, -4],
  cold:      [27, -15, 0.01, 0.01, -0.2, -0.2, 0.55, -0.02, 0.26, 0, 0.045, -2],
  innocent:  [38, -24, 0.095, 0.095, -0.16, -0.16, 0.15, 0.035, 0.15, 0, 0, 0],
  crazy:     [45, -9, 0.075, -0.03, 0.36, 0.42, 0.95, 0.2, 0.36, 0.02, 0.12, 7],
  mad:       [31, -13, -0.05, -0.05, 0.46, 0.46, 1.0, 0.22, 0.37, 0, 0.15, 9],
  angry:     [27, -23, -0.06, -0.06, 0.44, 0.44, 0.05, -0.105, 0.262, 0, 0.05, 5],
  furious:   [36, -20, -0.05, -0.05, 0.5, 0.5, 0.1, -0.1, 0.33, 0, 0.16, 7],
  sad:       [27, -20, 0.05, 0.05, -0.36, -0.36, 0.0, -0.085, 0.205, 0, 0, -4],
  asleep:    [-15, -21, -0.01, -0.01, -0.06, -0.06, 0.1, 0.02, 0.19, 0, 0.012, 0],
  sleepy:    [9, -19, 0.02, -0.02, 0.05, 0.05, 0.1, -0.03, 0.21, 0.01, 0, 3],
  warm:      [31, -17, 0.03, 0.03, -0.1, -0.1, 0.65, 0.095, 0.27, 0, 0, 0],
  bliss:     [-15, -21, 0.03, 0.03, -0.12, -0.12, 0.85, 0.105, 0.275, 0, 0, 0],
};
const VIS = { // width, up, low, pucker, tongue
  a: [0.25, 0.042, 0.165, 0, 0], e: [0.275, 0.04, 0.1, 0, 0.1], i: [0.29, 0.036, 0.07, 0, 0.2], o: [0.165, 0.055, 0.135, 0.6, 0], u: [0.12, 0.03, 0.055, 1, 0], m: [0.235, 0, 0, 0, 0], f: [0.24, 0.032, 0.006, 0, 0], l: [0.245, 0.034, 0.075, 0, 1], t: [0.25, 0.032, 0.042, 0, 0.5], s: [0.262, 0.034, 0.03, 0, 0], h: [0.18, 0.045, 0.045, 0.5, 0], k: [0.24, 0.032, 0.07, 0, 0], _: [0.24, 0, 0, 0, 0],
};
const PH = [[/^(oo|ou|ew|ue)/, 'u', 1.5], [/^(igh|eye|i(?=[a-z]e\b))/, 'ai', 2], [/^(ee|ea|ie|ey|y\b|i(?=ng))/, 'i', 1.5], [/^(ow|oa|aw|au|o)/, 'o', 1.5], [/^(ay|ai)/, 'ei', 1.8], [/^(th)/, 'l', 0.8], [/^(sh|ch|j|zh)/, 'h', 0.9], [/^(wh|w|qu)/, 'u', 0.7], [/^(ph|f|v)/, 'f', 0.9], [/^[mbp]/, 'm', 0.9], [/^[ln]/, 'l', 0.7], [/^[td]/, 't', 0.6], [/^[szcx]/, 's', 0.8], [/^[kgqrh]/, 'k', 0.6], [/^e\b/, null, 0], [/^e/, 'e', 1.2], [/^a/, 'a', 1.6], [/^i/, 'i', 1.2], [/^u/, 'a', 1.2], [/^y/, 'i', 0.6]];
export function visemes(text, t0, t1) {
  const out = [], words = text.split(/\s+/); let T = 0; const push = (v, w, amp, st) => { out.push({ v, a: T, w, amp, st }); T += w; };
  for (const raw of words) {
    const caps = /[A-Z]{2,}/.test(raw), end = /\.\.\.$/.test(raw) ? 3.2 : /[!?.]$/.test(raw) ? 2 : /[,]$/.test(raw) ? 1.6 : 0.35; let w = raw.toLowerCase().replace(/[^a-z]/g, ''), first = true; const amp = caps ? 1.28 : 0.92;
    if (/^\.\.\./.test(raw)) push('_', 1.6, 0, 0);
    let guard = 0; while (w && guard++ < 40) { let hit = false; for (const [re, v, wt] of PH) { const m = w.match(re); if (m) { const st = first && 'aeiou'.includes((v ?? '_')[0]); if (v === 'ai') { push('a', 0.9, amp, st); push('i', 0.8, amp, 0); } else if (v === 'ei') { push('e', 0.9, amp, st); push('i', 0.7, amp, 0); } else if (v) push(v, wt * (caps ? 1.25 : 1), amp, st ? (caps ? 1.6 : 0.8) : 0); if (st) first = false; w = w.slice(Math.max(1, m[0].length)); hit = true; break; } } if (!hit) w = w.slice(1); }
    push('_', end, 0, 0);
  }
  const k = (t1 - t0 - 0.12) / T; return out.map((o) => ({ v: VIS[o.v], t: t0 + (o.a + o.w / 2) * k, d: o.w * k, amp: o.amp, st: o.st, rest: o.v === '_' }));
}

const tmp = { a: V3(), b: V3(), c: V3(), d: V3(), e: V3(), m: new THREE.Matrix4(), q: Q(), q2: Q() };
const basis = (X, Y, Z, q) => q.setFromRotationMatrix(tmp.m.makeBasis(X, Y, Z));

export class Hero {
  constructor(id, cfg = HDCAST[id], mkBody = buildBody, mkHead = buildHead) { this.eyeWide = cfg.eyeWide;
    this.id = id; this.cfg = { ...cfg }; this.b = mkBody(this.cfg); this.h = mkHead(this.b.J.headC, this.cfg); this.root = this.b.root; this.root.name = id; this.sc = this.cfg.scale;
    this.blinks = []; this.takes = []; this.take(-99); this.vol = new Float64Array(NAMES.length); this.cam = V3(0, 1.5, 3); this.seed = this.cfg.seed; this.out = {};
    const R = rng(this.seed * 3); for (let t = 0.7 + R() * 2; t < 280; t += 1.7 + R() * 2.6) { this.blinks.push(t); if (R() < 0.16) this.blinks.push(t + 0.26); }
  }
  // ---- authoring
  // a take is one continuous performance; every camera cut can start a fresh one
  take(t0, at = [0, 0, 0, 0]) { const k = { t0, keys: [{ t: -99, v: writePose(new Float64Array(NAMES.length), POSE.idle), f: 2, z: 0.6 }], faces: [{ t: -99, v: FACE.neutral, f: 4 }], looks: [{ t: -99, fn: () => this.cam, w: 1 }], places: [{ t: -99, p: at, f: 1.5, z: 1 }], layers: [], lines: [], vis: [], hops: [] }; this.takes.push(k); Object.assign(this, k); return this; }
  pose(t, p, o = {}) { const last = this.keys[this.keys.length - 1]; this.keys.push({ t, v: writePose(Float64Array.from(last.v), typeof p === 'string' ? POSE[p] : p), f: o.f ?? 2.1, z: o.z ?? 0.62 }); return this; }
  face(t, name, f = 5) { this.faces.push({ t, v: FACE[name], f }); return this; }
  look(t, target, w = 1, o = {}) { if (target == null) { w = 0; target = this.looks[this.looks.length - 1]?.fn ?? V3(0, 1.4, 60); o = { noBlink: true, ...o }; } const fn = target === 'cam' ? () => this.cam : typeof target === 'function' ? target : () => target; this.looks.push({ t, fn, w, f: o.f ?? 1.9 }); if (!o.noBlink) { const q = Math.sin(this.seed * 12.9 + t * 78.2) * 43758.5, b = t - 0.02 + 0.13 * (q - Math.floor(q)); this.blinks.push(b); (this.lookBlink ??= new Map()).set(b, t); } return this; }
  place(t, x, y, z, yaw = 0, o = {}) { this.places.push({ t, p: [x, y, z, yaw], f: o.f ?? 1.5, z: o.z ?? 1 }); return this; }
  hop(t, h, dur, tuck = 0.5) { this.hops.push({ t, h, dur, tuck }); return this; }
  layer(fn) { this.layers.push(fn); return this; }
  say(t0, t1, text) { const vis = visemes(text, t0, t1); this.lines.push({ t0, t1, text, vis }); this.vis.push(...vis); return this; }
  // the mouth shapes of the line being said around now
  near(t) { if (this.vis.length < 60) return this.vis; const o = []; for (const l of this.lines) if (t > l.t0 - 0.6 && t < l.t1 + 1.1) o.push(...l.vis); return o; }
  noBlink(a, b) { this.blinks = this.blinks.filter((t) => t < a || t > b); return this; }
  // ---- evaluation
  chan(t) {
    const v = this.vol; let i0 = 0; for (let i = this.keys.length - 1; i > 0; i--) if (t > this.keys[i].t + 5) { i0 = i; break; } v.set(this.keys[i0].v);
    for (let i = i0 + 1; i < this.keys.length; i++) { const k = this.keys[i]; if (t <= k.t) break; const p = this.keys[i - 1].v; for (let c = 0; c < v.length; c++) { const d = k.v[c] - p[c]; if (d) v[c] += d * spring(t - k.t - LAG[c], k.f * FREQ[c], Math.min(1, k.z * DAMP[c])); } }
    // life: breathing, slow weight shifts, small hand drift
    const s = this.seed, br = S(t * 1.9 + s); v[K.crx] += -0.012 * br; v[K.srx] += 0.006 * br; v[K.Lsh] += 0.004 * br; v[K.Rsh] += 0.004 * br;
    const sh = noise1(t * 0.35 + s * 7.3); v[K.hx] += 0.012 * sh; v[K.hrz] += 0.018 * sh; v[K.srz] -= 0.02 * sh; v[K.hry] += 0.03 * noise1(t * 0.3 + s); v[K.nrz] += 0.03 * noise1(t * 0.42 + s * 2.1); v[K.nrx] += 0.02 * noise1(t * 0.6 + s * 3.7); v[K.nry] += 0.03 * noise1(t * 0.5 + s * 1.7);
    for (const a of ['L', 'R']) { v[K[a + 'py']] += 0.006 * noise1(t * 0.8 + s + (a === 'L' ? 9 : 0)); v[K[a + 'pz']] += 0.006 * noise1(t * 0.7 + s * 2 + (a === 'L' ? 5 : 0)); for (let i = 0; i < 4; i++) v[K[a + 'g' + i]] += 0.05 * noise1(t * 0.9 + s + i * 1.3 + (a === 'L' ? 40 : 0)); }
    // speech rhythm in the head and chest
    for (const l of this.lines) if (t > l.t0 - 0.1 && t < l.t1 + 0.6) { const e = bump(t, l.t0, l.t1 + 0.1, 0.2); v[K.nry] += e * 0.06 * noise1(t * 1.6 + s * 5); v[K.nrz] += e * 0.045 * noise1(t * 1.3 + s * 4); v[K.nrx] += e * 0.02 * noise1(t * 1.9 + s * 6); }
    for (const q of this.near(t)) if (q.st) { const x = t - q.t + 0.05; if (x > -0.02 && x < 0.8) { const k = q.st * Math.exp(-x * 7.5) * S(Math.max(0, x) * 13); v[K.nrx] += 0.075 * k * (this.cfg.greg ? 1.4 : 1); v[K.crx] += 0.014 * k; v[K.hy] -= 0.004 * k; } }
    for (const f of this.layers) f(t, v, K, this);
    return v;
  }
  placeAt(t) { const p = [...this.places[0].p]; for (let i = 1; i < this.places.length; i++) { const k = this.places[i]; if (t <= k.t) break; const s = spring(t - k.t, k.f, k.z); for (let c = 0; c < 4; c++) p[c] += (k.p[c] - this.places[i - 1].p[c]) * s; } return p; }
  solve(t) {
    const J = this.b.J, v = this.chan(t), pl = this.placeAt(t); let hop = 0, tuck = 0; for (const h of this.hops) { const x = (t - h.t) / h.dur; if (x > 0 && x < 1) { hop += h.h * 4 * x * (1 - x); tuck = Math.max(tuck, h.tuck * S(x * P)); } }
    this.root.position.set(pl[0], pl[1] + hop, pl[2]); const tb = this.tumble?.(t); if (tb) { const c = V3(0, (tb[2] ?? DIM.hipY) * (this.cfg.scale ?? 0.86), 0), q = this.root.quaternion.setFromEuler(new THREE.Euler(tb[0], pl[3], tb[1], 'YXZ')); this.root.position.add(c).sub(c.clone().applyQuaternion(q)); } else this.root.rotation.set(0, pl[3], 0);
    J.hips.position.set(v[K.hx], DIM.hipY + v[K.hy], v[K.hz]); J.hips.rotation.set(v[K.hrx], v[K.hry], v[K.hrz], 'YXZ'); J.spine.rotation.set(v[K.srx], v[K.sry], v[K.srz], 'YXZ'); J.chest.rotation.set(v[K.crx], v[K.cry], v[K.crz], 'YXZ');
    // legs that cannot reach the ground pull the hips down, so nobody hovers
    if (this.reach && !this.seat && !tuck && (!tb || Math.abs(tb[0]) + Math.abs(tb[1]) < 0.05)) { let dn = 0; const M = (DIM.T1 + DIM.T2 - 0.004) ** 2; for (const [a, s] of [['L', 1], ['R', -1]]) { const fy = v[K['F' + a + 'y']], x = s * v[K['F' + a + 'x']] - s * DIM.hip[0] - v[K.hx], z = v[K['F' + a + 'z']] - v[K.hz], h = x * x + z * z; if (fy < 0.03 && h < M) dn = Math.max(dn, J.hips.position.y + DIM.hip[1] - DIM.foot - fy - Math.sqrt(M - h)); } J.hips.position.y -= Math.min(dn, 0.16); }
    const br = S(t * 1.9 + this.seed); J.chest.scale.set(1 + 0.006 * br, 1, 1 + 0.012 * br);
    const Qh = Q().copy(J.hips.quaternion), Qc = Q().copy(Qh).multiply(J.spine.quaternion).multiply(J.chest.quaternion);
    for (const [a, s] of [['L', 1], ['R', -1]]) {
      // arms
      const Sx = s * DIM.sh[0], raise = clamp((v[K[a + 'py']] - 0.15) * 0.14, 0, 0.055) + v[K[a + 'sh']]; J.sh[a].position.set(Sx - s * raise * 0.25, DIM.sh[1] + raise, DIM.sh[2]);
      const So = tmp.a.copy(J.sh[a].position), T = V3(s * v[K[a + 'px']], v[K[a + 'py']], v[K[a + 'pz']]), d = V3().subVectors(T, So); let D = d.length(); d.multiplyScalar(1 / D); D = clamp(D, 0.1, DIM.L1 + DIM.L2 - 0.003);
      const pole = V3(s * 0.5, -0.75, -0.45); pole.addScaledVector(d, -pole.dot(d)).normalize().applyAxisAngle(d, s * v[K[a + 'sw']]);
      const ca = clamp((DIM.L1 ** 2 + D * D - DIM.L2 ** 2) / (2 * DIM.L1 * D), -1, 1), sa = Math.sqrt(1 - ca * ca), E = V3().addScaledVector(d, ca * DIM.L1).addScaledVector(pole, sa * DIM.L1), F = V3().copy(d).multiplyScalar(D).sub(E).normalize();
      const Y = E.clone().multiplyScalar(-1).normalize(), Z = F.clone().addScaledVector(Y, -F.dot(Y)); if (Z.lengthSq() < 1e-5) Z.copy(pole).multiplyScalar(-1); Z.normalize(); const X = V3().crossVectors(Y, Z); basis(X, Y, Z, J.sh[a].quaternion);
      const bend = Math.acos(clamp(-F.dot(Y), -1, 1)), qe = Q().setFromAxisAngle(V3(1, 0, 0), -bend), Qf = Q().copy(J.sh[a].quaternion).multiply(qe);
      const Hy = V3(-s * v[K[a + 'fx']], -v[K[a + 'fy']], -v[K[a + 'fz']]).normalize(), Hx = V3(-v[K[a + 'nx']], -s * v[K[a + 'ny']], -s * v[K[a + 'nz']]); Hx.addScaledVector(Hy, -Hx.dot(Hy)).normalize(); const Hz = V3().crossVectors(Hx, Hy); const Qn = basis(Hx, Hy, Hz, Q()), rel = Qf.clone().invert().multiply(Qn);
      let tw = 2 * Math.atan2(rel.y, rel.w); if (tw > P) tw -= 2 * P; if (tw < -P) tw += 2 * P; const tq = Q().setFromAxisAngle(V3(0, 1, 0), clamp(tw * 0.55, -1.1, 1.1));
      J.el[a].quaternion.copy(qe).multiply(tq); J.hand[a].quaternion.copy(tq.clone().invert().multiply(rel)); this.b.hands[a].set([0, 1, 2, 3, 4, 5].map((i) => v[K[a + 'g' + i]]));
      if (J['pad' + a]) { J['pad' + a].position.copy(J.sh[a].position); const up = V3(0, 1, 0), mid = Y.clone().lerp(up, 0.62).normalize(); J['pad' + a].quaternion.setFromUnitVectors(up, mid); }
      // legs
      const H = V3(s * DIM.hip[0], DIM.hip[1], 0).applyQuaternion(Qh).add(J.hips.position), yaw = s * v[K['F' + a + 'yaw']], A = V3(s * v[K['F' + a + 'x']], DIM.foot + v[K['F' + a + 'y']] + tuck * 0.2, v[K['F' + a + 'z']] - tuck * 0.12), g = V3().subVectors(A, H); let L = g.length(); g.multiplyScalar(1 / L); L = Math.min(L, DIM.T1 + DIM.T2 - 0.002);
      const po = V3(S(yaw) + s * 0.1, 0, C(yaw)); po.addScaledVector(g, -po.dot(g)).normalize(); const cl = clamp((DIM.T1 ** 2 + L * L - DIM.T2 ** 2) / (2 * DIM.T1 * L), -1, 1), sl = Math.sqrt(1 - cl * cl), Kn = V3().addScaledVector(g, cl * DIM.T1).addScaledVector(po, sl * DIM.T1), sd = V3().copy(g).multiplyScalar(L).sub(Kn).normalize(), ly = Kn.clone().multiplyScalar(-1).normalize(), lz = po.clone().addScaledVector(ly, -po.dot(ly)).normalize(), lx = V3().crossVectors(ly, lz), Ql = basis(lx, ly, lz, Q());
      J.hip[a].quaternion.copy(Qh).invert().multiply(Ql); const kb = Math.acos(clamp(-sd.dot(ly), -1, 1)); J.kn[a].quaternion.setFromAxisAngle(V3(1, 0, 0), kb);
      J.an[a].quaternion.copy(Ql.clone().multiply(J.kn[a].quaternion).invert()).multiply(Q().setFromEuler(new THREE.Euler(v[K['F' + a + 'pitch']] + tuck * 0.9, yaw, 0, 'YXZ')));
    }
    // head and eyes: eyes arrive first, the head follows
    this.root.updateMatrixWorld(true); const hp = J.headC.getWorldPosition(V3()), inv = this.root.quaternion.clone().invert(), dir = (fn) => { const q = fn(t); return V3(q.x, q.y, q.z).sub(hp).applyQuaternion(inv); };
    let yaw = 0, pit = 0, wt = 0, ey = 0, ep = 0, prev = null, dist = 3, l0 = 0; for (let i = this.looks.length - 1; i > 0; i--) if (t > this.looks[i].t + 2.5) { l0 = i; break; }
    for (let li = l0; li < this.looks.length; li++) { const k = this.looks[li]; if (t <= k.t && prev) break; const q = dir(k.fn), a = { y: front(Math.atan2(q.x, q.z)), p: -Math.atan2(q.y, Math.hypot(q.x, q.z)), w: k.w }; const sh = prev ? spring(t - k.t - 0.07, k.f, 0.82) : 1, se = prev ? spring(t - k.t, 7, 0.95) : 1, o = prev ?? { y: 0, p: 0, w: 0 }; yaw += (a.y * a.w - o.y * o.w) * sh; pit += (a.p * a.w - o.p * o.w) * sh; ey += (a.y - (prev ? o.y : 0)) * se; ep += (a.p - (prev ? o.p : 0)) * se; dist = q.length(); prev = a; }
    const e = new THREE.Euler(pit * 0.9 + v[K.nrx], clamp(yaw * 0.9, -1.25, 1.25) + v[K.nry], v[K.nrz], 'YXZ'), Hq = Q().setFromEuler(e), rel = Qc.clone().invert().multiply(Hq); J.neck.quaternion.identity().slerp(rel, 0.4); J.head.quaternion.copy(J.neck.quaternion).invert().multiply(rel);
    const gz = V3(S(ey) * C(ep), -S(ep), C(ey) * C(ep)).applyQuaternion(Hq.clone().invert()); this.gaze = { y: clamp(Math.atan2(gz.x, gz.z), -0.55, 0.55), p: clamp(-Math.asin(clamp(gz.y, -1, 1)), -0.38, 0.38), verge: Math.atan((this.h.F?.EX ?? 0.3) * this.h.R0 * this.sc / Math.max(0.3, dist)) };
    this.v = v; return this;
  }
  faceAt(t) {
    let i0 = 0; for (let i = this.faces.length - 1; i > 0; i--) if (t > this.faces[i].t + 3) { i0 = i; break; } const f = [...this.faces[i0].v]; for (let i = i0 + 1; i < this.faces.length; i++) { const k = this.faces[i]; if (t <= k.t) break; const s = spring(t - k.t, k.f, 0.8); for (let c = 0; c < f.length; c++) f[c] += (k.v[c] - this.faces[i - 1].v[c]) * s; }
    let bl = 0; for (const b of this.blinks) { const x = t - b; if (x > 0 && x < 0.24) bl = Math.max(bl, x < 0.07 ? smoothstep(0, 0.07, x) : 1 - smoothstep(0.1, 0.24, x)); }
    // mouth shapes
    let w = 0, u = 0, l = 0, pk = 0, tg = 0, sum = 0, stress = 0; for (const q of this.near(t)) { const x = (t + 0.03 - q.t) / Math.max(0.045, q.d * 0.78); if (Math.abs(x) < 1.6) { const g = Math.exp(-x * x * 2.2); sum += g; w += g * q.v[0]; u += g * q.v[1] * q.amp; l += g * q.v[2] * q.amp; pk += g * q.v[3]; tg += g * q.v[4]; } if (q.st) { const y = t - q.t; if (y > -0.1 && y < 0.5) stress = Math.max(stress, q.st * smoothstep(-0.1, 0, y) * (1 - smoothstep(0.05, 0.5, y))); } }
    const talk = clamp(sum * 1.4), on = Math.max(0, ...this.lines.map((q) => bump(t, q.t0 - 0.05, q.t1 + 0.12, 0.12))), k = talk * on; if (sum > 1e-4) { w /= sum; u /= sum; l /= sum; pk /= sum; tg /= sum; }
    const smile = f[7], op = f[10] * (1 - k), by = 0.035 * stress * on; const sacY = 0.018 * (hash(Math.floor(t * 1.4 + this.seed)) - 0.5) , sacP = 0.014 * (hash(Math.floor(t * 1.4 + this.seed) + 50) - 0.5), G = this.gaze ?? { y: 0, p: 0, verge: 0 };
    const up = f[0] + 2.5 * stress * on - clamp(G.p, -0.3, 0.38) * 26, lo = f[1] - clamp(G.p, 0, 0.35) * 14;
    const wd = this.eyeWide ?? 1; return { up: [0, 1].map(() => lerp(up > 0 ? up * wd : up, f[1] * 0.72, bl)), lo: [0, 1].map(() => lerp(up > 0 ? lo * (0.4 + 0.6 * wd) : lo, f[1] * 0.72 - 0.5, bl)), gy: G.y + sacY, gp: G.p + sacP, verge: G.verge, browY: [f[2] + by - bl * 0.02, f[3] + by - bl * 0.02], browT: [f[4], f[5]], cheek: f[6] * (1 - 0.25 * k), lidTilt: f[11],
      mouth: { w: lerp(f[8], w + (f[8] - 0.24) * 0.75, k), up: u * k + op * 0.55, lo: l * k + op, sm: smile * (1 - 0.35 * k * clamp(l * 6)), sk: f[9], pk: pk * k, tg: tg * k, press: 0 } };
  }
  // hair, scarf and hat trail behind the body: a damped spring driven by the last 0.8 s of motion
  sim(t) {
    const J = this.b.J, dt = 1 / 30, n = 24, run = (w, z, src) => { const x = V3(), v = V3(); for (let i = 2; i < src.length; i++) { const acc = src[i].clone().add(src[i - 2]).addScaledVector(src[i - 1], -2).multiplyScalar(1 / (dt * dt)); for (let q = 0; q < 3; q++) { const h = dt / 3; v.addScaledVector(x, -w * w * h).addScaledVector(v, -2 * z * w * h).addScaledVector(acc, -h); x.addScaledVector(v, h); } } return x; };
    const hs = [], cs = [], tip = V3(); for (let i = n; i >= 0; i--) { this.solve(t - i * dt); hs.push(J.headC.localToWorld(tip.set(0, 0.25, 0)).clone()); cs.push(J.chest.localToWorld(tip.set(0.08, 0.05, 0.13)).clone()); }
    // a change of place at a cut is not a movement: take it out, or coats and scarves would swing after every cut
    for (const p of [hs, cs]) for (let i = 1; i <= n; i++) { const d = p[i].clone().sub(p[i - 1]), r = i > 1 ? p[i - 1].clone().sub(p[i - 2]) : p[2].clone().sub(p[1]); if (i === 1 && d.length() < r.length()) continue; if (d.distanceTo(r) > 0.3) { d.sub(r); for (let j = 0; j < i; j++) p[j].add(d); } }
    const lim = (v, m) => { const l = v.length(); return l > m ? v.multiplyScalar(m * (1 + Math.log(l / m) * 0.3) / l) : v; };
    const flat = (v) => { v.y *= v.y < 0 ? 0.22 : 0.6; return v; }, h = lim(flat(run(15, 0.32, hs)), 0.05), hat = lim(run(9, 0.22, hs), 0.09), s = lim(run(8, 0.24, cs), 0.1); this.solve(t); const iq = J.headC.getWorldQuaternion(Q()).invert(), ic = J.chest.getWorldQuaternion(Q()).invert();
    this.sw = { hair: h.applyQuaternion(iq).multiplyScalar(1 / this.h.R0 * 0.75), hat: hat.applyQuaternion(iq).multiplyScalar(8), scarf: s.applyQuaternion(ic) };
  }
  frame(t, fresh = true, cut = t) {
    let k = this.takes[0]; for (const q of this.takes) if (q.t0 <= cut + 1e-6) k = q; if (this.active !== k) { this.active = k; Object.assign(this, k); }
    if (this.quick) { this.solve(t); return this; } if (fresh || !this.sw) this.sim(t); this.solve(t); const f = this.faceAt(t); this.h.set(f); this.f = f;
    let sh = this.cfg.greg ? this.sw.hat : this.sw.hair, sc = this.sw.scarf; const wd = this.wind?.(t); // wind: how far (in metres) loose tips are blown, in world directions
    if (wd && wd.lengthSq() > 1e-8) { const J = this.b.J, l = wd.length(), iq = J.headC.getWorldQuaternion(Q()).invert(), ic = J.chest.getWorldQuaternion(Q()).invert(), fl = (a, b) => 0.72 + 0.2 * Math.sin(t * a + (this.cfg.seed ?? 1)) + 0.14 * Math.sin(t * b + 1.7), h = wd.clone().multiplyScalar(fl(13, 21)); h.y += l * 0.22 * Math.sin(t * 17 + 2); h.applyQuaternion(iq); sh = sh.clone().add(this.cfg.greg ? h.multiplyScalar(5) : h.multiplyScalar(1 / this.h.R0 * 0.75)); const q = wd.clone().multiplyScalar(1.7 * fl(9, 16)).applyQuaternion(ic); q.x += (q.x < 0 ? -1 : 1) * Math.max(0, -q.z) * 0.6 + l * 0.35 * Math.sin(t * 11); q.z = Math.max(q.z, -0.02); sc = sc.clone().add(q); }
    this.h.sway(sh, t); this.b.scarf?.set(sc.x * 1.1, sc.z * 1.1, t); return this;
  }
  handPos(a, off = [0, -0.06, 0]) { return this.b.J.hand[a].localToWorld(V3(...off)); }
  mouthPos() { return this.b.J.headC.localToWorld(V3(0, -0.57 * this.h.R0, 0.97 * this.h.R0)); }
}
