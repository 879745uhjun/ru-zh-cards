/* Six stops on the Trans-Siberian, seen from the track. STOP picks place, season and hour. */
#define FAR 620.
#define FOG_ALBEDO .97
#define BOUNCES 3
#define STEPS 300
#define EMIT_BOUNCE 1.
#define CAM vec3(0,2.6,0)
#define CAM_AT vec3(0,TILT,-30)
#define LENS 2.7
#define APERTURE .03
#define FOCUS 60.
#define CLEAR (STOP==0?.152:STOP==1?.36:.324)
#if STOP==0   /* Moscow, night */
#define SUN normalize(vec3(-.5,.5,.3))
#define SUN_COL vec3(.05,.07,.12)
#define HAZE .0022
#define TILT 6.2
#elif STOP==1 /* Yekaterinburg, dawn in the Urals */
#define SUN normalize(vec3(-.42,.085,-1.))
#define SUN_COL vec3(1.05,.52,.27)
#define HAZE .0030
#define TILT 6.0
#elif STOP==2 /* Novosibirsk, snow in the air */
#define SUN normalize(vec3(.3,.6,.4))
#define SUN_COL vec3(.22,.25,.3)
#define HAZE .0075
#define TILT 6.0
#elif STOP==3 /* Irkutsk, taiga at sunset */
#define SUN normalize(vec3(.46,.055,-1.))
#define SUN_COL vec3(1.5,.56,.18)
#define HAZE .0030
#define TILT 6.0
#elif STOP==4 /* Slyudyanka, blue hour on Baikal */
#define SUN normalize(vec3(-.9,.16,-.35))
#define SUN_COL vec3(.95,.50,.46)
#define HAZE .0010
#define TILT 6.0
#else         /* Vladivostok, morning fog over the Golden Horn */
#define SUN normalize(vec3(.62,.13,-1.))
#define SUN_COL vec3(.80,.52,.33)
#define HAZE .0022
#define TILT 6.6
#endif
#define SUN_SOFT .015
float fogDensity(vec3 o,vec3 d){ return HAZE*mix(1.,.25,smoothstep(.0,.35,d.y)); }
float mid; void hit(inout float d,float x,float m){ if(x<d){ d=x; mid=m; } }
float ridge(vec2 p){ float a=.5,s=0.,w=1.; for(int i=0;i<6;i++){ float n=1.-abs(n2(p)*2.-1.); n*=n; s+=a*n*w; w=clamp(n*1.6,0.,1.); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.48; } return s; }
float shore(float x){ return -46.-9.*n2(vec2(x*.03,2.)); }
float land(vec2 p){
  float z=-p.y,h=.35*fbm(p*.13)+.05*fbm(p*1.3)-.2;
#if STOP==0
  h+=smoothstep(60.,200.,z)*3.*fbm(p*.012);
#elif STOP==1
  h+=smoothstep(30.,150.,z)*13.*fbm(p*.011+2.)+smoothstep(170.,420.,z)*95.*ridge(p*.0052+3.4)-smoothstep(20.,70.,z)*2.5;
#elif STOP==2
  h+=smoothstep(50.,200.,z)*7.*fbm(p*.01+7.);
#elif STOP==3
  h+=-2.2*smoothstep(13.,20.,z)*smoothstep(58.,44.,z)+smoothstep(50.,220.,z)*34.*fbm(p*.0085+11.)+smoothstep(220.,480.,z)*40.*fbm(p*.006+5.);
#elif STOP==4
  h+=-3.*smoothstep(14.,24.,z)+smoothstep(250.,430.,z)*108.*ridge(p*.0050+1.3)-smoothstep(200.,245.,z)*.3;
#else
  h+=-3.*smoothstep(13.,22.,z)+smoothstep(210.,330.,z)*36.*fbm(p*.010+21.)+smoothstep(80.,120.,p.x)*smoothstep(60.,130.,z)*22.*fbm(p*.02+3.);
#endif
  return h; }
