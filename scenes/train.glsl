/* Side elevation of a steam express, cut out on transparency. MOVING spins the wheels within the exposure. */
#define CUTOUT
#define FAR 60.
#define FOG_ALBEDO 1.
#define SUN normalize(vec3(.55,.75,.6))
#define SUN_SOFT .5
#define SUN_COL vec3(.30,.38,.55)
#define BOUNCES 4
#define STEPS 200
#define EMIT_BOUNCE 1.
#define CAM vec3(LEN*.5,2.05,20.)
#define CAM_AT vec3(LEN*.5,1.72,0)
#define LENS 1.
#define APERTURE 0.
#define FOCUS 20.
#define LEN 46.
#define ORTHO 5.6
float fogDensity(vec3 o,vec3 d){ return 1e-6; }
float mid,spin; void hit(inout float d,float x,float m){ if(x<d){ d=x; mid=m; } }
float rep(float x,float s){ return mod(x+s*.5,s)-s*.5; }
float rbox(vec3 p,vec3 b,float r){ return box(p,b-r)-r; }
float cylX(vec3 p,float r,float h){ return cyl(p.yxz,r,h); }
float cylZ(vec3 p,float r,float h){ return cyl(p.xzy,r,h); }
void wheel(inout float D,vec3 p,float r,float n,float m){ float b=length(p.xy)-r-.1; if(b>.4){ hit(D,max(b,abs(p.z)-.2),4.); return; }
  p.xy=rot(spin/r)*p.xy; float l=length(p.xy); hit(D,max(abs(l-r+.045)-.05,abs(p.z)-.07),4.); hit(D,max(l-r-.03,abs(p.z+.09)-.02),4.);
  hit(D,max(l-r*.2,abs(p.z)-.10),m); float a=atan(p.y,p.x),s=6.2831853/n; a=mod(a+s*.5,s)-s*.5; hit(D,max(abs(l*sin(a))-.022,max(l-r,abs(p.z)-.035)),m); }
void bogie(inout float D,vec3 p){ float b=box(p-vec3(0,.5,.6),vec3(1.6,.5,.4)); if(b>1.){ hit(D,b,4.); return; } hit(D,rbox(p-vec3(0,.56,.86),vec3(1.15,.09,.05),.02),4.); hit(D,rbox(p-vec3(0,.46,.86),vec3(.24,.2,.07),.03),4.);
  float x=abs(p.x)-.72; hit(D,rbox(vec3(x,p.y-.42,p.z-.87),vec3(.12,.13,.07),.02),4.); for(int i=0;i<2;i++) wheel(D,p-vec3(i==0?-.72:.72,.42,.74),.4,9.,4.); }
