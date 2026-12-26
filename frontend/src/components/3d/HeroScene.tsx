import React, { Component, Suspense, useLayoutEffect, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, PerformanceMonitor } from "@react-three/drei";
import type { OrbitControls as Controls } from "three-stdlib";


import gsap from "gsap";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { landmarks, type Inspection } from "./landmarks";
import { ParticleHeart } from "./ParticleHeart";

interface HeroSceneProps {
  offscreen?: boolean;
  progress?: number;
  introActive?: boolean;
  showControls?: boolean;
  settings?: Inspection;
}

function Poster({failed=false}:{failed?:boolean}) {
  return <img data-ready={failed?"fallback":undefined} className="absolute inset-0 h-full w-full object-contain" src="/models/heart-preview.webp" alt="Anatomical heart, anterior view" />;
}

class CanvasErrorBoundary extends Component<React.PropsWithChildren, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <Poster failed/> : this.props.children; }
}

const defaults:Inspection={mode:"Tissue",cut:0,ef:58,bpm:72,color:"#3ddc97",pins:false,focus:-1,home:0,
  inspect:()=>{},beat:()=>performance.now()*.0012,pulse:{current:-5000}};
// A positive render priority skips the GPU draw during the switch to an idle canvas.
function SkipOffscreenDraw() {
  useFrame(() => {}, 1);
  return null;
}

export function HeroScene({ introActive, settings=defaults, offscreen }: HeroSceneProps) {
  const canRender = typeof WebGL2RenderingContext !== "undefined";
  const reset = useRef(false);
  const controls = useRef<Controls>(null);
  const [ready, setReady] = useState(false);
  const [dpr, setDpr] = useState(Math.min(window.devicePixelRatio, window.innerWidth < 700 ? 1.1 : 1.25));

  const pause = useRef(0);
  useLayoutEffect(() => {
    if (introActive) {
      controls.current?.reset();
      pause.current = 0;
    }
  }, [introActive]);

  const reduced=useReducedMotion();
  useLayoutEffect(()=>{
    const orbit=controls.current;
    if(!orbit || !ready) return;
    const mark=landmarks[settings.focus];
    const [x,y,z]=mark?.at ?? [0,0,0];
    reset.current=true;
    pause.current=performance.now()+1600;
    const tl=gsap.timeline({defaults:{duration:reduced?0:.48,ease:"power3.inOut"}});
    tl.to(orbit.target,{x,y,z},0).to(orbit.object.position,{x,y,z:z+(mark?2.65:4.7)},0);
    return ()=>{tl.kill()};
  },[settings.home,settings.focus,ready,reduced,settings.pins]);
  if (!canRender) return <Poster failed/>;
  return (
    <div data-no-swipe="true" className="relative h-full w-full cursor-grab active:cursor-grabbing"
      data-ready={ready||undefined} role="group" aria-label="Simulated anatomical heart. Drag to rotate, double click to reset."
      onDoubleClick={() => {
        settings.inspect(-1);
        reset.current = true;
        pause.current = performance.now() + 1600;
      }}>
      <CanvasErrorBoundary>
        {!ready && !introActive && <div className="heart-loader" role="status" aria-label="Preparing 3D anatomy"><Poster /></div>}
        <Canvas frameloop={offscreen ? "never" : "always"} onCreated={({gl})=>{
          gl.localClippingEnabled = true;
          requestAnimationFrame(() => window.dispatchEvent(new Event("echo:heart-context")));
        }} resize={{ offsetSize: true }} camera={{ position: [0, 0, 4.7], fov: 28 }} dpr={dpr}
          gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
          fallback={<Poster />}>
          {offscreen && <SkipOffscreenDraw />}
          <hemisphereLight args={["#ffdcef", "#685878", .64]} />
          <directionalLight position={[3.5, 4, 2.2]} intensity={3.4} color="#fff1ea" />
          <directionalLight position={[1,-2,3]} intensity={.94} color="#ffb7ac" />
          <directionalLight position={[-4, 1, .65]} intensity={2.75} color="#8edbff" />
          <directionalLight position={[3, 2, -2]} intensity={4.5} color="#fff3ff" />
          <directionalLight position={[-3, 2, -3]} intensity={4.4} color="#61cfff" />
          <Suspense fallback={null}>
            <ParticleHeart offscreen={offscreen} introActive={introActive} pause={pause} reset={reset} settings={settings} onReady={setReady} />
          </Suspense>
          <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={0.075}
            enabled={!introActive} enablePan={false} rotateSpeed={0.55}
            enableZoom minDistance={2.5} maxDistance={5.8} minPolarAngle={1.1} maxPolarAngle={2.04}
            onStart={() => { pause.current = Infinity; }}
            onEnd={() => { pause.current = performance.now() + 1600; }} />
          {!offscreen && <PerformanceMonitor iterations={4} ms={220} bounds={() => [46, 59]} onDecline={() => setDpr(d => Math.max(0.8, d - 0.2))}
            onIncline={() => setDpr(d => Math.min(window.devicePixelRatio, 1.3, d + 0.1))} />}
        </Canvas>
      </CanvasErrorBoundary>
    </div>
  );
}