float hash1(vec2 c){ return h1(c+STOPF); }
/* snow-laden conifers on a jittered grid */
float pines(vec3 p,float g,float cell,float dens,float zmin,float zmax,float S){
  if(-p.z<zmin-cell||-p.z>zmax||p.y>g+S*1.5) return max(2.*cell*.5,p.y-g-S*1.45);
  vec2 c=floor(p.xz/cell-.5); float D=cell; for(int y=0;y<2;y++)for(int x=0;x<2;x++){ vec2 i=c+vec2(x,y); vec2 j=h2(i+STOPF); vec2 q=(i+.5+(j-.5)*.7)*cell; if(h1(i+4.7)>dens*smoothstep(.36,.55,n2(q*.045+STOPF)+.12)||-q.y<zmin||(STOP<3&&abs(q.x-q.y*CLEAR)<5.5&&-q.y<92.)) continue;
    float H=S*(.65+.75*j.x*j.y+.25*j.x),gy=land(q),yy=p.y-gy,t=yy/H; vec2 w=p.xz-q; float l=length(w),a=atan(w.y,w.x); float lay=fract(t*(8.+5.*j.y)+.10*sin(a*5.+j.x*20.)); float r=H*.235*pow(clamp(1.-t,0.,1.),.85)*(.50+.55*(1.-lay)+.17*sin(a*9.+t*40.)*(1.-t)); if(t<.06) r=.05*H*.4; D=min(D,max((l-r)*.42,yy-H)); }
  return D; }
float bridge(vec3 p){ /* cable-stayed, seen three-quarter */
  p-=vec3(-26.,0,-150.); p.xz=rot(-.22)*p.xz; if(abs(p.z)>14.) return abs(p.z)-9.; float d=box(p-vec3(0,13.,0),vec3(170,.55,2.2)); vec3 q=vec3(abs(p.x)-44.,p.y,p.z); 
  { float t=clamp(q.y/50.,0.,1.); float z=mix(5.5,.5,smoothstep(.2,.95,t)); d=min(d,max(length(vec2(q.x,abs(q.z)-z))-mix(1.35,.85,t),max(q.y-52.,-q.y))*.9); }
  for(int k=0;k<9;k++){ float f=float(k)+1.; vec2 b=vec2(f*4.6,13.5),a=vec2(0.,49.-f*1.1); for(int s=0;s<2;s++){ vec2 e=vec2(s==0?b.x:-b.x,b.y); vec2 v=e-a,w=q.xy-a; float h=clamp(dot(w,v)/dot(v,v),0.,1.); float z=mix(.6,2.,h); d=min(d,length(vec3(w-v*h,abs(q.z)-z))-.075); } }
  float px=mod(p.x+22.,44.)-22.; d=min(d,max(box(vec3(px,p.y-6.,p.z),vec3(.9,6.5,1.8)),70.-abs(p.x))); return d; }
void city(inout float D,vec3 p,float cell,float z0,float z1,float hh,float dens){
  float z=-p.z; if(z<z0-6.||z>z1+6.||p.y>hh*2.6){ hit(D,max(max(z0-3.-z,z-z1-3.),max(p.y-hh*2.4,2.)),20.); return; }
  vec2 c=floor(p.xz/cell); float d=cell*.32; for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ vec2 i=c+vec2(x,y); vec2 j=h2(i+STOPF); vec2 q=(i+.5)*cell; if(-q.y<z0||-q.y>z1||h1(i+1.7)>dens) continue; float H=hh*(.35+1.6*pow(j.x,3.)); vec3 w=p-vec3(q.x,H*.5,q.y); float b=box(w,vec3(cell*(.26+.15*j.y),H*.5+1.,cell*(.24+.16*j.x))); b=min(b,box(w-vec3(0,H*.5+.4,0),vec3(cell*.1,.8,cell*.1))); d=min(d,b); }
  hit(D,d,20.); }
