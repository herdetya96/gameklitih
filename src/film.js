// The camera: everything that happens between lighting the scene and the screen.
//  1. scene    linear HDR; alpha is 1 plus how strongly a surface shines by itself
//  2. ao       ambient occlusion from the depth buffer, half size
//  3. air      light scattered by humid air inside lamp and headlight cones, half size
//  4. bloom    blurred copies of the self-lit part only (alpha above 1)
//  5. grade    tone curve, blue shadows, warm lights, contrast, vignette, grain
import * as T from 'three';
import {U, shadowMat} from './materials.js';

const MAXC = 18, VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const DEPTH = `
uniform sampler2D tDepth; uniform mat4 uPI; uniform vec2 uNF;
vec3 viewAt(vec2 uv,float d){ vec4 p=uPI*vec4(vec3(uv,d)*2.-1.,1.); return p.xyz/p.w; }
float dAt(vec2 uv){ return texture2D(tDepth,uv).x; }
float lin(float d){ return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
`;
// Spiral of samples in a view-space disc that shrinks with distance; big radius for
// building corners, small one for the gap under a bike.
const AO = `varying vec2 vUv; uniform vec2 uPx; uniform mat4 uP; ${DEPTH}
void main(){ float d=dAt(vUv); if(d>=.99999){ gl_FragColor=vec4(1.,1e4,0.,1.); return; } vec3 P=viewAt(vUv,d); vec2 e=uPx*1.5;
  vec3 a=viewAt(vUv+vec2(e.x,0.),dAt(vUv+vec2(e.x,0.)))-P,b=P-viewAt(vUv-vec2(e.x,0.),dAt(vUv-vec2(e.x,0.))),c=viewAt(vUv+vec2(0.,e.y),dAt(vUv+vec2(0.,e.y)))-P,f=P-viewAt(vUv-vec2(0.,e.y),dAt(vUv-vec2(0.,e.y)));
  vec3 X=abs(a.z)<abs(b.z)?a:b,Y=abs(c.z)<abs(f.z)?c:f,N=cross(X,Y); float nl=dot(N,N); N=nl>1e-18?N*inversesqrt(nl):vec3(0.,0.,1.);
  float o=0.,ph=ign(gl_FragCoord.xy)*6.2832,z=max(-P.z,.3); const int K=14; for(int i=0;i<K;i++){ float t=(float(i)+.5)/float(K),R=(i-(i/2)*2==0)?.42:1.5,an=ph+float(i)*2.39996; vec2 q=vUv+vec2(cos(an),sin(an))*sqrt(t)*R*vec2(uP[0][0],uP[1][1])*.5/z; if(q.x<0.||q.x>1.||q.y<0.||q.y>1.) continue;
    vec3 v=viewAt(q,dAt(q))-P; float vv=dot(v,v),vn=dot(v,N)-.015-.0012*z; o+=max(vn,0.)/(vv+.02)*sqrt(vv+.02)*smoothstep(R*R*1.7,R*R*.2,vv); }
  float ao=1.-clamp(o/float(K)*1.75,0.,1.); gl_FragColor=vec4(mix(1.,ao,smoothstep(85.,45.,z)),z,0.,1.); }`;
