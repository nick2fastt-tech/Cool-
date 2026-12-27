// Plays whole races without drawing them: rules, balance, and the oval itself.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BODIES, bodyById, heightOf } from '../src/data/bodies.js';
import { EVENTS, eventById } from '../src/data/events.js';
import { LANES, place, usesChute } from '../src/race/oval.js';
import { PLAYER_LANE, Race } from '../src/race/race.js';
import { makeRivals, random, TOP_LEVEL } from '../src/race/rivals.js';
import { burnRate, rhythm } from '../src/race/runner.js';

const ME = { stats: { power: 50, stamina: 50 }, body: 'classic' };

/** Tap left, right, left... at a cadence until everyone is home. `uneven`: how human the taps are. */
function play(id, { cadence = 5, uneven = 0, wins = 0, seed = 1, power = 50, body = 'classic', reaction = 0.22, fps = 60 } = {}) {
  const rnd = random(seed * 7919 + 13);
  const race = new Race(eventById[id], { stats: { power, stamina: 100 - power }, body }, makeRivals(wins, rnd), rnd);
  let next = reaction, foot = 'left', clock = 0;
  while (!race.over) {
    race.update(1 / fps);
    assert.ok((clock += 1 / fps) < 240, `${id} never ends`);
    while (race.stage === 'run' && race.time >= next) {
      race.tap(foot, 0);
      foot = foot === 'left' ? 'right' : 'left';
      next += (1 + (rnd() - 0.5) * 2 * uneven) / cadence;
    }
  }
  return race;
}
const time = (id, o) => play(id, o).player.finish;

