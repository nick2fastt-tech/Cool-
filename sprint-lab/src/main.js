// Sprint Lab: three screens over one 3D stage. Menu, edit racer, race.
import { Animator } from './animation/animator.js';
import { resolveTechnique } from './animation/technique.js';
import { BODIES, bodyById } from './data/bodies.js';
import { eventById } from './data/events.js';
import { place, usesChute } from './race/oval.js';
import { PLAYER_LANE, Race } from './race/race.js';
import { makeRivals } from './race/rivals.js';
import { VIEWS } from './scene/cameraRig.js';
import { Crew } from './scene/crew.js';
import { FOLLOW_VIEWS, RaceCamera } from './scene/raceCamera.js';
import { Stage } from './scene/stage.js';
import { BuildStore } from './state/buildStore.js';
import { Career } from './state/career.js';
import { BuildsPanel } from './ui/buildsPanel.js';
import { EditorPanel } from './ui/editorPanel.js';
import { Menu } from './ui/menu.js';
import { RaceHud } from './ui/raceHud.js';
import { Sound } from './ui/sound.js';
import { StagePanel } from './ui/stagePanel.js';
import { toast } from './ui/toast.js';

const $ = (id) => document.getElementById(id);

function storage() {
  try { return window.localStorage; } catch { return null; }
}

