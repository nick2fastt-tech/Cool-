'use strict';
// ---------------------------------------------------------------- the street: four lanes, kerbs, soft contact shadows
const LANES = { L1: { z: -520, dir: -1 }, L2: { z: LANE_Z, dir: -1 }, L3: { z: 920, dir: 1 }, L4: { z: 1640, dir: 1 } };
const ROAD = { z0: -880, z1: 2000 };
function groundBlob(c, C, x, z, rx, rz, a, col = '0,0,0', hard = 0) {
  if (a <= 0.003) return;
  const p0 = proj(C, [x, 0, z]); if (p0[2] < C.near) return;
  const px = proj(C, [x + rx, 0, z]), pz = proj(C, [x, 0, z + rz]);
  c.save(); c.transform(px[0] - p0[0], px[1] - p0[1], pz[0] - p0[0], pz[1] - p0[1], p0[0], p0[1]);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(hard, `rgba(${col},${a * (hard ? 0.9 : 1)})`); g.addColorStop(1, `rgba(${col},0)`);
  c.fillStyle = g; circ(c, 0, 0, 1); c.fill(); c.restore();
}
function drawRoad(c, C) {
  const cx = C.pos[0], X0 = cx - 9000, X1 = cx + 9000;
  const quad = (z0, z1, y, col) => { if (polyPath(c, C, [[X0, y, z0], [X1, y, z0], [X1, y, z1], [X0, y, z1]])) { c.fillStyle = col; c.fill(); } };
  quad(ROAD.z1, ROAD.z1 + 700, 16, '#f1f1f0');                                   // far pavement
  quad(ROAD.z0, ROAD.z1, 0, '#e4e4e1');                                          // asphalt
  // kerb faces (the far one faces us; the near one we look over)
  if (polyPath(c, C, [[X0, 0, ROAD.z1], [X1, 0, ROAD.z1], [X1, 16, ROAD.z1], [X0, 16, ROAD.z1]])) { c.fillStyle = '#cfcfcc'; c.fill(); }
  quad(ROAD.z0 - 900, ROAD.z0, 16, '#f1f1f0');
  if (polyPath(c, C, [[X0, 16, ROAD.z0], [X1, 16, ROAD.z0], [X1, 16, ROAD.z0 - 14], [X0, 16, ROAD.z0 - 14]])) { c.fillStyle = '#d6d6d3'; c.fill(); }
  // markings: dashed lane lines, a double yellow down the middle, solid edge lines
  const line = (z, w, col, dash, gap) => {
    c.fillStyle = col;
    if (!dash) { quad(z - w / 2, z + w / 2, 0.5, col); return; }
    const p = dash + gap, s0 = Math.floor(X0 / p) * p;
    for (let x = s0; x < X1; x += p) { if (Math.abs(x - cx) > 6000) continue; if (polyPath(c, C, [[x, 0.5, z - w / 2], [x + dash, 0.5, z - w / 2], [x + dash, 0.5, z + w / 2], [x, 0.5, z + w / 2]])) c.fill(); }
  };
  line(-160, 16, '#fbfbfa', 230, 290); line(1280, 16, '#fbfbfa', 230, 290);
  line(548, 12, '#e9c341'); line(572, 12, '#e9c341');
  line(ROAD.z0 + 40, 14, '#fbfbfa'); line(ROAD.z1 - 40, 14, '#fbfbfa');
}
function bodyShadows(c, C, J, a = 1) {
  const k = clamp(1 - (J.hip[1] - 195) / 330);
  groundBlob(c, C, J.hip[0], J.hip[2], 62, 40, 0.1 * a * k * k);
  for (const s of ['R', 'L']) {
    const f = J['foot' + s], kf = clamp(1 - f[1] / 70);
    groundBlob(c, C, f[0], f[2], 20, 13, 0.22 * a * kf * kf, '0,0,0', 0.25);
  }
}
function carShadow(c, C, car) {
  const sg = car.dir < 0 ? 1 : -1, xm = car.xF + sg * CAR_LEN / 2;
  for (let i = 0; i < 5; i++) groundBlob(c, C, xm + sg * (i - 2) * 230, car.z, 300, 250, 0.07);
  for (const ws of WHEEL_S) { const x = car.xF + sg * ws * K_CAR; for (const dz of [-CAR_HW + 20, CAR_HW - 20]) groundBlob(c, C, x, car.z + dz, 60, 26, 0.32, '0,0,0', 0.3); }
}

// ---------------------------------------------------------------- the traffic: [lane, time its front bumper passes x = 0, speed, colour]
const COLS = { red: [196, 46, 46], white: [236, 236, 232], silver: [170, 175, 182], yellow: [236, 192, 44], green: [58, 140, 92],
  black: [52, 54, 60], orange: [226, 122, 44], teal: [40, 148, 160], maroon: [128, 38, 52], navy: [40, 58, 110] };
const TRAFFIC = [
  ['L1', 0.05, 2600, 'red'], ['L1', 1.35, 2350, 'white', 'honk'],
  ['L3', -0.35, 2200, 'silver'], ['L3', 1.6, 2300, 'orange'], ['L3', 3.9, 2150, 'teal'], ['L3', 6.3, 2250, 'white'], ['L3', 8.6, 2200, 'maroon'],
  ['L3', 11.2, 2350, 'yellow'], ['L3', 13.4, 2200, 'black'], ['L3', 15.6, 2300, 'green'], ['L3', 17.6, 2250, 'silver'],
  ['L4', 0.55, 2700, 'navy'], ['L4', 2.6, 2600, 'green'], ['L4', 5.0, 2750, 'red'], ['L4', 7.2, 2650, 'silver'], ['L4', 9.7, 2700, 'white'],
  ['L4', 12.2, 2600, 'teal'], ['L4', 14.4, 2750, 'orange'], ['L4', 16.8, 2650, 'navy'],
].map(([lane, tc, v, col, honk], i) => ({ lane, tc, v, col: COLS[col], honk: !!honk, i }));
function trafficCar(T, t) {
  const L = LANES[T.lane], xF = L.dir * T.v * (t - T.tc);
  return { xF, dir: L.dir, z: L.z, col: T.col, wheelA: -xF / WHEEL_R, driver: true, crack: -1, pitch: 0.003 * Math.sin(t * 9 + T.i) };
}
// is any of it on screen? (cheap cull)
function carVisible(C, car) {
  const sg = car.dir < 0 ? 1 : -1, a = proj(C, [car.xF, 150, car.z - CAR_HW]), b = proj(C, [car.xF + sg * CAR_LEN, 150, car.z - CAR_HW]);
  return Math.max(a[0], b[0]) > -100 && Math.min(a[0], b[0]) < DW + 100;
}
