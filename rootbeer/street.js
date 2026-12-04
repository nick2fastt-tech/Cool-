'use strict';
// ---------------------------------------------------------------- the street in the background (own coordinates: ground at y = 0)
const BG_S = VERT ? 0.36 : 0.3, HC = 395 / (1 - BG_S);   // far street scale vs the foreground; camera eye height (puts the street a little above their heads)
const X_HIT = 250;                 // where the car gets him

// ---- police car motion
const VC1 = 6200;                  // first pass, left -> right, flying
const VC2 = 3300, BRAKE_D = 650, T_BRAKE = T_HIT - 0.06;
const CAR_A = VC2 * VC2 / (2 * BRAKE_D), T_STOP = T_BRAKE + VC2 / CAR_A;
const XC_HIT = X_HIT + 32 + 566;   // car centre at the moment the push bar touches him
const XB = XC_HIT + VC2 * (T_HIT - T_BRAKE) - 0.5 * CAR_A * (T_HIT - T_BRAKE) ** 2;
const XC_STOP = XB - BRAKE_D;

function carState(t) {
  if (t < 12) { const x = (t - T_CAR) * VC1; return Math.abs(x) < 9000 ? { x, dir: 1, v: VC1, pitch: 0, lights: 0, pass: 1 } : null; }
  let x, v;
  if (t < T_BRAKE) { x = XB + VC2 * (T_BRAKE - t); v = VC2; }
  else if (t < T_STOP) { const u = t - T_BRAKE; x = XB - (VC2 * u - 0.5 * CAR_A * u * u); v = VC2 - CAR_A * u; }
  else { x = XC_STOP; v = 0; }
  if (x > 9000) return null;
  let pitch = t < T_STOP ? 0.03 * E.out(prog(t, T_BRAKE, T_BRAKE + 0.1)) : 0.03 * Math.cos((t - T_STOP) * 2 * Math.PI * 2.1) * Math.exp(-(t - T_STOP) / 0.22);
  pitch += 0.012 * Math.sin((t - T_HIT) * 70) * decay(t, T_HIT, 0.06);   // jolt at the impact
  return { x, dir: -1, v, pitch, lights: t >= T_SIREN ? 1 : 0, pass: 2, braking: t > T_BRAKE && t < T_STOP + 0.05 };
}
// red / blue light bar strobes (wig-wag with double flashes)
function strobe(t) {
  if (t < T_SIREN) return [0, 0];
  const u = ((t - T_SIREN) % 0.48) / 0.48, on = (a, b) => (u > a && u < b ? 1 : 0);
  return [Math.max(on(0, 0.09), on(0.13, 0.22)), Math.max(on(0.5, 0.59), on(0.63, 0.72))];
}

// ---- car body (local frame: facing +x, origin on the ground at the middle of the car)
const CAR = (() => {
  const body = new Path2D();
  body.moveTo(-545, -62); body.lineTo(-562, -98); body.lineTo(-566, -150); body.lineTo(-552, -200);
  body.quadraticCurveTo(-540, -216, -500, -218); body.lineTo(-305, -224); body.lineTo(-215, -330);
  body.quadraticCurveTo(-50, -343, 110, -333); body.lineTo(262, -232); body.quadraticCurveTo(400, -222, 520, -206);
  body.quadraticCurveTo(560, -196, 566, -168); body.lineTo(568, -104); body.lineTo(548, -62); body.closePath();
  const glass = new Path2D(); glass.moveTo(-288, -229); glass.lineTo(-209, -319); glass.quadraticCurveTo(-50, -329, 100, -322); glass.lineTo(240, -233); glass.closePath();
  const doors = new Path2D(); doors.moveTo(-247, -64); doors.lineTo(246, -64); doors.lineTo(246, -231); doors.lineTo(-247, -227); doors.closePath();
  const well = wx => { const p = new Path2D(); p.moveTo(wx - 90, -60); p.lineTo(wx - 90, -72); p.arc(wx, -72, 90, Math.PI, 2 * Math.PI); p.lineTo(wx + 90, -60); p.closePath(); return p; };
  return { body, glass, doors, wells: [well(-335), well(335)] };
})();
const WHEEL_X = [-335, 335], WHEEL_R = 72;

