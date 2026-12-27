// Checks the running model itself: planted feet, joint limits, smoothness.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { blocksPose } from '../src/animation/blocks.js';
import { JOINTS, LENGTHS, REST, stretchRest } from '../src/character/rig.js';
import { armAt, gaitAt, hipHeight, hipJoint, legAt, pelvisAt, plantedFoot, trunkAt } from '../src/animation/gait.js';
import { ankleOf } from '../src/animation/ik.js';
import { CATEGORIES, TYPE_DEFAULTS } from '../src/animation/settings.js';
import { resolveTechnique } from '../src/animation/technique.js';

const DEG = 180 / Math.PI;
const wrap = (v) => v - Math.floor(v);
const build = (type, patch = {}) => {
  const d = structuredClone(TYPE_DEFAULTS[type]);
  for (const c in patch) Object.assign(d[c], patch[c]);
  return resolveTechnique({ type, ...d });
};
const everything = (type, v) => build(type, Object.fromEntries(CATEGORIES.map((c) => [c.id, Object.fromEntries(c.sliders.map((s) => [s.id, v]))])));

const VARIANTS = [];
for (const type of ['standard', 'power', 'smooth']) {
  VARIANTS.push([`${type} default`, build(type)], [`${type} all 0`, everything(type, 0)], [`${type} all 100`, everything(type, 100)]);
  for (const c of CATEGORIES) for (const s of c.sliders) for (const v of [0, 100]) VARIANTS.push([`${type} ${c.id}.${s.id}=${v}`, build(type, { [c.id]: { [s.id]: v } })]);
  for (const c of CATEGORIES) for (const [k] of c.style?.options ?? []) VARIANTS.push([`${type} ${c.id}.${k}`, build(type, { [c.id]: { style: k } })]);
}

function pose(P, g, phase, height) {
  const pel = pelvisAt(P, g, phase);
  const legs = {};
  for (const side of ['left', 'right']) {
    const own = wrap(phase + (side === 'left' ? 0 : 0.5));
    const leg = legAt(P, g, height, own, side);
    const ankle = ankleOf(hipJoint(pel, height + pel.bounce, side), leg);
    // Lowest points of the shoe: heel and ball.
    const s = Math.sin(leg.pitch), c = Math.cos(leg.pitch);
    const pt = (y, z) => [ankle[1] + y * c - z * s, ankle[2] + y * s + z * c];
    const ball = pt(REST.ball[1] - REST.ankle[1], REST.ball[2] - REST.ankle[2]);
    const heel = pt(-REST.ankle[1], -0.062);
    legs[side] = { ...leg, ankleAt: ankle, ball, heel, own };
  }
  return { pel, legs, trunk: trunkAt(P, g, phase), arms: { left: armAt(P, g, wrap(phase), 'left'), right: armAt(P, g, wrap(phase + 0.5), 'right') } };
}
const LEVELS = [['stand', 0], ['shuffle', 0.35], ['jog', 1], ['build-up', 1.5], ['sprint', 2]];

test('a planted foot moves exactly with the ground, never sliding', () => {
  for (const [name, P] of VARIANTS) for (const [mode, level] of LEVELS.slice(2)) {
    const g = gaitAt(P, level);
    const h = hipHeight(P, g);
    // Flat part of the contact: before the foot tips onto the toes.
    for (let s = 0.05; s < 0.6; s += 0.05) {
      const d = 1e-3;
      const at = (q) => pose(P, g, q * g.duty, h).legs.left.ball[1];
      const speed = -(at(s + d) - at(s - d)) / (2 * d * g.duty * g.period);
      assert.ok(Math.abs(speed - g.speed) < 0.06 * g.speed + 0.02, `${name} ${mode} s=${s.toFixed(2)}: foot ${speed.toFixed(2)} vs ground ${g.speed.toFixed(2)} m/s`);
    }
  }
});

test('feet reach the ground when planted and never sink into it', () => {
  for (const [name, P] of VARIANTS) for (const [mode, level] of LEVELS) {
    const g = gaitAt(P, level);
    const h = hipHeight(P, g);
    for (let i = 0; i < 120; i++) {
      const { legs } = pose(P, g, i / 120, h);
      for (const side of ['left', 'right']) {
        const l = legs[side];
        const low = Math.min(l.ball[0] - REST.ball[1], l.heel[0]);
        assert.ok(low > -0.016, `${name} ${mode} ${side} phase ${(i / 120).toFixed(2)}: ${(low * 1000).toFixed(0)} mm below ground`);
        if (l.planted) {
          const target = plantedFoot(P, g, l.own / g.duty, side).ankle;
          const miss = Math.hypot(...target.map((v, k) => v - l.ankleAt[k]));
          assert.ok(miss < 0.004, `${name} ${mode} ${side}: planted ankle misses by ${(miss * 1000).toFixed(1)} mm`);
        }
      }
    }
  }
});

