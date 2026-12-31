// HD bodies: skinned suits with painted relief (armour plates, glow lines, stitching), jointed hands,
// knitted scarves, Greg's coat. Every character shares one joint layout (see hero.js).
import * as THREE from 'three';
import { rng, clamp, lerp, smoothstep, grp, mk } from '../util.js';
import { drawEmblem } from '../textures.js';
import { V3, loft, tube, merge, tex, Painter, css, poly, line, rpoly, mirror, hairMaterial, strands } from './geo.js';

const P = Math.PI, S = Math.sin, C = Math.cos;
export const DIM = { hipY: 0.95, spineY: 0.09, chestY: 0.2, sh: [0.212, 0.2, -0.008], neckY: 0.325, headY: 0.232, L1: 0.275, L2: 0.25, hip: [0.092, -0.05, 0], T1: 0.42, T2: 0.41, foot: 0.075 };

const both = (pt, fn, pts, o) => { pt[fn](pts.r ? rpoly(pts.p, pts.r) : poly(pts.p), o); const m = mirror(pts.p); pt[fn](pts.r ? rpoly(m, pts.r) : poly(m), o); };
const bothL = (pt, pts, w, col, o) => { pt.light(line(pts), w, col, o); pt.light(line(mirror(pts)), w, col, o); };

export function skinnedLoft(rings, o, weightFn) {
  const g = loft(rings, o), p = g.attributes.position, n = p.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const w = clamp(weightFn(p.getX(i), p.getY(i), p.getZ(i))); si[i * 4 + 1] = 1; sw[i * 4] = 1 - w; sw[i * 4 + 1] = w; }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  return g;
}
export function mirrorGeo(g) { const m = g.clone(); m.scale(-1, 1, 1); const ix = m.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } m.computeVertexNormals(); return m; }
export const skinned = (g, m, parent, bones, binds) => { const s = new THREE.SkinnedMesh(g, m); s.castShadow = s.receiveShadow = true; s.frustumCulled = false; parent.add(s); binds.push([s, bones]); return s; };

// ---------------------------------------------------------------- suit artwork
function torsoPaint(c) {
  const p = new Painter(1536, 1024, { color: css(c.suit), height: 0.3, rough: 0.78 });
  p.fabric('hex', 0.55, 1.15);
  const pl = css(c.plate), pd = css(c.plateDark), tr = css(c.trim), gl = css(c.glow);
  // back
  for (const m of [0, 1]) { const f = (q) => q.map(([u, v]) => [m ? 1 - u : u, v]); p.panel(rpoly(f([[0.018, 0.86], [0.17, 0.9], [0.235, 0.74], [0.2, 0.56], [0.09, 0.46], [0.018, 0.5]]), 0.012), { color: pd, height: 0.68, bevel: 6 }); p.panel(rpoly(f([[0.03, 0.42], [0.1, 0.4], [0.12, 0.2], [0.03, 0.16]]), 0.01), { color: pd, height: 0.6, bevel: 5 }); p.light(line(f([[0.05, 0.8], [0.13, 0.62], [0.05, 0.52]])), 5, gl); }
  // side ribs
  for (let k = 0; k < 3; k++) both(p, 'panel', { p: [[0.605, 0.12 + k * 0.115], [0.715, 0.16 + k * 0.115], [0.715, 0.25 + k * 0.115], [0.605, 0.21 + k * 0.115]], r: 0.012 }, { color: pd, height: 0.56, bevel: 5, coat: 0.5 });
  // abs
  for (let k = 0; k < 3; k++) both(p, 'panel', { p: [[0.507, 0.08 + k * 0.125], [0.568 + k * 0.006, 0.09 + k * 0.125], [0.575 + k * 0.007, 0.175 + k * 0.128], [0.507, 0.185 + k * 0.128]], r: 0.014 }, { color: pd, height: 0.64, bevel: 7 });
  // chest armour
  both(p, 'panel', { p: [[0.507, 0.47], [0.56, 0.445], [0.65, 0.5], [0.735, 0.6], [0.735, 0.55], [0.65, 0.445], [0.56, 0.395], [0.507, 0.42]], r: 0.006 }, { color: tr, height: 0.74, bevel: 4, coat: 1, rough: 0.25 });
  both(p, 'panel', { p: [[0.509, 0.83], [0.565, 0.895], [0.67, 0.86], [0.735, 0.76], [0.728, 0.61], [0.65, 0.515], [0.56, 0.465], [0.509, 0.49]], r: 0.016 }, { color: pl, height: 0.86, bevel: 9, coat: 1, rough: 0.28, metal: 0.35 });
  both(p, 'seam', { p: [[0.62, 0.84], [0.69, 0.74], [0.685, 0.62], [0.62, 0.55]] }, { width: 3 });
  both(p, 'panel', { p: [[0.64, 0.79], [0.692, 0.735], [0.688, 0.66], [0.64, 0.685]], r: 0.008 }, { color: css(c.plate, 1.25), height: 0.93, bevel: 4, gap: 3, coat: 1, rough: 0.24, metal: 0.4 });
  bothL(p, [[0.6, 0.875], [0.577, 0.74], [0.541, 0.672]], 7.5, gl); bothL(p, [[0.58, 0.41], [0.655, 0.47]], 3.5, gl);
  p.light(line([[0.5, 0.05], [0.5, 0.43]]), 4.5, gl);
  // emblem
  const ex = 0.5 * p.w, ey = (1 - 0.592) * p.h, er = 60;
  p.panel((q) => q.ellipse(0.5, 0.592, (er + 10) / p.w, (er + 10) * 0.92 / p.h, 0, 0, 7), { color: tr, height: 0.95, bevel: 5, coat: 1, rough: 0.2, metal: 0.5 });
  p.panel((q) => q.ellipse(0.5, 0.592, er / p.w, er * 0.92 / p.h, 0, 0, 7), { color: '#070b1c', height: 0.8, bevel: 5, gap: 3, coat: 1, rough: 0.12 });
  p.image((q, emi) => { q.globalAlpha = emi ? 0.8 : 1; drawEmblem(q, ex, ey, 104, gl, '#ffffff'); });
  if (c.tech) { for (const [pts, w] of [[[[0.53, 0.4], [0.6, 0.335], [0.6, 0.24], [0.7, 0.2], [0.7, 0.06]], 4], [[[0.52, 0.29], [0.56, 0.25], [0.56, 0.1]], 3], [[[0.72, 0.86], [0.76, 0.74], [0.76, 0.42], [0.73, 0.34]], 4.5], [[[0.965, 0.9], [0.965, 0.72], [0.93, 0.66], [0.93, 0.2]], 4], [[[0.89, 0.86], [0.85, 0.74], [0.85, 0.48], [0.81, 0.4], [0.81, 0.12]], 4]]) bothL(p, pts, w, gl); for (const [u, v] of [[0.7, 0.06], [0.56, 0.1], [0.73, 0.34], [0.93, 0.2], [0.81, 0.12]]) both(p, 'panel', { p: [[u - 0.008, v - 0.012], [u + 0.008, v - 0.012], [u + 0.008, v + 0.012], [u - 0.008, v + 0.012]], r: 0.003 }, { color: gl, height: 0.8, bevel: 2, glow: gl }); }
  // collar
  p.panel(poly([[0, 0.925], [1, 0.925], [1, 1], [0, 1]]), { color: pl, height: 0.8, bevel: 5, coat: 1, rough: 0.28 }); p.light(line([[0, 0.95], [1, 0.95]]), 3.5, gl);
  for (const [u, v] of [[0.715, 0.7], [0.53, 0.8], [0.56, 0.5], [0.7, 0.23], [0.7, 0.345]]) { p.bolt(u, v, 6); p.bolt(1 - u, v, 6); }
  bothSeam(p, [[0.76, 0.05], [0.76, 0.9]], css(c.suit, 2.4));
  return p;
}
const bothSeam = (p, pts, st) => { p.seam(line(pts), { stitch: st }); p.seam(line(mirror(pts)), { stitch: st }); };
Painter.prototype.seamPoly = function (pts) { return this.seam(line(pts)); };

