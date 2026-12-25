// HD toolkit: smooth lofts, strand hair / fur, painted suit textures with real relief, skin and hair shading.
import * as THREE from 'three';
import { reliefMap, rng, clamp, lerp, smoothstep } from '../util.js';

// smooth surface directions, several times faster than the general version (faces are re-shaped for every moment)
const slowNormals = THREE.BufferGeometry.prototype.computeVertexNormals;
THREE.BufferGeometry.prototype.computeVertexNormals = function quickNormals() {
  const P_ = this.attributes.position, ix = this.index; if (!ix || !(P_?.array instanceof Float32Array) || P_.isInterleavedBufferAttribute || P_.itemSize !== 3) return slowNormals.call(this);
  let N_ = this.attributes.normal; if (!N_ || N_.count !== P_.count || !(N_.array instanceof Float32Array) || N_.isInterleavedBufferAttribute) { N_ = new THREE.BufferAttribute(new Float32Array(P_.count * 3), 3); this.setAttribute('normal', N_); }
  const p = P_.array, n = N_.array, q = ix.array; n.fill(0); for (let i = 0; i < q.length; i += 3) { const a = q[i] * 3, b = q[i + 1] * 3, c = q[i + 2] * 3, bx = p[b], by = p[b + 1], bz = p[b + 2], ux = p[c] - bx, uy = p[c + 1] - by, uz = p[c + 2] - bz, vx = p[a] - bx, vy = p[a + 1] - by, vz = p[a + 2] - bz, x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; n[a] += x; n[a + 1] += y; n[a + 2] += z; n[b] += x; n[b + 1] += y; n[b + 2] += z; n[c] += x; n[c + 1] += y; n[c + 2] += z; }
  for (let i = 0; i < n.length; i += 3) { const l = Math.sqrt(n[i] * n[i] + n[i + 1] * n[i + 1] + n[i + 2] * n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; } N_.needsUpdate = true;
};
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const P = Math.PI;

// smooth curve through [x, value] points
export function curve(pts) {
  return (x) => {
    if (x <= pts[0][0]) return pts[0][1];
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, a] = pts[i], [x1, b] = pts[i + 1];
      if (x <= x1) {
        const h = x1 - x0, k = (x - x0) / h;
        const m0 = i > 0 ? (b - pts[i - 1][1]) / (x1 - pts[i - 1][0]) : (b - a) / h;
        const m1 = i < pts.length - 2 ? (pts[i + 2][1] - a) / (pts[i + 2][0] - x0) : (b - a) / h;
        const k2 = k * k, k3 = k2 * k;
        return (2 * k3 - 3 * k2 + 1) * a + (k3 - 2 * k2 + k) * h * m0 + (-2 * k3 + 3 * k2) * b + (k3 - k2) * h * m1;
      }
    }
    return pts[pts.length - 1][1];
  };
}

