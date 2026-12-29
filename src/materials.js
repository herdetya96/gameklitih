// Shared shaders. City meshes carry a surface type in vertex-colour alpha (see
// blender/cityassets.py). Surfaces come from surfaces.js: colour, normal, roughness and wear,
// all computed on the GPU. Everything is lit by one baked street-light map plus its
// direction map; the two nearest lamps also cast soft shadows (film.js).
import * as T from 'three';
import {posterAtlas} from './posters.js';
import {makeSurfaces} from './surfaces.js';
import {BEND, bendGLSL} from './warp.js';

const blank = new T.DataTexture(new Uint8Array([128, 128, 0, 255]), 1, 1); blank.needsUpdate = true;
export const U = {
  uTime: {value: 0}, uLight: {value: blank}, uDir: {value: blank}, uBounds: {value: new T.Vector4(0, 0, 1, 1)}, uStreet: {value: 1.32}, uWet: {value: 0},
  tC: {value: null}, tN: {value: null}, uLeaf: {value: null}, uShop: {value: null}, uPost: {value: null},
  uSh0: {value: null}, uSh1: {value: null}, uLa: {value: [new T.Vector4(), new T.Vector4()]}, uLm: {value: [new T.Matrix4(), new T.Matrix4()]}, uLampN: {value: 0}, uFrom: {value: new T.Vector3()},
};

export async function loadSurfaces(R, px, tick) {
  const a = await makeSurfaces(R, px, tick); U.tC.value = a.tC.texture; U.tN.value = a.tN.texture;
  const leaf = await new T.TextureLoader().loadAsync('assets/tex/daun.png'); leaf.colorSpace = T.SRGBColorSpace; leaf.anisotropy = 4; U.uLeaf.value = leaf;
  const shop = await new T.TextureLoader().loadAsync('assets/tex/etalase.jpg'); shop.colorSpace = T.SRGBColorSpace; shop.anisotropy = 4; U.uShop.value = shop; try { await Promise.race([document.fonts.load('40px Anton'), new Promise(r => setTimeout(r, 2000))]); } catch {} U.uPost.value = posterAtlas();
}

const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec3 faceN(vec3 w){vec3 c=cross(dFdx(w),dFdy(w)); float l=dot(c,c); return l>1e-20?c*inversesqrt(l):vec3(0.,1.,0.);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
`;
const LAMPS = `
vec3 lampsAt(vec2 p){return texture2D(uLight,(p-uBounds.xy)*uBounds.zw).rgb*uStreet;}
vec3 gE=vec3(0.); vec2 gN=vec2(0.),gUx=vec2(0.),gUy=vec2(0.); float gR=.85,gMir=0.,gGl=0.,gM=0.;
#ifndef LITE
  uniform sampler2D uSh0,uSh1; uniform vec4 uLa[2]; uniform mat4 uLm[2]; uniform float uLampN;
  // blocker search, then a blur as wide as the penumbra would be under a 30 cm globe
  float soft(sampler2D m,mat4 M,vec3 lp,vec3 w,vec3 n){ vec4 q=M*vec4(w+n*.05,1.); if(q.w<.35) return 1.; vec2 uv=q.xy/q.w; if(min(uv.x,uv.y)<.02||max(uv.x,uv.y)>.98) return 1.; float d=length(w-lp),z=d/26.-.0022-.0012*d/q.w,a=6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),b=0.,k=0.;
    for(int i=0;i<8;i++){ float t=a+float(i)*2.39996; float s=texture2D(m,uv+vec2(cos(t),sin(t))*sqrt((float(i)+.5)/8.)*.030).r; if(s<z){ b+=s; k+=1.; } } if(k<.5) return 1.; b/=k;
    float pen=clamp((z-b)/max(b,.01)*.30/(q.w*4.5),.0022,.055),v=0.; for(int i=0;i<12;i++){ float t=a+float(i)*2.39996; v+=step(z,texture2D(m,uv+vec2(cos(t),sin(t))*sqrt((float(i)+.5)/12.)*pen).r); } return v/12.; }
#endif
// street light arriving at a point with normal n: diffuse returned, GGX highlight in s
vec3 street(vec3 w,vec3 n,float rough,out vec3 s){
  vec4 d=texture2D(uDir,(w.xz-uBounds.xy)*uBounds.zw); vec2 g=d.rg*2.-1.; vec3 c=lampsAt(w.xz)*exp(-max(w.y-2.6,0.)*.115);
  vec3 L=normalize(vec3(g.x*1.9,mix(.95,-.30,smoothstep(3.,8.5,w.y)),g.y*1.9)); float vis=1.;
  #ifndef LITE
    if(uLampN>.5) for(int i=0;i<2;i++){ if(uLa[i].w<.02) continue; vec3 D=uLa[i].xyz-w; float h=length(D.xz),own=uLa[i].w*smoothstep(8.5,1.5,h)*step(.3,D.y); if(own<.01) continue; L=normalize(mix(L,normalize(D),own*.85)); float v=i==0?soft(uSh0,uLm[0],uLa[0].xyz,w,n):soft(uSh1,uLm[1],uLa[1].xyz,w,n); vis*=1.-own*.95*(1.-v); }
  #endif
  vec3 V=normalize(cameraPosition-w),H=normalize(L+V+vec3(1e-4)); float nl=max(dot(n,L),0.),nv=max(dot(n,V),.05),nh=clamp(dot(n,H),0.,1.),a=max(rough*rough,.045),q=nh*nh*(a*a-1.)+1.,k=(rough+1.)*(rough+1.)*.125;
  float fr=.04+.96*pow(1.-clamp(dot(H,V),0.,1.),5.); s=c*vis*min(a*a/(q*q)*.25/((nl*(1.-k)+k)*(nv*(1.-k)+k))*fr*nl,6.); float occ=w.y<.5?1.-.55*d.b:1.;
  return c*(nl*1.12*vis+.13*(.45+.55*vis))*occ;
}
// cheap mirror of the lit street, for paint, glass and wet ground
vec3 mirror(vec3 w,vec3 r){ vec2 h=r.xz/max(length(r.xz),1e-3); float up=r.y; 
  #ifdef LITE
    vec3 a=lampsAt(w.xz+h*5.5);
  #else
    vec3 a=lampsAt(w.xz+h*3.5)*.5+lampsAt(w.xz+h*9.)*.5;
  #endif

  float band=smoothstep(-.35,.02,up)*smoothstep(.62,.12,up); float br=.5+.9*smoothstep(.30,.80,vn(vec2(atan(h.y,h.x)*7.,w.x*.04+w.z*.04))); return a*a*band*br*.9+vec3(.010,.013,.022)*smoothstep(-.1,.8,up); }
