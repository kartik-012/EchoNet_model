import { useEffect, useRef } from "react";
import { CatmullRomCurve3, Vector3 } from "three";
import { useReducedMotion } from "../../hooks/useReducedMotion";

// Coordinates in the square cutaway artwork. Depth is relative to its image plane.
const paths = [
  [
    [281, 147, 0],
    [254, 163, 6],
    [251, 197, 10],
    [260, 246, 5],
    [238, 307, 0],
  ],
  [
    [236, 271, 0],
    [228, 209, 2],
    [199, 163, 4],
    [190, 116, 6],
    [211, 69, 8],
    [252, 56, 3],
    [276, 78, 0],
  ],
].map((points) => new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(x, y, z))));

export function FlowHeart({ pumping, active, paused }: { pumping: boolean; active: boolean; paused: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const clock = useRef(0);
  const reduced = useReducedMotion();
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx || !active) return;
    const curve = paths[Number(pumping)];
    const point = new Vector3(),
      tangent = new Vector3();
    let id = 0;
    let last = performance.now();
    const draw = (time: number) => {
      if (!paused && !reduced) clock.current += Math.min(time - last, 50);
      last = time;
      const now = clock.current;
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      ctx.clearRect(0, 0, 420, 420);
      ctx.strokeStyle = "#78f6ffb3";
      ctx.shadowColor = pumping ? "#ff8db1" : "#49deff";
      ctx.shadowBlur = 9;
      ctx.beginPath();
      for (let i = 0; i <= 80; i++) {
        curve.getPointAt(i / 80, point);
        ctx.lineTo(point.x, point.y);
      }
      ctx.stroke();
      for (let i = 0; i < 63; i++) {
        const arrow = i < 3;
        const t = (now / 2150 + (arrow ? i / 3 : i * 0.618) + 0.12) % 1;
        curve.getPointAt(t, point);
        curve.getTangentAt(t, tangent);
        const angle = i * 4.1 + t * 8;
        const radius = arrow ? 0 : (3 + (i % 8)) * Math.sin(t * Math.PI);
        const offset = Math.cos(angle) * radius;
        const scale = 120 / (120 - point.z - radius * Math.sin(angle));
        ctx.save();
        ctx.translate(
          210 + (point.x - 210) * scale - tangent.y * offset,
          210 + (point.y - 210) * scale + tangent.x * offset,
        );
        ctx.rotate(Math.atan2(tangent.y, tangent.x));
        ctx.scale(scale, scale);
        ctx.globalAlpha = Math.min(1, t * 9, (1 - t) * 9) * (arrow ? 1 : 0.6);
        ctx.fillStyle = arrow ? "#ffffff" : pumping ? "#ffb0cc" : "#60fcff";
        ctx.beginPath();
        if (arrow) {
          ctx.moveTo(7, 0);
          ctx.lineTo(-5, 5);
          ctx.lineTo(-3, 0);
          ctx.lineTo(-5, -5);
        } else ctx.arc(0, 0, scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      if (!reduced && !paused) id = requestAnimationFrame(draw);
    };
    draw(reduced ? 0 : performance.now());
    return () => cancelAnimationFrame(id);
  }, [pumping, active, reduced, paused]);
  return (
    <figure className="ps-figure" data-pump={pumping} data-paused={paused}>
      <div className="ps-heart flow-heart">
        <img alt="Illustrative cutaway of the heart" src="/models/ventricle.png" />
        <i />
        <canvas ref={ref} width="840" height="840" aria-hidden="true" />
        <svg viewBox="0 0 420 420" aria-hidden="true">
          <path d="M268 261 L359 204 H423" stroke="#e7dcff" strokeWidth="1.25" fill="none" />
          <circle cx="268" cy="261" r="4" fill="white" />
        </svg>
        <div className="ps-caption">
          <span>Illustration</span>
          <b>Left ventricle</b>
          <small aria-live="polite">{pumping ? "Blood flows out to the body." : "Blood fills the chamber."}</small>
        </div>
      </div>
    </figure>
  );
}