// closed body of revolution with a super-ellipse cross-section. rings: { y, rx, rz, n?, cx?, cz? } from first to last.
// u runs around (0.5 = front, +z), v runs from the first ring (0) to the last (1).
export function loft(rings, o = {}) {
  const { seg = 64, rows = 40, height = null, disp = 0, caps = true, fn = null, arc = [0, 1] } = o;
  const ks = rings.map((r, i) => i / (rings.length - 1));
  const C = (key, d) => curve(rings.map((r, i) => [ks[i], r[key] ?? d]));
  const Y = C('y', 0), RX = C('rx', 0.1), RZ = C('rz', 0.1), N = C('n', 2), CX = C('cx', 0), CZ = C('cz', 0);
  const pos = [], uv = [], idx = [];
  const row = (v, shrink = 1) => {
    const e = 2 / N(v);
    for (let j = 0; j <= seg; j++) {
      const u = lerp(arc[0], arc[1], j / seg), a = (u - 0.5) * P * 2;
      const s = Math.sin(a), c = Math.cos(a);
      let rx = RX(v), rz = RZ(v);
      if (height) { const h = height(((u % 1) + 1) % 1, v) * disp; rx += h; rz += h; }
      let x = Math.sign(s) * Math.pow(Math.abs(s), e) * rx * shrink + CX(v), z = Math.sign(c) * Math.pow(Math.abs(c), e) * rz * shrink + CZ(v), y = Y(v);
      if (fn) [x, y, z] = fn(x, y, z, u, v);
      pos.push(x, y, z); uv.push(u, v);
    }
  };
  if (caps) row(0, 0.001);
  for (let i = 0; i <= rows; i++) row(i / rows);
  if (caps) row(1, 0.001);
  const R = pos.length / 3 / (seg + 1);
  const up = Y(1) > Y(0);
  for (let i = 0; i < R - 1; i++) for (let j = 0; j < seg; j++) {
    const a = i * (seg + 1) + j, b = a + seg + 1;
    if (up) idx.push(a, a + 1, b, a + 1, b + 1, b); else idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); weldSeam(g, seg, R);
  return g;
}
function weldSeam(g, seg, rows) {
  const n = g.attributes.normal;
  for (let i = 0; i < rows; i++) {
    const a = i * (seg + 1), b = a + seg;
    const pa = g.attributes.position;
    if (Math.hypot(pa.getX(a) - pa.getX(b), pa.getY(a) - pa.getY(b), pa.getZ(a) - pa.getZ(b)) > 1e-5) continue;
    const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1;
    n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l);
  }
}

