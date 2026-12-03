'use strict';
// ---------------------------------------------------------------- character
const S = 1.25;
const TORSO = 150 * S, HR = 33 * S, UP = 86 * S, FO = 84 * S, TH = 96 * S, SH = 96 * S, LW = 15 * S;
const FLOOR = 1500, HIP0 = [500, FLOOR - LW / 2 - 236];
const TAB_W = 250, TAB_H = 170, BEZ = 12;
const BLINKS = [[0.95, 0.13], [2.35, 0.12], [3.93, 0.1], [4.07, 0.1], [8.78, 0.15], [11.08, 0.14]];

function rage(t) {   // how hard he is shaking with anger
  return prog(t, 4.9, 6.9) * (t < T_STOP ? 1 : 0) + (t >= T_STOP && t < T_YELL ? 0.5 : 0) + (t >= T_YELL && t < T_YELL_END ? 1 : 0) + (t >= T_YELL_END && t < T_GRAB ? 0.3 * (1 - prog(t, 8.9, T_GRAB)) : 0);
}

// smooth body (no tremble) — cameras use this so they don't jitter with him
function body(t) {
  const br = Math.sin(t * 2 * Math.PI * 0.32), pant = t > T_YELL_END && t < 9.35 ? Math.sin((t - T_YELL_END) * 2 * Math.PI * 2.4) * (1 - prog(t, 9.0, 9.35)) : 0;
  const hip = [HIP0[0] + track(t, [[0, 0], [9.3, 0], [9.5, 6], [9.88, -26], [10.06, 66, 'out'], [10.5, 80], [11.2, 72], [11.6, 72], [11.95, 58], [14, 58]]),
    HIP0[1] + track(t, [[0, 0], [0.22, 0], [0.4, 13], [0.58, -6, 'out'], [0.8, 0], [4.7, 0], [5.2, 5], [7.0, 6], [7.15, -5, 'out'], [7.4, 5], [8.5, 5], [9.3, 2], [9.48, 9], [9.85, -5], [10.08, 18, 'out'], [10.45, 15], [11.0, 3], [11.7, 3], [11.95, 0], [14, 0]]) + br * 1.2];
  const lean = track(t, [[0, 0.05], [0.4, 0.1], [0.8, 0.05], [1.3, 0.1], [3.0, 0.12], [3.25, 0.05, 'out'], [3.8, 0.1], [4.6, 0.18], [5.2, 0.24], [7.0, 0.26], [7.18, 0.0, 'out'], [7.38, 0.34, 'out'], [8.4, 0.3], [8.7, 0.15], [9.3, 0.14], [9.48, 0.22], [9.92, -0.34], [10.15, 0.44, 'out'], [10.5, 0.52], [11.0, 0.17], [11.6, 0.08], [12.4, 0.06], [13.1, -0.1], [14, -0.1]]) + pant * 0.025;
  const tl = TORSO + br * 1.6 + pant * 3;
  const neck = [hip[0] + Math.sin(lean) * tl, hip[1] - Math.cos(lean) * tl];
  const nod = track(t, [[0, 0.15], [0.4, 0.05], [0.8, 0.2], [1.3, 0.32], [3.0, 0.3], [3.15, -0.14, 'out'], [3.7, -0.16], [3.95, 0.2], [4.6, 0.28], [7.0, 0.3], [7.18, -0.32, 'out'], [7.4, 0.08, 'out'], [8.4, 0.1], [8.7, 0.25], [9.3, 0.2], [9.5, 0.0], [9.9, -0.4], [10.15, 0.0], [10.4, -0.08], [10.85, -0.08], [10.97, -0.22, 'out'], [11.4, 0.0], [12.2, -0.12], [12.6, -0.04], [13.1, -0.32], [14, -0.32]]);
  const thrust = E.out(prog(t, 7.18, 7.38)) * (1 - prog(t, 8.35, 8.7));   // head pushes at the tablet while yelling
  const ha = lean + nod * 0.45;
  const head = [neck[0] + Math.sin(ha) * (HR + 7) + thrust * 16, neck[1] - Math.cos(ha) * (HR + 7) + thrust * 4];
  return { hip, lean, neck, head, nod, headAng: lean + nod, br, pant };
}