function start() {
  const store = new BuildStore(storage());
  const career = new Career(storage());
  if (!eventById[career.event]) career.event = '100m';
  const stage = new Stage($('stage'));
  const animator = new Animator(stage.athlete, resolveTechnique(store.active));
  const crew = new Crew(stage, animator);
  const camera = new RaceCamera();
  const sound = new Sound(career.sound);
  let screen = 'menu';
  let mode = 'sprint'; // what the studio preview is doing
  let race = null;
  let earned = null;
  let phase = null; // the race stage last reacted to

  // ---- Screens ----
  function show(next) {
    screen = next;
    document.body.classList.remove('in-menu', 'in-edit', 'in-race');
    document.body.classList.add(`in-${next}`);
    if (next !== 'race') {
      race = null;
      crew.clear();
      animator.setRun(null);
      animator.crouch = animator.fade = animator.cheer = animator.cheerTarget = 0;
      sound.crowd(next === 'menu' ? 0.25 : 0);
      dress();
    }
    if (next === 'edit') {
      stage.enterStudio();
      stage.rig.home = VIEWS.hero;
      animator.setMode(mode);
      animator.level = animator.levelTarget;
      setPlaying(true);
      animator.rate = panel.rate.value / 100;
    } else {
      stage.enterStadium();
      if (next === 'menu') waitAtStart();
    }
    toast.hide();
    layout();
    stage.resize();
    if (next !== 'race') stage.rig.snap();
    builds.render();
    editor.render();
    menu.render();
    scrollTo(0, 0);
  }

  /** Menu: the racer stands on the home straight. */
  function waitAtStart() {
    animator.setMode('stand');
    animator.level = 0;
    animator.playing = true;
    animator.rate = 1;
    stage.stadium.setEvent(100, true);
    stage.stadium.clock.show('5.0');
    stage.stadium.blocks.forEach((b) => { b.visible = false; });
    const p = place(PLAYER_LANE, 52, true);
    stage.athlete.root.position.set(p.x, 0, p.z);
    stage.athlete.root.rotation.y = -0.92; // turned toward the camera
    stage.rig.origin.set(p.x, 0, p.z);
    stage.focus.set(p.x, 0, p.z);
    stage.rig.home = VIEWS.menu;
  }

  /** Put the active build on the player's athlete. */
  function dress() {
    const b = store.active;
    stage.athlete.setAppearance(b.appearance);
    stage.athlete.setBody(bodyById[b.body]);
    animator.setTechnique(resolveTechnique(b));
  }

  function layout() {
    const { rig } = stage;
    Object.assign(rig.inset, { left: 0, top: 0, bottom: 0 });
    if (screen === 'edit') {
      rig.inset.bottom = panel.foot.offsetHeight + 6;
      rig.inset.top = innerHeight < 520 ? 0 : 26;
    } else if (screen === 'menu') {
      // Side panels on a wide screen, stacked underneath on an upright one.
      if (innerWidth < innerHeight * 0.9) { rig.inset.bottom = menu.panels.offsetHeight + 8; rig.inset.top = 60; } else rig.inset.bottom = 14;
    }
  }

  // ---- Racing ----
  function startRace(id) {
    sound.wake();
    store.flush();
    race = new Race(eventById[id], store.active, makeRivals(career.wins));
    earned = null;
    phase = 'ready';
    if (screen !== 'race') show('race');
    crew.load(race);
    camera.cut('line');
    camera.yaw = undefined;
    hud.open(crew);
    sound.crowd(0.35);
    sound.ready();
  }
  function finishRace() {
    const r = race.player;
    const won = race.place === 1;
    earned = career.record(race.event.id, r.finish, race.place);
    sound.crowd(1);
    if (won) { sound.win(); animator.cheerTarget = 1; }
    camera.move('finish', 1.6);
    race.shown = 1.1; // let the finish land before the results come up
  }
  function raceTick(dt) {
    const running = !race.over || race.stage !== 'done';
    if (running) race.update(dt);
    if (race.stage !== phase) {
      phase = race.stage;
      if (race.stage === 'set') sound.ready();
      if (race.stage === 'false') sound.oops();
      if (race.stage === 'ready') { camera.cut('line'); crew.load(race); }
      if (race.stage === 'run') { sound.gun(); sound.crowd(0.7); camera.move(camera.follow, 1.5); }
      if (race.stage === 'done') finishRace();
    }
    if (!running) race.entries.forEach((e) => e.runner.update(dt, race.time));
    crew.update(dt);
    const me = crew.player;
    stage.focus.copy(me.athlete.root.position);
    camera.update(dt, me.athlete.root.position, me.at.yaw, stage.width, stage.height, hud.covered, hud.beside);
    stage.camera = camera.camera;
    stage.stadium.clock.show((race.player.finish ?? race.time).toFixed(1));
    hud.update(race, camera.camera, stage.width, stage.height);
    if (earned) {
      race.shown -= dt;
      if (race.shown <= 0 && (hud.results.hidden || running)) hud.showResults(race, { earned, best: career.bests[race.event.id], wins: career.wins });
    }
  }
  let last = performance.now();
  const hud = new RaceHud($('stage'), {
    onTap: (side, stamp) => {
      if (!race) return 'wait';
      const answer = race.tap(side, (stamp - last) / 1000);
      if (answer === 'step') sound.step(side === 'right');
      if (answer === 'stumble') sound.oops();
      return answer;
    },
    onExit: () => show('menu'),
    onRestart: () => startRace(race.event.id),
    onEdit: () => show('edit'),
    onView: () => {
      camera.follow = FOLLOW_VIEWS[(FOLLOW_VIEWS.indexOf(camera.follow) + 1) % FOLLOW_VIEWS.length];
      if (race.stage === 'run') camera.move(camera.follow, 0.5);
      else toast(`Camera: ${camera.follow}`);
    },
    nextUnlock: () => BODIES.find((b) => !career.has(b)),
  });

  // ---- Studio preview ----
  function setPlaying(on) {
    animator.playing = on;
    panel.setPlaying(on);
  }
  const panel = new StagePanel(stage.host, store, stage.rig, {
    onMode: (m) => { mode = m; animator.setMode(m); setPlaying(true); },
    onPlay: () => setPlaying(!animator.playing),
    onRestart: () => { animator.restart(); setPlaying(true); },
    onRate: (r) => { animator.rate = r; },
  });
  const menu = new Menu($('stage'), store, career, {
    onPlay: startRace,
    onEdit: () => show('edit'),
    onSound: () => { career.sound = !career.sound; career.save(); sound.set(career.sound); sound.crowd(0.25); },
    onLayout: () => layout(),
  });
  const builds = new BuildsPanel($('builds'), store, {
    onEdit: () => { editor.show('body'); $('editor').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); $('tab-body').focus({ preventScroll: true }); },
  });
  const editor = new EditorPanel($('editor'), store, career);
  $('to-menu').addEventListener('click', () => show('menu'));

  // ---- Keep everything in step with the store ----
  function showStatus() {
    const dirty = store.isDirty();
    $('status').textContent = store.persisted ? (dirty ? 'Unsaved changes' : 'All changes saved') : 'This browser is blocking storage';
    $('status').classList.toggle('dirty', dirty || !store.persisted);
    $('save').disabled = !dirty;
    document.body.classList.toggle('unsaved', dirty);
  }
  store.subscribe((reason) => {
    if (reason !== 'save') dress();
    builds.render();
    panel.render();
    menu.render();
    if (reason !== 'value') editor.render();
    showStatus();
  });
  const save = () => toast(store.save() ? `${store.active.name} saved` : 'Could not save: this browser is blocking storage');
  $('save').addEventListener('click', save);
  addEventListener('keydown', (e) => {
    if (screen !== 'edit') return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (store.isDirty()) save(); }
    if (e.key === ' ' && (e.target === document.body || e.target === stage.canvas)) { e.preventDefault(); setPlaying(!animator.playing); }
  });
  // Never lose an edit to a closed tab.
  addEventListener('pagehide', () => store.flush());
  document.addEventListener('visibilitychange', () => { if (document.hidden) { store.flush(); sound.ctx?.suspend(); } else if (career.sound) sound.ctx?.resume(); });

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { mode = 'stand'; panel.setMode(mode); }
  dress();
  animator.snapTechnique(resolveTechnique(store.active));
  new ResizeObserver(layout).observe(panel.foot);
  addEventListener('resize', layout);
  showStatus();
  show('menu');

  // ---- Frame loop ----
  function frame(now) {
    // A slow phone still gets true race time: the clock may take big steps, never lost ones.
    const dt = Math.min(screen === 'race' ? 0.25 : 0.1, Math.max(0, (now - last) / 1000));
    last = now;
    tick(dt);
    stage.render(dt);
    // Build the other seven athletes a few frames apart, so Play is instant.
    if (screen === 'menu' && ++idle % 12 === 0) crew.prepare();
    requestAnimationFrame(frame);
  }
  let idle = 0;
  function tick(dt) {
    if (screen !== 'edit') stage.stadium.update(dt, screen === 'race' && race.stage !== 'ready' && race.stage !== 'set' ? 1 : 0.25);
    if (screen === 'race') return raceTick(dt);
    const moved = animator.update(dt);
    if (screen === 'edit') {
      stage.track.advance(moved, animator.playing ? dt * animator.rate : 0, stage.feet());
      panel.setLive(animator.stats());
    }
  }
  requestAnimationFrame(frame);

  window.sprintLab = { store, career, stage, animator, crew, camera, hud, show, startRace, tick, get race() { return race; }, get screen() { return screen; } };
}

function fail(error) {
  console.error(error);
  const p = document.createElement('p');
  p.className = 'fail';
  p.textContent = 'The 3D stadium could not start. This browser or device may have WebGL turned off.';
  $('stage').append(p);
}

// Wait for the lettering so numbers painted on the track use the right font.
const fonts = document.fonts?.load ? Promise.all([document.fonts.load('700 20px "Chakra Petch"'), document.fonts.load('italic 700 20px "Chakra Petch"')]).catch(() => {}) : Promise.resolve();
Promise.race([fonts, new Promise((r) => setTimeout(r, 1200))]).then(() => { try { start(); } catch (e) { fail(e); } });
