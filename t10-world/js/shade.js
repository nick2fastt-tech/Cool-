// Sun shadows for phones. What stands still is drawn once into big maps and reused; only what moves is drawn again.
import { THREE, V3, clamp, damp } from './util.js';
import { LITE, Ranged, depthMap, blit, pass } from './lite.js';
import { U } from './mat.js';
const DEEP = 380;
export const SV = { uSV: { value: new THREE.Matrix4() }, uSR: { value: V3(1, 0, 0) } };
const FS = 'void main(){ gl_FragColor=vec4(1.); }', END = ' gl_Position=uSV*p; gl_Position.z=max(gl_Position.z,-.999*gl_Position.w); }', mk = (vs, fs, u = {}, o = {}) => new THREE.ShaderMaterial({ uniforms: { ...SV, ...u }, vertexShader: 'uniform mat4 uSV; uniform vec3 uSR; ' + vs, fragmentShader: fs, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.6, polygonOffsetUnits: 3, colorWrite: false, ...o });
const SOLID = `
#include <skinning_pars_vertex>
void main(){ vec3 transformed=position;
#include <skinbase_vertex>
#include <skinning_vertex>
 vec4 p=vec4(transformed,1.);
#ifdef USE_INSTANCING
 p=instanceMatrix*p;
#endif
#ifndef STATIC_
 p=modelMatrix*p;
#endif
` + END;
export const CM = { get solid() { return this._a ??= mk(SOLID, FS); }, get skin() { return this._b ??= mk(SOLID, FS); }, get stat() { return this._c ??= mk(SOLID, FS, {}, { defines: { STATIC_: '' } }); }, get inst() { return this._d ??= mk(SOLID, FS); },
  leaf: (map, uvl) => mk(`attribute vec2 aW; varying vec2 vT,vUvW; void main(){ vT=aW; vUvW=uv; vec4 p=instanceMatrix*vec4(position,1.);` + END, `uniform sampler2D tL; uniform float uSeason; varying vec2 vT,vUvW; void main(){ if(vT.y>.5&&(texture2D(tL,${uvl}).a<.4||uSeason>1.&&fract(sin(dot(floor(vUvW*9.),vec2(12.9,78.2)))*43758.)<(uSeason-1.)*.985)) discard; gl_FragColor=vec4(1.); }`, { tL: { value: map }, uSeason: U.uSeason }) };
