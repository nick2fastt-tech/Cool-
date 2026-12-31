// HD heads: one sculpted surface (brow, sockets, nose, cheeks, chin), real eyeballs with moving eyelids,
// lips and teeth that open into a real mouth, brows and hair made of strands. Units: 1 = half a head height.
import * as THREE from 'three';
import { rng, clamp, lerp, smoothstep, grp, mk } from '../util.js';
import { V3, curve, loft, tube, merge, tex, skinMaterial, cutDepth, strands, hairMaterial, fur, sampleSurface, css } from './geo.js';

const P = Math.PI, S = Math.sin, C = Math.cos;
const G = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2));
const YC = -0.57; // mouth line

export function makeFace(f = {}) {
  const jaw = f.jaw ?? 1, chin = f.chin ?? 1, nose = f.nose ?? 1, cheek = f.cheek ?? 1, long = f.long ?? 1;
  const w = curve([[-1.1, 1.0 * jaw], [-0.92, 0.98 * jaw], [-0.7, 0.935 * lerp(1, jaw, 0.8)], [-0.42, 0.915 * lerp(1, jaw, 0.4)], [-0.1, 0.935], [0.2, 0.94], [0.6, 0.96], [1.1, 1.0]]);
  const ff = curve([[-1.1, 0.72], [-0.9, 0.8], [-0.7, 0.86], [-0.45, 0.9], [0, 0.92], [0.5, 0.95], [1.1, 1]]);
  const cz = curve([[-1.1, 0.4], [-0.9, 0.33], [-0.7, 0.2], [-0.45, 0.09], [-0.1, 0.01], [1.1, 0]]);
  const EX = 0.365, EY = 0.06, BY = 1.1 * (f.chinLen ?? 0.935);
  const D = (x, y) => {
    const a = Math.abs(x), as = Math.sqrt(x * x + 0.006); // the soft version keeps the middle of the forehead smooth
    let d = 0;
    d -= 0.075 * G(as, y, EX - 0.02, EY + 0.02, 0.23, 0.18);
    d += 0.045 * G(as, y, 0.3, 0.36, 0.27, 0.1);
    d += 0.085 * nose * G(x, y, 0, 0.0, 0.085, 0.24);
    const ty = -0.235, sy = y < ty ? 0.062 : 0.13;
    d += 0.25 * nose * G(x, y, 0, ty, 0.09, sy);
    d += 0.12 * nose * G(a, y, 0.108, -0.275, 0.052, y < -0.275 ? 0.042 : 0.055);
    d -= 0.06 * G(a, y, 0.056, -0.332, 0.026, 0.016);
    d += 0.055 * cheek * G(a, y, 0.5, -0.24, 0.2, 0.19);
    d += 0.05 * G(x, y, 0, -0.55, 0.27, 0.15);
    d -= 0.018 * G(x, y, 0, -0.42, 0.035, 0.05);
    d -= 0.04 * G(x, y, 0, -0.74, 0.17, 0.05);
    d += 0.08 * chin * G(x, y, 0, -0.88, 0.2, 0.11);
    return d;
  };
  const ring = (y) => { const c = Math.sqrt(Math.max(0, 1 - (y / (y < 0 ? BY : 1.1)) ** 2)); return { W: c * w(y), F: c * ff(y), B: c * 1.06, z: cz(y) }; };
  const N = 2.12;
  const faceZ = (x, y) => { y = clamp(y, -BY + 0.01, 1.09); const r = ring(y), s = Math.min(0.999, Math.abs(x) / Math.max(1e-4, r.W)); return r.z + r.F * Math.pow(1 - Math.pow(s, N), 1 / N) + D(x, y); };
  // point on the skull from direction angles (az 0 = front, + = character's left)
  const skull = (az, el, off = 0) => { const y = (el < 0 ? BY : 1.1) * S(el), r = ring(y), e = 2 / N, s = S(az), c = C(az); const x = Math.sign(s) * Math.pow(Math.abs(s), e) * r.W, z = c > 0 ? r.z + Math.pow(c, e) * r.F : r.z - Math.pow(-c, e) * (r.B - Math.min(0, -r.z) * 0.2 + r.z * 0.6); const p = V3(x, y, z), n = V3(x / 0.9, y / 1.15, z / 0.98).normalize(); return { p: p.addScaledVector(n, off), n }; };
  return { BY, ring, faceZ, D, skull, EX, EY, N, f };
}

