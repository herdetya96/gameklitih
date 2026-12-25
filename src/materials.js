// Shared shaders. City meshes carry a surface type in vertex-colour alpha
// (see blender/cityassets.py); everything is lit by one baked street-light map.
import * as T from 'three';

export const U = {
  uTime: {value: 0},
  uLight: {value: null},               // street-light map, RGB
  uBounds: {value: new T.Vector4()},   // minX, minZ, 1/width, 1/depth
  uStreet: {value: 1.18},
};

const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
`;
const LAMPS = `
vec3 lampsAt(vec2 p){return texture2D(uLight,(p-uBounds.xy)*uBounds.zw).rgb*uStreet;}
vec3 lamps(vec3 w){vec2 q=(w.xz-uBounds.xy)*uBounds.zw;return texture2D(uLight,q).rgb*uStreet*exp(-max(w.y-1.4,0.)*.20);}
`;

const TYPES = `
  float T=floor(vT+.5); vec2 u=vU; vec3 E=vec3(0.);
  float px=max(fwidth(u.x),fwidth(u.y));
  #define WET(k) { float wet=smoothstep(.50,.80,vn(vW.xz*.075+3.))*(k); if(wet>.01){ vec3 cv=vW-cameraPosition; float cl=length(cv); vec2 dr=normalize(cv.xz); float gr=pow(1.-clamp(-cv.y/cl,0.,1.),3.); \
     vec3 rf=lampsAt(vW.xz+dr*2.6)*.30+lampsAt(vW.xz+dr*6.5)*.34+lampsAt(vW.xz+dr*13.)*.30; rf*=.78+.44*vn(vW.xz*1.7); c*=1.-.45*wet; E+=rf*rf*gr*wet*.55; } }
  #define FADE(s) clamp(1.6-px/(s)*2.2,0.,1.)
  vec3 c=vColor.rgb;
  if(T==1.){ float g=vn(vW.xz*.7+vW.y*.9); c*=.90+.16*g; c*=mix(.74,1.,smoothstep(0.,.9,vW.y+g*.35)); c*=1.-.10*smoothstep(.55,.9,vn(vec2(u.x*3.,u.y*.35)))*FADE(.3);
    #ifndef MOVING
      float f3=FADE(.12); if(f3>.01){
        float mo=smoothstep(.85,.1,vW.y+vn(u*2.2)*.9-.2); c=mix(c,c*vec3(.42,.50,.34),mo*.55*f3);
        float ck=abs(vn(u*1.7+vSeed*40.)-.5); c*=1.-.45*smoothstep(.0045,.0,ck)*step(.62,vn(u*.45+vSeed*9.))*f3;
        c=mix(c,vec3(.36,.17,.11)*(.8+.4*step(.12,fract(u.y/.085))),smoothstep(.80,.84,vn(u*.8+vSeed*23.))*f3*.85);
        vec2 q=vec2(u.x/.92,(vW.y-.75)/1.05); vec2 id=floor(q),fp=fract(q); float hp=h21(id+floor(vSeed*97.)); // pasted posters
        if(id.y==0.&&hp>.80&&vW.y>.75){ vec2 a=abs(fp-.5); if(a.x<.36&&a.y<.44){ vec3 pc=.5+.5*cos(6.28*(hp*9.+vec3(0.,.33,.67))); c=mix(vec3(.62,.60,.52),mix(vec3(dot(pc,vec3(.33))),pc,.55)*.55,step(a.x,.31)*step(a.y,.39)*step(.32,vn(fp*5.+hp*40.))); c*=.75+.3*vn(u*6.); } }
        float gz=vn(vec2(u.x*1.1+vSeed*70.,3.)); vec2 gq=vec2(u.x*2.2,vW.y*2.4); float ln=abs(vn(gq+vec2(vSeed*50.,0.))-.5); // spray paint
        if(gz>.74&&vW.y<2.3&&vW.y>.5) c=mix(c,mix(vec3(.05),vec3(.65,.12,.12),step(.5,vSeed)),smoothstep(.055,.03,ln)*.8*f3);
      }
    #endif
    }
  else if(T==2.){ float r=u.y/.30, row=floor(r), f=fract(r); float x=u.x/.24+.5*mod(row,2.); float tl=h21(vec2(floor(x),row));
    float s=(.62+.55*f)*(.78+.30*abs(sin(3.14159*x)))*(.82+.34*tl); c*=mix(1.,s,FADE(.24)); c*=.86+.26*vn(vW.xz*.35);}
  else if(T==3.){ float x=u.x/.16; float l=smoothstep(.0,.10,fract(x))*smoothstep(1.,.90,fract(x)); c*=mix(1.,(.72+.28*l)*(.84+.3*h21(vec2(floor(x),1.)))*(.9+.2*vn(vec2(u.x*40.,u.y*3.))),FADE(.12));}
  else if(T==4.){ float r=u.y/.085,row=floor(r); float x=u.x/.24+.5*mod(row,2.); vec2 f=vec2(fract(x),fract(r)); float m=step(.06,f.x)*step(.13,f.y);
    c*=mix(1.,mix(1.35,.78+.36*h21(vec2(floor(x),row)),m),FADE(.09)); c*=.85+.3*vn(u*.8);}
  else if(T==5.){ float f=fract(u.y/.11); c*=mix(1.,.62+.55*smoothstep(0.,.55,f)*smoothstep(1.,.8,f)+.12,FADE(.11)); c*=.86+.22*vn(vW.xy*1.4+vW.z);}
  else if(T==6.){ c*=.62+.75*vn(vW.xz*2.6+vW.y*2.1); c*=.75+.5*vn(vW.xz*9.+vW.y*7.)*FADE(.2);}
  else if(T==7.){ vec2 q=u/.42; vec2 i=floor(q),f=fract(q); float m=step(.045,f.x)*step(.045,f.y); c*=mix(1.,mix(.62,.86+.24*h21(i),m),FADE(.4)); c*=.80+.34*vn(u*.35); c*=1.-.35*smoothstep(.70,.80,vn(u*1.9))*FADE(.2); WET(.55) }
  else if(T==8.&&vColor.g>.5){ // shop interior: trace the view ray into a box room
    vec3 v=normalize(vW-cameraPosition), N=normalize(cross(dFdx(vW),dFdy(vW))); if(dot(N,v)>0.) N=-N; bool ax=abs(N.x)>.5; float dn=max(-dot(N,v),.06);
    float base=floor((vW.y-.1)/3.3)*3.3+.1, tb=3.4/dn, tf=v.y<0.?(base-vW.y)/v.y:1e3, tc=v.y>0.?(base+3.1-vW.y)/v.y:1e3; float t=min(tb,min(tf,tc)); vec3 hp=vW+v*t; float a=ax?hp.z:hp.x; vec3 q;
    if(t==tf){ q=vec3(.60,.52,.42)*(.72+.28*step(.5,fract((floor(hp.x/.6)+floor(hp.z/.6))*.5))); q*=.55+.45*exp(-t*.18);} 
    else if(t==tc){ q=vec3(.80,.74,.62)*.55+vec3(1.,.95,.82)*1.1*step(.72,fract(a/1.9))*step(.5,fract((ax?hp.x:hp.z)/1.5)); }
    else { float y=hp.y-base; vec2 g=vec2(a/.27,y/.52); vec2 id=floor(g),f=fract(g); float r=h21(id+floor(vSeed*53.)); vec3 pc=.36+.30*cos(6.283*(r*5.+vec3(0.,.33,.67))); float bx=step(.08,f.x)*step(f.x,.92)*step(.12,f.y)*step(f.y,.34+.52*fract(r*13.));
      q=mix(vec3(.62,.50,.34),pc,bx*step(.2,y)*step(y,2.35)); q*=mix(1.,.55,step(f.y,.09)); if(y>2.35) q=vec3(.86,.76,.58); }
    float tp=1.5/dn; vec3 pp=vW+v*tp; if(tp<t){ float b=(ax?pp.z:pp.x)/1.9, y=pp.y-base, id=floor(b); float r=h21(vec2(id,floor(vSeed*77.)+base)); if(r>.60){ float x=(fract(b)-.5+(r-.8)*.8)*1.9; float body=step(abs(x),.21-.05*step(1.25,y))*step(y,1.36), hd=step(length(vec2(x,(y-1.55)*.9)),.135); vec3 pc=.35+.32*cos(6.283*(r*17.+vec3(0.,.33,.67))); q=mix(q,y<.8?vec3(.08,.09,.13):pc,body); q=mix(q,vec3(.36,.22,.14),hd); } }
    E+=q*vec3(1.,.88,.68)*.74*(vColor.r<.5?vec3(1.):vec3(.96,1.,1.06)); c=vec3(.03);
  }
  else if(T==8.){ float k=fract(vColor.r*17.31+vSeed*9.7); float day=.35+.65*vn(vec2(k*40.,1.)); 
    float lit=step(.70,k); vec3 wm=mix(vec3(1.,.70,.36),vec3(.80,.90,1.),step(.93,k)); float fold=.72+.28*abs(sin(u.x*24.))*FADE(.13);
    c=vec3(.05,.065,.09)+.05*vn(vW.xz*.3); E+=lit*wm*(.40+.55*fract(k*7.7))*fold*day;}
  else if(T==9.){ E+=c*.92; c*=.25;}
  else if(T==10.){ c*=.92+.2*vn(vW.xz*3.+vW.y*4.); }
  else if(T==11.){ c*=.80+.32*vn(u*2.3); c*=1.-.18*FADE(.5)*(1.-smoothstep(0.,.03,abs(fract(u.y/.5)-.5)*.5));}
  else if(T==12.){ c*=.66+.5*vn(u*1.1); c*=.8+.4*vn(u*7.)*FADE(.25); c=mix(c,vec3(.33,.28,.18),.35*smoothstep(.55,.8,vn(u*.09)));}
  else if(T==13.){ float n=vn(u*.22), g=vn(u*26.); c*=.80+.30*n; c*=mix(1.,.84+.32*g,FADE(.06)); float cr=abs(vn(u*.55)-.5); c*=1.-.16*smoothstep(.010,.0,cr)*FADE(.08)*step(.5,vn(u*.05+7.)); c=mix(c,c*.66,smoothstep(.62,.66,vn(u*.045+3.))); float pt=h21(floor(u/vec2(3.1,4.3))+.5); vec2 pf=fract(u/vec2(3.1,4.3)); if(pt>.93&&pf.x>.2&&pf.x<.75&&pf.y>.25&&pf.y<.7) c*=.70+.1*g; c*=1.-.22*smoothstep(.5,.9,vn(vec2(u.x*.9,u.y*.06)))*FADE(.4); WET(1.) }
  else if(T==14.){ vec2 q=vW.xz*.55; float w1=vn(q+vec2(0.,uTime*.55)),w2=vn(q*2.3-vec2(uTime*.35,uTime*.5)); c*=.6+.7*w1*w2; E+=vec3(.95,.62,.30)*smoothstep(.80,.98,w1*.55+w2*.55)*.5;}
  else if(T==15.){ c*=.88+.2*vn(vW.xy*3.+vW.z*3.); }
  else if(T==16.){ c=mix(vec3(.05),vec3(.80,.78,.70),step(.5,fract(u.x/2.)))*(.85+.25*vn(u*3.)); }
  diffuseColor.rgb*=c;
