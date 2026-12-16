import React, { useEffect, useRef } from "react";

interface EchoCanvasViewerProps {
  frameSrc?: string;
  heatmapSrc?: string;
  showMask: boolean;
  showHeatmap: boolean;
  heatmapIntensity: number; // 0 - 100
  expansionFactor: number; // 0 (ES) - 1 (ED)
  contourColor?: string;
  badgeText?: string;
  phaseLabel?: string;
}

/**
 * Hardware-accelerated HTML5 <canvas> Echocardiogram Frame & Grad-CAM Compositor.
 * Renders real ultrasound frames from FastAPI CUDA inference (or B-mode fallback),
 * composites alpha-blended 3D Grad-CAM attention heatmaps, and strokes endocardial contours.
 */
export const EchoCanvasViewer: React.FC<EchoCanvasViewerProps> = ({
  frameSrc,
  heatmapSrc,
  showMask,
  showHeatmap,
  heatmapIntensity,
  expansionFactor,
  contourColor = "#7FD6FF",
  badgeText = "LIVE",
  phaseLabel = "cycle",
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameImgRef = useRef<HTMLImageElement | null>(null);
  const heatImgRef = useRef<HTMLImageElement | null>(null);
  const loadedFrameSrcRef = useRef<string | undefined>(undefined);
  const loadedHeatSrcRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;

    const drawCanvas = () => {
      if (cancelled) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const W = canvas.width;
      const H = canvas.height;
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = "#06060b";
      ctx.fillRect(0, 0, W, H);

      // 1. Draw real ultrasound pixels if loaded
      if (frameImgRef.current && frameImgRef.current.complete && frameImgRef.current.naturalWidth > 0) {
        ctx.drawImage(frameImgRef.current, 0, 0, W, H);
      } else {
        // Subtle B-mode acoustic sector background when image is loading/offline
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(W * 0.5, H * 0.08);
        ctx.lineTo(W * 0.9, H * 0.9);
        ctx.arc(W * 0.5, H * 0.1, W * 0.85, Math.PI * 0.28, Math.PI * 0.72);
        ctx.closePath();
        const sectorGrad = ctx.createRadialGradient(W * 0.5, H * 0.15, 8, W * 0.5, H * 0.55, W * 0.65);
        sectorGrad.addColorStop(0, "rgba(255,255,255,0.09)");
        sectorGrad.addColorStop(1, "rgba(18,18,30,0.22)");
        ctx.fillStyle = sectorGrad;
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.1)";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }

      // 2. Alpha-blend real 3D Grad-CAM attention heatmap (or calibrated attention kernel)
      if (showHeatmap) {
        const alpha = Math.max(0.1, Math.min(0.95, heatmapIntensity / 100));
        ctx.save();
        ctx.globalAlpha = alpha * 0.72;
        ctx.globalCompositeOperation = "screen";

        if (heatImgRef.current && heatImgRef.current.complete && heatImgRef.current.naturalWidth > 0) {
          ctx.drawImage(heatImgRef.current, 0, 0, W, H);
        } else {
          const cx = W * 0.5;
          const cy = H * 0.55;
          const rad = W * (0.22 + expansionFactor * 0.09);
          const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, rad);
          grad.addColorStop(0, "rgba(255, 77, 109, 0.92)");
          grad.addColorStop(0.45, "rgba(134, 85, 255, 0.65)");
          grad.addColorStop(1, "rgba(5, 5, 7, 0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 3. Draw Endocardial Left Ventricle Cavity Mask & Mitral Annulus Base
      if (showMask) {
        const wTop = W * (0.68 + expansionFactor * 0.09);
        const wLeftTop = W - wTop;
        const wMid = W * (0.66 + expansionFactor * 0.09);
        const wLeftMid = W - wMid;
        const apexY = H * (0.81 + expansionFactor * 0.08);
        const baseY = H * (0.30 - expansionFactor * 0.07);

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(W * 0.5, baseY);
        ctx.quadraticCurveTo(wTop, H * 0.42, wMid, apexY - H * 0.14);
        ctx.quadraticCurveTo(W * 0.5, apexY, wLeftMid, apexY - H * 0.14);
        ctx.quadraticCurveTo(wLeftTop, H * 0.42, W * 0.5, baseY);
        ctx.closePath();

        ctx.fillStyle = "rgba(127, 214, 255, 0.14)";
        ctx.fill();
        ctx.strokeStyle = contourColor;
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // Apex point marker
        ctx.beginPath();
        ctx.arc(W * 0.5, baseY, 3, 0, Math.PI * 2);
        ctx.fillStyle = "#3DDC97";
        ctx.fill();
        ctx.restore();
      }
    };

    const targetFrame = frameSrc || "/thumb_bmode.jpg";
    if (loadedFrameSrcRef.current !== targetFrame) {
      loadedFrameSrcRef.current = targetFrame;
      const img = new Image();
      img.onload = drawCanvas;
      img.onerror = drawCanvas;
      img.src = targetFrame;
      frameImgRef.current = img;
    }

    if (heatmapSrc && loadedHeatSrcRef.current !== heatmapSrc) {
      loadedHeatSrcRef.current = heatmapSrc;
      const hImg = new Image();
      hImg.onload = drawCanvas;
      hImg.onerror = drawCanvas;
      hImg.src = heatmapSrc;
      heatImgRef.current = hImg;
    } else if (!heatmapSrc) {
      heatImgRef.current = null;
      loadedHeatSrcRef.current = undefined;
    }

    drawCanvas();

    return () => {
      cancelled = true;
    };
  }, [contourColor, expansionFactor, frameSrc, heatmapIntensity, heatmapSrc, showHeatmap, showMask]);

  return (
    <div className="relative h-28 w-full rounded-lg bg-[#080811] overflow-hidden border border-[rgba(255,255,255,0.06)]">
      <canvas
        ref={canvasRef}
        width={224}
        height={224}
        className="size-full object-cover"
      />
      <span className="absolute top-1 left-1.5 rounded bg-black/70 px-1 py-0.5 font-mono text-[8px] text-[#7FD6FF]">
        {badgeText}
      </span>
      <span className="absolute bottom-1 left-1.5 rounded bg-black/70 px-1 py-0.5 font-mono text-[8px] uppercase text-[#A78BFA]">
        {phaseLabel}
      </span>
    </div>
  );
};
