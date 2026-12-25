// Hands the posed scene to the C++ film renderer (tools/film/rast) and gets finished layers back.
import * as THREE from 'three';
import { G } from './cine.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const B = { MAP: 1, NMAP: 2, OMAP: 4, EMAP: 8, SHEEN: 16, COAT: 32, SET: 64, SKIN: 128, HAIR: 256, CUT: 512, UNLIT: 1024, NOFOG: 2048, TWOSIDE: 4096, MIRROR: 8192 }, VCOL = 16384;
class Writer {
  constructor(n = 1 << 22) { this.alloc(n); this.o = 0; }
  alloc(n) { const b = new ArrayBuffer(n); if (this.b) new Uint8Array(b).set(new Uint8Array(this.b, 0, this.o)); this.b = b; this.u32 = new Uint32Array(b); this.f32 = new Float32Array(b); this.u16 = new Uint16Array(b); this.u8 = new Uint8Array(b); }
  need(k) { let n = this.b.byteLength; if (this.o + k <= n) return; while (this.o + k > n) n *= 2; this.alloc(n); }
  begin(op) { this.need(8); this.u32[this.o >> 2] = op; this.s = this.o + 4; this.o += 8; return this; }
  end() { this.o = (this.o + 3) & ~3; this.u32[this.s >> 2] = this.o - this.s - 4; return this; }
  u(...v) { this.need(v.length * 4); for (const x of v) { this.u32[this.o >> 2] = x; this.o += 4; } return this; }
  f(...v) { this.need(v.length * 4); for (const x of v) { this.f32[this.o >> 2] = x; this.o += 4; } return this; }
  fa(a) { this.need(a.length * 4); this.f32.set(a, this.o >> 2); this.o += a.length * 4; return this; }
  ua(a) { this.need(a.length * 4); this.u32.set(a, this.o >> 2); this.o += a.length * 4; return this; }
  ha(a) { this.need(a.length * 2 + 4); this.u16.set(a, this.o >> 1); this.o += (a.length * 2 + 3) & ~3; return this; }
  ba(a) { this.need(a.length + 4); this.u8.set(a, this.o); this.o += (a.length + 3) & ~3; return this; }
  take() { const r = new Uint8Array(this.b, 0, this.o).slice(); this.o = 0; return r; }
  give(n = 1 << 22) { const r = new Uint8Array(this.b, 0, this.o); this.b = null; this.o = 0; this.alloc(n); return r; } // hands over the memory itself, no copy
}
const floats = (a, k) => { if (a.array instanceof Float32Array && !a.isInterleavedBufferAttribute && a.itemSize === k) return a.array; const n = a.count, o = new Float32Array(n * k), g = ['getX', 'getY', 'getZ', 'getW']; for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) o[i * k + c] = c < a.itemSize ? a[g[c]](i) : 1; return o; };

