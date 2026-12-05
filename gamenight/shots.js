'use strict';
// ---------------------------------------------------------------- the gameplay footage (25 fps) for the TV
const GP_FPS = 25, GP_N = 796;
const gpIndex = t => clamp(Math.round(t * GP_FPS) + 1, 1, GP_N);
const gpCache = new Map();
function gpLoad(i) {
  if (!gpCache.has(i)) {
    gpCache.set(i, new Promise((res, rej) => {
      const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('gameplay frame ' + i));
      im.src = `gameplay/f${String(i).padStart(4, '0')}.jpg`;
    }));
    if (gpCache.size > 16) gpCache.delete(gpCache.keys().next().value);
  }
  return gpCache.get(i);
}
const texS = mkCanvas(960, 540), texSc = texS.getContext('2d');
const texB = mkCanvas(640, 360), texBc = texB.getContext('2d');
let TVPIC = null;   // this frame's picture: {full, small, blur, col}
async function prepTV(t, shot) {
  if (t >= T_YANK || shot.kind === 'knife') return null;
  const im = await gpLoad(gpIndex(t));
  const pic = { full: im, col: avgColor(t) };
  if (shot.kind === 'game' || shot.tv === 'full') return pic;
  if (shot.tv === 'blur') {
    texBc.filter = 'none'; texBc.drawImage(im, 0, 0, 640, 360);
    texBc.filter = `blur(${shot.tvBlur || 3}px)`; texBc.drawImage(texB, 0, 0); texBc.filter = 'none';
    pic.blur = texB;
  } else { texSc.drawImage(im, 0, 0, 960, 540); pic.small = texS; }
  return pic;
}

