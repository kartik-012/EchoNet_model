import { MeshBVH, acceleratedRaycast } from "three-mesh-bvh";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rearVessels } from "./rearVessels";
import { Html } from "@react-three/drei";
import { Flow, Particles } from "./Inspection";
import { landmarks, type Inspection } from "./landmarks";
import React, { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useReducedMotion } from "../../hooks/useReducedMotion";

import { useHeartAsset } from "./heartAsset";
import { sampleCardiacCycle } from "./cardiacCycle";
import * as THREE from "three";


interface ParticleHeartProps {
  introActive?: boolean;
  offscreen?: boolean;
  reset: React.MutableRefObject<boolean>;
  pause: React.MutableRefObject<number>;
  settings: Inspection;
  onReady: (ready: boolean) => void;
}

// Cut planes measured on the normalized heart.glb: center, outward axis, radius.
// Recess the cap interior while retaining the original lip and continuous UVs.
function detailVessels(geometry: THREE.BufferGeometry) {
  const position = geometry.getAttribute("position");
  const colors = new THREE.BufferAttribute(new Float32Array(position.count * 3).fill(1), 3);
  const offset = new THREE.Vector3();
  const point = new THREE.Vector3();
  for (const [x, y, z, nx, ny, nz, radius] of [
    [0.63, 0.432, -0.001, 0.82, -0.29, -0.49, 0.074],
    [0.421, 0.594, -0.484, 0.53, -0.37, -0.76, 0.095],
    [-0.387, 0.912, 0.199, -0.52, 0.61, 0.6, 0.072],
    [0.118, 0.991, -0.088, -0.26, 0.96, -0.06, 0.03],
    [0.306, 0.982, -0.246, 0.27, 0.95, -0.16, 0.03],
    [0.404, 0.921, -0.42, 0.28, 0.85, -0.44, 0.029],
    [-0.373, 0.87, -0.088, -0.72, 0.5, 0.49, 0.038],
    [0.288, 0.318, -0.537, 0.08, 0.14, -0.98, 0.044],
    [-0.296, 0.214, -0.537, -0.12, 0.14, -0.98, 0.072],
  ]) {
    const center = new THREE.Vector3(x, y, z);
    const axis = new THREE.Vector3(nx, ny, nz).normalize();
    const main = x === 0.63 || x === -0.387;
    const target = new THREE.Vector3(...(x > 0 ? [0.75, 0.07, 0.66] : [-0.28, 0.76, 0.59])).normalize();
    const bend = new THREE.Quaternion().setFromUnitVectors(axis, target);
    const v = new THREE.Vector3();
    const normal = geometry.getAttribute("normal");
    const tangent = geometry.getAttribute("tangent");
    const q = new THREE.Quaternion();
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i);
      offset.subVectors(point, center);
      const depth = offset.dot(axis);
      const r = v.copy(offset).addScaledVector(axis, -depth).length() / radius;
      if (main && depth > -0.205 && depth < 0.035 && r < 1.62) {
        const amount =
          THREE.MathUtils.smoothstep(depth, -0.205, -0.012) * (1 - THREE.MathUtils.smoothstep(r, 1.14, 1.62));
        const shift = x > 0 ? [0.0, 0.028, 0.105] : [0.075, -0.085, 0.0];
        q.identity().slerp(bend, amount);
        point
          .copy(v)
          .multiplyScalar(1 + (x > 0 ? 0.13 : 0.29) * amount)
          .applyQuaternion(q)
          .add(center)
          .addScaledVector(axis, depth);
        point.x += shift[0] * amount;
        point.y += shift[1] * amount;
        point.z += shift[2] * amount;
        position.setXYZ(i, point.x, point.y, point.z);
        v.fromBufferAttribute(normal, i).applyQuaternion(q);
        normal.setXYZ(i, v.x, v.y, v.z);
        if (tangent) {
          v.fromBufferAttribute(tangent, i).applyQuaternion(q);
          tangent.setXYZ(i, v.x, v.y, v.z);
        }
      }
      if (Math.abs(depth) > radius * 0.38 || r >= 1) continue;
      const inside = 1 - THREE.MathUtils.smoothstep(r, 0.75, 0.97);
      point.addScaledVector(main ? target : axis, -inside * radius * 0.33);
      position.setXYZ(i, point.x, point.y, point.z);
      colors.setXYZ(i, 1 - 0.98 * inside, 1 - 0.998 * inside, 1 - 0.997 * inside);
    }
  }
  geometry.setAttribute("color", colors);
}