/* one of the Seven Sisters */
void sister(inout float D,vec3 p,float s){ p/=s; float b=box(p-vec3(0,14,0),vec3(16,16,6)); if(b>4.){ hit(D,b*s,21.); return; } vec3 q=vec3(abs(p.x),p.yz); float d=box(q-vec3(0,8.5,0),vec3(3.1,8.5,2.8)); d=min(d,box(q-vec3(5.,4.2,0),vec3(2.4,4.2,2.2))); d=min(d,box(q-vec3(9.6,2.5,0),vec3(2.6,2.5,2.))); d=min(d,box(p-vec3(0,18.6,0),vec3(2.,1.8,1.9))); d=min(d,box(p-vec3(0,21.2,0),vec3(1.25,1.,1.2)));
  float y=p.y-22.,r=mix(.95,.03,pow(clamp(y/8.,0.,1.),.6)); d=min(d,max((length(p.xz)-r)*.9,max(-y,y-8.))); d=min(d,max(length(vec3(q.x-2.6,p.y-17.6,abs(p.z)-2.3))-.55,17.-p.y)); d=min(d,cyl(vec3(q.x-6.6,p.y-9.3,abs(p.z)-1.6),.28,1.1)); hit(D,d*s,21.); hit(D,(length(p-vec3(0,30.2,0))-.32)*s,22.); }
