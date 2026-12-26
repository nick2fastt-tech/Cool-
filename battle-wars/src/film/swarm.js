// Crowds of small things that fly, topple, freeze, gather and land: plates, socks, boxes, cans, paper.
import * as THREE from 'three';
import { L } from './engine.js';
import { prop, layer, rbox, ball } from './setb.js';
import { plain, surface } from './mats.js';
import * as Pr from './props.js';
import { rng, clamp, lerp, smoothstep, hash } from '../util.js';
import { merge } from '../hd/geo.js';
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), P = Math.PI, S = Math.sin, C = Math.cos;
const E = new THREE.Euler(), M = new THREE.Matrix4(), SC = V3(), Q0 = new THREE.Quaternion(), DOWN = V3(0, -90, 0);
export class Swarm {
  // parts: [[shape, material], ...], every part is drawn at every place; o: { cols: [...], layer, cast }
  constructor(film, parts, n, o = {}) {
    this.n = n; const R = rng(o.seed ?? 3); this.ims = parts.map(([g, m]) => { const im = new THREE.InstancedMesh(g, m, n); im.frustumCulled = false; layer(im, o.layer ?? L.MID, o.cast ?? true); film.scene.add(im); im.visible = false; return im; }); this.o = { p: V3(), r: [0, 0, 0], q: null, s: 1 };
    if (o.cols) { const c = new THREE.Color(), l = Array.from({ length: n }, () => o.cols[Math.floor(R() * o.cols.length)]); for (const im of this.ims) for (let i = 0; i < n; i++) im.setColorAt(i, c.set(l[i])); }
  }
  // fn(i, t, o) fills in o.p, o.r (angles) or o.q, and o.s; return false to hide that one
  set(t, fn) { const o = this.o; let any = false; for (let i = 0; i < this.n; i++) { o.r[0] = o.r[1] = o.r[2] = 0; o.q = null; o.s = 1; const ok = fn(i, t, o) !== false; if (ok) { any = true; Q0.copy(o.q ?? Q0.setFromEuler(E.set(...o.r))); M.compose(o.p, Q0, SC.setScalar(o.s)); } else M.compose(DOWN, Q0.identity(), SC.setScalar(0)); for (const im of this.ims) im.setMatrixAt(i, M); } for (const im of this.ims) { im.visible = any; im.instanceMatrix.needsUpdate = true; } }
  hide() { for (const im of this.ims) im.visible = false; }
}
export const mats = (fn) => { let r; prop((s) => { r = fn(); s.box(0.001, 0.001, 0.001, plain(0xffffff), [0, 0, 0]); }); return r; };
export const plates = (film, n, o = {}) => new Swarm(film, mats(() => [[Pr.shape.plate(), plain(0xffffff, { rough: 0.18, coat: 1, side: THREE.DoubleSide })]]), n, { cols: [0xffffff, 0xf0f4ff, 0xffe8d0, 0xbcd8ff, 0xffc9c0], ...o });
export const bowls = (film, n, o = {}) => new Swarm(film, mats(() => [[Pr.shape.bowl(), plain(0xffffff, { rough: 0.2, coat: 1, side: THREE.DoubleSide })]]), n, { cols: [0xffffff, 0xffe0b0, 0xbcd8ff, 0xf0a0a0], ...o });
export const mugs = (film, n, o = {}) => new Swarm(film, mats(() => [[Pr.shape.mug(), plain(0xffffff, { rough: 0.22, coat: 1, side: THREE.DoubleSide })]]), n, { cols: [0x2a62d8, 0xe86a2a, 0x2a9a4a, 0x5a3a9a, 0xf0f0f0, 0xd0202c], ...o });
export const SOCKS = [0xd0202c, 0xf4f0e8, 0x2a62d8, 0x3aa050, 0xe8a020, 0x7a3aa8, 0xd0202c, 0xf4f0e8];
export const socks = (film, n, o = {}) => new Swarm(film, mats(() => [[Pr.shape.sock(), surface('weave', { color: 0xffffff, size: 0.18, s: 8 })]]), n, { cols: SOCKS, ...o });
export const cans = (film, n, o = {}) => new Swarm(film, mats(() => [[Pr.shape.can(), plain(0xffffff, { rough: 0.25, metal: 0.55, coat: 0.6 })]]), n, { cols: [0xe02030, 0x3a72e8, 0x3aaa5a, 0xf8b030], ...o });
export const wads = (film, n, o = {}) => new Swarm(film, mats(() => [[Pr.shape.wad(), plain(0xf4f0e4, { rough: 0.95 })]]), n, { cast: false, ...o });
// lumps of space slime: a ball in the air and a splat where it lands
export const GOO = [0x8aff2a, 0xb45aff, 0xff5ac0, 0x3af0c0];
export const goos = (film, n, o = {}) => new Swarm(film, mats(() => [[ball(0.085, 20, 14), plain(0xffffff, { rough: 0.08, coat: 1, glow: 0.35, glowC: 0x60ff40 })]]), n, { cols: GOO, seed: 5, ...o });
export const splats = (film, n, o = {}) => new Swarm(film, mats(() => { const l = [], R = rng(9), add = (x, y, r, z = 0.35) => { const g = new THREE.SphereGeometry(r, 18, 12); g.scale(1, 1, z); g.translate(x, y, 0); l.push(g); }; add(0, 0, 0.13, 0.32); for (let i = 0; i < 9; i++) { const a = i * 0.7 + R() * 0.4, d = 0.11 + R() * 0.07; add(C(a) * d, S(a) * d, 0.022 + R() * 0.035, 0.5); } for (const [x, h] of [[-0.05, 0.12], [0.04, 0.17], [0.09, 0.09]]) { const g = new THREE.SphereGeometry(0.024, 14, 10); g.scale(1, h / 0.03, 0.8); g.translate(x, -0.1 - h * 0.5, 0.01); l.push(g); } return [[merge(l), plain(0xffffff, { rough: 0.08, coat: 1, glow: 0.3, glowC: 0x60ff40 })]]; }), n, { cols: GOO, seed: 5, ...o });
// small flat ice crystals that creep over a floor, and gifts that can burst apart
export const frosts = (film, n, o = {}) => new Swarm(film, mats(() => { const g = new THREE.OctahedronGeometry(0.1, 0); g.scale(1, 0.1, 0.24); return [[g.toNonIndexed(), plain(0xcfeaff, { rough: 0.12, coat: 1, glow: 0.12, glowC: 0x6ab0ff })]]; }), n, { cols: [0xd8f0ff, 0xb4dcff, 0xf4fbff], ...o });
export const gifts = (film, n, o = {}) => new Swarm(film, mats(() => { const b = rbox(0.34, 0.26, 0.34, 0.008, 0.2), r1 = rbox(0.05, 0.266, 0.346, 0.004, 0.2), r2 = rbox(0.346, 0.266, 0.05, 0.004, 0.2); const bows = [-1, 1].map((q) => { const t = new THREE.TorusGeometry(0.05, 0.016, 8, 20); t.scale(1, 0.62, 1); t.rotateZ(q * 0.45); t.translate(q * 0.05, 0.16, 0); return t; }); return [[b, plain(0xffffff, { rough: 0.32, coat: 0.7 })], [merge([r1, r2, ...bows]), plain(0xffd060, { rough: 0.25, metal: 0.35, coat: 0.8 })]]; }), n, { cols: [0xc01822, 0x1c7a3c, 0x2456c0, 0x6a2a9a, 0xe88a1a], ...o });
export const balls = (film, n, o = {}) => new Swarm(film, mats(() => [[ball(0.078, 16, 12), plain(0xffffff, { rough: 0.3, coat: 0.6 })]]), n, { cols: [0xe02838, 0x2a7af0, 0x30c050, 0xffc020, 0xff70c0], ...o });
export const boxes = (film, n, o = {}) => new Swarm(film, mats(() => { const g = rbox(0.38, 0.045, 0.38, 0.003, 0.2), t = new THREE.PlaneGeometry(0.374, 0.374); g.translate(0, 0.0225, 0); t.rotateX(-P / 2); t.translate(0, 0.0464, 0); return [[g, surface('card', { color: 0xc89a66, size: 0.5 })], [t, Pr.pizzaTop()]]; }), n, o);
export const rags = (film, n, o = {}) => new Swarm(film, mats(() => [[Pr.shape.rag(), surface('weave', { color: 0xffffff, size: 0.2, s: 8, sheen: 0x282828 })]]), n, { cols: [0x2a62d8, 0xc8402c, 0xe8e0d0, 0x3a9a5a, 0xe0a030, 0x7a3aa8, 0x6a6a78], ...o });