function drawWheel(c, x, ang) {
  c.save(); c.translate(x, -WHEEL_R); c.rotate(ang);
  c.fillStyle = '#141414'; circ(c, 0, 0, WHEEL_R); c.fill();
  c.strokeStyle = '#2b2b2b'; c.lineWidth = 3; circ(c, 0, 0, WHEEL_R - 9); c.stroke();
  const g = c.createRadialGradient(-10, -12, 4, 0, 0, 46); g.addColorStop(0, '#e9ecef'); g.addColorStop(1, '#8a9096');
  c.fillStyle = g; circ(c, 0, 0, 44); c.fill();
  c.strokeStyle = '#5d6369'; c.lineWidth = 7; c.lineCap = 'round';
  for (let k = 0; k < 5; k++) { const a = k * 2 * Math.PI / 5; line(c, [Math.cos(a) * 12, Math.sin(a) * 12], [Math.cos(a) * 38, Math.sin(a) * 38]); }
  c.fillStyle = '#41474d'; circ(c, 0, 0, 12); c.fill();
  c.fillStyle = '#b9bec3'; circ(c, 0, 0, 6); c.fill();
  c.restore();
}

function drawCar(c, S, t) {
  const L = strobe(t);
  softShadow(c, S.x, 3, 650, 34, 0.3);
  c.save(); c.translate(S.x, 0); c.scale(S.dir, 1);
  c.save(); c.translate(0, -WHEEL_R); c.rotate(S.pitch); c.translate(0, WHEEL_R);
  for (const w of CAR.wells) { c.fillStyle = '#060606'; c.fill(w); }
  c.fillStyle = '#121314'; c.fill(CAR.body);
  c.save(); c.clip(CAR.body);
  c.fillStyle = '#f4f4f2'; c.fill(CAR.doors);
  c.strokeStyle = '#f4f4f2'; c.lineWidth = 14; c.beginPath(); c.moveTo(-212, -333); c.quadraticCurveTo(-50, -346, 108, -336); c.stroke();   // white roof
  c.fillStyle = 'rgba(255,255,255,0.07)'; c.fillRect(-570, -215, 1140, 14);   // shoulder highlight
  c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(-570, -92, 1140, 30);
  c.restore();
  for (const w of CAR.wells) { c.fillStyle = '#060606'; c.fill(w); }
  // windows
  const gg = c.createLinearGradient(-200, -330, 100, -220); gg.addColorStop(0, '#2f4252'); gg.addColorStop(1, '#16202a');
  c.fillStyle = gg; c.fill(CAR.glass);
  c.save(); c.clip(CAR.glass); c.fillStyle = 'rgba(255,255,255,0.13)';
  c.beginPath(); c.moveTo(-120, -340); c.lineTo(-40, -340); c.lineTo(-170, -220); c.lineTo(-250, -220); c.closePath(); c.fill();
  c.beginPath(); c.moveTo(60, -340); c.lineTo(90, -340); c.lineTo(-30, -220); c.lineTo(-60, -220); c.closePath(); c.fill();
  c.restore();
  c.fillStyle = '#121314'; c.fillRect(-40, -326, 18, 98);   // B pillar
  // door seams, handles, mirror, badge
  c.strokeStyle = '#9b9b9b'; c.lineWidth = 2.2; line(c, [-31, -66], [-31, -226]);
  c.fillStyle = '#2a2a2a'; rr(c, -92, -208, 32, 8, 3); c.fill(); rr(c, 192, -210, 32, 8, 3); c.fill();
  c.fillStyle = '#151515'; c.beginPath(); c.moveTo(236, -232); c.lineTo(272, -246); c.lineTo(274, -226); c.lineTo(244, -222); c.closePath(); c.fill();
  c.save(); c.translate(196, -146); c.fillStyle = '#d8a21f'; c.strokeStyle = '#7d5a08'; c.lineWidth = 2; c.beginPath();
  for (let k = 0; k < 10; k++) { const r = k % 2 ? 9 : 21, a = -Math.PI / 2 + k * Math.PI / 5; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  c.closePath(); c.fill(); c.stroke(); c.restore();
  // lights: headlight, tail light (brighter while braking)
  c.fillStyle = '#fff6cf'; rr(c, 547, -188, 18, 24, 4); c.fill();
  c.fillStyle = S.braking ? '#ff2a1f' : '#b3201b'; rr(c, -566, -192, 15, 30, 4); c.fill();
  if (S.braking) { const g = c.createRadialGradient(-560, -177, 0, -560, -177, 60); g.addColorStop(0, 'rgba(255,40,30,0.55)'); g.addColorStop(1, 'rgba(255,40,30,0)'); c.fillStyle = g; circ(c, -560, -177, 60); c.fill(); }
  // push bar
  c.strokeStyle = '#0d0d0d'; c.lineWidth = 8; c.lineCap = 'round';
  line(c, [586, -92], [586, -196]); line(c, [568, -122], [586, -122]); line(c, [568, -176], [586, -176]);
  // spotlight + antenna
  c.fillStyle = '#262626'; rr(c, 98, -332, 26, 13, 5); c.fill();
  c.strokeStyle = '#1b1b1b'; c.lineWidth = 2.4; line(c, [-160, -338], [-176, -446]);
  // light bar
  c.fillStyle = '#7d8287'; rr(c, -112, -350, 224, 10, 3); c.fill();
  const seg = (x0, x1, on, lit, dim, core) => {
    rr(c, x0, -380, x1 - x0, 32, 7); c.fillStyle = on ? lit : dim; c.fill();
    if (on) { rr(c, x0 + 10, -372, x1 - x0 - 20, 13, 5); c.fillStyle = core; c.fill(); }
    else { c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(x0 + 8, -376, x1 - x0 - 16, 5); }
  };
  seg(-106, -4, L[0], '#ff3b30', '#7a1a16', '#ffd6d2');
  seg(4, 106, L[1], '#2f7bff', '#1a2c6e', '#dbe8ff');
  c.fillStyle = '#2b2d30'; c.fillRect(-4, -380, 8, 32);
  c.restore();
  // wheels (do not pitch; roll with the distance travelled)
  for (const wx of WHEEL_X) drawWheel(c, wx, S.dir * S.x / WHEEL_R);
  // lettering is never mirrored
  c.save(); c.translate(0, -WHEEL_R); c.rotate(S.pitch); c.translate(0, WHEEL_R); c.scale(S.dir, 1);
  c.fillStyle = '#0d0d0d'; c.font = '800 66px InterX'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.letterSpacing = '5px';
  c.fillText('POLICE', -S.dir * 30, -142); c.letterSpacing = '0px';
  c.restore();
  c.restore();
}

// glow of the light bar on the white background (drawn on top of everything in the street layer)
function drawCarGlow(c, S, t) {
  if (!S || !S.lights) return;
  const L = strobe(t);
  for (const [k, col, lx] of [[0, '255,45,35', -55], [1, '45,110,255', 55]]) {
    if (!L[k]) continue;
    const p = [S.x + S.dir * lx, -366 + S.pitch * S.dir * lx];
    let g = c.createRadialGradient(p[0], p[1], 0, p[0], p[1], 900); g.addColorStop(0, `rgba(${col},0.42)`); g.addColorStop(0.35, `rgba(${col},0.13)`); g.addColorStop(1, `rgba(${col},0)`);
    c.fillStyle = g; circ(c, p[0], p[1], 900); c.fill();
    g = c.createRadialGradient(p[0], p[1], 0, p[0], p[1], 120); g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.25, `rgba(${col},0.75)`); g.addColorStop(1, `rgba(${col},0)`);
    c.fillStyle = g; circ(c, p[0], p[1], 120); c.fill();
  }
}

