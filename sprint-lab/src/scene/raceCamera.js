// Follows the player through a race. Every view is described relative to the
// runner (right, up, forward), so it works the same all the way round the bend.
import { PerspectiveCamera, Vector3 } from 'three';
import { clamp, ease, mix, smooth } from '../animation/curves.js';

const VIEWS = {
  //        camera: right, up, forward    looking at: right, up, forward
  line: { at: [6.1, 1.35, 2.9], to: [-1.6, 0.62, -0.2], fov: 34, lift: 0 },
  side: { at: [12.5, 1.95, 1.6], to: [0, 1.75, 1.2], fov: 32, lift: 1 },
  behind: { at: [0.7, 2.5, -5.4], to: [0, 1.0, 5], fov: 44, lift: 1 },
  front: { at: [1.9, 1.5, 6.6], to: [0, 1.05, 0], fov: 34, lift: 1 },
  finish: { at: [2.6, 1.35, 4.6], to: [0, 1.12, 0], fov: 34, lift: 0.6 },
};
export const FOLLOW_VIEWS = ['side', 'behind', 'front'];

export class RaceCamera {
  constructor() {
    this.camera = new PerspectiveCamera(34, 1, 0.1, 600);
    this.follow = 'side';
    this.beside = 0;
    this.at = new Vector3();
    this.to = new Vector3();
    this.cut('line');
  }
  cut(name) {
    this.view = this.from = VIEWS[name];
    this.name = name;
    this.blend = 1;
  }
  move(name, seconds) {
    if (name === this.name) return;
    // Start from wherever the camera is between views right now.
    this.from = this.#mixed();
    this.view = VIEWS[name];
    this.name = name;
    this.blend = 0;
    this.seconds = seconds;
  }
  #mixed() {
    const k = smooth(0, 1, this.blend);
    const lerp = (a, b) => a.map((v, i) => mix(v, b[i], k));
    return { at: lerp(this.from.at, this.view.at), to: lerp(this.from.to, this.view.to), fov: mix(this.from.fov, this.view.fov, k), lift: mix(this.from.lift, this.view.lift, k) };
  }

  /** `yaw`: which way the runner is heading. `covered`: pixels of controls along the
   *  bottom. `beside`: pixels of results down the right side. */
  update(dt, position, yaw, width, height, covered, beside) {
    this.beside = dt === 0 ? beside : this.beside + (beside - this.beside) * ease(4, dt);
    if (this.blend < 1) this.blend = Math.min(1, this.blend + dt / this.seconds);
    this.yaw = this.yaw === undefined || dt === 0 ? yaw : this.yaw + (yaw - this.yaw) * ease(9, dt);
    const v = this.#mixed();
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const world = (out, [right, up, fwd]) => out.set(position.x - right * c + fwd * s, up, position.z + right * s + fwd * c);
    const aspect = width / Math.max(1, height);
    // Upright phones see a narrower slice: step back and open up a little.
    const tight = clamp((1.25 - aspect) / 0.8);
    world(this.at, [v.at[0] * mix(1, 1.12, tight), v.at[1] * mix(1, 1.25, tight), v.at[2] * mix(1, 1.12, tight)]);
    world(this.to, v.to);
    const cam = this.camera;
    cam.position.copy(this.at);
    cam.lookAt(this.to);
    cam.fov = mix(v.fov, v.fov * 1.75, tight);
    cam.aspect = aspect;
    cam.setViewOffset(width, height, this.beside / 2, beside ? 0 : (covered / 2) * v.lift, width, height);
  }
}
