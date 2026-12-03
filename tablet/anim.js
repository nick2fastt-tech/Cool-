'use strict';
/* "No WiFi" Short: 14 s vertical stickman animation. Design space 1080x1920, drawn at scale Q. */
const PRM = new URLSearchParams(location.search);
const Q = parseFloat(PRM.get('q') || '2'), NSUB = Math.max(1, parseInt(PRM.get('sub') || '4', 10));
const DW = 1080, DH = 1920, W = Math.round(DW * Q), H = Math.round(DH * Q), FPS = 60, DUR = 14, SHUTTER = 0.5;
const cv = document.getElementById('c'); cv.width = W; cv.height = H;
const ctx = cv.getContext('2d'), tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H;
const tctx = tmp.getContext('2d');
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k;
const prog = (t, a, b) => clamp((t - a) / (b - a));
const E = { inOut: x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2, out: x => 1 - Math.pow(1 - x, 3), in2: x => x * x,
  outBack: x => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }, sine: x => -(Math.cos(Math.PI * x) - 1) / 2, lin: x => x };
function track(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) { const a = keys[i], b = keys[i + 1]; if (t <= b[0]) { const p = E[b[2] || 'inOut'](clamp((t - a[0]) / (b[0] - a[0]))); return Array.isArray(a[1]) ? a[1].map((v, j) => v + (b[1][j] - v) * p) : a[1] + (b[1] - a[1]) * p; } }
  return keys[keys.length - 1][1];
}
const lp = (p, q, k) => [lerp(p[0], q[0], k), lerp(p[1], q[1], k)];
function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
function circ(c, x, y, r) { c.beginPath(); c.arc(x, y, Math.max(0.01, r), 0, 7); }
function ik(A, T, l1, l2, pole) {
  const dx = T[0] - A[0], dy = T[1] - A[1], d = Math.hypot(dx, dy) || 1e-6, dd = clamp(d, Math.abs(l1 - l2) + 0.5, l1 + l2 - 0.5);
  const ux = dx / d, uy = dy / d, ang = Math.acos(clamp((l1 * l1 + dd * dd - l2 * l2) / (2 * l1 * dd), -1, 1)), b = Math.atan2(uy, ux);
  const m1 = [A[0] + l1 * Math.cos(b + ang), A[1] + l1 * Math.sin(b + ang)], m2 = [A[0] + l1 * Math.cos(b - ang), A[1] + l1 * Math.sin(b - ang)];
  return { mid: ((m1[0] - A[0]) * pole[0] + (m1[1] - A[1]) * pole[1]) > ((m2[0] - A[0]) * pole[0] + (m2[1] - A[1]) * pole[1]) ? m1 : m2, end: [A[0] + ux * dd, A[1] + uy * dd] };
}

// ---------------------------------------------------------------- timing
const T_PLAY = 1.7, T_ERR = 3.0, T_YELL = 7.25, T_GRAB = 9.3, T_REL = 10.25, T_CRASH = 10.85;
const TAPS = [T_PLAY, 3.45, 3.85, 4.2];
{ let t = 4.75, dt = 0.3; while (t < 7.0) { TAPS.push(+t.toFixed(3)); t += dt; dt = Math.max(0.085, dt * 0.86); } }
const lastTap = t => { let l = -9; for (const x of TAPS) if (x <= t) l = x; return l; };
const S = 1.25;   // character scale
const TORSO = 150 * S, HR = 33 * S, UP = 86 * S, FO = 82 * S, TH = 96 * S, SH = 96 * S, LW = 15 * S;
const FLOOR = 1500, HIP = [520, FLOOR - 236];   // standing: hip just below full leg length so knees flex slightly
const TAB_W = 250, TAB_H = 170;

