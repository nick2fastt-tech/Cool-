'use strict';
// ---------------------------------------------------------------- the floor: soft contact shadows (white world, no horizon)
function groundBlob(c, C, x, z, rx, rz, a, col = '0,0,0', hard = 0) {
  if (a <= 0.003) return;
  const p0 = proj(C, [x, 0, z]); if (p0[2] < C.near) return;
  const px = proj(C, [x + rx, 0, z]), pz = proj(C, [x, 0, z + rz]);
  c.save(); c.transform(px[0] - p0[0], px[1] - p0[1], pz[0] - p0[0], pz[1] - p0[1], p0[0], p0[1]);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(hard, `rgba(${col},${a * (hard ? 0.9 : 1)})`); g.addColorStop(1, `rgba(${col},0)`);
  c.fillStyle = g; circ(c, 0, 0, 1); c.fill(); c.restore();
}
function bodyShadows(c, C, J, a = 1) {   // (fades as he goes up in the air)
  const k = clamp(1 - (J.hip[1] - 195) / 330);
  groundBlob(c, C, J.hip[0], J.hip[2], 62 + 40 * (1 - k), 40 + 20 * (1 - k), 0.1 * a * k * k);
  for (const s of ['R', 'L']) {
    const f = J['foot' + s], kf = clamp(1 - f[1] / 70);
    groundBlob(c, C, f[0], f[2], 20, 13, 0.22 * a * kf * kf, '0,0,0', 0.25);
  }
}
// the bench: a soft pool under it, dark where its feet meet the floor
function benchShadow(c, C) {
  for (let i = 0; i < 6; i++) groundBlob(c, C, lerp(BENCH.x0 + 40, BENCH.x1 - 30, i / 5), 0, 70, 48, 0.055);
  for (const x of [-24, -224]) for (const z of [-40, 40]) groundBlob(c, C, x, z, 13, 9, 0.28, '0,0,0', 0.4);
  for (const x of [-24, -224]) groundBlob(c, C, x, 0, 18, 46, 0.12, '0,0,0', 0.2);
}
function dbShadow(c, C, D) {   // under the dumbbell: long along the bar, fading with height
  const h = Math.max(0, D.ctr[1] - DBL.ap), k = clamp(1 - h / 260); if (k <= 0) return;
  const a = D.a, ax = Math.abs(a[0]) / (Math.hypot(a[0], a[2]) || 1);
  const rx = lerp(20, 44, ax) + 0.15 * h, rz = lerp(44, 20, ax) + 0.15 * h;
  groundBlob(c, C, D.ctr[0], D.ctr[2], rx, rz, 0.2 * k * k, '0,0,0', 0.3 * k);
}