function wrinkles(p, v, u, amt, n = 5, w = 0.2) { const z = p.z; z.save(); z.filter = 'blur(5px)'; for (let i = 0; i < n; i++) { const y = (1 - v - (i - n / 2) * 0.02) * p.h, x0 = (u - w / 2) * p.w, x1 = (u + w / 2) * p.w; for (const [d, col] of [[0, '#000'], [7, '#fff']]) { z.globalAlpha = amt; z.strokeStyle = col; z.lineWidth = 6; z.beginPath(); z.moveTo(x0, y + d + S(i * 3) * 10); z.quadraticCurveTo((x0 + x1) / 2, y + d + (i % 2 ? 16 : -12), x1, y + d + C(i * 5) * 10); z.stroke(); } } z.restore(); }

function armPaint(c) { // v: 0 shoulder, 1 wrist; outside of the left arm at u = 0.75
  const p = new Painter(768, 1024, { color: css(c.suit), height: 0.3, rough: 0.78 }), pl = css(c.plate), pd = css(c.plateDark), tr = css(c.trim), gl = css(c.glow);
  p.fabric('hex', 0.55, 0.95); wrinkles(p, 0.5, 0.5, 0.4, 6, 0.5); wrinkles(p, 0.16, 0.25, 0.25, 4, 0.4);
  p.panel(rpoly([[0.62, 0.18], [0.88, 0.18], [0.9, 0.34], [0.75, 0.42], [0.6, 0.34]], 0.03), { color: pd, height: 0.62, bevel: 7 }); p.light(line([[0.75, 0.2], [0.75, 0.38]]), 6, gl);
  p.seam(line([[0.25, 0], [0.25, 0.56]]), { stitch: css(c.suit, 2.4) });
  // gauntlet
  p.panel(poly([[-0.1, 0.575], [1.1, 0.575], [1.1, 0.965], [-0.1, 0.965]]), { color: pl, height: 0.72, bevel: 7, coat: 1, rough: 0.28, metal: 0.35 });
  p.panel(poly([[-0.1, 0.575], [1.1, 0.575], [1.1, 0.612], [-0.1, 0.612]]), { color: tr, height: 0.86, bevel: 4, coat: 1, rough: 0.24 });
  p.panel(poly([[-0.1, 0.905], [1.1, 0.905], [1.1, 0.965], [-0.1, 0.965]]), { color: pd, height: 0.8, bevel: 4, coat: 0.9, rough: 0.35 });
  p.panel(rpoly([[0.6, 0.65], [0.9, 0.65], [0.86, 0.86], [0.64, 0.86]], 0.03), { color: css(c.plate, 1.22), height: 0.9, bevel: 6, coat: 1, rough: 0.24, metal: 0.4 });
  p.light(line([[0.69, 0.7], [0.75, 0.82], [0.81, 0.7]]), 6, gl); p.light(line([[0, 0.885], [0.56, 0.885]]), 4, gl); p.light(line([[0.94, 0.885], [1, 0.885]]), 4, gl);
  p.panel(rpoly([[0.16, 0.66], [0.36, 0.66], [0.36, 0.84], [0.16, 0.84]], 0.02), { color: pd, height: 0.62, bevel: 5 }); for (let k = 0; k < 4; k++) p.seam(line([[0.18, 0.69 + k * 0.04], [0.34, 0.69 + k * 0.04]]));
  for (const u of [0.05, 0.45, 0.55, 0.95]) p.bolt(u, 0.64, 5);
  if (c.tech) for (const l of [[[0.02, 0.04], [0.02, 0.3], [0.08, 0.36], [0.08, 0.55]], [[0.5, 0.06], [0.5, 0.24], [0.44, 0.3], [0.44, 0.52]], [[0.28, 0.1], [0.34, 0.17], [0.34, 0.44], [0.3, 0.5]], [[0.66, 0.44], [0.7, 0.5], [0.8, 0.5], [0.84, 0.44]]]) p.light(line(l), 4.5, gl);
  return p;
}
function legPaint(c) {
  const p = new Painter(768, 1024, { color: css(c.suit), height: 0.3, rough: 0.78 }), pl = css(c.plate), pd = css(c.plateDark), tr = css(c.trim), gl = css(c.glow);
  p.fabric('hex', 0.55, 0.95); wrinkles(p, 0.5, 0, 0.35, 6, 0.6); wrinkles(p, 0.05, 0.5, 0.3, 4, 0.6);
  p.panel(rpoly([[0.63, 0.1], [0.87, 0.08], [0.88, 0.34], [0.75, 0.4], [0.62, 0.34]], 0.03), { color: pl, height: 0.68, bevel: 8, coat: 1, rough: 0.3, metal: 0.3 }); p.light(line([[0.75, 0.13], [0.75, 0.33]]), 6, gl);
  p.panel(rpoly([[0.36, 0.43], [0.64, 0.43], [0.68, 0.51], [0.6, 0.575], [0.4, 0.575], [0.32, 0.51]], 0.03), { color: pl, height: 0.9, bevel: 9, coat: 1, rough: 0.28, metal: 0.3 }); p.panel(rpoly([[0.43, 0.47], [0.57, 0.47], [0.55, 0.54], [0.45, 0.54]], 0.02), { color: tr, height: 0.96, bevel: 4, gap: 3 });
  p.panel(rpoly([[0.36, 0.6], [0.64, 0.6], [0.6, 0.78], [0.4, 0.78]], 0.03), { color: pd, height: 0.72, bevel: 7 }); p.light(line([[0.5, 0.62], [0.5, 0.76]]), 6, gl);
  p.panel(poly([[-0.1, 0.8], [1.1, 0.8], [1.1, 1.05], [-0.1, 1.05]]), { color: pl, height: 0.76, bevel: 6, coat: 1, rough: 0.3 }); p.panel(poly([[-0.1, 0.8], [1.1, 0.8], [1.1, 0.835], [-0.1, 0.835]]), { color: tr, height: 0.9, bevel: 4 });
  p.seam(line([[0.25, 0], [0.25, 0.8]]), { stitch: css(c.suit, 2.4) });
  if (c.tech) for (const l of [[[0.52, 0.08], [0.52, 0.24], [0.56, 0.3], [0.56, 0.41]], [[0.95, 0.06], [0.95, 0.3], [0.9, 0.38], [0.9, 0.6], [0.95, 0.66], [0.95, 0.78]], [[0.12, 0.1], [0.12, 0.42], [0.18, 0.5], [0.18, 0.77]], [[0.66, 0.6], [0.72, 0.66], [0.72, 0.78]]]) p.light(line(l), 4.5, gl);
  return p;
}
function domePaint(c) { // shoulder armour: v 0 rim, 1 top
  const p = new Painter(1024, 512, { color: css(c.plate), height: 0.6, rough: 0.28, coat: 1, metal: 0.35 }), tr = css(c.trim), gl = css(c.glow);
  p.panel(poly([[-0.1, 0], [1.1, 0], [1.1, 0.2], [-0.1, 0.2]]), { color: tr, height: 0.85, bevel: 6, coat: 1, rough: 0.22 }); p.light(line([[0, 0.3], [1, 0.3]]), 6, gl);
  for (let k = 0; k < 4; k++) p.panel(rpoly([[0.03 + k * 0.25, 0.4], [0.22 + k * 0.25, 0.4], [0.19 + k * 0.25, 0.72], [0.06 + k * 0.25, 0.72]], 0.02), { color: css(c.plate, 1.2), height: 0.8, bevel: 6, coat: 1, rough: 0.26, metal: 0.4 });
  for (let k = 0; k < 8; k++) p.bolt(0.0 + k * 0.125, 0.1, 6);
  return p;
}
export function woolPaint(c, kind) {
  const p = new Painter(kind === 'torso' ? 1536 : 768, 1024, { color: css(c.coat), height: 0.35, rough: 0.92 }); p.fabric('wool', 1);
  const dk = css(c.coatDark), hi = css(0x34343c);
  if (kind === 'torso') {
    p.panel(rpoly([[0.44, 0.02], [0.62, 0.02], [0.62, 0.55], [0.55, 0.6], [0.44, 0.5]], 0.01), { color: css(c.coat, 1.05), height: 0.55, bevel: 6, coat: 0, rough: 0.92, metal: 0 }); p.c.globalAlpha = 1;
    both(p, 'panel', { p: [[0.505, 0.5], [0.6, 0.92], [0.655, 0.88], [0.625, 0.75], [0.66, 0.735], [0.555, 0.52]], r: 0.008 }, { color: dk, height: 0.8, bevel: 6, coat: 0.25, rough: 0.5, metal: 0 });
    p.panel(poly([[0.505, 0.53], [0.585, 0.93], [0.415, 0.93], [0.495, 0.53]]), { color: '#0a0a0d', height: 0.2, bevel: 4, coat: 0, rough: 0.8, metal: 0 });
    for (const u of [0.455, 0.575]) for (let k = 0; k < 4; k++) p.panel((q) => q.ellipse(u, 0.08 + k * 0.125, 15 / p.w, 15 / p.h, 0, 0, 7), { color: '#2b2b33', height: 0.95, bevel: 4, gap: 4, coat: 1, rough: 0.2, metal: 0.7 });
    both(p, 'panel', { p: [[0.65, 0.12], [0.735, 0.15], [0.735, 0.2], [0.65, 0.17]], r: 0.006 }, { color: dk, height: 0.65, bevel: 4, coat: 0, rough: 0.8, metal: 0 });
    bothSeam(p, [[0.75, 0], [0.75, 0.95]], hi); p.seam(line([[0, 0], [0, 0.95]]), { stitch: hi });
  } else if (kind === 'arm') { wrinkles(p, 0.5, 0.5, 0.5, 7, 0.55); wrinkles(p, 0.15, 0.3, 0.3, 4, 0.5); p.panel(poly([[-0.1, 0.86], [1.1, 0.86], [1.1, 1], [-0.1, 1]]), { color: dk, height: 0.7, bevel: 6, coat: 0.2, rough: 0.55, metal: 0 }); for (let k = 0; k < 3; k++) p.panel((q) => q.ellipse(0.86, 0.89 + k * 0.035, 9 / p.w, 9 / p.h, 0, 0, 7), { color: '#3a3a44', height: 0.95, bevel: 3, gap: 3, coat: 1, rough: 0.2, metal: 0.7 }); p.seam(line([[0.25, 0], [0.25, 0.86]]), { stitch: hi }); }
  if (c.torn) tears(p, kind);
  return p;
}
// clothes after a fall through the sky: ragged holes with loose threads, a sleeve that ends too early, soot
function tears(p, kind) {
  const h = (i) => { const x = S(i * 91.7 + 3.1) * 43758.5; return x - Math.floor(x); }, rag = (cx, cy, rx, ry, a, sd, k = 1) => { const n = 34, l = []; for (let i = 0; i < n; i++) { const q = i / n * P * 2, r = k * (0.62 + 0.5 * h(sd + i * 1.7) * (i % 2 ? 1 : 0.55)), x = Math.cos(q) * rx * r, y = S(q) * ry * r; l.push([cx + x * Math.cos(a) - y * S(a), cy + x * S(a) + y * Math.cos(a)]); } return l; };
  const hole = (cx, cy, rx, ry, a, sd) => { p.panel(poly(rag(cx, cy, rx, ry, a, sd, 1.22)), { color: '#3a3a42', height: 0.62, bevel: 5, coat: 0, rough: 0.96, metal: 0 }); p.panel(poly(rag(cx, cy, rx, ry, a, sd + 9)), { color: '#dcdce2', height: 0.05, bevel: 5, coat: 0.5, rough: 0.35, metal: 0 }); for (let i = 0; i < 4; i++) { const u = -0.6 + 0.4 * i + 0.1 * h(sd + i), y = cy + u * ry * 0.9, w = rx * Math.sqrt(Math.max(0.05, 1 - u * u)) * 0.9; if (h(sd * 3 + i) > 0.3) p.panel(poly([[cx - w, y], [cx + w, y + ry * 0.12 * (h(sd + 4 * i) - 0.5)], [cx + w, y + 0.0035 + ry * 0.12 * (h(sd + 4 * i) - 0.5)], [cx - w, y + 0.0035]]), { color: '#24242a', height: 0.7, bevel: 2, coat: 0, rough: 0.95, metal: 0 }); } };
  if (kind === 'torso') { hole(0.41, 0.72, 0.045, 0.1, 0.5, 1); hole(0.6, 0.3, 0.05, 0.085, -0.6, 2); hole(0.35, 0.36, 0.035, 0.12, 0.25, 3); hole(0.68, 0.66, 0.03, 0.09, 0.2, 4); hole(0.5, 0.14, 0.05, 0.05, 0.1, 5); hole(0.06, 0.6, 0.06, 0.12, 0.5, 6); hole(0.93, 0.35, 0.05, 0.14, -0.3, 7); }
  else { const z = []; for (let i = 0; i <= 28; i++) z.push([-0.05 + 1.1 * i / 28, 0.66 + (i % 2 ? 0.05 : -0.035) + 0.05 * (h(i * 3.3) - 0.5)]); p.panel(poly([...z.map(([x, y]) => [x, y - 0.018]), [1.05, 1.02], [-0.05, 1.02]]), { color: '#3a3a42', height: 0.62, bevel: 5, coat: 0, rough: 0.96, metal: 0 }); p.panel(poly([...z, [1.05, 1.02], [-0.05, 1.02]]), { color: '#dcdce2', height: 0.05, bevel: 5, coat: 0.5, rough: 0.35, metal: 0 }); hole(0.5, 0.3, 0.12, 0.06, 0.3, 11); hole(0.22, 0.47, 0.09, 0.07, -0.4, 12); hole(0.8, 0.5, 0.1, 0.05, 0.2, 13); }
}