`;

const TYPES = `
  float T=floor(vT*2.+.5)*.5; vec2 u=vU; vec3 E=vec3(0.); vec3 c=vColor.rgb; float px=max(fwidth(u.x),fwidth(u.y)); gUx=dFdx(u); gUy=dFdy(u); float age=vAux.x,wear=0.;
  #define FADE(s) clamp(1.6-px/(s)*2.2,0.,1.)
  #define Q3(l,S,q) vec3((q)*vec2(1.,-1.)/(S),l)
  #define TX(t,l,S,q) vec4 raw=texture(tC,Q3(l,S,q)); vec3 t=raw.rgb*raw.rgb; wear=raw.a;
  #define NR(l,S,q,k) { vec3 nr=texture(tN,Q3(l,S,q)).rgb; gN=(nr.xy*2.-1.)*(k)*FADE(.05); gR=nr.b; }
  #define RUST (mix(vec3(.105,.034,.014),vec3(.30,.115,.040),vn(u*23.))*(.65+.7*vn(u*61.)))
  float lv=dot(c,vec3(.2126,.7152,.0722)); float mac=.80+.40*vn(vW.xz*.13+vW.y*.21);
  if(vAux.z!=0.){ float mx=max(c.r,max(c.g,c.b)),mn=min(c.r,min(c.g,c.b)),sa=(mx-mn)/(mx+1e-3); if(sa>.45&&(T<.75||T==10.||T==15.)){ float ch=cos(vAux.z),sh=sin(vAux.z); vec3 kx=vec3(.57735); c=max(c*ch+cross(kx,c)*sh+kx*dot(kx,c)*(1.-ch),0.); } }
  if(T==6.5){ vec4 lf=texture2D(uLeaf,u); if(lf.a<max(.18,.45-px*2.5)) discard; c=lf.rgb*vColor.rgb*1.35*(.8+.4*vn(vW.xz*1.7+vW.y)); gR=.62; }
  else if(T==0.){ TX(t,11.,1.,u) NR(11.,1.,u,.7) c*=mix(vec3(1.),t*3.2,.85);
    #ifndef MOVING
      if(vW.y>.002&&vW.y<.03) { vec4 a6=texture(tC,Q3(6.,2.4,vW.xz)); float a7=texture(tN,Q3(6.,2.4,vW.xz)).a; float w2=smoothstep(.34,.62,.62*vn(vW.xz*1.7)+.30*vn(vW.xz*7.)-.45*(a7-.45)+.08); c=mix(c*.80,a6.rgb*a6.rgb*.24,w2*.85); c*=.75+.5*a6.r; gR=.8; } // road paint worn through by tyres
    #endif
  }
  else if(T==1.){
    #ifdef MOVING
      TX(t,9.,1.2,u) NR(9.,1.2,u,.8) float w2=wear*(.35+.65*age)*FADE(.02); c=mix(c*mix(vec3(1.),t*3.2,.6),vec3(.26,.265,.27),w2*.85); gR=mix(.13+gR*.22,.55,w2); gMir=.55*(1.-.6*w2); float du=smoothstep(.75,.25,vU.y+vn(u*3.)*.3); c=mix(c,vec3(.115,.098,.075),du*.35*age);
    #else
      vec2 up=u+vec2(vSeed*9.7,0.); TX(t,0.,2.4,up) NR(0.,2.4,up,1.) float f3=FADE(.12); c=mix(c,vec3(lv)*vec3(1.04,1.,.92),age*.40); c*=t*3.1*mac;
      c*=mix(.58,1.,smoothstep(0.,.8,vW.y+vn(u*2.)*.5)); c*=1.-age*.34*smoothstep(.45,.85,vn(vec2(u.x*5.+vSeed*9.,vW.y*.35))); 
      // plaster lets go of the oldest walls and the brick shows
      float th=1.16-.62*age,fi=wear+.34*vn(up*.75+3.)-.10*smoothstep(.5,3.5,vW.y),sp=smoothstep(th,th+.035,fi)*FADE(.5); if(sp>.01){ vec4 b0=texture(tC,Q3(2.,1.2,u)); vec4 b1=texture(tN,Q3(2.,1.2,u)); c=mix(c,b0.rgb*b0.rgb*.62*mac,sp); c*=1.-.55*sp*(1.-smoothstep(th+.035,th+.12,fi)); gN=mix(gN,(b1.xy*2.-1.)*FADE(.05),sp); gR=mix(gR,b1.b,sp); }
      if(f3>.01){
        float mo=smoothstep(.75,.1,vW.y+vn(u*2.2)*.9-.2-.5*age); c=mix(c,c*vec3(.50,.55,.42),mo*.5*f3);
        vec3 WN=faceN(vW); if(dot(WN,cameraPosition-vW)<0.) WN=-WN; float al=vW.x*WN.z-vW.z*WN.x; // runs left to right for whoever faces the wall
        vec2 q=vec2(al/.86,(vW.y-.78)/1.12),id=floor(q),fp=fract(q); float hp=h21(id+floor(vSeed*97.)+floor(WN.xz*3.));
        if(id.y==0.&&hp>.84){ vec2 a=(fp-.5)/vec2(.64,.74); if(max(abs(a.x),abs(a.y))<.5){ float ci=floor(fract(hp*57.3)*8.); vec2 pu=(vec2(mod(ci,4.),floor(ci/4.))+vec2(a.x+.5,.5-a.y))*vec2(.25,.375); vec3 pc=textureLod(uPost,vec2(pu.x,1.-pu.y),clamp(log2(max(px*430.,1.)),0.,5.)).rgb;
          float tear=vn(fp*7.+hp*50.)+.55*vn(fp*23.+hp*9.); float keep=step(.10+.50*smoothstep(.40,.50,max(abs(a.x),abs(a.y))),tear*.8); c=mix(c,pc*(.42+.30*vn(u*3.+hp*8.)),keep*f3); } }
        vec2 gq=vec2(al/4.6,(vW.y-.55)/1.55); float gi=floor(gq.x),gh=h21(vec2(gi,floor(vSeed*61.)+floor(WN.x*3.))); if(gh>.87&&gq.y>0.&&gq.y<1.){ vec2 gu=vec2((fract(gq.x)*4.6-.6)/3.1,gq.y); if(gu.x>0.&&gu.x<1.){ float k=step(.94,gh); vec4 gc=textureLod(uPost,vec2((gu.x+k)*.5,gu.y*.25),clamp(log2(max(px*165.,1.)),0.,5.)); c=mix(c,gc.rgb*.42*(.7+.5*vn(u*4.)),gc.a*.88*f3*step(.18,vn(u*5.))); } }
      }
    #endif
  }
  else if(T==2.){ TX(t,1.,1.4,u) NR(1.,1.4,u,1.) c=mix(t*lv*7.2,c*t*3.,.25)*mac*(1.12-.34*age); }
  else if(T==3.){ TX(t,3.,1.6,u) NR(3.,1.6,u,.9) c=mix(t*lv*5.2,c*t*3.2,.4)*mac; c=mix(c,vec3(dot(c,vec3(.33)))*vec3(1.05,1.,.93),age*.55*smoothstep(.35,.6,wear)); }
  else if(T==4.){ TX(t,2.,1.2,u) NR(2.,1.2,u,1.) c=t*lv*4.6*mac; }
  else if(T==5.){ vec2 up=u+vec2(floor(vSeed*31.)*.37,0.); TX(t,4.,1.,up) NR(4.,1.,up,1.)
    #ifndef MOVING
      if(vSeed>0.) c*=mix(vec3(1.),.78+.42*cos(6.2832*(vSeed*5.3+vec3(0.,.33,.67))),.55);
    #endif
    c*=t*3.1*mac; float lo=.80-.46*age,ru=smoothstep(lo,lo+.13,wear); c=mix(c,RUST,ru); c*=1.-.35*smoothstep(lo-.10,lo,wear)*(1.-ru); gR=mix(clamp(gR,.30,.7),.95,ru); gMir=.10*(1.-ru); }
  else if(T==6.){ c*=.62+.75*vn(vW.xz*2.6+vW.y*2.1); }
  else if(T==7.){ vec2 up=u+floor(vSeed*vec2(8.,64.))*.3; TX(t,5.,2.4,up) t*=1.-.30*uWet; NR(5.,2.4,up,1.) c*=t*3.1*(.72+.5*vn(vW.xz*.23))*(1.06-.30*age); float pw=smoothstep(.45,.75,vn(vW.xz*.12+5.)); gMir=.10*pw+.28*uWet; gR*=1.-.35*pw-.4*uWet; }
  else if(T==8.&&vColor.g>.5){ // shop interior: trace the view ray into a box room
    vec3 v=normalize(vW-cameraPosition), N=faceN(vW); if(dot(N,v)>0.) N=-N; bool ax=abs(N.x)>.5; float dn=max(-dot(N,v),.06);
    float base=floor((vW.y-.1)/3.3)*3.3+.1, tb=3.4/dn, tf=v.y<0.?(base-vW.y)/min(v.y,-1e-4):1e3, tc=v.y>0.?(base+3.1-vW.y)/max(v.y,1e-4):1e3; float t=min(tb,min(tf,tc)); vec3 hp=vW+v*t; float a=ax?hp.z:hp.x; vec3 q;
    if(t==tf){ q=vec3(.34,.33,.31)*(.8+.2*step(.5,fract((floor(hp.x/.6)+floor(hp.z/.6))*.5))); q*=.5+.5*exp(-t*.18);} 
    else if(t==tc){ q=vec3(.42,.42,.40)+vec3(1.,.98,.92)*1.3*step(.74,fract(a/1.9))*step(.45,fract((ax?hp.x:hp.z)/1.5)); }
    else { float y=clamp((hp.y-base)/3.1,.004,.996),vr=floor(fract(vSeed*7.7+floor(vColor.r*3.)*.37)*4.); vec2 su=vec2(clamp(fract(a/6.2),.002,.998)+mod(vr,2.),(vr<2.?1.:0.)+y)*.5; q=textureLod(uShop,su,clamp(log2(max(px*170.*(1.+t/max(length(vW-cameraPosition),1.)),1.)),0.,6.)).rgb; q=mix(vec3(dot(q,vec3(.33))),q,.72)*1.05; }
    float tp=1.5/dn; vec3 pp=vW+v*tp; if(tp<t){ float b=(ax?pp.z:pp.x)/2.3, y=pp.y-base, id=floor(b); float r=h21(vec2(id,floor(vSeed*77.)+base)); if(r>.66){ float x=(fract(b)-.5+(r-.8)*.8)*2.3; float body=smoothstep(.03,0.,abs(x)-(.19-.07*smoothstep(1.2,1.4,y)-.04*step(y,.8)))*step(y,1.42), hd=smoothstep(.02,0.,length(vec2(x,(y-1.55)*.8))-.095); vec3 pc=vec3(.05,.055,.07)+.16*fract(r*vec3(17.,31.,47.)); q=mix(q,y<.8?vec3(.03,.035,.05):pc,body); q=mix(q,vec3(.16,.09,.055),hd); } }
    vec3 rf=reflect(v,N); E+=q*mix(vec3(1.,.95,.86),vec3(.92,.97,1.),step(.5,vColor.r))*.60+mirror(vW,rf)*.35; c=vec3(.02); gR=.1; gGl=.42;
  }
  else if(T==8.){ float k=fract(vColor.r*17.31+vSeed*9.7); float lit=step(.66,k); vec3 wm=mix(vec3(1.,.80,.55),vec3(.86,.94,1.),step(.86,k)); float fold=.70+.30*abs(sin(u.x*21.+vn(u*3.)*2.))*FADE(.13);
    vec3 v=normalize(vW-cameraPosition),N=faceN(vW); if(dot(N,v)>0.) N=-N; float fr=.08+.92*pow(clamp(1.+dot(N,v),0.,1.),4.);
    c=vec3(.012,.015,.020); E+=lit*wm*(.22+.42*fract(k*7.7))*fold*(.55+.45*vn(vec2(k*40.,u.y*.8))); E+=mirror(vW,reflect(v,N))*fr*1.3; gR=.08; gGl=lit*.85; }
  else if(T==9.){ E+=c*1.35; c*=.25; gGl=1.; }
  else if(T==9.5){ // traffic light: 26 s cycle, one street and then the other
    float t=mod(uTime,26.),g=vAx>.5?t:mod(t+13.,26.); float on=g<11.?0.:g<13.?1.:2.,me=vColor.r<.25?0.:vColor.r<.75?1.:2.; vec3 lc=me<.5?vec3(.08,1.,.42):me<1.5?vec3(1.,.55,.04):vec3(1.,.06,.03); c=lc*.05; if(abs(on-me)<.5) { E+=lc*2.2; gGl=1.; } }
  else if(T==10.){ TX(t,9.,1.2,u) NR(9.,1.2,u,.8) float f4=FADE(.02),w2=wear*(.35+.65*age)*f4,ru=smoothstep(1.06-.50*age,1.22-.50*age,wear*.5+vn(u*6.+vSeed*9.)*.8+.25*smoothstep(.5,0.,vW.y)); c*=mix(vec3(1.),t*3.2,.8); c=mix(c,vec3(.24,.24,.245),w2*.8); c=mix(c,RUST,ru); gR=mix(gR,.94,ru); gMir=.30*(1.-ru);
    #ifdef MOVING
      gN*=.4; gR=mix(.12,.5,w2); gMir=.75*(1.-w2);
    #endif
  }
  else if(T==11.){ TX(t,7.,2.4,u) NR(7.,2.4,u,1.) c*=t*3.1*mac; }
  else if(T==12.){ TX(t,8.,2.4,u) vec3 t2=texture(tC,Q3(8.,5.3,u.yx+3.)).rgb; t2*=t2; NR(8.,2.4,u,.9) c=mix(t,t2,.45)*lv*4.4*(.7+.6*vn(u*.09)); }
  else if(T==13.){ vec2 q2=mat2(.8,.6,-.6,.8)*u; 
    #ifdef LITE
      TX(t,6.,2.4,u) NR(6.,2.4,u,1.)
    #else
      TX(t,6.,2.4,u) NR(6.,2.4,u,.8) float bl=smoothstep(.35,.65,vn(u*.11)); vec3 tb=texture(tC,Q3(6.,3.1,q2)).rgb,nb=texture(tN,Q3(6.,3.1,q2)).rgb; t=mix(t,tb*tb,bl); gN=mix(gN,(mat2(.8,-.6,.6,.8)*(nb.xy*2.-1.))*.8*FADE(.05),bl); gR=mix(gR,nb.b,bl);
    #endif
 c*=t*3.0; c*=.74+.46*vn(u*.17); c*=1.-.25*smoothstep(.5,.9,vn(vec2(u.x*.9,u.y*.06)))*FADE(.4);
    c=mix(c,c*.55,smoothstep(.62,.65,vn(u*.06+3.))); float pud=vn(vW.xz*.075+3.); float wet=max(smoothstep(.50,.86,pud)*(.7+.3*vn(vW.xz*1.3)),uWet*(.45+.55*smoothstep(.30,.62,pud))); gN+=uWet*smoothstep(.3,.62,pud)*.10*(vec2(vn(vW.xz*9.+uTime*3.),vn(vW.zx*9.-uTime*3.))-.5); c*=1.-.45*wet; gR=mix(gR,.12,wet*.85); gN*=1.-.75*wet; gMir=.05+.55*wet; }
  else if(T==14.){ vec2 q=vW.xz*.55; float w1=vn(q+vec2(0.,uTime*.55)),w2=vn(q*2.3-vec2(uTime*.35,uTime*.5)); c*=.35+.4*w1*w2; gN=vec2(w1-.5,w2-.5)*.7; gR=.08; gMir=1.; }
  else if(T==15.){ TX(t,10.,.8,u) NR(10.,.8,u,1.) c*=t*3.1*(1.-.25*age); c=mix(c,vec3(dot(c,vec3(.33))),age*.25); }
  else if(T==16.){ TX(t,7.,2.4,u) NR(7.,2.4,u,1.) vec3 kb=vColor.r<.97?c:mix(vec3(.028),vec3(.55,.54,.49),step(.5,fract(u.x/2.))); kb=mix(kb,vec3(.20,.195,.18),smoothstep(.60-.25*age,.74-.25*age,vn(u*vec2(7.,11.))*.6+wear*.45)*.85); c=kb*t*3.1*(.7+.5*vn(u*1.3)); }
  gE=E; diffuseColor.rgb*=max(c,0.);
