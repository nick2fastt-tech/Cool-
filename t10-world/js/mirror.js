// What shiny things really mirror: now and then the street around you is photographed, very small, one side at a time. Windows, cars and wet streets show it.
import { THREE, V3 } from './util.js';
import { U } from './mat.js';
const S = 128, UP = Math.tan(62 * Math.PI / 180), LOW = -.16;
export class Mirror {
  constructor(G) {
    this.G = G; const r = this.r = G.renderer, rt = this.rt = new THREE.WebGLRenderTarget(S * 4, S, { generateMipmaps: false }); rt.isXRRenderTarget = true; rt.texture.colorSpace = THREE.SRGBColorSpace; rt.texture.internalFormat = 'RGBA8'; r.initRenderTarget(rt); rt.scissorTest = true;
    this.cams = [0, 1, 2, 3].map(() => { const c = new THREE.PerspectiveCamera(90, 1, .5, 420); c.projectionMatrix.makePerspective(-.5, .5, UP * .5, LOW * .5, .5, 420, r.coordinateSystem); c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.matrixAutoUpdate = true; return c; });
    this.eye = { f: new THREE.Frustum(), p: V3(), d: V3() }; this.sc = new THREE.Scene(); this.sc.matrixWorldAutoUpdate = false; this.at = null; this.i = -1; this.wait = 0; this.mix = 0; this.vp = new THREE.Matrix4(); this.cc = new THREE.Color(); this.tc = new THREE.Vector4();
  }
  /** is a new photograph needed? */
  due(p) { const s = this.G.sky; if (!this.at) return true; const k = Math.round(Math.asin(Math.max(-1, Math.min(1, s.sunDir.y))) * 30) + ',' + Math.round((s.w.cover + s.w.dark * 2 + s.w.fog) * 5) + ',' + Math.round(U.uSnow.value * 4); if (k !== this.key) { this.key = k; return true; } return Math.hypot(p.x - this.at.x, p.z - this.at.z) > 5 || this.t > 12; }
  update(dt, all) {
    const G = this.G, P = G.player, sky = G.sky; if (!sky.lite || G.xr) return; this.t = (this.t || 0) + dt; this.wait -= dt;
    if (all || this.i < 0 && this.wait <= 0 && !P.inside && this.due(P.p)) { this.at = V3(P.p.x, Math.max(P.p.y, G.world.height(P.p.x, P.p.z)) + 2.1, P.p.z); this.i = 0; this.ex = this.r.toneMappingExposure; if (all) { for (let i = 0; i < 4; i++) this.side(i); this.i = -1; this.t = 0; sky.env(this.rt.texture, this.ex); sky.mirror(1); this.mix = 0; return; } }
    if (this.i >= 0) { if ((this.sk = !this.sk)) return; this.side(this.i); if (++this.i > 3) { this.i = -1; this.t = 0; this.wait = .5; this.mix = 8; sky.env(this.rt.texture, this.ex); } return; }
    /* the new picture comes in softly */
    if (this.mix > 0 && (this.n = ((this.n || 0) + 1) % 4) === 0) { sky.mirror(--this.mix ? .34 : 1); }
  }
  side(i) {
    const G = this.G, r = this.r, B = G.bld, it = G.items, c = this.cams[i], a = i * Math.PI / 2, p = this.at, e = this.eye; c.position.copy(p); c.up.set(0, 1, 0); c.lookAt(p.x + Math.cos(a), p.y, p.z + Math.sin(a)); c.updateMatrixWorld(true); const M = this.vp.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); e.f.setFromProjectionMatrix(M); e.p.copy(p);
    const L = [B.sW.mesh, B.sR.mesh, it.sT.mesh], keep = L.map(m => m.visible), uv = U.uVP.value, old = this.old ||= new THREE.Matrix4(); old.copy(uv); uv.copy(M); this.tc.copy(U.uTc.value); U.uTc.value.set(p.x, p.z, -3, -2); const shw = U.uShw.value, ln = U.uLn.value; U.uLn.value = 0;
    B.sW.mesh.cull(e.f, p, 300); B.sR.mesh.cull(e.f, p, 300); it.sT.mesh.cull(e.f, p, 220); this.sc.children = L.filter(m => m.visible); const ac = r.autoClear, al = r.getClearAlpha(); r.getClearColor(this.cc); r.setClearColor(0, 0); r.autoClear = true; this.rt.viewport.set(i * S, 0, S, S); this.rt.scissor.copy(this.rt.viewport); r.setRenderTarget(this.rt); r.clear(); r.autoClear = false; r.render(this.sc, c); r.setRenderTarget(null); r.autoClear = ac; r.setClearColor(this.cc, al);
    this.sc.children = []; uv.copy(old); U.uTc.value.copy(this.tc); U.uShw.value = shw; U.uLn.value = ln; L.forEach((m, k) => { m.visible = keep[k]; });
  }
}
