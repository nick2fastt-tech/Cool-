'use strict';
// ---------------------------------------------------------------- the world: white, with pebbles, shadows and dust

// a soft shadow (or any blob) lying on the ground plane, drawn with the local perspective of that spot
function groundBlob(c, C, x, z, rx, rz, a, col = '0,0,0', hard = 0) {
  if (a <= 0.003) return;
  const p0 = proj(C, [x, 0, z]); if (p0[2] < C.near) return;
  const px = proj(C, [x + rx, 0, z]), pz = proj(C, [x, 0, z + rz]);
  c.save(); c.transform(px[0] - p0[0], px[1] - p0[1], pz[0] - p0[0], pz[1] - p0[1], p0[0], p0[1]);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(hard, `rgba(${col},${a * (hard ? 0.9 : 1)})`); g.addColorStop(1, `rgba(${col},0)`);
  c.fillStyle = g; circ(c, 0, 0, 1); c.fill(); c.restore();
}

// pebbles and specks scattered on the ground: they are what makes the white floor read as a floor
const PEBBLES = [];
for (let i = 0; i < 1500; i++) {
  const x = -1800 + hash(i * 3.17 + 0.5) * 15800, z = -900 + hash(i * 7.73 + 1.1) * 2100, r = 1.6 + Math.pow(hash(i * 5.31 + 2.3), 2.2) * 6.5;
  PEBBLES.push({ x, z, r, g: 196 + hash(i * 9.13) * 30, sq: 0.55 + 0.4 * hash(i * 2.9) });
}
function drawPebbles(c, C) {
  for (const p of PEBBLES) {
    const q = proj(C, [p.x, 0, p.z]); if (q[2] < 40) continue;
    const sr = C.f * p.r / q[2]; if (sr < 0.35 || q[0] < -20 || q[0] > DW + 20 || q[1] < -20 || q[1] > DH + 20) continue;
    const ray = v3.norm(v3.sub([p.x, 0, p.z], C.pos)), flat = Math.max(0.12, Math.abs(ray[1]));
    c.fillStyle = `rgb(${p.g | 0},${p.g | 0},${(p.g - 3) | 0})`;
    c.beginPath(); c.ellipse(q[0], q[1], sr, sr * flat * p.sq + 0.2, 0, 0, Math.PI * 2); c.fill();
  }
}

// ---------------------------------------------------------------- dust
const PUFFS = [];
function addPuff(t0, p, v, r0, r1, life, a, rise = 20) { PUFFS.push({ t0, p, v, r0, r1, life, a, rise }); }
{
  let n = 0;
  const rnd = () => hash(++n * 1.618);
  for (const R of [RUN_A, RUN_B]) for (const st of R.steps) {
    const sp = clamp(st.v / R.o.vmax), cnt = st.last ? 2 : 3;
    for (let i = 0; i < cnt; i++) {
      addPuff(st.t + 0.01 * i, [st.x - 6 + 12 * rnd(), 4, st.z - 10 + 20 * rnd()], [-140 * sp - 60 * rnd() + 30, 25 + 40 * rnd(), -60 + 120 * rnd()],
        5, 16 + 22 * sp + 10 * rnd(), 0.45 + 0.4 * rnd(), (0.2 + 0.25 * sp) * (R === RUN_B ? 1 : 0.85));
    }
  }
  // B takes off: a burst of dust where he stood
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2 + rnd() * 0.3, s = 160 + 360 * rnd();
    addPuff(T_ZIP + 0.04 * rnd(), [B0.x - 10 + 40 * rnd(), 8 + 40 * rnd(), B0.z + 40 * Math.sin(a) * rnd()], [-Math.abs(Math.cos(a)) * s * 1.7 - 160, 40 + 140 * rnd(), Math.sin(a) * s],
      18, 66 + 50 * rnd(), 0.55 + 0.4 * rnd(), 0.5, 30);
  }
  // A's sliding stop
  for (const st of RUN_A.steps.filter(s => s.t > T_BRAKE && s.v < 900)) for (let i = 0; i < 4; i++)
    addPuff(st.t + 0.03 * i, [st.x + 10 * rnd(), 4, st.z - 8 + 16 * rnd()], [120 + 80 * rnd(), 30 + 30 * rnd(), -40 + 80 * rnd()], 6, 22 + 12 * rnd(), 0.7 + 0.3 * rnd(), 0.3);
}
function puffItems(C, t) {
  const out = [];
  for (const q of PUFFS) {
    const tau = t - q.t0; if (tau < 0 || tau > q.life) continue;
    const k = 1 - Math.exp(-tau / 0.22);
    const p = [q.p[0] + q.v[0] * 0.22 * k, q.p[1] + q.v[1] * 0.22 * k + q.rise * tau, q.p[2] + q.v[2] * 0.22 * k];
    const r = q.r0 + (q.r1 - q.r0) * (1 - Math.exp(-tau / (q.life * 0.35)));
    const zc = depth(C, p), a = q.a * Math.pow(1 - tau / q.life, 1.4) * Math.min(1, tau / 0.035) * clamp((zc - 260) / 420);   // fades near the lens
    if (a < 0.004) continue;
    out.push({ z: zc, draw: c => {
      const s = proj(C, p); if (s[2] < C.near) return;
      const sr = C.f * r / s[2], g = c.createRadialGradient(s[0], s[1], 0, s[0], s[1], sr);
      g.addColorStop(0, `rgba(203,200,195,${a})`); g.addColorStop(0.6, `rgba(210,208,204,${a * 0.6})`); g.addColorStop(1, 'rgba(218,216,213,0)');
      c.fillStyle = g; circ(c, s[0], s[1], sr); c.fill();
    } });
  }
  return out;
}

