import { useLayoutEffect, useRef, useState } from "react";
import type { ScreenId } from "../components/Navbar";

const order: ScreenId[] = ["start", "upload", "processing", "dashboard"];

export function useStepHighlight(reduced: boolean) {
  const highlightRef = useRef<HTMLSpanElement>(null);
  const hovered = useRef<HTMLButtonElement | null>(null);

  function align(options?: KeyframeAnimationOptions, preview = false) {
    const pill = highlightRef.current;
    const nav = pill?.parentElement;
    if (!preview) {
      hovered.current?.removeAttribute("data-preview");
      hovered.current = null;
    }
    const tab = hovered.current ?? nav?.querySelector<HTMLButtonElement>('button[aria-current="step"]');
    if (!pill || !nav || !tab) return;
    // All four slots are equal. Retarget one compositor transition from
    // its current painted position, including interrupted clicks and reversals.
    const index = Array.prototype.indexOf.call(nav.querySelectorAll("button"), tab);
    const destination = index * 100 + "%";
    if (pill.style.translate === destination) return;
    pill.style.transitionDuration = reduced || !options ? "0ms" : options.duration + "ms";
    pill.style.transitionTimingFunction = options?.easing ?? "ease";
    pill.style.translate = destination;
  }

  useLayoutEffect(() => {
    const nav = highlightRef.current!.parentElement!;
    const preview = (tab: HTMLButtonElement | null) => {
      if (tab === hovered.current) return;
      const active = nav.querySelector("button[aria-current]");
      const sameTarget = (hovered.current ?? active) === (tab ?? active);
      hovered.current?.removeAttribute("data-preview");
      hovered.current = tab;
      tab?.setAttribute("data-preview", "");
      if (sameTarget) return;
      align(reduced ? undefined : {
        duration: 380, easing: "cubic-bezier(.22,.8,.2,1)", fill: "backwards",
      }, true);
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const tab = (event.target as Element).closest("button");
      // Chevrons and padding are part of the same hover region.
      if (!tab) return;
      if (!reduced) {
        const rect = tab.getBoundingClientRect();
        const x = Math.round(100 * (event.clientX - rect.left) / rect.width);
        nav.style.setProperty("--tab-light", `${x}%`);
      }
      preview(tab);
    };
    const leave = () => {
      nav.style.removeProperty("--tab-light");
      preview(null);
    };
    nav.addEventListener("pointermove", move);
    nav.addEventListener("pointerleave", leave);
    nav.addEventListener("pointercancel", leave);
    align();
    return () => {
      nav.removeEventListener("pointermove", move);
      nav.removeEventListener("pointerleave", leave);
      nav.removeEventListener("pointercancel", leave);
    };
  }, [reduced]);
  return { highlightRef, align };
}

export function useScreenSlide(screen: ScreenId, reduced: boolean) {
  const { highlightRef, align } = useStepHighlight(reduced);
  const stage = useRef<HTMLElement>(null);
  const last = useRef(screen);
  const running = useRef(new Map<HTMLElement, { animation: Animation; start: number; distance: number }>());
  const [heartInSlide, setHeartInSlide] = useState(false);

  useLayoutEffect(() => {
    const root = stage.current!;
    const previous = last.current;
    last.current = screen;
    const panels = Array.from(root.querySelectorAll<HTMLElement>(":scope > [data-panel]"));
    const target = panels.find(el => el.dataset.panel === screen);
    const source = panels.find(el => el.dataset.panel === previous);
    for (const el of panels) el.inert = el !== target;

    const active = running.current;
    // Sample the eased animation progress without forcing layout on either panel.
    const positions = new Map<HTMLElement, number>();
    if (!reduced && source && target && source !== target) {
      for (const [el, {animation, start, distance}] of active) {
        if (animation.playState === "finished") continue;
        const progress = animation.effect?.getComputedTiming().progress ?? 0;
        const x = start - distance * progress;
        if (Math.abs(x) < 1) positions.set(el, x);
      }
      if (!positions.size) positions.set(source, 0);
    }
    for (const {animation} of active.values()) animation.cancel();
    active.forEach((_, el) => {
      delete el.dataset.sliding;
      delete el.dataset.slidingTarget;
    });
    active.clear();
    if (!positions.size || !target) {
      align(reduced || previous === screen ? undefined : {
        duration: 330, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "backwards",
      });
      setHeartInSlide(false);
      return;
    }

    // A third destination enters beside the visible pair, never on top of it.
    if (!positions.has(target)) {
      const forward = order.indexOf(screen) > order.indexOf(previous);
      const edge = forward ? Math.max(...positions.values()) : Math.min(...positions.values());
      positions.set(target, edge + (forward ? 1 : -1));
    }
    const distance = positions.get(target)!;
    const interrupted = positions.size > 2 || Math.abs(distance) < .999;
    const duration = (interrupted ? 240 : 330) * Math.min(1, Math.sqrt(Math.abs(distance)));
    const options: KeyframeAnimationOptions = {
      duration, fill: "both",
      easing: interrupted ? "cubic-bezier(0.22, 0.78, 0.25, 1)" : "cubic-bezier(0.22, 0.68, 0.2, 1)",
    };
    align(options);
    const frame = (x: number) => {
      const depth = Math.min(1, Math.abs(x));
      const sc = 1 - 0.036 * depth;
      const op = 1 - 0.65 * Math.pow(depth, 1.3);
      return {
        transform: `perspective(1400px) translate3d(${x * 100}%,0,0) scale(${sc.toFixed(4)})`,
        opacity: Number(op.toFixed(3)),
      };
    };
    for (const [el, x] of positions) {
      el.dataset.sliding = "";
      if (el === target) el.dataset.slidingTarget = "";
      const animation = el.animate([frame(x), frame(x - distance)], options);
      active.set(el, {animation, start: x, distance});
    }
    setHeartInSlide(panels.some(el => el.dataset.panel === "start" && positions.has(el)));
    const arrival = active.get(target)!.animation;
    arrival.onfinish = () => {
      if (active.get(target)?.animation !== arrival) return;
      active.forEach(({animation}, el) => {
        delete el.dataset.sliding;
        delete el.dataset.slidingTarget;
        animation.cancel();
      });
      active.clear();
      setHeartInSlide(false);
    };
  }, [screen, reduced]);

  return { stage, heartOffscreen: screen !== "start" && !heartInSlide, highlightRef };
}
