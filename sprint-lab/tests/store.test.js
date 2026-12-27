import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TYPE_DEFAULTS } from '../src/animation/settings.js';
import { BuildStore, defaultBuild, sanitize, STORAGE_KEY } from '../src/state/buildStore.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m }; };

test('ships exactly three builds with the specified names and styles', () => {
  const s = new BuildStore(memory());
  assert.deepEqual(s.ids.map((id) => [s.build(id).name, s.build(id).type]), [
    ['Standard Sprinter', 'standard'], ['Power Sprinter', 'power'], ['Smooth Sprinter', 'smooth'],
  ]);
});

test('switching builds never touches another build', () => {
  const s = new BuildStore(memory());
  s.set('knees', 'height', 91);
  s.select('build-2');
  s.set('knees', 'height', 12);
  s.setLook({ shirtColor: '#ff4fa0' });
  s.select('build-1');
  assert.equal(s.active.knees.height, 91);
  assert.notEqual(s.active.appearance.shirtColor, '#ff4fa0');
  s.select('build-2');
  assert.equal(s.active.knees.height, 12);
  assert.deepEqual(s.build('build-3'), defaultBuild('build-3'));
});

test('drafts and saves survive a reload, separately', () => {
  const disk = memory();
  const a = new BuildStore(disk);
  a.set('arms', 'range', 88);
  a.save();
  a.set('arms', 'range', 20);
  a.select('build-3');
  a.flush();
  const b = new BuildStore(disk);
  assert.equal(b.activeId, 'build-3');
  assert.equal(b.build('build-1').arms.range, 20);
  assert.ok(b.isDirty('build-1'));
  b.revert('build-1');
  assert.equal(b.build('build-1').arms.range, 88);
  assert.ok(!b.isDirty('build-1'));
});

test('reset, restore, duplicate and undo', () => {
  const s = new BuildStore(memory());
  s.rename('build-2', '  Thunder   Legs ');
  assert.equal(s.build('build-2').name, 'Thunder Legs');
  s.set('hips', 'drive', 99);
  s.set('head', 'tilt', 3);
  s.resetCategory('hips');
  assert.deepEqual(s.active.hips, TYPE_DEFAULTS.standard.hips);
  assert.equal(s.active.head.tilt, 3);
  s.duplicate('build-1', 'build-2');
  assert.equal(s.build('build-2').name, 'Thunder Legs');
  assert.equal(s.build('build-2').head.tilt, 3);
  s.build('build-2').head.tilt = 50;
  assert.equal(s.build('build-1').head.tilt, 3, 'copies share nothing');
  s.undo();
  assert.equal(s.build('build-2').type, 'power');
  s.restoreDefault('build-2');
  assert.deepEqual(s.build('build-2'), defaultBuild('build-2'));
});

test('changing style moves untouched sliders and keeps customised ones', () => {
  const s = new BuildStore(memory());
  s.set('knees', 'height', 11);
  s.setType('power');
  assert.equal(s.active.knees.height, 11);
  assert.equal(s.active.arms.range, TYPE_DEFAULTS.power.arms.range);
});

test('damaged storage falls back safely', () => {
  const disk = memory();
  disk.setItem(STORAGE_KEY, '{nope');
  assert.equal(new BuildStore(disk).active.name, 'Standard Sprinter');
  const b = sanitize({ name: 5, type: 'moon', arms: { range: 9000, speed: 'x', style: 'evil' }, appearance: { skin: 'red;}', top: 'cape', headband: 1 } }, 'build-1');
  assert.equal(b.arms.range, 100);
  assert.deepEqual({ ...b, arms: 0 }, { ...defaultBuild('build-1'), arms: 0 });
  const blocked = new BuildStore({ getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } });
  assert.equal(blocked.save(), false);
});

test('with storage blocked it still works, and says nothing is being kept', () => {
  const store = new BuildStore(null);
  assert.equal(store.persisted, false);
  store.set('arms', 'range', 77);
  assert.equal(store.active.arms.range, 77);
  assert.equal(store.save(), false);
});
