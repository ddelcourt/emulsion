import { G, st } from './state.js';
import { PRESETS, MODES, CURVE_OPS, filterOp, stopsOf } from './presets.js';

const VS=`attribute vec2 aP;varying vec2 vUv;uniform float uFlip;void main(){vUv=aP*.5+.5;gl_Position=vec4(aP.x,aP.y*uFlip,0.,1.);}`;
const FS=`precision highp float;
varying vec2 vUv;
uniform sampler2D uImg,uCurve;
uniform vec2 uOrigin,uScale,uFull;
uniform int uN;uniform mat3 uM[6];uniform vec3 uO[6];
uniform int uLT[2],uLM[2],uLN[2];uniform float uLA[2];uniform vec4 uLG[2];
uniform vec4 uCol[8];uniform float uPos[8];
uniform float uAmt,uExp,uCon,uSat,uWarm,uTint,uFade,uVig,uGrain,uGrainPx;
float lum(vec3 c){return dot(c,vec3(.3,.59,.11));}
vec3 clipC(vec3 c){float l=lum(c),n=min(c.r,min(c.g,c.b)),x=max(c.r,max(c.g,c.b));
 if(n<0.)c=l+(c-l)*l/max(l-n,1e-5);if(x>1.)c=l+(c-l)*(1.-l)/max(x-l,1e-5);return c;}
vec3 setLum(vec3 c,float l){return clipC(c+(l-lum(c)));}
vec3 setSat(vec3 c,float s){float x=max(c.r,max(c.g,c.b)),n=min(c.r,min(c.g,c.b));return x>n?(c-n)*s/(x-n):vec3(0.);}
float sat(vec3 c){return max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));}
float dodge(float b,float s){return b<=0.?0.:(s>=1.?1.:min(1.,b/(1.-s)));}
float burn(float b,float s){return b>=1.?1.:(s<=0.?0.:1.-min(1.,(1.-b)/s));}
float soft(float b,float s){float d=b<=.25?((16.*b-12.)*b+4.)*b:sqrt(b);return s<=.5?b-(1.-2.*s)*b*(1.-b):b+(2.*s-1.)*(d-b);}
float hard(float b,float s){return s<=.5?2.*b*s:1.-2.*(1.-b)*(1.-s);}
vec3 blend(int m,vec3 b,vec3 s){
 if(m==1)return b*s;
 if(m==2)return b+s-b*s;
 if(m==3)return vec3(hard(s.r,b.r),hard(s.g,b.g),hard(s.b,b.b));
 if(m==4)return min(b,s);
 if(m==5)return max(b,s);
 if(m==6)return vec3(dodge(b.r,s.r),dodge(b.g,s.g),dodge(b.b,s.b));
 if(m==7)return vec3(burn(b.r,s.r),burn(b.g,s.g),burn(b.b,s.b));
 if(m==8)return vec3(soft(b.r,s.r),soft(b.g,s.g),soft(b.b,s.b));
 if(m==9)return b+s-2.*b*s;
 if(m==10)return setLum(setSat(s,sat(b)),lum(b));
 if(m==11)return setLum(s,lum(b));
 return s;}
void main(){
 vec4 src=texture2D(uImg,vUv);
 vec2 p=uOrigin+vUv*uScale;
 vec3 c=src.rgb;
 for(int L=0;L<2;L++){
  if(uLT[L]>=0){
   float t=0.;
   if(uLT[L]==1)t=p.x*uLG[L].x+p.y*uLG[L].y;
   else if(uLT[L]==2)t=length((p-uLG[L].xy)*uFull)/uLG[L].z;
   vec4 g=uCol[L*4];
   for(int i=1;i<4;i++){
    if(i<uLN[L]){float a=uPos[L*4+i-1],b=uPos[L*4+i];
     if(t>a){float f=b>a?clamp((t-a)/(b-a),0.,1.):1.;g=mix(uCol[L*4+i-1],uCol[L*4+i],f);}}
   }
   float as=g.a*uLA[L];
   vec3 cs=g.a>1e-4?g.rgb/g.a:vec3(0.);
   c=mix(c,clamp(blend(uLM[L],c,cs),0.,1.),as);
  }
 }
 for(int i=0;i<6;i++){if(i<uN)c=clamp(uM[i]*c+uO[i],0.,1.);}
 c*=exp2(uExp);
 c=(c-.5)*(1.+uCon)+.5;
 c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.+uSat);
 c*=vec3(1.+.12*uWarm,1.-.08*uTint,1.-.12*uWarm);
 c=uFade*.16+c*(1.-uFade*.28);
 c=clamp(c,0.,1.);
 c=vec3(texture2D(uCurve,vec2(c.r*.99609375+.001953125,.5)).r,texture2D(uCurve,vec2(c.g*.99609375+.001953125,.5)).g,texture2D(uCurve,vec2(c.b*.99609375+.001953125,.5)).b);
 c=mix(src.rgb,c,uAmt);
 /* effects stage: not colour grading, so applied after the intensity blend and unaffected by it */
 float d=length((p-.5)*uFull)/(.5*length(uFull));
 c*=1.-uVig*.85*smoothstep(.3,1.05,d);
 if(uGrain>0.){vec2 q=floor(p*uFull/uGrainPx);float h=fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453);
  float l=dot(c,vec3(.299,.587,.114));c+=(h-.5)*uGrain*.22*(1.-abs(l-.5)*1.2);}
 c=clamp(c,0.,1.);
 gl_FragColor=vec4(c,src.a);
}`;

let prog, U = {}, quad;

