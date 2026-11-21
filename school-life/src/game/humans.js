// Detailed people: faces (eyes that blink, nose, ears, brows, lips), 10 hairstyles (long
// styles swing when people move), 8 skin tones, 3 body types, 3 heights per gender and
// outfits (white tee / tank top / grey tech fleece + jeans / black shorts / fleece joggers).
// Every part is instanced: one draw call per part type for everybody.
import * as THREE from 'three';
import { LOOK, BODY, COLORS } from '../config.js';

const PI = Math.PI;
const BASE_H = 1.753; // the rig is modelled for a 5'9" person and scaled to each height

export const BODY_TYPES = {
  slim: { sh: 0.94, tw: 0.88, td: 0.9, limb: 0.86, hip: 0.95 },
  average: { sh: 1, tw: 1, td: 1, limb: 1, hip: 1 },
  broad: { sh: 1.12, tw: 1.13, td: 1.12, limb: 1.15, hip: 1.07 },
};

const HAIR = { crop: 1, buzz: 1, fade: 1, afro: 1, twists: 1, long: 1, ponytail: 1, bun: 1, braids: 1, puffs: 1 };
export const HAIR_STYLES = Object.keys(HAIR);

// ---------------------------------------------------------------- geometry helpers
function merge(list) {
  let total = 0;
  const hasTone = list.some((g) => g.attributes.tone);
  for (const g of list) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  const uv = new Float32Array(total * 2);
  const tone = hasTone ? new Float32Array(total) : null;
  const idx = [];
  let off = 0;
  for (const g of list) {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, off * 3);
    if (!g.attributes.normal) g.computeVertexNormals();
    nor.set(g.attributes.normal.array, off * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, off * 2);
    if (tone && g.attributes.tone) tone.set(g.attributes.tone.array, off);
    if (g.index) {
      const I = g.index.array;
      for (let i = 0; i < I.length; i++) idx.push(I[i] + off);
    } else for (let i = 0; i < n; i++) idx.push(i + off);
    off += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (tone) out.setAttribute('tone', new THREE.BufferAttribute(tone, 1));
  out.setIndex(idx);
  return out;
}

function setTone(g, fn) {
  const p = g.attributes.position;
  const t = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) t[i] = fn(p.getX(i), p.getY(i), p.getZ(i)) ? 1 : 0;
  g.setAttribute('tone', new THREE.BufferAttribute(t, 1));
  return g;
}

function sphere(r, sx, sy, sz, ws = 14, hs = 10, x = 0, y = 0, z = 0) {
  const g = new THREE.SphereGeometry(r, ws, hs);
  g.scale(sx, sy, sz);
  g.translate(x, y, z);
  return g;
}

/** Capsule whose radius goes from r0 (top) to r1 (bottom): smooth elbows and knees. */
function taper(r0, r1, len, sz = 1) {
  const R = Math.max(r0, r1);
  const g = new THREE.CapsuleGeometry(R, len, 5, 12);
  const p = g.attributes.position;
  const half = len / 2 + R;
  for (let i = 0; i < p.count; i++) {
    const t = Math.max(0, Math.min(1, (half - p.getY(i)) / (2 * half)));
    const k = (r0 + (r1 - r0) * t) / R;
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * k * sz);
  }
  g.computeVertexNormals();
  return g;
}

function capsule(r, len, sx = 1, sz = 1, cap = 4, rad = 10) {
  const g = new THREE.CapsuleGeometry(r, len, cap, rad);
  g.scale(sx, 1, sz);
  return g;
}

/** Torso from elliptical rings [y, halfWidth, halfDepth]; rounded-box cross-section. */
function torsoGeo(ringsIn, { segs = 20, n = 2.6, bust = 0, tone = null, sub = 1 } = {}) {
  // optional extra rings in between (finer tone edges for tank tops)
  const rings = [];
  for (let i = 0; i < ringsIn.length; i++) {
    if (i > 0 && sub > 1) {
      const a = ringsIn[i - 1], b = ringsIn[i];
      for (let k = 1; k < sub; k++) {
        const t = k / sub;
        rings.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
      }
    }
    rings.push(ringsIn[i]);
  }
  const pos = [];
  const tones = [];
  const R = rings.length;
  for (let r = 0; r < R; r++) {
    const [y, hw, hd] = rings[r];
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * PI * 2;
      const c = Math.cos(a), sn = Math.sin(a);
      const x = hw * Math.sign(c) * Math.pow(Math.abs(c), 2 / n);
      let z = hd * Math.sign(sn) * Math.pow(Math.abs(sn), 2 / n);
      if (bust && sn > 0) z += bust * Math.pow(sn, 3) * Math.exp(-((y - 0.22) ** 2) / 0.0035) * (1 - 0.5 * Math.abs(c));
      pos.push(x, y, z);
      tones.push(tone ? (tone(x, y, z, hw, hd, c, sn) ? 1 : 0) : 0);
    }
  }
  const top = R * segs, bot = top + 1;
  pos.push(0, rings[R - 1][0] + 0.004, 0, 0, rings[0][0] - 0.004, 0);
  tones.push(tone ? tones[(R - 1) * segs] : 0, 0);
  const idx = [];
  for (let r = 0; r < R - 1; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * segs + s, b = r * segs + ((s + 1) % segs);
      const c = a + segs, d = b + segs;
      idx.push(a, c, b, b, c, d);
    }
  }
  for (let s = 0; s < segs; s++) {
    idx.push((R - 1) * segs + s, top, (R - 1) * segs + ((s + 1) % segs));
    idx.push(s, (s + 1) % segs, bot);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0.5), 2));
  g.setAttribute('tone', new THREE.Float32BufferAttribute(tones, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const MALE_RINGS = [[-0.155, 0.18, 0.126], [-0.07, 0.163, 0.116], [0.04, 0.152, 0.106], [0.14, 0.158, 0.107], [0.24, 0.172, 0.113], [0.32, 0.188, 0.114], [0.38, 0.198, 0.106], [0.42, 0.172, 0.088], [0.455, 0.1, 0.064], [0.47, 0.056, 0.046]];
const FEMALE_RINGS = [[-0.155, 0.192, 0.128], [-0.07, 0.168, 0.117], [0.03, 0.13, 0.096], [0.12, 0.136, 0.094], [0.21, 0.148, 0.1], [0.29, 0.158, 0.098], [0.35, 0.168, 0.092], [0.4, 0.146, 0.078], [0.435, 0.084, 0.056], [0.45, 0.05, 0.042]];

// head-centre space: the head ellipsoid has semi-axes a=0.094, b=0.117, c=0.104 (face = +z)
const HA = 0.094, HB = 0.117, HC = 0.104;
/** Hair cap with a natural hairline: high at the forehead, lower at the temples, down to the nape. */
function hairCap(k, front = 0.34, back = 0.7, ky = k) {
  const g = new THREE.SphereGeometry(1, 32, 20);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const a = Math.atan2(x, z); // 0 = face, +-PI = back
    const hl = PI * (front + (back - front) * ((1 - Math.cos(a)) / 2) + 0.03 * Math.exp(-((Math.abs(a) - PI * 0.42) ** 2) / 0.08));
    const th = Math.acos(Math.max(-1, Math.min(1, y)));
    if (th > hl) {
      const r = Math.sin(hl);
      const h = Math.hypot(x, z) || 1;
      x = (x / h) * r;
      z = (z / h) * r;
      y = Math.cos(hl);
    }
    p.setXYZ(i, x * HA * k, y * HB * ky, z * HC * k);
  }
  g.computeVertexNormals();
  return g;
}

/** Points on a sphere (Fibonacci) as unit vectors. */
function fib(n) {
  const out = [];
  const ga = PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    out.push([Math.cos(ga * i) * r, y, Math.sin(ga * i) * r]);
  }
  return out;
}

