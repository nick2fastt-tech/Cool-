// Audio: theme music (your MP3) + synthesized sound effects (bell, steps, doors, UI).
// Everything goes through Web Audio so volume fades work on iOS too.

export class AudioManager {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.musicEl = null;
    this.musicNode = null;
    this.musicWanted = false;
    this.noiseBuf = null;
    this.musicVolume = 0.55;
    this.sfxVolume = 0.9;
    this._hiddenPaused = false;
    document.addEventListener('visibilitychange', () => this.onVisibility());
  }

  get ready() {
    return !!this.ctx;
  }

  /** Must be called from a user gesture (tap/click/key). */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
      } catch (e) {
        this.ctx = null;
        return;
      }
      this.master = this.ctx.createGain();
      this.master.gain.value = 1;
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0;
      this.musicGain.connect(this.master);
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVolume;
      this.sfxGain.connect(this.master);
      // white noise buffer reused by many effects
      const len = Math.floor(this.ctx.sampleRate * 1.0);
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      // iOS unlock: play a tiny silent buffer inside the gesture
      const s = this.ctx.createBufferSource();
      s.buffer = this.ctx.createBuffer(1, 1, 22050);
      s.connect(this.ctx.destination);
      s.start(0);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    if (this.musicEl && !this.musicNode) this.connectMusic();
  }

  loadMusic(url) {
    const el = new Audio();
    el.src = url;
    el.loop = true;
    el.preload = 'auto';
    el.setAttribute('playsinline', '');
    this.musicEl = el;
    if (this.ctx) this.connectMusic();
  }

  connectMusic() {
    if (!this.ctx || !this.musicEl || this.musicNode) return;
    try {
      this.musicNode = this.ctx.createMediaElementSource(this.musicEl);
      this.musicNode.connect(this.musicGain);
    } catch (e) {
      this.musicNode = null;
    }
  }

  playMusic(fade = 1.6) {
    this.musicWanted = true;
    if (!this.musicEl) return;
    if (this.ctx && this.musicNode) {
      const g = this.musicGain.gain;
      const t = this.ctx.currentTime;
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      g.linearRampToValueAtTime(this.musicVolume, t + fade);
    } else {
      this.musicEl.volume = this.musicVolume;
    }
    const p = this.musicEl.play();
    if (p && p.catch) p.catch(() => {});
  }

  stopMusic(fade = 0.8) {
    this.musicWanted = false;
    if (!this.musicEl) return;
    if (this.ctx && this.musicNode) {
      const g = this.musicGain.gain;
      const t = this.ctx.currentTime;
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      g.linearRampToValueAtTime(0, t + fade);
      clearTimeout(this._stopTimer);
      this._stopTimer = setTimeout(() => {
        if (!this.musicWanted && this.musicEl) this.musicEl.pause();
      }, fade * 1000 + 60);
    } else {
      this.musicEl.pause();
    }
  }

  onVisibility() {
    if (document.hidden) {
      if (this.musicEl && !this.musicEl.paused) {
        this.musicEl.pause();
        this._hiddenPaused = true;
      }
      if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
    } else {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      if (this._hiddenPaused && this.musicWanted && this.musicEl) {
        const p = this.musicEl.play();
        if (p && p.catch) p.catch(() => {});
      }
      this._hiddenPaused = false;
    }
  }

  // ---------------------------------------------------------------- helpers
  _env(gainNode, t, attack, peak, decay, sustain = 0.0001) {
    const g = gainNode.gain;
    g.setValueAtTime(0.0001, t);
    g.exponentialRampToValueAtTime(peak, t + attack);
    g.exponentialRampToValueAtTime(Math.max(sustain, 0.0001), t + attack + decay);
  }

  _noise(t, dur, { type = 'lowpass', freq = 800, q = 1, peak = 0.3, attack = 0.005, rate = 1 } = {}) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = rate;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    this._env(g, t, attack, peak, dur);
    src.connect(f).connect(g).connect(this.sfxGain);
    const off = Math.random() * 0.5;
    src.start(t, off, dur + attack + 0.05);
    return { src, f, g };
  }

  _tone(t, freq, dur, { type = 'sine', peak = 0.2, attack = 0.005, endFreq = null } = {}) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    const g = ctx.createGain();
    this._env(g, t, attack, peak, dur);
    o.connect(g).connect(this.sfxGain);
    o.start(t);
    o.stop(t + attack + dur + 0.05);
    return { o, g };
  }

  _ok() {
    return this.ctx && this.ctx.state === 'running';
  }

  // ---------------------------------------------------------------- effects
  click() {
    if (!this._ok()) return;
    const t = this.ctx.currentTime;
    this._tone(t, 620, 0.07, { peak: 0.22, endFreq: 310 });
    this._noise(t, 0.02, { type: 'highpass', freq: 3000, peak: 0.05 });
  }

  pop(pitch = 1) {
    if (!this._ok()) return;
    const t = this.ctx.currentTime;
    this._tone(t, 380 * pitch, 0.09, { peak: 0.12, endFreq: 760 * pitch, type: 'triangle' });
  }

  stamp() {
    if (!this._ok()) return;
    const t = this.ctx.currentTime;
    this._tone(t, 140, 0.18, { peak: 0.5, endFreq: 50 });
    this._noise(t, 0.12, { type: 'lowpass', freq: 1200, peak: 0.35 });
  }

  whoosh() {
    if (!this._ok()) return;
    const t = this.ctx.currentTime;
    const n = this._noise(t, 0.55, { type: 'bandpass', freq: 400, q: 1.2, peak: 0.18, attack: 0.15 });
    n.f.frequency.setValueAtTime(300, t);
    n.f.frequency.exponentialRampToValueAtTime(2600, t + 0.5);
  }

  chime() {
    if (!this._ok()) return;
    const t = this.ctx.currentTime;
    this._tone(t, 880, 0.5, { peak: 0.09 });
    this._tone(t + 0.09, 1318.5, 0.6, { peak: 0.08 });
  }

  error() {
    if (!this._ok()) return;
    const t = this.ctx.currentTime;
    this._tone(t, 220, 0.09, { type: 'square', peak: 0.06 });
    this._tone(t + 0.12, 180, 0.12, { type: 'square', peak: 0.06 });
  }

  success() {
    if (!this._ok()) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this._tone(t + i * 0.08, f, 0.35, { peak: 0.09, type: 'triangle' }));
  }

  lockClick() {
    if (!this._ok()) return;
    const t = this.ctx.currentTime;
    this._noise(t, 0.03, { type: 'bandpass', freq: 2500, q: 4, peak: 0.35 });
    this._noise(t + 0.06, 0.04, { type: 'bandpass', freq: 1800, q: 4, peak: 0.4 });
    this._tone(t + 0.06, 900, 0.05, { peak: 0.08, type: 'square' });
  }

  footstep(intensity = 1) {
    if (!this._ok()) return;
    const t = this.ctx.currentTime;
    const f = 500 + Math.random() * 400;
    this._noise(t, 0.09, { type: 'lowpass', freq: f, q: 0.8, peak: 0.16 * intensity, attack: 0.004 });
    this._tone(t, 95 + Math.random() * 20, 0.06, { peak: 0.12 * intensity, endFreq: 55 });
  }

  doorOpen() {
    if (!this._ok()) return;
    const t = this.ctx.currentTime;
    this._noise(t, 0.04, { type: 'highpass', freq: 2500, peak: 0.25 }); // latch
    const o = this.ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(140, t + 0.05);
    o.frequency.linearRampToValueAtTime(220, t + 0.35);
    o.frequency.linearRampToValueAtTime(170, t + 0.6);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    bp.Q.value = 6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.15);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
    o.connect(bp).connect(g).connect(this.sfxGain);
    o.start(t + 0.05);
    o.stop(t + 0.7);
  }

  doorClose() {
    if (!this._ok()) return;
    const t = this.ctx.currentTime;
    this._tone(t, 85, 0.22, { peak: 0.45, endFreq: 45 });
    this._noise(t, 0.12, { type: 'lowpass', freq: 700, peak: 0.3 });
    this._noise(t + 0.03, 0.04, { type: 'highpass', freq: 2800, peak: 0.18 });
  }

  locked() {
    if (!this._ok()) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) this._noise(t + i * 0.07, 0.045, { type: 'bandpass', freq: 1700 + i * 200, q: 5, peak: 0.32 });
    this._tone(t, 160, 0.12, { peak: 0.15, endFreq: 90 });
  }

  sit() {
    if (!this._ok()) return;
    const t = this.ctx.currentTime;
    this._noise(t, 0.28, { type: 'bandpass', freq: 900, q: 0.7, peak: 0.12, attack: 0.06 });
    this._tone(t + 0.18, 120, 0.1, { peak: 0.12, endFreq: 70 });
  }

  slurp() {
    if (!this._ok()) return;
    const t = this.ctx.currentTime;
    const n = this._noise(t, 0.5, { type: 'bandpass', freq: 600, q: 3, peak: 0.15, attack: 0.05 });
    n.f.frequency.setValueAtTime(500, t);
    n.f.frequency.linearRampToValueAtTime(1400, t + 0.45);
  }

  piano() {
    if (!this._ok()) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 880.0, 1046.5];
    notes.forEach((f, i) => {
      const at = t + i * 0.16;
      this._tone(at, f, 0.7, { type: 'triangle', peak: 0.12, attack: 0.004 });
      this._tone(at, f * 2, 0.35, { type: 'sine', peak: 0.03, attack: 0.004 });
    });
  }

  /** Hallway reverb (generated impulse response), shared by the bell and the PA. */
  _reverb() {
    if (this._verb) return this._verb;
    const ctx = this.ctx;
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * 1.6);
    const ir = ctx.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const early = (i % Math.floor(sr * (0.011 + c * 0.003)) === 0 && t < 0.09) ? 0.6 : 0;
        d[i] = ((Math.random() * 2 - 1) * Math.exp(-t * 3.6) + early * Math.exp(-t * 20)) * 0.6;
      }
    }
    const conv = ctx.createConvolver();
    conv.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.32;
    conv.connect(wet).connect(this.sfxGain);
    this._verb = conv;
    return conv;
  }

  /** Renders a real electric school bell: a steel gong struck ~22 times a second. */
  _bellBuffer(duration) {
    this._bells = this._bells || {};
    const key = duration.toFixed(1);
    if (this._bells[key]) return this._bells[key];
    const ctx = this.ctx;
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * (duration + 1.8));
    const out = new Float32Array(len);
    const f0 = 940;
    // modes of a 6" steel bell gong: [frequency ratio, strength, decay (s)]
    const modes = [[1, 1.0, 1.25], [2.29, 0.62, 0.95], [3.98, 0.38, 0.6], [5.17, 0.24, 0.45], [6.73, 0.15, 0.32], [8.41, 0.08, 0.22], [10.2, 0.05, 0.16]];
    const strikes = [];
    let t = 0;
    while (t < duration) {
      strikes.push([Math.floor(t * sr), 0.82 + Math.random() * 0.18]);
      t += (1 / 22.5) * (0.97 + Math.random() * 0.06);
    }
    for (const [ratio, amp, decay] of modes) {
      const f = f0 * ratio * (1 + (Math.random() - 0.5) * 0.003);
      const w = (2 * Math.PI * f) / sr;
      const r = Math.exp(-1 / (decay * sr));
      const c1 = 2 * r * Math.cos(w), c2 = -r * r;
      let y1 = 0, y2 = 0, si = 0;
      for (let i = 0; i < len; i++) {
        let x = 0;
        while (si < strikes.length && strikes[si][0] === i) { x += strikes[si][1] * amp; si++; }
        const y = c1 * y1 + c2 * y2 + x;
        out[i] += y * 0.045;
        y2 = y1;
        y1 = y;
      }
    }
    // clapper clack (short noise click at each strike) + solenoid buzz
    for (const [i0, k] of strikes) {
      for (let j = 0; j < 90 && i0 + j < len; j++) out[i0 + j] += (Math.random() * 2 - 1) * 0.06 * k * Math.exp(-j / 18);
    }
    const buf = ctx.createBuffer(2, len, sr);
    const L = buf.getChannelData(0), R = buf.getChannelData(1);
    const fadeStart = Math.floor(duration * sr);
    for (let i = 0; i < len; i++) {
      let v = Math.tanh(out[i] * 1.6) * 0.8;
      if (i < 200) v *= i / 200;
      L[i] = v;
      R[i] = i > 40 ? Math.tanh(out[i - 40] * 1.6) * 0.78 : 0;
    }
    void fadeStart;
    this._bells[key] = buf;
    return buf;
  }

  /** The school bell (realistic electric bell with hallway echo). */
  bell(duration = 3.0, muffled = false) {
    if (!this._ok()) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.02;
    const src = ctx.createBufferSource();
    src.buffer = this._bellBuffer(duration);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = muffled ? 2600 : 9000;
    const g = ctx.createGain();
    g.gain.value = muffled ? 0.32 : 0.42;
    src.connect(lp).connect(g);
    g.connect(this.sfxGain);
    g.connect(this._reverb());
    src.start(t);
  }

  /** PA system chime before announcements (three rising notes) or after (falling). */
  paChime(up = true) {
    if (!this._ok()) return;
    const t = this.ctx.currentTime + 0.02;
    const notes = up ? [523.25, 659.25, 783.99] : [783.99, 659.25, 523.25];
    const verb = this._reverb();
    notes.forEach((f, i) => {
      for (const [mul, pk] of [[1, 0.16], [2, 0.05], [3.01, 0.02]]) {
        const o = this.ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = f * mul;
        const g = this.ctx.createGain();
        const at = t + i * 0.42;
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(pk, at + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, at + 1.4);
        o.connect(g);
        g.connect(this.sfxGain);
        g.connect(verb);
        o.start(at);
        o.stop(at + 1.5);
      }
    });
  }

  flush() {
    if (!this._ok()) return;
    const t = this.ctx.currentTime;
    const n = this._noise(t, 2.2, { type: 'lowpass', freq: 900, q: 0.7, peak: 0.32, attack: 0.05 });
    n.f.frequency.setValueAtTime(400, t);
    n.f.frequency.exponentialRampToValueAtTime(2400, t + 0.5);
    n.f.frequency.exponentialRampToValueAtTime(500, t + 2.2);
    this._noise(t + 0.6, 1.4, { type: 'bandpass', freq: 300, q: 3, peak: 0.12, attack: 0.1 });
    for (let i = 0; i < 6; i++) this._tone(t + 1.0 + i * 0.18, 180 + Math.random() * 120, 0.08, { peak: 0.04, endFreq: 90 });
  }

  water(dur = 2.0) {
    if (!this._ok()) return;
    const t = this.ctx.currentTime;
    const n = this._noise(t, dur, { type: 'bandpass', freq: 1600, q: 0.8, peak: 0.12, attack: 0.08 });
    n.src.playbackRate.setValueAtTime(1, t);
    n.src.playbackRate.linearRampToValueAtTime(1.05, t + dur);
  }

  tinkle() {
    if (!this._ok()) return;
    const t = this.ctx.currentTime;
    this._noise(t, 2.6, { type: 'bandpass', freq: 3200, q: 4, peak: 0.05, attack: 0.2 });
  }

  bounce(strength = 1) {
    if (!this._ok()) return;
    const t = this.ctx.currentTime;
    this._tone(t, 150, 0.12, { peak: 0.3 * strength, endFreq: 70 });
    this._noise(t, 0.04, { type: 'bandpass', freq: 900, q: 1.5, peak: 0.12 * strength });
  }

  rim() {
    if (!this._ok()) return;
    const t = this.ctx.currentTime;
    for (const [f, a] of [[742, 0.12], [1210, 0.07], [1876, 0.05], [2632, 0.03]]) this._tone(t, f, 0.5, { type: 'sine', peak: a, attack: 0.002 });
    this._noise(t, 0.05, { type: 'highpass', freq: 2500, peak: 0.08 });
  }

  backboard() {
    if (!this._ok()) return;
    const t = this.ctx.currentTime;
    this._tone(t, 210, 0.18, { peak: 0.2, endFreq: 120 });
    this._noise(t, 0.08, { type: 'lowpass', freq: 1500, peak: 0.12 });
  }

  swish() {
    if (!this._ok()) return;
    const t = this.ctx.currentTime;
    const n = this._noise(t, 0.35, { type: 'bandpass', freq: 2600, q: 0.9, peak: 0.16, attack: 0.02 });
    n.f.frequency.setValueAtTime(3800, t);
    n.f.frequency.exponentialRampToValueAtTime(1400, t + 0.35);
  }

  whistle(dur = 0.7) {
    if (!this._ok()) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = 2850;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 34;
    const lg = ctx.createGain();
    lg.gain.value = 120;
    lfo.connect(lg).connect(o.frequency);
    const am = ctx.createGain();
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.2, t + 0.02);
    g.gain.setValueAtTime(0.2, t + dur);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
    o.connect(am).connect(g).connect(this.sfxGain);
    g.connect(this._reverb());
    o.start(t);
    lfo.start(t);
    o.stop(t + dur + 0.1);
    lfo.stop(t + dur + 0.1);
    this._noise(t, dur, { type: 'bandpass', freq: 3000, q: 2, peak: 0.03 });
  }

  ding() {
    if (!this._ok()) return;
    const t = this.ctx.currentTime;
    this._tone(t, 1318.5, 1.1, { peak: 0.14, attack: 0.003 });
    this._tone(t, 2637, 0.5, { peak: 0.03, attack: 0.003 });
  }

  hum(on) {
    if (!this.ctx) return;
    if (on && !this._hum) {
      const ctx = this.ctx;
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = 62;
      const g = ctx.createGain();
      g.gain.value = 0.0001;
      g.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.4);
      o.connect(g).connect(this.sfxGain);
      o.start();
      this._hum = { o, g };
    } else if (!on && this._hum) {
      const { o, g } = this._hum;
      const t = this.ctx.currentTime;
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      o.stop(t + 0.35);
      this._hum = null;
    }
  }

  bite() {
    if (!this._ok()) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) this._noise(t + i * 0.06, 0.05, { type: 'bandpass', freq: 2200 + Math.random() * 1200, q: 2, peak: 0.12 });
  }

  tray() {
    if (!this._ok()) return;
    const t = this.ctx.currentTime;
    this._tone(t, 420, 0.15, { type: 'triangle', peak: 0.1, endFreq: 380 });
    this._noise(t, 0.06, { type: 'highpass', freq: 1800, peak: 0.08 });
  }

  page() {
    if (!this._ok()) return;
    const t = this.ctx.currentTime;
    const n = this._noise(t, 0.22, { type: 'bandpass', freq: 3500, q: 0.7, peak: 0.08, attack: 0.03 });
    n.f.frequency.exponentialRampToValueAtTime(1200, t + 0.22);
  }

  scribble() {
    if (!this._ok()) return;
    const t = this.ctx.currentTime;
    this._noise(t, 0.05, { type: 'bandpass', freq: 5000 + Math.random() * 2000, q: 3, peak: 0.025 });
  }

  hit() {
    if (!this._ok()) return;
    const t = this.ctx.currentTime;
    this._tone(t, 240, 0.1, { peak: 0.25, endFreq: 140 });
    this._noise(t, 0.05, { type: 'bandpass', freq: 1200, q: 1, peak: 0.16 });
  }

  cheer() {
    if (!this._ok()) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 5; i++) this._noise(t + i * 0.05, 1.0, { type: 'bandpass', freq: 700 + i * 260, q: 3, peak: 0.04, attack: 0.08 });
  }

  message() {
    if (!this._ok()) return;
    const t = this.ctx.currentTime;
    this._tone(t, 880, 0.08, { peak: 0.08 });
    this._tone(t + 0.07, 1320, 0.1, { peak: 0.07 });
  }
}