function faceColor(F, cfg) {
  const base = new THREE.Color(cfg.skin), red = new THREE.Color(cfg.blush ?? 0xe2553c), dark = base.clone().multiply(new THREE.Color(cfg.shade ?? 0xd08a78)), wht = new THREE.Color(0xffffff), stub = new THREE.Color(0x5a4a44), frk = new THREE.Color(cfg.freckleColor ?? 0x9a5a34);
  return (c, x, y, front = 1) => {
    const a = Math.abs(x);
    const bl = front * (0.4 * G(a, y, 0.52, -0.24, 0.23, 0.16) + 0.16 * G(x, y, 0, -0.2, 0.09, 0.07) + 0.08 * G(x, y, 0, -0.93, 0.2, 0.12)) * (cfg.blushAmt ?? 1);
    const dk = front * (0.2 * G(a, y, F.EX, F.EY + 0.03, 0.27, 0.22)  + 0.2 * G(x, y, 0, -0.765, 0.18, 0.045));
    c.copy(base).lerp(red, bl).lerp(dark, dk).multiplyScalar(1 - front * 0.62 * G(a, y, 0.056, -0.33, 0.024, 0.012)); if (y > 0.35) c.lerp(wht, 0.03);
    if (cfg.stubble && front) c.lerp(stub, cfg.stubble * smoothstep(-0.42, -0.6, y + a * -0.25) * (1 - 0.8 * G(x, y, 0, -0.57, 0.3, 0.1)));
    if (cfg.freckles && front) for (const [fx, fy] of FRECKLES) c.lerp(frk, 0.5 * G(a, y, fx + (x > 0 ? 0.02 : 0), fy + (x > 0 ? 0.015 : 0), 0.011, 0.011));
    return c;
  };
}
const FRECKLES = (() => { const R = rng(5), l = []; for (let i = 0; i < 17; i++) l.push([0.24 + R() * 0.42, -0.1 - R() * 0.22]); return l; })();
function headMesh(F, cfg, mat) {
  const cols = 196, rows = 150, pos = [], idx = [], uv = [], col = [];
  const c = new THREE.Color(), fc = faceColor(F, cfg);
  const e = 2 / F.N;
  for (let i = 0; i <= rows; i++) {
    const v = i / rows, phi = lerp(-P / 2, P / 2, v), y = (phi < 0 ? F.BY : 1.1) * S(phi), r = F.ring(clamp(y, -F.BY + 1e-4, 1.0999));
    for (let j = 0; j <= cols; j++) {
      const q = (j / cols) * 2 - 1, th = P * Math.sign(q) * Math.pow(Math.abs(q), 1.45); // denser at the front
      const s = S(th), k = C(th); let x = Math.sign(s) * Math.pow(Math.abs(s), e) * r.W, z;
      if (k > 0) { z = r.z + Math.pow(k, e) * r.F; z += F.D(x, y) * smoothstep(0, 0.35, k); } else z = r.z - Math.pow(-k, e) * (r.B + r.z * 0.6);
      pos.push(x, y, z); uv.push(j / cols, v);
      fc(c, x, y, k > 0 ? 1 : 0);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = i * (cols + 1) + j, b = a + cols + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const base0 = Float32Array.from(pos), n = pos.length / 3, wj = new Float32Array(n), wc = new Float32Array(n), wb = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = base0[i * 3], y = base0[i * 3 + 1], z = base0[i * 3 + 2], fr = smoothstep(-0.1, 0.5, z), a = Math.abs(x); wj[i] = wJaw(x, y) * fr; wc[i] = fr * G(a, y, 0.46, -0.3, 0.2, 0.18); wb[i] = fr * G(a, y, 0.3, 0.42, 0.34, 0.14); }
  const mesh = mk(g, mat, null); let last = '';
  mesh.userData.morph = (jaw, smile, brow) => {
    const key = `${jaw.toFixed(4)},${smile.toFixed(4)},${brow.toFixed(4)}`; if (key === last) return; last = key;
    const p = g.attributes.position.array;
    for (let i = 0; i < n; i++) { const o = i * 3, sx = Math.sign(base0[o]); p[o] = base0[o] + sx * wc[i] * 0.03 * smile; p[o + 1] = base0[o + 1] - wj[i] * jaw + wc[i] * 0.05 * smile + wb[i] * brow * 0.5; p[o + 2] = base0[o + 2] + wc[i] * 0.055 * Math.max(0, smile) - wj[i] * jaw * 0.22; }
    g.attributes.position.needsUpdate = true; g.computeVertexNormals();
  };
  return mesh;
}

function eyeTex(cfg) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const x = c.getContext('2d');
  const row = (deg) => Math.sqrt(deg / 180) * 1024, R = rng(cfg.seed * 13 + 1);
  x.fillStyle = cfg.eyeWhite ?? '#f6f2ee'; x.fillRect(0, 0, 1024, 1024);
  let g = x.createLinearGradient(0, row(34), 0, row(95)); g.addColorStop(0, 'rgba(255,255,255,0.7)'); g.addColorStop(0.55, 'rgba(240,226,220,0.1)'); g.addColorStop(1, 'rgba(214,150,140,0.55)'); x.fillStyle = g; if (!cfg.eyeFlat) x.fillRect(0, 0, 1024, 1024);
  const pin = cfg.pupil ?? 13.5, ir = cfg.iris ?? 33;
  g = x.createLinearGradient(0, row(pin), 0, row(ir)); g.addColorStop(0, css(cfg.eyeColor, 0.75)); g.addColorStop(0.25, css(cfg.eyeColor, 1.5)); g.addColorStop(0.62, css(cfg.eyeColor, 1.1)); g.addColorStop(1, css(cfg.eyeColor, 0.4)); x.fillStyle = g; x.fillRect(0, 0, 1024, row(ir));
  for (let i = 0; i < 520; i++) { const u = R() * 1024, a = pin + R() * 7, b = a + 6 + R() * (ir - a - 6); x.globalAlpha = 0.16 + 0.32 * R(); x.strokeStyle = R() > 0.45 ? css(cfg.eyeColor, 2.4) : css(cfg.eyeColor, 0.35); x.lineWidth = 1 + R() * 3; x.beginPath(); x.moveTo(u, row(a)); x.quadraticCurveTo(u + (R() - 0.5) * 16, row((a + b) / 2), u + (R() - 0.5) * 12, row(b)); x.stroke(); }
  x.globalAlpha = 1; // light pooling in the lower half of the iris
  x.globalCompositeOperation = 'overlay'; for (const [u0, u1, col, al] of [[0, 512, '255,255,255', 0.65], [512, 1024, '0,0,0', 0.6]]) { g = x.createLinearGradient(u0, 0, u1, 0); g.addColorStop(0, `rgba(${col},0)`); g.addColorStop(0.5, `rgba(${col},${al})`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(u0, row(pin), 512, row(ir) - row(pin)); }
  x.globalCompositeOperation = 'source-over';
  g = x.createLinearGradient(0, row(ir - 6), 0, row(ir + 3.2)); g.addColorStop(0, 'rgba(10,6,4,0)'); g.addColorStop(0.62, 'rgba(10,6,4,0.85)'); g.addColorStop(1, 'rgba(60,40,36,0)'); x.fillStyle = g; x.fillRect(0, row(ir - 6), 1024, row(ir + 3.2) - row(ir - 6));
  g = x.createLinearGradient(0, row(pin - 1), 0, row(pin + 2)); g.addColorStop(0, '#040303'); g.addColorStop(1, 'rgba(4,3,3,0)'); x.fillStyle = '#040303'; x.fillRect(0, 0, 1024, row(pin - 1) + 1); x.fillStyle = g; x.fillRect(0, row(pin - 1), 1024, row(pin + 2) - row(pin - 1));
  const t = tex(c); t.wrapT = THREE.ClampToEdgeWrapping; return t;
}

// grid surface that is rebuilt every frame
function dynGrid(nu, nv, mat, flip = false, extra = 0) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array((nu + 1) * (nv + 1) * 3), idx = [];
  for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) { const a = i * (nu + 1) + j, b = a + nu + 1; if (flip) idx.push(a, b, a + 1, b, b + 1, a + 1); else idx.push(a, a + 1, b, b, a + 1, b + 1); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
  if (extra) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array((nu + 1) * (nv + 1) * extra), extra));
  const m = mk(g, mat, null); m.frustumCulled = false;
  m.userData.set = (fn, fixN) => { let o = 0; for (let i = 0; i <= nv; i++) for (let j = 0; j <= nu; j++) { const q = fn(j / nu, i / nv); pos[o++] = q[0]; pos[o++] = q[1]; pos[o++] = q[2]; } g.attributes.position.needsUpdate = true; g.computeVertexNormals(); if (fixN) fixN(g.attributes.normal); };
  return m;
}