// speed lines + dust for the fly-by, tyre smoke + skid marks for the stop
const DUST = Array.from({ length: 34 }, (_, i) => ({ ts: T_CAR - 0.5 + i * 0.03, k: hash(i * 2.3), j: hash(i * 5.9) }));
function drawCarFX(c, S, t) {
  for (const d of DUST) {   // dust kicked up behind the first pass, hanging in the air
    const u = t - d.ts; if (u < 0 || u > 1.3) continue;
    const x0 = (d.ts - T_CAR) * VC1 - 335 - 60, r = 40 + 170 * E.out(clamp(u / 1.1)) * (0.6 + 0.5 * d.k), a = 0.2 * (1 - u / 1.3) * Math.min(1, u / 0.05);
    const x = x0 + 260 * (1 - Math.exp(-u / 0.25)) + 60 * d.j, y = -30 - 60 * d.j - 50 * u;
    const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(196,190,180,${a})`); g.addColorStop(1, 'rgba(196,190,180,0)');
    c.fillStyle = g; circ(c, x, y, r); c.fill();
  }
  if (!S) return;
  if (S.pass === 1) {
    c.lineCap = 'round';
    for (let k = 0; k < 7; k++) {
      const y = -50 - k * 48 - 12 * hash(k), len = 700 + 900 * hash(k * 3.3), x0 = S.x - 600 - 90 * hash(k * 7.1);
      const g = c.createLinearGradient(x0, 0, x0 - len, 0); g.addColorStop(0, 'rgba(120,120,120,0.55)'); g.addColorStop(1, 'rgba(120,120,120,0)');
      c.strokeStyle = g; c.lineWidth = 7 - k * 0.5; line(c, [x0, y], [x0 - len, y]);
    }
  }
  if (S.pass === 2 && t > T_BRAKE) {
    const xNow = S.x;
    c.strokeStyle = 'rgba(35,35,35,0.55)'; c.lineWidth = 10; c.lineCap = 'butt';
    for (const wx of WHEEL_X) line(c, [XB - wx, -2], [xNow - wx, -2]);
    for (let i = 0; i < 26; i++) {   // tyre smoke puffs left behind while braking
      const ts = T_BRAKE + i * 0.016; if (ts > Math.min(t, T_STOP)) break;
      const u = t - ts, xs = XB - (VC2 * (ts - T_BRAKE) - 0.5 * CAR_A * (ts - T_BRAKE) ** 2);
      for (const wx of WHEEL_X) {
        const x = xs - wx + 30 * hash(i + wx), r = 30 + 150 * E.out(clamp(u / 1.4)), a = 0.22 * Math.exp(-u / 0.9);
        const y = -35 - 70 * E.out(clamp(u / 2)) - 20 * hash(i * 1.3 + wx);
        const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(215,215,215,${a})`); g.addColorStop(1, 'rgba(215,215,215,0)');
        c.fillStyle = g; circ(c, x, y, r); c.fill();
      }
    }
  }
}

