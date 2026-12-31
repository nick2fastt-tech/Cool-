// One shared look for every surface: street-lamp light, wet streets, snow, haze. All worlds materials go through patch().
import { THREE } from './util.js';
import { LITE, shaders } from './lite.js';
export const LN = { n: 6 };
/** picture layers every surface may use: walls, their bumps, ground */
/** what is behind a pane of glass, worked out from the way you look at it. u, y: where on the wall (metres, y from the floor), q: the way you look (along the wall, up, into the house), kd: 0 somebody's home, 1 goods, 2 office, 3 laundromat, 4 food, 5 barber, far: 0 close .. 1 far, sd: a number of the house */
export const BEHIND = `
vec3 hu_(float h,float s,float v){ return v*mix(vec3(1.),clamp(abs(fract(h+vec3(0.,.667,.333))*6.-3.)-1.,0.,1.),s); }
vec3 rm_(float u,float y,vec3 q,float kd,float far,float sd){ bool hm=kd<.5; float w=hm?3.3:4.7,D=hm?3.7:kd<1.5?5.2:4.3,H=2.8,f=hm?floor(max(y,.01)/3.12):0.; y=clamp(y-f*3.12,.01,2.79); float c=floor(u/w),x=u-c*w,id=h21(vec2(c*1.73+kd*9.,f*3.1+floor(sd))); q.z=max(q.z,.02); q.xy+=vec2(step(abs(q.x),1e-4),step(abs(q.y),1e-4))*2e-4;
 vec3 t3=vec3((q.x>0.?w-x:-x)/q.x,(q.y>0.?H-y:-y)/q.y,D/q.z); float t=min(t3.x,min(t3.y,t3.z)),L; vec3 p=vec3(x,y,0.)+q*t,a; vec2 s=t==t3.z?p.xy:vec2(p.z+7.,p.y); bool fl=t==t3.y&&q.y<=0.,ce=t==t3.y&&q.y>0.;
 if(!hm){ L=mix(.23,.40,uNight)*(.55+.45*exp(-p.z*.25));
  if(ce){ float b=step(abs(fract(p.z/1.7)-.5),.10)*step(abs(p.x-w*.5),.62); return vec3(.60)*L+b*vec3(1.5,1.45,1.35)*(.42+.40*uNight); }
  if(fl){ if(kd>1.5&&kd<2.5) a=vec3(.20,.21,.24); else { vec2 g=floor(p.xz/.4); a=mix(vec3(.50,.48,.44),kd>4.5?vec3(.05):vec3(.30,.29,.28),mod(g.x+g.y,2.)); } }
  else if(kd<1.5){ float r=floor(s.y/.42),wd=.13+.17*h21(vec2(r,id*7.)),k=floor(s.x/wd),sh=fract(s.y/.42),fx=fract(s.x/wd),h=h21(vec2(k,r+floor(id*31.)))*.70; a=hu_(h<.62?h:.08,.80,.5+.4*h21(vec2(k+3.,r))); a=mix(a,vec3(.86,.85,.80),step(.80,h21(vec2(k+5.,r)))); a=mix(a,vec3(.92),step(abs(sh-.38),.10)*step(.5,h21(vec2(k,r+9.)))); a*=smoothstep(0.,.06,fx)*smoothstep(1.,.94,fx)*.5+.5; a=mix(a,vec3(.07),smoothstep(-.03,.0,sh-.55-.38*h21(vec2(k+7.,r)))); a=mix(mix(a,vec3(.55,.54,.52),step(sh,.07)),vec3(.33,.30,.25),far); if(s.y>2.1) a=vec3(.60,.57,.50); }
  else if(kd<2.5){ a=mix(vec3(.62,.60,.54),vec3(.50,.56,.60),step(.5,id)); vec2 g=vec2(fract(s.x/1.3)-.5,s.y-1.7); if(abs(g.x)<.28&&abs(g.y)<.36) a=mix(vec3(.10),hu_(h21(vec2(floor(s.x/1.3),id))*.7,.35,.75),step(abs(g.x),.25)*step(abs(g.y),.33)); if(s.y<1.02) a=mix(vec3(.30,.18,.10),vec3(.42,.27,.16),step(.04,fract(s.x/.9))); if(abs(s.y-1.04)<.03) a=vec3(.70,.68,.64); }
  else if(kd<3.5){ a=vec3(.52,.66,.68); if(s.y<2.05){ vec2 g=vec2(fract(s.x/.74)-.5,fract(s.y/1.02)-.44)*vec2(.74,1.02); float e=length(g); a=vec3(.84,.85,.86)*(1.-.5*step(.345,abs(g.x))); a=mix(a,vec3(.55,.57,.60),smoothstep(.29,.28,e)); a=mix(a,mix(vec3(.05,.07,.10),hu_(h21(floor(s/vec2(.74,1.02))),.5,.4),step(g.y,-.05+.1*sin(g.x*20.))*step(.35,h21(floor(s/vec2(.74,1.02))+3.))),smoothstep(.235,.225,e)); a=mix(a,vec3(.14,.34,.62),step(.44,g.y)); a=mix(a,vec3(.60,.64,.67),far); } }
  else if(kd<4.5){ a=mix(vec3(.62,.30,.18),vec3(.66,.52,.34),step(.5,id)); if(s.y>1.95&&s.y<2.62){ float k=floor(s.x/1.15),m=fract(s.x/1.15); a=vec3(.07); if(m>.04&&m<.96) a=m<.42?hu_(.02+.13*h21(vec2(k,id)),.75,.95)*(.7+.6*h21(floor(s*18.))):mix(vec3(.09),vec3(1.,.93,.75),step(.5,fract(s.y*9.))*step(h21(vec2(floor(s.y*9.),floor(s.x*14.))),.72)); a*=1.6; } if(s.y<1.12) a=s.y>1.06?vec3(.74):s.y>.62?mix(vec3(.75,.55,.25),vec3(.85,.80,.70),h21(floor(s*vec2(7.,9.))))*.9:vec3(.45,.46,.48)*(.8+.2*step(.05,fract(s.x/.6))); }
  else { a=vec3(.72,.70,.66); vec2 g=vec2(fract(s.x/1.25)-.5,s.y); if(abs(g.x)<.42&&g.y>1.&&g.y<2.05) a=abs(g.x)>.39||g.y>2.01||g.y<1.04?vec3(1.2,1.12,.95):mix(vec3(.42,.47,.50),vec3(.66,.70,.72),fract(g.x*.8+g.y)); if(abs(g.y-.94)<.05) a=vec3(.16,.12,.10); if(g.y<1.32&&g.y>.42&&abs(g.x)<.20) a=vec3(.34,.03,.04)*(.7+.6*step(.04,abs(fract(g.y*4.)-.5))); if(g.y<=.42&&abs(g.x)<.05) a=vec3(.62); if(g.y<1.52&&g.y>1.30&&abs(g.x)<.10) a=vec3(.25,.02,.03); } }
 else { vec3 wm=mix(vec3(1.),vec3(1.22,1.,.72),uNight); float cu=fract(u/1.62+id*3.),fo=.5+.5*sin(u*52.+sin(u*17.)*2.),li=step(.42,id); if(cu<.40&&h21(vec2(floor(u/1.62+id*3.),f+3.))<.62) return mix(vec3(.62,.59,.53),vec3(.50,.55,.60),fract(id*9.))*(.62+.38*fo)*mix(.36,.04+li*.30,uNight)*wm; L=mix(.26,.03+li*.42,uNight)*(.42+1.2*exp(-p.z*.7));
  if(ce) a=vec3(.66); else if(fl) a=vec3(.25,.16,.09); else { if(t!=t3.z) s.x-=7.; a=mix(vec3(.55,.50,.42),vec3(.40,.46,.50),fract(id*5.)); a=mix(a,vec3(.14,.11,.09)+.3*h21(floor(s*9.)+c),step(abs(s.x-1.-id),.34)*step(abs(s.y-1.6),.26)); a=mix(a,vec3(.30,.19,.12),step(s.y,.85)*step(abs(s.x-1.9),.75)); } a*=wm; }
 return a*L; }`;
