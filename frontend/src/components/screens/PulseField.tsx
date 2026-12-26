import { useEffect, useRef } from "react";
import { useReducedMotion } from "../../hooks/useReducedMotion";

// Each vertex has a stable position along a strand, depth and scatter.
const vertex = `#version 300 es
precision highp float;
uniform float t,intro,dpr;
out vec4 tint;
float hash(float n){
 uint h=floatBitsToUint(n+1.);
 h=(h^(h>>16u))*0x7feb352du;
 h=(h^(h>>15u))*0x846ca68bu;
 return float(h^(h>>16u))/4294967296.;
}
float peak(float x,float c,float w){float d=(x-c)/w;return exp(-d*d);}
void main(){
 float id=float(gl_VertexID);
 float a=hash(id+2.),b=hash(3.22*id+6.),c=hash(17.31*id),z=hash(13.55*id);
 float u=fract(a+t*(.013+.006*z)), x=u;
 float r=2.*b-1.;
 float size=1.+z*1.2;
 float v,alpha;
 vec3 color=vec3(.19,.67,1.);
 if(intro>.5){
  x=id/9000.;
  if(id>15000.){
   float cell=floor((id-15001.)/650.);
   x=(cell-.62+mix(.423,.57,fract((id-15001.)/650.)))/6.5;
  }
  float q=fract(6.5*x+.62);
  v=.37-.007*peak(q,.33,.035)+.025*peak(q,.421,.024)-.091*peak(q,.478,.018)+.068*peak(q,.512,.018)-.015*peak(q,.7,.052);
  v+=r*(.003+.032*pow(c,6.))+.003*sin(x*165.+t*2.);
  alpha=(.48+.91*z)*(.7+.3*pow(sin(x*13.-t*2.),4.))*smoothstep(.08,.21,abs(.5-x));
  color=vec3(.31,.68,1.);
  if(z>.83){size=9.+z*3.;alpha*=.066;}
  if(abs(v-.37)>.02&&z<=.83){size=2.+z;alpha*=1.27;}
  if(id>9000.&&id<15001.){
    x=.46-.5*pow(a,2.); v=.344+r*(.3+.25*a)*c;
    color=vec3(.26,.82,1.);
    x+=.025*sin(t*.82+z*12.)*a;
    v+=.035*sin(t+z*9.)*a;
    alpha=(1.-a)*(.12+pow(z,6.));
    size=1.1+z*2.1;
  }
  if(id>14100.&&id<15001.){x=a;v=b;size=.8+10.*pow(c,10.);alpha=.16*z;}
 }else{
  x=.334+u*.74;
  float y=.355+.135*sin(10.45*x-.93)+.019*sin(t*.64+x*21.);
  if(id>8200.)y=.517+.13*sin(8.4*x+4.4)+.015*cos(t*.7+x*31.);
  float band=.006+.009*pow(sin(x*14.+t*.31),2.);
  v=y+r*(band*(.3+z)+.075*pow(c,8.))+.012*sin(x*42.+z*4.+t*.55);
  alpha=smoothstep(.36,.47,x)*(.4+.98*pow(z,5.))*(.58+.42*pow(sin(x*13.-t*.7),2.));
  if(c<.22){size=8.+z*12.;alpha*=.054;}
  if(id>8200.)alpha*=1.-smoothstep(.6,.775,x);
  if(id>13200.){x=a;v=b;size=1.2+4.*pow(c,6.);alpha=.34*z*smoothstep(.39,.55,x)*(1.-smoothstep(.17,.42,abs(v-.32)));}
 }
 gl_Position=vec4(x*2.-1.,1.-v*2.,0.,1.);
 gl_PointSize=size*dpr*1.45;
 tint=vec4(color,alpha);
}`;
const fragment = `#version 300 es
precision mediump float;
in vec4 tint;out vec4 pixel;
void main(){
 float r=length(gl_PointCoord-.5);
 pixel=vec4(tint.rgb,tint.a*(1.-smoothstep(.03,.5,r)));
}`;
export function PulseField({ intro, paused }: { intro: boolean; paused: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  const state = useRef({ intro, paused, reduced });
  state.current = { intro, paused, reduced };
  useEffect(() => {
    // Give the main heart canvas first use of the GPU. A second context
    // created in this effect otherwise blocks the initial canvas measurement.
    let dispose: (() => void) | undefined;
    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      dispose = initialize();
    };
    const fallback = window.setTimeout(start, 1200);
    window.addEventListener("echo:heart-context", start, { once: true });
    return () => {
      clearTimeout(fallback);
      window.removeEventListener("echo:heart-context", start);
      dispose?.();
    };
  }, []);
  function initialize() {
    const canvas = ref.current!,
      gl = canvas.getContext("webgl2", { alpha: true, depth: false, antialias: false });
    if (!gl) return;
    const program = gl.createProgram()!;
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    const parallel = gl.getExtension("KHR_parallel_shader_compile");
    let startup = 0;
    let stop: (() => void) | undefined;
    const begin = () => {
      if (parallel && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) {
        startup = requestAnimationFrame(begin);
        return;
      }
      stop = render(gl);
    };
    function render(gl: WebGL2RenderingContext) {
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        gl.deleteProgram(program);
        return;
      }
      gl.useProgram(program);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ONE, gl.ONE);
      const time = gl.getUniformLocation(program, "t"),
        mode = gl.getUniformLocation(program, "intro");
      let wasIntro = state.current.intro;
      let id = 0,
        last = -100,
        dirty = true;
      const resize = new ResizeObserver(() => {
        const dpr = Math.min(devicePixelRatio, 1.1);
        canvas.width = canvas.clientWidth * dpr;
        canvas.height = canvas.clientHeight * dpr;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform1f(gl.getUniformLocation(program, "dpr"), dpr);
        dirty = true;
      });
      resize.observe(canvas);
      function draw(now: number) {
        id = requestAnimationFrame(draw);
        const { intro, paused, reduced } = state.current;
        if (paused || (!dirty && wasIntro === intro && (reduced || now - last < (intro ? 14 : 30)))) return;
        wasIntro = intro;
        last = now;
        dirty = false;
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform1f(time, now * 0.001);
        gl.uniform1f(mode, +intro);
        gl.drawArrays(gl.POINTS, 0, intro ? 19551 : 13600);
      }
      draw(0);
      return () => {
        cancelAnimationFrame(id);
        resize.disconnect();
        gl.deleteProgram(program);
      };
    }
    startup = requestAnimationFrame(begin);
    return () => {
      cancelAnimationFrame(startup);
      if (stop) stop();
      else gl.deleteProgram(program);
    };
  }
  return <canvas aria-hidden className="pulse-field" ref={ref} />;
}