test('the six events are there, against seven bots in eight lanes', () => {
  assert.deepEqual(EVENTS.map((e) => e.metres).sort((a, b) => a - b), [60, 100, 150, 200, 300, 400]);
  const race = new Race(eventById['100m'], ME, makeRivals(0));
  assert.equal(race.entries.length, LANES);
  assert.deepEqual(race.entries.map((e) => e.lane), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.equal(race.entries.filter((e) => e.me).length, 1);
  assert.equal(new Set(race.entries.map((e) => e.build.name)).size, LANES, 'no two runners share a name');
});

test('holding 5.0 wins every event with the 50/50 build, from the first race to the hardest', () => {
  for (const e of EVENTS) for (const wins of [0, 4, TOP_LEVEL, 200]) for (const seed of [1, 2, 3, 4, 5]) {
    assert.equal(play(e.id, { wins, seed }).place, 1, `${e.id} after ${wins} wins, seed ${seed}`);
  }
});

test('ordinary, slightly uneven taps at 5.0 win too', () => {
  for (const e of EVENTS) {
    let won = 0;
    for (let seed = 1; seed <= 20; seed++) won += play(e.id, { uneven: 0.14, reaction: 0.25, wins: seed % 6, seed }).place === 1;
    assert.ok(won >= 19, `${e.id}: ${won} of 20`);
  }
});

test('5.0 is the fastest cadence: slower and faster both lose time', () => {
  assert.equal(rhythm(5), 1);
  assert.ok(rhythm(4.5) < 0.95 && rhythm(6) < 0.95 && burnRate(6) > 2);
  for (const e of EVENTS) {
    const best = time(e.id);
    for (const cadence of [3.5, 4.4, 5.8, 7, 9]) assert.ok(time(e.id, { cadence }) > best + 0.1, `${e.id} at ${cadence}`);
  }
});

test('dawdling and mashing do not win', () => {
  for (const id of ['100m', '200m', '400m']) for (const cadence of [4.2, 6.5, 9]) for (const seed of [1, 2, 3]) {
    assert.ok(play(id, { cadence, seed }).place > 1, `${id} at ${cadence}`);
  }
});

test('feet have to alternate', () => {
  const race = new Race(eventById['100m'], ME, []);
  while (race.stage !== 'run') race.update(1 / 60);
  assert.equal(race.tap('left'), 'step');
  assert.equal(race.tap('left'), 'stumble');
  assert.equal(race.tap('right'), 'step');
  assert.equal(race.player.steps, 2);
  // Hopping on one foot gets nowhere.
  for (let t = 0; t < 6; t += 0.2) { race.update(0.2); race.tap('right'); }
  assert.ok(race.player.distance < 20, `${race.player.distance.toFixed(1)} m`);
});

test('tapping before Go is a false start and the race is called back', () => {
  const race = new Race(eventById['100m'], ME, makeRivals(0));
  assert.equal(race.tap('left'), 'wait', 'nothing happens on Ready');
  while (race.stage !== 'set') race.update(1 / 60);
  assert.equal(race.tap('left'), 'false start');
  assert.equal(race.stage, 'false');
  for (let i = 0; i < 60 * 1.7; i++) race.update(1 / 60);
  assert.equal(race.stage, 'ready');
  assert.equal(race.time, 0);
  assert.ok(race.entries.every((e) => e.runner.distance === 0));
});

test('the result does not depend on the frame rate', () => {
  for (const id of ['60m', '400m']) {
    const times = [15, 30, 60, 144].map((fps) => time(id, { fps }));
    assert.ok(Math.max(...times) - Math.min(...times) < 0.08, times.join(' '));
  }
});

test('power and stamina both matter', () => {
  assert.ok(time('100m', { power: 85 }) < time('100m', { power: 50 }) && time('100m', { power: 50 }) < time('100m', { power: 15 }));
  assert.ok(time('400m', { power: 50 }) < time('400m', { power: 100 }) && time('400m', { power: 50 }) < time('400m', { power: 0 }));
  assert.ok(play('400m').player.energy < play('100m').player.energy);
});

test('you are 5\'10", and the two other bodies are legendary, taller and quicker', () => {
  assert.equal(heightOf(bodyById.classic), '5\'10"');
  const special = BODIES.filter((b) => b.id !== 'classic');
  assert.deepEqual(special.map((b) => b.name), ['Long legs', 'Tall build']);
  for (const b of special) {
    assert.equal(b.rarity, 'Legendary');
    assert.ok(b.wins > 0, 'has to be earned');
    for (const e of EVENTS) assert.ok(time(e.id, { body: b.id }) < time(e.id) - 0.03, `${b.name} ${e.id}`);
  }
});

test('times are believable, and splits run in order', () => {
  const range = { '60m': [6.2, 7], '100m': [9.5, 10.3], '150m': [14, 15.2], '200m': [19, 20.5], '300m': [30, 32], '400m': [42.5, 45] };
  for (const e of EVENTS) {
    const { player } = play(e.id);
    assert.ok(player.finish > range[e.id][0] && player.finish < range[e.id][1], `${e.id} ${player.finish.toFixed(2)}`);
    assert.deepEqual(player.splits.map((s) => s.at), e.splits);
    const t = [player.reaction, ...player.splits.map((s) => s.time), player.finish];
    assert.ok(t.every((v, i) => !i || v > t[i - 1]));
  }
});

test('every lane runs the full distance and the path never jumps', () => {
  for (const { metres } of EVENTS) for (let lane = 0; lane < LANES; lane++) {
    const chute = usesChute(metres);
    let prev = place(lane, metres, chute), run = 0;
    for (let d = metres - 0.25; d >= 0; d -= 0.25) {
      const p = place(lane, d, chute);
      const step = Math.hypot(p.x - prev.x, p.z - prev.z);
      assert.ok(step < 0.27, `${metres} m lane ${lane + 1}: ${step.toFixed(2)} m step`);
      const heading = Math.atan2(p.x - prev.x, p.z - prev.z);
      const off = Math.abs(Math.atan2(Math.sin(heading - p.yaw), Math.cos(heading - p.yaw)));
      assert.ok(off < 0.02, `${metres} m lane ${lane + 1} faces ${off.toFixed(3)} rad off its path`);
      run += step;
      prev = p;
    }
    assert.ok(Math.abs(run - metres) < 0.1, `${metres} m lane ${lane + 1} is ${run.toFixed(2)} m`);
    assert.ok(Math.abs(prev.z) < 1e-6, 'all finish on the same line');
  }
  assert.ok(PLAYER_LANE < LANES);
});
