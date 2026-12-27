// Sprint Lab: wires the build store, animator, 3D stage and interface together.
import { Animator } from './animation/animator.js';
import { resolveTechnique } from './animation/technique.js';
import { formatTime, TestRun } from './animation/testRun.js';
import { eventById } from './data/events.js';
import { Stage } from './scene/stage.js';
import { BuildStore } from './state/buildStore.js';
import { BuildsPanel } from './ui/buildsPanel.js';
import { EditorPanel } from './ui/editorPanel.js';
import { StagePanel } from './ui/stagePanel.js';
import { toast } from './ui/toast.js';

const $ = (id) => document.getElementById(id);
const START_LINE = 0.39; // the line lies just ahead of the hands
const BESTS_KEY = 'sprint-lab.bests.v1';

function storage() {
  try { return window.localStorage; } catch { return null; }
}

function start() {
  const store = new BuildStore(storage());
  const stage = new Stage($('stage'));
  const animator = new Animator(stage.athlete, resolveTechnique(store.active));
  let run = null;
  let mode = 'sprint';
  let bests = {};
  try { bests = JSON.parse(storage()?.getItem(BESTS_KEY) ?? '{}') || {}; } catch { /* none yet */ }
  const bestFor = (build, event) => { const t = Number(bests[`${build}/${event}`]); return t > 0 ? `${formatTime(t)} s` : null; };

  // ---- Race test ----
  function startRace(id) {
    run = new TestRun(eventById[id]);
    animator.setRun({ speed: 0, accel: 1, crouch: 1 });
    animator.level = 2;
    animator.levelTarget = 2;
    animator.phase = 0.985;
    setPlaying(true);
    stage.track.setRace(run.event.metres, START_LINE);
    screen.setRace(run);
    document.body.classList.add('racing');
    if (stage.host.getBoundingClientRect().top < 0) stage.host.scrollIntoView({ block: 'start' });
  }
  function endRace() {
    run = null;
    if (animator.run) animator.setRun(null);
    stage.track.setRace(null);
    screen.setRace(null);
    document.body.classList.remove('racing');
    animator.setMode(mode);
    builds.render();
  }
  function finishRace() {
    const r = run.result;
    const key = `${store.activeId}/${r.event}`;
    const time = Math.round(r.time * 1000) / 1000;
    const isBest = !(bests[key] <= time);
    if (isBest) bests[key] = time;
    try { storage()?.setItem(BESTS_KEY, JSON.stringify(bests)); } catch { /* not kept */ }
    screen.showResult(r, { name: store.active.name, best: bestFor(store.activeId, r.event), isBest });
    // Ease down through the line.
    animator.setRun(null);
    animator.setMode('jog');
    run.cooldown = 2.6;
  }

  // ---- Playback ----
  function setPlaying(on) {
    animator.playing = on;
    screen.setPlaying(on);
  }
  const screen = new StagePanel(stage.host, store, stage.rig, {
    onMode: (m) => { mode = m; animator.setMode(m); setPlaying(true); },
    onPlay: () => setPlaying(!animator.playing),
    onRestart: () => { animator.restart(); if (run) startRace(run.event.id); else setPlaying(true); },
    onRate: (r) => { animator.rate = r; },
    onRaceExit: endRace,
    onRaceRestart: () => startRace(run.event.id),
  });
  const builds = new BuildsPanel($('builds'), store, {
    onEdit: () => { editor.show('arms'); $('editor').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); $('tab-arms').focus({ preventScroll: true }); },
    onRun: startRace,
    bests: bestFor,
  });
  const editor = new EditorPanel($('editor'), store);

  // ---- Keep everything in step with the store ----
  function showStatus() {
    const dirty = store.isDirty();
    $('status').textContent = store.persisted ? (dirty ? 'Unsaved changes' : 'All changes saved') : 'This browser is blocking storage';
    $('status').classList.toggle('dirty', dirty || !store.persisted);
    $('save').disabled = !dirty;
    document.body.classList.toggle('unsaved', dirty);
  }
  store.subscribe((reason) => {
    const b = store.active;
    if (reason !== 'look' && reason !== 'save') animator.setTechnique(resolveTechnique(b));
    if (reason !== 'value' && reason !== 'save') stage.athlete.setAppearance(b.appearance);
    builds.render();
    screen.render();
    if (reason !== 'value') editor.render();
    showStatus();
  });
  const save = () => toast(store.save() ? `${store.active.name} saved` : 'Could not save: this browser is blocking storage');
  $('save').addEventListener('click', save);
  addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (store.isDirty()) save(); }
    if (e.key === ' ' && (e.target === document.body || e.target === stage.canvas)) { e.preventDefault(); setPlaying(!animator.playing); }
  });
  // Never lose an edit to a closed tab.
  addEventListener('pagehide', () => store.flush());
  document.addEventListener('visibilitychange', () => { if (document.hidden) store.flush(); });

  stage.athlete.setAppearance(store.active.appearance);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { mode = 'stand'; screen.setMode(mode); }
  animator.setMode(mode);
  animator.level = animator.levelTarget;
  showStatus();

  // ---- Frame loop ----
  const fit = () => {
    stage.rig.inset.bottom = screen.foot.offsetHeight + 6;
    stage.rig.inset.top = innerHeight < 520 ? 0 : 26;
  };
  new ResizeObserver(fit).observe(screen.foot);
  fit();
  stage.rig.reset();
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    tick(dt);
    stage.render(dt);
    requestAnimationFrame(frame);
  }
  function tick(dt) {
    const step = animator.playing ? dt * animator.rate : 0;
    if (run && run.stage !== 'finished') {
      Object.assign(animator.run, run.update(step, animator.gait.topSpeed));
      screen.updateRace(run);
      if (run.stage === 'finished') finishRace();
    } else if (run?.cooldown > 0) {
      run.cooldown -= step;
      if (run.cooldown <= 0) animator.setMode('stand');
    }
    const moved = animator.update(dt);
    stage.track.advance(moved, step, stage.feet());
    screen.setLive(animator.stats());
  }
  requestAnimationFrame(frame);

  window.sprintLab = { store, stage, animator, tick, get run() { return run; } };
}

function fail(error) {
  console.error(error);
  const p = document.createElement('p');
  p.className = 'fail';
  p.textContent = 'The 3D athlete could not start. This browser or device may have WebGL turned off.';
  $('stage').append(p);
}

// Wait for the lettering so painted lane numbers use the right font.
const fonts = document.fonts?.load ? document.fonts.load('700 20px "Chakra Petch"').catch(() => {}) : Promise.resolve();
Promise.race([fonts, new Promise((r) => setTimeout(r, 1200))]).then(() => { try { start(); } catch (e) { fail(e); } });