test('joints stay inside human limits', () => {
  const limits = { knee: [0, 152], flex: [-40, 122], ankle: [-44, 42], abd: [-14, 14] };
  for (const [name, P] of VARIANTS) for (const [mode, level] of LEVELS) {
    const g = gaitAt(P, level);
    const h = hipHeight(P, g);
    for (let i = 0; i < 90; i++) {
      const p = pose(P, g, i / 90, h);
      for (const side of ['left', 'right']) {
        for (const k in limits) {
          const v = p.legs[side][k] * DEG;
          assert.ok(v >= limits[k][0] && v <= limits[k][1], `${name} ${mode} ${side} ${k} = ${v.toFixed(0)}° at ${(i / 90).toFixed(2)}`);
        }
        const elbow = p.arms[side].elbow * DEG;
        assert.ok(elbow >= 3 && elbow <= 130, `${name} ${mode} elbow ${elbow.toFixed(0)}°`);
        assert.ok(Math.abs(p.arms[side].flex * DEG) < 105, `${name} ${mode} shoulder`);
      }
      assert.ok(Math.abs(p.trunk.head.pitch * DEG) < 48, `${name} ${mode} head pitch ${(p.trunk.head.pitch * DEG).toFixed(0)}°`);
      assert.ok(Math.abs((p.trunk.chest.turn - p.pel.turn) * DEG) < 62, `${name} ${mode} spine twist ${((p.trunk.chest.turn - p.pel.turn) * DEG).toFixed(0)}°`);
    }
  }
});

test('motion is continuous: no joint jumps anywhere in the cycle', () => {
  const N = 1440;
  for (const [name, P] of VARIANTS) for (const [mode, level] of LEVELS) {
    const g = gaitAt(P, level);
    const h = hipHeight(P, g);
    let prev = pose(P, g, 1 - 1 / N, h);
    for (let i = 0; i < N; i += 1) {
      const p = pose(P, g, i / N, h);
      for (const side of ['left', 'right']) {
        for (const k of ['flex', 'knee', 'abd', 'pitch', 'toe']) {
          const jump = Math.abs(p.legs[side][k] - prev.legs[side][k]) * DEG;
          assert.ok(jump < 1.5, `${name} ${mode} ${side} ${k} jumps ${jump.toFixed(1)}° at ${(i / N).toFixed(3)}`);
        }
        assert.ok(Math.abs(p.arms[side].flex - prev.arms[side].flex) * DEG < 2.2, `${name} arm`);
      }
      prev = p;
    }
  }
});

test('every slider changes the pose, in the direction it says', () => {
  const sample = (P) => {
    const g = gaitAt(P, 2), h = hipHeight(P, g);
    return Array.from({ length: 60 }, (_, i) => pose(P, g, i / 60, h));
  };
  const span = (a) => Math.max(...a) - Math.min(...a);
  const numbers = (o) => Object.values(o).flatMap((v) => (typeof v === 'number' ? [v] : v && typeof v === 'object' ? numbers(v) : []));
  for (const c of CATEGORIES) for (const s of c.sliders) {
    const lo = sample(build('standard', { [c.id]: { [s.id]: 0 } })).flatMap(numbers);
    const hi = sample(build('standard', { [c.id]: { [s.id]: 100 } })).flatMap(numbers);
    assert.ok(Math.max(...lo.map((v, i) => Math.abs(v - hi[i]))) > 0.005, `${c.id}.${s.id} does nothing`);
  }
  const peak = (patch, f) => Math.max(...sample(build('standard', patch)).map(f));
  const lift = (v) => peak({ knees: { height: v } }, (p) => p.legs.left.flex * DEG);
  assert.ok(lift(100) > lift(50) + 25 && lift(50) > lift(0) + 25);
  const fold = (v) => peak({ knees: { recovery: v } }, (p) => p.legs.left.knee * DEG);
  assert.ok(fold(100) > fold(0) + 40);
  const swing = (v) => span(sample(build('standard', { arms: { range: v } })).map((p) => p.arms.left.flex * DEG));
  assert.ok(Math.abs(swing(100) - 150) < 5 && Math.abs(swing(0) - 40) < 3, 'arm range matches its degrees');
  const turn = (v) => span(sample(build('standard', { hips: { rotation: v } })).map((p) => p.pel.turn * DEG));
  assert.ok(turn(0) < 0.01 && turn(100) > 35);
  const bounce = (v) => span(sample(build('standard', { hips: { stability: v } })).map((p) => p.pel.bounce));
  assert.ok(bounce(0) > bounce(100) * 2);
});

