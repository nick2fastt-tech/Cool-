'use strict';
// ---------------------------------------------------------------- the two guys on their folding chairs
// A (left, facing right) tells the story; B (right, facing left) listens.
const SEAT_Y = -112;
const GUYS = { A: { x: -185, f: 1 }, B: { x: 185, f: -1 } };
// hand targets: [forward, down, space]; space 0 = hip frame (resting on the legs), 1 = torso frame relative to the shoulder (gestures)
const REST_N = [91, -47, 0], REST_F = [78, -14, 0];

function handAt(t, keys, toW) {
  if (t <= keys[0][0]) return toW(keys[0][1]);
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (t <= b[0]) return V.lerp(toW(a[1]), toW(b[1]), E[b[2] || 'inOut'](clamp((t - a[0]) / (b[0] - a[0]))));
  }
  return toW(keys[keys.length - 1][1]);
}
const sorted = keys => keys.sort((a, b) => a[0] - b[0]);
const pk = (i, d) => LAUGH_PEAKS[i] !== undefined ? LAUGH_PEAKS[i] : LT.laugh + d;
const SLAP1 = pk(2, 0.65), SLAP2 = pk(4, 1.3);
const LAUGH_END = lineEnd('laugh');
const laughBounce = t => LAUGH_PEAKS.reduce((s, p) => s + bump(t, p - 0.05, 0.17), 0);

// sip windows [start, end]: bottle comes up, drinks, goes back down
const SIPS = { A: [[lineEnd('a2') + 0.02, T_CAR + 0.62], [18.95, 20.6]], B: [[1.15, 2.4], [18.95, 20.6]] };

// both heads whip round to follow the car as it flies past (world-space head offset)
const carLook = t => 7 * Math.tanh((t - T_CAR) / 0.12) * win(t, T_CAR - 0.42, T_CAR + 1.0, 0.35, 0.18);
const startle = t => bump(t, T_CAR - 0.14, 0.34);
// watching the robber in the background (left), then turning back to each other at the end
const robLook = t => win(t, 13.85, 18.75, 0.45, 0.3);

