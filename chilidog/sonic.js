'use strict';
/* ---------------------------------------------------------------- Sonic, stick style
   A big blue head with swept-back quills and two pointed ears, a slim blue body with a peach tummy, thin peach arms with
   big white cuffed gloves, thin blue legs, white socks and big red shoes with a white strap and a gold buckle. No face
   (like the guys). Cartoon parts with a dark outline, on his own short rig (SRIG, acting.js). */
const SCOL = { blue: [28, 84, 222], blueFar: [20, 62, 172], peach: [240, 196, 148], peachFar: [206, 162, 118], white: [252, 252, 252],
  whiteFar: [222, 224, 232], red: [222, 34, 40], redFar: [172, 24, 30], gold: [244, 198, 46], line: [12, 18, 42] };
const SRAD = { leg: 4.0, arm: 3.5, waist: 9.6, chest: 12.6, head: 36, glove: 9.6, cuff: 7.6, sock: 7.4, fing: 3.3 };
const OL = 1.5;   // outline (world units)

function solveSonic(S) { const J = solve(S.P, SRIG); J.S = S; return J; }
const pB = (a, b, ra, rb, c) => ({ k: 'b', a, b, ra, rb, c }), pO = (p, r, c) => ({ k: 'o', p, r, c });
function drawPrims(c, C, prims, tint, outline = true) {
  if (outline && !tint) {
    c.fillStyle = rgb(SCOL.line);
    for (const q of prims) if (q.k === 'b') bone(c, C, q.a, q.b, q.ra + OL, q.rb + OL); else ball(c, C, q.p, q.r + OL);
  }
  for (const q of prims) {
    c.fillStyle = rgb(tint || q.c);
    if (q.k === 'b') bone(c, C, q.a, q.b, q.ra, q.rb); else ball(c, C, q.p, q.r);
  }
}
// running flat out: the legs are a blur, a red circle where the shoes go round
function wheelLegs(c, C, J, tint) {
  const F = J.F, Lt = SRIG.TH + SRIG.SH, ctr = v3.madd(J.hip, [0, 1, 0], -Lt * 0.55), R = Lt * 0.4;
  const ring = rad => { const pts = []; for (let i = 0; i < 28; i++) { const a = i / 28 * 2 * Math.PI; pts.push(proj(C, v3.add(ctr, v3.add(v3.mul(F.base.f, rad * Math.cos(a)), [0, rad * 0.85 * Math.sin(a), 0])))); } return pts; };
  const path = pts => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); };
  const q = proj(C, ctr); if (q[2] < C.near) return;
  const s = C.f / q[2], outer = ring(R);
  c.save(); c.lineJoin = 'round';
  if (tint) { c.restore(); return; }   // afterimages leave the legs out
  c.globalAlpha = 0.32; c.fillStyle = rgb(SCOL.blue); path(outer); c.fill(); bone(c, C, J.hip, ctr, 8, R * 0.55);
  c.globalAlpha = 0.8; c.strokeStyle = rgb(SCOL.red); c.lineWidth = 14 * s; path(outer); c.stroke();
  c.globalAlpha = 0.6; c.strokeStyle = rgb(SCOL.white); c.lineWidth = 3.5 * s; path(ring(R - 9)); c.stroke();
  c.restore();
}
/* draw him. opt.tint: one flat colour, no outline (afterimages); opt.dogs: {R: dir, L: dir} chili dogs in his fists */
function drawSonic(c, C, J, t, opt = {}) {
  const F = J.F, S = J.S, tint = opt.tint, zc = depth(C, J.mid), groups = [];
  const shade = (near, far, z) => v3.lerp(near, far, clamp((z - zc) / 26) * 0.9);
  const toCam = v3.norm(v3.sub(C.pos, J.mid)), r = F.base.r, f = F.base.f;
  // legs: thin and blue, a white sock, a big red shoe with a white strap and a gold buckle on the outside
  if (S.wheel < 0.5) {
    for (const s of ['R', 'L']) {
      const sg = s === 'R' ? 1 : -1, hp = v3.madd(J.hip, F.pel.r, 5 * sg), kn = J['knee' + s], an = J['foot' + s];
      const z = (depth(C, kn) + depth(C, an)) / 2, blue = shade(SCOL.blue, SCOL.blueFar, z), red = shade(SCOL.red, SCOL.redFar, z), white = shade(SCOL.white, SCOL.whiteFar, z);
      const heel = v3.add(an, v3.add(v3.mul(f, -9), [0, -3, 0])), toe = v3.add(an, v3.add(v3.mul(f, 22), [0, -1.5, 0]));
      const st = v3.add(an, v3.add(v3.mul(f, 7), [0, 3.4, 0]));
      groups.push({ z, prims: [
        pB(hp, kn, SRAD.leg, SRAD.leg, blue), pB(kn, an, SRAD.leg, SRAD.leg, blue),
        pB(heel, toe, 7.6, 9.4, red), pO(v3.add(an, [0, 4, 0]), SRAD.sock, white),
        pB(v3.madd(st, r, -9.5), v3.madd(st, r, 9.5), 3.3, 3.3, white), pO(v3.madd(st, r, 10.5 * sg), 2.5, SCOL.gold),
      ] });
    }
  }
  // arms: peach, big white cuffed gloves, the index finger when he points
  for (const s of ['R', 'L']) {
    const sg = s === 'R' ? 1 : -1, sh = v3.madd(J.sh, F.ch.r, 8 * sg), el = J['elb' + s], hd = J['hand' + s], fg = J['fing' + s];
    const z = (depth(C, el) + depth(C, hd)) / 2, dir = v3.norm(v3.sub(hd, el));
    const peach = shade(SCOL.peach, SCOL.peachFar, z), white = shade(SCOL.white, SCOL.whiteFar, z);
    const glove = pO(hd, fg ? SRAD.glove * 0.85 : SRAD.glove, white);
    const prims = [pB(sh, el, SRAD.arm, SRAD.arm, peach), pB(el, hd, SRAD.arm, SRAD.arm, peach),
      pB(v3.madd(hd, dir, -9), v3.madd(hd, dir, -4), SRAD.cuff - 1, SRAD.cuff, white), glove];
    if (fg) prims.push(pB(hd, v3.madd(hd, v3.norm(v3.sub(fg, hd)), 15), SRAD.fing, SRAD.fing * 0.9, white));
    groups.push({ z, prims, glove, dog: opt.dogs && opt.dogs[s] ? { grip: hd, dir: opt.dogs[s] } : null });
  }
  groups.push({ z: zc, core: true });
  groups.sort((a, b) => b.z - a.z);
  if (S.wheel >= 0.5) wheelLegs(c, C, J, tint);
  for (const g of groups) {
    if (!g.core) {
      drawPrims(c, C, g.prims, tint);
      if (g.dog && !tint) { drawChiliDog(c, C, g.dog.grip, g.dog.dir); drawPrims(c, C, [g.glove], tint); }   // the glove wraps round the bun
      continue;
    }
    // the core: whatever is behind the head first (quills, the far ear), the body, the head, then whatever is in front
    const hd = F.hd, H = J.head, R = SRAD.head, zH = depth(C, H), items = [];
    const back = v3.mul(hd.f, -1), up = hd.u, rt = hd.r;
    const quill = (d, len, curl, rb0) => {
      const dir = v3.norm(d), base = v3.madd(H, dir, R * 0.3), tip = v3.add(v3.madd(H, dir, R + len), v3.mul(up, curl));
      return { z: depth(C, v3.lerp(base, tip, 0.6)), prims: [pB(base, tip, rb0, 1.8, SCOL.blue)] };
    };
    items.push(quill(v3.add(back, v3.mul(up, 0.22)), 30, 9, 18));    // three big ones swept back and down, tips flicking up...
    items.push(quill(v3.add(back, v3.mul(up, -0.28)), 33, 12, 17));
    items.push(quill(v3.add(back, v3.mul(up, -0.78)), 26, 13, 14));
    for (const sg of [-1, 1]) {                                        // ...and some at the sides, for the spiky outline
      items.push(quill(v3.add(v3.mul(back, 0.6), v3.add(v3.mul(up, 0.08), v3.mul(rt, 0.85 * sg))), 17, 7, 12));   // these show from the front
      items.push(quill(v3.add(v3.mul(back, 0.7), v3.add(v3.mul(up, -0.5), v3.mul(rt, 0.7 * sg))), 15, 9, 11));
      const ed = v3.norm(v3.add(up, v3.add(v3.mul(rt, 0.55 * sg), v3.mul(hd.f, 0.05))));
      const ear = [pB(v3.madd(H, ed, R * 0.7), v3.madd(H, ed, R + 17), 10, 1.6, SCOL.blue)];
      if (v3.dot(hd.f, toCam) > 0.1) ear.push(pB(v3.add(v3.madd(H, ed, R * 0.84), v3.mul(hd.f, 4.5)), v3.add(v3.madd(H, ed, R + 10), v3.mul(hd.f, 3)), 5.4, 1, SCOL.peach));
      items.push({ z: depth(C, v3.madd(H, ed, R)), prims: ear, ear: true });
    }
    const ch = F.ch;
    for (const sg of [-0.35, 0.35]) {                                   // two small quills on his back
      const b0 = v3.madd(v3.madd(J.neck, ch.u, -16), ch.f, -6), d = v3.norm(v3.add(v3.mul(ch.f, -1), v3.add(v3.mul(ch.u, -0.45), v3.mul(ch.r, sg))));
      items.push({ z: depth(C, v3.madd(b0, d, 14)), prims: [pB(b0, v3.madd(b0, d, 21), 6.5, 1.4, SCOL.blue)] });
    }
    const behind = items.filter(i => i.z > zH).sort((a, b) => b.z - a.z), front = items.filter(i => i.z <= zH).sort((a, b) => b.z - a.z);
    for (const i of behind) if (!i.ear) drawPrims(c, C, i.prims, tint);
    drawPrims(c, C, [pB(J.hip, J.mid, SRAD.waist, SRAD.chest, SCOL.blue), pB(J.mid, J.neck, SRAD.chest, SRAD.waist, SCOL.blue)], tint);
    if (v3.dot(ch.f, toCam) > -0.2) drawPrims(c, C, [pO(v3.madd(v3.madd(J.mid, ch.f, SRAD.chest * 0.42), ch.u, 2), 9.6, SCOL.peach)], tint);   // tummy
    for (const i of behind) if (i.ear) drawPrims(c, C, i.prims, tint);
    drawPrims(c, C, [pO(H, R, SCOL.blue)], tint);
    for (const i of front) drawPrims(c, C, i.prims, tint);
  }
}