test('opposite arm and leg always work together', () => {
  for (const [name, P] of VARIANTS) {
    const g = gaitAt(P, 2), h = hipHeight(P, g);
    let sum = 0;
    for (let i = 0; i < 120; i++) {
      const p = pose(P, g, i / 120, h);
      sum += (p.legs.left.flex - p.legs.right.flex) * (p.arms.right.flex - p.arms.left.flex);
    }
    assert.ok(sum > 0, `${name}: arms out of step`);
  }
});

test('the three styles are different techniques, not different speeds', () => {
  // Same slider values for all three: only the technique differs.
  const neutral = (type) => resolveTechnique({ type, ...structuredClone(TYPE_DEFAULTS.standard) });
  const trace = (type) => {
    const P = neutral(type), g = gaitAt(P, 2), h = hipHeight(P, g);
    return Array.from({ length: 48 }, (_, i) => { const p = pose(P, g, i / 48, h); return [p.legs.left.flex, p.legs.left.knee, p.arms.left.elbow, p.arms.left.flex, p.trunk.chest.lean].map((v) => v * DEG); });
  };
  const t = { standard: trace('standard'), power: trace('power'), smooth: trace('smooth') };
  for (const [a, b] of [['standard', 'power'], ['standard', 'smooth'], ['power', 'smooth']]) {
    const rms = Math.sqrt(t[a].flatMap((r, i) => r.map((v, k) => (v - t[b][i][k]) ** 2)).reduce((x, y) => x + y) / (48 * 5));
    assert.ok(rms > 4, `${a} vs ${b}: only ${rms.toFixed(1)}° apart`);
  }
});

test('sprint numbers are realistic', () => {
  for (const type of ['standard', 'power', 'smooth']) {
    const g = gaitAt(build(type), 2);
    assert.ok(g.speed > 9 && g.speed < 11.8, `${type} ${g.speed.toFixed(1)} m/s`);
    assert.ok(g.duty * g.period * 1000 > 70 && g.duty * g.period * 1000 < 110);
    assert.ok(hipHeight(build(type), g) > 0.8 * (LENGTHS.leg + REST.ankle[1]));
  }
});

for (const legs of [1, 1.1]) test(`in the starting blocks both hands and both feet are on the track (legs x${legs})`, () => {
  const { W, position } = blocksPose(legs);
  const at = {};
  for (const { name, parent, rest: standard } of JOINTS) {
    if (!parent) { at[name] = new Vector3(...position); continue; }
    const rest = stretchRest(standard, legs), from = stretchRest(JOINTS.find((j) => j.name === parent).rest, legs);
    at[name] = new Vector3(rest[0] - from[0], rest[1] - from[1], rest[2] - from[2]).applyQuaternion(W[parent]).add(at[parent]);
  }
  for (const side of ['left', 'right']) {
    assert.ok(Math.abs(at[`${side}Hand`].y - 0.185) < 0.01, `${side} wrist at ${at[`${side}Hand`].y.toFixed(3)} m`);
    assert.ok(at[`${side}Toes`].y > 0.02 && at[`${side}Toes`].y < 0.08, `${side} ball of foot at ${at[`${side}Toes`].y.toFixed(3)} m`);
  }
  assert.ok(at.pelvis.y > at.leftUpperArm.y, 'hips above shoulders');
});

test('any tapping rhythm still gives a sound running gait', () => {
  for (const type of ['standard', 'power', 'smooth']) for (const cadence of [1, 2.5, 4, 5, 6, 8]) for (const speed of [0.5, 2, 5, 9, 12.4]) {
    const P = build(type), g = gaitAt(P, 2, speed, 0.4, cadence);
    const h = hipHeight(P, g);
    assert.ok(Number.isFinite(h) && h > 0.6 && h < 1.05, `${type} ${cadence}/s at ${speed} m/s: hips at ${h}`);
    for (let i = 0; i < 40; i++) {
      const { legs } = pose(P, g, i / 40, h);
      for (const side of ['left', 'right']) {
        const l = legs[side];
        assert.ok([l.flex, l.knee, l.pitch].every(Number.isFinite), `${type} ${cadence}/s at ${speed} m/s`);
        assert.ok(l.knee * DEG > -1 && l.knee * DEG < 152, `${type} knee ${(l.knee * DEG).toFixed(0)}`);
        assert.ok(Math.min(l.ball[0] - REST.ball[1], l.heel[0]) > -0.02, `${type} ${cadence}/s at ${speed} m/s: foot below ground`);
      }
    }
  }
});
