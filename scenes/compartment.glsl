/* A sleeping-car table at night: lamp, tea in a podstakannik, the three books. One unit is a decimetre. */
#define GLASS
#define FAR 40.
#define FOG_ALBEDO .9
#define SUN normalize(vec3(-.4,.5,-1.))
#define SUN_SOFT .2
#define SUN_COL vec3(0)
#define BOUNCES 6
#define STEPS 150
#define EMIT_BOUNCE .3
#define CAM vec3(-.55,3.05,9.5)
#define CAM_AT vec3(-.1,1.42,0)
#define LENS 1.88
#define APERTURE .085
#define FOCUS 8.9
float fogDensity(vec3 o,vec3 d){ return 1e-6; }
float mid; void hit(inout float d,float x,float m){ if(x<d){ d=x; mid=m; } }
float rbox(vec3 p,vec3 b,float r){ return box(p,b-r)-r; }
float cap(vec3 p,vec3 a,vec3 b,float r){ vec3 q=p-a,v=b-a; return length(q-v*clamp(dot(q,v)/dot(v,v),0.,1.))-r; }
#define TEA vec3(1.55,0,1.0)
#define LAMP vec3(4.05,0,-.9)
void book(inout float D,vec3 p,float a,float y,vec2 s,float h,float m){ p.y-=y+h; p.xz=rot(a)*p.xz; float b=box(p,vec3(s.x,h,s.y)); if(b>.6){ hit(D,b,m); return; }
  float pages=box(p-vec3(-.03,0,-.0),vec3(s.x-.07,h-.045,s.y-.07)); hit(D,pages,9.); float cov=max(rbox(p,vec3(s.x,h,s.y),.03),-box(p-vec3(-.06,0,-.0),vec3(s.x+.05,h-.045,s.y+.2)*vec3(1,1,1))); cov=min(cov,rbox(p-vec3(0,h-.022,0),vec3(s.x,.022,s.y),.012)); cov=min(cov,rbox(p+vec3(0,h-.022,0),vec3(s.x,.022,s.y),.012));
  /* the spine faces the lens */
  vec3 q=p-vec3(0,0,s.y-.03); float sp=max(length(q.yz*vec2(1.,1.5))-h*1.02,max(abs(p.x)-s.x,-q.z)); hit(D,cov,m); hit(D,sp*.7,m+.25); }
