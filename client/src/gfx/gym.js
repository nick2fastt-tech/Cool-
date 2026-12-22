// The indoor gym: baked architecture, a reflective court with analytic lines, live hoops, scoreboard and crowd.
import * as THREE from 'three'; import { COURT, GYM } from '../../../shared/constants.js'; import { loadBitmap } from './character.js'; import { wood, block, mesh, canvas, tex, digits, FONT, rng } from './paint.js';
const lin = (r, g, b) => new THREE.Color().setRGB(r, g, b);
const COLOR = { wallTrim: [.045, .05, .065], pad: [.022, .034, .062], deck: [.44, .45, .47], steel: [.24, .25, .27], duct: [.52, .54, .56], riser: [.04, .042, .05], seat: [.028, .075, .10], rail: [.05, .05, .055], bench: [.46, .29, .15], black: [.022, .022, .025], orange: [.62, .17, .03], door: [.10, .115, .14], lamp: [7, 6.8, 6.3], glass: [2.5, 3.0, 3.5], exit: [.12, 1.5, .55] }, GLOW = new Set(['lamp', 'glass', 'exit']);

export class Gym {
  constructor(renderer, q) { this.r = renderer; this.q = q; this.group = new THREE.Group(); this.hype = { value: 0 }; this.time = { value: 0 }; }
  async load(base) {
    const [meta, buf, lb, fb] = await Promise.all([fetch(base + 'gym.json').then(r => r.json()), fetch(base + 'gym.bin').then(r => r.arrayBuffer()), loadBitmap(base + 'gym_light.webp'), loadBitmap(base + 'gym_floor_light.webp')]);
    const lt = b => { const t = new THREE.Texture(b); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.channel = 1; t.needsUpdate = true; return t; }, L = lt(lb), F = lt(fb); F.channel = 0; this.floorLight = F;
    const n = meta.verts, pos = new Float32Array(buf, 0, n * 3), uv = new Float32Array(buf, n * 12, n * 2), uv1 = new Uint16Array(buf, n * 20, n * 2), nrm = new Int8Array(buf, n * 24, n * 4), idx = new Uint16Array(buf, n * 28, meta.indices); const col = new Float32Array(n * 3).fill(1), sets = { wall: [], lit: [], glow: [] };
    for (const g of meta.groups) { const c = COLOR[g.mat], s = g.mat === 'wall' ? 'wall' : GLOW.has(g.mat) ? 'glow' : 'lit'; for (let i = g.start; i < g.start + g.count; i++) { sets[s].push(idx[i]); if (c) col.set(c, idx[i] * 3); } }
    const at = { position: new THREE.BufferAttribute(pos, 3), uv: new THREE.BufferAttribute(uv, 2), uv1: new THREE.BufferAttribute(uv1, 2, true), normal: new THREE.BufferAttribute(nrm, 4, true), color: new THREE.BufferAttribute(col, 3) }, I = meta.lightScale * Math.PI; const bt = tex(block(), { repeat: true, aniso: 8 }); bt.repeat.set(1 / .8, 1 / .8);
    const mats = { wall: new THREE.MeshBasicMaterial({ map: bt, color: lin(.66, .625, .565), lightMap: L, lightMapIntensity: I }), lit: new THREE.MeshBasicMaterial({ vertexColors: true, lightMap: L, lightMapIntensity: I }), glow: new THREE.MeshBasicMaterial({ vertexColors: true }) };
    for (const k in sets) { const g = new THREE.BufferGeometry(); for (const a in at) if (a !== 'color' || k !== 'wall') g.setAttribute(a, at[a]); g.setIndex(sets[k]); const m = new THREE.Mesh(g, mats[k]); m.matrixAutoUpdate = false; this.group.add(m); }
    this.floor(); this.hoops(); this.boards(); this.banners(); this.racks(); return this;
  }

