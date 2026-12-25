// Builds a film set: collects parts, merges them by material, and gives every point its share of lamp light and bounced
// light, worked out once by tools/film/bake.cpp and kept on disk.
import * as THREE from 'three';
import { L } from './engine.js';
import { loft, tube } from '../hd/geo.js';
import { MODE } from './mats.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), P = Math.PI;
// box with rounded edges and evenly spaced points (so light can change across a face); uv in metres
export function rbox(w, h, d, r = 0.012, te = 0.3, bv = 2) {
  r = Math.min(r, w / 2.01, h / 2.01, d / 2.01); const H = [w / 2, h / 2, d / 2], pos = [], nor = [], uv = [], ix = [];
  const axis = (len) => { const n = Math.max(1, Math.ceil((len - 2 * r) / te)), o = []; for (let i = 0; i <= bv; i++) o.push([-len / 2 + r, -Math.tan((1 - i / bv) * P / 4)]); for (let i = 1; i < n; i++) o.push([-len / 2 + r + (len - 2 * r) * i / n, 0]); for (let i = 0; i <= bv; i++) o.push([len / 2 - r, Math.tan(i / bv * P / 4)]); return o; };
  for (let f = 0; f < 6; f++) { const a = f >> 1, s = f & 1 ? -1 : 1, b = (a + 1) % 3, c = (a + 2) % 3, A = axis(H[b] * 2), B = axis(H[c] * 2), base = pos.length / 3; for (const [cc, tc] of B) for (const [bb, tb] of A) { const n = [0, 0, 0]; n[a] = s; n[b] = tb; n[c] = tc; const l = Math.hypot(...n); const p = [0, 0, 0]; p[a] = s * (H[a] - r) + n[a] / l * r; p[b] = bb + n[b] / l * r; p[c] = cc + n[c] / l * r; pos.push(...p); nor.push(n[0] / l, n[1] / l, n[2] / l); uv.push(...(a === 1 ? [p[0], -p[2]] : a === 0 ? [-s * p[2], p[1]] : [s * p[0], p[1]])); } const W = A.length; for (let j = 0; j < B.length - 1; j++) for (let i = 0; i < W - 1; i++) { const q = base + j * W + i; if (s > 0) ix.push(q, q + 1, q + W, q + 1, q + W + 1, q + W); else ix.push(q, q + W, q + 1, q + 1, q + W, q + W + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.userData.metres = true; return g;
}
export function plane(w, d, te = 0.2) { const nx = Math.max(1, Math.round(w / te)), nz = Math.max(1, Math.round(d / te)), g = new THREE.PlaneGeometry(w, d, nx, nz); const uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i), p.getY(i)); g.userData.metres = true; return g; }
export const cyl = (r0, r1, h, seg = 24, rows = 1, o = {}) => { const g = new THREE.CylinderGeometry(r0, r1, h, seg, rows, !!o.open, o.a0 ?? 0, o.a1 ?? P * 2), uv = g.attributes.uv, p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < uv.count; i++) if (Math.abs(n.getY(i)) < 0.9) uv.setXY(i, uv.getX(i) * P * 2 * Math.max(r0, r1), p.getY(i)); else uv.setXY(i, p.getX(i), p.getZ(i)); g.userData.metres = true; return g; };
export const lathe = (pts, seg = 28) => { { const q = [[0, pts[0][1]], ...pts, [0, pts[pts.length - 1][1]]]; let a = 0; for (let i = 0; i < q.length; i++) { const u = q[i], v = q[(i + 1) % q.length]; a += u[0] * v[1] - v[0] * u[1]; } if (a < 0) pts = [...pts].reverse(); } const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg); g.computeVertexNormals(); return g; };
export const ball = (r, a = 20, b = 14) => new THREE.SphereGeometry(r, a, b);

