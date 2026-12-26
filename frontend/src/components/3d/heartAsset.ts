import { useEffect, useState } from "react";
import { useLoader } from "@react-three/fiber";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";

const draco = new DRACOLoader().setDecoderPath("/models/draco/").setWorkerLimit(1);
const compact = "/models/heart-compact.glb";
let upgrade: Promise<GLTF | null> | undefined;

export function useHeartAsset() {
  const preview = useLoader(GLTFLoader, compact, loader => loader.setDRACOLoader(draco));
  const [full, setFull] = useState<GLTF | null>(null);
  useEffect(() => {
    const link = (navigator as Navigator & {connection?: {saveData:boolean; effectiveType:string; downlink:number}}).connection;
    if (link && (link.saveData || link.effectiveType !== "4g" || link.downlink < 5)) return;
    let alive = true;
    const load = () => {
      upgrade ??= new GLTFLoader().loadAsync("/models/heart.glb").catch(() => null);
      upgrade.then(model => { if (alive && model) setFull(model); });
    };
    const id = window.requestIdleCallback?.(load);
    return () => { alive = false; if (id !== undefined) window.cancelIdleCallback(id); };
  }, []);
  return full ?? preview;
}