function rnd(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Hair geometry for each style: { cap, dangle?: {geo, pivot, amp} } in head-centre space. */
function hairGeometries() {
  const H = {};
  const capFront = (k = 1.07, front = 0.42) => hairCap(k, front - 0.06, 0.7);
  // 1. classic crop: soft volume + a short fringe
  {
    const top = hairCap(1.075, 0.33, 0.69, 1.1);
    top.translate(0, 0.004, -0.002);
    const sweep = sphere(1, HA * 0.62, 0.012, 0.016, 12, 6, 0.012, 0.074, 0.08);
    sweep.rotateZ(-0.12);
    H.crop = { cap: merge([top, sweep]) };
  }
  // 2. buzz cut: close to the head
  H.buzz = { cap: hairCap(1.022, 0.36, 0.66) };
  // 3. fade with a curly top
  {
    const sides = H.buzz.cap.clone();
    const top = new THREE.SphereGeometry(1, 20, 8, 0, PI * 2, 0, PI * 0.5);
    top.scale(HA * 0.96, 0.05, HC * 0.98);
    top.translate(0, 0.072, -0.004);
    const curls = [];
    const R = rnd(31);
    for (let i = 0; i < 26; i++) {
      const a = R() * PI * 2, rr = Math.sqrt(R()) * 0.8;
      const x = Math.cos(a) * rr * HA * 0.92, z = Math.sin(a) * rr * HC * 0.92;
      const y = 0.072 + 0.05 * Math.sqrt(Math.max(0, 1 - rr * rr)) + 0.004;
      const c = new THREE.IcosahedronGeometry(0.019 + R() * 0.006, 0);
      c.translate(x, y, z);
      curls.push(c);
    }
    H.fade = { cap: merge([sides, top, ...curls]) };
  }
  // 4. afro: a cloud of soft puffs around the head (never covering the face)
  {
    const parts = [hairCap(1.06, 0.34, 0.72)];
    const R = rnd(41);
    for (const [ux, uy, uz] of fib(46)) {
      if (uy < -0.25) continue; // below the jaw
      if (uz > 0.3 && uy < 0.42) continue; // the face
      if (uz > 0.6 && uy < 0.62) continue;
      const k = 1.32 + R() * 0.08;
      const p = new THREE.IcosahedronGeometry(0.052 + R() * 0.016, 1);
      p.translate(ux * HA * k, uy * HB * k * 0.96 + 0.03, uz * HC * k - 0.01);
      parts.push(p);
    }
    H.afro = { cap: merge(parts) };
  }
  // 5. twists: short twists all over, they bounce a little
  {
    const twists = [];
    const R = rnd(53);
    for (const [ux, uy, uz] of fib(40)) {
      if (uy < 0.05) continue;
      if (uz > 0.55 && uy < 0.55) continue;
      const len = 0.05 + R() * 0.03;
      const t = new THREE.CapsuleGeometry(0.0115, len, 2, 6);
      t.translate(0, len / 2, 0);
      const dir = new THREE.Vector3(ux * 0.9, Math.max(0.2, uy), uz * 0.9).normalize();
      dir.y -= 0.35;
      dir.normalize();
      t.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
      t.translate(ux * HA * 1.03, uy * HB * 1.03, uz * HC * 1.03);
      twists.push(t);
    }
    const pivot = new THREE.Vector3(0, -0.06, 0);
    const tg = merge(twists);
    tg.translate(-pivot.x, -pivot.y, -pivot.z);
    H.twists = { cap: capFront(1.05, 0.45), dangle: { geo: tg, pivot, amp: 0.25 } };
  }
  // 6. long & straight: fringe-swept cap, side strands and a back panel that swings
  {
    const cap = capFront(1.085, 0.44);
    const sideL = capsule(0.016, 0.17, 1.6, 0.8);
    sideL.translate(0.088, -0.07, 0.03);
    const sideR = sideL.clone();
    sideR.translate(-0.176, 0, 0);
    const back = capsule(0.098, 0.25, 1.12, 0.36, 4, 14);
    back.translate(0, -0.2, -0.07);
    const pivot = new THREE.Vector3(0, 0.02, -0.06);
    H.long = { cap: merge([cap, sideL, sideR]), dangle: { geo: merge([back]).translate(-pivot.x, -pivot.y, -pivot.z), pivot, amp: 1 } };
  }
  // 7. ponytail: hair pulled back, a scrunchie and a swinging tail
  {
    const cap = hairCap(1.042, 0.355, 0.68);
    const tie = new THREE.TorusGeometry(0.022, 0.008, 6, 12);
    tie.translate(0, 0.035, -0.112);
    const tail = new THREE.CapsuleGeometry(0.034, 0.21, 4, 10);
    const tp = tail.attributes.position;
    for (let i = 0; i < tp.count; i++) {
      const t = Math.min(1, Math.max(0, (0.14 - tp.getY(i)) / 0.3));
      const k = 1 - 0.55 * t;
      tp.setX(i, tp.getX(i) * k);
      tp.setZ(i, tp.getZ(i) * k * 0.85);
    }
    tail.computeVertexNormals();
    tail.translate(0, -0.12, -0.02);
    const pivot = new THREE.Vector3(0, 0.035, -0.118);
    H.ponytail = { cap: merge([cap, tie]), dangle: { geo: tail, pivot, amp: 1.3 } };
  }
  // 8. top bun
  {
    const cap = hairCap(1.04, 0.355, 0.68);
    const bun = sphere(0.052, 1, 0.82, 1, 16, 10, 0, 0.122, -0.04);
    const base = new THREE.TorusGeometry(0.034, 0.009, 6, 14);
    base.rotateX(PI / 2);
    base.translate(0, 0.104, -0.038);
    H.bun = { cap: merge([cap, bun, base]) };
  }
  // 9. box braids: many braids hanging down the back and sides (they swing)
  {
    const cap = capFront(1.06, 0.46);
    const braids = [];
    const R = rnd(67);
    const n = 18;
    for (let i = 0; i < n; i++) {
      const a = PI * (0.08 + (0.84 * i) / (n - 1)); // around the back from ear to ear
      const x = Math.cos(a) * HA * 1.02, z = -Math.sin(a) * HC * 1.0;
      const len = 0.3 + R() * 0.08;
      const br = new THREE.CapsuleGeometry(0.0105, len, 2, 5);
      br.translate(x * 1.05, -len / 2 + 0.0, z * 1.05 - 0.01);
      braids.push(br);
    }
    const pivot = new THREE.Vector3(0, 0.0, -0.03);
    const g = merge(braids);
    g.translate(-pivot.x, -pivot.y, -pivot.z);
    H.braids = { cap, dangle: { geo: g, pivot, amp: 0.9 } };
  }
  // 10. afro puffs: two puffs that bounce
  {
    const cap = hairCap(1.04, 0.355, 0.68);
    const puffs = [];
    const R = rnd(79);
    for (const sx of [-1, 1]) {
      for (const [ux, uy, uz] of fib(16)) {
        const p = new THREE.IcosahedronGeometry(0.03 + R() * 0.01, 1);
        p.translate(sx * 0.074 + ux * 0.04, 0.1 + uy * 0.038, -0.025 + uz * 0.04);
        puffs.push(p);
      }
    }
    const pivot = new THREE.Vector3(0, 0.07, -0.02);
    const g = merge(puffs);
    g.translate(-pivot.x, -pivot.y, -pivot.z);
    H.puffs = { cap, dangle: { geo: g, pivot, amp: 0.35 } };
  }
  return H;
}

// ---------------------------------------------------------------- textures
function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function faceTexture() {
  const W = 512, H = 256;
  const c = canvas(W, H), ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);
  const cx = 128;
  // soft shading: eye sockets, cheeks, under the nose, jaw
  const blob = (x, y, rx, ry, col) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
    ctx.translate(-x, -y);
    ctx.fillStyle = g;
    ctx.fillRect(x - Math.max(rx, ry), y - Math.max(rx, ry), Math.max(rx, ry) * 2, Math.max(rx, ry) * 2);
    ctx.restore();
  };
  for (const s of [-1, 1]) {
    blob(cx + s * 30, 124, 18, 10, 'rgba(150,95,80,.22)');
    blob(cx + s * 34, 150, 16, 12, 'rgba(255,120,110,.16)');
  }
  blob(cx, 152, 10, 6, 'rgba(120,70,55,.25)');
  // lips
  ctx.fillStyle = 'rgba(176,82,78,.9)';
  ctx.beginPath();
  ctx.moveTo(cx - 17, 163);
  ctx.quadraticCurveTo(cx - 8, 157, cx - 2, 159.5);
  ctx.quadraticCurveTo(cx, 158.5, cx + 2, 159.5);
  ctx.quadraticCurveTo(cx + 8, 157, cx + 17, 163);
  ctx.quadraticCurveTo(cx, 166, cx - 17, 163);
  ctx.fill();
  ctx.fillStyle = 'rgba(192,96,90,.88)';
  ctx.beginPath();
  ctx.moveTo(cx - 16, 163.5);
  ctx.quadraticCurveTo(cx, 174, cx + 16, 163.5);
  ctx.quadraticCurveTo(cx, 166.5, cx - 16, 163.5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,35,35,.75)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - 17, 163);
  ctx.quadraticCurveTo(cx, 166.5, cx + 17, 163);
  ctx.stroke();
  // chin dimple + philtrum
  blob(cx, 181, 9, 5, 'rgba(140,90,70,.14)');
  blob(cx, 156, 3, 3, 'rgba(140,90,70,.18)');
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function irisTexture() {
  const S = 64;
  const c = canvas(S, S), ctx = c.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, S, S);
  const g = ctx.createRadialGradient(S / 2, S / 2, 4, S / 2, S / 2, S / 2);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.55, '#d9d9d9');
  g.addColorStop(0.86, '#8c8c8c');
  g.addColorStop(1, '#2a2a2a');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S / 2, 0, PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(80,80,80,.35)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * PI * 2;
    ctx.beginPath();
    ctx.moveTo(S / 2 + Math.cos(a) * 9, S / 2 + Math.sin(a) * 9);
    ctx.lineTo(S / 2 + Math.cos(a) * 28, S / 2 + Math.sin(a) * 28);
    ctx.stroke();
  }
  ctx.fillStyle = '#050505';
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, 10.5, 0, PI * 2);
  ctx.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function strandTexture(seed, curly = false) {
  const S = 256;
  const R = rnd(seed);
  const c = canvas(S, S), ctx = c.getContext('2d');
  ctx.fillStyle = '#b4b4b4';
  ctx.fillRect(0, 0, S, S);
  for (let k = 0; k < (curly ? 2200 : 1600); k++) {
    ctx.strokeStyle = R() < 0.5 ? 'rgba(255,255,255,.2)' : 'rgba(0,0,0,.24)';
    ctx.lineWidth = 0.8 + R();
    const x = R() * S, y = R() * S;
    ctx.beginPath();
    if (curly) {
      ctx.arc(x, y, 2 + R() * 4, R() * 6, R() * 6 + 3);
    } else {
      ctx.moveTo(x, y);
      ctx.lineTo(x + (R() - 0.5) * 6, y + 20 + R() * 30);
    }
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 3);
  return t;
}