// tube along points with radius function; flat squashes it along the reference direction
export function tube(pts, rad, o = {}) {
  const { segs = 24, radial = 12, flat = 1, ref = V3(0, 1, 0), closed = false } = o;
  const c = new THREE.CatmullRomCurve3(pts, closed, 'centripetal');
  const pos = [], uv = [], idx = [], p = V3(), T = V3(), s = V3(), n = V3();
  let ps = null;
  for (let i = 0; i <= segs; i++) {
    const u = i / segs; c.getPointAt(u, p); c.getTangentAt(u, T);
    s.crossVectors(T, ref); if (s.lengthSq() < 1e-6) s.copy(ps ?? V3(1, 0, 0)); s.normalize();
    if (ps && s.dot(ps) < 0) s.negate(); ps = s.clone();
    n.crossVectors(s, T).normalize();
    const r = typeof rad === 'function' ? rad(u) : rad;
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * P * 2, cx = Math.cos(a) * r, cy = Math.sin(a) * r * flat;
      pos.push(p.x + s.x * cx + n.x * cy, p.y + s.y * cx + n.y * cy, p.z + s.z * cx + n.z * cy); uv.push(u, j / radial);
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) { const a = i * (radial + 1) + j, b = a + radial + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export function merge(list) {
  // merge non-indexed or indexed geometries with the same attributes
  let vc = 0, ic = 0; const names = Object.keys(list[0].attributes);
  for (const g of list) { vc += g.attributes.position.count; ic += g.index ? g.index.count : g.attributes.position.count; }
  const out = new THREE.BufferGeometry(), idx = new Uint32Array(ic);
  for (const nm of names) { const sz = list[0].attributes[nm].itemSize, arr = new Float32Array(vc * sz); let o = 0; for (const g of list) { arr.set(g.attributes[nm].array, o); o += g.attributes[nm].array.length; } out.setAttribute(nm, new THREE.BufferAttribute(arr, sz)); }
  let vo = 0, io = 0;
  for (const g of list) { const n = g.attributes.position.count; if (g.index) for (let i = 0; i < g.index.count; i++) idx[io++] = g.index.getX(i) + vo; else for (let i = 0; i < n; i++) idx[io++] = i + vo; vo += n; }
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

// ------------------------------------------------------------------ painted parts
// One painter = colour, relief (height), glow and (clearcoat, roughness, metalness) canvases for a body part.
export class Painter {
  constructor(w, h, base = {}) {
    this.w = w; this.h = h;
    const mkc = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', { willReadFrequently: true }); };
    this.c = mkc(); this.z = mkc(); this.e = mkc(); this.m = mkc();
    this.c.fillStyle = base.color ?? '#101a44'; this.c.fillRect(0, 0, w, h);
    this.z.fillStyle = grey(base.height ?? 0.3); this.z.fillRect(0, 0, w, h);
    this.e.fillStyle = '#000'; this.e.fillRect(0, 0, w, h);
    this.m.fillStyle = orm(base.coat ?? 0, base.rough ?? 0.7, base.metal ?? 0); this.m.fillRect(0, 0, w, h);
  }
  // path: function(ctx) in 0..1 coordinates (u right, v up)
  _path(ctx, fn) { ctx.save(); ctx.translate(0, this.h); ctx.scale(this.w, -this.h); ctx.beginPath(); fn(ctx); ctx.restore(); }
  fabric(kind = 'hex', amt = 0.5, scale = 1) {
    const { w, h, c, z } = this;
    const s = 9 * scale;
    z.save(); z.globalAlpha = amt; z.lineWidth = 1.3; z.strokeStyle = '#000';
    c.save(); c.globalAlpha = 0.28 * amt; c.lineWidth = 1.2; c.strokeStyle = '#000';
    if (kind === 'hex') {
      for (let y = 0, r = 0; y < h + s; y += s * 0.87, r++) for (let x = (r % 2) * s / 2; x < w + s; x += s) for (const q of [z, c]) {
        q.beginPath(); for (let k = 0; k < 6; k++) { const a = k * P / 3 + P / 6; q[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * s * 0.54, y + Math.sin(a) * s * 0.54); } q.closePath(); q.stroke();
      }
    } else if (kind === 'wool') {
      const R = rng(9);
      for (let i = 0; i < w * h / 26; i++) { const x = R() * w, y = R() * h, a = R() * P, l = 3 + R() * 6; const g = R() > 0.5 ? '#fff' : '#000'; z.strokeStyle = g; z.globalAlpha = amt * 0.35; z.beginPath(); z.moveTo(x, y); z.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); z.stroke(); c.strokeStyle = g; c.globalAlpha = amt * 0.07; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); }
    } else { // twill
      for (let d = -h; d < w; d += 5 * scale) { z.beginPath(); z.moveTo(d, h); z.lineTo(d + h, 0); z.stroke(); c.beginPath(); c.moveTo(d, h); c.lineTo(d + h, 0); c.stroke(); }
    }
    z.restore(); c.restore();
    return this;
  }
  // raised (or sunken) panel with a soft bevel, a dark gap around it and its own finish
  panel(fn, o = {}) {
    const { color, height = 0.7, bevel = 5, coat = 0.8, rough = 0.32, metal = 0.25, gap = 6, shade = true, glow = null } = o;
    const { c, z, m, e } = this;
    if (gap) { for (const [q, st, a] of [[z, '#000', 0.55], [c, '#000', 0.6]]) { q.save(); q.globalAlpha = a; q.strokeStyle = st; q.lineJoin = 'round'; q.lineWidth = gap * 2; q.filter = 'blur(2px)'; this._path(q, fn); q.stroke(); q.restore(); } }
    z.save(); z.fillStyle = grey(height); this._path(z, fn); z.fill(); z.restore();
    if (bevel) { z.save(); z.globalAlpha = 0.85; z.strokeStyle = grey(Math.max(0, height - 0.28)); z.lineWidth = bevel * 1.5; z.filter = `blur(${bevel * 0.55}px)`; this._path(z, fn); z.clip(); this._path(z, fn); z.stroke(); z.restore(); }
    if (color) {
      c.save(); c.fillStyle = color; this._path(c, fn); c.fill();
      if (shade) { this._path(c, fn); c.clip(); c.filter = `blur(${bevel * 1.6}px)`; c.globalAlpha = 0.4; c.strokeStyle = '#000'; c.lineWidth = bevel * 3; this._path(c, fn); c.stroke(); c.filter = 'none'; c.globalAlpha = 0.5; c.strokeStyle = '#fff'; c.lineWidth = 1.6; this._path(c, fn); c.stroke(); }
      c.restore();
    }
    m.save(); m.fillStyle = orm(coat, rough, metal); this._path(m, fn); m.fill(); m.restore();
    e.save(); e.fillStyle = glow ?? '#000'; this._path(e, fn); e.fill(); e.restore();
    return this;
  }
  // glowing light strip set into a groove
  light(fn, width, color, o = {}) {
    const { c, z, e, m } = this;
    for (const [q, st, lw, bl, al] of [[z, grey(0.1), width * 2.4, 2, 1], [c, '#05070f', width * 2.6, 1, 1], [z, grey(o.height ?? 0.45), width, 1, 1], [c, color, width, 0, 1], [m, orm(0.6, 0.25, 0), width * 2.4, 0, 1], [e, color, width * 3.4, width * 1.1, 0.22], [e, color, width, 0.6, 1]]) {
      q.save(); q.globalAlpha = al; q.strokeStyle = st; q.lineWidth = lw; q.lineCap = 'round'; q.lineJoin = 'round'; if (bl) q.filter = `blur(${bl}px)`; this._path(q, fn); q.stroke(); q.restore();
    }
    return this;
  }
  seam(fn, o = {}) {
    const { c, z } = this;
    for (const [q, a] of [[z, 0.8], [c, 0.55]]) { q.save(); q.globalAlpha = a; q.strokeStyle = '#000'; q.lineWidth = o.width ?? 2.5; q.filter = 'blur(0.6px)'; this._path(q, fn); q.stroke(); q.restore(); }
    if (o.stitch) for (const [q, st] of [[z, '#fff'], [c, o.stitch]]) { q.save(); q.globalAlpha = 0.7; q.strokeStyle = st; q.lineWidth = 1.6; q.setLineDash([6, 5]); q.translate(0, 5); this._path(q, fn); q.stroke(); q.restore(); }
    return this;
  }
  bolt(u, v, r = 5) { return this.panel((q) => q.ellipse(u, v, r / this.w, r / this.h, 0, 0, 7), { color: '#9aa4b8', height: 0.8, bevel: 2, gap: 2, coat: 0.3, rough: 0.3, metal: 0.9 }); }
  image(draw) { for (const q of [this.c, this.e]) { q.save(); draw(q, q === this.e); q.restore(); } return this; }
  heightFn() {
    const s = document.createElement('canvas'); s.width = 256; s.height = 256; const x = s.getContext('2d'); x.filter = 'blur(1.2px)'; x.drawImage(this.z.canvas, 0, 0, 256, 256);
    const d = x.getImageData(0, 0, 256, 256).data;
    return (u, v) => { const px = clamp(u) * 255, py = (1 - clamp(v)) * 255, x0 = Math.floor(px), y0 = Math.floor(py), fx = px - x0, fy = py - y0, x1 = Math.min(255, x0 + 1), y1 = Math.min(255, y0 + 1); const q = (a, b) => d[(b * 256 + a) * 4] / 255; return lerp(lerp(q(x0, y0), q(x1, y0), fx), lerp(q(x0, y1), q(x1, y1), fx), fy) - 0.3; };
  }
  normalTex(strength = 2.2) { const { w, h } = this, c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(reliefMap(this.z.getImageData(0, 0, w, h).data, w, h, strength, false), 0, 0); return tex(c, false); }
  material(o = {}) {
    const mt = new THREE.MeshPhysicalMaterial({ map: tex(this.c.canvas, true), normalMap: this.normalTex(o.relief ?? 2.4), roughnessMap: tex(this.m.canvas, false), roughness: 1, metalness: 1, clearcoat: o.coat ?? 0.7, clearcoatRoughness: 0.18, emissiveMap: tex(this.e.canvas, true), emissive: 0xffffff, emissiveIntensity: o.glow ?? 2.2, sheen: o.sheen ?? 0, sheenRoughness: 0.6, sheenColor: new THREE.Color(o.sheenColor ?? 0x8090c0), side: o.side ?? THREE.FrontSide });
    mt.metalnessMap = mt.roughnessMap; mt.clearcoatMap = mt.roughnessMap;
    return mt;
  }
}
const grey = (v) => { const k = Math.round(clamp(v) * 255); return `rgb(${k},${k},${k})`; };
const orm = (coat, rough, metal) => `rgb(${Math.round(coat * 255)},${Math.round(rough * 255)},${Math.round(metal * 255)})`;
export function tex(canvas, srgb = true, rep = null) {
  const t = new THREE.CanvasTexture(canvas); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  if (rep) t.repeat.set(rep[0], rep[1]); return t;
}
export const css = (hex, k = 1) => { const c = new THREE.Color(hex); const s = c.getHex(THREE.SRGBColorSpace); const f = (v) => Math.round(clamp(v / 255 * k) * 255); return `rgb(${f(s >> 16)},${f((s >> 8) & 255)},${f(s & 255)})`; };
export const poly = (pts) => (c) => pts.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p[0], p[1])) || c.closePath();
export const line = (pts) => (c) => pts.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p[0], p[1]));
// polygon with rounded corners
export const rpoly = (pts, r = 0.01) => (c) => { const n = pts.length; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n], z = pts[(i + n - 1) % n]; if (!i) c.moveTo((z[0] + a[0]) / 2, (z[1] + a[1]) / 2); c.arcTo(a[0], a[1], b[0], b[1], r); } c.closePath(); };
export const mirror = (pts) => pts.map(([u, v]) => [1 - u, v]);

