// Everything drawn over a race: calls, clock, energy, cadence, tap pads, name
// tags and the results. Also turns taps and keys into left and right steps.
import { Vector3 } from 'three';
import { formatTime, mph, ordinal } from '../race/format.js';
import { IDEAL_CADENCE, ZONE } from '../race/runner.js';
import { flagIcon } from '../scene/flags.js';
import { el, icon } from './dom.js';

const NS = 'http://www.w3.org/2000/svg';
const LOW = 3, HIGH = 7; // ends of the cadence meter
const onMeter = (c) => Math.min(100, Math.max(0, ((c - LOW) / (HIGH - LOW)) * 100));
const KEYS = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right' };

function laurel() {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 60 120');
  s.setAttribute('aria-hidden', 'true');
  let leaves = '';
  for (let i = 0; i < 9; i++) {
    const x = (56 - Math.sin((i / 8) * 2.3 + 0.3) * 44).toFixed(1), y = 114 - i * 13;
    for (const turn of [-62, -128]) leaves += `<path transform="translate(${x} ${y}) rotate(${turn + i * 14})" d="M0 0C5-7 14-8 20 0 14 6 5 6 0 0z"/>`;
  }
  s.innerHTML = leaves;
  return s;
}

export class RaceHud {
  constructor(host, actions) {
    this.actions = actions;
    this.time = el('b', {}, '0.00 s');
    this.speed = el('span', {}, '0.0 mph');
    this.dots = el('div', { class: 'dots' });
    this.energyFill = el('i');
    this.energyText = el('span', {}, 'Energy 100');
    this.splits = el('ol', { class: 'splits' });
    this.call = el('strong');
    this.callBox = el('div', { class: 'call', 'aria-live': 'assertive' }, laurel(), this.call, laurel());
    this.tags = el('div', { class: 'tags', 'aria-hidden': 'true' });
    this.place = el('strong', { class: 'place' });
    this.cadence = el('strong', {}, '0.0');
    this.needle = el('i', { class: 'needle' });
    this.advice = el('span', { class: 'advice' });
    this.meter = el('div', { class: 'meter' },
      el('div', { class: 'reading' }, el('span', {}, 'Cadence'), this.cadence),
      el('div', { class: 'scale', style: { '--from': `${onMeter(ZONE[0])}%`, '--to': `${onMeter(ZONE[1])}%` } }, el('em', { style: { left: `${onMeter(IDEAL_CADENCE)}%` } }, '5.0'), this.needle),
      this.advice);
    this.pads = Object.fromEntries(['left', 'right'].map((side) => [side, el('div', { class: `tap ${side}`, 'aria-hidden': 'true' }, icon('shoe'), side === 'left' ? 'Left' : 'Right')]));
    this.results = el('div', { class: 'results', role: 'dialog', 'aria-label': 'Race result', hidden: true });
    this.view = el('button', { type: 'button', class: 'slab icon', id: 'race-view', 'aria-label': 'Change camera', title: 'Change camera', onclick: actions.onView }, icon('camera'));
    this.field = el('div', { class: 'taparea' }, this.pads.left, this.pads.right);
    this.root = el('section', { class: 'race', 'aria-label': 'Race' },
      this.tags, this.field,
      el('div', { class: 'corner' },
        el('div', { class: 'buttons' },
          el('button', { type: 'button', class: 'slab', id: 'race-exit', onclick: actions.onExit }, 'Exit'),
          el('button', { type: 'button', class: 'slab', id: 'race-restart', onclick: actions.onRestart }, 'Restart'),
          this.view),
        this.splits),
      el('div', { class: 'clock' }, el('div', { class: 'oval' }, this.time, this.speed), this.dots,
        el('div', { class: 'energy' }, this.energyFill, this.energyText)),
      this.callBox,
      (this.centre = el('div', { class: 'centre' }, this.place, this.meter)),
      this.results);
    host.append(this.root);
    this.covered = 0; // height of the controls along the bottom
    new ResizeObserver(() => this.#measure()).observe(this.meter);
    this.point = new Vector3();

    // Any touch counts for the side of the screen it lands on.
    this.field.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const box = this.field.getBoundingClientRect();
      this.#step(e.clientX < box.left + box.width / 2 ? 'left' : 'right', e.timeStamp);
    });
    for (const ev of ['touchstart', 'contextmenu']) this.field.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
    addEventListener('keydown', (e) => {
      const side = KEYS[e.key];
      if (!side || !document.body.classList.contains('in-race') || !this.results.hidden || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      if (!e.repeat) this.#step(side, e.timeStamp);
    });
  }

