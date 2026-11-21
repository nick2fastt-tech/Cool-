// Game core: owns the renderer, world, camera, game clock and the main loop.
import * as THREE from 'three';
import { GameRenderer } from '../engine/renderer.js';
import { buildWorld } from '../world/world.js';
import { Elevator } from '../world/elevator.js';
import { HUD } from '../ui/hud.js';
import { Paper } from '../ui/paper.js';
import { LibraryUI } from '../ui/library.js';
import { Input } from './input.js';
import { Interactions } from './interact.js';
import { NPCs } from './npcs.js';
import { Avatar } from './avatar.js';
import { PlaySession } from './play.js';
import { GameClock } from '../core/clock.js';
import { SCHOOL_START, getScheduleState, minutesToDate } from '../core/schedule.js';

// The main menu shows the school on a sunny morning.
const MENU_TIME = 8 * 60 + 20;
const CREATOR_SPOT = { x: 26, z: 11.2, yaw: 0 };

export class Game {
  constructor({ canvas, ui, audio, account, progress, debug }) {
    this.canvas = canvas;
    this.ui = ui;
    this.audio = audio;
    this.account = account;
    this.progress = progress;
    this.debug = debug || {};
    this.mode = 'loading';
    this.menuT = 0;
    this.lastFrame = 0;
    this.running = false;
    this.play = null;
    this.clock = new GameClock();
    this.startMinutes = null;
    // ?time=HH:MM starts the school day at another time (used by the tests)
    if (this.debug.time) {
      const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(this.debug.time);
      if (m) this.startMinutes = Number(m[1]) * 60 + Number(m[2]) + Number(m[3] || 0) / 60;
    }
    this.menuDate = minutesToDate(MENU_TIME);
    this.creator = null;
  }

  /** The time shown in the game: the game clock while playing, a fixed morning in the menu. */
  now() {
    return this.mode === 'play' ? this.clock.date() : this.menuDate;
  }

