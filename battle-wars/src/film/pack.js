// Packs a finished character (100+ loose parts on joints) into a few skinned pieces: one per material, plus one light
// piece that only throws shadows. Each piece has three detail levels, so far-away characters cost very little.
import * as THREE from 'three';
import { toCine } from './cine.js';
import { L } from './engine.js';
import { MeshoptSimplifier as MS } from 'meshopt';
await MS.ready;

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// grid-shaped meshes (lofts, faces, spheres) can drop every 2nd / 4th row and column just by using a shorter index list
function gridOf(g) {
  if (g.userData.grid !== undefined) return g.userData.grid; g.userData.grid = null; const uv = g.attributes.uv, n = g.attributes.position.count; if (!uv || !g.index) return null;
  const T = g.type, p = g.parameters; if ((T === 'SphereGeometry' || T === 'PlaneGeometry') && g.index.count === (p.widthSegments * p.heightSegments) * 6) return (g.userData.grid = [p.widthSegments, p.heightSegments]);
  if (T !== 'BufferGeometry') return null;
  // row length: the first later vertex with the same u as vertex 0
  const u0 = uv.getX(0), v0 = uv.getY(0), v1 = uv.getY(1); let c = 0; if (Math.abs(v1 - v0) < 1e-6) { for (let i = 2; i < Math.min(n, 400); i++) if (Math.abs(uv.getX(i) - u0) < 1e-6) { c = i; break; } } else { for (let i = 2; i < Math.min(n, 400); i++) if (Math.abs(uv.getY(i) - v0) < 1e-6) { c = i; break; } }
  if (c < 4 || n % c) return null; const r = n / c; if (r < 3 || g.index.count !== (c - 1) * (r - 1) * 6) return null; return (g.userData.grid = [c - 1, r - 1]);
}
function thinIndex(g, st) {
  const q = gridOf(g), ix = g.index; if (!q || st < 1.2) return ix.array; const [nu, nv] = q, W = nu + 1, pick = (n, s) => { const m = Math.max(3, Math.ceil(n / s)), o = []; for (let i = 0; i <= m; i++) o.push(Math.round(i / m * n)); return [...new Set(o)]; }, us = pick(nu, st), vs = pick(nv, st), o = [];
  const co = (i) => [i % W, Math.floor(i / W)], [a0, b0, c0] = [co(ix.getX(0)), co(ix.getX(1)), co(ix.getX(2))], flip = (b0[0] - a0[0]) * (c0[1] - a0[1]) - (b0[1] - a0[1]) * (c0[0] - a0[0]) < 0; // keep the original facing
  for (let i = 0; i < vs.length - 1; i++) for (let j = 0; j < us.length - 1; j++) { const a = vs[i] * W + us[j], b = vs[i] * W + us[j + 1], c = vs[i + 1] * W + us[j], d = vs[i + 1] * W + us[j + 1]; if (flip) o.push(a, c, b, b, c, d); else o.push(a, b, c, b, d, c); }
  return o;
}
// fewer triangles wherever the eye cannot tell: err is how far (in metres) the surface may move
export function thin(ix, pos, err, sloppy = false) {
  const a = ix instanceof Uint32Array ? ix : new Uint32Array(ix); if (a.length < 90 || !err) return a;
  const [r] = MS.simplify(a, pos, 3, 0, err, sloppy ? ['ErrorAbsolute', 'Prune', 'Permissive'] : ['ErrorAbsolute', 'Prune']); return r.length ? r : a;
}
const isHair = (m) => !!(m.material.userData?.U?.uSway || m.material.userData?.o?.hair);