const AOBLUR = `varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uDir; void main(){ vec2 c=texture2D(tMap,vUv).rg; float s=c.r,w=1.; for(int i=-3;i<=3;i++){ if(i==0) continue; vec2 q=texture2D(tMap,vUv+uDir*float(i)).rg; float k=exp(-float(i*i)*.14)*exp(-abs(q.g-c.g)*7./(1.+c.g*.09)); s+=q.r*k; w+=k; } gl_FragColor=vec4(s/w,c.g,0.,1.); }`;
// Closed-form single scattering of a point light along the view ray, cut to its cone.
// No marching, so no banding: the 1/d2 falloff itself makes the beam thin out with distance.
const AIR = `varying vec2 vUv; uniform vec4 uC[${MAXC}],uA[${MAXC}],uK[${MAXC}]; uniform int uN; uniform vec3 uEye; uniform mat4 uCW; uniform float uHumid,uTime; ${DEPTH}
float h31(vec3 p){ p=fract(p*vec3(.1031,.11369,.13787)); p+=dot(p,p.yzx+19.19); return fract((p.x+p.y)*p.z); }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
// overlap of a ray with a forward cone of half-angle cosine ca, between 0 and T
vec2 cone(vec3 o,vec3 r,vec3 A,float ca,float T){ float dv=dot(r,A),co=dot(o,A),c2=ca*ca,a=dv*dv-c2,b=dv*co-dot(r,o)*c2,c=co*co-dot(o,o)*c2,D=b*b-a*c; bool in0=co>0.&&c>0.; if(abs(a)<1e-5) a=1e-5; if(D<0.) return in0?vec2(0.,T):vec2(0.); D=sqrt(D); float t0=(-b-D)/a,t1=(-b+D)/a; if(t0>t1){ float s=t0; t0=t1; t1=s; }
  bool f0=co+t0*dv>0.,f1=co+t1*dv>0.; if(a<0.){ if(!f0||!f1) return vec2(0.); return vec2(clamp(t0,0.,T),clamp(t1,0.,T)); } // crosses the cone
  if(in0){ float e=T; if(t0>0.&&f0) e=min(e,t0); if(t1>0.&&f1) e=min(e,t1); return vec2(0.,e); } float s=T; if(t0>0.&&f0) s=min(s,t0); if(t1>0.&&f1) s=min(s,t1); return vec2(s,T); }
void main(){ float d=dAt(vUv); vec3 V=viewAt(vUv,min(d,.99999)); float T=min(length(V),160.); vec3 r=normalize((uCW*vec4(V,0.)).xyz),o=uEye,s=vec3(0.);
  for(int i=0;i<${MAXC};i++){ if(i>=uN) break; vec3 L=uC[i].xyz-o; float rng=uC[i].w; float tc=dot(L,r); vec3 pc=o+r*clamp(tc,0.,T)-uC[i].xyz; float h2=dot(pc,pc); if(h2>rng*rng) continue; float h=sqrt(max(dot(L,L)-tc*tc,1e-4))+.10; float sum=0.; vec2 last=vec2(0.);
    for(int k=0;k<3;k++){ float ca=mix(uA[i].w,1.,k==0?0.:k==1?.30:.62); vec2 q=cone(-L,r,uA[i].xyz,ca,T); if(q.y>q.x){ sum+=(atan((q.y-tc)/h)-atan((q.x-tc)/h))/h; last=q; } }
    if(sum<=0.) continue; float m=clamp(tc,last.x,last.y); vec3 w=o+r*m; float dl=length(w-uC[i].xyz),fg=exp(-m*.012),fade=smoothstep(rng,rng*.15,dl); float den=.62+.76*n3(w*.55+vec3(uTime*.10,-uTime*.03,uTime*.07)); s+=uK[i].rgb*sum*.3333*fg*fade*den; }
  gl_FragColor=vec4(min(s*uHumid,vec3(8.)),1.); }`;