void opera(inout float D,vec3 p){ float b=length(p.xz)-30.; if(b>6.){ hit(D,b,23.); return; } hit(D,box(p-vec3(0,4.5,0),vec3(19,4.5,14)),23.); hit(D,box(p-vec3(0,5.,15.5),vec3(11,5.,2.)),23.); float cx=mod(p.x+1.1,2.2)-1.1; hit(D,max(length(vec2(cx,p.z-19.))-.55,max(abs(p.y-4.6)-4.6,abs(p.x)-11.)),23.); hit(D,box(p-vec3(0,9.8,18.2),vec3(12,.7,1.7)),23.); hit(D,max((length((p-vec3(0,9,-1))*vec3(1,1.35,1))-16.)*.8,9.-p.y),24.); hit(D,cyl(p-vec3(0,21.,-1),1.6,.8),23.); }
void izba(inout float D,vec3 p,float s,float id){ p/=s; float b=box(p-vec3(0,2,0),vec3(4,3.2,3.4)); if(b>1.5){ hit(D,b*s,25.); return; } hit(D,(box(p-vec3(0,1.2,0),vec3(2.6,1.3,2.))-.05*abs(sin(p.y*13.)))*s*.8,25.); float r=dot(vec2(abs(p.z),p.y-4.1),normalize(vec2(1.,1.25))); hit(D,max(abs(r)-.09,max(abs(p.x)-3.,2.05-p.y))*s*.8,26.); hit(D,max(r,max(abs(p.x)-2.6,2.4-p.y))*s*.8,25.); hit(D,box(p-vec3(1.2,4.,-.4),vec3(.28,.7,.28))*s,27.); float wx=mod(p.x+.75,1.5)-.75; hit(D,max(box(vec3(wx,p.y-1.45,p.z-2.04),vec3(.27,.38,.03)),abs(p.x)-2.2)*s,28.); hit(D,max(box(vec3(abs(wx)-.42,p.y-1.45,p.z-2.05),vec3(.12,.42,.025)),abs(p.x)-2.4)*s,29.); }
float map(vec3 p){
  float g=land(p.xz); float D=(p.y-g)*(-p.z>170.?.42:.62); mid=0.;
#if STOP==3||STOP==4||STOP==5
  hit(D,p.y+1.15,1.);
#endif
#if STOP==0
  hit(D,pines(p,g,3.1,.75,13.,44.,4.2),2.); city(D,p-vec3(0,0,0),13.,110.,250.,15.,.72); sister(D,p-vec3(-52,0,-168),1.55); sister(D,p-vec3(74,0,-250),1.5); 
  { vec3 t=p-vec3(-14,0,-92); hit(D,box(t-vec3(0,7,0),vec3(2.7,7,2.7)),30.); hit(D,box(t-vec3(0,16,0),vec3(1.9,2.4,1.9)),30.); float y=t.y-18.4,r=mix(1.9,.08,clamp(y/8.,0.,1.)); hit(D,max((max(abs(t.x),abs(t.z))-r)*.9,max(-y,y-8.)),31.); hit(D,length(t-vec3(0,27,0))-.42,22.); hit(D,max(length(t.xy-vec2(0,16))-1.35,abs(t.z-1.92)-.05),32.); vec3 w=t; float x=mod(w.x+.7,1.4)-.7; hit(D,max(min(box(w-vec3(0,2.6,0),vec3(60,2.6,.7)),box(vec3(x,w.y-5.8,w.z),vec3(.4,.7,.5))),abs(w.x-8.)-34.),30.); }
#elif STOP==1
  hit(D,pines(p,g,3.3,.9,34.,150.,4.6),2.); city(D,p-vec3(38,2,0),12.,140.,190.,13.,.30);
  { vec3 c=p-vec3(-31,land(vec2(-31,-86)),-86); float b=length(c.xz)-12.; if(b>4.) hit(D,b,33.); else { hit(D,box(c-vec3(0,4,0),vec3(6.5,4.6,5)),33.); hit(D,cyl(c-vec3(0,10.5,0),2.6,2.6),33.); vec3 q=vec3(abs(c.x)-4.6,c.y,abs(c.z)-3.4); hit(D,cyl(q-vec3(0,9.6,0),1.1,1.5),33.); for(int i=0;i<2;i++){ vec3 o=i==0?c-vec3(0,13,0):q-vec3(0,11,0); float R=i==0?3.1:1.35,H=R*2.2,t=clamp(o.y/H,0.,1.); float rr=t<.3?sqrt(max(0.,1.-pow((.3-t)/.44,2.))):max(1.-smoothstep(0.,.86,(t-.3)/.7),.03); hit(D,max((length(o.xz)-rr*R)*.5,max(-o.y,o.y-H)),24.5); hit(D,min(box(o-vec3(0,H+R*.3,0),vec3(.09,R*.42,.09)),box(o-vec3(0,H+R*.42,0),vec3(R*.2,.08,.08))),24.5); } } }
#elif STOP==2
  hit(D,pines(p,g,3.4,.42,20.,80.,3.4),2.); city(D,p,14.,150.,230.,20.,.55); opera(D,p-vec3(-34,.5,-105));
#elif STOP==3
  hit(D,pines(p,g,3.6,.95,70.,170.,7.),2.);
  izba(D,p-vec3(-19,land(vec2(-19,-61))-.1,-61),1.7,0.); izba(D,p-vec3(-8.5,land(vec2(-8.5,-65))-.1,-65),1.5,1.); izba(D,p-vec3(-31,land(vec2(-31,-66))-.1,-66),1.6,2.); izba(D,p-vec3(17,land(vec2(17,-63))-.1,-63),1.6,3.);
#elif STOP==4
  hit(D,pines(p,g,2.7,.5,11.5,17.,3.8),2.);
#else
  hit(D,pines(p,g,3.,.45,11.5,15.5,3.4),2.); hit(D,bridge(p),34.); city(D,p-vec3(0,8,0),10.,235.,300.,12.,.6);
  { vec3 s=p-vec3(13,-1.2,-74); s.xz=rot(.25)*s.xz; float hull=max(box(s-vec3(0,.6,0),vec3(6.5-.0*s.y,1.5,1.2)),dot(vec2(s.x-5.2,-s.y),normalize(vec2(1.,.8)))-.3); hit(D,hull,35.); hit(D,box(s-vec3(-3,3.,0),vec3(1.7,1.2,.95)),36.); hit(D,box(s-vec3(-3.4,4.7,0),vec3(.9,.6,.7)),36.); hit(D,cyl(s-vec3(1.5,4.2,0),.07,2.6),35.); hit(D,cyl(s-vec3(-3.5,6.2,0),.06,1.2),35.); }
#endif
  return D; }
