'use strict';
// ---------------------------------------------------------------- shots
const sine = (t, a, b) => E.sine(prog(t, a, b));
const C1 = 1.72, C2 = T_GIVE + 0.05, C3 = T_CLANK + 0.1, C4 = T_CRASH;
const H_SHOTS = [
  // wide: A on the bench grinding out curls, B strolls in from the right. "Wow,"
  { t0: 0, t1: C1, cam: t => ({ pos: [150, 290, -660], tgt: [150, 228, 0], f: lerp(1220, 1250, sine(t, 0, C1)) }) },
  // closer, from A's side: stuck halfway up a rep, B leaning over him. "...you're feeling really weak today."
  { t0: C1, t1: C2, cam: t => ({ pos: [-110, 250, -540], tgt: [140, 205, 0], f: lerp(1200, 1250, sine(t, C1, C2)) }) },
  // low: A looks up, holds it out to the side, lets go. CLANK.
  { t0: C2, t1: C3, cam: t => ({ pos: [150, 165, -600], tgt: [100, 180, -40], f: lerp(1180, 1220, sine(t, C2, C3)) }) },
  // wide: stands, grabs him, up over his head and out of the picture
  { t0: C3, t1: C4, cam: t => ({ pos: [250, 330, -770], tgt: [250, 300, 0], f: 1150 }) },
  // A: brushes his hands off. "Yeah."
  { t0: C4, t1: DUR + 0.01, cam: t => ({ pos: [330, 250, -640], tgt: [120, 205, 0], f: lerp(1250, 1290, sine(t, C4, DUR)) }) },
];
const V_SHOTS = [
  { t0: 0, t1: C1, cam: t => ({ pos: [150, 270, -700], tgt: [130, 250, 0], f: lerp(1450, 1490, sine(t, 0, C1)) }) },
  { t0: C1, t1: C2, cam: t => ({ pos: [-60, 250, -560], tgt: [125, 225, 0], f: lerp(1300, 1350, sine(t, C1, C2)) }) },
  { t0: C2, t1: C3, cam: t => ({ pos: [160, 160, -660], tgt: [125, 215, -40], f: lerp(1300, 1340, sine(t, C2, C3)) }) },
  { t0: C3, t1: C4, cam: t => ({ pos: [230, 330, -900], tgt: [230, 330, 0], f: 1450 }) },
  { t0: C4, t1: DUR + 0.01, cam: t => ({ pos: [300, 260, -700], tgt: [140, 235, 0], f: lerp(1450, 1490, sine(t, C4, DUR)) }) },
];
const SHOTS = VERT ? V_SHOTS : H_SHOTS;
const shotAt = t => t < 0 ? SHOTS[0] : SHOTS.find(s => t >= s.t0 && t < s.t1) || SHOTS[SHOTS.length - 1];

// a slow handheld drift, and a jolt when he lands somewhere off to the right
const driftAt = t => [1.1 * noise1(t * 0.5, 1) + 6 * decay(t, T_CRASH, 0.07) * Math.sin(TAU * 13 * (t - T_CRASH)), 1.1 * noise1(t * 0.45, 2) + 8 * decay(t, T_CRASH, 0.07) * Math.sin(TAU * 11 * (t - T_CRASH) + 1)];
const sceneCam = (shot, t) => { const d = driftAt(t); return makeCam(Object.assign({}, shot.cam(t), { sx: d[0], sy: d[1] })); };

// ---------------------------------------------------------------- one picture
function drawScene(c, C, t) {
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  c.setTransform(Q, 0, 0, Q, 0, 0);
  const JA = solve(poseA(t)), JB = t < B_GONE ? solve(poseB(t)) : null, D = dbAt(t, JA);
  benchShadow(c, C); dbShadow(c, C, D); bodyShadows(c, C, JA); if (JB) bodyShadows(c, C, JB);
  drawBench(c, C);
  // the dumbbell goes with his arm while it's in (or just out of) his hand, then lies about like anything else
  const early = t < T_DROP + 0.1;
  const propsA = t < T_DROP ? dbProps(JA, D) : early ? [{ side: 'R', draw: (c2, C2) => drawDumbbell(c2, C2, D), depth: C2 => depth(C2, JA.handR) + 50 }] : [];
  const items = [];
  const drawA = only => c2 => drawBody(c2, C, JA, { props: propsA, only });
  if (JB && t > T_GRAB - 0.3 && t < T_LIFT1 + 0.1) {
    // A's near arm is in front of B (it holds B's near side), the rest of him behind
    const nearArm = ch => ch.kind === 'arm' && ch.s === 'R';
    items.push({ z: depth(C, JA.mid) + 1, draw: drawA(ch => !nearArm(ch)) }, { z: depth(C, JA.mid), draw: c2 => drawBody(c2, C, JB) }, { z: depth(C, JA.mid) - 1, draw: drawA(nearArm) });
  } else if (JB && t >= T_LIFT1 + 0.1 && t < T_REL + 0.2) {
    items.push({ z: depth(C, JA.mid) + 1, draw: c2 => drawBody(c2, C, JB) }, { z: depth(C, JA.mid), draw: drawA() });   // (we look up at B: A's hands are under him)
  } else {
    items.push({ z: depth(C, JA.mid), draw: drawA() });
    if (JB) items.push({ z: depth(C, JB.mid), draw: c2 => drawBody(c2, C, JB) });
  }
  if (!early) items.push({ z: depth(C, D.ctr), draw: c2 => drawDumbbell(c2, C, D) });
  items.sort((a, b) => b.z - a.z);
  for (const it of items) it.draw(c);
  c.setTransform(1, 0, 0, 1, 0, 0);
}