const D2R = P / 180;
const sph0 = (a, e, r) => [r * S(a * D2R) * C(e * D2R), r * S(e * D2R), r * C(a * D2R) * C(e * D2R)];
const wJaw = (x, y) => smoothstep(YC + 0.02, YC - 0.15, y) * Math.exp(-((x / 0.62) ** 2));
// resting height of the skin that the open jaw moves to height y
const unJaw = (x, y, jaw) => { let a = y, b = y + jaw; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (m - wJaw(x, m) * jaw > y) b = m; else a = m; } return (a + b) / 2; };
function buildEye(head, F, cfg, s, skin, hairM) {
  const re = 0.262 * (cfg.eyeSize ?? 1), ez = F.faceZ(F.EX, F.EY) + 0.075 - re + 0.014;
  const sock = grp(head, s * F.EX, F.EY, ez); sock.rotation.y = s * 0.15;
  const geo = new THREE.SphereGeometry(re, 48, 40); geo.rotateX(P / 2);
  const uvs = geo.attributes.uv; for (let i = 0; i < uvs.count; i++) uvs.setY(i, 1 - Math.sqrt(1 - uvs.getY(i)));
  const ballM = new THREE.MeshPhysicalMaterial({ map: eyeTex(cfg), roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 0.7 }); ballM.emissive = new THREE.Color(0xffffff); ballM.emissiveMap = ballM.map; ballM.emissiveIntensity = cfg.eyeGlow ?? 0.16;
  const ball = grp(sock); mk(geo, ballM, ball);
  const cat = (dx, dy, r, a) => { const d = V3(dx, dy, Math.sqrt(1 - dx * dx - dy * dy)); const m = mk(new THREE.CircleGeometry(re * r, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(a, a, a * 1.02), transparent: true, opacity: 0.96, depthWrite: false }), sock, d.clone().multiplyScalar(re * 1.022).toArray(), [0, 0, 0], [1, 1.25, 1], false); m.lookAt(d.multiplyScalar(10)); return m; };
  const spark = grp(sock); for (const m of [cat(-0.2, 0.25, 0.135, 1.7), cat(0.2, -0.2, 0.06, 0.9)]) spark.add(m);
  const lidM = skinMaterial({ rough: 0.5 }); lidM.side = THREE.DoubleSide;
  const NU = 34, NV = 12, up = dynGrid(NU, NV, lidM, false, 3), lo = dynGrid(NU, NV, lidM, true, 3);
  const HX = 0.258 * (cfg.eyeSize ?? 1), HY = 0.216 * (cfg.eyeSize ?? 1), rimC = new THREE.Color(cfg.skin).multiply(new THREE.Color(cfg.shade ?? 0xe6b0a2)), lidC = new THREE.Color(cfg.lid ?? cfg.skin).multiply(new THREE.Color(cfg.shade ?? 0xf2cfc4)), fc = faceColor(F, cfg), cc = new THREE.Color(), c2 = new THREE.Color();
  const cr = C(s * 0.15), sr = S(s * 0.15), rim = (u, q) => { const th = P * (1 - u) * q, x = s * F.EX + HX * 1.035 * C(th), y = F.EY + HY * 1.035 * S(th), dx = x - s * F.EX, dz = F.faceZ(x, y) + 0.002 - ez; return [cr * dx - sr * dz, y - F.EY, sr * dx + cr * dz, x, y]; };
  const rims = [1, -1].map((q) => Array.from({ length: NU + 1 }, (_, j) => rim(j / NU, q)));
  const rimN = rims.map((l) => l.map((r) => { const e = 0.02, dx = (F.faceZ(r[3] + e, r[4]) - F.faceZ(r[3] - e, r[4])) / (2 * e), dy = (F.faceZ(r[3], r[4] + e) - F.faceZ(r[3], r[4] - e)) / (2 * e), n = V3(-dx, -dy, 1).normalize(); return [cr * n.x - sr * n.z, n.y, sr * n.x + cr * n.z]; }));
  [up, lo].forEach((m, qi) => { const ca = m.geometry.attributes.color; let o = 0; for (let i = 0; i <= NV; i++) for (let j = 0; j <= NU; j++) { const r = rims[qi][j], k = Math.max(0, (i - 1) / (NV - 1)); fc(cc, r[3], r[4]); c2.copy(i < 2 ? rimC : lidC).lerp(cc, smoothstep(0.1, 1, k)); ca.setXYZ(o++, c2.r, c2.g, c2.b); } });
  const lash = dynGrid(30, 2, new THREE.MeshStandardMaterial({ color: 0x0e0806, roughness: 0.7, side: THREE.DoubleSide }));
  const ao = dynGrid(30, 3, new THREE.MeshBasicMaterial({ color: 0x1a0806, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }), false, 4);
  ao.castShadow = ao.receiveShadow = lash.castShadow = false;
  { const ca = ao.geometry.attributes.color; for (let i = 0; i < ca.count; i++) { const row = Math.floor(i / 31); ca.setXYZW(i, 1, 1, 1, [0.62, 0.34, 0.12, 0][row]); } }
  sock.add(up, lo, lash, ao);
  mk(new THREE.SphereGeometry(0.026, 14, 10), new THREE.MeshPhysicalMaterial({ color: 0xd88078, roughness: 0.3, clearcoat: 0.8 }), sock, sph0(-s * 57, 2, re * 0.985), [0, 0, 0], [1, 0.9, 0.8], false);
  // eyelashes
  const nl = 15, lashG = new THREE.BufferGeometry(), lp = new Float32Array(nl * 5 * 3), li = [];
  for (let i = 0; i < nl; i++) { const b = i * 5; li.push(b, b + 1, b + 2, b + 1, b + 3, b + 2, b + 2, b + 3, b + 4); }
  lashG.setAttribute('position', new THREE.BufferAttribute(lp, 3)); lashG.setIndex(li);
  const lashes = mk(lashG, new THREE.MeshBasicMaterial({ color: 0x0c0705, side: THREE.DoubleSide }), sock, [0, 0, 0], [0, 0, 0], null, false); lashes.frustumCulled = false;
  const A = 59, sph = (a, el, r) => [r * S(a) * C(el), r * S(el), r * C(a) * C(el)];
  const Rl = re * 1.075;
  return {
    sock, ball, re,
    set(o) { // o.up / o.lo: lid opening in degrees, o.gy / o.gp: gaze
      const corner = (a) => (s * a > 0 ? 3.5 : -1.5) * smoothstep(0, 1, Math.abs(a) / A) + (cfg.eyeSlant ?? 0) * s * a / A;
      const shp = (a, side) => { const t = Math.min(1, Math.abs(a) / A), as = side > 0 ? 1 - 0.1 * s * a / A : 1 + 0.12 * s * a / A; return Math.pow(Math.max(0, 1 - Math.pow(t, side > 0 ? 2.5 : 2.2)), 0.62) * as; };
      const upE = (a) => corner(a) + o.up * shp(a, 1) + (o.lidTilt ?? 0) * (-s * a / A) * shp(a, 1), loE = (a) => Math.min(upE(a) - 0.3, corner(a) + o.lo * shp(a, -1));
      const lid = (E, q, th) => (u, v) => { // lid edge hugs the eyeball, then flows into the face around the socket
        const a = lerp(-A - 1, A + 1, u), e = E(a), i = Math.round(v * NV); if (i === 0) return sph(a * D2R, e * D2R, re * 1.004);
        const k = (i - 1) / (NV - 1), p0 = sph(a * D2R, e * D2R, re * th), p3 = rims[q > 0 ? 0 : 1][Math.round(u * NU)], n = Math.hypot(p0[0] - p3[0], p0[1] - p3[1], p0[2] - p3[2]), g = 0.42 * n * (1 - Math.pow(Math.min(1, Math.abs(a) / A), 5));
        const er = e * D2R, ar = a * D2R, t1 = [-S(ar) * S(er) * q, C(er) * q, -C(ar) * S(er) * q], w = 1 - k, b0 = w * w * w, b1 = 3 * w * w * k, b2 = 3 * w * k * k, b3 = k * k * k;
        return [b0 * p0[0] + b1 * (p0[0] + t1[0] * g) + b2 * p3[0] + b3 * p3[0], b0 * p0[1] + b1 * (p0[1] + t1[1] * g) + b2 * (p3[1] - q * g * 0.35) + b3 * p3[1], b0 * p0[2] + b1 * (p0[2] + t1[2] * g + 0.03 * g) + b2 * (p3[2] - 0.06 * g) + b3 * p3[2]];
      };
      // the outer rows borrow the face's own surface direction so the lids melt into the skin
      const seam = (q) => (nn) => { for (let j = 0; j <= NU; j++) { const f = rimN[q][j]; for (const [r, k] of [[NV, 1], [NV - 1, 0.7], [NV - 2, 0.4], [NV - 3, 0.15]]) { const i = r * (NU + 1) + j, sg = nn.getX(i) * f[0] + nn.getY(i) * f[1] + nn.getZ(i) * f[2] < 0 ? -1 : 1, a = lerp(nn.getX(i), sg * f[0], k), b = lerp(nn.getY(i), sg * f[1], k), c = lerp(nn.getZ(i), sg * f[2], k), l = Math.hypot(a, b, c) || 1; nn.setXYZ(i, a / l, b / l, c / l); } } };
      up.userData.set(lid(upE, 1, 1.065), seam(0)); lo.userData.set(lid(loE, -1, 1.045), seam(1));
      lash.userData.set((u, v) => { const a = lerp(-A - 2, A + 2, u), e = upE(a), th = (1.8 + 2.4 * smoothstep(-0.9, 0.9, s * a / A)) * (0.35 + 0.65 * shp(a, 1)); return sph(a * D2R, (e + (v - 0.35) * th) * D2R, Rl * (1.012 + 0.012 * S(v * P))); });
      ao.userData.set((u, v) => { const a = lerp(-A, A, u), e = upE(a); return sph(a * D2R, Math.max(loE(a), e - v * 15) * D2R, re * 1.012); });
      for (let i = 0; i < nl; i++) {
        const k = i / (nl - 1), a = s * lerp(-34, A - 1, k), e = upE(a), L = (cfg.lash ?? 0.03) * (0.45 + 0.75 * k), w = 0.7, out = s * (0.15 + 0.6 * k) ;
        const p0 = sph((a - w) * D2R, e * D2R, Rl * 1.02), p1 = sph((a + w) * D2R, e * D2R, Rl * 1.02), d = [out * 0.8, 0.35, 0.9], c = [out * 1.2, 1.1, 0.6];
        const m = (p, q, f) => [p[0] + q[0] * L * f, p[1] + q[1] * L * f, p[2] + q[2] * L * f];
        const q0 = m(p0, d, 0.5), q1 = m(p1, d, 0.5), t = m(m([(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2], d, 0.5), c, 0.6);
        lp.set([...p0, ...p1, ...q0, ...q1, ...t], i * 15);
      }
      lashG.attributes.position.needsUpdate = true;
      ball.rotation.set(o.gp, o.gy - s * (0.15 + (o.verge ?? 0)), 0, 'YXZ');
      spark.position.set(S(o.gy) * re * 0.3, -S(o.gp) * re * 0.3, 0);
      spark.visible = o.up - o.lo > 22;
    },
  };
}