// ------------------------------------------------------------------ skin: soft light that wraps and warms at the shadow edge
const CUT = `{ vec3 q = vObj; if (q.z > 0.2) {
        for (int i = 0; i < 2; i++) { vec2 d = (q.xy - uHole[i].xy) / uHole[i].zw; if (dot(d, d) < 1.0) discard; }
        float xx = q.x / uMouth.x; if (abs(xx) < 1.0) { float b = uMouth2.x + uMouth.w * xx * xx + uMouth2.y * xx; float k = sqrt(1.0 - xx * xx); if (q.y < b + uMouth.y * k && q.y > b - uMouth.z * pow(k, 1.15)) discard; } } }`;
export function skinMaterial(o = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: o.rough ?? 0.52, sheen: 0.35, sheenRoughness: 0.45, sheenColor: new THREE.Color(0xffc9a8), specularIntensity: 0.6, bumpMap: poreTex(), bumpScale: 0.25 });
  const U = (m.userData.U = { uHole: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uMouth: { value: new THREE.Vector4(0.2, 0, 0, 0) }, uMouth2: { value: new THREE.Vector4(-0.56, 0, 0, 0) }, uR: { value: 1 }, uCut: { value: o.cut ? 1 : 0 } });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vObj; uniform vec4 uHole[2]; uniform vec4 uMouth; uniform vec4 uMouth2; uniform float uR; uniform float uCut;`)
      .replace('void main() {', `void main() {
      if (uCut > 0.5) {${CUT}}`)
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', `float rawNL = dot( geometryNormal, directLight.direction );
        vec3 wr = vec3(0.42, 0.17, 0.11); vec3 irradiance = pow(saturate((rawNL + wr) / (1.0 + wr)), vec3(1.15)) * directLight.color;`));
  };
  return m;
}
// shadow pass for the face with the same eye and mouth openings
export function cutDepth(U) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj; uniform vec4 uHole[2]; uniform vec4 uMouth; uniform vec4 uMouth2;').replace('void main() {', 'void main() {' + CUT); };
  return m;
}
let _pore = null;
function poreTex() {
  if (_pore) return _pore;
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.fillStyle = '#808080'; x.fillRect(0, 0, 512, 512);
  const R = rng(4); for (let i = 0; i < 9000; i++) { x.globalAlpha = 0.25 * R(); x.fillStyle = R() > 0.5 ? '#fff' : '#000'; x.beginPath(); x.arc(R() * 512, R() * 512, 0.6 + R() * 1.1, 0, 7); x.fill(); }
  return (_pore = tex(c, false, [5, 5]));
}

// ------------------------------------------------------------------ hair and fur made of real strands
// spec: list of clumps { root, n (surface normal), pts [Vector3...], w (half width), flat, count }
export function strands(clumps, o = {}) {
  const { segs = 9, width = 0.0022, seed = 1, spread = 0.06, tint = 0.3, base = new THREE.Color(0x503020), tipC = null, rootDark = 0.45, streak = null } = o;
  const R = rng(seed * 77 + 5);
  let total = 0; for (const c of clumps) total += c.count;
  const nv = total * (segs + 1) * 2, pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), tan = new Float32Array(nv * 3), col = new Float32Array(nv * 3), aux = new Float32Array(nv * 3), idx = new Uint32Array(total * segs * 6);
  let v = 0, q = 0;
  const T = V3(), out = V3(), side = V3(), n2 = V3(), p = V3(), pp = V3(), c0 = new THREE.Color(), rib = V3(), N = V3();
  for (const c of clumps) {
    const cv = new THREE.CatmullRomCurve3(c.pts, false, 'centripetal');
    // frames once per clump
    const F = []; let ps = null;
    for (let i = 0; i <= segs; i++) {
      const u = i / segs; cv.getPoint(u, p); cv.getTangent(u, T); out.copy(c.n).lerp(p.clone().sub(c.pts[0]).normalize(), 0); if (c.center) out.copy(p).sub(c.center).normalize();
      side.crossVectors(T, out); if (side.lengthSq() < 1e-5) side.copy(ps ?? V3(1, 0, 0)); side.normalize(); if (ps && side.dot(ps) < 0) side.negate(); ps = side.clone(); n2.crossVectors(side, T).normalize();
      F.push([p.clone(), T.clone().normalize(), side.clone(), n2.clone()]);
    }
    for (let s = 0; s < c.count; s++) {
      const a = R() * P * 2, rr = Math.sqrt(R()), ox = Math.cos(a) * rr, oy = Math.sin(a) * rr, fly = R() < (o.fly ?? 0.07) ? 1.0 : 0;
      const len = 1 - R() * 0.28 - (rr > 0.75 ? R() * 0.15 : 0), roll = R() * P, wv = (R() - 0.5) * spread, wv2 = (R() - 0.5) * spread, ph = R() * 6;
      const tone = 1 + (R() - 0.5) * tint * 2; const isStreak = c.streak && streak;
      const w0 = width * (0.7 + 0.6 * R());
      for (let i = 0; i <= segs; i++) {
        const u = (i / segs) * len, f = u * segs, i0 = Math.min(segs - 1, Math.floor(f)), k = f - i0, A = F[i0], B = F[i0 + 1];
        const taper = c.w * (c.prof ? c.prof(u) : (0.72 + 0.55 * Math.sin(Math.min(1, u * 1.9) * P * 0.5)) * Math.pow(1 - u * 0.985, 0.72));
        p.lerpVectors(A[0], B[0], k); side.lerpVectors(A[2], B[2], k).normalize(); n2.lerpVectors(A[3], B[3], k).normalize(); T.lerpVectors(A[1], B[1], k).normalize();
        const g = 1 + fly * u * 1.6;
        const dx = (ox * g * taper + wv * c.w * 6 * u * u + Math.sin(u * 7 + ph) * c.w * 0.05), dy = (oy * g * taper * (c.flat ?? 0.6) + wv2 * c.w * 4 * u * u);
        pp.copy(p).addScaledVector(side, dx).addScaledVector(n2, dy);
        rib.copy(side).multiplyScalar(Math.cos(roll)).addScaledVector(n2, Math.sin(roll));
        const ww = w0 * (i === segs ? 0.12 : 1 - 0.55 * u);
        N.copy(n2).multiplyScalar(0.8 + oy * 0.8).addScaledVector(side, ox * 0.8); if (c.center) N.addScaledVector(out.copy(pp).sub(c.center).normalize(), 0.9); N.normalize(); if (c.fixN) N.copy(c.n).addScaledVector(T, 0.35).normalize();
        c0.copy(isStreak ? streak : base); if (tipC) c0.lerp(tipC, u * u * 0.8); c0.multiplyScalar(tone * lerp(1 - rootDark, 1.08, smoothstep(0, 0.35, u)) * (0.62 + 0.38 * rr));
        for (const sg of [-1, 1]) {
          const j = v * 3; pos[j] = pp.x + rib.x * ww * sg; pos[j + 1] = pp.y + rib.y * ww * sg; pos[j + 2] = pp.z + rib.z * ww * sg;
          nor[j] = N.x; nor[j + 1] = N.y; nor[j + 2] = N.z; tan[j] = T.x; tan[j + 1] = T.y; tan[j + 2] = T.z; col[j] = c0.r; col[j + 1] = c0.g; col[j + 2] = c0.b;
          aux[j] = u * (c.flex ?? 0.5); aux[j + 1] = c.ph ?? 0; aux[j + 2] = R(); v++;
        }
        if (i < segs) { const b = v - 2; idx[q++] = b; idx[q++] = b + 1; idx[q++] = b + 2; idx[q++] = b + 1; idx[q++] = b + 3; idx[q++] = b + 2; }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [n, a] of [['position', pos], ['normal', nor], ['aTan', tan], ['color', col], ['aAux', aux]]) g.setAttribute(n, new THREE.BufferAttribute(a, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  // lighter version for characters further from the camera: fewer, wider strands
  g.userData.lod = (frac, sg, wk) => { let acc = 0; return strands(clumps.map((c) => { acc += c.count * frac; const n = Math.floor(acc); acc -= n; return { ...c, count: n }; }).filter((c) => c.count > 0), { ...o, segs: Math.min(segs, sg), width: width * wk }); };
  return g;
}
// hair shading: two shifted highlights that run along the strands, plus sway in the vertex shader
export function hairMaterial(o = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.75, metalness: 0, side: THREE.DoubleSide, envMapIntensity: o.env ?? 0.7 });
  const U = (m.userData.U = { uSway: { value: new THREE.Vector3() }, uT: { value: 0 }, uWind: { value: o.wind ?? 0.006 }, uSpec: { value: new THREE.Vector2(o.spec ?? 0.5, o.spec2 ?? 0.55) }, uSpecC: { value: new THREE.Color(o.specColor ?? 0xffe2c0) } });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aTan; attribute vec3 aAux; varying vec3 vTan; varying float vRnd; uniform vec3 uSway; uniform float uT; uniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float fx = aAux.x * aAux.x + aAux.x * 0.25; transformed += uSway * fx; transformed += vec3(sin(uT * 1.7 + aAux.y), 0.35 * sin(uT * 2.3 + aAux.y * 1.7), cos(uT * 1.3 + aAux.y * 2.1)) * uWind * fx;
        vTan = normalize(normalMatrix * aTan); vRnd = aAux.z;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTan; varying float vRnd; uniform vec2 uSpec; uniform vec3 uSpecC;')
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', `float rNL = dot( geometryNormal, directLight.direction ); vec3 irradiance = saturate((rNL + 0.35) / 1.35) * directLight.color;
        { vec3 hT = normalize(vTan + geometryNormal * (vRnd - 0.5) * 0.25); vec3 H = normalize(directLight.direction + geometryViewDir);
          float t1 = dot(normalize(hT - geometryNormal * 0.12), H), t2 = dot(normalize(hT + geometryNormal * 0.16), H);
          float s1 = pow(max(0.0, sqrt(max(0.0, 1.0 - t1 * t1))), 110.0), s2 = pow(max(0.0, sqrt(max(0.0, 1.0 - t2 * t2))), 26.0);
          float at = smoothstep(-0.25, 0.4, rNL); reflectedLight.directSpecular += at * directLight.color * (uSpecC * s1 * uSpec.x * 0.08 * (0.5 + vRnd) + material.diffuseColor * s2 * uSpec.y * 0.75); }`));
  };
  { const base = m.onBeforeCompile; m.onBeforeCompile = (s) => { base(s); s.fragmentShader = s.fragmentShader.replace('reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );', ''); }; }
  return m;
}
// short fluffy fur on a surface given sample points {p, n}
export function fur(samples, o = {}) {
  const { len = 0.025, count = 1, seed = 3, droop = 0.3, color = 0xffffff, width = 0.0014, w = 0.004 } = o;
  const R = rng(seed), cl = samples.map(({ p, n }) => {
    const d = n.clone().add(V3((R() - 0.5) * 0.9, (R() - 0.5) * 0.9 - droop * 0.4, (R() - 0.5) * 0.9)).normalize(), l = len * (0.7 + 0.6 * R());
    const a = p.clone(), b = a.clone().addScaledVector(d, l * 0.5), c = b.clone().addScaledVector(d.clone().add(V3((R() - 0.5) * 0.8, -droop, (R() - 0.5) * 0.8)).normalize(), l * 0.5);
    return { n, pts: [a, b, c], w, count, flat: 1, fixN: true, flex: 0.2, ph: R() * 6, prof: (u) => 0.5 + u };
  });
  const g = strands(cl, { segs: 3, width, seed, base: new THREE.Color(color), rootDark: o.rootDark ?? 0.3, tint: 0.08, spread: 0.2, fly: 0 });
  g.userData.lod = (frac, sg, wk) => fur(samples.filter((_, i) => Math.floor(i * frac) !== Math.floor((i - 1) * frac)), { ...o, width: width * wk }); return g;
}
export function sampleSurface(geo, n, seed = 1, mtx = null) {
  const R = rng(seed), p = geo.attributes.position, nn = geo.attributes.normal, ix = geo.index, tri = ix.count / 3, cum = new Float32Array(tri); let sum = 0;
  const a = V3(), b = V3(), c = V3();
  const g = (t, k) => ix.getX(t * 3 + k);
  for (let t = 0; t < tri; t++) { a.fromBufferAttribute(p, g(t, 0)); b.fromBufferAttribute(p, g(t, 1)); c.fromBufferAttribute(p, g(t, 2)); sum += b.sub(a).cross(c.sub(a)).length(); cum[t] = sum; }
  const out = [];
  for (let i = 0; i < n; i++) {
    const x = R() * sum; let lo = 0, hi = tri - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < x) lo = m + 1; else hi = m; }
    let r1 = R(), r2 = R(); if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
    const P0 = V3().fromBufferAttribute(p, g(lo, 0)), P1 = V3().fromBufferAttribute(p, g(lo, 1)), P2 = V3().fromBufferAttribute(p, g(lo, 2));
    const N0 = V3().fromBufferAttribute(nn, g(lo, 0)), N1 = V3().fromBufferAttribute(nn, g(lo, 1)), N2 = V3().fromBufferAttribute(nn, g(lo, 2));
    const pt = P0.multiplyScalar(1 - r1 - r2).addScaledVector(P1, r1).addScaledVector(P2, r2), nm = N0.multiplyScalar(1 - r1 - r2).addScaledVector(N1, r1).addScaledVector(N2, r2).normalize();
    if (mtx) { pt.applyMatrix4(mtx); nm.transformDirection(mtx); }
    out.push({ p: pt, n: nm });
  }
  return out;
}
