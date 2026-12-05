'use strict';
// ---------------------------------------------------------------- 3D props: boxes, the TV with the gameplay on it, the chair, the controller,
// red cups, the lighter, the gas can, the speaker, the plug, the knife

const LIGHT = v3.norm([-0.35, 0.85, -0.4]);
// a box: center, axes [ax, ay, az] (unit vectors), half sizes [hx, hy, hz]; base color [r,g,b], optional edge color
function boxItem(C, ctr, axes, hs, col, edge, extra) {
  const P = (sx, sy, sz) => v3.add(ctr, v3.add(v3.mul(axes[0], sx * hs[0]), v3.add(v3.mul(axes[1], sy * hs[1]), v3.mul(axes[2], sz * hs[2]))));
  const faces = [];
  for (let a = 0; a < 3; a++) for (const sg of [-1, 1]) {
    const n = v3.mul(axes[a], sg), b = (a + 1) % 3, d = (a + 2) % 3;
    const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => { const s = [0, 0, 0]; s[a] = sg; s[b] = u; s[d] = v; return P(s[0], s[1], s[2]); });
    const fc = v3.add(ctr, v3.mul(n, hs[a]));
    faces.push({ n, q, fc, a, sg });
  }
  return {
    z: depth(C, ctr),
    draw: c => {
      for (const f of faces) {
        if (v3.dot(f.n, v3.sub(C.pos, f.fc)) <= 0) continue;
        const pts = f.q.map(p => proj(C, p)); if (pts.some(p => p[2] < C.near)) continue;
        const k = 0.72 + 0.28 * Math.max(0, v3.dot(f.n, LIGHT));
        c.fillStyle = rgb(col.map(v => v * k + (1 - k) * 0));
        c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill();
        if (edge) { c.strokeStyle = rgb(edge); c.lineWidth = Math.max(0.6, 900 / pts[0][2]); c.lineJoin = 'round'; c.stroke(); }
        if (extra) extra(c, f, pts);
      }
    },
  };
}
const AX = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const rotY = a => [[Math.cos(a), 0, -Math.sin(a)], [0, 1, 0], [Math.sin(a), 0, Math.cos(a)]];
function quad(c, C, pts3, fill, stroke, lw = 1) {
  const pts = pts3.map(p => proj(C, p)); if (pts.some(p => p[2] < C.near)) return null;
  c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
  return pts;
}
// polyline / cable in 3D
function line3(c, C, pts3, w, col) {
  const pts = pts3.map(p => proj(C, p)).filter(p => p[2] > C.near); if (pts.length < 2) return;
  c.strokeStyle = col; c.lineCap = 'round'; c.lineJoin = 'round';
  for (let i = 0; i < pts.length - 1; i++) { c.lineWidth = C.f * w / ((pts[i][2] + pts[i + 1][2]) / 2); c.beginPath(); c.moveTo(pts[i][0], pts[i][1]); c.lineTo(pts[i + 1][0], pts[i + 1][1]); c.stroke(); }
}