// ---------------------------------------------------------------- the party, as a list of depth-sorted things to draw
const beatAt = t => Math.pow(Math.max(0, Math.cos(2 * Math.PI * BEAT * t)), 6);
function lighterFlame(t) {
  if (t < T_FLICK) return 0;
  return E.out(prog(t, T_FLICK, T_FLICK + 0.07)) * (1 - prog(t, T_KICK + 0.02, T_KICK + 0.1));
}
function drawScene(c, C, t, sh, layer) {   // layer: 'main' (everything not in sh.fg) or 'fg' (only sh.fg, for the out-of-focus pass)
  const want = k => (layer === 'fg') === !!(sh.fg && sh.fg.includes(k));
  c.setTransform(1, 0, 0, 1, 0, 0);
  if (layer === 'main') { c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); } else c.clearRect(0, 0, W, H);
  c.setTransform(Q, 0, 0, Q, 0, 0);
  const PG = poseG(t), PL = poseL(t), PD = poseD(t);
  const JG = solve(PG), JL = solve(PL), JD = solve(PD);
  const JE = EXTRAS.map(e => { const P = poseE(e, t); return { e, P, J: solve(P) }; });
  const tvOn = t < T_YANK && TVPIC;
  if (layer === 'main') {
    roomLines(c, C);
    if (tvOn) tvGlow(c, C, TVPIC.col, 1);
    if (want('G')) chairShadow(c, C, JG);
    if (want('L')) bodyShadows(c, C, JL);
    if (want('D')) bodyShadows(c, C, JD);
    for (const x of JE) bodyShadows(c, C, x.J, 0.8);
    if (t >= T_KICK) { propShadow(c, C, flyAt('lighter', t).p, 9, 0.18); propShadow(c, C, flyAt('can', t).p, 24, 0.2); }
  }
  const items = [], add = (k, z, draw) => { if (want(k)) items.push({ z, draw }); };
  // the TV corner, the speaker, the snack table, the outlet
  const off = t >= T_YANK ? { flash: 0.18 * (1 - prog(t, T_YANK, T_YANK + 0.12)) } : null;
  const screen = tvOn ? { img: TVPIC[sh.kind === 'game' || sh.tv === 'full' ? 'full' : sh.tv === 'blur' ? 'blur' : 'small'] } : off;
  for (const it of tvItems(C, screen)) add('tv', it.z, it.draw);
  for (const it of speakerItems(C, t, beatAt(t))) add('room', it.z, it.draw);
  for (const it of tableItems(C)) add('room', it.z, it.draw);
  const pl = plugState(t);
  for (const it of outletItems(C, { p: pl.p, plugged: pl.plugged })) add('outlet', it.z, it.draw);
  // the gamer in his chair (the chair's back is in front of him when we look from behind)
  const ch = chairItems(C), behind = C.pos[2] < CHAIR.z - 30;
  add('G', depth(C, JG.mid), c => {
    for (const u of ch.under) u.draw(c);
    if (!behind) ch.back.draw(c);
    drawBody(c, C, JG, { outline: layer === 'fg' ? 0 : 2.2, props: [controllerProp(JG, 1)] });
    if (behind) ch.back.draw(c);
  });
  // the lady
  add('L', depth(C, JL.mid), c => drawBody(c, C, JL, { figure: true, hair: PL.hairSway }));
  // the drunk guy, with the lighter and the gas can until she kicks them away
  const dProps = [];
  if (t < T_KICK) {
    const fl = lighterFlame(t), up = v3.norm(v3.add([0, 1, 0], v3.mul(JD.F.ch.f, 0.15)));
    const lb = v3.madd(JD.handR, up, -5);
    dProps.push({ side: 'R', depth: C => depth(C, JD.handR) - 2, draw: (c, C) => lighterDraw(c, C, lb, up, 'R', fl, t) });
    const ax = JD.F.base.f, ay = [0, 1, 0], az = JD.F.base.r;
    dProps.push({ side: 'L', depth: C => depth(C, v3.madd(JD.handL, ay, -24)), draw: (c, C) => canItems(C, JD.handL, [ax, ay, az]).draw(c) });
  }
  add('D', depth(C, JD.mid), c => drawBody(c, C, JD, { props: dProps }));
  if (t >= T_KICK) {
    const fl = flyAt('lighter', t), up = rotAxis([0, 1, 0], [0, 0, 1], fl.a), fz = lighterFlame(t);
    add('D', depth(C, fl.p), c => lighterDraw(c, C, v3.madd(fl.p, up, -7.5), up, 'R', fz, t));
    const fc = flyAt('can', t), cay = rotAxis([0, 1, 0], [0, 0, 1], fc.a), cax = rotAxis([1, 0, 0], [0, 0, 1], fc.a);
    add('D', depth(C, fc.p), c => canItems(C, v3.madd(fc.p, cay, 24), [cax, cay, [0, 0, 1]]).draw(c));
  }
  // everybody else
  for (const x of JE) add('E', depth(C, x.J.mid), c => drawBody(c, C, x.J, { props: x.e.cup ? [cupProp(x.J, x.e.cup, x.P.sip)] : [] }));
  items.sort((a, b) => b.z - a.z);
  for (const it of items) it.draw(c);
  c.setTransform(1, 0, 0, 1, 0, 0);
}

