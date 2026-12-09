'use strict';
// ---------------------------------------------------------------- shots
const sine = (t, a, b) => E.sine(prog(t, a, b));
const C1 = T_UNCOVER - 0.05, C2 = S3_T0, C3 = S3_T1, C4 = T_ARC1 + 0.2, C5 = T_IDEA + 0.4, C6 = T_PEEK - 0.3, C7 = T_SPIN - 0.12;
/* the walk round the sign is cut in two at the moment A is right behind it (seen from above): the first half from the
   south-west, the second from the south-east, so neither camera ever has A straight behind B */
const C_MID = (() => { for (let t = T_ARC0; t < T_ARC1; t += 0.005) { const a = aRoot(t); let p = Math.atan2(a[1] - SIGN.z, a[0] - SIGN.x); if (p < -0.5) p += TAU; if (p < Math.PI / 2) return t; } return (T_ARC0 + T_ARC1) / 2; })();
const orbit = (az, dist, h, tgt, f) => ({ pos: [tgt[0] + dist * Math.cos(az), h, tgt[2] + dist * Math.sin(az)], tgt, f });
const SIGN_T = [SIGN.x, 170, SIGN.z];
const H_SHOTS = [
  // wide: A counting at the left, B running about, the sign at the right
  { t0: 0, t1: C1, cam: t => ({ pos: [30, 280, -760], tgt: [30, 210, 0], f: lerp(1250, 1285, sine(t, 0, C1)) }) },
  // A: "...ten", turns round. "Ready or not, here I come!"
  { t0: C1, t1: C2, cam: t => ({ pos: [-90, 270, -600], tgt: [-250, 210, -60], f: lerp(1250, 1300, sine(t, C1, C2)) }) },
  // over his shoulder, walking up: nothing out here but a STOP sign
  { t0: C2, t1: C3, cam: t => { const a = aRoot(t); return { pos: S3_CAM(a), tgt: [SIGN.x, 250, SIGN.z - 20], f: 950 }; } },
  // right round it (B shuffling round the post): from the south-west, then the south-east
  { t0: C3, t1: C_MID, cam: t => orbit(-2 * Math.PI / 3, 760, 609, SIGN_T, lerp(1700, 1730, sine(t, C3, C_MID))) },
  { t0: C_MID, t1: C4, cam: t => orbit(-Math.PI / 3, 760, 609, SIGN_T, lerp(1730, 1760, sine(t, C_MID, C4))) },
  // "Where'd he go?" (he's right there)
  { t0: C4, t1: C5, cam: t => ({ pos: [345, 280, -600], tgt: [345, 215, 0], f: lerp(1300, 1330, sine(t, C4, C5)) }) },
  // the bait: he turns away and strolls off. "Man, I'm starving..."
  { t0: C5, t1: C6, cam: t => ({ pos: [700, 300, -450], tgt: [480, 240, -20], f: 1250 }) },
  // wide: B peeks... "Wait! I want pizza!"
  { t0: C6, t1: C7, cam: t => ({ pos: [445, 300, -700], tgt: [445, 215, 0], f: 1250 }) },
  // the two of them: spun round. "Found you."
  { t0: C7, t1: DUR + 0.01, cam: t => ({ pos: [545, 285, -650], tgt: [545, 210, -30], f: lerp(1250, 1330, sine(t, C7, DUR)) }) },
];
const V_SHOTS = [
  { t0: 0, t1: C1, cam: t => { const x = lerp(-20, 30, sine(t, 0.5, 2.3)); return { pos: [x, 285, -1000], tgt: [x, 225, 0], f: lerp(1300, 1330, sine(t, 0, C1)) }; } },   // straight on: A, B and the sign side by side
  { t0: C1, t1: C2, cam: t => ({ pos: [-110, 270, -620], tgt: [-250, 230, -60], f: lerp(1500, 1560, sine(t, C1, C2)) }) },
  { t0: C2, t1: C3, cam: t => { const a = aRoot(t); return { pos: S3_CAM(a), tgt: [SIGN.x, 250, SIGN.z - 15], f: 1250 }; } },
  { t0: C3, t1: C_MID, cam: t => orbit(-2 * Math.PI / 3, 760, 609, SIGN_T, lerp(1600, 1630, sine(t, C3, C_MID))) },
  { t0: C_MID, t1: C4, cam: t => orbit(-Math.PI / 3, 760, 609, SIGN_T, lerp(1630, 1660, sine(t, C_MID, C4))) },
  { t0: C4, t1: C5, cam: t => ({ pos: [345, 290, -780], tgt: [345, 220, 0], f: lerp(1500, 1530, sine(t, C4, C5)) }) },
  { t0: C5, t1: C6, cam: t => ({ pos: [760, 300, -650], tgt: [460, 240, -20], f: 1450 }) },
  { t0: C6, t1: C7, cam: t => ({ pos: [445, 310, -900], tgt: [445, 230, 0], f: 1500 }) },
  { t0: C7, t1: DUR + 0.01, cam: t => ({ pos: [545, 295, -860], tgt: [545, 225, -30], f: lerp(1500, 1580, sine(t, C7, DUR)) }) },
];
const SHOTS = VERT ? V_SHOTS : H_SHOTS;
const shotAt = t => t < 0 ? SHOTS[0] : SHOTS.find(s => t >= s.t0 && t < s.t1) || SHOTS[SHOTS.length - 1];

