// The city the way it was built. Every change to a tree, a parked car or a house can be laid over it, and taken off again.
import { clamp, lerp } from './util.js';
import { setLook } from './mat.js';
const ITEM = ['x', 'y', 'z', 'ry', 'rx', 'rz', 's', 'sy', 'color'], HOUSE = ['h', 'col', 'layer', 'g', 'look', 'rcol'], WALLS = ['mWall', 'mFlat', 'mPitch', 'mTrim', 'mWall1', 'mFlat1'];
/** a material without any colour or finish on it */
export const plain = M => { const u = M?.userData?.uniforms; if (u?.uEc) { u.uEc.value.set(1, 1, 1, 0); u.uEm.value.set(0, -1, -1, 0); u.uEo.value = 1; } if (M?.userData?.op0 !== undefined && M.transparent !== M.userData.op0) { M.transparent = M.userData.op0; M.needsUpdate = true; } };
export class City {
  /** remembers everything before the saved world is put on top */
  constructor(G) { this.G = G; this.it = new Map(); this.bl = new Map(); this.oc = new Map(); this.sig = '[]'; this.wait = new Set(); for (const e of G.items.all.values()) if (!e.made) this.it.set(e.id, [e.type, e, ITEM.map(k => e[k])]); for (const b of G.bld.list) if (!b.made) this.bl.set(b.id, [b, HOUSE.map(k => b[k])]); }
  has(id) { return this.it.has(id) || this.bl.has(id); }
  /** edits that leave no trace in the undo list or in the save */
  quiet(f) { const E = this.G.edit, u = E.cur, b = E.base; E.cur = null; E.base = {}; try { return f(); } finally { E.cur = u; E.base = b; } }
  /** shows one tree, car or house with this change, or without any */
  put(id, c) { const o = this.oc.get(id); if (o) c = { ...o, ...(c || {}) }; if (this.it.has(id)) this.item(id, c); else if (this.bl.has(id)) this.house(id, c); }
  item(id, c) {
    const G = this.G, I = G.items, [type, e0, v] = this.it.get(id); let e = I.all.get(id); if (c?.gone) { if (e) { if (e.lit) this.lamps = 1; I.remove(e); } return; }
    if (!e) { const q = { ...e0, id, M: null, C: null }; delete q.ck; e = I.add(type, q); if (e.lit) this.lamps = 1; } ITEM.forEach((k, i) => { e[k] = c?.[k === 'color' ? 'c' : k] ?? v[i]; }); I.moved(e);
  }
  house(id, c) {
    const G = this.G, B = G.bld, E = G.edit, [b, v] = this.bl.get(id); if (b.fall) { this.wait.add([id, c]); return; } HOUSE.forEach((k, i) => { b[k] = c?.[k] ?? v[i]; }); b.gone = !!c?.gone; E.movers.delete(b); const own = c && !c.gone && (c.look || c.p || c.k);
    if (!own) { if (b.free) this.back(b); B.later([b]); } else {
      const was = b.free, o = B.detach(b); if (was) B.refresh(b); o.visible = true; if (c.p) o.position.set(...c.p); else o.position.set(b.x, lerp(b.g0, b.g1, .75), b.z); o.rotation.set(c.rx || 0, c.ry || 0, 0); b.k = c.k || null; o.scale.set(...(c.k || [1, 1, 1])); B.solid(b);
      if (c.look) { const l = b.look; b.look = null; this.quiet(() => E.look(b, l)); }
    } B.trimDirty = true;
  }
  /** a house that had become an object of its own stands in its row again */
  back(b) { const B = this.G.bld, o = b.obj; if (o) { for (const m of [...o.children]) { m.removeFromParent(); m.geometry?.dispose(); } o.removeFromParent(); } b.obj = null; b.free = false; b.k = null; if (b.solid) { this.G.phys.dyn.delete(b.solid); b.solid = null; } B.moving?.delete(b); }
  /** orders about everything ("remove all trees"): l is the list of them, base what was changed one by one */
  orders(l, base) {
    const G = this.G, s = JSON.stringify(l); if (s === this.sig) return; this.sig = s; const old = this.oc, n = this.oc = new Map(), T = G.t10, mats = new Map(); let hide = false; const set = (id, f) => { const o = n.get(id) || {}; f(o); n.set(id, o); };
    for (const o of l) { const all = o.sp.k === 'any';
      if (o.o === 'wipe') { const whole = all || o.sp.any && !Object.keys(o.a || {}).length; if (o.sp.k === 'bld' && whole || all) hide = true; for (const [id, [, e]] of this.it) if (all || T.match({ ...e, gone: false }, o.sp, o.a)) set(id, q => { q.gone = 1; }); for (const [id, [b]] of this.bl) if (all || T.match({ ...b, gone: false }, o.sp, o.a)) set(id, q => { q.gone = 1; }); }
      else if (o.o === 'size') { const [kx, ky] = o.v; for (const [id, [, e, v]] of this.it) if (all || e.kind === o.sp.k) set(id, q => { if (kx === ky) q.s = clamp((q.s ?? v[6]) * ky, .02, 60); else q.sy = (q.sy ?? v[7] ?? 1) * ky; }); if (all || o.sp.k === 'bld') for (const [id, [, v]] of this.bl) set(id, q => { q.h = clamp((q.h ?? v[0]) * ky, 2.4, 1200); }); }
      else if (o.o === 'look') { const L = o.v; for (const t of Object.values(G.items.types)) { if (!all && t.kind !== o.sp.k) continue; if (t.kind === 'car' && L.color && !L.mat && !L.glow && !L.op) { for (const [id, [, e]] of this.it) if (e.kind === 'car') set(id, q => { q.c = L.color; }); continue; } for (const q of t.lods) mats.set(q.mat, L); } if (all || o.sp.k === 'bld') for (const k of WALLS) if (G.bld[k]) mats.set(G.bld[k], L); if (G.items.sT && (all || ['tree', 'bush'].includes(o.sp.k))) mats.set(G.items.sT.mesh.material, L); } }
    for (const M of this.mats?.keys() || []) if (!mats.has(M)) plain(M); for (const [M, L] of mats) { plain(M); setLook(M, L); } this.mats = mats; if (G.bld.noDraw !== hide && (hide || G.bld.noDraw)) { G.bld.group.visible = !hide; G.bld.noDraw = hide; G.shade?.touch(); }
    const ids = new Set([...old.keys(), ...n.keys()]), out = [], away = new Set(); for (const id of ids) { const e = G.items.all.get(id), c = { ...(n.get(id) || {}), ...(base(id) || {}) }; if (c.gone && this.it.has(id)) { if (e) { out.push(e); if (e.lit) this.lamps = 1; } } else if (JSON.stringify(old.get(id)) !== JSON.stringify(n.get(id))) away.add(id); } if (out.length) G.items.bulk(out, false); for (const id of away) this.put(id, base(id));
    if (!mats.size) for (const t of Object.values(G.items.types)) for (const q of t.lods) if (q.mat.userData.edit) plain(q.mat);
  }
  /** nothing changed by anybody */
  clean() {
    const G = this.G, I = G.items, E = G.edit; E.movers.clear(); this.oc = new Map(); this.sig = '[]'; for (const t of Object.values(I.types)) for (const q of t.lods) plain(q.mat); for (const k of WALLS) plain(G.bld[k]); plain(I.sT?.mesh.material); this.mats = null; G.bld.group.visible = true; G.bld.noDraw = false;
    for (const e of [...I.all.values()]) if (e.made) I.remove(e); const miss = []; for (const [id, [type, e0, v]] of this.it) { const e = I.all.get(id); if (!e) { const q = { ...e0, id, type, M: null, C: null }; ITEM.forEach((k, i) => { q[k] = v[i]; }); delete q.hidden; miss.push(q); if (q.lit) this.lamps = 1; } else if (ITEM.some((k, i) => e[k] !== v[i])) this.item(id, null); } if (miss.length) { I.bulk(miss, true); for (const e of miss) I.mx(e); }
    for (const b of [...G.bld.list]) if (b.made) this.drop(b); for (const [id, [b, v]] of this.bl) if (b.gone || b.free || HOUSE.some((k, i) => b[k] !== v[i])) this.house(id, null); E.base = {}; E.bulk = []; E.ords = []; E.stack.length = 0; E.redos.length = 0; G.shade?.touch(); this.tick();
  }
  /** a house that somebody made is taken out of the city */
  drop(b) { const B = this.G.bld; if (!b.gone) { b.gone = true; B.refresh(b); } if (b.free) this.back(b); for (const l of [B.list, B.chunks.get(b.ck)?.list]) { const i = l ? l.indexOf(b) : -1; if (i >= 0) l.splice(i, 1); } B.q?.delete(b); B.sW?.set(b, null); B.sR?.set(b, null); B.trimDirty = true; }
  tick() { if (this.lamps) { this.lamps = 0; this.G.edit.lampsSoon(); } if (this.wait.size) for (const w of [...this.wait]) { if (this.bl.get(w[0])?.[0].fall) continue; this.wait.delete(w); this.put(...w); } }
}