float page(vec3 p){ /* open book: two swelling leaves */ float x=abs(p.x); float y=.05+.13*sqrt(clamp(x*3.,0.,1.))*(1.-x*.42)+.006*sin(x*40.+p.z); return max(max((p.y-y)*.7,-p.y),max(x-1.38,abs(p.z)-1.0)); }
float map(vec3 p){
  float D=p.y; mid=1.; D=max(D,-(p.z+3.4)); { float e=length(max(vec2(p.y+.12,p.z-3.6),0.))-.1; D=max(D,e*0.+p.z-3.7); }
  /* wall, window opening and frame */
  float back=p.z+2.35; if(back>.35) hit(D,back,2.); else {
  vec3 w=p-vec3(-1.15,3.25,-3.4); float op=box(w,vec3(3.95,2.75,1.))-.18; float wall=max(abs(w.z)-.25,-op); hit(D,wall,2.); hit(D,max(abs(op+.02)-.10,abs(w.z-.22)-.12)-.02,3.); hit(D,box(w-vec3(0,1.62,.1),vec3(4.,.05,.07)),3.); hit(D,rbox(p-vec3(-1.15,.30,-2.95),vec3(4.35,.09,.32),.03),2.);
  float wx=mod(p.x+1.2,2.4)-1.2; if(p.x>3.2) hit(D,max(abs(length(max(abs(vec2(wx,p.y-3.2))-vec2(.72,2.2),0.))-.12)-.035,abs(p.z+3.12)-.05),2.);
  /* velvet curtains and their rail */
  for(int s=0;s<2;s++){ float cx=s==0?-4.55:2.62,cw=s==0?.95:.62; float x=p.x-cx; float gather=mix(.62,1.,smoothstep(.0,2.8,abs(p.y-1.75))); float c=max(abs(p.z+2.72-.13*sin(x/gather*13.+.6*sin(p.y*.8))-.05*sin(x/gather*29.))-.035,abs(x)-cw*gather); hit(D,c*.5,4.); }
  hit(D,cap(p,vec3(-6,6.15,-2.7),vec3(5,6.15,-2.7),.05),5.); hit(D,rbox(p-vec3(2.62,1.75,-2.62),vec3(.44,.07,.2),.05),5.);
  }
  /* tea glass and its holder */
  { vec3 q=p-TEA; float b=cyl(q-vec3(0,.7,0),.8,.95); if(b>.5) hit(D,b,6.); else { float l=length(q.xz),a=atan(q.z,q.x);
      hit(D,cyl(q-vec3(0,.66,0),.33,.52)-.015,20.); hit(D,max(abs(l-.352)-.012,abs(q.y-.76)-.70)-.004,21.);
      float s=6.2831853/10.,k=mod(a+s*.5,s)-s*.5; vec2 u=vec2(k*.40,q.y-.42); float hole=min(length(u*vec2(1.,.62))-.082,length(vec2(abs(u.x)-.125,abs(u.y)-.20))-.040); float sh=max(abs(l-.395)-.016,abs(q.y-.42)-.40); sh=max(sh,-hole); hit(D,sh*.8,6.); for(int i=0;i<3;i++){ float y=i==0?.03:i==1?.13:.80; hit(D,length(vec2(l-.40,q.y-y))-(i==0?.045:.024),6.); }
      hit(D,max(length(vec2(length((q.xy-vec2(.44,.44))*vec2(1.12,1.))-.255,q.z))-.028,.40-q.x),6.); hit(D,cap(q,vec3(.40,.78,0),vec3(.60,.80,0),.03),6.);
      hit(D,cap(q,vec3(-.12,.3,.05),vec3(-.46,1.92,-.10),.018),6.); hit(D,(length((q-vec3(-.475,1.97,-.103))*vec3(1.,.7,2.4))-.055)*.4,6.); } }
  /* sugar */
  if(length(p-vec3(.85,.1,1.85))<.6){ vec3 q=p-vec3(.72,.10,1.75); q.xz=rot(.5)*q.xz; hit(D,rbox(q,vec3(.105,.095,.105),.018),10.); q=p-vec3(.98,.10,1.95); q.xz=rot(-.35)*q.xz; hit(D,rbox(q,vec3(.105,.095,.105),.018),10.); } else hit(D,length(p-vec3(.85,.1,1.85))-.4,10.);
  float bs=box(p-vec3(2.95,.6,.1),vec3(1.35,.62,1.05)); if(bs>.3) hit(D,bs,30.); else {
  book(D,p-vec3(2.95,0,.1),.10,0.,vec2(1.12,.80),.20,30.); book(D,p-vec3(2.93,0,.08),-.07,.40,vec2(1.08,.78),.19,31.); book(D,p-vec3(3.0,0,.1),.16,.78,vec2(1.02,.74),.17,32.); }
  { vec3 q=p-vec3(-.55,.0,2.35); q.xz=rot(-.16)*q.xz; float b=box(q-vec3(0,.1,0),vec3(1.5,.25,1.1)); if(b>.4) hit(D,b,9.); else { hit(D,page(q-vec3(0,.03,0)),11.); hit(D,rbox(q-vec3(0,.012,0),vec3(1.45,.02,1.06),.01),30.); } 
    vec3 k=p-vec3(.52,.235,2.55); hit(D,cap(k,vec3(-.52,.02,.35),vec3(.42,0.,-.42),.036),12.); hit(D,cap(k,vec3(-.54,.02,.367),vec3(-.62,.022,.44),.016),5.); }
  /* table lamp */
  float lb=cyl(p-LAMP-vec3(0,1.35,0),.95,1.4); if(lb>.3) hit(D,lb,5.); else { vec3 q=p-LAMP; hit(D,cyl(q-vec3(0,.05,0),.42,.04)-.02,5.); hit(D,cyl(q-vec3(0,.12,0),.2,.04)-.02,5.); hit(D,cyl(q-vec3(0,.9,0),.045,.85),5.); hit(D,length((q-vec3(0,.62,0))*vec3(1,.7,1))-.12,5.); float y=clamp((q.y-1.55)/1.05,0.,1.),r=mix(.86,.48,y); float pl=.018*sin(atan(q.z,q.x)*56.); hit(D,max(abs(length(q.xz)-r-pl)-.018,abs(q.y-2.07)-.53)*.7,13.); hit(D,length(vec2(length(q.xz)-.88,q.y-1.55))-.03,5.); hit(D,length(vec2(length(q.xz)-.50,q.y-2.60))-.025,5.); hit(D,length(q-vec3(0,2.0,0))-.13,14.); }
  return D; }