const KEYS = {
  A: {
    lean: sorted([[0, 0.1], [LT.a1 + 0.3, 0.14], [wordT('a1', 'ran'), 0.21], [wordT('a1', 'store', 0, true), 0.16], [wordT('a1', 'police'), 0.21], [lineEnd('a1'), 0.12],
      [LT.laugh + 0.16, -0.25, 'out'], [SLAP1 - 0.2, -0.17], [SLAP1, 0.42, 'in2'], [SLAP1 + 0.2, 0.27, 'out'], [SLAP2 - 0.13, 0.21], [SLAP2, 0.44, 'in2'], [SLAP2 + 0.3, 0.08, 'out'],
      [SLAP2 + 0.55, -0.17], [LAUGH_END - 0.45, -0.14], [LAUGH_END - 0.05, 0.03], [LAUGH_END + 0.25, 0.13],
      [wordT('a2', 'said'), 0.18], [wordT('a2', 'down', 0) + 0.1, 0.27], [wordT('a2', 'down', 0, true) + 0.12, 0.2], [wordT('a2', 'i'), 0.03], [wordT('a2', 'down', 1), -0.05], [lineEnd('a2') + 0.25, -0.02],
      [T_CAR - 0.15, -0.02], [T_CAR + 0.25, -0.09, 'out'], [10.3, 0.05], [12.2, 0.1],
      [wordT('a3', 'think'), 0.14], [wordT('a3', 'police'), 0.21], [lineEnd('a3') + 0.1, 0.12], [14.3, 0.04], [17.0, 0.03], [18.5, 0.03], [19.0, 0.1], [20, 0.1]]),
    tilt: sorted([[0, 0.04], [LT.laugh, 0.04], [LT.laugh + 0.14, -0.4, 'out'], [SLAP1 - 0.16, -0.3], [SLAP1, 0.32, 'in2'], [SLAP1 + 0.2, 0.05], [SLAP2 - 0.1, 0.0], [SLAP2, 0.34, 'in2'],
      [SLAP2 + 0.3, 0.0, 'out'], [SLAP2 + 0.55, -0.3], [LAUGH_END - 0.45, -0.25], [LAUGH_END + 0.2, 0.05], [wordT('a2', 'down', 0) + 0.06, 0.2, 'out'], [wordT('a2', 'i') - 0.06, 0.03], [wordT('a2', 'i') + 0.12, -0.14, 'out'],
      [lineEnd('a2'), -0.1], [lineEnd('a2') + 0.4, 0.0], [wordT('a3', 'police'), 0.05], [wordT('a3', 'car'), 0.14, 'out'], [lineEnd('a3') + 0.3, 0.04], [20, 0.04]]),
    hF: sorted([[0, REST_F], [LT.a1 + 0.05, REST_F], [wordT('a1', 'they'), [62, 42, 1]], [wordT('a1', 'ran'), [70, 30, 1]], [wordT('a1', 'out', 0, true), [114, 6, 1], 'out'],
      [wordT('a1', 'store'), [92, 22, 1]], [wordT('a1', 'store') + 0.14, [98, 38, 1], 'out'], [wordT('a1', 'before'), [82, 12, 1]], [wordT('a1', 'police'), [78, 0, 1]],
      [wordT('a1', 'police') + 0.16, [97, 46, 1], 'out'], [wordT('a1', 'there'), [90, 26, 1]], [lineEnd('a1'), [86, 42, 1]],
      [LT.laugh + 0.2, [84, -40, 0], 'out'], [SLAP1 - 0.16, [70, -122, 0], 'out'], [SLAP1, [92, -21, 0], 'in2'], [SLAP1 + 0.15, [86, -62, 0], 'out'], [SLAP2 - 0.15, [72, -116, 0], 'out'],
      [SLAP2, [92, -21, 0], 'in2'], [SLAP2 + 0.18, [86, -40, 0], 'out'], [LAUGH_END - 0.2, [82, -22, 0]], [LAUGH_END + 0.15, REST_F],
      [LT.a2 + 0.08, REST_F], [wordT('a2', 'said'), [66, 34, 1]], [wordT('a2', 'get', 0), [76, -8, 1], 'out'], [wordT('a2', 'down', 0) + 0.02, [80, 2, 1]], [wordT('a2', 'down', 0) + 0.22, [92, 74, 1], 'in2'],
      [wordT('a2', 'i') - 0.08, [88, 68, 1]], [wordT('a2', 'i') + 0.07, [24, 44, 1], 'out'], [wordT('a2', 'get', 1), [32, 46, 1]], [wordT('a2', 'down', 1) + 0.05, [106, 40, 1], 'out'],
      [lineEnd('a2') + 0.25, [94, 48, 1]], [lineEnd('a2') + 0.6, REST_F],
      [LT.a3 - 0.1, REST_F], [wordT('a3', 'think'), [64, 46, 1], 'out'], [wordT('a3', 'was'), [70, 50, 1]], [wordT('a3', 'police') - 0.04, [102, 4, 1], 'out'], [lineEnd('a3') + 0.2, [100, 10, 1]],
      [lineEnd('a3') + 0.55, REST_F], [20, REST_F]]),
    hN: [[0, REST_N], [20, REST_N]],
  },
  B: {
    lean: sorted([[0, 0.07], [LT.laugh + 0.3, 0.0], [LAUGH_END, 0.03], [lineEnd('a2'), 0.05], [LT.b1, 0.12], [T_CAR - 0.12, 0.13], [T_CAR + 0.12, -0.02, 'out'], [T_CAR + 0.6, 0.02],
      [LT.b2 + 0.1, -0.11, 'out'], [wordT('b2', 'what'), 0.03], [wordT('b2', 'bro'), 0.17, 'out'], [lineEnd('b2') + 0.3, 0.1], [12.6, 0.08], [lineEnd('a3'), 0.1], [14.3, 0.05], [18.5, 0.05], [19.0, 0.09], [20, 0.09]]),
    tilt: [[0, 0.04], [20, 0.04]],
    hF: sorted([[0, REST_F], [LT.b1 - 0.12, REST_F], [LT.b1 + 0.13, [64, 40, 1], 'out'], [LT.b1 + 0.38, [76, 32, 1]], [T_CAR - 0.13, [72, 36, 1]], [T_CAR + 0.04, [58, 16, 1], 'out'],
      [T_CAR + 0.55, [56, 40, 1]], [LT.b2 + 0.06, [58, 14, 1], 'out'], [wordT('b2', 'whoa', 0, true), [56, 22, 1]],
      [wordT('b2', 'what') - 0.02, [-132, -44, 1], 'out'], [wordT('b2', 'was'), [-118, -30, 1]], [wordT('b2', 'that'), [-138, -50, 1], 'out'], [wordT('b2', 'that', 0, true), [-124, -36, 1]],
      [wordT('b2', 'bro') - 0.03, [72, 36, 1], 'out'], [lineEnd('b2') + 0.35, [70, 40, 1]], [lineEnd('b2') + 0.8, REST_F], [20, REST_F]]),
    hN: [[0, REST_N], [20, REST_N]],
  },
};
const THUMB_B = [wordT('b2', 'what') - 0.12, wordT('b2', 'bro') - 0.06];

