// Moving lights (headlights, fire, explosions, anything T10 makes glow) that fall on every surface. The closest few win.
import { THREE, V3, clamp } from './util.js';
import { U, LN } from './mat.js';
import { LITE } from './lite.js';
export class Lights {
  constructor() { this.list = new Set(); this.tmp = []; }
  /** {x,y,z,r,color:[r,g,b],k strength,dir?:V3,cone?:cos,life?} */
  add(l) { l.k ??= 1; if (!isFinite(l.r)) { console.warn('light', l.r); l.r = 6; } if (!isFinite(l.k)) l.k = 1; this.list.add(l); return l; }
  drop(l) { this.list.delete(l); }
  update(dt, p) {
    const T = this.tmp; T.length = 0; for (const l of this.list) { if (l.life !== undefined) { l.life -= dt; if (l.life <= 0) { this.list.delete(l); continue; } } const k = l.life !== undefined ? l.k * clamp(l.life / (l.fade || .3)) : l.k; if (k <= .001) continue; const d = Math.hypot(l.x - p.x, l.y - p.y, l.z - p.z); if (d > l.r + 160) continue; T.push([k * l.r / (d + l.r * .6 + 4), l, k]); }
    T.sort((a, b) => b[0] - a[0]); for (let i = 0; i < (LITE.on ? 4 : LN.n); i++) { const a = U.uDL.value[i], c = U.uDC.value[i], d = U.uDD.value[i], t = T[i]; if (!t) { a.set(0, -999, 0, .01); c.set(0, 0, 0, -2); continue; } const l = t[1], k = t[2]; a.set(l.x, l.y, l.z, l.r); c.set(l.color[0] * k, l.color[1] * k, l.color[2] * k, l.dir ? l.cone ?? .8 : -2); if (l.dir) d.copy(l.dir); } if (LITE.on) U.uLn.value = Math.min(4, T.length);
  }
}