// ---------------------------------------------------------------- a frame: motion-blurred subframes (never across a cut)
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
function stepCues(segs, who) {
  const out = [];
  for (const s of segs) {
    if (s.kind === 'walk') for (const st of s.W.steps) out.push(Object.assign({ t: r3(st.t), foot: st.foot, v: Math.round(st.v), last: st.last, who }, ear(st.t, [st.x, 0, st.z])));
    else for (const st of s.plan.steps) out.push(Object.assign({ t: r3(st.t), foot: st.foot, v: 0, d: Math.round(st.d), shuffle: true, who }, ear(st.t, [st.x, 0, st.z])));
  }
  return out.filter(s => s.t > -0.1 && s.t < T_GRAB);
}
const headOf = (pose, t) => solve(pose(t)).head;
const handOf = (pose, t, s = 'R') => solve(pose(t))['hand' + s];
window.CUES = {
  dur: DUR, fps: FPS, lines: LT,
  T: { REP2: T_REP2, GIVE: T_GIVE, GLARE0: T_GLARE0, GLARE1: T_GLARE1, OUT0: T_OUT0, OUT1: T_OUT1, DROP: T_DROP, CLANK: T_CLANK,
       RISE0: T_RISE0, RISE1: T_RISE1, STEP0: T_STEP0, GRAB: T_GRAB, LIFT1: T_LIFT1, OVER: T_OVER, WIND: T_WIND, THROW: T_THROW, REL: T_REL,
       FOLLOW: T_FOLLOW, DUST0: T_DUST0, DUST1: T_DUST1, CRASH: T_CRASH, B_STOP: T_B_STOP },
  drop: { vImp: Math.round(DROP.vImp), hop: Math.round(DROP.hop), tHop: r3(T_CLANK + 2 * DROP.hop / G) },
  steps: [...stepCues(B_SEGS, 'B'),
    { t: r3(T_STEP0 + 0.22), foot: 'L', v: 0, who: 'A', ...ear(T_STEP0 + 0.22, A_FL1) }, { t: r3(T_FOLLOW + 0.24), foot: 'R', v: 0, who: 'A', ...ear(T_FOLLOW + 0.24, A_FR2) }].sort((a, b) => a.t - b.t),
  ears: {
    a1: ear(LT.a1 + 0.2, headOf(poseA, LT.a1 + 0.2)), b1: ear(LT.b1 + 1.2, headOf(poseB, LT.b1 + 1.2)),
    curl: ear(1.5, handOf(poseA, 1.5)), strainA: ear(2.5, headOf(poseA, 2.5)), clank: ear(T_CLANK, DROP.at(T_CLANK).ctr),
    bench: ear(T_RISE0 + 0.1, [0, 100, 0]), grab: ear(T_GRAB, handOf(poseA, T_GRAB)), lift: ear(T_LIFT1, headOf(poseB, T_LIFT1)),
    over: ear(T_OVER, headOf(poseB, T_OVER)), throw: ear(T_REL, headOf(poseA, T_REL)), gasp: ear(T_GRAB + 0.1, headOf(poseB, T_GRAB + 0.1)),
    fly: ear(T_REL + 0.25, headOf(poseB, T_REL + 0.25)), dust: ear(T_DUST0 + 0.2, handOf(poseA, T_DUST0 + 0.2)), flinch: ear(T_CLANK + 0.05, headOf(poseB, T_CLANK + 0.05)),
  },
  shots: SHOTS.map(s => ({ t0: r3(s.t0), t1: r3(Math.min(s.t1, DUR)) })),
};
