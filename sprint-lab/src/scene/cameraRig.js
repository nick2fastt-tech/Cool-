// Orbit camera that always keeps the athlete centred and fits them to the
// view, whatever the screen shape. Drag, pinch, wheel, buttons and presets.
import { PerspectiveCamera, Vector3 } from 'three';
import { clamp, ease, mix } from '../animation/curves.js';

const DEG = Math.PI / 180;
export const VIEWS = {
  front: { yaw: 0, pitch: 4 },
  side: { yaw: -90, pitch: 3 },
  rear: { yaw: 180, pitch: 5 },
  hero: { yaw: -48, pitch: 5 },
  menu: { yaw: -82, pitch: -1 },
};
const CENTRE = 0.93;
const HEIGHT = 2.02; // athlete plus headroom
const nearest = (from, to) => to + 360 * Math.round((from - to) / 360);

export class CameraRig {
  constructor(element) {
    this.camera = new PerspectiveCamera(26, 1, 0.1, 600);
    this.origin = new Vector3(); // where the athlete stands
    this.goal = { ...VIEWS.hero, zoom: 1, lift: 0 };
    this.now = { ...this.goal };
    this.home = VIEWS.hero; // what Reset returns to
    this.held = null; // direction while a camera button is held
    this.onMove = null;
    this.inset = { bottom: 0, top: 0 };
    this.#listen(element);
  }

  view(name) {
    const v = name === 'hero' ? this.home : VIEWS[name];
    this.goal.yaw = nearest(this.now.yaw, v.yaw);
    this.goal.pitch = v.pitch;
    this.goal.lift = 0;
    if (this.goal.zoom < 0.98) this.goal.zoom = 1;
    this.onMove?.(name);
  }
  reset() {
    this.view('hero');
    this.goal.zoom = 1;
  }
  /** Cut straight to the home view. */
  snap() {
    this.reset();
    this.now = { ...this.goal };
  }
  nudge(yaw, pitch) {
    this.goal.yaw += yaw;
    this.goal.pitch = clamp(this.goal.pitch + pitch, -4, 78);
    this.onMove?.(null);
  }
  zoom(factor) {
    this.goal.zoom = clamp(this.goal.zoom * factor, 0.28, 1.5);
    if (this.goal.zoom >= 1) this.goal.lift = 0;
    this.onMove?.(null);
  }
  /** Slide the view up or down the body; only useful when zoomed in. */
  pan(dy) {
    const room = Math.max(0, 1 - this.goal.zoom) * 1.25;
    this.goal.lift = clamp(this.goal.lift + dy, -room, room);
  }

  resize(width, height) {
    this.width = width;
    this.height = height;
    this.camera.aspect = width / Math.max(1, height);
  }

  update(dt) {
    if (this.held) {
      const [yaw, pitch, zoom] = this.held;
      this.nudge(yaw * 110 * dt, pitch * 70 * dt);
      if (zoom) this.zoom(1 + zoom * 1.3 * dt);
    }
    const k = ease(11, dt);
    for (const key in this.goal) this.now[key] += (this.goal[key] - this.now[key]) * k;

    const { yaw, pitch, zoom, lift } = this.now;
    const y = yaw * DEG, p = pitch * DEG;
    const cam = this.camera;
    // A sprinter is wide from the side and narrow from the front.
    const usable = 1 - (this.inset.top + this.inset.bottom) / Math.max(1, this.height);
    const tan = Math.tan((cam.fov * DEG) / 2);
    const across = mix(1.1, 1.95, Math.abs(Math.sin(y)));
    const fit = Math.max(HEIGHT / 2 / tan / usable, across / 2 / (tan * cam.aspect)) + 0.4;
    const d = fit * zoom;
    const target = CENTRE + lift;
    const o = this.origin;
    cam.position.set(o.x + Math.sin(y) * Math.cos(p) * d, Math.max(0.05, target + Math.sin(p) * d), o.z + Math.cos(y) * Math.cos(p) * d);
    cam.lookAt(o.x, target, o.z);
    // Leave room for controls drawn over the top or bottom of the stage.
    const shift = (this.inset.bottom - this.inset.top) / 2;
    cam.setViewOffset(this.width, this.height, -(this.inset.left ?? 0) / 2, shift, this.width, this.height);
    cam.updateProjectionMatrix();
  }

  #listen(el) {
    const points = new Map();
    let pinch = 0;
    let middle = 0;
    const measure = () => {
      const [a, b] = [...points.values()];
      return [Math.hypot(a.x - b.x, a.y - b.y), (a.y + b.y) / 2];
    };
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      points.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (points.size === 2) [pinch, middle] = measure();
    });
    el.addEventListener('pointermove', (e) => {
      const last = points.get(e.pointerId);
      if (!last) return;
      const dx = e.clientX - last.x, dy = e.clientY - last.y;
      last.x = e.clientX;
      last.y = e.clientY;
      if (points.size === 2) {
        const [size, mid] = measure();
        if (pinch > 0 && size > 0) this.zoom(pinch / size);
        this.pan(((mid - middle) / this.height) * HEIGHT * this.goal.zoom);
        pinch = size;
        middle = mid;
      } else if (e.shiftKey || e.buttons === 2) {
        this.pan((dy / this.height) * HEIGHT * this.goal.zoom);
      } else {
        this.nudge(-dx * 0.42, dy * 0.3);
      }
    });
    const end = (e) => { points.delete(e.pointerId); pinch = 0; };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.0016));
    }, { passive: false });
    el.addEventListener('keydown', (e) => {
      const act = { ArrowLeft: [-9, 0], ArrowRight: [9, 0], ArrowUp: [0, 6], ArrowDown: [0, -6] }[e.key];
      if (act) this.nudge(...act);
      else if (e.key === '+' || e.key === '=') this.zoom(0.88);
      else if (e.key === '-') this.zoom(1.14);
      else return;
      e.preventDefault();
    });
  }
}
