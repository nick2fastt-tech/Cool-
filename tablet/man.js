'use strict';
// ---------------------------------------------------------------- stickman drawing (world units)
const INK = '#0b0b0b', INK_FAR = '#2b2b2b', FEAT = '#f3f3f3';

function limb(c, a, m, e, col, w = LW) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(m[0], m[1]); c.lineTo(e[0], e[1]); c.stroke(); }
function dot(c, p, r, col) { c.fillStyle = col; circ(c, p[0], p[1], r); c.fill(); }

function drawMouth(c, M) {
  const mx = 0.5 * HR, my = 0.44 * HR;
  c.lineWidth = 0.075 * HR; c.strokeStyle = FEAT; c.fillStyle = FEAT;
  if (M.mode === 'smile') { c.beginPath(); c.moveTo(mx - 0.2 * HR, my - 0.04 * HR); c.quadraticCurveTo(mx + 0.02 * HR, my + 0.17 * HR * M.a, mx + 0.21 * HR, my - 0.1 * HR * M.a); c.stroke(); }
  else if (M.mode === 'frown') { c.beginPath(); c.moveTo(mx - 0.18 * HR, my + 0.07 * HR * M.a); c.quadraticCurveTo(mx, my - 0.1 * HR * M.a, mx + 0.19 * HR, my + 0.09 * HR * M.a); c.stroke(); }
  else if (M.mode === 'line') line(c, [mx - 0.17 * HR, my], [mx + 0.17 * HR, my + 0.02 * HR]);
  else if (M.mode === 'grit') {
    const w = 0.44 * HR, h = 0.21 * HR; rr(c, mx - w / 2, my - h / 2, w, h, h * 0.3); c.fill();
    c.strokeStyle = INK; c.lineWidth = 0.035 * HR; line(c, [mx - w / 2, my], [mx + w / 2, my]);
    for (const k of [-0.22, 0.02, 0.26]) line(c, [mx + k * w, my - h / 2], [mx + k * w, my + h / 2]);
  } else {   // open: inhale, yell, pant, exhale
    const m = M.a, rx = HR * 0.25 * (1 + 0.35 * m), ry = HR * (0.06 + 0.42 * m), cy = my + ry * 0.2;
    c.save(); circ(c, 0, 0, HR * 1.02); c.clip();
    c.beginPath(); c.ellipse(mx, cy, rx, ry, 0, 0, Math.PI * 2); c.fillStyle = '#4a0a0d'; c.fill();
    c.save(); c.clip();
    if (m > 0.2) { c.fillStyle = '#f6f3ec'; c.fillRect(mx - rx, cy - ry, rx * 2, ry * 0.32); c.fillRect(mx - rx, cy + ry * 0.78, rx * 2, ry * 0.3); }
    c.fillStyle = '#c4545a'; c.beginPath(); c.ellipse(mx - rx * 0.1, cy + ry * 0.75, rx * 0.65, ry * 0.42, 0, 0, Math.PI * 2); c.fill();
    c.restore();
    c.lineWidth = HR * 0.06; c.strokeStyle = 'rgba(240,240,240,0.95)'; c.beginPath(); c.ellipse(mx, cy, rx, ry, 0, 0, Math.PI * 2); c.stroke();
    c.restore();
  }
}

function drawFace(c, F) {
  const ex = 0.4 * HR, ey = -0.1 * HR, rx = 0.16 * HR * F.wide, ry = 0.24 * HR * F.wide;
  c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = FEAT; c.fillStyle = FEAT; c.lineWidth = 0.085 * HR;
  if (F.squeeze) { c.beginPath(); c.moveTo(ex - rx, ey - ry * 0.8); c.lineTo(ex + rx * 0.95, ey); c.lineTo(ex - rx, ey + ry * 0.8); c.stroke(); }
  else if (F.happy) { c.beginPath(); c.arc(ex, ey + ry * 0.45, rx * 1.15, Math.PI * 1.12, Math.PI * 1.88); c.stroke(); }
  else if (F.open < 0.16) line(c, [ex - rx, ey + ry * 0.15], [ex + rx, ey + ry * 0.15]);
  else {
    const oy = ry * F.open;
    c.save(); c.beginPath(); c.ellipse(ex, ey, rx, oy, 0, 0, Math.PI * 2); c.fill(); c.clip();
    c.fillStyle = INK; circ(c, ex + F.look[0] * rx * 0.42, ey + F.look[1] * oy * 0.42, rx * 0.56); c.fill();
    if (F.anger > 0.02) {   // lid slants down toward the nose
      c.beginPath(); c.moveTo(ex - rx * 1.6, ey - oy * 1.6); c.lineTo(ex + rx * 1.6, ey - oy * 1.6);
      c.lineTo(ex + rx * 1.6, ey - oy + oy * 1.3 * F.anger); c.lineTo(ex - rx * 1.6, ey - oy + oy * 0.2 * F.anger); c.closePath(); c.fill();
    }
    c.restore();
  }
  const by = ey - ry - 0.14 * HR - F.brow * 0.12 * HR;
  c.lineWidth = 0.075 * HR; line(c, [ex - rx * 1.3, by - F.anger * 0.05 * HR], [ex + rx * 1.35, by + F.anger * 0.2 * HR]);
  drawMouth(c, F.mouth);
}