// ---------------------------------------------------------------- hands
export const GRIPS = { // [index, middle, ring, little, thumb, spread]
  relaxed: [0.28, 0.42, 0.5, 0.55, 0.35, 0.1], open: [0.0, 0.02, 0.05, 0.08, -0.1, 0.35], wide: [-0.12, -0.1, -0.08, -0.1, -0.35, 1], fist: [1.4, 1.45, 1.48, 1.5, 1.0, 0], point: [0.02, 1.4, 1.45, 1.5, 0.9, 0],
  thumb: [1.42, 1.45, 1.48, 1.5, -0.75, 0], cup: [0.42, 0.45, 0.48, 0.5, 0.15, 0.25], hold: [0.72, 0.78, 0.82, 0.86, 0.6, 0.1], snap: [0.35, 0.95, 1.3, 1.4, 0.95, 0], ball: [0.62, 0.66, 0.7, 0.74, 0.45, 0.5], mitt: [0.12, 0.14, 0.16, 0.18, 0.1, 0.05],
};
export function buildHand(parent, s, gloveM, plateM, accent) {
  const h = grp(parent), k = 1.13; h.scale.setScalar(k);
  mk(loft([{ y: 0.012, rx: 0.021, rz: 0.026 }, { y: -0.015, rx: 0.0205, rz: 0.029, n: 2.3 }, { y: -0.045, rx: 0.0195, rz: 0.038, n: 2.7 }, { y: -0.075, rx: 0.018, rz: 0.041, n: 2.8 }, { y: -0.092, rx: 0.012, rz: 0.036, n: 2.4 }], { seg: 30, rows: 18 }), gloveM, h);
  const thenar = mk(new THREE.SphereGeometry(1, 18, 14), gloveM, h, [-s * 0.008, -0.034, 0.027], [0.35, 0, 0], [0.017, 0.032, 0.02]);
  if (plateM) { mk(loft([{ y: -0.018, rx: 0.006, rz: 0.018, n: 3 }, { y: -0.03, rx: 0.009, rz: 0.027, n: 3.4 }, { y: -0.062, rx: 0.009, rz: 0.03, n: 3.4 }, { y: -0.074, rx: 0.006, rz: 0.024, n: 3 }], { seg: 24, rows: 12 }), plateM, h, [s * 0.0165, 0, 0]); mk(new THREE.CapsuleGeometry(0.0022, 0.03, 4, 8), accent, h, [s * 0.0262, -0.046, 0], [P / 2, 0, 0], null, false); }
  const zs = [0.0285, 0.0098, -0.0092, -0.0268], ls = [[0.033, 0.023, 0.019], [0.037, 0.026, 0.02], [0.034, 0.024, 0.019], [0.026, 0.018, 0.017]], fingers = [];
  const seg = (l, r0, r1, tip) => loft([{ y: r0 * 0.55, rx: r0 * 0.8, rz: r0 * 0.8 }, { y: 0, rx: r0, rz: r0 }, { y: -l * 0.55, rx: (r0 + r1) * 0.485, rz: (r0 + r1) * 0.485 }, { y: -l, rx: r1, rz: r1 }, { y: -l - r1 * (tip ? 0.75 : 0.5), rx: r1 * (tip ? 0.62 : 0.75), rz: r1 * (tip ? 0.62 : 0.75) }], { seg: 16, rows: 10 });
  for (let i = 0; i < 4; i++) { const r = [0.0112, 0.0116, 0.011, 0.0098][i], f = []; let p = grp(h, 0, -0.084 + [0.002, 0, 0.002, 0.007][i], zs[i]); f.push(p); mk(seg(ls[i][0], r, r * 0.95), gloveM, p); if (plateM) mk(new THREE.SphereGeometry(1, 14, 10), plateM, p, [s * r * 0.62, -0.002, 0], [0, 0, 0], [0.0068, 0.0105, 0.0088]); for (let q = 1; q < 3; q++) { p = grp(p, 0, -ls[i][q - 1], 0); f.push(p); mk(seg(ls[i][q], r * (0.97 - q * 0.05), r * (0.9 - q * 0.07), q === 2), gloveM, p); } fingers.push(f); }
  const t0 = grp(h, -s * 0.006, -0.022, 0.034); mk(seg(0.03, 0.0135, 0.0125), gloveM, t0); const t1 = grp(t0, 0, -0.03, 0); mk(seg(0.026, 0.0124, 0.0105, true), gloveM, t1);
  return { h, set(g) { fingers.forEach((f, i) => { const c = g[i], fan = g[5] * (1.5 - i) * -0.13; f[0].rotation.set(fan, 0, -s * c * 0.92); f[1].rotation.z = -s * Math.max(0, c) * 1.08; f[2].rotation.z = -s * Math.max(0, c) * 0.72; }); const th = g[4]; t0.rotation.set(-0.62 + th * 0.36, 0, -s * (0.1 + th * 0.62), 'ZXY'); t1.rotation.set(0.12 + Math.max(0, th) * 0.35, 0, -s * Math.max(-0.2, th) * 0.65); } };
}

