// People go limp: thirteen solid pieces joined like a real skeleton. rigid.js moves them, the same body shows them.
import { THREE, V3, clamp, lerp } from './util.js';
import { Body, Joint } from './rigid.js';
const N = { pelvis: 0, spine_01: 1, spine_02: 2, spine_03: 3, neck_01: 4, head: 5, upperarm_l: 7, lowerarm_l: 8, hand_l: 9, upperarm_r: 11, lowerarm_r: 12, hand_r: 13, thigh_l: 14, calf_l: 15, foot_l: 16, ball_l: 17, thigh_r: 18, calf_r: 19, foot_r: 20, ball_r: 21 };
export const PART = ['pelvis', 'chest', 'head', 'arm_l', 'hand_l', 'arm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r'];
const BONE = [0, 3, 5, 7, 8, 11, 12, 14, 15, 16, 18, 19, 20], FROM = [0, -1, -2, 1, -3, 2, 1, 3, 4, 4, 1, 5, 6, 6, 7, 8, 9, 9, 10, 11, 12, 12]; // which piece moves each bone (-: between two)
const MASS = [13, 24, 5.2, 2.2, 1.9, 2.2, 1.9, 9.5, 4, 1.3, 9.5, 4, 1.3], qr = new THREE.Quaternion(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), v0 = V3(), v1 = V3(), eu = new THREE.Euler(), Xq = a => new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), a);
/** the pose a body has right now, inside its own space: q 22 turns, p 22 joints */
export function poseOf(b) {
  const q = new Float32Array(88), p = new Float32Array(66), par = b.H.par, of = b.of; if (b.F) { if (!b.geos && !b.posed) { for (let i = 0; i < 22; i++) q[i * 4 + 3] = 1; p.set(b.jp); for (let i = 0; i < 22; i++) p[i * 3 + 1] -= b.floor; return { q, p }; } const D = b.F.data; let o = b.row * b.F.W * 4; for (let i = 0; i < 22; i++, o += 12) { const a = D[o], e = D[o + 5], k = D[o + 10], t = a + e + k; let x, y, z, w; if (t > 0) { const s = Math.sqrt(t + 1) * 2; w = s / 4; x = (D[o + 9] - D[o + 6]) / s; y = (D[o + 2] - D[o + 8]) / s; z = (D[o + 4] - D[o + 1]) / s; } else if (a > e && a > k) { const s = Math.sqrt(1 + a - e - k) * 2; w = (D[o + 9] - D[o + 6]) / s; x = s / 4; y = (D[o + 1] + D[o + 4]) / s; z = (D[o + 2] + D[o + 8]) / s; } else if (e > k) { const s = Math.sqrt(1 + e - a - k) * 2; w = (D[o + 2] - D[o + 8]) / s; x = (D[o + 1] + D[o + 4]) / s; y = s / 4; z = (D[o + 6] + D[o + 9]) / s; } else { const s = Math.sqrt(1 + k - a - e) * 2; w = (D[o + 4] - D[o + 1]) / s; x = (D[o + 2] + D[o + 8]) / s; y = (D[o + 6] + D[o + 9]) / s; z = s / 4; } q[i * 4] = x; q[i * 4 + 1] = y; q[i * 4 + 2] = z; q[i * 4 + 3] = w; } p.set(b.fp); return { q, p }; }
  for (let i = 0; i < 22; i++) { const c = b.bones[i].quaternion, a = par[i]; if (a < 0) { qa.copy(c); p[0] = b.bones[0].position.x; p[1] = b.bones[0].position.y; p[2] = b.bones[0].position.z; } else { qa.fromArray(q, a * 4); v0.fromArray(of, i * 3).applyQuaternion(qa); p[i * 3] = p[a * 3] + v0.x; p[i * 3 + 1] = p[a * 3 + 1] + v0.y; p[i * 3 + 2] = p[a * 3 + 2] + v0.z; qa.multiply(c); } qa.toArray(q, i * 4); } return { q, p };
}
export class Rag {
  /** o: {v: speed of the whole body, tone 0..1 how much the muscles still work, ent} */
  constructor(G, body, s, o = {}) {
    this.G = G; this.body = body; this.limp = true; this.ent = o.ent || null; const J = body.jp, K = this.K = body.k * s, fl = body.floor, at = i => [J[i * 3], J[i * 3 + 1], J[i * 3 + 2]], mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), P = at, dir = (a, b) => a.map((v, i) => b[i] - v), W = 1 + clamp((body.t.m.heavy || 0) * .55 - (body.t.m.thin || 0) * .12, -.1, .5), hip = mix(P(14), P(18), .5); this.J = J;
    const C = this.C = [[0, hip[1], hip[2] + .003], [0, lerp(P(2)[1], P(4)[1], .5), lerp(P(2)[2], P(4)[2], .5) + .006], [0, P(5)[1] + .082, P(5)[2] - .002]], pts = [[[.075, hip[1] - .012, hip[2], .106 * W], [-.075, hip[1] - .012, hip[2], .106 * W], [0, hip[1] + .08, hip[2] - .005, .108 * W]], [[.09, P(3)[1] + .08, .004, .112 * W], [-.09, P(3)[1] + .08, .004, .112 * W], [.125, P(6)[1] - .045, -.008, .08], [-.125, P(6)[1] - .045, -.008, .08], [0, P(6)[1] - .06, .008, .116]], [[0, P(5)[1] + .072, P(5)[2] - .002, .098], [0, P(5)[1] + .03, P(5)[2] + .05, .062]]], h = [[.16, .1, .1], [.17, .2, .11], [.08, .12, .1]];
    for (const [u, l, d] of [[7, 8, 9], [11, 12, 13]]) { const e = P(l), w = P(d), t = mix(e, w, 1.32); C.push(mix(P(u), e, .46), mix(e, w, .62)); pts.push([[...P(u), .056], [...e, .041]], [[...t, .036], [...mix(e, w, .55), .034]]); h.push([.095, .095, .095], [.125, .125, .125]); }
    for (const [a, b, c, d] of [[14, 15, 16, 17], [18, 19, 20, 21]]) { const t = P(a), k = P(b), f = P(c), g = P(d); C.push(mix(t, k, .43), mix(k, f, .42), [f[0], fl + .035, (f[2] + g[2]) / 2 - .01]); pts.push([[...mix(t, k, .5), .078 * W], [k[0], k[1], k[2] + .004, .055]], [[...mix(k, f, .36).map((v, i) => v - (i === 2 ? .02 : 0)), .052], [f[0], f[1], f[2], .043]], [[f[0], fl + .036, f[2] - .04, .036], [g[0], fl + .029, g[2] + .05, .029]]); h.push([.147, .147, .147], [.154, .154, .154], [.07, .07, .07]); }
    const M = MASS.map(m => m * K ** 3 * W), B = this.b = C.map((c, i) => { const b = new Body(M[i], h[i][0] * K, h[i][1] * K, h[i][2] * K, Float64Array.from(pts[i].flatMap(p => [(p[0] - c[0]) * K, (p[1] - c[1]) * K, (p[2] - c[2]) * K, p[3] * K])), { fr: i > 7 ? .75 : .55, re: .04, ld: .06, ad: .6 }); b.part = i; return b; }); this.r = 1.05 * K; this.b0 = B[0];
    const lc = (p, i) => [(p[0] - C[i][0]) * K, (p[1] - C[i][1]) * K, (p[2] - C[i][2]) * K], jn = (a, b, p, o) => { const j = new Joint(B[a], B[b], lc(p, a), lc(p, b), { ...o, T: o.T * K ** 4 }); return j; }, L = this.j = [], tw = (d, n, t) => { v0.set(...d).normalize(); v1.set(...n).normalize(); qa.setFromUnitVectors(v0, v1); return V3(...t).applyQuaternion(qa).toArray(); };
    L.push(jn(0, 1, P(2), { d: [0, 1, 0], n: [0, .96, .26], t: [1, 0, 0], tA: [1, 0, 0], cone: .62, tw: .5, T: 170 }), jn(1, 2, P(4), { d: [0, 1, .15], n: [0, 1, .25], t: [1, 0, 0], cone: .68, tw: .95, T: 26 }));
    [[7, 8, 9, 1, 3], [11, 12, 13, -1, 5]].forEach(([u, l, d, g, k]) => { const a = dir(P(u), P(l)), f = dir(P(l), P(d)), n = [.75 * g, -.12, .5], t = [0, 0, 1], x = V3(...a).cross(V3(...f)).toArray(), tp = V3(...a).normalize(), tq = V3(...t).addScaledVector(tp, -tp.z).toArray(); L.push(jn(1, k, P(u), { d: a, n, t: tq, tA: tw(a, n, tq), cone: 1.72, tw: 1.15, T: 46 }), jn(k, k + 1, P(l), { h: x, n: a, d: f, lo: .06, hi: 2.45, T: 30 })); });
    [[14, 15, 16, 17, 1, 7], [18, 19, 20, 21, -1, 10]].forEach(([a, b, c, d, g, k]) => { const t = dir(P(a), P(b)), f = dir(P(b), P(c)), w = dir(P(c), P(d)), n = [.16 * g, -.74, .62], x = [1, 0, 0]; L.push(jn(0, k, P(a), { d: t, n, t: x, tA: tw(t, n, x), cone: 1.22, tw: .55, side: [-.36, .75, g], T: 170 }), jn(k, k + 1, P(b), { h: x, n: t, d: f, lo: .02, hi: 2.4, T: 110 }), jn(k + 1, k + 2, P(c), { d: w, t: x, cone: .62, tw: .3, T: 34 })); });
    // the pose muscles reach for while falling: knees and hips bent, arms up in front
    const E = [Xq(.3), Xq(.2), Xq(-.75), Xq(-.1), Xq(-.75), Xq(-.1), Xq(-.7), Xq(.95), Xq(.15), Xq(-.55), Xq(.75), Xq(.15)]; L.forEach((j, i) => { j.q = E[i]; j.rate = 7; }); this.tone = o.tone ?? .4; this.q = new Float32Array(88); this.w = V3(); this.fresh = true; this.from(o);
  }
  /** starts from the pose the person has now */
  from(o) {
    const b = this.body, r = b.root, S = poseOf(b), J = this.J, K = this.K, v = o.v || V3(); qr.setFromEuler(eu.set(r.rotation.x, r.rotation.y, r.rotation.z, 'XYZ')); this.b.forEach((c, k) => { const i = BONE[k]; qa.fromArray(S.q, i * 4).normalize(); v0.set(this.C[k][0] - J[i * 3], this.C[k][1] - J[i * 3 + 1], this.C[k][2] - J[i * 3 + 2]).applyQuaternion(qa); v0.x += S.p[i * 3]; v0.y += S.p[i * 3 + 1]; v0.z += S.p[i * 3 + 2]; v0.multiplyScalar(K).applyQuaternion(qr).add(r.position); qb.copy(qr).multiply(qa); c.put(v0.x, v0.y, v0.z, qb); c.vx = v.x; c.vy = v.y; c.vz = v.z; c.wx = c.wy = c.wz = 0; });
    this.t = 0; for (const j of this.j) j.tone = this.tone;
  }
  /** loses strength little by little */
  tick(a, dt) { this.t += dt; const k = this.tone * (this.t < .7 ? 1 : Math.max(this.keep || 0, Math.exp(-(this.t - .7) * 1.6))); for (const j of this.j) j.tone = k; this.fresh = true; }
  /** a knock on one place. the nearest piece takes it */
  knock(p, jx, jy, jz) { let b = null, d = 1e9; for (const c of this.b) { const q = Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z); if (q < d) { d = q; b = c; } } this.G.rigid.wake(this); const k = Math.min(.5, .16 * this.K / (d || 1)), x = b.x + (p.x - b.x) * k, y = b.y + (p.y - b.y) * k, z = b.z + (p.z - b.z) * k; b.push(jx, jy, jz, x, y, z); return b; }
  /** turns of all 22 bones in the world, and where the hips are */
  pose() {
    const B = this.b, q = this.q, set = (i, x) => { q[i * 4] = x.x; q[i * 4 + 1] = x.y; q[i * 4 + 2] = x.z; q[i * 4 + 3] = x.w; }, Q = i => { const b = B[i]; return new THREE.Quaternion(b.qx, b.qy, b.qz, b.qw); }, P = Q(0), C = Q(1), H = Q(2); set(0, P); set(1, qa.copy(P).slerp(C, .34)); set(2, qa.copy(P).slerp(C, .7)); set(3, C); set(4, qa.copy(C).slerp(H, .5)); set(5, H); set(6, C); set(10, C); for (let i = 7; i < 22; i++) { if (i === 10) continue; const b = B[FROM[i]]; q[i * 4] = b.qx; q[i * 4 + 1] = b.qy; q[i * 4 + 2] = b.qz; q[i * 4 + 3] = b.qw; }
    const c = this.C[0], K = this.K; return B[0].at((this.J[0] - c[0]) * K, (this.J[1] - c[1]) * K, (this.J[2] - c[2]) * K, this.w);
  }
  /** lying on the back (1), on the front (-1), or sitting up (0); and which way the head points */
  lie() { const b = this.b[1], r = b.r, p = this.b[0], up = r[4], f = r[5], dx = this.b[2].x - p.x, dz = this.b[2].z - p.z; return { side: up > .75 ? 0 : f > 0 ? 1 : -1, head: Math.atan2(dx, dz), up }; }
  /** all of it somewhere else */
  shift(x, y, z) { for (const b of this.b) { b.x += x; b.y += y; b.oy += y; b.z += z; } this.fresh = true; }
  /** the same push for every piece */
  fling(x, y, z) { this.G.rigid.wake(this); for (const b of this.b) { b.vx += x; b.vy += y; b.vz += z; } }
  /** thrown from p: what is closer flies harder, so the body turns over by itself */
  burst(p, pw) { this.G.rigid.wake(this); for (const b of this.b) { const x = b.x - p.x, y = b.y - p.y + .5, z = b.z - p.z, d = Math.hypot(x, y, z) || 1, k = pw * (1.25 - .5 * Math.min(1, d / 8)) * (.85 + .3 * Math.random()) / d; b.vx += x * k; b.vy += y * k + pw * .28; b.vz += z * k; } }
  get speed() { return Math.sqrt(this.b[0].sp2); }
}
