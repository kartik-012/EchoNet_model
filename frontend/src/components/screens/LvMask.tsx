import React, { useId, useLayoutEffect, useRef } from "react";
import { publicDemo, type StudyResult } from "../../lib/api";
import { lvFrame, lvPath } from "./lvGeometry";

import { useHeat, paintHeat } from "./heatDisplay";

// Hold decoded source images for the lifetime of the study. Updating an img
// src on every tick can leave the previous decoded image on screen for a paint.
const scans = new WeakMap<string[], Promise<HTMLImageElement[]>>();
export function prepareScans(frames: string[]) {
  const cached = scans.get(frames);
  if (cached) return cached;
  const job = Promise.all(frames.map(async src => {
    const img = new Image();
    img.src = src;
    await img.decode();
    return img;
  }));
  scans.set(frames, job);
  job.catch(() => scans.delete(frames));
  return job;
}

export function ScanFrame({ frames, frame, alt }: { frames: string[]; frame: number; alt: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = React.useState<{key: string[]; images: HTMLImageElement[]}>();
  useLayoutEffect(() => {
    let live = true;
    prepareScans(frames).then(images => {
      if (live) setReady({key:frames, images});
    }, () => {});
    return () => { live = false; };
  }, [frames]);
  const image = ready?.key === frames ? ready.images[frame] : undefined;
  useLayoutEffect(() => {
    if (image) canvas.current?.getContext("2d")?.drawImage(image, 0, 0);
  }, [image]);
  if (!image) return <img alt={alt} src={frames[frame]} decoding="sync" draggable={false} />;
  return <canvas ref={canvas} width={image.naturalWidth} height={image.naturalHeight}
    aria-label={alt} style={{position:"absolute", inset:0, width:"100%", height:"100%", objectFit:"contain"}} />;
}

export type MaskStyle = "Off" | "Outline" | "Filled";
type Props = React.PropsWithChildren<{
  contours: StudyResult["lvContours"];
  frame: number;
  frames?: string[];
  threshold?: number;
  mode?: MaskStyle;
  split?: number;
  opacity?: number;
}>;

// The clip and the visible stroke reference the same animated SVG path.
// Keeping the clip mounted in Off mode prevents an unmasked flash.
export function LvMask({ contours, frame, mode = "Off", split = 0, opacity = 1, frames, threshold = 0, children }: Props) {
  const id = "lv" + useId().replace(/:/g, "");
  const canvas = useRef<HTMLCanvasElement>(null);
  const maps = useHeat(frames);
  const target = lvFrame(contours, frame);
  // Paint all three layers during the same React commit. A separate tween
  // would leave the prior mask over the new ultrasound, especially at wrap.
  const heat = maps?.[frame];
  const fullFrame = publicDemo && !contours;
  useLayoutEffect(() => {
    if ((target || fullFrame) && heat && canvas.current) paintHeat(canvas.current, heat, threshold);
  }, [target, fullFrame, heat, threshold]);
  if (!target && !fullFrame) return null;
  return <>
    <span className="lv-window" style={{ opacity, clipPath: "inset(0 0 0 " + split + "%)" }}>
      <span className="lv-crop" style={{ clipPath: fullFrame ? "none" : "url(#" + id + ")" }}>
        {heat ? <canvas ref={canvas} width={112} height={112} aria-label="Grad-CAM"
          style={{width:"100%",height:"100%",display:"block"}} /> : children}
      </span>
    </span>
    {target && <svg className="lv-mask" viewBox="0 0 112 112" aria-label="Estimated LV cavity" aria-hidden={mode === "Off"}>
      <defs>
        <clipPath id={id} clipPathUnits="objectBoundingBox">
          <use href={"#" + id + "curve"} transform={"scale(" + 1/112 + ")"} />
        </clipPath>
      </defs>
      <path d={lvPath(target)} id={id + "curve"} stroke={mode === "Off" ? "none" : "#9ee9ff"}
        strokeWidth="1.8" vectorEffect="non-scaling-stroke" strokeLinejoin="round"
        fill={mode === "Filled" ? "#46e3dc" : "none"} fillOpacity=".23" />
      <circle cx={target[0][0]} cy={target[0][1]} r="1.28" fill="#36efc7" stroke="#bbfff4" strokeWidth=".22"
        visibility={mode === "Off" ? "hidden" : "visible"} />
    </svg>}
  </>;
}
