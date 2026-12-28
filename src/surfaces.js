// Every surface in the city, computed on the GPU while the game loads. No image files.
// Two texture arrays, one layer per surface:
//   tC  rgb albedo (square-root encoded), a wear field: high where age bites first
//       (fallen plaster, rust, scratched paint, peeling wood)
//   tN  rg tangent normal, b roughness, a height
import * as T from 'three';

// name and how many metres one repeat covers
export const SURF = [['plester', 2.4], ['genteng', 1.4], ['bata', 1.2], ['kayu', 1.6], ['rolling', 1.0], ['paving', 2.4], ['aspal', 2.4], ['beton', 2.4], ['rumput', 2.4], ['cat', 1.2], ['kain', .8], ['plastik', 1.0]];

const LIB = `
precision highp float; precision highp int;
varying vec2 vUv; uniform int L; uniform float S, PX;
float hs(vec2 i){ uvec2 q=uvec2(ivec2(i)+4096)*uvec2(1597334677u,3812015801u); uint n=(q.x^q.y)*1597334677u; n^=n>>15; n*=2246822519u; n^=n>>13; return float(n>>8)/16777216.; }
float hp(vec2 i,vec2 P,float k){ return hs(mod(i,P)+vec2(k*61.,k*37.)); }
float vn(vec2 p,vec2 P,float k){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(hp(i,P,k),hp(i+vec2(1,0),P,k),f.x),mix(hp(i+vec2(0,1),P,k),hp(i+vec2(1,1),P,k),f.x),f.y); }
float nz(vec2 p,float a,float b,float k){ return vn(p*vec2(a,b),vec2(a,b),k); }
float fbm(vec2 p,float f,float k){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*nz(p,f,f,k+float(i)); f*=2.; a*=.5; } return s/.97; }
// periodic cells: x distance to nearest centre, y distance to the border, z id
vec3 cell(vec2 p,float P,float k){ vec2 q=p*P,i=floor(q),f=fract(q); vec2 mr=vec2(0.),mg=vec2(0.); float md=9.,id=0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),o=vec2(hp(i+g,vec2(P),k),hp(i+g,vec2(P),k+1.)),r=g+o-f; float d=dot(r,r); if(d<md){ md=d; mr=r; mg=g; id=hp(i+g,vec2(P),k+2.); } }
  float e=9.; for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ vec2 g=mg+vec2(x,y),o=vec2(hp(i+g,vec2(P),k),hp(i+g,vec2(P),k+1.)),r=g+o-f; if(dot(mr-r,mr-r)>1e-5) e=min(e,dot(.5*(mr+r),normalize(r-mr))); }
  return vec3(sqrt(md),e,id); }
// hairline cracks: warped cell borders, kept only where the wall is weak
float crack(vec2 p,float P,float k,float w,float amt){ vec2 q=p+(vec2(fbm(p,8.,k),fbm(p,8.,k+7.))-.5)*.13+(vec2(nz(p,64.,64.,k+3.),nz(p,64.,64.,k+4.))-.5)*.010;
  float e=cell(q,P,k+20.).y/P, a=smoothstep(1.-amt,1.-amt+.16,fbm(p,4.,k+31.)*1.25), ww=w*(.35+1.1*nz(p,24.,24.,k+9.)); return a*smoothstep(ww,ww*.25,e); }
// random straight strokes
float scratch(vec2 p,float P,float k,float len,float w,float dens){ vec2 q=p*P,i=floor(q),f=fract(q); float m=0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),c=i+g; if(hp(c,vec2(P),k)>dens) continue; float a=(hp(c,vec2(P),k+1.)-.5)*1.5+(hp(c,vec2(P),k+4.)>.8?1.4:0.),l=len*(.25+.75*hp(c,vec2(P),k+2.)); vec2 o=g+vec2(hp(c,vec2(P),k+5.),hp(c,vec2(P),k+6.))-f,d=vec2(cos(a),sin(a)); float t=clamp(-dot(o,d),-l,l); float e=length(o+d*t); float s=1.-abs(t)/l; m=max(m,smoothstep(w,w*.2,e)*sqrt(max(s,0.))*(.4+.6*hp(c,vec2(P),k+3.))); }
  return m; }

// p.y runs down the wall. h in metres.
void surf(vec2 p,out vec3 c,out float m,out float h,out float r){
  float f=fbm(p,5.,1.),g=fbm(p,24.,2.),n=nz(p,240.,240.,3.); c=vec3(.31); m=f; h=0.; r=.8;
  if(L==0){ // plaster: trowel swirls, runs of dirt, cracks with lifted edges
    float k=crack(p,3.,5.,.0040,.62),k2=crack(p,9.,11.,.0022,.42),run=nz(p+vec2(.02*f,0.),70.,3.,6.)*nz(p,18.,2.,7.);
    c=vec3(.316,.307,.288)*(.78+.30*f+.18*g); c*=1.-.30*smoothstep(.30,.62,run); c=mix(c,vec3(.30,.27,.20),.35*smoothstep(.55,.8,fbm(p,7.,14.))); c*=1.-.80*max(k,k2*.7);
    float pore=smoothstep(.93,.98,nz(p,150.,150.,8.)); c*=1.-.35*pore; h=.0016*f+.0008*nz(p,14.,46.,9.)+.00035*n-.0040*k-.0018*k2-.0008*pore; r=.80+.14*g; m=.62*fbm(p,4.,40.)+.30*g+.30*max(k,k2); }
  else if(L==1){ // clay roof tiles, overlapping rows
    vec2 q=p*vec2(5.,5.),i=floor(q),t=fract(q); float v=hp(i,vec2(5.),50.); float w=sin((t.x-.12)*6.2832); h=.022*(.5+.5*w)+.020*t.y-.012*smoothstep(.93,1.,t.y); float ed=smoothstep(.0,.07,1.-t.y)*smoothstep(0.,.03,t.x)*smoothstep(1.,.97,t.x);
    c=mix(vec3(.50,.20,.095),vec3(.62,.30,.16),v)*(.70+.5*f)*(.62+.38*ed); c=mix(c,vec3(.15,.15,.09),.75*smoothstep(.55,.75,fbm(p,6.,52.)+.12*(1.-t.y))); h+=.0010*g+.0005*n; r=.78+.15*g; m=f; }
  else if(L==2){ // brick: 5 across, 16 courses, every one a little different
    vec2 q=p*vec2(5.,16.); q.x+=.5*mod(floor(q.y),2.); vec2 i=floor(q),t=fract(q)-.5; float v=hp(i,vec2(5.,16.),60.),v2=hp(i,vec2(5.,16.),61.); vec2 wob=(vec2(nz(p,50.,50.,62.),nz(p,50.,50.,63.))-.5)*vec2(.05,.13);
    vec2 a=abs(t+wob)-vec2(.5-.030,.5-.105); float d=max(a.x,a.y*.32); float b=smoothstep(.012,-.022,d),chip=smoothstep(.84,.97,nz(p,38.,38.,64.)+.22*smoothstep(-.05,0.,d)); b*=1.-.8*chip;
    vec3 br=mix(vec3(.40,.135,.075),vec3(.60,.27,.15),v); br=mix(br,vec3(.24,.10,.08),step(.86,v2)); br*=.72+.55*g; vec3 mo=vec3(.42,.39,.34)*(.65+.5*g); c=mix(mo,br,b); c=mix(c,vec3(.62,.58,.52),.35*smoothstep(.62,.8,fbm(p,5.,66.))*b);
    h=.0085*b*(1.+.25*(v-.5))+.0013*g*b+.0007*n-.0010*smoothstep(.86,.95,nz(p,110.,110.,67.)); r=mix(.95,.80+.12*g,b); m=fbm(p,6.,68.); }
  else if(L==3){ // planks: grain, knots, gaps
    float q=p.x*8.,i=floor(q),t=fract(q),v=hp(vec2(i,0.),vec2(8.),70.); vec2 kn=vec2(t-.5,(fract(p.y*2.+v*5.)-.5)*4.); float kd=length(kn*vec2(1.,.55)),kk=step(.70,v)*smoothstep(.26,.05,kd);
    float gr=nz(p+vec2(.012*nz(p,8.,6.,71.),0.),150.,5.,72.)*.6+nz(p,300.,9.,73.)*.4; gr=mix(gr,.5+.5*sin(kd*55.),smoothstep(.34,.12,kd)*step(.70,v)); float gap=smoothstep(.0,.045,t)*smoothstep(1.,.955,t);
    c=mix(vec3(.34,.175,.080),vec3(.56,.33,.17),v)*(.55+.75*gr)*(1.-.55*kk); c*=.25+.75*gap; h=.0045*gap+.0011*gr+.0012*(v-.5)-.0010*kk; r=.62+.25*gr; m=.55*f+.45*nz(p,90.,7.,74.); }
  else if(L==4){ // roller shutter: curved slats; the wear field drives the rust in the seams
    float q=p.y*10.,t=fract(q),i=floor(q),x=t*2.-1.; float dent=smoothstep(.62,.9,fbm(p,3.,80.)); float seam=smoothstep(.10,.0,min(t,1.-t)); h=.0120*sqrt(max(0.,1.-x*x*.96))-.0050*seam-.006*dent; float drip=nz(p,60.,2.,81.)*nz(p+vec2(0.,.1),24.,3.,82.);
    float bl=fbm(p,9.,83.); m=clamp(.46*bl+.62*drip+.30*seam*nz(p,40.,10.,84.)+.10*g,0.,1.); c=vec3(.305)*(.80+.28*f+.12*hp(vec2(i,3.),vec2(10.),85.)); c*=1.-.42*seam; c*=1.-.25*smoothstep(.28,.6,drip);
    float ru=smoothstep(.48,.66,m); h+=ru*(.0016*g+.0009*n); r=mix(.42+.16*g,.95,ru); }
  else if(L==5){ // 30 cm paving tiles
    vec2 q=p*8.,i=floor(q),t=fract(q)-.5; float v=hp(i,vec2(8.),90.),v2=hp(i,vec2(8.),91.); vec2 a=abs(t+(vec2(nz(p,60.,60.,92.),nz(p,60.,60.,93.))-.5)*.022)-(.5-.026); float d=max(a.x,a.y),b=smoothstep(.006,-.020,d); float k=step(.80,v2)*crack(p,7.,94.,.0040,.95);
    float corner=step(.72,v)*smoothstep(.16,.05,length(abs(t)-.5+vec2(.02,0.))); b*=1.-corner; float dots=smoothstep(.35,.15,length(fract(p*48.)-.5))*step(.5,mod(i.x+i.y,2.)); c=vec3(.335,.318,.290)*(.72+.34*v+.30*g); c=mix(c,vec3(.115,.105,.085),1.-b); c*=1.-.7*k; c*=1.-.45*smoothstep(.55,.78,fbm(p,4.,95.)); c*=1.-.35*smoothstep(.955,.985,nz(p,90.,90.,96.));
    h=.0060*b+.0016*(v-.5)*b+.0009*g+.0004*n+.0010*dots*b-.004*k; h+=.0018*((v2-.5)*t.x+(v-.5)*t.y)*b*2.; r=.70+.22*g; m=fbm(p,6.,97.); }
  else if(L==6){ // coarse asphalt: stones in bitumen, tar seams, alligator cracking
    vec3 a=cell(p,110.,100.),b=cell(p,210.,103.); float st=smoothstep(.02,.20,a.y)*step(.30,a.z),s2=smoothstep(.02,.16,b.y)*step(.42,b.z); float wear=smoothstep(.34,.66,fbm(p,4.,106.)); st*=.45+.55*wear;
    vec3 tar=vec3(.150,.150,.156)*(.75+.5*g),sc=mix(vec3(.22,.22,.225),vec3(.66,.63,.58),pow(a.z,2.5)),sd=mix(vec3(.20),vec3(.50,.49,.47),b.z*b.z); c=mix(tar,sd,s2*.60); c=mix(c,sc,st*.85); float k=max(crack(p,3.,108.,.0050,.52),crack(p,10.,112.,.0026,.46)); c*=1.-.82*k;
    float oil=smoothstep(.62,.80,fbm(p,4.,115.)); c*=1.-.45*oil; c*=1.02+.35*wear; h=.0034*st*(1.-a.x*.8)+.0016*s2*(1.-b.x*.8)+.0014*f-.0070*k; r=mix(.92,.62,oil)-.10*st; m=fbm(p,5.,117.); }
  else if(L==7){ // cast concrete: board marks, bubbles, stains, cracks
    float bd=smoothstep(.0,.010,abs(fract(p.y*4.)-.5)-.488+.010*g); float k=crack(p,3.,120.,.0036,.60),k2=crack(p,8.,124.,.0020,.40),po=smoothstep(.90,.97,nz(p,95.,95.,121.)); c=vec3(.315,.306,.286)*(.72+.42*f+.16*g); c*=1.-.22*bd; c*=1.-.30*smoothstep(.15,.95,(.5*nz(p+vec2(.012*f,0.),46.,2.,122.)+.5*nz(p,110.,3.,125.))*nz(p,9.,2.,123.)*2.2); c*=1.-.78*max(k,.7*k2); c*=1.-.45*po;
    h=.0013*f+.0007*g+.0004*n-.0020*bd-.0045*k-.0018*k2-.0018*po; r=.78+.16*g; m=.7*fbm(p,5.,126.)+.3*g; }
  else if(L==8){ // grass: tufts, dry blades, trodden earth
    float b1=nz(p+vec2(.004*nz(p,40.,40.,130.),0.),330.,90.,131.),b2=nz(p,90.,330.,132.),tu=fbm(p,14.,133.); float bl=max(b1,b2); c=mix(vec3(.10,.145,.035),vec3(.42,.45,.17),bl*bl*(.5+tu)); c=mix(c,vec3(.46,.40,.19),.6*smoothstep(.62,.9,nz(p,170.,170.,134.))); float so=smoothstep(.60,.74,fbm(p,5.,135.)); c=mix(c,vec3(.36,.29,.20)*(.7+.5*g),so); h=.014*bl*(1.-so)+.010*tu; r=.95; m=f; }
  else if(L==9){ // painted metal: scratches down to primer, chips, polish swirls
    float s1=scratch(p,5.,140.,.85,.016,.55),s2=scratch(p,11.,150.,.8,.022,.60),s3=scratch(p,26.,160.,.9,.05,.75),ch=smoothstep(.93,1.0,nz(p,90.,90.,170.)*.55+nz(p,18.,18.,171.)*.62); m=clamp(max(max(s1,s2*.85),max(s3*.5,ch*.95)),0.,1.);
    c=vec3(.312)*(.90+.12*f+.06*g); c*=1.-.16*smoothstep(.5,.8,fbm(p,6.,172.)); h=.00005*nz(p,130.,130.,173.)-.0010*m; r=.28+.22*smoothstep(.45,.8,fbm(p,8.,174.))+.45*m; }
  else if(L==10){ // cloth: twill weave, slubs, wear
    vec2 q=p*230.; float tw=abs(fract((q.x+q.y)*.5)-.5)*2.,th=abs(fract(q.x*.5)-.5)*2.; float sl=nz(p,230.,16.,180.); c=vec3(.31)*(.62+.36*tw+.18*sl)*(.86+.24*f); h=.00055*tw+.00025*th+.0022*fbm(p,4.,182.); r=.90-.06*tw; m=f; }
  else { // moulded plastic and gloss paint: orange peel, smudges
    float pe=nz(p,120.,120.,190.); c=vec3(.312)*(.88+.16*f+.05*g); h=.00035*pe+.0006*f; r=.44+.30*smoothstep(.40,.75,fbm(p,7.,191.)); m=.6*f+.4*scratch(p,9.,192.,.8,.03,.4); }
}`;
const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const FC = `${LIB} void main(){ vec3 c; float m,h,r; surf(vUv,c,m,h,r); gl_FragColor=vec4(sqrt(clamp(c,0.,1.)),clamp(m,0.,1.)); }`;
const FN = `${LIB} void main(){ vec3 c; float m,h,r,hx,hy,q; surf(vUv,c,m,h,r); vec2 e=vec2(1.2/PX,0.); surf(vUv+e.xy,c,m,hx,q); surf(vUv+e.yx,c,m,hy,q);
  vec2 g=vec2(-(hx-h),hy-h)/(e.x*S); g*=L==9?2.6:L==11?2.:1.25; vec3 n=normalize(vec3(g,1.)); gl_FragColor=vec4(n.xy*.5+.5,clamp(r,.04,1.),clamp(.35+h*(L==1||L==4?22.:60.),0.,1.)); }`;

export async function makeSurfaces(R, px, tick) {
  const n = SURF.length, cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new T.Mesh(new T.PlaneGeometry(2, 2)), scene = new T.Scene(); quad.frustumCulled = false; scene.add(quad);
  const rt = () => new T.WebGLArrayRenderTarget(px, px, n, {depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, anisotropy: 8});
  const out = {}, keep = R.getRenderTarget(), auto = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = false;
  for (const [k, frag] of [['tC', FC], ['tN', FN]]) {
    const u = {L: {value: 0}, S: {value: 1}, PX: {value: px}}, m = new T.ShaderMaterial({uniforms: u, vertexShader: VS, fragmentShader: frag, depthTest: false, depthWrite: false, blending: T.NoBlending}), t = out[k] = rt(); quad.material = m;
    for (let i = 0; i < n; i++) { u.L.value = i; u.S.value = SURF[i][1]; R.setRenderTarget(t, i); R.render(scene, cam); tick?.(); await new Promise(r => setTimeout(r)); }
    m.dispose();
  }
  R.setRenderTarget(keep); R.shadowMap.autoUpdate = auto; quad.geometry.dispose(); return out;
}