function buildMouth(head, F, cfg) {
  const lipC = new THREE.Color(cfg.lip ?? 0xb0604e).lerp(new THREE.Color(cfg.skin), 0.46);
  const lipM = new THREE.MeshPhysicalMaterial({ color: lipC, roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.4, sheen: 0.2, side: THREE.DoubleSide });
  const upL = dynGrid(34, 10, lipM), loL = dynGrid(34, 10, lipM); head.add(upL, loL); upL.receiveShadow = loL.receiveShadow = false;
  const zM = F.faceZ(0, YC);
  const bag = mk(new THREE.SphereGeometry(1, 28, 20), new THREE.MeshBasicMaterial({ color: 0x24060a, side: THREE.BackSide }), head, [0, YC - 0.06, zM - 0.36], [0, 0, 0], [0.36, 0.42, 0.35], false);
  const toothM = new THREE.MeshPhysicalMaterial({ color: cfg.tooth ?? 0xfaf6ee, roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.1 }); if (cfg.toothGlow) { toothM.emissive = new THREE.Color(cfg.tooth ?? 0xffffff); toothM.emissiveIntensity = cfg.toothGlow; }
  const arch = (hgt, n, up) => { // a row of rounded teeth on an arch
    const list = [];
    for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n - 0.5) * P * 0.94, w = 0.3 * P * 0.94 / n * (Math.abs(i - (n - 1) / 2) < 1 ? 1.06 : 0.97); const h = hgt * (Math.abs(i - (n - 1) / 2) < 1 ? 1.08 : 1 - 0.12 * Math.abs(S(a)));
      const g = loft(cfg.fangs ? [{ y: 0, rx: w * 0.5, rz: 0.035, n: 3 }, { y: -h * 0.45, rx: w * 0.4, rz: 0.03, n: 2.4 }, { y: -h * (i % 3 === 1 ? 1.7 : 1.15), rx: 0.004, rz: 0.004 }] : [{ y: 0, rx: w * 0.49, rz: 0.035, n: 4 }, { y: -h * 0.4, rx: w * 0.5, rz: 0.036, n: 4.5 }, { y: -h * 0.85, rx: w * 0.48, rz: 0.03, n: 4 }, { y: -h, rx: w * 0.38, rz: 0.016, n: 3 }], { seg: 16, rows: 8 }); if (!up) g.scale(1, -1, 1);
      if (!up) { const ix = g.index.array; for (let k = 0; k < ix.length; k += 3) { const t = ix[k]; ix[k] = ix[k + 1]; ix[k + 1] = t; } g.computeVertexNormals(); }
      g.rotateY(a); g.translate(0.3 * S(a), 0, 0.27 * C(a)); list.push(g); }
    return merge(list);
  };
  const tU = mk(arch(0.15, 10, true), toothM, head, [0, 0, 0], [0, 0, 0], null, false), tL = mk(arch(0.1, 10, false), toothM, head, [0, 0, 0], [0, 0, 0], [0.92, 1, 0.92], false);
  const gum = new THREE.MeshStandardMaterial({ color: 0xb8505a, roughness: 0.45 });
  const gU = mk(new THREE.TorusGeometry(0.285, 0.045, 10, 30, P), gum, head, [0, 0, 0], [P / 2, 0, 0], [1, 0.92, 1], false);
  const tongue = mk(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshPhysicalMaterial({ color: 0xd2606a, roughness: 0.4, clearcoat: 0.4 }), head, [0, 0, 0], [0, 0, 0], [0.19, 0.07, 0.24], false);
  return {
    // m: w half width, up / lo opening, sm corner curve, sk skew, pk pucker, tg tongue
    set(m) {
      const b = (t) => YC + m.sm * t * t + m.sk * t, k = (t) => Math.sqrt(Math.max(0, 1 - t * t));
      const jaw = 0.82 * m.lo, wide = clamp(m.w / 0.25, 0.6, 1.6), press = m.press ?? 0;
      const lip = (up) => (u, v) => {
        const t = lerp(-1.03, 1.03, u), tc = clamp(t, -1, 1), kk = k(tc), x = t * m.w;
        const th = (up ? 0.019 * (1 - 0.2 * Math.exp(-((tc / 0.13) ** 2)) + 0.08 * Math.exp(-(((Math.abs(tc) - 0.24) / 0.14) ** 2))) : 0.029) * Math.pow(kk, 0.62) * (1 - 0.35 * press) / Math.sqrt(wide) * (cfg.lipSize ?? 1) + 0.005;
        const edge = up ? b(tc) + m.up * kk : b(tc) - m.lo * Math.pow(kk, 1.15);
        const cy = edge + (up ? th * 0.86 : -th * 0.86), y0 = jaw > 0.001 ? unJaw(x, cy, jaw) : cy;
        const z = F.faceZ(x, y0) - wJaw(x, y0) * jaw * 0.22 + 0.004 + m.pk * 0.07 * kk, a = v * P * 2;
        return [x, cy + S(a) * th * 1.08, z + C(a) * (th * (up ? 0.34 : 0.5) + 0.008 * kk) * (C(a) > 0 ? 1 : 3)];
      };
      upL.userData.set(lip(true)); loL.userData.set(lip(false));
      const open = m.up + m.lo;
      for (const o of [bag, tU, tL, gU, tongue]) o.visible = open > 0.012;
      tU.position.set(0, YC + m.up * 0.55 + 0.055 + Math.max(0, m.sm) * 0.12, zM - 0.38); gU.position.set(0, tU.position.y + 0.03, zM - 0.385);
      tL.position.set(0, YC - m.lo * 0.98 - 0.075, zM - 0.4 - m.lo * 0.1);
      tongue.position.set(0, YC - m.lo * (0.72 - 0.35 * (m.tg ?? 0)) - 0.03, zM - 0.375 + 0.07 * (m.tg ?? 0)); tongue.rotation.x = -0.25 - 0.5 * (m.tg ?? 0);
      bag.position.y = YC - 0.02 - m.lo * 0.4; bag.scale.y = 0.3 + m.lo * 0.6;
      return jaw;
    },
  };
}

function buildEar(head, F, cfg, s, skin) {
  const pos = [], idx = [], col = [], base = new THREE.Color(cfg.skin).lerp(new THREE.Color(cfg.blush ?? 0xe2553c), 0.26 * (cfg.blushAmt ?? 1)), dk = base.clone().multiplyScalar(0.5), c = new THREE.Color(), nr = 22, na = 48;
  for (let i = 0; i <= nr; i++) for (let j = 0; j <= na; j++) {
    const r = i / nr, a = (j / na) * P * 2, ca = C(a), sa = S(a);
    const e = 0.155 * (1 + 0.12 * sa) * (sa < -0.2 ? 1 - 0.18 * (-sa) : 1), ey = 0.255;
    let x = ca * r * e, y = sa * r * ey * (1 + 0.05 * ca); if (cfg.ears === 'elf') { const k = Math.max(0, sa) * r; y += 0.44 * Math.pow(k, 2.4); x = x * (1 - 0.62 * k) + 0.24 * k * k; }
    const helix = 0.075 * Math.exp(-(((r - 0.88) / 0.1) ** 2)) * smoothstep(-1.1, -0.1, sa + 0.6 * -ca), anti = 0.05 * Math.exp(-(((r - 0.52) / 0.11) ** 2)) * smoothstep(-0.7, 0.5, sa - ca * 0.4), concha = -0.08 * Math.exp(-(((x - 0.015) / 0.05) ** 2 + ((y + 0.02) / 0.08) ** 2)), trag = 0.055 * Math.exp(-(((x - 0.095) / 0.03) ** 2 + ((y + 0.03) / 0.04) ** 2));
    pos.push(x, y, 0.03 + helix + anti + concha + trag - 0.05 * smoothstep(0.92, 1, r)); c.copy(base).lerp(dk, clamp(-concha * 9 + 0.5 * Math.exp(-(((r - 0.72) / 0.07) ** 2)) * smoothstep(-0.3, 0.6, sa - ca * 0.5), 0, 0.75)); col.push(c.r, c.g, c.b);
  }
  for (let i = 0; i < nr; i++) for (let j = 0; j < na; j++) { const a = i * (na + 1) + j, b = a + na + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); g.computeVertexNormals();
  const e = grp(head, s * 0.925, -0.03, -0.02); e.rotation.set(0, s * (P / 2 - 0.5), s * -0.08);
  const m = mk(g, skin, e, [0, 0, 0], [0, 0, 0], [s, 1, 1]); m.material = skin.clone(); m.material.side = THREE.DoubleSide; m.material.onBeforeCompile = skin.onBeforeCompile;
  const bk = mk(new THREE.SphereGeometry(1, 20, 16), m.material, e, [s * 0.02, 0, -0.05], [0, 0, 0], [0.13, 0.225, 0.06]); const bc = new Float32Array(bk.geometry.attributes.position.count * 3); for (let i = 0; i < bc.length; i += 3) { bc[i] = base.r; bc[i + 1] = base.g; bc[i + 2] = base.b; } bk.geometry.setAttribute('color', new THREE.BufferAttribute(bc, 3));
  return e;
}

