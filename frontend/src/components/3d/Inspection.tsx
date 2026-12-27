import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import { MeshSurfaceSampler } from "three/examples/jsm/math/MeshSurfaceSampler.js";

import type { Inspection } from "./landmarks";
const clouds = new WeakMap<T.BufferGeometry,T.BufferGeometry>();
export function Particles({
  geometry,
  settings,
  phase,
  contraction,
  intro,
  sweep,
  assembly,
  plane,
}: {
  geometry: T.BufferGeometry;
  settings: Inspection;
  phase: React.MutableRefObject<number>;
  contraction: React.MutableRefObject<number>;
  intro: boolean;
  sweep: { value: number };
  assembly: React.MutableRefObject<number | null>;
  plane: T.Plane;
}) {
  const points = useMemo(() => {
    const existing = clouds.get(geometry);
    if (existing) return existing;
    const sampler = new MeshSurfaceSampler(new T.Mesh(geometry)).build();
    const attr = new T.BufferAttribute(new Float32Array(56000 * 3), 3);
    const p = new T.Vector3(),
      n = p.clone();
    const norms = attr.clone();
    for (let i = 0; i < attr.count; i++) {
      sampler.sample(p, n);
      norms.setXYZ(i, n.x, n.y, n.z);
      p.multiplyScalar(i % 4 ? 0.995 : 0.52 + Math.random() * 0.46);
      attr.setXYZ(i, p.x, p.y, p.z);
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", attr);
    g.setAttribute("normal", norms);
    clouds.set(geometry,g);
    return g;
  }, [geometry]);
  const u = useMemo(
    () => ({
      tint: { value: new T.Color() },
      beat: { value: 0 },
      phase: { value: 0 },
      burst: { value: 0 },
      assemble: { value: 1 },
      strength: { value: 1 },
      depth: { value: 1 },
    }),
    [],
  );

  useFrame(() => {
    const now = performance.now();

    u.strength.value = intro ? 0.92 * (1 - T.MathUtils.smoothstep(sweep.value, .64, 1.1)) : settings.mode === "Crystal" ? 0.19 : 1;
    u.tint.value.set(intro ? "#8fd8ff" : settings.color);
    u.beat.value = contraction.current;
    u.phase.value = phase.current;
    u.depth.value = intro ? sweep.value : plane.constant;
    u.burst.value = (now - settings.pulse.current) / 650;
    u.assemble.value = intro ? Math.min(1, (now - (assembly.current ?? now)) / 1930) : 1;
  });
  return (
    <points geometry={points} frustumCulled={false}>
      <shaderMaterial
        transparent
        blending={T.AdditiveBlending}
        depthWrite={false}
        uniforms={u}
        vertexShader={`
        uniform float beat,phase,assemble,burst,depth;
        varying float glow;
        void main(){
          vec3 p=position;
          float h=fract(sin(dot(p.xy,vec2(44.1,95.3)))*12753.);
          // Keep a thin moving halo on the anatomical surface during startup.
          p*=1.018;
          float k=beat*(1.-smoothstep(-.53,.18,p.y));
          p.xz*=1.-.14*k;
          p.y+=(.16-p.y)*.095*k;
          vec4 world=modelMatrix*vec4(p,1.);
          glow=(.18+h*.42+.6*exp(-80.*pow(abs(p.y-.55+phase*1.8),2.))+
            1.3*exp(-100.*pow(abs(length(p)-burst*1.4),2.)))*step(world.z,depth);
          bool opening=assemble<1.;
          if(opening){
            float edge=1.-abs(normalize(normalMatrix*normal).z);
            float scattered=pow(h,23.);
            float wave=world.x+depth+sin(world.y*5.7)*.095+sin(world.z*15.)*.035;
            float drift=scattered*(1.-smoothstep(.0,.88,assemble));
            world.x-=drift*.55;
            world.y+=drift*sin(h*547.)*.35;
            glow=(.045+.8*pow(edge,2.15)+.45*pow(h,10.))*(1.-smoothstep(-.22,.12,wave));
          }
          gl_Position=projectionMatrix*viewMatrix*world;
          gl_PointSize=opening?1.2+1.5*h:1.+1.55*h;
          if(opening && h>.82 && h<.89){gl_PointSize=11.;glow*=.17;}
        }`}
        fragmentShader={`
        uniform vec3 tint; uniform float strength;
        varying float glow;
        void main(){
          float edge=1.-smoothstep(.2,.5,length(gl_PointCoord-.5));
          gl_FragColor=vec4(mix(tint,vec3(.86,.95,1.),.08+.42*pow(edge,6.)),edge*glow*strength);
        }`}
      />
    </points>
  );
}

export function Flow({ phase, plane }: { phase: React.MutableRefObject<number>; plane: T.Plane }) {
  const path = useMemo(
    () =>
      new T.CatmullRomCurve3(
        [
          [0.23, 0.31, -0.22],
          [0.12, 0.04, -0.08],
          [0.12, -0.38, 0.03],
          [0.29, -0.66, 0.04],
          [0.38, -0.4, -0.04],
          [0.22, -0.03, 0.01],
          [0.03, 0.39, 0.04],
          [0.12, 0.68, -0.08],
        ].map((v) => new T.Vector3(...v)),
      ).getSpacedPoints(600),
    [],
  );
  const positions = useMemo(() => new T.BufferAttribute(new Float32Array(1200), 3), []);
  useFrame(() => {
    const t = phase.current;
    const advance = t - 0.105 * Math.sin((t - 0.74) * Math.PI * 2);
    for (let i = 0; i < 400; i++) {
      const u = (Math.floor(i / 20) / 20 + advance + (i % 20) * 0.0015 + 1) % 1;
      const p = path[Math.floor(u * 600)],
        angle = i * 2.4 + u * 12;
      const r = 0.004 + 0.004 * (i % 8);
      positions.setXYZ(i, p.x + r * Math.sin(angle), p.y, p.z + r * Math.cos(angle));
    }
    positions.needsUpdate = true;
  });
  return (
    <points frustumCulled={false} renderOrder={3}>
      <bufferGeometry>
        <primitive attach="attributes-position" object={positions} />
      </bufferGeometry>
      <pointsMaterial
        clippingPlanes={[plane]}
        color="#68d8ff"
        size={0.032}
        transparent
        opacity={0.83}
        depthWrite={false}
        blending={T.AdditiveBlending}
      />
    </points>
  );
}