`;
const BUMP = `
  #include <normal_fragment_maps>
  if(dot(gN,gN)>1e-5){ vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition); vec2 s0=gUx,s1=gUy; vec3 N0=normal,a=cross(q1,N0),b=cross(N0,q0); vec3 Tn=a*s0.x+b*s1.x,Bn=a*s0.y+b*s1.y;
    float dt=max(dot(Tn,Tn),dot(Bn,Bn)),sc=dt>1e-24?inversesqrt(dt):0.; vec3 bn=Tn*(gN.x*sc)+Bn*(gN.y*sc)+N0*sqrt(max(.05,1.-dot(gN,gN))); float bl=dot(bn,bn); if(bl>1e-6) normal=bn*inversesqrt(bl); }
`;

// Bikes and people have no metre-true UVs, so their surface comes from the dominant axis
// of the resting body: scratched paint, moulded plastic or woven cloth.
const DETAIL = l => `
  #include <color_fragment>
  { vec3 an=abs(vON),px3=dFdx(vO),py3=dFdy(vO); vec2 q,a,b; if(an.x>an.y&&an.x>an.z){ q=vO.zy; a=px3.zy; b=py3.zy; } else if(an.y>an.z){ q=vO.xz; a=px3.xz; b=py3.xz; } else { q=vO.xy; a=px3.xy; b=py3.xy; }
    float px=max(length(a),length(b)),f=clamp(1.5-px*260.,0.,1.); gUx=a; gUy=b; vec3 c=diffuseColor.rgb; vec2 S=vec2(1.,-1.)/${l === 9 ? '.62' : l === 10 ? '.62' : '.5'};
    float ly=${l}.; ${l === 10 ? 'float sk=smoothstep(.16,.30,(c.r-c.b)/(c.r+.02))*step(c.b,c.g*1.02)*step(c.g,c.r); if(sk>.5) ly=11.;' : ''} vec4 raw=textureGrad(tC,vec3(q*S,ly),a*S,b*S),n4=textureGrad(tN,vec3(q*S,ly),a*S,b*S); vec3 t=raw.rgb*raw.rgb;
    gN=(n4.xy*2.-1.)*f*${l === 10 ? '.8' : '.9'}; ${l === 9 ? `float w=raw.a*f*.80; c=mix(c*mix(vec3(1.),t*3.2,.7),vec3(.30,.30,.305)+.10*c,w); float du=smoothstep(.72,.12,vO.y)*smoothstep(.30,.75,vn(q*9.)+.25*vn(q*41.)); c=mix(c,vec3(.120,.098,.072),du*.55); gR=clamp(n4.b*.62+.45*w+.45*du,.08,1.); gMir*=1.-.7*max(w,du);` : l === 10 ? 'c*=mix(vec3(1.),t*3.2,.8*f); gR=n4.b*(ly>10.5?1.1:1.);' : 'c*=mix(vec3(1.),t*3.2,.8); float du=smoothstep(.6,.1,vO.y)*vn(q*11.); c=mix(c,vec3(.105,.088,.068),du*.5); gR=clamp(n4.b*1.3,.3,1.);'}
    diffuseColor.rgb=c; }`;

// The bought trail bike: atlas colour, normal and roughness, metal and tail lamp. Only the
// body panels are repainted: main colour, second panel, accent, then rims. With lod the
// combination number sits in the red channel of the instance colour.
const MOTO = (lod, on) => `
  { vec2 q=vMapUv; vec3 c=diffuseColor.rgb,n3=texture2D(mN,q).rgb; vec2 s2=texture2D(mS,q).rg; gUx=dFdx(q)*vec2(1.,-1.); gUy=dFdy(q)*vec2(1.,-1.); float px=max(length(gUx),length(gUy)); gN=(n3.xy*2.-1.)*clamp(1.7-px*170.,0.,1.); gR=clamp(n3.b,.10,1.); gM=s2.r*.8; 
    int id=0;
    #ifdef USE_COLOR
      id=int(vColor.r+.5)*4;
    #endif
    vec3 pa=uPal[id],pb=uPal[id+1],ac=uPal[id+2],rm=uPal[id+3]; float own=step(uKeep,.5),l=dot(c,vec3(.2126,.7152,.0722)),tl=0.;
    if(q.x>.5&&q.y>.5){ vec3 z=texture2D(mS,q).rgb; tl=z.r; gM=.12*own+.2; if(own>.5){ float solid=fract(float(id)*.0925+pa.r*3.7+pb.g*5.1),lo=max(smoothstep(.01,.12,l),.25+.70*solid),hi=smoothstep(.45,.62,l)*(1.-.75*solid); vec3 A=mix(mix(pa*.16,pa,lo),ac,hi),B=mix(mix(pb*.18,pb,max(lo,smoothstep(.03,.10,l))),ac,smoothstep(.16,.26,l)*(.75-.5*solid)); c=mix(mix(c,A,z.g),B,z.b); }
      gR=clamp(gR*.75,.16,.6); gMir=.35;
      vec3 an=abs(vON); vec2 p=an.x>an.y&&an.x>an.z?vO.zy:an.y>an.z?vO.xz:vO.xy; vec2 a=dFdx(p),b=dFdy(p); float f=clamp(1.5-max(length(a),length(b))*260.,0.,1.); if(f>.01){ float sc=textureGrad(tC,vec3(p/.62,9.),a/.62,b/.62).a*f*.7; c=mix(c,vec3(.30,.30,.305),sc*.7); gR=mix(gR,.6,sc); } }
    else { gMir=.30*s2.r; if(own>.5){ if(q.x<.5&&q.y>.5) c*=mix(vec3(1.),rm*1.9,smoothstep(.10,.30,l)*s2.r); float gp=smoothstep(.10,.22,c.r-c.b)*step(q.y,.5); c=mix(c,ac*min(l*2.6,1.),gp); } }
    ${on ? 'gE+=vec3(1.,.05,.03)*tl*1.9; gGl=tl;' : 'c=mix(c,vec3(.16,.008,.006),tl);'} float du=smoothstep(.62,.08,vW.y)*smoothstep(.30,.80,vn(vO.xy*9.+vO.z*7.)); c=mix(c,vec3(.115,.094,.070),du*.42); gR=mix(gR,.95,du*.5); gM*=1.-du*.6;
    ${lod ? `if(vMode>4.5){ c=vec3(.011); gM=0.; gE=vec3(0.); gGl=0.; gR=.7; gN=vec2(0.); } else if(vMode>3.5){ ${on ? 'c=vec3(.2); gE=vec3(1.,.90,.72)*1.7; gGl=1.;' : 'c=vec3(.10,.105,.11); gR=.08; gMir=.8;'} gM=0.; gN=vec2(0.); }` : ''}
    diffuseColor.rgb=c; }`;

export const LITE = matchMedia('(pointer:coarse)').matches;
function patch(mat, {city = false, moving = false, rough = .75, mir = 0, detail = 0, moto = null} = {}) { // moto: {tint, keep, lod}
  const lod = moto?.lod;
  if (moving) mat.defines = {...mat.defines, MOVING: 1}; if (LITE) mat.defines = {...mat.defines, LITE: 1};
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, BEND, moto ? {uPal: moto.pal, uKeep: moto.keep, mN: MOTOTEX.mN, mS: MOTOTEX.mS} : {});
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW; ${lod ? 'attribute vec3 _spin; varying float vMode;' + (moving ? 'attribute float roll;' : '') : ''} ${detail || moto ? 'varying vec3 vO,vON;' : ''} ${city && moving ? 'attribute vec3 _spin; attribute float roll;' : ''} ${city ? 'varying float vT; varying vec2 vU; varying float vSeed; varying float vAx; varying vec3 vAux; attribute vec3 aux; uniform float uTime;' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wpos=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          wpos=instanceMatrix*wpos;
        #endif
        vW=(modelMatrix*wpos).xyz; ${detail || moto ? 'vO=position; vON=normal;' : ''} ${lod ? 'vMode=_spin.z;' : ''}`);
    if (lod && moving) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nbool wh=_spin.z>.5&&_spin.z<1.5; float wa=wh?roll/max(_spin.x,.1):0.,wc=cos(wa),ws=sin(wa); if(wh) objectNormal.yz=vec2(objectNormal.y*wc-objectNormal.z*ws,objectNormal.y*ws+objectNormal.z*wc);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nif(wh){ vec2 wd=transformed.yz-_spin.xy; transformed.yz=_spin.xy+vec2(wd.x*wc-wd.y*ws,wd.x*ws+wd.y*wc); }');
    if (city && moving) s.vertexShader = s.vertexShader // _spin: axle height, axle position along the vehicle, 1 wheel / 2, 3 horse legs
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float wa=0.; if(_spin.z>.5) wa=_spin.z<1.5?roll/max(_spin.x,.1):.46*sin(roll*2.3+(_spin.z>2.5?3.1416:0.)); float wc=cos(wa),ws=sin(wa); if(_spin.z>.5) objectNormal.yz=vec2(objectNormal.y*wc-objectNormal.z*ws,objectNormal.y*ws+objectNormal.z*wc);`);
    if (city) s.vertexShader = s.vertexShader
      .replace('#include <color_vertex>', `
        vColor=color; vT=color.a*16.; vU=vec2(uv.x,1.-uv.y); vSeed=0.; vAx=0.; vAux=vec3(.45,0.,0.);
        #ifdef USE_INSTANCING
          vAx=step(.7,abs(instanceMatrix[0][0]));
          #ifdef MOVING
            #ifdef USE_INSTANCING_COLOR
              vSeed=fract(dot(instanceColor.rgb,vec3(71.7,31.3,17.9))); vAux.x=.2+.7*fract(vSeed*7.7);
            #endif
          #else
            vSeed=fract(instanceMatrix[3][0]*.1371+instanceMatrix[3][2]*.2913+instanceMatrix[3][1]*.377); vAux=aux;
            if(uv.x>900.){ vec3 kw=(instanceMatrix*vec4(position,1.)).xyz,kn=abs(mat3(instanceMatrix)*normal); vU=kn.y>max(kn.x,kn.z)?kw.xz:kn.x>kn.z?kw.zy:kw.xy; } // kit parts: metres in the world, whatever the stretch
          #endif
        #endif
        #ifdef USE_INSTANCING_COLOR
          if(abs(vT-1.)<.3||abs(vT-15.)<.3||(uv.x>900.&&uv.y>.5)||(uv.x<900.&&abs(vT-7.)<.3)) vColor.rgb*=instanceColor.rgb;
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${moving ? 'if(_spin.z>.5){ vec2 wd=transformed.yz-_spin.xy; transformed.yz=_spin.xy+vec2(wd.x*wc-wd.y*ws,wd.x*ws+wd.y*wc); }' : ''}
        if(vT>5.8&&vT<6.8){ float k=.016*max(position.y-.6,0.); transformed.x+=sin(uTime*1.3+position.y+position.z*2.)*k; transformed.z+=cos(uTime*1.1+position.x*2.)*k; }`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform sampler2D uLight,uDir; uniform vec4 uBounds; uniform float uStreet; uniform float uTime; uniform float uWet;
        ${city || detail || moto ? 'uniform highp sampler2DArray tC,tN;' : ''} ${detail || moto ? 'varying vec3 vO,vON;' : ''} ${moto ? `uniform sampler2D mN,mS; uniform vec3 uPal[${moto.pal.value.length}]; uniform float uKeep;` : ''} ${lod ? 'varying float vMode;' : ''} ${city ? 'varying float vT; varying vec2 vU; varying float vSeed; varying vec3 vAux; uniform sampler2D uLeaf,uShop,uPost; varying float vAx;' : ''}${NOISE}${LAMPS}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 nw=inverseTransformDirection(normal,viewMatrix),sp; vec3 df=street(vW,nw,gR,sp); totalEmissiveRadiance+=diffuseColor.rgb*df+sp+gE;
          if(gMir>.01){ vec3 v=normalize(vW-cameraPosition); float fr=.10+.90*pow(clamp(1.+dot(nw,v),1e-4,1.),3.5); totalEmissiveRadiance+=mirror(vW,reflect(v,nw))*gMir*fr*1.6; } }`);
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n${city ? '' : `gR=${rough.toFixed(2)}; gMir=${mir.toFixed(2)};`}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(gR,.07,1.);').replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a=1.+gGl;');
    if (moto) s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=gM;');
    if (city || detail || moto) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', city ? TYPES : moto ? MOTO(lod, !lod || moving) : DETAIL(detail)).replace('#include <normal_fragment_maps>', BUMP);
  };
  mat.customProgramCacheKey = () => [city, moving, rough, mir, detail, moto?.pal.value.length, !!lod, mat.type, !!mat.map].join();
  return mat;
}

