import { useEffect, useRef, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Pause, Play } from "lucide-react";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { createHeart, flowPainter } from "./heartCycle";

// Slow illustrative cycle, independent of the study's EF or measured frame rate.
const filling = 820;
const cycle = 1380;
const ease = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, x)));
function contraction(ms: number) {
  if (ms >= filling) return ease((ms - filling) / 465);
  // Rapid early filling, a short plateau and a smaller atrial contribution.
  return 1 - 0.82 * ease(ms / 395) - 0.18 * ease((ms - 595) / 225);
}

export function FlowHeart({ active }: { active: boolean }) {
  const reduced = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const [pumping, setPumping] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const image = useRef<HTMLImageElement>(null);
  const surface = useRef<HTMLCanvasElement>(null);
  const flow = useRef<HTMLCanvasElement>(null);
  const leader = useRef<SVGPathElement>(null);
  const dot = useRef<SVGCircleElement>(null);
  const select = useRef<(pump: boolean) => void>(() => {});
  const clock = useRef({ ms: 0, strength: 1, mix: 0, travel: 0.12, pump: false });
  const running = active && !paused && !reduced;
  const animate = useRef<() => void>(() => {});
  const run = useRef(running);

  useEffect(() => {
    run.current = running;
    animate.current();
  }, [running]);

  useEffect(() => {
    const img = image.current,
      canvas = surface.current,
      ctx = flow.current?.getContext("2d");
    if (!loaded || !img || !canvas || !ctx) return;
    const paint = flowPainter(ctx);
    const state = clock.current;
    let heart: ReturnType<typeof createHeart> = null;
    try {
      heart = createHeart(canvas, img);
    } catch {
      /* Retain the cutaway on non-WebGL devices. */
    }
    const syncSurface = () => {
      img.hidden = !!heart && !heartLost;
      canvas.hidden = !img.hidden;
    };
    let heartLost = false;
    syncSurface();
    let frame = 0,
      last = 0;
    function draw(time: number) {
      const dt = last ? Math.max(0, Math.min(time - last, 64)) : 0;
      last = time;
      state.ms = (state.ms + dt) % cycle;
      const pump = state.ms >= filling;
      if (state.pump !== pump) {
        state.pump = pump;
        setPumping(pump);
      }
      const target = contraction(state.ms);
      const blend = 1 - Math.exp(-dt / 35);
      state.strength += (target - state.strength) * blend;
      state.mix += (Number(pump) - state.mix) * blend;
      state.travel = (state.travel + dt * (0.00094 + 0.00054 * state.mix)) % 1;
      const force = state.strength;
      if (heart && !heartLost) heart.draw(force);
      else img!.style.transform = "scale(" + (1 - 0.04 * force) + ")";
      const [x, y] = paint(state.mix, state.travel, force);
      leader.current?.setAttribute("d", "M" + x + " " + y + " L359 204 H423");
      dot.current?.setAttribute("cx", String(x));
      dot.current?.setAttribute("cy", String(y));
      if (run.current && !document.hidden) frame = requestAnimationFrame(draw);
    }
    function restart() {
      cancelAnimationFrame(frame);
      last = 0;
      if (!document.hidden) draw(performance.now());
    }
    const lost = () => {
      heartLost = true;
      syncSurface();
      restart();
    };
    const restored = () => {
      heartLost = false;
      syncSurface();
      restart();
    };
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", restored);
    document.addEventListener("visibilitychange", restart);
    animate.current = restart;
    // Upgrade the texture in place without resetting the beat or the user's pause.
    const full = new Image();
    full.decoding = "async";
    full.onload = () => {
      if (heart) heart.upgrade(full);
      else img.src = full.src;
      restart();
    };
    full.src = "/models/ventricle.png";
    select.current = (pump) => {
      state.ms = (pump ? filling : 0) + (run.current ? 0 : 275);
      if (!run.current) {
        state.strength = contraction(state.ms);
        state.mix = Number(pump);
      }
      restart();
    };
    restart();
    return () => {
      full.onload = null;
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", restart);
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restored);
      heart?.dispose();
      img.hidden = false;
      animate.current = () => {};
      select.current = () => {};
    };
  }, [loaded]);

  return (
    <>
      <figure
        className="ps-figure"
        data-pump={pumping}
        data-paused={!running}
        aria-label="Illustration of the left ventricle filling and pumping"
      >
        <div className="ps-heart flow-heart">
          <img
            ref={image}
            onLoad={() => setLoaded(true)}
            alt="Illustrative cutaway of the heart"
            src="/models/ventricle-start.webp"
            onError={(event) => {
              if (!event.currentTarget.src.endsWith(".png")) event.currentTarget.src = "/models/ventricle.png";
            }}
          />
          <canvas className="ps-mesh" ref={surface} width="1000" height="1000" aria-hidden="true" />
          <canvas ref={flow} width="840" height="840" aria-hidden="true" />
          <svg viewBox="0 0 420 420" aria-hidden="true">
            <path ref={leader} d="M268 261 L359 204 H423" stroke="#e7dcff" strokeWidth="1.25" fill="none" />
            <circle ref={dot} cx="268" cy="261" r="4" fill="white" />
          </svg>
          <div className="ps-caption">
            <span>Illustration</span>
            <b>Left ventricle</b>
            <small>{pumping ? "Blood flows out to the body." : "Blood fills the chamber."}</small>
          </div>
        </div>
      </figure>
      <div className="ps-controls" role="group" aria-label="Illustrated blood flow">
        <button aria-pressed={!pumping} onClick={() => select.current(false)}>
          <ArrowDownLeft /> Filling
        </button>
        <button aria-pressed={pumping} onClick={() => select.current(true)}>
          <ArrowUpRight /> Pumping
        </button>
        {!reduced && (
          <button
            className="ps-play"
            aria-label={paused ? "Resume blood flow" : "Pause blood flow"}
            title={paused ? "Resume blood flow" : "Pause blood flow"}
            onClick={() => setPaused(!paused)}
          >
            {paused ? <Play /> : <Pause />}
          </button>
        )}
      </div>
    </>
  );
}
