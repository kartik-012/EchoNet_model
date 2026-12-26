import React, { memo, Suspense, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { useHeartAsset } from "../3d/heartAsset";
import * as T from "three";
import { heartBranches } from "../3d/ParticleHeart";
import { MeshSurfaceSampler } from "three/examples/jsm/math/MeshSurfaceSampler.js";
import { useReducedMotion } from "../../hooks/useReducedMotion";

function Cloud({ reduced }: { reduced: boolean }) {
  const { scene } = useHeartAsset();
  const points = useRef<T.Group>(null);
  const [cloud, setCloud] = React.useState<T.BufferGeometry>();
  const { shell, vessels } = useMemo(() => {
    const mesh = scene.getObjectByProperty("isMesh", true) as T.Mesh;
    mesh.updateWorldMatrix(true, false);
    const shell = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld).center();
    const factor = 2 / shell.boundingBox!.getSize(new T.Vector3()).y;
    shell.scale(factor, factor, factor);
    const vessels = heartBranches(scene, new T.Mesh(shell, mesh.material))[0].clone();
    vessels.morphAttributes = {};
    return { shell, vessels };
  }, [scene]);
  React.useEffect(() => {
    // Slice sampling into short tasks so input and animations can run between batches.
    const sampler = new MeshSurfaceSampler(new T.Mesh(shell)).build();
    const p = new T.Vector3(),
      normal = new T.Vector3();
    const positions = new T.BufferAttribute(new Float32Array(52000 * 3), 3);
    const normals = positions.clone();
    let i = 0,
      task = 0;
    function sample() {
      const deadline = performance.now() + 3;
      do {
        const end = Math.min(i + 256, positions.count);
        for (; i < end; i++) {
          sampler.sample(p, normal);
          positions.setXYZ(i, p.x, p.y, p.z);
          normals.setXYZ(i, normal.x, normal.y, normal.z);
        }
      } while (i < positions.count && performance.now() < deadline);
      if (i < positions.count) task = window.setTimeout(sample, 0);
      else
        setCloud(new T.BufferGeometry().setAttribute("position", positions).setAttribute("normal", normals));
    }
    task = window.setTimeout(sample, 0);
    return () => clearTimeout(task);
  }, [shell]);
  const uniforms = useMemo(() => ({ time: { value: 0 }, resolution: { value: 1 } }), []);
  useFrame(({ clock, size, gl }) => {
    const t = reduced ? 0 : clock.elapsedTime;
    uniforms.time.value = t;
    uniforms.resolution.value = (size.height * gl.getPixelRatio()) / 360;
    if (points.current) {
      points.current.rotation.y = -0.13 + 0.23 * Math.sin(t * 0.85);
      const beat = reduced ? 0 : Math.pow(0.5 + 0.5 * Math.sin(t * 7.53), 6);
      points.current.scale.set(1.12 - 0.038 * beat, 1 - 0.016 * beat, 1);
    }
  });
  return (
    <group ref={points} scale={[1.12, 1, 1]}>
      <mesh geometry={shell} scale={0.994}>
        <shaderMaterial
          uniforms={uniforms}
          vertexShader={`
      varying vec3 N,V;
      void main(){
       vec4 q=modelViewMatrix*vec4(position,1.);
       N=normalize(normalMatrix*normal);V=-q.xyz;
       gl_Position=projectionMatrix*q;
      }`}
          fragmentShader={`
      varying vec3 N,V;
      void main(){
        vec3 n=normalize(N);
        float rim=pow(1.-abs(dot(n,normalize(V))),1.65);
        float key=max(0.,dot(n,normalize(vec3(.45,.7,.35))));
        gl_FragColor=vec4(vec3(.075,.035,.22)+vec3(.24,.14,.43)*key+vec3(.43,.31,.87)*rim,1.);
      }`}
        />
      </mesh>
      <mesh geometry={vessels}>
        <meshBasicMaterial color="#c79cff" transparent opacity={0.83} blending={T.AdditiveBlending} />
      </mesh>
      {cloud && (
        <points geometry={cloud}>
          <shaderMaterial
            uniforms={uniforms}
            blending={T.AdditiveBlending}
            transparent
            depthWrite={false}
            vertexShader={`
    uniform float time,resolution;
    varying vec4 light;
    void main(){
      float h=fract(sin(dot(position,vec3(33.7,17.1,43.9)))*7812.);
      vec3 p=position;
      float beat=pow(.5+.5*sin(time*7.53),5.)*(1.-smoothstep(-.58,.2,p.y));
      p*=1.003;
      float rim=pow(1.-abs(normalize(normalMatrix*normal).z),2.);
      float wave=exp(-24.*abs(p.y-.85+mod(time*.84,2.)));
      float strength=(.12+.65*rim+.94*pow(h,9.)+.15*wave+.07*beat);
      light=vec4(mix(vec3(.56,.36,1.),vec3(.22,.59,1.),smoothstep(.18,.8,abs(p.x)+.19*sin(time+p.y*4.))),strength);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      gl_PointSize=resolution*(1.3+h*2.2+rim);
      if(h<.12){gl_PointSize=10.*resolution;light.a*=.2;}
    }`}
            fragmentShader={`varying vec4 light;
    void main(){gl_FragColor=vec4(light.rgb,light.a*(1.-smoothstep(.05,.5,distance(gl_PointCoord,vec2(.5)))));}`}
          />
        </points>
      )}
    </group>
  );
}

