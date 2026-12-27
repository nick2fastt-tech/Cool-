// Renderer, light and the two places an athlete can be: the dark studio, where
// builds are edited, and the stadium, for the menu and races.
import { DirectionalLight, PCFShadowMap, Scene, Vector3, WebGLRenderer } from 'three';
import { Athlete } from '../character/athlete.js';
import { CameraRig } from './cameraRig.js';
import { Stadium } from './stadium.js';
import { Track } from './track.js';

const FONT = '"Chakra Petch", sans-serif';

export class Stage {
  constructor(host) {
    this.host = host;
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.canvas = this.renderer.domElement;
    this.canvas.tabIndex = 0;
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', '3D athlete. Drag or use the arrow keys to turn, plus and minus to zoom.');
    host.prepend(this.canvas);

    this.rig = new CameraRig(this.canvas);
    this.camera = this.rig.camera;
    this.athletes = [];
    this.athlete = this.addAthlete('full');
    this.track = new Track();
    this.stadium = new Stadium(FONT);
    this.focus = new Vector3();

    this.studio = new Scene();
    this.studio.add(this.track.group);
    this.arena = new Scene();
    this.arena.add(this.stadium.group);
    this.light = this.#keyLight();
    this.#enter(this.studio, 1.5, 3.4);

    this.quality = Math.min(2, window.devicePixelRatio || 1);
    this.slow = 0;
    this.point = new Vector3();
    // Resizing wipes the canvas, so draw again before anyone sees it blank.
    new ResizeObserver(() => {
      if (this.width === host.clientWidth && this.height === host.clientHeight) return;
      this.resize();
      this.render(0);
    }).observe(host);
    this.resize();
  }

  addAthlete(detail) {
    const a = new Athlete(detail);
    if (this.size) a.look.uResolution.value.set(...this.size);
    this.athletes.push(a);
    return a;
  }

  #keyLight() {
    // Rides with the camera (see render) so the athletes are always well lit.
    const light = new DirectionalLight('#ffffff', 1);
    light.castShadow = true;
    light.shadow.mapSize.set(1024, 1024);
    light.shadow.normalBias = 0.022;
    return light;
  }

  /** Move the light and the player's athlete into a place. `reach`: how far shadows cover. */
  #enter(scene, reach, distance) {
    this.scene = scene;
    this.reach = distance;
    scene.add(this.light, this.light.target, this.athlete.root);
    Object.assign(this.light.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.5, far: distance * 3.4 });
    this.light.shadow.camera.updateProjectionMatrix();
    this.light.shadow.normalBias = reach > 2 ? 0.05 : 0.022;
    this.athlete.root.position.set(0, 0, 0);
    this.athlete.root.rotation.set(0, 0, 0);
    this.focus.set(0, 0, 0);
    this.rig.origin.set(0, 0, 0);
    this.camera = this.rig.camera;
  }
  enterStudio() { this.#enter(this.studio, 1.5, 3.4); }
  enterStadium() { this.#enter(this.arena, 6.5, 12); }

  resize() {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight);
    this.width = w;
    this.height = h;
    this.renderer.setPixelRatio(this.quality);
    this.renderer.setSize(w, h, false);
    this.size = [w * this.quality, h * this.quality];
    for (const a of this.athletes) a.look.uResolution.value.set(...this.size);
    this.rig.resize(w, h);
  }

  /** Where each foot is, and how close to the ground, for contact shadows. */
  feet() {
    const at = (side) => {
      this.athlete.bones[`${side}Toes`].getWorldPosition(this.point);
      return [this.point.x, this.point.z - 0.045, Math.max(0, 1 - Math.max(0, this.point.y - 0.02) / 0.16)];
    };
    return { left: at('left'), right: at('right') };
  }

  render(dt) {
    this.#adapt(dt);
    if (this.camera === this.rig.camera) this.rig.update(dt);
    // The key light sits up and to the right of the camera, never fully behind the athletes.
    this.camera.getWorldDirection(this.point);
    const a = Math.atan2(-this.point.x, -this.point.z) + 0.72;
    const d = this.reach;
    this.light.position.set(this.focus.x + Math.sin(a) * d, this.focus.y + d * 1.35, this.focus.z + Math.cos(a) * d);
    this.light.target.position.set(this.focus.x, 0.8, this.focus.z);
    this.renderer.render(this.scene, this.camera);
  }

  /** Drop resolution a notch on devices that cannot keep up. */
  #adapt(dt) {
    this.slow = this.slow * 0.96 + (dt > 1 / 34 ? 1 : 0) * 0.04;
    if (this.slow > 0.75 && this.quality > 0.8) {
      this.quality = Math.max(0.8, this.quality - 0.35);
      this.slow = 0;
      this.resize();
    } else if (this.slow > 0.75 && !this.plain) {
      // Still struggling: only the player keeps a full shadow.
      this.plain = true;
      for (const a of this.athletes.slice(1)) a.root.traverse((o) => { o.castShadow = false; });
    }
  }
}