`;

function patch(mat, {city = false, moving = false, walk = false} = {}) {
  if (moving) mat.defines = {...mat.defines, MOVING: 1};
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW; ${city ? 'varying float vT; varying vec2 vU; varying float vSeed; uniform float uTime;' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wpos=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          wpos=instanceMatrix*wpos;
        #endif
        vW=(modelMatrix*wpos).xyz;`);
    if (city) {
      s.vertexShader = s.vertexShader
        .replace('#include <color_vertex>', `
          vColor=color; vT=color.a*16.; vU=uv; vSeed=0.;
          #ifdef USE_INSTANCING
            vSeed=fract(instanceMatrix[3][0]*.1371+instanceMatrix[3][2]*.2913);
          #endif
          #ifdef USE_INSTANCING_COLOR
            if(abs(vT-1.)<.5${walk ? '||(vT>14.5&&min(color.r,min(color.g,color.b))>.9)' : ''}) vColor.rgb*=instanceColor.rgb;
          #endif`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          if(abs(color.a*16.-6.)<.5){ float k=.02*max(position.y-.4,0.); transformed.x+=sin(uTime*1.3+position.y+position.z*2.)*k; transformed.z+=cos(uTime*1.1+position.x*2.)*k; }
          ${walk ? `{ float ph=uTime*7.4+float(gl_InstanceID)*2.4; float s=sin(ph)*sign(position.x);
            if(position.y<.80) transformed.z+=s*(.80-position.y)*.55; else if(abs(position.x)>.175&&position.y<1.25) transformed.z-=s*(1.25-position.y)*.8;
            transformed.y+=abs(cos(ph))*.045; }` : ''}`);
    }
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform sampler2D uLight; uniform vec4 uBounds; uniform float uStreet; uniform float uTime;
        ${city ? 'varying float vT; varying vec2 vU; varying float vSeed;' : ''}${NOISE}${LAMPS}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance+=diffuseColor.rgb*lamps(vW)${city ? '+E' : ''};`);
    if (city) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', TYPES);
  };
  mat.customProgramCacheKey = () => (city ? 'city' : 'lit') + mat.type + moving + walk;
  return mat;
}