/** the same shape, drawn as a shadow only */
export function proxy(m) { const q = m.isSkinnedMesh ? new THREE.SkinnedMesh(m.geometry, CM.skin) : new THREE.Mesh(m.geometry, CM.solid); if (m.isSkinnedMesh) { q.skeleton = m.skeleton; q.bindMatrix = m.bindMatrix; q.bindMatrixInverse = m.bindMatrixInverse; } q.matrixAutoUpdate = q.matrixWorldAutoUpdate = false; q.matrixWorld = m.matrixWorld; q.frustumCulled = false; q.src = m; return q; }
export class Shade {
  constructor(G) {
    this.G = G; const t = G.tier; this.R0 = t.shR || 64; this.R1 = 300; this.near = [depthMap(t.shN || 2048), depthMap(t.shN || 2048)]; this.far = [depthMap(1024), depthMap(1024)]; this.mov = depthMap(1024); this.sc = new THREE.Scene(); this.sc.matrixWorldAutoUpdate = false; this.cam = new THREE.Camera(); this.stages = [[], [], []]; this.jobs = []; this.dirty = false; this.dt = 0; this.list = []; this.rad = 14;
    this.a0 = { c: V3(1e6, 0, 0), d: V3() }; this.a1 = { c: V3(1e6, 0, 0), d: V3() }; U.uS2.value = this.mov.map; U.uSM2.value.makeTranslation(9, 9, 0);
    // soft shade where things meet the ground, measured from above
    const o = { depthBuffer: false }; this.top = depthMap(384, false); this.aos = [new THREE.WebGLRenderTarget(384, 384, o), new THREE.WebGLRenderTarget(384, 384, o)]; this.tg = new THREE.DataTexture(new Uint16Array(65 * 65 * 4), 65, 65, THREE.RGBAFormat, THREE.HalfFloatType); this.tg.minFilter = this.tg.magFilter = THREE.LinearFilter;
    this.aoU = { tD: { value: this.top.map }, tG: { value: this.tg }, uK: { value: V3() } }; this.aoM = pass(`uniform highp sampler2D tD; uniform sampler2D tG; uniform vec3 uK; varying vec2 vUv; float hh(vec2 q){ return uK.y-(texture2D(tD,q).r*2.-1.)*uK.z; } void main(){ float g=texture2D(tG,vUv*(64./65.)+.5/65.).r,me=hh(vUv)-g,o=0.; float px=uK.x; for(int i=0;i<8;i++){ float a=(float(i)+.5)*.7853982; vec2 d=vec2(cos(a),sin(a)); float m=0.; for(int k=0;k<5;k++){ float r=k==0?.45:k==1?1.1:k==2?2.6:k==3?6.:13.; vec2 q=vUv+d*r*px; float h=hh(q)-texture2D(tG,q*(64./65.)+.5/65.).r; m=max(m,min(h,24.)/sqrt(h*h+r*r)*(h>.25?1.:0.)); } o+=1.-m*m*.92; } o/=8.; float cov=smoothstep(.25,.7,me); o=mix(o,min(o,.16),cov*step(me,2.6)); gl_FragColor=vec4(clamp(o,.05,1.),clamp(g/64.+.5,0.,1.),0.,1.); }`, this.aoU);
    const bg = new THREE.PlaneGeometry(2, 2); this.crown = new THREE.InstancedMesh(bg, new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vQ; void main(){ vQ=position.xy; gl_Position=instanceMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 vQ; void main(){ float k=mix(.60,1.,smoothstep(.15,1.,length(vQ))); gl_FragColor=vec4(k,1.,1.,1.); }', depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor }), 260); this.crown.frustumCulled = false; U.uAO.value = this.aos[0].texture; U.uAOb.value.set(1e6, 1e6, .01, 0);
    // round and square blobs under whatever moves
    const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), m = new THREE.ShaderMaterial({ uniforms: { uVP: U.uVP }, vertexShader: 'uniform mat4 uVP; attribute float aQ; varying vec3 vQ; void main(){ vQ=vec3(position.xz,aQ); gl_Position=uVP*instanceMatrix*vec4(position,1.); gl_Position.z-=.0012; }', fragmentShader: 'varying vec3 vQ; void main(){ vec2 a=abs(vQ.xy); float c=smoothstep(1.,.05,length(a)),b=smoothstep(1.,.62,a.x)*smoothstep(1.,.45,a.y),k=vQ.z>0.?b*vQ.z:-c*vQ.z; gl_FragColor=vec4(vec3(1.-k),1.); }', depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor }); g.setAttribute('aQ', this.bq = new THREE.InstancedBufferAttribute(new Float32Array(96), 1).setUsage(THREE.DynamicDrawUsage)); this.blob = new THREE.InstancedMesh(g, m, 96); this.blob.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.blob.frustumCulled = false; this.blob.matrixAutoUpdate = false; this.blob.renderOrder = 1; this.blob.count = 0; G.scene.add(this.blob);
  }
  /** a square the sun looks at. c centre, R half size */
  box(c, R, d) { const r = V3(d.z, 0, -d.x).normalize(), u = V3().crossVectors(d, r), D = DEEP, m = new THREE.Matrix4().set(r.x / R, r.y / R, r.z / R, -c.dot(r) / R, u.x / R, u.y / R, u.z / R, -c.dot(u) / R, -d.x / D, -d.y / D, -d.z / D, c.dot(d) / D, 0, 0, 0, 1); return { c: c.clone(), R, d: d.clone(), r, u, m, cr: c.dot(r), cu: c.dot(u) }; }
  has(b, x, y, z, q) { return Math.abs(x * b.r.x + y * b.r.y + z * b.r.z - b.cr) < b.R + q && Math.abs(x * b.u.x + y * b.u.y + z * b.u.z - b.cu) < b.R + q; }
  tex(b, o) { return o.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(b.m); }
  draw(rt, m, l, clear, r) { const R = LITE.r, o = R.getRenderTarget(), a = R.autoClear; R.autoClear = false; SV.uSV.value.copy(m); if (r) SV.uSR.value.copy(r); this.sc.children = l; R.setRenderTarget(rt); if (clear) R.clear(false, true, false); if (l.length) R.render(this.sc, this.cam); R.setRenderTarget(o); R.autoClear = a; }
  /** everything that stands still, near the player */
  *nearJob(c, d) { const b = this.box(c, this.R0, d), rt = this.near[1]; for (let i = 0; i < this.stages.length; i++) { const l = []; for (const f of this.stages[i]) { l.push(...f(b, false)); } this.draw(rt, b.m, l, i === 0, b.r); yield; } this.near.reverse(); U.uS0.value = rt.map; this.tex(b, U.uSM0.value); this.a0 = b; }
  *farJob(c, d) { const b = this.box(c, this.R1, d), rt = this.far[1], l = []; for (const f of this.farStage || []) l.push(...f(b, true)); yield; this.draw(rt, b.m, l, true, b.r); yield; this.far.reverse(); U.uS1.value = rt.map; this.tex(b, U.uSM1.value); this.a1 = b; }
  *aoJob(c) {
    const R = 64, W = this.G.world, x0 = Math.round(c.x) - R, z0 = Math.round(c.z) - R, base = Math.round(c.y), D = this.tg.image.data, H = THREE.DataUtils.toHalfFloat; for (let j = 0; j < 65; j++) { for (let i = 0; i < 65; i++) D[(j * 65 + i) * 4] = H(W.land(x0 + i * 2, z0 + j * 2) - base); if (j % 16 === 15) yield; } this.tg.needsUpdate = true;
    const cx = x0 + R, cz = z0 + R, K = 90, cy = base + 30, m = new THREE.Matrix4().set(1 / R, 0, 0, -cx / R, 0, 0, 1 / R, -cz / R, 0, -1 / K, 0, cy / K, 0, 0, 0, 1), b = { c: V3(cx, base, cz), R, d: V3(0, 1, 0), r: V3(1, 0, 0), u: V3(0, 0, 1), cr: cx, cu: cz }, l = []; for (const f of this.topStage || []) l.push(...f(b, false)); this.draw(this.top, m, l, true, b.r); yield;
    const rt = this.aos[1]; this.aoU.uK.value.set(1 / (R * 2), cy - base, K); blit(this.aoM, rt); const T = this.G.items.near(cx, cz, 92, e => e.kind === 'tree'), C = this.crown; let n = 0; const M = new THREE.Matrix4(); for (const e of T) { if (n >= 260) break; const q = (this.G.items.types[e.type].r || 3) * e.s * .95; C.setMatrixAt(n++, M.set(q / R, 0, 0, (e.x - cx) / R, 0, q / R, 0, (e.z - cz) / R, 0, 0, 1, 0, 0, 0, 0, 1)); } if (n) { C.count = n; C.instanceMatrix.needsUpdate = true; const r = LITE.r, o = r.getRenderTarget(), a = r.autoClear; r.autoClear = false; this.sc.children = [C]; r.setRenderTarget(rt); r.render(this.sc, this.cam); r.setRenderTarget(o); r.autoClear = a; }
    this.aos.reverse(); U.uAO.value = rt.texture; U.uAOb.value.set(x0, z0, 1 / (R * 2), base); this.ao = V3(cx, 0, cz);
  }
  /** all of it at once, for the first picture */
  *now(p, d) { for (const g of [this.nearJob(p, d), this.farJob(p, d), this.aoJob(p)]) yield* g; this.jobs.length = 0; this.dirty = this.dirtyFar = false; }
  /** something that stood still has changed */
  touch() { this.dirty = this.dirtyFar = true; }
  still(e) { const k = e.x + e.y * 1.37 + e.z * 1.91 + e.ry * 3.1 + e.rx + e.rz + e.s * e.sx * 7 + (e.gone ? 1 : 0); if (e._k !== k) { e._k = k; e._t = this.G.time; } const s = !e.awake && !e.spin && !e.riding && !e.lib?.rotor && !e.cars && this.G.time - e._t > .6; if (e._s !== s) { e._s = s; this.dirty = true; } return s; }
  update(dt) {
    const G = this.G, P = G.player.p, d = G.sky.castDir, J = this.jobs; if (!d) return; this.dt += dt; this.lastD = (this.lastD || 0) + dt; const far = (a, k) => (a.c.x - P.x) ** 2 + (a.c.z - P.z) ** 2 > k * k, turn = (a, k) => a.d.dot(d) < 1 - k; const lead = G.player.car || G.player.fly ? 22 : 8, f = G.player.v || V3();
    if (J.length) { const j = J[0]; if (j.next().done) J.shift(); } else if (U.uSunK.value > 0) { const c = P.clone(); const sp = Math.hypot(f.x, f.z); if (sp > 2) { c.x += f.x / sp * lead; c.z += f.z / sp * lead; } const mv = far(this.a0, 17 + (sp > 2 ? lead : 0)); if (mv || turn(this.a0, 1.4e-5) || this.dirty && this.lastD > .22) { J.push(this.nearJob(c, d)); if (!this.ao || far({ c: this.ao }, 15) || this.dirty) J.push(this.aoJob(c)); this.dirty = false; this.lastD = 0; } else if (far(this.a1, 70) || turn(this.a1, 1e-4) || this.dirtyFar && this.lastD > .4) { this.dirtyFar = false; J.push(this.farJob(P.clone(), d)); } } else if (!this.ao || far({ c: this.ao }, 22) || this.dirty && this.lastD > .22) { this.dirty = false; this.lastD = 0; J.push(this.aoJob(P.clone())); }
    this.moving(P, d); this.blobs(P);
  }
  /** people, cars and creations in motion */
  moving(P, d) {
    const G = this.G, L = this.list; L.length = 0; let R = 5; const add = (l, x, z, q) => { const k = Math.hypot(x - P.x, z - P.z) + q; if (k > R) R = k; for (const m of l) if (m.src.visible) L.push(m); }; if (U.uSunK.value > 0) {
      const B = G.player.body; if (B?.root?.visible !== false && !G.rooms?.I) add(this.of(B), P.x, P.z, 2 * G.player.scale); const K = G.crowd.rk?.[3] ?? 1e9; for (const n of G.crowd.list) { const k = Math.hypot(n.p.x - P.x, n.p.z - P.z); if (k < 30 + n.s * 3 && k < K * Math.max(.3, n.s) && !n.room && n.body?.root.visible) add(this.of(n.body), n.p.x, n.p.z, 1.6 * n.s); }
      for (const c of G.traffic.list) if (!c.thing && Math.hypot(c.x - P.x, c.z - P.z) < 34 + c.s * 4) { c.cast ??= [Object.assign(proxy({ geometry: G.traffic.geo(c.type, 2), matrixWorld: c.mesh.matrixWorld }), { src: c.mesh })]; add(c.cast, c.x, c.z, 3 * c.s); }
      for (const e of G.things.list) if (!this.still(e) && Math.hypot(e.x - P.x, e.z - P.z) < 60) add(this.thing(e), e.x, e.z, Math.min(e.rad || 1, 30)); for (const b of G.bld.moving || []) if (b.obj?.visible) add(this.of2(b), b.obj.position.x, b.obj.position.z, Math.min(b.r, 40));
    }
    if (!L.length) { if (this.on2) { this.on2 = false; U.uSM2.value.makeTranslation(9, 9, 0); } return; } const want = R < 13 ? 14 : R < 24 ? 26 : R < 42 ? 45 : 80; if (want > this.rad || want < this.rad * .7) this.rad = want; const tx = this.rad * 2 / 1024, r = V3(d.z, 0, -d.x).normalize(), u = V3().crossVectors(d, r), a = Math.round(P.dot(r) / tx) * tx, b = Math.round((P.dot(u) + .8 * u.y) / tx) * tx, c = r.multiplyScalar(a).addScaledVector(u, b).addScaledVector(d, P.dot(d)), bx = this.box(c, this.rad, d); this.draw(this.mov, bx.m, L, true, bx.r); this.tex(bx, U.uSM2.value); this.on2 = true;
  }
  of(b) { if (b.cast) return b.cast(); const l = b.meshes || []; if (b._cn !== l.length || b._cg !== l[0]) { b._cn = l.length; b._cg = l[0]; b._c = l.filter(m => !['hairf', 'face', 'fuzz'].includes(m.userData.kind)).map(proxy); } for (const q of b._c) if (q.geometry !== q.src.geometry) q.geometry = q.src.geometry; return b._c; }
  of2(b) { const l = b.obj.children; if (b._cn !== l.length || b._cg !== l[0]) { b._cn = l.length; b._cg = l[0]; b._c = l.filter(m => m.isMesh).map(proxy); } return b._c; }
  thing(e) { let n = 0; e.in.traverse(m => { if (m.isMesh) n += m.id; }); if (e._cn !== n) { e._cn = n; e._c = []; e.in.traverse(m => { if (m.isMesh && m !== e.tm && m.castShadow) { const q = proxy(m), f = e.fine?.find(x => x[0] === m); if (f) q.geometry = f[2]; e._c.push(q); } }); } return e._c; }
  blobs(P) {
    const G = this.G, B = this.blob, M = this.M ??= new THREE.Matrix4(), n = this.N ??= V3(), q = this.Q ??= new THREE.Quaternion(), y = this.Y ??= new THREE.Quaternion(), up = this.up ??= V3(0, 1, 0), s = this.S ??= V3(), p = this.pp ??= V3(); let k = 0; const put = (x, yy, z, ry, a, b, w) => { if (k >= 96) return; G.world.normal(x, z, n); q.setFromUnitVectors(up, n).multiply(y.setFromAxisAngle(up, ry)); B.setMatrixAt(k, M.compose(p.set(x, yy + .035, z), q, s.set(a, 1, b))); this.bq.setX(k, w); k++; };
    const man = (x, yy, z, sc, g) => { const h = yy - g; if (h > 3 * sc + .5) return; const f = clamp(1 - h / (3 * sc + .5)); put(x, g, z, 0, .46 * sc, .46 * sc, -.62 * f); }; if (!G.player.car && !G.rooms?.I && !G.player.invisible && G.player.body?.root?.visible !== false && G.player.body) man(P.x, P.y, P.z, G.player.scale, G.world.height(P.x, P.z)); for (const e of G.crowd.list) if (!e.room && e.body?.root.visible && (e.body.geos || !e.body.F) && Math.hypot(e.p.x - P.x, e.p.z - P.z) < 45) man(e.p.x, e.p.y, e.p.z, e.s, G.world.height(e.p.x, e.p.z)); for (const c of G.traffic.list) if (!c.thing && Math.hypot(c.x - P.x, c.z - P.z) < 70) { const g = G.world.height(c.x, c.z), h = c.y - g; if (h < 4) put(c.x, g, c.z, c.ry, c.len * .54 * c.s, c.wid * .60 * c.s, .86 * clamp(1 - h / 4)); }
    B.count = k; B.visible = k > 0; if (k) { B.instanceMatrix.clearUpdateRanges(); B.instanceMatrix.addUpdateRange(0, k * 16); B.instanceMatrix.needsUpdate = true; this.bq.needsUpdate = true; }
  }
}
