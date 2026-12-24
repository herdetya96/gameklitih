// Shared shaders. City meshes carry a surface type in vertex-colour alpha
// (see blender/cityassets.py); everything is lit by one baked street-light map.
import * as T from 'three';

export const U = {
  uTime: {value: 0},
  uLight: {value: null},               // street-light map, RGB
  uBounds: {value: new T.Vector4()},   // minX, minZ, 1/width, 1/depth
  uStreet: {value: 1.3},
};

const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
`;
const LAMPS = `
vec3 lamps(vec3 w){vec2 q=(w.xz-uBounds.xy)*uBounds.zw;return texture2D(uLight,q).rgb*uStreet*exp(-max(w.y-1.,0.)*.13);}
`;

const TYPES = `
  float T=floor(vT+.5); vec2 u=vU; vec3 E=vec3(0.);
  float px=max(fwidth(u.x),fwidth(u.y));
  #define FADE(s) clamp(1.6-px/(s)*2.2,0.,1.)
  vec3 c=vColor.rgb;
  if(T==1.){ float g=vn(vW.xz*.7+vW.y*.9); c*=.90+.16*g; c*=mix(.74,1.,smoothstep(0.,.9,vW.y+g*.35)); c*=1.-.10*smoothstep(.55,.9,vn(vec2(u.x*3.,u.y*.35)))*FADE(.3);}
  else if(T==2.){ float r=u.y/.30, row=floor(r), f=fract(r); float x=u.x/.24+.5*mod(row,2.); float tl=h21(vec2(floor(x),row));
    float s=(.62+.55*f)*(.78+.30*abs(sin(3.14159*x)))*(.82+.34*tl); c*=mix(1.,s,FADE(.24)); c*=.86+.26*vn(vW.xz*.35);}
  else if(T==3.){ float x=u.x/.16; float l=smoothstep(.0,.10,fract(x))*smoothstep(1.,.90,fract(x)); c*=mix(1.,(.72+.28*l)*(.84+.3*h21(vec2(floor(x),1.)))*(.9+.2*vn(vec2(u.x*40.,u.y*3.))),FADE(.12));}
  else if(T==4.){ float r=u.y/.085,row=floor(r); float x=u.x/.24+.5*mod(row,2.); vec2 f=vec2(fract(x),fract(r)); float m=step(.06,f.x)*step(.13,f.y);
    c*=mix(1.,mix(1.35,.78+.36*h21(vec2(floor(x),row)),m),FADE(.09)); c*=.85+.3*vn(u*.8);}
  else if(T==5.){ float f=fract(u.y/.11); c*=mix(1.,.62+.55*smoothstep(0.,.55,f)*smoothstep(1.,.8,f)+.12,FADE(.11)); c*=.86+.22*vn(vW.xy*1.4+vW.z);}
  else if(T==6.){ c*=.62+.75*vn(vW.xz*2.6+vW.y*2.1); c*=.75+.5*vn(vW.xz*9.+vW.y*7.)*FADE(.2);}
  else if(T==7.){ vec2 q=u/.42; vec2 i=floor(q),f=fract(q); float m=step(.045,f.x)*step(.045,f.y); c*=mix(1.,mix(.62,.86+.24*h21(i),m),FADE(.4)); c*=.84+.28*vn(u*.35);}
  else if(T==8.){ float k=fract(vColor.r*17.31+vSeed*9.7); float day=.35+.65*vn(vec2(k*40.,1.)); 
    float lit=step(.56,k); vec3 wm=mix(vec3(1.,.70,.36),vec3(.80,.90,1.),step(.93,k)); float fold=.72+.28*abs(sin(u.x*24.))*FADE(.13);
    c=vec3(.05,.065,.09)+.05*vn(vW.xz*.3); E+=lit*wm*(.40+.55*fract(k*7.7))*fold*day;}
  else if(T==9.){ E+=c*.92; c*=.25;}
  else if(T==10.){ c*=.92+.2*vn(vW.xz*3.+vW.y*4.); }
  else if(T==11.){ c*=.80+.32*vn(u*2.3); c*=1.-.18*FADE(.5)*(1.-smoothstep(0.,.03,abs(fract(u.y/.5)-.5)*.5));}
  else if(T==12.){ c*=.66+.5*vn(u*1.1); c*=.8+.4*vn(u*7.)*FADE(.25); c=mix(c,vec3(.33,.28,.18),.35*smoothstep(.55,.8,vn(u*.09)));}
  else if(T==13.){ float n=vn(u*.22), g=vn(u*26.); c*=.80+.30*n; c*=mix(1.,.84+.32*g,FADE(.06)); float cr=abs(vn(u*.55)-.5); c*=1.-.16*smoothstep(.010,.0,cr)*FADE(.08)*step(.5,vn(u*.05+7.)); c=mix(c,c*.72,smoothstep(.62,.66,vn(u*.045+3.))); }
  else if(T==14.){ vec2 q=vW.xz*.55; float w1=vn(q+vec2(0.,uTime*.55)),w2=vn(q*2.3-vec2(uTime*.35,uTime*.5)); c*=.6+.7*w1*w2; E+=vec3(.95,.62,.30)*smoothstep(.80,.98,w1*.55+w2*.55)*.5;}
  else if(T==15.){ c*=.88+.2*vn(vW.xy*3.+vW.z*3.); }
  else if(T==16.){ c=mix(vec3(.05),vec3(.80,.78,.70),step(.5,fract(u.x/2.)))*(.85+.25*vn(u*3.)); }
  diffuseColor.rgb*=c;