// ---------------------------------------------------------------- the robber: bad (near) leg, arm in a sling, money bag
const V_ROB = 435, PER = 0.64, ROB_TAU = 0.07;
const robLin = t => X_HIT - 22 - V_ROB * (T_SEE - t);   // steady limp-run position before he sees the car
const LAND_U = (() => { const y0 = -257, vy = -1450, g = 4100, yl = -12; return (-vy + Math.sqrt(vy * vy - 2 * g * (y0 - yl))) / g; })();
const T_LAND = T_HIT + LAND_U, ROB_VX = -1050;
const X_LAND = X_HIT + 8 + ROB_VX * LAND_U;

function gait(t) {   // foot positions for the limp (good = far foot, bad = near foot)
  const n = Math.floor(t / PER), ph = t / PER - n;
  const Gx = m => robLin((m + 0.3) * PER), Bx = m => robLin((m + 0.67) * PER);
  let good, bad;
  if (ph < 0.56) good = [Gx(n), -8];
  else { const s = (ph - 0.56) / 0.44; good = [lerp(Gx(n), Gx(n + 1), E.inOut(s)), -8 - 42 * Math.sin(Math.PI * s)]; }
  if (ph >= 0.5 && ph < 0.84) bad = [Bx(n), -8];
  else {
    const s = ph >= 0.84 ? (ph - 0.84) / 0.66 : (ph + 0.16) / 0.66, a = ph >= 0.84 ? Bx(n) : Bx(n - 1), b = ph >= 0.84 ? Bx(n + 1) : Bx(n);
    bad = [lerp(a, b, E.sine(s)), -8 - 11 * Math.sin(Math.PI * s)];   // stiff swing, toe barely clears the ground
  }
  const dip = ph >= 0.5 && ph < 0.84 ? Math.sin(Math.PI * (ph - 0.5) / 0.34) : 0;
  const hop = ph >= 0.84 ? Math.sin(Math.PI * (ph - 0.84) / 0.16) : 0;
  return { good, bad, dip, hop, ph };
}

