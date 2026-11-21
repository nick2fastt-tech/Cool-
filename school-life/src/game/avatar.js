// Your own character: shown in the character creator and in the bathroom mirrors
// (layer 1, so the first-person camera never sees your own body).
import { HumanRenderer, poseHuman } from './humans.js';
import { defaultLook } from '../config.js';

export class Avatar {
  constructor(scene, T) {
    this.renderer = new HumanRenderer(scene, T, 1, { name: 'me', layer: 1, shadows: false });
    this.p = { look: defaultLook('male'), x: 0, y: 0, z: 0, yaw: 0, walk: 0, walkPhase: 0, sit: 0, seat: null, t: 0, lookYaw: 0, lookPitch: 0 };
    this.renderer.prepare(this.p);
    this.layer = 1;
  }

  setLook(look) {
    this.p.look = { ...look };
    this.renderer.prepare(this.p);
  }

  setLayer(layer) {
    if (this.layer === layer) return;
    this.layer = layer;
    this.renderer.setLayer(layer);
  }

  /** Draw at a spot. s: { x, y, z, yaw, walk, walkPhase, sit, seat, lookPitch } */
  draw(dt, s) {
    const p = this.p;
    Object.assign(p, s);
    p.t += dt;
    poseHuman(p, dt);
    const R = this.renderer;
    R.begin();
    R.animate(p, dt);
    R.draw(p);
    R.end();
  }

  hide() {
    this.renderer.begin();
    this.renderer.end();
  }
}