// Same clock as the shader. axis 1: streets running along z. Returns 0 go, 1 amber, 2 stop.
export const signal = axis => { const t = U.uTime.value % 26, g = axis ? t : (t + 13) % 26; return g < 11 ? 0 : g < 13 ? 1 : 2; };
// Additive haze, smoke and light pools brighten what is behind them but are not lamps:
// leave the alpha that marks self-lit pixels alone.
export const dim = m => Object.assign(m, {blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor});
// Unlit surfaces that do shine: lamps, tail lights, signs.
export const shine = (m, k = 1, gain = 1) => { const was = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { was?.call(m, s, r); Object.assign(s.uniforms, BEND); s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>\ngl_FragColor.rgb*=${gain.toFixed(2)}; gl_FragColor.a=1.+${k.toFixed(2)};`); }; m.customProgramCacheKey = () => 'shine' + k + gain + !!was; return m; };
// Distance to a street lamp, for the soft shadow maps.
export const shadowMat = new T.ShaderMaterial({uniforms: {uFrom: U.uFrom, uLeaf: U.uLeaf}, side: T.DoubleSide,
  vertexShader: `attribute vec4 color; varying vec3 vW; varying vec2 vL; varying float vT;
    #include <common>
    #include <skinning_pars_vertex>
    void main(){
      #include <begin_vertex>
      #include <skinbase_vertex>
      #include <skinning_vertex>
      vec4 p=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        p=instanceMatrix*p;
      #endif
      p=modelMatrix*p; vW=p.xyz; vT=color.a*16.; vL=vec2(uv.x,1.-uv.y); gl_Position=projectionMatrix*viewMatrix*p; }`,
  fragmentShader: 'uniform vec3 uFrom; uniform sampler2D uLeaf; varying vec3 vW; varying vec2 vL; varying float vT; void main(){ if(vT>5.8&&vT<6.8&&texture2D(uLeaf,vL).a<.4) discard; gl_FragColor=vec4(vec3(length(vW-uFrom)/26.),1.); }'});

const Base = LITE ? T.MeshLambertMaterial : T.MeshStandardMaterial;
export const cityMat = patch(new Base({vertexColors: true}), {city: true});
export const movingMat = patch(new Base({vertexColors: true}), {city: true, moving: true});
export const lit = (m, o) => patch(m, o);
const MOTOTEX = {map: null, mN: {value: null}, mS: {value: null}, env: null}, motos = new Map();
export async function loadMotoTex(dir) {
  const L = new T.TextureLoader(), [c, n, s] = await Promise.all(['warna', 'normal', 'sifat'].map(k => L.loadAsync(`${dir}/${k}.webp`))); for (const t of [c, n, s]) { t.flipY = false; t.anisotropy = 8; } c.colorSpace = T.SRGBColorSpace; MOTOTEX.map = c; MOTOTEX.mN.value = n; MOTOTEX.mS.value = s;
}
// The sport bike: its own colour, normal and property sheets (paint, roughness, metal).
export async function loadSportTex(dir) {
  const L = new T.TextureLoader(), get = async (n, srgb) => { const t = await L.loadAsync(`${dir}/${n}.webp`); t.flipY = false; t.anisotropy = 8; t.wrapS = t.wrapT = T.RepeatWrapping; if (srgb) t.colorSpace = T.SRGBColorSpace; return t; }, out = {};
  for (const k of ['b', 'r']) {
    const [map, normalMap, s] = await Promise.all([get('warna_' + k, true), get('normal_' + k), get('sifat_' + k)]), m = patch(new T.MeshStandardMaterial({map, normalMap, envMap: MOTOTEX.env, envMapIntensity: 1.1}), {rough: .5}), was = m.onBeforeCompile;
    m.onBeforeCompile = (q, r) => { was.call(m, q, r); q.uniforms.uS = {value: s}; q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uS;').replace('gR=0.50; gMir=0.00;', 'vec3 sf=texture2D(uS,vMapUv).rgb; gR=clamp(sf.g*.9,.12,.95); float wht=smoothstep(.45,.6,min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b))); gMir=.42*max(sf.r,wht*.6)+.25*sf.b; gR=mix(gR,.16,max(sf.r,wht*.5)); if(diffuseColor.r>.28&&diffuseColor.g<.09&&diffuseColor.b<.09){ gE=vec3(1.,.05,.03)*.9; gGl=.6; }').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=sf.b*.85;'); };
    m.customProgramCacheKey = () => 'sport'; m.name = 'sport_' + k; motos.set('sport_' + k, m); out['sport_' + k] = m;
  }
  out.sport_kaca = Object.assign(new T.MeshBasicMaterial({color: '#0d1218', transparent: true, opacity: .5, depthWrite: false, side: T.DoubleSide}), {blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor}); return out; // the alpha channel marks lamps, so glass leaves it alone
}
export const motoEnv = t => { MOTOTEX.env = t; for (const m of motos.values()) m.envMap = t; };
// main panels, second panels, accent (stripes and grips), rims
export const COMBO = [['#c0161d', '#e9e7e1', '#17181b', '#1c1d20'], ['#1747a6', '#f2c21b', '#ffffff', '#2458c8'], ['#3f9a1c', '#f0efe9', '#17191b', '#202225'], ['#ea6a12', '#1a1b1e', '#f4f1ea', '#f07a1c'], ['#ecebe6', '#c8202a', '#1d3f94', '#c9ccd0'], ['#5b2a9d', '#18b3a4', '#f3f0ff', '#202225'], ['#f2c21b', '#17181b', '#f7f4ea', '#1c1d20'], ['#e0447f', '#1fb6b0', '#ffffff', '#e8e8e6'],
  ['#4e5a34', '#cdbf97', '#1a1b17', '#5a5a4a'], ['#7d838b', '#c0161d', '#f1f1ef', '#c0161d'], ['#5fb4e6', '#f3f2ee', '#ea6a12', '#d8dade'], ['#16171a', '#d2a63a', '#f3ead0', '#c99a34'], ['#6d1220', '#e2d3b0', '#1a1214', '#b9bcc0'], ['#12806f', '#ea6a12', '#f4f1ea', '#1c1d20'], ['#efeeea', '#49b52b', '#17191b', '#49b52b'], ['#22304f', '#a9d5ee', '#e0447f', '#8e949c']];
export function motoMat({pal = COMBO[0], keep = 0, lod = false, moving = false} = {}) {
  if (lod) pal = COMBO.flat(); const k = [lod ? 'lod' : pal, keep, lod, moving].join(); if (!motos.has(k)) { const m = new T.MeshStandardMaterial({map: MOTOTEX.map, envMap: MOTOTEX.env, envMapIntensity: 1.1}); m.userData.moto = true; motos.set(k, patch(m, {moving, rough: .5, moto: {pal: {value: pal.map(c => new T.Color(c))}, keep: {value: keep}, lod}})); } return motos.get(k);
}

const people = new Map(), TL = new T.TextureLoader();
export function personMat(name, v = 0) { // v: another colour of the same outfit
  const k = v ? `${name}_${v}` : name;
  if (!people.has(k)) {
    const t = TL.load(`assets/people/${k}.webp`); t.flipY = false; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    people.set(k, lit(new Base({map: t, alphaTest: .42}), {rough: .86, detail: 10}));
  }
  return people.get(k);
}
export const bronze = lit(new T.MeshPhongMaterial({color: '#6a4c2a', shininess: 40, specular: '#806040'}), {rough: .35, mir: .5});

// A tiny night street for bike paint and chrome to reflect.
export function nightEnv(renderer) {
  const s = new T.Scene(); s.background = new T.Color('#06070c');
  const b = (x, y, z, w, h, d, c, i) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({color: new T.Color(c).multiplyScalar(i)})); m.position.set(x, y, z); s.add(m); };
  b(0, -2, 0, 40, .1, 40, '#15161a', 1);
  for (const x of [-6, 6]) for (let z = -16; z <= 16; z += 4) { b(x, .6, z, .3, 1.6, 2.6, z % 8 ? '#ffe2b8' : '#cfe4ff', 2.2); b(x * .9, 3.4 + (z % 3), z + 1.5, .2, 2, .7, ['#ff3a2a', '#3a7aff', '#ffd23a', '#ffffff'][Math.abs(z / 4) % 4], 3); }
  for (let z = -16; z <= 16; z += 8) b(1.5, 6, z, 1.6, .12, .5, '#fff1d8', 16);
  const g = new T.PMREMGenerator(renderer), t = g.fromScene(s, .02).texture; g.dispose(); return t;
}

// Distant buildings: plain boxes with a procedural grid of windows.
export const farMat = new T.ShaderMaterial({
  fog: true, uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, {}]),
  vertexShader: `varying vec3 vW,vN,vC; varying float vS; ${bendGLSL}
    #include <fog_pars_vertex>
    void main(){ vec4 w=instanceMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(instanceMatrix)*normal+1e-5); vS=fract(instanceMatrix[3][0]*.137+instanceMatrix[3][2]*.291);
      #ifdef USE_INSTANCING_COLOR
        vC=instanceColor;
      #else
        vC=vec3(1.);
      #endif
      w.xz=bend(w.xz); vec4 mvPosition=viewMatrix*w; gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: `varying vec3 vW,vN,vC; varying float vS; ${NOISE}
    #include <common>
    #include <fog_pars_fragment>
    void main(){ float gl=0.; vec3 c=vC*vec3(.013,.0145,.020);
      if(vN.y>.5) c=vec3(.007,.007,.009);
      else { float a=abs(vN.x)>.5?vW.z:vW.x; vec2 q=vec2(a/2.3,vW.y/3.1); vec2 f=fract(q); float k=h21(floor(q)+vS*31.);
        float w=step(.28,f.x)*step(f.x,.72)*step(.3,f.y)*step(f.y,.72); c+=vC*vec3(.105,.085,.062)*exp(-vW.y*.45);
        gl=w*step(.70,k)*.6; c=mix(c,k>.70?mix(vec3(1.,.80,.55),vec3(.85,.93,1.),step(.86,k))*(.14+.46*fract(k*9.)):vec3(.004,.005,.008),w); }
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
      gl_FragColor.a=1.+gl;
    }`,
});