function drawHead(c, P) {
  c.strokeStyle = INK; c.lineWidth = LW; line(c, P.neck, V.lerp(P.neck, P.head, 0.55));
  const m = P.face.mouth.mode === 'open' ? P.face.mouth.a : 0, st = P.t > T_YELL && P.t < T_YELL_END ? m : 0;
  c.save(); c.translate(P.head[0], P.head[1]); c.rotate(P.headAng); c.scale(1 - 0.05 * st, 1 + 0.1 * st);
  c.fillStyle = INK; circ(c, 0, 0, HR); c.fill();
  drawFace(c, P.face);
  c.restore();
}

function drawManBack(c, P) {
  c.lineCap = 'round'; c.lineJoin = 'round';
  const lf = ik(P.hip, P.fF, TH, SH, [1, 0.1]); limb(c, P.hip, lf.mid, lf.end, INK_FAR);
  const af = ik(P.sh, P.hf, UP, FO, P.poleN); limb(c, P.sh, af.mid, af.end, INK_FAR);
  if (!(P.farVis && P.tab.vis)) dot(c, af.end, LW * 0.62, INK_FAR);
  P._af = af;
  c.strokeStyle = INK; c.lineWidth = LW * 1.08; line(c, P.hip, P.neck);
  const ln = ik(P.hip, P.fN, TH, SH, [1, 0.1]); limb(c, P.hip, ln.mid, ln.end, INK);
  if (P.t > 12.55) { const an = ik(P.sh, P.hn, UP, FO, P.poleN); limb(c, P.sh, an.mid, an.end, INK); dot(c, an.end, LW * 0.64, INK); }   // hands behind head: arm goes behind it
  drawHead(c, P);
}

function drawManFront(c, P) {
  c.lineCap = 'round'; c.lineJoin = 'round';
  if (P.farVis && P.tab.vis) {   // far hand wraps the bottom edge
    const af = P._af; c.strokeStyle = INK_FAR; c.lineWidth = LW; line(c, V.lerp(af.mid, af.end, 0.8), af.end); dot(c, af.end, LW * 0.66, INK_FAR);
  }
  if (P.t > 12.55) return;
  const an = ik(P.sh, P.hn, UP, FO, P.poleN); limb(c, P.sh, an.mid, an.end, INK);
  dot(c, an.end, LW * 0.64, INK);
  if (P.finger > 0.05 && P.fingerTip) { c.strokeStyle = INK; c.lineWidth = LW * 0.5; line(c, an.end, V.lerp(an.end, P.fingerTip, P.finger)); }
  else if (P.tab.vis && P.t < T_REL) { c.strokeStyle = INK; c.lineWidth = LW * 0.45; line(c, an.end, V.add(an.end, P.thumb)); }   // thumb over the bezel
}

