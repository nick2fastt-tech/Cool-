// Everything drawn over the studio preview: build title, camera, playback.
import { ANIMATION_TYPES } from '../animation/settings.js';
import { mph } from '../race/format.js';
import { choice, el, icon } from './dom.js';

const MODES = [{ id: 'stand', name: 'Stand' }, { id: 'jog', name: 'Jog' }, { id: 'sprint', name: 'Sprint' }];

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
    const LABELS = { speed: 'mph', cadence: 'cadence', stride: 'm stride', contact: 'ms contact' };
    this.live = el('div', { class: 'live' }, this.figures.map(([k, b]) => el('span', {}, b, ` ${LABELS[k]}`)));

    this.playback.prepend(this.live);
    this.foot = el('div', { class: 'foot' }, this.playback);
    host.append(this.title, camera, this.foot);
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
    const text = { speed: mph(s.speed).toFixed(1), cadence: s.cadence.toFixed(1), stride: s.stride.toFixed(2), contact: Math.round(s.contact) };
    for (const [k, b] of this.figures) if (b.textContent !== String(text[k])) b.textContent = text[k];
  }
}
