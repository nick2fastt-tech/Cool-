// Real sun and moon for New York, a physically based sky, clouds, stars and the light that comes from them.
import { THREE, V3, clamp, lerp, smooth, rng, TAU } from './util.js';
import { U } from './mat.js';
import { LITE, pass, blit } from './lite.js';
const LAT = 40.93 * Math.PI / 180, LON = -73.9, R = Math.PI / 180;
let NY = [1e99, 0]; export function nycOffset(ms) { if (Math.abs(ms - NY[0]) > 3e5 || Math.floor(ms / 9e5) !== Math.floor(NY[0] / 9e5)) NY = [ms, offset(ms)]; return NY[1]; }
function offset(ms) { const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(ms); const g = k => +p.find(x => x.type === k).value; return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second')) - Math.floor(ms / 1000) * 1000; }
export function sunMoon(ms) {
  const d = ms / 86400000 + 2440587.5 - 2451545, g = (357.529 + .98560028 * d) * R, q = 280.459 + .98564736 * d, L = (q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * R, e = 23.439 * R;
  const gm = (18.697374558 + 24.06570982441908 * d) * 15, vec = (ra, dec) => { const H = (gm + LON) * R - ra, alt = Math.asin(Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(H)), az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(LAT) - Math.sin(LAT) * Math.cos(H)); return V3(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)); };
  const sun = vec(Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), Math.asin(Math.sin(e) * Math.sin(L)));
  const l0 = (218.316 + 13.176396 * d) * R, M = (134.963 + 13.064993 * d) * R, F = (93.272 + 13.22935 * d) * R, lo = l0 + 6.289 * R * Math.sin(M), be = 5.128 * R * Math.sin(F);
  const moon = vec(Math.atan2(Math.sin(lo) * Math.cos(e) - Math.tan(be) * Math.sin(e), Math.cos(lo)), Math.asin(Math.sin(be) * Math.cos(e) + Math.cos(be) * Math.sin(e) * Math.sin(lo))); return { sun, moon, sid: gm * R };
}
const VS = 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position.z=gl_Position.w*.99999; }';
const LUT = `
uniform vec3 uS; uniform float uHaze; varying vec2 vUv;
const float RE=6360e3,RA=6420e3; const vec3 BR=vec3(5.802e-6,13.558e-6,33.1e-6); const vec3 BO=vec3(.65e-6,1.881e-6,.085e-6);
float sph(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c;if(h<0.)return -1.;h=sqrt(h);float t=-b-h;return t>0.?t:-b+h;}
vec3 dens(float h){return vec3(exp(-h/8000.),exp(-h/1200.),max(0.,1.-abs(h-25000.)/15000.));}
vec3 ext(vec3 od){float bm=4.4e-6*uHaze;return exp(-(BR*od.x+bm*od.y+BO*od.z));}
vec3 toSun(vec3 p,vec3 s){ if(sph(p,s,RE)>0.&&dot(p,s)<0.){vec3 q=p-s*dot(p,s);float k=(length(q)-RE)/9000.; if(k<-1.) return vec3(0.);} float t=sph(p,s,RA),dt=t/10.;vec3 o=vec3(0.);for(int i=0;i<10;i++){o+=dens(max(0.,length(p+s*dt*(float(i)+.5))-RE))*dt;}return ext(o);}
vec3 scat(vec3 d,vec3 s){ vec3 o=vec3(0.,RE+250.,0.);float tg=sph(o,d,RE),t=sph(o,d,RA);if(d.y<0.&&tg>0.)t=tg; float mu=dot(d,s),g=.78; float pr=.0596831*(1.+mu*mu),pm=.1193662*((1.-g*g)*(1.+mu*mu))/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5)); vec3 od=vec3(0.),L=vec3(0.); float lt=0.; float bm=3.996e-6*uHaze;
 for(int i=1;i<=26;i++){float f=float(i)/26.;float t1=t*f*f,dt=t1-lt;vec3 p=o+d*(lt+dt*.5);lt=t1;vec3 de=dens(max(0.,length(p)-RE));od+=de*dt;vec3 T=ext(od),S=toSun(p,s); float up=dot(normalize(p),s); vec3 ms=vec3(.16,.17,.19)*smoothstep(-.22,.35,up)*mix(vec3(1.,.8,.75),vec3(1.),smoothstep(-.05,.3,up)); L+=T*dt*((S*pr+ms*.0796)*BR*de.x+(S*pm+ms*.0796)*bm*de.y);} return L; }
void main(){ float az=vUv.x*3.14159265,e=(vUv.y*2.-1.);e=sign(e)*e*e*1.5707963; vec3 sh=normalize(vec3(0.,uS.y,sqrt(max(0.,1.-uS.y*uS.y)))); vec3 d=vec3(sin(az)*cos(e),sin(e),cos(az)*cos(e)); gl_FragColor=vec4(scat(d,sh)*20.,1.); }`;
const DOME = `
uniform sampler2D uLut,uNoise; uniform vec3 uS,uM,uSunC; uniform float uT,uCover,uDark,uStars,uCirrus,uWindT,uFlash,uGlow,uSid,uDisk,uGround; uniform vec3 uNightC,uTintC; varying vec3 vD;
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*texture2D(uNoise,p).r;p=p*2.03+vec2(.17,.31);a*=.5;}return s;}
vec3 lut(vec3 d){ vec2 a=normalize(d.xz+1e-6),b=normalize(uS.xz+1e-6); float az=acos(clamp(dot(a,b),-1.,1.))/3.14159265,e=asin(clamp(d.y,-1.,1.))/1.5707963; return texture2D(uLut,vec2(clamp(az,.002,.998),.5+.5*sign(e)*sqrt(abs(e)))).rgb; }
void main(){ vec3 d=normalize(vD); vec3 dd=d; float below=smoothstep(0.,-.12,d.y); dd.y=max(dd.y,.004); dd=normalize(dd); vec3 c=lut(dd);
 float mu=dot(d,uS); float day=smoothstep(-.12,.08,uS.y);
 vec3 night=uNightC*(.35+.65*pow(1.-max(dd.y,0.),2.5)); night+=vec3(1.,.55,.28)*uGlow*exp(-dd.y*7.)*(.35+.65*smoothstep(-.6,1.,dot(normalize(dd.xz),vec2(-.15,.98)))); c+=night;
 // stars
 if(uStars>.01&&d.y>0.){ float cs=cos(uSid),sn=sin(uSid); vec3 sd=vec3(d.x*cs-d.z*sn,d.y,d.x*sn+d.z*cs); vec3 g=sd*220.; vec3 id=floor(g); float h=h31(id); if(h>.9965){ vec3 f=fract(g)-.5; float b=smoothstep(.32,.0,length(f)); float tw=.75+.25*sin(uT*3.+h*900.); c+=mix(vec3(.7,.8,1.),vec3(1.,.85,.7),fract(h*917.))*b*tw*uStars*(.15+1.1*fract(h*3331.))*smoothstep(0.,.3,d.y); } }
 // moon with its true phase
 float mm=dot(d,uM); if(mm>.9997&&uDisk>.5){ vec3 r=normalize(cross(uM,vec3(0.,1.,0.))),u=cross(r,uM); vec2 q=vec2(dot(d,r),dot(d,u))/.0105; float r2=dot(q,q); if(r2<1.){ vec3 n=normalize(r*q.x+u*q.y-uM*sqrt(1.-r2)); float l=smoothstep(-.05,.25,dot(n,uS)); float mar=.72+.42*texture2D(uNoise,q*.11+.4).r-.25*texture2D(uNoise,q*.05+.1).r; c+=vec3(1.,.97,.9)*mar*(l+.015)*mix(1.6,.35,day)*smoothstep(1.,.93,r2); } } c+=vec3(.6,.7,1.)*.02*pow(max(mm,0.),160.)*(1.-day);
 if(uDisk>.5) c+=uSunC*smoothstep(.99994,.99997,mu)*60.*smoothstep(-.01,.01,d.y); 
 // clouds
 if(d.y>.0){ float k=1./(d.y+.09); vec2 p=d.xz*k; float fade=smoothstep(.0,.16,d.y);
  vec2 q=p*.075+uWindT*vec2(.0016,.0006); float ci=fbm(vec2(q.x*.5+q.y*.35,q.y*2.2-q.x*.6)+fbm(q*1.7)*.35); ci=smoothstep(.47,.86,ci)*uCirrus*fade; c=mix(c,c*.35+(uSunC*(.55+.9*pow(max(mu,0.),8.))+uNightC*.5)*.42,ci*.62);
  if(uCover>.01){ vec2 u=p*.055+uWindT*vec2(.0035,.0012); float n=fbm(u)+.12*texture2D(uNoise,u*9.).r-.06; float t=mix(.74,.30,uCover); float den=smoothstep(t,t+mix(.16,.30,uCover),n); if(den>.003){ vec2 sd=normalize(uS.xz+1e-5)*.018*(1.2-clamp(uS.y,0.,1.)); float n2=fbm(u+sd); float th=smoothstep(t,t+.42,n)*.65+smoothstep(t-.05,t+.42,n2)*.55; vec3 amb=lut(normalize(vec3(uS.x*.3,1.,uS.z*.3)))*1.5+uNightC*1.1+vec3(1.,.55,.28)*uGlow*.35; vec3 lit=uSunC*(1.15*exp(-th*2.6)+.10+.7*pow(max(mu,0.),12.)*exp(-th*3.))+amb*(1.-.35*th); lit*=mix(1.,.34,uDark); lit+=vec3(.75,.82,1.)*uFlash*(.4+n); c=mix(c,lit,den*fade*.97); } } }
 c=mix(c,vec3(dot(c,vec3(.3,.6,.1))),uDark*.35); c*=uTintC; vec3 gr=lut(normalize(vec3(d.x,.05,d.z)))*.35+uSunC*max(uS.y,0.)*.09+uNightC*.4; c=mix(c,gr*vec3(.9,.92,.85),below*uGround); gl_FragColor=vec4(min(c,vec3(80.)),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
const LSKY = `
uniform sampler2D uLut,uCl; uniform vec3 uS,uM,uSunC,uNightC,uTintC; uniform float uT,uCover,uDark,uStars,uCirrus,uWindT,uFlash,uGlow,uSid;
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float cl(vec2 p){ return texture2D(uCl,p).r+(texture2D(uCl,p*7.13+.31).g-.484)*.13; }
vec3 lut(vec3 d){ vec2 a=normalize(d.xz+1e-6),b=normalize(uS.xz+1e-6); float az=acos(clamp(dot(a,b),-1.,1.))/3.14159265,e=asin(clamp(d.y,-1.,1.))/1.5707963; return texture2D(uLut,vec2(clamp(az,.002,.998),.5+.5*sign(e)*sqrt(abs(e)))).rgb; }
vec3 amb_(){ return lut(normalize(vec3(uS.x*.3,1.,uS.z*.3)))*1.5+uNightC*1.1+vec3(1.,.55,.28)*uGlow*.35; }
vec3 sky(vec3 d,float disk){ vec3 dd=normalize(vec3(d.x,max(d.y,.004),d.z)); vec3 c=lut(dd); float mu=dot(d,uS),day=smoothstep(-.12,.08,uS.y);
 c+=uNightC*(.35+.65*pow(1.-max(dd.y,0.),2.5))+vec3(1.,.55,.28)*uGlow*exp(-dd.y*7.)*(.35+.65*smoothstep(-.6,1.,dot(normalize(dd.xz),vec2(-.15,.98))));
 if(disk>.5){
  if(uStars>.01&&d.y>0.){ float cs=cos(uSid),sn=sin(uSid); vec3 g=vec3(d.x*cs-d.z*sn,d.y,d.x*sn+d.z*cs)*220.; float h=h31(floor(g)); if(h>.9965){ float b=smoothstep(.36,.0,length(fract(g)-.5)); float tw=.75+.25*sin(uT*3.+h*900.); c+=mix(vec3(.7,.8,1.),vec3(1.,.85,.7),fract(h*917.))*b*tw*uStars*(.15+1.1*fract(h*3331.))*smoothstep(0.,.3,d.y); } }
  float mm=dot(d,uM); if(mm>.9997){ vec3 r=normalize(cross(uM,vec3(0.,1.,0.))),u=cross(r,uM); vec2 q=vec2(dot(d,r),dot(d,u))/.0105; float r2=dot(q,q); if(r2<1.){ vec3 n=normalize(r*q.x+u*q.y-uM*sqrt(1.-r2)); float l=smoothstep(-.05,.25,dot(n,uS)); float mar=.72+.42*texture2D(uCl,q*.11+.4).r-.25*texture2D(uCl,q*.05+.1).r; c+=vec3(1.,.97,.9)*mar*(l+.015)*mix(1.6,.35,day)*smoothstep(1.,.93,r2); } }
  c+=vec3(.6,.7,1.)*.02*pow(max(mm,0.),160.)*(1.-day); c+=uSunC*(smoothstep(.99994,.99997,mu)*60.+pow(max(mu,0.),900.)*.9+pow(max(mu,0.),70.)*.10)*smoothstep(-.01,.01,d.y);
 }
 if(d.y>0.){ vec2 p=d.xz/(d.y+.09); float fade=smoothstep(0.,.16,d.y);
  vec2 q=p*.075+uWindT*vec2(.0016,.0006); float ci=smoothstep(.47,.86,cl(vec2(q.x*.5+q.y*.35,q.y*2.2-q.x*.6)+texture2D(uCl,q*1.7).g*.35))*uCirrus*fade; c=mix(c,c*.35+(uSunC*(.55+.9*pow(max(mu,0.),8.))+uNightC*.5)*.42,ci*.62);
  if(uCover>.01){ vec2 u=p*.055+uWindT*vec2(.0035,.0012); float n=cl(u),t=mix(.74,.30,uCover),den=smoothstep(t,t+mix(.16,.30,uCover),n); if(den>.003){ vec2 sd=normalize(uS.xz+1e-5)*.018*(1.2-clamp(uS.y,0.,1.)); float n2=texture2D(uCl,u+sd).r,th=smoothstep(t,t+.42,n)*.65+smoothstep(t-.05,t+.42,n2)*.55; vec3 lit=uSunC*(1.15*exp(-th*2.6)+.10+.7*pow(max(mu,0.),12.)*exp(-th*3.))+amb_()*(1.-.35*th); lit*=mix(1.,.34,uDark); lit+=vec3(.75,.82,1.)*uFlash*(.4+n); c=mix(c,lit,den*fade*.97); } } }
 c=mix(c,vec3(dot(c,vec3(.3,.6,.1))),uDark*.35); return min(c*uTintC,vec3(80.)); }