// ---------------------------------------------------------------- effects
const STEAM = []; for (const t0 of [6.25, 6.55, 6.8, 7.0, 7.3, 7.48, 7.66, 7.84, 8.02, 8.2, 8.4]) STEAM.push(t0, t0 + 0.06);
function drawFX(c, P, t) {
  const hd = P.head, ha = P.headAng, at = (x, y) => V.add(hd, V.rot([x * HR, y * HR], ha));
  // anger vein
  const vs = E.outBack(prog(t, 4.95, 5.15)) * (1 - prog(t, 10.9, 11.2)) * (1 + 0.14 * Math.sin(t * 19));
  if (vs > 0.02) {
    const p = at(-0.55, -0.95); c.save(); c.translate(p[0], p[1]); c.scale(vs * 1.25, vs * 1.25); c.rotate(0.3);
    c.strokeStyle = '#e53935'; c.lineWidth = 5; c.lineCap = 'round';
    for (let i = 0; i < 4; i++) { c.save(); c.rotate(i * Math.PI / 2); c.beginPath(); c.moveTo(4, -15); c.quadraticCurveTo(4, -4, 15, -4); c.stroke(); c.restore(); }
    c.restore();
  }
  // sweat drop while confused
  const sw = prog(t, 3.85, 3.95) * (1 - prog(t, 4.55, 4.75));
  if (sw > 0) {
    const p = V.add(at(0.95, -0.7), [0, 22 * prog(t, 3.9, 4.75)]); c.save(); c.translate(p[0], p[1]); c.globalAlpha = sw;
    c.beginPath(); c.moveTo(0, -11); c.bezierCurveTo(5, -3, 8, 2, 8, 6); c.arc(0, 6, 8, 0, Math.PI); c.bezierCurveTo(-8, 2, -5, -3, 0, -11); c.closePath();
    c.fillStyle = '#c6ebff'; c.fill(); c.strokeStyle = '#3d9bd6'; c.lineWidth = 2.2; c.stroke(); c.restore();
  }
  // cartoon steam puffs shooting out of his head
  for (let i = 0; i < STEAM.length; i++) {
    const u = (t - STEAM[i]) / 0.55; if (u < 0 || u > 1) continue;
    const side = i % 2 ? 1 : -1, base = at(side * 0.5, -0.85), e = E.out(u);
    const x = base[0] + side * (10 + 55 * e), y = base[1] - 15 - 95 * e, r = 7 + 17 * e, al = u < 0.7 ? 1 : 1 - (u - 0.7) / 0.3;
    c.save(); c.globalAlpha = al; c.fillStyle = '#f1f1f1'; c.strokeStyle = '#9b9b9b'; c.lineWidth = 2.6;
    c.beginPath(); for (const [dx, dy, k] of [[0, 0, 1], [0.75, 0.2, 0.7], [-0.7, 0.25, 0.65], [0.1, -0.55, 0.6]]) { c.moveTo(x + dx * r + k * r, y + dy * r); c.arc(x + dx * r, y + dy * r, k * r, 0, Math.PI * 2); }
    c.stroke(); c.fill(); c.restore();
  }
  // vibration marks around the head
  if ((t > 5.6 && t < T_STOP) || (t > T_YELL_END && t < 9.2)) {
    if (Math.floor(t * 30) % 2 === 0) {
      c.strokeStyle = INK; c.lineWidth = 3.2; c.lineCap = 'round';
      for (const s of [-1, 1]) for (const k of [1.35, 1.6]) { c.beginPath(); c.arc(hd[0], hd[1], HR * k, s > 0 ? -0.35 : Math.PI - 0.35, s > 0 ? 0.35 : Math.PI + 0.35); c.stroke(); }
    }
  }
  // satisfied exhale: two little puffs
  for (let k = 0; k < 2; k++) {
    const eu = (t - 12.22 - k * 0.12) / 0.6; if (eu < 0 || eu > 1) continue;
    const p = V.add(at(1.1, 0.45), [45 * E.out(eu) + k * 6, -14 * eu]), r = (5 + 9 * E.out(eu)) * (1 - 0.25 * k);
    c.save(); c.globalAlpha = eu < 0.6 ? 1 : 1 - (eu - 0.6) / 0.4; c.fillStyle = '#f1f1f1'; c.strokeStyle = '#a0a0a0'; c.lineWidth = 2;
    c.beginPath(); for (const [dx, dy, s] of [[0, 0, 1], [0.8, 0.15, 0.7], [-0.6, 0.25, 0.6]]) { c.moveTo(p[0] + dx * r + s * r, p[1] + dy * r); c.arc(p[0] + dx * r, p[1] + dy * r, s * r, 0, Math.PI * 2); }
    c.stroke(); c.fill(); c.restore();
  }
  // dust falling off his hands
  for (let i = 0; i < 18; i++) {
    const t0 = 11.48 + i * 0.045, u = (t - t0) / 0.55; if (u < 0 || u > 1) continue;
    const p = V.add(P.neck, [76 + (hash(i) - 0.5) * 26, 132 + 70 * u * u + 10 * u]);
    c.fillStyle = `rgba(120,120,120,${0.7 * (1 - u)})`; circ(c, p[0] + 10 * (hash(i + 9) - 0.5) * u, p[1], 2 + 1.5 * hash(i + 3)); c.fill();
  }
}