`;

function patch(mat, {city = false} = {}) {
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
            if(abs(vT-1.)<.5) vColor.rgb*=instanceColor.rgb;
          #endif`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          if(abs(color.a*16.-6.)<.5){ float k=.02*max(position.y-.4,0.); transformed.x+=sin(uTime*1.3+position.y+position.z*2.)*k; transformed.z+=cos(uTime*1.1+position.x*2.)*k; }`);
    }
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform sampler2D uLight; uniform vec4 uBounds; uniform float uStreet; uniform float uTime;
        ${city ? 'varying float vT; varying vec2 vU; varying float vSeed;' : ''}${NOISE}${LAMPS}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance+=diffuseColor.rgb*lamps(vW)${city ? '+E' : ''};`);
    if (city) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', TYPES);
  };
  mat.customProgramCacheKey = () => (city ? 'city' : 'lit') + mat.type;
  return mat;
}

export const cityMat = patch(new T.MeshLambertMaterial({vertexColors: true}), {city: true});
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
    void main(){ vec3 c=vC*vec3(.055,.062,.10); 
      if(vN.y>.5) c=vec3(.085,.045,.04);
      else { float a=abs(vN.x)>.5?vW.z:vW.x; vec2 q=vec2(a/2.3,vW.y/3.1); vec2 f=fract(q); float k=h21(floor(q)+vS*31.);
        float w=step(.28,f.x)*step(f.x,.72)*step(.3,f.y)*step(f.y,.72); c+=vC*vec3(.24,.14,.07)*exp(-vW.y*.32);
        c=mix(c,k>.52?vec3(1.,.66,.32)*(.25+.6*fract(k*9.)):vec3(.02,.026,.04),w); }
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
        vec3 c=mix(vec3(.060,.050,.105),vec3(.008,.014,.045),pow(y,.40)); c+=vec3(.15,.065,.030)*exp(-y*13.);
        vec2 s=n.xz/(n.y+.25)*90.; float r=h21(floor(s)); vec2 f=fract(s)-.5; c+=step(.985,r)*smoothstep(.22,.0,length(f))*(.5+.5*sin(uTime*2.+r*90.))*smoothstep(.08,.35,n.y)*.9;
        vec3 mo=normalize(vec3(.55,.50,-.55)); float m=dot(n,mo); c+=vec3(1.,.96,.84)*smoothstep(.99905,.9992,m)*(.75+.25*vn(n.xy*60.)); c+=vec3(.25,.27,.34)*pow(max(m,0.),220.)*.6;
        float cl=vn(n.xz/(n.y+.18)*2.2+uTime*.006)*vn(n.xz/(n.y+.18)*5.+3.); c=mix(c,vec3(.065,.055,.095),smoothstep(.28,.62,cl)*.55*smoothstep(.02,.2,n.y));
        // Merapi on the northern horizon, with a thread of lava
        float a=atan(n.x,-n.z); float ridge=.185*exp(-abs(a)*3.1)+.035*exp(-abs(a-.42)*5.)+.012*vn(vec2(a*26.,1.)); ridge=min(ridge,.158-.02*abs(a));
        float el=n.y; float mt=smoothstep(ridge+.002,ridge-.002,el)*step(-.9,-abs(a)); vec3 mc=mix(vec3(.024,.022,.046),vec3(.085,.055,.075),exp(-el*22.));
        mc+=vec3(1.,.28,.05)*smoothstep(.006,.0,abs(a+.012*sin(el*90.))*1.)*smoothstep(.09,.15,el)*.9; c=mix(c,mc,mt);
        c+=vec3(.9,.25,.06)*exp(-length(vec2(a*1.4,(el-.165)*2.6))*26.)*.35;
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const o = new T.Mesh(new T.SphereGeometry(1, 48, 24), m);
  o.frustumCulled = false; o.renderOrder = -10;
  return o;
}
