'use strict';
// ---------------------------------------------------------------- shadows on the white floor
function groundBlob(c, C, x, z, rx, rz, a, col = '0,0,0', hard = 0) {
  if (a <= 0.003) return;
  const p0 = proj(C, [x, 0, z]); if (p0[2] < C.near) return;
  const px = proj(C, [x + rx, 0, z]), pz = proj(C, [x, 0, z + rz]);
  c.save(); c.transform(px[0] - p0[0], px[1] - p0[1], pz[0] - p0[0], pz[1] - p0[1], p0[0], p0[1]);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(hard, `rgba(${col},${a * (hard ? 0.9 : 1)})`); g.addColorStop(1, `rgba(${col},0)`);
  c.fillStyle = g; circ(c, 0, 0, 1); c.fill(); c.restore();
}
function bodyShadows(c, C, J) {
  groundBlob(c, C, J.hip[0], J.hip[2], 70, 46, 0.1);
  for (const s of ['R', 'L']) {
    const f = J['foot' + s], k = clamp(1 - f[1] / 60);
    groundBlob(c, C, f[0], f[2], 21, 14, 0.24 * k * k, '0,0,0', 0.25);
  }
}

// ---------------------------------------------------------------- camera: 3/4 front, low, a slow push in; shakes on the shots
const CAMK = VERT ? { f0: 1470, f1: 1590, d: 640, h: 228, ty: 168, tx: 34 } : { f0: 1230, f1: 1340, d: 640, h: 232, ty: 205, tx: 18 };
const CAM_T = [[0, [6, 0]], [0.8, [6, 0]], [1.25, [15, 0], 'inOut'], [2.78, [15, 0]], [3.45, [-6, 86], 'inOut']];
const HITS = [[vOf(JAB.x), 2.0], [vOf(CROSS.x), 3.0], [vOf(HOOK.x), 3.6], [vOf(3.0), 1.4], [vOf(3.12), 1.0]];
function shakeAt(v) {
  let a = 0; for (const [t0, amp] of HITS) a += amp * decay(v, t0, 0.07);
  return [0.8 * noise1(v * 0.6, 1) + a * Math.sin(v * 47), 0.8 * noise1(v * 0.5, 2) + a * Math.sin(v * 39 + 2) * 0.8];
}
function camAt(v) {
  const A = aOf(v), t2 = track(A, CAM_T), u = v / DUR, sw = win(A, 2.45, 3.35, 0.3);
  // orbit from his front-right (the straight punches read across the frame) round toward his front (the hook, the roll)
  const phi = (lerp(45, 24, E.inOut(prog(A, 0.7, 1.75))) - 5 * E.inOut(prog(A, 2.0, A_END))) * D2R, dd = CAMK.d * (1 - 0.05 * E.sine(u));
  const tgt = [t2[0] + CAMK.tx * Math.sin(phi) / Math.sin(45 * D2R), CAMK.ty - 8 * sw, t2[1]];
  const pos = [tgt[0] + Math.cos(phi) * dd, CAMK.h - 10 * sw, tgt[2] - Math.sin(phi) * dd];
  const f = lerp(CAMK.f0, CAMK.f1, E.inOut(u)) * (1 - 0.04 * sw), sh = shakeAt(v);
  return makeCam({ pos, tgt, f, roll: 0.02 * sw, sx: sh[0], sy: sh[1] });
}

