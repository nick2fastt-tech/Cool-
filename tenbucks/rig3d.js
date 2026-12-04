'use strict';
// ---------------------------------------------------------------- 3D stick rig (same proportions as the earlier 2D stickmen)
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
function capsule(c, ax, ay, ra, bx, by, rb) {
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
  circ(c, q[0], q[1], C.f * r / q[2]); c.fill();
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
      hRw/hLw [x, y, z, w] optional world target blended in with weight w
      kR/kL [r, u, f, w]   optional "hand on knee" target (pelvis-frame offset from that knee), weight w
      pR/pL [r, u, f]      elbow pole (chest frame), fiR/fiL finger 0..1, fdR/fdL [r, u, f, w] finger direction override
      footR/footL [x, y, z] world foot targets, kpole knee pole tweak */
function solve(P) {
  const F = bodyFrames(P), J = { F, P };
  J.hip = inFrame(F.base, [P.x, 0, P.z], [P.hipR || 0, P.hipH, P.hipF || 0]);
  J.mid = v3.madd(J.hip, F.pel.u, RIG.SPL);
  J.neck = v3.madd(J.mid, F.ch.u, RIG.SPU);
  J.sh = v3.madd(J.neck, F.ch.u, -RIG.SHO);
  J.head = v3.madd(J.neck, F.hd.u, RIG.NECK + RIG.HR);
  for (const s of ['R', 'L']) {
    const sg = s === 'R' ? 1 : -1;
    const kp = v3.norm(v3.add(F.base.f, v3.add(v3.mul(F.base.r, sg * (P.kneeOut ?? 0.18)), [0, 0.05, 0])));
    const leg = ik3(J.hip, P['foot' + s], RIG.TH, RIG.SH, kp);
    J['knee' + s] = leg.mid; J['foot' + s] = leg.end;
  }
  for (const s of ['R', 'L']) {
    const h = P['h' + s];
    let tg = v3.lerp(inFrame(F.pel, J.hip, h), inFrame(F.ch, J.sh, h), h[3]);
    const hw = P['h' + s + 'w']; if (hw && hw[3] > 0) tg = v3.lerp(tg, hw, hw[3]);
    const kn = P['k' + s]; if (kn && kn[3] > 0) tg = v3.lerp(tg, inFrame(F.pel, J['knee' + s], kn), kn[3]);
    const pole = dirIn(F.ch, P['p' + s]);
    const arm = ik3(J.sh, tg, RIG.UP, RIG.FO, pole);
    J['elb' + s] = arm.mid; J['hand' + s] = arm.end;
    const fi = P['fi' + s] || 0;
    if (fi > 0.01) {
      let dir = v3.norm(v3.sub(arm.end, arm.mid)); const fd = P['fd' + s];
      if (fd && fd[3] > 0) dir = v3.norm(v3.lerp(dir, dirIn(F.ch, fd), fd[3]));
      J['fing' + s] = v3.madd(arm.end, dir, RIG.FING * fi);
    }
  }
  return J;
}

// ---------------------------------------------------------------- drawing
/* far limbs are drawn first and slightly lighter (like the 2D rig's far arm/leg), the core in between.
   props: [{side, draw(c, C, color), depth}] drawn next to that arm (behind it if further from the camera). */
function drawBody(c, C, J, opt = {}) {
  const flat = opt.color, zc = depth(C, J.mid);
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
  for (const ch of chains) {
    if (ch.kind === 'core') {
      c.fillStyle = rgb(flat || INK);
      bone(c, C, J.hip, J.mid, RIG.RT); bone(c, C, J.mid, J.neck, RIG.RT);
      bone(c, C, J.neck, J.head, RIG.R); ball(c, C, J.head, RIG.HR);
      continue;
    }
    const col = shade(ch.z), props = (opt.props || []).filter(p => ch.kind === 'arm' && p.side === ch.s);
    for (const p of props) if (p.depth(C) > ch.z + 4) p.draw(c, C, col);
    if (!flat && ch.z < zc) {   // a limb in front of the body gets a thin white edge, so black on black still reads
      const hw = opt.halo ?? 1.5; c.fillStyle = '#fff';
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
