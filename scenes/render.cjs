/* node scenes/render.cjs <scene> <width> <samples> <out.webp>: path-traces a scene in local Chrome. */
const fs=require('fs'),path=require('path');
const {chromium}=require('playwright-core');
const [,,name,w='960',spp='64',out='/tmp/'+name+'.webp',ratio='2.142857',exposure='1']=process.argv;
const src=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
(async()=>{
  const b=await chromium.launch({executablePath:process.env.PW_EXECUTABLE,args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
  const p=await b.newPage(); p.setDefaultTimeout(0); p.on('console',m=>console.log(m.text()));
  const url=await p.evaluate(async({frag,W,H,N,grade,denoise,EXP,TILE,SIGMA,FMT,BLOOM})=>{
    const c=document.createElement('canvas'); c.width=W;c.height=H; const g=c.getContext('webgl2',{preserveDrawingBuffer:true});
    g.getExtension('EXT_color_buffer_float');g.getExtension('EXT_float_blend');
    const prog=f=>{const P=g.createProgram();for(const[t,s]of[[g.VERTEX_SHADER,'#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.;gl_Position=vec4(p,0,1);}'],[g.FRAGMENT_SHADER,f]]){const x=g.createShader(t);g.shaderSource(x,s);g.compileShader(x);if(!g.getShaderParameter(x,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(x));g.attachShader(P,x)}g.linkProgram(P);if(!g.getProgramParameter(P,g.LINK_STATUS))throw Error(g.getProgramInfoLog(P));return P};
    const A=prog(frag),B=prog(grade),D=prog(denoise),t=g.createTexture(),fb=g.createFramebuffer();
    g.bindTexture(g.TEXTURE_2D,t);g.texStorage2D(g.TEXTURE_2D,1,g.RGBA32F,W,H);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.NEAREST);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.NEAREST);
    g.bindFramebuffer(g.FRAMEBUFFER,fb);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,t,0);
    g.viewport(0,0,W,H);g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT);g.useProgram(A);g.uniform2f(g.getUniformLocation(A,'R'),W,H);
    g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE);g.enable(g.SCISSOR_TEST);const T=TILE,px=new Float32Array(4),t0=performance.now();
    for(let s=0;s<N;s++){g.uniform1i(g.getUniformLocation(A,'S'),s);for(let y=0;y<H;y+=T)for(let x=0;x<W;x+=T){g.scissor(x,y,T,T);g.drawArrays(g.TRIANGLES,0,3);if(TILE<200)g.readPixels(0,0,1,1,g.RGBA,g.FLOAT,px);else g.flush()}g.readPixels(0,0,1,1,g.RGBA,g.FLOAT,px)}
    g.disable(g.SCISSOR_TEST);g.disable(g.BLEND);
    const t2=g.createTexture();g.bindTexture(g.TEXTURE_2D,t2);g.texStorage2D(g.TEXTURE_2D,1,g.RGBA32F,W,H);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.NEAREST);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.NEAREST);
    g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,t2,0);g.bindTexture(g.TEXTURE_2D,t);g.useProgram(D);g.uniform2f(g.getUniformLocation(D,'R'),W,H);g.uniform1f(g.getUniformLocation(D,'EXP'),SIGMA/Math.sqrt(N));g.uniform1f(g.getUniformLocation(D,'N'),N);g.enable(g.SCISSOR_TEST);
    for(let y=0;y<H;y+=T)for(let x=0;x<W;x+=T){g.scissor(x,y,T,T);g.drawArrays(g.TRIANGLES,0,3);g.readPixels(x,y,1,1,g.RGBA,g.FLOAT,px)}g.disable(g.SCISSOR_TEST);g.bindTexture(g.TEXTURE_2D,t2);
    g.bindFramebuffer(g.FRAMEBUFFER,null);g.useProgram(B);g.uniform2f(g.getUniformLocation(B,'R'),W,H);g.uniform1f(g.getUniformLocation(B,'EXP'),EXP);g.uniform1f(g.getUniformLocation(B,'BLOOM'),BLOOM);g.drawArrays(g.TRIANGLES,0,3);
    await new Promise(r=>setTimeout(r,300));if(g.isContextLost())throw Error("context lost: use a smaller TILE");console.log(g.getParameter(g.VERSION),W+'x'+H,N+'spp',Math.round(performance.now()-t0)+'ms','glerr',g.getError());
    return c.toDataURL('image/'+FMT,.9)},{frag:src('common.glsl')+(process.env.DEFS||'').split(',').filter(Boolean).map(d=>'#define '+d.replace('=',' ')+'\n').join('')+src(name+'.glsl')+src('trace.glsl'),grade:src('grade.glsl'),denoise:src('denoise.glsl'),SIGMA:+(process.env.SIGMA||.3),W:+w,H:Math.round(w/ratio),N:+spp,EXP:+exposure,BLOOM:+(process.env.BLOOM||1),FMT:out.endsWith('.png')?'png':'webp',TILE:+(process.env.TILE||240)});
  fs.writeFileSync(out,Buffer.from(url.split(',')[1],'base64')); console.log(out,fs.statSync(out).size); await b.close();
})().catch(e=>{console.error(String(e).slice(0,1500));process.exit(1)});
