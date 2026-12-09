'use strict';
// ---------------------------------------------------------------- the ground: soft contact shadows (white world, no horizon)
function groundBlob(c, C, x, z, rx, rz, a, col = '0,0,0', hard = 0) {
  if (a <= 0.003) return;
  const p0 = proj(C, [x, 0, z]); if (p0[2] < C.near) return;
  const px = proj(C, [x + rx, 0, z]), pz = proj(C, [x, 0, z + rz]);
  c.save(); c.transform(px[0] - p0[0], px[1] - p0[1], pz[0] - p0[0], pz[1] - p0[1], p0[0], p0[1]);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(hard, `rgba(${col},${a * (hard ? 0.9 : 1)})`); g.addColorStop(1, `rgba(${col},0)`);
  c.fillStyle = g; circ(c, 0, 0, 1); c.fill(); c.restore();
}
function bodyShadows(c, C, J, a = 1) {
  groundBlob(c, C, J.hip[0], J.hip[2], 62, 40, 0.1 * a);
  for (const s of ['R', 'L']) {
    const f = J['foot' + s], k = clamp(1 - f[1] / 70);
    groundBlob(c, C, f[0], f[2], 20, 13, 0.22 * a * k * k, '0,0,0', 0.25);
  }
}
// the sign: a dark ring where the post meets the ground, and a faint pool under the plate
function signShadow(c, C) {
  groundBlob(c, C, SIGN.x, SIGN.z, 60, 44, 0.07);
  groundBlob(c, C, SIGN.x, SIGN.z, SIGN.pr + 9, SIGN.pr + 7, 0.3, '0,0,0', 0.45);
}