function robberPose(t) {
  if (t < T_HIT) {
    const tg = Math.min(t, T_SEE), G = gait(tg), see = E.out(prog(t, T_SEE, T_SEE + 0.12));
    let x = robLin(tg) + 10 * Math.sin(2 * Math.PI * G.ph) * (1 - see);
    if (t > T_SEE) x += V_ROB * ROB_TAU * (1 - Math.exp(-(t - T_SEE) / ROB_TAU));
    const look = win(t, 15.12, 15.78, 0.13);
    // sees the car: jolts upright, rears back, bag flies up off his shoulder a little, trembles
    const hip = [x, (-182 + 13 * G.dip - 7 * G.hop) * (1 - see) + (-186 - 14 * bump(t, T_SEE, 0.2)) * see];
    const lean = (0.22 + 0.13 * G.dip) * (1 - see) - 0.2 * look - 0.3 * see + 0.03 * Math.sin(t * 45) * see;
    return { mode: 'run', hip, lean, headTilt: 0.16 * G.dip * (1 - see) - 0.25 * look - 0.22 * see, headDx: -9 * look - 5 * see, fFar: G.good, fNear: G.bad, bagLift: see, bagSwing: 0.18 * Math.sin(2 * Math.PI * G.ph + 1) * (1 - see), bag: true };
  }
  if (t < T_LAND) {
    const u = t - T_HIT, k = u / LAND_U;
    return { mode: 'fly', c: [X_HIT + 8 + ROB_VX * u, -257 - 1450 * u + 2050 * u * u], ang: -2.5 * Math.PI * k, u };
  }
  const v = t - T_LAND;
  return { mode: 'lie', c: [X_LAND - 120 * (1 - Math.exp(-v / 0.13)), -12 - 30 * bump(t, T_LAND, 0.24)], ang: -Math.PI / 2 + 0.22 * bump(t, T_LAND, 0.24), u: v };
}