// ---------------------------------------------------------------- speed: smears behind the fists, a puff of air at each snap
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
const TRAIL_N = 10, TRAIL_DT = 0.0045;
function fistTrails(c, C, v) {
  const hist = [];
  for (let k = 0; k < TRAIL_N; k++) hist.push(boxerAt(aOf(Math.max(0, v - k * TRAIL_DT))));
  for (const s of ['L', 'R']) {
    const hp = hist.map(J => J['hand' + s]), sp = v3.len(v3.sub(hp[0], hp[2])) / (2 * TRAIL_DT);
    const a = 0.2 * clamp((sp - 700) / 1500); if (a < 0.01) continue;
    const pts = hp.map(p => proj(C, p)); if (pts.some(p => p[2] < C.near)) continue;
    const wid = pts.map((p, k) => C.f * RIG.HAND / p[2] * Math.pow(1 - k / TRAIL_N, 0.8));
    c.fillStyle = `rgba(0,0,0,${a.toFixed(3)})`; ribbon(c, pts, wid);
  }
}
const hookEndDir = (() => { const a = 12 * D2R; return v3.norm([-Math.sin(a), 0.05, -Math.cos(a)]); })();   // tangent of the arc, in world
const RINGS = [{ a: JAB.x - 0.012, s: 'L', dir: [1, 0, 0], k: 1 }, { a: CROSS.x - 0.012, s: 'R', dir: [1, 0, 0], k: 1.2 }, { a: HOOK.x - 0.015, s: 'L', dir: hookEndDir, k: 1.15 }];
for (const r of RINGS) r.c = boxerAt(r.a)['hand' + r.s];
function ring3(c, C, ctr, n, rad, lw, a) {
  const e1 = v3.norm(Math.abs(n[1]) < 0.9 ? v3.cross(n, [0, 1, 0]) : v3.cross(n, [1, 0, 0])), e2 = v3.cross(n, e1);
  const q = proj(C, ctr); if (q[2] < C.near) return;
  c.beginPath();
  for (let i = 0; i <= 40; i++) {
    const th = i / 40 * 2 * Math.PI, p = proj(C, v3.add(ctr, v3.add(v3.mul(e1, rad * Math.cos(th)), v3.mul(e2, rad * Math.sin(th)))));
    if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]);
  }
  c.strokeStyle = `rgba(0,0,0,${a.toFixed(3)})`; c.lineWidth = Math.max(0.4, C.f * lw / q[2]); c.stroke();
}
function airPuffs(c, C, A) {
  for (const r of RINGS) {
    for (const [lag, sz, al] of [[0, 1, 0.42], [0.035, 0.62, 0.3]]) {
      const age = A - r.a - lag, D = 0.2; if (age < 0 || age > D) continue;
      const u = age / D, e = E.out(u);
      ring3(c, C, v3.madd(r.c, r.dir, 10 + 34 * e), r.dir, (9 + 34 * e) * r.k * sz, 2.6 * (1 - u) + 0.4, al * Math.pow(1 - u, 1.4));
    }
  }
}

