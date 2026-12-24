float map(vec3 p);
float cover=1.; /* cut-out scenes clear this when the first ray misses */
/* a loop, so the driver inlines map() once instead of four times */
vec3 nrm(vec3 p,float e){ vec3 n=vec3(0); for(int i=min(S,0);i<4;i++){ vec3 k=vec3(((i+3)>>1)&1,(i>>1)&1,i&1)*2.-1.; n+=k*map(p+k*e); } return normalize(n); }
float march(vec3 o,vec3 d,float far,int steps){ float t=.002; for(int i=0;i<steps;i++){ float h=map(o+d*t);
#ifdef GLASS
    h=abs(h);
#endif
    if(h<.00035*(1.+t)) return t; t+=h; if(t>far) break; } return -1.; }
/* one path: direct key light, area lamps, homogeneous fog and up to four bounces */
vec3 trace(vec3 o,vec3 d){
  vec3 thr=vec3(1),L=vec3(0); bool inside=false;
  for(int b=0;b<BOUNCES;b++){
    float t=march(o,d,FAR,b==0?STEPS:70);
    float ts=-log(1.-rnd())/fogDensity(o,d);
    if(ts<(t<0.?FAR:t)){
      vec3 p=o+d*ts; thr*=FOG_ALBEDO;
      vec3 l=normalize(SUN+ball()*SUN_SOFT); float mu=dot(l,d),g=.72;
      float ph=mix(1.,(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5),.6);
      if(SUN_COL.x>0.&&march(p,l,FAR,90)<0.) L+=thr*SUN_COL*ph*.25;
      L+=thr*lamps(p,vec3(0));
      d=ball(); o=p; continue;
    }
    if(t<0.){
#ifdef CUTOUT
      if(b==0) cover=0.;
#endif
      L+=thr*sky(d,b); break; }
    vec3 p=o+d*t,n=nrm(p,.0006*(1.+t)); if(dot(n,d)>0.) n=-n;
    Mat m=material(p,n,t);
#ifdef GLASS
    if(m.rough>2.5){ /* clear dielectric: spec holds the index, albedo the tint per unit crossed */
      float eta=inside?m.spec:1./m.spec,cs=max(dot(n,-d),0.),r0=(m.spec-1.)/(m.spec+1.); r0*=r0; float fr=r0+(1.-r0)*pow(1.-cs,5.); vec3 rd=refract(d,n,eta);
      if(inside) thr*=pow(m.a,vec3(t*1.6)); if(dot(rd,rd)<.5||rnd()<fr){ d=reflect(d,n); o=p+n*.006; } else { d=rd; o=p-n*.006; inside=!inside; } continue; }
#endif
    L+=thr*m.e*(b==0?1.:EMIT_BOUNCE);
    float f=m.spec+(1.-m.spec)*pow(1.-max(dot(n,-d),0.),5.)*(1.-m.rough*.85);
    bool thin=m.rough>1.5; /* leaves pass light through */
    if(thin&&rnd()<.5) n=-n;
    vec3 q=p+n*(thin?.02:.003)*(1.+t*.3);
    if(!thin&&rnd()<f){ d=normalize(reflect(d,n)+ball()*m.rough*m.rough*.7); if(dot(d,n)<0.) break; if(m.spec>.4) thr*=m.a; o=q; continue; }
    vec3 l=normalize(SUN+ball()*SUN_SOFT); float nl=dot(n,l);
    if(SUN_COL.x>0.&&nl>0.&&march(q,l,FAR,90)<0.) L+=thr*m.a*SUN_COL*nl;
    L+=thr*m.a*lamps(q,n);
    thr*=m.a; d=cosDir(n); o=q;
    if(b>1){ float k=max(thr.x,max(thr.y,thr.z)); if(rnd()>k) break; thr/=k; }
  }
  return min(L,vec3(12));
}
void main(){
  sd=uint(gl_FragCoord.x)*1973u+uint(gl_FragCoord.y)*9277u+uint(S)*26699u+1u; rnd();
  vec2 uv=(gl_FragCoord.xy+vec2(rnd(),rnd())-.5*R)/R.y;
  vec3 f=normalize(CAM_AT-CAM),r=normalize(cross(f,vec3(0,1,0))),u=cross(r,f);
  vec3 d=normalize(f*LENS+r*uv.x+u*uv.y);
  float a=6.2831853*rnd(),q=sqrt(rnd())*APERTURE; vec3 off=(r*cos(a)+u*sin(a))*q;
  vec3 at=CAM+d*FOCUS/dot(d,f); vec3 o=CAM+off;
#ifdef ORTHO
  o=CAM+(r*uv.x+u*uv.y)*ORTHO; at=o+f;
#endif
#ifdef MOVING
  spin=rnd()*40.;
#endif
  vec3 c=trace(o,normalize(at-o)); c+=foreground(uv);
  O=vec4(any(isnan(c))?vec3(0):c,1)*cover;
}
