#version 300 es
/* Non-local means in display space: averages pixels whose neighbourhoods look alike. */
precision highp float; uniform sampler2D T; uniform vec2 R; uniform float EXP,N; out vec4 O;
vec3 px(ivec2 p){ vec4 c=texelFetch(T,clamp(p,ivec2(0),ivec2(R)-1),0); return c.rgb/max(c.a,1.); }
vec3 tm(vec3 c){ return c/(1.+max(c.r,max(c.g,c.b))); }
void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec3 ref[25]; int k=0; for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++) ref[k++]=tm(px(p+ivec2(x,y)));
  vec3 s=vec3(0); float w=0.; for(int j=-6;j<=6;j++)for(int i=-6;i<=6;i++){ ivec2 q=p+ivec2(i,j); float d=0.; k=0; for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){ vec3 e=tm(px(q+ivec2(x,y)))-ref[k++]; d+=dot(e,e); } d/=75.; float g=exp(-max(d-2.*EXP*EXP,0.)/(.45*EXP*EXP)); vec3 c=tm(px(q)); s+=c*g; w+=g; }
  s/=w; O=vec4(s/max(1.-max(s.r,max(s.g,s.b)),.02),texelFetch(T,p,0).a/N); }