void carriage(inout float D,vec3 p,float m){
  float b=box(p-vec3(0,2.,0),vec3(5.4,2.2,1.5)); if(b>1.2){ hit(D,b,m); return; }
  vec3 q=p-vec3(0,2.05,0); float body=rbox(q,vec3(5.05,1.02,1.22),.08);
  float wx=rep(p.x,1.02); float w=max(rbox(vec3(wx,p.y-2.42,0.),vec3(.33,.36,9.),.05),abs(p.x)-4.5); body=max(body,-max(w,1.12-p.z)); hit(D,body,m); if(p.z>1.02&&p.z<1.135&&w<.01) mid=20.;
  hit(D,max(abs(w)-.025,abs(p.z-1.225)-.02),5.);
  float rib=rep(p.x,.17); hit(D,max(length(vec2(rib,p.z-1.215))-.022,max(abs(p.y-1.52)-.36,abs(p.x)-4.95)),m);
  hit(D,box(p-vec3(0,1.94,1.22),vec3(5.02,.022,.022)),5.); hit(D,box(p-vec3(0,2.92,1.22),vec3(5.02,.03,.03)),5.); hit(D,box(p-vec3(0,1.1,1.22),vec3(5.02,.03,.02)),5.);
  /* clerestory roof */
  float rf=max(length(vec2((p.y-2.62)*1.55,p.z))-1.36,max(3.-p.y,abs(p.x)-5.12)); hit(D,rf*.6,6.); hit(D,rbox(p-vec3(0,3.48,0),vec3(4.4,.13,.55),.05),6.); float vx=rep(p.x,1.7); hit(D,max(cyl(vec3(vx,p.y-3.72,p.z),.1,.13),abs(p.x)-3.6),6.);
  hit(D,box(p-vec3(0,.96,0),vec3(5.,.09,1.05)),4.); hit(D,rbox(p-vec3(0,.72,.7),vec3(1.1,.2,.25),.03),4.);
  bogie(D,p-vec3(-3.35,0,0)); bogie(D,p-vec3(3.35,0,0)); 
  hit(D,rbox(p-vec3(5.3,2.,0),vec3(.3,.95,.85),.05),4.); hit(D,cylX(p-vec3(-5.25,1.,.6),.13,.12),4.);
}
void engine(inout float D,vec3 p){ /* origin under the cab, boiler towards +x */
  float bb=box(p-vec3(3.2,2.1,0),vec3(8.4,2.4,1.5)); if(bb>1.2){ hit(D,bb,4.); return; }
  /* tender */
  { vec3 t=p-vec3(-2.75,0,0); hit(D,rbox(t-vec3(0,1.75,0),vec3(1.85,.72,1.15),.06),10.); hit(D,box(t-vec3(0,2.44,1.12),vec3(1.85,.04,.04)),5.); hit(D,box(t-vec3(0,1.15,1.14),vec3(1.8,.02,.02)),5.); float c=length((t-vec3(-.1,2.2,0))*vec3(.7,1.5,1.))-1.02-.12*fbm3(t*5.); hit(D,c*.55,7.); hit(D,box(t-vec3(0,.95,0),vec3(1.9,.1,1.)),4.); for(int i=0;i<3;i++) wheel(D,t-vec3(-1.2+1.2*float(i),.46,.8),.45,10.,8.); }
  /* cab */
  { vec3 c=p-vec3(.35,0,0); float b=rbox(c-vec3(0,2.35,0),vec3(.95,1.2,1.28),.05); float w=rbox(vec3(abs(c.x-.05)-.36,c.y-2.75,0),vec3(.26,.3,9.),.04); b=max(b,-max(w,1.16-p.z)); hit(D,b,10.); if(p.z>1.05&&p.z<1.175&&w<.01) mid=21.; hit(D,max(abs(w)-.02,abs(p.z-1.285)-.02),5.);
    hit(D,max(length(vec2((c.y-2.5)*1.25,c.z))-1.48,max(3.45-c.y,abs(c.x)-1.15)),6.); hit(D,box(c-vec3(0,1.98,1.29),vec3(.9,.018,.018)),5.); }
  /* boiler, bands, smokebox */
  hit(D,cylX(p-vec3(3.7,2.3,0),.86,2.5),10.); float bx=p.x-1.6; hit(D,max(abs(length(p.yz-vec2(2.3,0))-.875)-.012,max(abs(rep(bx,1.05))-.045,abs(p.x-3.6)-2.2)),5.);
  hit(D,cylX(p-vec3(6.75,2.3,0),.93,.62)-.02,4.); hit(D,max(length(p-vec3(6.6,2.3,0))-1.18,7.3-p.x),4.); hit(D,cylX(p-vec3(7.78,2.3,0),.1,.08),5.);
  hit(D,rbox(p-vec3(1.9,1.75,0),vec3(.9,.8,1.0),.05),10.);
  /* chimney, domes, whistle */
  { vec3 c=p-vec3(6.75,3.5,0); float r=.24+.1*smoothstep(.1,.55,c.y)+.1*smoothstep(-.2,-.42,c.y); hit(D,max(length(c.xz)-r,abs(c.y)-.55)*.8,4.); hit(D,cyl(c-vec3(0,.55,0),.38,.05)-.02,5.); }
  hit(D,(length((p-vec3(4.6,3.2,0))*vec3(1,.85,1))-.42)*.9,9.); hit(D,cyl(p-vec3(4.6,3.1,0),.44,.12),9.); hit(D,cyl(p-vec3(2.9,3.25,0),.3,.32)-.04,10.); hit(D,cyl(p-vec3(1.75,3.5,.2),.045,.25),9.);
  hit(D,cylX(p-vec3(4.4,3.02,.72),.022,2.6),9.); hit(D,cylX(p-vec3(4.5,2.6,.98),.03,2.7),5.);
  /* running board, cylinders, pilot, buffer beam */
  hit(D,box(p-vec3(4.4,1.5,1.05),vec3(3.2,.04,.25)),4.); hit(D,box(p-vec3(4.4,1.5,1.31),vec3(3.2,.055,.015)),11.); hit(D,box(p-vec3(4.2,1.05,.3),vec3(3.6,.16,.4)),4.);
  hit(D,cylX(p-vec3(6.6,1.0,1.02),.34,.55)-.02,4.); hit(D,cylX(p-vec3(6.6,1.0,1.02),.36,.05)-.01,5.); hit(D,cylX(p-vec3(6.55,1.5,.95),.17,.5),4.);
  hit(D,box(p-vec3(7.75,1.1,0),vec3(.09,.22,1.25)),11.); hit(D,cylX(p-vec3(8.0,1.1,.8),.17,.03),4.); hit(D,cylX(p-vec3(7.9,1.1,.8),.07,.14),4.);
  { vec3 k=p-vec3(8.0,.55,0); hit(D,max(dot(k.xy,normalize(vec2(.8,1.))),max(abs(k.z)-1.,max(-k.y-.42,-k.x-.3)))*.9,4.); }
  /* lamp */
  hit(D,cylX(p-vec3(7.55,3.42,0),.2,.2)-.02,4.); hit(D,cylX(p-vec3(7.8,3.42,0),.17,.03),22.); hit(D,cylX(p-vec3(7.86,1.62,.8),.12,.1)-.01,9.); hit(D,cylX(p-vec3(7.99,1.62,.8),.09,.02),22.);
  /* driving wheels and rods */
  for(int i=0;i<3;i++) wheel(D,p-vec3(1.6+1.66*float(i),.8,.78),.78,14.,8.); wheel(D,p-vec3(6.05,.42,.7),.4,10.,8.); wheel(D,p-vec3(7.15,.42,.7),.4,10.,8.);
  { vec2 k=vec2(cos(-spin/.78),sin(-spin/.78))*.36; vec3 q=p-vec3(k,1.0); hit(D,rbox(q-vec3(3.26,.8,0),vec3(1.8,.05,.025),.015),12.); for(int i=0;i<3;i++) hit(D,cylZ(q-vec3(1.6+1.66*float(i),.8,.02),.1,.05),12.);
    vec2 a=vec2(3.26,.8)+k,b=vec2(5.35+k.x,1.); vec2 v=b-a; float h=clamp(dot(p.xy-a,v)/dot(v,v),0.,1.); hit(D,max(length(p.xy-a-v*h)-.055,abs(p.z-1.1)-.025),12.); hit(D,cylX(p-vec3(5.8+k.x*.5,1.,1.02),.035,.5),12.); hit(D,rbox(p-vec3(5.35+k.x,1.,1.06),vec3(.16,.13,.08),.02),4.); }
}
float map(vec3 p){
  float D=1e3; mid=4.;
  carriage(D,p-vec3(5.9,0,0),13.); carriage(D,p-vec3(17.,0,0),14.); carriage(D,p-vec3(28.1,0,0),15.); engine(D,p-vec3(37.3,0,0));
  return D*.9; }