// a slow handheld drift (no shakes in this one)
const driftAt = t => [1.1 * noise1(t * 0.5, 1), 1.1 * noise1(t * 0.45, 2)];
const sceneCam = (shot, t) => { const d = driftAt(t); return makeCam(Object.assign({}, shot.cam(t), { sx: d[0], sy: d[1] })); };

// ---------------------------------------------------------------- one picture
function drawScene(c, C, t) {
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  c.setTransform(Q, 0, 0, Q, 0, 0);
  const JA = solve(poseA(t)), JB = solve(poseB(t));
  signShadow(c, C); bodyShadows(c, C, JA); bodyShadows(c, C, JB);
  const items = [
    { z: depth(C, JA.mid), draw: c => drawBody(c, C, JA) },
    { z: depth(C, JB.mid), draw: c => drawBody(c, C, JB) },
    { z: signDepth(C), draw: c => drawSign(c, C) },
  ];
  items.sort((a, b) => b.z - a.z);
  for (const it of items) it.draw(c);
  c.setTransform(1, 0, 0, 1, 0, 0);
}

// ---------------------------------------------------------------- a frame: motion-blurred subframes (never across a cut)
// subframes are averaged in groups of up to 8, then the groups are averaged (an 8-bit running average over many
// subframes would round the later ones away)
const grp = mkCanvas(), grpc = grp.getContext('2d');
window.renderFrame = f => {
  const t = f / FPS, shot = shotAt(t), lo = shot.t0, hi = shot.t1 - 1e-4, n = NSUB, ng = Math.ceil(n / 8);
  let done = 0;
  for (let g = 0; g < ng; g++) {
    const k0 = Math.round(g * n / ng), k1 = Math.round((g + 1) * n / ng), dst = ng > 1 ? grpc : ctx;
    for (let k = k0; k < k1; k++) {
      const tk = clamp(t + ((k + 0.5) / n - 0.5) * SHUTTER / FPS, lo, hi);
      drawScene(tctx, sceneCam(shot, tk), tk);
      dst.setTransform(1, 0, 0, 1, 0, 0); dst.globalAlpha = 1 / (k - k0 + 1); dst.drawImage(tmp, 0, 0);
    }
    if (ng > 1) { done += k1 - k0; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = (k1 - k0) / done; ctx.drawImage(grp, 0, 0); }
  }
  ctx.globalAlpha = 1;
};
window.NFRAMES = Math.round(FPS * DUR);

