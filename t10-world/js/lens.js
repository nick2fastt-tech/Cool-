// The camera of the phone engine: film colours, light that glows, rays of sunlight, and a sharp picture as big as the screen.
import { THREE } from './util.js';
import { blit, pass } from './lite.js';
/** how film sees light: bright things turn softly white instead of loud, colours stay natural. used by every surface, in both engines */
const FILM = `vec3 CustomToneMapping( vec3 color ) {
 vec3 c=color*(toneMappingExposure*1.30); c=mat3(.842479,.0423282,.0423757,.0784336,.878469,.0784336,.0792237,.0791661,.879143)*c; c=clamp(log2(max(c,vec3(1e-6)))*.0606061+.755996,0.,1.);
 vec3 d=c*c,e=d*d; c=15.5*e*d-40.14*e*c+31.96*e-6.868*d*c+.4298*d+.1191*c-.00232; c=max(c,vec3(0.)); c=c*(c*.40+.60)*1.04; float l=dot(c,vec3(.2126,.7152,.0722)); c=vec3(l)+(c-l)*(.72+.50*smoothstep(.03,.30,l));
 c=mat3(1.196879,-.0528969,-.0529716,-.0980209,1.151903,-.0980435,-.0990297,-.0989612,1.151074)*c; return pow(clamp(c,0.,1.),vec3(2.2)); }`;
