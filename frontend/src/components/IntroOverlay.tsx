import React, { useLayoutEffect, useRef } from "react";
import { ArrowRight } from "lucide-react";
import { useReducedMotion } from "../hooks/useReducedMotion";
import "./intro.css";

interface IntroOverlayProps {
  onComplete: () => void;
  onProgressUpdate: (progress: number) => void;
}

export const IntroOverlay: React.FC<IntroOverlayProps> = ({ onComplete, onProgressUpdate }) => {
  const reduced = useReducedMotion();
  const veil = useRef<HTMLDivElement>(null);
  const skip = useRef<() => void>(() => {});
  useLayoutEffect(() => {
    const overlay = veil.current!;
    delete overlay.dataset.live;
    delete overlay.dataset.exit;
    const model = document.querySelector<HTMLElement>(".ec-model");
    const screen = model?.closest<HTMLElement>(".echo-start");
    const animations: Animation[] = [];
    const caption = overlay.querySelector<HTMLElement>(".intro-caption")!;
    const groups = [
      ".echo-header",
      ".ec-copy",
      ".ec-actions",
      ".ec-panels",
      ".heart-dock,.ec-disclaimer,.ec-credit",
    ];
    const underneath = document.querySelectorAll<HTMLElement>(groups.join(","));
    underneath.forEach(el => { el.inert = true; });
    let done = false;
    let live = false;
    let exitTimer = 0;
    const complete = () => {
      if (done) return;
      done = true;
      onProgressUpdate(1);
      onComplete();
    };
    skip.current = () => exit(true);
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter") {
        e.preventDefault();
        exit(true);
      }
    };
    // Keep the canvas at its final layout dimensions throughout the intro.
    // Only the compositor transform changes, so WebGL never needs to resize.
    const center = () => {
      if (!model || overlay.hasAttribute("data-exit")) return;
      model.style.transform = "none";
      const rect = model.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const bottom = caption.offsetTop;
      // Use the same projected size for the opening frames and the WebGL
      // camera, including the portrait fit applied by ParticleHeart.
      const size = Math.min(bottom * .91, innerWidth * .94);
      const scale = size / Math.min(rect.height, rect.width * 1.27);
      const x = innerWidth / 2 - rect.x - rect.width / 2;
      const y = bottom * .52 - rect.y - rect.height / 2;
      model.style.transform = `translate3d(${x}px,${y}px,0) scale(${scale})`;
    };
    if (screen) screen.scrollTop = 0;
    center();
    const resize = new ResizeObserver(center);
    if (model) resize.observe(model);
    window.addEventListener("resize", center);
    window.addEventListener("keydown", key);
    const exit = (fast = false) => {
      if (done) return;
      if (overlay.hasAttribute("data-exit")) return;
      observer.disconnect();
      clearTimeout(timeout);
      clearTimeout(exitTimer);
      resize.disconnect();
      overlay.dataset.exit = "";

      const glideMs = fast ? 520 : 1200;
      const fadeMs = fast ? 340 : 900;
      const smoothEase = "cubic-bezier(0.22, 1, 0.36, 1)";
      const glideEase = "cubic-bezier(0.16, 1, 0.3, 1)";

      if (model) {
        const fromTransform = model.style.transform || "none";
        if (fromTransform !== "none") {
          animations.push(
            model.animate(
              [{ transform: fromTransform }, { transform: "none" }],
              { duration: glideMs, easing: glideEase, fill: "both" },
            ),
          );
        } else {
          model.style.removeProperty("transform");
        }
      }

      // Gently dissolve the intro caption & veil
      animations.push(
        overlay.animate(
          [
            { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" },
            { opacity: 0, transform: "translate3d(0, -10px, 0) scale(0.985)" },
          ],
          { duration: fadeMs, easing: smoothEase, fill: "both" },
        ),
      );

      // Slow, silky staggered pop-up of every UI layer
      groups.forEach((selector, i) => {
        const delay = fast ? 80 + i * 55 : 260 + i * 210;
        const duration = fast ? 420 : 920;
        document.querySelectorAll(selector).forEach((el) => {
          animations.push(
            el.animate(
              [
                {
                  opacity: 0,
                  transform: i === 0 ? "translate3d(0, -14px, 0)" : "translate3d(0, 26px, 0) scale(0.965)",
                },
                {
                  opacity: 1,
                  transform: "translate3d(0, 0, 0) scale(1)",
                },
              ],
              { duration, delay, easing: glideEase, fill: "both" },
            ),
          );
        });
      });

      // Let the browser finish every staggered pop-up smoothly.
      void Promise.allSettled(animations.map(a => a.finished)).then(complete);
    };
    const start = () => {
      if (done || live) return;
      const ready = model?.querySelector<HTMLElement>("[data-ready]");
      if (!ready) return;
      center();
      live = true;
      observer.disconnect();
      clearTimeout(timeout);
      overlay.dataset.live = "";
      const duration = ready.dataset.ready === "fallback" ? 1600 : 2800;
      const track = overlay.querySelector("b");
      if (track)
        animations.push(
          track.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], {
            duration,
            easing: "cubic-bezier(0.25, 0.1, 0.25, 1)",
            fill: "both",
          }),
        );
      exitTimer = window.setTimeout(() => exit(false), duration);
    };
    const observer = new MutationObserver(start);
    if (model)
      observer.observe(model, {
        subtree: true,
        attributes: true,
        attributeFilter: ["data-ready"],
        childList: true,
      });
    const timeout = window.setTimeout(() => {
      observer.disconnect();
      exit(false);
    }, 4500);
    start();
    return () => {
      done = true;
      clearTimeout(timeout);
      clearTimeout(exitTimer);
      observer.disconnect();
      resize.disconnect();
      window.removeEventListener("resize", center);
      window.removeEventListener("keydown", key);
      animations.forEach((animation) => animation.cancel());
      underneath.forEach(el => { el.inert = false; });
      model?.style.removeProperty("transform");
    };
  }, [onComplete, onProgressUpdate, reduced]);
  return (
    <div ref={veil} className="intro-veil" role="dialog" aria-label="EchoNet intro" aria-modal="true">
      <div className="intro-caption">
        <strong>
          EchoNet-<em>AI</em>
        </strong>
        <p>CARDIAC IMAGING RESEARCH</p>
        <div className="intro-track">
          <b />
        </div>
      </div>
      <button onClick={() => skip.current()}>
        Skip intro <ArrowRight size={15} />
      </button>
    </div>
  );
};
