// Everything drawn over the 3D stage: build title, camera, playback, race HUD.
import { ANIMATION_TYPES } from '../animation/settings.js';
import { formatTime, mph } from '../animation/testRun.js';
import { choice, el, icon } from './dom.js';

const MODES = [{ id: 'stand', name: 'Stand' }, { id: 'jog', name: 'Jog' }, { id: 'sprint', name: 'Sprint' }];
const OVAL = 'M60 4h100a46 46 0 0 1 0 92H60A46 46 0 0 1 60 4z';

export class StagePanel {
  constructor(host, store, rig, actions) {
    this.store = store;
    this.name = el('strong');
    this.type = el('span');
    this.title = el('div', { class: 'title' }, this.name, this.type);

    // Camera: a tap moves one step, holding keeps going.
    const hold = (label, name, dir) => {
      const b = el('button', { type: 'button', class: 'cam', 'aria-label': label, title: label }, icon(name));
      const step = () => { if (dir[2]) rig.zoom(1 + dir[2] * 0.15); else rig.nudge(dir[0] * 15, dir[1] * 8); };
      let wait = 0;
      const stop = () => { clearTimeout(wait); if (rig.held === dir) rig.held = null; };
      b.addEventListener('pointerdown', (e) => {
        if (e.button) return;
        b.setPointerCapture(e.pointerId);
        step();
        clearTimeout(wait);
        wait = setTimeout(() => { rig.held = dir; }, 220);
      });
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) b.addEventListener(ev, stop);
      // Keyboard and assistive tech arrive as clicks with no pointer.
      b.addEventListener('click', (e) => { if (e.detail === 0) step(); });
      b.addEventListener('contextmenu', (e) => e.preventDefault());
      return b;
    };
    const view = (id, label) => el('button', { type: 'button', class: 'view', 'data-view': id, onclick: () => rig.view(id) }, label);
    this.views = [view('front', 'Front'), view('side', 'Side'), view('rear', 'Rear')];
    const camera = el('div', { class: 'camera', role: 'group', 'aria-label': 'Camera' },
      el('div', { class: 'views' }, this.views, el('button', { type: 'button', class: 'view', id: 'camera-reset', onclick: () => rig.reset() }, 'Reset')),
      el('div', { class: 'pad' },
        hold('Rotate left', 'left', [-1, 0, 0]), hold('Rotate right', 'right', [1, 0, 0]),
        hold('Rotate up', 'up', [0, 1, 0]), hold('Rotate down', 'down', [0, -1, 0]),
        hold('Zoom in', 'plus', [0, 0, -1]), hold('Zoom out', 'minus', [0, 0, 1])));
    rig.onMove = (name) => this.views.forEach((v) => v.setAttribute('aria-pressed', String(v.dataset.view === name)));

    // Playback
    this.modes = choice('Preview', MODES, 'sprint', actions.onMode);
    this.play = el('button', { type: 'button', id: 'play', class: 'round', onclick: actions.onPlay });
    const restart = el('button', { type: 'button', id: 'restart', class: 'round', 'aria-label': 'Restart animation', title: 'Restart animation', onclick: actions.onRestart }, icon('restart'));
    this.rateOut = el('output', { for: 'rate' });
    this.rate = el('input', { type: 'range', id: 'rate', min: '10', max: '150', step: '5' });
    const paintRate = () => {
      this.rate.style.setProperty('--v', `${((this.rate.value - 10) / 140) * 100}%`);
      this.rateOut.textContent = `${this.rate.value}%`;
    };
    this.rate.value = '100';
    this.rate.addEventListener('input', () => { paintRate(); actions.onRate(this.rate.value / 100); });
    paintRate();
    this.playback = el('div', { class: 'playback' }, this.modes,
      el('div', { class: 'transport' }, this.play, restart, el('label', { for: 'rate' }, 'Speed'), this.rate, this.rateOut));

    // Live figures
    this.figures = ['speed', 'cadence', 'stride', 'contact'].map((k) => [k, el('b')]);
    const LABELS = { speed: 'mph', cadence: 'steps/min', stride: 'm stride', contact: 'ms contact' };
    this.live = el('div', { class: 'live' }, this.figures.map(([k, b]) => el('span', {}, b, ` ${LABELS[k]}`)));

