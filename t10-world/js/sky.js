// Real sun and moon for New York, a physically based sky, clouds, stars and the light that comes from them.
import { THREE, V3, clamp, lerp, smooth, rng, TAU } from './util.js';
import { U } from './mat.js';
const LAT = 40.93 * Math.PI / 180, LON = -73.9, R = Math.PI / 180;
export function nycOffset(ms) { const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(ms); const g = k => +p.find(x => x.type === k).value; return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second')) - Math.floor(ms / 1000) * 1000; }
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
export class Sky {
  constructor(renderer, scene, tier) {
    this.r = renderer; this.scene = scene; this.tier = tier; this.w = { cover: .18, dark: 0, cirrus: .8, rain: 0, snow: 0, fog: 0, wind: 1, storm: 0 }; this.target = { ...this.w }; this.flash = 0; this.tint = new THREE.Color(1, 1, 1);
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
  /** ms: moment shown in the world; p: where the player is */
  update(ms, dt, p, force) {
    const w = this.w, t = this.target; for (const k in t) w[k] = lerp(t[k], w[k], Math.exp(-dt * .55)); this.windT += dt * w.wind * 6;
    const { sun, moon, sid } = sunMoon(ms); this.sunDir = sun; this.moonDir = moon; const el = sun.y, day = smooth(-.10, .12, el);
    if (Math.abs(el - this.lastEl) > .0015 || force) { this.lastEl = el; this.lutU.uS.value.copy(sun); const o = this.r.getRenderTarget(), tm = this.r.toneMapping; this.r.setRenderTarget(this.lut); this.r.render(this.lutScene, this.cam); this.r.setRenderTarget(o); }
    // sunlight colour after crossing the air (same air as the sky shader)
    const am = 1 / (Math.max(el, .0) + .15 * Math.pow(Math.max(93.885 - Math.acos(clamp(el, -1, 1)) / R, .2), -1.253)); const T = (b) => Math.exp(-b * Math.min(am, 40)); const sc = this.sunCol ??= new THREE.Color(); sc.setRGB(T(.055 + .02), T(.115 + .025), T(.27 + .03)).multiplyScalar(smooth(-.035, .03, el));
    const block = 1 - smooth(.35, .85, w.cover) * .93, moonUp = smooth(-.02, .25, moon.y), phase = .5 - .5 * sun.dot(moon), night = 1 - smooth(-.13, -.02, el), ml = night * moonUp * phase * .16 * block;
    const L = this.sun, useSun = el > -.03; const ld = useSun ? sun : moon; this.lightDir = ld; if (useSun) { L.color.copy(sc); L.intensity = 5.2 * block; } else { L.color.setRGB(.62, .75, 1); L.intensity = ml * 1.6; } const m = Math.max(L.color.r, L.color.g, L.color.b, 1e-4); L.color.multiplyScalar(1 / m); L.intensity *= useSun ? m : 1; if (this.flash > .02) { L.color.setRGB(.8, .87, 1); L.intensity += this.flash * 7; }
    const ldv = V3().copy(ld); ldv.y = Math.max(ldv.y, .07); ldv.normalize(); if (p) { const c = L.shadow.camera, tx = (c.right - c.left) / L.shadow.mapSize.x, q = this.snap(p, ldv, tx); L.target.position.copy(q); L.position.copy(q).addScaledVector(ldv, 200); L.target.updateMatrixWorld(); }
    const glow = night * .062 * (1 + w.cover * 1.6 + w.fog), nc = [.019 + ml * .05, .024 + ml * .07, .040 + ml * .11]; const cover = clamp(w.cover), dark = clamp(w.dark);
    for (const d of [this.dome, this.envDome]) { const u = d.material.uniforms; u.uS.value.copy(sun); u.uM.value.copy(moon); u.uSunC.value.copy(sc).multiplyScalar(1.5); u.uT.value += dt; u.uCover.value = cover; u.uDark.value = dark; u.uStars.value = night * (1 - w.fog) * .9; u.uCirrus.value = w.cirrus; u.uWindT.value = this.windT; u.uFlash.value = this.flash; u.uGlow.value = glow; u.uSid.value = -sid; u.uNightC.value.setRGB(...nc).multiplyScalar(lerp(1, .25, day)); }
    this.flash = Math.max(0, this.flash - dt * 3.2);
    const hz = this.horizon(el, sc, day, cover, dark, glow, nc); U.uFogCol.value.copy(hz).multiply(this.tint); U.uFogSun.value.copy(hz).lerp(sc, .25 * block * day); U.uFogDen.value = .00013 + w.fog * w.fog * .022 + w.rain * .0009 + w.snow * .0022; U.uSunDir.value.copy(ld); U.uSunCol.value.copy(L.color).multiplyScalar(L.intensity); U.uNight.value = clamp(1.05 - smooth(-.09, .05, el) + dark * day * .35); U.uWind.value = w.wind;
    this.night = night; this.day = day; this.envT -= dt; const key = [Math.round(Math.asin(el) / R * 2), Math.round(cover * 12), Math.round(dark * 8), Math.round(w.fog * 6), this.tint.getHex(), night > .5 ? Math.round(moon.y * 8) : 0].join();
    if ((key !== this.envKey && this.envT < 0) || force) { this.envKey = key; this.envT = this.tier.envEvery; const old = this.rt; this.rt = this.pm.fromScene(this.envScene, 0, .1, 100); this.scene.environment = this.rt.texture; old?.dispose(); }
    this.scene.environmentIntensity = lerp(1, .85, night); /* a low winter sun leaves streets in the shade: the eye opens up */ const target = lerp(.62 * lerp(1, 2.15, smooth(.82, .30, el)), 2.5, night) * lerp(1, 1.25, dark * day); this.exposure = force || !this.exposure ? target : lerp(target, this.exposure, Math.exp(-dt * .8)); this.r.toneMappingExposure = this.exposure * (this.userExp || 1);
  }
  snap(p, d, tx) { const r = V3(d.z, 0, -d.x).normalize(), u = V3().crossVectors(d, r), a = Math.round(p.dot(r) / tx) * tx, b = Math.round(p.dot(u) / tx) * tx; return r.multiplyScalar(a).addScaledVector(u, b).addScaledVector(d, p.dot(d)); }
  horizon(el, sc, day, cover, dark, glow, nc) { const c = new THREE.Color(), s = smooth(-.12, .35, el); c.setRGB(lerp(.10, .50, s), lerp(.095, .62, s), lerp(.13, .80, s)).multiplyScalar(Math.pow(smooth(-.16, .22, el), 1.4) * 1.05); const g = c.r * .35 + c.g * .5 + c.b * .15; c.lerp(new THREE.Color(g, g, g * 1.04), cover * .75); c.multiplyScalar(1 - dark * .55); c.r += nc[0] + glow * .85; c.g += nc[1] + glow * .5; c.b += nc[2] + glow * .32; return c; }
}