// ---------------------------------------------------------------- materials (two-tone)
function twoTone(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float tone;\nattribute vec3 color2;\nvarying float vTone;\nvarying vec3 vColor2;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTone = tone;\nvColor2 = color2;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vTone;\nvarying vec3 vColor2;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vColor2, step(0.5, vTone));');
  };
  mat.customProgramCacheKey = () => 'twoTone';
  return mat;
}

// ---------------------------------------------------------------- the rig
export class HumanRig {
  constructor() {
    const o = () => new THREE.Object3D();
    this.root = o();
    this.hips = o(); this.spine = o(); this.chest = o(); this.neck = o(); this.head = o();
    this.shL = o(); this.elL = o(); this.wrL = o();
    this.shR = o(); this.elR = o(); this.wrR = o();
    this.hipL = o(); this.knL = o(); this.anL = o();
    this.hipR = o(); this.knR = o(); this.anR = o();
    this.root.add(this.hips);
    this.hips.position.y = 0.95;
    this.hips.add(this.spine); this.spine.position.y = 0.06;
    this.spine.add(this.chest); this.chest.position.y = 0.2;
    this.chest.add(this.neck); this.neck.position.y = 0.24;
    this.neck.add(this.head); this.head.position.y = 0.07;
    this.chest.add(this.shL); this.shL.position.set(0.19, 0.2, 0);
    this.chest.add(this.shR); this.shR.position.set(-0.19, 0.2, 0);
    this.shL.add(this.elL); this.elL.position.y = -0.28;
    this.shR.add(this.elR); this.elR.position.y = -0.28;
    this.elL.add(this.wrL); this.wrL.position.y = -0.25;
    this.elR.add(this.wrR); this.wrR.position.y = -0.25;
    this.hips.add(this.hipL); this.hipL.position.set(0.095, -0.03, 0);
    this.hips.add(this.hipR); this.hipR.position.set(-0.095, -0.03, 0);
    this.hipL.add(this.knL); this.knL.position.y = -0.43;
    this.hipR.add(this.knR); this.knR.position.y = -0.43;
    this.knL.add(this.anL); this.anL.position.y = -0.41;
    this.knR.add(this.anR); this.anR.position.y = -0.41;
  }

  setLook(look) {
    const bt = BODY_TYPES[look.body] || BODY_TYPES.average;
    const f = look.gender === 'female';
    const sh = (f ? 0.9 : 1) * bt.sh;
    this.shL.position.x = 0.19 * sh;
    this.shR.position.x = -0.19 * sh;
    const hip = (f ? 1.07 : 1) * bt.hip;
    this.hipL.position.x = 0.095 * hip;
    this.hipR.position.x = -0.095 * hip;
    this.scale = look.heightM / BASE_H;
    this.root.scale.setScalar(this.scale);
  }
}

