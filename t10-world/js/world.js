// The ground: real streets, sidewalks and hills, plus the river and far shore.
import { THREE, V3, get, tex, clamp, lerp, rng, Geo } from './util.js';
import { patch, std, U } from './mat.js';
const nmap = `vec3 nx_=texture2D(NT,NUV).xyz*2.-1.; `;
/** ground materials use world position for their texture coordinates; n2 packs normal.xy + roughness */
function ground(name, scale, o = {}) {
  const u = { tA: { value: tex(`tex/g_${name}.webp`, { repeat: true }) }, tN: { value: tex(`tex/g_${name}_n.webp`, { repeat: true, srgb: false }) } }; const m = new THREE.MeshStandardMaterial({ color: o.color || 0xffffff, roughness: 1, polygonOffset: !!o.off, polygonOffsetFactor: o.off || 0, polygonOffsetUnits: o.off || 0 });
  return patch(m, { key: 'g' + name + (o.key || ''), uniforms: u, wet: o.wet ?? 1, snow: o.snow ?? 1, vhead: o.vhead, vpos: o.vpos, fhead: 'uniform sampler2D tA,tN; vec3 gN_; float gR_;' + (o.fhead || ''),
    fcolor: `{ vec2 p_=vW.xz/${scale.toFixed(2)}; vec3 a_=texture2D(tA,p_).rgb; vec3 b_=texture2D(tN,p_).rgb; vec2 p2=mat2(.8,.6,-.6,.8)*vW.xz/${(scale * 3.7).toFixed(2)}+.37; a_=mix(a_,texture2D(tA,p2).rgb,.42); gN_=vec3(b_.xy*2.-1.,1.); gR_=b_.z; diffuseColor.rgb*=a_; ${o.fcolor || ''} }`, frough: 'roughnessFactor=gR_;' + (o.frough || ''),
    fnormal: `{ vec3 wn=normalize(vWN); vec3 t_=vec3(gN_.x,0.,-gN_.y)*${(o.bump ?? .7).toFixed(2)}*(1.-gSnow*.7); normal=normalize((viewMatrix*vec4(normalize(wn+t_),0.)).xyz); }`, flight: o.flight, femis: o.femis });
}
export class World {
  async load(tier) {
    this.tier = tier; const [w, gb, fb, hi, ti] = await Promise.all([get('world/world.json', 'json'), get('world/ground.bin'), get('world/far.bin'), get('world/height.png', 'blob'), get('world/type.png', 'blob')]); this.w = w; this.gb = gb; this.far = new Int16Array(fb);
    const px = async b => { const im = await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = new OffscreenCanvas(im.width, im.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); return x.getImageData(0, 0, im.width, im.height).data; };
    const h = await px(hi), n = w.hw * w.hh; this.H = new Float32Array(n); for (let i = 0; i < n; i++) this.H[i] = Math.max(-3, (h[i * 4] * 256 + h[i * 4 + 1]) / 65535 * (w.hmax - w.hmin) + w.hmin); const t = await px(ti); this.T = new Uint8Array(w.tw * w.th); for (let i = 0; i < this.T.length; i++) this.T[i] = t[i * 4]; this.edits = [];
  }
  /** bare height of the land. x east, z south */
  land(x, z) { const w = this.w, u = clamp((x - w.b[0]) / w.step, 0, w.hw - 1.001), v = clamp((-z - w.b[2]) / w.step, 0, w.hh - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, H = this.H, k = j * w.hw + i; return lerp(lerp(H[k], H[k + 1], a), lerp(H[k + w.hw], H[k + w.hw + 1], a), b); }
  type(x, z) { const w = this.w, u = Math.floor((x - w.b[0]) / (w.b[1] - w.b[0]) * w.tw), v = Math.floor((w.b[3] + z) / (w.b[3] - w.b[2]) * w.th); return u < 0 || v < 0 || u >= w.tw || v >= w.th ? 6 : this.T[v * w.tw + u]; }
  /** walkable height */
  height(x, z) { const t = this.type(x, z); return this.land(x, z) + (t === 1 ? 0 : t === 2 ? .15 : t === 3 ? .04 : t === 7 ? .06 : 0); }
  normal(x, z, o = V3()) { const e = .8, a = this.land(x + e, z) - this.land(x - e, z), b = this.land(x, z + e) - this.land(x, z - e); return o.set(-a, 2 * e, -b).normalize(); }
  build(scene) {
    const { w, gb, tier } = this, g = this.group = new THREE.Group(); g.name = 'ground'; scene.add(g);
    const M = this.mats = {
      road: ground('road', 3.4, { color: 0xa8a8ac, bump: .8, fcolor: `float cr=fb(vW.xz*.33+3.); float patch_=smoothstep(.56,.6,fb(floor(vW.xz*.12+fb(vW.xz*.4)*.6)*3.1)); a_*=mix(1.,.74,patch_); float ck=abs(fb(vW.xz*.8)-.47); a_*=1.-.42*smoothstep(.006,.0,ck)*step(.52,cr); a_*=.82+.36*fb(vW.xz*.08); diffuseColor.rgb=a_*vec3(.98,.99,1.04);`, frough: 'roughnessFactor*=.95;' }),
      walk: ground('walk', 1.6, { color: 0xffffff, bump: .55, fcolor: `vec2 jp=vW.xz*mat2(.996,-.087,.087,.996); vec2 jt=abs(fract(jp/1.52)-.5); float jl=smoothstep(.4915,.496,max(jt.x,jt.y)); float sl=h21(floor(jp/1.52)); a_*=(.86+.28*sl)*(1.-.62*jl); a_*=1.-.35*smoothstep(.55,.75,fb(vW.xz*1.3+sl*9.)); float gum=smoothstep(.06,.045,length(fract(jp*1.7+sl)-.5-.3*(vec2(h21(floor(jp*1.7)),h21(floor(jp*1.7)+9.))-.5)))*step(.72,h21(floor(jp*1.7)+3.)); a_*=1.-.5*gum; diffuseColor.rgb=a_*vec3(1.42,1.40,1.35);` }),
      curb: ground('walk', 1.1, { key: 'c', bump: .4, fcolor: 'diffuseColor.rgb=a_*vec3(1.35,1.33,1.28)*(.8+.4*fb(vec2(vW.x+vW.z,vW.y)*2.)); { float s_=fract((vW.x+vW.z*.7)/2.4); diffuseColor.rgb*=1.-.5*smoothstep(.012,.004,abs(s_-.5)); }' }),
      lot: ground('road2', 3.1, { color: 0xb4b2ae, bump: .7, off: 1, fcolor: 'a_*=.78+.5*fb(vW.xz*.15); diffuseColor.rgb=a_*vec3(1.05,1.04,1.02);' }), drive: ground('road2', 2.6, { key: 'd', color: 0xb4b2ae, bump: .7, off: -1, fcolor: 'a_*=.82+.4*fb(vW.xz*.3); diffuseColor.rgb=a_*vec3(1.12,1.1,1.07);' }),
      white: ground('road', 3.4, { key: 'w', bump: .4, off: -3, fcolor: 'float wr=smoothstep(.30,.62,fb(vW.xz*3.1)+.18); if(wr*fb(vW.xz*21.)<.10) discard; diffuseColor.rgb=mix(a_*.9,vec3(.70,.70,.67),.86);', frough: 'roughnessFactor=.6;' }), yellow: ground('road', 3.4, { key: 'y', bump: .4, off: -3, fcolor: 'float wr=smoothstep(.30,.62,fb(vW.xz*3.1)+.2); if(wr*fb(vW.xz*21.)<.10) discard; diffuseColor.rgb=mix(a_*.9,vec3(.78,.50,.08),.86);', frough: 'roughnessFactor=.6;' }),
    };
    const blk = new Map(), BS = tier.hi ? 400 : 600; // neighbouring pieces with the same material are drawn together
    for (const c of w.chunks) for (const [k, [o, nv, ni, big]] of Object.entries(c[2])) {
      const q = new Int16Array(gb.slice(o, o + nv * 6)), p = new Float32Array(nv * 3), n = new Float32Array(nv * 3); let y0 = 1e9, y1 = -1e9; for (let i = 0; i < nv; i++) { p[i * 3] = q[i * 3] / 100; p[i * 3 + 1] = q[i * 3 + 1] / 100; p[i * 3 + 2] = -q[i * 3 + 2] / 100; if (k === 'white' || k === 'yellow') p[i * 3 + 1] = this.land(c[0] + p[i * 3], -c[1] + p[i * 3 + 2]) + .02; y0 = Math.min(y0, p[i * 3 + 1]); y1 = Math.max(y1, p[i * 3 + 1]); }
      const io = o + nv * 6, src = big ? new Uint32Array(gb.slice(io, io + ni * 4)) : new Uint16Array(gb.slice(io, io + ni * 2)), ix = src;
      if (k === 'curb') { const acc = (a, b, d) => { const ux = p[b * 3] - p[a * 3], uy = p[b * 3 + 1] - p[a * 3 + 1], uz = p[b * 3 + 2] - p[a * 3 + 2], vx = p[d * 3] - p[a * 3], vy = p[d * 3 + 1] - p[a * 3 + 1], vz = p[d * 3 + 2] - p[a * 3 + 2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; if (y < -1e-5) { x = -x; y = -y; z = -z; } for (const t of [a, b, d]) { n[t * 3] += x; n[t * 3 + 1] += y; n[t * 3 + 2] += z; } }; for (let i = 0; i < ni; i += 3) acc(ix[i], ix[i + 1], ix[i + 2]); }
      else for (let i = 0; i < nv; i++) { const nn = this.normal(c[0] + p[i * 3], -c[1] + p[i * 3 + 2]); n[i * 3] = nn.x; n[i * 3 + 1] = nn.y; n[i * 3 + 2] = nn.z; }
      const bx = Math.floor(c[0] / BS), bz = Math.floor(-c[1] / BS), key = k + ',' + bx + ',' + bz; let B = blk.get(key); if (!B) blk.set(key, B = { k, x: (bx + .5) * BS, z: (bz + .5) * BS, l: [], nv: 0, ni: 0 }); B.l.push({ p, n, ix, dx: c[0] - B.x, dz: -c[1] - B.z }); B.nv += nv; B.ni += ni;
    }
    for (const B of blk.values()) {
      const p = new Float32Array(B.nv * 3), n = new Float32Array(B.nv * 3), ix = B.nv > 65535 ? new Uint32Array(B.ni) : new Uint16Array(B.ni); let v = 0, i = 0; for (const q of B.l) { n.set(q.n, v * 3); for (let a = 0; a < q.p.length; a += 3) { p[v * 3 + a] = q.p[a] + q.dx; p[v * 3 + a + 1] = q.p[a + 1]; p[v * 3 + a + 2] = q.p[a + 2] + q.dz; } for (let a = 0; a < q.ix.length; a++) ix[i + a] = q.ix[a] + v; v += q.p.length / 3; i += q.ix.length; }
      const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.BufferAttribute(p, 3)); ge.setAttribute('normal', new THREE.BufferAttribute(n, 3)); ge.setIndex(new THREE.BufferAttribute(ix, 1)); ge.computeBoundingSphere(); if (B.k === 'curb') { ge.computeVertexNormals(); M.curb.side = THREE.DoubleSide; }
      const m = new THREE.Mesh(ge, M[B.k]); m.position.set(B.x, 0, B.z); m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix(); m.userData.g = B.k; g.add(m);
    }
    this.terrain(g); this.farLand(g); this.water(g); this.nav();
  }
  terrain(g) {
    const w = this.w, X0 = w.b[0], Z0 = -w.b[3], S = w.b[1] - X0, CH = 160, n = S / CH;
    // ground cover colours: 0 yard 3 lot 5 water 6 green 7 paved
    const tw = w.tw, d = new Uint8Array(tw * w.th * 2); for (let i = 0; i < tw * w.th; i++) { const t = this.T[i]; d[i * 2] = t === 6 ? 255 : t === 0 ? 150 : 0; d[i * 2 + 1] = t === 1 || t === 2 || t === 3 || t === 7 || t === 4 ? 255 : 0; } const mt = new THREE.DataTexture(d, tw, w.th, THREE.RGFormat); mt.magFilter = mt.minFilter = THREE.LinearFilter; mt.needsUpdate = true;
    const u = { tG: { value: tex('tex/g_grass.webp', { repeat: true }) }, tGn: { value: tex('tex/g_grass_n.webp', { repeat: true, srgb: false }) }, tM: { value: tex('tex/g_mud.webp', { repeat: true }) }, tC: { value: tex('tex/g_road2.webp', { repeat: true }) }, tT: { value: mt }, uB: { value: new THREE.Vector4(X0, Z0, S, S) } };
    const m = this.tmat = std({ roughness: 1 }, { key: 'terr', uniforms: u, fhead: 'uniform sampler2D tG,tGn,tM,tC,tT; uniform vec4 uB; vec3 gN_; float gR_;', fcolor: `{ vec2 tuv=(vW.xz-uB.xy)/uB.zw; vec2 t_=texture2D(tT,tuv).rg; vec2 p=vW.xz; vec3 gr=mix(texture2D(tG,p/2.3).rgb,texture2D(tG,mat2(.8,.6,-.6,.8)*p/7.9).rgb,.45); vec3 mu=texture2D(tM,p/2.7).rgb; vec3 co=texture2D(tC,p/3.).rgb*1.1; float n1=fb(p*.11),n2=fb(p*.7+9.); float slope=1.-smoothstep(.80,.95,vWN.y); float bare=smoothstep(.50,.66,n1*.8+n2*.35+slope*.5-(t_.r-.6)*.55);
      gr*=mix(vec3(.62,.80,.40),vec3(1.02,1.02,.62),smoothstep(.3,.7,fb(p*.045+2.)))*1.05; gr=mix(gr,gr.ggg*vec3(1.5,1.05,.45),clamp(uSeason,0.,1.)*.55); gr=mix(gr,dot(gr,vec3(.4,.5,.1))*vec3(1.25,1.1,.8),clamp(uSeason-1.,0.,1.)*.8); vec3 c=mix(gr,mu,bare); float pv=smoothstep(.55,.25,t_.r+n2*.12); c=mix(c,mix(co,mu,.25*n2),pv); gN_=texture2D(tGn,p/2.3).xyz; gR_=.95; diffuseColor.rgb=c; }`, frough: 'roughnessFactor=gR_;', fnormal: '{ vec3 wn=normalize(vWN); normal=normalize((viewMatrix*vec4(normalize(wn+vec3(gN_.x*2.-1.,0.,1.-gN_.y*2.)*.6*(1.-gSnow)),0.)).xyz); }' });
    const under = (x, z) => { let k = 0; for (const [a, b] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) { const t = this.type(x + a, z + b); if (t === 1 || t === 2 || t === 3 || t === 7) k++; } return k; };
    this.tchunks = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const lod = new THREE.LOD(); const cx = X0 + i * CH, cz = Z0 + j * CH; const R = this.tier.hi ? [[2, 0], [8, 260], [20, 640]] : [[4, 0], [10, 200], [32, 520]];
      for (const [st, ds] of R) { const k = CH / st, N = k + 1, p = new Float32Array((N * N + 4 * N) * 3), no = new Float32Array(p.length), ix = []; const nn = V3(); let q = 0; const put = (x, z, y, sk) => { p[q * 3] = x; p[q * 3 + 1] = y - sk; p[q * 3 + 2] = z; this.normal(cx + x, cz + z, nn); no[q * 3] = nn.x; no[q * 3 + 1] = nn.y; no[q * 3 + 2] = nn.z; return q++; };
        const hy = (x, z) => this.land(cx + x, cz + z) - (under(cx + x, cz + z) ? (st < 5 ? .35 : .9) : st < 5 ? .0 : .12); for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) put(a * st, b * st, hy(a * st, b * st), 0); for (let b = 0; b < k; b++) for (let a = 0; a < k; a++) { const v = b * N + a; ix.push(v, v + N, v + 1, v + 1, v + N, v + N + 1); }
        const sk = 1.2 + st * .4; for (const [e, f] of [[a => [a, 0], 0], [a => [a, k], 1], [a => [0, a], 1], [a => [k, a], 0]]) { const s = q; for (let a = 0; a < N; a++) { const [x, z] = e(a); put(x * st, z * st, hy(x * st, z * st), sk); } for (let a = 0; a < k; a++) { const [x, z] = e(a), [x2, z2] = e(a + 1), A = z * N + x, B = z2 * N + x2; f ? ix.push(A, s + a, B, B, s + a, s + a + 1) : ix.push(A, B, s + a, B, s + a + 1, s + a); } }
        const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.BufferAttribute(p, 3)); ge.setAttribute('normal', new THREE.BufferAttribute(no, 3)); ge.setIndex(ix); ge.computeBoundingSphere(); const me = new THREE.Mesh(ge, m); me.receiveShadow = true; me.userData.g = 'terrain'; lod.addLevel(me, ds); }
      lod.position.set(cx, 0, cz); lod.updateMatrix(); lod.matrixAutoUpdate = false; g.add(lod); this.tchunks.push(lod);
    }
  }
  farLand(g) {
    const [x0, st, n] = this.w.far, p = [], c = [], ix = [], w = this.w, col = new THREE.Color(), r = rng(3); const inside = (x, z) => x > w.b[0] + 60 && x < w.b[1] - 60 && z > -w.b[3] + 60 && z < -w.b[2] - 60;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = x0 + i * st, y = x0 + j * st, h = this.far[j * n + i] / 10; p.push(x, inside(x, -y) ? h - 40 : h < 1 ? -4 : h + 6 * (r() * .7 + .3), -y); const t = r(); col.setRGB(.075 + .03 * t, .115 + .04 * t, .045 + .015 * t); if (h < 26 && x > -1500 && t > .45) col.setRGB(.24, .22, .20); c.push(col.r, col.g, col.b); }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; ix.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); } const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); ge.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); ge.setIndex(ix); ge.computeVertexNormals();
    const m = std({ vertexColors: true, roughness: 1 }, { key: 'far', wet: 0, fcolor: `{ float n=fb(vW.xz*.021)+.5*fb(vW.xz*.09); diffuseColor.rgb*=.45+1.1*n; }`, femis: `{ vec2 c=floor(vW.xz/16.); float l=step(.968,h21(c))*step(0.6,diffuseColor.r/max(diffuseColor.g,.001)); vec2 q=fract(vW.xz/16.)-.5; totalEmissiveRadiance+=mix(vec3(1.,.62,.3),vec3(1.,.9,.7),h21(c+7.))*l*smoothstep(.35,.0,length(q))*uNight*1.1; }` }); const me = new THREE.Mesh(ge, m); me.userData.g = 'far'; g.add(me); this.farMesh = me;
  }
  water(g) {
    const m = std({ color: 0x0c1a20, roughness: .08, metalness: 0 }, { key: 'water', snow: 0, wet: 0, fhead: 'float wv(vec2 q,float t){ return fb(q*.35+t*vec2(.21,.13))+fb(q*.9-t*vec2(.17,.22))*.5; }', fnormal: `{ vec2 p=vW.xz; float d=length(vW-cameraPosition); float t=uTime*.6; vec2 e=vec2(.35,0.); float a=wv(p,t),b=wv(p+e.xy,t),c=wv(p+e.yx,t); vec3 wn=normalize(vec3((a-b)*2.4,1.,(a-c)*2.4)*vec3(clamp(120./d,.12,1.),1.,clamp(120./d,.12,1.))); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }` }); const me = new THREE.Mesh(new THREE.PlaneGeometry(26000, 26000).rotateX(-Math.PI / 2), m); me.position.set(0, .6, 0); me.userData.g = 'water'; g.add(me); this.waterMesh = me;
  }
  /** street graph for cars and people */
  nav() {
    const w = this.w, N = this.N = []; for (let i = 0; i < w.nodes.length; i += 2) N.push({ x: w.nodes[i] / 10, z: -w.nodes[i + 1] / 10, e: [] }); this.R = w.roads.map((r, id) => { const [cls, name, hw, one, lanes, ...ids] = r; const R = { id, cls, name, hw: hw / 10, one, lanes, ids, len: 0 }; for (let i = 0; i + 1 < ids.length; i++) { const a = N[ids[i]], b = N[ids[i + 1]], l = Math.hypot(a.x - b.x, a.z - b.z); if (l < .05) continue; R.len += l; a.e.push({ to: ids[i + 1], r: R, l, f: 1 }); b.e.push({ to: ids[i], r: R, l, f: -1 }); } return R; });
    this.cell = 60; this.grid = new Map(); this.R.forEach(R => { for (let i = 0; i + 1 < R.ids.length; i++) { const a = N[R.ids[i]], b = N[R.ids[i + 1]], n = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / 30) + 1; const seen = new Set(); for (let k = 0; k <= n; k++) { const key = Math.floor(lerp(a.x, b.x, k / n) / 60) + ',' + Math.floor(lerp(a.z, b.z, k / n) / 60); if (!seen.has(key)) { seen.add(key); (this.grid.get(key) || this.grid.set(key, []).get(key)).push({ R, a: R.ids[i], b: R.ids[i + 1] }); } } } });
  }
  segsNear(x, z, r = 1) { const o = [], i = Math.floor(x / 60), j = Math.floor(z / 60); for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const l = this.grid.get((i + a) + ',' + (j + b)); if (l) o.push(...l); } return o; }
}