// throw smear + speed streaks
function drawThrowFX(c, P, t) {
  if (t > T_TOP + 0.02 && t < T_REL + 0.1) {
    const pts = []; for (let k = 0; k <= 12; k++) { const tt = Math.max(T_TOP, t - 0.11 + 0.11 * k / 12); const B = body(tt); pts.push(tabletAt(tt, B).c); }
    for (let k = 1; k < pts.length; k++) { c.strokeStyle = `rgba(150,150,150,${0.22 * k / pts.length})`; c.lineWidth = 8 + 70 * k / pts.length; c.lineCap = 'round'; line(c, pts[k - 1], pts[k]); }
  }
  const u = t - T_REL;
  if (u > 0 && u < 0.4 && P.tab.vis) {
    const v = V.norm([2300, -760 + 2200 * u]), n = [-v[1], v[0]], a = 1 - u / 0.4;
    c.strokeStyle = `rgba(60,60,60,${0.5 * a})`; c.lineWidth = 4; c.lineCap = 'round';
    for (const k of [-60, -20, 25, 65]) { const s = V.add(P.tab.c, V.mul(n, k)); line(c, V.sub(s, V.mul(v, 150 + Math.abs(k))), V.sub(s, V.mul(v, 260 + Math.abs(k) * 2))); }
  }
}

// off-screen crash: dust rolling in from the right and shards sliding back into frame
const SHARDS = Array.from({ length: 15 }, (_, i) => ({ xe: 805 + hash(i * 1.7) * 100, d: 0.04 + hash(i * 2.9) * 0.2, tau: 0.1 + hash(i * 4.1) * 0.12, hop: 15 + hash(i * 5.3) * 75, r: 5 + hash(i * 6.7) * 9, sp: (hash(i * 8.3) - 0.5) * 14, a0: hash(i * 9.1) * 6, dark: i % 5 === 0 }));
function drawCrash(c, t) {
  const u0 = t - T_CRASH; if (u0 < 0) return;
  for (let i = 0; i < 9; i++) {   // dust kicked up just past the right edge, rolling into frame along the floor
    const k = clamp(u0 / 1.1), e = E.out(k), x = 1150 + 50 * hash(i) - 190 * e * (0.5 + 0.5 * hash(i + 1)), y = FLOOR - 18 - 55 * hash(i + 3) - 70 * e * hash(i + 5);
    const r = 30 + 95 * e * (0.6 + 0.5 * hash(i + 7)), g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(170,165,158,${0.26 * (1 - k) * Math.min(1, u0 / 0.06)})`); g.addColorStop(1, 'rgba(170,165,158,0)'); c.fillStyle = g; circ(c, x, y, r); c.fill();
  }
  for (const s of SHARDS) {
    const u = u0 - s.d; if (u < 0) continue;
    const x = s.xe + (1230 - s.xe) * Math.exp(-u / s.tau), y = FLOOR - 3 - s.r * 0.3 - Math.abs(Math.sin(u * 15 + s.a0)) * s.hop * Math.exp(-u / 0.13);
    c.save(); c.translate(x, y); c.rotate(s.a0 + s.sp * (1 - Math.exp(-u / s.tau)));
    c.beginPath(); c.moveTo(-s.r, -s.r * 0.4); c.lineTo(s.r * 0.9, -s.r * 0.8); c.lineTo(s.r * 0.5, s.r * 0.6); c.lineTo(-s.r * 0.4, s.r * 0.5); c.closePath();
    if (s.dark) { c.fillStyle = '#26282c'; c.fill(); } else { c.fillStyle = 'rgba(205,228,246,0.92)'; c.fill(); c.strokeStyle = '#6f8aa0'; c.lineWidth = 1.4; c.stroke(); }
    c.restore();
    const gl = Math.sin(t * 9 + s.a0 * 3); if (!s.dark && gl > 0.93 && u > 0.6) { c.strokeStyle = 'rgba(110,170,225,0.9)'; c.lineWidth = 1.6; line(c, [x - 6, y - 8], [x + 6, y - 8]); line(c, [x, y - 14], [x, y - 2]); }
  }
}