// ---------------------------------------------------------------- looks
/** Resolve a saved look (indices) into colors + meters. */
export function resolveLook(l) {
  const g = l.gender === 'female' ? 'female' : 'male';
  const styles = LOOK.hairStyles[g].map((s) => s[0]);
  const hi = BODY[g].heights[Math.max(0, Math.min(2, l.height | 0))];
  return {
    gender: g,
    skinHex: LOOK.skins[Math.max(0, Math.min(LOOK.skins.length - 1, l.skin | 0))][1],
    hair: styles.includes(l.hair) ? l.hair : styles[0],
    hairHex: LOOK.hairColors[Math.max(0, Math.min(LOOK.hairColors.length - 1, l.hairColor | 0))][1],
    eyeHex: LOOK.eyeColors[Math.max(0, Math.min(LOOK.eyeColors.length - 1, l.eyes | 0))][1],
    body: BODY_TYPES[l.body] ? l.body : 'average',
    heightM: hi[0],
    heightLabel: hi[1],
    top: ['tee', 'tank', 'fleece'].includes(l.top) ? l.top : 'tee',
    bottom: ['jeans', 'shorts', 'joggers'].includes(l.bottom) ? l.bottom : 'jeans',
    staff: l.staff || null,
  };
}

const pick = (rand, list) => list[(rand() * list.length) | 0];
function weighted(rand, pairs) {
  let t = 0;
  for (const [, w] of pairs) t += w;
  let r = rand() * t;
  for (const [v, w] of pairs) {
    r -= w;
    if (r <= 0) return v;
  }
  return pairs[pairs.length - 1][0];
}

/** A random (realistic) look for a student or teacher. */
export function randomLook(rand, gender, { staff = null } = {}) {
  const g = gender || (rand() < 0.5 ? 'male' : 'female');
  const skin = (rand() * LOOK.skins.length) | 0;
  const dark = skin >= 4;
  const hair = g === 'male'
    ? weighted(rand, dark ? [['crop', 2], ['buzz', 2], ['fade', 3.5], ['afro', 2.5], ['twists', 2.5]] : [['crop', 5], ['buzz', 2], ['fade', 2], ['afro', 0.4], ['twists', 0.5]])
    : weighted(rand, dark ? [['long', 1.5], ['ponytail', 2], ['bun', 2], ['braids', 3], ['puffs', 2.5]] : [['long', 5], ['ponytail', 4], ['bun', 2], ['braids', 0.5], ['puffs', 0.4]]);
  const hairColor = dark ? weighted(rand, [[0, 6], [1, 3], [2, 1]]) : weighted(rand, [[0, 1.5], [1, 3], [2, 4], [3, 2], [4, 0.8], [5, 1.2]]);
  const eyes = dark ? weighted(rand, [[0, 4], [1, 5], [2, 1]]) : weighted(rand, [[0, 4], [1, 2], [2, 2], [3, 1.2], [4, 1.8], [5, 0.8]]);
  const body = weighted(rand, [['slim', 3], ['average', 5], ['broad', 2]]);
  const height = weighted(rand, [[0, 1], [1, 2], [2, 1]]);
  let top, bottom;
  if (staff === 'coach') { top = 'fleece'; bottom = 'joggers'; } else if (staff) { top = 'tee'; bottom = 'jeans'; } else {
    [top, bottom] = weighted(rand, [[['tee', 'jeans'], 50], [['tank', 'shorts'], 15], [['fleece', 'joggers'], 23], [['tee', 'joggers'], 4], [['fleece', 'jeans'], 4], [['tank', 'jeans'], 2], [['tee', 'shorts'], 2]]);
  }
  void pick;
  return { gender: g, skin, hair, hairColor, eyes, body, height, top, bottom, staff };
}

// ---------------------------------------------------------------- renderer
const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const _c2 = new THREE.Color();
const _ms = new THREE.Matrix4();
const WHITE = new THREE.Color(0xffffff);

function local(x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
}