const layers = [
  [334, 427, 190, 249],
  [413, 490, 169, 211],
  [480, 544, 141, 177],
  [539, 594, 115, 143],
  [590, 636, 93, 110],
  [634, 676, 71, 89],
];
function pane([left, right, h, k]: number[]) {
  return (
    "M" +
    left +
    " " +
    (162 - h / 2) +
    "L" +
    right +
    " " +
    (162 - k / 2) +
    "V" +
    (162 + k / 2) +
    "L" +
    left +
    " " +
    (162 + h / 2) +
    "Z"
  );
}
const nodes = layers.map(([l, r, h, k], i) => {
  const rows = Math.max(3, 6 - Math.floor(i / 2));
  return Array.from({ length: rows * (i ? 1 : 3) }, (_, j) => {
    const u = i ? 0.54 : 0.26 + 0.29 * Math.floor(j / rows);
    return [l + (r - l) * u, 162 + (h + (k - h) * u) * ((j % rows) / (rows - 1) - 0.5) * 0.75];
  });
});
class CloudFallback extends React.Component<React.PropsWithChildren, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <><img src="/models/heart-preview.webp" alt=""/><button onClick={() => this.setState({failed:false})}>Retry 3D</button></> : this.props.children;
  }
}
// The two moving bundles have identical local coordinates. Draw their 32
// paths once per tick, then reuse that surface for both sides of the network.
function Signals({ active }: { active: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  React.useLayoutEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const paths = Array.from({ length: 32 }, (_, i) => {
      const path = new Path2D();
      path.moveTo(1, 12 + i * 2);
      path.bezierCurveTo(
        59,
        10 + i * 2 + Math.sin(i) * 16,
        96,
        66 - i * 2 + Math.sin(i * 8) * 19,
        168,
        79 - i * 2.4,
      );
      return path;
    });
    let id = 0;
    let last = -Infinity;
    function draw(now: number) {
      if (active && !reduced) id = requestAnimationFrame(draw);
      if (now - last < 15) return;
      last = now;
      const c = ctx!;
      c.clearRect(0, 0, 638, 88);
      paths.forEach((path, i) => {
        c.strokeStyle = i < 12 ? "#bb77ff" : "#4aa6ff";
        c.globalAlpha = 0.38 + (i % 5) * 0.12;
        c.lineWidth = i % 3 ? 0.8 : 1.25;
        c.lineDashOffset = reduced ? 0 : -(now * 0.075 + i * 0.29 * 75);
        c.stroke(path);
      });
      c.globalAlpha = 1;
      const tile = Math.round((canvas.width * 170) / 638);
      c.drawImage(canvas, 0, 0, tile, canvas.height, 468, 0, 170, 88);
    }
    function resize() {
      cancelAnimationFrame(id);
      last = -Infinity;
      canvas.width = Math.max(1, Math.ceil(canvas.clientWidth * window.devicePixelRatio));
      canvas.height = Math.max(1, Math.ceil(canvas.clientHeight * window.devicePixelRatio));
      ctx!.scale(canvas.width / 638, canvas.height / 88);
      ctx!.setLineDash([1, 2, 2, 2, 10, 1, 1, 3, 1, 5]);
      draw(performance.now());
    }
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(id);
    };
  }, [active, reduced]);
  return <canvas ref={ref} className="network-signals" />;
}
const NetworkGlass = memo(function NetworkGlass() {
  const source = useRef<SVGSVGElement>(null);
  const surface = useRef<HTMLCanvasElement>(null);
  // Rasterize the stationary glass once per display size. Keep the vector
  // source as a fallback and the animated node groups as independent layers.
  React.useLayoutEffect(() => {
    const svg = source.current!;
    const canvas = surface.current!;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return;
    let revision = 0;
    let lastSize = "";
    const resize = () => {
      const scale = window.devicePixelRatio * 1.25;
      const width = Math.ceil(canvas.clientWidth * scale);
      const height = Math.ceil(canvas.clientHeight * scale);
      if (!width || !height || lastSize === width + "x" + height) return;
      lastSize = width + "x" + height;
      const token = ++revision;
      const copy = svg.cloneNode(true) as SVGSVGElement;
      copy.removeAttribute("style");
      copy.setAttribute("width", String(width));
      copy.setAttribute("height", String(height));
      const image = new Image();
      image.onload = () => {
        if (token !== revision) return;
        canvas.width = width;
        canvas.height = height;
        context.drawImage(image, 0, 0);
        svg.style.display = "none";
        canvas.style.visibility = "visible";
      };
      image.src = "data:image/svg+xml;charset=utf-8," +
        encodeURIComponent(new XMLSerializer().serializeToString(copy));
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    window.addEventListener("resize", resize);
    return () => {
      ++revision;
      observer.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, []);
  return (
    <>
      <canvas className="network-layers" ref={surface} style={{visibility:"hidden"}} />
      <svg ref={source} className="network-layers" viewBox="0 0 960 320" preserveAspectRatio="none" aria-hidden>
        <defs>
          <linearGradient id="pane-lilac" x1="0" x2="1" y2=".35">
            <stop stopColor="#403193" stopOpacity=".16" />
            <stop offset=".78" stopColor="#9063fe" stopOpacity=".25" />
            <stop offset="1" stopColor="#b88afe" stopOpacity=".66" />
          </linearGradient>
          <linearGradient id="light-edge">
            <stop stopColor="#613eeb" />
            <stop offset=".9" stopColor="#caacff" />
            <stop offset="1" stopColor="#fff" />
          </linearGradient>
          <linearGradient id="axons">
            <stop stopColor="#b869ff" />
            <stop offset=".5" stopColor="#488dff" />
            <stop offset="1" stopColor="#cb8eff" />
          </linearGradient>
          <filter id="diffusion">
            <feGaussianBlur stdDeviation="5" />
          </filter>
        </defs>
        {layers.map((v, i) => (
          <g key={i}>
            <path
              d={pane(v)}
              fill="none"
              stroke="#7a4af9"
              strokeWidth="4"
              opacity=".54"
              filter="url(#diffusion)"
            />
            <path
              d={pane(v)}
              stroke="url(#light-edge)"
              strokeLinejoin="round"
              fill="url(#pane-lilac)"
              strokeWidth="1.45"
            />
            <path
              d={"M" + v[0] + " " + (162 + v[2] / 2) + "L" + v[1] + " " + (162 + v[3] / 2)}
              stroke="#aa7aff"
              strokeWidth="6"
              opacity=".45"
              filter="url(#diffusion)"
            />
            <ellipse
              cx={v[1]}
              cy={293}
              rx={18 - i * 1.4}
              ry={11}
              fill="#744aff"
              opacity=".35"
              filter="url(#diffusion)"
            />
          </g>
        ))}
        {nodes.map((layer, i) => (
          <g key={i}>
            {layer.map(([x, y], j) => (
              <g key={j}>
                {nodes[i + 1]?.map(([xx, yy], k) => (
                  <path
                    key={k}
                    d={"M" + x + " " + y + "L" + xx + " " + yy}
                    fill="none"
                    stroke="url(#axons)"
                    strokeWidth="1.1"
                    opacity={i === 0 ? 0.5 : 0.85}
                  />
                ))}
                {!i && j < 12 && (
                  <line x1={x} y1={y} x2={layer[j + 6][0]} y2={layer[j + 6][1]} stroke="#c08cff" />
                )}
              </g>
            ))}
          </g>
        ))}
      </svg>
      <svg aria-hidden style={{ width: 0, height: 0 }}>
        <defs>
          <radialGradient id="node-light">
            <stop stopColor="#fff" />
            <stop offset=".18" stopColor="#ecdbff" />
            <stop offset=".35" stopColor="#b567ff" />
            <stop offset="1" stopColor="#8141fb" stopOpacity="0" />
          </radialGradient>
        </defs>
      </svg>
      {nodes.map((layer, i) => (
        <svg
          key={i}
          className="node-group"
          viewBox={[layers[i][0], 162 - layers[i][3] / 2, layers[i][1] - layers[i][0], layers[i][3]].join(
            " ",
          )}
          preserveAspectRatio="none"
          style={{
            left: layers[i][0] / 9.6 + "%",
            top: (162 - layers[i][3] / 2) / 3.2 + "%",
            width: (layers[i][1] - layers[i][0]) / 9.6 + "%",
            height: layers[i][3] / 3.2 + "%",
            animationDelay: i * 0.19 + "s",
          }}
        >
          {layer.map(([x, y], j) => (
            <g key={j}>
              <circle cx={x} cy={y} r={11 - i * 1.2} fill="url(#node-light)" opacity=".8" />
              <circle cx={x} cy={y} r={3.2 - i * 0.32} fill="#e9baff" stroke="white" strokeWidth=".8" />
              <circle cx={x} cy={y} r="1.7" fill="white" />
            </g>
          ))}
        </svg>
      ))}
    </>
  );
});
export const InferenceScene = memo(function InferenceScene({
  frames,
  active,
}: {
  frames: string[];
  active: boolean;
}) {
  const reduced = useReducedMotion();
  return (
    <div
      className="inference-art"
      aria-label="Illustration of model processing"
      onPointerMove={(e) => {
        if (reduced || e.pointerType !== "mouse") return;
        const el = e.currentTarget,
          r = el.getBoundingClientRect();
        el.style.setProperty("--orbit", ((e.clientX - r.left - r.width / 2) / r.width) * 6 + "deg");
      }}
      onPointerLeave={(e) => e.currentTarget.style.setProperty("--orbit", "0deg")}
    >
      <div className="scene-floor" />
      <div className="neural-glass">
        <Signals active={active} />
        <NetworkGlass />
      </div>
      <div className="input-stack" data-running={active}>
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} style={{ "--card-index": i } as React.CSSProperties}>
            <img alt="" src={frames[i * 6] || "/thumb_original_frame.png"} />
          </div>
        ))}
      </div>
      <div className="output-cloud">
        <CloudFallback>
          <Canvas
            resize={{ offsetSize: true }}
            gl={{ alpha: true, antialias: false }}
            dpr={[1, 1.6]}
            camera={{ position: [0, 0, 4.6], fov: 28 }}
            frameloop={reduced || !active ? "demand" : "always"}
          >
            <Suspense fallback={null}>
              <Cloud reduced={reduced} />
            </Suspense>
          </Canvas>
        </CloudFallback>
      </div>
      <div className="flow-labels">
        <span>32 frames</span>
        <i />
        <span>R3D-18 · Grad-CAM</span>
        <i />
        <span>LVEF · LV contours</span>
      </div>
    </div>
  );
});