// ---- ways to move
// thrown from p with speed v, tumbling w, comes to rest on the floor
export function toss(o, x, p, v, w, floor = 0.02, g = 9.8) {
  if (x <= 0) { o.p.copy(p); return; } const h = p.y - floor, T = (v.y + Math.sqrt(Math.max(0, v.y * v.y + 2 * g * h))) / g, y1 = Math.min(x, T); let y = p.y + v.y * y1 - 0.5 * g * y1 * y1, k = y1;
  if (x > T) { const vb = Math.sqrt(Math.max(0, v.y * v.y + 2 * g * h)) * 0.32, T2 = 2 * vb / g, z = x - T; if (z < T2) y = floor + vb * z - 0.5 * g * z * z; else y = floor; k = T + (1 - Math.exp(-2.4 * z)) / 2.4 * 0.7; } o.p.set(p.x + v.x * k, Math.max(floor, y), p.z + v.z * k); const e = x < T ? x : T + (1 - Math.exp(-5 * (x - T))) / 5; o.r[0] = w.x * e; o.r[1] = w.y * e; o.r[2] = w.z * e; const rest = smoothstep(T, T + 0.35, x); if (rest) { const f = (a) => a + (Math.round(a / P) * P - a) * rest; o.r[0] = f(o.r[0]); o.r[2] = f(o.r[2]); }
}
// carried round and round by a whirlwind at c, radius r, height h
export function whirl(o, i, t, c, r, h, sp = 1) { const a = hash(i * 3.7), b = hash(i * 7.1 + 2), y = (a + t * 0.16 * (0.5 + b)) % 1, k = 0.32 + 0.75 * y + 0.14 * S(t * 2 + i), th = i * 2.4 + t * sp * (6.2 - 2.6 * y); o.p.set(c.x + C(th) * r * k, c.y + 0.1 + y * h, c.z + S(th) * r * k); o.r[0] = t * (3 + 4 * a) + i; o.r[1] = -th; o.r[2] = t * (2 + 3 * b); return o; }