// ---------------------------------------------------------------- knitted scarf
export function knitTex(cols, w = 512, h = 512) {
  const c = document.createElement('canvas'), z = document.createElement('canvas'); c.width = z.width = w; c.height = z.height = h; const x = c.getContext('2d'), y = z.getContext('2d'); y.fillStyle = '#202020'; y.fillRect(0, 0, w, h);
  const nx = 16, ny = 20, sx = w / nx, sy = h / ny, R = rng(6);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const col = cols[Math.floor(i / nx * cols.length)]; x.fillStyle = css(col, 0.55); x.fillRect(i * sx, j * sy, sx + 1, sy + 1); for (const m of [0, 1]) { const px = i * sx + sx * 0.5, py = j * sy + sy * (m ? 0.74 : 0.26); for (const [q, st, l] of [[x, css(col, 0.95 + 0.12 * R()), 1], [y, '#e8e8e8', 0]]) { q.save(); q.translate(px, py); q.rotate(m ? -0.5 : 0.5); if (l) { q.fillStyle = st; q.beginPath(); q.ellipse(0, 0, sx * 0.55, sy * 0.24, 0, 0, 7); q.fill(); q.strokeStyle = 'rgba(255,255,255,0.18)'; q.lineWidth = 1; for (let k = -2; k < 3; k++) { q.beginPath(); q.moveTo(-sx * 0.45, k * 2); q.lineTo(sx * 0.45, k * 2 + 2); q.stroke(); } } else { const g = q.createRadialGradient(0, 0, 0, 0, 0, sx * 0.55); g.addColorStop(0, '#fff'); g.addColorStop(1, '#555'); q.fillStyle = g; q.scale(1, sy * 0.45 / sx); q.beginPath(); q.arc(0, 0, sx * 0.55, 0, 7); q.fill(); } q.restore(); } } }
  return { c, z };
}
export function buildScarf(chest, cfg) {
  const { c, z } = knitTex(cfg.scarf), fold = (rep) => { const m = new THREE.MeshPhysicalMaterial({ map: tex(c, true, rep), bumpMap: tex(z, false, rep), bumpScale: 5, roughness: 0.92, sheen: 0.9, sheenRoughness: 0.45, sheenColor: new THREE.Color(cfg.scarf[0]).lerp(new THREE.Color(0xffffff), 0.45), side: THREE.DoubleSide }); return m; };
  const g = grp(chest, 0, DIM.neckY, 0);
  const loop = (rx, rz, y0, tilt, hh, th, seed) => { // soft wrapped band
    const pos = [], uv = [], idx = [], N = 96, M = 20;
    for (let i = 0; i <= N; i++) { const a = (i / N) * P * 2, sg = 1 + 0.05 * S(a * 3 + seed), cx = S(a) * rx * sg, cz = C(a) * rz * sg, cy = y0 - C(a) * tilt + 0.008 * S(a * 2 + seed); for (let j = 0; j <= M; j++) { const b = (j / M) * P * 2, fold2 = 1 + 0.16 * S(b * 3 + a * 2 + seed) + 0.07 * S(a * 9 + b * 2 + seed); const o = C(b) * th * fold2, u = S(b) * hh * (1 + 0.1 * S(a * 4 + seed)); pos.push(cx + S(a) * o, cy + u, cz + C(a) * o); uv.push((j / M) * 1, (i / N) * 5); } }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const q = i * (M + 1) + j, r = q + M + 1; idx.push(q, q + 1, r, r, q + 1, r + 1); }
    const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); ge.setIndex(idx); ge.computeVertexNormals(); return ge;
  };
  const M1 = fold([1, 1]);
  mk(loop(0.098, 0.092, 0.012, 0.012, 0.044, 0.032, 0.5), M1, g); mk(loop(0.122, 0.112, -0.022, 0.02, 0.034, 0.03, 2.2), M1, g);
  // knot + two hanging tails with yarn fringe
  const kx = 0.098; mk(new THREE.SphereGeometry(1, 28, 20), fold([0.5, 0.6]), g, [kx, -0.072, 0.118], [0.2, 0.55, -0.35], [0.042, 0.038, 0.034]);
  const tails = [{ x: kx + 0.018, L: 0.33, w: 0.038, z: 0.122, yaw: 0.05, ph: 0 }, { x: kx - 0.014, L: 0.235, w: 0.036, z: 0.134, yaw: -0.12, ph: 1.7 }].map((T) => {
    const nu = 8, nv = 22, ge = new THREE.BufferGeometry(), pos = new Float32Array((nu * 2 + 2) * (nv + 1) * 3), uv = [], idx = [], W = nu * 2 + 2;
    for (let i = 0; i <= nv; i++) for (let j = 0; j < W; j++) uv.push(j / (W - 1) * 2, i / nv * T.L * 7.5);
    for (let i = 0; i < nv; i++) for (let j = 0; j < W; j++) { const a = i * W + j, b = i * W + ((j + 1) % W); idx.push(a, a + W, b, b, a + W, b + W); }
    ge.setAttribute('position', new THREE.BufferAttribute(pos, 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); ge.setIndex(idx); const m = mk(ge, M1, g); m.frustumCulled = false; m.userData.dyn = true;
    const nf = 11, fr = grp(g), fm = new THREE.MeshStandardMaterial({ color: cfg.scarf[cfg.scarf.length - 1], roughness: 1 }), fringe = Array.from({ length: nf }, (_, i) => mk(tube([V3(0, 0, 0), V3(0.002 * S(i), -0.02, 0), V3(0.004 * S(i * 2.3), -0.045, 0.002 * C(i))], (u) => 0.0034 * (1 + 0.3 * u), { segs: 5, radial: 6 }), fm, fr));
    return { T, set(sx, sz, t, surf) { // centre line hangs down the chest and swings
      const cen = (v) => { const y = -0.085 - v * T.L, k = v * v; return [T.x + T.yaw * v * T.L * 0.55 + sx * k + 0.006 * S(t * 1.6 + T.ph + v * 3) * v, y + (Math.abs(sx) + Math.abs(sz)) * k * 0.3, Math.max(surf(T.x + T.yaw * v * T.L * 0.55 + sx * k, y) + 0.012, T.z - 0.02 * v + sz * k) + 0.004 * S(t * 2.1 + T.ph + v * 4) * v]; };
      let o = 0; for (let i = 0; i <= nv; i++) { const v = i / nv, q = cen(v), w = T.w * (0.7 + 0.35 * smoothstep(0, 0.35, v)); for (let j = 0; j < W; j++) { const front = j <= nu, k = front ? j / nu : 1 - (j - nu - 1) / nu, xx = lerp(-w, w, k), bul = 0.011 * Math.sqrt(Math.max(0, 1 - (2 * k - 1) ** 2)) + 0.002; pos[o++] = q[0] + xx; pos[o++] = q[1] - 0.004 * S(k * P); pos[o++] = q[2] + (front ? bul : -bul * 0.5) - Math.abs(xx) * Math.abs(xx) * 2.5; } }
      ge.attributes.position.needsUpdate = true; ge.computeVertexNormals(); const e = cen(1), e2 = cen(0.93); fr.position.set(e[0], e[1], e[2]); fr.rotation.set(Math.atan2(e2[2] - e[2], e2[1] - e[1]) , 0, -Math.atan2(e2[0] - e[0], e2[1] - e[1])); fringe.forEach((f, i) => { f.position.x = lerp(-T.w * 0.98, T.w * 0.98, i / (nf - 1)); f.rotation.set(0.15 * S(t * 3 + i), 0, 0.12 * S(t * 2.3 + i * 1.3) + sx * 0.8); });
    } };
  });
  return { g, set(sx, sz, t) { const surf = (x, y) => { const yy = y + DIM.neckY; const f = yy > 0.05 ? 0.142 : lerp(0.142, 0.118, clamp((0.05 - yy) / 0.2)); return f * Math.sqrt(Math.max(0.1, 1 - (x / 0.24) ** 2)) * smoothstep(0.42, 0.2, yy); }; for (const q of tails) q.set(sx, sz, t, surf); } };
}