// skid marks where A digs his heels in to stop
const SKIDS = RUN_A.steps.filter(s => s.t > T_BRAKE && s.v < 900).map(s => ({ t: s.t, x: s.x, z: s.z, len: 18 + s.v * 0.05 }));
function drawSkids(c, C, t) {
  for (const s of SKIDS) {
    if (t < s.t) continue;
    const k = E.out(prog(t, s.t, s.t + 0.12));
    for (let i = 0; i < 6; i++) groundBlob(c, C, s.x - s.len * k * (i / 5), s.z, 9, 5, 0.09, '90,85,80');
  }
}

// shadows under a body
function bodyShadows(c, C, J) {
  groundBlob(c, C, J.hip[0], J.hip[2], 70, 38, 0.11);
  for (const s of ['R', 'L']) {
    const f = J['foot' + s], k = clamp(1 - f[1] / 70);
    groundBlob(c, C, f[0], f[2], 22, 12, 0.24 * k * k, '0,0,0', 0.25);
  }
}

// ---------------------------------------------------------------- the ten dollar bill
const BILL_L = 46, BILL_W = 20;
function billArt(c, back) {
  const L = BILL_L, Wd = BILL_W;
  const g = c.createLinearGradient(0, -Wd / 2, L, Wd / 2); g.addColorStop(0, '#d6e8c4'); g.addColorStop(1, '#bfd9a9');
  c.fillStyle = g; c.fillRect(0, -Wd / 2, L, Wd);
  c.strokeStyle = '#5f8f50'; c.lineWidth = 0.9; c.strokeRect(1.2, -Wd / 2 + 1.2, L - 2.4, Wd - 2.4);
  c.strokeStyle = 'rgba(95,143,80,0.55)'; c.lineWidth = 0.45; c.strokeRect(2.6, -Wd / 2 + 2.6, L - 5.2, Wd - 5.2);
  c.fillStyle = '#3e6a34'; c.textAlign = 'center'; c.textBaseline = 'middle';
  if (!back) {
    c.fillStyle = '#b3d09c'; c.beginPath(); c.ellipse(L / 2, 0, 6.6, 7.0, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#5f8f50'; c.lineWidth = 0.6; c.stroke();
    c.fillStyle = '#93b67c'; c.beginPath(); c.arc(L / 2, -1.2, 2.6, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(L / 2, 3.6, 3.8, 2.2, 0, Math.PI, 0); c.fill();
    c.fillStyle = '#3e6a34'; c.font = '800 5.4px InterX';
    c.fillText('10', 6.2, -Wd / 2 + 5.4); c.fillText('10', L - 6.2, Wd / 2 - 5.2);
    c.font = '800 2.6px InterX'; c.fillText('TEN DOLLARS', L / 2, Wd / 2 - 2.0);
  } else {
    c.fillStyle = '#3e6a34'; c.font = '800 10px InterX'; c.fillText('10', L / 2, 0.6);
    c.font = '800 4px InterX'; c.fillText('10', 5.6, -Wd / 2 + 4.8); c.fillText('10', L - 5.6, Wd / 2 - 4.6);
  }
}
// draws one half of the bill: local s in [s0, s1] sits at world o + ax * (s - s0), w across along bx
function billHalf(c, C, o, ax, bx, s0, s1) {
  const W2 = BILL_W / 2;
  const P = (s, w) => v3.add(v3.add(o, v3.mul(ax, s)), v3.mul(bx, w));
  const c00 = proj(C, P(0, -W2)), c10 = proj(C, P(s1 - s0, -W2)), c01 = proj(C, P(0, W2));
  if (c00[2] < C.near) return;
  const ex = [(c10[0] - c00[0]) / (s1 - s0), (c10[1] - c00[1]) / (s1 - s0)], ey = [(c01[0] - c00[0]) / BILL_W, (c01[1] - c00[1]) / BILL_W];
  const back = ex[0] * ey[1] - ex[1] * ey[0] < 0;   // seen from behind: mirror it so the print still reads
  c.save();
  c.transform(ex[0], ex[1], ey[0], ey[1], c00[0] - ex[0] * s0 + ey[0] * W2, c00[1] - ex[1] * s0 + ey[1] * W2);
  c.beginPath(); c.rect(s0, -W2, s1 - s0, BILL_W); c.clip();
  if (back) c.scale(1, -1);
  billArt(c, back);
  c.restore();
}
function billProp(J, st) {
  if (!st) return null;
  const F = J.F, hand = J.handL, fore = v3.norm(v3.sub(J.handL, J.elbL));
  // three orientations, blended: sticking out of the hand, held up for show, trailing in the wind
  let a = v3.norm(v3.add(fore, v3.mul(F.ch.u, 0.5))), n = F.ch.f;
  const aShow = v3.norm(v3.add(F.ch.u, v3.mul(F.ch.r, -0.32))), nShow = v3.norm(v3.add(F.ch.f, v3.mul(F.ch.r, -0.25)));
  a = v3.norm(v3.lerp(a, aShow, st.show)); n = v3.norm(v3.lerp(n, nShow, st.show));
  const aRun = v3.norm([-1, 0.25 + 0.3 * st.flap, 0.15 * st.flap]), nRun = v3.norm([0.1, 1, 0.6 * st.flap]);
  a = v3.norm(v3.lerp(a, aRun, st.run)); n = v3.norm(v3.lerp(n, nRun, st.run));
  n = v3.norm(v3.sub(n, v3.mul(a, v3.dot(n, a))));
  a = rotAxis(a, n, st.wig + st.wave);
  const b = v3.cross(n, a), o = v3.madd(hand, a, 3.5);
  const hinge = v3.madd(o, a, BILL_L / 2), a2 = rotAxis(a, b, -Math.PI * 0.985 * st.fold), hingeO = v3.madd(hinge, n, 0.8 * st.fold);
  const center = v3.madd(o, a, BILL_L / 2 * (1 - 0.5 * st.fold));
  return {
    side: 'L', depth: C => depth(C, center),
    draw: (c, C) => {
      const inner = { z: depth(C, v3.madd(o, a, BILL_L / 4)), f: () => billHalf(c, C, o, a, b, 0, BILL_L / 2) };
      const outer = { z: depth(C, v3.madd(hingeO, a2, BILL_L / 4)), f: () => billHalf(c, C, hingeO, a2, b, BILL_L / 2, BILL_L) };
      for (const h of [inner, outer].sort((p, q) => q.z - p.z)) h.f();
    },
  };
}

// ---------------------------------------------------------------- speed lines behind B
function speedLines(c, C, J, t, amt) {
  if (amt <= 0.01) return;
  const p = proj(C, J.mid), q = proj(C, v3.add(J.mid, [-120, 0, 0]));
  const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
  if (p[2] < 40 || p[0] < -0.25 * DW || p[0] > 1.25 * DW) return;   // only around B while he is in the picture
  const s = Math.min(2.5, C.f / p[2]), fr = Math.floor(t * 30);
  c.save(); c.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const h = hash(fr * 13.7 + i * 3.1), o = (i / 8 - 0.5) * 420 * s + (h - 0.5) * 30 * s;
    const st = (60 + 80 * hash(i * 7.1 + fr)) * s, len = (180 + 260 * hash(i * 5.3 + fr * 0.7)) * s * amt;
    const x0 = p[0] + ux * st - uy * o * 0.9, y0 = p[1] + uy * st + ux * o * 0.9 - 40 * s;
    c.strokeStyle = `rgba(30,30,30,${0.16 * amt * (0.6 + 0.4 * h)})`; c.lineWidth = (2 + 2.5 * h) * Math.min(1.6, s * 1.6);
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0 + ux * len, y0 + uy * len); c.stroke();
  }
  c.restore();
}