export function film(r) { const C = THREE.ShaderChunk, k = 'vec3 CustomToneMapping( vec3 color ) { return color; }'; if (C.tonemapping_pars_fragment.includes(k)) C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace(k, FILM); r.toneMapping = THREE.CustomToneMapping; }
const V2 = (x = 0, y = 0) => new THREE.Vector2(x, y), val = v => ({ value: v });
export class Lens {
  constructor(r) {
    this.r = r; this.ok = true; this.full = true; const H = 'varying vec2 vUv; uniform sampler2D t; uniform vec2 px;\n';
    /* what glows: everything very bright. the fourth number keeps how bright the place is, softly */
    this.first = pass(H + `void main(){ vec3 s=vec3(0.); float a=0.; for(int i=0;i<4;i++){ vec3 c=texture2D(t,vUv+px*vec2(i<2?-1.:1.,(i&1)==0?-1.:1.)).rgb; float l=dot(c,vec3(.3,.59,.11)); s+=c*c*smoothstep(.72,1.,max(l,max(c.r,max(c.g,c.b))*.93)); a+=l; } gl_FragColor=vec4(s*.25,a*.25); }`, { t: val(null), px: val(V2()) }, { blending: THREE.NoBlending });
    this.down = pass(H + `void main(){ gl_FragColor=texture2D(t,vUv)*.4+(texture2D(t,vUv+px)+texture2D(t,vUv-px)+texture2D(t,vUv+vec2(px.x,-px.y))+texture2D(t,vUv+vec2(-px.x,px.y)))*.15; }`, { t: val(null), px: val(V2()) }, { blending: THREE.NoBlending });
    this.up = pass(H + `uniform sampler2D b; void main(){ vec4 c=(texture2D(t,vUv+px)+texture2D(t,vUv-px)+texture2D(t,vUv+vec2(px.x,-px.y))+texture2D(t,vUv+vec2(-px.x,px.y)))*.25; gl_FragColor=mix(texture2D(b,vUv),c,vec4(.58,.58,.58,.8)); }`, { t: val(null), b: val(null), px: val(V2()) }, { blending: THREE.NoBlending });
    /* the sky near the sun, drawn out away from it: rays between leaves and houses */
    this.rays = pass(H + `uniform vec2 sun; uniform float asp; float m(vec2 p){ vec4 c=texture2D(t,p); vec2 e=abs(p-.5); float d=length((p-sun)*vec2(asp,1.)); return (1.-c.a)*smoothstep(.95,.05,d)*step(max(e.x,e.y),.5); } void main(){ vec2 d=(sun-vUv)*.055; vec2 p=vUv+d*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583)))); float s=0.,w=1.; for(int i=0;i<14;i++){ s+=m(p)*w; w*=.93; p+=d; } gl_FragColor=vec4(vec3(s*.1),1.); }`, { t: val(null), px: val(V2()), sun: val(V2()), asp: val(1) }, { blending: THREE.NoBlending });
    this.fin = pass(`varying vec2 vUv; uniform sampler2D t,b,y; uniform vec2 sz; uniform vec3 rc; uniform float gl,ra,hurt,sh,cl,vg,day,time;
void main(){
#ifdef PLAIN
 vec3 c=texture2D(t,vUv).rgb;
#else
 /* makes the picture bigger without blocks or blur: five looks that know where the edge runs, never brighter or darker than what is there */
 vec2 p=vUv*sz,a=floor(p-.5)+.5,f=p-a,i=1./sz; vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f); w0*=sh; w3*=sh; vec2 w=1.-w0-w3,o=a+w2/(w1+w2); vec2 A=(a-1.)*i,B=(a+2.)*i; o*=i;
 vec3 m=texture2D(t,o).rgb,l=texture2D(t,vec2(A.x,o.y)).rgb,r=texture2D(t,vec2(B.x,o.y)).rgb,u=texture2D(t,vec2(o.x,A.y)).rgb,d=texture2D(t,vec2(o.x,B.y)).rgb; float k=w.x*w.y,kl=w0.x*w.y,kr=w3.x*w.y,ku=w.x*w0.y,kd=w.x*w3.y; vec3 c=(m*k+l*kl+r*kr+u*ku+d*kd)/(k+kl+kr+ku+kd);
 vec3 lo=min(m,min(min(l,r),min(u,d))),hi=max(m,max(max(l,r),max(u,d))); c=clamp(c,lo-(hi-lo)*.10,hi+(hi-lo)*.10);
 vec4 g=texture2D(b,vUv); float y0=dot(c,vec3(.3,.59,.11)); /* places stand out from what is around them */ c*=1.+clamp((y0-g.a)/(g.a+.16),-.5,.6)*cl*smoothstep(0.,.10,y0)*(1.-smoothstep(.72,1.,y0)); vec3 e=g.rgb*gl; if(ra>.002) e+=rc*(texture2D(y,vUv).r*ra); c=1.-(1.-min(c,1.))*(1.-min(e,.9));
#endif
 float q=dot(c,vec3(.3,.59,.11)); /* shade a little cooler, light a little warmer */ c*=mix(mix(vec3(1.),vec3(.955,1.,1.055),day),mix(vec3(1.),vec3(1.022,1.004,.962),day),smoothstep(.10,.72,q)); vec2 v=vUv-.5; float z=dot(v,v); c*=1.-z*z*vg; if(hurt>0.) c=mix(c,c*vec3(1.25,.22,.18),hurt*smoothstep(.06,.5,z));
 gl_FragColor=vec4(c+(fract(52.98*fract(dot(gl_FragCoord.xy+fract(time)*61.,vec2(.0671,.00583))))-.5)*.008,1.); }`, { t: val(null), b: val(null), y: val(null), sz: val(V2()), rc: val(new THREE.Color()), gl: val(.7), ra: val(0), hurt: val(0), sh: val(1.35), cl: val(.30), vg: val(.55), day: val(1), time: val(0) }, { blending: THREE.NoBlending });
    this.bare = this.fin.clone(); this.bare.defines = { PLAIN: 1 }; this.rt = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }); /* its depth is made by hand below */ this.rt.isXRRenderTarget = true; /* surfaces draw here exactly as they would on the screen */ this.rt.texture.colorSpace = THREE.SRGBColorSpace; this.S = V2(); this.at = new THREE.Vector3();
  }
  /** w, h: how big the world is drawn. lv: how much the chip may do */
  size(w, h, lv = 9) {
    w = Math.max(2, w | 0); h = Math.max(2, h | 0); this.full = lv > 1; if (this.w === w && this.h === h || !this.ok) return; this.w = w; this.h = h; const r = this.r, gl = r.getContext(), P = r.properties; this.free();
    const n = Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), rb = (f, a) => { const b = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, f, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, b); return b; };
    this.fm = gl.createFramebuffer(); r.state.bindFramebuffer(gl.FRAMEBUFFER, this.fm); this.rc = rb(gl.RGBA8, gl.COLOR_ATTACHMENT0); this.rd = rb(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT); gl.bindRenderbuffer(gl.RENDERBUFFER, null); let ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    this.out = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: false }); r.initRenderTarget(this.out); this.fr = P.get(this.out).__webglFramebuffer; r.state.bindFramebuffer(gl.FRAMEBUFFER, null); if (!ok) { this.ok = false; this.free(); return; }
    this.rt.setSize(w, h); P.get(this.rt).__webglFramebuffer = this.fm; const o = { type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: false }; this.L = []; let a = w, b = h; for (const k of [4, 2, 2, 2]) { a = Math.max(2, Math.round(a / k)); b = Math.max(2, Math.round(b / k)); this.L.push([new THREE.WebGLRenderTarget(a, b, o), new THREE.WebGLRenderTarget(a, b, o)]); }
  }
  free() { const gl = this.r.getContext(); if (this.fm) { gl.deleteFramebuffer(this.fm); gl.deleteRenderbuffer(this.rc); gl.deleteRenderbuffer(this.rd); this.fm = null; } this.out?.dispose(); this.out = null; for (const l of this.L || []) for (const t of l) t.dispose(); this.L = null; }
  /** o: { hurt, time, sun: direction, sunK: how strong, col, day } */
  render(scene, cam, o = {}) {
    const r = this.r, gl = r.getContext(); if (!this.ok || !this.fm) { r.render(scene, cam); return; } r.setRenderTarget(this.rt); r.render(scene, cam);
    /* smooth edges: four looks per pixel become one. nothing that is not needed any more is carried to memory */
    const w = this.w, h = this.h, S = r.state; S.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fm); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]); S.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.fr); gl.disable(gl.SCISSOR_TEST); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]); S.bindFramebuffer(gl.READ_FRAMEBUFFER, null); S.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null); r.setRenderTarget(null);
    const src = this.out.texture, M = this.full ? this.fin : this.bare, F = M.uniforms; F.t.value = src; F.sz.value.set(w, h); F.hurt.value = o.hurt || 0; F.time.value = o.time || 0; F.day.value = o.day ?? 1;
    if (this.full) {
      const L = this.L, set = (m, s, rt, k = 1) => { m.uniforms.t.value = s.texture; m.uniforms.px.value.set(k / s.width, k / s.height); blit(m, rt); }; set(this.first, this.out, L[0][0]); for (let i = 1; i < 4; i++) set(this.down, L[i - 1][0], L[i][0], 1.5); let c = L[3][0]; for (let i = 2; i >= 0; i--) { this.up.uniforms.b.value = L[i][0].texture; set(this.up, c, L[i][1], 1); c = L[i][1]; } F.b.value = c.texture;
      let k = 0; if (o.sun && o.sunK > .01) { const p = this.at.copy(cam.position).addScaledVector(o.sun, 1000).project(cam), f = cam.getWorldDirection(this.fw ||= new THREE.Vector3()).dot(o.sun); if (f > .05) { const x = Math.abs(p.x), y = Math.abs(p.y); k = o.sunK * Math.max(0, Math.min(1, (1.9 - Math.max(x, y)) / .9)) * Math.min(1, f * 4); if (k > .01) { const R = this.rays.uniforms; R.sun.value.set(p.x * .5 + .5, p.y * .5 + .5); R.asp.value = w / h; set(this.rays, this.out, L[1][0]); F.y.value = L[1][0].texture; F.rc.value.copy(o.col); } } } F.ra.value = k;
    }
    blit(M, null);
  }
}