export const ERR = [0.00012, 0.00045, 0.0011, 0.0024, 0.007]; // detail levels: close-up, shoulders, waist-up, full body, far away
export function packActor(root, o = {}) {
  root.updateMatrixWorld(true); const bones = [], bi = new Map(), inv = [], idx = (b) => { if (!bi.has(b)) { bi.set(b, bones.length); bones.push(b); inv.push(b.matrixWorld.clone().invert()); } return bi.get(b); };
  const groups = new Map(), shadow = [], keep = []; let all = [];
  root.traverse((m) => { if (m.isMesh) { all.push(m); if (!m.geometry.attributes.normal) m.geometry.computeVertexNormals(); } });
  for (const m of all) {
    const dyn = m.userData.dyn || m.userData.morph || m.userData.set || isHair(m) || m.material.transparent || m.isInstancedMesh || !m.geometry.index || m.material.isShaderMaterial && !m.material.isCine;
    if (dyn) { keep.push(m); continue; } if (!groups.has(m.material)) groups.set(m.material, []); groups.get(m.material).push(m);
  }
  const p = V3(), n = V3(), Nm = new THREE.Matrix3();
  const build = (list, steps, light, errs, sloppy) => {
    let nv = 0, hasUv = false, hasCol = false; for (const m of list) { nv += m.geometry.attributes.position.count; if (m.geometry.attributes.uv) hasUv = true; if (m.geometry.attributes.color && m.material.vertexColors) hasCol = true; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = hasUv && !light ? new Float32Array(nv * 2) : null, col = hasCol && !light ? new Float32Array(nv * 3).fill(1) : null, si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4), lods = steps.map(() => []); let vo = 0;
    for (const m of list) {
      const g = m.geometry, A = g.attributes, c = A.position.count, sk = m.isSkinnedMesh, M = m.matrixWorld, own = sk ? m.skeleton.bones.map(idx) : [idx(m)]; Nm.getNormalMatrix(M);
      for (let i = 0; i < c; i++) {
        p.fromBufferAttribute(A.position, i).applyMatrix4(M); n.fromBufferAttribute(A.normal, i).applyMatrix3(Nm).normalize(); const k = vo + i, k3 = k * 3, k4 = k * 4; pos[k3] = p.x; pos[k3 + 1] = p.y; pos[k3 + 2] = p.z; nor[k3] = n.x; nor[k3 + 1] = n.y; nor[k3 + 2] = n.z;
        if (uv && A.uv) { uv[k * 2] = A.uv.getX(i); uv[k * 2 + 1] = A.uv.getY(i); } if (col && A.color && m.material.vertexColors) { col[k3] = A.color.getX(i); col[k3 + 1] = A.color.getY(i); col[k3 + 2] = A.color.getZ(i); }
        if (sk) for (let q = 0; q < 4; q++) { sw[k4 + q] = A.skinWeight.array[i * 4 + q]; si[k4 + q] = own[A.skinIndex.array[i * 4 + q]] ?? own[0]; } else { sw[k4] = 1; si[k4] = own[0]; }
      }
      const mir = M.determinant() < 0; steps.forEach((st, q) => { const a = thinIndex(g, st), dst = lods[q]; for (let i = 0; i < a.length; i += 3) if (mir) dst.push(a[i] + vo, a[i + 2] + vo, a[i + 1] + vo); else dst.push(a[i] + vo, a[i + 1] + vo, a[i + 2] + vo); });
      vo += c;
    }
    const at = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 3), skinIndex: new THREE.Uint16BufferAttribute(si, 4), skinWeight: new THREE.BufferAttribute(sw, 4) }; if (uv) at.uv = new THREE.BufferAttribute(uv, 2); if (col) at.color = new THREE.BufferAttribute(col, 3);
    const src = new Uint32Array(lods[0]); return errs.map((e, q) => { let g = null; return () => { if (g) return g; const l = thin(src, pos, e, sloppy?.[q]); g = new THREE.BufferGeometry(); for (const k in at) g.setAttribute(k, at[k]); g.setIndex(new THREE.BufferAttribute(nv > 65535 ? new Uint32Array(l) : new Uint16Array(l), 1)); return g; }; }); // made only when that distance is really used
  };
  const made = []; for (const [mat, list] of groups) { made.push([build(list, [1], false, ERR), toCine(mat)]); for (const m of list) if (m.castShadow && !m.userData.noCast) shadow.push(m); }
  for (const m of keep) if (m.castShadow && m.userData.morph) shadow.push(m); // the face at rest is close enough for shadows
  const [sKey, sDome] = build(shadow, [2], true, [0.0035, 0.012], [true, true]), skel = new THREE.Skeleton(bones, inv), holder = new THREE.Group(); holder.name = 'pack:' + root.name;
  const add = (gs, mat, layer) => { const s = new THREE.SkinnedMesh(gs[gs.length - 1](), mat); s.frustumCulled = false; s.bind(skel, new THREE.Matrix4()); s.layers.set(layer); s.userData.lods = gs; holder.add(s); return s; };
  const packs = made.map(([gs, mat]) => add(gs, mat, L.FG)), cast = add([sKey], new THREE.MeshBasicMaterial(), L.CAST), castD = add([sDome], new THREE.MeshBasicMaterial(), L.CASTD);
  for (const [, list] of groups) for (const m of list) m.layers.mask = 0; // originals stay as invisible bones
  for (const m of keep) {
    m.material = toCine(m.material); m.castShadow = false; m.frustumCulled = false; const g = m.geometry;
    if (isHair(m) && g.userData.lod) { const c = [g]; m.userData.pick = (k) => (c[k] ??= g.userData.lod(...[null, [0.5, 5, 1.5], [0.3, 4, 2], [0.17, 3, 2.7], [0.08, 2, 4.2]][k])); }
    else if (g.index && !m.isInstancedMesh && gridOf(g) && g.index.count > 900) { const c = [g]; m.userData.pick = (k) => { if (!c[k]) { const h = new THREE.BufferGeometry(); h.attributes = g.attributes; h.setIndex(new THREE.BufferAttribute(new Uint32Array(thinIndex(g, [1, 1.5, 2, 3, 5][k])), 1)); c[k] = h; } return c[k]; }; }
  }
  const parts = [...packs, ...keep], P = { holder, parts, keep, packs, cast, castD, skel, bones, lod: -1, layer: -1,
    setLod(k) { if (P.lod === k) return; P.lod = k; for (const m of packs) m.geometry = m.userData.lods[k](); for (const m of keep) if (m.userData.pick) m.geometry = m.userData.pick(k); },
    setLayer(l) { if (P.layer === l) return; P.layer = l; for (const m of parts) m.layers.set(l); },
    show(v) { holder.visible = v; root.visible = v; } };
  P.setLayer(L.FG); return P;
}