const GHOST = new THREE.MeshBasicMaterial(); GHOST.userData = { ghost: true, size: 1, alb: new THREE.Color(0.5, 0.5, 0.5) };
export class SetB {
  constructor(name) { this.name = name; this.g = new THREE.Group(); this.g.name = name; this.parts = []; this.insts = []; this.lamps = []; this.sky = { u: [0, 0, 0], d: [0, 0, 0], em: 1.5 }; this.rays = 48; this.bounces = 3; this.stack = [new THREE.Matrix4()]; this.boxes = []; this.occN = 0; }
  // everything added inside fn is placed relative to this position
  at(x, y, z, ry = 0, fn, s = 1) { const M = new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(Array.isArray(ry) ? ry : [0, ry, 0]), 'YXZ')), V3(s, s, s)); this.stack.push(this.stack[this.stack.length - 1].clone().multiply(M)); fn(); this.stack.pop(); return this; }
  add(geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], sc = 1, o = {}) { const M = new THREE.Matrix4().compose(V3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'YXZ')), Array.isArray(sc) ? V3(...sc) : V3(sc, sc, sc)); M.premultiply(this.stack[this.stack.length - 1]); this.parts.push({ geo, mat, M, o: { ...this.def, ...o } }); return this; }
  box(w, h, d, mat, pos, rot, o = {}) { return this.add(rbox(w, h, d, o.r ?? 0.012, o.te ?? 0.35), mat, pos, rot, 1, o); }
  // blocks light but is never drawn
  block(geo, pos, rot = [0, 0, 0], sc = 1) { return this.add(geo, GHOST, pos, rot, sc); }
  // lamps: ball { p, c, i, r, range }, panel { p, u, v }, sun { dir }, spot { p, aim, in, out }
  lamp(o) { const M = this.stack[this.stack.length - 1], w = (a) => V3(...a).applyMatrix4(M), dv = (a) => V3(...a).transformDirection(M).multiplyScalar(Math.hypot(...a) * M.getMaxScaleOnAxis()); this.lamps.push({ type: o.type ?? 0, p: o.type === 2 ? V3(...o.p).normalize() : w(o.p), u: o.u ? dv(o.u) : V3(), v: o.type === 3 ? V3(o.v[0], o.v[1], 0) : o.v ? dv(o.v) : V3(), c: new THREE.Color(o.c).multiplyScalar(o.i), r: o.r ?? 0.05, range: o.range ?? 12 }); return this; }
  // many copies of one small thing; list of { p, r, s, c }
  many(geo, mat, list, o = {}) { const M0 = this.stack[this.stack.length - 1]; this.insts.push({ geo, mat, o, list: list.map((q) => ({ M: new THREE.Matrix4().compose(V3(...q.p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(q.r ?? [0, 0, 0]), 'YXZ')), Array.isArray(q.s) ? V3(...q.s) : V3(q.s ?? 1, q.s ?? 1, q.s ?? 1)).premultiply(M0), c: q.c })) }); return this; }
  async finish(scene, o = {}) {
    const groups = new Map(), p = V3(), n = V3(), Nm = new THREE.Matrix3();
    for (const q of this.parts) { const lay = q.o.occ ? L.OCC : L.SET, key = q.mat.uuid + lay + (q.o.mir ? 'm' : '') + (q.o.tag ?? ''); if (!groups.has(key)) groups.set(key, { mat: q.mat, lay, mir: q.o.mir, tag: q.o.tag, list: [] }); groups.get(key).list.push(q); }
    let nv = 0, nt = 0; const mats = [], mi = (m) => { let i = mats.indexOf(m); if (i < 0) i = mats.push(m) - 1; return i; };
    for (const g of groups.values()) { g.nv = g.nt = 0; for (const q of g.list) { if (!q.geo.index) q.geo.setIndex([...Array(q.geo.attributes.position.count).keys()]); g.nv += q.geo.attributes.position.count; g.nt += q.geo.index.count / 3; } nv += g.nv; nt += g.nt; }
    let ni = 0; for (const s of this.insts) ni += s.list.length; const NV = nv + ni * 6, BP = new Float32Array(NV * 3), BN = new Float32Array(NV * 3), BM = new Int32Array(NV), BI = new Int32Array(nt * 3), BF = new Int32Array(nt); let vo = 0, to = 0; const meshes = [];
    for (const g of groups.values()) {
      const pos = new Float32Array(g.nv * 3), nor = new Float32Array(g.nv * 3), uv = new Float32Array(g.nv * 2), idx = new Uint32Array(g.nt * 3), hasC = g.mat.vertexColors, col = hasC ? new Float32Array(g.nv * 3).fill(1) : null, sz = g.mat.userData.size ?? 1; let v = 0, t = 0; const id = mi(g.mat);
      for (const q of g.list) {
        const a = q.geo.attributes, c = a.position.count; Nm.getNormalMatrix(q.M); const mir = q.M.determinant() < 0, us = q.geo.userData.metres && sz ? 1 / sz : 1, uo = q.o.uo ?? [0, 0], ur = q.o.uvr; if (!a.normal) q.geo.computeVertexNormals();
        for (let i = 0; i < c; i++) { p.fromBufferAttribute(a.position, i).applyMatrix4(q.M); n.fromBufferAttribute(a.normal, i).applyMatrix3(Nm).normalize(); const k = (v + i) * 3; pos[k] = p.x; pos[k + 1] = p.y; pos[k + 2] = p.z; nor[k] = n.x; nor[k + 1] = n.y; nor[k + 2] = n.z; if (a.uv) { let x = a.uv.getX(i), y = a.uv.getY(i); if (ur) [x, y] = [y, x]; uv[(v + i) * 2] = x * us + uo[0]; uv[(v + i) * 2 + 1] = y * us + uo[1]; } if (hasC) { if (a.color) { col[k] = a.color.getX(i); col[k + 1] = a.color.getY(i); col[k + 2] = a.color.getZ(i); } if (q.o.c) { const cc = q._c ??= new THREE.Color(q.o.c); col[k] *= cc.r; col[k + 1] *= cc.g; col[k + 2] *= cc.b; } } }
        const ix = q.geo.index.array, fl = (q.o.noBlock ? 1 : 0) | (g.mat.side === THREE.DoubleSide ? 2 : 0); for (let i = 0; i < ix.length; i += 3) { idx[t * 3] = v + ix[i]; idx[t * 3 + 1] = v + ix[i + (mir ? 2 : 1)]; idx[t * 3 + 2] = v + ix[i + (mir ? 1 : 2)]; BF[to + t] = fl; t++; } v += c;
      }
      BP.set(pos, vo * 3); BN.set(nor, vo * 3); BM.fill(id, vo, vo + g.nv); for (let i = 0; i < idx.length; i++) BI[to * 3 + i] = idx[i] + vo;
      if (g.mat.userData.ghost) { vo += g.nv; to += g.nt; continue; }
      const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.BufferAttribute(pos, 3)); ge.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); ge.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); if (col) ge.setAttribute('color', new THREE.BufferAttribute(col, 3)); ge.setIndex(g.nv > 65535 ? new THREE.BufferAttribute(idx, 1) : new THREE.BufferAttribute(new Uint16Array(idx), 1));
      const m = new THREE.Mesh(ge, g.mat); m.layers.set(g.lay); if (g.mir) m.layers.enable(L.MIR); m.name = this.name + ':' + (g.tag ?? ''); m.userData.at = vo; m.matrixAutoUpdate = false; meshes.push(m); this.g.add(m); vo += g.nv; to += g.nt; if (g.lay === L.OCC) this.occN++;
    }
    const six = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]; for (const s of this.insts) { s.at = vo; for (const q of s.list) { p.setFromMatrixPosition(q.M); for (const d of six) { const k = vo * 3; BP[k] = p.x + d[0] * (s.o.pr ?? 0.03); BP[k + 1] = p.y + d[1] * (s.o.pr ?? 0.03); BP[k + 2] = p.z + d[2] * (s.o.pr ?? 0.03); BN[k] = d[0]; BN[k + 1] = d[1]; BN[k + 2] = d[2]; vo++; } } }
    if (!mats.length) mats.push({ userData: {} });
    // hand the set to the light calculator (or get the stored answer)
    const head = new Int32Array([NV, nt, this.lamps.length, mats.length, this.rays, this.bounces, 0, 0]), sky = new Float32Array([...this.sky.u, ...this.sky.d, this.sky.em, 0]), alb = new Float32Array(mats.length * 3), emi = new Float32Array(mats.length * 3); mats.forEach((m, i) => { const a = m.userData.alb ?? new THREE.Color(0.4, 0.4, 0.4), e = m.userData.emi; alb.set([Math.min(0.88, a.r), Math.min(0.88, a.g), Math.min(0.88, a.b)], i * 3); if (e) emi.set([e.r, e.g, e.b], i * 3); });
    const lf = new Float32Array(this.lamps.length * 16); this.lamps.forEach((l, i) => lf.set([l.type, l.p.x, l.p.y, l.p.z, l.u.x, l.u.y, l.u.z, l.v.x, l.v.y, l.v.z, l.c.r, l.c.g, l.c.b, l.r, l.range, 0], i * 16));
    const blob = new Blob([head, sky, BP, BN, BM, BI, BF, alb, emi, lf]), res = await fetch('/bake?name=' + this.name, { method: 'POST', body: blob }); if (!res.ok) throw new Error('light calculation failed for ' + this.name + ': ' + (await res.text())); const E = new Float32Array(await res.arrayBuffer()); this.E = E;
    for (const m of meshes) { const c = m.geometry.attributes.position.count; m.geometry.setAttribute('bake', new THREE.BufferAttribute(E.slice(m.userData.at * 3, (m.userData.at + c) * 3), 3)); }
    for (const s of this.insts) { const im = new THREE.InstancedMesh(s.geo, s.mat, s.list.length), b = new Float32Array(s.list.length * 3); s.list.forEach((q, i) => { im.setMatrixAt(i, q.M); if (q.c != null) im.setColorAt(i, new THREE.Color(q.c)); for (let k = 0; k < 6; k++) for (let c = 0; c < 3; c++) b[i * 3 + c] += E[(s.at + i * 6 + k) * 3 + c] / 6; }); s.geo = im.geometry = s.geo.clone(); im.geometry.setAttribute('iBake', new THREE.InstancedBufferAttribute(b, 3)); im.frustumCulled = false; im.layers.set(s.o.occ ? L.OCC : L.SET); if (s.o.mir) im.layers.enable(L.MIR); im.name = this.name + ':' + (s.o.tag ?? 'many'); s.mesh = im; this.g.add(im); }
    this.stats = { points: NV, triangles: nt, meshes: meshes.length }; this.meshes = meshes; if (scene) scene.add(this.g); this.parts = []; return this;
  }
  tag(name) { return this.g.children.filter((m) => m.name === this.name + ':' + name); }
}
// something that moves: built with the same tools as a set, returned as one group. Its parts throw shadows on people and floors.
export function prop(fn, o = {}) {
  const was = MODE.set; MODE.set = false; const s = new SetB('prop'), g = new THREE.Group(); let r; try { r = fn(s, g); } finally { MODE.set = was; } const by = new Map(), p = V3(), n = V3(), Nm = new THREE.Matrix3();
  for (const q of s.parts) { if (q.mat.userData.ghost) continue; const k = q.mat.uuid + (q.o.tag ?? ''); if (!by.has(k)) by.set(k, { mat: q.mat, tag: q.o.tag, list: [] }); by.get(k).list.push(q); }
  for (const { mat, tag, list } of by.values()) { const pos = [], nor = [], uv = [], col = [], ix = [], hc = mat.vertexColors; for (const q of list) { const G = q.geo, a = G.attributes, c = a.position.count, b = pos.length / 3; if (!a.normal) G.computeVertexNormals(); Nm.getNormalMatrix(q.M); const us = G.userData.metres && mat.userData.size ? 1 / mat.userData.size : 1, mir = q.M.determinant() < 0; for (let i = 0; i < c; i++) { p.fromBufferAttribute(a.position, i).applyMatrix4(q.M); n.fromBufferAttribute(a.normal, i).applyMatrix3(Nm).normalize(); pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push((a.uv?.getX(i) ?? 0) * us, (a.uv?.getY(i) ?? 0) * us); if (hc) col.push(a.color?.getX(i) ?? 1, a.color?.getY(i) ?? 1, a.color?.getZ(i) ?? 1); } const I = G.index ? G.index.array : [...Array(c).keys()]; for (let i = 0; i < I.length; i += 3) ix.push(b + I[i], b + I[i + (mir ? 2 : 1)], b + I[i + (mir ? 1 : 2)]); } const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); if (hc) ge.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); ge.setIndex(ix); const m = new THREE.Mesh(ge, mat); m.name = tag ?? ''; m.frustumCulled = false; g.add(m); }
  for (const q of s.insts) { const im = new THREE.InstancedMesh(q.geo, q.mat, q.list.length); q.list.forEach((e, i) => { im.setMatrixAt(i, e.M); if (e.c != null) im.setColorAt(i, new THREE.Color(e.c)); }); im.frustumCulled = false; g.add(im); }
  g.userData.r = r; layer(g, o.layer ?? L.FG, o.cast ?? true); return g;
}
export function layer(o, l, cast = true) { o.traverse((m) => { if (m.isLight) return; m.layers.set(l); if (cast && !m.material?.transparent) { m.layers.enable(L.CAST); m.layers.enable(L.CASTD); } }); return o; }
export { loft, tube };