// ---------------------------------------------------------------- a picture mapped onto a 3D quad (grid of affine triangles)
function texTri(c, img, iw, ih, s, u) {   // s: 3 screen points, u: 3 texture points
  const [x0, y0] = s[0], [x1, y1] = s[1], [x2, y2] = s[2], [u0, v0] = u[0], [u1, v1] = u[1], [u2, v2] = u[2];
  const d = u0 * (v1 - v2) + u1 * (v2 - v0) + u2 * (v0 - v1); if (Math.abs(d) < 1e-9) return;
  const a = (x0 * (v1 - v2) + x1 * (v2 - v0) + x2 * (v0 - v1)) / d, b = (x0 * (u2 - u1) + x1 * (u0 - u2) + x2 * (u1 - u0)) / d;
  const e = (x0 * (u1 * v2 - u2 * v1) + x1 * (u2 * v0 - u0 * v2) + x2 * (u0 * v1 - u1 * v0)) / d;
  const cc = (y0 * (v1 - v2) + y1 * (v2 - v0) + y2 * (v0 - v1)) / d, dd = (y0 * (u2 - u1) + y1 * (u0 - u2) + y2 * (u1 - u0)) / d;
  const f = (y0 * (u1 * v2 - u2 * v1) + y1 * (u2 * v0 - u0 * v2) + y2 * (u0 * v1 - u1 * v0)) / d;
  const mx = (x0 + x1 + x2) / 3, my = (y0 + y1 + y2) / 3, g = k => [s[k][0] + (s[k][0] - mx) * 0.02 + Math.sign(s[k][0] - mx) * 0.4, s[k][1] + (s[k][1] - my) * 0.02 + Math.sign(s[k][1] - my) * 0.4];
  c.save(); c.beginPath(); const p0 = g(0), p1 = g(1), p2 = g(2); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.lineTo(p2[0], p2[1]); c.closePath(); c.clip();
  c.transform(a, cc, b, dd, e, f); c.drawImage(img, 0, 0, iw, ih); c.restore();
}
function imageQuad(c, C, img, p00, p10, p01, p11, n = 5) {   // p00 = top-left ... p11 = bottom-right
  const iw = img.width, ih = img.height, P = (u, v) => v3.lerp(v3.lerp(p00, p10, u), v3.lerp(p01, p11, u), v);
  const S = []; for (let j = 0; j <= n; j++) { S.push([]); for (let i = 0; i <= n; i++) S[j].push(proj(C, P(i / n, j / n))); }
  if (S.flat().some(p => p[2] < C.near)) return;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = S[j][i], b = S[j][i + 1], d = S[j + 1][i], e = S[j + 1][i + 1];
    const ua = [iw * i / n, ih * j / n], ub = [iw * (i + 1) / n, ih * j / n], ud = [iw * i / n, ih * (j + 1) / n], ue = [iw * (i + 1) / n, ih * (j + 1) / n];
    texTri(c, img, iw, ih, [a, b, e], [ua, ub, ue]); texTri(c, img, iw, ih, [a, e, d], [ua, ue, ud]);
  }
}