// ---------------------------------------------------------------- the knife: black, one pool of light, him sharpening a knife on a steel
const STROKES = [34.05, 34.62, 35.2, 35.72];   // the blade slides down the steel (one "shing" each)
const STROKE_D = 0.26;
function strokeAt(t) {   // which stroke and how far along it (0..1), and the side of the steel
  let i = -1; for (let k = 0; k < STROKES.length; k++) if (t >= STROKES[k] - 0.3) i = k;
  if (i < 0) return { i: 0, u: 0, side: 1, ready: E.inOut(prog(t, T_KNIFE, 34.0)) };
  const t0 = STROKES[i], u = prog(t, t0, t0 + STROKE_D), back = prog(t, t0 - 0.3, t0 - 0.02);
  return { i, u: u > 0 ? E.inOut(u) : 0, back: E.inOut(back), side: i % 2 ? -1 : 1, ready: 1 };
}
const KK = makeTracks([
  [0, baseKeys({ hipH: 189, lean: 0.1, curl: 0.16, headP: 0.42, headR: 0.04, hL: [-12, -70, 40, 1], pL: [-0.8, -0.6, -0.2], pR: [0.8, -0.6, -0.2], look: 0 })],
  [LT.g2 - 0.3, { headP: 0.42, look: 0 }], [LT.g2 + 0.05, { headP: -0.02, headR: -0.06, curl: 0.08, look: 1 }, 'out'],
]);
function poseK(t) {
  const k = sample(KK, t);
  addIdle(k, t, null, 4, 0.5);
  k.hipH += 1.5 * Math.sin(t * 2 * Math.PI * 0.3);   // slow, heavy breathing
  const P = Object.assign({ x: 0, z: 0, th: -Math.PI / 2, kneeOut: 0.2 }, k);
  const fs = standFeet(0, 0, P.th, { R: [16, 2], L: [-16, -2] }); P.footR = fs.R; P.footL = fs.L;
  // the steel in his left hand (pointing up and across to his right), the knife hand following the stroke
  const J0 = solve(Object.assign({}, P, { hR: [14, -80, 40, 1] }));
  const sd = dirIn(J0.F.ch, [0.3, 0.85, 0.42]), st = strokeAt(t);
  const kd = dirIn(J0.F.ch, [-0.95, 0.05, 0.3]);    // the blade lies across the steel, pointing to his left
  const s0 = 92, s1 = 26, b0 = 8, b1 = 56;           // contact: steel tip -> base, blade heel -> tip
  let s = lerp(s0, s1, st.u), b = lerp(b0, b1, st.u);
  if (st.back < 1 && st.i > 0) { s = lerp(s1, s0, st.back); b = lerp(b1, b0, st.back); }
  const n = v3.norm(v3.cross(sd, kd)), lift = st.u > 0 && st.u < 1 ? 0 : 7 * (1 - st.ready * 0.4);
  const contact = v3.madd(J0.handL, sd, s), hilt = v3.madd(v3.madd(contact, kd, -b), n, st.side * (3 + lift));
  P.hRw = [...v3.madd(hilt, kd, -12), 1]; P.fiR = 0;
  P.knife = { sd, kd, n, st };
  return P;
}
function drawKnife(c, t, sh) {
  const C = makeCam(Object.assign({}, sh.cam(t), { sx: 0.6 * noise1(t * 0.6, 1), sy: 0.6 * noise1(t * 0.5, 2) }));
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
  const lit = E.inOut(prog(t, 33.82, 34.12));
  if (t < 33.82) return;
  c.setTransform(Q, 0, 0, Q, 0, 0);
  const P = poseK(t), J = solve(P), K = P.knife;
  // a single light from above: a soft pool round his hands
  const ctr = proj(C, v3.lerp(J.handL, J.neck, 0.35)), r = C.f * 300 / ctr[2];
  const g = c.createRadialGradient(ctr[0], ctr[1] - r * 0.15, 0, ctr[0], ctr[1], r);
  g.addColorStop(0, `rgba(70,70,74,${lit})`); g.addColorStop(0.45, `rgba(34,34,36,${lit})`); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.fillRect(0, 0, DW, DH);
  groundBlob(c, C, 0, 0, 120, 70, 0.0);
  c.globalAlpha = lit;
  const steelProp = { side: 'L', depth: C => depth(C, J.handL) - 3, draw: (c, C) => steelDraw(c, C, v3.madd(J.handL, K.sd, -2), K.sd) };
  const hilt = v3.madd(J.handR, K.kd, 12);
  const st = K.st, glint = st.u > 0 && st.u < 1 ? st.u : 0;
  const flat = v3.norm(v3.sub(v3.sub(C.pos, hilt), v3.mul(K.kd, v3.dot(v3.sub(C.pos, hilt), K.kd))));
  const knifeProp = { side: 'R', depth: C => depth(C, hilt) - 3, draw: (c, C) => knifeDraw(c, C, hilt, K.kd, flat, glint) };
  drawBody(c, C, J, { outline: 1.6, outlineCol: 'rgba(150,150,155,0.5)', haloCol: 'rgba(150,150,155,0.5)', props: [steelProp, knifeProp] });
  // a spark of light where the blade leaves the steel
  for (const t0 of STROKES) {
    const a = bump(t, t0 + STROKE_D - 0.06, 0.16); if (a <= 0) continue;
    const p = proj(C, v3.madd(J.handL, K.sd, 26)), rr = C.f * 22 / p[2] * a;
    const gg = c.createRadialGradient(p[0], p[1], 0, p[0], p[1], rr); gg.addColorStop(0, `rgba(255,255,255,${0.9 * a})`); gg.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gg; circ(c, p[0], p[1], rr); c.fill();
    c.strokeStyle = `rgba(255,255,255,${0.8 * a})`; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(p[0] - rr * 1.6, p[1]); c.lineTo(p[0] + rr * 1.6, p[1]); c.moveTo(p[0], p[1] - rr * 1.6); c.lineTo(p[0], p[1] + rr * 1.6); c.stroke();
  }
  c.globalAlpha = 1;
  c.setTransform(1, 0, 0, 1, 0, 0);
}