  async load(onProgress) {
    this.gr = new GameRenderer(this.canvas);
    if (this.debug.fixedRes) this.gr.dynamic = false;
    this.camera = new THREE.PerspectiveCamera(66, 1, 0.1, 600);
    this.camera.rotation.order = 'YXZ';
    this.gr.resize(this.camera);
    this.world = await buildWorld(this.gr, (p, label) => onProgress(p * 0.9, label));
    this.scene = this.world.scene;
    this.world.doors.audio = this.audio;
    const uiRoot = document.getElementById('ui');
    this.hud = new HUD(uiRoot);
    this.hud.chat.audio = this.audio;
    this.paper = new Paper(uiRoot, this.audio);
    this.library = new LibraryUI(uiRoot, this.audio);
    this.input = new Input(this.canvas, document.getElementById('joystick'));
    this.interactions = new Interactions(this.world);
    onProgress(0.92, 'Waking up the students…');
    await new Promise((r) => setTimeout(r, 0));
    this.npcs = new NPCs(this.world, this.scene, this.world.T);
    this.elevator = new Elevator(this.world, this.audio);
    this.avatar = new Avatar(this.scene, this.world.T);
    this.world.env.setTime(this.now());
    this.updateMenuCamera(0);
    onProgress(0.95, 'Ringing the bell…');
    await new Promise((r) => setTimeout(r, 0));
    // Pre-compile every shader so nothing hitches later (async when the GPU supports it).
    this.prewarm();
    if (this.gr.r.extensions.has('KHR_parallel_shader_compile')) {
      try {
        await this.gr.r.compileAsync(this.scene, this.camera);
      } catch (e) {
        this.gr.r.compile(this.scene, this.camera);
      }
    } else {
      this.gr.r.compile(this.scene, this.camera);
    }
    this.unwarm();
    this.gr.r.shadowMap.needsUpdate = true;
    onProgress(1, 'Ready for class!');
    const onResize = () => this.gr.resize(this.camera);
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', () => setTimeout(onResize, 250));
    if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);
  }

  /** Make every people mesh visible for shader compilation (they're hidden until used). */
  prewarm() {
    this._warm = [];
    for (const r of [this.npcs.renderer, this.avatar.renderer]) {
      for (const m of Object.values(r.meshes)) {
        if (!m.visible) {
          m.visible = true;
          m.count = 1;
          this._warm.push(m);
        }
        if (m.layers.mask !== 1) {
          m.userData._layers = m.layers.mask;
          m.layers.enableAll();
        }
      }
    }
  }

  unwarm() {
    for (const m of this._warm) {
      m.visible = false;
      m.count = 0;
    }
    for (const r of [this.npcs.renderer, this.avatar.renderer]) {
      for (const m of Object.values(r.meshes)) if (m.userData._layers !== undefined) {
        m.layers.mask = m.userData._layers;
        delete m.userData._layers;
      }
    }
    this._warm = [];
  }

  applySettings(st) {
    if (!this.gr) return;
    this.gr.setQuality(st.graphics, this.camera, this.world ? this.world.env : null);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastFrame = performance.now();
    const loop = (t) => {
      if (!this.running) return;
      requestAnimationFrame(loop);
      this.frame(t);
    };
    requestAnimationFrame(loop);
  }

  setMode(mode) {
    this.mode = mode;
    if (mode === 'menu' || mode === 'creator') {
      for (const g of this.world.zones.values()) g.visible = true;
      this.gr.r.shadowMap.needsUpdate = true;
    }
    if (mode !== 'creator' && this.avatar) {
      this.avatar.hide();
      this.avatar.setLayer(1);
    }
  }

  /** Start a school day (or continue a saved one). */
  async startPlaying(grade, user, { save = null } = {}) {
    if (this.play) this.play.stop();
    if (save) this.clock.reset(save.minutes, save.day || 1);
    else this.clock.reset(this.startMinutes !== null ? this.startMinutes : SCHOOL_START, (this.progress.data.nextDay || 1));
    if (!save && this.progress.data.nextDay && this.progress.data.nextDay > 1) this.progress.newDay();
    this.play = new PlaySession(this, grade, user, { save });
    this.mode = 'play';
    this.play.start();
    this.play.update(0.016, this.now());
    if (this.debug.enabled) window.__SL.play = this.play;
  }

  /** Debug: move the clock to `sec` seconds before the next class ends (or the next bell). */
  skipToBell(sec = 5) {
    const s = getScheduleState(this.clock.minutes, this.play ? this.play.grade : 6, this.clock.day);
    let target = null;
    if (s.phase === 'class') target = s.endMin;
    else if (s.phase === 'passing' || s.phase === 'before') target = s.startMin;
    if (target !== null) this.clock.minutes = target - sec / 60;
  }

  stopPlaying() {
    if (this.play) this.play.stop();
    this.play = null;
    if (this.npcs) this.npcs.hideAll();
    if (this.elevator) this.elevator.update(0, null);
    this.setMode('menu');
  }

  // ---------------------------------------------------------------- character creator view
  openCreator(look) {
    this.setMode('creator');
    this.avatar.setLayer(0);
    this.avatar.setLook(look);
    this.creatorT = 0;
  }

  updateCreator(dt) {
    this.creatorT += dt;
    const spin = this.creator ? this.creator.spin : 0;
    const s = CREATOR_SPOT;
    this.avatar.draw(dt, { x: s.x, y: 0, z: s.z, yaw: Math.PI * 0.08 + spin + Math.sin(this.creatorT * 0.4) * 0.25, walk: 0, sit: 0, seat: null, lookPitch: 0.04 });
    const wide = window.innerWidth / Math.max(1, window.innerHeight) > 1.2;
    const cx = s.x + (wide ? 0.62 : 0), cz = s.z + 2.55;
    this.camera.position.set(cx, 1.12, cz);
    this.camera.lookAt(s.x + (wide ? 0.62 : 0), 0.98, s.z);
  }

  updateMenuCamera(dt) {
    this.menuT += dt;
    const t = this.menuT;
    const a = Math.sin((t * Math.PI * 2) / 80) * 0.62;
    const R = 31 + Math.sin((t * Math.PI * 2) / 53) * 3;
    const target = new THREE.Vector3(30 + Math.sin(a) * 4, 4.6, 14);
    this.camera.position.set(target.x + Math.sin(a) * R, 4.2 + Math.sin((t * Math.PI * 2) / 37) * 0.8, target.z + Math.cos(a) * R);
    this.camera.lookAt(target);
  }

  frame(t) {
    const frameMs = t - this.lastFrame;
    this.lastFrame = t;
    const dt = Math.min(0.05, Math.max(0, frameMs / 1000));
    if (this.gr.contextLost) return;
    if (this.mode === 'play' && this.play && !this.play.ended) {
      // 1 game minute per 60 real seconds (pauses while the app is in the background)
      this.clock.advance(Math.min(0.25, Math.max(0, frameMs / 1000)));
    }
    const now = this.now();
    if (this.mode === 'menu' || this.mode === 'loading') this.updateMenuCamera(dt);
    if (this.mode === 'creator') this.updateCreator(dt);
    if (this.mode === 'play' && this.play) this.play.update(dt, now);
    const w = this.world;
    if (w.env.setTime(now)) this.gr.r.shadowMap.needsUpdate = true;
    w.env.update(dt, this.camera);
    w.clocks.update(now);
    w.flag.update(dt);
    if (this.mode !== 'play') {
      w.doors.update(dt, []);
      this.elevator.update(dt, null);
    }
    this.gr.r.render(this.scene, this.camera);
    this.gr.adapt(frameMs, this.camera);
  }
}
