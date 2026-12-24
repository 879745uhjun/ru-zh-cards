/* Birch grove, October, a low sun through morning mist. */
#define FAR 42.
#define FOG_ALBEDO .97
#define SUN normalize(vec3(.30,.34,-1.))
#define SUN_SOFT .02
#define SUN_COL vec3(3.4,2.0,.85)
#define BOUNCES 3
#define STEPS 170
#define EMIT_BOUNCE 1.
#define CAM vec3(.35,1.15,8.)
#define CAM_AT vec3(.9,2.15,-6)
#define LENS 1.15
#define APERTURE .028
#define FOCUS 9.
float fogDensity(vec3 o,vec3 d){ return .022; }
float mid; void hit(inout float d,float x,float m){ if(x<d){ d=x; mid=m; } }
float path(float z){ return .8+1.1*sin(z*.16+.4)+.03*z; }
float ground(vec2 p){ float w=abs(p.x-path(p.y)); return .55*fbm(p*.16+3.)+.16*fbm(p*.9)-.12+.22*smoothstep(.5,2.4,w)+.03*smoothstep(8.,30.,-p.y)*(-p.y-8.); }
/* trunks on a jittered grid; the path stays clear */
vec4 tree(vec2 c){ vec2 j=h2(c); vec2 q=(c+.5+(j-.5)*.72)*2.3; float ok=step(1.15,abs(q.x-path(q.y)))*step(.17,h1(c+9.1))*step(q.y,5.2); return vec4(q,.075+.075*j.x*j.x+.03*j.y,ok); }
float map(vec3 p){
  float g=ground(p.xz); float lf=.018*n2(p.xz*17.)+.012*n2(p.xz*39.); float D=(p.y-g-lf)*.7; mid=0.;
  vec2 c=floor(p.xz/2.3-.5); float best=1e3; vec4 bt=vec4(0); vec2 bk=vec2(0);
  for(int y=0;y<2;y++)for(int x=0;x<2;x++){ vec2 i=c+vec2(x,y); vec4 t=tree(i); if(t.w<.5) continue; vec2 k=h2(i+31.)-.5; float hh=p.y; vec2 q=p.xz-t.xy-k*hh*.13-vec2(sin(hh*.7+k.x*9.),cos(hh*.6+k.y*9.))*.055; float gy=ground(t.xy);
    float r=t.z*(1.-.045*hh)*(1.+.75*exp(-(hh-gy)*5.)); float a=atan(q.y,q.x); float l=length(q); if(l-r<.12) r+=.006*sin(hh*31.+3.*n2(vec2(a*3.,hh*7.)))*n2(vec2(a*2.,hh*5.))+.012*smoothstep(.72,.9,n2(vec2(a*1.6+k.x*40.,hh*3.2))); hit(D,(l-r)*.8,1.); if(l<best){ best=l; bt=t; bk=k; }
  }
    /* branches */
    if(best<2.2&&p.y>1.8) for(int b=0;b<4;b++){ float fb=float(b); float by=2.5+fb*.75+bk.x*1.2; float an=fb*2.4+bk.y*12.; vec3 o=vec3(bt.xy+bk*by*.13,by).xzy; vec3 v=normalize(vec3(cos(an),.85,sin(an))); vec3 w=p-o; float h=clamp(dot(w,v),0.,1.7); w-=v*h; w.y+=.12*h*h*.3; hit(D,(length(w)-.024*(1.-h*.5)-.002)*.8,1.); }
  /* foliage: leaf-sized cells carved from drifting crowns */
  if(p.y>1.9){ float cr=fbm3(p*vec3(.55,.62,.55)+4.); float lim=mix(.62,.41,smoothstep(2.,5.5,p.y)); float dc=(lim-cr)*1.4; if(dc>.25) hit(D,dc*.7,2.); else {
      /* one leaf per cell, kept inside it, so a step never needs the neighbours */
      vec3 q=p*7.,i=floor(q),f=q-i-.5; float d=.5-max(abs(f.x),max(abs(f.y),abs(f.z)))+.04; float e=h1(i);
      if(e<.5){ vec3 k=vec3(h1(i+3.3),h1(i+7.7),h1(i+1.9)); vec3 w=f-.22*(k-.5); w.xy=rot(e*40.)*w.xy; w.yz=rot(k.y*9.)*w.yz; d=min(d,(length(w*vec3(1.,1.6,6.))-.36)*.3); }
      hit(D,max(d/7.,dc*.7),2.); } }
  /* fallen leaves standing proud of the litter */
  { float h=p.y-g; if(h<.12&&length(p.xz-CAM.xz)<13.){ vec2 q=p.xz*9.,i=floor(q); float e=h1(i); if(e>.45){ vec2 o=h2(i+5.); vec3 w=vec3(fract(q)-.3-.4*o,(h-.02-.02*e)*9.).xzy; w.xy=rot((o.x-.5)*1.6)*w.xy; w.yz=rot((o.y-.5)*1.6)*w.yz; hit(D,(length(w*vec3(1.,6.,1.6))-.36)/9.*.17,3.); } } }
  return D;
}
Mat material(vec3 p,vec3 n,float t){
  map(p); float m=mid; Mat r=Mat(vec3(.5),vec3(0),1.,0.);
  if(m<.5){ float w=abs(p.x-path(p.z)); float f=fbm(p.xz*7.); r.a=mix(vec3(.17,.10,.05),vec3(.42,.20,.045),smoothstep(.35,.62,f)); r.a=mix(vec3(.15,.105,.07)*(.7+.6*f),r.a,smoothstep(.45,1.2,w+.5*n2(p.xz*2.))); r.a=mix(r.a,vec3(.10,.13,.03),.55*smoothstep(.55,.72,fbm(p.xz*.8+8.))*smoothstep(.8,1.6,w)); }
  else if(m<1.5){ vec2 c=floor(p.xz/2.3); float u=atan(fract(p.z*.43)-.5,fract(p.x*.43)-.5); float a=n2(vec2((p.x+p.z)*5.,p.y*24.)),b=n2(vec2((p.x-p.z)*2.3+c.x,p.y*3.3)); float dash=smoothstep(.70,.80,a)*.85,knot=smoothstep(.70,.80,b); float base=smoothstep(.75,.1,p.y-ground(p.xz)-.3*n2(vec2(p.x*9.,p.y*5.)));
    r.a=mix(vec3(.74,.69,.60)*(.72+.4*fbm3(p*6.)),vec3(.035,.028,.024),clamp(dash+knot+base*.85,0.,1.)); if(p.y>4.6) r.a*=.6; }
  else if(m<2.5){ float k=h1(floor(p*7.)); r.a=mix(vec3(.80,.42,.045),vec3(.85,.60,.10),k); if(k>.86) r.a=vec3(.62,.17,.03); r.rough=2.; }
  else { float k=h1(floor(p.xz*9.)); r.a=k>.8?vec3(.45,.10,.03):mix(vec3(.62,.30,.04),vec3(.78,.50,.09),fract(k*7.)); }
  return r;
}
vec3 lamps(vec3 p,vec3 n){ return vec3(0); }
vec3 sky(vec3 d,int b){ float y=max(d.y,0.),mu=max(dot(d,SUN),0.); vec3 c=mix(vec3(.62,.50,.36),vec3(.26,.36,.46),smoothstep(0.,.5,y)); c+=vec3(1.4,.85,.4)*pow(mu,12.)*.6; if(b==0) c+=vec3(18,12,6)*smoothstep(.9992,.9997,dot(d,SUN)); return c; }
vec3 foreground(vec2 uv){ return vec3(0); }
