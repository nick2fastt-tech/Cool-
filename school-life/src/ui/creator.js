// Character creator: gender, skin tone, hairstyle, hair color, eyes, body type, height,
// top and bottoms. Your character stands in the lobby while you pick.
import { icon } from './icons.js';
import { LOOK, BODY } from '../config.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const hex = (n) => '#' + n.toString(16).padStart(6, '0');

export class Creator {
  constructor(root, audio) {
    this.audio = audio;
    const el = document.createElement('section');
    el.id = 'screen-creator';
    el.className = 'screen hidden';
    root.appendChild(el);
    this.el = el;
    this.look = null;
    this.onChange = null;
    this.drag = null;
    this.spin = 0;
  }

  open(look) {
    this.look = { ...look };
    this.render();
    this.el.classList.remove('hidden');
    return new Promise((resolve) => {
      this._resolve = resolve;
    });
  }

  close(save) {
    this.el.classList.add('hidden');
    const r = this._resolve;
    this._resolve = null;
    if (r) r(save ? { ...this.look } : null);
  }

  row(title, key, items, kind = 'chip') {
    const cur = this.look[key];
    const body = items
      .map(([val, label, color]) => {
        const sel = String(cur) === String(val) ? ' sel' : '';
        if (kind === 'swatch') return `<button class="swatch${sel}" data-k="${key}" data-v="${val}" style="--c:${color}" aria-label="${esc(label)}" title="${esc(label)}"></button>`;
        return `<button class="chip${sel}" data-k="${key}" data-v="${val}">${esc(label)}</button>`;
      })
      .join('');
    return `<div class="crow"><div class="clabel">${esc(title)}</div><div class="copts ${kind}s">${body}</div></div>`;
  }

  render() {
    const L = this.look;
    const g = L.gender === 'female' ? 'female' : 'male';
    this.el.innerHTML = `
      <div class="creator-stage" aria-hidden="true"><div class="spin-hint">${icon('hand')}<span>Drag to turn</span></div></div>
      <div class="creator-panel pop-in" role="dialog" aria-label="Character">
        <div class="creator-head"><h2>My Character</h2><button class="round-btn small" id="crRandom" aria-label="Random">🎲</button></div>
        <div class="creator-body">
          ${this.row('I am', 'gender', [['male', 'Male'], ['female', 'Female']])}
          ${this.row('Skin tone', 'skin', LOOK.skins.map(([n, c], i) => [i, n, hex(c)]), 'swatch')}
          ${this.row('Hairstyle', 'hair', LOOK.hairStyles[g].map(([id, n]) => [id, n]))}
          ${this.row('Hair color', 'hairColor', LOOK.hairColors.map(([n, c], i) => [i, n, hex(c)]), 'swatch')}
          ${this.row('Eyes', 'eyes', LOOK.eyeColors.map(([n, c], i) => [i, n, hex(c)]), 'swatch')}
          ${this.row('Body type', 'body', LOOK.bodyTypes)}
          ${this.row('Height', 'height', BODY[g].heights.map(([, lab], i) => [i, lab]))}
          ${this.row('Top', 'top', LOOK.tops)}
          ${this.row('Bottoms', 'bottom', LOOK.bottoms)}
        </div>
        <div class="creator-foot">
          <button class="btn btn-grey btn-small" id="crCancel">${icon('back')}<span>Back</span></button>
          <button class="btn btn-green btn-small" id="crSave">${icon('check')}<span>Save</span></button>
        </div>
      </div>`;
    this.el.querySelectorAll('[data-k]').forEach((b) =>
      b.addEventListener('click', () => {
        const k = b.dataset.k;
        let v = b.dataset.v;
        if (['skin', 'hairColor', 'eyes', 'height'].includes(k)) v = Number(v);
        if (this.look[k] === v) return;
        this.look[k] = v;
        if (k === 'gender') {
          const styles = LOOK.hairStyles[v].map((s) => s[0]);
          if (!styles.includes(this.look.hair)) this.look.hair = styles[0];
        }
        this.audio.pop(1 + Math.random() * 0.3);
        const body = this.el.querySelector('.creator-body');
        const st = body ? body.scrollTop : 0;
        this.render();
        const nb = this.el.querySelector('.creator-body');
        if (nb) nb.scrollTop = st;
        if (this.onChange) this.onChange(this.look);
      }),
    );
    this.el.querySelector('#crRandom').addEventListener('click', () => {
      const g2 = Math.random() < 0.5 ? 'male' : 'female';
      const pick = (a) => a[(Math.random() * a.length) | 0];
      this.look = {
        gender: g2,
        skin: (Math.random() * LOOK.skins.length) | 0,
        hair: pick(LOOK.hairStyles[g2])[0],
        hairColor: (Math.random() * LOOK.hairColors.length) | 0,
        eyes: (Math.random() * LOOK.eyeColors.length) | 0,
        body: pick(LOOK.bodyTypes)[0],
        height: (Math.random() * 3) | 0,
        top: pick(LOOK.tops)[0],
        bottom: pick(LOOK.bottoms)[0],
      };
      this.audio.whoosh();
      this.render();
      if (this.onChange) this.onChange(this.look);
    });
    this.el.querySelector('#crCancel').addEventListener('click', () => { this.audio.click(); this.close(false); });
    this.el.querySelector('#crSave').addEventListener('click', () => { this.audio.success(); this.close(true); });
    const stage = this.el.querySelector('.creator-stage');
    stage.addEventListener('pointerdown', (e) => {
      this.drag = { x: e.clientX, id: e.pointerId };
      stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener('pointermove', (e) => {
      if (!this.drag || e.pointerId !== this.drag.id) return;
      this.spin += (e.clientX - this.drag.x) * 0.012;
      this.drag.x = e.clientX;
    });
    const up = () => { this.drag = null; };
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', up);
  }
}