function drawBag(c, p, ang) {
  c.save(); c.translate(p[0], p[1]); c.rotate(ang);
  c.fillStyle = '#c7a56a'; c.strokeStyle = '#6f5630'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(-8, 4); c.bezierCurveTo(-46, 18, -44, 92, 0, 92); c.bezierCurveTo(44, 92, 46, 18, 8, 4); c.closePath(); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(-8, 4); c.lineTo(-15, -12); c.lineTo(-2, -4); c.lineTo(4, -14); c.lineTo(8, 4); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#5b4524'; rr(c, -11, -1, 22, 7, 3); c.fill();
  c.fillStyle = 'rgba(0,0,0,0.12)'; c.beginPath(); c.ellipse(14, 60, 14, 26, -0.2, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#2f6a2b'; c.font = '800 40px InterX'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('$', -2, 54);
  c.restore();
}

function bandage(c, a, b, from, to, n) {   // white wraps across a limb segment
  const d = V.norm(V.sub(b, a)), nn = [-d[1], d[0]];
  for (let i = 0; i < n; i++) {
    const p = V.lerp(a, b, lerp(from, to, n === 1 ? 0.5 : i / (n - 1)));
    const q0 = V.add(p, V.add(V.mul(nn, -12), V.mul(d, -3))), q1 = V.add(p, V.add(V.mul(nn, 12), V.mul(d, 3)));
    c.strokeStyle = '#8f8f8f'; c.lineWidth = 8.5; line(c, q0, q1);
    c.strokeStyle = '#f7f7f5'; c.lineWidth = 6; line(c, q0, q1);
  }
}

// draws the robber in any mode. Body is built in a local upright frame (hip at origin) then placed.
function drawRobber(c, t) {
  const R = robberPose(t);
  c.lineCap = 'round'; c.lineJoin = 'round';
  let hip, neck, head, sh, fN, fF, hF, place = p => p, aT;
  if (R.mode === 'run') {
    hip = R.hip; aT = R.lean;
    neck = V.add(hip, V.rot([0, -TORSO], aT));
    head = V.add(V.add(neck, V.rot([0, -(HR + 6)], aT + R.headTilt)), [R.headDx, 0]);
    sh = V.lerp(hip, neck, 0.9); fN = R.fNear; fF = R.fFar;
    hF = V.add(sh, V.rot([18, -4 - 14 * R.bagLift], aT));
    softShadow(c, hip[0] + 10, 1, 80, 8, 0.2);
  } else {
    // ragdoll: limbs flail in flight, splay when he lands; then rotate the whole body about its middle
    const u = R.u, fly = R.mode === 'fly';
    const C = [0, 0]; hip = [0, 75]; neck = [0, -75];
    const nod = fly ? 0.4 * Math.sin(u * 30) : -0.2;
    head = V.add(neck, V.rot([0, -(HR + 6)], nod)); sh = V.lerp(hip, neck, 0.9); aT = 0;
    const twitch = fly ? 0 : 0.35 * bump(t, 18.62, 0.22) + 0.3 * bump(t, 19.38, 0.2);
    const aN = fly ? 0.55 + 0.7 * Math.sin(u * 21) : 0.32 + twitch, aF = fly ? -0.5 + 0.7 * Math.sin(u * 18 + 1.3) : -0.18;
    fN = V.add(hip, V.rot([0, 176], aN)); fF = V.add(hip, V.rot([0, 176], aF));
    hF = V.add(sh, V.rot([0, 160], fly ? 2.4 + 0.9 * Math.sin(u * 25) : 2.6));
    const cs = Math.cos(R.ang), sn = Math.sin(R.ang);
    place = p => [R.c[0] + p[0] * cs - (p[1] - C[1]) * sn, R.c[1] + p[0] * sn + (p[1] - C[1]) * cs];
    const hy = Math.max(0, -R.c[1] - 12);
    softShadow(c, R.c[0], 1, 150 * (1 - 0.45 * clamp(hy / 300)), 9, 0.2 * (1 - 0.6 * clamp(hy / 300)));
    [hip, neck, head, sh, fN, fF, hF] = [hip, neck, head, sh, fN, fF, hF].map(place);
  }
  const ang = R.mode === 'run' ? aT : R.ang;
  // bag over the far shoulder, hanging down his back
  if (R.bag) drawBag(c, hF, 0.95 + R.bagSwing - 0.4 * R.bagLift);
  // far (good) leg + far arm
  const lf = ik(hip, fF, TH, SH, V.rot([1, -0.25], ang)); limb(c, hip, lf.mid, lf.end, INK_FAR);
  const af = ik(sh, hF, UP, FO, R.bag ? V.rot([0.35, 1], ang) : V.rot([-0.3, 1], ang)); limb(c, sh, af.mid, af.end, INK_FAR); dot(c, af.end, LW * 0.62, INK_FAR);
  // torso
  c.strokeStyle = INK; c.lineWidth = LW * 1.08; line(c, hip, neck);
  // near (bad) leg: stiff, bandaged
  const ln = ik(hip, fN, TH, SH, V.rot([1, -0.25], ang)), mid = V.lerp(ln.mid, V.lerp(hip, ln.end, 0.5), R.mode === 'run' ? 0.8 : 0.2);
  limb(c, hip, mid, ln.end, INK);
  bandage(c, mid, ln.end, 0.25, 0.75, 3); bandage(c, hip, mid, 0.72, 0.72, 1);
  // head
  c.strokeStyle = INK; c.lineWidth = LW; line(c, neck, V.lerp(neck, head, 0.55)); dot(c, head, HR, INK);
  // near arm in a sling: upper arm down the side, forearm across the belly
  const el = V.add(sh, V.rot([4, 66], ang)), hd = V.add(el, V.rot([46, -12], ang));
  limb(c, sh, el, hd, INK); dot(c, hd, LW * 0.6, INK);
  const s0 = V.add(neck, V.rot([-6, 10], ang)), s1 = V.add(el, V.rot([-6, 11], ang)), s2 = V.add(hd, V.rot([8, 8], ang));
  c.fillStyle = '#f5f5f3'; c.strokeStyle = '#8c8c8c'; c.lineWidth = 2.5;
  c.beginPath(); c.moveTo(...V.add(el, V.rot([-10, -6], ang))); c.lineTo(...s1); c.lineTo(...s2); c.lineTo(...V.add(hd, V.rot([8, -8], ang))); c.closePath(); c.fill(); c.stroke();
  c.strokeStyle = '#8c8c8c'; c.lineWidth = 7.5; line(c, s0, V.lerp(s2, V.add(hd, V.rot([8, -8], ang)), 0.5));
  c.strokeStyle = '#f5f5f3'; c.lineWidth = 5; line(c, s0, V.lerp(s2, V.add(hd, V.rot([8, -8], ang)), 0.5));
}

// the bag flies off at the impact and the cash goes everywhere
const BAG_V = [-640, -1800], BAG_G = 4100;
const BAG_X0 = X_HIT + 5, BAG_Y0 = -321;
const BAG_U = (() => { const y0 = BAG_Y0; return (-BAG_V[1] + Math.sqrt(BAG_V[1] ** 2 - 2 * BAG_G * (y0 + 42))) / BAG_G; })();
const BAG_A0 = 0.75, BAG_A1 = -Math.PI / 2 - 2 * Math.PI;
const T_BAGLAND = T_HIT + BAG_U;
function bagFree(t) {
  const u = Math.min(t - T_HIT, BAG_U), x0 = BAG_X0, y0 = BAG_Y0;
  const p = [x0 + BAG_V[0] * u, y0 + BAG_V[1] * u + 0.5 * BAG_G * u * u];
  const ang = lerp(BAG_A0, BAG_A1, u / BAG_U) + 0.25 * Math.sin((t - T_BAGLAND) * 30) * decay(t, T_BAGLAND, 0.08);
  return { p, ang };
}
const BILLS = Array.from({ length: 18 }, (_, i) => {
  const b = { v0: [-1000 + 1300 * hash(i * 3.7), -(500 + 1200 * hash(i * 5.1))], tau: 0.16 + 0.12 * hash(i * 2.2), vt: 150 + 70 * hash(i * 8.8), ph: 6 * hash(i * 4.4), fr: 1.4 + 1.2 * hash(i * 6.6), sw: 25 + 30 * hash(i * 9.9), p0: [X_HIT - 10, -320 + 50 * hash(i * 1.9)] };
  const at = u => {
    const e = 1 - Math.exp(-u / b.tau);
    return [b.p0[0] + b.v0[0] * b.tau * e + b.sw * Math.sin(u * 2 * Math.PI * b.fr * 0.5 + b.ph) * (1 - Math.exp(-u / 0.4)), b.p0[1] + b.vt * u + (b.v0[1] - b.vt) * b.tau * e];
  };
  let lo = 0, hi = 8; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (at(m)[1] < -4 || m < 0.2) lo = m; else hi = m; }
  b.at = at; b.land = hi; return b;
});
function drawBills(c, t) {
  if (t < T_HIT) return;
  for (const b of BILLS) {
    const u = Math.min(t - T_HIT, b.land), p = b.at(u), landed = t - T_HIT >= b.land;
    const flip = landed ? 0.22 : Math.cos(u * 2 * Math.PI * b.fr + b.ph), rot = landed ? 0.05 * (hash(b.ph) - 0.5) : 0.6 * Math.sin(u * 2 * Math.PI * b.fr * 0.7 + b.ph);
    c.save(); c.translate(p[0], landed ? -3 : p[1]); c.rotate(rot); c.scale(1, Math.max(0.12, Math.abs(flip)));
    c.fillStyle = flip > 0 ? '#86c46f' : '#a9d897'; c.strokeStyle = '#2f6b2a'; c.lineWidth = 2.5;
    rr(c, -24, -11, 48, 22, 2); c.fill(); c.stroke();
    c.fillStyle = '#2f6b2a'; circ(c, 0, 0, 5.5); c.fill();
    c.restore();
  }
}