// ---------------------------------------------------------------- hair styles
function hairSpec(style, R, cap) {
  const L = [], add = (o) => L.push(o), j = (a) => (R() - 0.5) * a;
  const PI2 = P * 2;
  // rows of clumps over the skull: az from the front, el from the hairline up. dirF(az, k) gives the comb direction.
  const row = (n, el, az0, az1, f) => { for (let k = 0; k < n; k++) { const q = n > 1 ? k / (n - 1) : 0.5, az = lerp(az0, az1, q) + j(0.07); add({ az, el: (typeof el === 'function' ? el(az, q) : el) + j(0.05), ...f(az, k, q) }); } };
  // sides and nape: short, close to the skull, combed back and down around the ear
  const sides = (o = {}) => {
    for (const [lo, n] of [[0, 14], [0.13, 15], [0.27, 16], [0.42, 16], [0.58, 16], [0.75, 15], [0.92, 13]]) row(n, (az) => { const b = Math.abs(az - P); return lerp(-0.32, 0.27, smoothstep(1.02, 1.4, b)) + lo * lerp(1.3, 0.85, smoothstep(1.2, 1.42, b)); }, 1.02, PI2 - 1.02, (az) => { const fr = smoothstep(0.1, 0.9, C(az) + 0.4); return { dir: [S(az) * 0.25, -0.55 + fr * 0.25 + lo * (o.rise ?? 0.5), C(az) > -0.6 ? -1 : -0.5], lift: (o.lift ?? 0.1) + lo * 0.18, len: (o.len ?? 0.3) + lo * 0.2 + R() * 0.08, w: 0.125, flat: 0.42, wave: o.wave, curl: o.curl, n: 95 }; });
  };
  if (style === 'spiky') { // Aaron: thick brown spikes swept up and to one side
    const spike = (len, lift, up, fwd) => (az, k) => ({ dir: [S(az) * 0.55 + 0.3, up, C(az) * fwd - 0.15], lift: lift + j(0.08), len: len * (0.85 + R() * 0.4), w: 0.165, flat: 0.6, curl: [0.12, 0.28, -0.42], n: 150 });
    row(8, 0.65, -0.86, 0.86, spike(0.62, 0.5, 0.9, 0.9)); row(9, 0.77, -1.0, 1.0, spike(0.72, 0.55, 0.9, 0.7)); row(9, 0.96, -1.15, 1.15, spike(0.8, 0.6, 0.9, 0.45)); row(8, 1.16, -1.5, 1.5, spike(0.82, 0.65, 0.9, 0.2)); row(10, 1.3, 0.6, PI2 - 0.6, spike(0.78, 0.6, 0.8, 0.5)); row(12, 1.02, 1.2, PI2 - 1.2, spike(0.68, 0.45, 0.5, 0.9)); row(13, 0.8, 1.1, PI2 - 1.1, spike(0.5, 0.34, 0.25, 0.8));
    sides(); return { L, hairline: [0.6, 0.22, -0.5] };
  }
  if (style === 'tall') { // Flare: a black flame of tall spikes
    const fl = (len, lift, sp) => (az, k) => ({ dir: [S(az) * sp, 1, C(az) * sp - 0.08], lift: lift + j(0.06), len: len * (0.8 + R() * 0.45), w: 0.16, flat: 0.66, curl: [0.1 * S(k * 2.1), 0.5, -0.08], n: 150 });
    row(8, 0.62, -0.88, 0.88, fl(0.75, 0.5, 0.5)); row(9, 0.79, -1.05, 1.05, fl(0.95, 0.6, 0.45)); row(9, 0.98, -1.2, 1.2, fl(1.15, 0.7, 0.4)); row(8, 1.18, -1.6, 1.6, fl(1.35, 0.8, 0.32)); row(9, 1.34, 0.4, PI2 - 0.4, fl(1.35, 0.8, 0.3)); row(12, 1.05, 1.2, PI2 - 1.2, fl(1.05, 0.62, 0.45)); row(13, 0.8, 1.1, PI2 - 1.1, fl(0.7, 0.45, 0.6));
    sides({ rise: 0.9 }); return { L, hairline: [0.57, 0.22, -0.48] };
  }
  if (style === 'wavy') { // Eric: soft messy waves with a side-swept fringe
    const wv = (len, lift, dx, dy, dz) => (az, k) => ({ dir: [dx + S(az) * 0.45, dy, C(az) * dz], lift: lift + j(0.08), len: len * (0.85 + R() * 0.35), w: 0.18, flat: 0.6, wave: 0.55, curl: [0.1, -0.42, 0.02], n: 150 });
    row(8, 0.66, -0.9, 0.9, wv(0.46, 0.42, 0.75, 0.35, 0.6)); row(9, 0.84, -1.05, 1.05, wv(0.56, 0.45, 0.6, 0.3, 0.7)); row(9, 1.03, -1.3, 1.3, wv(0.6, 0.45, 0.5, 0.3, 0.6)); row(10, 1.26, 0, PI2 * 0.9, wv(0.56, 0.45, 0.4, 0.2, 0.7)); row(12, 1.04, 1.2, PI2 - 1.2, wv(0.52, 0.35, 0.05, -0.2, 0.9)); row(13, 0.8, 1.1, PI2 - 1.1, wv(0.48, 0.3, 0, -0.5, 0.8));
    sides({ wave: 0.45, lift: 0.16, len: 0.33 }); return { L, hairline: [0.6, 0.2, -0.52] };
  }
  if (style === 'ring') { sides({ len: 0.42, lift: 0.2, rise: 0.1, wave: 0.4 }); return { L, hairline: [1.2, 0.3, -0.62] }; } // only around the sides and the back
  if (style === 'pixie') { // Juniper: short choppy hair that flicks out from under a flight cap
    const f = (len, lift, dx, dy, dz) => (az) => ({ dir: [dx + S(az) * 0.6, dy, C(az) * dz], lift: lift + j(0.08), len: len * (0.8 + R() * 0.45), w: 0.15, flat: 0.55, curl: [0.18, -0.2, 0.05], n: 140 });
    row(8, 0.6, -0.9, 0.9, f(0.42, 0.34, 0.8, -0.1, 0.7)); row(9, 0.8, -1.05, 1.05, f(0.5, 0.36, 0.7, 0.1, 0.7)); row(10, 1.1, 0, PI2 * 0.9, f(0.46, 0.3, 0.3, 0.1, 0.6)); row(13, 0.8, 1.1, PI2 - 1.1, f(0.5, 0.26, 0.05, -0.6, 0.8));
    if (cap) { row(11, (az) => cap(az) - 0.05, -0.95, 0.95, (az) => ({ dir: [0.8 + S(az) * 0.4, -0.55, 0.5], lift: 0.42 + j(0.1), len: 0.4 * (0.8 + R() * 0.5), w: 0.13, flat: 0.55, curl: [0.1, 0.3, -0.1], n: 130 })); for (const s of [1, -1]) row(5, (az) => cap(az) - 0.05, s * 0.95, s * 1.35, (az) => ({ dir: [s * 0.35, -0.9, 0.35], lift: 0.3 + j(0.1), len: 0.55 * (0.8 + R() * 0.4), w: 0.13, flat: 0.55, curl: [s * 0.35, 0.25, 0.2], n: 130 })); }
    sides({ len: 0.46, lift: 0.26, rise: 0.1, curl: [0, 0.35, 0.1] }); return { L, hairline: [0.6, 0.18, -0.6] };
  }
  if (style === 'bob') { // Nina: smooth chin-length hair, parted on one side
    const pt = -0.42, sd = (az) => (az > P ? az - PI2 : az) > pt ? 1 : -1, b = (len, lift, dy, bk) => (az) => { const f = Math.max(0, C(az)), s = sd(az); return { dir: [S(az) * 0.5 + s * f * 1.0, dy, C(az) * 0.3 - bk * f], lift: lift + j(0.02), len: len * (0.95 + R() * 0.1), w: 0.18, flat: 0.45, curl: [-S(az) * 0.5 - s * f * 0.25, -1.15, -C(az) * 0.16 - f * 0.05], n: 170 }; };
    row(10, 0.66, -0.95, 0.95, b(1.15, 0.3, 0.3, 0.2)); row(10, 0.86, -1.1, 1.1, b(1.4, 0.26, 0.15, 0.2)); row(11, 1.08, -1.4, 1.4, b(1.65, 0.2, 0, 0.2)); row(12, 1.32, 0, PI2 * 0.92, b(1.85, 0.16, -0.1, 0.1)); row(15, 1.04, 1.15, PI2 - 1.15, b(1.55, 0.1, -0.7, 0)); row(16, 0.78, 1.1, PI2 - 1.1, b(1.3, 0.08, -0.9, 0)); row(16, 0.5, 1.12, PI2 - 1.12, b(1.0, 0.06, -1, 0));
    sides({ len: 0.55, lift: 0.04, rise: 0 }); return { L, hairline: [0.6, 0.16, -0.62] };
  }
  if (style === 'curly') { // tight round curls
    const c = (len, lift) => (az) => ({ dir: [S(az) * 0.8 + j(0.6), 0.5 + j(0.6), C(az) * 0.8 + j(0.6)], lift, len: len * (0.7 + R() * 0.5), w: 0.17, flat: 0.8, wave: 1.5, curl: [j(1.2), j(1.2), j(1.2)], n: 120 });
    for (const [n, el] of [[9, 0.62], [10, 0.8], [10, 1.0], [9, 1.2]]) row(n, el, -1.1, 1.1, c(0.36, 0.6)); row(9, 1.36, 0, PI2 * 0.9, c(0.38, 0.7)); row(13, 1.05, 1.1, PI2 - 1.1, c(0.38, 0.6)); row(14, 0.8, 1.1, PI2 - 1.1, c(0.36, 0.55)); sides({ lift: 0.4, len: 0.26, wave: 1.2 }); if (cap) row(13, (az) => cap(az) - 0.06, -1.25, 1.25, (az) => ({ dir: [S(az) + j(0.5), -1.1, 0.3], lift: 0.34, len: 0.24 * (0.8 + R() * 0.5), w: 0.13, flat: 0.8, wave: 1.4, curl: [j(1), j(1), j(1)], n: 110 })); return { L, hairline: [0.6, 0.22, -0.52] };
  }
  if (style === 'swept') { // Bleak: long ash-white hair combed straight back to points
    const b = (len, lift, dy, curl) => (az) => ({ dir: [S(az) * 0.3, dy, -0.85], lift: lift + j(0.04), len: len * (0.85 + R() * 0.35), w: 0.15, flat: 0.5, curl: [S(az) * 0.05, curl, -0.35], n: 150, streak: Math.abs(az) < 0.16 });
    row(9, 0.7, -0.92, 0.92, b(0.8, 0.36, 0.7, -0.3)); row(9, 0.88, -1.05, 1.05, b(0.85, 0.3, 0.45, -0.2)); row(9, 1.08, -1.3, 1.3, b(0.85, 0.26, 0.25, -0.1)); row(9, 1.3, 0.3, PI2 - 0.3, b(0.8, 0.26, 0.05, 0.05)); row(12, 1.02, 1.2, PI2 - 1.2, b(0.8, 0.22, -0.1, 0.1)); row(13, 0.78, 1.1, PI2 - 1.1, b(0.75, 0.2, -0.3, 0.2));
    sides({ rise: 0.1, lift: 0.12, len: 0.55 }); return { L, hairline: [0.72, 0.12, -0.55] };
  }
  // Leon: slicked back with volume and a silver streak
  const sl = (len, lift, dy, curl) => (az, k, q) => ({ dir: [S(az) * 0.22 + 0.1, dy, -0.75], lift: lift + j(0.04), len: len * (0.9 + R() * 0.2), w: 0.17, flat: 0.55, curl: [0, curl, -0.42], n: 150, streak: Math.abs(az - 0.42) < 0.13 });
  row(9, 0.62, -0.92, 0.92, sl(0.7, 0.42, 0.75, -0.42)); row(9, 0.8, -1.05, 1.05, sl(0.7, 0.36, 0.5, -0.36)); row(9, 1.0, -1.2, 1.2, sl(0.68, 0.28, 0.25, -0.28)); row(9, 1.22, -1.7, 1.7, sl(0.62, 0.28, 0.1, -0.2)); row(9, 1.36, 0.5, PI2 - 0.5, sl(0.55, 0.22, 0, -0.2)); row(12, 1.04, 1.2, PI2 - 1.2, sl(0.5, 0.16, -0.3, -0.1)); row(13, 0.8, 1.1, PI2 - 1.1, sl(0.44, 0.12, -0.4, -0.05));
  sides({ rise: 0.2, lift: 0.06 }); return { L, hairline: [0.57, 0.22, -0.5] };
}