// ---------------------------------------------------------------- the TV corner
const TV = { cx: 0, cy: 185, z: 778, hw: 155, hh: 89, sw: 148, sh: 83.25 };   // body half sizes / screen half sizes (16:9)
const TV_SCREEN = [[-TV.sw, TV.cy + TV.sh, TV.z - 6.6], [TV.sw, TV.cy + TV.sh, TV.z - 6.6], [-TV.sw, TV.cy - TV.sh, TV.z - 6.6], [TV.sw, TV.cy - TV.sh, TV.z - 6.6]];
// screen corners top-left, top-right, bottom-left, bottom-right as seen from the couch side (looking +z, +x is to the right)
const TV_QUAD = TV_SCREEN;
function tvItems(C, screen) {   // screen: {img} (a canvas with the picture), or null when it is off
  const out = [];
  out.push(boxItem(C, [0, 35, 742], AX, [178, 35, 46], [24, 24, 24], [70, 70, 70]));                       // TV stand
  out.push(boxItem(C, [0, 72.5, 772], AX, [62, 2.5, 18], [20, 20, 20], [70, 70, 70]));                     // TV foot
  out.push(boxItem(C, [0, 86, 782], AX, [9, 14, 4], [20, 20, 20]));                                        // neck
  const body = boxItem(C, [TV.cx, TV.cy, TV.z], AX, [TV.hw, TV.hh, 6], [14, 14, 14], [60, 60, 60]);
  out.push({ z: body.z - 2, draw: c => {
    body.draw(c);
    if (v3.dot([0, 0, -1], v3.sub(C.pos, [0, TV.cy, TV.z - 7])) <= 0) return;   // seen from behind: no screen
    if (screen && screen.img) imageQuad(c, C, screen.img, ...TV_QUAD, 6);
    else {   // off: black glass with a faint reflection
      const pts = quad(c, C, TV_QUAD.slice(0, 2).concat([TV_QUAD[3], TV_QUAD[2]]), '#0b0c0e'); if (!pts) return;
      const g = c.createLinearGradient(pts[0][0], pts[0][1], pts[2][0], pts[2][1]);
      g.addColorStop(0.2, 'rgba(255,255,255,0)'); g.addColorStop(0.42, 'rgba(255,255,255,0.07)'); g.addColorStop(0.5, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fill();
    }
    if (screen && screen.flash) quad(c, C, TV_QUAD.slice(0, 2).concat([TV_QUAD[3], TV_QUAD[2]]), `rgba(255,255,255,${screen.flash})`);
  } });
  // the console on the floor beside the stand, its little white light on
  out.push(boxItem(C, [222, 40, 752], AX, [15, 40, 31], [16, 16, 16], [75, 75, 75], (c, f, pts) => {
    if (f.a === 2 && f.sg === -1) { const p = proj(C, [222, 70, 720.8]); c.fillStyle = '#f4f4f4'; circ(c, p[0], p[1], C.f * 2.2 / p[2]); c.fill(); }
  }));
  return out;
}

// ---------------------------------------------------------------- the black gaming chair
const CHAIR = { x: 0, z: 300 };
function chairItems(C) {
  const x = CHAIR.x, z = CHAIR.z, col = [30, 30, 30], edge = [92, 92, 92], under = [];
  under.push({ draw: c => {
    c.fillStyle = rgb([24, 24, 24]);
    for (let i = 0; i < 5; i++) {
      const a = i * 2 * Math.PI / 5 + 0.3, e = [x + 40 * Math.cos(a), 9, z + 40 * Math.sin(a)];
      bone(c, C, [x, 20, z], e, 3.6); ball(c, C, [e[0], 6, e[2]], 5.5);
    }
    bone(c, C, [x, 22, z], [x, 76, z], 4.2, 3.6);
  } });
  const seat = boxItem(C, [x, 83, z + 2], AX, [33, 7, 30], col, edge);
  const tilt = 0.16, ay = v3.norm([0, Math.cos(tilt), -Math.sin(tilt)]), az = v3.norm(v3.cross([1, 0, 0], ay));
  const back = boxItem(C, [x, 163, z - 33], [[1, 0, 0], ay, az], [30, 74, 6.5], col, edge);
  return { under: [...under, seat], back };
}

// ---------------------------------------------------------------- hand props (attach to a hand: {side, depth, draw})
// controller held in both hands: drawn as a flat gamepad between the hands, facing up toward his face
function controllerProp(J, glow = 1) {
  const F = J.F.ch, ax = v3.norm(v3.sub(J.handR, J.handL));
  let n = v3.norm(v3.add(F.u, v3.mul(F.f, -0.55))); n = v3.norm(v3.sub(n, v3.mul(ax, v3.dot(n, ax))));
  const ay = v3.cross(n, ax), ctr = v3.madd(v3.lerp(J.handR, J.handL, 0.5), ay, -2);
  return { side: 'R', depth: C => depth(C, ctr) - 3, draw: (c, C) => {
    const o = proj(C, ctr), px = proj(C, v3.add(ctr, ax)), py = proj(C, v3.add(ctr, ay)); if (o[2] < 45 || o[0] < -300 || o[0] > DW + 300 || o[1] < -300 || o[1] > DH + 300) return;
    c.save(); c.transform(px[0] - o[0], px[1] - o[1], py[0] - o[0], py[1] - o[1], o[0], o[1]);
    c.beginPath();   // gamepad silhouette, 64 x 40 units
    c.moveTo(-18, -12); c.bezierCurveTo(-8, -15, 8, -15, 18, -12); c.bezierCurveTo(28, -11, 33, 0, 35, 12);
    c.bezierCurveTo(37, 22, 30, 27, 24, 21); c.bezierCurveTo(19, 15, 14, 10, 0, 10); c.bezierCurveTo(-14, 10, -19, 15, -24, 21);
    c.bezierCurveTo(-30, 27, -37, 22, -35, 12); c.bezierCurveTo(-33, 0, -28, -11, -18, -12); c.closePath();
    c.fillStyle = '#232323'; c.fill(); c.strokeStyle = '#8c8c8c'; c.lineWidth = 1.1; c.stroke();
    c.fillStyle = '#3a3a3a'; for (const [bx, by] of [[-17, -3], [8, 5]]) { circ(c, bx, by, 4.2); c.fill(); }
    const btn = [['#3fae49', 17, 1.5], ['#d23b2f', 21, -2.5], ['#2f6fd2', 13, -2.5], ['#e2c21c', 17, -6.5]];
    for (const [col, bx, by] of btn) { c.fillStyle = col; circ(c, bx, by, 1.9); c.fill(); }
    c.fillStyle = `rgba(245,245,245,${0.55 + 0.45 * glow})`; circ(c, 0, -7, 2.4); c.fill();
    c.restore();
  } };
}
// red party cup in a hand (axis tilts toward the mouth when sipping)
function cupDraw(c, C, base, axis, full = true) {
  const top = v3.madd(base, axis, 17), b = proj(C, base), t = proj(C, top); if (b[2] < C.near || t[2] < C.near) return;
  const rb = C.f * 6.5 / b[2], rt = C.f * 9 / t[2], dx = t[0] - b[0], dy = t[1] - b[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
  c.fillStyle = '#c8202a';
  c.beginPath(); c.moveTo(b[0] + nx * rb, b[1] + ny * rb); c.lineTo(t[0] + nx * rt, t[1] + ny * rt); c.lineTo(t[0] - nx * rt, t[1] - ny * rt); c.lineTo(b[0] - nx * rb, b[1] - ny * rb); c.closePath(); c.fill();
  c.strokeStyle = '#f2f2f2'; c.lineWidth = Math.max(0.8, rt * 0.22); c.beginPath(); c.moveTo(t[0] + nx * rt, t[1] + ny * rt); c.lineTo(t[0] - nx * rt, t[1] - ny * rt); c.stroke();
}
function cupProp(J, side, sip = 0) {
  const hand = J['hand' + side], F = J.F.ch, axis = v3.norm(v3.lerp([0, 1, 0], v3.add(v3.mul(F.f, -1), [0, 0.4, 0]), sip * 0.8));
  const base = v3.madd(v3.madd(hand, axis, -6), F.f, 3);
  return { side, depth: C => depth(C, v3.madd(base, axis, 8)), draw: (c, C) => cupDraw(c, C, base, axis) };
}
// the lighter: a little plastic body with a metal top; flame 0..1
function lighterDraw(c, C, base, up, side, flame, t) {
  const top = v3.madd(base, up, 15), b = proj(C, base), q = proj(C, top); if (b[2] < C.near) return;
  const w = C.f * 3.6 / b[2], dx = q[0] - b[0], dy = q[1] - b[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
  c.fillStyle = '#d9b21a';
  c.beginPath(); c.moveTo(b[0] + nx * w, b[1] + ny * w); c.lineTo(q[0] + nx * w, q[1] + ny * w); c.lineTo(q[0] - nx * w, q[1] - ny * w); c.lineTo(b[0] - nx * w, b[1] - ny * w); c.closePath(); c.fill();
  const m = proj(C, v3.madd(top, up, 3)); c.strokeStyle = '#9a9a9a'; c.lineWidth = w * 1.6; c.lineCap = 'butt'; c.beginPath(); c.moveTo(q[0], q[1]); c.lineTo(m[0], m[1]); c.stroke();
  if (flame > 0.01) {
    const fl = flame * (1 + 0.12 * Math.sin(t * 47) + 0.08 * Math.sin(t * 83)), f0 = proj(C, v3.madd(top, [0, 1, 0], 4)), f1 = proj(C, v3.madd(top, [0, 1, 0], 4 + 15 * fl));
    const r = C.f * 4.2 * fl / f0[2];
    const g = c.createRadialGradient(f0[0], f0[1], 0, f0[0], f0[1], r * 9);
    g.addColorStop(0, `rgba(255,190,80,${0.22 * flame})`); g.addColorStop(1, 'rgba(255,190,80,0)');
    c.fillStyle = g; circ(c, f0[0], f0[1], r * 9); c.fill();
    const fx = f1[0] + 1.2 * Math.sin(t * 31) * r * 0.3;
    c.beginPath(); c.moveTo(f0[0] - r, f0[1]); c.quadraticCurveTo(f0[0] - r, f1[1] + (f0[1] - f1[1]) * 0.4, fx, f1[1]);
    c.quadraticCurveTo(f0[0] + r, f1[1] + (f0[1] - f1[1]) * 0.4, f0[0] + r, f0[1]); c.arc(f0[0], f0[1], r, 0, Math.PI); c.closePath();
    const g2 = c.createLinearGradient(0, f0[1] + r, 0, f1[1]); g2.addColorStop(0, '#5aa0ff'); g2.addColorStop(0.25, '#ffd24a'); g2.addColorStop(1, '#ff8a1e');
    c.fillStyle = g2; c.fill();
  }
}
// a red jerry can: frame axes (ax across, ay up, az through), position = middle of the handle on top
function canItems(C, handle, axes) {
  const [ax, ay, az] = axes, ctr = v3.madd(handle, ay, -24);
  const body = boxItem(C, ctr, axes, [16, 19, 7.5], [178, 34, 28], [110, 18, 14]);
  return { z: body.z, draw: c => {
    body.draw(c);
    c.fillStyle = '#1c1c1c'; bone(c, C, v3.madd(handle, ax, -9), v3.madd(handle, ax, 9), 2.6);
    bone(c, C, v3.madd(v3.madd(handle, ax, -9), ay, -4), v3.madd(handle, ax, -9), 2.2); bone(c, C, v3.madd(v3.madd(handle, ax, 9), ay, -4), v3.madd(handle, ax, 9), 2.2);
    const sp = v3.madd(v3.madd(ctr, ay, 19), ax, 12); c.fillStyle = '#262626'; bone(c, C, sp, v3.madd(sp, v3.norm(v3.add(ay, ax)), 6), 3);
  } };
}

// ---------------------------------------------------------------- the rest of the room
const SPEAKER = { x: -790, z: -990 };
function speakerItems(C, t, beat) {
  const x = SPEAKER.x, z = SPEAKER.z, items = [];
  items.push(boxItem(C, [x, 85, z], rotY(0.5), [36, 85, 30], [20, 20, 20], [80, 80, 80], (c, f, pts) => {
    if (!(f.a === 2 && f.sg === 1)) return;
    const R = rotY(0.5), front = (u, v) => v3.add([x, 85, z], v3.add(v3.mul(R[0], u), v3.add(v3.mul(R[1], v), v3.mul(R[2], 30.5))));
    for (const [v, r] of [[40, 15], [-25, 25 * (1 + 0.04 * beat)]]) {
      const p = proj(C, front(0, v)); if (p[2] < C.near) continue;
      c.fillStyle = '#3c3c3c'; circ(c, p[0], p[1], C.f * r / p[2]); c.fill(); c.fillStyle = '#151515'; circ(c, p[0], p[1], C.f * r * 0.45 / p[2]); c.fill();
    }
  }));
  return items;
}
const TABLE = { x: -300, z: -640 };
function tableItems(C) {
  const { x, z } = TABLE, out = [boxItem(C, [x, 44, z], AX, [75, 3.5, 40], [22, 22, 22], [85, 85, 85])];
  out.push({ z: depth(C, [x, 20, z]) + 5, draw: c => { c.fillStyle = rgb([22, 22, 22]); for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) bone(c, C, [x + 68 * i, 40, z + 34 * j], [x + 68 * i, 0, z + 34 * j], 3); } });
  for (const [dx, dz] of [[-40, -10], [-20, 15], [30, -12], [48, 12]]) out.push({ z: depth(C, [x + dx, 56, z + dz]), draw: c => cupDraw(c, C, [x + dx, 47.5, z + dz], [0, 1, 0]) });
  out.push({ z: depth(C, [x + 5, 55, z]), draw: c => {   // a bowl of chips
    const p = proj(C, [x + 5, 52, z]), q = proj(C, [x + 25, 52, z]); if (p[2] < C.near) return;
    const r = Math.hypot(q[0] - p[0], q[1] - p[1]);
    c.fillStyle = '#e0c25a'; c.beginPath(); c.ellipse(p[0], p[1] - r * 0.12, r * 0.95, r * 0.42, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#efefef'; c.beginPath(); c.ellipse(p[0], p[1], r, r * 0.35, 0, 0, Math.PI); c.lineTo(p[0] - r, p[1]); c.fill();
    c.strokeStyle = '#bdbdbd'; c.lineWidth = 1; c.stroke();
  } });
  return out;
}
// wall outlet with the TV's plug in it (or out, in the drunk guy's hand / on the floor)
const OUTLET = [-238, 40, 799.4];
function outletItems(C, plug) {   // plug: world position of the plug body, plugged (bool)
  const out = [];
  out.push({ z: depth(C, OUTLET) + 2, draw: c => {
    const [x, y, z] = OUTLET;
    quad(c, C, [[x - 9, y + 14, z], [x + 9, y + 14, z], [x + 9, y - 14, z], [x - 9, y - 14, z]], '#f6f6f6', '#9a9a9a', Math.max(0.6, 700 / depth(C, OUTLET)));
    for (const dy of [6, -6]) for (const dx of [-3, 3]) quad(c, C, [[x + dx - 0.7, y + dy + 2, z - 0.2], [x + dx + 0.7, y + dy + 2, z - 0.2], [x + dx + 0.7, y + dy - 2, z - 0.2], [x + dx - 0.7, y + dy - 2, z - 0.2]], '#444');
  } });
  const tvEnd = [-112, 140, 784], mid = plug.plugged ? [-175, 46, 797] : v3.lerp(tvEnd, plug.p, 0.55).map((v, i) => i === 1 ? Math.min(v, Math.min(tvEnd[1], plug.p[1]) - 35) : v);
  const cable = []; for (let i = 0; i <= 12; i++) { const u = i / 12; cable.push(v3.lerp(v3.lerp(tvEnd, mid, u), v3.lerp(mid, plug.p, u), u)); }
  out.push({ z: depth(C, mid) + 1, draw: c => { line3(c, C, cable, 1.6, '#151515'); } });
  out.push({ z: depth(C, plug.p) - 1, draw: c => { const b = boxItem(C, plug.p, plug.axes || AX, [5, 6.5, 4], [235, 235, 235], [150, 150, 150]); b.draw(c); } });
  return out;
}
// wall baselines and corners: just enough to read as a room on the plain white
function roomLines(c, C) {
  const segs = [[[-900, 0, 800], [900, 0, 800]], [[-900, 0, -1150], [900, 0, -1150]], [[-900, 0, -1150], [-900, 0, 800]], [[900, 0, -1150], [900, 0, 800]],
    [[-900, 0, 800], [-900, 700, 800]], [[900, 0, 800], [900, 700, 800]], [[-900, 0, -1150], [-900, 700, -1150]], [[900, 0, -1150], [900, 700, -1150]]];
  c.strokeStyle = 'rgba(0,0,0,0.13)';
  for (const [a, b] of segs) {
    let pa = proj(C, a), pb = proj(C, b);
    if (pa[2] < C.near && pb[2] < C.near) continue;
    if (pa[2] < C.near || pb[2] < C.near) { const k = (C.near - pa[2]) / (pb[2] - pa[2]), m = v3.lerp(a, b, k); if (pa[2] < C.near) pa = proj(C, m); else pb = proj(C, m); }
    c.lineWidth = 1.6; c.beginPath(); c.moveTo(pa[0], pa[1]); c.lineTo(pb[0], pb[1]); c.stroke();
  }
}
// the knife and the honing steel (black void shot)
function knifeDraw(c, C, hilt, dir, flat, glint) {   // hilt: where the blade starts, dir: along the blade, flat: blade face normal
  const up = v3.norm(v3.cross(flat, dir));
  const P = (a, b) => proj(C, v3.add(hilt, v3.add(v3.mul(dir, a), v3.mul(up, b))));
  const pts = [P(0, 5.5), P(38, 5), P(56, 2.2), P(68, -1.2), P(52, -4), P(0, -4)]; if (pts.some(p => p[2] < C.near)) return;
  const g = c.createLinearGradient(pts[0][0], pts[0][1], pts[5][0], pts[5][1]);
  g.addColorStop(0, '#f1f3f6'); g.addColorStop(0.55, '#a9afb8'); g.addColorStop(1, '#5d636c');
  c.fillStyle = g; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill();
  if (glint > 0) {
    const gx = lerp(4, 62, glint), a = P(gx - 8, -3.4), b = P(gx + 8, -2.2);
    const gg = c.createLinearGradient(a[0], a[1], b[0], b[1]); gg.addColorStop(0, 'rgba(255,255,255,0)'); gg.addColorStop(0.5, 'rgba(255,255,255,0.95)'); gg.addColorStop(1, 'rgba(255,255,255,0)');
    c.strokeStyle = gg; c.lineWidth = C.f * 2.4 / pts[0][2]; c.lineCap = 'round'; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
  }
  const h0 = P(0, 0), h1 = P(-26, 0); c.strokeStyle = '#0c0c0c'; c.lineWidth = C.f * 7.5 / h0[2]; c.lineCap = 'round'; c.beginPath(); c.moveTo(h0[0], h0[1]); c.lineTo(h1[0], h1[1]); c.stroke();
  c.strokeStyle = '#6a6a6a'; c.lineWidth = C.f * 1.2 / h0[2]; c.beginPath(); c.moveTo(P(0, 5)[0], P(0, 5)[1]); c.lineTo(P(0, -5)[0], P(0, -5)[1]); c.stroke();
}
function steelDraw(c, C, grip, dir) {
  const a = proj(C, grip), b = proj(C, v3.madd(grip, dir, 105)), h = proj(C, v3.madd(grip, dir, -30)); if (a[2] < C.near) return;
  const g = c.createLinearGradient(a[0], a[1], b[0], b[1]); g.addColorStop(0, '#8d939b'); g.addColorStop(0.5, '#d7dbe0'); g.addColorStop(1, '#7c828a');
  c.strokeStyle = g; c.lineCap = 'round'; c.lineWidth = C.f * 3.4 / a[2]; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
  c.strokeStyle = '#0d0d0d'; c.lineWidth = C.f * 8.5 / a[2]; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(h[0], h[1]); c.stroke();
}