export class HumanRenderer {
  /**
   * @param scene  THREE.Scene to add the meshes to
   * @param T      TextureLib (for the denim / fabric maps)
   * @param capacity max people drawn at once
   */
  constructor(scene, T, capacity, { layer = 0, shadows = false, name = 'people' } = {}) {
    this.scene = scene;
    this.capacity = capacity;
    this.meshes = {};
    this.list = [];
    this.layer = layer;
    const G = this.geometries();
    const std = (p) => new THREE.MeshStandardMaterial(p);
    const fabricMap = T.get('fabric') ? T.get('fabric').map : null;
    const denimMap = T.get('denim') ? T.get('denim').map : null;
    const mats = {
      skin: std({ color: 0xffffff, roughness: 0.55 }),
      head: std({ color: 0xffffff, roughness: 0.55, map: faceTexture() }),
      eyeWhite: std({ color: 0xf1eee8, roughness: 0.25 }),
      iris: std({ color: 0xffffff, roughness: 0.2, map: irisTexture() }),
      spark: std({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.2 }),
      hair: std({ color: 0xffffff, roughness: 0.62, map: strandTexture(71) }),
      hairCurly: std({ color: 0xffffff, roughness: 0.72, map: strandTexture(73, true) }),
      cotton: twoTone(std({ color: 0xffffff, roughness: 0.86 })),
      fabric: twoTone(std({ color: 0xffffff, roughness: 0.9, map: fabricMap })),
      denim: std({ color: 0xffffff, roughness: 0.9, map: denimMap }),
      shoe: std({ color: COLORS.shoes, roughness: 0.38 }),
      plain: std({ color: 0xffffff, roughness: 0.5 }),
      metal: std({ color: 0xd8dde3, metalness: 0.9, roughness: 0.3 }),
    };
    for (const k of Object.keys(mats)) mats[k].name = name + ':' + k;
    this.mats = mats;
    const defs = [
      ['head', G.head, mats.head, 1],
      ['ear', G.ear, mats.skin, 2],
      ['nose', G.nose, mats.skin, 1],
      ['eyeWhite', G.eyeWhite, mats.eyeWhite, 2],
      ['iris', G.iris, mats.iris, 2],
      ['spark', G.spark, mats.spark, 2],
      ['brow', G.brow, mats.plain, 2],
      ['neck', G.neck, mats.skin, 1],
      ['neckF', G.neckF, mats.skin, 1],
      ['hand', G.hand, mats.skin, 2],
      ['uarm', G.uarm, mats.skin, 2],
      ['farm', G.farm, mats.skin, 2],
      ['uarmFleece', G.uarm, mats.fabric, 2, true],
      ['farmFleece', G.farm, mats.fabric, 2, true],
      ['cuff', G.cuff, mats.fabric, 2, true],
      ['sleeveTee', G.sleeve, mats.cotton, 2, true],
      ['torsoTeeM', G.torsoTeeM, mats.cotton, 1, true],
      ['torsoTeeF', G.torsoTeeF, mats.cotton, 1, true],
      ['torsoTankM', G.torsoTankM, mats.cotton, 1, true],
      ['torsoTankF', G.torsoTankF, mats.cotton, 1, true],
      ['torsoFleeceM', G.torsoFleeceM, mats.fabric, 1, true],
      ['torsoFleeceF', G.torsoFleeceF, mats.fabric, 1, true],
      ['hood', G.hood, mats.fabric, 1, true],
      ['pelvisDenim', G.pelvis, mats.denim, 1],
      ['pelvisFabric', G.pelvisFabric, mats.fabric, 1, true],
      ['thighDenim', G.thigh, mats.denim, 2],
      ['thighShorts', G.thighShorts, mats.fabric, 2, true],
      ['thighJogger', G.thighJogger, mats.fabric, 2, true],
      ['shinDenim', G.shin, mats.denim, 2],
      ['shinSkin', G.shinSkin, mats.skin, 2],
      ['shinJogger', G.shinJogger, mats.fabric, 2, true],
      ['shoe', G.shoe, mats.shoe, 2],
      ['lanyard', G.lanyard, mats.cotton, 1, true],
      ['whistle', G.whistle, mats.metal, 1],
      ['tray', G.tray, mats.cotton, 1, true],
      ['paper', G.paper, mats.plain, 1],
    ];
    for (const s of HAIR_STYLES) {
      const curly = s === 'afro' || s === 'fade' || s === 'twists' || s === 'puffs' || s === 'braids';
      defs.push(['hair_' + s, G.hair[s].cap, curly ? mats.hairCurly : mats.hair, 1]);
      if (G.hair[s].dangle) defs.push(['dangle_' + s, G.hair[s].dangle.geo, curly ? mats.hairCurly : mats.hair, 1]);
    }
    for (const [key, geo, mat, per, toned] of defs) {
      const g = geo.clone();
      if (toned) {
        if (!g.attributes.tone) g.setAttribute('tone', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1));
        g.setAttribute('color2', new THREE.InstancedBufferAttribute(new Float32Array(capacity * per * 3), 3));
      }
      const im = new THREE.InstancedMesh(g, mat, capacity * per);
      im.name = name + ':' + key;
      im.frustumCulled = false;
      im.castShadow = shadows;
      im.receiveShadow = true;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.setColorAt(0, _c.setRGB(1, 1, 1));
      im.instanceColor.setUsage(THREE.DynamicDrawUsage);
      im.count = 0;
      im.visible = false;
      if (layer) im.layers.set(layer);
      im.userData = { n: 0, color2: toned ? g.attributes.color2 : null };
      scene.add(im);
      this.meshes[key] = im;
    }
    this.hairPivots = {};
    for (const s of HAIR_STYLES) if (G.hair[s].dangle) this.hairPivots[s] = G.hair[s].dangle;
  }

  geometries() {
    if (HumanRenderer._G) return HumanRenderer._G;
    const G = {};
    G.head = sphere(0.1, 0.94, 1.17, 1.04, 28, 20);
    G.ear = sphere(1, 0.009, 0.026, 0.017, 10, 8);
    {
      const bridge = new THREE.ConeGeometry(0.0125, 0.024, 4, 1);
      bridge.rotateY(PI / 4);
      bridge.rotateX(PI / 2 + 0.25);
      bridge.scale(0.82, 1.25, 1);
      const tip = sphere(0.0085, 1.15, 0.85, 1, 10, 8, 0, -0.006, 0.011);
      G.nose = merge([bridge, tip]);
    }
    G.eyeWhite = sphere(1, 0.0132, 0.0092, 0.0074, 14, 10);
    G.iris = new THREE.CircleGeometry(0.0068, 18);
    G.spark = new THREE.CircleGeometry(0.0017, 8);
    G.brow = new THREE.BoxGeometry(0.029, 0.0058, 0.006);
    G.neck = new THREE.CylinderGeometry(0.046, 0.051, 0.13, 12);
    G.neckF = new THREE.CylinderGeometry(0.04, 0.045, 0.13, 12);
    const hand = sphere(0.05, 0.85, 1.15, 0.5, 12, 8);
    const thumb = capsule(0.011, 0.03, 1, 1, 2, 6);
    thumb.rotateZ(0.5);
    thumb.translate(0.03, 0.005, 0.01);
    G.hand = merge([hand, thumb]);
    G.uarm = taper(0.05, 0.043, 0.19);
    G.farm = taper(0.043, 0.035, 0.17);
    G.cuff = new THREE.CylinderGeometry(0.045, 0.045, 0.03, 12);
    setTone(G.cuff, () => true);
    G.sleeve = new THREE.CylinderGeometry(0.06, 0.056, 0.14, 12);
    // torsos (spine space)
    const tank = (fem) => (x, y, z, hw, hd, c, sn) => {
      const ax = Math.abs(x);
      if (ax > (fem ? 0.104 : 0.118) && y > (fem ? 0.27 : 0.29)) return true; // arm holes / shoulders
      if (sn > 0 && ax < (fem ? 0.066 : 0.074) && y > (fem ? 0.33 : 0.355)) return true; // scoop neck
      if (sn <= 0 && ax < 0.068 && y > 0.405) return true; // back neckline
      return false;
    };
    G.torsoTeeM = torsoGeo(MALE_RINGS, { segs: 24, sub: 2 });
    G.torsoTeeF = torsoGeo(FEMALE_RINGS, { segs: 24, sub: 2, bust: 0.026 });
    G.torsoTankM = torsoGeo(MALE_RINGS, { segs: 48, sub: 5, tone: tank(false) });
    G.torsoTankF = torsoGeo(FEMALE_RINGS, { segs: 48, sub: 5, bust: 0.026, tone: tank(true) });
    const fleeceRings = (rings) => rings.map(([y, w, d]) => [y, w * 1.04, d * 1.05]);
    const fleeceTone = (x, y, z, hw, hd, c, sn) => (y < -0.115) || (sn > 0.96 && y < 0.44); // waistband + zipper
    G.torsoFleeceM = torsoGeo(fleeceRings(MALE_RINGS), { segs: 32, sub: 3, tone: fleeceTone });
    G.torsoFleeceF = torsoGeo(fleeceRings(FEMALE_RINGS), { segs: 32, sub: 3, bust: 0.026, tone: fleeceTone });
    {
      const collar = new THREE.TorusGeometry(0.066, 0.022, 8, 16, PI * 1.5);
      collar.rotateX(PI / 2);
      collar.rotateY(PI * 0.75);
      collar.translate(0, 0.455, -0.005);
      const pouch = sphere(1, 0.1, 0.07, 0.045, 14, 10, 0, 0.4, -0.112);
      G.hood = merge([collar, pouch]);
      setTone(G.hood, () => false);
    }
    const pelvis = new THREE.CapsuleGeometry(0.13, 0.06, 4, 16);
    pelvis.scale(1.2, 0.8, 0.78);
    pelvis.translate(0, 0.03, 0);
    G.pelvis = pelvis;
    G.pelvisFabric = pelvis.clone();
    setTone(G.pelvisFabric, (x, y) => y > 0.12); // waistband
    G.thigh = taper(0.08, 0.062, 0.3, 1.05);
    G.thighShorts = taper(0.088, 0.07, 0.3, 1.05);
    setTone(G.thighShorts, (x, y) => y < -0.1);
    G.thighJogger = taper(0.084, 0.066, 0.3, 1.05);
    G.shin = taper(0.06, 0.05, 0.3, 1.05);
    G.shinSkin = taper(0.056, 0.042, 0.3, 1.05);
    {
      const j = capsule(0.06, 0.3, 1, 1.05);
      const p = j.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const t = (0.21 - p.getY(i)) / 0.42; // 0 top .. 1 bottom
        const k = 1 - 0.22 * Math.max(0, Math.min(1, t));
        p.setX(i, p.getX(i) * k);
        p.setZ(i, p.getZ(i) * k);
      }
      j.computeVertexNormals();
      setTone(j, (x, y) => y < -0.13);
      G.shinJogger = j;
    }
    const shoe = new THREE.CapsuleGeometry(0.05, 0.16, 3, 10);
    shoe.rotateX(PI / 2);
    shoe.scale(1.05, 0.82, 1);
    G.shoe = shoe;
    {
      const strapL = new THREE.BoxGeometry(0.012, 0.2, 0.004);
      strapL.rotateZ(0.32);
      strapL.translate(0.035, 0.36, 0.118);
      const strapR = new THREE.BoxGeometry(0.012, 0.2, 0.004);
      strapR.rotateZ(-0.32);
      strapR.translate(-0.035, 0.36, 0.118);
      const card = new THREE.BoxGeometry(0.055, 0.075, 0.004);
      card.translate(0, 0.235, 0.122);
      setTone(strapL, () => false);
      setTone(strapR, () => false);
      setTone(card, () => true);
      G.lanyard = merge([strapL, strapR, card]);
    }
    G.whistle = new THREE.CylinderGeometry(0.009, 0.009, 0.035, 8).rotateZ(PI / 2).translate(0, 0.25, 0.128);
    {
      const tray = new THREE.BoxGeometry(0.42, 0.02, 0.3);
      setTone(tray, () => false);
      const food = [];
      for (const [x, z, s] of [[-0.1, -0.05, 0.07], [0.09, -0.06, 0.05], [0.1, 0.07, 0.045], [-0.08, 0.08, 0.04]]) {
        const f = sphere(s, 1, 0.5, 1, 10, 6, x, 0.015, z);
        setTone(f, () => true);
        food.push(f);
      }
      G.tray = merge([tray, ...food]);
    }
    G.paper = new THREE.BoxGeometry(0.21, 0.004, 0.28);
    G.hair = hairGeometries();
    HumanRenderer._G = G;
    return G;
  }

  /** Build (or rebuild) a person's part list after their look changes. */
  prepare(p) {
    const L = resolveLook(p.look);
    p.L = L;
    if (!p.rig) p.rig = new HumanRig();
    p.rig.setLook(L);
    const bt = BODY_TYPES[L.body];
    const f = L.gender === 'female';
    const limb = bt.limb * (f ? 0.9 : 1);
    const legK = bt.limb * (f ? 0.96 : 1);
    const skin = new THREE.Color(L.skinHex);
    const hair = new THREE.Color(L.hairHex);
    const brow = hair.clone().multiplyScalar(0.8);
    const eye = new THREE.Color(L.eyeHex);
    const parts = [];
    const add = (key, node, m, color, color2 = null, extra = null) => parts.push({ mesh: this.meshes[key], node, m, color, color2, ...extra });
    const HEAD = 0.11; // head centre above the head node
    // head + face
    add('head', 'head', local(0, HEAD, 0), skin);
    for (const s of [-1, 1]) {
      add('ear', 'head', local(s * 0.093, HEAD - 0.004, -0.004, 1, 1, 1, 0, s * 0.35, 0), skin);
      add('eyeWhite', 'head', local(s * 0.033, HEAD + 0.01, 0.0905), WHITE, null, { blink: true });
      add('iris', 'head', local(s * 0.032, HEAD + 0.01, 0.0982), eye, null, { blink: true, eye: s });
      add('spark', 'head', local(s * 0.032 - 0.0024, HEAD + 0.0128, 0.0986), WHITE, null, { blink: true, eye: s });
      add('brow', 'head', local(s * 0.034, HEAD + 0.037, 0.0925, 1, 1, 1, -0.28, 0, -s * 0.13), brow, null, { brow: s });
    }
    add('nose', 'head', local(0, HEAD - 0.012, 0.1005), skin.clone().multiplyScalar(0.97));
    // hair
    add('hair_' + L.hair, 'head', local(0, HEAD, 0), hair);
    const dg = this.hairPivots[L.hair];
    if (dg) add('dangle_' + L.hair, 'head', local(0, HEAD, 0), hair, null, { dangle: dg });
    // neck + torso + top
    add(f ? 'neckF' : 'neck', 'neck', local(0, 0.03, 0, bt.limb, 1, bt.limb), skin);
    const tw = bt.tw, td = bt.td;
    const shirt = new THREE.Color(COLORS.shirt), tankC = new THREE.Color(COLORS.tank), fleece = new THREE.Color(COLORS.fleece), fleeceDark = new THREE.Color(COLORS.fleeceDark);
    if (L.top === 'tee') {
      add(f ? 'torsoTeeF' : 'torsoTeeM', 'spine', local(0, 0, 0, tw, 1, td), shirt, skin);
      for (const [n, s] of [['shL', -1], ['shR', 1]]) add('sleeveTee', n, local(s * 0.006, -0.05, 0, limb * 1.02, 1, limb * 1.02), shirt, skin);
    } else if (L.top === 'tank') {
      add(f ? 'torsoTankF' : 'torsoTankM', 'spine', local(0, 0, 0, tw, 1, td), tankC, skin);
    } else {
      add(f ? 'torsoFleeceF' : 'torsoFleeceM', 'spine', local(0, 0, 0, tw, 1, td), fleece, fleeceDark);
      add('hood', 'spine', local(0, 0, 0, tw, 1, td), fleece, fleeceDark);
    }
    const sleeves = L.top === 'fleece';
    for (const s of ['L', 'R']) {
      add(sleeves ? 'uarmFleece' : 'uarm', 'sh' + s, local(0, -0.15, 0, limb * (sleeves ? 1.08 : 1), 1, limb * (sleeves ? 1.08 : 1)), sleeves ? fleece : skin, sleeves ? fleeceDark : null);
      add(sleeves ? 'farmFleece' : 'farm', 'el' + s, local(0, -0.12, 0, limb * (sleeves ? 1.08 : 1), 1, limb * (sleeves ? 1.08 : 1)), sleeves ? fleece : skin, sleeves ? fleeceDark : null);
      if (sleeves) add('cuff', 'wr' + s, local(0, 0.005, 0, limb, 1, limb), fleeceDark, fleeceDark);
      add('hand', 'wr' + s, local(0, -0.055, 0.005, limb, limb, limb), skin);
    }
    // bottoms
    const jeans = new THREE.Color(COLORS.jeans), shorts = new THREE.Color(COLORS.shorts);
    const hipK = (f ? 1.07 : 1) * bt.hip;
    if (L.bottom === 'jeans') add('pelvisDenim', 'hips', local(0, -0.03, 0, hipK, 1, td), jeans);
    else add('pelvisFabric', 'hips', local(0, -0.03, 0, hipK * (L.bottom === 'shorts' ? 1.04 : 1.02), 1, td * 1.02), L.bottom === 'shorts' ? shorts : fleece, L.bottom === 'shorts' ? shorts : fleeceDark);
    for (const s of ['L', 'R']) {
      if (L.bottom === 'jeans') {
        add('thighDenim', 'hip' + s, local(0, -0.205, 0, legK, 1, legK), jeans);
        add('shinDenim', 'kn' + s, local(0, -0.195, 0, legK, 1, legK), jeans);
      } else if (L.bottom === 'shorts') {
        add('thighShorts', 'hip' + s, local(0, -0.205, 0, legK, 1, legK), shorts, skin);
        add('shinSkin', 'kn' + s, local(0, -0.195, 0, legK, 1, legK), skin);
      } else {
        add('thighJogger', 'hip' + s, local(0, -0.205, 0, legK, 1, legK), fleece, fleeceDark);
        add('shinJogger', 'kn' + s, local(0, -0.195, 0, legK, 1, legK), fleece, fleeceDark);
      }
      add('shoe', 'an' + s, local(0, -0.04, 0.045), WHITE);
    }
    if (L.staff) {
      add('lanyard', 'spine', local(0, 0, 0.0 + (L.top === 'fleece' ? 0.008 : 0), tw, 1, td), new THREE.Color(0x1b1f3b), new THREE.Color(0xffffff));
      if (L.staff === 'coach') add('whistle', 'spine', local(0, 0, 0.004, tw, 1, td), WHITE);
    }
    p.parts = parts;
    if (!p.hairState) p.hairState = { x: 0, z: 0, vx: 0, vz: 0, px: null, pz: 0, pvx: 0, pvz: 0, pyaw: 0 };
    if (p.blinkT === undefined) { p.blinkT = 1 + Math.random() * 4; p.blink = 1; }
    return p;
  }

  begin() {
    this.drawn = 0;
    for (const m of Object.values(this.meshes)) m.userData.n = 0;
  }

  /** Spring physics for swinging hair + blinking. Call once per frame per visible person. */
  animate(p, dt) {
    const h = p.hairState;
    const x = p.rig.root.position.x, z = p.rig.root.position.z;
    if (h.px === null || dt <= 0) { h.px = x; h.pz = z; h.pyaw = p.rig.root.rotation.y; }
    const vx = dt > 0 ? (x - h.px) / dt : 0, vz = dt > 0 ? (z - h.pz) / dt : 0;
    const ax = dt > 0 ? Math.max(-12, Math.min(12, (vx - h.pvx) / dt)) : 0;
    const az = dt > 0 ? Math.max(-12, Math.min(12, (vz - h.pvz) / dt)) : 0;
    let dyaw = p.rig.root.rotation.y - h.pyaw;
    dyaw = ((dyaw + PI * 3) % (PI * 2)) - PI;
    const yawRate = dt > 0 ? dyaw / dt : 0;
    h.px = x; h.pz = z; h.pvx = vx; h.pvz = vz; h.pyaw = p.rig.root.rotation.y;
    const yaw = p.rig.root.rotation.y;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    // acceleration in the person's local frame (forward = +z)
    const lf = ax * s + az * c;
    const ls = ax * c - az * s;
    const speed = Math.hypot(vx, vz);
    const bob = (p.walk || 0) * Math.sin((p.walkPhase || 0) * 2) * 0.06;
    const tx = Math.max(-0.7, Math.min(0.7, lf * 0.05 + speed * 0.09 + bob));
    const tz = Math.max(-0.6, Math.min(0.6, -ls * 0.05 - yawRate * 0.05));
    const k = 55, d = 7;
    const st = Math.min(dt, 0.05);
    h.vx += (-(h.x - tx) * k - h.vx * d) * st;
    h.vz += (-(h.z - tz) * k - h.vz * d) * st;
    h.x += h.vx * st;
    h.z += h.vz * st;
    // blink
    p.blinkT -= dt;
    if (p.blinkT <= 0) {
      p.blinkT = 2 + Math.random() * 4.5;
      p.blinkDur = 0.14;
    }
    if (p.blinkDur > 0) {
      p.blinkDur -= dt;
      const t = 1 - Math.max(0, p.blinkDur) / 0.14;
      p.blink = 0.1 + 0.9 * Math.abs(1 - 2 * t);
    } else p.blink = 1;
    if (p.eyesClosed) p.blink = 0.08;
  }

  /** Draw one posed person (rig matrices must be up to date). */
  draw(p) {
    const R = p.rig;
    R.root.updateMatrixWorld(true);
    const headPitch = (R.neck.rotation.x + R.head.rotation.x + R.spine.rotation.x);
    for (const part of p.parts) {
      const mesh = part.mesh;
      const ud = mesh.userData;
      const i = ud.n;
      if (i >= mesh.instanceMatrix.count) continue;
      const nodeM = R[part.node].matrixWorld;
      if (part.dangle) {
        const dg = part.dangle;
        const hs = p.hairState;
        _e.set(hs.x * dg.amp - headPitch * 0.75, 0, hs.z * dg.amp);
        _q.setFromEuler(_e);
        _m2.compose(_v.set(dg.pivot.x, dg.pivot.y, dg.pivot.z), _q, _s.set(1, 1, 1));
        _m.multiplyMatrices(nodeM, part.m).multiply(_m2);
      } else if (part.blink && p.blink < 0.999) {
        _m2.copy(part.m);
        _m2.multiply(_ms.makeScale(1, p.blink, 1));
        _m.multiplyMatrices(nodeM, _m2);
      } else if (part.eye && p.gaze) {
        _m2.copy(part.m);
        _m2.elements[12] += p.gaze.x * 0.0035;
        _m2.elements[13] += p.gaze.y * 0.0025;
        _m.multiplyMatrices(nodeM, _m2);
      } else {
        _m.multiplyMatrices(nodeM, part.m);
      }
      mesh.setMatrixAt(i, _m);
      if (part.color) mesh.setColorAt(i, part.color);
      if (part.color2 && ud.color2) {
        ud.color2.array[i * 3] = part.color2.r;
        ud.color2.array[i * 3 + 1] = part.color2.g;
        ud.color2.array[i * 3 + 2] = part.color2.b;
      }
      ud.n = i + 1;
    }
    this.drawn++;
  }

  /** Extra props (lunch tray, paper) at a world matrix. */
  drawProp(key, matrix, color = null, color2 = null) {
    const mesh = this.meshes[key];
    const ud = mesh.userData;
    const i = ud.n;
    if (i >= mesh.instanceMatrix.count) return;
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, color || _c.setRGB(1, 1, 1));
    if (ud.color2) {
      const c2 = color2 || _c2.setRGB(1, 1, 1);
      ud.color2.array[i * 3] = c2.r;
      ud.color2.array[i * 3 + 1] = c2.g;
      ud.color2.array[i * 3 + 2] = c2.b;
    }
    ud.n = i + 1;
  }

  end() {
    for (const m of Object.values(this.meshes)) {
      const n = m.userData.n;
      m.count = n;
      m.visible = n > 0;
      if (n > 0) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        if (m.userData.color2) m.userData.color2.needsUpdate = true;
      }
    }
  }

  setLayer(layer) {
    for (const m of Object.values(this.meshes)) m.layers.set(layer);
  }
}