// ---------------------------------------------------------------- timing for the soundtrack (node render.js events cues.json)
const r3 = v => Math.round(v * 1000) / 1000;
function ear(t, p) {   // where a sound at world point p sits in the picture: pan -1..1 and distance from the camera
  const C = makeCam(shotAt(t).cam(t)), q = proj(C, p), d = v3.len(v3.sub(p, C.pos));
  const pan = q[2] > C.near ? (q[0] / DW) * 2 - 1 : Math.sign(v3.dot(v3.sub(p, C.pos), C.right));
  return { pan: r3(clamp(pan, -1, 1)), dist: Math.round(d) };
}
function stepCues(segs, who, clock = x => x) {
  const out = [];
  for (const s of segs) {
    if (s.kind === 'walk') {
      for (const st of s.W.steps) {
        if (clock(st.t) < st.t - 1e-6) continue;   // (B's last steps never happen: he froze)
        out.push(Object.assign({ t: r3(st.t), foot: st.foot, v: Math.round(st.v), last: st.last, run: s.W.o.halfW < 8, who }, ear(st.t, [st.x, 0, st.z])));
      }
    } else {
      for (const st of s.plan.steps) out.push(Object.assign({ t: r3(st.t), foot: st.foot, v: 0, d: Math.round(st.d), shuffle: true, who }, ear(st.t, [st.x, 0, st.z])));
    }
  }
  return out.filter(s => s.t > -0.1 && s.t < DUR);
}
const headOf = (pose, t) => solve(pose(t)).head;
const handOf = (pose, t, s = 'R') => solve(pose(t))['hand' + s];
window.CUES = {
  dur: DUR, fps: FPS, lines: LT,
  T: { HIDE: T_HIDE, UNCOVER: T_UNCOVER, TURN_A: T_TURN_A, TURNED_A: T_TURNED_A, WALK: T_WALK, ARRIVE: T_ARRIVE, ARC0: T_ARC0, ARC1: T_ARC1,
       FACE: T_FACE, IDEA: T_IDEA, AWAY: T_AWAY, BAIT0: T_BAIT0, PEEK: T_PEEK, POP: T_POP, SPIN: T_SPIN, FREEZE: TW_STOP + FZ_D, SLUMP: T_SLUMP,
       RUN1: T_RUN1, SPOT: T_SPOT, RUN2: T_RUN2, RUN3: T_RUN3, SIDE0: T_SIDE0,
       RUB0: LT.a2 + 0.05, RUB1: wordT('a2', 'here'), SCR0: LT.a3 + 0.12, SCR1: lineEnd('a3') + 0.12, BEL0: T_AWAY + 0.3, BEL1: wordT('a4', 'guess') - 0.2,
       SHRUG: wordT('a4', 'guess'), FOUND: LT.a5 },
  a1Num: A1_NUM,
  steps: [...stepCues(A_SEGS, 'A'), ...stepCues(B_SEGS, 'B', bClock)].sort((a, b) => a.t - b.t),
  ears: {
    a1: ear(LT.a1 + 1, headOf(poseA, LT.a1 + 1)), a2: ear(LT.a2 + 0.6, headOf(poseA, LT.a2 + 0.6)), a3: ear(LT.a3 + 0.3, headOf(poseA, LT.a3 + 0.3)),
    a4: ear(LT.a4 + 1.5, headOf(poseA, LT.a4 + 1.5)), b1: ear(LT.b1 + 0.8, headOf(poseB, LT.b1 + 0.8)), a5: ear(LT.a5 + 0.2, headOf(poseA, LT.a5 + 0.2)),
    hide: ear(T_HIDE, [SIGN.x, 250, SIGN.z]), rub: ear(LT.a2 + 0.4, handOf(poseA, LT.a2 + 0.4)), scratch: ear(LT.a3 + 0.3, handOf(poseA, LT.a3 + 0.3)),
    idea: ear(T_IDEA, handOf(poseA, T_IDEA)), belly: ear(T_AWAY + 0.6, handOf(poseA, T_AWAY + 0.6)), shrug: ear(wordT('a4', 'guess'), headOf(poseA, wordT('a4', 'guess'))),
    grip: ear(T_PEEK + 0.4, handOf(poseB, T_PEEK + 0.4)), pop: ear(T_POP + 0.1, headOf(poseB, T_POP + 0.1)), spin: ear(T_SPIN + 0.1, headOf(poseA, T_SPIN + 0.1)),
    freeze: ear(TW_STOP + FZ_D, headOf(poseB, TW_STOP + FZ_D)), slump: ear(T_SLUMP + 0.3, headOf(poseB, T_SLUMP + 0.3)), smug: ear(T_SLUMP + 0.3, headOf(poseA, T_SLUMP + 0.3)),
    panic: ear(0.5, headOf(poseB, 0.5)), spot: ear(T_SPOT, headOf(poseB, T_SPOT)), uncover: ear(T_UNCOVER + 0.1, headOf(poseA, T_UNCOVER + 0.1)),
    chin: ear(T_ARRIVE + 0.2, handOf(poseA, T_ARRIVE + 0.2)), back: ear(T_ARC0 + 0.3, headOf(poseA, T_ARC0 + 0.3)), point: ear(T_SPIN + 0.2, handOf(poseA, T_SPIN + 0.2)),
  },
  shots: SHOTS.map(s => ({ t0: r3(s.t0), t1: r3(Math.min(s.t1, DUR)) })),
};

// ---------------------------------------------------------------- design check: EXTRA=test=top node render.js stills ... (from above, both guys' paths)
if (PRM.get('test') === 'top') window.renderFrame = f => {
  const t = f / FPS, C = makeCam({ pos: [180, 2200, -1], tgt: [180, 0, 0], f: 1300 });
  drawScene(ctx, C, t);
  ctx.setTransform(Q, 0, 0, Q, 0, 0); ctx.fillStyle = 'rgba(220,0,0,0.6)';
  for (let k = 0; k < 400; k++) { const tk = k * DUR / 400; for (const [r, col] of [[aRoot(tk), 'rgba(220,0,0,0.5)'], [bRoot(tk), 'rgba(0,90,220,0.5)']]) { const p = proj(C, [r[0], 0, r[1]]); ctx.fillStyle = col; circ(ctx, p[0], p[1], 2); ctx.fill(); } }
};