// ---------------------------------------------------------------- pose
function pose(t) {
  const shakeA = prog(t, 4.6, 5.2) * (1 - prog(t, 7.0, 7.15)) * 3 + (t > T_YELL && t < T_YELL + 1.3 ? 6 : 0);
  const jx = shakeA * Math.sin(t * 2 * Math.PI * 21), jy = shakeA * 0.6 * Math.sin(t * 2 * Math.PI * 27);
  const lean = track(t, [[0, 0.04], [1.0, 0.1], [4.6, 0.1], [5.0, 0.16], [7.1, 0.16], [7.25, -0.05, 'out'], [8.6, -0.02], [9.3, 0.08], [9.75, -0.25], [10.25, 0.32, 'out'], [10.8, 0.15], [11.6, 0.05], [12.6, -0.08], [14, -0.08]]);
  const hip = [HIP[0] + jx * 0.3, HIP[1] + jy * 0.3];
  const neck = [hip[0] + Math.sin(lean) * TORSO + jx, hip[1] - Math.cos(lean) * TORSO + jy];
  const sh = [lerp(hip[0], neck[0], 0.9), lerp(hip[1], neck[1], 0.9)];
  const tilt = track(t, [[0, 0], [1.2, 0.18], [4.6, 0.18], [7.1, 0.25], [7.25, -0.35, 'out'], [8.6, -0.15], [9.3, 0], [12.6, -0.25], [14, -0.25]]);
  const head = [neck[0] + Math.sin(lean - tilt * 0.5) * (HR + 6), neck[1] - Math.cos(lean - tilt * 0.5) * (HR + 6)];
  // tablet
  let tab = { x: neck[0] + 150, y: neck[1] + 110, a: -0.05, s: 1, vis: true };
  const g = E.inOut(prog(t, T_GRAB, T_GRAB + 0.3)), wind = E.inOut(prog(t, T_GRAB + 0.3, 9.95)), thr = E.out(prog(t, 9.95, T_REL));
  if (t > T_GRAB && t < T_REL) {
    const hold = [neck[0] + 150, neck[1] + 110], up = [neck[0] - 40, neck[1] - 170], fwd = [neck[0] + 230, neck[1] - 60];
    const p = t < 9.95 ? lp(hold, up, wind) : lp(up, fwd, thr);
    tab = { x: p[0], y: p[1], a: -0.05 - 0.9 * wind + 1.6 * thr, s: 1, vis: true };
  } else if (t >= T_REL) {
    const u = t - T_REL, p0 = [neck[0] + 230, neck[1] - 60];
    tab = { x: p0[0] + 2900 * u, y: p0[1] - 750 * u + 0.5 * 2600 * u * u, a: 0.75 + 15 * u, s: 1, vis: u < 0.6 };
  }
  // hands
  const rest = [neck[0] + 30, neck[1] + 150];
  let hn = [tab.x - 10, tab.y + TAB_H * 0.42], hf = [tab.x - TAB_W * 0.45, tab.y + 20];   // near hand under the tablet, far hand holding the left edge
  const lt = lastTap(t), tu = t - lt, hover = [tab.x + 70, tab.y + 150];
  const tapPt = lt === T_PLAY ? [tab.x, tab.y] : [tab.x + 20 + 30 * Math.sin(lt * 37), tab.y + 10 + 20 * Math.cos(lt * 23)];
  if (t > 1.2 && t < T_GRAB) {
    const dt = lt > 4.6 ? 0.04 : 0.09;
    const k = tu < dt ? E.out(tu / dt) : tu < dt * 2.2 ? 1 - E.inOut((tu - dt) / (dt * 1.2)) : 0;
    hn = lp(hover, tapPt, k);
  }
  if (t > T_GRAB && t < T_REL + 0.25) { hn = [tab.x + TAB_W * 0.42, tab.y]; hf = [tab.x - TAB_W * 0.42, tab.y]; }
  if (t >= T_REL + 0.25) {
    const k = E.inOut(prog(t, T_REL + 0.25, 11.1));
    const fol = [neck[0] + 200, neck[1] + 40];
    hn = lp(fol, rest, k); hf = lp([neck[0] + 160, neck[1] + 20], [neck[0] + 10, neck[1] + 150], k);
    const clap = t > 11.45 && t < 12.3;   // dusting hands
    if (clap) { const ph = Math.abs(Math.sin((t - 11.45) * Math.PI * 4.1)); hn = [neck[0] + 95 + 22 * ph, neck[1] + 95]; hf = [neck[0] + 95 - 22 * ph, neck[1] + 100]; }
    const relax = E.inOut(prog(t, 12.4, 13.1));   // hands behind head
    if (relax > 0) { hn = lp(hn, [head[0] - 30, head[1] + 8], relax); hf = lp(hf, [head[0] - 38, head[1] - 4], relax); }
  }
  if (t < 1.2) { hn = lp(hn, [tab.x + 30, tab.y + 95], 1); }
  const mouth = t >= T_YELL && t < T_YELL + 1.26 ? YELL_MOUTH[Math.min(YELL_MOUTH.length - 1, Math.floor((t - T_YELL) * 100))] : 0;
  return { hip, neck, sh, head, lean, tilt, tab, hn, hf, mouth, tapping: t > 1.2 && t < T_GRAB, anger: prog(t, 4.8, 5.1) * (1 - prog(t, 10.6, 11)) };
}

