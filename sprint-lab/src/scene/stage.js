// The studio: renderer, light, athlete, track and camera.
import { DirectionalLight, PCFShadowMap, Scene, Vector3, WebGLRenderer } from 'three';
import { Athlete } from '../character/athlete.js';
import { CameraRig } from './cameraRig.js';
import { Track } from './track.js';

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

    this.scene = new Scene();
    this.rig = new CameraRig(this.canvas);
    this.athlete = new Athlete();
    this.track = new Track('"Chakra Petch", sans-serif');
    this.scene.add(this.athlete.root, this.track.group, this.#keyLight());

    this.quality = Math.min(2, window.devicePixelRatio || 1);
    this.slow = 0;
    this.point = new Vector3();
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
  }

  #keyLight() {
    // Rides with the camera (see render) so the athlete is always well lit.
    const light = (this.light = new DirectionalLight('#ffffff', 1));
    light.castShadow = true;
    light.shadow.mapSize.set(1024, 1024);
    Object.assign(light.shadow.camera, { left: -1.5, right: 1.5, top: 1.5, bottom: -1.5, near: 0.5, far: 10 });
    light.shadow.normalBias = 0.022;
    light.target.position.set(0, 0.8, 0);
    this.scene.add(light.target);
    return light;
  }

  resize() {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight);
    this.renderer.setPixelRatio(this.quality);
    this.renderer.setSize(w, h, false);
    this.athlete.look.uResolution.value.set(w * this.quality, h * this.quality);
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
    this.rig.update(dt);
    const yaw = (this.rig.now.yaw * Math.PI) / 180;
    // Key light sits up and to the right of the camera, never fully behind the athlete.
    const a = yaw + 0.72;
    this.light.position.set(Math.sin(a) * 3.4, 4.6, Math.cos(a) * 3.4);
    this.renderer.render(this.scene, this.rig.camera);
    this.#adapt(dt);
  }

  /** Drop resolution a notch on devices that cannot keep up. */
  #adapt(dt) {
    this.slow = this.slow * 0.96 + (dt > 1 / 34 ? 1 : 0) * 0.04;
    if (this.slow > 0.75 && this.quality > 1) {
      this.quality = Math.max(1, this.quality - 0.35);
      this.slow = 0;
      this.resize();
    }
  }
}
