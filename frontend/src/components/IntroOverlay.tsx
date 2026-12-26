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
    const opening = document.querySelector<HTMLVideoElement>("#opening-heart");
    // Let the browser dispatch the model and scene requests before video decode.
    if (opening && !reduced) void opening.play().catch(() => {});
    const releaseOpening = () => {
      opening?.pause();
      opening?.remove();
    };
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
      releaseOpening();
      onProgressUpdate(1);
      onComplete();
    };
    skip.current = () => exit();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter") {
        e.preventDefault();
        exit();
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
    const exit = () => {
      if (done || reduced) return complete();
      if (overlay.hasAttribute("data-exit")) return;
      observer.disconnect();
      clearTimeout(timeout);
      clearTimeout(exitTimer);
      resize.disconnect();
      overlay.dataset.exit = "";
      if (live && model) {
        animations.push(
          model.animate([{ transform: model.style.transform }, { transform: "none" }], {
            duration: 510,
            easing: "cubic-bezier(.42,0,.16,1)",
            fill: "both",
          }),
        );
      } else if (model) {
        model.style.removeProperty("transform");
      }
      animations.push(overlay.animate([{ opacity: 1 }, { opacity: 0 }], { duration: live ? 220 : 160, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "both" }));
      groups.forEach((selector, i) =>
        document.querySelectorAll(selector).forEach((el) => {
          animations.push(
            el.animate(
              [
                { opacity: 0, translate: i ? "0 12px" : "0 0" },
                { opacity: 1, translate: "0 0" },
              ],
              { duration: live ? 310 : 215, delay: live ? 65 + i * 30 : i * 18, easing: "cubic-bezier(.22,.78,.22,1)", fill: "both" },
            ),
          );
        }),
      );
      // Let the browser finish the actual slide, even after a slow frame.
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
      if (opening) overlay.dataset.opening = "";
      overlay.dataset.live = "";
      opening?.addEventListener("transitionend", releaseOpening, { once: true });
      const duration = ready.dataset.ready === "fallback" ? 390 : 980;
      const track = overlay.querySelector("b");
      if (track && !reduced)
        animations.push(
          track.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], {
            duration,
            easing: "cubic-bezier(.32,.08,.35,1)",
            fill: "both",
          }),
        );
      exitTimer = window.setTimeout(exit, reduced ? 0 : duration);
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
      if (reduced) complete();
      else { observer.disconnect(); exit(); }
    }, reduced ? 400 : 2300);
    start();
    return () => {
      done = true;
      clearTimeout(timeout);
      clearTimeout(exitTimer);
      observer.disconnect();
      resize.disconnect();
      opening?.removeEventListener("transitionend", releaseOpening);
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
      <button autoFocus onClick={() => skip.current()}>
        Skip intro <ArrowRight size={15} />
      </button>
    </div>
  );
};
