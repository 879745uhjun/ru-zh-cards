/* Neva embankment, white-night sunset. */
#define FAR 260.
#define FOG_ALBEDO .96
#define SUN normalize(vec3(.40,.062,-1.))
#define SUN_SOFT .012
#define SUN_COL vec3(1.5,.62,.22)
#define BOUNCES 4
#define STEPS 260
#define EMIT_BOUNCE 1.
#define CAM vec3(0,1.75,15.)
#define CAM_AT vec3(-1.5,4.6,-20)
#define LENS 1.5
#define APERTURE .045
#define FOCUS 34.
float fogDensity(vec3 o,vec3 d){ return .0014; }
float mid; void hit(inout float d,float x,float m){ if(x<d){ d=x; mid=m; } }
float water(vec2 p){ float a=0.,k=1.; vec2 q=p; for(int i=0;i<5;i++){ q=rot(1.1)*q; a+=k*(1.-abs(n2(q*vec2(.55,1.25)*exp2(float(i)))*2.-1.)); k*=.44; } return a*.062; }
float rep(float x,float s){ return mod(x+s*.5,s)-s*.5; }
/* a classical palace front: length 2w, height h */
void palace(inout float D,vec3 p,float w,float h,float s){
  float bb=box(p-vec3(0,h*.5,0),vec3(w+.5,h*.7,2.6)); if(bb>1.2){ hit(D,bb,1.); return; }
  float b=box(p-vec3(0,h*.5,0),vec3(w,h*.5,2.)); float fx=rep(p.x,s); float nf=step(abs(p.x),w-.2);
  float y1=abs(p.y-h*.34)-h*.115,y2=abs(p.y-h*.70)-h*.085; float win=max(abs(fx)-s*.21,min(y1,y2)); b=max(b,-max(win,1.86-p.z));
  hit(D,b,1.); if(p.z>1.8&&p.z<1.9&&win<.02) mid=4.;
  float col=max(length(vec2(abs(fx)-s*.5,p.z-2.02))-s*.105,abs(p.y-h*.53)-h*.36); hit(D,max(col,abs(p.x)-w),2.);
  hit(D,box(p-vec3(0,h*.93,0),vec3(w+.12,h*.035,2.2))-.02,2.); hit(D,box(p-vec3(0,h*.15,0),vec3(w+.05,h*.015,2.1)),2.);
  hit(D,max(box(vec3(fx,p.y-h*1.03,p.z-2.05),vec3(.05,h*.06,.05)),abs(p.x)-w),2.); hit(D,box(p-vec3(0,h*1.09,2.05),vec3(w,.03,.06)),2.);
  vec2 r=vec2(p.y-h*.96,abs(p.z)); hit(D,max(dot(r,normalize(vec2(1,.42)))-.72,max(abs(p.x)-w+.1,-r.x)),5.);
}
float lampPost(vec3 p){ float d=cyl(p-vec3(0,1.1,0),.035+.05*smoothstep(.5,0.,p.y),1.1); d=min(d,box(p-vec3(0,1.95,0),vec3(.33,.02,.02))); d=min(d,cyl(p-vec3(0,.12,0),.12,.12)); return d; }
float map(vec3 p){
  float D=(p.y-water(p.xz)*smoothstep(150.,10.,length(p.xz)))*.7; mid=0.;
  /* far granite embankment */
  vec3 e=p-vec3(0,0,-30); hit(D,box(e-vec3(0,.35,0),vec3(150,.95,1.)),3.); hit(D,box(e-vec3(0,1.42,.8),vec3(150,.16,.12)),3.);
  vec3 b=p-vec3(0,1.2,-36.);
  palace(D,b-vec3(-17.5,0,0),10.,5.2,1.25); palace(D,b-vec3(3.2,0,-1.),6.,4.3,1.1); palace(D,b-vec3(21.,0,0),8.6,5.6,1.35); palace(D,b-vec3(-37.,0,0),7.,4.6,1.2); palace(D,b-vec3(41,0,0),9.,4.4,1.2);
  /* cathedral: portico, colonnaded drum, gilded dome, lantern */
  { vec3 c=b-vec3(-5.2,0,-9.); float bb=length(c.xz)-6.5; if(bb>2.) hit(D,bb,1.); else {
    hit(D,box(c-vec3(0,3.,0),vec3(4.4,3.,3.6)),1.); hit(D,box(c-vec3(0,6.05,0),vec3(4.6,.18,3.8)),2.);
    float ped=max(dot(vec2(abs(c.x),c.y-7.55),normalize(vec2(.42,1.))),6.1-c.y); hit(D,max(ped,abs(c.z)-3.7),2.);
    hit(D,cyl(c-vec3(0,7.4,0),2.75,.9),1.); hit(D,cyl(c-vec3(0,8.35,0),2.95,.08),2.);
    hit(D,cyl(c-vec3(0,9.6,0),2.0,1.3),1.); vec3 q=c; float a=atan(q.z,q.x),s=PI/12.; a=mod(a,s)-s*.5; float l=length(q.xz); vec2 k=vec2(l*cos(a),l*sin(a));
    hit(D,max(length(k-vec2(2.62,0))-.125,abs(c.y-9.55)-1.15),2.); hit(D,cyl(c-vec3(0,10.85,0),2.85,.13),2.); hit(D,cyl(c-vec3(0,11.5,0),2.3,.55),1.);
    { float ww=max(abs(k.y)-.13,abs(c.y-9.5)-.75); if(ww<0.&&l<2.08&&l>1.9) mid=4.; }
    vec3 o=c-vec3(0,12.,0); float rib=.05*smoothstep(.8,1.,abs(cos(atan(o.z,o.x)*12.))); hit(D,max((length(o*vec3(1,.84,1))-2.32-rib)*.85,-o.y),6.);
    hit(D,cyl(c-vec3(0,15.1,0),.42,.62),2.); hit(D,cyl(c-vec3(0,15.8,0),.52,.05),2.); hit(D,length((c-vec3(0,15.85,0))*vec3(1,.8,1))-.42,6.); hit(D,box(c-vec3(0,17.1,0),vec3(.035,.85,.035)),6.); hit(D,box(c-vec3(0,17.35,0),vec3(.28,.03,.03)),6.);
    vec3 t=vec3(abs(c.x)-3.4,c.y,abs(c.z)-2.6); hit(D,cyl(t-vec3(0,7.1,0),.62,1.),2.); hit(D,max(length(t-vec3(0,8.1,0))-.68,8.1-t.y),6.); hit(D,cyl(t-vec3(0,8.95,0),.05,.35),6.); } }
  /* fortress spire in the haze */
  { vec3 f=p-vec3(52,0,-88); hit(D,box(f-vec3(0,5,0),vec3(2.4,6,2.4)),1.); hit(D,box(f-vec3(0,12.5,0),vec3(1.6,2,1.6)),1.); float y=f.y-14.5,r=mix(1.3,.05,pow(clamp(y/19.,0.,1.),.55)); hit(D,max((length(f.xz)-r)*.9,max(-y,y-19.)),6.); hit(D,box(f-vec3(-14,1.5,0),vec3(26,2.6,3)),3.); }
  { float x=rep(p.x,5.); hit(D,max(lampPost(vec3(x,p.y-1.3,p.z+29.9)),abs(p.x)-70.),7.); hit(D,max(length(vec3(abs(x)-.33,p.y-3.42,p.z+29.9))-.105,abs(p.x)-70.),8.); }
  /* parapet close to the lens */
  { vec3 q=p-vec3(-5.6,.0,9.6); q.xz=rot(-.16)*q.xz; hit(D,box(q-vec3(-2.2,.3,0),vec3(2.4,.72,.42))-.02,3.); hit(D,box(q-vec3(-2.2,1.08,0),vec3(2.5,.07,.5))-.02,3.); hit(D,lampPost((q-vec3(-.15,1.1,0))/1.12)*1.12,7.); vec3 g=q-vec3(-.15,3.38,0); g.x=abs(g.x)-.37; hit(D,length(g)-.125,8.); }
  return D*.9;
}
Mat material(vec3 p,vec3 n,float t){
  map(p); float m=mid; Mat r=Mat(vec3(.5),vec3(0),1.,0.); float g=fbm3(p*vec3(1.4,.5,1.4)),f=fbm3(p*6.);
  if(m<.5){ r.a=vec3(.012,.022,.026); r.rough=clamp(t*.0035,.0,.28); r.spec=.022; }
  else if(m<1.5){ float s=floor((p.x+60.)/13.); r.a=mix(vec3(.62,.46,.22),vec3(.50,.40,.33),step(.5,h1(vec2(s,3.))))*(.6+.55*g); }
  else if(m<2.5) r.a=vec3(.72,.67,.58)*(.6+.5*g);
  else if(m<3.5){ vec2 b=vec2(p.x*.9,p.y*2.4); float j=smoothstep(.45,.49,max(abs(fract(b.x+.5*floor(mod(b.y,2.)))-.5),abs(fract(b.y)-.5))); r.a=mix(vec3(.33,.23,.20),vec3(.42,.36,.33),f)*(1.-.45*j); r.rough=.5; r.spec=.03; }
  else if(m<4.5){ float on=step(.8,h1(floor(vec2(p.x*.8,p.y*.55)))); r.a=vec3(.02); r.spec=.06; r.rough=.08; r.e=on*vec3(2.1,1.05,.38)*.9; }
  else if(m<5.5) r.a=vec3(.16,.22,.19)*(.6+.6*f);
  else if(m<6.5){ r.a=vec3(1.,.66,.24)*(.8+.3*g); r.spec=.8; r.rough=.36; }
  else if(m<7.5){ r.a=vec3(.018); r.spec=.05; r.rough=.45; }
  else r.e=vec3(4.,2.2,.9);
  return r;
}
vec3 lamps(vec3 p,vec3 n){ return vec3(0); }
vec3 sky(vec3 d,int b){
  float y=max(d.y,0.),mu=max(dot(d,SUN),0.);
  vec3 c=mix(vec3(1.25,.50,.24),vec3(.62,.36,.38),smoothstep(0.,.09,y)); c=mix(c,vec3(.17,.26,.44),smoothstep(.04,.2,y)); c=mix(c,vec3(.05,.10,.22),smoothstep(.2,.7,y));
  c+=vec3(1.3,.5,.14)*pow(mu,26.)*.6+vec3(3.,1.5,.6)*pow(mu,240.)*.8; if(b==0) c+=vec3(26,14,6)*smoothstep(.99988,.99994,dot(d,SUN));
  vec2 q=d.xz/(d.y+.09); float cl=fbm(q*vec2(.42,1.15)+vec2(1.7,4.)); cl=smoothstep(.45,.78,cl+.12*fbm(q*3.)); float thin=smoothstep(.03,.14,y);
  vec3 lit=mix(vec3(1.7,.62,.24),vec3(.42,.27,.33),smoothstep(.04,.3,y))*(1.+2.2*pow(mu,5.)); c=mix(c,lit,cl*thin*.8);
  return c*.34; }
vec3 foreground(vec2 uv){ return vec3(0); }
