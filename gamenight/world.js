'use strict';
// ---------------------------------------------------------------- the room: white, wall baselines, soft shadows, the TV's light

// a soft blob lying on the floor, drawn with the local perspective of that spot
function groundBlob(c, C, x, z, rx, rz, a, col = '0,0,0', hard = 0) {
  if (a <= 0.003) return;
  const p0 = proj(C, [x, 0, z]); if (p0[2] < C.near) return;
  const px = proj(C, [x + rx, 0, z]), pz = proj(C, [x, 0, z + rz]);
  c.save(); c.transform(px[0] - p0[0], px[1] - p0[1], pz[0] - p0[0], pz[1] - p0[1], p0[0], p0[1]);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(hard, `rgba(${col},${a * (hard ? 0.9 : 1)})`); g.addColorStop(1, `rgba(${col},0)`);
  c.fillStyle = g; circ(c, 0, 0, 1); c.fill(); c.restore();
}
// shadows under a standing body
function bodyShadows(c, C, J, a = 1) {
  groundBlob(c, C, J.hip[0], J.hip[2], 62, 40, 0.1 * a);
  for (const s of ['R', 'L']) {
    const f = J['foot' + s], k = clamp(1 - f[1] / 70);
    groundBlob(c, C, f[0], f[2], 20, 13, 0.22 * a * k * k, '0,0,0', 0.25);
  }
}
// the chair's shadow and his feet
function chairShadow(c, C, J) {
  groundBlob(c, C, CHAIR.x, CHAIR.z, 70, 70, 0.14);
  for (const s of ['R', 'L']) groundBlob(c, C, J['foot' + s][0], J['foot' + s][2], 20, 13, 0.2, '0,0,0', 0.25);
}
// a little thing lying on (or flying over) the floor
function propShadow(c, C, p, r, a = 0.2) { const k = clamp(1 - p[1] / 160); groundBlob(c, C, p[0], p[2], r * (1 + (1 - k)), r * 0.7 * (1 + (1 - k)), a * k * k); }

// the TV's light: a faint wash of the picture's average color on the floor and the wall around it
const avgColor = t => GP_COLORS[clamp(Math.round(t * 25), 0, GP_COLORS.length - 1)];   // precomputed from the footage
function tvGlow(c, C, col, a) {
  if (!col || a <= 0.01) return;
  const s = `${col[0] | 0},${col[1] | 0},${col[2] | 0}`;
  groundBlob(c, C, 0, 560, 360, 260, 0.16 * a, s);
  // on the wall: a soft halo round the TV
  const p = proj(C, [0, TV.cy, 799]), q = proj(C, [330, TV.cy, 799]); if (p[2] < C.near) return;
  if (v3.dot([0, 0, -1], v3.sub(C.pos, [0, TV.cy, 799])) <= 0) return;
  const r = Math.hypot(q[0] - p[0], q[1] - p[1]), g = c.createRadialGradient(p[0], p[1], r * 0.3, p[0], p[1], r);
  g.addColorStop(0, `rgba(${s},${0.12 * a})`); g.addColorStop(1, `rgba(${s},0)`);
  c.fillStyle = g; circ(c, p[0], p[1], r); c.fill();
}