// ---------------------------------------------------------------- a big friendly monster made of socks
export class SockMonster {
  constructor(film, n = 340) {
    this.n = n; this.sw = socks(film, n, { seed: 8 }); const R = rng(77), T = (this.T = []); const el = (c, r, k, part, sc = 1.15) => { for (let i = 0; i < k; i++) { const y = 1 - 2 * (i + 0.5) / k, th = i * 2.39996, q = Math.sqrt(1 - y * y), d = V3(C(th) * q, y, S(th) * q), nr = V3(d.x / r[0], d.y / r[1], d.z / r[2]).normalize(); T.push({ part, p: V3(c[0] + d.x * r[0], c[1] + d.y * r[1], c[2] + d.z * r[2]), n: nr, s: sc * (0.95 + 0.3 * R()), a: R() * 6.3, d: R(), from: V3((R() - 0.5) * 9, 0.1 + R() * 2.4, (R() - 0.5) * 7) }); } };
    const f = n / 230; el([0, 0.78, 0], [0.38, 0.44, 0.32], Math.round(92 * f), 'body', 0.86); el([0, 1.46, 0.03], [0.3, 0.27, 0.27], Math.round(46 * f), 'head', 0.7); for (const s of [1, -1]) { el([s * 0.16, 0.2, 0.03], [0.14, 0.22, 0.17], Math.round(16 * f), 'leg', 0.7); el([s * 0.5, 0.82, 0], [0.105, 0.34, 0.105], Math.round(26 * f), s > 0 ? 'armL' : 'armR', 0.66); } this.n = T.length; this.sw.n = Math.min(this.sw.n, T.length);
    this.face = prop((s) => { const w = plain(0xffffff, { rough: 0.2, coat: 1 }), b = plain(0x101014, { rough: 0.1, coat: 1 }); for (const q of [1, -1]) { s.add(ball(0.095, 24, 18), w, [q * 0.12, 0.07, 0.29]); s.add(ball(0.046, 18, 14), b, [q * 0.108, 0.075, 0.365], [0, 0, 0], [1, 1, 0.55]); } s.add(ball(0.05, 18, 14), surface('weave', { color: 0xd0202c, size: 0.1, s: 6 }), [0, -0.025, 0.36]); s.add(new THREE.TorusGeometry(0.09, 0.016, 8, 22, P), plain(0x401014, { rough: 0.8 }), [0, -0.09, 0.335], [0.15, 0, P]); }, { layer: L.MID }); film.scene.add(this.face); this.face.visible = false; this.q = new THREE.Quaternion(); this.q2 = new THREE.Quaternion(); this.v = V3(); this.u = V3(0, 1, 0); this.z = V3(0, 0, 1);
  }
  // at: feet; yaw; k: 0 socks lie around .. 1 monster; wave: 0..1; away(i, t, o): where they go afterwards, z 0..1
  set(t, at, yaw, k, o = {}) {
    const c = C(yaw), s = S(yaw), wob = S(t * 5), bob = 0.03 * Math.abs(S(t * 5)), w = o.wave ?? 0, T = this.T; if (k <= 0 && !(o.show ?? false)) { this.sw.hide(); this.face.visible = false; return; }
    this.sw.set(t, (i, _, q) => { const e = T[i]; if (!e) return false; const kk = smoothstep(e.d * 0.55, e.d * 0.55 + 0.45, k), p = this.v.copy(e.p); if (e.part[0] === 'a') { const sd = e.part === 'armL' ? 1 : -1, a = e.part === 'armL' ? 0.35 + 0.15 * wob + 0.2 * w : 0.35 + w * (2.1 + 0.45 * S(t * 9)), px = p.x - sd * 0.4, py = p.y - 1.12, ca = C(a * sd), sa = S(a * sd); p.x = sd * 0.4 + px * ca - py * sa; p.y = 1.12 + px * sa + py * ca; } if (e.part === 'head') { p.x += 0.05 * wob; p.y += bob; } p.x += 0.03 * wob * p.y; p.y *= 1 + 0.025 * S(t * 10); const X = at.x + p.x * c + p.z * s, Z = at.z + p.z * c - p.x * s, Y = at.y + p.y;
      q.p.set(X, Y, Z); if (kk < 1) { const f = e.from, h = 1 - kk; q.p.lerp(this.tmp ??= V3(), 0); q.p.set(lerp(o.home ? o.home.x + f.x : at.x + f.x, X, kk), lerp(f.y, Y, kk) + 0.7 * S(P * kk), lerp(o.home ? o.home.z + f.z : at.z + f.z, Z, kk)); const sw = S(P * kk) * 0.8; q.p.x += sw * C(i + kk * 7); q.p.z += sw * S(i + kk * 7); void h; }
      this.q.setFromUnitVectors(this.u, this.v.set(e.n.x * c + e.n.z * s, e.n.y, e.n.z * c - e.n.x * s)); this.q2.setFromAxisAngle(this.u, e.a); this.q.multiply(this.q2); q.q = this.q; q.s = e.s * (kk <= 0 ? 0 : Math.min(1, kk * 6)); if (kk <= 0) return false; if (o.away) return o.away(i, t, q); });
    this.face.visible = k > 0.92 && !o.away; this.face.position.set(at.x + (0.05 * wob + 0.03 * wob * 1.45) * c + 0.03 * s, at.y + 1.45 * (1 + 0.025 * S(t * 10)) + bob, at.z - (0.05 * wob) * s + 0.03 * c); this.face.rotation.set(0, yaw, 0.05 * wob); this.face.scale.setScalar(clamp((k - 0.92) * 12.5));
  }
}
