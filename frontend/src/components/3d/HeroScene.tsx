import React, { Suspense, useRef, useState, Component, type ReactNode } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Sparkles, Float } from "@react-three/drei";
import { EffectComposer, Bloom, ChromaticAberration, Vignette } from "@react-three/postprocessing";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { RotateCcw, Activity, Move3d } from "lucide-react";
import { ParticleHeart } from "./ParticleHeart";

interface HeroSceneProps {
  progress?: number;
  introActive?: boolean;
  showControls?: boolean;
}

class CanvasErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full w-full items-center justify-center rounded-2xl border border-[rgba(255,255,255,0.08)] bg-[#0B0B12]/60 text-center p-6">
          <div className="space-y-2">
            <Activity className="h-8 w-8 text-[#8655FF] mx-auto animate-pulse" />
            <p className="font-mono text-[12px] text-[#A1A1B0]">
              WebGL Spatial Renderer Fallback Active
            </p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export const HeroScene: React.FC<HeroSceneProps> = ({
  progress = 1.0,
  introActive = false,
  showControls = true,
}) => {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const [pulseCount, setPulseCount] = useState(0);
  const [hovered, setHovered] = useState(false);

  const handleResetOrbit = () => {
    if (controlsRef.current) {
      controlsRef.current.reset();
    }
  };

  const handleTriggerPulse = () => {
    setPulseCount((c) => c + 1);
  };

  return (
    <div
      data-no-swipe="true"
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      className="relative h-full w-full pointer-events-auto cursor-grab active:cursor-grabbing select-none"
    >
      <CanvasErrorBoundary>
        <Canvas
          camera={{ position: [0.35, 0.05, 3.8], fov: 46 }}
          dpr={[1, 2]}
          gl={{
            antialias: true,
            alpha: true,
            powerPreference: "high-performance",
          }}
        >
          <color attach="background" args={["#050507"]} />
          <ambientLight intensity={0.35} />
          <pointLight position={[5, 5, 5]} intensity={1.6} color="#8655FF" />
          <pointLight position={[-5, -3, 2]} intensity={1.1} color="#4C8DFF" />
          <pointLight position={[0, -4, 3]} intensity={0.6} color="#7FD6FF" />

          {/* Ambient Spatial Stardust Depth */}
          <Sparkles
            count={55}
            scale={[7, 5, 4]}
            size={1.6}
            speed={0.35}
            opacity={0.35}
            color="#A78BFA"
          />

          <Suspense fallback={null}>
            <Float
              speed={introActive ? 0 : 1.4}
              rotationIntensity={introActive ? 0 : 0.12}
              floatIntensity={introActive ? 0 : 0.18}
            >
              <ParticleHeart
                progress={progress}
                introActive={introActive}
                pulseTriggerCount={pulseCount}
                hovered={hovered}
                onPulseClick={handleTriggerPulse}
              />
            </Float>
          </Suspense>

          {/* Interactive 3D Orbit & Pinch/Scroll Zoom */}
          {!introActive && (
            <OrbitControls
              ref={controlsRef}
              makeDefault
              enableDamping
              dampingFactor={0.055}
              enablePan={false}
              rotateSpeed={0.65}
              zoomSpeed={0.6}
              minDistance={2.5}
              maxDistance={5.8}
              minPolarAngle={Math.PI * 0.25}
              maxPolarAngle={Math.PI * 0.78}
            />
          )}

          {/* Postprocessing pipeline */}
          <EffectComposer multisampling={0}>
            <Bloom
              intensity={hovered ? 0.9 : 0.75}
              luminanceThreshold={0.52}
              luminanceSmoothing={0.9}
              mipmapBlur
            />
            <ChromaticAberration
              offset={new THREE.Vector2(0.0011, 0.0011)}
              radialModulation={false}
              modulationOffset={0}
            />
            <Vignette eskil={false} offset={0.32} darkness={0.65} />
          </EffectComposer>
        </Canvas>
      </CanvasErrorBoundary>

      {/* Interactive 3D Viewport Controls Overlay */}
      {showControls && !introActive && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 z-30 flex items-center justify-center gap-2 px-4">
          <div className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-[rgba(255,255,255,0.1)] bg-[#0B0B12]/80 px-3 py-1.5 backdrop-blur-xl shadow-lg">
            <span className="hidden sm:inline-flex items-center gap-1.5 font-mono text-[10px] text-[#A1A1B0] pr-2 border-r border-[rgba(255,255,255,0.1)]">
              <Move3d className="h-3 w-3 text-[#7FD6FF]" />
              <span>Drag Orbit · Scroll Zoom</span>
            </span>

            <button
              type="button"
              onClick={handleTriggerPulse}
              className="flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[10px] text-[#F5F5F7] hover:bg-[rgba(134,85,255,0.22)] hover:text-white transition-colors cursor-pointer"
              title="Trigger Systolic Shockwave"
            >
              <Activity className="h-3 w-3 text-[#FF4D6D]" />
              <span>Systolic Pulse</span>
            </button>

            <button
              type="button"
              onClick={handleResetOrbit}
              aria-label="Reset 3D Camera Orbit"
              className="flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] text-[#A1A1B0] hover:bg-[rgba(255,255,255,0.08)] hover:text-[#F5F5F7] transition-colors cursor-pointer"
              title="Reset 3D Camera"
            >
              <RotateCcw className="h-3 w-3" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
