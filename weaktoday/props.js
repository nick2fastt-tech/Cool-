'use strict';
/* ---------------------------------------------------------------- the gym: a flat bench and one rubber hex dumbbell.
   A sits on the east end of the bench (his hip over the origin) facing east; the bench runs west behind him. */
const PC = { pad: [58, 64, 78], padTop: [74, 81, 97], padEdge: [118, 126, 142], line: [26, 28, 32],
  steel: [150, 156, 164], steelHi: [204, 209, 216], steelLine: [52, 56, 62], cap: [30, 31, 34],
  rub: [30, 32, 35], rubHi: [78, 82, 88], rubEdge: [112, 117, 125], chrome: [196, 201, 208], chromeHi: [238, 241, 245] };
const LIGHT = v3.norm([-0.35, 0.85, -0.4]);                 // from above, a little toward the camera and to the left
const shadeK = n => 0.62 + 0.38 * Math.max(0, v3.dot(n, LIGHT));
const scaleCol = (c, k) => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)];
function polyPath(c, C, pts) { const q = pts.map(p => proj(C, p)); if (q.some(p => p[2] < C.near)) return false; c.beginPath(); q.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); return true; }
const pxAt = (C, p) => C.f / Math.max(20, depth(C, p));     // design px per world unit at p

// an axis-aligned box [x0, x1] x [y0, y1] x [z0, z1]: the faces that face the camera, flat shaded, thin edges
function drawBox(c, C, b, col, opt = {}) {
  const [x0, x1, y0, y1, z0, z1] = b, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
  const faces = [
    { n: [0, 1, 0], p: [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], col: opt.top || col },
    { n: [0, -1, 0], p: [[x0, y0, z0], [x0, y0, z1], [x1, y0, z1], [x1, y0, z0]] },
    { n: [0, 0, -1], p: [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]] },
    { n: [0, 0, 1], p: [[x0, y0, z1], [x0, y1, z1], [x1, y1, z1], [x1, y0, z1]] },
    { n: [-1, 0, 0], p: [[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]] },
    { n: [1, 0, 0], p: [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]] },
  ];
  const lw = (opt.lw ?? 0.9) * pxAt(C, [cx, cy, cz]);
  c.lineJoin = 'round';
  for (const f of faces) {
    const fc = [cx + f.n[0] * (x1 - x0) / 2, cy + f.n[1] * (y1 - y0) / 2, cz + f.n[2] * (z1 - z0) / 2];
    if (v3.dot(f.n, v3.sub(C.pos, fc)) <= 0) continue;
    if (!polyPath(c, C, f.p)) continue;
    c.fillStyle = rgb(scaleCol(f.col || col, shadeK(f.n))); c.fill();
    if (lw > 0) { c.strokeStyle = rgb(opt.line || PC.line); c.lineWidth = lw; c.stroke(); }
  }
}

// ---------------------------------------------------------------- the bench
const BENCH = { x0: -265, x1: 16, z: 27, top: 107, pad: 13 };
const BENCH_PARTS = [   // [box, colour, options], drawn in this order (the pad last: it sits on everything)
  [[-38, -10, 0, 9, -40, 40], PC.steel, { top: PC.steelHi, line: PC.steelLine }],        // floor bars
  [[-238, -210, 0, 9, -40, 40], PC.steel, { top: PC.steelHi, line: PC.steelLine }],
  [[-38, -34, 0, 9, -44, -40], PC.cap, {}], [[-14, -10, 0, 9, -44, -40], PC.cap, {}],   // (rubber feet)
  [[-238, -234, 0, 9, -44, -40], PC.cap, {}], [[-214, -210, 0, 9, -44, -40], PC.cap, {}],
  [[-31, -17, 9, 80, -7, 7], PC.steel, { top: PC.steelHi, line: PC.steelLine }],          // uprights
  [[-231, -217, 9, 80, -7, 7], PC.steel, { top: PC.steelHi, line: PC.steelLine }],
  [[-246, 4, 80, 94, -9, 9], PC.steel, { top: PC.steelHi, line: PC.steelLine }],          // the beam under the pad
  [[BENCH.x0, BENCH.x1, BENCH.top - BENCH.pad, BENCH.top, -BENCH.z, BENCH.z], PC.pad, { top: PC.padTop, lw: 1.1 }],
];
function drawBench(c, C) {
  for (const [b, col, opt] of BENCH_PARTS) drawBox(c, C, b, col, opt);
  // the pad's stitched top edge: a faint lighter line just inside the top face
  const y = BENCH.top + 0.3, i = 3.2, pts = [[BENCH.x0 + i, y, -BENCH.z + i], [BENCH.x1 - i, y, -BENCH.z + i], [BENCH.x1 - i, y, BENCH.z - i], [BENCH.x0 + i, y, BENCH.z - i]];
  if (polyPath(c, C, pts)) { c.strokeStyle = rgb(PC.padEdge, 0.55); c.lineWidth = 0.7 * pxAt(C, [-120, y, 0]); c.stroke(); }
}