export function initWebGL(canvas) {
  G.gl = canvas.getContext('webgl', {alpha:false,premultipliedAlpha:false,antialias:false,preserveDrawingBuffer:true});
  if (!G.gl) return false;
  const gl = G.gl;
  G.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o };
  prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW);
  const aP = gl.getAttribLocation(prog, 'aP'); gl.enableVertexAttribArray(aP); gl.vertexAttribPointer(aP, 2, gl.FLOAT, false, 0, 0);
  for (const n of ['uImg','uCurve','uOrigin','uScale','uFull','uN','uM','uO','uLT','uLM','uLN','uLA','uLG','uCol','uPos','uAmt','uExp','uCon','uSat','uWarm','uTint','uFade','uVig','uGrain','uGrainPx','uFlip']) U[n] = gl.getUniformLocation(prog, n);
  gl.uniform1i(U.uImg, 0); gl.uniform1i(U.uCurve, 1);
  const lut = new Uint8Array(256*4); for (let i = 0; i < 256; i++) { lut[i*4] = lut[i*4+1] = lut[i*4+2] = i; lut[i*4+3] = 255; }
  G.curveTex = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, G.curveTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, lut); texParams(gl.LINEAR);
  G.idTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, G.idTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, lut); texParams(gl.LINEAR);
  gl.activeTexture(gl.TEXTURE0);
  return true;
}

export function texParams(f) {
  const gl = G.gl;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

export function upload(tex, src, f) {
  const gl = G.gl;
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); texParams(f); return tex;
}

/* set preset + adjustment uniforms.
   forSeed=false (default, normal render):
     • CURVE_OPS (brightness/contrast/sepia/grayscale) are skipped — they live in the LUT.
     • Solid-fill layers are skipped — they are baked into the LUT seed.
     • Gradient layers and hue-rotate/saturate still run in the shader.
   forSeed=true (grey-ramp seed analysis):
     • ALL matrix ops run so every tonal op is captured.
     • ONLY solid-fill layers run (position-independent, can be baked).
     • Gradient layers are skipped (spatial, stay shader-only). */
export function setUniforms(pi, amt, adj, forSeed=false, colorOnly=false) {
  const gl = G.gl;
  const P = PRESETS[pi];
  const ops = (forSeed ? P.f : P.f.filter(([fn]) => !CURVE_OPS.has(fn))).map(filterOp);
  const M = new Float32Array(54), O = new Float32Array(18);
  ops.forEach((op, i) => { const m = op.m; /* row-major → column-major */ M.set([m[0],m[3],m[6],m[1],m[4],m[7],m[2],m[5],m[8]], i*9); O.set(op.o, i*3); });
  gl.uniform1i(U.uN, ops.length); gl.uniformMatrix3fv(U.uM, false, M); gl.uniform3fv(U.uO, O);
  const LT = [-1,-1], LM = [0,0], LN = [0,0], LA = [0,0], LG = new Float32Array(8), Col = new Float32Array(32), Pos = new Float32Array(8);
  [0,1].forEach(k => { const l = P.L[k]; if (!l) return;
    const isSolid = l.fill.type === 'solid';
    if (colorOnly) return;            /* LUT export: spatial gradient layers cannot be represented */
    if (!forSeed && isSolid) return;  /* normal render: solid fills are in the LUT */
    if (forSeed && !isSolid) return;  /* seed analysis: skip gradient fills (spatial-only) */
    const f = l.fill, s = stopsOf(f);
    LT[k] = f.type === 'solid' ? 0 : f.type === 'linear' ? 1 : 2; LM[k] = MODES[l.m]; LA[k] = l.o ?? 1; LN[k] = s.length;
    s.forEach((x, i) => { Col.set(x.c, (k*4+i)*4); Pos[k*4+i] = x.p; });
    if (f.type === 'linear') LG.set(f.dir === 'right' ? [1,0,0,0] : [0,1,0,0], k*4);
    if (f.type === 'radial') { const [cx,cy] = f.at, px = cx*G.W, py = cy*G.H; const R = Math.max(Math.hypot(px,py), Math.hypot(G.W-px,py), Math.hypot(px,G.H-py), Math.hypot(G.W-px,G.H-py)); LG.set([cx,cy,R,0], k*4); }
  });
  gl.uniform1iv(U.uLT, LT); gl.uniform1iv(U.uLM, LM); gl.uniform1iv(U.uLN, LN); gl.uniform1fv(U.uLA, LA); gl.uniform4fv(U.uLG, LG); gl.uniform4fv(U.uCol, Col); gl.uniform1fv(U.uPos, Pos);
  gl.uniform1f(U.uAmt, amt/100);
  gl.uniform1f(U.uExp, adj.exp/100); gl.uniform1f(U.uCon, adj.con/100*(adj.con < 0 ? .8 : 1)); gl.uniform1f(U.uSat, adj.sat/100);
  gl.uniform1f(U.uWarm, adj.warm/100); gl.uniform1f(U.uTint, adj.tint/100); gl.uniform1f(U.uFade, adj.fade/100);
  gl.uniform1f(U.uVig, adj.vig/100); gl.uniform1f(U.uGrain, adj.grain/100); gl.uniform1f(U.uGrainPx, Math.max(1, Math.max(G.W, G.H)/1400));
  gl.uniform2f(U.uFull, G.W, G.H);
}

export function draw(tex, w, h, fbo, origin=[0,0], scale=[1,1], lutTex=G.curveTex) {
  const gl = G.gl;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, w, h);
  gl.uniform1f(U.uFlip, fbo ? 1 : -1); gl.uniform2fv(U.uOrigin, origin); gl.uniform2fv(U.uScale, scale);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, lutTex);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}

export function makeFbo(w, h) {
  const gl = G.gl;
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); texParams(gl.NEAREST);
  const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return { f, t };
}
