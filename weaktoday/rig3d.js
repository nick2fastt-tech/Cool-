'use strict';
// ---------------------------------------------------------------- 3D stick rig (same proportions as the earlier stickmen)
const RIG = { SPL: 75, SPU: 75, NECK: 10, HR: 33, UP: 86, FO: 84, TH: 98, SH: 98, R: 7.5, RT: 8.1, SHO: 13, HAND: 9.4, FING: 23 };
const INK = [11, 11, 11], INK_FAR = [50, 50, 50];
const rgb = (c, a = 1) => a >= 1 ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

// ---------------------------------------------------------------- perspective camera (screen coords in design px)
function makeCam(c) {   // c: {pos, tgt, f, roll, sx, sy}
  const fwd = v3.norm(v3.sub(c.tgt, c.pos));
  let right = v3.norm(v3.cross([0, 1, 0], fwd)), up = v3.cross(fwd, right);
  if (c.roll) {
    const cs = Math.cos(c.roll), sn = Math.sin(c.roll), r = right, u = up;
    right = v3.add(v3.mul(r, cs), v3.mul(u, sn)); up = v3.sub(v3.mul(u, cs), v3.mul(r, sn));
  }
  return { pos: c.pos, fwd, right, up, f: c.f, cx: DW / 2 + (c.sx || 0), cy: DH / 2 + (c.sy || 0), near: 14 };
}
function proj(C, p) {
  const dx = p[0] - C.pos[0], dy = p[1] - C.pos[1], dz = p[2] - C.pos[2];
  const z = dx * C.fwd[0] + dy * C.fwd[1] + dz * C.fwd[2];
  const x = dx * C.right[0] + dy * C.right[1] + dz * C.right[2], y = dx * C.up[0] + dy * C.up[1] + dz * C.up[2];
  const zz = Math.max(z, 0.5);
  return [C.cx + C.f * x / zz, C.cy - C.f * y / zz, z];
}
const depth = (C, p) => (p[0] - C.pos[0]) * C.fwd[0] + (p[1] - C.pos[1]) * C.fwd[1] + (p[2] - C.pos[2]) * C.fwd[2];

// a 2D capsule (hull of two circles), one path so there are no seams
const GUARD = 2500;   // huge off-screen coordinates upset the rasterizer: cull, and clip long bones to a guard band
function capsule(c, ax, ay, ra, bx, by, rb) {
  if (Math.max(ax + ra, bx + rb) < -40 || Math.min(ax - ra, bx - rb) > DW + 40 || Math.max(ay + ra, by + rb) < -40 || Math.min(ay - ra, by - rb) > DH + 40) return;
  if (Math.max(Math.abs(ax - DW / 2), Math.abs(ay - DH / 2), Math.abs(bx - DW / 2), Math.abs(by - DH / 2)) > GUARD) {
    let t0 = 0, t1 = 1; const ex = bx - ax, ey = by - ay;
    const lim = [[-ex, ax - (DW / 2 - GUARD)], [ex, (DW / 2 + GUARD) - ax], [-ey, ay - (DH / 2 - GUARD)], [ey, (DH / 2 + GUARD) - ay]];
    for (const [pp, qq] of lim) {
      if (Math.abs(pp) < 1e-9) { if (qq < 0) return; continue; }
      const r = qq / pp; if (pp < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r);
    }
    if (t0 > t1) return;
    const nax = ax + ex * t0, nay = ay + ey * t0, nbx = ax + ex * t1, nby = ay + ey * t1, nra = lerp(ra, rb, t0), nrb = lerp(ra, rb, t1);
    ax = nax; ay = nay; bx = nbx; by = nby; ra = Math.min(nra, GUARD); rb = Math.min(nrb, GUARD);
  }
  const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy);
  c.beginPath();
  if (d <= Math.abs(ra - rb) + 1e-6) { if (ra >= rb) c.arc(ax, ay, ra, 0, 2 * Math.PI); else c.arc(bx, by, rb, 0, 2 * Math.PI); c.fill(); return; }
  const al = Math.atan2(dy, dx), ph = Math.acos(clamp((ra - rb) / d, -1, 1));
  c.arc(ax, ay, ra, al + ph, al + 2 * Math.PI - ph);
  c.arc(bx, by, rb, al - ph, al + ph);
  c.closePath(); c.fill();
}
// a 3D bone: capsule between two world points with world radii, clipped at the near plane
function bone(c, C, a, b, ra, rb = ra) {
  let pa = proj(C, a), pb = proj(C, b);
  if (pa[2] < C.near && pb[2] < C.near) return;
  if (pa[2] < C.near || pb[2] < C.near) {
    const k = (C.near - pa[2]) / (pb[2] - pa[2]), m = v3.lerp(a, b, k), rm = lerp(ra, rb, k);
    if (pa[2] < C.near) { pa = proj(C, m); ra = rm; } else { pb = proj(C, m); rb = rm; }
  }
  capsule(c, pa[0], pa[1], C.f * ra / pa[2], pb[0], pb[1], C.f * rb / pb[2]);
}
function ball(c, C, p, r) {
  const q = proj(C, p); if (q[2] < C.near) return;
  const sr = C.f * r / q[2]; if (q[0] + sr < -40 || q[0] - sr > DW + 40 || q[1] + sr < -40 || q[1] - sr > DH + 40) return;
  circ(c, q[0], q[1], sr); c.fill();
}

