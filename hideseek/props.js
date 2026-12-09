'use strict';
/* ---------------------------------------------------------------- the STOP sign: a galvanized steel post with the red
   octagon at head height. The post is about as thick as a stickman, which is the whole joke: stand right behind it,
   feet together, hands in front, and it hides you completely (the sign takes care of the head). */
const SIGN = { x: 300, z: 0, pr: 12.5, top: 422, cy: 382, R: 50, th: 2.4, yaw: 0.35 };   // yaw: face turned from due west toward the south
const SIGN_N = [-Math.cos(SIGN.yaw), 0, -Math.sin(SIGN.yaw)];                            // the way the red face points
const SIGN_E1 = [Math.sin(SIGN.yaw), 0, -Math.cos(SIGN.yaw)];                             // left to right, reading it
const SIGN_UP = [0, 1, 0];
const SIGN_C = v3.add([SIGN.x, SIGN.cy, SIGN.z], v3.mul(SIGN_N, SIGN.pr + SIGN.th / 2 + 0.6));
const SC = { red: [196, 28, 36], redDark: [150, 18, 26], white: [250, 250, 250], line: [36, 30, 32], alu: [188, 192, 198], aluDark: [140, 145, 152],
  steel: [150, 156, 164], steelHi: [204, 209, 216], steelLine: [52, 56, 62], bolt: [96, 100, 108] };

function octagon(ctr, R) { const out = []; for (let k = 0; k < 8; k++) { const a = Math.PI / 8 + k * Math.PI / 4; out.push(v3.add(ctr, v3.add(v3.mul(SIGN_E1, R * Math.cos(a)), v3.mul(SIGN_UP, R * Math.sin(a))))); } return out; }
function polyPath(c, C, pts) { const q = pts.map(p => proj(C, p)); if (q.some(p => p[2] < C.near)) return false; c.beginPath(); q.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); return true; }

function drawPole(c, C) {
  const a = [SIGN.x, 0, SIGN.z], b = [SIGN.x, SIGN.top, SIGN.z], r = SIGN.pr;
  c.fillStyle = rgb(SC.steelLine); bone(c, C, a, b, r + 1.4);
  c.fillStyle = rgb(SC.steel); bone(c, C, a, b, r);
  const off = v3.mul(C.right, -0.32 * r);                       // a soft highlight down one side: it's round
  c.fillStyle = rgb(SC.steelHi); bone(c, C, v3.add(a, off), v3.add(b, off), 0.32 * r);
}
function drawSignPlate(c, C) {
  const front = v3.dot(SIGN_N, v3.sub(C.pos, SIGN_C)) > 0, half = v3.mul(SIGN_N, SIGN.th / 2);
  const near = front ? v3.add(SIGN_C, half) : v3.sub(SIGN_C, half), far = front ? v3.sub(SIGN_C, half) : v3.add(SIGN_C, half);
  c.lineJoin = 'round';
  // the edge of the plate (shows when it's seen side-on), then the face toward the camera
  if (polyPath(c, C, octagon(far, SIGN.R))) { c.fillStyle = rgb(SC.aluDark); c.fill(); c.strokeStyle = rgb(SC.line); c.lineWidth = 1.2 * C.f / depth(C, SIGN_C); c.stroke(); }
  if (!polyPath(c, C, octagon(near, SIGN.R))) return;
  const sc = C.f / depth(C, SIGN_C);
  if (front) {
    c.fillStyle = rgb(SC.white); c.fill(); c.strokeStyle = rgb(SC.line); c.lineWidth = 1.2 * sc; c.stroke();
    polyPath(c, C, octagon(near, SIGN.R - 4.4)); c.fillStyle = rgb(SC.red); c.fill();
    // the lettering, laid on the face (an affine fit of the face's projection is plenty at this size)
    const o = proj(C, near), ex = proj(C, v3.add(near, SIGN_E1)), ey = proj(C, v3.sub(near, SIGN_UP));
    c.save();
    c.setTransform(Q * (ex[0] - o[0]), Q * (ex[1] - o[1]), Q * (ey[0] - o[0]), Q * (ey[1] - o[1]), Q * o[0], Q * o[1]);
    c.fillStyle = rgb(SC.white); c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = 'bold 29px "DejaVu Sans", Arial, Helvetica, sans-serif';
    const w = c.measureText('STOP').width; c.scale(Math.min(1, 74 / w), 1);
    c.fillText('STOP', 0, 1.5);
    c.restore();
  } else {
    c.fillStyle = rgb(SC.alu); c.fill(); c.strokeStyle = rgb(SC.line); c.lineWidth = 1.2 * sc; c.stroke();
    c.fillStyle = rgb(SC.bolt);
    for (const dy of [-30, 30]) ball(c, C, v3.add(near, [0, dy, 0]), 2.4);
  }
}
// the whole sign as one item for the depth sort: from the front the plate hides the top of the post, from behind the
// post is in front of the plate
function drawSign(c, C) {
  const front = v3.dot(SIGN_N, v3.sub(C.pos, SIGN_C)) > 0;
  if (front) { drawPole(c, C); drawSignPlate(c, C); } else { drawSignPlate(c, C); drawPole(c, C); }
}
const signDepth = C => depth(C, [SIGN.x, 250, SIGN.z]);