// ---------------------------------------------------------------- the dumbbell: rubber hex heads on a chrome handle
const DBL = { hand: 17, head: 25, R: 19, ap: 19 * Math.cos(Math.PI / 6), rh: 3.6 };   // half the grip length, head length, hex circumradius / apothem, handle radius
// D = {ctr (middle of the grip), a (along the bar), e1 (across it: one corner of each hexagon points this way)}
function dbFrame(D) { const a = v3.norm(D.a), e1 = v3.norm(v3.sub(D.e1, v3.mul(a, v3.dot(a, D.e1)))); return { a, e1, e2: v3.cross(a, e1) }; }
function hexHead(c, C, ctr, Fr, sideSign) {   // one head: a hexagonal prism centred on ctr, `sideSign` = which end it is (+1/-1)
  const ring = o => { const out = []; for (let k = 0; k < 6; k++) { const t = k * Math.PI / 3; out.push(v3.add(o, v3.add(v3.mul(Fr.e1, DBL.R * Math.cos(t)), v3.mul(Fr.e2, DBL.R * Math.sin(t))))); } return out; };
  const inner = ring(v3.madd(ctr, Fr.a, -sideSign * DBL.head / 2)), outer = ring(v3.madd(ctr, Fr.a, sideSign * DBL.head / 2));
  const px = pxAt(C, ctr), faces = [];
  for (let k = 0; k < 6; k++) {
    const k2 = (k + 1) % 6, mid = v3.lerp(v3.lerp(inner[k], inner[k2], 0.5), v3.lerp(outer[k], outer[k2], 0.5), 0.5);
    faces.push({ pts: [inner[k], inner[k2], outer[k2], outer[k]], n: v3.norm(v3.sub(mid, ctr)), cap: false });
  }
  faces.push({ pts: outer, n: v3.mul(Fr.a, sideSign), cap: true }, { pts: inner, n: v3.mul(Fr.a, -sideSign), cap: true });
  c.lineJoin = 'round';
  for (const f of faces) {
    const fc = f.pts.reduce((s, p) => v3.add(s, v3.mul(p, 1 / f.pts.length)), [0, 0, 0]);
    if (v3.dot(f.n, v3.sub(C.pos, fc)) <= 0) continue;
    if (!polyPath(c, C, f.pts)) continue;
    c.fillStyle = rgb(scaleCol(PC.rub, (f.cap ? 1.15 : 1) * (0.7 + 1.35 * Math.max(0, v3.dot(f.n, LIGHT))))); c.fill();
    c.strokeStyle = rgb(f.cap ? PC.rubEdge : PC.rubHi); c.lineWidth = (f.cap ? 1.25 : 0.8) * px; c.stroke();
  }
}
function handleSeg(c, C, a, b) {
  c.fillStyle = rgb(PC.steelLine); bone(c, C, a, b, DBL.rh + 0.7);
  c.fillStyle = rgb(PC.chrome); bone(c, C, a, b, DBL.rh);
  const off = v3.mul(C.up, 0.35 * DBL.rh); c.fillStyle = rgb(PC.chromeHi); bone(c, C, v3.add(a, off), v3.add(b, off), DBL.rh * 0.32);
}
const dbEnds = (C, D) => { const Fr = dbFrame(D); return { Fr, ends: [1, -1].map(sg => ({ sg, ctr: v3.madd(D.ctr, Fr.a, sg * (DBL.hand + DBL.head / 2)) })).sort((p, q) => depth(C, q.ctr) - depth(C, p.ctr)) }; };
/* the dumbbell as seen from camera C. part: 'all' (lying about: the bar runs right through), or 'far' / 'near' (the half on
   each side of the fist holding it, so the fist can be drawn in between: the bit of bar inside the fist is left out) */
function drawDumbbell(c, C, D, part = 'all') {
  const { Fr, ends } = dbEnds(C, D);
  if (part === 'all') {   // far head, the bar, near head
    hexHead(c, C, ends[0].ctr, Fr, ends[0].sg);
    handleSeg(c, C, v3.madd(D.ctr, Fr.a, -DBL.hand), v3.madd(D.ctr, Fr.a, DBL.hand));
    hexHead(c, C, ends[1].ctr, Fr, ends[1].sg);
    return;
  }
  const e = ends[part === 'far' ? 0 : 1];
  handleSeg(c, C, v3.madd(D.ctr, Fr.a, e.sg * RIG.HAND * 0.95), v3.madd(D.ctr, Fr.a, e.sg * DBL.hand));
  hexHead(c, C, e.ctr, Fr, e.sg);
}
// held in a fist: two props for drawBody (the far half under the arm, the near half over it once it is clearly nearer)
function dbProps(J, D, side = 'R') {
  const armZ = C => (depth(C, J['elb' + side]) + depth(C, J['hand' + side])) / 2;
  return [
    { side, draw: (c, C) => drawDumbbell(c, C, D, 'far'), depth: C => armZ(C) + 50 },
    { side, draw: (c, C) => drawDumbbell(c, C, D, 'near'), depth: C => { const { ends } = dbEnds(C, D), dh = depth(C, J['hand' + side]); return depth(C, ends[1].ctr) < dh - 6 ? armZ(C) - 50 : armZ(C) + 50; } },
  ];
}