function buildHair(head, F, cfg) {
  const R = rng(cfg.seed * 131 + 7), spec = hairSpec(cfg.hair, R, cfg.cap), base = new THREE.Color(cfg.hairColor);
  const g = grp(head), M = hairMaterial({ spec: cfg.hairSpec ?? 0.5, spec2: 0.6, specColor: cfg.hairShine ?? 0xffe0c0, wind: 0.02 });
  const [front, sides, back] = spec.hairline;
  // scalp shell
  const cap = new THREE.SphereGeometry(1, 72, 48), a = cap.attributes.position, solid = new THREE.MeshStandardMaterial({ color: base.clone().multiplyScalar(0.42), roughness: 0.8 });
  const hl = (az) => { const f = (C(az) + 1) / 2; return f > 0.5 ? lerp(sides, front, smoothstep(0.5, 0.92, f)) : lerp(back, sides, smoothstep(0, 0.5, f)); };
  for (let i = 0; i < a.count; i++) { const v = V3().fromBufferAttribute(a, i), az = Math.atan2(v.x, v.z), el = Math.asin(clamp(v.y, -1, 1)), k = smoothstep(hl(az) - 0.08, hl(az) + 0.08, v.y * 1.1), q = F.skull(az, el, lerp(-0.16, 0.045, k)); a.setXYZ(i, q.p.x, q.p.y, q.p.z); }
  cap.computeVertexNormals(); mk(cap, solid, g);
  const clumps = [], cores = [], center = V3(0, -0.05, -0.05);
  for (const c of spec.L) {
    const { p: root, n } = F.skull(c.az, c.el), want = V3(...c.dir).normalize(), tang = want.clone().sub(n.clone().multiplyScalar(want.dot(n))); if (tang.lengthSq() < 1e-4) tang.set(0, 0, -1);
    const d = tang.normalize().multiplyScalar(1 - c.lift).addScaledVector(n, c.lift).normalize(), steps = 7, sg = c.len / steps, pts = [root.clone().addScaledVector(n, -0.05).addScaledVector(d, -0.04), root.clone()], sideAx = V3().crossVectors(d, n).normalize(); let p = root.clone();
    for (let i = 1; i <= steps; i++) { p = p.clone().addScaledVector(d, sg); if (c.curl) d.addScaledVector(V3(...c.curl), 0.3); if (c.wave) d.addScaledVector(sideAx, S(i * 1.6 + c.az * 3) * c.wave * 0.5); d.normalize(); const ell = Math.hypot(p.x / 0.95, p.y / 1.12, p.z / 1.03); if (ell < 1.05) p.multiplyScalar(1.05 / ell); if (cfg.cap) { const az = Math.atan2(p.x, p.z), el = Math.asin(clamp(p.y / p.length(), -1, 1)); if (el > cfg.cap(az) - 0.02) p.copy(F.skull(az, el, -0.03).p); } pts.push(p.clone()); }
    const o = { pts, n, center, w: c.w, flat: c.flat ?? 0.62, count: Math.round(c.n * 0.8), flex: clamp(c.len * 0.75, 0.2, 1), ph: R() * 6, streak: c.streak };
    clumps.push(o); cores.push({ pts, w: c.w, streak: c.streak });
  }
  // short hairs soften the hairline
  for (let k = 0; k < 240; k++) { const az = (k / 240) * P * 2 + (R() - 0.5) * 0.05, y = hl(az) + 0.01 + R() * 0.07, q = F.skull(az, Math.asin(clamp(y / 1.1, -1, 1)), 0.01), f = C(az) > 0.2; const d = (f ? V3(S(az) * 0.5, 0.9, -0.25) : V3(S(az) * 0.2, -0.75, -0.5)).normalize(); clumps.push({ pts: [q.p, q.p.clone().addScaledVector(d, 0.1).addScaledVector(q.n, 0.03), q.p.clone().addScaledVector(d, 0.2).addScaledVector(q.n, 0.03)], n: q.n, center, w: 0.045, flat: 0.35, count: 18, flex: 0.1, ph: 0 }); }
  const geo = strands(clumps, { segs: 7, width: 0.0092, seed: cfg.seed, base, tipC: cfg.hairTip ? new THREE.Color(cfg.hairTip) : null, streak: cfg.streakColor ? new THREE.Color(cfg.streakColor) : null, tint: 0.24, spread: 0.07 });
  const hm = mk(geo, M, g); hm.frustumCulled = false; hm.castShadow = false;
  const coreG = merge(cores.map((c) => tube(c.pts, (u) => c.w * 0.62 * (0.75 + 0.4 * S(Math.min(1, u * 1.9) * P / 2)) * Math.pow(Math.max(0.01, 1 - u * 1.2), 0.8), { segs: 12, radial: 7, flat: 0.6, ref: V3(0.1, 1, 0.05) }))); mk(coreG, solid, g);
  return { g, mat: M };
}