// ---------------------------------------------------------------- the gameplay, full frame
function drawGame(c, t, sh) {
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
  if (!TVPIC) return;
  const im = TVPIC.full, z = lerp(1.0, 1.045, E.sine(prog(t, sh.t0, sh.t1)));
  const s = Math.max(W / im.width, H / im.height) * z, w = im.width * s, h = im.height * s;
  c.drawImage(im, (W - w) / 2, (H - h) / 2, w, h);
}

// ---------------------------------------------------------------- shots
const sine = (t, a, b) => E.sine(prog(t, a, b));
const C2 = 3.2, C3 = 5.6, C4 = LT.l1, C4B = 10.7, C5 = 11.55, C6 = 14.4, C7 = 18.6, C8 = 21.3, C9 = 23.3, C10 = 26.0, C11 = 28.3, C12 = 30.0, C13 = 32.3;
const H_SHOTS = [
  // front, from beside the TV: him locked in, the party going on behind him
  { t0: 0, t1: C2, cam: t => ({ pos: [150, 250, 735], tgt: [-25, 225, 100], f: lerp(1050, 1110, sine(t, 0, C2)) }) },
  // over his shoulder: the game on the TV, soft
  { t0: C2, t1: C3, tv: 'blur', tvBlur: 2.5, cam: t => ({ pos: [-45, 410, 20], tgt: [5, 190, 778], f: lerp(1350, 1420, sine(t, C2, C3)) }) },
  // front again: she heads over
  { t0: C3, t1: C4, cam: t => ({ pos: [60, 265, 770], tgt: [75, 245, 0], f: 920 }) },
  // from behind: she points at the TV, then at him
  { t0: C4, t1: C4B, cam: t => ({ pos: [-120, 330, -170], tgt: [60, 215, 560], f: lerp(1250, 1320, sine(t, C4, C4B)) }) },
  // close on him: "Yes." (doesn't even look)
  { t0: C4B, t1: C5, cam: t => ({ pos: [30, 345, 650], tgt: [-60, 262, 340], f: 1700 }) },
  { t0: C5, t1: C6, kind: 'game' },
  // three-quarter front, from his right: "Hmm... okay." "Don't come crying to me..." and off she goes
  { t0: C6, t1: C7, cam: t => ({ pos: [-250, 260, 720], tgt: [50, 225, 300], f: lerp(1150, 1200, sine(t, C6, C7)) }) },
  // the drunk guy: giggles, the lighter, "Huh?" "Huh!"
  { t0: C7, t1: C8, cam: t => ({ pos: [-60, 285, -125], tgt: [-430, 250, -262], f: lerp(1000, 1080, sine(t, C7, C8)) }) },
  // wide: she sprints over and kicks both out of his hands
  { t0: C8, t1: C9, cam: t => ({ pos: [-150, 290, 380], tgt: [-330, 190, -256], f: 1250 }) },
  // "Come on! That was my mac and cheese!"
  { t0: C9, t1: C10, cam: t => ({ pos: [-560, 280, 100], tgt: [-400, 200, -262], f: lerp(930, 990, sine(t, C9, C10)) }) },
  // over his shoulder at her: "Oh no, you gotta leave, dude."
  { t0: C10, t1: C11, fg: ['D'], cam: t => ({ pos: [-640, 300, -460], tgt: [-226, 262, -180], f: lerp(1080, 1130, sine(t, C10, C11)) }) },
  // back to the game
  { t0: C11, t1: C12, cam: t => ({ pos: [-70, 260, 690], tgt: [0, 238, 300], f: lerp(1300, 1360, sine(t, C11, C12)) }) },
  // wide from behind: the drunk guy at the outlet ... unplugged
  { t0: C12, t1: C13, cam: t => ({ pos: [330, 320, 200], tgt: [-110, 160, 700], f: 1250 }) },
  // frozen. then the slow head turn
  { t0: C13, t1: T_KNIFE, cam: t => ({ pos: [30, 345, 650], tgt: [0, 258, 340], f: lerp(1400, 1600, sine(t, C13, T_KNIFE)) }) },
  { t0: T_KNIFE, t1: DUR + 0.01, kind: 'knife', cam: t => ({ pos: [0, 300, -300], tgt: [0, 295 + 10 * sine(t, LT.g2 - 0.3, LT.g2 + 0.2), 0], f: lerp(1100, 1200, sine(t, 34, DUR)) + 160 * sine(t, LT.g2 - 0.15, DUR) }) },
];
const V_SHOTS = [
  { t0: 0, t1: C2, cam: t => ({ pos: [120, 250, 740], tgt: [-5, 215, 100], f: lerp(1250, 1310, sine(t, 0, C2)) }) },
  { t0: C2, t1: C3, tv: 'blur', tvBlur: 2.5, cam: t => ({ pos: [-20, 360, 150], tgt: [0, 200, 778], f: lerp(1550, 1630, sine(t, C2, C3)) }) },
  { t0: C3, t1: C4, cam: t => ({ pos: [60, 265, 770], tgt: [70, 240, 0], f: 1000 }) },
  { t0: C4, t1: C4B, cam: t => ({ pos: [-80, 340, -150], tgt: [60, 215, 560], f: lerp(1300, 1370, sine(t, C4, C4B)) }) },
  { t0: C4B, t1: C5, cam: t => ({ pos: [30, 345, 650], tgt: [-20, 258, 340], f: 1750 }) },
  // the gameplay: close on the TV over his head
  { t0: C5, t1: C6, tv: 'full', fg: ['G'], fgPx: 16, cam: t => ({ pos: [0, 430, 215], tgt: [0, 140, 778], f: lerp(1750, 1850, sine(t, C5, C6)) }) },
  { t0: C6, t1: C7, cam: t => ({ pos: [-200, 260, 720], tgt: [60, 220, 300], f: lerp(1250, 1300, sine(t, C6, C7)) }) },
  { t0: C7, t1: C8, cam: t => ({ pos: [-140, 265, 60], tgt: [-420, 205, -265], f: lerp(1400, 1520, sine(t, C7, C8)) }) },
  { t0: C8, t1: C9, cam: t => ({ pos: [-150, 290, 380], tgt: [-340, 190, -256], f: 1100 }) },
  { t0: C9, t1: C10, cam: t => ({ pos: [-190, 265, 120], tgt: [-450, 200, -280], f: lerp(1350, 1420, sine(t, C9, C10)) }) },
  { t0: C10, t1: C11, fg: ['D'], cam: t => ({ pos: [-640, 300, -330], tgt: [-250, 220, -252], f: lerp(1450, 1520, sine(t, C10, C11)) }) },
  { t0: C11, t1: C12, cam: t => ({ pos: [-60, 260, 690], tgt: [0, 230, 300], f: lerp(1400, 1460, sine(t, C11, C12)) }) },
  { t0: C12, t1: C13, cam: t => ({ pos: [300, 360, 160], tgt: [-110, 160, 700], f: 1150 }) },
  { t0: C13, t1: T_KNIFE, cam: t => ({ pos: [30, 345, 650], tgt: [0, 255, 340], f: lerp(1600, 1800, sine(t, C13, T_KNIFE)) }) },
  { t0: T_KNIFE, t1: DUR + 0.01, kind: 'knife', cam: t => ({ pos: [0, 250, -330], tgt: [0, 240 - 10 * sine(t, LT.g2 - 0.3, LT.g2 + 0.2), 0], f: lerp(1350, 1480, sine(t, 34, DUR)) + 200 * sine(t, LT.g2 - 0.15, DUR) }) },
];
const SHOTS = VERT ? V_SHOTS : H_SHOTS;
const shotAt = t => SHOTS.find(s => t >= s.t0 && t < s.t1) || SHOTS[SHOTS.length - 1];

