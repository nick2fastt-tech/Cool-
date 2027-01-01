'use strict';
/* Draws the fight and pipes raw frames to ffmpeg.
     node render.js video OUT.mp4 START END [--v] [--q=2]     a chunk of frames (9:16 with --v)
     node render.js stills OUTDIR SEC,SEC,... [--v] [--q=0.5]
     node render.js cues cues.json                              event times for audio.py
   Needs @napi-rs/canvas (npm i @napi-rs/canvas). */
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const { createCanvas, GlobalFonts } = require(process.env.CANVAS_MOD || '@napi-rs/canvas');
const { clamp, lerp, E, hash, noise1, HR } = require('./engine');
const { R, B, W, ev, shots, END, DUR, sections } = require('./fight');
GlobalFonts.registerFromPath(path.join(__dirname, '../zombieshort/LuckiestGuy.ttf'), 'Lucky');
const args = process.argv.slice(2), flag = n => args.find(a => a.startsWith('--' + n)), pos = args.filter(a => !a.startsWith('--'));
const VERT = !!flag('v'), Q = +((flag('q=') || '--q=2').split('=')[1]), FPS = 60, CREDITS = 6;
const DW = VERT ? 1080 : 1920, DH = VERT ? 1920 : 1080, PW = Math.round(DW * Q), PH = Math.round(DH * Q);
const TOTAL = Math.round((DUR + CREDITS) * FPS), FIGHT = Math.round(DUR * FPS);
const F = { R, B }, INK = '#0b0b0d', hits = ev.filter(e => e.type === 'hit');

if (pos[0] === 'cues') { fs.writeFileSync(pos[1], JSON.stringify({ dur: DUR, total: TOTAL / FPS, sections, slows: W.slows.map(s => [W.vOf(s.a), W.vOf(s.b), s.k]), ev: ev.map(({ t, pt, ...e }) => ({ ...e, x: pt ? pt[0] : 0 })) })); process.exit(0); }
const cv = createCanvas(PW, PH), c = cv.getContext('2d');

// ---------------------------------------------------------------- camera + scarf physics, stepped once per frame
const cam = { x: 0, y: -100, z: 1, r: 0 }; let si = -1;
const mkTail = (n, len) => ({ n, len, p: null });
const tails = { R: [mkTail(7, 9), mkTail(6, 9)], B: [mkTail(9, 10.5), mkTail(7, 10)] };
const anchor = (k, i, s) => k === 'R' ? [s.head[0] - s.sg * Math.cos(s.ha) * HR * .95 - Math.sin(s.ha) * 0, s.head[1] - Math.sin(s.ha) * HR * .95 - 4 + i * 3]
  : [s.chest[0] - s.sg * 4, s.chest[1] - 3 + i * 3];
let lastA = 0;
function step(fi) {
  const V = fi / FPS, A = W.aOf(V), dt = 1 / FPS;
  // camera
  let i = si; while (i + 1 < shots.length && shots[i + 1].v <= V + 1e-6) i++;
  const cut = i !== si && shots[i].cut || fi === 0; si = Math.max(0, i); const s = shots[si], a = R.body(A), b = B.body(A);
  let x, y, z;
  if (s.mode === 'both') {
    const dx = Math.abs(a.hip[0] - b.hip[0]), dy = Math.abs(a.hip[1] - b.hip[1]);
    z = Math.min(DW / (dx + (VERT ? 210 : 430)), DH / (dy + (VERT ? 620 : 330)), VERT ? 2.9 : 2.75) * (VERT ? Math.min(s.z, 1.22) : s.z);
    x = (a.hip[0] + b.hip[0]) / 2; y = (a.hip[1] + b.hip[1]) / 2 - 22;
  } else if (s.mode === 'pt') { [x, y] = s.pt; z = s.zoom * (VERT ? .8 : 1); }
  else { const q = F[s.mode].skel(A, V)[s.part]; x = q[0]; y = q[1]; z = s.zoom * (VERT && s.zoom < 3 ? 1.1 : 1); }
  x += s.off[0]; y += s.off[1]; z *= 1 + (s.push || 0) * (V - s.v);
  const k = cut ? 1 : 1 - Math.exp(-s.k * dt); cam.x = lerp(cam.x, x, k); cam.y = lerp(cam.y, y, k); cam.z = Math.exp(lerp(Math.log(cam.z), Math.log(z), k)); cam.r = lerp(cam.r, s.roll, k);
  // tails: verlet on action time, plus a breeze
  const dA = Math.max(0, A - lastA), ns = Math.max(1, Math.ceil(dA / .004)), h = dA / ns;
  for (const key of ['R', 'B']) tails[key].forEach((T, ti) => {
    if (!T.p) { const q = anchor(key, ti, F[key].skel(0)); T.p = Array.from({ length: T.n }, (_, j) => [q[0] - F[key].cur.dir * 0 + (key === 'R' ? -1 : 1) * j * T.len * .8, q[1] + j * 3, 0, 0]); }
    for (let q = 1; q <= ns && h > 0; q++) {
      const t = lastA + h * q, an = anchor(key, ti, F[key].body(t).s !== undefined ? { ...F[key].body(t), sg: F[key].body(t).dir < 0 ? -1 : 1 } : 0), P = T.p, sg = F[key].body(t).dir < 0 ? -1 : 1;
      P[0][0] = an[0]; P[0][1] = an[1];
      for (let j = 1; j < T.n; j++) {
        const p = P[j], wind = -sg * 560 + 420 * noise1(t * 3.4 + j * .5, ti + (key === 'R' ? 0 : 5)), up = 330 * noise1(t * 4.3 - j * .7, ti + 9), dr = Math.exp(-5.5 * h);
        const ox = p[0], oy = p[1]; p[2] = (p[2] + wind * h) * dr; p[3] = (p[3] + (620 + up * 1.5 - 260) * h) * dr; p[0] += p[2] * h; p[1] += p[3] * h;
        const o = P[j - 1]; let dx = p[0] - o[0], dy = p[1] - o[1], d = Math.hypot(dx, dy) || 1; if (d > T.len) { p[0] = o[0] + dx / d * T.len; p[1] = o[1] + dy / d * T.len; }
        if (p[1] > 4) p[1] = 4; p[2] = (p[0] - ox) / h; p[3] = (p[1] - oy) / h;
      }
    }
  });
  lastA = A; return { V, A };
}