// two-bone IK in 3D: root A, target T, bone lengths, pole = direction the middle joint should bend toward
function ik3(A, T, l1, l2, pole) {
  const d = v3.sub(T, A), dist = v3.len(d), dd = clamp(dist, Math.abs(l1 - l2) + 0.5, l1 + l2 - 0.4);
  const u = dist > 1e-6 ? v3.mul(d, 1 / dist) : [0, -1, 0];
  let v = v3.sub(pole, v3.mul(u, v3.dot(pole, u)));
  if (v3.len(v) < 1e-6) v = Math.abs(u[1]) < 0.9 ? v3.cross(u, [0, 1, 0]) : v3.cross(u, [1, 0, 0]);
  v = v3.norm(v);
  const ca = clamp((l1 * l1 + dd * dd - l2 * l2) / (2 * l1 * dd), -1, 1), sa = Math.sqrt(1 - ca * ca);
  return { mid: v3.add(A, v3.add(v3.mul(u, l1 * ca), v3.mul(v, l1 * sa))), end: v3.add(A, v3.mul(u, dd)) };
}

// ---------------------------------------------------------------- body frames
// frame = {r, u, f} unit vectors (the character's right, up, forward). heading th: forward = (cos th, 0, sin th)
const headingFrame = th => ({ r: [Math.sin(th), 0, -Math.cos(th)], u: [0, 1, 0], f: [Math.cos(th), 0, Math.sin(th)] });
const rotFrame = (fr, ax, a) => a ? { r: rotAxis(fr.r, ax, a), u: rotAxis(fr.u, ax, a), f: rotAxis(fr.f, ax, a) } : fr;
const inFrame = (fr, o, v) => [o[0] + fr.r[0] * v[0] + fr.u[0] * v[1] + fr.f[0] * v[2], o[1] + fr.r[1] * v[0] + fr.u[1] * v[1] + fr.f[1] * v[2], o[2] + fr.r[2] * v[0] + fr.u[2] * v[1] + fr.f[2] * v[2]];
const dirIn = (fr, v) => v3.norm(inFrame(fr, [0, 0, 0], v));
// lean: forward pitch (+ = bend forward), roll: side bend (+ = toward own right), twist: turn (+ = to own right)
function bodyFrames(P) {
  const base = headingFrame(P.th);
  let pel = rotFrame(base, base.u, P.ptw || 0);
  pel = rotFrame(pel, pel.r, P.lean); pel = rotFrame(pel, pel.f, -(P.roll || 0));
  let ch = rotFrame(pel, pel.u, P.twist || 0); ch = rotFrame(ch, ch.r, P.curl || 0); ch = rotFrame(ch, ch.f, -(P.roll2 || 0));
  let hd = rotFrame(ch, ch.r, P.headP || 0); hd = rotFrame(hd, hd.f, -(P.headR || 0)); hd = rotFrame(hd, hd.u, P.headY || 0);
  return { base, pel, ch, hd };
}

/* solve a pose into joint positions.
   P: x, z, th, hipH, hipF, hipR, lean, roll, twist, curl, ptw, headP, headR,
      hR/hL [r, u, f, sp]  hand target: sp=1 chest frame from the shoulder, sp=0 pelvis frame from the hip
      hRb/hLb [r, u, f, w] hand target in the heading frame from the shoulder (along his line), weight w
      pRb/pLb [r, u, f, w] elbow pole in the heading frame, weight w
      hRw/hLw [x, y, z, w] optional world target blended in with weight w
      kR/kL [r, u, f, w]   optional "hand on knee" target (pelvis-frame offset from that knee), weight w
      pR/pL [r, u, f]      elbow pole (chest frame), fiR/fiL finger 0..1, fdR/fdL [r, u, f, w] finger direction override
      footR/footL [x, y, z] world foot targets, kpole knee pole tweak */