function script(who, t) {
  const K = KEYS[who], A = who === 'A';
  const s = { lean: track(t, K.lean), tilt: track(t, K.tilt), hx: 0, shrug: 0, bob: 0, thumb: 0, finger: 0, poleF: 0 };
  const talk = 0.5 * (talkAmp(who, t - 0.02) + talkAmp(who, t + 0.03));
  s.tilt += 0.075 * talk; s.lean += 0.02 * talk;
  s.bob += 1.3 * Math.sin(t * 2 * Math.PI * 0.27 + (A ? 0 : 2));   // breathing
  s.lean += 0.018 * noise1(t * 0.6, A ? 3 : 7); s.tilt += 0.02 * noise1(t * 0.8, A ? 5 : 9);   // never perfectly still
  // car fly-by: startle and follow it with the head
  s.hx += carLook(t); s.bob -= 5 * startle(t); s.shrug += startle(t);
  // watching the robber in the background (to the left), then back to each other
  s.hx -= 5 * robLook(t); s.tilt -= 0.07 * robLook(t);
  if (A) {
    const lb = laughBounce(t) * win(t, LT.laugh, LAUGH_END, 0.1), shake = win(t, LT.laugh + 0.1, LAUGH_END - 0.5, 0.2);
    s.bob -= 4.5 * lb; s.shrug += 0.9 * lb; s.tilt -= 0.08 * lb;
    s.lean += 0.025 * Math.sin(t * 2 * Math.PI * 6.5) * shake; s.shrug += 0.35 * (0.5 + 0.5 * Math.sin(t * 2 * Math.PI * 6.5 + 1)) * shake;   // shoulders shaking
    s.shrug += 0.8 * bump(t, LAUGH_END - 0.42, 0.45);   // the big breath in at the end
    if (t > wordT('a2', 'didn\'t') - 0.02 && t < wordT('a2', 'down', 1, true)) s.hx += 3.5 * Math.sin((t - wordT('a2', 'didn\'t')) * 2 * Math.PI * 4.5);   // "nah" head shake
    s.shrug += 0.9 * bump(t, wordT('a3', 'think') - 0.1, 0.6);
    s.finger = win(t, wordT('a3', 'police') - 0.06, lineEnd('a3') + 0.4, 0.12);
    s.poleF = win(t, wordT('a2', 'i') - 0.1, wordT('a2', 'get', 1) + 0.04, 0.08);   // hand on his chest: elbow down in front
  } else {
    // nods along with the story, chuckles at the laugh, shrugs on "Oh well" and "bro?"
    s.tilt += 0.1 * bump(t, wordT('a1', 'police') + 0.05, 0.4) + 0.1 * bump(t, wordT('a1', 'there') + 0.05, 0.42)
      + 0.11 * bump(t, wordT('a2', 'down', 0) + 0.05, 0.4) + 0.06 * bump(t, wordT('a2', 'down', 1) + 0.1, 0.5) + 0.1 * bump(t, wordT('a3', 'car'), 0.45);
    const lb = laughBounce(t) * win(t, LT.laugh + 0.2, LAUGH_END, 0.15);
    s.bob -= 1.4 * lb; s.shrug += 0.3 * lb;
    s.hx += 2.5 * Math.sin((t - LT.laugh) * 2 * Math.PI * 1.8) * win(t, LT.laugh + 0.5, LAUGH_END - 0.2, 0.3);
    s.shrug += 0.8 * bump(t, LT.b1 + 0.05, 0.5) + 0.7 * bump(t, wordT('b2', 'bro') - 0.1, 0.55);
    // after the car: looks where it went (right), then back at A on "bro?"
    s.hx += 6 * win(t, T_CAR + 0.6, wordT('b2', 'bro') - 0.05, 0.25) - 4 * win(t, wordT('b2', 'bro') - 0.05, lineEnd('b2') + 0.6, 0.15);
    s.finger = win(t, THUMB_B[0] + 0.1, THUMB_B[1], 0.08);   // points back where the car went
  }
  return s;
}

