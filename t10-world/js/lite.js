// The phone renderer: the same world with a fraction of the work. Small shaders, light worked out once and reused, few draw calls.
import { THREE, V3, pull } from './util.js';
import { U } from './mat.js';
import { PACK, FORM, squeeze } from './pack.js';
export const LITE = { on: false, r: null };
// ------------------------------------------------------------------ work that is spread over many frames
export const jobs = {
  q: [], add(gen, near = 0) { const j = { gen, near, p: null }; j.p = new Promise(f => { j.f = f; }); this.q.push(j); return j; },
  /** works for at most `ms` milliseconds */
  run(ms) { const t0 = performance.now(); while (this.q.length) { let b = this.q[0]; for (const j of this.q) if (j.near < b.near) b = j; do { let r; try { r = b.gen.next(); } catch (e) { console.error('job', e); r = { done: true }; } if (r.done) { this.q.splice(this.q.indexOf(b), 1); b.f(r.value); break; } if (performance.now() - t0 > ms) return; } while (true); if (performance.now() - t0 > ms) return; } },
  /** finishes one job right now */
  finish(j) { if (!this.q.includes(j)) return; let r; do r = j.gen.next(); while (!r.done); this.q.splice(this.q.indexOf(j), 1); j.f(r.value); },
};
// ------------------------------------------------------------------ pictures made on the graphics chip
/** lets the screen and the fingers have a turn */
export const nap = () => new Promise(f => { let d = 0; const g = () => { if (!d) { d = 1; f(); } }; requestAnimationFrame(() => setTimeout(g, 0)); setTimeout(g, 60); });
const breathe = () => globalThis.scheduler?.yield ? scheduler.yield() : new Promise(f => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); f(); }; c.port2.postMessage(0); });
/** does long work (a generator) in small bites, so that a tap or the picture never has to wait for it. it may hand out promises to wait for */
export async function bites(g, ms = 9) {
  if (typeof g?.next !== 'function') return g; let t = performance.now(), n = t; for (;;) { const q = g.next(); if (q.done) return q.value; if (q.value?.then) { await q.value; n = t = performance.now(); continue; } const k = performance.now(); if (k - t < ms) continue; if (k - n > 50) { await nap(); n = performance.now(); } else await breathe(); t = performance.now(); }
}
const FSV = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
let quad = null; const qs = new THREE.Scene(), qc = new THREE.Camera();
export const pass = (frag, uniforms = {}, o = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: FSV, fragmentShader: frag, depthTest: false, depthWrite: false, toneMapped: false, ...o });
/** draws a full-screen picture into a target; clears only what it draws */
export function blit(mat, rt) { const r = LITE.r; if (!quad) { quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; qs.add(quad); qs.matrixWorldAutoUpdate = false; } const o = r.getRenderTarget(), a = r.autoClear; r.autoClear = false; quad.material = mat; r.setRenderTarget(rt); r.render(qs, qc); r.setRenderTarget(o); r.autoClear = a; }
/** tells three.js about a texture made by hand */
export function wrap(gt, layered) { const t = layered ? new THREE.DataArrayTexture() : new THREE.Texture(); LITE.r.properties.get(t).__webglTexture = gt; return t; }
/** several pictures of one size in one texture. paths may hold null for later */
export async function layers(paths, size, srgb, aniso = 2) {
  const r = LITE.r, gl = r.getContext(), t = gl.createTexture(), T = gl.TEXTURE_2D_ARRAY; r.state.bindTexture(T, t); const pk = PACK.on && srgb, lv = Math.log2(size) + 1; gl.texStorage3D(T, lv, pk ? FORM(false) : srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, size, size, paths.length); gl.texParameteri(T, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl.REPEAT); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const ex = r.extensions.get('EXT_texture_filter_anisotropic'); if (ex && aniso > 1) gl.texParameterf(T, ex.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(aniso, r.capabilities.getMaxAnisotropy()));
  await Promise.all(paths.map(async (p, i) => { if (!p) return; const b = await pull(p, 'blob'), make = () => createImageBitmap(b, { resizeWidth: size, resizeHeight: size, resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); if (pk) { const L = await squeeze(r, make, size, size, lv, false); r.state.bindTexture(T, t); L.forEach((d, l) => gl.compressedTexSubImage3D(T, l, 0, 0, i, size >> l, size >> l, 1, FORM(false), d)); return; } const im = await make(); r.state.bindTexture(T, t); plain(gl); gl.texSubImage3D(T, 0, 0, 0, i, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, im); im.close?.(); })); r.state.bindTexture(T, t); if (!pk) gl.generateMipmap(T); return wrap(t, true);
}
export const plain = gl => { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); };
/** a depth-only map with hardware shadow filtering */
export function depthMap(size, compare = true) {
  const r = LITE.r, gl = r.getContext(), T = gl.TEXTURE_2D, t = gl.createTexture(); r.state.bindTexture(T, t); gl.texStorage2D(T, 1, gl.DEPTH_COMPONENT16, size, size); const f = compare ? gl.LINEAR : gl.NEAREST; gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, f); gl.texParameteri(T, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (compare) { gl.texParameteri(T, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(T, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); }
  const fb = gl.createFramebuffer(); r.state.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, T, t, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); r.state.bindFramebuffer(gl.FRAMEBUFFER, null); const rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false }); r.properties.get(rt).__webglFramebuffer = fb; rt.map = wrap(t); return rt;
}
/** tiling noise, 64 units wide. r: soft clouds (what fb() used to work out), g: single octave, b: other clouds */
function noise() {
  const rt = new THREE.WebGLRenderTarget(512, 512, { type: THREE.UnsignedInt2101010RevType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 2 }); const m = pass(`varying vec2 vUv; float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);} float vn(vec2 p,float w,float s){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
   #define H(a,b) h(mod(i+vec2(a,b),w)+s)
   return mix(mix(H(0,0),H(1,0),f.x),mix(H(0,1),H(1,1),f.x),f.y);} float fb(vec2 p,float s){return vn(p,64.,s)*.5+vn(p*2.+7.,128.,s)*.25+vn(p*4.+3.,256.,s)*.125+vn(p*8.,512.,s)*.0625;}
   void main(){ vec2 p=vUv*64.; gl_FragColor=vec4(fb(p,0.),vn(p,64.,0.),fb(p,71.),1.); }`); blit(m, rt); m.dispose(); return rt.texture;
}
export function start(renderer) {
  LITE.r = renderer; LITE.on = true; const c = () => ({ value: new THREE.Vector3() }), m = () => ({ value: new THREE.Matrix4() }); Object.assign(U, { uNz: { value: noise() }, uVP: m(), uSM0: m(), uSM1: m(), uSM2: m(), uS0: { value: null }, uS1: { value: null }, uS2: { value: null }, uSunK: { value: 0 }, uSq: { value: new THREE.Vector3(0, 2048, 1024) }, uAO: { value: null }, uAOb: { value: new THREE.Vector4(0, 0, 0, 0) }, uRef: { value: null }, uGrd: c(), uAm0: c(), uAmX: c(), uAmY: c(), uAmZ: c(), uLn: { value: 0 }, uTc: { value: new THREE.Vector4(0, 0, 58, 63) } });
}
// ------------------------------------------------------------------ the shader every surface shares
export const HEAD = `
uniform float uTime,uWet,uSnow,uNight,uFogDen,uSeason,uSunK; uniform int uLn; uniform sampler2D uNz,uLampMap,uAO,uRef; uniform highp sampler2DShadow uS0,uS1,uS2; uniform float uShw; uniform vec3 uSq; uniform vec4 uLampBox,uAOb,uDL[4],uDC[4]; uniform vec3 uLampCol,uFogCol,uFogSun,uSunDir,uSunCol,uGrd,uAm0,uAmX,uAmY,uAmZ,uDD[4]; uniform vec2 uLampH;
precision highp sampler2DArray;
varying vec3 vW; varying vec3 vWN; varying vec3 vS0; varying vec3 vS1; varying vec3 vS2;
#if defined(CUT_)||!defined(STATIC_)
uniform vec4 uIn0,uIn1;
#endif
#ifdef STATIC_
#define vIn_ 0.
#else
varying float vIn_; uniform vec3 uInC;
#endif
struct RL_{ vec3 directDiffuse; }; RL_ reflectedLight; float gWet=0.,gSnow=0.,gPud=0.;
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
#define fb(p) texture2D(uNz,(p)*.015625).r
#define vn(p) texture2D(uNz,(p)*.015625).g
/* soft edge without steps: nine points of the map, read with four looks */
float soft_(highp sampler2DShadow m,highp vec3 c,float sz){ highp vec2 u=c.xy*sz,b=floor(u+.5); vec2 s=u+.5-b; b-=.5; vec2 w0=3.-2.*s,w1=1.+2.*s,p0=(2.-s)/w0-1.,p1=s/w1+1.; float q=1./sz; return (w0.x*w0.y*texture(m,vec3((b+p0)*q,c.z))+w1.x*w0.y*texture(m,vec3((b+vec2(p1.x,p0.y))*q,c.z))+w0.x*w1.y*texture(m,vec3((b+vec2(p0.x,p1.y))*q,c.z))+w1.x*w1.y*texture(m,vec3((b+p1)*q,c.z)))*.0625; }
float sun_(float ds){ vec2 a=abs(vS0.xy-.5); float s=1.; if(ds<uSq.x&&max(a.x,a.y)<.49){ s=soft_(uS0,vS0,uSq.y); a=abs(vS2.xy-.5); if(max(a.x,a.y)<.49) s=min(s,soft_(uS2,vS2,uSq.z)); return max(0.,1.-(1.-s)*uShw); } if(max(a.x,a.y)<.494) s=texture(uS0,vS0+vec3(.00021,.00012,0.))*.5+texture(uS0,vS0-vec3(.00012,.00021,0.))*.5; else { a=abs(vS1.xy-.5); if(max(a.x,a.y)<.495) s=texture(uS1,vS1); } a=abs(vS2.xy-.5); if(max(a.x,a.y)<.49) s=min(s,texture(uS2,vS2)); return max(0.,1.-(1.-s)*uShw); }
#ifndef AOK
#define AOK vec2(.17,0.)
#endif
float ao_(vec3 N){ vec2 q=(vW.xz+N.xz*.55-uAOb.xy)*uAOb.z; vec2 e=abs(q-.5); vec2 a=texture2D(uAO,q).rg; return mix(.84,mix(max(a.r,AOK.y),1.,clamp((vW.y-(a.g*64.-32.+uAOb.w))*AOK.x,0.,1.)),smoothstep(.5,.43,max(e.x,e.y))); }
vec3 amb_(vec3 n){ return max(uAm0+uAmX*n.x+uAmY*n.y+uAmZ*n.z,vec3(0.)); }
vec3 sky_(vec3 r,float ro){ float h=abs(r.y); vec3 c=textureLod(uRef,r.xz/(1.+h)*.485+.5,max(ro*6.5,2.3-h*9.)).rgb; /* near the horizon the picture is flat: softer there, no stripes */ return mix(uGrd,c,smoothstep(-.10,.06,r.y))*mix(mix(.72,.30,min(ro*2.2,1.)),1.,smoothstep(-.12,.34,r.y)); }
vec3 lamp_(vec3 N){ vec4 s=texture2D(uLampMap,(vW.xz-uLampBox.xy)/uLampBox.zw); if(s.r<.003) return vec3(0.); float I=min(s.r,1.),k=smoothstep(-2.,3.5,s.g/s.r-vW.y); vec3 L=normalize(vec3(s.b/s.r,.55,s.a/s.r)); return uLampCol*((I*.55+.45)*I*k*(max(dot(N,L),0.)*.85+.15)*uNight); }
vec3 glow_(vec3 N){ vec3 o=vec3(0.); for(int i=0;i<4;i++){ if(i>=uLn) break; vec3 L=uDL[i].xyz-vW; float r=uDL[i].w,d2=dot(L,L); if(d2>r*r) continue; float d=sqrt(d2)+1e-4; L/=d; float f=1.-d2/(r*r); f*=f/(1.+d2*.10); if(uDC[i].w>-1.5) f*=smoothstep(uDC[i].w,mix(uDC[i].w,1.,.55),dot(-L,uDD[i]))*3.4; o+=uDC[i].rgb*(f*(max(dot(N,L),0.)*.88+.12)); } return o; }
/** all light on one spot: sun with shadow, sky with ambient shade, street lamps, moving lights, reflections, haze */
#ifdef ROOM_
vec3 light_(vec3 dc,vec3 N,vec3 V,float dist,float ro,float me,vec3 em){ if(uLn>0) em+=dc*(1.-me)*glow_(N); return em; }
#else
vec3 light_(vec3 dc,vec3 N,vec3 V,float dist,float ro,float me,vec3 em){
{ /* no paint and no leaf in the world is as loud as a colour on a screen */ float q=max(dc.r,max(dc.g,dc.b))-min(dc.r,min(dc.g,dc.b)); dc=mix(vec3(dot(dc,vec3(.3,.59,.11))),dc,1./(1.+q*.85)); }
#ifndef STATIC_
 if(vIn_>.98){ vec3 o=reflectedLight.directDiffuse+dc*(1.-me*.6)*uInC*(.84+.24*N.y)+em; if(uLn>0) o+=dc*(1.-me)*glow_(N); if(ro<.66||me>.1){ float f=1.-max(dot(N,V),0.); f*=f; f*=f; o+=mix(vec3(.04),dc,me)*uInC*(1.-ro)*(.7+.6*reflect(-V,N).y)+uInC*f*.12*(1.-ro); } return o; }
#endif
 float nl=dot(N,uSunDir),sh=0.; if(nl>0.&&uSunK>.01) sh=sun_(dist); float ao=ao_(N); vec3 A=amb_(N)*ao,dd=dc*(1.-me);
#ifndef STATIC_
 sh*=1.-vIn_; A=mix(A,uInC*(.84+.24*N.y),vIn_); ao*=1.-vIn_*.8;
#endif
 vec3 o=reflectedLight.directDiffuse+dd*(uSunCol*(.3183*max(nl,0.)*sh)+A);
 if(uNight>.01) o+=dd*lamp_(N)*(1.-vIn_); if(uLn>0) o+=dd*glow_(N);
 if(ro<.66||me>.1){ vec3 F0=mix(vec3(.04),dc,me); float nv=max(dot(N,V),0.); vec4 r=ro*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04); float a4=min(r.x*r.x,exp2(-9.28*nv))*r.x+r.y; vec2 ab=vec2(-1.04,1.04)*a4+r.zw; vec3 S=F0*ab.x+ab.y; o+=sky_(reflect(-V,N),ro)*S*(ao*.6+.4);
  if(sh>0.){ vec3 H=normalize(V+uSunDir); float nh=max(dot(N,H),0.),vh=max(dot(V,H),.1),a2=ro*ro; a2=max(a2*a2,.0004); float q=nh*nh*(a2-1.)+1.; o+=uSunCol*F0*min(a2/(12.566*q*q*vh*vh*(ro+.5)),60.)*max(nl,0.)*sh; }
  if(uNight>.01&&gWet>.05&&N.y>.8){ vec4 s=texture2D(uLampMap,(vW.xz-uLampBox.xy)/uLampBox.zw); if(s.r>.003){ float q=max(dot(reflect(-V,N),normalize(vec3(s.b/s.r,.55,s.a/s.r))),0.); q*=q; q*=q; q*=q; o+=uLampCol*(min(s.r,1.)*uNight)*S*(q*q*5.+.10); } } } else o+=A*.035;
 o+=em; float f=dist*uFogDen; f=1.-exp(-f*exp(-max(vW.y-10.,0.)*.004)-f*f*.3025-.085*(1.-exp(-dist*.0028))); vec3 fc=uFogCol; if(uSunK>.01){ float m=max(-dot(V,uSunDir),0.); m*=m; fc=mix(fc,uFogSun,m*m*m*.6); } return mix(o,fc,clamp(f,0.,1.)); }
#endif
`;
export const VHEAD = `
varying vec3 vW; varying vec3 vWN; varying vec3 vS0; varying vec3 vS1; varying vec3 vS2; uniform mat4 uVP,uSM0,uSM1,uSM2; uniform float uTime,uWind,uShake; uniform vec3 uSunDir; float off_=0.;
#ifndef STATIC_
varying float vIn_; uniform vec4 uIn0,uIn1;
#endif
void out_(vec4 w,vec3 n){ vW=w.xyz; vWN=n;
#ifndef STATIC_
 { vec2 q_=vW.xz-uIn0.xy; q_=uIn1.xy-abs(vec2(q_.x*uIn0.z-q_.y*uIn0.w,q_.x*uIn0.w+q_.y*uIn0.z)); vIn_=uIn1.x>0.&&vW.y>uIn1.z&&vW.y<uIn1.w?clamp(min(q_.x,q_.y)*4.-.2,0.,1.):0.; }
#endif
 vec4 b=vec4(w.xyz+n*.05+uSunDir*off_,1.); vS0=(uSM0*b).xyz; b.xyz+=n*.14; vS1=(uSM1*b).xyz; b.xyz=w.xyz+n*.026; vS2=(uSM2*b).xyz; gl_Position=uVP*w; }
`;
/** how rough a surface is, in meters between its dark and bright spots: mortar lines, stones and boards catch the light by themselves */
const REL = { wall: .016, ground: .011, terr: .008, front: .012, roof: .014, trim: .006, clut: .006, room: .006, thing: .004, glb: .004, pole: .008, folk: .0028, folkH: .0028, c: .008, d: .008, w: .008, y: .008, g: .008 };
export function shaders(o, snow, wet, EDIT) {
  const rel = o.rel ?? REL[o.key];
  const vs = VHEAD + `varying vec3 vE;
#ifdef USE_MAP
uniform mat3 mapTransform; varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
varying vec2 vAlUv;
#endif
#if defined(USE_COLOR_ALPHA)
varying vec4 vColor;
#elif defined(USE_COLOR)||defined(USE_INSTANCING_COLOR)
varying vec3 vColor;
#endif
#include <skinning_pars_vertex>
${o.vhead || ''}
void main(){ vec3 transformed=position; vE=position; vec3 objectNormal=normal; ${o.vnormal || ''}
#ifdef USE_MAP
 vMapUv=(mapTransform*vec3(MAP_UV,1.)).xy;
#endif
#ifdef USE_ALPHAMAP
 vAlUv=ALPHAMAP_UV;
#endif
#if defined(USE_COLOR_ALPHA)
 vColor=color;
#elif defined(USE_COLOR)||defined(USE_INSTANCING_COLOR)
 vColor=vec3(1.);
#ifdef USE_COLOR
 vColor*=color;
#endif
#ifdef USE_INSTANCING_COLOR
 vColor*=instanceColor;
#endif
#endif
${o.vpos || ''}
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <skinning_vertex>
 vec4 wp_=vec4(transformed,1.); vec3 wn_=objectNormal;
#ifdef USE_INSTANCING
 wp_=instanceMatrix*wp_; wn_=mat3(instanceMatrix)*wn_;
#endif
#ifndef STATIC_
 wp_=modelMatrix*wp_; wn_=mat3(modelMatrix)*wn_;
#endif
 wn_=normalize(wn_+vec3(0.,1e-6,0.)); out_(wp_,wn_); ${o.vend || ''} }`;
  const fs = (o.aok ? `#define AOK vec2(${o.aok})
` : '') + HEAD + `
uniform vec3 diffuse,emissive; uniform float opacity,roughness,metalness;
#define viewMatrix mat4(1.)
#ifdef USE_MAP
uniform sampler2D map; varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
uniform sampler2D alphaMap; varying vec2 vAlUv;
#endif
#ifdef USE_ROUGHNESSMAP
uniform sampler2D roughnessMap;
#endif
#ifdef USE_METALNESSMAP
uniform sampler2D metalnessMap;
#endif
#ifdef USE_ALPHATEST
uniform float alphaTest;
#endif
#if defined(USE_COLOR_ALPHA)
varying vec4 vColor;
#elif defined(USE_COLOR)
varying vec3 vColor;
#endif
${o.noedit ? 'varying vec3 vE;\n#define uEc vec4(1.,1.,1.,0.)\n#define uEm vec4(0.,-1.,-1.,0.)\n' : EDIT}${o.fhead || ''}
void main(){
#ifdef CUT_
 { vec2 q_=vW.xz-uIn0.xy; q_=uIn1.xy-abs(vec2(q_.x*uIn0.z-q_.y*uIn0.w,q_.x*uIn0.w+q_.y*uIn0.z)); if(uIn1.x>0.&&min(q_.x,q_.y)>.03&&vW.y>uIn1.z&&vW.y<uIn1.w) discard; }
#endif
 vec4 diffuseColor=vec4(diffuse,opacity); vec3 totalEmissiveRadiance=emissive; reflectedLight.directDiffuse=vec3(0.); float roughnessFactor=roughness,metalnessFactor=metalness; vec3 V_0=cameraPosition-vW; float vDist=length(V_0); V_0/=vDist;
#ifdef USE_MAP
${o.nomap ? '' : 'diffuseColor*=texture2D(map,vMapUv);'}
#endif
${o.fcolor || ''}
#ifdef USE_COLOR
${o.nocolor ? '' : 'diffuseColor.rgb*=vColor.rgb;'}
#endif
#ifdef USE_ALPHAMAP
 diffuseColor.a*=texture2D(alphaMap,vAlUv).g;
#endif
${o.noedit ? '' : 'if(uEc.a>0.||uEm.x>.5||uEm.w>0.) editLook(diffuseColor); diffuseColor.a*=uEo;'}
#ifdef USE_ALPHATEST
#ifdef ALPHA_TO_COVERAGE
 diffuseColor.a=smoothstep(alphaTest,alphaTest+fwidth(diffuseColor.a),diffuseColor.a); if(diffuseColor.a==0.) discard;
#else
 if(diffuseColor.a<alphaTest) discard;
#endif
#endif
#ifdef USE_ROUGHNESSMAP
 roughnessFactor*=texture2D(roughnessMap,vMapUv).g;
#endif
#ifdef USE_METALNESSMAP
 metalnessFactor*=texture2D(metalnessMap,vMapUv).b;
#endif
${o.frough || ''}
${o.noedit ? '' : 'if(uEm.z>=0.) roughnessFactor=uEm.z;'}
 float up_=clamp(vWN.y,0.,1.);
${snow ? `if(uSnow>.002){ vec4 n_=texture2D(uNz,vW.xz*.0141); gSnow=uSnow*(1.-vIn_)*${snow.toFixed(2)}*smoothstep(.45,.8,up_+(n_.r-.45)*.5)*smoothstep(0.,.25,uSnow*1.3-texture2D(uNz,vW.xz*.0036).r*.6); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.9,.96)*(1.-.42*uNight),gSnow); roughnessFactor=mix(roughnessFactor,.85,gSnow); }` : ''}
${wet ? `if(uWet>.002){ gWet=uWet*(1.-vIn_)*${wet.toFixed(2)}*(1.-gSnow); float pud=smoothstep(.52,.60,texture2D(uNz,vW.xz*.0086).r+.035*texture2D(uNz,vW.xz*.061).g+.05*uWet)*step(.97,up_); gPud=pud*gWet*smoothstep(.25,.75,uWet); diffuseColor.rgb*=(1.-.60*gWet*(.45+.55*up_))*(1.-.45*gPud); roughnessFactor=mix(roughnessFactor,mix(.19,.03,pud),gWet*(.35+.65*up_)); }` : ''}
${o.fmetal || ''}
${o.noedit ? '' : 'if(uEm.y>=0.) metalnessFactor=uEm.y;'}
 vec3 normal=normalize(vWN);
#ifdef DOUBLE_SIDED
 if(!gl_FrontFacing) normal=-normal;
#endif
${rel ? `{ float l_=sqrt(max(dot(diffuseColor.rgb,vec3(.3,.59,.11)),0.)),k_=clamp(1.5-vDist*.085,0.,1.)*(1.-gSnow); vec3 a_=dFdx(vW),b_=dFdy(vW); vec2 g_=clamp(vec2(dFdx(l_),dFdy(l_)),-.22,.22); if(k_>0.){ vec3 r_=cross(b_,normal),q_=cross(normal,a_); float d_=dot(a_,r_); vec3 s_=(g_.x*r_+g_.y*q_)*(sign(d_)*${rel.toFixed(4)}*k_)/max(abs(d_),1e-9); float m_=length(s_); normal=normalize(normal-s_*(min(m_,.75)/max(m_,1e-5))); } }` : ''}
${o.fnormal || ''}
${wet ? ' if(gPud>.01){ /* water lies flat, the wind and the rain move it a little */ vec2 w_=texture2D(uNz,vW.xz*.11+uTime*vec2(.013,.021)).rg+texture2D(uNz,vW.zx*.17-uTime*vec2(.019,.011)).gr-1.; normal=normalize(mix(normal,vec3(w_.x*.05,1.,w_.y*.05),min(gPud*1.25,.97))); }' : ''}
${o.femis || ''}
${o.noedit ? '' : 'totalEmissiveRadiance+=eEm_;'}
${o.flight || ''}
 gl_FragColor=vec4(light_(diffuseColor.rgb,normal,V_0,vDist,clamp(roughnessFactor,.03,1.),metalnessFactor,totalEmissiveRadiance),diffuseColor.a);
${o.fshine || ''}
#ifdef OPAQUE
 gl_FragColor.a=1.;
#endif
#include <tonemapping_fragment>
#include <colorspace_fragment>
 { vec3 c_=gl_FragColor.rgb; float y_=dot(c_,vec3(.3,.59,.11)); c_=max(mix(vec3(y_),c_,1.13),0.); c_=min(c_,1.); gl_FragColor.rgb=mix(c_,c_*c_*(3.-2.*c_),.18)*1.03; }
 gl_FragColor.rgb+=(fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583))))-.5)*.006;
}`;
  return { vs, fs };
}
// ------------------------------------------------------------------ one big buffer, many pieces: only what can be seen is drawn, in one call
export const eye = { f: new THREE.Frustum(), p: V3(), d: V3(), n: 0 };
/** where all pieces are and how big, as plain numbers: quick to go through */
const PL = new Float64Array(20), flat = L => { const F = L.F = new Float32Array(L.length * 5); for (let i = 0, j = 0; i < L.length; i++, j += 5) { const q = L[i]; F[j] = q.x; F[j + 1] = q.y; F[j + 2] = q.z; F[j + 3] = q.r; F[j + 4] = q.far ?? -1; } return F; };
export class Ranged extends THREE.Mesh {
  /** parts: [{s: first index, n: count, x, y, z, r: sphere, far?: metres, near?: metres}] in buffer order */
  constructor(geo, mat, parts) { super(geo, mat); this.parts = parts; const n = Math.max(parts.length * 2, 4096); this.isBatchedMesh = true; this._multiDrawInstances = null; this._multiDrawStarts = new Int32Array(n); this._multiDrawCounts = new Int32Array(n); this._multiDrawCount = 0; this._matricesTexture = this._indirectTexture = this._colorsTexture = this.colorTexture = null; this.frustumCulled = false; this.matrixAutoUpdate = false; this.B = geo.index.array.BYTES_PER_ELEMENT; this.tris = 0; }
  put(a, s, n) { const S = this._multiDrawStarts, C = this._multiDrawCounts, b = this.B; if (a && S[a - 1] / b + C[a - 1] === s) { C[a - 1] += n; return a; } if (a >= S.length) return a; S[a] = s * b; C[a] = n; return a + 1; }
  /** can this sphere be seen? */
  see(q, P, p, far) { if (q.off || !q.n) return false; const dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz), e = d - q.r; if (e > (q.far ?? far)) return false; if (e > 0) for (let i = 0; i < 5; i++) { const n = P[i].normal; if (n.x * q.x + n.y * q.y + n.z * q.z + P[i].constant < -q.r) return false; } return true; }
  /** f: frustum, p: where from, far: metres. a part with a list `l` stands for all of them until one changes (mixed) */
  cull(f, p, far = 1e9) {
    let a = 0, t = 0; const P = f.planes, L = this.parts, F = L.F?.length === L.length * 5 ? L.F : flat(L), px = p.x, py = p.y, pz = p.z, n = L.length; for (let i = 0; i < 5; i++) { const q = P[i], v = q.normal; PL[i * 4] = v.x; PL[i * 4 + 1] = v.y; PL[i * 4 + 2] = v.z; PL[i * 4 + 3] = q.constant; }
    next: for (let i = 0, j = 0; i < n; i++, j += 5) {
      const x = F[j], y = F[j + 1], z = F[j + 2], r = F[j + 3], w = F[j + 4], R = (w < 0 ? far : w) + r, dx = x - px, dy = y - py, dz = z - pz, d = dx * dx + dy * dy + dz * dz; if (d > R * R) continue;
      if (d > r * r) for (let k = 0; k < 20; k += 4) if (PL[k] * x + PL[k + 1] * y + PL[k + 2] * z + PL[k + 3] < -r) continue next;
      const q = L[i]; if (q.off || !q.n) continue; if (q.mixed) { for (const k of q.l) if (this.see(k, P, p, far)) { a = this.put(a, k.s, k.n); t += k.n; } } else { a = this.put(a, q.s, q.n); t += q.n; }
    }
    return this.done(a, t);
  }
  /** what the sun sees in one square of its map */
  cast(sh, b, far) { let a = 0, t = 0; const ok = q => !q.off && q.n && sh.has(b, q.x, q.y, q.z, q.r) && Math.hypot(q.x - b.c.x, q.z - b.c.z) < far + q.r; for (const q of this.parts) if (ok(q)) { if (q.mixed) { for (const k of q.l) if (ok(k)) { a = this.put(a, k.s, k.n); t += k.n; } } else { a = this.put(a, q.s, q.n); t += q.n; } } return this.done(a, t); }
  done(a, t) { this._multiDrawCount = a; this.visible = a > 0 && !this.hid; this.tris = t / 3; return this; }
}
/** a big buffer with room for changes: every owner has its own slice, new or grown ones go to the end */
export class Stock {
  /** at: {name: [ArrayType, size, normalized]} */
  constructor(at, mat, nv, ni, group) { this.at = at; const g = this.g = new THREE.BufferGeometry(); for (const k in at) g.setAttribute(k, new THREE.BufferAttribute(new at[k][0](nv * at[k][1]), at[k][1], !!at[k][2])); g.setIndex(new THREE.BufferAttribute(new Uint32Array(ni), 1)); g.boundingSphere = new THREE.Sphere(V3(), 1e5); this.mesh = new Ranged(g, mat, []); this.nv = this.ni = 0; this.slots = new Map(); group.add(this.mesh); this.copies = []; }
  /** another drawing of the same shapes (for shadows) */
  copy(mat) { const m = new Ranged(this.g, mat, this.mesh.parts); this.copies.push(m); return m; }
  write(d, v, i) { const g = this.g; for (const k in this.at) { const a = g.attributes[k], n = this.at[k][1]; a.array.set(d.at[k], v * n); if (a.version) { a.addUpdateRange(v * n, d.nv * n); a.needsUpdate = true; } } const x = g.index, I = x.array; for (let q = 0; q < d.ni; q++) I[i + q] = d.i[q] + v; if (x.version) { x.addUpdateRange(i, d.ni); x.needsUpdate = true; } }
  part(d, i) { return d.sph ? { ...d.sph, s: i, n: d.ni } : sphere(d.at.position, 0, d.nv, { s: i, n: d.ni }); }
  /** the first fill: list of [owner, data], close neighbours together under one key */
  *fill(groups) { for (const l of groups) { yield; const G = { s: this.ni, n: 0, l: [], x: 0, y: 0, z: 0, r: 0 }; for (const [o, d] of l) { if (!d.ni) continue; this.write(d, this.nv, this.ni); const p = this.part(d, this.ni); p.g = G; G.l.push(p); this.slots.set(o, { v: this.nv, nv: d.nv, i: this.ni, ni: d.ni, p }); this.nv += d.nv; this.ni += d.ni; G.n += d.ni; } if (!G.l.length) continue; let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; for (const q of G.l) { x0 = Math.min(x0, q.x - q.r); x1 = Math.max(x1, q.x + q.r); y0 = Math.min(y0, q.y - q.r); y1 = Math.max(y1, q.y + q.r); z0 = Math.min(z0, q.z - q.r); z1 = Math.max(z1, q.z + q.r); } G.x = (x0 + x1) / 2; G.y = (y0 + y1) / 2; G.z = (z0 + z1) / 2; G.r = 0; for (const q of G.l) G.r = Math.max(G.r, Math.hypot(q.x - G.x, q.y - G.y, q.z - G.z) + q.r); this.mesh.parts.push(G); } for (const k in this.at) this.g.attributes[k].needsUpdate = true; this.g.index.needsUpdate = true; }
  /** new shape for one owner (null: not drawn) */
  set(o, d) {
    this.mesh.parts.F = null; let s = this.slots.get(o); if (!d || !d.ni) { if (s) { s.p.off = true; const g = s.p.g; if (g) { g.mixed = true; g.off = g.l.every(q => q.off); } } return; } if (s && s.nv === d.nv && s.ni === d.ni) { this.write(d, s.v, s.i); const p = this.part(d, s.i), g = s.p.g, off = s.p.off; Object.assign(s.p, p, { off: false }); if (g) { if (off) { g.mixed = g.l.some(q => q.off); g.off = false; } const e = Math.hypot(p.x - g.x, p.y - g.y, p.z - g.z) + p.r; if (e > g.r) g.r = e; } return; }
    if (s) { s.p.off = true; if (s.p.g) s.p.g.mixed = true; else this.mesh.parts.splice(this.mesh.parts.indexOf(s.p), 1); } if (this.nv + d.nv > this.g.attributes.position.count || this.ni + d.ni > this.g.index.count) this.grow(d); this.write(d, this.nv, this.ni); const p = this.part(d, this.ni); this.mesh.parts.push(p); this.slots.set(o, { v: this.nv, nv: d.nv, i: this.ni, ni: d.ni, p }); this.nv += d.nv; this.ni += d.ni;
  }
  grow(d) { const o = this.g, g = this.g = new THREE.BufferGeometry(), nv = Math.ceil((this.nv + d.nv) * 1.4), ni = Math.ceil((this.ni + d.ni) * 1.4); for (const k in this.at) { const a = new this.at[k][0](nv * this.at[k][1]); a.set(o.attributes[k].array.subarray(0, this.nv * this.at[k][1])); g.setAttribute(k, new THREE.BufferAttribute(a, this.at[k][1], !!this.at[k][2])); g.attributes[k].needsUpdate = true; } const I = new Uint32Array(ni); I.set(o.index.array.subarray(0, this.ni)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.index.needsUpdate = true; g.boundingSphere = o.boundingSphere; for (const m of [this.mesh, ...this.copies]) { m.geometry = g; const k = m.parts.length + 4096; if (m._multiDrawStarts.length < k) { m._multiDrawStarts = new Int32Array(k); m._multiDrawCounts = new Int32Array(k); } } o.dispose(); }
}
/** sphere around part of a position buffer */
export function sphere(P, a, b, o = {}) { let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; for (let i = a * 3; i < b * 3; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; } o.x = (x0 + x1) / 2; o.y = (y0 + y1) / 2; o.z = (z0 + z1) / 2; o.r = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2; return o; }
