'use strict';
// ---------------------------------------------------------------- the ground: soft shadows, skid marks, dust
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
function sonicShadow(c, C, J, lift) {
  const k = clamp(1 - lift / 200), g = 1.5 - 0.5 * k;
  groundBlob(c, C, J.hip[0], J.hip[2], 44 * g, 28 * g, 0.12 * k);
  if (J.S.wheel >= 0.5) { groundBlob(c, C, J.hip[0], J.hip[2], 46, 16, 0.2, '0,0,0', 0.2); return; }
  for (const s of ['R', 'L']) { const f = J['foot' + s], kk = clamp(1 - (f[1] - ANKLE) / 60); groundBlob(c, C, f[0] + 6 * J.F.base.f[0], f[2], 22, 12, 0.26 * kk * kk, '0,0,0', 0.25); }
}

// ---------------------------------------------------------------- skid marks: two dark streaks where his shoes slid
const SKID = (() => {
  const out = [];
  for (let i = 0; i <= 30; i++) { const t = lerp(T_SKID + 0.012, T_STOP + 0.02, i / 30), J = solveSonic(poseS(t)); out.push({ t, L: J.footL, R: J.footR }); }
  return out;
})();
function skidMarks(c, C, t) {
  if (t < T_SKID + 0.012) return;
  for (const [s, w, a] of [['L', 3.4, 0.3], ['R', 2.6, 0.2]]) {
    const pts = SKID.filter(q => q.t <= t).map(q => q[s]);
    if (t < T_STOP + 0.02) pts.push(solveSonic(poseS(t))['foot' + s]);
    if (pts.length < 2) continue;
    const L = [], R = [];
    for (const p of pts) { const l = proj(C, [p[0], 0, p[2] - w]), r = proj(C, [p[0], 0, p[2] + w]); if (l[2] < C.near || r[2] < C.near) return; L.push(l); R.push(r); }
    c.beginPath(); c.moveTo(L[0][0], L[0][1]);
    for (const p of L) c.lineTo(p[0], p[1]);
    for (let i = R.length - 1; i >= 0; i--) c.lineTo(R[i][0], R[i][1]);
    c.closePath();
    const g0 = L[0], g1 = L[L.length - 1], g = c.createLinearGradient(g0[0], g0[1], g1[0] + 0.01, g1[1]);
    g.addColorStop(0, `rgba(40,36,34,${a * 0.15})`); g.addColorStop(0.5, `rgba(40,36,34,${a * 0.75})`); g.addColorStop(1, `rgba(40,36,34,${a})`);
    c.fillStyle = g; c.fill();
  }
}

// ---------------------------------------------------------------- dust: puffs kicked up by the skid, the stop and the take-off
const DUST = [];
(() => {
  // the skid: thrown forward (his way, -x) off both shoes, more off the front (braking) one
  for (let i = 0; i < 30; i++) {
    const u = i / 29, q = SKID[Math.round(u * (SKID.length - 1))], s = i % 3 ? 'L' : 'R', sp = 1 - 0.65 * u;
    DUST.push({ t0: lerp(T_SKID, T_STOP + 0.02, u), x: q[s][0], z: q[s][2], vx: -(260 + 260 * hash(i * 1.3)) * sp, vz: (hash(i * 2.7) - 0.5) * 220,
      vy: 70 + 150 * hash(i * 3.9), r0: 5, r1: 20 + 22 * hash(i * 5.1), life: 0.6 + 0.45 * hash(i * 6.2), a: 0.2 });
  }
  // the stop: a ring of dust round his feet
  for (let i = 0; i < 10; i++) {
    const th = i / 10 * 2 * Math.PI + hash(i * 8.1);
    DUST.push({ t0: T_STOP - 0.02, x: S_STOP[0] - 10, z: 0, vx: Math.cos(th) * 210 - 90, vz: Math.sin(th) * 190, vy: 40 + 50 * hash(i * 4.4),
      r0: 8, r1: 26 + 18 * hash(i * 2.2), life: 0.7 + 0.3 * hash(i * 3.3), a: 0.16 });
  }
  // the take-off: a low fan of dust thrown back at the guys (-x) and out to the sides. Born spread out, faint and
  // fading in, so the puffs never pile up into one solid ball where he stood
  for (let i = 0; i < 36; i++) {
    const sp = 0.35 + 0.65 * hash(i * 2.1), ang = (hash(i * 6.7) - 0.5) * 1.9;
    DUST.push({ t0: T_GO + 0.03 * hash(i * 9.9), x: S_STOP[0] - 10 + 50 * hash(i * 7.7), z: (hash(i * 5.5) - 0.5) * 60,
      vx: -Math.cos(ang) * 1300 * sp, vz: Math.sin(ang) * 1100 * sp, vy: 40 + 200 * hash(i * 3.3), r0: 18, r1: 50 + 60 * hash(i * 4.9),
      life: 0.8 + 0.6 * hash(i * 1.9), a: 0.12, fade: 0.06 });
  }
  // and a low streak of dust along the ground where his shoes hit as he goes
  for (let i = 0; i < 18; i++) DUST.push({ t0: T_GO + 0.02 + 0.006 * i, x: S_STOP[0] + 30 + 32 * i + 14 * (hash(i * 3.7) - 0.5), z: (hash(i * 3.1) - 0.5) * 24,
    vx: -160 * (0.6 + 0.4 * hash(i * 2.3)), vz: (hash(i * 1.1) - 0.5) * 140, vy: 30 + 30 * hash(i * 5.3), r0: 12, r1: 34 + 14 * hash(i * 6.1),
    life: 0.75, a: 0.09 * (1 - i / 20), fade: 0.04 });
})();
function dustAt(d, t) {   // position, radius and opacity of a puff (null when it isn't there)
  const age = t - d.t0; if (age < 0 || age > d.life) return null;
  const u = age / d.life, m = d.life * (u - u * u / 2);
  return { p: [d.x + d.vx * m, 3 + d.vy * m, d.z + d.vz * m], r: lerp(d.r0, d.r1, E.out(u)), a: d.a * Math.pow(1 - u, 1.5) * clamp(age / (d.fade || 0.03)) };
}
const DUSTC = '184,175,162';
function drawPuff(c, C, q) {
  const s = proj(C, q.p); if (s[2] < C.near) return;
  const rad = C.f * q.r / s[2]; if (rad < 0.3) return;
  const a = q.a * clamp((s[2] - 120) / 300); if (a < 0.002) return;   // dust right in front of the lens is a blur you hardly see: fade it
  const g = c.createRadialGradient(s[0], s[1], 0, s[0], s[1], rad);
  g.addColorStop(0, `rgba(${DUSTC},${a.toFixed(3)})`); g.addColorStop(0.55, `rgba(${DUSTC},${(a * 0.5).toFixed(3)})`); g.addColorStop(1, `rgba(${DUSTC},0)`);
  c.fillStyle = g; circ(c, s[0], s[1], rad); c.fill();
}