// Realistic Human Heart by neshallads, CC BY 4.0. The bundled GLB contains
// the source URL and credit. Deform a private copy so other views stay intact.
// Project illustrative branches onto the front surface, then use the same
// contraction targets as the parent mesh to keep them attached in orbit.
export function surfaceBranches(shell: THREE.Mesh) {
  const ray = new THREE.Raycaster();
  shell.geometry.boundsTree = new MeshBVH(shell.geometry);
  shell.raycast = acceleratedRaycast;
  ray.firstHitOnly = true;
  const down = new THREE.Vector3(0, 0, -1);
  // The first two paths follow the interventricular groove and its lateral branch.
  const paths: [number, number[][]][] = [
    [
      0.019,
      [
        [0.185, 0.21],
        [0.178, 0.135],
        [0.12, 0.06],
        [0.044, -0.065],
        [0.02, -0.16],
        [0.047, -0.315],
        [0.103, -0.52],
        [0.095, -0.636],
        [0.17, -0.79],
      ],
    ],
    [
      0.014,
      [
        [0.18, 0.155],
        [0.257, 0.137],
        [0.338, 0.07],
        [0.415, 0.035],
        [0.49, -0.052],
        [0.518, -0.12],
      ],
    ],
    [
      0.011,
      [
        [0.17, 0.13],
        [0.068, 0.104],
        [-0.036, 0.06],
        [-0.18, 0.012],
        [-0.32, -0.1],
        [-0.45, -0.24],
      ],
    ],
    [
      0.008,
      [
        [0.12, 0.06],
        [0.2, 0.018],
        [0.32, -0.05],
        [0.382, -0.146],
        [0.46, -0.225],
      ],
    ],
    [
      0.008,
      [
        [0.035, -0.09],
        [-0.085, -0.166],
        [-0.148, -0.287],
        [-0.24, -0.403],
        [-0.26, -0.478],
      ],
    ],
    [
      0.008,
      [
        [0.044, -0.298],
        [0.17, -0.36],
        [0.235, -0.474],
        [0.337, -0.58],
      ],
    ],
    [
      0.006,
      [
        [0.102, -0.52],
        [0.047, -0.62],
        [0.064, -0.721],
      ],
    ],
    [
      0.005,
      [
        [-0.085, -0.166],
        [-0.21, -0.215],
        [-0.287, -0.31],
        [-0.36, -0.347],
      ],
    ],
    [
      0.006,
      [
        [0.2, 0.018],
        [0.203, -0.073],
        [0.273, -0.171],
        [0.286, -0.31],
      ],
    ],
    [
      0.005,
      [
        [0.337, 0.07],
        [0.435, 0.074],
        [0.529, 0.04],
      ],
    ],
    [
      0.006,
      [
        [0.023, -0.19],
        [0.106, -0.221],
        [0.168, -0.282],
        [0.234, -0.306],
      ],
    ],
    [
      0.005,
      [
        [-0.18, 0.012],
        [-0.194, -0.074],
        [-0.302, -0.18],
      ],
    ],
    [
      0.004,
      [
        [0.104, -0.53],
        [0.173, -0.57],
        [0.25, -0.683],
      ],
    ],
    [
      0.0035,
      [
        [0.272, -0.165],
        [0.361, -0.217],
        [0.399, -0.3],
      ],
    ],
    [
      0.004,
      [
        [0.048, -0.32],
        [-0.04, -0.448],
        [-0.079, -0.55],
      ],
    ],
    [
      0.003,
      [
        [-0.15, -0.29],
        [-0.13, -0.37],
        [-0.18, -0.46],
      ],
    ],
  ];
  const tubes = paths.map(([radius, nodes], i) => {
    const curve = new THREE.CatmullRomCurve3(nodes.map(([x, y]) => new THREE.Vector3(x, y, 2)));
    const samples = curve.getPoints(90).flatMap((p, k) => {
      const u = k / 90;
      p.x += (0.006 * Math.sin(24 * u + i) + 0.003 * Math.sin(47 * u + i)) * Math.sin(Math.PI * u);
      ray.set(p, down);
      const hit = ray.intersectObject(shell, false)[0];
      if (!hit) return [];
      hit.point.z += radius * (0.21 - 0.6 * u ** 6);
      return [hit.point];
    });
    const spine = new THREE.CatmullRomCurve3(samples);
    const n = 80,
      steps = 10;
    const tube = new THREE.TubeGeometry(spine, n, radius, steps, false);
    const attr = tube.getAttribute("position"),
      center = new THREE.Vector3(),
      pos = center.clone();
    for (let j = 0; j <= n; j++) {
      const t = j / n;
      spine.getPointAt(t, center);
      const taper =
        (1 - 0.71 * t) *
        (0.98 + 0.048 * Math.sin(34 * t)) *
        (1 - THREE.MathUtils.smoothstep(t, 0.83, 1)) *
        (i === 0 ? THREE.MathUtils.smoothstep(t, 0, 0.09) : 1);
      for (let k = 0; k <= steps; k++) {
        const idx = j * (steps + 1) + k;
        pos.fromBufferAttribute(attr, idx).lerp(center, 1 - taper);
        attr.setXYZ(idx, pos.x, pos.y, pos.z);
      }
    }
    return tube;
  });
  const tree = mergeGeometries(tubes);
  tubes.forEach((g) => g.dispose());
  addContractions(tree);
  return [tree];
}

