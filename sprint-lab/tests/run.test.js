import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultTechnique } from '../src/animation/technique.js';
import { gaitAt } from '../src/animation/gait.js';
import { TestRun } from '../src/animation/testRun.js';
import { EVENTS } from '../src/data/events.js';

const finish = (event, top, dt) => {
  const r = new TestRun(event);
  for (let i = 0; i < 1e6 && r.stage !== 'finished'; i++) r.update(dt, top);
  return r.result;
};

test('all six race distances exist', () => {
  assert.deepEqual(EVENTS.map((e) => e.metres), [60, 100, 150, 200, 300, 400]);
});

test('finishing times are believable and grow with distance', () => {
  const range = { 60: [6.2, 7.6], 100: [9.6, 11.6], 150: [14.2, 17], 200: [19.2, 23], 300: [30, 36], 400: [42, 52] };
  for (const type of ['standard', 'power', 'smooth']) {
    const top = gaitAt(defaultTechnique(type), 2).topSpeed;
    let last = 0;
    for (const e of EVENTS) {
      const { time, splits } = finish(e, top, 1 / 60);
      assert.ok(time > range[e.metres][0] && time < range[e.metres][1], `${type} ${e.id} ${time.toFixed(2)}`);
      assert.ok(time > last);
      assert.equal(splits.length, e.splits.length);
      last = time;
    }
  }
});

test('the clock does not depend on frame rate', () => {
  const a = finish(EVENTS[1], 10.4, 1 / 120).time, b = finish(EVENTS[1], 10.4, 1 / 24).time;
  assert.ok(Math.abs(a - b) < 0.01, `${a} vs ${b}`);
});