Mat material(vec3 p,vec3 n,float t){
  float g=land(p.xz); map(p); float m=mid; Mat r=Mat(vec3(.5),vec3(0),1.,0.); float f=fbm(p.xz*.9),z=-p.z;
  vec3 snow=vec3(.80,.84,.90);
#if STOP==0||STOP==2
  float lit=.42;
#elif STOP==1||STOP==4
  float lit=.30;
#else
  float lit=.12;
#endif
  if(m<.5){ r.a=snow;
    #if STOP==3
      r.a=mix(vec3(.23,.15,.06),vec3(.12,.12,.05),f)*(.6+.8*fbm(p.xz*5.)); if(z>60.) r.a=mix(vec3(.030,.045,.026),vec3(.16,.10,.02),smoothstep(.5,.7,fbm(p.xz*.10)))*(.5+1.*fbm(p.xz*1.7));
    #elif STOP==5
      r.a=mix(vec3(.10,.12,.05),vec3(.17,.14,.09),f)*(.6+.8*fbm(p.xz*5.)); if(z>60.) r.a=vec3(.045,.065,.04)*(.5+fbm(p.xz*1.2));
    #else
      if(z>170.){ float slope=n.y+.25*(fbm(p.xz*.12)-.5); r.a=mix(vec3(.075,.070,.078),snow,smoothstep(.50,.70,slope)); float tl=smoothstep(30.,14.,p.y+14.*fbm(p.xz*.05)); r.a=mix(r.a,vec3(.035,.045,.045)*(.6+fbm(p.xz*1.1)),tl*.88); } else r.a*=.75+.25*smoothstep(.2,.6,f);
    #endif
  }
  else if(m<1.5){ /* water, or Baikal's black ice */
    #if STOP==4
      float cr=1.-smoothstep(.0,.022,abs(n2(p.xz*.16+2.*n2(p.xz*.4))-.5)); float sn=smoothstep(.56,.66,fbm(p.xz*vec2(.045,.12)+5.)); r.a=mix(vec3(.018,.045,.06),vec3(.4,.55,.62),cr*.6); r.a=mix(r.a,snow,sn*.92); r.spec=mix(.05,0.,sn); r.rough=mix(.10,1.,sn);
    #else
      r.a=vec3(.012,.020,.022); r.spec=.03; r.rough=clamp(.12+z*.0012,.12,.35);
    #endif
  }
  else if(m<2.5){ r.a=mix(vec3(.022,.034,.022),vec3(.045,.055,.03),h1(floor(p.xz/3.)));
    #if STOP!=3&&STOP!=5
      r.a=mix(r.a,snow*.9,smoothstep(.15,.55,n.y+.5*(n3(p*4.)-.5)));
    #elif STOP==3
      if(h1(floor(p.xz/3.6))>.62) r.a=vec3(.24,.13,.022);
    #endif
  }
  else if(m<20.5||m==21.){ float u=abs(n.z)>.6?p.x:p.z; vec2 w=vec2(u/.95,p.y/1.25); vec2 fw=abs(fract(w)-.5); float on=step(1.-lit,h1(floor(w)+floor(p.xz/13.)*3.)); float k=step(fw.x,.27)*step(fw.y,.29)*step(abs(n.y),.5); r.a=(m==21.?vec3(.42,.37,.31):mix(vec3(.17,.17,.19),vec3(.27,.22,.19),h1(floor(p.xz/13.)))); r.a=mix(r.a,vec3(.03),k); r.e=k*on*mix(vec3(1.3,.70,.28),vec3(.75,.85,1.),step(.86,h1(floor(w)+9.)))*(STOP==0?1.1:STOP==2?.8:.55); if(m==21.) r.e+=vec3(1.,.55,.24)*.30*smoothstep(-.2,.9,n.z)*(.35+.65*exp(-fract(p.y/13.)*2.)); if(n.y>.7) r.a=snow*.8; }
  else if(m<22.5) r.e=vec3(5.,.35,.2);
  else if(m<23.5){ r.a=vec3(.52,.48,.42)*(.7+.4*f); r.e=vec3(1.,.58,.25)*.16*smoothstep(0.,1.,n.z)*exp(-p.y*.12)*3.; if(n.y>.6) r.a=snow; }
  else if(m<24.2){ r.a=mix(vec3(.34,.40,.42),snow,smoothstep(.45,.8,n.y)); float rb=abs(fract(atan(p.x+34.,p.z+106.)*12./3.1416)-.5); r.a*=.75+.25*smoothstep(.02,.08,rb); }
  else if(m<24.7){ r.a=vec3(1.,.64,.22); r.spec=.75; r.rough=.32; }
  else if(m<25.5) r.a=vec3(.17,.095,.05)*(.6+.8*fbm3(p*vec3(.6,6.,.6)));
  else if(m<26.5) r.a=vec3(.30,.27,.25);
  else if(m<27.5) r.a=vec3(.32,.12,.08);
  else if(m<28.5) r.e=vec3(1.1,.52,.17);
  else if(m<29.5) r.a=vec3(.12,.32,.42);
  else if(m<30.5){ r.a=vec3(.32,.075,.05); r.e=vec3(1.,.38,.14)*.38*max(n.z,0.)*exp(-abs(p.y-1.)*.10); if(n.y>.7) r.a=snow; }
  else if(m<31.5){ r.a=vec3(.03,.10,.075); r.e=vec3(.25,.4,.22)*.10*max(n.z,0.); }
  else if(m<32.5) r.e=vec3(2.4,1.8,1.05);
  else if(m<33.5){ r.a=vec3(.66,.60,.50); if(n.y>.7) r.a=snow; }
  else if(m<34.5){ r.a=vec3(.55,.54,.52); }
  else if(m<35.5) r.a=p.y<-.4?vec3(.32,.05,.035):vec3(.06,.08,.11);
  else { r.a=vec3(.62,.6,.56); vec2 fw=abs(fract(p.xy*vec2(1.3,1.1))-.5); if(max(fw.x,fw.y)<.24&&n.z>.5) r.e=vec3(1.4,.8,.35); }
  return r; }