// GLTF scenes are shared by the overview and the inference renderer.
// Reuse the expensive surface projection, but keep each renderer's materials local.
const branchCache = new WeakMap<THREE.Group, THREE.BufferGeometry[]>();
export function heartBranches(scene: THREE.Group, mesh: THREE.Mesh) {
  let result = branchCache.get(scene);
  if (!result) {
    result = surfaceBranches(mesh);
    branchCache.set(scene, result);
  }
  return result;
}

function prepareHeart(scene: THREE.Group) {
  const mesh = scene.getObjectByProperty("isMesh", true) as THREE.Mesh<
    THREE.BufferGeometry,
    THREE.MeshStandardMaterial
  >;
  mesh.updateWorldMatrix(true, false);
  const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld).center();
  const height = geometry.boundingBox!.getSize(new THREE.Vector3()).y;
  geometry.scale(2 / height, 2 / height, 2 / height);

  detailVessels(geometry);

  const vessels = rearVessels();
  const branches = heartBranches(scene, new THREE.Mesh(geometry, mesh.material));
  addContractions(geometry);
  addContractions(vessels);
  const material = mesh.material.clone();
  material.vertexColors = true;
  material.metalness = 0;
  material.metalnessMap = null; // Nonmetallic tissue needs no metallic texture sample.
  // Preserve the tissue texture and soften pinpoint highlights.
  material.roughnessMap = null;
  material.roughness = 0.49;
  material.normalScale.setScalar(0.83);
  material.color.setRGB(0.92, 0.305, 0.31);
  material.map!.anisotropy = 4;
  const sweep = { value: 2 };
  const pulseUniforms = {
    beat: { value: 0 },
    artery: { value: 0 },
    lub: { value: 0 },
    dub: { value: 0 },
  };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.sweep = sweep;
    shader.uniforms.beat = pulseUniforms.beat;
    shader.uniforms.artery = pulseUniforms.artery;
    shader.uniforms.lub = pulseUniforms.lub;
    shader.uniforms.dub = pulseUniforms.dub;
    shader.vertexShader =
      "varying vec3 tissuePos;\n" +
      shader.vertexShader.replace(
        "#include <project_vertex>",
        "#include <project_vertex>\ntissuePos=(modelMatrix*vec4(transformed,1.)).xyz;",
      );
    shader.fragmentShader =
      "varying vec3 tissuePos; uniform float sweep, beat, artery, lub, dub;\n" +
      shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `
      float wave=tissuePos.x+sweep+sin(tissuePos.y*5.7)*.095+sin(tissuePos.z*15.)*.035;
      if(sweep<1.5){
        // Sweep light over intact tissue so the vessels never float in space.
        float band=exp(-32.*wave*wave);
        outgoingLight*=mix(vec3(.76,.85,1.06),vec3(1.),smoothstep(-.22,.19,wave));
        outgoingLight+=vec3(.07,.12,.19)*band;
      }
      vec3 eye=normalize(vViewPosition);
      float wallLight=smoothstep(.4,.96,vColor.r);
      float f=pow(1.-clamp(abs(dot(eye,normal)),0.,1.),2.6);
      vec3 R=reflect(-eye,normal);
      float strip=pow(max(0.,dot(normalize(R),normalize(vec3(.86,.54,.43)))),10.);
      float cool=pow(max(0.,dot(normalize(R),normalize(vec3(-.94,.18,.2)))),9.);
      float cardiacFlash=lub+.62*dub;
      float systolicSheen=1.+.48*max(0.,beat)+.36*cardiacFlash;
      float rimPulse=1.+.34*cardiacFlash;
      float lowerMask=1.-smoothstep(-.48,.24,tissuePos.y);
      float flush=(.55*artery+.45*max(0.,beat))*lowerMask;
      float upperMask=smoothstep(.20,.65,tissuePos.y);
      float vesselFlush=artery*upperMask;
      outgoingLight+=f*rimPulse*mix(vec3(.10,.46,.78),vec3(1.,.34,.28),smoothstep(-.4,.47,normal.x));
      outgoingLight+=vec3(1.,.62,.58)*strip*.18*systolicSheen+vec3(.22,.66,1.)*cool*.20*(1.+.28*cardiacFlash);
      // Warm oxygenated subsurface pulse during ejection (kept subtle & anatomical).
      outgoingLight+=vec3(.10,.018,.014)*flush+vec3(.055,.012,.018)*vesselFlush;
      outgoingLight*=mix(vec3(1.06,.68,.83),vec3(1.),smoothstep(-.48,.29,tissuePos.y));
      outgoingLight=mix(vec3(.012,.0002,.002)+vec3(.022,.001,.003)*vColor.r, outgoingLight*vec3(1.,.96,.97),wallLight);
      #include <opaque_fragment>
    `,
    );
  };

  return {
    geometry,
    material,
    vessels,
    branches,
    sweep,
    pulseUniforms,
    anchors: [...landmarks, { at: [0.39, 0.12, 0.38] as const }, { at: [0.38, -0.34, 0.4] as const }].map(
      ({ at }) => {
        const pos = geometry.getAttribute("position"),
          p = new THREE.Vector3(),
          goal = new THREE.Vector3(...at);
        let best = Infinity,
          index = 0;
        for (let i = 0; i < pos.count; i++) {
          const d = p.fromBufferAttribute(pos, i).distanceToSquared(goal);
          if (d < best) {
            best = d;
            index = i;
          }
        }
        return index;
      },
    ),
  };
}

