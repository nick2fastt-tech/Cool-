// Eric's spirit animals: see-through creatures made of light that run, leap and fly. The skin is rebuilt every frame from a small skeleton.
import * as THREE from 'three';
import { addM } from './sets/sleigh.js';
import { L } from './engine.js';
import { clamp, lerp, smoothstep } from '../util.js';
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), P = Math.PI, S = Math.sin, C = Math.cos;
const KIND = {
  tiger: { col: [0.1, 1.25, 0.36], stripe: 34, sk: 1, body: 1, tail: 0.62, ear: 0.07, muzzle: 1, wing: 0 },
  dog: { col: [0.12, 1.2, 0.5], stripe: 0, sk: 0, body: 0.86, tail: 0.4, ear: 0.11, muzzle: 1.15, wing: 1 },
};
const cr = (p, t) => { const n = p.length - 1, x = clamp(t) * n, i = Math.min(n - 1, Math.floor(x)), f = x - i, a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(n, i + 2)]; return b.map((v, k) => 0.5 * (2 * v + (c[k] - a[k]) * f + (2 * a[k] - 5 * v + 4 * c[k] - d[k]) * f * f + (3 * v - a[k] - 3 * c[k] + d[k]) * f * f * f)); };
export class Beast {
  constructor(parent, kind = 'tiger') {
    this.k = KIND[kind]; this.pos = []; this.uv = []; this.ix = []; this.n = 0; const g = (this.g = new THREE.BufferGeometry()); this.first = true; this.build(this.skel({ ph: 0 })); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.uv), 2)); g.setIndex(this.ix); g.computeVertexNormals(); this.first = false;
    const m = addM('uniform vec3 uC; void main(){ float r = 1.0 - abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(uC * (r * r + 0.1) * uA, 0.0); }', { uC: { value: new THREE.Color(...this.k.col) }, uL: { value: this.k.stripe } }); m.userData.fx = 16; m.userData.stripe = this.k.sk; this.o = new THREE.Mesh(g, m); this.o.layers.set(L.FX); this.o.frustumCulled = false; this.o.userData.dyn = true; this.o.renderOrder = 21; this.o.visible = false; parent.add(this.o);
  }
  // o: ph gait, run 0..1, leap 0..1, jaw 0..1, look (head turn), flap (wing phase), wag
  skel(o) {
    const k = this.k, r = o.run ?? 1, l = o.leap ?? 0, ph = o.ph ?? 0, b = S(ph) * r * (1 - l), w = 0.05 * b, ln = 1 + 0.07 * C(ph) * r * (1 - l) + 0.12 * l, B = k.body, hy = o.look ?? 0, y0 = o.crouch ?? 0;
    const sp = [[0, 0.62 + w, -0.5 * ln, 0.03, 0.03], [0, 0.615 + w, -0.43 * ln, 0.115 * B, 0.13 * B], [0, 0.62 + w * 0.6, -0.27 * ln, 0.125 * B, 0.15 * B], [0, 0.635, -0.04 * ln, 0.115 * B, 0.13 * B], [0, 0.615 - w * 0.6, 0.18 * ln, 0.145 * B, 0.18 * B], [0, 0.65 - w, 0.34 * ln, 0.125 * B, 0.16 * B], [0.02 * hy, 0.74 - w, 0.47 * ln, 0.1, 0.115], [0.05 * hy, 0.815 - w, 0.57 * ln, 0.115, 0.112], [0.1 * hy, 0.83 - w, 0.66 * ln, 0.12, 0.105], [0.15 * hy, 0.795 - w, 0.75 * ln, 0.082, 0.07], [0.19 * hy, 0.782 - w, 0.83 * ln * lerp(1, k.muzzle, 0.3), 0.06, 0.05], [0.2 * hy, 0.782 - w, 0.862 * ln * lerp(1, k.muzzle, 0.3), 0.012, 0.012]].map(([x, y, z, a, c]) => [x, y - y0 * (z > 0 ? 1 : 0.5), z, a, c]);
    const foot = (front, s) => { const off = (front ? 0 : P * 0.95) + (s > 0 ? 0.35 : -0.35), a = ph + off, z0 = front ? 0.27 : -0.36, z = z0 + (front ? 0.3 : 0.32) * C(a) * r, y = Math.max(0, S(a)) * 0.2 * r, run = V3(s * 0.1, y, z), fly = front ? V3(s * 0.12, 0.46, 0.78) : V3(s * 0.1, 0.34, -0.92); return run.lerp(fly, l); };
    const leg = (front, s) => { const j = front ? sp[5] : sp[1], h = V3(s * (front ? 0.085 : 0.08) * B, j[1] - 0.03, j[2] - (front ? 0.02 : -0.04)), f = foot(front, s), L1 = front ? 0.3 : 0.31, L2 = front ? 0.32 : 0.33, d = f.clone().sub(h), D = Math.min(d.length(), L1 + L2 - 0.004); d.normalize(); const a = Math.acos(clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1)), side = V3(0, 0, front ? -1 : 1); side.addScaledVector(d, -side.dot(d)).normalize(); const e = h.clone().addScaledVector(d, L1 * C(a)).addScaledVector(side, L1 * S(a)), end = h.clone().addScaledVector(d, D), t = V3(0, -0.02, 0.09).lerp(front ? V3(0, -0.02, 0.1) : V3(0, -0.03, -0.09), l); return [[...h, front ? 0.075 : 0.1], [...h.clone().lerp(e, 0.5), front ? 0.068 : 0.088], [...e, 0.05], [...e.clone().lerp(end, 0.55), 0.036], [...end, 0.036], [...end.clone().addScaledVector(t, 0.55), 0.047], [...end.clone().add(t), 0.012]]; };
    const tl = [], T0 = sp[0]; for (let i = 0; i <= 8; i++) { const q = i / 8; tl.push([S((o.wag ?? ph * 0.5) - q * 2.6) * 0.16 * q, T0[1] + (kindTail(k) * q * q + 0.06 * S(ph - q * 3)) * k.tail, T0[2] - k.tail * q * (1 - 0.25 * l) * 0.92, lerp(0.034, 0.02, q) * (i === 8 ? 0.3 : 1)]); }
    return { sp, legs: [leg(true, 1), leg(true, -1), leg(false, 1), leg(false, -1)], tl, hd: sp[8], mz: sp[10], jaw: o.jaw ?? 0, flap: o.flap ?? 0, sh: sp[4], l };
  }
  ring(c, d, a, b, seg, v, up) { // one slice of skin round c, looking along d
    const r = V3().crossVectors(up ?? V3(0, 1, 0), d).normalize(), u = V3().crossVectors(d, r).normalize(); for (let i = 0; i <= seg; i++) { const t = i / seg * P * 2 - P / 2; this.pos.push(c.x + (r.x * C(t) * a + u.x * S(t) * b), c.y + (r.y * C(t) * a + u.y * S(t) * b), c.z + (r.z * C(t) * a + u.z * S(t) * b)); if (this.first) this.uv.push(i / seg, v); }
  }
  tube(fn, n, seg, v0, v1, up) { const s = this.pos.length / 3; for (let j = 0; j <= n; j++) { const q = fn(j / n), a = fn(Math.max(0, j / n - 0.02)), b = fn(Math.min(1, j / n + 0.02)), d = V3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); this.ring(V3(q[0], q[1], q[2]), d, Math.max(0.001, q[3]), Math.max(0.001, q[4] ?? q[3]), seg, lerp(v0, v1, j / n), up); } if (this.first) for (let j = 0; j < n; j++) for (let i = 0; i < seg; i++) { const a = s + j * (seg + 1) + i, b = a + seg + 1; this.ix.push(a, a + 1, b, b, a + 1, b + 1); } }
  build(k) {
    this.pos.length = 0; this.tube((t) => cr(k.sp, t), 40, 22, 0, 1); for (const l of k.legs) this.tube((t) => cr(l, t), 18, 10, 0.1, 0.55, V3(1, 0, 0)); this.tube((t) => cr(k.tl, t), 16, 8, 0, 0.7);
    const h = k.hd, e = this.k.ear; for (const s of [1, -1]) { const b = V3(h[0] + s * 0.07, h[1] + 0.085, h[2] - 0.05), tip = this.k.wing ? V3(s * 0.05, e * 0.5, -0.05) : V3(s * 0.03, e * 1.15, -0.015); this.tube((t) => [b.x + tip.x * t, b.y + tip.y * t, b.z + tip.z * t, 0.045 * (1 - t * 0.92), 0.022 * (1 - t * 0.9)], 4, 10, 0.02, 0.06, V3(0, 0, 1)); }
    const j = 0.09 * k.jaw, m = k.mz; this.tube((t) => [h[0] + (m[0] - h[0]) * t, h[1] - 0.075 - 0.02 * t - j * (0.3 + t), h[2] + 0.04 + (m[2] - h[2] - 0.05) * t, 0.05 * (1 - 0.55 * t), 0.024 * (1 - 0.4 * t)], 6, 10, 0.02, 0.05);
    for (const s of [1, -1]) { const c = V3(h[0] + s * 0.068, h[1] + 0.035, h[2] + 0.075); this.tube((t) => [c.x, c.y, c.z - 0.014 + 0.028 * t, 0.018 * S(P * (0.06 + 0.88 * t)), 0.014 * S(P * (0.06 + 0.88 * t))], 4, 8, 6, 6); }
    if (this.k.wing) for (const s of [1, -1]) { const n = 16, st = this.pos.length / 3, r = V3(k.sh[0] + s * 0.07, k.sh[1] + 0.13, k.sh[2] + 0.04), f = S(k.flap), f2 = S(k.flap - 0.9); for (let i = 0; i <= n; i++) { const q = i / n, y = 0.62 * f * q + 0.35 * f2 * q * q, x = 1.12 * q * (1 - 0.22 * Math.abs(f) * q), sw = -0.12 * q - 0.42 * q * q, ch = 0.42 * Math.pow(Math.max(0, 1 - q * q * 0.92), 0.6) * (0.9 + 0.1 * Math.abs(S(q * P * 5))); for (let c = 0; c <= 6; c++) { const w = c / 6; this.pos.push(r.x + s * x, r.y + y - 0.05 * w * w * (1 + f2), r.z + 0.1 * S(q * P) + sw - ch * w); if (this.first) this.uv.push(w * 0.5, q * 1.2); } } if (this.first) for (let i = 0; i < n; i++) for (let c = 0; c < 6; c++) { const a = st + i * 7 + c, b = a + 7; this.ix.push(a, a + 1, b, b, a + 1, b + 1); } }
  }
  set(t, o) { // o: p, yaw, pitch, roll, s size, a strength + what skel() takes
    const m = this.o; m.visible = (o.a ?? 1) > 0.004; if (!m.visible) return; this.build(this.skel(o)); const A = this.g.attributes.position; A.array.set(this.pos); A.needsUpdate = true; this.g.computeVertexNormals(); m.position.copy(o.p); m.rotation.set(-(o.pitch ?? 0), o.yaw ?? 0, o.roll ?? 0, 'YXZ'); m.scale.setScalar(o.s ?? 1.5); m.updateMatrixWorld(true); const U = m.material.uniforms; U.uA.value = o.a ?? 1; U.uT.value = t;
  }
}
const kindTail = (k) => (k.wing ? 0.75 : 0.55);

// where the head of an animal is (for antlers and such): o as in set()
export const headOf = (kind, o) => { const k = Beast.prototype.skel.call({ k: KIND[kind] }, o), h = k.sp[8], e = new THREE.Euler(-(o.pitch ?? 0), o.yaw ?? 0, o.roll ?? 0, 'YXZ'); return { p: V3(h[0], h[1] + 0.1, h[2] - 0.03).multiplyScalar(o.s ?? 1.5).applyEuler(e).add(o.p), e, s: o.s ?? 1.5 }; };