function drawImpact(c, t) {   // comic impact flash where the push bar meets him
  const u = (t - T_HIT) / 0.13; if (u < 0 || u > 1) return;
  const p = [X_HIT + 20, -215], r = 70 + 150 * E.out(u);
  c.save(); c.translate(p[0], p[1]); c.rotate(0.3); c.globalAlpha = 1 - u * u;
  c.beginPath(); for (let k = 0; k < 24; k++) { const rr = (k % 2 ? 0.42 : 1) * r * (0.85 + 0.3 * hash(k * 3.1)), a = k * Math.PI / 12; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  c.closePath(); c.fillStyle = '#fff3b0'; c.fill(); c.strokeStyle = '#111'; c.lineWidth = 6; c.stroke();
  c.restore();
}

function drawStreet(c, t) {
  const S = carState(t);
  drawCarFX(c, S, t);
  drawImpact(c, t);
  if (t > T_HIT) { const B = bagFree(t); softShadow(c, B.p[0], 1, 60 * (1 - 0.5 * clamp(-B.p[1] / 500)), 6, 0.16); }
  drawRobber(c, t);
  if (S) drawCar(c, S, t);
  if (t > T_HIT) { const B = bagFree(t); drawBag(c, B.p, B.ang); }
  drawBills(c, t);
  drawCarGlow(c, S, t);
}
