// Falling snow around the camera. Flakes close to the lens or far behind the focus turn into soft discs, like on a real film
// camera, and flakes near a lamp glow warm.
import * as THREE from 'three';
import { Points } from '../hd/fx.js';
import { rng, clamp } from '../util.js';
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), md = (a, n) => ((a % n) + n) % n;
export class Snow {
  constructor(film, st, o = {}) {
    this.o = o; const n = (this.n = o.n ?? 1500), R = rng(o.seed ?? 31); this.pt = new Points(film.scene, n, true); this.pt.o.material.userData.fx = 15; this.pt.o.renderOrder = 6; if (o.layer != null) this.pt.o.layers.set(o.layer); this.B = o.box ?? [17, 10, 17]; this.q = Array.from({ length: n }, () => ({ x: R() * 99, y: R() * 99, z: R() * 99, s: (o.size ?? 0.0085) * (0.55 + 0.9 * R() * R() + 0.2 * R()), v: 0.75 + 0.5 * R(), a: R() * 6.28, w: 0.7 + 1.3 * R(), k: 0.75 + 0.5 * R() })); this.on = o.on ?? (() => 1); this.wind = o.wind ?? [0.35, 0, 0.1]; this.fall = o.fall ?? 0.95; this.col = new THREE.Color(o.color ?? 0xcfdcff); this.k = o.k ?? 0.62;
    st.on((t, S) => this.update(t, S));
  }
  update(t, S) {
    const am = this.on(t); if (this.o.time) t = this.o.time(t);
    const P = this.pt; P.begin(); if (am <= 0.01 || S.noSnow) { P.end(); return; } const [bx, by, bz] = this.B, F = V3().subVectors(S.look, S.pos).normalize(), c = S.pos.clone().addScaledVector(F, bz * 0.44), foc = S.focus ?? 4, px = 2 * Math.tan((S.fov ?? 35) * Math.PI / 360) / 1440, ap = Math.min(40, S.ap ?? 8), [wx, wy, wz] = typeof this.wind === 'function' ? this.wind(t) : this.wind, dt = this.o.drift ? this.o.drift(t) : [wx * t, 0, wz * t], n = Math.round(this.n * Math.min(1, am)), y0 = this.o.y0 ?? 0.1, lamps = this.o.lamps ?? [], sk = this.o.skip, C = [0, 0, 0], v = V3(); void wy;
    for (let i = 0; i < n; i++) {
      const q = this.q[i], x = c.x + md(q.x + dt[0] * q.w ** 0.5 + 0.16 * Math.sin(t * q.w + q.a) - c.x + bx / 2, bx) - bx / 2, y = c.y + md(q.y - this.fall * q.v * t + 0.05 * Math.sin(t * q.w * 1.7 + q.a) - c.y + by / 2, by) - by / 2, z = c.z + md(q.z + dt[2] * q.w ** 0.5 + 0.16 * Math.cos(t * q.w * 0.8 + q.a) - c.z + bz / 2, bz) - bz / 2; if (y < y0) continue; v.set(x - S.pos.x, y - S.pos.y, z - S.pos.z); const d = v.dot(F); if (d < 0.35) continue; if (sk && sk(x, y, z)) continue;
      const ex = Math.abs(x - c.x) * 2 / bx, ey = Math.abs(y - c.y) * 2 / by, ez = Math.abs(z - c.z) * 2 / bz, e = clamp((1 - Math.max(ex, ey, ez)) / 0.12) * clamp((d - 0.35) / 0.5); if (e <= 0) continue; const coc = Math.min(60, ap * Math.abs(1 - foc / d)) * d * px, r = Math.max(q.s, d * px * 0.75) + coc * 0.75, a = Math.min(1, Math.pow(q.s / r, 1.25) * 1.5 + 0.02) * e * 0.95; if (a < 0.006) continue;
      let l = this.k * q.k; C[0] = this.col.r * l; C[1] = this.col.g * l; C[2] = this.col.b * l; for (const L of lamps) { const dx = L.p[0] - x, dy = L.p[1] - y, dz = L.p[2] - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > 30) continue; const g = L.i / (0.35 + d2); C[0] += L.c[0] * g; C[1] += L.c[1] * g; C[2] += L.c[2] * g; } P.add({ x, y, z }, r, C, a);
    }
    P.end();
  }
}