export const TXU = { uWallA: { value: null }, uWallN: { value: null }, uGA: { value: null } };
export const U = { uShw: { value: 1 }, uSee: { value: new THREE.Vector4(0, 0, 0, 0) },
  uDL: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -999, 0, .01)) }, uDC: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, -2)) }, uDD: { value: Array.from({ length: 8 }, () => new THREE.Vector3(0, -1, 0)) },
  uTime: { value: 0 }, uWet: { value: 0 }, uSnow: { value: 0 }, uNight: { value: 0 }, uLampMap: { value: null }, uLampBox: { value: new THREE.Vector4(-1290, -1290, 2400, 2400) }, uLampCol: { value: new THREE.Color(1, .62, .30) }, uLampH: { value: new THREE.Vector2(0, 100) },
  uFogCol: { value: new THREE.Color(.6, .7, .8) }, uFogSun: { value: new THREE.Color(1, .8, .6) }, uFogDen: { value: .00016 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uWind: { value: 1 }, uSeason: { value: 0 }, uShake: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) },
  /** the building you are in: middle and direction, half size and height, light of the room. everything in there gets that light instead of sun and sky */
  uIn0: { value: new THREE.Vector4(0, 0, 1, 0) }, uIn1: { value: new THREE.Vector4(0, 0, 0, 0) }, uInC: { value: new THREE.Vector3(.4, .35, .3) },
};
const HEAD_F = `
uniform float uTime,uWet,uSnow,uNight,uFogDen,uSeason; uniform sampler2D uLampMap; uniform vec4 uLampBox; uniform vec3 uLampCol,uFogCol,uFogSun,uSunDir,uSunCol; uniform vec2 uLampH; uniform vec4 uDL[8]; uniform vec4 uDC[8]; uniform vec3 uDD[8]; uniform vec4 uIn0,uIn1; uniform vec3 uInC; varying float vIn_; varying vec3 vW; varying vec3 vWN;
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return vn(p)*.5+vn(p*2.03+7.)*.25+vn(p*4.1+3.)*.125+vn(p*8.3)*.0625;}
float gWet=0.,gSnow=0.;
vec3 lampLight(vec3 N){ if(uNight<.01) return vec3(0.); vec2 q=(vW.xz-uLampBox.xy)/uLampBox.zw; vec4 s=texture2D(uLampMap,q); if(s.r<.003) return vec3(0.); float e=3./uLampBox.z; float gx=texture2D(uLampMap,q+vec2(e,0.)).r-texture2D(uLampMap,q-vec2(e,0.)).r,gz=texture2D(uLampMap,q+vec2(0.,e)).r-texture2D(uLampMap,q-vec2(0.,e)).r;
 float hh=uLampH.x+s.g*(uLampH.y-uLampH.x)-vW.y; float k=smoothstep(-2.,3.5,hh); vec3 L=normalize(vec3(gx,max(s.r,.05)*.55,gz)); return uLampCol*(s.r*s.r*.55+s.r*.45)*k*(max(dot(N,L),0.)*.85+.15)*uNight; }
vec3 dynLight(vec3 N){ vec3 o=vec3(0.); for(int i=0;i<LIGHTS;i++){ vec3 L=uDL[i].xyz-vW; float r=uDL[i].w,d2=dot(L,L); if(d2>r*r) continue; float d=sqrt(d2)+1e-4; L/=d; float f=1.-d2/(r*r); f*=f/(1.+d2*.10); if(uDC[i].w>-1.5){ float c=dot(-L,uDD[i]); f*=smoothstep(uDC[i].w,mix(uDC[i].w,1.,.55),c)*3.4; } o+=uDC[i].rgb*f*(max(dot(N,L),0.)*.88+.12); } return o; }
`;
// what T10 can turn any surface into. uEc = colour + how much, uEm = (kind, metal, roughness, glow), uEo = opacity
const EDIT_F = `
varying vec3 vE; uniform vec4 uEc,uEm; uniform float uEo; vec3 eEm_=vec3(0.);
void editLook(inout vec4 dc){ float k=uEm.x; vec3 c=uEc.rgb; float l=dot(dc.rgb,vec3(.3,.59,.11)); dc.rgb=mix(dc.rgb,c*(.35+1.3*clamp(l*1.6,0.,1.)),uEc.a); vec3 p=vE;
 if(k>.5&&k<1.5){ dc.rgb=c*(.9+.1*fb(p.xy*9.+p.z*7.)); }                                                                                   // metal
 else if(k<2.5&&k>1.5){ dc.rgb=c*.35+.05; }                                                                                               // glass, ice
 else if(k<3.5&&k>2.5){ float g=fb(vec2(p.y*1.3+p.x*.4,length(p.xz)*9.))+.35*fb(vec2(p.y*2.,p.x*40.+p.z*40.)); dc.rgb=mix(vec3(.20,.10,.045),vec3(.52,.32,.16),g)*(c*.6+.4); }  // wood
 else if(k<4.5&&k>3.5){ float g=fb(p.xy*3.+p.z*2.6),v=abs(fb(p.xz*1.4+p.y*1.7+g)-.47); dc.rgb=mix(c*(.55+.7*g),c*.35,smoothstep(.03,.0,v)*.6); }     // stone, marble
 else if(k<5.5&&k>4.5){ eEm_=c*uEm.w; dc.rgb=c*.2; }                                                                                             // neon
 else if(k<6.5&&k>5.5){ float g=fb(p.xz*2.2+p.y*1.8+uTime*.06),v=smoothstep(.13,.0,abs(g-.46)); dc.rgb=vec3(.035,.02,.016); eEm_=mix(vec3(1.6,.12,.0),vec3(4.,1.9,.3),v)*v*v*1.6; }  // lava
 else if(k<7.5&&k>6.5) dc.rgb=pow(.5+.5*cos(6.283*(p.y*.55+p.x*.12+uTime*.13+vec3(0.,.33,.67))),vec3(1.5));                                                       // rainbow
 else if(k<8.5&&k>7.5){ float n=fb(p.xy*1.6+p.z*1.3+uTime*.03),s=step(.988,h21(floor(p.xy*34.)+floor(p.z*34.)*7.)); dc.rgb=vec3(.01,.008,.03); eEm_=vec3(.30,.07,.55)*pow(n,2.)*1.7+vec3(.05,.2,.5)*pow(fb(p.zy*2.+4.),3.)*2.+s*vec3(1.6); }   // galaxy
 else if(k<9.5&&k>8.5){ float n=fb(p.xy*1.5+p.z*1.4)+.4*fb(p.yz*3.); dc.rgb=n<.52?vec3(.05,.07,.03):n<.68?vec3(.13,.14,.06):n<.84?vec3(.03,.03,.022):vec3(.24,.21,.12); }    // camo
 else if(k<10.5&&k>9.5){ float n=fb(p.xz*14.+p.y*11.); dc.rgb=mix(vec3(.02,.07,.01),vec3(.13,.28,.04),n); }                                                // grass
 else if(k<11.5&&k>10.5){ vec2 q=vec2(abs(vWN.x)>.6?p.z:p.x,p.y)*vec2(4.6,13.); q.x+=.5*step(.5,fract(q.y*.5)); vec2 f=fract(q); float m=step(.06,f.x)*step(.13,f.y); dc.rgb=mix(vec3(.40,.38,.35),vec3(.36,.10,.06)*(.7+.6*h21(floor(q))),m); }      // brick
 else if(k<12.5&&k>11.5) dc.rgb=mix(c,vec3(.85),step(.5,fract((p.y+p.x*.5+p.z*.5)*3.)));                                                                         // stripes
 else if(k<13.5&&k>12.5){ vec2 q=(abs(vWN.x)>.6?p.zy:abs(vWN.y)>.6?p.xz:p.xy)*4.; dc.rgb=mix(c,vec3(.9),smoothstep(.30,.27,length(fract(q)-.5))); }                  // dots
 else if(k<14.5&&k>13.5){ vec3 q=floor(p*4.+.001); dc.rgb=mix(vec3(.02),vec3(.85),mod(q.x+q.y+q.z,2.)); }                                                        // checkers
 else if(k<15.5&&k>14.5){ float n=fb(p.xy*vec2(2.,5.)+p.z*2.)*6.; dc.rgb=mix(vec3(.015),vec3(.85),step(.5,fract(n+p.y*1.2))); }                                         // zebra
 else if(k<16.5&&k>15.5){ dc.rgb=vec3(.02,.12,.17); eEm_=vec3(.0,.02,.03); }                                                                                    // water
 if(k<4.6||k>5.4) eEm_+=dc.rgb*uEm.w*step(.001,uEm.w); }
`;
const cache = new WeakSet();
/** a separate copy of a patched material, so one thing can change without the others */
export function dup(m) { const ud = m.userData; m.userData = {}; const n = m.clone(); m.userData = ud; n.userData = { uniforms: {} }; for (const k in ud.uniforms || {}) { if (k === 'uEc' || k === 'uEm' || k === 'uEo') continue; const v = ud.uniforms[k].value; n.userData.uniforms[k] = { value: v && v.clone && !v.isTexture ? v.clone() : v }; } n.userData.kind = ud.kind; n.userData.base = m; return ud.o ? patch(n, ud.o) : n; }
export const LOOKS = { gold: [1, 1, .2, 0, '#ffb52e'], silver: [1, 1, .22, 0, '#d9dde2'], chrome: [1, 1, .03, 0, '#eef1f5'], metal: [1, 1, .38, 0, '#8d9299'], steel: [1, 1, .3, 0, '#a9b0b8'], iron: [1, .9, .55, 0, '#4d5055'], copper: [1, 1, .25, 0, '#d9703a'], bronze: [1, 1, .3, 0, '#a8733a'], glass: [2, 0, .02, 0, '#cfe6f2', .28], crystal: [2, .1, .01, .15, '#bfe3ff', .42], diamond: [2, .2, .0, .35, '#d8f0ff', .5], ice: [2, 0, .12, .08, '#a9d8f5', .72], wood: [3, 0, .72, 0, '#ffffff'], stone: [4, 0, .85, 0, '#8d8a84'], marble: [4, 0, .16, 0, '#ece9e4'], concrete: [4, 0, .9, 0, '#a19f9a'], neon: [5, 0, .5, 2.6, '#2aa8ff'], lava: [6, 0, .9, 0, '#ff5a1a'], rainbow: [7, 0, .4, 0, '#ffffff'], galaxy: [8, .1, .25, 0, '#ffffff'], camo: [9, 0, .9, 0, '#ffffff'], grass: [10, 0, .95, 0, '#ffffff'], brick: [11, 0, .9, 0, '#ffffff'], striped: [12, 0, .7, 0, '#c22'], dotted: [13, 0, .7, 0, '#c22'], checkered: [14, 0, .5, 0, '#ffffff'], zebra: [15, 0, .8, 0, '#ffffff'], water: [16, 0, .03, 0, '#1c5a72', .72], rubber: [0, 0, .95, 0], plastic: [0, 0, .3, 0], candy: [0, 0, .08, 0] };
/** look: {mat?: name, color?: css, glow?: number, op?: 0..1} */
export function setLook(m, k) {
  const u = m.userData.uniforms; if (!u?.uEm) return; if (LITE.on && !m.userData.edit) { m.userData.edit = 1; m.forceSinglePass = true; m.needsUpdate = true; } const L = k.mat && LOOKS[k.mat], c = k.color || (L && L[4]); u.uEc.value.set(1, 1, 1, 0); if (c) { const q = new THREE.Color(c); u.uEc.value.set(q.r, q.g, q.b, L && L[0] === 0 || !L ? .96 : 0); } u.uEm.value.set(L ? L[0] : 0, L ? L[1] : -1, L ? L[2] : -1, k.glow ?? (L ? L[3] : 0)); const op = k.op ?? (L ? L[5] : 0) ?? 0, o = op || 1; u.uEo.value = o; const tr = o < .995; m.userData.op0 ??= m.transparent; const want = tr || m.userData.op0; if (m.transparent !== want) { m.transparent = want; m.needsUpdate = true; } m.depthWrite = o > .6 || !tr;
}
/** opts: {snow:0..1, wet:0..1, key, vhead, vpos (edits 'transformed'), vend, fhead, fcolor (edits diffuseColor), frough (edits roughnessFactor/metalnessFactor), fnormal, flight, femis, defines} */
export function patch(m, o = {}) {
  if (cache.has(m)) return m; cache.add(m); const snow = o.snow ?? 1, wet = o.wet ?? 1; m.userData.o = o; const mu = m.userData.uniforms ??= {}; mu.uEc ??= { value: new THREE.Vector4(1, 1, 1, 0) }; mu.uEm ??= { value: new THREE.Vector4(0, -1, -1, 0) }; mu.uEo ??= { value: 1 };
  if (LITE.on) { const ud = m.userData, own = () => !!ud.edit; if (o.lite?.stat) m.defines = { ...m.defines, STATIC_: '' }; m.onBeforeCompile = s => { Object.assign(s.uniforms, U, o.uniforms, ud.uniforms); const L = o.lite ? { ...o, ...o.lite } : o, r = shaders({ ...L, noedit: !own() }, snow, wet, EDIT_F); s.vertexShader = r.vs; s.fragmentShader = r.fs; ud.shader = s; }; m.customProgramCacheKey = () => 'L' + (o.key || '') + snow + wet + (own() ? 'e' : ''); return m; }
  m.onBeforeCompile = s => {
    for (const k in U) s.uniforms[k] = U[k]; if (o.uniforms) for (const k in o.uniforms) s.uniforms[k] = o.uniforms[k]; if (m.userData.uniforms) for (const k in m.userData.uniforms) s.uniforms[k] = m.userData.uniforms[k];
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN; varying vec3 vE; varying float vIn_; uniform vec4 uIn0,uIn1; uniform float uTime,uWind,uShake; ' + (o.vhead || ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvE=position;\n' + (o.vpos || ''))
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + (o.vnormal || ''))
      .replace('#include <skinning_vertex>', '#include <skinning_vertex>\n' + (o.vskin || ''))
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp_=vec4(transformed,1.); vec3 wn_=objectNormal;
        #ifdef USE_INSTANCING
        wp_=instanceMatrix*wp_; wn_=mat3(instanceMatrix)*wn_;
        #endif
        wp_=modelMatrix*wp_; vW=wp_.xyz; vWN=normalize(mat3(modelMatrix)*wn_); { vec2 q_=vW.xz-uIn0.xy; q_=uIn1.xy-abs(vec2(q_.x*uIn0.z-q_.y*uIn0.w,q_.x*uIn0.w+q_.y*uIn0.z)); vIn_=uIn1.x>0.&&vW.y>uIn1.z&&vW.y<uIn1.w?clamp(min(q_.x,q_.y)*4.-.2,0.,1.):0.; } ${o.vend || ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n#define LIGHTS ' + LN.n + '\n' + HEAD_F + EDIT_F + (o.fhead || ''))
      .replace('#include <map_fragment>', (o.nomap ? '' : '#include <map_fragment>\n') + (o.fcolor || '') + (o.nocolor ? '\nif(uEc.a>0.||uEm.x>.5||uEm.w>0.) editLook(diffuseColor); diffuseColor.a*=uEo;' : ''))
      .replace('#include <color_fragment>', o.nocolor ? '' : '#include <color_fragment>\nif(uEc.a>0.||uEm.x>.5||uEm.w>0.) editLook(diffuseColor); diffuseColor.a*=uEo;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (o.frough || '') + `
        if(uEm.z>=0.) roughnessFactor=uEm.z;
        { float up_=clamp(vWN.y,0.,1.); ${snow ? `gSnow=uSnow*(1.-vIn_)*${snow.toFixed(2)}*smoothstep(.45,.8,up_+(fb(vW.xz*.9)-.45)*.5)*smoothstep(0.,.25,uSnow*1.3-fb(vW.xz*.23+5.)*.6); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.9,.96)*(1.-.42*uNight),gSnow); roughnessFactor=mix(roughnessFactor,.85,gSnow);` : ''}
        ${wet ? `gWet=uWet*(1.-vIn_)*${wet.toFixed(2)}*(1.-gSnow); float pud=smoothstep(.5,.62,fb(vW.xz*.55))*step(.97,up_); diffuseColor.rgb*=1.-.42*gWet; roughnessFactor=mix(roughnessFactor,mix(.38,.05,pud),gWet*(.35+.65*up_));` : ''} }`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + (o.fmetal || '') + '\nif(uEm.y>=0.) metalnessFactor=uEm.y;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (o.fnormal || ''))
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n vec3 wN_=inverseTransformDirection(normal,viewMatrix); vec3 lamp_=lampLight(wN_)*(1.-vIn_)+dynLight(wN_); if(vIn_>.001){ reflectedLight.directDiffuse*=1.-vIn_; reflectedLight.directSpecular*=1.-vIn_; reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,uInC*(.84+.24*wN_.y)*material.diffuseColor,vIn_); reflectedLight.indirectSpecular*=1.-.8*vIn_; } reflectedLight.directDiffuse+=lamp_*material.diffuseColor;\n' + (o.flight || ''))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (o.femis || '') + '\ntotalEmissiveRadiance+=eEm_;')
      .replace('#include <fog_fragment>', `{ vec3 r_=vW-cameraPosition; float d_=length(r_); r_/=d_; float hf=exp(-max(vW.y-10.,0.)*.004)*(1.-vIn_); float f_=1.-exp(-d_*uFogDen*hf-pow(d_*uFogDen*.55,2.)); vec3 fc=mix(uFogCol,uFogSun,pow(max(dot(r_,uSunDir),0.),6.)*.6); gl_FragColor.rgb=mix(gl_FragColor.rgb,fc,clamp(f_,0.,1.)); }`);
    // things near the horizon reflect the street, not bright sky
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined(RE_IndirectSpecular)\n{ float ry_=inverseTransformDirection(reflect(-geometryViewDir,geometryNormal),viewMatrix).y; radiance*=mix(.30,1.,smoothstep(-.12,.34,ry_)); }\n#endif');
    // fog has to be mixed in linear light, before tone mapping
    const fogBlock = s.fragmentShader.match(/\{ vec3 r_=vW[\s\S]*?0\.,1\.\)\); \}/)?.[0]; if (fogBlock) s.fragmentShader = s.fragmentShader.replace(fogBlock, '').replace('#include <tonemapping_fragment>', fogBlock + '\n#include <tonemapping_fragment>');
    o.after?.(s); m.userData.shader = s;
  };
  m.customProgramCacheKey = () => 'p' + (o.key || '') + snow + wet; return m;
}
export const std = (p, o) => patch(new THREE.MeshStandardMaterial(p), o);
