'use strict';
/* ---------------------------------------------------------------- props: the chili dogs and the debit card */
const DOGC = { bun: [228, 168, 100], bunDark: [194, 126, 64], bunLip: [240, 194, 128], dog: [180, 70, 42],
  chili: [[124, 36, 20], [152, 54, 26], [104, 28, 16]], cheese: [252, 200, 64], line: [58, 30, 14] };
const DOG_OL = 1.15;
const CHILI = Array.from({ length: 10 }, (_, i) => ({ s: lerp(-0.2, 0.6, i / 9) + 0.035 * (hash(i * 3.1) - 0.5), r: 3.2 + 1.5 * hash(i * 7.3),
  sd: 2.8 * (hash(i * 5.7) - 0.5), h: 6.4 + 1.4 * hash(i * 2.9), c: DOGC.chili[i % 3] }));
const CHEESE = Array.from({ length: 8 }, (_, i) => ({ s: lerp(-0.16, 0.56, hash(i * 9.1 + 2)), sd: 4.4 * (hash(i * 4.3 + 1) - 0.5), h: 9.4 + 1.2 * hash(i * 1.7) }));
function dogUp(dir) {   // the open side of the bun faces as near to straight up as the dog's direction allows
  let u = v3.sub([0, 1, 0], v3.mul(dir, dir[1]));
  if (v3.len(u) < 0.25) u = v3.sub([1, 0, 0], v3.mul(dir, dir[0]));
  return v3.norm(u);
}
/* a chili dog gripped at `grip`, pointing along `dir` (fist -> far end). The bun spans -0.25..0.65 of its length from the
   grip, the sausage sticks out at both ends, chili and a little cheese on top. */
function drawChiliDog(c, C, grip, dir, up = dogUp(dir)) {
  const L = DOG_LEN, side = v3.norm(v3.cross(dir, up));
  const at = (s, h = 0, sd = 0) => v3.add(v3.madd(grip, dir, s * L), v3.add(v3.mul(up, h), v3.mul(side, sd)));
  const bun = [pB(at(-0.25, -2.4), at(0.65, -2.4), 7.2, 7.2, DOGC.bunDark), pB(at(-0.25, -0.9), at(0.65, -0.9), 6.9, 6.9, DOGC.bun)];
  const lips = [-1, 1].map(sg => pB(at(-0.22, 2.6, 4.4 * sg), at(0.62, 2.6, 4.4 * sg), 4.2, 4.2, DOGC.bunLip));
  const sausage = [pB(at(-0.35, 3.2), at(0.75, 3.2), 4.7, 4.7, DOGC.dog)];
  const chili = CHILI.map(q => pO(at(q.s, q.h, q.sd), q.r, q.c));
  const cheese = CHEESE.map(q => pO(at(q.s, q.h, q.sd), 1.25, DOGC.cheese));
  const above = v3.dot(up, v3.sub(C.pos, at(0.2, 3))) > 0;
  const order = above ? [...bun, ...lips, ...sausage, ...chili, ...cheese] : [...chili, ...sausage, ...lips, ...bun];
  c.fillStyle = rgb(DOGC.line);
  for (const q of order) { if (q.k === 'b') bone(c, C, q.a, q.b, q.ra + DOG_OL, q.rb + DOG_OL); else if (q.r > 2) ball(c, C, q.p, q.r + DOG_OL); }
  for (const q of order) { c.fillStyle = rgb(q.c); if (q.k === 'b') bone(c, C, q.a, q.b, q.ra, q.rb); else ball(c, C, q.p, q.r); }
}
// a guy's chili dog, as a prop for drawBody (the fist is drawn again over the bun)
function dogProp(J, dogD) {
  const d = dogInHand(J, dogD), ctr = dogCentre(d);
  return { side: 'R', depth: C => depth(C, ctr), draw: (c, C, col) => { drawChiliDog(c, C, d.grip, d.dir); c.fillStyle = rgb(col); ball(c, C, J.handR, RIG.HAND); } };
}