// ---------------------------------------------------------------- drawing
function drawRoom(c) { c.fillStyle = '#ffffff'; c.fillRect(-2000, -2000, 6000, 6000); }   // plain white
function softShadow(c, x, y, rx, ry, a) { c.save(); c.translate(x, y); c.scale(1, ry / rx); const g = c.createRadialGradient(0, 0, 0, 0, 0, rx); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; circ(c, 0, 0, rx); c.fill(); c.restore(); }
function drawScreen(c, w, h, t) {
  c.save(); rr(c, -w / 2, -h / 2, w, h, 6); c.clip();
  // thumbnail
  const g = c.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, '#7cc6ff'); g.addColorStop(0.6, '#c9ecff'); g.addColorStop(0.61, '#69c06b'); g.addColorStop(1, '#3f9a46');
  c.fillStyle = g; c.fillRect(-w / 2, -h / 2, w, h);
  c.fillStyle = '#ffe066'; circ(c, w * 0.3, -h * 0.25, h * 0.12); c.fill();
  c.fillStyle = '#4daa52'; c.beginPath(); c.ellipse(-w * 0.2, h * 0.15, w * 0.4, h * 0.18, 0, 0, 7); c.fill();
  c.fillStyle = '#fff'; c.font = `800 ${h * 0.1}px InterX, sans-serif`; c.textAlign = 'left'; c.fillText('Funniest Moments 2026', -w / 2 + 10, -h / 2 + h * 0.14);
  const loading = t >= T_PLAY && t < T_ERR, err = t >= T_ERR;
  if (!loading && !err) {
    c.fillStyle = 'rgba(0,0,0,0.55)'; circ(c, 0, 0, h * 0.18); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-h * 0.06, -h * 0.1); c.lineTo(h * 0.11, 0); c.lineTo(-h * 0.06, h * 0.1); c.closePath(); c.fill();
  } else {
    c.fillStyle = `rgba(0,0,0,${err ? 0.72 : 0.45})`; c.fillRect(-w / 2, -h / 2, w, h);
    if (loading) { c.strokeStyle = '#fff'; c.lineWidth = h * 0.03; c.lineCap = 'round'; c.beginPath(); c.arc(0, 0, h * 0.12, t * 7, t * 7 + 4.2); c.stroke(); }
    else {
      const pop = E.outBack(prog(t, T_ERR, T_ERR + 0.25)), tu = t - lastTap(t), wob = tu < 0.25 && lastTap(t) > T_ERR ? Math.sin(tu * 60) * (1 - tu / 0.25) * 0.15 : 0;
      c.save(); c.translate(0, -h * 0.06); c.scale(pop, pop); c.rotate(wob);
      c.strokeStyle = '#fff'; c.lineWidth = h * 0.035; c.lineCap = 'round';
      for (const r of [0.08, 0.15, 0.22]) { c.beginPath(); c.arc(0, h * 0.1, h * r, -Math.PI * 0.75, -Math.PI * 0.25); c.stroke(); }
      c.fillStyle = '#fff'; circ(c, 0, h * 0.1, h * 0.025); c.fill();
      c.strokeStyle = '#ff4d4d'; c.lineWidth = h * 0.04; c.beginPath(); c.moveTo(-h * 0.2, -h * 0.13); c.lineTo(h * 0.2, h * 0.16); c.stroke();
      c.restore();
      c.globalAlpha = pop > 0.5 ? 1 : 0; c.fillStyle = '#fff'; c.font = `700 ${h * 0.085}px InterX, sans-serif`; c.textAlign = 'center';
      c.fillText('No internet connection', 0, h * 0.25); c.fillStyle = '#9fd0ff'; c.font = `700 ${h * 0.07}px InterX, sans-serif`; c.fillText('Tap to retry', 0, h * 0.37); c.globalAlpha = 1;
    }
  }
  c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(-w / 2, h / 2 - 6, w, 4); c.fillStyle = '#e53935'; c.fillRect(-w / 2, h / 2 - 6, w * 0.02, 4);
  c.restore();
}
function drawTablet(c, P, t) {
  const T = P.tab; if (!T.vis) return;
  c.save(); c.translate(T.x, T.y); c.rotate(T.a); c.scale(T.s, T.s);
  rr(c, -TAB_W / 2 - 12, -TAB_H / 2 - 12, TAB_W + 24, TAB_H + 24, 20); c.fillStyle = '#1b1c1f'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#4a4c52'; c.stroke();
  drawScreen(c, TAB_W, TAB_H, t);
  const lt = lastTap(t), tu = t - lt;   // touch ripple
  if (lt > 1.2 && tu < 0.35 && t < T_GRAB) { const p = lt === T_PLAY ? [0, 0] : [20 + 30 * Math.sin(lt * 37), 10 + 20 * Math.cos(lt * 23)]; c.strokeStyle = `rgba(255,255,255,${0.8 * (1 - tu / 0.35)})`; c.lineWidth = 3; circ(c, p[0], p[1], 8 + 60 * tu); c.stroke(); }
  c.fillStyle = 'rgba(255,255,255,0.06)'; c.beginPath(); c.moveTo(-TAB_W / 2, -TAB_H / 2); c.lineTo(TAB_W * 0.1, -TAB_H / 2); c.lineTo(-TAB_W * 0.2, TAB_H / 2); c.lineTo(-TAB_W / 2, TAB_H / 2); c.closePath(); c.fill();
  c.restore();
}
function limb(c, a, m, e, col) { c.strokeStyle = col; c.lineWidth = LW; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(m[0], m[1]); c.lineTo(e[0], e[1]); c.stroke(); }
function drawMan(c, P, t, layer) {
  c.lineCap = 'round'; c.lineJoin = 'round';
  const step = E.inOut(prog(t, 9.55, 9.95));   // front foot steps forward into the throw
  const footN = [HIP[0] + 28 + 70 * step, FLOOR - LW / 2 - 18 * Math.sin(Math.PI * step)], footF = [HIP[0] - 30, FLOOR - LW / 2];
  const legN = ik(P.hip, footN, TH, SH, [1, 0]), legF = ik(P.hip, footF, TH, SH, [1, 0]), knee = legN.mid;
  if (layer === 'back') {
    limb(c, P.hip, legF.mid, legF.end, '#202020');
    const af = ik(P.sh, P.hf, UP, FO, [-0.3, 1]); limb(c, P.sh, af.mid, af.end, '#202020'); c.fillStyle = '#202020'; circ(c, af.end[0], af.end[1], LW * 0.6); c.fill();
    c.strokeStyle = '#0a0a0a'; c.lineWidth = LW * 1.05; c.beginPath(); c.moveTo(P.hip[0], P.hip[1]); c.lineTo(P.neck[0], P.neck[1]); c.stroke();
    c.fillStyle = '#0a0a0a'; circ(c, P.head[0], P.head[1], HR); c.fill();
    drawMouth(c, P); drawAnger(c, P, t);
    limb(c, P.hip, knee, legN.end, '#0a0a0a');
    const an = ik(P.sh, P.hn, UP, FO, P.tapping ? [1, 1.4] : [-0.3, 1]); c.strokeStyle = '#0a0a0a'; c.lineWidth = LW; c.beginPath(); c.moveTo(P.sh[0], P.sh[1]); c.lineTo(an.mid[0], an.mid[1]); c.stroke();   // upper arm behind the tablet
  } else {   // forearm and hand in front of the tablet
    const an = ik(P.sh, P.hn, UP, FO, P.tapping ? [1, 1.4] : [-0.3, 1]); c.strokeStyle = '#0a0a0a'; c.lineWidth = LW; c.beginPath(); c.moveTo(an.mid[0], an.mid[1]); c.lineTo(an.end[0], an.end[1]); c.stroke(); c.fillStyle = '#0a0a0a'; circ(c, an.end[0], an.end[1], LW * 0.6); c.fill(); circ(c, an.mid[0], an.mid[1], LW * 0.5); c.fill();
  }
}
function drawMouth(c, P) {
  const m = P.mouth, a = P.lean - P.tilt * 0.5, cx = P.head[0] + Math.cos(a) * HR * 0.6 - Math.sin(a) * HR * 0.35, cy = P.head[1] + Math.sin(a) * HR * 0.6 + Math.cos(a) * HR * 0.35;
  c.save(); c.translate(cx, cy); c.rotate(a);
  if (m < 0.06) { c.strokeStyle = 'rgba(200,200,200,0.9)'; c.lineWidth = HR * 0.07; c.beginPath(); c.moveTo(-HR * 0.2, 0); c.lineTo(HR * 0.2, P.anger > 0.5 ? HR * 0.05 : -HR * 0.03); c.stroke(); }
  else { const rx = HR * 0.3 * (1 + 0.3 * m), ry = HR * (0.06 + 0.42 * m); c.beginPath(); c.ellipse(0, ry * 0.25, rx, ry, 0, 0, 7); c.fillStyle = '#4a0a0d'; c.fill(); c.save(); c.clip(); c.fillStyle = '#f4f1ea'; c.fillRect(-rx, ry * 0.25 - ry, rx * 2, ry * 0.3); c.fillStyle = '#c4545a'; c.beginPath(); c.ellipse(0, ry, rx * 0.6, ry * 0.4, 0, 0, 7); c.fill(); c.restore(); c.lineWidth = HR * 0.06; c.strokeStyle = 'rgba(235,235,235,0.95)'; c.beginPath(); c.ellipse(0, ry * 0.25, rx, ry, 0, 0, 7); c.stroke(); }
  c.restore();
}
function drawAnger(c, P, t) {
  const s = E.outBack(clamp(P.anger)) * (1 + 0.12 * Math.sin(t * 18)); if (s < 0.02) return;
  c.save(); c.translate(P.head[0] - HR * 0.6, P.head[1] - HR * 1.1); c.scale(s * 1.3, s * 1.3); c.rotate(0.3); c.strokeStyle = '#e53935'; c.lineWidth = 5; c.lineCap = 'round';
  for (let i = 0; i < 4; i++) { c.save(); c.rotate(i * Math.PI / 2); c.beginPath(); c.moveTo(4, -15); c.quadraticCurveTo(4, -4, 15, -4); c.stroke(); c.restore(); }
  c.restore();
}
const SHARDS = Array.from({ length: 22 }, (_, i) => ({ vx: -(250 + (i * 97) % 380), vy: -(380 + (i * 131) % 420), r: 10 + (i * 7) % 14, sp: (i % 2 ? 1 : -1) * (6 + i % 5), y0: 980 + (i * 53) % 260 }));
function drawCrashBits(c, t) {
  const u = t - T_CRASH - 0.05; if (u < 0) return;
  for (const s of SHARDS) {
    let x = 1180 + s.vx * u, y = s.y0 + s.vy * u + 0.5 * 2600 * u * u; if (y > FLOOR - 4) { y = FLOOR - 4; x = 1180 + s.vx * Math.min(u, 0.5); }
    c.save(); c.translate(x, y); c.rotate(s.sp * Math.min(u, 0.8)); c.fillStyle = 'rgba(190,215,235,0.9)'; c.strokeStyle = '#6f8aa0'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(-s.r, -s.r * 0.5); c.lineTo(s.r * 0.8, -s.r); c.lineTo(s.r * 0.4, s.r); c.closePath(); c.fill(); c.stroke(); c.restore();
  }
  for (let i = 0; i < 6; i++) { const k = clamp(u / 0.9), x = 1150 - i * 18 - 80 * k, y = 1100 + i * 60 - 40 * k; const g = c.createRadialGradient(x, y, 0, x, y, 40 + 90 * k); g.addColorStop(0, `rgba(170,165,155,${0.35 * (1 - k)})`); g.addColorStop(1, 'rgba(170,165,155,0)'); c.fillStyle = g; circ(c, x, y, 40 + 90 * k); c.fill(); }
}
// ---------------------------------------------------------------- camera & shots
const SHOTS = [
  { t0: 0, t1: 1.2, cam: (t, P) => [lerp(580, 610, t / 1.2), 1255, lerp(1.85, 2.05, E.sine(t / 1.2))] },
  { t0: 1.2, t1: 4.6, cam: (t, P) => [P.tab.x + 5, P.tab.y + 40, lerp(3.6, 3.8, prog(t, 1.2, 4.6))] },
  { t0: 4.6, t1: 7.1, cam: (t, P) => [lerp(P.neck[0] + 70, P.neck[0] + 80, prog(t, 4.6, 7.1)), P.neck[1] + 60, lerp(1.9, 2.3, E.sine(prog(t, 4.6, 7.1)))] },
  { t0: 7.1, t1: 9.2, cam: (t, P) => [P.head[0] + 20, P.head[1] + 120, lerp(2.6, 3.0, E.out(prog(t, T_YELL, 8.6)))] },
  { t0: 9.2, t1: 11.2, cam: (t, P) => [650, 1215, 1.55] },
  { t0: 11.2, t1: 14.01, cam: (t, P) => [lerp(620, 590, prog(t, 11.2, 14)), 1250, lerp(1.8, 1.95, E.sine(prog(t, 11.2, 14)))] },
];
const SHAKES = [[T_YELL, 14, 0.5], [T_CRASH, 16, 0.25], [T_PLAY, 1.2, 0.05]];
function camShake(t) { let a = 0; for (const [t0, amp, d] of SHAKES) { const u = t - t0; if (u >= 0 && u < 1.5) a += amp * Math.exp(-u / d) * (1 - Math.exp(-u / 0.01)); } a += prog(t, 4.8, 7.0) * (1 - prog(t, 7.0, 7.1)) * 3; return a; }
function drawScene(c, t, shot) {
  const P = pose(t), [cx, cy, z] = shot.cam(t, P), a = camShake(t);
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  c.setTransform(Q * z, 0, 0, Q * z, W / 2 - (cx + a * Math.sin(t * 91)) * Q * z, H / 2 - (cy + a * Math.sin(t * 77 + 1)) * Q * z);
  drawRoom(c);
  softShadow(c, HIP[0] + 10, FLOOR + 3, 85, 8, 0.16);
  drawMan(c, P, t, 'back');
  drawTablet(c, P, t);
  drawMan(c, P, t, 'front');
  drawCrashBits(c, t);
}
window.renderFrame = f => {
  const t = f / FPS, shot = SHOTS.find(s => t >= s.t0 && t < s.t1) || SHOTS[SHOTS.length - 1];
  for (let k = 0; k < NSUB; k++) {
    const tk = Math.min(shot.t1 - 1e-4, Math.max(shot.t0, t + ((k + 0.5) / NSUB - 0.5) * SHUTTER / FPS));
    drawScene(tctx, tk, shot); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1 / (k + 1); ctx.drawImage(tmp, 0, 0);
  }
  ctx.globalAlpha = 1;
};
window.NFRAMES = FPS * DUR;
window.CUES = { taps: TAPS, T_PLAY, T_ERR, T_YELL, T_GRAB, T_REL, T_CRASH };