function addContractions(geometry: THREE.BufferGeometry) {
  // Three independent anatomical poses:
  //   0: Ventricular systole — radial squeeze (LV-biased), mid-wall wring,
  //      longitudinal shortening toward the AV groove, helical apical twist.
  //   1: Atrial kick — crisp upper-chamber contraction prior to QRS.
  //   2: Windkessel arterial pulse — subtle radial distension of the aortic
  //      arch & pulmonary trunk delayed behind ventricular ejection.
  const rest = geometry.getAttribute("position");
  const ventricle = rest.clone();
  const atrium = rest.clone();
  const arterial = rest.clone();
  const p = new THREE.Vector3();
  const axis = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < rest.count; i++) {
    p.fromBufferAttribute(rest, i);
    const x = p.x;
    const y = p.y;
    const z = p.z;

    // Lower ventricular free-wall envelope (peaks mid-ventricle, smooth near AV groove)
    const lower = 1 - THREE.MathUtils.smoothstep(y, -0.58, 0.22);
    const midWall = Math.exp(-(((y + 0.34) / 0.42) ** 2));
    // Slight left-ventricular dominance on the anatomical left (+X in viewer space)
    const lvBias = 1 + 0.24 * THREE.MathUtils.smoothstep(x, -0.15, 0.35);

    // Atrial kick centered near the AV plane / upper posterior-right chambers
    const upper = Math.exp(-(((y - 0.14) / 0.23) ** 2));
    atrium.setXYZ(i, x * (1 - 0.088 * upper), y - 0.036 * upper, z * (1 - 0.105 * upper));

    // Windkessel radial expansion of the great vessels (kept anchored at tips)
    const rootMask =
      THREE.MathUtils.smoothstep(y, 0.18, 0.48) * (1 - 0.45 * THREE.MathUtils.smoothstep(y, 0.85, 1.05));
    arterial.setXYZ(i, x * (1 + 0.052 * rootMask), y + 0.012 * rootMask, z * (1 + 0.058 * rootMask));

    // Helical base-to-apex wringing contraction around the sloping long axis
    const centerX = -0.29 * y;
    const local = p.set(x - centerX, y, z);
    local.applyAxisAngle(axis, (0.145 * lower + 0.045 * midWall) * (1 + 0.15 * Math.max(0, -y)));
    const radialX = 0.175 * lower * lvBias + 0.035 * midWall;
    const radialZ = 0.195 * lower + 0.04 * midWall;
    ventricle.setXYZ(
      i,
      centerX + local.x * (1 - radialX),
      y + (0.16 - y) * (0.118 * lower + 0.018 * midWall),
      local.z * (1 - radialZ),
    );
  }
  geometry.morphAttributes.position = [ventricle, atrium, arterial];
}

