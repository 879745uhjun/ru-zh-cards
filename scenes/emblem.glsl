/* The mark: a cast brass Я on a red vitreous-enamel plate, like a locomotive badge. */
#define CUTOUT
#define FAR 30.
#define FOG_ALBEDO 1.
#define SUN normalize(vec3(-.4,.8,.6))
#define SUN_SOFT .3
#define SUN_COL vec3(.0)
#define BOUNCES 4
#define STEPS 400
#define EMIT_BOUNCE 1.
#define CAM vec3(0,0,12.)
#define CAM_AT vec3(0,0,0)
#define LENS 3.93
#define APERTURE 0.
#define FOCUS 12.
float fogDensity(vec3 o,vec3 d){ return 1e-6; }
float mid; void hit(inout float d,float x,float m){ if(x<d){ d=x; mid=m; } }
float b2(vec2 p,vec2 b){ vec2 q=abs(p)-b; return length(max(q,0.))+min(max(q.x,q.y),0.); }
float seg(vec2 p,vec2 a,vec2 b,float w){ vec2 v=b-a,q=p-a; vec2 n=normalize(vec2(v.y,-v.x)); float h=dot(q,normalize(v)); return max(abs(dot(q,n))-w,max(-h,h-length(v))); }
float glyph(vec2 p){
  float d=b2(p-vec2(.42,0),vec2(.185,.98));
  d=min(d,b2(p-vec2(.50,.90),vec2(.33,.08))); d=min(d,b2(p-vec2(.46,-.90),vec2(.37,.08)));
  vec2 q=p-vec2(.10,.47); float o=b2(q-vec2(.1,0),vec2(.78,.51)-.49)-.49; float i=b2(q-vec2(.18,0),vec2(.53,.375)-.36)-.36; d=min(d,max(max(o,-i),p.x-.45));
  d=min(d,max(seg(p,vec2(.30,.10),vec2(-.62,-1.12),.185),max(-p.y-.98,p.y-.03)));
  d=min(d,b2(p-vec2(-.60,-.90),vec2(.29,.08)));
  return d; }
float slab(float d,float z,float h,float r){ vec2 w=vec2(d+r,abs(z)-h+r); return length(max(w,0.))+min(max(w.x,w.y),0.)-r; }
float map(vec3 p){
  float n=3.6,l=pow(pow(abs(p.x),n)+pow(abs(p.y),n),1./n)-1.5; float D=1e3; mid=0.; /* a lacquered squircle, softly pillowed */
  hit(D,slab(l,p.z+.02*dot(p.xy,p.xy),.22,.16)*.45,0.);
  vec2 q=(p.xy-vec2(.0,.0))*1.12; float g=glyph(q)/1.12; hit(D,slab(g+.012,p.z-.24+.05*dot(p.xy,p.xy)*.5,.12,.055)*.4,2.);
  return D; }
Mat material(vec3 p,vec3 n,float t){ map(p); float f=fbm3(p*3.),s=fbm3(p*vec3(60.,4.,20.)); Mat r;
  if(mid<.5) r=Mat(vec3(.27,.010,.009),vec3(0),.10,.045);
  else r=Mat(vec3(1.,.76,.44)*(.93+.1*f),vec3(0),.42,.9);
  return r; }
vec3 lamps(vec3 p,vec3 n){ return vec3(0); }
float soft(vec2 p,vec2 b,float k){ vec2 q=smoothstep(b+k,b-k,abs(p)); return q.x*q.y; }
vec3 sky(vec3 d,int b){ /* tall softbox overhead, long gradient behind the lens */
  vec3 c=mix(vec3(.05,.045,.05),vec3(.34,.33,.34),smoothstep(-.5,1.,d.y)); float z=max(d.z,.05); vec2 q=d.xy/z;
  if(d.z>0.){ c+=vec3(1.35,1.25,1.12)*smoothstep(-.35,.75,q.y+.25*q.x*-1.)*smoothstep(2.6,1.2,length(q)); c+=vec3(4.5,4.1,3.6)*soft(q-vec2(-.5,1.5),vec2(1.1,.40),.25); c+=vec3(1.3,.8,.5)*soft(q-vec2(1.8,-.4),vec2(.3,.9),.25); }
  return c; }
vec3 foreground(vec2 uv){ return vec3(0); }
