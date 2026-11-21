// The morning announcements (8:45 AM, during 2nd period): a cutscene in the principal's
// office. Principal Harris hopes your day is going well and tells you what's for lunch.
import * as THREE from 'three';
import { lunchFor } from '../config.js';

export class Announcements {
  constructor(play) {
    this.play = play;
    this.active = false;
    this.voice = null;
  }

  lines() {
    const P = this.play;
    const menu = lunchFor(P.game.clock.day);
    return [
      'Good morning, School Life Academy! This is Principal Harris with your morning announcements.',
      'I hope everyone\'s day is going great so far. Remember to be kind, work hard, and have fun!',
      `Today for lunch we're having ${menu.full}. Lunch is 5th period, upstairs in the cafeteria.`,
      'That\'s all for now. Have a wonderful day, Owls!',
    ];
  }

  start() {
    const P = this.play;
    if (this.active) return;
    this.active = true;
    this.t = 0;
    this.lineI = -1;
    this.lineT = 0;
    this.L = this.lines();
    const pr = P.npcs.principal;
    this.pr = pr;
    P.forceVisible = ['r106'];
    P.npcs.forceVisible = new Set([pr]);
    P.updateVisibility(true);
    P.input.reset();
    P.hud.cutscene(true, () => this.finish(true));
    P.audio.paChime(true);
    P.chat.add('PA', '🔔 Morning announcements', 'system');
    this.cam = { a: new THREE.Vector3(55.0, 1.55, 15.9), b: new THREE.Vector3(56.6, 1.38, 17.25), look: new THREE.Vector3(58.55, 1.3, 17.6) };
    this.speakAll();
  }

  speakAll() {
    const P = this.play;
    if (!P.settings.voice) return;
    try {
      const synth = window.speechSynthesis;
      if (!synth || typeof window.SpeechSynthesisUtterance !== 'function') return;
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
      synth.cancel();
      const voices = synth.getVoices ? synth.getVoices() : [];
      const v = voices.find((x) => /en[-_]US/i.test(x.lang) && /male|david|guy|daniel|alex|fred/i.test(x.name)) || voices.find((x) => /^en/i.test(x.lang));
      const u = new window.SpeechSynthesisUtterance(this.L.join(' '));
      if (v) u.voice = v;
      u.rate = 0.98;
      u.pitch = 0.9;
      u.volume = 0.9;
      synth.speak(u);
      this.voice = synth;
    } catch (e) {
      this.voice = null;
    }
  }

  update(dt, camera) {
    if (!this.active) return false;
    const P = this.play;
    this.t += dt;
    this.lineT -= dt;
    if (this.lineT <= 0) {
      this.lineI++;
      if (this.lineI >= this.L.length) {
        this.finish(false);
        return false;
      }
      const text = this.L[this.lineI];
      this.lineT = Math.max(3.8, text.length * 0.062);
      P.hud.setSubtitle({ who: 'Principal Harris', text, pa: true });
      P.chat.add('Principal Harris', text, 'pa');
      if (this.pr) this.pr.gesture = 1.6;
    }
    // camera: slow push in from the office door to the desk
    const k = Math.min(1, this.t / 14);
    const e = k * k * (3 - 2 * k);
    camera.position.lerpVectors(this.cam.a, this.cam.b, e);
    camera.lookAt(this.cam.look);
    return true;
  }

  finish(skipped) {
    const P = this.play;
    if (!this.active) return;
    this.active = false;
    try {
      if (this.voice) this.voice.cancel();
    } catch (e) {
      /* ignore */
    }
    P.forceVisible = null;
    P.npcs.forceVisible = null;
    P.hud.cutscene(false);
    P.hud.setSubtitle(null);
    P.audio.paChime(false);
    P.updateVisibility(true);
    P.input.reset();
    if (skipped) P.chat.add('PA', 'Announcements skipped. Today\'s lunch: ' + lunchFor(P.game.clock.day).short + '.', 'system');
  }
}