export const ParticleHeart: React.FC<ParticleHeartProps> = ({
  introActive,
  offscreen,
  pause,
  reset,
  settings,
  onReady,
}) => {
  const { scene } = useHeartAsset();
  const { geometry, material, vessels, branches, anchors, sweep, pulseUniforms } = useMemo(
    () => prepareHeart(scene),
    [scene],
  );
  const heart = useRef<THREE.Mesh>(null);
  const arteries = useRef<(THREE.Mesh | null)[]>([]);
  const ends = useRef<THREE.Mesh>(null);
  const size = useThree((state) => state.size);
  const reduced = useReducedMotion();
  const projected = useMemo(() => new THREE.Vector3(), []);
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, -1), 2), []);
  const locked = useRef(false);
  const pins = useRef<(THREE.Group | null)[]>([]);
  const phaseRef = useRef(0),
    contraction = useRef(0);
  const cavity = useRef<THREE.Mesh>(null);
  const mode = introActive ? "Tissue" : settings.mode;
  const assembly = useRef<number | null>(null);
  const ready = useRef(false);
  // Keep one shader program across the handoff. The reveal uses its own
  // fragment sweep, while the section plane stays outside the anatomy.
  const renderer = useThree(state=>state.gl);
  const world = useThree(state=>state.scene);
  const camera = useThree(state=>state.camera);
  const tissuePlane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, -1), 2), []);
  React.useLayoutEffect(() => {
    material.clippingPlanes = [tissuePlane];
    material.side = THREE.DoubleSide;
    const model = heart.current!;
    let cancelled = false;
    // Signal the first real tissue draw, not the next animation tick. The
    // microtask runs after the renderer finishes the vessels and particles.
    const previous = model.onAfterRender;
    model.onAfterRender = () => {
      model.onAfterRender = previous;
      queueMicrotask(() => {
        if (cancelled || ready.current) return;
        ready.current = true;
        onReady(true);
      });
    };
    // Prelink the complete model without forcing synchronous shader checks
    // on the first visible frame. The renderer still draws other scene layers.
    model.visible = false;
    const show = () => { if (!cancelled) model.visible = true; };
    renderer.compileAsync(world, camera).then(show, show);
    // Upload native-resolution maps while the driver is linking the shaders.
    if (material.map) renderer.initTexture(material.map);
    if (material.normalMap) renderer.initTexture(material.normalMap);
    if (material.metalnessMap) renderer.initTexture(material.metalnessMap);
    const fallback = setTimeout(show, 3200);
    return () => {
      cancelled = true;
      model.onAfterRender = previous;
      clearTimeout(fallback);
    };
  }, [material, tissuePlane, renderer, world, camera, onReady]);
  const turn = useRef(0);
  const speed = useRef(0);
  const orbitPitch = useRef(0);
  useEffect(() => {

    return () => {
      geometry.dispose();
      vessels.dispose();
      branches.forEach((g) => g.dispose());
      material.dispose();
    };
  }, [geometry, material, vessels, onReady]);

  useFrame(({ camera, pointer, clock }, dt) => {
    const model = heart.current!;
    if (offscreen || !model.visible) return;
    const now = performance.now();
    if (!settings.pins) locked.current = false;
    const fixed = settings.pins && locked.current;
    const phase = fixed ? phaseRef.current : (phaseRef.current = settings.beat() % 1);
    const severity = (58 - settings.ef) / 30;
    plane.normal.set(introActive ? 1 : 0, 0, introActive ? 0 : -1);
    if (!introActive || !ready.current) assembly.current = null;
    else if (assembly.current === null) assembly.current = now;
    const t = now - (assembly.current ?? now);
    plane.constant = !introActive && settings.cut ? 0.85 - settings.cut * 0.016 : 2;
    sweep.value = introActive ? -1.1 + 2.3 * THREE.MathUtils.smootherstep(t, 0, 1200) : 2;
    tissuePlane.constant = plane.constant;
    const weights = model.morphTargetInfluences!;
    const cycle = sampleCardiacCycle(phase);
    const efScale = Math.max(0.28, 1 - 0.68 * severity);
    const vWeight = cycle.ventricle * efScale;
    const aWeight = cycle.atrium;
    const artWeight = cycle.artery * efScale;
    const lub = cycle.lub * efScale;
    const dub = cycle.dub * efScale;
    weights[0] = vWeight;
    weights[1] = aWeight;
    weights[2] = artWeight;
    contraction.current = Math.max(0, vWeight);
    pulseUniforms.beat.value = vWeight;
    pulseUniforms.artery.value = artWeight;
    pulseUniforms.lub.value = lub;
    pulseUniforms.dub.value = dub;
    if (cavity.current)
      cavity.current.scale.set(
        (0.182 + 0.03 * severity) * (1 - 0.34 * vWeight),
        0.425 - 0.062 * vWeight,
        0.19 - 0.056 * vWeight,
      );
    pins.current.forEach((g, i) => {
      if (g) model.getVertexPosition(anchors[i], g.position);
    });
    // The vessel walls & coronary branches share all three deformation targets.
    const lips = ends.current!.morphTargetInfluences!;
    lips[0] = vWeight;
    lips[1] = aWeight;
    lips[2] = artWeight;
    arteries.current.forEach((m) => {
      if (m && m.material instanceof THREE.MeshStandardMaterial) {
        // Coronary perfusion surges briskly during ejection & early diastole (post-DUB)
        m.material.emissiveIntensity = 0.05 + 0.38 * artWeight + 0.24 * lub + 0.16 * dub;
      }
      if (m?.morphTargetInfluences) {
        m.morphTargetInfluences[0] = vWeight;
        m.morphTargetInfluences[1] = aWeight;
        m.morphTargetInfluences[2] = artWeight;
      }
    });
    // Crisp ballistic apical impulse ("lub-DUB") layered cleanly over pointer orbit
    model.rotation.z = -0.044 * vWeight - 0.018 * lub + 0.01 * dub + 0.008 * aWeight;
    const fit = Math.min(1, (1.27 * size.width) / size.height);
    const breathScale = 1 + 0.014 * Math.sin(clock.elapsedTime * 1.15);
    const pulseScale = 1 + 0.018 * lub - 0.012 * Math.max(0, vWeight) + 0.008 * dub;
    model.scale.set(
      fit * (1.1 + 0.045 * severity) * breathScale * pulseScale,
      fit * breathScale * (1 - 0.008 * Math.max(0, vWeight) + 0.01 * lub),
      fit * (1 + 0.045 * severity) * breathScale * (1 + 0.022 * lub + 0.01 * dub),
    );
    if (!fixed) {
      model.position.y =
        Math.sin(clock.elapsedTime * 1.05) * 0.016 + 0.036 * vWeight + 0.014 * lub - 0.006 * dub;
      model.position.z = 0.055 * lub + 0.018 * artWeight - 0.012 * dub;
    }
    if (introActive || reset.current || settings.pins || settings.cut) {
      reset.current = false;
      model.rotation.y = -0.33 - (introActive ? .52 * (1 - THREE.MathUtils.smootherstep(t, 0, 1800)) : 0);
      turn.current = 0;
      speed.current = 0;
    } else {
      speed.current = THREE.MathUtils.damp(speed.current, now > pause.current ? 0.072 : 0, 6, dt);
      turn.current += speed.current * Math.min(dt, 0.1);
    }
    const look = introActive || settings.pins || settings.cut || pause.current > now ? 0 : 0.115;
    const damp = THREE.MathUtils.damp;
    if (!introActive) model.rotation.y = damp(model.rotation.y, turn.current - 0.33 + pointer.x * look, 7, dt);
    orbitPitch.current = damp(orbitPitch.current, pointer.y * look, 6, dt);
    model.rotation.x = orbitPitch.current + 0.032 * lub - 0.014 * dub;
    const links = settings.leaders?.current;
    if (!offscreen && links && !introActive && size.width > 0) {
      model.updateMatrixWorld();
      for (let i = 0; i < 2; i++) {
        const group = links.children[i],
          line = group.children[0],
          dot = group.children[1];
        model.getVertexPosition(anchors[landmarks.length + i], projected);
        projected.applyMatrix4(model.matrixWorld).project(camera);
        const x = (1 + projected.x) * 500,
          y = (1 - projected.y) * 500;
        const end = i === 0 ? 273 : 728;
        line.setAttribute("d", "M" + x + " " + y + " L827 " + end + " H862");
        dot.setAttribute("cx", String(x));
        dot.setAttribute("cy", String(y));
      }
    }
  });
  const edgeShader = useMemo(
    () => (shader: THREE.WebGLProgramParametersWithUniforms) => {
      shader.uniforms.planeDepth = {
        get value() {
          return plane.constant;
        },
      };
      shader.vertexShader =
        "varying float worldDepth;\n" +
        shader.vertexShader.replace(
          "#include <project_vertex>",
          "#include <project_vertex>\nworldDepth=(modelMatrix*vec4(transformed,1.)).z;",
        );
      shader.fragmentShader =
        "varying float worldDepth; uniform float planeDepth;\n" +
        shader.fragmentShader.replace(
          "#include <opaque_fragment>",
          `
      float rim = pow(max(0.,1.0-abs(dot(normalize(vViewPosition),normal))),2.5);
      float cutEdge = 1.-smoothstep(.0,.016,abs(planeDepth-worldDepth));
      vec3 reflectDir=reflect(-normalize(vViewPosition),normal);
      float softbox=pow(max(0.,dot(reflectDir,normalize(vec3(-.7,.6,.45)))),12.);
      float strip=pow(max(0.,dot(normalize(reflectDir.xz),normalize(vec2(.88,.45)))),32.);
      outgoingLight+=vec3(.07,.45,.93)*rim*1.8+vec3(.24,.85,1.)*cutEdge*3.;
      #ifdef USE_TRANSMISSION
        outgoingLight+=vec3(.43,.82,1.)*(softbox*1.65+strip*.55);
      #endif
      #include <opaque_fragment>
    `,
        );
    },
    [plane],
  );
  const glass = mode === "Crystal";
  const cloud = mode === "Neural";
  return (
    <mesh ref={heart} args={[geometry]}>
      {mode === "Tissue" ? (
        <primitive object={material} attach="material" />
      ) : glass ? (
        <meshPhysicalMaterial
          onBeforeCompile={edgeShader}
          transmission={0.85}
          ior={1.48}
          clearcoat={1}
          thickness={0.12}
          roughness={0.18}
          color="#94cafa"
          normalMap={material.normalMap}
          normalScale={new THREE.Vector2(0.32, 0.32)}
          transparent
          depthWrite={false}
          opacity={0.78}
          clippingPlanes={[plane]}
        />
      ) : (
        <meshBasicMaterial
          visible={!cloud}
          wireframe
          color={settings.color}
          transparent
          opacity={0.135}
          depthWrite={false}
          clippingPlanes={[plane]}
        />
      )}
      <mesh ref={ends} args={[vessels]} visible={mode === "Tissue"}>
        <meshStandardMaterial
          vertexColors={mode === "Tissue"}
          color={mode === "Tissue" ? "white" : "#81dfff"}
          clippingPlanes={[plane]}
          roughness={0.53}
          side={THREE.DoubleSide}
        />
      </mesh>
      {(glass || mode === "Tissue") &&
        branches.map((g, i) => (
          <mesh
            key={i}
            args={[g]}
            ref={(m) => {
              arteries.current[i] = m;
            }}
          >
            {glass ? (
              <meshBasicMaterial color="#80e8ff" clippingPlanes={[plane]} />
            ) : (
              <meshStandardMaterial color="#b43321" emissive="#ff592f" roughness={0.31} clippingPlanes={[plane]} />
            )}
          </mesh>
        ))}
      {(cloud || glass || introActive) && (
        <Particles
          geometry={geometry}
          settings={settings}
          phase={phaseRef}
          contraction={contraction}
          intro={!!introActive}
          sweep={sweep}
          assembly={assembly}
          plane={plane}
        />
      )}
      {(glass || mode === "Flow" || settings.cut > 0) && <Flow phase={phaseRef} plane={plane} />}
      {settings.cut > 0 && (
        <mesh ref={cavity} position={[0.21, -0.34, -0.035]} rotation-z={0.22}>
          <sphereGeometry args={[1, 64, 48]} />
          <meshStandardMaterial
            onBeforeCompile={edgeShader}
            color="#061422"
            emissive="#041327"
            side={THREE.BackSide}
            clippingPlanes={[plane]}
          />
        </mesh>
      )}
      {settings.pins &&
        !introActive &&
        landmarks.map(({ name }, i) => (
          <group
            key={name}
            ref={(g) => {
              pins.current[i] = g;
            }}
          >
            <Html center zIndexRange={[9, 5]}>
              <button
                type="button"
                className="anatomy-pin"
                title={name}
                aria-label={name}
                onPointerEnter={() => (locked.current = true)}
                onPointerLeave={() => (locked.current = false)}
                aria-pressed={settings.focus === i}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  settings.inspect(i);
                }}
              >
                {i + 1}
              </button>
            </Html>
          </group>
        ))}
    </mesh>
  );
};