// ---------------------------------------------------------------- the debit card
const CARDC = { a: [62, 124, 236], b: [24, 56, 154], back: [46, 50, 66], stripe: [14, 14, 20], chip: [238, 196, 92], chipLine: [170, 128, 44], line: [14, 20, 44] };
const CARD = { w: 34, h: 21.5, r: 2.6 };
const CARD_FACE = [0.75, 0.15, 0.64];   // the way the card faces while he holds it up (chest frame): forward and to his right
function cardAt(J, t) {   // null while it's in his pocket
  if (t < T_CARD || t >= T_PUT + 0.25) return null;
  const F = J.F, out = E.inOut(prog(t, T_CARD, T_CARD + 0.32)) * (1 - E.inOut(prog(t, T_PUT, T_PUT + 0.25)));
  const n = v3.norm(v3.lerp(v3.mul(F.pel.f, -1), dirIn(F.ch, CARD_FACE), out));
  let e2 = v3.norm(v3.sub([0, 1, 0], v3.mul(n, n[1])));
  const fl = 0.24 * bump(t, T_MCD - 0.02, 0.42); if (fl) e2 = rotAxis(e2, n, fl);   // a little flourish on "McDonald's"
  const e1 = v3.cross(e2, n);
  const slide = clamp((t - T_CARD) / 0.1) * clamp((T_PUT + 0.25 - t) / 0.1);         // out of (and back into) the pocket
  return { ctr: v3.add(J.handR, v3.add(v3.mul(e2, lerp(-4, CARD.h / 2 + 2, slide)), v3.mul(e1, 3))), e1, e2, n };
}
function drawCard(c, C, k) {
  const q0 = proj(C, k.ctr); if (q0[2] < C.near) return;
  const P = (a, b) => proj(C, v3.add(k.ctr, v3.add(v3.mul(k.e1, a), v3.mul(k.e2, b))));
  const rr = (x0, y0, x1, y1, rad) => {   // rounded rectangle in card coordinates, as a path
    const pts = [], corner = (cx, cy, a0) => { for (let i = 0; i <= 4; i++) { const a = a0 + i / 4 * Math.PI / 2; pts.push(P(cx + rad * Math.cos(a), cy + rad * Math.sin(a))); } };
    corner(x1 - rad, y1 - rad, 0); corner(x0 + rad, y1 - rad, Math.PI / 2); corner(x0 + rad, y0 + rad, Math.PI); corner(x1 - rad, y0 + rad, 1.5 * Math.PI);
    c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath();
  };
  const hw = CARD.w / 2, hh = CARD.h / 2, sc = C.f / q0[2], front = v3.dot(k.n, v3.sub(C.pos, k.ctr)) > 0;
  rr(-hw, -hh, hw, hh, CARD.r);
  c.lineJoin = 'round'; c.strokeStyle = rgb(CARDC.line); c.lineWidth = 1.5 * sc; c.stroke();
  if (front) {
    const g0 = P(-hw, hh), g1 = P(hw, -hh), g = c.createLinearGradient(g0[0], g0[1], g1[0], g1[1]);
    g.addColorStop(0, rgb(CARDC.a)); g.addColorStop(1, rgb(CARDC.b)); c.fillStyle = g; c.fill();
    c.save(); c.clip();
    const band = [P(hw * 0.05, hh + 1), P(hw * 0.62, hh + 1), P(-hw * 0.02, -hh - 1), P(-hw * 0.58, -hh - 1)];
    c.beginPath(); band.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath();
    c.fillStyle = 'rgba(255,255,255,0.13)'; c.fill();
    c.restore();
    rr(-hw + 3.6, -1.2, -hw + 9.6, 3.6, 0.9); c.fillStyle = rgb(CARDC.chip); c.fill();
    c.strokeStyle = rgb(CARDC.chipLine); c.lineWidth = 0.4 * sc; c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.85)';
    for (let gi = 0; gi < 4; gi++) for (let d = 0; d < 4; d++) { const p = P(-hw + 3.8 + gi * 6.2 + d * 1.25, -5.4); circ(c, p[0], p[1], 0.42 * sc); c.fill(); }
    const lg = P(hw - 4.6, -hh + 3.4); c.fillStyle = 'rgba(255,255,255,0.9)'; circ(c, lg[0], lg[1], 1.7 * sc); c.fill();
  } else {
    c.fillStyle = rgb(CARDC.back); c.fill();
    rr(-hw, hh - 7, hw, hh - 3, 0.01); c.fillStyle = rgb(CARDC.stripe); c.fill();
  }
}
function cardProp(J, t) {
  const k = cardAt(J, t); if (!k) return null;
  return { side: 'R', depth: C => depth(C, k.ctr), draw: (c, C, col) => { drawCard(c, C, k); c.fillStyle = rgb(col); ball(c, C, J.handR, RIG.HAND); } };
}