    // Race HUD: a lap-shaped clock that fills as the distance is covered.
    this.hudTime = el('b', {}, '0.00');
    this.hudSpeed = el('span', {}, '0 mph');
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 220 100');
    svg.setAttribute('aria-hidden', 'true');
    for (const c of ['lap', 'done']) {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', OVAL);
      p.setAttribute('class', c);
      p.setAttribute('pathLength', '100');
      svg.append(p);
      this[c] = p;
    }
    this.hud = el('div', { class: 'hud', hidden: true }, svg, this.hudTime, this.hudSpeed);
    this.call = el('div', { class: 'call', hidden: true, 'aria-live': 'assertive' });
    this.splits = el('ol', { class: 'splits', hidden: true });
    this.raceBar = el('div', { class: 'racebar', hidden: true },
      el('button', { type: 'button', class: 'btn slant', id: 'race-exit', onclick: actions.onRaceExit }, 'Exit'),
      el('button', { type: 'button', class: 'btn slant', id: 'race-restart', onclick: actions.onRaceRestart }, 'Restart'));
    this.result = el('div', { class: 'result', hidden: true, role: 'dialog', 'aria-label': 'Race result' });
    this.actions = actions;

    this.playback.prepend(this.live);
    this.foot = el('div', { class: 'foot' }, this.playback);
    host.append(this.title, camera, this.hud, this.call, this.splits, this.raceBar, this.result, this.foot);
    rig.onMove(null);
    this.setPlaying(true);
    this.render();
  }

  render() {
    const b = this.store.active;
    this.name.textContent = b.name;
    this.type.textContent = `${ANIMATION_TYPES.find((t) => t.id === b.type).name} technique`;
  }
  setPlaying(on) {
    this.play.replaceChildren(icon(on ? 'pause' : 'play'));
    this.play.setAttribute('aria-label', on ? 'Pause' : 'Play');
    this.play.title = on ? 'Pause' : 'Play';
  }
  setMode(mode) { this.modes.pick(mode); }

  setLive(s) {
    const text = { speed: mph(s.speed).toFixed(1), cadence: Math.round(s.cadence), stride: s.stride.toFixed(2), contact: Math.round(s.contact) };
    for (const [k, b] of this.figures) if (b.textContent !== String(text[k])) b.textContent = text[k];
  }

  /** Swap between builder controls and the race HUD. */
  setRace(run) {
    const on = Boolean(run);
    for (const n of [this.hud, this.raceBar, this.splits]) n.hidden = !on;
    this.modes.hidden = on;
    this.title.hidden = on;
    this.result.hidden = true;
    this.splits.replaceChildren();
    this.call.hidden = !on;
    this.shown = 0;
  }
  updateRace(run) {
    this.hudTime.textContent = `${formatTime(run.time)} s`;
    this.hudSpeed.textContent = `${mph(run.speed).toFixed(1)} mph`;
    this.done.setAttribute('stroke-dasharray', `${(run.progress * 100).toFixed(2)} 100`);
    const call = run.stage === 'set' ? (run.wait > 0.75 ? 'On your marks' : 'Set') : run.time < 0.75 ? 'Go!' : '';
    if (this.call.textContent !== call) this.call.textContent = call;
    this.call.hidden = !call;
    while (this.shown < run.splits.length) {
      const s = run.splits[this.shown++];
      this.splits.append(el('li', {}, `${s.at} m `, el('b', {}, s.time.toFixed(2))));
    }
  }
  showResult(r, { name, best, isBest }) {
    this.splits.hidden = this.hud.hidden = this.raceBar.hidden = true;
    this.result.replaceChildren(
      el('p', {}, `${r.metres} m · ${name}`),
      el('strong', {}, `${formatTime(r.time)} s`),
      el('p', {}, isBest ? 'Best yet with this build' : `Best with this build: ${best}`),
      el('dl', {}, [...r.splits.map((s) => [`${s.at} m`, s.time.toFixed(2)]), ['Top speed', `${mph(r.topSpeed).toFixed(1)} mph`]].map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, v)))),
      el('div', { class: 'pair' },
        el('button', { type: 'button', class: 'btn red', id: 'run-again', onclick: this.actions.onRaceRestart }, 'Run again'),
        el('button', { type: 'button', class: 'btn', id: 'back-to-build', onclick: this.actions.onRaceExit }, 'Back to builder')),
    );
    this.result.hidden = false;
  }
}
