import React, { useMemo, useRef, useEffect } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { MeshSurfaceSampler } from "three/examples/jsm/math/MeshSurfaceSampler.js";
import { useGLTF } from "@react-three/drei";
import { heartVertexShader, heartFragmentShader } from "./heartShaders";

interface ParticleHeartProps {
  progress?: number; // 0.0 = exploded tensor cloud, 1.0 = assembled heart
  introActive?: boolean;
  pulseTriggerCount?: number;
  hovered?: boolean;
  onPulseClick?: () => void;
}

export const ParticleHeart: React.FC<ParticleHeartProps> = ({
  progress = 1.0,
  pulseTriggerCount = 0,
  hovered = false,
  onPulseClick,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const pointsRef = useRef<THREE.Points>(null);
  const wireframeRef = useRef<THREE.Group>(null);
  const vesselsMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const prevPointerRef = useRef(new THREE.Vector2(0, 0));
  const velocityRef = useRef(new THREE.Vector2(0, 0));
  const shockIntensityRef = useRef(0);
  const shockTimeRef = useRef(0);

  const { viewport } = useThree();
  const isMobile = viewport.width < 5;
  const count = isMobile ? 12000 : 45000;

  const prefersReduced =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  // Attempt to load anatomical GLTF mesh; Suspense handles async loading
  const gltf = useGLTF("/models/heart.glb");

  // Trigger radial acoustic shockwave whenever user clicks/taps the heart or presses Pulse
  useEffect(() => {
    if (pulseTriggerCount > 0) {
      shockIntensityRef.current = 1.0;
      shockTimeRef.current = 0.0;
    }
  }, [pulseTriggerCount]);

  // Generate 45k particle point cloud + internal coronary spline network
  const { geometry, uniforms, vesselGeometries } = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const randomPositions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);

    let targetMesh: THREE.Mesh | null = null;
    if (gltf && gltf.scene) {
      gltf.scene.traverse((child: THREE.Object3D) => {
        if (!targetMesh && (child as THREE.Mesh).isMesh && (child as THREE.Mesh).geometry) {
          targetMesh = child as THREE.Mesh;
        }
      });
    }

    let sampler: MeshSurfaceSampler | null = null;
    if (targetMesh) {
      try {
        sampler = new MeshSurfaceSampler(targetMesh).build();
      } catch {
        sampler = null;
      }
    }

    const tempPos = new THREE.Vector3();
    const colorWhite = new THREE.Color("#F5F5F7");
    const colorBlue = new THREE.Color("#4C8DFF");
    const colorViolet = new THREE.Color("#8655FF");
    const colorAmber = new THREE.Color("#E8B84A");
    const colorPulse = new THREE.Color("#FF4D6D");

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;

      if (sampler) {
        sampler.sample(tempPos);
        positions[i3] = tempPos.x * 0.035;
        positions[i3 + 1] = tempPos.y * 0.035 - 0.2;
        positions[i3 + 2] = tempPos.z * 0.035;
      } else {
        const t = Math.PI * (Math.random() * 2 - 1);
        const u = Math.random() * 2 - 1;
        const x = 16 * Math.pow(Math.sin(t), 3) * 0.08;
        const y =
          (13 * Math.cos(t) -
            5 * Math.cos(2 * t) -
            2 * Math.cos(3 * t) -
            Math.cos(4 * t)) *
          0.08;
        const z = u * Math.sin(t) * Math.cos(t) * 10 * 0.08;

        positions[i3] = x;
        positions[i3 + 1] = y + 0.1;
        positions[i3 + 2] = z;
      }

      // Chaotic feature-space cloud positions
      const radius = 3.2 + Math.random() * 4.8;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);

      randomPositions[i3] = radius * Math.sin(phi) * Math.cos(theta);
      randomPositions[i3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
      randomPositions[i3 + 2] = radius * Math.cos(phi);

      // Token palette color distribution
      const p = Math.random();
      let chosenColor: THREE.Color;
      if (p < 0.45) chosenColor = colorWhite;
      else if (p < 0.70) chosenColor = colorBlue;
      else if (p < 0.90) chosenColor = colorViolet;
      else if (p < 0.97) chosenColor = colorAmber;
      else chosenColor = colorPulse;

      colors[i3] = chosenColor.r;
      colors[i3 + 1] = chosenColor.g;
      colors[i3 + 2] = chosenColor.b;

      sizes[i] = Math.random() * 0.04 + 0.025;
    }

    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("aRandomPos", new THREE.BufferAttribute(randomPositions, 3));
    geo.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
    geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));

    // Internal coronary vascular splines
    const coronaryCurves = [
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.08, 0.75, 0.35),
        new THREE.Vector3(-0.04, 0.32, 0.68),
        new THREE.Vector3(-0.14, -0.18, 0.76),
        new THREE.Vector3(-0.24, -0.68, 0.58),
        new THREE.Vector3(-0.32, -1.08, 0.28),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.14, -0.18, 0.76),
        new THREE.Vector3(-0.48, -0.35, 0.62),
        new THREE.Vector3(-0.74, -0.58, 0.42),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.18, 0.68, 0.34),
        new THREE.Vector3(0.56, 0.25, 0.52),
        new THREE.Vector3(0.72, -0.22, 0.35),
        new THREE.Vector3(0.58, -0.65, 0.16),
      ]),
    ];

    const tubes = coronaryCurves.map((c) => new THREE.TubeGeometry(c, 28, 0.016, 8, false));

    const uni = {
      uTime: { value: 0 },
      uProgress: { value: progress },
      uPulse: { value: 0 },
      uWave: { value: 0 },
      uShockwave: { value: 0 },
      uShockTime: { value: 0 },
      uHover: { value: 0 },
      uMouse: { value: new THREE.Vector2(0, 0) },
      uVelocity: { value: new THREE.Vector2(0, 0) },
    };

    return { geometry: geo, uniforms: uni, vesselGeometries: tubes };
  }, [count, gltf]);

  // Clean WebGL resource disposal on unmount
  useEffect(() => {
    return () => {
      geometry.dispose();
      vesselGeometries.forEach((g) => g.dispose());
    };
  }, [geometry, vesselGeometries]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const time = state.clock.getElapsedTime();
    uniforms.uTime.value = time;

    // Smooth morph progress
    uniforms.uProgress.value = THREE.MathUtils.lerp(
      uniforms.uProgress.value,
      progress,
      0.08
    );

    // Smooth hover energy
    uniforms.uHover.value = THREE.MathUtils.lerp(
      uniforms.uHover.value,
      hovered ? 1.0 : 0.0,
      0.1
    );

    // Pointer velocity & parallax wake
    const dx = state.pointer.x - prevPointerRef.current.x;
    const dy = state.pointer.y - prevPointerRef.current.y;
    velocityRef.current.lerp(new THREE.Vector2(dx * 16, dy * 16), 0.18);
    prevPointerRef.current.set(state.pointer.x, state.pointer.y);

    uniforms.uMouse.value.lerp(state.pointer, 0.15);
    uniforms.uVelocity.value.copy(velocityRef.current);

    // Interactive acoustic shockwave propagation
    if (shockIntensityRef.current > 0.005) {
      shockTimeRef.current += dt * 1.45;
      shockIntensityRef.current = THREE.MathUtils.lerp(shockIntensityRef.current, 0.0, dt * 3.2);
    } else {
      shockIntensityRef.current = 0;
    }
    uniforms.uShockwave.value = shockIntensityRef.current;
    uniforms.uShockTime.value = shockTimeRef.current;

    // Anatomical 72 BPM lub-dub cardiac cycle
    const beatCycle = time % 0.833;
    let pulse = 0;
    if (!prefersReduced) {
      if (beatCycle < 0.15) {
        pulse = Math.sin((beatCycle / 0.15) * Math.PI) * 1.0;
      } else if (beatCycle >= 0.22 && beatCycle < 0.34) {
        pulse = Math.sin(((beatCycle - 0.22) / 0.12) * Math.PI) * 0.65;
      }
    }
    uniforms.uPulse.value = pulse + shockIntensityRef.current * 0.45;

    // Modulate coronary vessels glow with cardiac beat
    if (vesselsMatRef.current) {
      vesselsMatRef.current.emissiveIntensity =
        1.1 + pulse * 1.8 + shockIntensityRef.current * 2.2;
      vesselsMatRef.current.opacity = 0.22 + uniforms.uProgress.value * 0.35;
    }

    // Gentle parallax + idle drift (OrbitControls handles full drag/rotate on group parent)
    if (groupRef.current && !prefersReduced) {
      const targetRotX = -0.1 + state.pointer.y * 0.12;
      const targetRotY = time * 0.08 + state.pointer.x * 0.18;
      groupRef.current.rotation.x = THREE.MathUtils.lerp(
        groupRef.current.rotation.x,
        targetRotX,
        0.06
      );
      groupRef.current.rotation.y = THREE.MathUtils.lerp(
        groupRef.current.rotation.y,
        targetRotY,
        0.06
      );
    }
  });

  const handleHeartClick = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    shockIntensityRef.current = 1.0;
    shockTimeRef.current = 0.0;
    onPulseClick?.();
  };

  return (
    <group ref={groupRef} position={[0, 0, 0]} onClick={handleHeartClick}>
      {/* Primary 45k Point-Cloud Heart */}
      <points ref={pointsRef} geometry={geometry}>
        <shaderMaterial
          vertexShader={heartVertexShader}
          fragmentShader={heartFragmentShader}
          uniforms={uniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>

      {/* Bioluminescent Coronary Arterial Splines */}
      <group>
        {vesselGeometries.map((tubeGeo, idx) => (
          <mesh key={idx} geometry={tubeGeo}>
            <meshStandardMaterial
              ref={idx === 0 ? vesselsMatRef : undefined}
              color="#7FD6FF"
              emissive="#4C8DFF"
              emissiveIntensity={1.5}
              transparent
              opacity={0.45}
              roughness={0.2}
              metalness={0.6}
            />
          </mesh>
        ))}
      </group>

      {/* Wireframe Ventricular Telemetry Lattice (8% opacity) */}
      <group ref={wireframeRef}>
        <mesh position={[0, -0.1, 0]} scale={[1.55, 1.85, 1.38]}>
          <octahedronGeometry args={[1, 3]} />
          <meshBasicMaterial
            wireframe
            color="#8655FF"
            transparent
            opacity={0.08 + (hovered ? 0.05 : 0)}
          />
        </mesh>
      </group>
    </group>
  );
};