vec3 wood(vec3 p,vec3 dark,vec3 lite){ float r=fbm(vec2(p.x*.55,p.z*5.+.7*fbm(p.xz*vec2(.5,1.4)))); float g=n2(vec2(p.x*4.,p.z*70.)); return mix(dark,lite,smoothstep(.25,.75,r))*(.78+.3*g); }
Mat material(vec3 p,vec3 n,float t){
  map(p); float m=mid; Mat r=Mat(vec3(.5),vec3(0),1.,0.); float f=fbm3(p*4.),g=fbm3(p*18.);
  if(m<1.5){ r.a=wood(p,vec3(.055,.020,.010),vec3(.21,.085,.035)); r.spec=.05; r.rough=.13+.10*f; }
  else if(m<2.5){ r.a=wood(p.yzx*vec3(1.,.5,1.),vec3(.045,.016,.009),vec3(.15,.055,.024)); r.spec=.05; r.rough=.24; }
  else if(m<3.5||m==5.||m==6.){ bool silver=m==6.; r.a=silver?vec3(.93,.88,.80):vec3(1.,.68,.32); r.a*=.72+.4*f; r.spec=.8; r.rough=silver?.20+.12*g:.27+.12*g; }
  else if(m<4.5){ r.a=vec3(.20,.013,.016)*(.6+.8*fbm3(p*vec3(9.,1.5,9.))); r.a+=vec3(.12,.02,.02)*pow(1.-abs(n.z),2.)*.5; }
  else if(m<9.5){ r.a=vec3(.72,.62,.46)*(.72+.35*n2(vec2(p.y*160.,p.x*2.))); }
  else if(m<10.5) r.a=vec3(.9,.89,.86)*(.86+.2*g);
  else if(m<11.5){ vec3 q=p-vec3(-.55,.0,2.35); q.xz=rot(-.16)*q.xz; r.a=vec3(.82,.74,.60)*(.92+.12*f); float x=abs(q.x); float ln=q.z*11.; float row=floor(ln); float in1=step(.16,x)*step(x,1.22)*step(abs(q.z),.84); float word=step(.24,n2(vec2(q.x*14.+row*7.3,row*3.1+sign(q.x)*9.))); float glyphs=smoothstep(.32,.5,n2(vec2(q.x*62.,row*13.+floor(fract(ln)*4.)*2.7))); float band=smoothstep(.24,.30,fract(ln))*smoothstep(.72,.66,fract(ln)); float last=step(x,.5+.72*h1(vec2(row,sign(q.x))))+step(.25,h1(vec2(row,sign(q.x)+4.))); 
    float ink=in1*word*glyphs*band*min(last,1.); r.a=mix(r.a,vec3(.07,.055,.05),ink*.88); if(q.x>0.&&row==-7.) r.a=mix(r.a,vec3(.5,.05,.03),in1*band*glyphs*.8); if(q.x<0.&&(row==-2.||row==3.)) r.a=mix(r.a,vec3(.95,.72,.22),in1*step(x,.95)*.45*(1.-ink)); }
  else if(m<12.5){ r.a=vec3(.33,.02,.015); r.spec=.05; r.rough=.12; }
  else if(m<13.5){ float y=p.y-2.05; vec3 q=p-LAMP; bool inside=length(q.xz)<mix(.86,.48,clamp((q.y-1.55)/1.05,0.,1.)); r.a=vec3(.78,.62,.42); r.e=vec3(1.5,.72,.27)*(inside?2.2:.72*exp(-y*y*2.4))*(.86+.14*n2(vec2(atan(q.z,q.x)*56./3.14,3.))); }
  else if(m<14.5) r.e=vec3(16.,9.,4.);
  else if(m<20.5) r=Mat(vec3(.93,.42,.10),vec3(0),3.,1.33);
  else if(m<21.5) r=Mat(vec3(.97,.985,.98),vec3(0),3.,1.5);
  else { int i=int(m-30.+.01); bool spine=fract(m)>.1; r.a=i==0?vec3(.23,.016,.014):i==1?vec3(.018,.060,.15):vec3(.030,.095,.062); float cloth=.75+.25*sin(p.x*170.)*sin((p.y+p.z)*170.); r.a*=cloth*(.8+.4*f); r.spec=.02; r.rough=.55; 
    if(spine){ float x=p.x-2.95; float y0=i==0?.20:i==1?.59:.95; float yy=abs(p.y-y0); bool gold=(abs(abs(x)-.90)<.014)||(abs(abs(x)-.86)<.006)||(yy<.042&&abs(x)<.52&&n2(vec2(x*34.,float(i)*7.))>.40&&abs(fract(x*8.)-.5)<.40); if(gold){ r.a=vec3(1.,.70,.32); r.spec=.75; r.rough=.36; } } }
  return r; }
