// The front screen: your racer on the track, pick an event, press Play.
import { bodyById, heightOf } from '../data/bodies.js';
import { EVENTS } from '../data/events.js';
import { formatTime } from '../race/format.js';
import { choice, el, icon } from './dom.js';

export class Menu {
  constructor(host, store, career, { onPlay, onEdit, onSound, onLayout }) {
    this.store = store;
    this.career = career;
    this.bars = {};
    const bar = (key, label) => {
      const value = el('b'), fill = el('i');
      this.bars[key] = { value, fill };
      return el('div', { class: `stat ${key}` }, el('span', {}, `${label} `, value), fill);
    };
    this.height = el('span', { class: 'height' });
    this.name = el('strong', { id: 'racer-name' });
    this.events = choice('Event', EVENTS.map((e) => ({ id: e.id, name: e.id })), career.event, (id) => { career.event = id; career.save(); this.render(); }, 'events');
    this.best = el('p', { class: 'best' });
    this.wins = el('p', { class: 'wins' });
    this.sound = el('button', { type: 'button', class: 'slab icon', id: 'sound', onclick: () => { onSound(); this.render(); } });
    const turn = (step, label, name) => el('button', { type: 'button', class: 'slab icon', 'aria-label': label, onclick: () => { const { ids } = store; store.select(ids[(ids.indexOf(store.activeId) + step + ids.length) % ids.length]); } }, icon(name));
    this.panels = el('div', { class: 'panels' },
      el('div', { class: 'racer' },
        el('div', { class: 'stats' }, bar('power', 'Power'), bar('stamina', 'Stamina'), this.height),
        el('div', { class: 'pick' }, turn(-1, 'Previous racer', 'left'), this.name, turn(1, 'Next racer', 'right')),
        el('button', { type: 'button', class: 'slab', id: 'edit-racer', onclick: onEdit }, icon('edit'), el('b', {}, 'Edit', el('span', {}, ' racer')))),
      el('div', { class: 'go' }, this.events, this.best,
        el('button', { type: 'button', class: 'slab play', id: 'play-race', onclick: () => onPlay(career.event) }, icon('flagEnd'), 'Play')));
    this.root = el('section', { class: 'menu', 'aria-label': 'Main menu' },
      el('div', { class: 'top' }, el('h1', {}, 'Sprint Lab'), this.wins, this.sound), this.panels);
    host.append(this.root);
    new ResizeObserver(() => onLayout(this.panels)).observe(this.panels);
    this.render();
  }

  render() {
    const b = this.store.active, { career } = this;
    for (const key of ['power', 'stamina']) {
      this.bars[key].value.textContent = String(b.stats[key]);
      this.bars[key].fill.style.setProperty('--v', `${b.stats[key]}%`);
    }
    const body = bodyById[b.body];
    this.height.replaceChildren(`Height ${heightOf(body)}`, ...(body.rarity === 'Legendary' ? [' ', el('em', {}, body.name)] : []));
    this.name.textContent = b.name;
    this.events.pick(career.event);
    const best = career.bests[career.event];
    this.best.textContent = best ? `Your best ${formatTime(best)} s` : 'Tap left and right. Hold 5.0 cadence.';
    this.wins.textContent = `${career.wins} ${career.wins === 1 ? 'win' : 'wins'}`;
    this.sound.replaceChildren(icon(career.sound ? 'soundOn' : 'soundOff'));
    this.sound.setAttribute('aria-label', career.sound ? 'Turn sound off' : 'Turn sound on');
  }
}