function tabletAt(t, B) {
  const hold = V.add(B.neck, [140, 92]);
  if (t < T_GRAB) {
    let c = [hold[0] + 2 * noise1(t * 0.9, 4), hold[1] + 2.5 * noise1(t * 0.8, 6)], a = -0.06 + 0.02 * noise1(t * 0.6, 8);
    for (let i = 1; i < TAPS.length; i++) { const r = decay(t, TAPS[i], 0.05) * (0.6 + clamp((TAPS[i] - 4.5) / 2)); c = V.add(c, [2.5 * r, 3 * r]); a += 0.018 * r; }
    const ys = clamp(prog(t, 7.28, 7.4)) * (1 - prog(t, 8.3, 8.5));   // shaking it while yelling
    c = V.add(c, [9 * ys * Math.sin(t * 2 * Math.PI * 4.6), 6 * ys * Math.sin(t * 2 * Math.PI * 5.7 + 1)]);
    a += 0.05 * ys * Math.sin(t * 2 * Math.PI * 4.6 + 0.6);
    return { c, a, vis: true };
  }
  const top = V.add(B.neck, [-28, -212]);
  if (t < T_TOP) {
    const dip = bump(t, T_GRAB, 0.24) * 12, k = E.inOut(prog(t, T_GRAB + 0.1, T_TOP));
    const ctl = V.add(B.neck, [175, -150]), q = V.add(V.add(V.mul(hold, (1 - k) * (1 - k)), V.mul(ctl, 2 * k * (1 - k))), V.mul(top, k * k));
    return { c: V.add(q, [0, dip]), a: lerp(-0.06, -0.55, k), vis: true, behind: t > T_GRAB + 0.12 };
  }
  if (t < T_REL) {
    const q0 = prog(t, T_TOP, T_REL), k = 0.55 * E.in2(q0) + 0.45 * E.in(q0), rel = V.add(B.neck, [238, -58]), ctl = V.add(B.neck, [120, -255]);
    const p = V.add(V.add(V.mul(top, (1 - k) * (1 - k)), V.mul(ctl, 2 * k * (1 - k))), V.mul(rel, k * k));
    return { c: p, a: lerp(-0.55, 0.6, k), vis: true, behind: t < 10.06 };
  }
  const BR = body(T_REL), p0 = V.add(BR.neck, [238, -58]), u = t - T_REL;
  return { c: [p0[0] + 2300 * u, p0[1] - 760 * u + 0.5 * 2200 * u * u], a: 0.6 + 17 * u, vis: u < 0.7 };
}
const tabLocal = (T, lx, ly) => V.add(T.c, V.rot([lx, ly], T.a));

function mouthAt(t) {
  if (t < 3.0) return { mode: 'smile', a: lerp(0.9, 0.35, prog(t, 1.9, 2.8)) };
  if (t < 3.6) return { mode: 'open', a: 0.2 * E.out(prog(t, 3.02, 3.15)) * (1 - prog(t, 3.4, 3.6)) };
  if (t < 4.75) return { mode: 'frown', a: prog(t, 3.6, 3.95) };
  if (t < T_STOP) return { mode: 'grit', a: 1 };
  if (t < T_YELL) return { mode: 'open', a: 0.28 * E.out(prog(t, 7.02, 7.2)) };
  if (t < T_YELL + 1.26) return { mode: 'open', a: Math.max(0.12, YELL_MOUTH[Math.min(YELL_MOUTH.length - 1, Math.floor((t - T_YELL) * 100))]) };
  if (t < T_GRAB) return { mode: 'open', a: 0.16 + 0.1 * Math.abs(Math.sin((t - T_YELL_END) * Math.PI * 2.4)) };
  if (t < 10.12) return { mode: 'grit', a: 1 };
  if (t < 10.5) return { mode: 'open', a: 0.38 * (1 - prog(t, 10.3, 10.5)) };
  if (t < 11.3) return { mode: 'line', a: 1 };
  if (t > 12.18 && t < 12.55) return { mode: 'open', a: 0.16 * Math.sin(Math.PI * prog(t, 12.18, 12.55)) };
  return { mode: 'smile', a: 0.9 * prog(t, 11.3, 11.7) };
}

