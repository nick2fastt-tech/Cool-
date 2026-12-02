'use strict';
/*
 * 2.5D engine for the stickman battle scene: flat 2D stickmen and effects placed in a 3D city,
 * filmed by a perspective camera that can move in 3D. Painter's algorithm with a depth-sorted display list.
 * World units are metres (y up). Design space 1920x1080, drawn at scale Q.
 */
const PRM = new URLSearchParams(location.search);
const Q = parseFloat(PRM.get('q') || '2');
const NSUB = Math.max(1, parseInt(PRM.get('sub') || '4', 10));
const VERT = PRM.get('layout') === 'vertical';   // 9:16 YouTube Shorts version
const DW = VERT ? 1080 : 1920, DH = VERT ? 1920 : 1080, W = Math.round(DW * Q), H = Math.round(DH * Q);
const FPS = 60, DUR = 58.4, SHUTTER = 0.5, NEAR = 0.08, GRAV = 9.8;
const cv = document.getElementById('c');
cv.width = W; cv.height = H; cv.style.width = W + 'px'; cv.style.height = H + 'px';
const ctx = cv.getContext('2d');
const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H;
const tctx = tmp.getContext('2d');

// ---------------------------------------------------------------- utils
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
let rand = mulberry32(77);
const R = (a, b) => a + (b - a) * rand();
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const lerp = (a, b, k) => a + (b - a) * k;
const prog = (t, a, b) => clamp((t - a) / (b - a));
const E = {
  lin: x => x, inOut: x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2,
  out: x => 1 - Math.pow(1 - x, 3), in2: x => x * x, in3: x => x * x * x, outQ: x => 1 - Math.pow(1 - x, 5),
  sine: x => -(Math.cos(Math.PI * x) - 1) / 2, outBack: x => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); },
};
function track(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const k0 = keys[i], k1 = keys[i + 1];
    if (t <= k1[0]) {
      const p = E[k1[2] || 'inOut'](clamp((t - k0[0]) / (k1[0] - k0[0])));
      const a = k0[1], b = k1[1];
      return Array.isArray(a) ? a.map((v, j) => v + (b[j] - v) * p) : a + (b - a) * p;
    }
  }
  return keys[keys.length - 1][1];
}
// smooth multi-channel pose track (cubic Hermite with Catmull-Rom tangents)
function ptrack(t, keys) {
  if (t <= keys[0][0]) return keys[0][1].slice();
  if (t >= keys[keys.length - 1][0]) return keys[keys.length - 1][1].slice();
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(keys.length - 1, i + 2)];
  const h = k2[0] - k1[0], u = clamp((t - k1[0]) / h), u2 = u * u, u3 = u2 * u;
  return k1[1].map((p1, j) => {
    const p2 = k2[1][j]; if (p1 === p2) return p1;
    const m1 = i === 0 ? 0 : (k2[1][j] - k0[1][j]) / (k2[0] - k0[0]) * h;
    const m2 = i + 2 >= keys.length ? 0 : (k3[1][j] - k1[1][j]) / (k3[0] - k1[0]) * h;
    return (2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2 + (u3 - u2) * m2;
  });
}
const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vmul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vlen = a => Math.hypot(a[0], a[1], a[2]);
const vnorm = a => { const l = vlen(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const vlerp = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
function rotYPR(v, yaw, pitch, roll) {   // roll about z, then pitch about x, then yaw about y
  let [x, y, z] = v, c, s;
  c = Math.cos(roll); s = Math.sin(roll); [x, y] = [x * c - y * s, x * s + y * c];
  c = Math.cos(pitch); s = Math.sin(pitch); [y, z] = [y * c - z * s, y * s + z * c];
  c = Math.cos(yaw); s = Math.sin(yaw); [x, z] = [x * c + z * s, -x * s + z * c];
  return [x, y, z];
}
function rgbStr(c, a = 1) { return a >= 1 ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`; }
function mixc(a, b, k) { return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)]; }
function hex(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }

// ---------------------------------------------------------------- camera & projection
let CAM = null;
function makeCam(pos, target, fov, roll = 0) {
  const f = vnorm(vsub(target, pos));
  let r = vnorm(vcross([0, 1, 0], f)), u = vcross(f, r);
  if (roll) { const c = Math.cos(roll), s = Math.sin(roll); const r2 = vadd(vmul(r, c), vmul(u, s)), u2 = vsub(vmul(u, c), vmul(r, s)); r = r2; u = u2; }
  const tanH = Math.tan(fov * Math.PI / 360) * (VERT ? 1.65 : 1);   // taller view in the vertical frame
  return { pos, f, r, u, F: (H / 2) / tanH, roll, fov };
}
function toCam(p, cam = CAM) { const d = vsub(p, cam.pos); return [vdot(d, cam.r), vdot(d, cam.u), vdot(d, cam.f)]; }
function projC(c, cam = CAM) { return [W / 2 + c[0] / c[2] * cam.F, H / 2 - c[1] / c[2] * cam.F, c[2], cam.F / c[2]]; }
function proj(p, cam = CAM) { const c = toCam(p, cam); return c[2] < NEAR ? null : projC(c, cam); }
function clipNear(cs) {
  const out = [];
  for (let i = 0; i < cs.length; i++) {
    const a = cs[i], b = cs[(i + 1) % cs.length], ia = a[2] >= NEAR, ib = b[2] >= NEAR;
    if (ia) out.push(a);
    if (ia !== ib) { const k = (NEAR - a[2]) / (b[2] - a[2]); out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, NEAR]); }
  }
  return out;
}
function pathPoly3(c, pts) {
  const cs = clipNear(pts.map(p => toCam(p)));
  if (cs.length < 3) return false;
  c.beginPath(); cs.forEach((q, i) => { const s = projC(q); if (i) c.lineTo(s[0], s[1]); else c.moveTo(s[0], s[1]); }); c.closePath();
  return true;
}
function poly3(c, pts, fill, stroke, lw) { if (!pathPoly3(c, pts)) return; if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); } }
function line3(c, a, b, col, lw) {
  let ca = toCam(a), cb = toCam(b);
  if (ca[2] < NEAR && cb[2] < NEAR) return;
  if (ca[2] < NEAR) { const k = (NEAR - ca[2]) / (cb[2] - ca[2]); ca = [ca[0] + (cb[0] - ca[0]) * k, ca[1] + (cb[1] - ca[1]) * k, NEAR]; }
  if (cb[2] < NEAR) { const k = (NEAR - cb[2]) / (ca[2] - cb[2]); cb = [cb[0] + (ca[0] - cb[0]) * k, cb[1] + (ca[1] - cb[1]) * k, NEAR]; }
  const sa = projC(ca), sb = projC(cb);
  c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(sa[0], sa[1]); c.lineTo(sb[0], sb[1]); c.stroke();
}
function upAngle(p) {   // screen angle of world-up at p (0 = straight up), so billboards follow perspective and camera roll
  const a = proj(p), b = proj(vadd(p, [0, 0.5, 0]));
  if (!a || !b) return -(CAM ? CAM.roll : 0);
  return Math.atan2(b[0] - a[0], -(b[1] - a[1]));
}

// ---------------------------------------------------------------- display list
let DL = [];
const add = (d, fn) => DL.push({ d, fn });
function flush(c) { DL.sort((a, b) => b.d - a.d); for (const it of DL) it.fn(c); DL = []; }

// ---------------------------------------------------------------- atmosphere
const FOG = [232, 235, 239], SKY_TOP = [200, 208, 218], SKY_HOR = [236, 238, 241];
const fogK = d => 1 - Math.exp(-Math.max(0, d) / 380);
const fogged = (rgb, d, extra = 0) => mixc(rgb, FOG, clamp(fogK(d) + extra));
function horizonY() { const pitch = Math.asin(clamp(CAM.f[1], -1, 1)); return H / 2 - Math.tan(pitch) * CAM.F; }
function drawSky(c) {
  const hy = horizonY();
  const g = c.createLinearGradient(0, hy - H * 1.2, 0, hy);
  g.addColorStop(0, rgbStr(SKY_TOP)); g.addColorStop(1, rgbStr(SKY_HOR));
  c.save(); c.translate(W / 2, H / 2); c.rotate(-CAM.roll); c.translate(-W / 2, -H / 2);
  c.fillStyle = g; c.fillRect(-W, -H * 2, W * 3, H * 5);
  c.restore();
}
function drawHorizonHaze(c) {
  const hy = horizonY();
  c.save(); c.translate(W / 2, H / 2); c.rotate(-CAM.roll); c.translate(-W / 2, -H / 2);
  const g = c.createLinearGradient(0, hy - 0.06 * H, 0, hy + 0.22 * H);
  g.addColorStop(0, rgbStr(FOG, 0)); g.addColorStop(0.3, rgbStr(FOG, 0.85)); g.addColorStop(1, rgbStr(FOG, 0));
  c.fillStyle = g; c.fillRect(-W, hy - 0.06 * H, W * 3, 0.28 * H);
  c.restore();
}

// ---------------------------------------------------------------- the city
const CROSS = [[30, 50], [232, 252], [470, 490]];
const inCross = z => CROSS.some(([a, b]) => z > a && z < b);
const BUILDINGS = [];
(function makeCity() {
  const pal = ['#b9bdc3', '#aeb3ba', '#c4c7cc', '#a3a9b1', '#c8bfb0', '#b6ab9a', '#9fb0c0', '#b0b8c2', '#c2b7a6'].map(hex);
  for (const side of [-1, 1]) {
    let z = -260;
    while (z < 1100) {
      const cr = CROSS.find(([a, b]) => z + 1 > a && z < b);
      if (cr) { z = cr[1]; continue; }
      let w = R(16, 34); const next = CROSS.find(([a]) => a > z && a < z + w); if (next) w = next[0] - z;
      const d = R(22, 36), h = rand() < 0.15 ? R(150, 240) : R(28, 120), x0 = side < 0 ? -14 - d : 14, x1 = side < 0 ? -14 : 14 + d;
      BUILDINGS.push({ x0, x1, z0: z, z1: z + w - 0.6, h, col: pal[Math.floor(rand() * pal.length)], glass: rand() < 0.25 });
      z += w;
    }
  }
  for (let i = BUILDINGS.length - 1; i >= 0; i--) { const b = BUILDINGS[i]; if (b.x1 <= -14 && b.z1 > 116 && b.z0 < 172) BUILDINGS.splice(i, 1); else if (b.x0 >= 14 && b.z1 > 78 && b.z0 < 180) b.h = Math.min(b.h, 40); }
  BUILDINGS.push({ x0: -50, x1: -14, z0: 118, z1: 170, h: 122, col: hex('#aab1ba'), glass: true });
  for (let i = 0; i < 26; i++) { const x = R(-500, 500), z = R(1150, 1700), w = R(40, 90); BUILDINGS.push({ x0: x, x1: x + w, z0: z, z1: z + w, h: R(80, 300), col: pal[i % pal.length], glass: rand() < 0.4, far: true }); }
  for (const side of [-1, 1]) for (let i = 0; i < 14; i++) { const z = R(-200, 1000), d = R(40, 80), x0 = side < 0 ? R(-260, -160) : R(120, 200); BUILDINGS.push({ x0, x1: x0 + d, z0: z, z1: z + d, h: R(90, 260), col: pal[i % pal.length], glass: rand() < 0.4, far: true }); }
})();
const LIGHT = vnorm([-0.45, 0.8, -0.35]);
function shade(rgb, n, k = 0.38) { return mixc([0, 0, 0], rgb, 1 - k + k * Math.max(0, vdot(n, LIGHT)) * 1.15); }
function boxFaces(x0, x1, y0, y1, z0, z1) {
  return [
    { n: [1, 0, 0], p: [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]] },
    { n: [-1, 0, 0], p: [[x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1]] },
    { n: [0, 0, 1], p: [[x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1]] },
    { n: [0, 0, -1], p: [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]] },
    { n: [0, 1, 0], p: [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]] },
  ];
}
function drawBuilding(c, b) {
  const faces = boxFaces(b.x0, b.x1, 0, b.h, b.z0, b.z1).filter(f => vdot(f.n, vsub(CAM.pos, f.p[0])) > 0);
  faces.forEach(f => { f.c = vmul(f.p.reduce((a, q) => vadd(a, q), [0, 0, 0]), 0.25); f.d = toCam(f.c)[2]; });
  faces.sort((a, b2) => b2.d - a.d);
  for (const f of faces) {
    const d = Math.max(1, vlen(vsub(f.c, CAM.pos)));
    const base = shade(b.col, f.n), col = fogged(base, d);
    poly3(c, f.p, rgbStr(col));
    if (f.n[1] !== 0 || b.far) continue;
    // window grid on vertical faces, skipped when small on screen
    const a = proj(f.p[0]), top = proj(f.p[3]);
    const hpx = a && top ? Math.abs(a[1] - top[1]) : 999;
    if (hpx < 50) continue;
    const lineCol = rgbStr(fogged(b.glass ? mixc(base, [60, 80, 100], 0.35) : mixc(base, [50, 50, 55], 0.28), d)), lw = Math.max(0.7, Math.min(5, 0.14 * CAM.F / d));
    const [p0, p1, , p3] = f.p, along = vsub(p1, p0), wlen = vlen(along);
    const floors = Math.min(70, Math.floor(b.h / 3.8)), cols = Math.min(30, Math.floor(wlen / 3.2));
    for (let i = 1; i < floors; i++) { const y = i * b.h / floors; line3(c, [p0[0], y, p0[2]], [p1[0], y, p1[2]], lineCol, lw); }
    for (let j = 1; j < cols; j++) { const k = j / cols, q = vadd(p0, vmul(along, k)); line3(c, q, [q[0], b.h, q[2]], lineCol, lw * (b.glass ? 0.6 : 1)); }
    poly3(c, [p0, p1, [p1[0], 4.2, p1[2]], [p0[0], 4.2, p0[2]]], rgbStr(fogged(mixc(base, [40, 40, 44], 0.35), d)));   // dark storefront band
  }
}
function drawGround(c) {
  const Z0 = -800, Z1 = 2200;
  poly3(c, [[-900, 0, Z0], [900, 0, Z0], [900, 0, Z1], [-900, 0, Z1]], rgbStr(mixc([186, 189, 193], FOG, 0.25)));
  poly3(c, [[-9, 0, Z0], [9, 0, Z0], [9, 0, Z1], [-9, 0, Z1]], rgbStr([158, 162, 168]));
  for (const [a, b] of CROSS) poly3(c, [[-900, 0, a], [900, 0, a], [900, 0, b], [-900, 0, b]], rgbStr([158, 162, 168]));
  for (const side of [-1, 1]) {
    let z = Z0;
    for (const [a, b] of CROSS.concat([[Z1, Z1]])) { poly3(c, [[side * 9, 0.02, z], [side * 14, 0.02, z], [side * 14, 0.02, a], [side * 9, 0.02, a]], rgbStr([199, 201, 204])); z = b; }
  }
  // lane markings near the camera
  const zc = CAM.pos[2], lc = rgbStr([228, 229, 231]), yc = rgbStr([214, 190, 96]);
  for (let z = Math.floor((zc - 60) / 9) * 9; z < zc + 260; z += 9) {
    if (inCross(z) || inCross(z + 4)) continue;
    for (const x of [-4.5, 4.5]) poly3(c, [[x - 0.08, 0.03, z], [x + 0.08, 0.03, z], [x + 0.08, 0.03, z + 4], [x - 0.08, 0.03, z + 4]], lc);
    for (const x of [-0.15, 0.15]) poly3(c, [[x - 0.06, 0.03, z], [x + 0.06, 0.03, z], [x + 0.06, 0.03, z + 9], [x - 0.06, 0.03, z + 9]], yc);
  }
  for (const [a, b] of CROSS) for (const z of [a - 3.5, b + 0.5]) for (let x = -8.5; x < 8.5; x += 1.3) poly3(c, [[x, 0.03, z], [x + 0.6, 0.03, z], [x + 0.6, 0.03, z + 3], [x, 0.03, z + 3]], lc);
}
function drawCity(c, cullDist = 1900) {
  for (const b of BUILDINGS) {
    const cen = [(b.x0 + b.x1) / 2, b.h / 2, (b.z0 + b.z1) / 2], cc = toCam(cen);
    const rad = Math.hypot(b.x1 - b.x0, b.h, b.z1 - b.z0) / 2;
    if (cc[2] < -rad || vlen(vsub(cen, CAM.pos)) > cullDist) continue;
    const cp = CAM.pos; if (cp[0] > b.x0 - 3 && cp[0] < b.x1 + 3 && cp[2] > b.z0 - 3 && cp[2] < b.z1 + 3 && cp[1] < b.h + 3) continue;
    if (Math.abs(cc[0]) - rad > cc[2] * W / 2 / CAM.F * 1.3 + rad) continue;
    add(cc[2] + rad * 0.4, cx => drawBuilding(cx, b));
  }
}

// ---------------------------------------------------------------- props
function rotM(yaw, pitch, roll) { return v => rotYPR(v, yaw, pitch, roll); }
function drawBoxes(c, origin, rot, boxes) {
  const faces = [];
  for (const bx of boxes) {
    const [cx, cy, cz] = bx.c, [sx, sy, sz] = bx.s;
    for (const f of boxFaces(cx - sx / 2, cx + sx / 2, cy - sy / 2, cy + sy / 2, cz - sz / 2, cz + sz / 2).concat([{ n: [0, -1, 0], p: [[cx - sx / 2, cy - sy / 2, cz - sz / 2], [cx - sx / 2, cy - sy / 2, cz + sz / 2], [cx + sx / 2, cy - sy / 2, cz + sz / 2], [cx + sx / 2, cy - sy / 2, cz - sz / 2]] }])) {
      const n = rot(f.n), p = f.p.map(q => vadd(origin, rot(q)));
      if (vdot(n, vsub(CAM.pos, p[0])) <= 0) continue;
      const cen = vmul(p.reduce((a, q) => vadd(a, q), [0, 0, 0]), 0.25);
      faces.push({ p, n, d: toCam(cen)[2], col: bx.col, dist: vlen(vsub(cen, CAM.pos)) });
    }
  }
  faces.sort((a, b) => b.d - a.d);
  for (const f of faces) poly3(c, f.p, rgbStr(fogged(shade(f.col, f.n), f.dist)), rgbStr(fogged([30, 30, 32], f.dist), 0.35), Math.max(0.5, 0.03 * CAM.F / Math.max(1, f.d)));
}
const TAXI_Y = hex('#f2c200'), GLASS = hex('#3a4450'), TIRE = hex('#1c1c1e'), WHITE = hex('#f2f2f2');
function taxiBoxes(wreck) {
  const body = wreck ? mixc(TAXI_Y, [90, 90, 90], 0.35) : TAXI_Y;
  return [
    { c: [0, 0.72, 0], s: [1.9, 0.78, 4.9], col: body },
    { c: [0, 1.36, -0.25], s: [1.72, 0.52, 2.5], col: GLASS },
    { c: [0, 1.66, -0.25], s: [1.6, 0.08, 2.2], col: body },
    { c: [0, 1.8, -0.1], s: [0.62, 0.22, 0.24], col: WHITE },
    { c: [0.96, 0.36, 1.5], s: [0.26, 0.7, 0.7], col: TIRE }, { c: [-0.96, 0.36, 1.5], s: [0.26, 0.7, 0.7], col: TIRE },
    { c: [0.96, 0.36, -1.5], s: [0.26, 0.7, 0.7], col: TIRE }, { c: [-0.96, 0.36, -1.5], s: [0.26, 0.7, 0.7], col: TIRE },
  ];
}
function drawCar(c, car) {   // car: {p, yaw, pitch, roll, wreck, col}
  const boxes = taxiBoxes(car.wreck);
  if (car.col) { boxes[0].col = car.col; boxes[2].col = car.col; boxes.splice(3, 1); }
  const piv = [0, car.pivotY || 0, 0], rot = rotM(car.yaw || 0, car.pitch || 0, car.roll || 0);
  drawBoxes(c, vsub(car.p, rot(piv)), rot, boxes);
}
function addCar(car) { const cc = toCam(car.p); if (cc[2] > -4) add(cc[2], c => drawCar(c, car)); }
function addRailing(z0, z1, x, y = 0) {   // metal street railing (foreground prop)
  for (let z = z0; z < z1; z += 2.2) {
    const cc = toCam([x, 0.6, z + 1.1]); if (cc[2] < 0) continue;
    add(cc[2], c => {
      const col = rgbStr([70, 74, 80]), lw = Math.max(1, 0.06 * CAM.F / Math.max(0.3, cc[2]));
      line3(c, [x, y + 1.05, z], [x, y + 1.05, z + 2.2], col, lw * 1.6); line3(c, [x, y + 0.15, z], [x, y + 0.15, z + 2.2], col, lw);
      for (let k = 0; k <= 8; k++) line3(c, [x, y, z + k * 0.275], [x, y + 1.05, z + k * 0.275], col, lw * 0.7);
    });
  }
}
// flames, smoke, explosions, debris (all billboards)
function addFire(p, size, t, seed) {
  const s = proj(p); if (!s) return;
  add(s[2] - 0.3, c => {
    const k = size * s[3], a = upAngle(p), rr = mulberry32(seed);
    c.save(); c.translate(s[0], s[1]); c.rotate(a);
    const g = c.createRadialGradient(0, -k * 0.5, 0, 0, -k * 0.5, k * 1.6);
    g.addColorStop(0, 'rgba(255,170,60,0.35)'); g.addColorStop(1, 'rgba(255,140,40,0)');
    c.fillStyle = g; c.fillRect(-k * 1.6, -k * 2.1, k * 3.2, k * 3.2);
    for (const [col, sc] of [['rgba(255,110,25,0.9)', 1], ['rgba(255,170,40,0.95)', 0.72], ['rgba(255,230,140,0.95)', 0.42]]) {
      c.fillStyle = col; c.beginPath(); c.moveTo(-k * 0.55 * sc, 0);
      for (let i = 0; i < 5; i++) {
        const x = (-0.45 + i * 0.225) * k * sc, ph = rr() * 6.28, h = k * sc * (0.9 + 0.5 * rr()) * (0.8 + 0.25 * Math.sin(t * (9 + 5 * rr()) + ph));
        c.quadraticCurveTo(x - 0.12 * k * sc, -h * 0.55, x, -h); c.quadraticCurveTo(x + 0.1 * k * sc, -h * 0.5, x + 0.11 * k * sc, -0.15 * k * sc);
      }
      c.lineTo(k * 0.55 * sc, 0); c.closePath(); c.fill();
    }
    c.restore();
  });
}
function addPuff(p, r, alpha, col = [120, 123, 128], dz = 0) {
  const s = proj(p); if (!s || alpha < 0.01) return;
  alpha *= clamp((s[2] - r * 0.6) / (r * 1.5 + 1.5));
  if (alpha < 0.01) return;
  add(s[2] + dz, c => {
    const k = r * s[3]; if (k < 0.5) return;
    const dist = vlen(vsub(p, CAM.pos)), cc = fogged(col, dist * 0.6);
    const g = c.createRadialGradient(s[0], s[1], 0, s[0], s[1], k);
    g.addColorStop(0, rgbStr(cc, alpha)); g.addColorStop(0.6, rgbStr(cc, alpha * 0.55)); g.addColorStop(1, rgbStr(cc, 0));
    c.fillStyle = g; c.beginPath(); c.arc(s[0], s[1], k, 0, 7); c.fill();
  });
}
function addSmokeColumn(base, t, seed, scale = 1, n = 9) {   // rising smoke from a fire
  const rr = mulberry32(seed);
  for (let i = 0; i < n; i++) {
    const ph = rr(), life = 4 + rr() * 2, u = ((t / life + ph) % 1);
    const p = vadd(base, [Math.sin(u * 3 + ph * 6) * 2 * scale + u * 6 * scale, u * 26 * scale, u * 2 * scale]);
    addPuff(p, (1.5 + u * 7) * scale, 0.32 * Math.sin(Math.PI * u) * (0.7 + 0.3 * rr()), [95, 98, 104]);
  }
}
function addFireball(p, size, u, dz = 0) {   // u: 0..1 life
  const s = proj(p); if (!s || u < 0 || u > 1) return;
  add(s[2] + dz, c => {
    const k = size * s[3] * (0.35 + 0.9 * E.outQ(u)), a = 1 - E.in2(u);
    const g = c.createRadialGradient(s[0], s[1], 0, s[0], s[1], k);
    g.addColorStop(0, `rgba(255,250,220,${a})`); g.addColorStop(0.25, `rgba(255,210,90,${a})`); g.addColorStop(0.55, `rgba(255,120,30,${a * 0.9})`);
    g.addColorStop(0.8, `rgba(120,60,40,${a * 0.6})`); g.addColorStop(1, 'rgba(80,70,70,0)');
    c.fillStyle = g; c.beginPath(); c.arc(s[0], s[1], k, 0, 7); c.fill();
  });
}
function addTrail(pts, col, widthM) {   // fading 3D polyline (e.g. a jet trail)
  const sc = pts.map(p => proj(p)); const ok = sc.filter(Boolean); if (ok.length < 2) return;
  add(ok[0][2] + 0.5, c => {
    c.lineCap = 'round';
    for (let i = 1; i < sc.length; i++) { const a = sc[i - 1], b = sc[i]; if (!a || !b) continue; const k = 1 - i / sc.length;
      c.strokeStyle = `rgba(${col},${0.55 * k})`; c.lineWidth = Math.max(1, widthM * a[3] * (0.4 + 0.6 * k)); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }
  });
}
function addFlash(alpha, col = '255,250,235') { add(-1e9, c => { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = `rgba(${col},${alpha})`; c.fillRect(0, 0, W, H); c.restore(); }); }
function makeDebris(seed, n, p0, spread, vel, t0, kinds = ['rock']) {
  const rr = mulberry32(seed), out = [];
  for (let i = 0; i < n; i++) {
    const dir = vnorm([rr() * 2 - 1, rr() * 1.4 - 0.2, rr() * 2 - 1]);
    out.push({ p0: vadd(p0, vmul([rr() - 0.5, rr() - 0.5, rr() - 0.5], spread)), v0: vadd(vmul(dir, vel * (0.4 + rr())), [0, vel * 0.3, 0]), t0: t0 + rr() * 0.08, size: 0.2 + rr() * 0.9, spin: rr() * 20 - 10, kind: kinds[Math.floor(rr() * kinds.length)], seed: Math.floor(rr() * 1e6) });
  }
  return out;
}
function addDebris(list, t, base = {}) {
  for (const d of list) {
    const u = t - d.t0; if (u < 0) continue;
    let p = vadd(vadd(d.p0, vmul(d.v0, u)), [0, -0.5 * GRAV * u * u, 0]);
    if (p[1] < d.size * 0.4) { p = [p[0], d.size * 0.4, p[2]]; }
    const s = proj(p); if (!s || s[2] < 2.5) continue;
    if (d.kind === 'glass' && u > 2.5) continue;
    add(s[2], c => {
      const k = d.size * s[3]; if (k < 0.4) return;
      const dist = vlen(vsub(p, CAM.pos)), rr = mulberry32(d.seed);
      c.save(); c.translate(s[0], s[1]); c.rotate(d.spin * Math.min(u, 3));
      c.beginPath(); for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28, r = k * (0.5 + 0.5 * rr()); if (i) c.lineTo(Math.cos(a) * r, Math.sin(a) * r); else c.moveTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath();
      c.fillStyle = d.kind === 'glass' ? `rgba(200,225,240,0.8)` : d.kind === 'metal' ? rgbStr(fogged([70, 74, 82], dist)) : rgbStr(fogged([96, 92, 88], dist));
      c.fill(); c.restore();
    });
  }
}
function makeDust(seed, n, p0, spread, vel, t0, size = 4, life = 3, col = [150, 146, 140]) {
  const rr = mulberry32(seed), out = [];
  for (let i = 0; i < n; i++) { const dir = vnorm([rr() * 2 - 1, rr() * 0.8, rr() * 2 - 1]); out.push({ p0: vadd(p0, vmul([rr() - 0.5, rr() * 0.5, rr() - 0.5], spread)), v: vmul(dir, vel * (0.3 + rr())), t0: t0 + rr() * 0.15, size: size * (0.6 + rr() * 0.8), life: life * (0.7 + rr() * 0.6), col }); }
  return out;
}
function addDust(list, t) {
  for (const d of list) {
    const u = t - d.t0; if (u < 0 || u > d.life) continue;
    const k = u / d.life, p = vadd(d.p0, vmul(d.v, (1 - Math.exp(-2.2 * u)) / 2.2));
    addPuff(vadd(p, [0, u * 0.8, 0]), d.size * (0.5 + 1.2 * Math.sqrt(k)), 0.55 * (1 - k) * Math.min(1, u * 8), d.col);
  }
}

// ---------------------------------------------------------------- the Leviathan (armoured flying worm)
const LEV_N = 34, LEV_SEG = 2.5;
const levRadius = i => i === 0 ? 5.4 : 4.7 * (1 - 0.72 * Math.pow(i / LEV_N, 1.3)) + 0.7;
class Path {   // Catmull-Rom spline through control points, sampled by arc length
  constructor(pts) {
    this.s = [0]; this.p = [];
    const cr = (p0, p1, p2, p3, u) => p1.map((v, j) => 0.5 * ((2 * v) + (-p0[j] + p2[j]) * u + (2 * p0[j] - 5 * v + 4 * p2[j] - p3[j]) * u * u + (-p0[j] + 3 * v - 3 * p2[j] + p3[j]) * u * u * u));
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (let k = 0; k < 40; k++) this.p.push(cr(p0, p1, p2, p3, k / 40));
    }
    this.p.push(pts[pts.length - 1]);
    for (let i = 1; i < this.p.length; i++) this.s.push(this.s[i - 1] + vlen(vsub(this.p[i], this.p[i - 1])));
    this.len = this.s[this.s.length - 1];
  }
  at(s) {
    if (s <= 0) { const d = vnorm(vsub(this.p[1], this.p[0])); return vadd(this.p[0], vmul(d, s)); }
    if (s >= this.len) { const n = this.p.length, d = vnorm(vsub(this.p[n - 1], this.p[n - 2])); return vadd(this.p[n - 1], vmul(d, s - this.len)); }
    let lo = 0, hi = this.s.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.s[m] < s) lo = m; else hi = m; }
    return vlerp(this.p[lo], this.p[hi], (s - this.s[lo]) / (this.s[hi] - this.s[lo]));
  }
  spine(sHead) { const out = []; for (let i = 0; i <= LEV_N; i++) out.push(this.at(sHead - i * LEV_SEG)); return out; }
}
function levColor(dist, light = 0) { return fogged(mixc([48, 52, 58], [120, 126, 136], light), dist); }
function addLeviathan(spine, opts = {}) {
  // spine[0] = head. Segments drawn as armour plates facing the camera, sorted by depth.
  const n = spine.length, scr = spine.map(p => { const c = toCam(p); return c[2] > NEAR + 0.5 ? projC(c) : null; });
  const hide = opts.hide || (() => false);
  for (let i = n - 1; i >= 1; i--) {
    const s = scr[i]; if (!s || hide(spine[i], i) || s[2] < levRadius(i) * 0.9) continue;
    const a = scr[i - 1] || s, b = scr[Math.min(n - 1, i + 1)] || s;
    const dx = a[0] - b[0], dy = a[1] - b[1], dl = Math.hypot(dx, dy) / 2;
    const ang = Math.atan2(dy, dx), r = levRadius(i) * s[3], dist = vlen(vsub(spine[i], CAM.pos)), ii = i;
    add(s[2], c => drawLevSegment(c, s[0], s[1], ang, Math.max(r * 0.62, dl * 1.25), r, dist, ii, opts));
  }
  const hs = scr[0]; if (!hs || hide(spine[0], 0)) return;
  const fwd = vnorm(vsub(spine[0], spine[1])), toCamDir = vnorm(vsub(CAM.pos, spine[0])), facing = vdot(fwd, toCamDir);
  const nb = scr[1] || hs, ang = Math.atan2(hs[1] - nb[1], hs[0] - nb[0]), dist = vlen(vsub(spine[0], CAM.pos));
  add(hs[2] - 0.5, c => drawLevHead(c, hs[0], hs[1], ang, levRadius(0) * hs[3], dist, facing, opts));
}
function drawLevSegment(c, x, y, ang, rx, ry, dist, i, opts) {
  c.save(); c.translate(x, y); c.rotate(ang);
  const up = Math.cos(ang) >= 0 ? -1 : 1;   // which side of the body points up on screen
  const base = levColor(dist), hi = levColor(dist, 0.55), dark = fogged([22, 24, 28], dist);
  // dorsal blades
  c.fillStyle = rgbStr(levColor(dist, 0.2));
  for (const k of [-0.5, 0.35]) { c.beginPath(); c.moveTo(rx * (k - 0.25), up * ry * 0.75); c.lineTo(rx * (k - 0.55), up * ry * 1.55); c.lineTo(rx * (k + 0.2), up * ry * 0.8); c.closePath(); c.fill(); }
  c.beginPath(); c.moveTo(-rx * 0.1, -up * ry * 0.85); c.lineTo(-rx * 0.6, -up * ry * 1.25); c.lineTo(rx * 0.2, -up * ry * 0.85); c.closePath(); c.fillStyle = rgbStr(dark); c.fill();
  const g = c.createLinearGradient(0, up * ry, 0, -up * ry);
  g.addColorStop(0, rgbStr(hi)); g.addColorStop(0.35, rgbStr(base)); g.addColorStop(1, rgbStr(dark));
  c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); c.fillStyle = g; c.fill();
  c.lineWidth = Math.max(1, ry * 0.06); c.strokeStyle = rgbStr(dark); c.stroke();
  c.strokeStyle = rgbStr(hi, 0.7); c.lineWidth = Math.max(1, ry * 0.05);
  for (const k of [-0.45, 0.1, 0.6]) { c.beginPath(); c.ellipse(rx * k, 0, rx * 0.22, ry * 0.92, 0, -Math.PI / 2 - 1.2, -Math.PI / 2 + 1.2); c.stroke(); }
  if (opts.glow && opts.glow(i) > 0) { const gl = opts.glow(i); c.fillStyle = `rgba(150,190,255,${0.8 * gl})`; c.beginPath(); c.ellipse(0, 0, rx * 0.7, ry * 0.5, 0, 0, 7); c.fill(); }
  c.restore();
}
function drawLevHead(c, x, y, ang, r, dist, facing, opts) {
  const base = levColor(dist), hi = levColor(dist, 0.6), dark = fogged([20, 22, 26], dist), maw = fogged([70, 20, 18], dist), tooth = fogged([215, 210, 195], dist);
  const open = opts.jaw === undefined ? 0.5 : opts.jaw;
  c.save(); c.translate(x, y);
  if (facing > 0.55) {   // head-on: armoured face with a toothed maw
    const s = r * 1.15;
    c.fillStyle = rgbStr(dark);
    for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i - 3) * 0.32; c.beginPath(); c.moveTo(Math.cos(a) * s * 0.7, Math.sin(a) * s * 0.7); c.lineTo(Math.cos(a) * s * 1.55, Math.sin(a) * s * 1.55); c.lineTo(Math.cos(a + 0.12) * s * 0.75, Math.sin(a + 0.12) * s * 0.75); c.fill(); }
    const g = c.createRadialGradient(0, -s * 0.4, s * 0.1, 0, 0, s * 1.1); g.addColorStop(0, rgbStr(hi)); g.addColorStop(1, rgbStr(base));
    c.beginPath(); c.ellipse(0, 0, s * 1.05, s * 0.95, 0, 0, 7); c.fillStyle = g; c.fill(); c.lineWidth = s * 0.05; c.strokeStyle = rgbStr(dark); c.stroke();
    c.strokeStyle = rgbStr(dark, 0.8); c.lineWidth = s * 0.04;
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.3; c.beginPath(); c.moveTo(Math.cos(a) * s * 0.35, Math.sin(a) * s * 0.35); c.lineTo(Math.cos(a) * s, Math.sin(a) * s * 0.92); c.stroke(); }
    c.beginPath(); c.ellipse(0, s * 0.28, s * 0.55, s * (0.12 + 0.32 * open), 0, 0, 7); c.fillStyle = rgbStr(maw); c.fill();
    c.fillStyle = rgbStr(tooth);
    for (let i = 0; i < 9; i++) { const xx = -s * 0.48 + i * s * 0.12; c.beginPath(); c.moveTo(xx, s * (0.28 - 0.1 - 0.3 * open)); c.lineTo(xx + s * 0.05, s * (0.28 + 0.06 - 0.3 * open)); c.lineTo(xx + s * 0.1, s * (0.28 - 0.1 - 0.3 * open)); c.fill(); }
    c.restore(); return;
  }
  c.rotate(ang);
  const up = Math.cos(ang) >= 0 ? -1 : 1, L = r * 2.4, Hh = r * 1.05;
  c.scale(1, up < 0 ? 1 : -1);   // keep the skull's top pointing up on screen
  c.fillStyle = rgbStr(dark);
  for (const [px, len, a] of [[-0.2, 1.3, -2.5], [0.1, 1.15, -2.35], [0.4, 0.95, -2.2]]) { c.beginPath(); c.moveTo(L * px, -Hh * 0.6); c.lineTo(L * px + Math.cos(a) * Hh * len, -Hh * 0.6 + Math.sin(a) * Hh * len); c.lineTo(L * px + L * 0.12, -Hh * 0.62); c.fill(); }
  // upper skull
  const g = c.createLinearGradient(0, -Hh, 0, Hh * 0.5); g.addColorStop(0, rgbStr(hi)); g.addColorStop(1, rgbStr(base));
  c.beginPath(); c.moveTo(-L * 0.35, -Hh * 0.75); c.quadraticCurveTo(L * 0.3, -Hh * 1.05, L * 0.62, -Hh * 0.25); c.lineTo(L * 0.66, Hh * 0.05);
  c.lineTo(L * 0.1, Hh * 0.1); c.lineTo(-L * 0.4, Hh * 0.35); c.closePath(); c.fillStyle = g; c.fill(); c.lineWidth = Hh * 0.05; c.strokeStyle = rgbStr(dark); c.stroke();
  // jaw + maw
  const jy = Hh * (0.1 + 0.55 * open);
  c.beginPath(); c.moveTo(L * 0.62, Hh * 0.08); c.lineTo(L * 0.05, Hh * 0.12); c.lineTo(L * 0.05, jy + Hh * 0.05); c.lineTo(L * 0.55, jy); c.closePath(); c.fillStyle = rgbStr(maw); c.fill();
  c.fillStyle = rgbStr(tooth);
  for (let i = 0; i < 7; i++) { const xx = L * (0.1 + i * 0.075); c.beginPath(); c.moveTo(xx, Hh * 0.1); c.lineTo(xx + L * 0.03, Hh * 0.1 + Hh * 0.22 * (0.4 + open)); c.lineTo(xx + L * 0.06, Hh * 0.1); c.fill(); c.beginPath(); c.moveTo(xx, jy); c.lineTo(xx + L * 0.03, jy - Hh * 0.2 * (0.4 + open)); c.lineTo(xx + L * 0.06, jy); c.fill(); }
  c.beginPath(); c.moveTo(-L * 0.4, Hh * 0.35); c.lineTo(L * 0.05, jy + Hh * 0.05); c.lineTo(L * 0.55, jy); c.lineTo(L * 0.5, jy + Hh * 0.3); c.lineTo(-L * 0.3, Hh * 0.75); c.closePath();
  c.fillStyle = rgbStr(levColor(dist, 0.15)); c.fill(); c.stroke();
  c.strokeStyle = rgbStr(hi, 0.75); c.lineWidth = Hh * 0.05;
  for (const k of [-0.15, 0.12, 0.38]) { c.beginPath(); c.moveTo(L * k, -Hh * 0.82); c.lineTo(L * (k + 0.08), -Hh * 0.05); c.stroke(); }
  c.restore();
}

// ---------------------------------------------------------------- stickmen
const TORSO = 150, HEAD_R = 33, UPA = 86, FOA = 82, TH = 96, SH = 96, FOOT = 19, LW = 15, RIG_M = 1.8 / 420;
const D2R = Math.PI / 180;
// pose channels: lean, front thigh/knee/foot, back thigh/knee/foot, front shoulder/elbow, back shoulder/elbow, head pitch
const POSE = {
  stand: [0, 4, 4, 90, -5, 4, 90, 6, 12, -6, 10, 0],
  lookup: [-4, 4, 4, 90, -5, 4, 90, 8, 14, -4, 12, 30],
  talk: [2, 4, 5, 90, -6, 4, 90, 18, 40, -8, 16, 4],
  ready: [6, 14, 20, 92, -12, 16, 88, 30, 60, 20, 70, 5],
  fly: [0, 10, 8, 150, -6, 4, 150, -15, 8, -25, 8, 35],
  hover: [0, 12, 16, 130, -4, 10, 135, 28, 20, 20, 24, 10],
  land: [38, 98, 150, 78, 30, 100, 95, 60, 30, -50, 40, -20],
  windup: [16, 22, 30, 92, -20, 18, 88, -70, 40, 50, 60, 0],
  punch: [28, 30, 34, 90, -28, 12, 88, 92, 0, -40, 50, -5],
  roar: [-10, 18, 22, 92, -18, 18, 88, 110, 30, 100, 30, 34],
  hulkstand: [18, 16, 22, 92, -12, 16, 88, 20, 28, -14, 24, 0],
  aim: [4, 12, 14, 92, -14, 12, 88, 88, 2, 86, -150, 0],
  pistol: [4, 8, 10, 92, -10, 8, 88, 70, 10, 20, 80, 0],
  shield: [6, 12, 16, 92, -12, 12, 88, 64, 74, 10, 30, 6],
  hammer: [6, 10, 14, 92, -10, 10, 88, 16, 20, -40, 10, 6],
  cling: [10, 60, 70, 90, 20, 50, 90, 150, 10, 140, 20, 10],
  screech: [-8, 10, 12, 92, -10, 10, 88, 60, 60, -40, 70, 18],
};
const ldir = a => [Math.sin(a * D2R), Math.cos(a * D2R)];
function rigLocal(p) {
  const [lean, tF, kF, fF, tB, kB, fB, sF, eF, sB, eB, pitch] = p;
  const leg = (t, k, f) => { const a = ldir(t), b = ldir(t - k), c = ldir(t - k + f); const kn = [a[0] * TH, a[1] * TH], an = [kn[0] + b[0] * SH, kn[1] + b[1] * SH]; return [kn, an, [an[0] + c[0] * FOOT, an[1] + c[1] * FOOT]]; };
  const rl = (v) => { const c = Math.cos(lean * D2R), s = Math.sin(lean * D2R); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c]; };   // lean rotates the upper body
  const arm = (s, e) => { const a = ldir(s + lean), b = ldir(s + e + lean); const sh = rl([0, -135]); return [[sh[0] + a[0] * UPA, sh[1] + a[1] * UPA], [sh[0] + a[0] * UPA + b[0] * FOA, sh[1] + a[1] * UPA + b[1] * FOA]]; };
  const neck = rl([0, -TORSO]), sh = rl([0, -135]);
  const hp = (lean - pitch) * D2R, head = [neck[0] + Math.sin(hp) * (HEAD_R + 6), neck[1] - Math.cos(hp) * (HEAD_R + 6)];
  return { hip: [0, 0], neck, sh, head, hpitch: hp, lF: leg(tF, kF, fF), lB: leg(tB, kB, fB), aF: arm(sF, eF), aB: arm(sB, eB) };
}
function addActor(A) {
  // A: {kind, pos (feet on ground, or hip if air), pose, dir (+1 right / -1 left) or face (world facing vector), scale, mouth, air, rot (deg, body roll on screen), ...}
  const s = proj(A.pos); if (!s) return;
  let dir = A.dir, front = 0;
  if (!dir) {
    const fv = A.face || [1, 0, 0], lat = vdot(fv, CAM.r), tc = vnorm([CAM.pos[0] - A.pos[0], 0, CAM.pos[2] - A.pos[2]]);
    dir = lat >= 0 ? 1 : -1;
    if (Math.abs(lat) < 0.42) front = vdot(fv, tc) > 0 ? 1 : -1;   // 1 = facing the camera, -1 = back to the camera
  }
  const k = s[3] * RIG_M * (A.scale || 1), ang = upAngle(A.pos) + (A.rot || 0) * D2R * dir;
  if (k * 420 < 3) return;
  const L = rigLocal(A.pose);
  const footMax = Math.max(L.lF[1][1], L.lF[2][1], L.lB[1][1], L.lB[2][1]);
  const yoff = A.air ? 0 : -footMax - LW / 2;
  if (!A.air && !A.noShadow) {   // contact shadow on the ground
    const gs = proj([A.pos[0], 0.01, A.pos[2]]), gs2 = proj([A.pos[0] + 0.5 * (A.scale || 1), 0.01, A.pos[2]]), gs3 = proj([A.pos[0], 0.01, A.pos[2] + 0.5 * (A.scale || 1)]);
    if (gs && gs2 && gs3) add(s[2] + 0.4, c => {
      const rx = Math.max(Math.hypot(gs2[0] - gs[0], gs2[1] - gs[1]), 2), ry = Math.max(Math.abs(gs3[1] - gs[1]), rx * 0.12);
      const g = c.createRadialGradient(gs[0], gs[1], 0, gs[0], gs[1], rx); g.addColorStop(0, 'rgba(0,0,0,0.28)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.save(); c.translate(gs[0], gs[1]); c.scale(1, ry / rx); c.translate(-gs[0], -gs[1]); c.fillStyle = g; c.beginPath(); c.arc(gs[0], gs[1], rx, 0, 7); c.fill(); c.restore();
    });
  }
  add(s[2] + (A.dz || 0), c => {
    c.save(); c.translate(s[0], s[1]); c.rotate(ang); c.scale(dir * k, k);
    if (front) { const F = frontLocal(A.pose); c.translate(0, A.air ? 0 : -F.footMax - LW / 2); drawFront(c, F, A, front); }
    else { c.translate(0, yoff); drawStick(c, L, A, dir); }
    c.restore();
  });
}
const INK = '#0a0a0a', INK2 = '#202020';
function limb(c, pts, w, col) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.stroke(); }
function dot(c, p, r, col) { c.fillStyle = col; c.beginPath(); c.arc(p[0], p[1], r, 0, 7); c.fill(); }
function drawStick(c, L, A, dir) {
  const th = A.thick || 1, w = LW * th, hr = HEAD_R * (A.headScale || 1), kind = A.kind;
  c.lineCap = 'round'; c.lineJoin = 'round';
  // behind the body: cape, quiver, back arm and leg
  if (kind === 'thor') drawCape(c, L, A);
  if (kind === 'hawk') { c.save(); c.translate(L.sh[0] - 14, L.sh[1] + 10); c.rotate(-0.35); c.fillStyle = '#3b2a1e'; c.fillRect(-9, -10, 18, 70); c.strokeStyle = '#6b5440'; c.lineWidth = 3; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-6 + i * 4, -10); c.lineTo(-8 + i * 4, -30); c.stroke(); } c.restore(); }
  if (kind === 'widow') drawHair(c, L, A, true);
  limb(c, [L.hip, L.lB[0], L.lB[1]], w, INK2); limb(c, [L.lB[1], L.lB[2]], w * 0.85, INK2);
  limb(c, [L.sh, L.aB[0], L.aB[1]], w, INK2); dot(c, L.aB[1], w * 0.58, INK2);
  if (kind === 'cap' && A.shield === 'B') drawShield(c, L.aB[0], L.aB[1], A);
  if (kind === 'hulk') {   // bulky torso
    const nk = L.neck, hp = L.hip, nx = -(nk[1] - hp[1]), ny = nk[0] - hp[0], ln = Math.hypot(nx, ny) || 1, ux = nx / ln, uy = ny / ln;
    c.fillStyle = INK; c.beginPath();
    c.moveTo(hp[0] + ux * 22, hp[1] + uy * 22); c.quadraticCurveTo(lerp(hp[0], nk[0], 0.6) + ux * 48, lerp(hp[1], nk[1], 0.6) + uy * 48, nk[0] + ux * 30, nk[1] + uy * 30);
    c.lineTo(nk[0] - ux * 26, nk[1] - uy * 26); c.quadraticCurveTo(lerp(hp[0], nk[0], 0.5) - ux * 36, lerp(hp[1], nk[1], 0.5) - uy * 36, hp[0] - ux * 22, hp[1] - uy * 22); c.closePath(); c.fill();
  } else limb(c, [L.hip, L.neck], 16 * th, INK);
  // head + mouth
  const hc = L.head; dot(c, hc, hr, INK);
  if (kind === 'chit') { c.fillStyle = INK; for (let i = 0; i < 5; i++) { const a = -2.4 + i * 0.45; c.beginPath(); c.moveTo(hc[0] + Math.cos(a) * hr * 0.8, hc[1] + Math.sin(a) * hr * 0.8); c.lineTo(hc[0] + Math.cos(a + 0.12) * hr * 1.7, hc[1] + Math.sin(a + 0.12) * hr * 1.7); c.lineTo(hc[0] + Math.cos(a + 0.3) * hr * 0.85, hc[1] + Math.sin(a + 0.3) * hr * 0.85); c.fill(); } c.fillStyle = 'rgba(255,60,40,0.95)'; c.beginPath(); c.ellipse(hc[0] + hr * 0.55, hc[1] - hr * 0.15, hr * 0.28, hr * 0.08, -0.1, 0, 7); c.fill(); }
  if (kind === 'widow') drawHair(c, L, A, false);
  drawMouth(c, L, A, hr);
  if (kind === 'iron') { const ch = [lerp(L.hip[0], L.neck[0], 0.78), lerp(L.hip[1], L.neck[1], 0.78)]; const g = c.createRadialGradient(ch[0], ch[1], 0, ch[0], ch[1], 26); g.addColorStop(0, 'rgba(235,250,255,1)'); g.addColorStop(0.35, 'rgba(140,220,255,0.9)'); g.addColorStop(1, 'rgba(120,200,255,0)'); c.fillStyle = g; c.beginPath(); c.arc(ch[0], ch[1], 26, 0, 7); c.fill(); }
  // front leg and arm
  limb(c, [L.hip, L.lF[0], L.lF[1]], w, INK); limb(c, [L.lF[1], L.lF[2]], w * 0.85, INK);
  if (kind === 'iron' && A.thrust > 0) { thruster(c, L.lF[2], L.lF[1], A.thrust); thruster(c, L.lB[2], L.lB[1], A.thrust); }
  if (kind === 'hawk') drawBow(c, L, A);
  limb(c, [L.sh, L.aF[0], L.aF[1]], w, INK); dot(c, L.aF[1], w * 0.58, INK);
  if (kind === 'iron' && A.palm > 0) { const h = L.aF[1], g = c.createRadialGradient(h[0], h[1], 0, h[0], h[1], 34 * A.palm); g.addColorStop(0, 'rgba(240,252,255,1)'); g.addColorStop(1, 'rgba(120,200,255,0)'); c.fillStyle = g; c.beginPath(); c.arc(h[0], h[1], 34 * A.palm, 0, 7); c.fill(); }
  if (kind === 'cap' && A.shield === 'F') drawShield(c, L.aF[0], L.aF[1], A);
  if (kind === 'thor' && A.hammer !== false) drawHammer(c, L.aF[0], L.aF[1]);
  if (kind === 'widow' && A.pistol) drawPistol(c, L.aF[0], L.aF[1], A.cock || 0);
  if (A.shirt > 0) drawShirtShreds(c, L, A);
}
function frontLocal(p) {
  const [lean, tF, kF, , tB, kB, , sF, eF, sB, eB, pitch] = p;
  const spread = 7 + 0.25 * (Math.abs(tF) + Math.abs(tB)) / 2, knee = (kF + kB) / 2 * 0.35;
  const leg = sgn => { const a = (spread) * sgn * D2R, kn = [Math.sin(a) * TH, Math.cos(a) * TH], b = a + knee * -sgn * D2R * 0.4; const an = [kn[0] + Math.sin(b) * SH * 0.97, kn[1] + Math.cos(b) * SH * 0.97]; return [kn, an, [an[0] + 10 * sgn, an[1]]]; };
  const arm = (s, e, sgn) => { const up = clamp(16 + s * 0.42, 10, 175) * D2R, el = [Math.sin(up) * UPA * sgn, -135 + Math.cos(up) * UPA], fa = up + clamp(e, -60, 150) * 0.45 * D2R; return [el, [el[0] + Math.sin(fa) * FOA * sgn, el[1] + Math.cos(fa) * FOA]]; };
  const lF = leg(1), lB = leg(-1), squat = Math.cos(knee * D2R * 0.6);
  return { hip: [0, 0], neck: [0, -TORSO], sh: [0, -135], head: [0, -TORSO - HEAD_R - 6 + pitch * 0.15], pitch, lF, lB, aF: arm(sF, eF, 1), aB: arm(sB, eB, -1), footMax: Math.max(lF[1][1], lB[1][1]) * squat / squat };
}
function drawFront(c, L, A, front) {
  const th = A.thick || 1, w = LW * th, hr = HEAD_R * (A.headScale || 1), kind = A.kind, hc = L.head;
  c.lineCap = 'round'; c.lineJoin = 'round';
  if (kind === 'thor' && front > 0) { c.fillStyle = '#8e1216'; for (const sg of [-1, 1]) { c.beginPath(); c.moveTo(sg * 6, -138); c.lineTo(sg * 20, -136); c.lineTo(sg * 46, 20 + 6 * Math.sin((A.t || 0) * 3 + sg)); c.lineTo(sg * 30, 26); c.closePath(); c.fill(); } }
  if (kind === 'widow') { c.fillStyle = INK; c.beginPath(); c.ellipse(hc[0], hc[1] + hr * 0.45, hr * 1.18, hr * 1.25, 0, 0, 7); c.fill(); }
  for (const lg of [L.lF, L.lB]) { limb(c, [L.hip, lg[0], lg[1]], w, INK); limb(c, [lg[1], lg[2]], w * 0.85, INK); }
  if (kind === 'hulk') { c.fillStyle = INK; c.beginPath(); c.moveTo(-28, 0); c.lineTo(28, 0); c.quadraticCurveTo(52, -80, 44, -140); c.lineTo(-44, -140); c.quadraticCurveTo(-52, -80, -28, 0); c.closePath(); c.fill(); }
  else limb(c, [L.hip, L.neck], 16 * th, INK);
  if (kind === 'iron' && front > 0) { const g = c.createRadialGradient(0, -112, 0, 0, -112, 26); g.addColorStop(0, 'rgba(235,250,255,1)'); g.addColorStop(0.35, 'rgba(140,220,255,0.9)'); g.addColorStop(1, 'rgba(120,200,255,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, -112, 26, 0, 7); c.fill(); }
  dot(c, hc, hr, INK);
  if (kind === 'chit') { c.fillStyle = INK; for (let i = 0; i < 5; i++) { const x = (i - 2) * hr * 0.42; c.beginPath(); c.moveTo(hc[0] + x - hr * 0.15, hc[1] - hr * 0.8); c.lineTo(hc[0] + x, hc[1] - hr * 1.65); c.lineTo(hc[0] + x + hr * 0.15, hc[1] - hr * 0.8); c.fill(); } }
  if (kind === 'thor' && front < 0) { c.fillStyle = '#9e1418'; c.beginPath(); c.moveTo(-36, -142); c.lineTo(36, -142); c.lineTo(52, 92 + 6 * Math.sin((A.t || 0) * 3)); c.lineTo(-52, 98); c.closePath(); c.fill(); }
  if (front > 0) {   // mouth on the face, centred
    const m = clamp(A.mouth || 0), big = kind === 'hulk' ? 1.5 : 1;
    c.save(); c.translate(hc[0], hc[1] + hr * 0.42);
    if (m < 0.07) { c.strokeStyle = 'rgba(190,190,190,0.9)'; c.lineWidth = hr * 0.07; c.beginPath(); c.moveTo(-hr * 0.24 * big, 0); c.lineTo(hr * 0.24 * big, 0); c.stroke(); }
    else { const rx = hr * 0.3 * big, ry = hr * (0.05 + 0.32 * m) * big; c.beginPath(); c.ellipse(0, ry * 0.2, rx, ry, 0, 0, 7); c.fillStyle = '#4a0a0d'; c.fill(); c.lineWidth = hr * 0.06; c.strokeStyle = 'rgba(235,235,235,0.95)'; c.stroke(); }
    c.restore();
  }
  for (const [arm, col] of [[L.aB, INK2], [L.aF, INK]]) { limb(c, [L.sh, arm[0], arm[1]], w, col); dot(c, arm[1], w * 0.58, col); }
  if (kind === 'cap' && A.shield) { const p = front > 0 ? [L.aB[1][0] * 0.6, L.aB[1][1] * 0.6 - 40] : [L.aB[1][0], L.aB[1][1] - 30]; c.save(); c.translate(p[0] - 8, p[1]); c.scale(front > 0 ? 1 : 0.35, 1); drawShield(c, [0, 0], [0, 0], { shieldTilt: 1 }); c.restore(); }
  if (kind === 'thor' && A.hammer !== false) drawHammer(c, L.aF[0], L.aF[1]);
  if (kind === 'hawk') drawBow(c, { aF: L.aF }, A);
  if (kind === 'widow' && A.pistol) drawPistol(c, L.aF[0], L.aF[1], A.cock || 0);
}
function drawMouth(c, L, A, hr) {
  const m = clamp(A.mouth || 0), big = A.kind === 'hulk' ? 1.5 : A.kind === 'chit' ? 1.3 : 1;
  const hd = A.headDir ? A.headDir * (A.dir || 1) : 1;   // head can face the other way from the body
  const a = L.hpitch, mx = L.head[0] + (Math.cos(a) * 0.6 * hd - Math.sin(a) * 0.38) * hr, my = L.head[1] + (Math.sin(a) * 0.6 * hd + Math.cos(a) * 0.38) * hr;
  c.save(); c.translate(mx, my); c.rotate(a * 0.8);
  if (m < 0.07) { c.strokeStyle = 'rgba(190,190,190,0.9)'; c.lineWidth = hr * 0.07; c.beginPath(); c.moveTo(-hr * 0.2 * big, 0); c.lineTo(hr * 0.2 * big * hd, hr * 0.02); c.stroke(); c.restore(); return; }
  const rx = hr * 0.24 * big * (1 + 0.25 * m), ry = hr * (0.05 + 0.33 * m) * big;
  c.beginPath(); c.ellipse(0, ry * 0.25, rx, ry, 0, 0, 7); c.fillStyle = '#4a0a0d'; c.fill();
  if (m > 0.25) { c.save(); c.clip(); c.fillStyle = '#f4f1ea'; c.fillRect(-rx, ry * 0.25 - ry, rx * 2, ry * 0.32); c.fillStyle = '#c4545a'; c.beginPath(); c.ellipse(0, ry * 0.25 + ry * 0.75, rx * 0.65, ry * 0.4, 0, 0, 7); c.fill(); c.restore(); }
  c.lineWidth = hr * 0.06; c.strokeStyle = 'rgba(235,235,235,0.95)'; c.beginPath(); c.ellipse(0, ry * 0.25, rx, ry, 0, 0, 7); c.stroke();
  c.restore();
}
function drawHair(c, L, A, back) {
  const h = L.head, r = HEAD_R;
  c.fillStyle = INK;
  if (back) {   // rounded bob behind the head
    c.beginPath(); c.ellipse(h[0] - r * 0.32, h[1] + r * 0.12, r * 1.08, r * 1.22, 0.12, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(h[0] - r * 0.55, h[1] + r * 1.05, r * 0.62, r * 0.42, 0.2, 0, Math.PI * 2); c.fill();
  } else { c.beginPath(); c.moveTo(h[0] - r * 0.6, h[1] - r * 0.85); c.quadraticCurveTo(h[0] + r * 0.4, h[1] - r * 1.3, h[0] + r * 0.95, h[1] - r * 0.45); c.quadraticCurveTo(h[0] + r * 0.55, h[1] - r * 0.75, h[0] + r * 0.2, h[1] - r * 0.6); c.closePath(); c.fill(); }
}
function drawCape(c, L, A) {
  const sh = L.sh, wv = A.wind || 0, t = A.t || 0, hip = L.hip, len = 250;
  const sway = Math.sin(t * 3.1) * 12 + wv * 70;
  c.fillStyle = '#9e1418'; c.strokeStyle = '#5e0b0e'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(sh[0] + 6, sh[1] - 4); c.lineTo(sh[0] - 14, sh[1] - 6);
  c.quadraticCurveTo(sh[0] - 50 - sway * 0.6, lerp(sh[1], hip[1], 0.6), sh[0] - 46 - sway, sh[1] + len);
  for (let i = 0; i < 4; i++) c.quadraticCurveTo(sh[0] - 36 - sway + i * 12, sh[1] + len + (i % 2 ? 10 : -6), sh[0] - 30 - sway + (i + 1) * 12, sh[1] + len - 4);
  c.quadraticCurveTo(sh[0] + 10 - sway * 0.3, lerp(sh[1], hip[1], 0.5), sh[0] + 6, sh[1] - 4); c.closePath(); c.fill(); c.stroke();
}
function drawShield(c, elbow, hand, A) {
  const p = [lerp(elbow[0], hand[0], 0.55), lerp(elbow[1], hand[1], 0.55)], r = 74;
  c.save(); c.translate(p[0] + 10, p[1]); c.scale(A.shieldTilt || 0.92, 1);
  for (const [rr, col] of [[1, '#b3161c'], [0.8, '#f0f0f0'], [0.6, '#b3161c'], [0.42, '#1f3f8f']]) { c.fillStyle = col; c.beginPath(); c.arc(0, 0, r * rr, 0, 7); c.fill(); }
  c.fillStyle = '#f0f0f0'; c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = (i % 2 ? 0.16 : 0.4) * r; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } c.closePath(); c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke();
  c.restore();
}
function drawHammer(c, elbow, hand) {
  const d = [hand[0] - elbow[0], hand[1] - elbow[1]], l = Math.hypot(d[0], d[1]) || 1, ux = d[0] / l, uy = d[1] / l;
  const end = [hand[0] + ux * 62, hand[1] + uy * 62];
  c.strokeStyle = '#5b3a22'; c.lineWidth = 9; c.beginPath(); c.moveTo(hand[0] - ux * 14, hand[1] - uy * 14); c.lineTo(end[0], end[1]); c.stroke();
  c.save(); c.translate(end[0], end[1]); c.rotate(Math.atan2(uy, ux));
  c.fillStyle = '#8d939b'; c.fillRect(-4, -34, 48, 68); c.fillStyle = '#5f656d'; c.fillRect(-4, -34, 48, 10); c.fillRect(-4, 24, 48, 10);
  c.strokeStyle = '#3f444a'; c.lineWidth = 3; c.strokeRect(-4, -34, 48, 68); c.restore();
}
function drawPistol(c, elbow, hand, cock) {
  const d = [hand[0] - elbow[0], hand[1] - elbow[1]], ang = Math.atan2(d[1], d[0]);
  c.save(); c.translate(hand[0], hand[1]); c.rotate(ang);
  c.fillStyle = '#3a3d42'; c.fillRect(-2 - cock * 6, -12, 40, 11); c.fillRect(-2, -4, 12, 22); c.restore();
}
function drawBow(c, L, A) {
  const h = L.aF[1], d = [h[0] - L.aF[0][0], h[1] - L.aF[0][1]], a = Math.atan2(d[1], d[0]) + Math.PI / 2;
  const draw = A.draw || 0, ux = Math.cos(a), uy = Math.sin(a), len = 120;
  const t0 = [h[0] + ux * len, h[1] + uy * len], t1 = [h[0] - ux * len, h[1] - uy * len];
  const back = [-Math.cos(a - Math.PI / 2), -Math.sin(a - Math.PI / 2)], pull = [h[0] + back[0] * (12 + draw * 120), h[1] + back[1] * (12 + draw * 120)];
  c.strokeStyle = '#2b2b2e'; c.lineWidth = 9; c.beginPath(); c.moveTo(t0[0], t0[1]); c.quadraticCurveTo(h[0] - back[0] * 40, h[1] - back[1] * 40, t1[0], t1[1]); c.stroke();
  c.strokeStyle = 'rgba(200,200,200,0.9)'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(t0[0], t0[1]); c.lineTo(pull[0], pull[1]); c.lineTo(t1[0], t1[1]); c.stroke();
  if (draw > 0.05) { c.strokeStyle = '#5b4a3a'; c.lineWidth = 4; c.beginPath(); c.moveTo(pull[0], pull[1]); c.lineTo(h[0] - back[0] * 60, h[1] - back[1] * 60); c.stroke(); }
}
function thruster(c, toe, ankle, k) {
  const d = [toe[0] - ankle[0], toe[1] - ankle[1]], l = Math.hypot(d[0], d[1]) || 1, ux = d[0] / l, uy = d[1] / l, len = 90 * k;
  const g = c.createLinearGradient(toe[0], toe[1], toe[0] + ux * len, toe[1] + uy * len);
  g.addColorStop(0, 'rgba(255,255,240,1)'); g.addColorStop(0.3, 'rgba(255,220,120,0.95)'); g.addColorStop(1, 'rgba(255,140,40,0)');
  c.fillStyle = g; c.beginPath(); c.moveTo(toe[0] - uy * 12, toe[1] + ux * 12); c.lineTo(toe[0] + ux * len, toe[1] + uy * len); c.lineTo(toe[0] + uy * 12, toe[1] - ux * 12); c.closePath(); c.fill();
}
function drawShirtShreds(c, L, A) {
  const rr = mulberry32(5), k = A.shirt;
  c.fillStyle = 'rgba(120,135,160,0.9)';
  for (let i = 0; i < 14; i++) { const x = lerp(L.hip[0], L.neck[0], rr()) + (rr() - 0.5) * 80 + (rr() - 0.5) * 260 * k, y = lerp(L.hip[1], L.neck[1], rr()) - 200 * k * rr() + 120 * k * k; c.save(); c.translate(x, y); c.rotate(rr() * 6 + k * 8); c.fillRect(-10, -6, 20 + rr() * 16, 12); c.restore(); }
}

// ---------------------------------------------------------------- frame assembly
let SHOTS = [];
function shotAt(t) { for (const s of SHOTS) if (t >= s.t0 && t < s.t1) return s; return SHOTS[SHOTS.length - 1]; }
function shake(t, list) { let a = 0; for (const [t0, amp, dec] of list) { const u = t - t0; if (u >= 0 && u < 1.5) a += amp * Math.exp(-u / (dec || 0.15)) * (1 - Math.exp(-u / 0.01)); } return a; }
function drawScene(c, t, shot) {
  const u = t - shot.t0, cs = shot.cam(t, u);
  let pos = cs.pos, tgt = cs.target;
  const a = shake(t, shot.shakes || []);
  if (a > 0) { pos = vadd(pos, [a * Math.sin(t * 71), a * Math.sin(t * 59 + 1), a * Math.sin(t * 83 + 2) * 0.5]); tgt = vadd(tgt, [a * Math.sin(t * 67 + 3), a * Math.sin(t * 79 + 4), 0]); }
  CAM = makeCam(pos, tgt, cs.fov || 45, cs.roll || 0);
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1;
  drawSky(c);
  if (!shot.noCity) { drawGround(c); drawHorizonHaze(c); drawCity(c); }
  shot.draw(t, u);
  flush(c);
  if (shot.post) shot.post(c, t, u);
  c.setTransform(1, 0, 0, 1, 0, 0);
  const vg = c.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 1.05);
  vg.addColorStop(0, 'rgba(40,30,20,0)'); vg.addColorStop(1, 'rgba(40,30,20,0.32)');
  c.fillStyle = vg; c.fillRect(0, 0, W, H);
}
window.renderFrame = function (f) {
  const t = f / FPS, shot = shotAt(t);
  if (NSUB <= 1) drawScene(ctx, t, shot);
  else for (let k = 0; k < NSUB; k++) {
    const tk = Math.min(shot.t1 - 1e-4, Math.max(shot.t0, t + ((k + 0.5) / NSUB - 0.5) * SHUTTER / FPS));   // never blur across a cut
    drawScene(tctx, tk, shot);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1 / (k + 1); ctx.drawImage(tmp, 0, 0);
  }
  ctx.globalAlpha = 1;
  return true;
};