// ---------------------------------------------------------------- the shot he rolls under: a streak through where his head was
const HEAD0 = boxerAt(DODGE.slip).head;
const STREAK = { a0: 2.585, a1: 2.735 };
function streak(c, C, A) {
  const u = (A - STREAK.a0) / (STREAK.a1 - STREAK.a0); if (u < 0 || u > 1.9) return;
  const x0 = HEAD0[0] + 240, x1 = HEAD0[0] - 230, tip = lerp(x0, x1, clamp(u)), fade = 1 - clamp((u - 0.8) / 1.1);
  for (const [dy, dz, len, w, al] of [[0, 0, 200, 4.2, 0.55], [15, 10, 130, 2.6, 0.38], [-13, -8, 150, 2.8, 0.4], [6, -16, 90, 2, 0.3]]) {
    const head = Math.max(tip, x1), tail = Math.min(x0, tip + len * (0.4 + 0.6 * clamp(u * 3)));
    if (tail - head < 2) continue;
    const pts = [], wid = [];
    for (let i = 0; i <= 12; i++) {
      const k = i / 12, p = proj(C, [lerp(head, tail, k), HEAD0[1] + 4 + dy, HEAD0[2] + dz]);
      if (p[2] < C.near) return;
      pts.push(p); wid.push(C.f * w / p[2] * (1 - k) * 0.5);
    }
    c.fillStyle = `rgba(0,0,0,${(al * fade).toFixed(3)})`; ribbon(c, pts, wid);
  }
  if (u < 1.05) {   // the fist itself, a blur going past
    const p = proj(C, [Math.max(tip, x1), HEAD0[1] + 4, HEAD0[2]]); if (p[2] < C.near) return;
    const r = C.f * 11 / p[2], g = c.createRadialGradient(p[0], p[1], r * 0.2, p[0], p[1], r * 1.6);
    g.addColorStop(0, 'rgba(0,0,0,0.3)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; circ(c, p[0], p[1], r * 1.6); c.fill();
  }
}

// ---------------------------------------------------------------- a little dust where his feet land stepping out
const DUSTS = [STEPS[5], STEPS[6]].map((st, j) => ({ a: st.t1, x: st.to[0], z: st.to[1],
  ps: Array.from({ length: 9 }, (_, i) => ({ th: hash(i * 7.1 + j * 31) * 2 * Math.PI, sp: 0.6 + 0.6 * hash(i * 3.7 + j * 11), up: hash(i * 5.3 + j * 3) })) }));
function dust(c, C, A) {
  for (const d of DUSTS) {
    const age = A - d.a, D = 0.65; if (age < 0 || age > D) continue;
    const u = age / D, e = E.out(u);
    for (const p of d.ps) {
      const r = (8 + 46 * e) * p.sp, q = proj(C, [d.x + Math.cos(p.th) * r, 3 + 16 * e * p.up, d.z + Math.sin(p.th) * r * 0.8]);
      if (q[2] < C.near) continue;
      const rad = C.f * (5 + 15 * u) / q[2], al = 0.11 * Math.pow(1 - u, 1.6), g = c.createRadialGradient(q[0], q[1], 0, q[0], q[1], rad);
      g.addColorStop(0, `rgba(120,120,120,${al.toFixed(3)})`); g.addColorStop(1, 'rgba(120,120,120,0)');
      c.fillStyle = g; circ(c, q[0], q[1], rad); c.fill();
    }
  }
}

// ---------------------------------------------------------------- one picture
function drawScene(c, C, A, v) {
  c.setTransform(Q, 0, 0, Q, 0, 0); c.fillStyle = '#fff'; c.fillRect(0, 0, DW, DH);
  const J = boxerAt(A);
  bodyShadows(c, C, J);
  dust(c, C, A);
  fistTrails(c, C, v);
  streak(c, C, A);
  drawBody(c, C, J, {});
  airPuffs(c, C, A);
}
function drawLabel(c, v) {   // "BOXING TEST", bottom right (top right on the Short, clear of the Shorts buttons)
  const a = clamp((v - 0.15) / 0.35), s = 1 - Math.pow(1 - a, 3);
  c.save(); c.setTransform(Q, 0, 0, Q, 0, 0); c.globalAlpha = a;
  c.font = `800 ${VERT ? 50 : 54}px InterX, sans-serif`; c.textAlign = 'right'; c.textBaseline = 'alphabetic';
  const text = 'BOXING TEST', x = DW - (VERT ? 60 : 70) + (1 - s) * 40, y = VERT ? 300 : DH - 70, w = c.measureText(text).width;
  c.fillStyle = '#e53935'; c.fillRect(x - w - 28, y - (VERT ? 41 : 44), 9, VERT ? 46 : 50);
  c.fillStyle = '#0a0a0a'; c.fillText(text, x, y);
  c.restore();
}

// ---------------------------------------------------------------- a frame: motion-blurred subframes
window.renderFrame = f => {
  const v = f / FPS;
  for (let k = 0; k < NSUB; k++) {
    const vk = clamp(v + ((k + 0.5) / NSUB - 0.5) * SHUTTER / FPS, 0, DUR);
    drawScene(tctx, camAt(vk), aOf(vk), vk);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1 / (k + 1); ctx.drawImage(tmp, 0, 0);
  }
  ctx.globalAlpha = 1;
  drawLabel(ctx, v);
};
window.NFRAMES = Math.round(FPS * DUR);

// ---------------------------------------------------------------- timing for the soundtrack (node render.js events cues.json), in video seconds
const r3 = x => Math.round(x * 1000) / 1000;
const bounceLands = [];
for (let k = 0; k < 40; k++) { const A = (k + 0.5) / BOUNCE_HZ; if (A < A_END && idleW(A) > 0.5) bounceLands.push(r3(vOf(A))); }
window.CUES = {
  dur: DUR, fps: FPS,
  punches: [['jab', JAB], ['cross', CROSS], ['hook', HOOK]].map(([kind, p]) => ({ kind, start: r3(vOf(p.s || p.a0)), ext: r3(vOf(p.x)), back: r3(vOf(p.h)), home: r3(vOf(p.r)) })),
  steps: STEPS.map(st => ({ foot: st.foot, lift: r3(vOf(st.t0)), t: r3(vOf(st.t1)), force: st.force, pivot: !!st.pivot, drag: !!st.drag })),
  bounces: bounceLands,
  dodge: Object.fromEntries(Object.entries(DODGE).map(([k, a]) => [k, r3(vOf(a))])),
  streak: [r3(vOf(STREAK.a0)), r3(vOf(STREAK.a1))],
  slow: [r3(vOf(SLOW.a0)), r3(vOf(SLOW.a0 + SLOW.ramp)), r3(vOf(SLOW.a1 - SLOW.ramp)), r3(vOf(SLOW.a1))],
  taps: TAPS.map(a => r3(vOf(a))), aEnd: r3(A_END),
};