function buildBrow(head, F, cfg, s) {
  const x0 = 0.13, x1 = 0.6, yb = 0.385, R = rng(cfg.seed * 7 + s), cl = [], cx = s * 0.36, piv = grp(head, cx, yb, F.faceZ(cx, yb));
  const arc = (k) => yb + 0.055 * S(Math.min(1, k * 1.25) * P * 0.72) - 0.05 * k * k, th = (cfg.browThick ?? 1) * 0.05;
  for (let i = 0; i < 230; i++) { const k = Math.pow(R(), 0.9), x = s * lerp(x0, x1, k), t = (R() - 0.5) * 2, y = arc(k) + t * th * (1 - 0.72 * k) * (0.75 + 0.25 * S(k * P)); const d = V3(s * (0.35 + 0.75 * k), 0.75 - 1.0 * k - t * 0.35, 0).normalize(), L = 0.115 * (0.8 + 0.4 * R()); const p = (q) => { const xx = x + d.x * L * q, yy = y + d.y * L * q; return V3(xx - cx, yy - yb, F.faceZ(xx, yy) - F.faceZ(cx, yb) + 0.008 + 0.014 * S(q * P * 0.9)); }; cl.push({ pts: [p(0), p(0.5), p(1)], n: V3(0, 0, 1), w: 0.004, flat: 1, count: 1, flex: 0, prof: () => 1 }); }
  mk(strands(cl, { segs: 4, width: 0.0085, seed: 3, base: new THREE.Color(cfg.browColor), rootDark: 0.1, tint: 0.2, fly: 0, spread: 0 }), hairMaterial({ wind: 0, spec: 0.2, spec2: 0.3 }), piv, [0, 0, 0], [0, 0, 0], null, false);
  return { piv, y0: yb, z0: piv.position.z, s };
}

// ---------------------------------------------------------------- hats and head gear
export function santaHat(o = {}) {
  const g = new THREE.Group(), r = o.r ?? 1.04, c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.fillStyle = css(o.color ?? 0xc4121c); x.fillRect(0, 0, 512, 512);
  const R = rng(8); for (let i = 0; i < 26000; i++) { x.globalAlpha = 0.16 * R(); x.strokeStyle = R() > 0.5 ? '#ff7a70' : '#4a0008'; const a = R() * 512, b = R() * 512; x.beginPath(); x.moveTo(a, b); x.lineTo(a + (R() - 0.5) * 9, b + (R() - 0.5) * 9); x.stroke(); }
  const M = new THREE.MeshPhysicalMaterial({ map: tex(c, true, [3, 2]), roughness: 0.9, sheen: 1, sheenRoughness: 0.4, sheenColor: new THREE.Color(0xff6a60), side: THREE.DoubleSide, bumpMap: tex(c, false, [3, 2]), bumpScale: 1.2 });
  const nu = 48, nv = 34, body = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, nu, nv), M), G0 = body.geometry; body.castShadow = body.receiveShadow = true; body.frustumCulled = false; g.add(body); body.userData.dyn = true;
  const ringG = new THREE.TorusGeometry(r * 1.0, 0.15, 16, 60); ringG.rotateX(P / 2); ringG.computeVertexNormals();
  mk(ringG, new THREE.MeshStandardMaterial({ color: 0xf2f2f4, roughness: 1 }), g, [0, 0.02, 0], [0, 0, 0], [1, 1.05, 1.03]);
  const furM = hairMaterial({ spec: 0, spec2: 0.02, wind: 0.003, specColor: 0xffffff, env: 0.8 });
  const fr = mk(fur(sampleSurface(ringG, 15000, 5), { len: 0.085, width: 0.0042, color: 0xffffff, seed: 6, droop: 0.12, rootDark: 0.22 }), furM, g, [0, 0.02, 0], [0, 0, 0], [1, 1.05, 1.03]); fr.castShadow = false;
  const pomG = new THREE.SphereGeometry(0.19, 24, 18), pom = grp(g); mk(pomG, new THREE.MeshStandardMaterial({ color: 0xe8e8ec, roughness: 1 }), pom); const pf = mk(fur(sampleSurface(pomG, 6500, 7), { len: 0.1, width: 0.0042, color: 0xffffff, seed: 9, droop: 0.1, rootDark: 0.25 }), furM, pom); pf.castShadow = false;
  const H = o.h ?? 1.7, pts = [];
  g.userData.set = (sx, sz) => { // sway of the soft tip
    pts.length = 0; const q = V3(0, 0, 0), side = o.side ?? 1, d = V3(0, 1, 0), N = 12; pts.push(q.clone());
    for (let i = 1; i <= N; i++) { const k = i / N; q.addScaledVector(d, H / N); d.x += side * 0.62 * k * k + sx * 0.3 * k; d.z += -0.1 * k + sz * 0.3 * k; d.y -= 0.6 * k * k; d.normalize(); if (i > 5) { const e = Math.hypot(q.x, q.z); if (e > 0.9 && q.y < 0.35) q.y = 0.35; } pts.push(q.clone()); }
    const cv = new THREE.CatmullRomCurve3(pts), p = G0.attributes.position, T = V3(), S0 = V3(), B = V3(), C0 = V3(); let o2 = 0;
    for (let i = 0; i <= nv; i++) { const v = i / nv; cv.getPoint(v, C0); cv.getTangent(v, T); B.set(0, 0, 1); S0.crossVectors(T, B).normalize(); B.crossVectors(S0, T).normalize(); const rr = r * (Math.pow(1 - v, 0.72) * 0.97 + 0.07) * (1 + 0.03 * S(v * 26 + 1) * smoothstep(0.1, 0.5, v)); for (let j = 0; j <= nu; j++) { const a = (j / nu) * P * 2, w = 1 + 0.035 * S(a * 5 + v * 9) * smoothstep(0.05, 0.4, v) * (1 - v); p.setXYZ(o2++, C0.x + (S0.x * C(a) + B.x * S(a)) * rr * w, C0.y + (S0.y * C(a) + B.y * S(a)) * rr * w, C0.z + (S0.z * C(a) + B.z * S(a) * 1.03) * rr * w); } }
    p.needsUpdate = true; G0.computeVertexNormals(); pom.position.copy(pts[N]).addScaledVector(d, 0.1);
  };
  g.userData.set(0, 0);
  return g;
}
function antlers() {
  const g = new THREE.Group(), fuzz = new THREE.MeshPhysicalMaterial({ color: 0x7a4a26, roughness: 0.9, sheen: 1, sheenColor: new THREE.Color(0xd09a60), sheenRoughness: 0.5 });
  mk(tube(Array.from({ length: 13 }, (_, i) => { const a = lerp(-1.5, 1.5, i / 12); return V3(S(a) * 1.17, C(a) * 1.34 - 0.04, 0.1); }), 0.05, { segs: 40, flat: 0.5, ref: V3(0, 0, 1) }), new THREE.MeshPhysicalMaterial({ color: 0x8a1018, roughness: 0.5, clearcoat: 0.5 }), g);
  for (const s of [1, -1]) {
    const a = grp(g, s * 0.52, 1.13, 0.1); a.rotation.z = -s * 0.32; const list = [tube([V3(0, 0, 0), V3(s * 0.1, 0.3, 0), V3(s * 0.3, 0.62, -0.03), V3(s * 0.34, 1.0, -0.05)], (u) => 0.1 * (1 - u * 0.45), { segs: 24, ref: V3(0, 0, 1) }), tube([V3(s * 0.1, 0.32, 0), V3(-s * 0.08, 0.52, 0.05), V3(-s * 0.1, 0.78, 0.06)], (u) => 0.08 * (1 - u * 0.4), { segs: 16, ref: V3(0, 0, 1) }), tube([V3(s * 0.27, 0.6, -0.03), V3(s * 0.52, 0.72, 0), V3(s * 0.6, 0.95, 0.02)], (u) => 0.075 * (1 - u * 0.4), { segs: 16, ref: V3(0, 0, 1) })];
    mk(merge(list), fuzz, a); for (const [x, y, z, r] of [[0.34, 1.0, -0.05, 0.057], [-0.1, 0.78, 0.06, 0.05], [0.6, 0.95, 0.02, 0.047]]) mk(new THREE.SphereGeometry(r, 14, 10), fuzz, a, [s * x, y, z]);
    // little gold bell and holly at the base
    mk(new THREE.SphereGeometry(0.085, 20, 14), new THREE.MeshPhysicalMaterial({ color: 0xffb52a, metalness: 1, roughness: 0.18, clearcoat: 1 }), a, [s * -0.02, 0.05, 0.16]);
    const leafM = new THREE.MeshPhysicalMaterial({ color: 0x1c7a34, roughness: 0.4, clearcoat: 0.5, side: THREE.DoubleSide }); for (const q of [-0.9, 0.9]) { const sh = new THREE.Shape(); sh.moveTo(0, 0); for (const [x, y] of [[0.05, 0.05], [0.04, 0.09], [0.08, 0.14], [0.05, 0.18], [0.06, 0.24], [0, 0.31], [-0.06, 0.24], [-0.05, 0.18], [-0.08, 0.14], [-0.04, 0.09], [-0.05, 0.05]]) sh.lineTo(x, y); mk(new THREE.ShapeGeometry(sh), leafM, a, [0, 0.02, 0.12], [0.5, 0, q]); }
  }
  return g;
}
function earmuffs(color, band) {
  const g = new THREE.Group();
  mk(tube(Array.from({ length: 15 }, (_, i) => { const a = lerp(-1.62, 1.62, i / 14); return V3(S(a) * 1.15, C(a) * 1.3, -0.12); }), 0.05, { segs: 44, flat: 0.55, ref: V3(0, 0, 1) }), new THREE.MeshPhysicalMaterial({ color: band, metalness: 0.9, roughness: 0.25, clearcoat: 0.6 }), g);
  const M = hairMaterial({ spec: 0, spec2: 0.02, wind: 0.002, env: 0.8 });
  for (const s of [1, -1]) { const e = grp(g, s * 1.02, -0.04, -0.05); e.rotation.z = P / 2; const b = new THREE.SphereGeometry(0.27, 28, 20); b.scale(1, 0.5, 1); b.computeVertexNormals(); mk(b, new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.6), roughness: 1 }), e); const f = mk(fur(sampleSurface(b, 9000, 11 + s), { len: 0.075, width: 0.0042, color, seed: 12, droop: 0.05, rootDark: 0.35 }), M, e); f.castShadow = false; }
  return g;
}