// ---------------------------------------------------------------- camera shake
const KICKS = [[T_KICK + 0.01, 7, 0.16], [T_YANK + 0.02, 2.2, 0.1], [flyAtFirst('can'), 2, 0.08]];
function flyAtFirst(key) { const b = FLY.bounces[key][0]; return b ? b.t : 99; }
function shakeAt(t) {
  let a = 0;
  for (const [t0, amp, d] of KICKS) a += amp * decay(t, t0, d);
  const hx = 1.4 * noise1(t * 0.5, 1), hy = 1.4 * noise1(t * 0.45, 2);   // gentle handheld drift
  return [hx + a * Math.sin(t * 41), hy + a * Math.sin(t * 35 + 2) * 0.8];
}
function sceneCam(shot, t) {
  const cam = shot.cam(t), sh = shakeAt(t);
  return makeCam(Object.assign({}, cam, { sx: sh[0], sy: sh[1] }));
}

// ---------------------------------------------------------------- one frame: motion-blurred subframes, then the out-of-focus foreground
const lay = mkCanvas(), lctx = lay.getContext('2d');
const BLUR_STOPS = [T_YANK];   // the screen dies on an exact frame
window.renderFrame = async f => {
  const t = f / FPS, shot = shotAt(t);
  if (t >= DUR - 0.08) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); return; }   // cut off mid-word
  TVPIC = await prepTV(t, shot);
  if (shot.kind === 'game') { drawGame(ctx, t, shot); return; }
  let lo = shot.t0, hi = shot.t1 - 1e-4;
  for (const b of BLUR_STOPS) { if (b <= t) lo = Math.max(lo, b); else hi = Math.min(hi, b - 1e-4); }
  for (let k = 0; k < NSUB; k++) {
    const tk = clamp(t + ((k + 0.5) / NSUB - 0.5) * SHUTTER / FPS, lo, hi);
    if (shot.kind === 'knife') drawKnife(tctx, tk, shot); else drawScene(tctx, sceneCam(shot, tk), tk, shot, 'main');
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1 / (k + 1); ctx.drawImage(tmp, 0, 0);
  }
  ctx.globalAlpha = 1;
  if (shot.fg) {
    drawScene(lctx, sceneCam(shot, t), t, shot, 'fg');
    ctx.filter = `blur(${((shot.fgPx || 6) * Q).toFixed(1)}px)`; ctx.drawImage(lay, 0, 0); ctx.filter = 'none';
  }
};
window.NFRAMES = Math.round(FPS * DUR);