export function skyDome() {
  const m = new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false, uniforms: {uTime: U.uTime, uBF: BEND.uBF},
    vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 d; uniform float uTime; uniform vec4 uBF; ${NOISE}
      float fbm(vec2 p){ return vn(p)*.5+vn(p*2.1+7.)*.27+vn(p*4.3+3.)*.15+vn(p*8.7)*.08; }
      void main(){ vec3 n=normalize(vec3(uBF.x*d.x+uBF.y*d.z,d.y,uBF.z*d.x+uBF.w*d.z)); float y=max(n.y,0.);
        vec3 c=mix(vec3(.018,.019,.027),vec3(.0022,.0030,.0068),pow(max(y,1e-4),.40)); c+=vec3(.034,.024,.015)*exp(-y*11.);
        vec2 s=n.xz/(y+.25)*90.; float r=h21(floor(s)); vec2 f=fract(s)-.5; c+=step(.992,r)*smoothstep(.16,.0,length(f))*(.6+.4*sin(uTime*2.+r*90.))*smoothstep(.15,.5,n.y)*.45;
        vec3 mo=normalize(vec3(.55,.50,-.55)); float m=dot(n,mo); c+=vec3(1.,.97,.88)*smoothstep(.99930,.99942,m)*(.65+.35*vn(n.xy*70.)); c+=vec3(.12,.14,.19)*pow(max(m,0.),180.)*.5;
        float cl=fbm(n.xz/(y+.16)*1.6+uTime*.004); c=mix(c,vec3(.022,.022,.030)+vec3(.05,.055,.07)*pow(max(m,0.),12.),smoothstep(.40,.72,cl)*.85*smoothstep(.02,.22,n.y));
        float a=atan(n.x,-n.z); float ridge=.185*exp(-abs(a)*3.1)+.035*exp(-abs(a-.42)*5.)+.010*fbm(vec2(a*22.,1.)); ridge=min(ridge,.158-.02*abs(a));
        float el=n.y; float mt=smoothstep(ridge+.0015,ridge-.0015,el); vec3 mc=mix(vec3(.0050,.0055,.0085),vec3(.020,.018,.018),exp(-el*20.))*(.8+.4*fbm(vec2(a*40.,el*60.)));
        mc+=vec3(1.,.25,.05)*smoothstep(.004,.0,abs(a+.012*sin(el*90.)))*smoothstep(.10,.15,el)*.55; c=mix(c,mc,mt);
        c+=vec3(.9,.22,.05)*exp(-length(vec2(a*1.4,(el-.165)*2.6))*34.)*.12;
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const o = new T.Mesh(new T.SphereGeometry(1, 48, 24), m);
  o.frustumCulled = false; o.renderOrder = -10;
  return o;
}