export function buildHead(parent, cfg) {
  const R0 = cfg.headR ?? 0.186, head = grp(parent); head.scale.setScalar(R0);
  if (cfg.greg) return buildGregHead(head, cfg);
  const F = makeFace(cfg.faceShape ?? {}), skin = skinMaterial({ cut: true }), U = skin.userData.U;
  const ear = skinMaterial();
  { const k = cfg.eyeSize ?? 1; U.uHole.value[0].set(F.EX, F.EY, 0.258 * k, 0.216 * k); U.uHole.value[1].set(-F.EX, F.EY, 0.258 * k, 0.216 * k); }
  const mesh = headMesh(F, cfg, skin); mesh.customDepthMaterial = cutDepth(U); head.add(mesh);
  const eyes = [1, -1].map((s) => buildEye(head, F, cfg, s, skin)), brows = [1, -1].map((s) => buildBrow(head, F, cfg, s)), mouth = buildMouth(head, F, cfg);
  if (cfg.ears !== 'none') for (const s of [1, -1]) buildEar(head, F, cfg, s, ear);
  const hair = cfg.hair === 'none' ? null : buildHair(head, F, cfg);
  if (cfg.gear === 'antlers') head.add(antlers());
  if (cfg.gear === 'earmuffs') head.add(earmuffs(cfg.gearColor ?? 0xf2ead8, cfg.gearBand ?? 0xd8a83a));
  return {
    head, F, R0, hair, skin,
    set(o) { // eyes [L,R] {up, lo}, gaze, brows [L,R] {y, tilt}, mouth {...}
      eyes.forEach((e, i) => e.set({ up: o.up[i], lo: o.lo[i], gy: o.gy, gp: o.gp, verge: o.verge, lidTilt: o.lidTilt ?? 0 }));
      brows.forEach((b, i) => { b.piv.position.y = b.y0 + o.browY[i]; b.piv.position.z = b.z0 + 0.012 - Math.abs(o.browY[i]) * 0.06; b.piv.rotation.z = b.s * o.browT[i]; });
      const jaw = mouth.set(o.mouth), m = o.mouth; U.uMouth.value.set(m.w, m.up, m.lo, m.sm); U.uMouth2.value.set(YC, m.sk, 0, 0);
      mesh.userData.morph(jaw, o.cheek, (o.browY[0] + o.browY[1]) / 2);
    },
    sway(v, t) { if (!hair) return; hair.mat.userData.U.uSway.value.copy(v); hair.mat.userData.U.uT.value = t; },
  };
}

function buildGregHead(head, cfg) {
  const M = new THREE.MeshPhysicalMaterial({ color: 0xf3f3f6, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.06, sheen: 0.2 });
  const g = new THREE.SphereGeometry(1.03, 96, 72), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const y = a.getY(i); const k = y < 0 ? 1 - 0.07 * (y * y) : 1; a.setXYZ(i, a.getX(i) * k * 0.985, y * 1.05, a.getZ(i) * k); } g.computeVertexNormals(); mk(g, M, head);
  const black = new THREE.MeshPhysicalMaterial({ color: 0x050507, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03 });
  // back from space: soot and cracks on the mask, and for the first time he has eyebrows
  const brows = []; if (cfg.torn) { const c = document.createElement('canvas'), W = 2048, H = 1024; c.width = W; c.height = H; const x = c.getContext('2d'), h = (i) => { const q = S(i * 91.7 + 1.3) * 43758.5; return q - Math.floor(q); }; x.fillStyle = '#ffffff'; x.fillRect(0, 0, W, H); const at = (u, v) => [W * (0.25 + u * 0.16), H * (0.5 - v * 0.32)];
    for (let i = 0; i < 70; i++) { const [px, py] = i < 34 ? at(-0.95 + 0.5 * h(i), 0.5 * h(i * 3) + 0.35) : i < 52 ? at(0.55 + 0.6 * h(i), -0.75 + 0.5 * h(i * 3)) : [W * h(i * 5), H * h(i * 7)], r = 26 + 74 * h(i * 11), g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, `rgba(38,32,34,${0.16 + 0.14 * h(i * 13)})`); g.addColorStop(1, 'rgba(38,32,34,0)'); x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2); }
    const crackL = (l, w) => { x.strokeStyle = '#1c1a20'; x.lineCap = 'round'; for (let i = 0; i < l.length - 1; i++) { x.lineWidth = w * (1 - 0.75 * i / (l.length - 1)); x.beginPath(); x.moveTo(...at(...l[i])); x.lineTo(...at(...l[i + 1])); x.stroke(); } };
    crackL([[0.95, 1.5], [0.78, 1.12], [0.86, 0.9], [0.62, 0.66], [0.7, 0.45]], 13); crackL([[0.78, 1.12], [0.5, 1.02], [0.42, 0.86]], 8); crackL([[0.62, 0.66], [0.9, 0.52], [1.05, 0.3]], 7); crackL([[-1.3, -0.4], [-0.95, -0.52], [-0.86, -0.72], [-0.6, -0.8]], 9); crackL([[-0.95, -0.52], [-0.75, -0.36]], 6);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; M.map = t; M.roughness = 0.34; M.clearcoat = 0.7;
    for (const s of [1, -1]) { const b = grp(head, s * 0.33, 0.44, 0.93); b.rotation.set(-0.42, s * 0.33, 0); const k = grp(b), sh = new THREE.CapsuleGeometry(0.062, 0.36, 8, 20); sh.rotateZ(P / 2); mk(sh, black, k, [0, 0, 0], [0, 0, 0], [1, 1, 0.5], false); brows.push([b, k, s]); } }
  const eyes = [1, -1].map((s) => { const e = grp(head, s * 0.3, 0.1, 0.955); e.rotation.set(-0.08, s * 0.31, 0); const k = grp(e); mk(new THREE.CapsuleGeometry(0.075, 0.34, 10, 24), black, k, [0, 0, 0], [0, 0, 0], [1, 1, 0.75], false); mk(new THREE.SphereGeometry(0.022, 12, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.6, 1.6) }), k, [-0.02, 0.15, 0.05], [0, 0, 0], [1, 1.5, 0.5], false); return { e, k }; });
  let hat = null, hatPiv = null; if (cfg.gear === 'santa') { hatPiv = grp(head, 0, 0.42, -0.04); hatPiv.rotation.set(-0.16, 0, 0.05); hat = santaHat({ r: 0.985, side: 1 }); hatPiv.add(hat); }
  return {
    head, R0: head.scale.x, hat, hatPiv,
    set(o) { for (const [b, k, sd] of brows) { const i = sd > 0 ? 0 : 1, m = o.browT[i] ?? 0; k.rotation.z = sd * (0.06 + clamp(m * 1.1, -0.25, 0.8)); b.position.x = sd * 0.33 + S(o.gy) * 0.16; b.position.y = 0.44 - S(o.gp) * 0.16 - 0.06 * Math.abs(m); }
     eyes.forEach((e, i) => { const op = clamp((o.up[i] - o.lo[i]) / 62, 0.07, 1.25); e.k.scale.set(lerp(1.25, 1, Math.min(1, op)), op, 1); e.k.rotation.z = (i ? -1 : 1) * o.browT[i] * 0.5; e.e.position.x = (i ? -0.3 : 0.3) + S(o.gy) * 0.16; e.e.position.y = 0.1 - S(o.gp) * 0.16; e.e.position.z = 0.955 - Math.abs(S(o.gy)) * 0.03; }); },
    sway(v) { if (hat) hat.userData.set(v.x * 1.6, v.z * 1.6); },
  };
}
