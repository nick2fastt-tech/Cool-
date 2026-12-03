'use strict';
// ---------------------------------------------------------------- POV insert: looking down at the tablet in his hands
const POV_K = 3.5;
function povTablet(t) {
  let x = 540 + 6 * noise1(t * 0.8, 3), y = 905 + 5 * noise1(t * 0.7, 5), a = -0.028 + 0.01 * noise1(t * 0.5, 9), k = POV_K;
  if (t > 5.5 && t < 6.5) { x += 7 * Math.sin(t * 2 * Math.PI * 9) + 3 * Math.sin(t * 2 * Math.PI * 23); y += 5 * Math.sin(t * 2 * Math.PI * 11 + 1); a += 0.012 * Math.sin(t * 2 * Math.PI * 7); }
  for (let i = 0; i < TAPS.length; i++) { const r = decay(t, TAPS[i], 0.06); k *= 1 - 0.004 * r; y += 2.5 * r; }
  y -= 12 * bump(t, T_ERR, 0.35);   // little flinch when the error pops up
  return { c: [x, y], a, k };
}
const povAt = (T, lx, ly) => V.add(T.c, V.rot([lx * T.k, ly * T.k], T.a));

function drawPOV(c, t) {
  const T = povTablet(t);
  c.lineCap = 'round'; c.lineJoin = 'round';
  // left hand grips the left edge (palm behind the tablet, thumb over the bezel)
  const G = povAt(T, -TAB_W / 2 - BEZ + 2, 24), Pc = V.add(G, [-16, 40]);
  c.strokeStyle = INK; c.lineWidth = 66; line(c, [-110, 2080], Pc); dot(c, Pc, 50, INK);
  // tablet
  c.save(); c.translate(T.c[0], T.c[1]); c.rotate(T.a); c.scale(T.k, T.k); drawTabletBody(c, t); c.restore();
  c.strokeStyle = INK; c.lineWidth = 31; line(c, V.add(Pc, [10, -26]), V.add(G, [54, -20]));
  // right hand: index finger taps the screen
  const F = fingerUV(t), tip = povAt(T, F.uv[0] * TAB_W, F.uv[1] * TAB_H);
  const h = F.h * (1 + 0.25 * bump(t, T_ERR, 0.35)), s = 1 + 0.16 * h;
  const tipH = V.add(tip, [72 * h, 128 * h]), fd = V.norm([-0.42, -1]), pp = [-fd[1], fd[0]];
  const pc = V.sub(tipH, V.mul(fd, 104 * s));
  c.lineWidth = 66 * s; line(c, [1060, 2070], V.sub(pc, V.mul(fd, 20 * s)));
  c.save(); c.translate(pc[0], pc[1]); c.rotate(Math.atan2(fd[1], fd[0])); c.fillStyle = INK; c.beginPath(); c.ellipse(0, 0, 54 * s, 47 * s, 0, 0, Math.PI * 2); c.fill(); c.restore();
  for (const k of [10, 26, 40]) dot(c, V.add(V.add(pc, V.mul(fd, 36 * s)), V.mul(pp, k * s)), 16 * s, INK);   // curled fingers
  c.lineWidth = 26 * s; line(c, V.add(pc, V.mul(pp, -40 * s)), V.add(V.add(pc, V.mul(pp, -30 * s)), V.mul(fd, 30 * s)));   // thumb
  c.lineWidth = 31 * s; line(c, V.add(V.add(pc, V.mul(fd, 30 * s)), V.mul(pp, -12 * s)), V.sub(tipH, V.mul(fd, 15 * s)));   // index finger
}
