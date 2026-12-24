/* Rails on a ballast bank; repeats every PERIOD metres so the strip tiles without a seam. */
#define CUTOUT
#define PERIOD 11.2
#define FAR 40.
#define FOG_ALBEDO 1.
#define SUN normalize(vec3(.55,.75,.6))
#define SUN_SOFT .5
#define SUN_COL vec3(.30,.38,.55)
#define BOUNCES 4
#define STEPS 220
#define EMIT_BOUNCE 1.
#define CAM vec3(PERIOD*.5,2.9,20.)
#define CAM_AT vec3(PERIOD*.5,-.65,0)
#define LENS 1.
#define APERTURE 0.
#define FOCUS 20.
#define ORTHO 1.4
float fogDensity(vec3 o,vec3 d){ return 1e-6; }
float mid; void hit(inout float d,float x,float m){ if(x<d){ d=x; mid=m; } }
float wrapN(vec2 p,float s){ float n=floor(PERIOD*s+.5); vec2 q=vec2(mod(p.x,PERIOD)/PERIOD*n,p.y*s); vec2 i=floor(q),f=fract(q); f=f*f*(3.-2.*f); float a=mod(i.x,n),b=mod(i.x+1.,n); return mix(mix(h1(vec2(a,i.y)+s),h1(vec2(b,i.y)+s),f.x),mix(h1(vec2(a,i.y+1.)+s),h1(vec2(b,i.y+1.)+s),f.x),f.y); }
float stones(vec2 p){ float s=5.; float n=floor(PERIOD*s+.5); vec2 q=vec2(mod(p.x,PERIOD)/PERIOD*n,p.y*s),i=floor(q); float d=0.; for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ vec2 c=i+vec2(x,y); vec2 k=vec2(mod(c.x,n),c.y); vec2 o=h2(k); float r=.35+.35*o.x; vec2 w=q-c-o; d=max(d,sqrt(max(0.,r*r-dot(w,w)))*(.5+.5*o.y)); } return d/s; }
float map(vec3 p){ float z=p.z; float bank=-.16-.62*smoothstep(1.7,3.4,abs(z))-.12*smoothstep(3.,6.,z); float sn=smoothstep(.35,.7,wrapN(p.xz,1.1)*.6+wrapN(p.xz,3.)*.4+.35*smoothstep(1.1,1.7,abs(z))); sn=max(sn,smoothstep(1.5,1.9,abs(z))); float g=bank+mix(stones(p.xz),.09+.05*wrapN(p.xz,2.),sn); float D=(p.y-g)*.55; mid=sn>.5?1.:0.;
  float x=mod(p.x,.7)-.35; hit(D,box(vec3(x,p.y+.12,z),vec3(.13,.09,1.35))-.01,2.); vec3 r=vec3(0,p.y,abs(z)-.76); hit(D,min(box(r-vec3(0,-.03,0),vec3(1e3,.025,.035)),min(box(r-vec3(0,-.09,0),vec3(1e3,.06,.012)),box(r-vec3(0,-.02,0),vec3(1e3,.0,.0)))),3.); return D; }
Mat material(vec3 p,vec3 n,float t){ map(p); float m=mid; Mat r=Mat(vec3(.5),vec3(0),1.,0.); float g=wrapN(p.xz,4.); if(m<.5) r.a=mix(vec3(.10,.095,.10),vec3(.21,.19,.18),g); else if(m<1.5) r.a=vec3(.76,.81,.90); else if(m<2.5){ r.a=vec3(.10,.07,.055)*(.6+.8*g); if(n.y>.7) r.a=mix(r.a,vec3(.76,.81,.9),.55*step(.45,wrapN(p.xz,2.))); } else { r.a=n.y>.6?vec3(.75):vec3(.16,.09,.06); r.spec=n.y>.6?.8:.05; r.rough=.3; } return r; }
vec3 lamps(vec3 p,vec3 n){ return vec3(0); }
vec3 sky(vec3 d,int b){ if(d.y<0.) return vec3(.05); vec3 c=mix(vec3(.62,.40,.30),vec3(.16,.23,.38),smoothstep(0.,.35,d.y)); return c*1.1; }
vec3 foreground(vec2 uv){ return vec3(0); }