function faceAt(t) {
  let open = 1; for (const [b, d] of BLINKS) open = Math.min(open, 1 - bump(t, b, d) * 1.05);
  const wide = 1 + 0.25 * bump(t, 2.98, 0.6) + 0.15 * (t > 7.0 && t < T_YELL ? 1 : 0);
  return {
    open: clamp(open), wide,
    squeeze: (t > 7.3 && t < 8.42) || (t > 10.12 && t < 10.3) ? 1 : 0,
    happy: t > 12.2 ? 1 : 0,
    anger: track(t, [[0, 0], [3.0, 0], [3.85, 0.3], [4.3, 0.45], [5.1, 0.8], [6.5, 1], [10.5, 1], [11.2, 0.35], [11.7, 0]]),
    brow: track(t, [[0, 0.25], [3.0, 0.25], [3.12, 1, 'out'], [3.7, 0.85], [3.95, 0.1], [11.3, 0], [11.8, 0.35], [14, 0.35]]),
    look: track(t, [[0, [0.65, 0.75]], [3.0, [0.65, 0.75]], [3.1, [0.85, 0.5]], [3.8, [0.7, 0.7]], [9.5, [0.7, 0.6]], [9.9, [0.2, -0.9]], [10.15, [0.9, -0.3]], [10.5, [1, 0]], [11.3, [1, 0.1]], [11.7, [0.6, 0.6]], [12.3, [0.6, 0.6]]]),
    mouth: mouthAt(t),
  };
}