const BRIGHT = `varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uPx; bool bad(float v){ return (floatBitsToUint(v)&0x7f800000u)==0x7f800000u; }
vec3 g(vec2 o){ vec4 c=texture2D(tMap,vUv+o*uPx); if(bad(c.r)||bad(c.g)||bad(c.b)||bad(c.a)) return vec3(0.); vec3 q=clamp(c.rgb,0.,24.)*clamp(c.a-1.,0.,1.); return q/(1.+.25*max(q.r,max(q.g,q.b))); }
void main(){ gl_FragColor=vec4((g(vec2(0.))*4.+g(vec2(1.,1.))+g(vec2(-1.,1.))+g(vec2(1.,-1.))+g(vec2(-1.,-1.)))*.125*1.12,1.); }`;
const DOWN = `varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uPx; vec3 g(float x,float y){ return texture2D(tMap,vUv+vec2(x,y)*uPx).rgb; }
void main(){ gl_FragColor=vec4(g(0.,0.)*.125+(g(-2.,-2.)+g(2.,-2.)+g(-2.,2.)+g(2.,2.))*.03125+(g(0.,-2.)+g(-2.,0.)+g(2.,0.)+g(0.,2.))*.0625+(g(-1.,-1.)+g(1.,-1.)+g(-1.,1.)+g(1.,1.))*.125,1.); }`;
const UP = `varying vec2 vUv; uniform sampler2D tMap,tLow; uniform vec2 uPx; uniform float uW; vec3 g(float x,float y){ return texture2D(tLow,vUv+vec2(x,y)*uPx).rgb; }
void main(){ vec3 b=(g(0.,0.)*4.+(g(-1.,0.)+g(1.,0.)+g(0.,-1.)+g(0.,1.))*2.+g(-1.,-1.)+g(1.,-1.)+g(-1.,1.)+g(1.,1.))/16.; gl_FragColor=vec4(texture2D(tMap,vUv).rgb+b*uW,1.); }`;
const GRADE = `varying vec2 vUv; uniform sampler2D tMap,tBloom,tAO,tAir; uniform float uRush,uTime,uAO,uBloom,uExp,uGrain; uniform vec2 uRes;
bool bad(float v){ return (floatBitsToUint(v)&0x7f800000u)==0x7f800000u; }
vec4 px(ivec2 p){ vec4 c=texelFetch(tMap,clamp(p,ivec2(0),textureSize(tMap,0)-1),0); return bad(c.r)||bad(c.g)||bad(c.b)||bad(c.a)?vec4(-1.):vec4(clamp(c.rgb,0.,60.),c.a); }
vec4 scene(vec2 uv){ ivec2 p=ivec2(uv*vec2(textureSize(tMap,0))); vec4 c=px(p); if(c.r<0.){ vec4 a=vec4(0.); float n=0.; for(int i=0;i<4;i++){ vec4 q=px(p+ivec2(i==0?1:i==1?-1:0,i==2?1:i==3?-1:0)); if(q.r>=0.){ a+=q; n+=1.; } } c=n>0.?a/n:vec4(0.,0.,0.,1.); } return c; }
vec3 aces(vec3 c){ mat3 A=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); c=A*c; c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081); return clamp(B*c,0.,1.); }
void main(){ vec2 d=vUv-vec2(.5,.47); d.x*=min(uRes.x/uRes.y,1.6)/1.25; float r=dot(d,d); vec4 s=scene(vUv); vec3 c=s.rgb;
  if(uRush>.01){ vec2 dd=vUv-vec2(.5,.46); float k=uRush*smoothstep(.05,.42,dot(dd,dd))*.275,j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); c=vec3(0.); for(int i=0;i<10;i++) c+=scene(vUv-dd*k*(float(i)+j)*.1).rgb; c*=.1; }
  float ao=mix(1.,texture2D(tAO,vUv).r,uAO); c*=mix(mix(vec3(ao*ao*.9+.1*ao),vec3(ao),.35),vec3(1.),clamp(s.a-1.,0.,1.)); c+=texture2D(tAir,vUv).rgb+texture2D(tBloom,vUv).rgb*uBloom;
  c=aces(c*uExp/.6); c=pow(c,vec3(.4545)); float l=dot(c,vec3(.2126,.7152,.0722));
  // split toning: blue-teal shadows, amber lights, then a gentle S for contrast
  float sh=1.-smoothstep(.02,.42,l),hi=smoothstep(.34,.92,l); c=mix(vec3(l),c,1.10); c*=mix(vec3(1.),vec3(.82,.965,1.20),sh*.75); c+=vec3(.000,.0035,.0125)*sh; c*=mix(vec3(1.),vec3(1.075,1.005,.885),hi*.80);
  vec3 x=clamp(c,0.,1.); c=mix(x,x*x*(3.-2.*x),.34); c*=1.-.50*smoothstep(.13,.70,r);
  float g=fract(sin(dot(floor(gl_FragCoord.xy*.75)+fract(uTime)*vec2(61.,113.),vec2(12.9898,78.233)))*43758.5453)+fract(sin(dot(gl_FragCoord.xy+fract(uTime*1.3)*vec2(37.,91.),vec2(39.346,11.135)))*24634.6345)-1.;
  c+=g*uGrain*(1.-.65*l); gl_FragColor=vec4(clamp(c,0.,1.),1.); }`;

