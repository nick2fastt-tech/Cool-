// Big crowds on phones: many people share few body shapes, each one with own colours, skin, size and pose. One draw for every shape and distance.
import { THREE, V3 } from './util.js';
import { jobs } from './lite.js';
import { wearOf, OUTFITS, Place, traits } from './humans.js';
import { resea } from './cloth.js';
import { feetOf } from './feet.js';
const R = Math.random, rr = (a, b) => a + (b - a) * R(), pick = a => a[R() * a.length | 0], M4 = new THREE.Matrix4(), FR = new THREE.Frustum(), SP = new THREE.Sphere(V3(), 1);
/** what a body shape depends on: not the colours, not the skin, not how tall */
export function keyOf(t, H) { if (t.cr && H?.cr) return 'cr ' + t.cr; let h = 7, i = 1; for (const k in t.m) { h = (Math.imul(h, 31) + (t.m[k] * 8192 | 0) * i) | 0; i += 2; } return [t.sex, h, wearOf(t).map(q => q.n), JSON.stringify(feetOf(t).shoes ?? t.shoes), t.shL, t.shR, t.hair, t.brow, t.player ? 1 : 0].join('|'); }
const bare = k => k.split('|').filter((q, i) => i < 3 || i > 5).join('|');
/** the same body from far: points that are close together become one */
export function coarse(p, K, I, cell) {
  const id = new Map(), at = new Int32Array(p.length / 3).fill(-1), sx = [], n = []; let c = 0; for (let i = 0; i < I.length; i++) { const v = I[i]; if (at[v] >= 0) continue; const x = p[v * 3], y = p[v * 3 + 1], z = p[v * 3 + 2], k = (K[v * 4] >> 4 === 1 ? 1 : K[v * 4]) * 4e6 + (Math.floor(x / cell) + 60) * 40000 + (Math.floor(y / cell) + 60) * 200 + Math.floor(z / cell) + 60; let q = id.get(k); if (q === undefined) { id.set(k, q = c++); sx.push(0, 0, 0); n.push(0); } at[v] = q; sx[q * 3] += x; sx[q * 3 + 1] += y; sx[q * 3 + 2] += z; n[q]++; }
  const best = new Float32Array(c).fill(1e9), rep = new Int32Array(c); for (let v = 0; v < at.length; v++) { const q = at[v]; if (q < 0) continue; const d = (p[v * 3] - sx[q * 3] / n[q]) ** 2 + (p[v * 3 + 1] - sx[q * 3 + 1] / n[q]) ** 2 + (p[v * 3 + 2] - sx[q * 3 + 2] / n[q]) ** 2; if (d < best[q]) { best[q] = d; rep[q] = v; } }
  const o = [], was = new Set(); for (let i = 0; i < I.length; i += 3) { const a = at[I[i]], b = at[I[i + 1]], d = at[I[i + 2]]; if (a === b || b === d || a === d) continue; const m = Math.min(a, b, d), k = m === a ? a * 1e8 + b * 1e4 + d : m === b ? b * 1e8 + d * 1e4 + a : d * 1e8 + a * 1e4 + b; if (was.has(k)) continue; was.add(k); o.push(rep[a], rep[b], rep[d]); } return new Uint16Array(o);
}
/** geometry that shares its points with others: only its own things go away */
export function drop(g, own = []) { g.setIndex(null); for (const k in g.attributes) if (!own.includes(k)) g.deleteAttribute(k); g.dispose(); }
// ------------------------------------------------------------------ body shapes
export class Looks {
  constructor(F) { this.F = F; this.m = new Map(); this.max = 44; }
  /** somebody needs a body. there already: at once, otherwise as soon as it is made */
  want(b, id) {
    this.quit(b); const H = this.F.H; if (b.t.cr && !H.cr && !H.crBad) return; /* its body is being fetched: see Crowd.add */ const key = keyOf(b.t, H); let L = this.m.get(key); if (!L) this.m.set(key, L = { key, k0: bare(key), t: b.t, wait: new Map(), users: 0, geos: null, cr: H.cr && b.t.cr || null }); if (L.geos) return this.give(b, L, id);
    L.wait.set(b, id); b.wl = L; if (!L.job) { L.job = jobs.add(this.F.mold(L), b.near); L.job.p.then(() => { L.job = null; if (!L.geos && this.m.get(key) === L) this.m.delete(key); }); } else L.job.near = Math.min(L.job.near, b.near); b.job = L.job;
    /* the same body with other shoes is there: that one until the right one is made */ if (!b.look) for (const o of this.m.values()) if (o.geos && o.k0 === L.k0) { o.users++; b.wear1(o, b.outfit(o)); break; }
  }
  quit(b) { const L = b.wl; if (!L) return; b.wl = null; b.job = null; L.wait.delete(b); if (!L.wait.size && !L.geos && !L.pool) { const i = jobs.q.indexOf(L.job); if (i >= 0) jobs.q.splice(i, 1); this.m.delete(L.key); } }
  ready(L, geos, f) { L.geos = geos; L.f = f; L.at = performance.now(); for (const [b, id] of L.wait) { b.wl = null; b.job = null; this.give(b, L, id); } L.wait.clear(); this.tidy(); }
  give(b, L, id) {
    const parts = b.outfit(L), W = this.F.w, pics = parts.map(q => W.need(q.x)); const on = () => { if (id !== b.dn || b.gone) { if (!--L.users) L.at = performance.now(); return; } const old = b.look; b.wear1(L, parts); if (old && !--old.users) old.at = performance.now(); b.done(); }; L.users++; if (pics.every(p => p.done)) on(); else Promise.allSettled(pics).then(on);
  }
  leave(b) { this.quit(b); const L = b.look; b.look = null; if (L && !--L.users) { L.at = performance.now(); this.tidy(); } }
  /** shapes nobody has worn for a long time */
  tidy() { if (this.m.size <= this.max) return; let o = null; for (const L of this.m.values()) if (L.geos && !L.users && !L.cr && !L.wait.size && (!o || (L.pool ? 1e9 : 0) + L.at < (o.pool ? 1e9 : 0) + o.at)) o = L; if (!o) return; this.m.delete(o.key); this.F.herd.forget(o); o.geos.forEach((g, i) => i ? drop(g) : 0); o.geos[0].dispose(); o.geos = null; }
  /** shapes a crowd can start with, made quietly before anyone asks */
  *stock(n) { for (let i = 0; i < n; i++) { const t = traits(R() * 1e5 | 0); t.m.old *= .7; const key = keyOf(t); if (this.m.has(key)) continue; const L = { key, k0: bare(key), t, wait: new Map(), users: 0, geos: null, pool: 1 }; this.m.set(key, L); yield* this.F.mold(L); for (const x of L.pics || []) this.F.w.need(x).catch(() => { }); } }
  /** many are waiting for the same few shapes */
  busy() { if (G_WAIT.f++ % 4 === 0) { G_WAIT.n = 0; for (const L of this.m.values()) G_WAIT.n += L.wait.size; } return G_WAIT.n > 12; }
  /** the shapes ready right now that fit */
  got(f) { const l = []; for (const L of this.m.values()) if (L.geos && !L.cr && !L.t.player && L.t.shoes !== '' && (!f || f(L.t))) l.push(L); const W = this.F.w, k = l.filter(L => !L.pics || L.pics.every(x => W.got.get(x)?.done)); return k.length > 5 ? k : l; }
}
const G_WAIT = { f: 0, n: 0 };
const HAIR = { afr: ['#0b0908', '#14100e', '#1d1512'], asi: ['#0b0908', '#120e0c', '#2a1c14'], cau: ['#1c120c', '#3a2416', '#5a3a20', '#8a6536', '#b08a50', '#5e2a14'] };
/** somebody new in a shape that is there: other clothes colours, other skin, other hair colour, other size */
export function kin(t0, seed) {
  const o = OUTFITS[t0.outfit], race = t0.race, t = { ...t0, m: { ...t0.m }, seed, height: t0.height * rr(.955, 1.045), dark: Math.max(-.75, Math.min(.95, t0.dark + rr(-.35, .35))), gait: R() * 3 | 0, pace: rr(.92, 1.1), voice: rr(.8, 1.25), shoeCol: pick(['#ffffff', '#2a2a2e', '#d8d5cf', '#5a5f68', '#7a2a2a', '#22345a']), eye: race === 'cau' ? R() * 4 | 0 : 0 }; if (t0.m.old < .5) t.hairCol = pick(HAIR[race] || HAIR.cau); if (!t0.wear && o?.[t0.sex]) t.cols = o[t0.sex].map((p, i) => p[1] === '=' ? '' : Array.isArray(p[1]) ? pick(p[1]) : t0.cols?.[i]); if (t0.wear?.some(w => w.fx?.[0] >= 15)) t.wear = resea(t0.wear); delete t.tone; return t;
}
// ------------------------------------------------------------------ all of them in few draws
export class Herd {
  constructor(F) { this.F = F; this.g = new THREE.Group(); this.g.matrixAutoUpdate = false; this.all = new Set(); this.b = new Map(); this.sh = new Map(); this.casters = []; this.n = 0; }
  batch(m, L, l, mat, order) {
    let a = m.get(L); if (!a) m.set(L, a = []); let q = a[l]; if (!q) { const g = new THREE.BufferGeometry(), s = L.geos[l]; for (const k in s.attributes) g.setAttribute(k, s.attributes[k]); g.setIndex(s.index); g.boundingSphere = s.boundingSphere; q = a[l] = new THREE.InstancedMesh(g, mat, 8); q.frustumCulled = false; q.matrixAutoUpdate = q.matrixWorldAutoUpdate = false; q.renderOrder = order; q.n = 0; q.cap = 0; q.userData.kind = 'herd'; this.room(q, 8); if (m === this.b) this.g.add(q); } return q;
  }
  room(q, n) { const o = q.cap && [q.instanceMatrix.array, q.ir.array]; q.cap = n; q.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16); q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); q.ir = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2); q.ir.setUsage(THREE.DynamicDrawUsage); q.geometry.setAttribute('iR', q.ir); if (o) { q.instanceMatrix.array.set(o[0]); q.ir.array.set(o[1]); } }
  put(q, b) { if (q.n >= q.cap) this.room(q, q.cap * 2); const i = q.n++; q.instanceMatrix.array.set(b.body.matrixWorld.elements, i * 16); q.ir.array[i * 2] = b.row; q.ir.array[i * 2 + 1] = b.pr ?? b.row; }
  end(m) { let n = 0; for (const a of m.values()) for (const q of a) { if (!q) continue; const c = q.n; q.n = 0; q.count = c; q.visible = c > 0; if (!c) continue; n += c; for (const [k, w] of [[q.instanceMatrix, 16], [q.ir, 2]]) { k.clearUpdateRanges(); k.addUpdateRange(0, c * w); k.needsUpdate = true; } } return n; }
  /** everybody who is in the picture */
  draw(cam, xr) {
    if (!this.g.parent) return; this.f = (this.f || 0) + 1; cam.updateMatrixWorld(); FR.setFromProjectionMatrix(M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const F = this.F; for (const b of this.all) {
      const L = b.look, r = b.root; if (!L || b.solo || !r.visible || !r.parent || !r.parent.visible || !b.body.visible) continue; /* far to the side or behind: not even placed, only now and then */ if (b.lod > 3 && !xr) { SP.center.copy(r.position); SP.center.y += .9 * r.scale.y; SP.radius = 2.4 * r.scale.y * (b.k > 1.3 ? b.k : 1); if (!FR.intersectsSphere(SP) && (this.f + b.row) % 8) { r.fresh = true; continue; } } const e = b.body.matrixWorld.elements, o = b.body, w = r.rotation; if (b.lod > 2 && !r.lieK && !r.hx && !r.hz && !w.x && !w.z && r.children.length === 1 && o.children.length < 2) { const sc = r.scale.y, k = sc * o.scale.x, c = Math.cos(w.y), n = Math.sin(w.y), p = r.position, u = o.position; e[0] = c * k; e[1] = 0; e[2] = -n * k; e[4] = 0; e[5] = k; e[6] = 0; e[8] = n * k; e[9] = 0; e[10] = c * k; e[12] = p.x + (c * u.x + n * u.z) * sc; e[13] = p.y + u.y * sc; e[14] = p.z + (c * u.z - n * u.x) * sc; r.fresh = true; } else { r.fresh = false; r.updateMatrixWorld(true); r.fresh = true; } const s = r.scale.y * b.k; SP.center.set(e[12], e[13] + .8 * s, e[14]); SP.radius = 1.9 * s; if (!xr && !FR.intersectsSphere(SP)) continue; this.put(this.batch(this.b, L, b.lod - 1, F.matH, b.lod < 3 ? 2 : -5), b);
    } this.n = this.end(this.b);
  }
  /** the ones that throw a shadow on the moving map */
  shade(b, d) { if (b.look && !b.solo) this.put(this.batch(this.sh, b.look, d > 10 ? 3 : 2, this.F.castH, 0), b); }
  shaded() { this.end(this.sh); const l = this.casters; l.length = 0; for (const a of this.sh.values()) for (const q of a) if (q?.visible) l.push(q); return l; }
  forget(L) { for (const m of [this.b, this.sh]) { for (const q of m.get(L) || []) if (q) { q.removeFromParent(); drop(q.geometry, ['iR']); q.dispose(); } m.delete(L); } }
}
// ------------------------------------------------------------------ poses that people far away share
export class Bank {
  constructor(F) { this.F = F; this.m = new Map(); this.f = 0; this.max = 72; }
  /** a row of the pose picture that somebody far away can use, or null */
  join(b) {
    const a = b.anim, c = a.a; if (!c || !c.loop || a.w < 1 || b.rag || b.hold || b.haul || b.bite || b.off || b.bsz) return null; const up = (a.uw || 0) > .5 && a.up?.loop ? a.up : null, k0 = (b.t.cr || b.t.sex) + c.name + '/' + (up ? up.name : ''), i = b.row % (/^zw/.test(c.name) ? 3 : 6), k = k0 + '|' + i; let q = this.m.get(k); if (!q) { if (this.m.size >= this.max) { for (const [j, v] of this.m) if (j.startsWith(k0 + '|')) { q = v; break; } if (!q) return null; } else this.m.set(k, q = this.doll(b, c, i, up)); } q.used = this.f; return q;
  }
  doll(b, c, i, up) { const q = Object.create(Object.getPrototypeOf(b)); Object.assign(q, { H: b.H, F: b.F, t: b.t, geos: true, jp: b.jp, of: b.of, fp: new Float32Array(66), hip0: b.hip0, floor: b.floor, k: b.k, lift: b.lift, lo_: true, x4: b.x4, row: b.F.row(), root: new Place(), calm: 1, anim: { a: null, at: 0, b: null, bt: 0, w: 1, up: null, ut: 0, uw: 0, ur: 1 }, od: 0 }); q.play(c.name, 0); q.anim.at = c.n / b.H.fps * i / 6; q.anim.w = 1; if (up) q.overlay(up.name, 1); q.update(up ? .5 : 0); return q; }
  run(dt) { this.f++; let i = 0; for (const [k, q] of this.m) { if (this.f - q.used > 400) { this.F.free.push(q.row); this.m.delete(k); continue; } q.od += dt; if (this.f - q.used < 3 && (i++ + this.f) % (this.m.size > 40 ? 3 : 2) === 0) { q.update(q.od); q.od = 0; } } }
}