vec3 lamps(vec3 p,vec3 n){ return vec3(0); }
float star(vec3 d){ vec3 q=d*170.; vec3 i=floor(q); float h=h1(i); return smoothstep(.42,.0,length(fract(q)-.5))*step(.9935,h)*(h-.9935)*150.; }
vec3 sky(vec3 d,int b){
  float y=max(d.y,0.),mu=max(dot(d,SUN),0.); vec3 lo,mi,hi; float cloud=.6; vec3 cl=vec3(1);
#if STOP==0
  lo=vec3(.30,.165,.10); mi=vec3(.070,.065,.095); hi=vec3(.012,.018,.040); cl=vec3(.13,.09,.08); cloud=.75;
#elif STOP==1
  lo=vec3(.66,.34,.24); mi=vec3(.30,.26,.36); hi=vec3(.07,.13,.28); cl=vec3(.72,.32,.26);
#elif STOP==2
  lo=vec3(.34,.35,.38); mi=vec3(.27,.30,.35); hi=vec3(.17,.20,.25); cl=vec3(.37,.38,.41); cloud=.8;
#elif STOP==3
  lo=vec3(.85,.30,.10); mi=vec3(.36,.16,.15); hi=vec3(.05,.065,.14); cl=vec3(.85,.24,.09); cloud=.85;
#elif STOP==4
  lo=vec3(.62,.36,.40); mi=vec3(.17,.23,.42); hi=vec3(.016,.040,.12); cl=vec3(.46,.28,.38); cloud=.35;
#else
  lo=vec3(.52,.40,.32); mi=vec3(.26,.31,.37); hi=vec3(.09,.16,.26); cl=vec3(.56,.42,.34);
#endif
  vec3 c=mix(lo,mi,smoothstep(0.,.12,y)); c=mix(c,hi,smoothstep(.07,.34,y)); vec2 q=d.xz/(d.y+.07); float k=fbm(q*vec2(.30,1.)+STOPF*3.1); k=smoothstep(.46,.80,k+.14*fbm(q*2.6)); c=mix(c,cl*(1.+1.5*pow(mu,6.)),k*cloud*smoothstep(.015,.09,y));
  c+=SUN_COL*(pow(mu,60.)*.28+pow(mu,420.)*1.1)*step(.5,SUN_COL.x);
#if STOP==1||STOP==3||STOP==5
  if(b==0) c+=vec3(9,5.2,2.2)*smoothstep(.99991,.99996,dot(d,SUN));
#endif
#if STOP==4||STOP==0
  if(b==0) c+=star(d)*(1.-k)*smoothstep(.05,.2,y)*(STOP==4?1.:.35);
#endif
  return c; }
vec3 foreground(vec2 uv){ return vec3(0); }