export class Native {
  constructor(film, url) { this.film = film; this.url = url + '/p' + Math.random().toString(36).slice(2); this.res = new Writer(1 << 22); this.cmd = new Writer(1 << 22); this.n = 0; this.missing = new Set(); this.m4 = new THREE.Matrix4(); this.chain = Promise.resolve(); }
  id(o) { return (o._nid ??= ++this.n); }
  close() { return fetch(this.url.replace(/\/p([^/]*)$/, '/bye//p$1'), { method: 'POST' }).catch(() => 0); }
  // requests go out one after the other, so everything arrives in the order it was made
  post(b) { return (this.chain = this.chain.then(() => fetch(this.url, { method: 'POST', body: b })).then((r) => r.arrayBuffer())); }
  ship() { if (this.res.o > 1 << 24) this.post(this.res.give()); }
  // points, normals, colours ... sent once, and again only when they change
  geo(g, vcol, hair, skin) {
    const A = g.attributes, p = A.position, id = this.id(p), v = (p._nv ??= {}), R = this.res, list = [['position', 0, 3], ['normal', 1, 3], ['uv', 2, 2], ...(vcol ? [['color', 3, 4]] : []), ...(skin ? [['skinIndex', 4, 4], ['skinWeight', 5, 4]] : []), ...(hair ? [['aTan', 6, 3], ['aAux', 7, 3]] : []), ['bake', 8, 3]]; let bits = 0; const send = [];
    for (const [k, b, n] of list) { const a = A[k]; if (!a) continue; const ver = a.version ?? a.data?.version ?? 0; if (v[k] === ver + 1) continue; v[k] = ver + 1; bits |= 1 << b; send.push([a, b, n]); }
    if (bits) { R.begin(1).u(id, p.count, bits); for (const [a, b, n] of send) if (b === 4) R.ha(a.array); else R.fa(floats(a, n)); R.end(); this.ship(); } return id;
  }
  piece(g, gid) {
    const ix = g.index, dr = g.drawRange, key = `${gid}:${ix ? ix.version : -1}:${dr.start}:${Math.min(dr.count, 1e9)}`; if (g._np?.key === key) return g._np.id; const id = ++this.n; g._np = { key, id }; const n = ix ? ix.count : g.attributes.position.count, a = dr.start, z = Math.min(n, dr.start + dr.count), arr = ix ? ix.array.subarray(a, z) : Uint32Array.from({ length: z - a }, (_, i) => a + i); this.res.begin(2).u(id, gid, arr.length).ua(arr).end(); return id;
  }
  tex(t) {
    if (!t) return 0; const id = this.id(t); if (t._nv === t.version) return id; const im = t.image; if (!im) return 0; t._nv = t.version; const R = this.res, fl = (t.colorSpace === THREE.SRGBColorSpace ? 1 : 0) | (t.wrapS === THREE.ClampToEdgeWrapping ? 2 : 0) | (t.wrapT === THREE.ClampToEdgeWrapping ? 4 : 0) | (t.generateMipmaps && t.minFilter !== THREE.LinearFilter && t.minFilter !== THREE.NearestFilter ? 8 : 0);
    if (t.type === THREE.HalfFloatType) { const lv = t.mipmaps?.length ? t.mipmaps : [im]; R.begin(3).u(id, im.width, im.height, 1, fl, 1, lv.length); for (const l of lv) R.ha(l.data); R.end(); return id; }
    let d, w = im.width, h = im.height; if (im.data) d = new Uint8Array(im.data.buffer, im.data.byteOffset, w * h * 4); else { let c = im; if (!c.getContext) { c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(im, 0, 0); } d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data; }
    R.begin(3).u(id, w, h, 0, fl, t.anisotropy || 1, 1); R.need(w * h * 4 + 16); if (t.flipY) for (let y = 0; y < h; y++) R.u8.set(d.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), R.o + y * w * 4); else R.u8.set(d.subarray(0, w * h * 4), R.o); R.o += w * h * 4; R.end(); this.ship(); return id;
  }
  static can(m) { return m.isCine && !m.defines.BLEND && !m.defines.ATEST && !m.userData.o?.extra; }
  mat(m, icol) {
    let e = this.mats.get(m); if (e) { if (icol) e.icol = true; return e.id; } e = { id: this.id(m), m, icol }; this.mats.set(m, e); return e.id;
  }
  writeMats() {
    const R = this.cmd; R.begin(4).u(this.mats.size); R.need(this.mats.size * 288); for (const { id, m, icol } of this.mats.values()) {
      const U = m.uniforms, D = m.defines; let f = 0; for (const k in B) if (D[k]) f |= B[k]; if (m.vertexColors || icol) f |= VCOL; const map = D.MAP ? this.tex(U.uMap.value) : 0, nor = D.NMAP ? this.tex(U.uNor.value) : 0, orm = D.OMAP ? this.tex(U.uOrm.value) : 0, emi = D.EMAP ? this.tex(U.uEmi.value) : 0;
      const o = R.o >> 2, q = R.f32, z = R.u32; z[o] = id; z[o + 1] = f; z[o + 2] = m.side; z[o + 3] = map; z[o + 4] = nor; z[o + 5] = orm; z[o + 6] = emi; q[o + 7] = m.polygonOffset ? m.polygonOffsetFactor : 0; const p = o + 8; q.fill(0, p, p + 64); const c = (i, v) => { q[p + i] = v.r ?? v.x; q[p + i + 1] = v.g ?? v.y; q[p + i + 2] = v.b ?? v.z; };
      c(0, U.uBase.value); c(3, U.uEmis.value); q[p + 6] = U.uRough.value; q[p + 7] = U.uMetal.value; q[p + 8] = U.uCoat.value; q[p + 9] = U.uCoatR.value; q[p + 10] = U.uSpec.value; q[p + 11] = U.uOp.value; q[p + 12] = U.uEnvK.value; if (U.uSheen) c(13, U.uSheen.value); q[p + 16] = U.uNorK?.value ?? 1; q[p + 17] = U.uRep?.value.x ?? 1; q[p + 18] = U.uRep?.value.y ?? 1; q[p + 29] = U.uMirB?.value ?? 0;
      if (D.HAIR) { q[p + 19] = U.uHS.value.x; q[p + 20] = U.uHS.value.y; c(21, U.uHC.value); c(24, U.uSway.value); q[p + 27] = U.uT.value; q[p + 28] = U.uWind.value; } if (D.CUT) { U.uHole.value.forEach((h, i) => { q[p + 30 + i * 4] = h.x; q[p + 31 + i * 4] = h.y; q[p + 32 + i * 4] = h.z; q[p + 33 + i * 4] = h.w; }); const a = U.uMouth.value, b = U.uMouth2.value; q[p + 38] = a.x; q[p + 39] = a.y; q[p + 40] = a.z; q[p + 41] = a.w; q[p + 42] = b.x; q[p + 43] = b.y; } R.o += 288; }
    R.end();
  }
  // everything that can be seen (or that throws a shadow) at this moment
  collect(want, tag) {
    const draws = [], skels = new Map(); this.mats = new Map(); this.gl = { mask: 0, n: 0 }; const rec = (o) => {
      if (!o.visible) return; const lm = o.layers.mask; if ((o.isMesh || o.isPoints || o.isLine || o.isSprite)) { o.layers.mask = lm & ~tag.all; const m = o.material; if (Array.isArray(m) && (lm & want) && o.geometry.groups.length) { const parts = (o._np2 ??= o.geometry.groups.map((q) => { const g = new THREE.BufferGeometry(); g.attributes = o.geometry.attributes; g.index = o.geometry.index; g.setDrawRange(q.start, q.count); const x = new THREE.Mesh(g, m[q.materialIndex]); x.matrixAutoUpdate = false; return x; })); for (const x of parts) { x.matrixWorld = o.matrixWorld; x.layers.mask = lm & ~tag.all; rec(x); if (x.layers.mask & tag.all) o.layers.mask |= x.layers.mask & tag.all; } } else if ((lm & want) && m) {
        const cast = lm & ((1 << 5) | (1 << 9)), seen = lm & want & ~cast, ok = Native.can(m) || !seen || (m.visible === false); if (!ok || (m.isMeshBasicMaterial && seen)) { if (m.visible !== false) { let t = 0; if (seen & tag.bgL) t |= tag.bg; if (seen & tag.fgL) t |= tag.fg; if (seen & tag.neL) t |= tag.ne; o.layers.mask |= t; this.gl.mask |= t; this.gl.n++; } if (!cast) { for (const c of o.children) rec(c); return; } }
        if (o.isMesh && m.visible !== false && (ok || cast) && !(o.isInstancedMesh && !o.count)) {
          const g = o.geometry, D = m.defines ?? {}, vc = !!m.vertexColors, sk = o.isSkinnedMesh, gid = this.geo(g, vc, !!D.HAIR, sk), pid = this.piece(g, gid); let s = -1, q = -1;
          if (sk) { const S = o.skeleton, k = S; if (!skels.has(k)) skels.set(k, { i: skels.size, S, o }); s = skels.get(k).i; }
          if (o.isInstancedMesh) { const v = `${o.instanceMatrix.version}:${o.instanceColor?.version ?? -1}:${o.count}`; q = (o._ni ??= ++this.n); if (o._nk !== v) { o._nk = v; const n = o.count, ib = g.attributes.iBake; this.res.begin(5).u(q, n, (o.instanceColor ? 1 : 0) | (ib ? 2 : 0)).fa(o.instanceMatrix.array.subarray(0, n * 16)); if (o.instanceColor) this.res.fa(o.instanceColor.array.subarray(0, n * 3)); if (ib) this.res.fa(ib.array.subarray(0, n * 3)); this.res.end(); } }
          draws.push([o, pid, m.isCine ? this.mat(m, !!o.instanceColor) : this.mat(tag.plain, false), s, q, ok ? lm & 0x3ff : cast]); } } }
      for (const c of o.children) rec(c); };
    rec(this.film.scene); const C = this.cmd; this.writeMats();
    C.begin(11).u(skels.size); const T = this.m4; for (const { S, o } of skels.values()) { const n = S.bones.length, bm = o.bindMatrix, id = bm.elements.every((v, i) => v === (i % 5 ? 0 : 1)); C.u(n); C.need(n * 64); for (let i = 0; i < n; i++) { T.multiplyMatrices(S.bones[i].matrixWorld, S.boneInverses[i]); if (!id) T.multiply(bm); C.f32.set(T.elements, C.o >> 2); C.o += 64; } } C.end();
    C.begin(12).u(draws.length); C.need(draws.length * 92); for (const [o, pid, mid, s, q, lay] of draws) { const k = C.o >> 2, e = o.matrixWorld.elements; C.u32[k] = this.id(o); C.u32[k + 1] = pid; C.u32[k + 2] = mid; C.u32[k + 3] = s; C.u32[k + 4] = q; C.u32[k + 5] = lay; C.u32[k + 6] = o.matrixWorld.determinant() < 0 ? 1 : 0; C.f32.set(e, k + 7); C.o += 92; } C.end(); this.stats = { draws: draws.length, mats: this.mats.size };
  }
  globals(S, t, nd) {
    const C = this.cmd, v = (x) => [x.x ?? x.r, x.y ?? x.g, x.z ?? x.b]; const env = this.tex(G.uEnv.value); C.begin(10).u(env).f(...v(G.uKeyDir.value), ...v(G.uKeyCol.value)).fa(G.uKeyMat.value.elements).f(...v(G.uKeyB.value), G.uKeySet.value);
    for (const q of [G.uRimDir, G.uRimCol]) for (const x of q.value) C.f(...v(x)); C.f(...v(G.uFillDir.value), ...v(G.uFillCol.value)); for (const x of G.uSH.value) C.f(...v(x)); C.f(G.uEnvI.value, ...v(G.uAmbU.value), ...v(G.uAmbD.value)); { const q = G.uDomeC.value; C.f(q.x, q.y, q.z, q.w); } C.f(G.uAoSet.value, G.uAoChar.value, G.uNPL.value); for (const q of G.uPL.value) C.f(q.x, q.y, q.z, q.w); for (const q of G.uPC.value) C.f(...v(q));
    C.f(...v(G.uFogC.value), ...v(G.uFogP.value), G.uBakeI.value, ...v(G.uSetTint.value), G.uMirI.value, t, 8, nd); for (let i = 0; i < 16; i++) C.f(...(i < nd ? v(this.dd[i]) : [0, 1, 0])); for (let i = 0; i < 16; i++) C.fa(i < nd ? this.dm[i].elements : new Float32Array(16)); C.end();
  }
  view(slot, W, H, layers, occ, pass, clear, depth, weight, cam, mirror = false) { const vp = this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements, e = cam.matrixWorldInverse.elements, p = cam.position; this.cmd.begin(14).u(slot, W, H, layers, occ, pass ? 1 : 0, clear ? 1 : 0, depth ? 1 : 0, mirror ? 1 : 0).f(weight, cam.near).fa(vp).f(p.x, p.y, p.z, e[2], e[6], e[10], e[14]).end(); }
  flush() { const a = this.res.take(), b = this.cmd.take(), o = new Uint8Array(a.length + b.length); o.set(a); o.set(b, a.length); return this.post(o); }
}