export class Film {
  constructor(R, scene, cam, lite) {
    this.R = R; this.scene = scene; this.cam = cam; this.lite = lite; this.o = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.q = new T.Mesh(new T.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.qs = new T.Scene(); this.qs.add(this.q);
    const m = (f, u = {}) => new T.ShaderMaterial({vertexShader: VS, fragmentShader: f, uniforms: Object.fromEntries(Object.entries(u).map(([k, value]) => [k, value && typeof value === 'object' && 'value' in value ? value : {value}])), depthTest: false, depthWrite: false, blending: T.NoBlending, toneMapped: false});
    const V4 = () => Array.from({length: MAXC}, () => new T.Vector4()), dep = {tDepth: null, uPI: new T.Matrix4(), uNF: new T.Vector2(cam.near, cam.far)}, px = () => new T.Vector2();
    this.ao = m(AO, {...dep, uPx: px(), uP: new T.Matrix4()}); this.aob = m(AOBLUR, {tMap: null, uDir: px()}); this.air = m(AIR, {...dep, uPI: new T.Matrix4(), uC: V4(), uA: V4(), uK: V4(), uN: 0, uEye: new T.Vector3(), uCW: new T.Matrix4(), uHumid: 1, uTime: U.uTime});
    this.bright = m(BRIGHT, {tMap: null, uPx: px()}); this.down = m(DOWN, {tMap: null, uPx: px()}); this.up = m(UP, {tMap: null, tLow: null, uPx: px(), uW: 1});
    this.grade = m(GRADE, {tMap: null, tBloom: null, tAO: null, tAir: null, uRush: 0, uTime: U.uTime, uAO: 1, uBloom: 1, uExp: R.toneMappingExposure, uGrain: .026, uRes: px()});
    this.white = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); this.white.needsUpdate = true; this.cones = []; this.lamps = new LampShadows(R, scene);
  }
  rt(w, h, o = {}) { return new T.WebGLRenderTarget(Math.max(2, Math.round(w)), Math.max(2, Math.round(h)), {type: T.HalfFloatType, depthBuffer: false, ...o}); }
  size(w, h, full) {
    this.full = full; if (this.w === w && this.h === h && this.f === full) return; this.w = w; this.h = h; this.f = full; for (const t of this.all || []) { t.depthTexture?.dispose(); t.dispose(); }
    const d = new T.DepthTexture(w, h, T.UnsignedIntType); this.main = this.rt(w, h, {depthBuffer: true, depthTexture: d, samples: this.lite ? 2 : 4}); const k = full ? 2 : 4;
    this.a = full ? this.rt(w / 2, h / 2, {minFilter: T.LinearFilter}) : null; this.b = full ? this.rt(w / 2, h / 2) : null; this.fog = this.rt(w / k, h / k); this.mips = []; let bw = w / 2, bh = h / 2; for (let i = 0; i < 7 && Math.min(bw, bh) > 6; i++) { this.mips.push([this.rt(bw, bh), this.rt(bw, bh)]); bw /= 2; bh /= 2; }
    this.all = [this.main, this.a, this.b, this.fog, ...this.mips.flat()].filter(Boolean); this.grade.uniforms.uRes.value.set(w, h);
  }
  pass(mat, to) { this.q.material = mat; this.R.setRenderTarget(to); this.R.render(this.qs, this.o); }
  // cones: {p: [x,y,z], d: [x,y,z], cos, range, rgb, k}, strongest first
  setCones(list, humid) {
    this.list = list; this.humid = humid; }
  bend(fn) { // put the cones where the bent street shows them
    const {list = [], humid = 1} = this;
    const u = this.air.uniforms, n = Math.min(list.length, this.lite ? 9 : MAXC); u.uN.value = n; u.uHumid.value = humid;
    for (let i = 0; i < n; i++) { const c = list[i], a = fn(c.p[0], c.p[2]), b = fn(c.p[0] + c.d[0] * 3, c.p[2] + c.d[2] * 3), dx = (b[0] - a[0]) / 3, dz = (b[1] - a[1]) / 3, m = Math.hypot(dx, c.d[1], dz) || 1; u.uC.value[i].set(a[0], c.p[1], a[1], c.range); u.uA.value[i].set(dx / m, c.d[1] / m, dz / m, c.cos); u.uK.value[i].set(c.rgb[0] * c.k, c.rgb[1] * c.k, c.rgb[2] * c.k, 0); }
  }
  render() {
    const {R, cam} = this, tm = R.toneMapping, su = R.shadowMap.autoUpdate; if (this.full) this.lamps.render(cam); else U.uLampN.value = 0;
    R.toneMapping = T.NoToneMapping; R.setRenderTarget(this.main); R.render(this.scene, cam); R.shadowMap.autoUpdate = false;
    for (const s of [this.ao, this.air]) { s.uniforms.tDepth.value = this.main.depthTexture; s.uniforms.uPI.value.copy(cam.projectionMatrixInverse); s.uniforms.uNF.value.set(cam.near, cam.far); }
    if (this.full) { this.ao.uniforms.uP.value.copy(cam.projectionMatrix); this.ao.uniforms.uPx.value.set(1 / this.w, 1 / this.h); this.pass(this.ao, this.a); const s = this.aob.uniforms; s.tMap.value = this.a.texture; s.uDir.value.set(1 / this.a.width, 0); this.pass(this.aob, this.b); s.tMap.value = this.b.texture; s.uDir.value.set(0, 1 / this.a.height); this.pass(this.aob, this.a); }
    this.air.uniforms.uEye.value.setFromMatrixPosition(cam.matrixWorld); this.air.uniforms.uCW.value.copy(cam.matrixWorld); this.air.uniforms.uCW.value.setPosition(0, 0, 0); this.pass(this.air, this.fog);
    const M = this.mips; this.bright.uniforms.tMap.value = this.main.texture; this.bright.uniforms.uPx.value.set(1 / this.w, 1 / this.h); this.pass(this.bright, M[0][0]);
    for (let i = 1; i < M.length; i++) { const s = this.down.uniforms, p = M[i - 1][0]; s.tMap.value = p.texture; s.uPx.value.set(1 / p.width, 1 / p.height); this.pass(this.down, M[i][0]); }
    let low = M[M.length - 1][0]; for (let i = M.length - 2; i >= 0; i--) { const s = this.up.uniforms; s.tMap.value = M[i][0].texture; s.tLow.value = low.texture; s.uPx.value.set(1 / low.width, 1 / low.height); s.uW.value = .92; this.pass(this.up, M[i][1]); low = M[i][1]; }
    const g = this.grade.uniforms; g.tMap.value = this.main.texture; g.tBloom.value = low.texture; g.tAO.value = this.full ? this.a.texture : this.white; g.tAir.value = this.fog.texture; g.uBloom.value = .30; this.pass(this.grade, null);
    R.toneMapping = tm; R.shadowMap.autoUpdate = su;
  }
}