export const cityMat = patch(new T.MeshLambertMaterial({vertexColors: true}), {city: true});
export const movingMat = patch(new T.MeshLambertMaterial({vertexColors: true}), {city: true, moving: true});
export const walkMat = patch(new T.MeshLambertMaterial({vertexColors: true}), {city: true, moving: true, walk: true});
export const lit = m => patch(m);

// Distant buildings: plain boxes with a procedural grid of windows.
export const farMat = new T.ShaderMaterial({
  fog: true,
  uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, {}]),
  vertexShader: `varying vec3 vW,vN,vC; varying float vS;
    #include <fog_pars_vertex>
    void main(){ vec4 w=instanceMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(instanceMatrix)*normal); vS=fract(instanceMatrix[3][0]*.137+instanceMatrix[3][2]*.291);
      #ifdef USE_INSTANCING_COLOR
        vC=instanceColor;
      #else
        vC=vec3(1.);
      #endif
      vec4 mvPosition=viewMatrix*w; gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: `varying vec3 vW,vN,vC; varying float vS; ${NOISE}
    #include <common>
    #include <fog_pars_fragment>
    void main(){ vec3 c=vC*vec3(.010,.012,.024); 
      if(vN.y>.5) c=vec3(.010,.007,.010);
      else { float a=abs(vN.x)>.5?vW.z:vW.x; vec2 q=vec2(a/2.3,vW.y/3.1); vec2 f=fract(q); float k=h21(floor(q)+vS*31.);
        float w=step(.28,f.x)*step(f.x,.72)*step(.3,f.y)*step(f.y,.72); c+=vC*vec3(.15,.085,.035)*exp(-vW.y*.45);
        c=mix(c,k>.72?vec3(1.,.62,.28)*(.18+.6*fract(k*9.)):vec3(.004,.006,.012),w); }
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`,
});

export function skyDome() {
  const m = new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false, uniforms: {uTime: U.uTime},
    vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 d; uniform float uTime; ${NOISE}
      void main(){ vec3 n=normalize(d); float y=max(n.y,0.);
        vec3 c=mix(vec3(.013,.015,.036),vec3(.0016,.0028,.0105),pow(y,.36)); c+=vec3(.050,.026,.012)*exp(-y*15.);
        vec2 s=n.xz/(n.y+.25)*90.; float r=h21(floor(s)); vec2 f=fract(s)-.5; c+=step(.985,r)*smoothstep(.22,.0,length(f))*(.5+.5*sin(uTime*2.+r*90.))*smoothstep(.08,.35,n.y)*.9;
        vec3 mo=normalize(vec3(.55,.50,-.55)); float m=dot(n,mo); c+=vec3(1.,.96,.84)*smoothstep(.99905,.9992,m)*(.75+.25*vn(n.xy*60.)); c+=vec3(.16,.19,.28)*pow(max(m,0.),160.)*.5;
        float cl=vn(n.xz/(n.y+.18)*2.2+uTime*.006)*vn(n.xz/(n.y+.18)*5.+3.); c=mix(c,vec3(.016,.017,.032),smoothstep(.28,.62,cl)*.6*smoothstep(.02,.2,n.y));
        // Merapi on the northern horizon, with a thread of lava
        float a=atan(n.x,-n.z); float ridge=.185*exp(-abs(a)*3.1)+.035*exp(-abs(a-.42)*5.)+.012*vn(vec2(a*26.,1.)); ridge=min(ridge,.158-.02*abs(a));
        float el=n.y; float mt=smoothstep(ridge+.002,ridge-.002,el)*step(-.9,-abs(a)); vec3 mc=mix(vec3(.0045,.0048,.012),vec3(.022,.016,.022),exp(-el*22.));
        mc+=vec3(1.,.28,.05)*smoothstep(.006,.0,abs(a+.012*sin(el*90.))*1.)*smoothstep(.09,.15,el)*.9; c=mix(c,mc,mt);
        c+=vec3(.9,.22,.05)*exp(-length(vec2(a*1.4,(el-.165)*2.6))*30.)*.16;
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const o = new T.Mesh(new T.SphereGeometry(1, 48, 24), m);
  o.frustumCulled = false; o.renderOrder = -10;
  return o;
}