vec3 lamps(vec3 p,vec3 n){ /* the pleated shade glows all over; one in four samples comes from the ceiling lamp behind the lens */
  bool top=rnd()<.25; float a=6.2831853*rnd(),y=rnd(); vec3 on=vec3(cos(a),0,sin(a)); vec3 l=top?vec3(.8,6.6,6.)+ball()*.5:LAMP+on*(mix(.90,.52,y)+.03)+vec3(0,1.55+1.05*y,0);
  vec3 v=l-p; float d2=dot(v,v),d=sqrt(d2); v/=d; float k=max(dot(n,v),0.); if(!top) k*=max(-dot(on,v),0.)*2.; if(k<=0.) return vec3(0); if(march(p,v,d-.06,60)>0.) return vec3(0);
  return top?vec3(1.,.72,.45)*15.*4.*k/d2*1.9:min(vec3(1.,.55,.24)*15.*1.33*k/(d2+.25),vec3(7.)); }
/* the night going by outside */
vec3 sky(vec3 d,int b){
  if(d.z>0.) return mix(vec3(.030,.022,.018),vec3(.09,.05,.03),smoothstep(-.2,.9,d.y)); vec2 q=d.xy/max(-d.z,.05); q.y-=.02;
  vec3 c=mix(vec3(.115,.150,.235),vec3(.020,.036,.085),smoothstep(-.02,.46,q.y)); c+=vec3(.10,.13,.18)*smoothstep(.45,.75,fbm(q*vec2(3.,8.)+2.))*smoothstep(.02,.2,q.y); c+=vec3(.42,.50,.62)*exp(-length(q-vec2(-.30,.30))*9.)*.5; if(length(q-vec2(-.30,.30))<.022) c=vec3(3.2,3.,2.5);
  float h1_=.055+.075*fbm(vec2(q.x*2.6+4.,1.)); if(q.y<h1_) c=vec3(.052,.072,.125);
  float x=q.x*26.,i=floor(x),k=fract(x)-.5; float H=.05+.085*h1(vec2(i,3.)); float tr=(q.y+.01)/H; if(q.y<.012+.02*n2(vec2(x*.3,1.))||(tr<1.&&abs(k)<.48*(1.-tr)*(.7+.3*fract(tr*6.)))) c=vec3(.012,.020,.034);
  if(q.y<-.012) c=mix(vec3(.115,.15,.23),vec3(.19,.24,.35),smoothstep(-.02,-.30,q.y))*(.8+.4*fbm(vec2(q.x*6.,q.y*30.))); 
  for(int k=0;k<3;k++){ float f=float(k),sc=9.+f*8.; float x2=q.x*sc+f*3.7,i2=floor(x2),r2=h1(vec2(i2,f+5.)); if(r2>.62){ vec2 g=vec2((fract(x2)-.25-.5*h1(vec2(i2,f+8.)))/sc,q.y-.004-.026*h1(vec2(i2,f+11.))); float s2=.0032+.0035*h1(vec2(i2,f+14.)); c+=mix(vec3(30.,13.,4.2),vec3(20.,17.,12.),step(.93,r2))*(.35+.65*r2)*smoothstep(s2,s2*.5,length(g)); } }
  return c*.62; }
vec3 foreground(vec2 uv){ return vec3(0); }
