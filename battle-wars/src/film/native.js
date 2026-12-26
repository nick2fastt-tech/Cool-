// Hands the posed scene to the C++ film renderer (tools/film/rast) and gets finished layers back.
import * as THREE from 'three';
import { G } from './cine.js';
import { thin } from './pack.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const B = { MAP: 1, NMAP: 2, OMAP: 4, EMAP: 8, SHEEN: 16, COAT: 32, SET: 64, SKIN: 128, HAIR: 256, CUT: 512, UNLIT: 1024, NOFOG: 2048, TWOSIDE: 4096, MIRROR: 8192, BLEND: 32768 }, VCOL = 16384, ADDB = 65536, AMAP = 131072;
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
const I4_ = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const floats = (a, k) => { if (a.array instanceof Float32Array && !a.isInterleavedBufferAttribute && a.itemSize === k) return a.array; const n = a.count, o = new Float32Array(n * k), g = ['getX', 'getY', 'getZ', 'getW']; for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) o[i * k + c] = c < a.itemSize ? a[g[c]](i) : 1; return o; };

const ATT = [['position', 0, 3, 0], ['normal', 1, 3, 0], ['uv', 2, 2, 0], ['color', 3, 4, 1], ['skinIndex', 4, 4, 2], ['skinWeight', 5, 4, 2], ['aTan', 6, 3, 4], ['aAux', 7, 3, 4], ['bake', 8, 3, 0]];
export class Native {
  static I4 = I4_;
  constructor(film, url) { this.film = film; this.url = url + '/p' + Math.random().toString(36).slice(2); this.res = new Writer(1 << 22); this.cmd = new Writer(1 << 22); this.n = 0; this.bt = 0; this.missing = new Set(); this.m4 = new THREE.Matrix4(); this.chain = Promise.resolve(); }
  id(o) { return (o._nid ??= ++this.n); }
  close() { return fetch(this.url.replace(/\/p([^/]*)$/, '/bye//p$1'), { method: 'POST' }).catch(() => 0); }
  // requests go out one after the other, so everything arrives in the order it was made
  post(b) { return (this.chain = this.chain.then(() => fetch(this.url, { method: 'POST', body: b })).then((r) => r.arrayBuffer())); }
  ship() { if (this.res.o > 1 << 24) this.post(this.res.give()); }
  // points, normals, colours ... sent once, and again only when they change. The renderer throws the source data away as soon as
  // it has made its pieces from it; something that changes later is sent once more in full and then stays there.
  geo(g, vcol, hair, skin) {
    const A = g.attributes, p = A.position, id = this.id(p), v = (p._nv ??= {}), R = this.res, fl = (p._fl = (p._fl ?? 0) | (vcol ? 1 : 0) | (skin ? 2 : 0) | (hair ? 4 : 0)); let bits = 0, send = null;
    const pick = (all) => { for (const [k, b, n, f] of ATT) { if (f && !(fl & f)) continue; const a = A[k]; if (!a) continue; const ver = a.version ?? a.data?.version ?? 0; if (!all && v[k] === ver + 1) continue; v[k] = ver + 1; bits |= 1 << b; (send ??= []).push([a, b, n]); } };
    pick(false); if (!bits) return id; if (p._bt !== undefined && p._bt !== this.bt && !p._stay) { p._stay = true; send = null; bits = 0; pick(true); }
    p._bt = this.bt; if (send.some(([a]) => a.count && !(a.array ?? a.data?.array)?.length)) console.error('points were already handed over'); R.begin(1).u(id, p.count, bits | (p._stay ? 1 << 15 : 0)); for (const [a, b, n] of send) if (b === 4) R.ha(a.array); else R.fa(floats(a, n)); R.end(); this.ship(); return id;
  }
  // a further piece of something whose source data may be gone on the other side
  again(g) { const p = g.attributes.position; if (p._bt === this.bt || p._stay) return; p._stay = true; p._nv = {}; const f = p._fl; this.geo(g, f & 1, f & 4, f & 2); }
  piece(g, gid, keep = 0) {
    const ix = g.index, dr = g.drawRange, key = `${gid}:${ix ? ix.version : -1}:${dr.start}:${Math.min(dr.count, 1e9)}`; if (g._np?.key === key) return g._np.id; this.again(g); const id = ++this.n; g._np = { key, id }; const n = ix ? ix.count : g.attributes.position.count, a = dr.start, z = Math.min(n, dr.start + dr.count), arr = ix ? ix.array.subarray(a, z) : Uint32Array.from({ length: z - a }, (_, i) => a + i); this.res.begin(2).u(id, gid, arr.length, keep).ua(arr).end(); return id;
  }
  tex(t, alpha = false) {
    if (!t) return 0; const id = this.id(t); if (t._nv === t.version && (!alpha || t._na)) return id; const im = t.image; if (!im) return 0; t._nv = t.version; t._na ||= alpha; if (im._gone) console.error('a picture was already handed over'); const R = this.res, fl = (t._na ? 16 : 0) | (t.colorSpace === THREE.SRGBColorSpace ? 1 : 0) | (t.wrapS === THREE.ClampToEdgeWrapping ? 2 : 0) | (t.wrapT === THREE.ClampToEdgeWrapping ? 4 : 0) | (t.generateMipmaps && t.minFilter !== THREE.LinearFilter && t.minFilter !== THREE.NearestFilter ? 8 : 0);
    if (t.type === THREE.HalfFloatType) { const lv = t.mipmaps?.length ? t.mipmaps : [im]; R.begin(3).u(id, im.width, im.height, 1, fl, 1, lv.length); for (const l of lv) R.ha(l.data); R.end(); return id; }
    let d, w = im.width, h = im.height; if (im.data) d = new Uint8Array(im.data.buffer, im.data.byteOffset, w * h * 4); else { let c = im; if (!c.getContext) { c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(im, 0, 0); } d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data; }
    R.begin(3).u(id, w, h, 0, fl, t.anisotropy || 1, 1); R.need(w * h * 4 + 16); if (t.flipY) for (let y = 0; y < h; y++) R.u8.set(d.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), R.o + y * w * 4); else R.u8.set(d.subarray(0, w * h * 4), R.o); R.o += w * h * 4; R.end(); this.ship(); return id;
  }
  // everything a scene owns, handed over in small portions before the first picture. What the page does not need any more
  // (drawn pictures, hair and skin points) is let go, so that memory does not hold it all twice.
  async warm(scene) {
    const seen = new Set(), ms = [], ob = [], keep = new Set(), used = new Set(); scene.traverse((o) => { if (!o.isMesh || !o.geometry?.attributes?.position) return; for (const m of [].concat(o.material)) if (m && !seen.has(m)) { seen.add(m); ms.push(m); } if (![].concat(o.material).every((m) => Native.can(m)) || o.geometry.userData?.dyn || o.userData?.dyn) return; if (!seen.has(o.geometry)) { seen.add(o.geometry); ob.push(o); } });
    const pour = async () => { if (this.res.o > 1 << 22) this.post(this.res.give()); await this.chain; }, tx = (t, al = false) => { if (!t) return; this.tex(t, al); if (t.image?.getContext) used.add(t.image); };
    for (const m of ms) { const U = m.uniforms, D = m.defines ?? {}; if (!U || !Native.can(m)) { for (const q of [...Object.values(m), ...Object.values(U ?? {}).map((x) => x?.value)]) if (q?.isTexture) keep.add(q.image); continue; } if (m.userData.fx) tx(U.t?.value, true); else { if (D.MAP) tx(U.uMap.value, !!D.BLEND); if (D.NMAP) tx(U.uNor.value); if (D.OMAP) tx(U.uOrm.value); if (D.EMAP) tx(U.uEmi.value); } if (this.res.o > 1 << 23) await pour(); }
    for (const c of used) if (!keep.has(c)) { c.width = c.height = 1; c._gone = true; } Native.freed = (Native.freed ?? 0) + used.size;
    for (const o of ob) { const g = o.geometry, m = [].concat(o.material)[0], hair = !!m.defines?.HAIR, sk = o.isSkinnedMesh, gid = this.geo(g, !!m.vertexColors, hair, sk); if (!Array.isArray(o.material)) this.piece(g, gid, Native.glass(m) ? 1 : 0); if (!sk && !o.isInstancedMesh && !Array.isArray(o.material) && !Native.glass(m)) this.castPiece(o, g, gid); if (this.res.o > 1 << 23) await pour(); if (hair && !sk && !o.userData.lods && !Array.isArray(o.material) && g.attributes.position.count > 2000) { if (!g.boundingSphere) g.computeBoundingSphere(); for (const k in g.attributes) { const a = g.attributes[k]; if (a.isBufferAttribute && a.array.length) a.array = new a.array.constructor(0); } if (g.index) g.index.array = new g.index.array.constructor(0); } }
    await pour(); globalThis.gc?.();
  }
  static can(m) { return (m.isCine && !m.defines.ATEST && !m.userData.o?.extra) || m.userData.fx > 0; }
  static glass(m) { return m.userData.fx > 0 || !!m.defines?.BLEND; }
  mat(m, icol) {
    let e = this.mats.get(m); if (e) { if (icol) e.icol = true; return e.id; } e = { id: this.id(m), m, icol }; this.mats.set(m, e); return e.id;
  }
  writeMats() {
    const R = this.cmd; R.begin(4).u(this.mats.size); R.need(this.mats.size * 288); for (const { id, m, icol } of this.mats.values()) {
      if (m.userData.fx) { const U = m.uniforms, o = R.o >> 2, q = R.f32, z = R.u32, p = o + 8, c = U.uC?.value, map = U.t ? this.tex(U.t.value, true) : 0; z[o] = id; z[o + 1] = (B.TWOSIDE | (map ? AMAP : 0) | (m.userData.fx << 20)) >>> 0; z[o + 2] = 2; z[o + 3] = map; z[o + 4] = z[o + 5] = z[o + 6] = 0; q[o + 7] = 0; q.fill(0, p, p + 64); if (c) { q[p] = c.r; q[p + 1] = c.g; q[p + 2] = c.b; } q[p + 3] = U.uT?.value ?? 0; q[p + 4] = U.uA?.value ?? 1; q[p + 5] = U.uL?.value ?? 0; q[p + 6] = m.userData.stripe ?? 0; R.o += 288; continue; }
      const U = m.uniforms, D = m.defines; let f = 0; for (const k in B) if (D[k]) f |= B[k]; if (m.vertexColors || icol) f |= VCOL; if (D.BLEND) { if (m.userData.o?.add) f |= ADDB; if (D.MAP) f |= AMAP; } const map = D.MAP ? this.tex(U.uMap.value, !!D.BLEND) : 0, nor = D.NMAP ? this.tex(U.uNor.value) : 0, orm = D.OMAP ? this.tex(U.uOrm.value) : 0, emi = D.EMAP ? this.tex(U.uEmi.value) : 0;
      const o = R.o >> 2, q = R.f32, z = R.u32; z[o] = id; z[o + 1] = f; z[o + 2] = m.side; z[o + 3] = map; z[o + 4] = nor; z[o + 5] = orm; z[o + 6] = emi; q[o + 7] = m.polygonOffset ? m.polygonOffsetFactor : 0; const p = o + 8; q.fill(0, p, p + 64); const c = (i, v) => { q[p + i] = v.r ?? v.x; q[p + i + 1] = v.g ?? v.y; q[p + i + 2] = v.b ?? v.z; };
      c(0, U.uBase.value); c(3, U.uEmis.value); q[p + 6] = U.uRough.value; q[p + 7] = U.uMetal.value; q[p + 8] = U.uCoat.value; q[p + 9] = U.uCoatR.value; q[p + 10] = U.uSpec.value; q[p + 11] = U.uOp.value; q[p + 12] = U.uEnvK.value; if (U.uSheen) c(13, U.uSheen.value); q[p + 16] = U.uNorK?.value ?? 1; q[p + 17] = U.uRep?.value.x ?? 1; q[p + 18] = U.uRep?.value.y ?? 1; q[p + 29] = U.uMirB?.value ?? 0;
      if (D.HAIR) { q[p + 19] = U.uHS.value.x; q[p + 20] = U.uHS.value.y; c(21, U.uHC.value); c(24, U.uSway.value); q[p + 27] = U.uT.value; q[p + 28] = U.uWind.value; } if (D.CUT) { U.uHole.value.forEach((h, i) => { q[p + 30 + i * 4] = h.x; q[p + 31 + i * 4] = h.y; q[p + 32 + i * 4] = h.z; q[p + 33 + i * 4] = h.w; }); const a = U.uMouth.value, b = U.uMouth2.value; q[p + 38] = a.x; q[p + 39] = a.y; q[p + 40] = a.z; q[p + 41] = a.w; q[p + 42] = b.x; q[p + 43] = b.y; } R.o += 288; }
    R.end();
  }
  // big props throw shadows with a much simpler copy of themselves (4 mm off at most)
  castPiece(o, g, gid) {
    if (g._ncp !== undefined) return g._ncp; const ix = g.index, n = ix ? Math.min(ix.count, g.drawRange.count) : 0; if (n < 9000 || !(g.attributes.position.array instanceof Float32Array) || o.userData.dyn) return (g._ncp = 0); const e = o.matrixWorld.elements, sc = Math.hypot(e[0], e[1], e[2]) || 1, a = thin(new Uint32Array(ix.array.subarray(g.drawRange.start, g.drawRange.start + n)), g.attributes.position.array, 0.004 / sc, true); if (a.length > n * 0.7) return (g._ncp = 0); this.again(g); const id = ++this.n; this.res.begin(2).u(id, gid, a.length, 0).ua(a).end(); return (g._ncp = id);
  }
  // sparks, smoke, flames and glows: squares that always face the camera
  sprites(o, m) {
    const g = o.geometry, A = g.attributes, U = m.uniforms, e = o.matrixWorld.elements, C = this.res, [r, u] = this.face, id = (o._ns ??= ++this.n); let n = 1, w;
    if (A.aP) { n = Math.min(g.instanceCount, A.aP.count); if (!n) return 0; w = new Float32Array(n * 12); const a = A.aP.array, c = A.aC?.array, s = A.aS?.array, [ex, ey, ez] = this.eye, [fx, fy, fz] = this.fwd; for (let i = 0; i < n; i++) { const x = a[i * 4], y = a[i * 4 + 1], z = a[i * 4 + 2], k = i * 12, X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14]; w[k] = X; w[k + 1] = Y; w[k + 2] = Z; if (c) { w[k + 3] = w[k + 4] = a[i * 4 + 3]; w[k + 6] = c[i * 4]; w[k + 7] = c[i * 4 + 1]; w[k + 8] = c[i * 4 + 2]; w[k + 9] = c[i * 4 + 3]; w[k + 10] = x * 17 + z * 9; } else { const d = (X - ex) * fx + (Y - ey) * fy + (Z - ez) * fz, q = Math.min(1, Math.max(0, (d - 3) / 13)), p = Math.min(1, Math.max(0, (150 - d) / 80)); w[k + 3] = s[i] * 0.85; w[k + 4] = s[i] * 0.5; w[k + 6] = w[k + 7] = w[k + 8] = 1; w[k + 9] = a[i * 4 + 3] * q * q * (3 - 2 * q) * p * p * (3 - 2 * p); } } }
    else { w = new Float32Array(12); w[0] = e[12]; w[1] = e[13]; w[2] = e[14]; if (U.uSz) { w[3] = U.uSz.value.x / 2; w[4] = U.uSz.value.y / 2; w[5] = U.uRot.value; } else w[3] = w[4] = U.uR.value; w[6] = w[7] = w[8] = w[9] = 1; }
    C.begin(6).u(id, n, A.aC ? 1 : 0).f(...r, ...u).fa(w).end(); return id;
  }
  ribbon(o) { const g = o.geometry, A = g.attributes, n = Math.min(g.drawRange.count, g.index.count); if (!n || n === Infinity) return 0; const nv = Math.min(A.position.count, Math.ceil(n / 84) * 30), id = (o._ns ??= ++this.n); this.res.begin(7).u(id, nv, n).fa(A.position.array.subarray(0, nv * 3)).fa(A.aC.array.subarray(0, nv * 4)).ua(g.index.array.subarray(0, n)).end(); return id; }
  // everything that can be seen (or that throws a shadow) at this moment
  collect(want, tag) {
    const draws = [], glass = [], skels = new Map(), I4 = Native.I4; { const e = tag.cam.matrixWorld.elements; this.face = [[e[0], e[1], e[2]], [e[4], e[5], e[6]]]; this.fwd = [-e[8], -e[9], -e[10]]; this.eye = [e[12], e[13], e[14]]; } this.mats = new Map(); this.gl = { mask: 0, n: 0 }; const rec = (o) => {
      if (!o.visible) return; const lm = o.layers.mask; if ((o.isMesh || o.isPoints || o.isLine || o.isSprite)) { o.layers.mask = lm & ~tag.all; const m = o.material; if (Array.isArray(m) && (lm & want) && o.geometry.groups.length) { const parts = (o._np2 ??= o.geometry.groups.map((q) => { const g = new THREE.BufferGeometry(); g.attributes = o.geometry.attributes; g.index = o.geometry.index; g.setDrawRange(q.start, q.count); const x = new THREE.Mesh(g, m[q.materialIndex]); x.matrixAutoUpdate = false; return x; })); for (const x of parts) { x.matrixWorld = o.matrixWorld; x.layers.mask = lm & ~tag.all; rec(x); if (x.layers.mask & tag.all) o.layers.mask |= x.layers.mask & tag.all; } } else if ((lm & want) && m) {
        const cast = lm & ((1 << 5) | (1 << 9)), seen = lm & want & ~cast, ok = Native.can(m) || !seen || (m.visible === false); if (!ok || (m.isMeshBasicMaterial && seen)) { if (m.visible !== false) { let t = 0; if (seen & tag.bgL) t |= tag.bg; if (seen & tag.fgL) t |= tag.fg; if (seen & tag.neL) t |= tag.ne; o.layers.mask |= t; this.gl.mask |= t; this.gl.n++; } if (!cast) { for (const c of o.children) rec(c); return; } }
        if (o.isMesh && m.visible !== false && (ok || cast) && !(o.isInstancedMesh && !o.count)) {
          const fxk = m.userData.fx; if (fxk && (o.geometry.attributes.aP || m.userData.bb || fxk === 11)) { const pid = fxk === 11 ? this.ribbon(o) : this.sprites(o, m); if (pid) glass.push([o, pid, this.mat(m, false), -1, -1, lm & 0x3ff & ~cast, fxk === 11 ? null : I4]); for (const c of o.children) rec(c); return; }
          const g = o.geometry, D = m.defines ?? {}, vc = !!m.vertexColors, sk = o.isSkinnedMesh, gid = this.geo(g, vc, !!D.HAIR, sk), pid = this.piece(g, gid, ok && Native.glass(m) ? 1 : 0); let s = -1, q = -1, lay0 = 0;
          if (sk) { const S = o.skeleton, k = S; if (!skels.has(k)) skels.set(k, { i: skels.size, S, o }); s = skels.get(k).i; }
          if (o.isInstancedMesh) { const v = `${o.instanceMatrix.version}:${o.instanceColor?.version ?? -1}:${o.count}`; q = (o._ni ??= ++this.n); if (o._nk !== v) { o._nk = v; const n = o.count, ib = g.attributes.iBake; this.res.begin(5).u(q, n, (o.instanceColor ? 1 : 0) | (ib ? 2 : 0)).fa(o.instanceMatrix.array.subarray(0, n * 16)); if (o.instanceColor) this.res.fa(o.instanceColor.array.subarray(0, n * 3)); if (ib) this.res.fa(ib.array.subarray(0, n * 3)); this.res.end(); } }
          if (ok && !sk && q < 0 && (lm & cast) && !Native.glass(m)) { const cp = this.castPiece(o, g, gid); if (cp) { draws.push([o, cp, this.mat(tag.plain, false), -1, -1, lm & cast, undefined, (o._nc ??= ++this.n)]); lay0 = cast; } } const gl = ok && Native.glass(m), dr = [o, pid, m.isCine || (ok && fxk) ? this.mat(m, !!o.instanceColor) : this.mat(tag.plain, false), s, q, (gl ? lm & 0x3ff & ~cast : ok ? lm & 0x3ff : cast) & ~lay0]; (gl ? glass : draws).push(dr); } } }
      for (const c of o.children) rec(c); };
    rec(this.film.scene); const dist = (o) => { const e = o.matrixWorld.elements, q = this.eye; let c = o.geometry.boundingSphere?.center, x = e[12], y = e[13], z = e[14]; if (c && !o._ns) { x += e[0] * c.x + e[4] * c.y + e[8] * c.z; y += e[1] * c.x + e[5] * c.y + e[9] * c.z; z += e[2] * c.x + e[6] * c.y + e[10] * c.z; } return (x - q[0]) * this.fwd[0] + (y - q[1]) * this.fwd[1] + (z - q[2]) * this.fwd[2]; }; glass.forEach((d, i) => { d.r = d[0].renderOrder; d.z = dist(d[0]); d.i = i; }); glass.sort((a, b) => a.r - b.r || b.z - a.z || a.i - b.i); draws.push(...glass); const C = this.cmd; this.writeMats();
    C.begin(11).u(skels.size); const T = this.m4; for (const { S, o } of skels.values()) { const n = S.bones.length, bm = o.bindMatrix, id = bm.elements.every((v, i) => v === (i % 5 ? 0 : 1)); C.u(n); C.need(n * 64); for (let i = 0; i < n; i++) { T.multiplyMatrices(S.bones[i].matrixWorld, S.boneInverses[i]); if (!id) T.multiply(bm); C.f32.set(T.elements, C.o >> 2); C.o += 64; } } C.end();
    C.begin(12).u(draws.length); C.need(draws.length * 92); for (const [o, pid, mid, s, q, lay, mx, nid] of draws) { const k = C.o >> 2, e = mx ?? o.matrixWorld.elements; C.u32[k] = nid ?? this.id(o); C.u32[k + 1] = pid; C.u32[k + 2] = mid; C.u32[k + 3] = s; C.u32[k + 4] = q; C.u32[k + 5] = lay; C.u32[k + 6] = !mx && o.matrixWorld.determinant() < 0 ? 1 : 0; C.f32.set(e, k + 7); C.o += 92; } C.end(); this.stats = { draws: draws.length, mats: this.mats.size };
  }
  globals(S, t, nd) {
    const C = this.cmd, v = (x) => [x.x ?? x.r, x.y ?? x.g, x.z ?? x.b]; const env = this.tex(G.uEnv.value); C.begin(10).u(env).f(...v(G.uKeyDir.value), ...v(G.uKeyCol.value)).fa(G.uKeyMat.value.elements).f(...v(G.uKeyB.value), G.uKeySet.value);
    for (const q of [G.uRimDir, G.uRimCol]) for (const x of q.value) C.f(...v(x)); C.f(...v(G.uFillDir.value), ...v(G.uFillCol.value)); for (const x of G.uSH.value) C.f(...v(x)); C.f(G.uEnvI.value, ...v(G.uAmbU.value), ...v(G.uAmbD.value)); { const q = G.uDomeC.value; C.f(q.x, q.y, q.z, q.w); } C.f(G.uAoSet.value, G.uAoChar.value, G.uNPL.value); for (const q of G.uPL.value) C.f(q.x, q.y, q.z, q.w); for (const q of G.uPC.value) C.f(...v(q));
    C.f(...v(G.uFogC.value), ...v(G.uFogP.value), G.uBakeI.value, ...v(G.uSetTint.value), G.uMirI.value, t, 8, nd); for (let i = 0; i < 16; i++) C.f(...(i < nd ? v(this.dd[i]) : [0, 1, 0])); for (let i = 0; i < 16; i++) C.fa(i < nd ? this.dm[i].elements : new Float32Array(16)); C.end();
  }
  view(slot, W, H, layers, occ, pass, clear, depth, weight, cam, mirror = false) { const vp = this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements, e = cam.matrixWorldInverse.elements, p = cam.position; this.cmd.begin(14).u(slot, W, H, layers, occ, pass ? 1 : 0, clear ? 1 : 0, depth ? 1 : 0, mirror ? 1 : 0).f(weight, cam.near).fa(vp).f(p.x, p.y, p.z, e[2], e[6], e[10], e[14]).end(); }
  flush() { this.bt++; const a = this.res.take(), b = this.cmd.take(), o = new Uint8Array(a.length + b.length); o.set(a); o.set(b, a.length); return this.post(o); }
}