vec3 ground(vec3 d){ return (lut(normalize(vec3(d.x,.05,d.z)))*.35+uSunC*max(uS.y,0.)*.09+uNightC*.4)*vec3(.9,.92,.85); }
`;
const LDOME = LSKY + `varying vec3 vD; void main(){ vec3 d=normalize(vD),c=sky(d,1.); float b=smoothstep(0.,-.12,d.y); if(b>0.) c=mix(c,ground(d)*uTintC,b); gl_FragColor=vec4(c,0.); /* open sky is marked for the rays of the sun */
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 gl_FragColor.rgb+=(fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583))))-.5)*.008;
}`;
// what shiny things mirror: the sky with a skyline of roofs and trees around it
const LREF = LSKY + `uniform sampler2D uNz,uEnv,uOld; uniform float uSil,uNightK,uEx,uMix; varying vec2 vUv; float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){ vec2 q=(vUv-.5)/.485; float r2=dot(q,q); if(r2>1.){ q/=sqrt(r2); r2=1.; } vec3 d=vec3(2.*q.x,1.-r2,2.*q.y)/(1.+r2); d.y=max(d.y,.01); d=normalize(d); vec3 c=sky(d,0.);
 if(uSil>.5){ float az=atan(d.z,d.x)/6.2831853+.5,k=az*26.,i=floor(k),h=.06+.26*h21(vec2(i,3.))*h21(vec2(i,9.))+.05*texture2D(uNz,vec2(az*3.,.3)).r; float m=smoothstep(h+.012,h-.012,d.y); vec3 w=mix(vec3(.42,.36,.31),vec3(.30,.33,.30),h21(vec2(i,5.)))*(.55+.5*h21(vec2(i,7.)))*(amb_()*.62+uSunC*max(uS.y,0.)*.10); vec2 g=fract(vec2(k*7.,d.y*42.)); float wi=step(.3,g.x)*step(.35,g.y); float on=step(.72,h21(floor(vec2(k*7.,d.y*42.))+i)); w=mix(w,w*.45+vec3(1.,.66,.36)*on*uNightK*.55,wi*.8); c=mix(c,w,m*.94*(uEx>0.?smoothstep(.16,.10,d.y):1.)); }
 if(uSil>.5&&uEx>0.){ /* the real street: four small photographs */ vec2 a=abs(d.xz); float f=a.x>a.y?(d.x>0.?0.:2.):(d.z>0.?1.:3.),m=max(a.x,a.y),s=f<.5?d.z:f<1.5?-d.x:f<2.5?-d.z:d.x; vec2 e=vec2(s/m*.5+.5,(d.y/m+.16)/2.0407); if(e.y<1.){ e.x=clamp(e.x,.006,.994); vec4 q=texture2D(uEnv,vec2((e.x+f)*.25,e.y)); vec3 l=q.rgb*q.rgb; l=.267*pow(q.rgb,vec3(1.4))/(1.03-min(q.rgb,vec3(.985)))/uEx; c=mix(c,min(l,vec3(12.)),q.a*smoothstep(1.,.9,e.y)); } }
 if(uMix<1.) c=mix(texture2D(uOld,vUv).rgb,c,uMix); gl_FragColor=vec4(c,1.); }`;
export class Sky {
  constructor(renderer, scene, tier) {
    this.r = renderer; this.scene = scene; this.tier = tier; this.w = { cover: .18, dark: 0, cirrus: .8, rain: 0, snow: 0, fog: 0, wind: 1, storm: 0 }; this.target = { ...this.w }; this.flash = 0; this.tint = new THREE.Color(1, 1, 1);
    if (LITE.on) { this.small(scene, tier); this.lastEl = 9; this.envKey = ''; this.envT = 0; this.windT = 0; return; }
    const n = 256, d = new Uint8Array(n * n * 4), R0 = rng(7), oct = [4, 8, 16, 32, 64].map(k => { const a = new Float32Array(k * k); for (let i = 0; i < a.length; i++) a[i] = R0(); return [k, a]; });
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0, w = .5, t = 0; for (const [k, a] of oct) { const fx = x / n * k, fy = y / n * k, i = fx | 0, j = fy | 0; let u = fx - i, v = fy - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const g = (p, q) => a[(q % k) * k + p % k]; s += w * lerp(lerp(g(i, j), g(i + 1, j), u), lerp(g(i, j + 1), g(i + 1, j + 1), u), v); t += w; w *= .5; } d[(y * n + x) * 4] = clamp((s / t - .5) * 1.7 + .5) * 255; d[(y * n + x) * 4 + 3] = 255; }
    const nt = this.noise = new THREE.DataTexture(d, n, n); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.minFilter = THREE.LinearMipmapLinearFilter; nt.magFilter = THREE.LinearFilter; nt.generateMipmaps = true; nt.needsUpdate = true;
    this.lut = new THREE.WebGLRenderTarget(128, 96, { type: THREE.HalfFloatType, depthBuffer: false }); this.lutU = { uS: { value: V3(0, 1, 0) }, uHaze: { value: 1.6 } };
    const fs = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: this.lutU, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: LUT, depthTest: false, depthWrite: false })); fs.frustumCulled = false; this.lutScene = new THREE.Scene(); this.lutScene.add(fs); this.cam = new THREE.Camera();
    const mk = (ground, disk) => { const u = { uLut: { value: this.lut.texture }, uNoise: { value: nt }, uS: { value: V3(0, 1, 0) }, uM: { value: V3(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uT: { value: 0 }, uCover: { value: 0 }, uDark: { value: 0 }, uStars: { value: 0 }, uCirrus: { value: 0 }, uWindT: { value: 0 }, uFlash: { value: 0 }, uGlow: { value: 0 }, uSid: { value: 0 }, uDisk: { value: disk }, uGround: { value: ground }, uNightC: { value: new THREE.Color() }, uTintC: { value: this.tint } }; const m = new THREE.Mesh(new THREE.IcosahedronGeometry(10, 4), new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: DOME, side: THREE.BackSide, depthWrite: false, toneMapped: true })); m.frustumCulled = false; m.renderOrder = 10; return m; };
    this.dome = mk(1, 1); scene.add(this.dome); this.envScene = new THREE.Scene(); this.envDome = mk(1, 0); this.envScene.add(this.envDome); this.pm = new THREE.PMREMGenerator(renderer);
    const s = this.sun = new THREE.DirectionalLight(0xffffff, 3); s.castShadow = tier.shadow > 0; s.shadow.mapSize.set(tier.shadow || 512, tier.shadow || 512); const c = s.shadow.camera; c.left = c.bottom = -tier.shadowR; c.right = c.top = tier.shadowR; c.near = 1; c.far = 420; s.shadow.bias = -.0004; s.shadow.normalBias = .035; s.shadow.radius = 2.2; scene.add(s, s.target);
    this.lastEl = 9; this.envKey = ''; this.envT = 0; this.windT = 0;
  }
  /** everything the phone sky needs, drawn by the graphics chip itself */
  small(scene, tier) {
    const r = this.r, H = THREE.HalfFloatType; this.lite = true; this.lut = new THREE.WebGLRenderTarget(96, 64, { type: H, depthBuffer: false }); this.lutU = { uS: { value: V3(0, 1, 0) }, uHaze: { value: 1.6 } }; this.lutM = pass(LUT.replace('i<=26', 'i<=18').replace('/26.', '/18.').replace('t/10.', 't/6.').replace('i<10', 'i<6'), this.lutU);
    const cl = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }); { const n0 = new THREE.WebGLRenderTarget(256, 256, { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }), a = pass(`varying vec2 vUv; float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);} float g(vec2 p,float w,float s){ p*=w; vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(mod(i,w)+s),h(mod(i+vec2(1,0),w)+s),f.x),mix(h(mod(i+vec2(0,1),w)+s),h(mod(i+1.,w)+s),f.x),f.y); } void main(){ vec4 o; for(int k=0;k<2;k++){ float s=float(k)*37.+5.,v=(g(vUv,4.,s)*.5+g(vUv,8.,s)*.25+g(vUv,16.,s)*.125+g(vUv,32.,s)*.0625+g(vUv,64.,s)*.03125)/.96875; v=clamp((v-.5)*1.7+.5,0.,1.); if(k==0) o.r=v; else o.g=v; } gl_FragColor=vec4(o.rg,0.,1.); }`); blit(a, n0); const b = pass(`uniform sampler2D t; varying vec2 vUv; void main(){ vec2 s=vec2(0.),p=vUv; float a=.5; for(int i=0;i<4;i++){ s+=a*texture2D(t,p).rg; p=p*2.+vec2(.17,.31); a*=.5; } gl_FragColor=vec4(s+.0151,0.,1.); }`, { t: { value: n0.texture } }); blit(b, cl); a.dispose(); b.dispose(); n0.dispose(); }
    const C = () => ({ value: new THREE.Color() }), F = () => ({ value: 0 }); this.u = { uLut: { value: this.lut.texture }, uCl: { value: cl.texture }, uS: { value: V3(0, 1, 0) }, uM: { value: V3(0, 1, 0) }, uSunC: C(), uNightC: C(), uTintC: { value: this.tint }, uT: F(), uCover: F(), uDark: F(), uStars: F(), uCirrus: F(), uWindT: F(), uFlash: F(), uGlow: F(), uSid: F() };
    const m = this.dome = new THREE.Mesh(new THREE.IcosahedronGeometry(10, 3), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VS, fragmentShader: LDOME, side: THREE.BackSide, depthWrite: false })); m.frustumCulled = false; m.renderOrder = 8; scene.add(m);
    const o = { type: H, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }; this.ref = new THREE.WebGLRenderTarget(tier.ref || 256, tier.ref || 256, o); this.pure = new THREE.WebGLRenderTarget(64, 64, o); this.ref2 = new THREE.WebGLRenderTarget(tier.ref || 256, tier.ref || 256, o); this.refM = pass(LREF, { ...this.u, uNz: U.uNz, uSil: F(), uNightK: U.uNight, uEnv: { value: null }, uOld: { value: null }, uEx: F(), uMix: { value: 1 } }); this.pr = new THREE.WebGLRenderTarget(16, 16, { depthBuffer: false }); this.prM = pass('uniform sampler2D t; varying vec2 vUv; void main(){ vec3 c=textureLod(t,vUv,2.).rgb; gl_FragColor=vec4(sqrt(c/(1.+c)),1.); }', { t: { value: this.pure.texture } }); this.buf = new Uint8Array(1024); U.uRef.value = this.ref.texture; this.sun = { color: new THREE.Color(), intensity: 0 }; this.A = [0, 1, 2, 3, 4].map(() => V3()); this.B = this.A.map(() => V3());
  }
  /** t: the street around, e: how bright that picture was taken */
  env(t, e) { const u = this.refM.uniforms; u.uEnv.value = t; u.uEx.value = e; }
  /** makes the picture in all mirrors new. k: how much of it, the rest stays from before */
  mirror(k = 1) { const u = this.refM.uniforms, a = this.ref, b = this.ref2; u.uSil.value = 1; u.uMix.value = k; u.uOld.value = a.texture; blit(this.refM, b); u.uOld.value = null; u.uMix.value = 1; this.ref = b; this.ref2 = a; U.uRef.value = b.texture; }
  /** photographs the sky for mirrors, and measures the soft light it gives from every side */
  look(force) { const s = this.refM.uniforms.uSil; s.value = 0; blit(this.refM, this.pure); this.mirror(force ? 1 : .5); blit(this.prM, this.pr); const b = this.buf; if (force && !this.soft || !this.r.readRenderTargetPixelsAsync) { this.r.readRenderTargetPixels(this.pr, 0, 0, 16, 16, b); this.measure(b); return; } if (this.busy) return; this.busy = true; const g = this.r.getContext(); this.read = this.r.readRenderTargetPixelsAsync(this.pr, 0, 0, 16, 16, b).then(() => this.measure(b)).catch(() => { }).finally(() => { this.busy = false; }); g.bindBuffer(g.PIXEL_PACK_BUFFER, null); }
  measure(b) {
    const A = this.A, w = [0, 0, 0, 0], n = 16; for (const a of A) a.set(0, 0, 0); let rs = 0; const R0 = V3(), c = V3(), sum = 4 * Math.PI, u = this.u; let W = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = ((i + .5) / n - .5) / .485, z = ((j + .5) / n - .5) / .485, r2 = x * x + z * z; if (r2 > 1.05) continue; const k = (j * n + i) * 4, d = v => { v /= 255; v *= v; return v / Math.max(1 - v, .004); }; c.set(d(b[k]), d(b[k + 1]), d(b[k + 2])); const q = 1 + r2, o = 4 / (q * q), dx = 2 * x / q, dy = Math.max(0, (1 - r2) / q), dz = 2 * z / q; W += o; A[0].addScaledVector(c, o); A[1].addScaledVector(c, o * dx); A[2].addScaledVector(c, o * dy); A[3].addScaledVector(c, o * dz); if (r2 > .72) { R0.add(c); rs++; } }
    const K = TAU / W; for (let i = 0; i < 4; i++) A[i].multiplyScalar(K); R0.multiplyScalar(.35 / Math.max(rs, 1)); const S = u.uSunC.value, N = u.uNightC.value, e = Math.max(u.uS.value.y, 0) * .17, g = A[4].set((R0.x + S.r * e + N.r * .4) * .9, (R0.y + S.g * e + N.g * .4) * .92, (R0.z + S.b * e + N.b * .4) * .85);
    // light from above plus what the ground throws back
    A[0].addScaledVector(g, TAU).multiplyScalar(1 / sum); A[2].addScaledVector(g, -Math.PI); for (let i = 1; i < 4; i++) A[i].multiplyScalar(1 / TAU); for (let i = 0; i < 4; i++) { const a = A[i], l = a.x * .3 + a.y * .6 + a.z * .1; a.x += (l - a.x) * .3; a.y += (l - a.y) * .3; a.z += (l - a.z) * .3; } if (!this.have) { this.have = true; A.forEach((a, i) => this.B[i].copy(a)); }
  }
  /** while loading: the first look at the sky, without holding anything up */
  async first(ms, p) { this.soft = true; this.update(ms, .016, p, true); await Promise.race([this.read, new Promise(f => setTimeout(f, 6000))]); this.update(ms, .016, p, true); }
  /** ms: moment shown in the world; p: where the player is */
  update(ms, dt, p, force) {
    const w = this.w, t = this.target; for (const k in t) w[k] = lerp(t[k], w[k], Math.exp(-dt * .55)); this.windT += dt * w.wind * .22;
    const { sun, moon, sid } = sunMoon(ms); this.sunDir = sun; this.moonDir = moon; const el = sun.y, day = smooth(-.10, .12, el);
    if (Math.abs(el - this.lastEl) > .0015 || force) { this.lastEl = el; this.lutU.uS.value.copy(sun); if (this.lite) { blit(this.lutM, this.lut); this.envT = Math.min(this.envT, 0); this.lutNew = true; } else { const o = this.r.getRenderTarget(), tm = this.r.toneMapping; this.r.setRenderTarget(this.lut); this.r.render(this.lutScene, this.cam); this.r.setRenderTarget(o); } }
    // sunlight colour after crossing the air (same air as the sky shader)
    const am = 1 / (Math.max(el, .0) + .15 * Math.pow(Math.max(93.885 - Math.acos(clamp(el, -1, 1)) / R, .2), -1.253)); const T = (b) => Math.exp(-b * Math.min(am, 40)); const sc = this.sunCol ??= new THREE.Color(); sc.setRGB(T(.055 + .02), T(.115 + .025), T(.27 + .03)).multiplyScalar(smooth(-.035, .03, el)); if (this.lite) { /* the warm light of a clear day */ sc.g *= .965; sc.b *= .83; }
    const block = 1 - smooth(.35, .85, w.cover) * .93, moonUp = smooth(-.02, .25, moon.y), phase = .5 - .5 * sun.dot(moon), night = 1 - smooth(-.13, -.02, el), ml = night * moonUp * phase * .16 * block;
    const L = this.sun, useSun = el > -.03; const ld = useSun ? sun : moon; this.lightDir = ld; if (useSun) { L.color.copy(sc); L.intensity = (this.lite ? 6.1 : 5.2) * block; } else { L.color.setRGB(.62, .75, 1); L.intensity = ml * 1.6; } const m = Math.max(L.color.r, L.color.g, L.color.b, 1e-4); L.color.multiplyScalar(1 / m); L.intensity *= useSun ? m : 1; if (this.flash > .02) { L.color.setRGB(.8, .87, 1); L.intensity += this.flash * 7; }
    const ldv = V3().copy(ld); ldv.y = Math.max(ldv.y, .07); ldv.normalize(); this.castDir = ldv; if (p && !this.lite) { const c = L.shadow.camera, tx = (c.right - c.left) / L.shadow.mapSize.x, q = this.snap(p, ldv, tx); L.target.position.copy(q); L.position.copy(q).addScaledVector(ldv, 200); L.target.updateMatrixWorld(); }
    const tm = Math.max(this.tint.r, this.tint.g, this.tint.b, .01), blk = 1 - smooth(.03, .10, tm); /* a black sky keeps its stars */
    const glow = night * .062 * (1 + w.cover * 1.6 + w.fog), nc = [.019 + ml * .05, .024 + ml * .07, .040 + ml * .11]; const cover = clamp(w.cover), dark = clamp(w.dark);
    for (const d of this.lite ? [this.dome] : [this.dome, this.envDome]) { const u = d.material.uniforms; u.uS.value.copy(sun); u.uM.value.copy(moon); u.uSunC.value.copy(sc).multiplyScalar(1.5); u.uT.value += dt; u.uCover.value = cover; u.uDark.value = dark; u.uStars.value = (night * .9 + blk * day * 2.2) * (1 - w.fog) * lerp(1, 1 / tm, blk); u.uCirrus.value = w.cirrus; u.uWindT.value = this.windT; u.uFlash.value = this.flash; u.uGlow.value = glow; u.uSid.value = -sid; u.uNightC.value.setRGB(...nc).multiplyScalar(lerp(1, .25, day)); }
    this.flash = Math.max(0, this.flash - dt * 3.2);
    const hz = this.horizon(el, sc, day, cover, dark, glow, nc); U.uFogCol.value.copy(hz).multiply(this.tint); U.uFogSun.value.copy(hz).lerp(sc, .25 * block * day); U.uFogDen.value = .00013 + w.fog * w.fog * .022 + w.rain * .0009 + w.snow * .0022; U.uSunDir.value.copy(ld); U.uSunCol.value.copy(L.color).multiplyScalar(L.intensity); U.uNight.value = clamp(1 - smooth(-.09, .05, el) + dark * day * .2); U.uWind.value = w.wind;
    this.night = night; this.day = day; this.raysK = smooth(-.02, .06, el) * lerp(1, .42, smooth(.25, .8, el)) * block * .9; this.envT -= dt; const key = [Math.round(Math.asin(el) / R * 2), Math.round(cover * 12), Math.round(dark * 8), Math.round(w.fog * 6), this.tint.getHex(), night > .5 ? Math.round(moon.y * 8) : 0].join();
    if (this.lite) {
      if (key !== this.envKey || this.lutNew || force) { this.envKey = key; this.lutNew = true; if (this.envT <= 0 || force) { this.look(force || !this.have); this.lutNew = false; this.envT = .12; } } else if (this.envT < -6) { this.look(); this.envT = 0; }
      const B = this.B, k = force ? 1 : 1 - Math.exp(-dt * 2.6), I = lerp(1.28, .85, night); this.A.forEach((a, i) => B[i].lerp(a, k)); U.uAm0.value.copy(B[0]).multiplyScalar(I); U.uAmX.value.copy(B[1]).multiplyScalar(I); U.uAmY.value.copy(B[2]).multiplyScalar(I); U.uAmZ.value.copy(B[3]).multiplyScalar(I); U.uGrd.value.copy(B[4]); U.uSunK.value = L.intensity > .02 ? 1 : 0;
    } else if ((key !== this.envKey && this.envT < 0) || force) { this.envKey = key; this.envT = this.tier.envEvery; const old = this.rt; this.rt = this.pm.fromScene(this.envScene, 0, .1, 100); this.scene.environment = this.rt.texture; old?.dispose(); }
    if (!this.lite) this.scene.environmentIntensity = lerp(1.32, .85, night); /* a low winter sun leaves streets in the shade: the eye opens up */ const target = lerp(this.lite ? .92 * lerp(1, 1.75, smooth(.82, .30, el)) : .62 * lerp(1, 2.15, smooth(.82, .30, el)), 2.5, night) * lerp(1, 1.25, dark * day) * lerp(1, 1.9, blk * day); this.exposure = force || !this.exposure ? target : lerp(target, this.exposure, Math.exp(-dt * .8)); this.r.toneMappingExposure = this.exposure * (this.userExp || 1);
  }
  snap(p, d, tx) { const r = V3(d.z, 0, -d.x).normalize(), u = V3().crossVectors(d, r), a = Math.round(p.dot(r) / tx) * tx, b = Math.round(p.dot(u) / tx) * tx; return r.multiplyScalar(a).addScaledVector(u, b).addScaledVector(d, p.dot(d)); }
  horizon(el, sc, day, cover, dark, glow, nc) { const c = new THREE.Color(), s = smooth(-.12, .35, el); c.setRGB(lerp(.10, .50, s), lerp(.095, .62, s), lerp(.13, .80, s)).multiplyScalar(Math.pow(smooth(-.16, .22, el), 1.4) * 1.05); const g = c.r * .35 + c.g * .5 + c.b * .15; c.lerp(new THREE.Color(g, g, g * 1.04), cover * .75); c.multiplyScalar(1 - dark * .55); c.r += nc[0] + glow * .85; c.g += nc[1] + glow * .5; c.b += nc[2] + glow * .32; return c; }
}