// ---------------------------------------------------------------- timing for the soundtrack (node render.js events cues.json)
const r3 = v => Math.round(v * 1000) / 1000;
const stepCues = R => R.steps.map(s => ({ t: r3(s.t), foot: s.foot, x: Math.round(s.x), z: Math.round(s.z), v: Math.round(s.v), last: s.last }));
window.CUES = {
  dur: DUR, fps: FPS, lines: LT,
  T: { WALK_IN: T_WALK_IN, OKAY: T_OKAY, FAIL: T_FAIL, WALK_OFF: T_WALK_OFF, FLICK: T_FLICK, RUN: T_RUN, KICK: T_KICK, CHEESE: T_CHEESE,
       LEAVE: T_LEAVE, SULK: T_SULK, YANK: T_YANK, KNIFE: T_KNIFE, GAME_LEN },
  shots: SHOTS.map(s => ({ t0: r3(s.t0), t1: r3(Math.min(s.t1, DUR)), kind: s.kind || 'scene', fg: s.fg || null, cam: s.cam ? s.cam((s.t0 + Math.min(s.t1, DUR)) / 2).pos : null, tgt: s.cam ? s.cam((s.t0 + Math.min(s.t1, DUR)) / 2).tgt : null })),
  stepsL1: stepCues(W_L1), stepsL2: stepCues(W_L2), stepsL3: stepCues(W_L3), stepsD: stepCues(W_D),
  bounces: { lighter: FLY.bounces.lighter.map(b => ({ t: r3(b.t), v: Math.round(b.v) })), can: FLY.bounces.can.map(b => ({ t: r3(b.t), v: Math.round(b.v) })) },
  strokes: STROKES, strokeD: STROKE_D, plugDrop: r3(T_YANK + 0.75 + Math.sqrt((plugState(T_YANK + 0.7).p[1] - 5) * 2 / 2200)),
  crouch: r3(W_D.t1 + 0.05), dPos: [D0[0], D0[1]], d1: D1, lPos: { A: LA, B: LB, C: LC, D: LD }, gPos: [G0.x, G0.z], tv: [0, TV.cy, TV.z], speaker: [SPEAKER.x, 120, SPEAKER.z],
  outlet: OUTLET, canRest: CAN_REST, kickTgt: KICK_TGT,
};
