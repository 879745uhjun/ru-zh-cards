#version 300 es
precision highp float; uniform sampler2D T; uniform vec2 R; uniform float EXP,BLOOM; out vec4 O;
vec3 px(vec2 p){ vec4 c=texelFetch(T,ivec2(clamp(p,vec2(0),R-1.)),0); return c.rgb; }
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){
  vec2 p=gl_FragCoord.xy; vec3 c=px(p);
  /* firefly clamp against neighbours */
  vec3 mx=vec3(0); for(int y=-1;y<2;y++)for(int x=-1;x<2;x++) if(x!=0||y!=0) mx=max(mx,px(p+vec2(x,y))); c=min(c,mx*1.15);
  /* lens bloom */
  vec3 bl=vec3(0); float w=0.; for(int i=1;i<96;i++){ float a=float(i)*2.39996,r=sqrt(float(i))*R.y*.0095; float k=exp(-float(i)*.028); bl+=max(px(p+vec2(cos(a),sin(a))*r)-.35,0.)*k; w+=k; }
  c=(c+bl/w*.5*BLOOM)*EXP;
  vec2 v=(p/R-.5); c*=1.-dot(v,v)*.75*BLOOM;
  c=aces(c*1.05); float l=dot(c,vec3(.3,.6,.1)); c=mix(vec3(l),c,1.06); c+=vec3(-.012,.002,.02)*(1.-l)*(1.-l)+vec3(.016,.004,-.014)*l;
  c=pow(max(c,0.),vec3(1./2.2)); c+=(h(p)-.5)*.022; float al=texelFetch(T,ivec2(p),0).a; O=vec4(clamp(c,0.,1.)*al,al);
}