// ---------------------------------------------------------------- whole body
export function buildBody(cfg) {
  const root = new THREE.Group(), body = grp(root), J = { root, body }, binds = []; body.scale.setScalar(cfg.scale ?? 0.86);
  J.hips = grp(body, 0, DIM.hipY, 0); J.spine = grp(J.hips, 0, DIM.spineY, 0); J.chest = grp(J.spine, 0, DIM.chestY, 0); J.neck = grp(J.chest, 0, DIM.neckY, 0); J.head = grp(J.neck, 0, DIM.headY - 0.12, 0.012); J.headC = grp(J.head, 0, 0.12, 0);
  J.sh = {}; J.el = {}; J.hand = {}; J.hip = {}; J.kn = {}; J.an = {};
  const greg = !!cfg.greg, wool = greg, bw = cfg.build ?? 1;
  const accent = new THREE.MeshStandardMaterial({ color: cfg.glow, emissive: cfg.glow, emissiveIntensity: 2.4 });
  const Tp = wool ? woolPaint(cfg, 'torso') : torsoPaint(cfg), Tm = Tp.material({ relief: 2.6, sheen: wool ? 0.5 : 0.15, sheenColor: 0x6a6a80, coat: 0.8 });
  const mats = [Tm];
  const e = wool ? 0.016 : 0;
  const torso = skinnedLoft([{ y: -0.03, rx: 0.15 + e, rz: 0.108 + e }, { y: 0.03, rx: 0.143 + e, rz: 0.104 + e }, { y: 0.1, rx: 0.15 * bw + e, rz: 0.106 + e }, { y: 0.18, rx: 0.172 * bw + e, rz: 0.119 + e, n: 2.15 }, { y: 0.27, rx: 0.2 * bw + e, rz: 0.134 + e, n: 2.3 }, { y: 0.36, rx: 0.212 * bw + e, rz: 0.134 + e, n: 2.35, cz: -0.004 }, { y: 0.43, rx: 0.19 * bw + e, rz: 0.118 + e, n: 2.2, cz: -0.008 }, { y: 0.48, rx: 0.135 + e, rz: 0.093 + e, cz: -0.008 }, { y: 0.515, rx: 0.088, rz: 0.08, cz: -0.004 }, { y: 0.545, rx: 0.079, rz: 0.075 }], { seg: 128, rows: 100, height: Tp.heightFn(), disp: wool ? 0.012 : 0.017 }, (x, y) => smoothstep(0.08, 0.3, y));
  skinned(torso, Tm, J.spine, [J.spine, J.chest], binds);
  // pelvis and belt
  const pelM = wool ? Tm : legMat(cfg); mk(loft([{ y: 0.09, rx: 0.148, rz: 0.107 }, { y: 0.03, rx: 0.156, rz: 0.115 }, { y: -0.05, rx: 0.162, rz: 0.12, n: 2.2 }, { y: -0.11, rx: 0.12, rz: 0.1 }, { y: -0.135, rx: 0.06, rz: 0.06 }], { seg: 48, rows: 24 }), greg ? new THREE.MeshStandardMaterial({ color: 0x111114, roughness: 0.9 }) : new THREE.MeshPhysicalMaterial({ color: cfg.suit, roughness: 0.75 }), J.hips);
  const beltM = new THREE.MeshPhysicalMaterial({ color: greg ? 0x0a0a0c : cfg.belt ?? 0x0a0e24, roughness: 0.45, clearcoat: 0.4 });
  mk(loft([{ y: 0.105, rx: 0.153 + e, rz: 0.112 + e, n: 2.1 }, { y: 0.1, rx: 0.164 + e, rz: 0.122 + e, n: 2.1 }, { y: 0.055, rx: 0.168 + e, rz: 0.126 + e, n: 2.1 }, { y: 0.05, rx: 0.156 + e, rz: 0.114 + e, n: 2.1 }], { seg: 64, rows: 14, caps: false }), beltM, J.hips);
  const steel = new THREE.MeshPhysicalMaterial({ color: greg ? 0xb8bcc8 : cfg.trim, roughness: 0.2, metalness: greg ? 1 : 0.35, clearcoat: 1 }), plateM = new THREE.MeshPhysicalMaterial({ color: cfg.plate ?? 0x222226, roughness: 0.28, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.12 }), darkM = new THREE.MeshPhysicalMaterial({ color: cfg.plateDark ?? 0x111116, roughness: 0.4, metalness: 0.2, clearcoat: 0.7 });
  const rbox = (w, h, d, n = 4) => loft([{ y: h / 2, rx: w * 0.44, rz: d * 0.36, n }, { y: h * 0.44, rx: w / 2, rz: d / 2, n }, { y: -h * 0.44, rx: w / 2, rz: d / 2, n }, { y: -h / 2, rx: w * 0.44, rz: d * 0.36, n }], { seg: 28, rows: 14 });
  mk(rbox(0.085, 0.066, 0.03), steel, J.hips, [0, 0.077, 0.132 + e]); if (!greg) { mk(rbox(0.03, 0.036, 0.012), accent, J.hips, [0, 0.077, 0.149]); for (const s of [1, -1]) for (const [x, z, r] of [[0.098, 0.112, 0.45], [0.155, 0.058, 1.05]]) { const b = grp(J.hips, s * x, 0.066, z); b.rotation.y = s * r; mk(rbox(0.058, 0.078, 0.036), darkM, b); mk(rbox(0.05, 0.016, 0.008), plateM, b, [0, 0.018, 0.018]); mk(new THREE.SphereGeometry(0.004, 8, 6), accent, b, [0, 0.0, 0.019]); } }
  // neck (skin)
  if (!greg) mk(loft([{ y: -0.04, rx: 0.07, rz: 0.066 }, { y: 0.03, rx: 0.056, rz: 0.055 }, { y: 0.11, rx: 0.058, rz: 0.06, cz: 0.004 }], { seg: 32, rows: 10 }), new THREE.MeshPhysicalMaterial({ color: new THREE.Color(cfg.skin).multiply(new THREE.Color(0xe8c0b0)), roughness: 0.55 }), J.neck); else mk(loft([{ y: -0.04, rx: 0.06, rz: 0.058 }, { y: 0.11, rx: 0.05, rz: 0.05 }], { seg: 24, rows: 8 }), new THREE.MeshPhysicalMaterial({ color: 0xe6e6ea, roughness: 0.3, clearcoat: 0.6 }), J.neck);
  // arms
  const Ap = wool ? woolPaint(cfg, 'arm') : armPaint(cfg), Am = Ap.material({ relief: 2.2, sheen: wool ? 0.5 : 0.15, coat: 0.8 }); mats.push(Am);
  const L1 = DIM.L1, L2 = DIM.L2, q = wool ? 0.01 : 0;
  const armG = skinnedLoft([{ y: 0.076, rx: 0.008, rz: 0.008, cx: -0.01 }, { y: 0.07, rx: 0.036, rz: 0.038, cx: -0.008 }, { y: 0.045, rx: 0.062 + q, rz: 0.064 + q, cx: -0.003 }, { y: -0.02, rx: 0.077 + q, rz: 0.079 + q, cx: 0.004 }, { y: -0.12, rx: 0.069 + q, rz: 0.072 + q, cx: 0.004 }, { y: -0.2, rx: 0.057 + q, rz: 0.061 + q }, { y: -L1, rx: 0.052 + q, rz: 0.054 + q }, { y: -L1 - 0.04, rx: 0.053 + q, rz: 0.055 + q }, { y: -L1 - 0.075, rx: wool ? 0.066 : 0.062, rz: wool ? 0.066 : 0.063 }, { y: -L1 - 0.14, rx: wool ? 0.062 : 0.056, rz: wool ? 0.063 : 0.058 }, { y: -L1 - 0.215, rx: wool ? 0.058 : 0.045, rz: wool ? 0.059 : 0.047 }, { y: -L1 - L2 + 0.004, rx: wool ? 0.055 : 0.046, rz: wool ? 0.056 : 0.047 }, { y: -L1 - L2 + 0.012, rx: 0.03, rz: 0.03 }], { seg: 64, rows: 96, height: Ap.heightFn(), disp: 0.011 }, (x, y) => smoothstep(-L1 + 0.055, -L1 - 0.05, y));
  const gloveM = greg ? new THREE.MeshPhysicalMaterial({ color: 0xf2f2f5, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.2 }) : new THREE.MeshPhysicalMaterial({ color: cfg.glove, roughness: 0.6, clearcoat: 0.25, sheen: 0.4, sheenColor: new THREE.Color(0x6a7ab0) });
  const domeP = greg ? null : domePaint(cfg), domeM = domeP?.material({ relief: 2 }); if (domeM) mats.push(domeM);
  const armR = mirrorGeo(armG); armR.setAttribute('skinIndex', armG.attributes.skinIndex); armR.setAttribute('skinWeight', armG.attributes.skinWeight);
  const hands = {};
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const sh = (J.sh[side] = grp(J.chest, s * DIM.sh[0] * Math.sqrt(bw), DIM.sh[1], DIM.sh[2])), el = (J.el[side] = grp(sh, 0, -L1, 0)), wr = (J.hand[side] = grp(el, 0, -L2, 0));
    skinned(s > 0 ? armG : armR, Am, sh, [sh, el], binds);
    if (!greg) {
      // layered shoulder armour rides on a softer joint so it does not cut into the chest
      const pd = (J['pad' + side] = grp(J.chest, s * DIM.sh[0], DIM.sh[1], DIM.sh[2]));
      const dome = (r, y0, h) => loft([{ y: y0, rx: r * 0.985, rz: r * 1.02 }, { y: y0 + h * 0.12, rx: r, rz: r * 1.04 }, { y: y0 + h * 0.45, rx: r * 0.9, rz: r * 0.95 }, { y: y0 + h * 0.78, rx: r * 0.6, rz: r * 0.66 }, { y: y0 + h * 0.95, rx: r * 0.3, rz: r * 0.33 }, { y: y0 + h, rx: r * 0.01, rz: r * 0.01 }], { seg: 56, rows: 30, height: domeP.heightFn(), disp: 0.01, caps: false });
      domeM.side = THREE.DoubleSide; const a = grp(pd, s * 0.016, 0.004, 0); a.rotation.z = s * -0.62; mk(dome(0.104, -0.02, 0.098), domeM, a); const b = grp(pd, s * 0.026, -0.036, 0); b.rotation.z = s * -0.86; mk(dome(0.091, -0.02, 0.08), darkM, b); darkM.side = THREE.DoubleSide;
    } else if (cfg.armband && s > 0) mk(loft([{ y: -0.13, rx: 0.084, rz: 0.086 }, { y: -0.135, rx: 0.087, rz: 0.089 }, { y: -0.185, rx: 0.084, rz: 0.086 }, { y: -0.19, rx: 0.08, rz: 0.082 }], { seg: 40, rows: 10, caps: false }), new THREE.MeshPhysicalMaterial({ color: cfg.armband, emissive: cfg.armband, emissiveIntensity: 0.55, roughness: 0.4, clearcoat: 0.5, side: THREE.DoubleSide }), sh);
    if (!greg && side === 'L') { const w = grp(el, 0, -0.145, 0.058); w.rotation.x = -0.06; mk(rbox(0.066, 0.09, 0.02), darkM, w); const sc = document.createElement('canvas'); sc.width = 128; sc.height = 176; const x = sc.getContext('2d'); x.fillStyle = '#04121c'; x.fillRect(0, 0, 128, 176); x.fillStyle = css(cfg.glow); x.font = 'bold 30px sans-serif'; x.fillText('B.W.', 30, 40); for (let k = 0; k < 5; k++) x.fillRect(16, 60 + k * 20, 40 + ((k * 37) % 56), 9); mk(new THREE.PlaneGeometry(0.052, 0.074), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: tex(sc), emissiveIntensity: 1.3, roughness: 0.1 }), w, [0, 0, 0.0106], [0, 0, 0], null, false); }
    hands[side] = buildHand(wr, s, gloveM, greg ? null : plateM, accent);
    if (!greg) mk(loft([{ y: 0.018, rx: 0.046, rz: 0.047 }, { y: 0.0, rx: 0.042, rz: 0.043 }, { y: -0.012, rx: 0.031, rz: 0.035 }], { seg: 28, rows: 8, caps: false }), gloveM, wr); else mk(loft([{ y: 0.03, rx: 0.026, rz: 0.028 }, { y: -0.01, rx: 0.025, rz: 0.03 }], { seg: 24, rows: 6, caps: false }), gloveM, wr);
  }
  // legs
  const Lm = greg ? new THREE.MeshPhysicalMaterial({ color: 0x141418, roughness: 0.85, sheen: 0.4 }) : legMat(cfg); if (!greg) mats.push(Lm);
  const LpH = greg ? null : cfg._legP.heightFn(), T1 = DIM.T1, T2 = DIM.T2;
  const legG = skinnedLoft([{ y: 0.05, rx: 0.06, rz: 0.07 }, { y: 0.02, rx: 0.088, rz: 0.098 }, { y: -0.08, rx: 0.095, rz: 0.104 }, { y: -0.22, rx: 0.083, rz: 0.09 }, { y: -0.36, rx: 0.066, rz: 0.072 }, { y: -T1, rx: 0.062, rz: 0.069, cz: 0.004 }, { y: -T1 - 0.08, rx: 0.062, rz: 0.067 }, { y: -T1 - 0.17, rx: 0.064, rz: 0.07, cz: -0.006 }, { y: -T1 - 0.29, rx: 0.055, rz: 0.058 }, { y: -T1 - 0.36, rx: 0.058, rz: 0.062 }, { y: -T1 - T2 + 0.01, rx: 0.056, rz: 0.064, cz: 0.006 }], { seg: 56, rows: 90, height: LpH, disp: 0.012 }, (x, y) => smoothstep(-T1 + 0.07, -T1 - 0.07, y));
  const legR = mirrorGeo(legG); legR.setAttribute('skinIndex', legG.attributes.skinIndex); legR.setAttribute('skinWeight', legG.attributes.skinWeight);
  const bootM = new THREE.MeshPhysicalMaterial({ color: greg ? 0x0c0c10 : cfg.plate, roughness: 0.32, clearcoat: 0.9, metalness: greg ? 0 : 0.25 }), soleM = new THREE.MeshStandardMaterial({ color: 0x0a0b12, roughness: 0.9 });
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const hp = (J.hip[side] = grp(J.hips, s * DIM.hip[0], DIM.hip[1], 0)), kn = (J.kn[side] = grp(hp, 0, -T1, 0)), an = (J.an[side] = grp(kn, 0, -T2, 0));
    skinned(s > 0 ? legG : legR, Lm, hp, [hp, kn], binds);
    if (cfg.torn) { const rip = (par, y, az, w, hh, r, sd) => { const n = 30, m = 7, ps = [], ix = [], hs = (i) => { const x = S(i * 57.3 + sd * 11.7) * 43758.5; return x - Math.floor(x); }; for (let j = 0; j <= m; j++) for (let i = 0; i < n; i++) { const q = i / n * P * 2, k = (j / m) * (0.6 + 0.4 * hs(i) * (i % 2 ? 1 : 0.4)), a = az + Math.cos(q) * w * k / r, yy = y + S(q) * hh * k, R = r + 0.0035 - 0.003 * (j / m); ps.push(R * S(a), yy, R * Math.cos(a) + 0.002); } for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n, c = a + n, d = b + n; ix.push(a, c, b, b, c, d); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ps, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(ps.length / 3 * 2), 2)); g.setIndex(ix); g.computeVertexNormals(); mk(g, new THREE.MeshPhysicalMaterial({ color: 0xdcdce2, roughness: 0.35, clearcoat: 0.5, side: THREE.DoubleSide }), par); }; if (s > 0) { rip(hp, -0.2, 0.2, 0.06, 0.09, 0.089, 1); rip(kn, -0.16, -0.3, 0.045, 0.07, 0.069, 2); } else { rip(hp, -0.13, -0.35, 0.05, 0.06, 0.1, 3); rip(kn, -0.05, 0.1, 0.05, 0.08, 0.069, 4); } }
    const foot = loft([{ y: -0.085, rx: 0.03, rz: 0.03, cz: 0.012 }, { y: -0.075, rx: 0.052, rz: 0.048, cz: 0.008 }, { y: -0.01, rx: 0.056, rz: 0.054, cz: -0.002, n: 2.3 }, { y: 0.07, rx: 0.06, rz: 0.043, cz: -0.012, n: 2.4 }, { y: 0.13, rx: 0.062, rz: 0.036, cz: -0.02, n: 2.4 }, { y: 0.175, rx: 0.045, rz: 0.026, cz: -0.028 }, { y: 0.19, rx: 0.02, rz: 0.012, cz: -0.032 }], { seg: 36, rows: 34 }); foot.rotateX(P / 2); foot.scale(1, -1, 1); { const ix = foot.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } foot.computeVertexNormals(); }
    mk(foot, bootM, an, [0, -0.012, 0]); const sole = loft([{ y: 0, rx: 0.062, rz: 0.142, n: 2.6, cz: 0.052 }, { y: -0.012, rx: 0.066, rz: 0.146, n: 2.6, cz: 0.052 }, { y: -0.028, rx: 0.064, rz: 0.143, n: 2.6, cz: 0.052 }], { seg: 44, rows: 8 }); mk(sole, soleM, an, [0, -0.047, 0]); if (!greg) mk(loft([{ y: 0.003, rx: 0.0645, rz: 0.145, n: 2.6, cz: 0.052 }, { y: -0.003, rx: 0.0645, rz: 0.145, n: 2.6, cz: 0.052 }], { seg: 44, rows: 2, caps: false }), accent, an, [0, -0.046, 0]);
  }
  // Greg's long coat
  let skirt = null;
  if (greg) {
    const cm = Am.clone(); cm.side = THREE.DoubleSide; cm.map = Am.map.clone(); cm.map.repeat.set(2, 0.4); cm.normalMap = Am.normalMap.clone(); cm.normalMap.repeat.set(2, 0.4);
    skirt = mk(loft([{ y: 0.08, rx: 0.168, rz: 0.126 }, { y: -0.1, rx: 0.192, rz: 0.15 }, { y: -0.35, rx: 0.226, rz: 0.19 }, { y: -0.62, rx: 0.262, rz: 0.224 }], { seg: cfg.torn ? 220 : 90, rows: 26, caps: false, arc: [0.525, 1.475], fn: (x, y, z, u, v) => { const f = 1 + 0.05 * v * S(u * P * 2 * 7); if (cfg.torn) { const q = u * 23, k = q - Math.floor(q), r = S(Math.floor(q) * 91.7 + 2) * 43758.5, a = r - Math.floor(r), q2 = u * 61, k2 = q2 - Math.floor(q2); y += (0.34 * a * a * (1 - Math.abs(2 * k - 1)) + 0.05 * (1 - Math.abs(2 * k2 - 1))) * v ** 1.6; } return [x * f, y, z * f]; } }), new THREE.MeshPhysicalMaterial({ color: cfg.coat, roughness: 0.92, sheen: 0.4, sheenColor: new THREE.Color(0x6a6a80), side: THREE.DoubleSide }), J.hips);
    // popped collar
    const col = loft([{ y: -0.05, rx: 0.108, rz: 0.098 }, { y: 0.02, rx: 0.122, rz: 0.108 }, { y: 0.1, rx: 0.152, rz: 0.132 }, { y: 0.112, rx: 0.156, rz: 0.136 }], { seg: 60, rows: 16, caps: false, arc: [0.62, 1.38], fn: (x, y, z, u, v) => { const k = Math.abs(u - 1) / 0.38; return [x, y - 0.035 * v * smoothstep(0.6, 1, k), z]; } }); mk(col, new THREE.MeshPhysicalMaterial({ color: 0x121216, roughness: 0.7, sheen: 0.6, sheenColor: new THREE.Color(0x7a7a90), side: THREE.DoubleSide }), J.neck, [0, -0.005, -0.01]);
  }
  const scarf = cfg.scarf ? buildScarf(J.chest, cfg) : null;
  root.updateMatrixWorld(true);
  for (const [m, bones] of binds) m.bind(new THREE.Skeleton(bones));
  return { root, J, hands, scarf, skirt, accent, mats };
}
function legMat(cfg) { if (cfg._legM) return cfg._legM; cfg._legP = legPaint(cfg); return (cfg._legM = cfg._legP.material({ relief: 2.2, coat: 0.8, sheen: 0.15 })); }