// ---------------------------------------------------------------- posing
function smooth(t) {
  return t * t * (3 - 2 * t);
}

/**
 * Pose a person. p: { rig, walk 0..1, walkPhase, sit 0..1, seat?, t, write, gesture,
 * raise, wave, eat, carry, lookYaw, lookPitch, x, y, z, yaw }
 */
export function poseHuman(p, dt) {
  const R = p.rig;
  const w = p.walk || 0;
  const s = p.sit || 0;
  const ph = p.walkPhase || 0;
  const sinP = Math.sin(ph);
  const cosP = Math.cos(ph);
  const sc = R.scale || 1;
  const breathe = Math.sin((p.t || 0) * 1.7) * 0.015;
  const seatType = p.seat ? p.seat.type : null;
  // legs
  const A = 0.5 * w;
  const kneeL = 0.06 + 0.95 * w * Math.pow(Math.max(0, cosP), 1.6);
  const kneeR = 0.06 + 0.95 * w * Math.pow(Math.max(0, -cosP), 1.6);
  const thL = -A * sinP, thR = A * sinP;
  const sThigh = seatType === 'beanbag' ? -1.25 : seatType === 'bleacher' ? -1.45 : -1.5;
  const sKnee = seatType === 'beanbag' ? 1.0 : 1.45;
  R.hipL.rotation.set(thL * (1 - s) + sThigh * s, 0, 0.03 * (1 - s) + 0.06 * s);
  R.hipR.rotation.set(thR * (1 - s) + sThigh * s, 0, -0.03 * (1 - s) - 0.06 * s);
  R.knL.rotation.x = kneeL * (1 - s) + sKnee * s;
  R.knR.rotation.x = kneeR * (1 - s) + sKnee * s;
  R.anL.rotation.x = (-(thL + kneeL) * 0.35) * (1 - s) + -0.05 * s;
  R.anR.rotation.x = (-(thR + kneeR) * 0.35) * (1 - s) + -0.05 * s;
  // hips + torso
  const seatH = p.seat ? p.seat.seatH : 0.47;
  const standY = 0.95 + 0.022 * w * Math.cos(2 * ph) + breathe * 0.3 - (p.crouch || 0) * 0.25;
  const sitLocal = (seatH + 0.09) / sc;
  R.hips.position.y = standY * (1 - s) + sitLocal * s;
  R.hips.position.z = -0.06 * s;
  R.hips.rotation.set(0, 0.07 * sinP * w, 0.035 * sinP * w);
  const lean = p.seat ? (seatType === 'sofa' || seatType === 'armchair' || seatType === 'beanbag' ? -0.12 : seatType === 'aud' ? -0.06 : seatType === 'bleacher' ? 0.05 : 0.1) : 0;
  R.spine.rotation.set(0.05 * w + lean * s + breathe + (p.crouch || 0) * 0.3, -0.1 * sinP * w, 0);
  R.chest.rotation.set(breathe * 0.5, 0, 0);
  // arms
  const armSw = 0.42 * w * (p.carry ? 0 : 1);
  let shLx = armSw * sinP, shRx = -armSw * sinP;
  let elL = -0.22 - 0.25 * w * Math.max(0, -sinP), elR = -0.22 - 0.25 * w * Math.max(0, sinP);
  let shLz = 0.07, shRz = -0.07;
  if (s > 0) {
    const desk = seatType === 'desk' || seatType === 'stool' || seatType === 'chair' || seatType === 'bench';
    const tsx = desk ? -0.62 : -0.25;
    const tel = desk ? -1.05 : -0.8;
    const wr = desk && p.write ? Math.sin((p.t || 0) * 7) * 0.06 : 0;
    shLx = shLx * (1 - s) + tsx * s;
    shRx = shRx * (1 - s) + (tsx + wr) * s;
    elL = elL * (1 - s) + tel * s;
    elR = elR * (1 - s) + (tel - wr) * s;
    shLz = 0.07 * (1 - s) + -0.05 * s;
    shRz = -0.07 * (1 - s) + 0.05 * s;
  }
  if (p.carry) {
    // holding a tray / paper in front
    const k = p.carry;
    shLx = shLx * (1 - k) + -0.55 * k;
    shRx = shRx * (1 - k) + -0.55 * k;
    elL = elL * (1 - k) + -1.0 * k;
    elR = elR * (1 - k) + -1.0 * k;
    shLz = shLz * (1 - k) + 0.2 * k;
    shRz = shRz * (1 - k) + -0.2 * k;
  }
  if (p.eat > 0) {
    const e = Math.min(1, p.eat);
    const bite = 0.5 + 0.5 * Math.sin((p.t || 0) * 2.4);
    shRx = shRx * (1 - e) + (-1.1 - bite * 0.45) * e;
    elR = elR * (1 - e) + (-1.6 - bite * 0.5) * e;
    shRz = shRz * (1 - e) + 0.25 * e;
  }
  if (p.gesture > 0) {
    const gg = Math.max(0, Math.min(1, p.gesture / 0.4, (1.6 - p.gesture) / 0.3 + 0.0001));
    shRx = shRx * (1 - gg) + (-1.15 + Math.sin((p.t || 0) * 5) * 0.12) * gg;
    shRz = shRz * (1 - gg) + -0.35 * gg;
    elR = elR * (1 - gg) + -0.55 * gg;
  }
  if (p.raise > 0) {
    const r = Math.min(1, p.raise);
    shLx = shLx * (1 - r) + -2.85 * r;
    shLz = shLz * (1 - r) + 0.12 * r;
    elL = elL * (1 - r) + -0.25 * r;
  }
  if (p.wave > 0) {
    const r = Math.min(1, p.wave);
    shRx = shRx * (1 - r) + -2.5 * r;
    shRz = shRz * (1 - r) + (-0.45 + Math.sin((p.t || 0) * 10) * 0.25) * r;
    elR = elR * (1 - r) + -0.6 * r;
  }
  if (p.shoot > 0) {
    const r = Math.min(1, p.shoot);
    shLx = shLx * (1 - r) + -2.6 * r;
    shRx = shRx * (1 - r) + -2.6 * r;
    elL = elL * (1 - r) + -0.5 * r;
    elR = elR * (1 - r) + -0.5 * r;
  }
  R.shL.rotation.set(shLx, 0, shLz);
  R.shR.rotation.set(shRx, 0, shRz);
  R.elL.rotation.x = elL;
  R.elR.rotation.x = elR;
  R.wrL.rotation.x = 0.1;
  R.wrR.rotation.x = 0.1;
  // head
  const headDown = p.headDown || 0;
  const ly = p.lookYaw || 0;
  const lp = p.lookPitch || 0;
  R.neck.rotation.set(headDown * 0.5 - lp * 0.4, ly * 0.4, 0);
  R.head.rotation.set(headDown * 0.5 - 0.02 * w - lp * 0.6, ly * 0.6 - 0.07 * sinP * w, 0);
  // root
  R.root.position.set(p.x, p.y, p.z);
  R.root.rotation.set(0, p.yaw, 0);
  void smooth;
  void dt;
}
