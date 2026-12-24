/* Red Square, blue hour, first snow. */
#define FAR 90.
#define FOG_ALBEDO .93
#define SUN normalize(vec3(-.5,.35,.4))
#define SUN_SOFT .5
#define SUN_COL vec3(.0)
#define BOUNCES 4
#define STEPS 260
#define EMIT_BOUNCE .25
#define CAM vec3(-3.4,.62,13.2)
#define CAM_AT vec3(-1.5,4.2,0)
#define LENS 1.38
#define APERTURE .035
#define FOCUS 11.5
float fogDensity(vec3 o,vec3 d){ return .0075; }
float mid; /* material of the closest surface */
void hit(inout float d,float x,float m){ if(x<d){ d=x; mid=m; } }
float onionR(float t){ return t<.3 ? sqrt(max(0.,1.-pow((.3-t)/.44,2.))) : max(1.-smoothstep(0.,.86,(t-.3)/.7),.035*(1.-smoothstep(.97,1.,t))); }
float onion(vec3 p,float r,float tw,float n){
  float H=r*2.35,t=p.y/H; if(t<-.05||t>1.05) return max(length(p.xz)-r,max(-p.y,p.y-H))*.6+.02;
  float a=atan(p.z,p.x)*n+t*tw; float rib=abs(sin(a*.5)); float R=onionR(clamp(t,0.,1.))*r*(.93+.1*sqrt(rib));
  return max((length(p.xz)-R)*.5,max(-p.y,p.y-H));
}
float octa(vec3 p,float r,float h){ vec2 q=abs(p.xz); float d=max(max(q.x,q.y),(q.x+q.y)*.7071)-r; vec2 w=vec2(d,abs(p.y)-h); return min(max(w.x,w.y),0.)+length(max(w,0.)); }
vec3 fold8(vec3 p){ float a=atan(p.z,p.x),s=PI/4.; a=mod(a+s*.5,s)-s*.5; float l=length(p.xz); return vec3(l*cos(a),p.y,l*sin(a)); }
float arch(vec2 p,float w,float h){ p.x=abs(p.x); return p.y>h?length(p-vec2(0,h))-w:max(p.x-w,-p.y); }
/* octagonal tower: base at y=0, body height h, radius r, dome id m */
void tower(inout float D,vec3 p,float r,float h,float dr,float tw,float n,float m){
  float bound=length(p.xz)-r*1.6-dr*.4; if(bound>1.5&&bound>D) return; 
  vec3 q=fold8(p);
  float b=octa(p-vec3(0,h*.5,0),r,h*.5);
  float win=arch(vec2(q.z,p.y-h*.52),r*.17,h*.22); b=max(b,-max(win,r*.86-q.x));
  float low=arch(vec2(q.z,p.y-h*.1),r*.24,h*.2); b=max(b,-max(low,r*.9-q.x));
  hit(D,b,1.);
  for(int i=0;i<3;i++){ float y=h*(i==0?.42:i==1?.9:1.); hit(D,octa(p-vec3(0,y,0),r*(i==2?1.13:1.07),h*.018)-.012,2.); }
  float col=length(q.xz-vec2(r*1.03,0.)-vec2(0,r*.4*sign(q.z)))-r*.055; hit(D,max(col,abs(p.y-h*.5)-h*.5),2.);
  /* kokoshnik gables */
  for(int i=0;i<2;i++){ float k=float(i); vec3 g=fold8(vec3(rot(k*PI/8.)*p.xz,p.y).xzy); g.y-=h*1.0+k*r*.3; float a=arch(vec2(g.z,g.y),r*(.36-.06*k),r*.05);
    float s=max(a,abs(g.x-r*(.88-.2*k))-r*.1); hit(D,max(s,-max(a+r*.09,-(g.x-r*(.93-.2*k)))),i==0?2.:1.); }
  float dh=h+r*.62; hit(D,cyl(p-vec3(0,dh,0),dr*.62,r*.55),1.);
  vec3 w=p-vec3(0,dh,0); vec3 wq=fold8(w); float sl=max(abs(wq.z)-dr*.09,abs(w.y-r*.12)-r*.28); if(sl<.0&&length(w.xz)>dr*.58) mid=4.;
  hit(D,cyl(p-vec3(0,dh+r*.55,0),dr*.75,r*.04)-.01,2.);
  vec3 o=p-vec3(0,dh+r*.58,0); hit(D,onion(o,dr,tw,n),m);
  float top=dr*2.35; vec3 c=o-vec3(0,top,0); 
  hit(D,min(length(c)-dr*.09,min(box(c-vec3(0,dr*.42,0),vec3(.013,dr*.42,.013)),min(box(c-vec3(0,dr*.55,0),vec3(dr*.2,.012,.012)),box(c-vec3(0,dr*.36,0),vec3(dr*.1,.01,.01))))),3.);
}
float ground(vec2 p){ return .06*fbm(p*.7)+.012*fbm(p*7.)-.02; }
float map(vec3 p){
  float D=(p.y-ground(p.xz))*.8; mid=0.;
  vec3 c=p; c.xz=rot(.32)*c.xz;
  float bb=length(p.xz)-6.2; if(bb>2.){ hit(D,bb,1.);} else {
  /* arcade plinth */
  float pl=octa(c-vec3(0,.65,0),4.1,.65); vec3 q=fold8(c); float ar=arch(vec2(mod(q.z+.35,.7)-.35,p.y-.12),.23,.5); pl=max(pl,-max(ar,3.75-q.x)); hit(D,pl,1.);
  hit(D,octa(c-vec3(0,1.33,0),4.2,.05)-.01,2.);
  /* central tent tower */
  hit(D,octa(c-vec3(0,2.9,0),1.15,1.7),1.); hit(D,octa(c-vec3(0,4.6,0),1.25,.05)-.01,2.);
  { vec3 g=fold8(c); for(int i=0;i<3;i++){ float k=float(i); vec2 a=vec2(g.z,p.y-4.62-k*.28); float s=arch(a,.33-.05*k,.04); hit(D,max(max(s,-(s+.07)+step(g.x,.98-k*.16)*9.*0.),abs(g.x-(1.03-.16*k))-.1),i==1?1.:2.); } }
  { float y=p.y-5.1,t=clamp(y/3.1,0.,1.),r=mix(.88,.2,t); vec2 a=abs(c.xz); float o=max(max(a.x,a.y),(a.x+a.y)*.7071)-r; hit(D,max(o*.93,max(-y,y-3.1)),5.); 
    hit(D,octa(c-vec3(0,8.2,0),.27,.05),2.); hit(D,cyl(c-vec3(0,8.42,0),.17,.2),1.); hit(D,onion(c-vec3(0,8.6,0),.3,0.,8.),3.);
    vec3 k=c-vec3(0,9.3,0); hit(D,min(box(k-vec3(0,.2,0),vec3(.014,.22,.014)),box(k-vec3(0,.24,0),vec3(.1,.012,.012))),3.); }
  /* four large and four small chapels */
  for(int i=0;i<8;i++){ float a=float(i)*PI/4.; bool big=(i&1)==0; vec2 o=vec2(cos(a),sin(a))*(big?2.75:2.35); vec3 q=c-vec3(o.x,1.35,o.y);
    float s=float(i); tower(D,q,big?.74:.52,big?2.5+.35*sin(s*2.1):1.45+.2*sin(s*3.),big?.82:.56,big?(i==2?7.:i==4?0.:-6.):(i==1?5.:0.),i==2?14.:i==4?20.:i==6?12.:i==0?16.:12.,10.+s); }
  }
  /* Kremlin wall and tower far behind */
  { vec3 w=p-vec3(-13,0,-13); w.xz=rot(-.35)*w.xz; float x=mod(w.x+.3,.6)-.3; hit(D,box(w-vec3(0,1.2,0),vec3(16,1.2,.4)),6.); float me=max(box(vec3(x,w.y-2.65,w.z),vec3(.17,.3,.16)),abs(w.x)-16.); hit(D,me*.8,6.);
    vec3 t=w-vec3(5.6,0,0); hit(D,box(t-vec3(0,2.6,0),vec3(1.2,2.6,1.2)),6.); hit(D,box(t-vec3(0,6.1,0),vec3(.8,1.,.8)),6.); hit(D,box(t-vec3(0,5.25,0),vec3(1.3,.1,1.3)),2.);
    float y=t.y-7.1,r=mix(.8,.05,clamp(y/3.4,0.,1.)); hit(D,max((max(abs(t.x),abs(t.z))-r)*.9,max(-y,y-3.4)),7.); hit(D,length(t-vec3(0,10.75,0))-.17,8.);
    hit(D,max(length(t.xy-vec2(0,6.1))-.55,abs(t.z-.8)-.04),9.); }
  return D*.92;
}
vec3 dome(float id,vec3 p){
  int i=int(id-10.+.5); vec3 c=p; c.xz=rot(.32)*c.xz; float a0=float(i)*PI/4.; bool big=(i&1)==0; vec2 o=vec2(cos(a0),sin(a0))*(big?2.75:2.35); vec3 q=c-vec3(o.x,0,o.y);
  float r=big?.74:.52,h=big?2.5+.35*sin(float(i)*2.1):1.45+.2*sin(float(i)*3.),dr=big?.82:.56; float y=(q.y-1.35-h-r*1.2)/(dr*2.35);
  float n=i==2?14.:i==4?20.:i==6?12.:i==0?16.:12., tw=big?(i==2?7.:i==4?0.:-6.):(i==1?5.:0.); float a=atan(q.z,q.x)*n+y*tw; float s=smoothstep(-.25,.25,sin(a*.5+.0));
  vec3 A=vec3(.50,.035,.025),B=vec3(.72,.66,.52); if(i==0){A=vec3(.02,.13,.09);B=vec3(.62,.38,.07);} if(i==2){A=vec3(.02,.06,.24);B=vec3(.75,.72,.66);} if(i==4){A=vec3(.45,.03,.03);B=vec3(.03,.17,.12);} if(i==1||i==5){A=vec3(.03,.16,.13);B=vec3(.65,.42,.1);} 
  return mix(A,B,s);
}
Mat material(vec3 p,vec3 n,float t){
  map(p); float m=mid; Mat r=Mat(vec3(.5),vec3(0),1.,.0);
  float dirt=fbm3(p*3.);
  if(m<.5){ float tr=smoothstep(.45,.62,fbm(p.xz*1.3)); r.a=mix(vec3(.78,.82,.88),vec3(.16,.15,.16),tr*.75); r.rough=mix(1.,.25,tr); r.spec=.02; return r; }
  if(m<1.5||m==6.){ vec3 c=p; c.xz=rot(.32)*c.xz; float u=abs(n.y)>.7?c.x:atan(c.z,c.x)*6.+c.x+c.z; vec2 b=vec2(u*7.,p.y*17.); b.x+=.5*step(1.,mod(b.y,2.)); vec2 f=abs(fract(b)-.5); float mor=smoothstep(.40,.47,max(f.x*.98,f.y)); 
    r.a=mix(vec3(.36,.075,.045)*(.6+.7*h1(floor(b))),vec3(.42,.36,.3),mor*.5)*(.55+.75*dirt); if(m==6.) r.a*=.8; }
  else if(m<2.5) r.a=vec3(.68,.6,.5)*(.55+.7*dirt);
  else if(m<3.5||m==8.){ r.a=vec3(1.,.68,.25); r.spec=.75; r.rough=.33; if(m==8.) r.e=vec3(6.,.35,.15); }
  else if(m<4.5) r.e=vec3(2.6,1.25,.4);
  else if(m<5.5){ float z=sin(p.y*22.)*.5+.5; r.a=mix(vec3(.36,.07,.045),vec3(.62,.52,.4),smoothstep(.7,.9,z))*(.6+.6*dirt); }
  else if(m==7.) r.a=vec3(.03,.11,.08);
  else if(m==9.) r.e=vec3(1.6,1.2,.7);
  else { r.a=dome(m,p)*(.65+.6*dirt); r.rough=.42; r.spec=.045; }
  /* snow settles on whatever faces the sky */
  float sn=smoothstep(.42,.72,n.y+.35*(fbm3(p*5.)-.5)); r.a=mix(r.a,vec3(.8,.85,.92),sn); if(sn>.5){ r.rough=1.; r.spec=0.; }
  return r;
}
vec3 lamps(vec3 p,vec3 n){ /* floodlights around the plinth, sampled one at a time */
  int i=int(rnd()*7.); vec3 l; vec3 c=vec3(1.,.55,.22)*15.;
  if(i==0) l=vec3(-5.6,.4,4.6); else if(i==1) l=vec3(-.8,.35,6.4); else if(i==2) l=vec3(4.8,.4,5.); else if(i==3) l=vec3(-6.4,.5,-1.); else if(i==4){ l=vec3(-7.6,3.1,7.2); c=vec3(1.,.62,.3)*9.; } else if(i==5){ l=vec3(5.8,3.1,8.6); c=vec3(1.,.62,.3)*9.; } else { l=vec3(-9.,.6,-9.); c=vec3(1.,.5,.2)*20.; }
  l+=ball()*.18; vec3 v=l-p; float d2=dot(v,v),d=sqrt(d2); v/=d; float k=dot(n,n)<.1?.35:max(dot(n,v),0.); if(k<=0.) return vec3(0);
  if(march(p,v,d-.2,70)>0.) return vec3(0); return min(c*2.6*k/(d2+.5),vec3(dot(n,n)<.1?1.2:9.));
}
vec3 sky(vec3 d,int b){ float y=max(d.y,0.); vec3 c=mix(vec3(.30,.20,.20),vec3(.035,.075,.17),smoothstep(0.,.3,y)); c=mix(c,vec3(.012,.026,.07),smoothstep(.2,.8,y));
  float cl=smoothstep(.42,.8,fbm(d.xz/(d.y+.18)*1.4+3.)); c=mix(c,c*1.7+vec3(.03,.018,.014),cl*.9); return c*.46; }
vec3 foreground(vec2 uv){ /* snowfall through three focal distances */
  float s=0.; for(int k=1;k<5;k++){ float z=float(k),sc=5.+z*5.5; vec2 q=uv*sc+vec2(z*3.7,z*9.1); q.x+=q.y*.18; vec2 i=floor(q); vec2 o=h2(i+z*17.); float r=(k==0?.13:.055)*(.5+o.x); float d=length((fract(q)-.2-.6*o)*vec2(1.,.82));
    s+=smoothstep(r,r*(k==0?.72:.2),d)*step(k==0?.93:.55,h1(i+z*5.3))*(k==0?.07:.22); }
  return s*vec3(.95,.8,.68);
}
