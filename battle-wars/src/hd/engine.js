// Cinematic renderer: every frame averages several moments inside the shutter (motion blur, clean edges, soft shadows,
// sky light with real occlusion), the background gets lens blur, then bloom, film tone curve and colour grade.
import * as THREE from 'three';
import { clamp, lerp } from '../util.js';
import { V3 } from './geo.js';

export const L_BG = 0, L_FG = 1, L_FX = 2;
let shadowStage = false; // while shadow maps are drawn every caster counts, whichever layer it is on
const test0 = THREE.Layers.prototype.test; THREE.Layers.prototype.test = function (l) { return shadowStage ? true : test0.call(this, l); };

const VS = 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const radical = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

export class Engine {
  constructor(W, H) {
    this.W = W; this.H = H; const r = (this.r = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' })); r.setPixelRatio(1); r.setSize(W, H, false); r.autoClear = false; r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.FogExp2(0x1a2348, 0.013); this.cam = new THREE.PerspectiveCamera(30, W / H, 0.08, 160);
    this.scene.onBeforeRender = () => { shadowStage = false; };
    const HF = THREE.HalfFloatType, rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), { type: HF, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o });
    this.fg = rt(W, H, { depthBuffer: true }); this.bg = rt(W, H, { depthBuffer: true, depthTexture: new THREE.DepthTexture(W, H, THREE.FloatType) }); this.fgA = rt(W, H); this.bgA = rt(W, H); this.dof = rt(W / 2, H / 2); this.half = rt(W / 2, H / 2); this.comp = rt(W, H); this.bl = []; this.bu = []; for (let i = 1; i <= 6; i++) { this.bl.push(rt(W >> i, H >> i)); this.bu.push(rt(W >> i, H >> i)); }
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const sm = (fs, u, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 vU;\n' + fs, uniforms: u, depthTest: false, depthWrite: false, ...o });
    this.mAdd = sm('uniform sampler2D a; uniform float k; void main(){ gl_FragColor = min(texture2D(a, vU), vec4(60.0)) * k; }', { a: { value: null }, k: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, transparent: true });
    this.mDof = sm(`uniform sampler2D a, d; uniform float n, f, zf, ap, ff, mx; uniform vec2 px;
      float lz(vec2 u){ float z = texture2D(d, u).x * 2.0 - 1.0; return 2.0 * n * f / (f + n - z * (f - n)); } float coc(float z){ return min(mx, ap * ff * abs(1.0 / z - 1.0 / zf) * zf); }
      void main(){ float z0 = lz(vU), c0 = coc(z0); vec3 s = min(texture2D(a, vU).rgb, vec3(14.0)); float w = 1.0; float R = mx; for (int i = 0; i < 72; i++) { float k = (float(i) + 0.5) / 72.0, r = sqrt(k) * R, t = float(i) * 2.39996; vec2 u = vU + vec2(cos(t), sin(t)) * r * px; float z = lz(u), c = coc(z); if (z > z0 + 0.4) c = min(c, max(c0 * 1.3, 0.0)); float g = smoothstep(r - 1.5, r + 1.5, c); s += min(texture2D(a, u).rgb, vec3(14.0)) * g; w += g; } gl_FragColor = vec4(s / w, c0); }`, { a: { value: null }, d: { value: null }, n: { value: 0 }, f: { value: 0 }, zf: { value: 3 }, ap: { value: 0.02 }, ff: { value: 1 }, mx: { value: 20 }, px: { value: new THREE.Vector2() } });
    this.mComp = sm('uniform vec2 px; uniform sampler2D b, bb, a; void main(){ vec4 q = vec4(0.0); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) q += texture2D(bb, vU + vec2(float(x), float(y)) * px) * (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0) / 16.0; vec4 g = texture2D(a, vU); vec3 s = texture2D(b, vU).rgb; vec3 c = mix(s, q.rgb, smoothstep(0.35, 1.4, q.a)); gl_FragColor = vec4(c * (1.0 - clamp(g.a, 0.0, 1.0)) + g.rgb, 1.0); }', { b: { value: null }, bb: { value: null }, a: { value: null }, px: { value: new THREE.Vector2(3.4 / W, 3.4 / H) } });
    this.mDown = sm('uniform sampler2D a; uniform vec2 px; uniform float th; void main(){ vec3 c = vec3(0.0); c += texture2D(a, vU).rgb * 0.25; for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1.0 : 1.0, (i == 0 || i == 2) ? -1.0 : 1.0); c += texture2D(a, vU + o * px).rgb * 0.125; c += texture2D(a, vU + vec2(o.x * (i == 0 || i == 3 ? 2.0 : 0.0), o.y * (i == 0 || i == 3 ? 0.0 : 2.0)) * px).rgb * 0.0625; } if (th > 0.0) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(th * 0.6, th * 2.2, l); c = min(c, vec3(24.0)); } gl_FragColor = vec4(c, 1.0); }', { a: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 0 } });
    this.mUp = sm('uniform sampler2D a, b; uniform vec2 px; uniform float k; void main(){ vec3 c = vec3(0.0); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { float w = (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0) / 16.0; c += texture2D(b, vU + vec2(float(x), float(y)) * px).rgb * w; } gl_FragColor = vec4(texture2D(a, vU).rgb + c * k, 1.0); }', { a: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } });
    this.mFin = sm(`uniform sampler2D a, b; uniform float ex, bk, fr, vg, sat, wh; uniform vec3 tint;
      vec3 film(vec3 x){ x = max(x, 0.0); vec3 n = x * (2.51 * x + 0.03), d = x * (2.43 * x + 0.59) + 0.14; return clamp(n / d, 0.0, 1.0); }
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + fr) * 43758.5453); }
      void main(){ vec2 q = vU - 0.5; float r2 = dot(q, q); vec2 ca = q * r2 * 0.0035; vec3 c = vec3(texture2D(a, vU - ca).r, texture2D(a, vU).g, texture2D(a, vU + ca).b); c += texture2D(b, vU).rgb * bk; c *= ex * tint; c *= mix(1.0, smoothstep(0.95, 0.12, r2 * 1.35), vg);
        c = mix(film(c * 0.72), vec3(1.0) - exp(-c * 1.05), 0.35); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, sat); c += (vec3(0.006, 0.010, 0.028) * (1.0 - l) * (1.0 - l)); c = mix(c, c * c * (3.0 - 2.0 * c), 0.2); c = mix(c, vec3(1.0), wh);
        vec3 s = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); s += (h(vU * vec2(1920.0, 1080.0)) - 0.5) * 0.016; gl_FragColor = vec4(s, 1.0); }`, { a: { value: null }, b: { value: null }, ex: { value: 1 }, bk: { value: 0.08 }, fr: { value: 0 }, vg: { value: 0.55 }, sat: { value: 1.12 }, wh: { value: 0 }, tint: { value: new THREE.Color(1, 1, 1) } });
    // light rig
    const D = (sh) => { const l = new THREE.DirectionalLight(0xffffff, 1); l.layers.enableAll(); this.scene.add(l, l.target); if (sh) { l.castShadow = true; l.shadow.mapSize.set(sh, sh); l.shadow.camera.near = 0.5; l.shadow.camera.far = 30; l.shadow.bias = -0.0004; l.shadow.normalBias = 0.004; const o = l.shadow.updateMatrices; l.shadow.updateMatrices = function (...a) { shadowStage = true; return o.apply(this, a); }; } return l; };
    this.key = D(2048); this.dome = D(1024); this.rimL = D(0); this.rimR = D(0); this.fill = D(0); this.hemi = new THREE.HemisphereLight(0x9cb8ff, 0x8a94b8, 0.3); this.hemi.layers.enableAll(); this.scene.add(this.hemi);
    this.o2d = document.createElement('canvas'); this.o2d.width = W; this.o2d.height = H; this.x2 = this.o2d.getContext('2d');
  }
  pass(m, target, clear = true) { this.quad.material = m; this.r.setRenderTarget(target); if (clear) { this.r.setClearColor(0, 0); this.r.clear(true, true, false); } this.r.render(this.qs, this.qc); }
  aim(l, dir, at, dist = 9) { l.target.position.copy(at); l.position.copy(at).addScaledVector(dir, dist); l.target.updateMatrixWorld(); l.updateMatrixWorld(); }
  // stage.update(t, first) poses everything and returns the look for this moment
  render(stage, t, N = 6) {
    const { r, scene, cam, W, H } = this, fi = Math.round(t * 24), sh = 0.5 / 24; let S = null; r.info.reset();
    for (const q of [this.fgA, this.bgA]) { r.setRenderTarget(q); r.setClearColor(0, 0); r.clear(true, false, false); }
    for (let j = 0; j < N; j++) {
      const k = (j + 0.5) / N, tj = Math.max(0, t + (k - 0.5) * sh); S = stage.update(tj, j === 0, t); const a = S.at, spread = S.shadow ?? 1.3;
      cam.position.copy(S.pos); cam.up.set(Math.sin(S.roll ?? 0), Math.cos(S.roll ?? 0), 0); cam.lookAt(S.look); cam.fov = S.fov; cam.aspect = W / H; const jx = radical(j + 1, 2) - 0.5, jy = radical(j + 1, 3) - 0.5; cam.setViewOffset(W, H, jx, jy, W, H); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
      // lights: the key swings across a small disc, the dome picks a new sky direction for each sample
      const kd = V3(...S.key.dir).normalize(), u = V3(0, 1, 0).cross(kd).normalize(), v = V3().crossVectors(kd, u), ka = radical(j + 1, 2) * 6.283 + fi * 0.7, kr = Math.sqrt((j + 0.5) / N) * (S.key.soft ?? 0.11); const d2 = kd.clone().addScaledVector(u, Math.cos(ka) * kr).addScaledVector(v, Math.sin(ka) * kr).normalize(); this.key.color.set(S.key.color); this.key.intensity = S.key.i; this.aim(this.key, d2, a); this.box(this.key, spread);
      const el = Math.acos(1 - 0.86 * ((j + 0.5) / N)), az = j * 2.39996 + (fi % 4) * 1.5708 / 4; this.dome.color.set(S.dome.color); this.dome.intensity = S.dome.i; this.aim(this.dome, V3(Math.sin(el) * Math.cos(az), Math.cos(el), Math.sin(el) * Math.sin(az)), a); this.box(this.dome, spread * 1.05);
      for (const [l, q] of [[this.rimL, S.rimL], [this.rimR, S.rimR], [this.fill, S.fill]]) { l.color.set(q.color); l.intensity = q.i; this.aim(l, V3(...q.dir).normalize(), a); } this.hemi.intensity = S.hemi ?? 0.25; scene.environmentIntensity = S.env ?? 0.5;
      const step = (layers, target, auto, clear = true) => { cam.layers.mask = 0; for (const q of layers) cam.layers.enable(q); r.shadowMap.autoUpdate = auto; r.setRenderTarget(target); if (clear) { r.setClearColor(0, 0); r.clear(true, true, false); } r.render(scene, cam); }, lv = [this.key, this.dome, this.rimL, this.rimR, this.fill, this.hemi].map((l) => l.intensity), envI = scene.environmentIntensity;
      this.show(true); step([1, 2], this.fg, true); this.mAdd.uniforms.a.value = this.fg.texture; this.mAdd.uniforms.k.value = 1 / N; this.pass(this.mAdd, this.fgA, false);
      if (!S.noBg && (N < 5 || j % 2 === 0 || S.fastCam)) { const bgN = N < 5 || S.fastCam ? N : Math.ceil(N / 2), b = S.bgL ?? {}; this.mAdd.uniforms.k.value = 1 / bgN; this.key.intensity *= b.key ?? 0.15; this.dome.intensity *= b.dome ?? 0.36; this.rimL.intensity *= b.rim ?? 0.12; this.rimR.intensity *= b.rim ?? 0.12; this.fill.intensity *= 0.1; this.hemi.intensity *= b.hemi ?? 0.35; scene.environmentIntensity *= b.env ?? 0.55; this.show(false); step([0], this.bg, false); if (S.mid) { [this.key, this.dome, this.rimL, this.rimR, this.fill, this.hemi].forEach((l, i) => { l.intensity = lv[i] * 0.85; }); scene.environmentIntensity = envI; this.show(true); step([3], this.bg, false, false); } this.mAdd.uniforms.a.value = this.bg.texture; this.pass(this.mAdd, this.bgA, false); }
    }
    cam.clearViewOffset(); cam.updateProjectionMatrix();
    const ff = cam.projectionMatrix.elements[5] * H / 2, q = this.mDof.uniforms; { const d = this.mDown.uniforms; d.a.value = this.bgA.texture; d.px.value.set(1 / W, 1 / H); d.th.value = 0; this.pass(this.mDown, this.half); } q.a.value = this.half.texture; q.d.value = this.bg.depthTexture; q.n.value = cam.near; q.f.value = cam.far; q.zf.value = S.focus; q.ap.value = S.ap; q.ff.value = ff / 2; q.mx.value = (S.maxBlur ?? 40) * H / 1080 / 2; q.px.value.set(2 / W, 2 / H); this.pass(this.mDof, this.dof);
    this.mComp.uniforms.b.value = this.bgA.texture; this.mComp.uniforms.bb.value = this.dof.texture; this.mComp.uniforms.a.value = this.fgA.texture; this.pass(this.mComp, this.comp);
    let src = this.comp; for (let i = 0; i < 6; i++) { const d = this.mDown.uniforms; d.a.value = src.texture; d.px.value.set(1 / src.width, 1 / src.height); d.th.value = i === 0 ? (S.bloomTh ?? 1.15) : 0; this.pass(this.mDown, this.bl[i]); src = this.bl[i]; }
    let up = this.bl[5]; for (let i = 4; i >= 0; i--) { const d = this.mUp.uniforms; d.a.value = this.bl[i].texture; d.b.value = up.texture; d.px.value.set(1 / up.width, 1 / up.height); d.k.value = 0.92; this.pass(this.mUp, this.bu[i]); up = this.bu[i]; }
    const f = this.mFin.uniforms; f.a.value = this.comp.texture; f.b.value = up.texture; f.ex.value = S.exposure ?? 1; f.bk.value = S.bloom ?? 0.1; f.fr.value = fi % 97; f.wh.value = S.white ?? 0; f.sat.value = S.sat ?? 1.12; this.pass(this.mFin, null); this.S = S;
    this.x2.globalAlpha = 1; this.x2.drawImage(r.domElement, 0, 0); return S;
  }
  // characters get the portrait lights, the set gets its own lamps
  show(fg) { if (!this.setLights) { this.setLights = []; this.scene.traverse((o) => { if (o.isPointLight && !o.userData.fx) this.setLights.push(o); }); } for (const l of this.setLights) l.visible = !fg; for (const l of [this.rimL, this.rimR, this.fill]) l.visible = fg; }
  box(l, s) { const c = l.shadow.camera; if (c.right !== s) { c.left = c.bottom = -s; c.right = c.top = s; c.updateProjectionMatrix(); } }
}
export const setLayer = (o, l) => o.traverse((q) => { if (!q.isLight) q.layers.set(l); });