// ---------------------------------------------------------------- drawing helpers
const poly = pts => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); };
const line = (pts, w, col) => { poly(pts); c.lineWidth = w; c.strokeStyle = col; c.stroke(); };
const dot = (x, y, r, col) => { c.beginPath(); c.arc(x, y, Math.max(.01, r), 0, 7); c.fillStyle = col; c.fill(); };
const ageOf = (e, V, A) => .6 * (A - e.t) + .4 * (V - e.v0);

function limbs(s, col, extra = 0, tint) {
  c.lineCap = c.lineJoin = 'round'; c.strokeStyle = c.fillStyle = col;
  const SW = 11.5 + extra, leg = (kn, ft) => {
    const gr = clamp(1 - (-ft[1] - 2) / 14), sh = Math.atan2(ft[1] - kn[1], ft[0] - kn[0]), ta = sh - s.sg * 1.45, tx = lerp(Math.cos(ta), s.sg, gr), ty = lerp(Math.sin(ta), 0, gr);
    line([s.hip, kn, ft, [ft[0] + tx * 12, ft[1] + ty * 12]], SW, col);
  };
  const arm = (el, ha, g) => { line([s.sh, el, ha], SW - 1.5, col); dot(ha[0], ha[1], lerp(5.5, 9, g) + extra / 2, col); };
  leg(s.knB, s.ftB); arm(s.elB, s.haB, s.grip); leg(s.knF, s.ftF);
  c.beginPath(); c.moveTo(...s.hip); c.quadraticCurveTo(2 * s.mid[0] - (s.hip[0] + s.chest[0]) / 2, 2 * s.mid[1] - (s.hip[1] + s.chest[1]) / 2, ...s.chest); c.lineTo(lerp(s.chest[0], s.head[0], .6), lerp(s.chest[1], s.head[1], .6)); c.lineWidth = SW + 1; c.strokeStyle = col; c.stroke();
  dot(s.head[0], s.head[1], HR + extra / 2, col); arm(s.elF, s.haF, s.grip);
}
function fingers(s, ha, el) {
  const a = Math.atan2(ha[1] - el[1], ha[0] - el[0]), g = s.grip; c.lineCap = 'round';
  if (g < .97) for (let i = -1.5; i <= 1.5; i++) { const b = a + i * .3 * (1 - g * .5), l = 8 + 11 * (1 - g); line([[ha[0] + Math.cos(b) * 3, ha[1] + Math.sin(b) * 3], [ha[0] + Math.cos(b) * l, ha[1] + Math.sin(b) * l]], 3.6, INK); }
  else if (cam.z > 2.9) for (let i = -1; i <= 1; i++) { const nx = -Math.sin(a), ny = Math.cos(a), px = ha[0] + nx * i * 3.6 + Math.cos(a) * 3, py = ha[1] + ny * i * 3.6 + Math.sin(a) * 3; line([[px, py], [px + Math.cos(a) * 4.6, py + Math.sin(a) * 4.6]], .8, '#8a8a92'); }
}
function band(key, s) {
  const col = F[key].color;
  if (key === 'R') {
    const ux = Math.cos(s.ha), uy = Math.sin(s.ha), g = s.sg; c.save(); c.beginPath(); c.arc(s.head[0], s.head[1], HR + .6, 0, 7); c.clip();
    const P = (x, y) => [s.head[0] + g * (ux * x - uy * y), s.head[1] + uy * x + ux * y]; line([P(-24, -5), P(0, -7), P(24, -9)], 6.5, col); c.restore();
  } else { const k = .24, q = [lerp(s.chest[0], s.head[0], k), lerp(s.chest[1], s.head[1], k)], a = Math.atan2(s.head[1] - s.chest[1], s.head[0] - s.chest[0]) + Math.PI / 2; line([[q[0] - Math.cos(a) * 7, q[1] - Math.sin(a) * 7], [q[0] + Math.cos(a) * 7, q[1] + Math.sin(a) * 7]], 9, col); }
}
function drawTails(key) {
  tails[key].forEach(T => { const P = T.p; c.beginPath(); const w = key === 'R' ? 3 : 4.4, L = [], Rr = [];
    for (let j = 0; j < T.n; j++) { const a = P[Math.max(0, j - 1)], b = P[Math.min(T.n - 1, j + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / d, ny = (b[0] - a[0]) / d, ww = w * (.7 + .5 * j / T.n); L.push([P[j][0] + nx * ww, P[j][1] + ny * ww]); Rr.unshift([P[j][0] - nx * ww, P[j][1] - ny * ww]); }
    const pts = [...L, ...Rr]; c.moveTo(...pts[0]); for (let j = 1; j < pts.length; j++) { const m = [(pts[j - 1][0] + pts[j][0]) / 2, (pts[j - 1][1] + pts[j][1]) / 2]; c.quadraticCurveTo(pts[j - 1][0], pts[j - 1][1], ...m); } c.lineTo(...pts[pts.length - 1]); c.closePath(); c.fillStyle = F[key].color; c.fill(); });
}
function aura(key, s, a, V) {
  const col = F[key].color, spine = [s.ftF, s.ftB, s.knF, s.knB, s.hip, s.mid, s.chest, s.head, s.haF, s.elF, s.haB, s.elB, s.haB, s.head];
  for (const [al, sc] of [[.2, 1.7], [.45, 1.05]]) {
    c.globalAlpha = al * Math.min(1, a * 1.5); c.fillStyle = col; c.beginPath();
    spine.forEach((p, i) => { for (let q = 0; q < 2; q++) {
      const ph = (V * 2.6 + hash(i * 7 + q * 31)) % 1, w = (15 + 7 * hash(i + q)) * sc * a * Math.sin(Math.PI * (1 - ph) ** .7 * .98 + .03), x = p[0] + 9 * noise1(V * 8, i + q * 9) * sc, y = p[1] - ph * 34 * sc, hh = (44 + 40 * hash(i * 3 + q)) * sc * a * (1 - ph * .4);
      const sw = 9 * noise1(V * 11, i * 2 + q); c.moveTo(x - w, y); c.quadraticCurveTo(x - w * .7, y + w * 1.1, x, y + w); c.quadraticCurveTo(x + w * .7, y + w * 1.1, x + w, y); c.quadraticCurveTo(x + w * .8, y - hh * .45, x + sw, y - hh); c.quadraticCurveTo(x - w * .8, y - hh * .4, x - w, y);
    } }); c.fill();
  }
  c.globalAlpha = 1;
}
function smear(key, h, V, A, s) {
  const N = 9, span = .05, P = []; for (let i = 0; i < N; i++) P.push(F[key].skel(Math.max(0, A - span * i / (N - 1)), V)[h]);
  let L = 0; for (let i = 1; i < N; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
  if (L < 46) return; const k = clamp((L - 46) / 70), a = [], b = [];
  for (let i = 0; i < N; i++) { const p = P[Math.max(0, i - 1)], q = P[Math.min(N - 1, i + 1)], d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, w = 9.5 * (1 - i / (N - 1)) ** .8, nx = -(q[1] - p[1]) / d * w, ny = (q[0] - p[0]) / d * w; a.push([P[i][0] + nx, P[i][1] + ny]); b.unshift([P[i][0] - nx, P[i][1] - ny]); }
  c.globalAlpha = .85 * k; poly([...a, ...b]); c.closePath(); c.fillStyle = F[key].color; c.fill(); c.globalAlpha = 1;
}
function fighter(key, V, A) {
  const f = F[key], s = f.skel(A, V), n = q => f.num(q, A); s.grip = n('grip');
  const on = hits.find(e => e.on === key && V >= e.v0 && V < e.v + .03); if (on) { const j = (Math.floor(V * 60) % 2 ? 1 : -1) * Math.min(7, 2.2 * on.p); c.save(); c.translate(j, 0); }
  const gh = n('gh'), p0 = f.body(Math.max(0, A - .03)).hip, sp = Math.hypot(s.hip[0] - p0[0], s.hip[1] - p0[1]) / .03;
  if (gh > .3 || sp > 1150) for (let i = 4; i >= 1; i--) { const g = f.skel(Math.max(0, A - i * .022), V); g.grip = 1; if (Math.hypot(g.hip[0] - s.hip[0], g.hip[1] - s.hip[1]) < 10 * i) continue; c.globalAlpha = .34 - i * .065; limbs(g, f.color); } c.globalAlpha = 1;
  if (sp > 750) { const vx = (s.hip[0] - p0[0]) / .03 / sp, vy = (s.hip[1] - p0[1]) / .03 / sp, fr = Math.floor(V * 30); c.lineCap = 'round';
    for (let i = 0; i < 9; i++) { const o = (hash(fr * 3 + i) - .5) * 190, b = 40 + 150 * hash(fr + i * 5), l = Math.min(330, sp * .1) * (.4 + hash(i + fr * 7)); const x = s.chest[0] - vx * b - vy * o, y = Math.min(0, s.chest[1] + 20 - vy * b + vx * o); line([[x, y], [x - vx * l, Math.min(2, y - vy * l)]], 1.2 + 2 * hash(i * 9 + fr), i % 3 ? '#55555c' : f.color); } }
  const au = n('aura');
  drawTails(key); limbs(s, '#fff', 7);                                         // white halo keeps overlapping bodies readable
  const fl = n('flur'); if (fl > .2) { const fr = Math.floor(V * 30); for (let i = 0; i < 7; i++) { const l = 26 + 56 * hash(fr * 13 + i * 3 + (key === 'R' ? 0 : 50)), y = (hash(fr * 7 + i * 11) - .5) * 70, hx = s.sh[0] + s.sg * l, hy = s.sh[1] - 8 + y; c.globalAlpha = i < 3 ? .75 : .3; const col = i < 3 ? INK : f.color; line([s.sh, [s.sh[0] + s.sg * l * .45, s.sh[1] + 12 + y * .3], [hx, hy]], 8, col); dot(hx, hy, 9, col); } c.globalAlpha = 1; }
  smear(key, 'haB', V, A, s); limbs(s, INK); smear(key, 'haF', V, A, s); fingers(s, s.haF, s.elF); fingers(s, s.haB, s.elB); dot(...s.haF, lerp(5.5, 9, s.grip), INK); if (s.grip > .97) fingers(s, s.haF, s.elF);
  band(key, s);
  if (au > .3) { const gl = c.createRadialGradient(...s.haB, 2, ...s.haB, 34); gl.addColorStop(0, '#fff'); gl.addColorStop(.3, f.color); gl.addColorStop(1, f.color + '00'); c.globalAlpha = au * (.7 + .25 * Math.sin(V * 50)); c.fillStyle = gl; c.beginPath(); c.arc(...s.haB, 34, 0, 7); c.fill(); c.globalAlpha = 1; dot(...s.haB, 8, INK); }
  if (on) c.restore();
}

// ---------------------------------------------------------------- world effects
function zig(x0, y0, x1, y1, n, j, seed) { const P = []; for (let i = 0; i <= n; i++) { const k = i / n, o = i % n ? (hash(seed + i * 3.7) - .5) * j : 0, d = Math.hypot(x1 - x0, y1 - y0) || 1; P.push([lerp(x0, x1, k) - (y1 - y0) / d * o, lerp(y0, y1, k) + (x1 - x0) / d * o]); } return P; }
function under(V, A) {
  for (const e of ev) {
    if (V < e.v0) break; const a = ageOf(e, V, A), id = e.id * 17;
    if (e.type === 'crack') { const g = E.out(clamp(a / .1 + .25)), n = Math.round(5 + 3 * e.p); c.lineCap = 'round'; c.lineJoin = 'miter';
      for (let i = 0; i < n; i++) { const an = Math.PI * (.06 + .88 * (i + .5 * hash(id + i)) / n), l = (60 + 75 * hash(id + i * 3)) * e.p * g * (.55 + .45 * Math.abs(Math.cos(an))), x1 = e.x + Math.cos(an) * l * 1.5, y1 = 7 + Math.sin(an) * l * .5, P = zig(e.x, 7, x1, y1, 6, 16, id + i * 9); for (let j = 0; j < 6; j++) line([P[j], P[j + 1]], (1 - j / 6) * 3.4 * Math.sqrt(e.p) + .6, '#2a2a30'); if (l > 60) { const m = P[3]; line(zig(m[0], m[1], m[0] + 26 * e.p * (hash(id + i) - .3), m[1] + 16 * e.p, 3, 8, id + i), 1.4, '#2a2a30'); } }
      if (e.p > 1) for (let i = 0; i < 6; i++) { const sx = (i - 2.5) * 22 * e.p + 8 * hash(id + i), h = (22 - Math.abs(i - 2.5) * 5) * e.p * .5 * g, t = (i - 2.5) * .22; poly([[e.x + sx - 11 * e.p * .7, 7], [e.x + sx - 6 * e.p * .6 + h * t, 7 - h], [e.x + sx + 9 * e.p * .6 + h * t, 7 - h * .55], [e.x + sx + 11 * e.p * .7, 7]]); c.closePath(); c.fillStyle = '#f4f4f6'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#2a2a30'; c.stroke(); } }
  }
}
function dustPuff(x, y, r, k) { if (k >= 1 || k <= 0) return; c.globalAlpha = .62 * (1 - k) ** 1.2; dot(x, y, r * (.45 + .9 * E.out(k)), '#c9c9cf'); c.globalAlpha = .7 * (1 - k); dot(x - r * .15, y - r * .2, r * (.3 + .6 * E.out(k)), '#ececf0'); c.globalAlpha = 1; }
function over(V, A) {
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (const e of ev) {
    if (V < e.v0) break; const a = ageOf(e, V, A), id = e.id * 13.3, p = e.p; if (a > 6) continue;
    const [x, y] = e.pt || [0, 0];
    if (e.type === 'dust') { for (let i = 0; i < 6 + 4 * p; i++) { const s = i % 2 ? 1 : -1, sp = (90 + 190 * hash(id + i)) * Math.sqrt(p), k = a / (.5 + .7 * hash(id + i * 5)), d = E.out(clamp(k)); dustPuff(e.x + s * (10 + sp * d), -4 - 46 * d * hash(id + i * 2) * Math.sqrt(p), (12 + 15 * hash(id + i * 7)) * Math.sqrt(p) * .85, k); } }
    else if (e.type === 'skid') { const T = e.t1 - e.t; for (let i = 0; i < 12; i++) { const ti = T * i / 12, b = A - e.t - ti; if (b < 0 || b > .7) continue; const s = F[e.who].skel(e.t + ti); for (const q of [s.ftF, s.ftB]) dustPuff(q[0] + (hash(id + i) - .5) * 20, -5 - 26 * b, 9 + 7 * hash(id + i * 3), b / .6); } if (A - e.t < 2.2) { const s0 = F[e.who].skel(e.t), s1 = F[e.who].skel(Math.min(A, e.t1)); c.globalAlpha = clamp(2.2 - (A - e.t)) * .8; for (const q of ['ftF', 'ftB']) line([[s0[q][0], 8], [s1[q][0], 8]], 2.6, '#77777f'); c.globalAlpha = 1; } }
    else if (e.type === 'debris') { for (let i = 0; i < 7 * p; i++) { const an = -Math.PI * (.12 + .76 * hash(id + i)), v = (330 + 520 * hash(id + i * 3)) * Math.sqrt(p / 3), vx = Math.cos(an) * v, vy = Math.sin(an) * v, g = 1300, tl = -2 * vy / g, t = Math.min(a, tl), al = clamp((tl + .9 - a) / .4); if (al <= 0) continue; const px = e.x + vx * t, py = Math.min(2, vy * t + g / 2 * t * t), r = (3 + 8 * hash(id + i * 7) ** 2) * (1 + p * .08), ro = t * (hash(id + i) - .5) * 26; c.globalAlpha = al; poly([0, 1, 2, 3, 4].map(q => { const b = ro + q * 1.257; return [px + Math.cos(b) * r * (.7 + .5 * hash(id + i + q)), py + Math.sin(b) * r * (.7 + .5 * hash(id + i * 2 + q))]; })); c.closePath(); c.fillStyle = i % 4 ? '#1b1b20' : '#8c8c94'; c.fill(); } c.globalAlpha = 1; }
    else if (e.type === 'step' && p > .35) dustPuff(x, -2, 7 * p, a / .35);
    else if (e.type === 'bolt' && V < e.v1) { const fr = Math.floor(V * 24); for (let i = 0; i < 5; i++) { const an = hash(fr * 5 + i) * 6.28, l = 50 + 90 * hash(fr + i * 9); const P = zig(x, y, x + Math.cos(an) * l, y + Math.sin(an) * l, 6, 26, fr + i * 31); line(P, 5, i % 2 ? '#e5202b' : '#1f6bff'); line(P, 1.8, '#fff'); } const r = 15 + 4 * Math.sin(V * 60); dot(x, y, r + 6, '#ffd84a'); dot(x, y, r, '#fff'); }
    else if (e.type === 'tick' || e.type === 'block') { if (a < .1) { const k = a / .1, r = (20 + 16 * p) * (.7 + .6 * k); star(x, y, r, r * .35, 8, id, k < .5 ? '#ffd84a' : '#fff', 3 * (1 - k) + 1); } if (e.type === 'block' && a < .25) ring(x, y, 20 + 90 * E.out(a / .25), 6 * (1 - a / .25), '#55555c'); }
    else if (e.type === 'rise') { if (A < e.t1 + .2) for (let i = 0; i < 16; i++) { const t0 = hash(id + i) * .9, b = A - e.t - t0, al = clamp(b * 4) * clamp((e.t1 + .15 - A) * 8); if (b < 0 || al <= 0) continue; const px = x + (hash(id + i * 3) - .5) * 300, py = -(b * (40 + 70 * hash(id + i * 5))), r = 3 + 5 * hash(id + i * 7); c.globalAlpha = al; c.save(); c.translate(px, py + 2 * Math.sin(V * 40 + i)); c.rotate(b * 2 + i); c.fillStyle = INK; c.fillRect(-r, -r * .7, r * 2, r * 1.4); c.restore(); } c.globalAlpha = 1; }
    else if (e.type === 'burst') { const k = a / .45; if (k < 1) { ring(x, y + 30, 30 + 260 * E.out(k), 14 * (1 - k), F[e.who].color, .35); ring(x, y, 20 + 200 * E.out(k), 7 * (1 - k), F[e.who].color); } }
    else if (e.type === 'bump') { if (a < .18) { const k = a / .18; for (let i = 0; i < 7; i++) { const an = i * .9 + .2, r0 = 13 + 6 * k, r1 = r0 + 9 * (1 - k); line([[x + Math.cos(an) * r0, y + Math.sin(an) * r0], [x + Math.cos(an) * r1, y + Math.sin(an) * r1]], 2.4, INK); } } }
    else if (e.type === 'flight' && A < e.t1 + .25) { const who = e.ang; }
    else if (e.type === 'hit') {
      const big = p >= 2, k = a / (.13 + .05 * p);
      if (k < 1) { const r = (20 + 19 * p) * (.75 + .5 * E.out(k)); c.globalAlpha = k > .6 ? (1 - k) / .4 : 1; star(x, y, r * 1.25, r * .42, big ? 14 : 10, id, e.clash ? '#ffd84a' : F[e.by || 'R'].color, 0); star(x, y, r * .85, r * .32, big ? 14 : 9, id + 3, '#fff', 0); if (k < .35) star(x, y, r * .42, r * .2, 8, id + 5, INK, 0); c.globalAlpha = 1; }
      const rk = a / (.22 + .1 * p); if (rk < 1) { ring(x, y, (16 + 78 * p) * E.out(rk) + 8, (4 + 3.4 * p) * (1 - rk), INK); if (big) ring(x, y, (16 + 122 * p) * E.out(rk) + 8, (2 + 2.2 * p) * (1 - rk), e.clash ? '#ffb400' : F[e.by || 'R'].color); if (p >= 2.5 && y > -260) ring(x, 4, (30 + 190 * p) * E.out(rk), 12 * (1 - rk), '#8c8c94', .14); }
      const m = Math.round(6 + 7 * p); for (let i = 0; i < m; i++) { const dir = e.ang !== undefined && !e.clash && !e.ground ? (e.dir > 0 ? e.ang : Math.PI - e.ang) + (hash(id + i) - .5) * 1.7 : hash(id + i) * 6.283, life = .16 + .22 * hash(id + i * 3), q = a / life; if (q >= 1) continue; const d = (40 + 110 * p * hash(id + i * 5)) * E.out(q) + 12, l = (14 + 20 * p * hash(id + i * 7)) * (1 - q); line([[x + Math.cos(dir) * d, y + Math.sin(dir) * d], [x + Math.cos(dir) * (d + l), y + Math.sin(dir) * (d + l)]], (1.6 + 1.3 * p * hash(id + i)) * (1 - q) + .5, i % 3 ? INK : e.clash ? '#ffb400' : F[e.by || 'R'].color); }
    }
  }
}
function star(x, y, R0, r0, n, seed, fill, sw) { const P = [], a0 = hash(seed) * 6; for (let i = 0; i < n * 2; i++) { const a = a0 + Math.PI * i / n, r = i % 2 ? r0 * (.8 + .4 * hash(seed + i)) : R0 * (.55 + .6 * hash(seed + i * 3)); P.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); } poly(P); c.closePath(); c.lineJoin = 'miter'; c.fillStyle = fill; c.fill(); if (sw) { c.lineWidth = sw; c.strokeStyle = INK; c.stroke(); } c.lineJoin = 'round'; }
function ring(x, y, r, w, col, sq = 1) { if (w <= .1) return; c.beginPath(); c.ellipse(x, y, r, r * sq, 0, 0, 7); c.lineWidth = w; c.strokeStyle = col; c.stroke(); }

// ---------------------------------------------------------------- one frame
function credits(t) {
  c.setTransform(Q, 0, 0, Q, 0, 0); c.fillStyle = '#000'; c.fillRect(0, 0, DW, DH); c.textAlign = 'center'; c.textBaseline = 'middle';
  const cx = DW / 2, cy = DH / 2, out = clamp((CREDITS - .1 - t) / .7), a1 = E.out(clamp((t - .6) / .5)) * out, t2 = t - 1.5, a3 = E.out(clamp((t - 2.3) / .6)) * out;
  c.fillStyle = '#fff'; c.globalAlpha = a1; c.font = `${VERT ? 62 : 64}px Lucky`; c.fillText('SPECIAL THANKS TO', cx, cy - 165 + 14 * (1 - a1));
  if (t2 > 0) { const s = 1 + 1.6 * (1 - E.out5(clamp(t2 / .16 + .05))) + .012 * t2, j = Math.exp(-t2 * 9) * 16; c.save(); c.globalAlpha = out; c.translate(cx + j * Math.sin(t2 * 95), cy + 10 + j * Math.cos(t2 * 80)); c.scale(s, s); c.font = `${VERT ? 220 : 250}px Lucky`; c.fillText('ANDREW', 0, 0); c.restore();
    c.lineCap = 'round'; for (let i = 0; i < 40; i++) { const an = hash(i) * 6.28, q = t2 / (.3 + .4 * hash(i * 3)); if (q < 1) { const d = 260 + 520 * E.out(q) * hash(i * 7), l = 60 * (1 - q), ex = VERT ? .8 : 1.3; c.globalAlpha = 1 - q; line([[cx + Math.cos(an) * d * ex, cy + Math.sin(an) * d * .6], [cx + Math.cos(an) * (d + l) * ex, cy + Math.sin(an) * (d + l) * .6]], 5 * (1 - q), i % 2 ? '#e5202b' : '#1f6bff'); } } }
  c.globalAlpha = a3; c.fillStyle = '#ffd84a'; c.font = `${VERT ? 66 : 70}px Lucky`; c.fillText('A COOL FRIEND', cx, cy + 185 + 14 * (1 - a3)); c.globalAlpha = 1;
}
function frame(fi) {
  if (fi >= FIGHT) return credits((fi - FIGHT) / FPS);
  const { V, A } = step(fi); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.fillStyle = '#fff'; c.fillRect(0, 0, PW, PH);
  let sx = 0, sy = 0, sr = 0, zp = 1, inv = false, focus = null;
  for (const e of ev) { if (e.v0 > V) break; const a = V - e.v0; if (a > 1.2) continue;
    const p = e.type === 'hit' ? e.p : e.type === 'thud' || e.type === 'burst' ? 1.4 : e.type === 'tick' ? .45 : 0; if (!p) continue;
    const d = Math.exp(-a * (9 - p)), m = 4.2 * p ** 1.35; sx += m * d * Math.sin(a * 83 + e.id); sy += m * d * Math.cos(a * 71 + e.id * 2); sr += .0042 * p * d * Math.sin(a * 60 + e.id); zp += .045 * p * Math.exp(-a * 11);
    if (e.type === 'hit' && e.p >= 2.8) { const f = Math.round(a * FPS); if (f < 3 || e.p >= 4 && f >= 6 && f < 9) inv = true; if (a < .16 + .07 * e.p) focus = e; } }
  if (V > DUR - .25) { const k = (V - DUR + .25) / .25; zp *= 1 + .6 * k * k; }
  const z = cam.z * zp; c.setTransform(Q, 0, 0, Q, 0, 0); c.translate(DW / 2 + sx, DH * (VERT ? .52 : .55) + sy); c.rotate(cam.r + sr); c.scale(z, z); c.translate(-cam.x, -cam.y);
  const half = Math.hypot(DW, DH) / z, x0 = cam.x - half, x1 = cam.x + half; c.lineCap = 'round';
  for (let i = Math.floor(x0 / 46); i <= x1 / 46; i++) { const h = hash(i * 1.7), gx = (i + h) * 46, y = 13 + 50 * hash(i * 3.1) ** 1.5; line([[gx, y], [gx + 6 + 26 * hash(i * 5.3), y]], 1.6, '#c4c4ca'); if (h > .82) { c.beginPath(); c.ellipse(gx, 5, 5 + 5 * hash(i), 4, 0, Math.PI, 0); c.fillStyle = '#9a9aa2'; c.fill(); } }
  under(V, A); line([[x0, 7.5], [x1, 7.5]], 3, '#2a2a30');
  for (const f of [R, B]) { const b = f.body(A), k = clamp(1 - (-b.hip[1] - 60) / 600, .15); c.globalAlpha = .2 * k; c.beginPath(); c.ellipse(b.hip[0], 10, 52 * (1.25 - .4 * k), 5, 0, 0, 7); c.fillStyle = '#000'; c.fill(); c.globalAlpha = 1; }
  for (const k of ['R', 'B']) { const au = F[k].num('aura', A); if (au > .01) aura(k, F[k].skel(A, V), au, V); }
  const lead = hits.filter(e => e.by && e.t > A - .1 && e.t < A + .25)[0], ord = lead && lead.by === 'R' ? ['B', 'R'] : ['R', 'B']; for (const k of ord) fighter(k, V, A);
  over(V, A);
  // screen-space focus lines on the biggest hits
  if (focus) { const pt = c.getTransform(), fx = pt.a * focus.pt[0] + pt.c * focus.pt[1] + pt.e, fy = pt.b * focus.pt[0] + pt.d * focus.pt[1] + pt.f; c.setTransform(1, 0, 0, 1, 0, 0); const fr = Math.floor(V * 30), L = Math.hypot(PW, PH); c.fillStyle = INK; c.beginPath();
    for (let i = 0; i < 64; i++) { const an = (i + hash(fr * 3 + i)) / 64 * 6.283, r = L * (.3 + .2 * hash(fr + i * 7)), w = .004 + .014 * hash(fr * 5 + i); c.moveTo(fx + Math.cos(an) * r, fy + Math.sin(an) * r); c.lineTo(fx + Math.cos(an - w) * L * 1.3, fy + Math.sin(an - w) * L * 1.3); c.lineTo(fx + Math.cos(an + w) * L * 1.3, fy + Math.sin(an + w) * L * 1.3); } c.fill(); }
  c.setTransform(1, 0, 0, 1, 0, 0); if (inv) { c.globalCompositeOperation = 'difference'; c.fillStyle = '#fff'; c.fillRect(0, 0, PW, PH); c.globalCompositeOperation = 'source-over'; }
  if (V > DUR - .18) { c.globalAlpha = clamp((V - DUR + .18) / .16); c.fillStyle = '#000'; c.fillRect(0, 0, PW, PH); c.globalAlpha = 1; }
}

(async () => {
  if (pos[0] === 'stills') {
    fs.mkdirSync(pos[1], { recursive: true }); const want = pos[2].split(',').map(s => Math.round(+s * FPS)).sort((a, b) => a - b); let fi = 0;
    for (const w of want) { while (fi < Math.min(w, FIGHT)) step(fi++); frame(w); fi = w + 1; fs.writeFileSync(path.join(pos[1], `s${String(w).padStart(5, '0')}.jpg`), cv.toBuffer('image/jpeg', 85)); }
  } else if (pos[0] === 'video') {
    const a = +pos[2], b = Math.min(+pos[3], TOTAL), ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${PW}x${PH}`, '-r', FPS, '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', flag('fast') ? 'ultrafast' : 'veryfast', '-crf', flag('fast') ? 26 : 17, '-profile:v', 'high', '-g', 120, '-threads', 2, '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', ...(Q === 2 ? ['-level:v', '5.2'] : []), pos[1]], { stdio: ['pipe', 'inherit', 'inherit'] });
    for (let fi = 0; fi < Math.min(a, FIGHT); fi++) step(fi);
    for (let fi = a; fi < b; fi++) { frame(fi); if (!ff.stdin.write(Buffer.from(cv.data()))) await new Promise(r => ff.stdin.once('drain', r)); if (fi % 200 === 0) console.log(fi, '/', b); }
    ff.stdin.end(); await new Promise((r, j) => ff.on('close', k => k ? j(new Error('ffmpeg ' + k)) : r()));
  } else console.log({ TOTAL, FIGHT, DUR });
})().catch(e => { console.error(e); process.exit(1); });