function pose(t) {
  const B = body(t), rg = rage(t);
  const yl = t > T_YELL && t < T_YELL_END, fq = yl ? 11 : 19, amp = yl ? 2.2 : 3;
  const jx = rg * amp * Math.sin(t * 2 * Math.PI * fq), jy = rg * amp * 0.65 * Math.sin(t * 2 * Math.PI * (fq + 4) + 1);
  const neck = [B.neck[0] + jx, B.neck[1] + jy], head = [B.head[0] + jx * 1.3, B.head[1] + jy * 1.2];
  const hip = B.hip, sh = V.lerp(hip, neck, 0.88);
  const tab = tabletAt(t, B); tab.c = V.add(tab.c, [jx * 0.8, jy * 0.8]);
  // ---------------- hands
  const gripB = tabLocal(tab, -TAB_W * 0.28, TAB_H / 2 + BEZ - 3), gripE = tabLocal(tab, -TAB_W / 2 - BEZ + 4, 20);
  const gk = E.inOut(prog(t, T_GRAB, T_GRAB + 0.12)), gripN = V.lerp(gripB, gripE, gk), behindF = tabLocal(tab, -48, 34), gripF = tabLocal(tab, TAB_W * 0.1, TAB_H / 2 + BEZ - 4);
  let hn = gripN, hf = behindF, finger = 0, fingerTip = null, farVis = false;
  const restN = V.add(sh, [26, 196]), restF = V.add(sh, [6, 198]);
  if (t >= 1.15 && t < T_STOP + 0.2) {   // tapping hand
    const F = fingerUV(t), tip = tabLocal(tab, F.uv[0] * TAB_W, F.uv[1] * TAB_H);
    const wag = t < 1.55 ? 3 * Math.sin((t - 1.15) * 2 * Math.PI * 5) * prog(t, 1.2, 1.35) : 0;
    const hover = V.add(tip, [-34 * F.h, 40 * F.h + wag]);
    const dir = V.norm(V.sub(tip, V.add(sh, [0, 60])));
    let hand = V.sub(hover, V.mul(dir, 21));
    const kIn = E.inOut(prog(t, 1.15, 1.45)), kOut = E.inOut(prog(t, T_STOP, T_STOP + 0.2));
    hand = V.lerp(V.lerp(gripN, hand, kIn), gripN, kOut);
    hn = hand; finger = kIn * (1 - kOut); fingerTip = V.add(hand, V.mul(dir, 21));
  }
  if (t >= T_GRAB) { hf = V.lerp(behindF, gripF, E.out(prog(t, T_GRAB, T_GRAB + 0.12))); farVis = true; }
  if (t >= T_REL) {   // follow-through, then hang
    const BR = body(T_REL), TR = tabletAt(T_REL - 1e-4, BR);
    const n0 = tabLocal(TR, -TAB_W / 2 - BEZ + 4, 20), f0 = tabLocal(TR, TAB_W * 0.1, TAB_H / 2 + BEZ - 4);
    const kk = 3 * E.out2(prog(t, T_REL, 11.25));
    hn = catmull([n0, V.add(B.neck, [262, 105]), V.add(B.neck, [150, 232]), restN], kk);
    hf = catmull([f0, V.add(B.neck, [236, 132]), V.add(B.neck, [120, 236]), restF], kk);
  }
  if (t >= 11.25) {   // dust off hands, then hands behind head
    const k = E.inOut(prog(t, 11.25, 11.45)), ph = Math.sin((t - 11.39) * 2 * Math.PI / 0.44) * (1 - prog(t, 12.15, 12.3));
    const dN = V.add(neck, [74 + 6 * ph, 128 - 16 * ph]), dF = V.add(neck, [69 - 6 * ph, 134 + 16 * ph]);
    hn = V.lerp(hn, dN, k); hf = V.lerp(hf, dF, k);
    const k2 = E.inOut(prog(t, 12.3, 12.48)); hn = V.lerp(hn, restN, k2); hf = V.lerp(hf, restF, k2);
    const k3 = E.inOut(prog(t, 12.48, 13.08)), ha = B.headAng;
    hn = V.lerp(hn, V.add(head, V.rot([-HR * 0.8, HR * 0.3], ha)), k3); hf = V.lerp(hf, V.add(head, V.rot([-HR * 1.05, -HR * 0.1], ha)), k3);
  }
  const poleN = track(t, [[0, [-0.25, 1]], [9.84, [-0.25, 1]], [9.92, [0.8, -0.6]], [10.3, [0.8, -0.6]], [10.4, [0.1, 1]], [12.45, [0.1, 1]], [12.62, [1, -0.5]], [14, [1, -0.5]]]);
  // ---------------- legs
  const fN = [HIP0[0] + track(t, [[0, 32], [9.5, 32], [9.85, 44], [10.04, 152, 'out'], [11.55, 152], [11.78, 120], [14, 120]]),
    FLOOR - LW / 2 + track(t, [[0, 0], [9.5, 0], [9.74, -84, 'out'], [9.9, -64], [10.04, 0, 'in'], [11.55, 0], [11.66, -16], [11.78, 0]])];
  const fF = [HIP0[0] + track(t, [[0, -34], [10.3, -34], [10.72, 16], [14, 16]]), FLOOR - LW / 2 + track(t, [[0, 0], [10.3, 0], [10.5, -14], [10.72, 0]])];
  const thumb = V.rot(V.lerp([0, -11], [11, -4], gk), tab.a);
  return { t, B, hip, neck, sh, head, thumb, headAng: B.headAng, lean: B.lean, tab, hn, hf, finger, fingerTip, farVis, poleN, fN, fF, face: faceAt(t), rage: rg };
}