// ---------------------------------------------------------------- speed: a blue streak behind him and fading afterimages
const sonicSpeed = t => { const a = sonicRoot(t - 0.004), b = sonicRoot(t + 0.004); return Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.008; };
function ribbon(c, pts, wid) {   // a tapered band through screen points (head first)
  if (pts.length < 2) return;
  const L = [], R = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    L.push([pts[i][0] + nx * wid[i], pts[i][1] + ny * wid[i]]); R.push([pts[i][0] - nx * wid[i], pts[i][1] - ny * wid[i]]);
  }
  c.beginPath(); c.moveTo(L[0][0], L[0][1]);
  for (const p of L) c.lineTo(p[0], p[1]);
  for (let i = R.length - 1; i >= 0; i--) c.lineTo(R[i][0], R[i][1]);
  c.closePath(); c.fill();
}
const TRAIL_N = 14, TRAIL_DT = 0.004;
function sonicTrail(c, C, t) {
  const sp = sonicSpeed(t), a = clamp((sp - 1800) / 4000); if (a < 0.02) return;
  const hist = [];
  for (let k = 0; k < TRAIL_N; k++) { const tk = t - k * TRAIL_DT; if (!sonicVisible(tk)) break; hist.push(solveSonic(poseS(tk))); }
  if (hist.length < 3) return;
  for (const [key, w, col, al] of [['head', 20, '40,100,235', 0.32], ['mid', 12, '40,100,235', 0.3], ['hip', 8, '120,170,255', 0.26]]) {
    const pts = hist.map(J => proj(C, J[key])); if (pts.some(p => p[2] < C.near)) continue;
    const wid = pts.map((p, k) => C.f * w / p[2] * Math.pow(1 - k / hist.length, 0.9));
    c.fillStyle = `rgba(${col},${(al * a).toFixed(3)})`; ribbon(c, pts, wid);
  }
}
const ghost = mkCanvas(), gctx = ghost.getContext('2d');
const GHOST_N = 4, GHOST_DT = 0.011;
function sonicGhosts(c, C, t) {   // older ones paler, drawn opaque into their own layer, then laid down see-through in one go
  const sp = sonicSpeed(t), a = clamp((sp - 1500) / 3000); if (a < 0.02) return;
  gctx.setTransform(1, 0, 0, 1, 0, 0); gctx.clearRect(0, 0, W, H); gctx.setTransform(Q, 0, 0, Q, 0, 0);
  let n = 0;
  for (let k = GHOST_N; k >= 1; k--) {
    const tk = t - k * GHOST_DT; if (!sonicVisible(tk)) continue;
    drawSonic(gctx, C, solveSonic(poseS(tk)), tk, { tint: v3.lerp(SCOL.blue, [255, 255, 255], 0.3 + 0.12 * k) }); n++;
  }
  if (!n) return;
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 0.6 * a; c.drawImage(ghost, 0, 0); c.restore();
}