  /** On a wide screen the results sit to the right and the runner stays in view. */
  get beside() {
    return this.results.hidden || this.root.offsetWidth < 1000 ? 0 : this.results.lastElementChild.getBoundingClientRect().right - this.results.firstElementChild.getBoundingClientRect().left;
  }
  #measure() {
    if (this.meter.offsetHeight) this.covered = this.root.offsetHeight - this.centre.offsetTop - this.place.offsetHeight / 2;
  }

  #step(side, stamp) {
    const answer = this.actions.onTap(side, stamp);
    const pad = this.pads[side];
    pad.classList.remove('hit', 'miss');
    void pad.offsetWidth; // restart the flash
    pad.classList.add(answer === 'stumble' || answer === 'false start' ? 'miss' : 'hit');
  }

  open(crew) {
    this.results.hidden = true;
    this.crew = crew;
    this.shown = 0;
    this.splits.replaceChildren();
    this.dots.replaceChildren(...crew.members.map((m) => (m.dot = el('i', { class: m.entry.me ? 'me' : '', style: { '--c': m.entry.build.appearance.shirtColor } }))));
    this.tags.replaceChildren(...crew.members.map((m) => (m.tag = m.entry.me
      ? el('div', { class: 'tag me' }, 'You')
      : el('div', { class: 'tag' }, el('img', { src: flagIcon(m.entry.build.flag), alt: '' }), m.entry.build.name))));
    this.root.classList.remove('running', 'over');
    this.callText = null;
    this.#measure();
  }

  update(race, camera, width, height) {
    const r = race.player;
    const text = { ready: 'Ready', set: 'Set', false: 'Too early!', run: race.time < 0.8 ? 'Go!' : '' }[race.stage] ?? '';
    if (text !== this.callText) {
      this.callText = text;
      this.call.textContent = text;
      this.callBox.hidden = !text;
      this.root.classList.toggle('running', race.stage === 'run');
    }
    const t = r.finish ?? race.time;
    this.time.textContent = `${formatTime(t)} s`;
    this.speed.textContent = `${mph(r.speed).toFixed(1)} mph`;
    this.speed.classList.toggle('hot', r.speed > r.top * 0.96);
    this.energyFill.style.setProperty('--v', `${r.energy}%`);
    this.energyFill.classList.toggle('low', r.energy < 30);
    this.energyText.textContent = `Energy ${Math.round(r.energy)}`;

    const running = race.stage === 'run' && r.reaction !== null;
    this.place.textContent = running || r.finish !== null ? ordinal(race.place) : '';
    const c = r.cadence;
    this.cadence.textContent = c.toFixed(1);
    this.needle.style.left = `${onMeter(c)}%`;
    const state = !running ? 'idle' : c < ZONE[0] ? 'slow' : c > ZONE[1] ? 'fast' : 'good';
    if (this.meter.dataset.state !== state) this.meter.dataset.state = state;
    const advice = { idle: race.stage === 'run' ? 'Tap left, right, left!' : 'Wait for Go, then tap left, right, left', slow: 'Tap faster', fast: 'Too fast, it burns energy', good: 'Perfect, hold it' }[state];
    if (this.advice.textContent !== advice) this.advice.textContent = advice;
    // Light up the foot that has to come next.
    const next = r.foot === 'left' ? 'right' : r.foot === 'right' ? 'left' : null;
    for (const side of ['left', 'right']) this.pads[side].classList.toggle('next', race.stage === 'run' && (next === side || !next));

    if (r.reaction !== null && this.shown === 0) this.#split('Reaction', r.reaction, 3);
    while (this.shown > 0 && this.shown - 1 < r.splits.length) { const s = r.splits[this.shown - 1]; this.#split(`${s.at} m`, s.time); }

    for (const m of this.crew.members) {
      m.dot.style.left = `${Math.min(100, (m.entry.runner.distance / race.event.metres) * 100)}%`;
      this.#placeTag(m, camera, width, height);
    }
    // Where tags would pile up, keep yours, then the nearest.
    const kept = [];
    for (const m of [...this.crew.members].sort((a, b) => b.entry.me - a.entry.me || a.far - b.far)) {
      const { x, y, size } = m.label;
      if (m.hide) continue;
      m.wide ||= m.tag.offsetWidth;
      const w = (m.wide * size) / 2 + 4, h = 20 * size;
      m.hide = kept.some((k) => Math.abs(k.x - x) < k.w + w && Math.abs(k.y - y) < (k.h + h) / 2);
      if (!m.hide) kept.push({ x, y, w, h });
      m.tag.style.visibility = m.hide ? 'hidden' : 'visible';
    }
  }
  #split(label, time, digits = 2) {
    this.shown++;
    this.splits.append(el('li', {}, `${label} `, el('b', {}, time.toFixed(digits))));
  }
  #placeTag(m, camera, width, height) {
    const p = this.point.copy(m.athlete.root.position);
    const crouched = m.animator.crouch;
    p.y = (1.98 - crouched * 0.75) * m.athlete.scale + (m.athlete.legs - 1);
    m.far = p.distanceTo(camera.position);
    p.project(camera);
    m.hide = p.z >= 1 || Math.abs(p.x) > 1.05 || Math.abs(p.y) > 1.05;
    m.label = { x: (p.x * 0.5 + 0.5) * width, y: (0.5 - p.y * 0.5) * height, size: Math.min(1.4, Math.max(0.66, 11 / m.far)) };
    if (m.hide) { m.tag.style.visibility = 'hidden'; return; }
    m.tag.style.transform = `translate(${m.label.x.toFixed(1)}px, ${m.label.y.toFixed(1)}px) translate(-50%, -100%) scale(${m.label.size.toFixed(3)})`;
  }

  /** The finishing order. Called again as later runners come home. */
  showResults(race, { earned, best, wins }) {
    const table = race.standings();
    const mine = table.findIndex((e) => e.me) + 1;
    const rows = table.map((e, i) => el('li', { class: e.me ? 'me' : '' },
      el('b', {}, String(i + 1)), e.me ? el('span', { class: 'you' }, 'You') : el('img', { src: flagIcon(e.build.flag), alt: '' }),
      el('span', {}, e.build.name), el('b', {}, e.runner.finish === null ? '…' : formatTime(e.runner.finish))));
    if (this.results.hidden) {
      this.list = el('ol', {});
      const next = this.actions.nextUnlock();
      this.results.replaceChildren(
        el('div', { class: 'sheet' },
          el('p', { class: 'event' }, `${race.event.metres} m final`),
          el('h2', {}, mine === 1 ? 'You win!' : `You came ${ordinal(mine)}`),
          el('p', { class: 'mytime' }, el('strong', {}, `${formatTime(race.player.finish)} s`), el('span', {}, earned.isBest ? 'New personal best' : `Best ${formatTime(best)} s`)),
          this.list),
        el('div', { class: 'after' },
          ...earned.unlocked.map((b) => el('div', { class: 'unlock' }, el('small', {}, `${b.rarity} body unlocked`), el('strong', {}, b.name), el('span', {}, b.blurb))),
          !earned.unlocked.length && next ? el('p', { class: 'tease' }, `${next.wins - wins} more ${next.wins - wins === 1 ? 'win' : 'wins'} unlocks ${next.name}`) : null,
          mine > 1 ? el('p', { class: 'tease' }, this.#tip(race)) : null,
          el('button', { type: 'button', class: 'slab big red', id: 'race-again', onclick: this.actions.onRestart }, 'Race again'),
          el('button', { type: 'button', class: 'slab big', id: 'race-edit', onclick: this.actions.onEdit }, 'Edit racer'),
          el('button', { type: 'button', class: 'slab big', id: 'race-menu', onclick: this.actions.onExit }, 'Main menu')));
      this.results.hidden = false;
      this.root.classList.add('over');
    }
    this.list.replaceChildren(...rows);
  }
  /** One honest line about what cost the race. */
  #tip(race) {
    const r = race.player;
    const average = r.steps / Math.max(0.1, r.finish - r.reaction);
    if (average > ZONE[1]) return `Your cadence averaged ${average.toFixed(1)}. Slow the taps to 5.0.`;
    if (average < 4.6) return `Your cadence averaged ${average.toFixed(1)}. Tap quicker, up to 5.0.`;
    if (r.energy < 5) return 'You ran out of energy. Try more Stamina for this distance.';
    if (r.reaction > 0.45) return `Your reaction was ${r.reaction.toFixed(2)} s. Go the moment you see “Go!”.`;
    return `Your cadence averaged ${average.toFixed(1)}. Hold 5.0 all the way.`;
  }
}