function guyPose(who, t) {
  const G = GUYS[who], f = G.f, s = script(who, t);
  const hip = [G.x, SEAT_Y + s.bob * 0.35];
  const aT = f * s.lean, neck = V.add(hip, V.rot([0, -TORSO + s.bob * 0.65], aT)), headAng = aT + f * s.tilt;
  const head = V.add(V.add(neck, V.rot([0, -(HR + 6)], headAng)), [s.hx, 0]);
  const sh = V.add(V.lerp(hip, neck, 0.9), [0, -7 * s.shrug]);
  const toW = v => v[2] ? V.add(sh, V.rot([f * v[0], v[1]], aT)) : [hip[0] + f * v[0], hip[1] + v[1]];
  let hN = handAt(t, KEYS[who].hN, toW), bAng = f * 0.06;
  // sips: the bottle comes up to the mouth and tips back while he drinks
  for (const [a, b] of SIPS[who]) {
    const k = win(t, a, b, 0.3, 0.3); if (k <= 0) continue;
    const drink = prog(t, a + 0.3, b - 0.3);
    const tiltBack = 0.3 * E.inOut(clamp(k * 1.4));
    const ha = headAng - f * tiltBack, hd = V.add(V.add(neck, V.rot([0, -(HR + 6)], ha)), [s.hx, 0]);
    const mouth = V.add(hd, V.rot([f * HR * 0.8, HR * 0.42], ha)), phi = 0.25 + 0.3 * drink;
    const grip = V.add(mouth, V.mul([f * Math.cos(phi), -Math.sin(phi)], BOTTLE_TOP));
    const e = E.inOut(k);
    hN = V.lerp(hN, grip, e); bAng = lerp(bAng, -f * (Math.PI / 2 + phi), e);
    s.tilt -= tiltBack;
  }
  const headAng2 = aT + f * s.tilt, head2 = V.add(V.add(neck, V.rot([0, -(HR + 6)], headAng2)), [s.hx, 0]);
  const hF = handAt(t, KEYS[who].hF, toW);
  const poleF = V.lerp([-f * 0.4, 1], [f * 0.8, 1], s.poleF);
  return {
    who, t, f, hip, neck, head: head2, headAng: headAng2, sh, hN, hF, bAng, thumb: s.thumb, finger: s.finger,
    thumbDir: V.norm([-f * 0.8, -0.6]), poleN: [-f * 0.35, 1], poleF,
    fN: [G.x + f * 104, -8], fF: [G.x + f * 72, -8],
  };
}

function drawGuys(c, t) {
  for (const who of ['A', 'B']) {
    const G = GUYS[who];
    softShadow(c, G.x + G.f * 18, 1, 72, 7, 0.16);
    softShadow(c, G.x + G.f * 92, 1, 30, 4, 0.12);
    drawChair(c, G.x + G.f * 16, G.f);
    drawGuy(c, guyPose(who, t));
  }
}