Mat material(vec3 p,vec3 n,float t){
  map(p); float m=mid; Mat r=Mat(vec3(.03),vec3(0),1.,0.); float g=fbm3(p*vec3(2.,1.2,2.)),f=fbm3(p*9.);
  if(m<4.5){ r.a=vec3(.030,.030,.034)*(.6+.9*g); r.spec=.06; r.rough=.42+.3*f; }
  else if(m<5.5||m==9.){ r.a=vec3(.95,.62,.24)*(.6+.55*g); r.spec=.7; r.rough=.3; }
  else if(m<6.5){ r.a=vec3(.11,.11,.12)*(.6+.8*g); r.rough=.6; r.spec=.04; }
  else if(m<7.5){ r.a=vec3(.02); r.spec=.08; r.rough=.4; }
  else if(m<8.5){ r.a=vec3(.30,.02,.015)*(.6+.7*g); r.spec=.05; r.rough=.35; }
  else if(m<10.5){ r.a=vec3(.022,.05,.042)*(.8+.4*g); r.spec=.07; r.rough=.16; }
  else if(m<11.5){ r.a=vec3(.42,.025,.018); r.spec=.05; r.rough=.3; }
  else if(m<12.5){ r.a=vec3(.62,.62,.64); r.spec=.75; r.rough=.28; }
  else if(m<16.){ r.a=m==13.?vec3(.022,.10,.07):m==14.?vec3(.02,.055,.15):vec3(.27,.022,.02); r.a*=.75+.5*g; r.a=mix(r.a,vec3(.10,.075,.055),.45*smoothstep(1.75,1.0,p.y)*f*1.6); r.spec=.055; r.rough=.14; }
  else if(m<20.5){ float lx=p.x-(p.x<11.4?5.9:p.x<22.5?17.:28.1); float wn=floor(lx/1.02+.5); float hh=h1(vec2(wn+floor(p.x/11.)*17.,2.)); vec2 w=vec2(lx-wn*1.02,p.y-2.42); float cur=smoothstep(.13,.19,abs(w.x)); float fold=.65+.35*sin(w.x*190.); vec3 warm=vec3(1.,.52,.17);
      r.a=vec3(.01); r.spec=.05; r.rough=.05; r.e=warm*mix(1.9,.62*fold,cur)*(.45+.75*hh)*(1.1-.7*smoothstep(-.3,.35,-w.y)); float lamp=length((w-vec2(0,-.2))*vec2(1,1.2)); r.e+=vec3(1.,.7,.35)*2.6*smoothstep(.075,.05,lamp); if(hh>.5){ vec2 k=w-vec2(.06*(hh-.75)*4.,0.); r.e*=mix(1.,.1,max(smoothstep(.085,.07,length(k-vec2(0,-.07))),smoothstep(.02,.0,max(length((k-vec2(0,-.40))*vec2(1.,.8))-.2,0.)))); } }
  else if(m<21.5){ r.a=vec3(.02); r.e=vec3(1.5,.62,.18); }
  else r.e=vec3(14.,9.5,5.);
  if(m<16.){ float sn=smoothstep(.55,.8,n.y+.3*(f-.5))*smoothstep(1.2,1.6,p.y); if(p.x>38.5&&p.y<3.25) sn*=.2; r.a=mix(r.a,vec3(.8,.85,.93),sn); if(sn>.5){ r.rough=1.; r.spec=0.; } }
  return r; }
vec3 lamps(vec3 p,vec3 n){ return vec3(0); }
vec3 sky(vec3 d,int b){ /* a studio dusk: cool dome, warm horizon behind the camera, dim snowfield */
  if(d.y<0.) return mix(vec3(.16,.16,.2),vec3(.10,.11,.15),-d.y); vec3 c=mix(vec3(.62,.40,.30),vec3(.16,.23,.38),smoothstep(0.,.35,d.y)); return c*(.9+.9*smoothstep(.2,.9,d.z)*smoothstep(.5,.0,abs(d.y-.28))); }
vec3 foreground(vec2 uv){
  return vec3(0); }