function solve(P, RG = RIG) {   // RG: bone lengths (the guys by default)
  const F = bodyFrames(P), J = { F, P };
  J.hip = inFrame(F.base, [P.x, 0, P.z], [P.hipR || 0, P.hipH, P.hipF || 0]);
  J.mid = v3.madd(J.hip, F.pel.u, RG.SPL);
  J.neck = v3.madd(J.mid, F.ch.u, RG.SPU);
  J.sh = v3.madd(J.neck, F.ch.u, -RG.SHO);
  J.head = v3.madd(J.neck, F.hd.u, RG.NECK + RG.HR);
  for (const s of ['R', 'L']) {
    const sg = s === 'R' ? 1 : -1;
    const pf = v3.norm([F.pel.f[0], 0, F.pel.f[2]]), pr = v3.norm([F.pel.r[0], 0, F.pel.r[2]]);   // knees follow the (bladed) hips
    const kp = v3.norm(v3.add(pf, v3.add(v3.mul(pr, sg * (P.kneeOut ?? 0.18)), [0, 0.05, 0])));
    const leg = ik3(J.hip, P['foot' + s], RG.TH, RG.SH, kp);
    J['knee' + s] = leg.mid; J['foot' + s] = leg.end;
  }
  for (const s of ['R', 'L']) {
    const h = P['h' + s], sg = s === 'R' ? 1 : -1;
    let tg = v3.lerp(inFrame(F.pel, J.hip, h), inFrame(F.ch, J.sh, h), h[3]);
    const side = v3.add(v3.mul(F.ch.r, sg * SIDE.R[0]), v3.mul(F.ch.f, SIDE.R[2]));   // (blends swing round the shoulder)
    const swingTo = (to, w) => v3.add(J.sh, swingVec(v3.sub(tg, J.sh), v3.sub(to, J.sh), w, side));
    const hw = P['h' + s + 'w']; if (hw && hw[3] > 0) tg = swingTo(hw, hw[3]);
    const kn = P['k' + s]; if (kn && kn[3] > 0) tg = v3.lerp(tg, inFrame(F.pel, J['knee' + s], kn), kn[3]);
    const hb = P['h' + s + 'b']; if (hb && hb[3] > 0) tg = swingTo(inFrame(F.base, J.sh, hb), hb[3]);   // aimed along his line
    let pole = dirIn(F.ch, P['p' + s]);
    const pb = P['p' + s + 'b']; if (pb && pb[3] > 0) pole = v3.norm(v3.lerp(pole, dirIn(F.base, pb), pb[3]));
    const arm = ik3(J.sh, tg, RG.UP, RG.FO, pole);
    J['elb' + s] = arm.mid; J['hand' + s] = arm.end;
    const fi = P['fi' + s] || 0;
    if (fi > 0.01) {
      let dir = v3.norm(v3.sub(arm.end, arm.mid)); const fd = P['fd' + s];
      if (fd && fd[3] > 0) dir = v3.norm(v3.lerp(dir, dirIn(F.ch, fd), fd[3]));
      J['fing' + s] = v3.madd(arm.end, dir, RG.FING * fi);
    }
  }
  return J;
}

// ---------------------------------------------------------------- drawing
/* long wavy hair: strands rooted round the back and sides of the head, hanging under gravity, swinging with `sway`
   (a world vector: the head's recent motion, so the hair trails behind it) */
function hairStrands(J, sway = [0, 0, 0]) {
  const F = J.F.hd, out = [], N = 13;
  const down = v3.norm(v3.lerp(v3.mul(F.u, -1), [0, -1, 0], 0.75));
  for (let i = 0; i < N; i++) {
    const a = -2.55 + 5.1 * i / (N - 1);                         // 0 = straight back, +-2.55 rad = beside the face
    const dir = v3.norm(v3.add(v3.mul(F.f, -Math.cos(a)), v3.mul(F.r, Math.sin(a))));
    const root = v3.add(J.head, v3.mul(v3.norm(v3.add(v3.mul(dir, 0.82), v3.mul(F.u, 0.52))), RIG.HR * 0.98));
    const len = 96 + 26 * Math.cos(a / 2) + 8 * hash(i * 3.3), side = v3.norm(v3.cross(down, dir)), pts = [];
    for (let k = 0; k <= 9; k++) {
      const u = k / 9, puff = RIG.HR * 0.42 * Math.sin(Math.PI * Math.min(1, u * 1.6)) + 6 * u;   // springs out over the shoulders
      const wave = 5.2 * Math.sin(u * 9.5 + i * 1.7) * Math.min(1, u * 3);
      let p = v3.add(root, v3.add(v3.mul(dir, puff), v3.mul(down, len * u)));
      p = v3.add(p, v3.add(v3.mul(side, wave), v3.mul(sway, Math.pow(u, 1.4))));
      pts.push(p);
    }
    out.push(pts);
  }
  return out;
}
/* far limbs are drawn first and slightly lighter (like the 2D rig's far arm/leg), the core in between.
   props: [{side, draw(c, C, color), depth}] drawn next to that arm (behind it if further from the camera).
   opt.outline: a white edge round the whole silhouette (black guy on a black chair); opt.figure: the lady's curves;
   opt.hair: sway vector for her hair; opt.only(chain): draw just the chains it accepts (to slot another body in between) */
