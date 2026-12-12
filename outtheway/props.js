'use strict';
/* ---------------------------------------------------------------- props: cars (a cartoon sedan in profile, standing on
   its near side in the 3D scene: seen side-on down a long lens it plays as a flat 2D drawing), A's phone, B's bag of
   gummy bears and the bears themselves. */
const PI = Math.PI, TAU = 2 * PI, DEG = PI / 180;
const scaleCol = (c, k) => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)];
const pxAt = (C, p) => C.f / Math.max(20, depth(C, p));     // design px per world unit at p
function polyPath(c, C, pts) { const q = pts.map(p => proj(C, p)); if (q.some(p => p[2] < C.near)) return false; c.beginPath(); q.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); return true; }
function addPoly(c, q) { q.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); }

// ---------------------------------------------------------------- the car, in profile units (s back from the front bumper, y up)
const K_CAR = 1.1, CAR_LEN = 1000 * K_CAR, CAR_HW = 205, WHEEL_R = 68 * K_CAR, WHEEL_S = [180, 820];
function archPts(cs, r, cy, y0, n = 12) {   // a wheel arch, from its rear foot over the top to its front foot
  const dx = Math.sqrt(r * r - (cy - y0) ** 2), a0 = Math.atan2(y0 - cy, dx), out = [];
  for (let i = 0; i <= n; i++) { const a = a0 + (PI - 2 * a0) * i / n; out.push([cs + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return out;
}
const CAR = {
  body: [[14, 42], [3, 60], [0, 92], [5, 116], [22, 131], [160, 143], [300, 158], [312, 166], [446, 318], [478, 330], [690, 330], [724, 318],
         [842, 196], [930, 188], [978, 180], [996, 154], [1000, 106], [994, 66], [984, 42], ...archPts(820, 84, 70, 42), ...archPts(180, 84, 70, 42)],
  wind: [[320, 175], [440, 310], [440, 193]],                                   // the windshield (a 3/4 cheat, like a cartoon)
  front: [[462, 193], [462, 314], [586, 314], [586, 193]],                      // driver's window
  rear: [[606, 193], [606, 314], [686, 314], [712, 308], [796, 201], [796, 193]],
  door: [[358, 46], [596, 46], [596, 322], [452, 322], [452, 186], [358, 177]], // hinged at s = 358
  rearSeam: [[602, 46], [602, 322]], rearEdge: [[806, 198], [806, 100], [790, 46]],
  handleF: [[550, 166], [580, 166], [580, 173], [550, 173]], handleR: [[764, 166], [792, 166], [792, 173], [764, 173]],
  mirror: [[454, 208], [426, 214], [420, 238], [452, 236]],
  head: [[3, 98], [30, 108], [36, 124], [9, 121]], tail: [[982, 152], [998, 150], [1000, 112], [984, 116]],
  seat: [[548, 112], [598, 108], [618, 288], [590, 296]], rest: [[586, 296], [616, 292], [622, 334], [594, 338]],
  wheelRim: [[456, 214], [490, 266]],
  crackAt: [400, 228],
};
const HINGE_S = 358;
/* a car's state: {xF: front bumper x, dir: -1 heading left / +1 heading right, z: lane centre, col, pitch (nose down +),
   lift, door (rad, opens toward the camera), crack: seconds since the hit (or -1), driver: draw a silhouette at the wheel,
   inside(c): draws whoever is inside (between the interior and the body)} */
function carWorld(car, s, y, onDoor = false) {
  let u = K_CAR * s, yy = K_CAR * y, zo = 0;
  if (onDoor && car.door) { const uh = K_CAR * HINGE_S, d = u - uh; u = uh + d * Math.cos(car.door); zo = -d * Math.sin(car.door); }
  const uc = CAR_LEN / 2, ph = car.pitch || 0, du = u - uc;
  const u2 = uc + du * Math.cos(ph) - yy * Math.sin(ph), y2 = du * Math.sin(ph) + yy * Math.cos(ph);
  const sg = car.dir < 0 ? 1 : -1;
  return [car.xF + sg * u2, y2 + (car.lift || 0), car.z - CAR_HW + zo];
}
const carQ = (C, car, pts, door) => pts.map(p => proj(C, carWorld(car, p[0], p[1], door)));
function carPath(c, C, car, pts, door) { const q = carQ(C, car, pts, door); if (q.some(p => p[2] < C.near)) return false; c.beginPath(); addPoly(c, q); return true; }
// world point on the windshield (profile coords), and on the rest of the car
const carAt = (car, s, y) => carWorld(car, s, y);

function bodyGrad(c, C, car) {
  const top = proj(C, carWorld(car, 500, 330)), bot = proj(C, carWorld(car, 500, 42)), col = car.col;
  const g = c.createLinearGradient(top[0], top[1], bot[0], bot[1]);
  g.addColorStop(0, rgb(scaleCol(col, 1.18))); g.addColorStop(0.38, rgb(scaleCol(col, 1.06))); g.addColorStop(0.47, rgb(scaleCol(col, 1.18)));
  g.addColorStop(0.5, rgb(scaleCol(col, 0.96))); g.addColorStop(0.86, rgb(scaleCol(col, 0.8))); g.addColorStop(1, rgb(scaleCol(col, 0.55)));
  return g;
}
const GLASS_BACK = '#d9e3ea', INTERIOR = '#8d939a', TRIM = '#26292d', LINE = [24, 26, 30];
function drawCar(c, C, car, inside) {
  const lw = 1.1 * pxAt(C, carWorld(car, 500, 150)), open = (car.door || 0) > 0.005;
  c.lineJoin = 'round'; c.lineCap = 'round';
  // wheel wells, dark behind the arches
  for (const ws of WHEEL_S) { const w = proj(C, carWorld(car, ws, 70)); c.fillStyle = '#2a2c30'; circ(c, w[0], w[1], 80 * K_CAR * pxAt(C, carWorld(car, ws, 70))); c.fill(); }
  // what you see through the glass: the far side, the seat, the wheel... and whoever is in there
  c.fillStyle = INTERIOR; if (open && carPath(c, C, car, CAR.door)) c.fill();
  c.fillStyle = GLASS_BACK;
  for (const w of [CAR.wind, CAR.front, CAR.rear]) if (carPath(c, C, car, w)) c.fill();
  if (open && carPath(c, C, car, [[452, 193], [452, 322], [596, 322], [596, 193]])) c.fill();
  c.fillStyle = '#4a4e55'; for (const p of [CAR.seat, CAR.rest]) if (carPath(c, C, car, p)) c.fill();
  const sw = carQ(C, car, CAR.wheelRim); c.strokeStyle = TRIM; c.lineWidth = 7 * pxAt(C, carWorld(car, 470, 240));
  c.beginPath(); c.moveTo(sw[0][0], sw[0][1]); c.lineTo(sw[1][0], sw[1][1]); c.stroke();
  if (car.driver) {   // a silhouette at the wheel (the traffic)
    const off = car.dir < 0 ? 0 : 0, hd = carWorld(car, 560, 285), sh = carWorld(car, 566, 250), hp = carWorld(car, 576, 130), hn = carWorld(car, 478, 238);
    c.fillStyle = rgb(INK); bone(c, C, hp, sh, RIG.RT); bone(c, C, sh, hd, RIG.R); ball(c, C, hd, RIG.HR); bone(c, C, sh, hn, RIG.R); ball(c, C, hn, RIG.HAND);
  }
  if (inside) inside(c);
  // the body, with the glass (and the doorway, if it's open) cut out of it
  const holes = [CAR.wind, CAR.rear, open ? CAR.door : CAR.front];
  c.beginPath(); addPoly(c, carQ(C, car, CAR.body)); for (const h of holes) addPoly(c, carQ(C, car, h));
  c.fillStyle = bodyGrad(c, C, car); c.fill('evenodd'); c.strokeStyle = rgb(LINE); c.lineWidth = lw; c.stroke();
  // trim: seams, handles, lights, mirror
  const seg = (pts, w, col) => { const q = carQ(C, car, pts); c.beginPath(); q.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.strokeStyle = col; c.lineWidth = w; c.stroke(); };
  if (!open) { carPath(c, C, car, CAR.door); c.strokeStyle = rgb(LINE, 0.75); c.lineWidth = lw * 0.8; c.stroke(); }
  seg(CAR.rearSeam, lw * 0.8, rgb(LINE, 0.75)); seg(CAR.rearEdge, lw * 0.8, rgb(LINE, 0.75));
  seg([[24, 137], [300, 162]], lw * 0.9, 'rgba(255,255,255,0.45)');                    // hood shine
  seg([[330, 188], [842, 194]], lw * 1.2, 'rgba(255,255,255,0.4)');                    // shoulder crease
  seg([[30, 62], [986, 62]], lw * 1.4, 'rgba(0,0,0,0.25)');                            // rocker
  c.fillStyle = TRIM; if (!open && carPath(c, C, car, CAR.handleF)) c.fill(); if (carPath(c, C, car, CAR.handleR)) c.fill();
  c.fillStyle = '#fbf4cf'; if (carPath(c, C, car, car.dir < 0 ? CAR.head : CAR.head)) { c.fill(); c.strokeStyle = rgb(LINE); c.lineWidth = lw * 0.7; c.stroke(); }
  c.fillStyle = '#d23a32'; if (carPath(c, C, car, CAR.tail)) { c.fill(); c.strokeStyle = rgb(LINE); c.lineWidth = lw * 0.7; c.stroke(); }
  // the glass itself: a pale tint and a highlight
  const glass = (pts, door) => {
    if (!carPath(c, C, car, pts, door)) return;
    c.fillStyle = 'rgba(190,214,232,0.34)'; c.fill(); c.strokeStyle = rgb(LINE); c.lineWidth = lw * 0.8; c.stroke();
    c.save(); c.clip(); const q = carQ(C, car, pts, door), x0 = Math.min(...q.map(p => p[0])), x1 = Math.max(...q.map(p => p[0])), y0 = Math.min(...q.map(p => p[1])), y1 = Math.max(...q.map(p => p[1]));
    c.fillStyle = 'rgba(255,255,255,0.45)'; const w = x1 - x0, h = y1 - y0;
    c.beginPath(); c.moveTo(x0 + 0.25 * w, y0); c.lineTo(x0 + 0.42 * w, y0); c.lineTo(x0 + 0.17 * w, y1); c.lineTo(x0, y1); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(x0 + 0.5 * w, y0); c.lineTo(x0 + 0.56 * w, y0); c.lineTo(x0 + 0.31 * w, y1); c.lineTo(x0 + 0.25 * w, y1); c.closePath(); c.fill();
    c.restore();
  };
  glass(CAR.wind); glass(CAR.rear); if (!open) glass(CAR.front);
  if (car.crack >= 0) drawCrack(c, C, car);
  if (!open) { c.fillStyle = rgb(scaleCol(car.col, 0.85)); if (carPath(c, C, car, CAR.mirror)) { c.fill(); c.strokeStyle = rgb(LINE); c.lineWidth = lw * 0.8; c.stroke(); } }
  // wheels: tyre, rim, five spokes (turning as it rolls)
  for (const ws of WHEEL_S) {
    const wc = carWorld(car, ws, 0); wc[1] = WHEEL_R; wc[2] -= 6;
    const k = pxAt(C, wc), q = proj(C, wc), r = WHEEL_R * k, a = car.wheelA || 0;
    c.fillStyle = '#1c1d20'; circ(c, q[0], q[1], r); c.fill();
    c.fillStyle = '#c7ccd2'; circ(c, q[0], q[1], r * 0.62); c.fill();
    c.fillStyle = '#8f959c'; circ(c, q[0], q[1], r * 0.5); c.fill();
    c.strokeStyle = '#d9dde2'; c.lineWidth = r * 0.13;
    for (let i = 0; i < 5; i++) { const b = a + i * TAU / 5; c.beginPath(); c.moveTo(q[0] + Math.cos(b) * r * 0.12, q[1] - Math.sin(b) * r * 0.12); c.lineTo(q[0] + Math.cos(b) * r * 0.52, q[1] - Math.sin(b) * r * 0.52); c.stroke(); }
    c.fillStyle = '#5c6168'; circ(c, q[0], q[1], r * 0.13); c.fill();
  }
}
// the open door (drawn after whoever is getting out, it's nearer than they are)
function drawDoor(c, C, car) {
  if (!((car.door || 0) > 0.005)) return;
  const lw = 1.1 * pxAt(C, carWorld(car, 480, 150, true));
  c.beginPath(); addPoly(c, carQ(C, car, CAR.door, true)); addPoly(c, carQ(C, car, CAR.front, true));
  c.fillStyle = bodyGrad(c, C, car); c.fill('evenodd'); c.strokeStyle = rgb(LINE); c.lineWidth = lw; c.stroke();
  if (carPath(c, C, car, CAR.front, true)) { c.fillStyle = 'rgba(190,214,232,0.3)'; c.fill(); }
  c.fillStyle = TRIM; if (carPath(c, C, car, CAR.handleF, true)) c.fill();
  c.fillStyle = rgb(scaleCol(car.col, 0.85)); if (carPath(c, C, car, CAR.mirror, true)) { c.fill(); c.strokeStyle = rgb(LINE); c.lineWidth = lw * 0.8; c.stroke(); }
  const q = carQ(C, car, [[358, 186], [596, 192]], true); c.strokeStyle = 'rgba(255,255,255,0.4)'; c.lineWidth = lw * 1.2;
  c.beginPath(); c.moveTo(q[0][0], q[0][1]); c.lineTo(q[1][0], q[1][1]); c.stroke();
}
// the windshield cracking: a star of jagged cracks from the hit, and a couple of rings
function drawCrack(c, C, car) {
  const age = car.crack, g = E.out(clamp(age / 0.07)), o = proj(C, carWorld(car, ...CAR.crackAt)), k = pxAt(C, carWorld(car, ...CAR.crackAt)) * K_CAR;
  c.save(); if (!carPath(c, C, car, CAR.wind)) { c.restore(); return; } c.clip();
  const rays = [];
  for (let i = 0; i < 11; i++) {
    const a = i * TAU / 11 + 0.5 * (hash(i + 3) - 0.5), len = (50 + 90 * hash(i + 17)) * g, pts = [[0, 0]];
    let ang = a;
    for (let j = 1; j <= 4; j++) { ang += 0.5 * (hash(i * 7 + j) - 0.5); const r = len * j / 4; pts.push([Math.cos(ang) * r, Math.sin(ang) * r]); }
    rays.push(pts);
  }
  const rings = [[16, 0.9], [34, 0.75]];
  const stroke = (w, col) => {
    c.strokeStyle = col; c.lineWidth = w;
    for (const r of rays) { c.beginPath(); r.forEach((p, i) => { const x = o[0] + p[0] * k, y = o[1] - p[1] * k; i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); }
    for (const [rr, a] of rings) if (g > 0.4) {
      c.beginPath(); for (let i = 0; i <= 11; i++) { const r = rays[i % 11], j = 1 + (rr > 20 ? 1 : 0), p = r[j]; const x = o[0] + p[0] * k * (rr / 30), y = o[1] - p[1] * k * (rr / 30); i ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
    }
  };
  c.fillStyle = `rgba(255,255,255,${0.35 * g})`; circ(c, o[0], o[1], 30 * k * g); c.fill();
  stroke(3.4 * k, 'rgba(36,44,54,0.8)'); stroke(1.4 * k, 'rgba(255,255,255,0.97)');
  c.fillStyle = 'rgba(255,255,255,0.9)'; circ(c, o[0], o[1], 5 * k * g); c.fill();
  c.restore();
}

// ---------------------------------------------------------------- the phone: a slab, back or screen toward us
function drawPhone(c, C, ctr, ax, nrm) {   // ax: along its length, nrm: out of its screen
  const w = v3.norm(v3.cross(nrm, ax)), L = 15, Wd = 7.5;
  const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => v3.add(ctr, v3.add(v3.mul(ax, a * L), v3.mul(w, b * Wd))));
  const toCam = v3.dot(nrm, v3.sub(C.pos, ctr)) > 0, k = pxAt(C, ctr);
  if (!polyPath(c, C, pts)) return;
  c.fillStyle = toCam ? '#0e1117' : '#33363c'; c.fill(); c.strokeStyle = '#0a0a0c'; c.lineWidth = 1.2 * k; c.lineJoin = 'round'; c.stroke();
  if (toCam) {
    const sc = [[-0.86, -0.8], [0.86, -0.8], [0.86, 0.8], [-0.86, 0.8]].map(([a, b]) => v3.add(ctr, v3.add(v3.mul(ax, a * L), v3.mul(w, b * Wd))));
    if (polyPath(c, C, sc)) { c.fillStyle = 'rgba(150,200,255,0.85)'; c.fill(); }
  } else {
    const cm = v3.add(ctr, v3.add(v3.mul(ax, 0.62 * L), v3.mul(w, 0.45 * Wd))), q = proj(C, cm);
    c.fillStyle = '#16181c'; circ(c, q[0], q[1], 2.6 * k); c.fill();
  }
}

// ---------------------------------------------------------------- the bag of gummy bears (a billboard in his hand)
function drawBag(c, C, p, ang = 0, flat = 1) {
  const q = proj(C, p); if (q[2] < C.near) return; const k = pxAt(C, p);
  c.save(); c.translate(q[0], q[1]); c.rotate(ang); c.scale(k, k * flat);
  const w = 17, h = 23;
  c.beginPath(); c.moveTo(-w, -h + 4); for (let i = 0; i <= 8; i++) c.lineTo(-w + 2 * w * i / 8, -h + (i % 2 ? 0 : 3));
  c.lineTo(w, -h + 4); c.quadraticCurveTo(w + 2.5, 0, w - 1, h - 3); c.quadraticCurveTo(0, h + 2, -w + 1, h - 3); c.quadraticCurveTo(-w - 2.5, 0, -w, -h + 4); c.closePath();
  c.fillStyle = '#e2373f'; c.fill(); c.strokeStyle = '#5a1014'; c.lineWidth = 1.3; c.lineJoin = 'round'; c.stroke();
  c.fillStyle = '#c42630'; c.fillRect(-w, -h + 3, 2 * w, 4);
  c.fillStyle = '#ffd23a'; c.beginPath(); c.ellipse(0, 3, 12, 10, 0, 0, TAU); c.fill(); c.strokeStyle = '#8a5a00'; c.lineWidth = 0.9; c.stroke();
  bearShape(c, 0, 3.5, 6.2, '#ff7a1e', '#8a3300');
  c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(-w + 3, -h + 9, 3, 2 * h - 16);
  c.restore();
}
function bearShape(c, x, y, s, col, edge) {   // a little gummy bear, s = half its height
  c.fillStyle = col; c.strokeStyle = edge; c.lineWidth = Math.max(0.5, s * 0.12);
  const blob = (bx, by, rx, ry) => { c.beginPath(); c.ellipse(x + bx * s, y + by * s, rx * s, ry * s, 0, 0, TAU); c.fill(); c.stroke(); };
  blob(-0.3, 0.68, 0.24, 0.26); blob(0.3, 0.68, 0.24, 0.26);           // feet
  blob(0, 0.22, 0.52, 0.58);                                            // body
  blob(-0.5, 0.0, 0.2, 0.22); blob(0.5, 0.0, 0.2, 0.22);               // arms
  blob(-0.3, -0.95, 0.15, 0.15); blob(0.3, -0.95, 0.15, 0.15);         // ears
  blob(0, -0.62, 0.42, 0.38);                                           // head
  c.fillStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.ellipse(x - 0.18 * s, y - 0.72 * s, 0.1 * s, 0.07 * s, -0.5, 0, TAU); c.fill();
}
const BEAR_COLS = [['#e8333a', '#7a0c10'], ['#ff8a1e', '#8a3a00'], ['#f2cf1d', '#7a6200'], ['#3cbf4a', '#0f5a18'], ['#f3efe2', '#8c8670'], ['#e8333a', '#7a0c10'], ['#3cbf4a', '#0f5a18']];
function drawBear(c, C, p, ang, ci) {
  const q = proj(C, p); if (q[2] < C.near) return; const k = pxAt(C, p), [col, edge] = BEAR_COLS[ci % BEAR_COLS.length];
  c.save(); c.translate(q[0], q[1]); c.rotate(ang); c.globalAlpha = 0.93; bearShape(c, 0, 0, 10 * k, col, edge); c.restore();
}
