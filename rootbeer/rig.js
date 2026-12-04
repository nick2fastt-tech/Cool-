'use strict';
// ---------------------------------------------------------------- stick rig + props (world units: floor at y = 0, y points down)
const TORSO = 150, HR = 33, UP = 86, FO = 84, TH = 96, SH = 96, LW = 15;
const INK = '#0b0b0b', INK_FAR = '#2a2a2a';

function limb(c, a, m, e, col, w = LW) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(m[0], m[1]); c.lineTo(e[0], e[1]); c.stroke(); }
function dot(c, p, r, col) { c.fillStyle = col; circ(c, p[0], p[1], r); c.fill(); }

// metal folding chair, side view: x = seat centre, f = +1 when the seat faces right
function drawChair(c, x, f) {
  c.save(); c.translate(x, 0); c.scale(f, 1);
  c.lineCap = 'round'; c.lineJoin = 'round';
  // rear legs (the far half of the X): back foot up to the front of the seat
  c.strokeStyle = '#737a81'; c.lineWidth = 7; line(c, [-37, -5], [27, -99]);
  // main frame: front foot, up through the back of the seat and on up as the backrest
  c.strokeStyle = '#9ba2a9'; c.lineWidth = 7.5;
  c.beginPath(); c.moveTo(38, -5); c.lineTo(-27, -102); c.lineTo(-41, -212); c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 1.8;
  c.beginPath(); c.moveTo(36, -9); c.lineTo(-27.5, -104); c.lineTo(-40.5, -206); c.stroke();
  // pivot rivet where the tubes cross
  dot(c, [5.5, -52], 3.6, '#5b6168'); dot(c, [5.5, -52], 1.6, '#c2c8cd');
  // backrest panel (follows the frame)
  const d = V.norm([-14, -110]), n = [-d[1], d[0]], p0 = V.add([-27, -102], V.mul(d, 44)), p1 = V.add([-27, -102], V.mul(d, 106));
  c.strokeStyle = '#5c636a'; c.lineWidth = 12; line(c, V.add(p0, V.mul(n, -3.5)), V.add(p1, V.mul(n, -3.5)));
  c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 2.2; line(c, V.add(p0, V.mul(n, -8)), V.add(p1, V.mul(n, -8)));
  // seat
  rr(c, -38, -110, 80, 10, 4); c.fillStyle = '#5c636a'; c.fill();
  c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(-35, -109, 74, 2);
  // rubber feet
  for (const p of [[38, -4], [-37, -4]]) { rr(c, p[0] - 5, p[1] - 3, 10, 7, 2.5); c.fillStyle = '#1d1f22'; c.fill(); }
  c.restore();
}

// glass root beer bottle, held by the neck. Local frame: grip at the origin, top of the bottle towards -y.
function drawBottle(c, p, ang) {
  c.save(); c.translate(p[0], p[1]); c.rotate(ang);
  const g = c.createLinearGradient(-10, 0, 10, 0);
  g.addColorStop(0, '#230e03'); g.addColorStop(0.3, '#6f3612'); g.addColorStop(0.55, '#4a200a'); g.addColorStop(1, '#1b0a02');
  c.beginPath();
  c.moveTo(-3.8, -13); c.lineTo(-3.8, 3); c.bezierCurveTo(-4, 9, -9.5, 10, -9.5, 16); c.lineTo(-9.5, 41);
  c.quadraticCurveTo(-9.5, 44, -6.5, 44); c.lineTo(6.5, 44); c.quadraticCurveTo(9.5, 44, 9.5, 41);
  c.lineTo(9.5, 16); c.bezierCurveTo(9.5, 10, 4, 9, 3.8, 3); c.lineTo(3.8, -13); c.closePath();
  c.fillStyle = g; c.fill(); c.strokeStyle = '#120500'; c.lineWidth = 1.1; c.stroke();
  // label
  c.fillStyle = '#f0e3c3'; c.fillRect(-9.5, 19, 19, 17);
  c.fillStyle = '#b3261e'; c.fillRect(-9.5, 19, 19, 2.6); c.fillRect(-9.5, 33.4, 19, 2.6);
  c.fillStyle = '#5a1c0c'; c.font = '800 4.4px InterX'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('ROOT', 0, 25.2); c.fillText('BEER', 0, 29.8);
  // glass highlights
  c.strokeStyle = 'rgba(255,236,214,0.55)'; c.lineWidth = 1.5; c.lineCap = 'round';
  line(c, [-6.2, 39], [-6.2, 37]); line(c, [-6.2, 17.5], [-6.2, 15]); line(c, [-2, -10], [-2, 1]);
  // crown cap
  c.fillStyle = '#c3c7cc'; rr(c, -4.6, -17, 9.2, 4.6, 1.2); c.fill();
  c.strokeStyle = '#80868c'; c.lineWidth = 0.7; for (const x of [-2.6, 0, 2.6]) line(c, [x, -16.6], [x, -12.8]);
  c.restore();
}
const BOTTLE_TOP = 16;   // grip -> mouth of the bottle

// seated (or standing) stickman. P: hip, neck, head, sh, f, hN/hF (near/far hand), fN/fF (feet), poleN/poleF, bAng, thumb, finger
function drawGuy(c, P) {
  c.lineCap = 'round'; c.lineJoin = 'round';
  const kp = [P.f, -1];
  const lf = ik(P.hip, P.fF, TH, SH, kp); limb(c, P.hip, lf.mid, lf.end, INK_FAR);
  const af = ik(P.sh, P.hF, UP, FO, P.poleF); limb(c, P.sh, af.mid, af.end, INK_FAR);
  dot(c, af.end, LW * 0.62, INK_FAR);
  if (P.thumb > 0.02) { c.strokeStyle = INK_FAR; c.lineWidth = LW * 0.5; line(c, af.end, V.add(af.end, V.mul(P.thumbDir, 17 * P.thumb))); }
  if (P.finger > 0.02) { c.strokeStyle = INK_FAR; c.lineWidth = LW * 0.45; line(c, af.end, V.add(af.end, V.mul(V.norm(V.sub(af.end, af.mid)), 20 * P.finger))); }
  c.strokeStyle = INK; c.lineWidth = LW * 1.08; line(c, P.hip, P.neck);
  const ln = ik(P.hip, P.fN, TH, SH, kp); limb(c, P.hip, ln.mid, ln.end, INK);
  c.lineWidth = LW; line(c, P.neck, V.lerp(P.neck, P.head, 0.55));
  dot(c, P.head, HR, INK);
  const an = ik(P.sh, P.hN, UP, FO, P.poleN); limb(c, P.sh, an.mid, an.end, INK);
  drawBottle(c, an.end, P.bAng);
  dot(c, an.end, LW * 0.64, INK);
  P._knee = ln.mid;
}