function drawBody(c, C, J, opt = {}) {
  const flat = opt.color, zc = depth(C, J.mid), F = J.F;
  const chains = [];
  for (const s of ['R', 'L']) {
    const arm = [J.sh, J['elb' + s], J['hand' + s]];
    chains.push({ kind: 'arm', s, z: (depth(C, arm[1]) + depth(C, arm[2])) / 2, pts: arm, fing: J['fing' + s] });
    const leg = [J.hip, J['knee' + s], J['foot' + s]];
    chains.push({ kind: 'leg', s, z: (depth(C, leg[1]) + depth(C, leg[2])) / 2, pts: leg });
  }
  chains.push({ kind: 'core', z: zc });
  chains.sort((a, b) => b.z - a.z);
  const shade = z => flat || v3.lerp(INK, INK_FAR, clamp((z - zc) / 42) * 0.95);
  const hair = opt.hair ? hairStrands(J, opt.hair) : null;
  const curves = opt.figure ? [
    ...[-1, 1].map(sg => [inFrame(F.ch, J.neck, [sg * 7.5, -33, 7.5]), 10.5]),       // bust
    ...[-1, 1].map(sg => [inFrame(F.pel, J.hip, [sg * 8.5, 3, -8]), 13.5]),          // butt
    ...[-1, 1].map(sg => [inFrame(F.pel, J.hip, [sg * 12, 6, 0]), 10]),              // hips
  ] : [];
  const core = (k, col) => {   // k = extra radius (for the outline pass)
    c.fillStyle = col;
    if (hair) for (const st of hair) for (let i = 0; i < st.length - 1; i++) bone(c, C, st[i], st[i + 1], lerp(6.8, 2.6, i / 9) + k, lerp(6.8, 2.6, (i + 1) / 9) + k);
    bone(c, C, J.hip, J.mid, RIG.RT + k); bone(c, C, J.mid, J.neck, RIG.RT + k);
    bone(c, C, J.neck, J.head, RIG.R + k); ball(c, C, J.head, RIG.HR + k);
    if (hair) ball(c, C, inFrame(F.hd, J.head, [0, 4, -5]), RIG.HR * 1.07 + k);    // the volume of the hair on top
    for (const [p, r] of curves) ball(c, C, p, r + k);
  };
  if (opt.only) { const keep = chains.filter(opt.only); chains.length = 0; chains.push(...keep); }
  if (opt.outline && !flat) {   // white silhouette edge
    const k = opt.outline, oc = opt.outlineCol || '#fff'; c.fillStyle = oc;
    for (const ch of chains) {
      if (ch.kind === 'core') { core(k, oc); c.fillStyle = oc; continue; }
      bone(c, C, ch.pts[0], ch.pts[1], RIG.R + k); bone(c, C, ch.pts[1], ch.pts[2], RIG.R + k);
      if (ch.kind === 'arm') { ball(c, C, ch.pts[2], RIG.HAND + k); if (ch.fing) bone(c, C, ch.pts[2], ch.fing, 4.5 + k, 3.9 + k); }
    }
  }
  for (const ch of chains) {
    if (ch.kind === 'core') { core(0, rgb(flat || INK)); continue; }
    const col = shade(ch.z), props = (opt.props || []).filter(p => ch.kind === 'arm' && p.side === ch.s);
    for (const p of props) if (p.depth(C) > ch.z + 4) p.draw(c, C, col);
    if (!flat && ch.z < zc) {   // a limb in front of the body gets a thin white edge, so black on black still reads
      const hw = opt.halo ?? 1.5; c.fillStyle = opt.haloCol || '#fff';
      bone(c, C, ch.pts[0], ch.pts[1], RIG.R + hw); bone(c, C, ch.pts[1], ch.pts[2], RIG.R + hw);
      if (ch.kind === 'arm') { ball(c, C, ch.pts[2], (ch.fing ? RIG.HAND * 0.74 : RIG.HAND) + hw); if (ch.fing) bone(c, C, ch.pts[2], ch.fing, 4.5 + hw, 3.9 + hw); }
    }
    c.fillStyle = rgb(col);
    bone(c, C, ch.pts[0], ch.pts[1], RIG.R); bone(c, C, ch.pts[1], ch.pts[2], RIG.R);
    if (ch.kind === 'arm') {
      ball(c, C, ch.pts[2], ch.fing ? RIG.HAND * 0.74 : RIG.HAND);   // a pointing hand is a smaller fist plus the finger
      if (ch.fing) bone(c, C, ch.pts[2], ch.fing, 4.5, 3.9);
    }
    for (const p of props) if (p.depth(C) <= ch.z + 4) { p.draw(c, C, col); c.fillStyle = rgb(col); }
  }
}