// Soft shadows from the two street lamps nearest the action. Each writes distance into its
// own map; materials.js searches it for blockers and widens the blur with their height.
const SZ = 768;
class LampShadows {
  constructor(R, scene) {
    this.R = R; this.scene = scene; this.s = [0, 1].map(() => { const c = new T.PerspectiveCamera(132, 1, .35, 26); c.layers.set(1); return {c, k: 0, lamp: null, rt: new T.WebGLRenderTarget(SZ, SZ, {type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter})}; });
    U.uSh0.value = this.s[0].rt.texture; U.uSh1.value = this.s[1].rt.texture; this.bias = new T.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
  }
  // lamps: [x, y, z], already sorted by distance to the player
  aim(lamps, dt) {
    const want = lamps.slice(0, 2), S = this.s;
    for (const s of S) { const keep = s.lamp && lamps.slice(0, 3).includes(s.lamp) && !(want.length === 2 && !want.includes(s.lamp)); s.k += ((keep ? 1 : 0) - s.k) * Math.min(1, dt * (keep ? 4 : 9)); if (!keep && s.k < .04) { const free = want.find(l => !S.some(q => q.lamp === l)); s.lamp = free || null; s.k = 0; if (free) { s.c.position.set(free[0], free[1] - .12, free[2]); s.c.up.set(0, 0, 1); s.c.lookAt(free[0], 0, free[2]); s.c.updateMatrixWorld(); } } }
  }
  render() {
    const {R, scene} = this, bg = scene.background, au = R.shadowMap.autoUpdate, cc = R.getClearColor(new T.Color()), ca = R.getClearAlpha(); let n = 0; R.shadowMap.autoUpdate = false; scene.overrideMaterial = shadowMat; R.setClearColor(0xffffff, 1);
    this.s.forEach((s, i) => { const on = s.lamp && s.k > .02; U.uLa.value[i].set(s.c.position.x, s.c.position.y, s.c.position.z, on ? s.k : 0); if (!on) return; n++; U.uLm.value[i].copy(this.bias).multiply(s.c.projectionMatrix).multiply(s.c.matrixWorldInverse); U.uFrom.value.copy(s.c.position); R.setRenderTarget(s.rt); R.clear(); R.render(scene, s.c); });
    scene.overrideMaterial = null; scene.background = bg; R.setClearColor(cc, ca); R.shadowMap.autoUpdate = au; U.uLampN.value = n ? 1 : 0;
  }
}
