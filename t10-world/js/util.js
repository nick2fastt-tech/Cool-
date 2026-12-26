import * as THREE from 'three';
export { THREE };
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const damp = (a, b, k, dt) => lerp(b, a, Math.exp(-k * dt));
export const TAU = Math.PI * 2;
export const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
export function rng(seed) {                                    // fast, well-mixed seeded generator
  let a = (seed ^ 0x9e3779b9) >>> 0, b = Math.imul(seed + 0x7f4a7c15, 0x85ebca6b) >>> 0;
  const f = () => { a |= 0; a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; b = Math.imul(b ^ b >>> 13, 0x5bd1e995); return ((t ^ t >>> 14 ^ b) >>> 0) / 4294967296; };
  f(); f(); f.range = (x, y) => x + (y - x) * f(); f.int = n => Math.floor(f() * n); f.pick = l => l[Math.floor(f() * l.length)];
  f.gauss = () => Math.sqrt(-2 * Math.log(1 - f())) * Math.cos(TAU * f()); return f;
}
export const hash = (x, y = 0) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export const BASE = new URL('../assets/', import.meta.url).href;
export const prog = { total: 0, done: 0, on: null };
/** made by tools/make_web.py: there the 3D data travels as text */
const PACK = document.documentElement.dataset.pack !== undefined;
/** downloads one file; a bad connection gets four chances */
export async function pull(path, type, o) {
  if (PACK && /\.(bin|glb)$/.test(path)) { const l = await pull(path + '.json', 'json', o), z = new Blob(l.map(t => { const s = atob(t), b = new Uint8Array(s.length); for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i); return b; })); return new Response(z.stream().pipeThrough(new DecompressionStream('gzip')))[type](); }
  for (let i = 0; ; i++) { try { const r = await fetch(BASE + path, o); if (!r.ok) throw new Error(path + ' ' + r.status); return await r[type](); } catch (e) { if (i > 2) throw e; await new Promise(f => setTimeout(f, 500 * 3 ** i)); } }
}
export async function get(path, type = 'arrayBuffer') { prog.total++; const d = await pull(path, type); prog.done++; prog.on?.(prog.done / prog.total); return d; }
const BC = new Map();
/** fetches a picture before anybody needs it */
export const ahead = path => { if (!BC.has(path)) BC.set(path, pull(path, 'blob', { priority: 'low' }).catch(() => { BC.delete(path); })); return BC.get(path); };
const TC = new Map(); let ANISO = 4, MAXT = 4096;
export const texSettings = (aniso, max) => { ANISO = aniso; MAXT = max; };
export function tex(path, { srgb = true, repeat = false, max = MAXT, small = null } = {}) {
  const k = path + srgb + repeat; if (TC.has(k)) return TC.get(k);
  const t = new THREE.Texture(); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = ANISO; t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; TC.set(k, t);
  t.ready = (async () => {
    const b = await BC.get(path) || await pull(path, 'blob'); if (small) { const q = await small(b, max); if (q) { Object.assign(t, { isCompressedTexture: true, format: THREE.RGBA_ETC2_EAC_Format, generateMipmaps: false, mipmaps: q, image: { width: q[0].width, height: q[0].height } }); t.needsUpdate = true; return t; } } let im = await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const s = Math.max(im.width, im.height); if (s > max) im = await createImageBitmap(b, { resizeWidth: im.width * max / s, resizeHeight: im.height * max / s, resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    t.image = im; t.needsUpdate = true; return t;
  })(); t.ready.catch(e => console.warn('texture', path, e)); return t;
}
/** all pictures that have arrived */
export const textures = () => [...TC.values()].filter(t => t.image);
/** resolves when every texture asked for so far is there (or after ms) */
export const texReady = ms => Promise.race([Promise.allSettled([...TC.values()].map(t => t.ready)), new Promise(f => setTimeout(f, ms))]);
/** growable geometry builder */
export class Geo {
  constructor(extra = {}) { this.p = []; this.n = []; this.uv = []; this.i = []; this.c = []; this.x = {}; this.size = extra; for (const k in extra) this.x[k] = []; }
  get count() { return this.p.length / 3; }
  v(x, y, z, nx, ny, nz, u = 0, v = 0, c = null) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.uv.push(u, v); if (c) this.c.push(c[0], c[1], c[2]); return this.p.length / 3 - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  build() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.c.length) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); for (const k in this.x) g.setAttribute(k, new THREE.Float32BufferAttribute(this.x[k], this.size[k])); g.setIndex(this.i); return g;
  }
}
/** merge simple geometries (non-skinned) with an optional matrix and colour each */
export function merge(list) {
  let nv = 0, ni = 0; for (const { g } of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const p = new Float32Array(nv * 3), n = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), c = new Float32Array(nv * 3), ix = new Uint32Array(ni), v = V3(), nm = new THREE.Matrix3(); let o = 0, q = 0;
  for (const { g, m, color } of list) {
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color; if (m) nm.getNormalMatrix(m); const cc = color ? new THREE.Color(color) : null;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); if (m) v.applyMatrix4(m); v.toArray(p, (o + i) * 3); v.fromBufferAttribute(N, i); if (m) v.applyMatrix3(nm).normalize(); v.toArray(n, (o + i) * 3); if (U) { uv[(o + i) * 2] = U.getX(i); uv[(o + i) * 2 + 1] = U.getY(i); }
      const k = (o + i) * 3; c[k] = (C ? C.getX(i) : 1) * (cc ? cc.r : 1); c[k + 1] = (C ? C.getY(i) : 1) * (cc ? cc.g : 1); c[k + 2] = (C ? C.getZ(i) : 1) * (cc ? cc.b : 1);
    }
    const flip = m && m.determinant() < 0; if (g.index) for (let i = 0; i < g.index.count; i++) ix[q + i] = g.index.getX(i) + o; else for (let i = 0; i < P.count; i++) ix[q + i] = i + o;
    const cnt = g.index ? g.index.count : P.count; if (flip) for (let i = 0; i < cnt; i += 3) { const t = ix[q + i]; ix[q + i] = ix[q + i + 1]; ix[q + i + 1] = t; } q += cnt; o += P.count;
  }
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.BufferAttribute(p, 3)); r.setAttribute('normal', new THREE.BufferAttribute(n, 3)); r.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); r.setAttribute('color', new THREE.BufferAttribute(c, 3)); r.setIndex(new THREE.BufferAttribute(ix, 1)); return r;
}
export const mat4 = (x = 0, y = 0, z = 0, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) => new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V3(sx, sy, sz));