  // -------------------------------------------------------------- court
  floor() {
    const q = this.q, w = tex(wood(q.atlas >= 1024 ? 1024 : 512), { repeat: true, aniso: Math.min(8, this.r.capabilities.getMaxAnisotropy()) }), logo = tex(canvas(1024, 1024, (g, W) => { g.clearRect(0, 0, W, W); g.translate(W / 2, W / 2); g.fillStyle = '#f4f1e8'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 330px ${FONT}`; g.save(); g.transform(1, 0, -.12, 1, 0, 0); g.fillText('SSO', 0, 14); g.restore(); g.font = `700 74px ${FONT}`; for (const [s, a0] of [['STREET SPORTS', -Math.PI / 2], ['ONLINE', Math.PI / 2]]) { const step = .163, sg = a0 < 0 ? 1 : -1; [...s].forEach((c, i) => { const a = a0 + sg * (i - (s.length - 1) / 2) * step; g.save(); g.rotate(a + Math.PI / 2); g.translate(0, -345); if (sg < 0) g.rotate(Math.PI); g.fillText(c, 0, 0); g.restore(); }); } }), { aniso: 8 });
    const m = this.floorMat = new THREE.MeshStandardMaterial({ map: w, roughness: .34, metalness: 0, envMapIntensity: .9 }); this.refl = { tex: { value: null }, mat: { value: new THREE.Matrix4() }, on: { value: 0 } };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uLight: { value: this.floorLight }, uLogo: { value: logo }, uRefl: this.refl.tex, uReflM: this.refl.mat, uReflOn: this.refl.on });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec4 vR; uniform mat4 uReflM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz; vR = uReflM * vec4(vW, 1.);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vW; varying vec4 vR; uniform sampler2D uLight, uLogo, uRefl; uniform float uReflOn; float gPaint;
        float seg(vec2 p, vec2 a, vec2 b) { vec2 d = abs(p - (a + b) * .5) - abs(b - a) * .5; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }`)
        .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>')
        .replace('#include <map_fragment>', `
        vec2 P = vW.xz; float aa = max(fwidth(P.x), fwidth(P.y)) * .75 + .0015; vec3 wd = texture2D(map, P / 2.4).rgb; wd *= .90 + .10 * texture2D(map, P / 9.7 + .31).r * 1.2; diffuseColor.rgb = wd * vec3(.98, .92, .86);
        vec2 Q = abs(P); float W = .025, line = 1e3, key = 1e3; vec2 K = vec2(Q.x, P.y);
        float bx = seg(P, vec2(-14., -7.5), vec2(14., 7.5)); line = min(line, abs(bx)); line = min(line, Q.x); line = min(line, abs(length(P) - 1.8));
        key = seg(K, vec2(8.2, -2.45), vec2(14., 2.45)); line = min(line, abs(key)); float ft = abs(length(K - vec2(8.2, 0.)) - 1.8); if (K.x > 8.2) ft = max(ft, .2 * step(.5, fract(atan(K.y, K.x - 8.2) * 5.))); line = min(line, ft);
        vec2 R = K - vec2(12.425, 0.); float th = abs(length(R) - 6.75); if (K.x > 11.0 && abs(R.y) > 6.) th = abs(abs(R.y) - 6.60); if (K.x < 14.) line = min(line, th);
        float ra = abs(length(R) - 1.25); if (R.x > 0.) ra = max(R.x - .4, abs(abs(R.y) - 1.25)); line = min(line, ra);
        float hash = 1e3; for (int i = 0; i < 4; i++) { float x = 12.6 - float(i) * .95 - step(.5, float(i)) * .35; hash = min(hash, seg(vec2(K.x, abs(K.y)), vec2(x - .025, 2.45), vec2(x + .025, 2.62))); }
        float inside = 1. - smoothstep(-aa, aa, bx), kf = 1. - smoothstep(-aa, aa, key), apron = 1. - inside, circ = 1. - smoothstep(-aa, aa, length(P) - 1.8); vec3 ink = vec3(.012, .055, .075);
        float grain = .82 + .3 * wd.r; diffuseColor.rgb = mix(diffuseColor.rgb, ink * grain, max(kf * inside, circ)); float ap = apron * (1. - smoothstep(-aa, aa, seg(P, vec2(-15.3, -8.8), vec2(15.3, 8.8)))); diffuseColor.rgb = mix(diffuseColor.rgb, ink * grain, ap);
        vec4 lg = texture2D(uLogo, vec2(P.x, -P.y) / 3.5 + .5); if (length(P) < 1.75) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.88, .85, .77) * grain, lg.a);
        float ln = max(1. - smoothstep(W - aa, W + aa, line), 1. - smoothstep(-aa, aa, hash)); if (Q.x > 14.06 || Q.y > 7.56) ln = 0.; if (length(P) < 1.7) ln = 0.; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .85, .81) * (.9 + .12 * wd.r), ln); gPaint = max(ln, max(kf, ap));`)
        .replace('#include <roughnessmap_fragment>', 'float scuff = texture2D(map, vW.zx / 5.3).g; float roughnessFactor = .20 + .16 * scuff;')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        vec3 lm = texture2D(uLight, vec2(vW.x / 40. + .5, (vW.z + 13.5) / 27.)).rgb * 3.; float shd = 1.;
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
        shd = getShadowMask();
        #endif
        float fr = .045 + .60 * pow(1. - clamp(dot(geometryNormal, geometryViewDir), 0., 1.), 4.); vec3 envS = reflectedLight.indirectSpecular; reflectedLight.directDiffuse = vec3(0.); reflectedLight.directSpecular = vec3(0.); reflectedLight.indirectDiffuse = diffuseColor.rgb * lm * mix(.46, 1., shd); reflectedLight.indirectSpecular = envS * .8;
        if (uReflOn > .5) { vec2 ru = vR.xy / vR.w; vec2 wob = (vec2(texture2D(map, vW.xz / 1.7).r, texture2D(map, vW.zx / 1.3).r) - .72) * .010; float lod = 1.2 + 1.8 * scuff; vec3 rc = textureLod(uRefl, ru + wob, lod).rgb * .5 + textureLod(uRefl, ru - wob * 2., lod + 1.5).rgb * .5; reflectedLight.indirectSpecular = rc * fr; }`); }; m.customProgramCacheKey = () => 'court';
    const f = this.floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(40, 27.9, 1, 1).rotateX(-Math.PI / 2), m); f.position.z = .45; f.receiveShadow = true; this.group.add(f);
  }

  // -------------------------------------------------------------- hoops with simulated nets
  hoops() {
    const steel = new THREE.MeshStandardMaterial({ color: 0x202226, roughness: .5, metalness: .4 }), white = new THREE.MeshStandardMaterial({ color: 0xf1f1ee, roughness: .55 }), rim = new THREE.MeshStandardMaterial({ color: 0xd2401a, roughness: .38, metalness: .35 }), glass = new THREE.MeshStandardMaterial({ color: 0xcfe0e6, roughness: .04, metalness: 0, transparent: true, opacity: .16, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false }); const net = tex(mesh(256, 4, 13, '238,236,228', true), { repeat: true, aniso: 4 }), nm = new THREE.MeshStandardMaterial({ map: net, alphaTest: .4, side: THREE.DoubleSide, roughness: .9 }); this.nets = []; this.rims = [];
    const add = (g, m, x, y, z, p, sh = true) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = sh; o.receiveShadow = true; p.add(o); return o; };
    for (const s of [-1, 1]) {
      const h = new THREE.Group(); h.position.set(s * COURT.rimX, 0, 0); h.scale.x = s; this.group.add(h); const bx = COURT.boardX - COURT.rimX + .025; add(new THREE.BoxGeometry(.03, 1.07, 1.82), glass, bx, 3.425, 0, h, false).renderOrder = 3;
      for (const [y, z, a, b] of [[2.89, 0, .05, 1.84], [3.96, 0, .05, 1.84], [3.425, .91, 1.10, .05], [3.425, -.91, 1.10, .05]]) add(new THREE.BoxGeometry(.045, a, b), steel, bx, y, z, h);
      for (const [y, z, a, b] of [[3.15, 0, .05, .61], [3.6, 0, .05, .61], [3.375, .28, .45, .05], [3.375, -.28, .45, .05]]) add(new THREE.BoxGeometry(.034, a, b), white, bx, y, z, h, false); add(new THREE.BoxGeometry(.07, .10, 1.86), this.padM ??= new THREE.MeshStandardMaterial({ color: 0x12303a, roughness: .8 }), bx, 2.88, 0, h);
      const rg = new THREE.Group(); rg.position.y = COURT.rimY; h.add(rg); add(new THREE.TorusGeometry(COURT.rimR, .0095, 10, 40).rotateX(Math.PI / 2), rim, 0, 0, 0, rg); add(new THREE.BoxGeometry(bx - COURT.rimR, .022, .12), rim, (bx + COURT.rimR) / 2, -.02, 0, rg); add(new THREE.BoxGeometry(.03, .18, .2), rim, bx - .03, -.05, 0, rg); this.rims.push({ g: rg, a: 0, v: 0, s });
      this.nets.push(new Net(h, nm, s));
    }
  }
  netHit(x, power) { const n = this.nets[x > 0 ? 1 : 0]; n.wake = 3; for (let i = 0; i < n.N; i++) for (let k = 1; k < n.R; k++) n.o[(k * n.N + i) * 3 + 1] -= Math.min(power, 6) * .004 * (k / n.R); }
  rimHit(x, power) { const r = this.rims[x > 0 ? 1 : 0]; r.v += Math.min(power, 9) * .16; this.nets[x > 0 ? 1 : 0].wake = 2; }

  // -------------------------------------------------------------- scoreboards
  boards() {
    this.sb = canvas(1024, 400, () => {}); this.sbT = tex(this.sb); this.sc = canvas(256, 192, () => {}); this.scT = tex(this.sc); const m = new THREE.MeshBasicMaterial({ map: this.sbT, color: lin(1.5, 1.5, 1.5) }), c = new THREE.MeshBasicMaterial({ map: this.scT, color: lin(1.6, 1.6, 1.6) }), fr = new THREE.MeshBasicMaterial({ color: lin(.02, .022, .028) });
    for (const s of [-1, 1]) { const b = new THREE.Group(); b.position.set(s * 19.86, 6.35, 0); b.rotation.y = -s * Math.PI / 2; b.add(new THREE.Mesh(new THREE.BoxGeometry(6.3, 2.62, .16), fr)); const f = new THREE.Mesh(new THREE.PlaneGeometry(6.1, 2.4), m); f.position.z = .085; b.add(f); this.group.add(b); const k = new THREE.Group(); k.position.set(s * 12.95, 4.32, 0); k.rotation.y = -s * Math.PI / 2; k.add(new THREE.Mesh(new THREE.BoxGeometry(.66, .52, .10), fr)); const kf = new THREE.Mesh(new THREE.PlaneGeometry(.6, .45), c); kf.position.z = .055; k.add(kf); this.group.add(k); }
    this.score({ a: 0, b: 0, clock: '10:00', tag: 'OPEN GYM', shot: 24 });
  }
  score({ a, b, clock, tag, shot }) {
    const key = `${a}|${b}|${clock}|${tag}`; if (key !== this.sbK) { this.sbK = key; const g = this.sb.getContext('2d'); g.fillStyle = '#07090c'; g.fillRect(0, 0, 1024, 400); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#e9e7df'; g.font = `700 54px ${FONT}`; g.fillText('HOME', 168, 60); g.fillText('AWAY', 856, 60); g.font = `600 44px ${FONT}`; g.fillStyle = '#ffcf33'; g.fillText(tag, 512, 318); const p = v => String(v).padStart(2, ' '); digits(g, p(a), 62, 120, 190, '#ff5b3a', 'rgba(255,90,60,.07)'); digits(g, p(b), 748, 120, 190, '#ff5b3a', 'rgba(255,90,60,.07)'); const w = clock.length * 78 - 50; digits(g, clock, 512 - w / 2 - 6, 100, 132, '#ffd45c', 'rgba(255,212,92,.07)'); this.sbT.needsUpdate = true; }
    if (shot !== this.scK) { this.scK = shot; const g = this.sc.getContext('2d'); g.fillStyle = '#07090c'; g.fillRect(0, 0, 256, 192); digits(g, String(shot).padStart(2, ' '), 44, 28, 136, shot <= 5 ? '#ff4433' : '#ffb63a', 'rgba(255,180,60,.07)'); this.scT.needsUpdate = true; }
  }
  banners() {
    const T = [['#0e3d4a', '#f4f1e8', 'OWN YOUR GAME', 'STREET SPORTS ONLINE'], ['#c8401c', '#fff6e8', 'RUN IT BACK', 'EVERY COURT IS HOME'], ['#e5b32a', '#15161a', 'PLAY TOGETHER', 'REAL PEOPLE. REAL GAMES.'], ['#15161a', '#ffcf33', 'NO EXCUSES', 'HOOPS + FOOTBALL']], c = canvas(1024, 1024, g => T.forEach(([b, f, t, s], i) => { g.save(); g.translate(0, i * 256); g.fillStyle = b; g.fillRect(0, 0, 1024, 256); g.fillStyle = f; g.globalAlpha = .12; g.beginPath(); g.moveTo(700, 0); g.lineTo(1024, 0); g.lineTo(1024, 256); g.lineTo(560, 256); g.fill(); g.globalAlpha = 1; g.textBaseline = 'middle'; g.font = `800 150px ${FONT}`; g.fillText(t, 44, 112, 936); g.font = `600 44px ${FONT}`; g.fillText(s, 50, 212); g.restore(); })), t = tex(c, { aniso: 8 }), m = new THREE.MeshBasicMaterial({ map: t, color: lin(.62, .62, .62) }); const pos = [], uv = [], ix = [];
    [[-15, 0], [-5, 1], [5, 2], [15, 3]].forEach(([x, i]) => { const w = 3.6, y0 = 3.05, y1 = 4.45, z = GYM.z0 + .05, o = pos.length / 3; pos.push(x - w / 1.3, y0, z, x + w / 1.3, y0, z, x + w / 1.3, y1, z, x - w / 1.3, y1, z); const v = 1 - i / 4; uv.push(0, v - .25, 1, v - .25, 1, v, 0, v); ix.push(o, o + 1, o + 2, o, o + 2, o + 3); });
    for (const [x, i] of [[-12, 2], [12, 0]]) { const w = 2.8, y0 = 3.05, y1 = 4.42, z = GYM.z1 - .05, o = pos.length / 3; pos.push(x + w, y0, z, x - w, y0, z, x - w, y1, z, x + w, y1, z); const v = 1 - i / 4; uv.push(0, v - .25, 1, v - .25, 1, v, 0, v); ix.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); this.group.add(new THREE.Mesh(g, m));
  }
  racks() { this.rackSlots = []; for (const x of [-13.4, 13.4]) for (const y of [.35, .75, 1.15]) for (let i = 0; i < 6; i++) this.rackSlots.push([x - .625 + i * .25, y + .137, 12.53]); }
  addRackBalls(geo, mat) { const m = new THREE.InstancedMesh(geo, mat, this.rackSlots.length), q = new THREE.Quaternion(), r = rng(9), M = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1); this.rackSlots.forEach((p, i) => m.setMatrixAt(i, M.compose(new THREE.Vector3(...p), q.setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)), one))); this.group.add(m); }

  update(dt, balls) {
    this.time.value += dt; this.hype.value = Math.max(0, this.hype.value - dt * .35); for (const r of this.rims) { r.v += (-r.a * 420 - r.v * 9) * dt; r.a += r.v * dt; r.g.rotation.z = -r.a * .06; r.g.position.y = COURT.rimY - r.a * .012; }
    for (const n of this.nets) { let b = null; for (const q of balls) if (q.y > 2.3 && q.y < 3.2 && Math.hypot(q.x - n.x, q.z) < .6) b = q; if (b) n.wake = 2.5; if (n.wake > 0) { n.wake -= dt; n.step(Math.min(dt, 1 / 30), b); } }
  }

  // -------------------------------------------------------------- mirror pass
  reflect(renderer, scene, camera, hide) {
    if (!this.q.refl || camera.position.y < .05) { this.refl.on.value = 0; return; }
    const sz = renderer.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(64, sz.x * this.q.refl | 0), h = Math.max(64, sz.y * this.q.refl | 0); if (!this.rt) this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    const v = this.vcam ??= new THREE.PerspectiveCamera(), p = camera.position, d = camera.getWorldDirection(new THREE.Vector3()), up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion); v.position.set(p.x, -p.y, p.z); v.up.set(up.x, -up.y, up.z); v.lookAt(p.x + d.x, -p.y - d.y, p.z + d.z); v.updateMatrixWorld(); v.projectionMatrix.copy(camera.projectionMatrix); v.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    this.refl.mat.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse); const vis = hide.map(o => o.visible); hide.forEach(o => o.visible = false); this.floorMesh.visible = false; const t = renderer.getRenderTarget(), au = renderer.shadowMap.autoUpdate, tm = renderer.toneMapping; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.NoToneMapping; renderer.setRenderTarget(this.rt); renderer.render(scene, v); renderer.setRenderTarget(t); renderer.shadowMap.autoUpdate = au; renderer.toneMapping = tm; this.floorMesh.visible = true; hide.forEach((o, i) => o.visible = vis[i]); this.refl.tex.value = this.rt.texture; this.refl.on.value = 1;
  }
}

/** Verlet basketball net: 12 strands, 6 rings, drawn as one alpha-tested sleeve. */
class Net {
  constructor(parent, mat, s) {
    this.x = s * COURT.rimX; this.s = s; const N = this.N = 12, R = this.R = 6; this.wake = 1; const p = this.p = new Float32Array(N * R * 3); for (let k = 0; k < R; k++) for (let i = 0; i < N; i++) { const a = (i + (k & 1) * .0) / N * Math.PI * 2, r = COURT.rimR * [1, .86, .74, .66, .62, .64][k]; p.set([Math.cos(a) * r, COURT.rimY - k * .088, Math.sin(a) * r], (k * N + i) * 3); }
    this.o = p.slice(); this.rest = p.slice(); this.links = []; const L = (a, b, k = 1) => this.links.push([a, b, Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]) * k]); for (let k = 0; k < R; k++) for (let i = 0; i < N; i++) { const j = (i + 1) % N; if (k) L(k * N + i, k * N + j, 1.02); if (k < R - 1) { L(k * N + i, k * N + N + i); L(k * N + i, k * N + N + j); L(k * N + j, k * N + N + i); } }
    const g = this.g = new THREE.BufferGeometry(), uv = [], ix = []; this.vp = new Float32Array((N + 1) * R * 3); for (let k = 0; k < R; k++) for (let i = 0; i <= N; i++) uv.push(i / 4, 1 - k * .30); for (let k = 0; k < R - 1; k++) for (let i = 0; i < N; i++) { const a = k * (N + 1) + i, b = a + N + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); } g.setAttribute('position', new THREE.BufferAttribute(this.vp, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); this.write(); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2.8, 0), .6); const m = new THREE.Mesh(g, mat); m.castShadow = true; m.frustumCulled = true; parent.add(m);
  }
  write() { const { N, R, vp, p } = this; for (let k = 0; k < R; k++) for (let i = 0; i <= N; i++) { const a = (k * N + i % N) * 3, b = (k * (N + 1) + i) * 3; vp[b] = p[a]; vp[b + 1] = p[a + 1]; vp[b + 2] = p[a + 2]; } this.g.attributes.position.needsUpdate = true; this.g.computeVertexNormals(); }
  step(dt, ball) {
    const { N, p, o, links } = this, damp = .985, br = .135; for (let i = N * 3; i < p.length; i += 3) for (let c = 0; c < 3; c++) { const v = (p[i + c] - o[i + c]) * damp; o[i + c] = p[i + c]; p[i + c] += v + (c === 1 ? -9.8 * dt * dt : 0) + (this.rest[i + c] - p[i + c]) * .015; }
    for (let it = 0; it < 5; it++) { for (const [a, b, l] of links) { const i = a * 3, j = b * 3, dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2], d = Math.hypot(dx, dy, dz) || 1e-6, k = (d - l) / d * (d > l ? .5 : .12), fa = a < N ? 0 : b < N ? 2 : 1, fb = b < N ? 0 : a < N ? 2 : 1; p[i] += dx * k * fa; p[i + 1] += dy * k * fa; p[i + 2] += dz * k * fa; p[j] -= dx * k * fb; p[j + 1] -= dy * k * fb; p[j + 2] -= dz * k * fb; }
      if (ball) { const bx = (ball.x - this.x) * this.s, by = ball.y, bz = ball.z; for (let i = N * 3; i < p.length; i += 3) { const dx = p[i] - bx, dy = p[i + 1] - by, dz = p[i + 2] - bz, d = Math.hypot(dx, dy, dz); if (d < br && d > 1e-5) { const h = Math.hypot(dx, dz) || 1e-5, w = Math.sqrt(Math.max(0, br * br - dy * dy)); p[i] = bx + dx / h * w; p[i + 2] = bz + dz / h * w; } } } }
    this.write();
  }
}
