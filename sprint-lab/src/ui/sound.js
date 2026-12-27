// All sounds are made on the spot with Web Audio: gun, footsteps, crowd.
export class Sound {
  constructor(on) { this.on = on; }

  /** Browsers only allow sound after a tap, so this runs from the Play button. */
  wake() {
    if (!this.on) return;
    try {
      if (!this.ctx) {
        const Ctx = window.AudioContext ?? window.webkitAudioContext;
        this.ctx = new Ctx();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.7;
        this.master.connect(this.ctx.destination);
        const n = this.ctx.sampleRate * 2;
        this.noise = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
        this.#crowd();
      }
      this.ctx.resume();
    } catch { this.ctx = null; }
  }
  set(on) {
    this.on = on;
    if (on) this.wake();
    else this.ctx?.suspend();
  }

  #crowd() {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 900;
    band.Q.value = 0.6;
    this.roar = this.ctx.createGain();
    this.roar.gain.value = 0;
    src.connect(band).connect(this.roar).connect(this.master);
    src.start();
  }
  /** 0 silent, 1 on their feet. */
  crowd(level) {
    if (this.on && this.ctx) this.roar.gain.setTargetAtTime(level * 0.22, this.ctx.currentTime, 0.5);
  }

  #burst(freq, length, volume, type = 'lowpass') {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource(), filter = this.ctx.createBiquadFilter(), gain = this.ctx.createGain();
    src.buffer = this.noise;
    filter.type = type;
    filter.frequency.value = freq;
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t, Math.random());
    src.stop(t + length);
  }
  #note(freq, at, length, volume = 0.18) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + at;
    const o = this.ctx.createOscillator(), gain = this.ctx.createGain();
    o.type = 'square';
    o.frequency.value = freq;
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    o.connect(gain).connect(this.master);
    o.start(t);
    o.stop(t + length);
  }
  gun() { this.#burst(2600, 0.5, 1.1); this.#burst(5000, 0.09, 0.8, 'highpass'); }
  step(right) { this.#burst(right ? 420 : 340, 0.07, 0.55); }
  oops() { this.#note(150, 0, 0.2); }
  ready() { this.#note(440, 0, 0.12, 0.1); }
  win() { [523, 659, 784, 1047].forEach((f, i) => this.#note(f, i * 0.12, 0.3, 0.12)); }
}
