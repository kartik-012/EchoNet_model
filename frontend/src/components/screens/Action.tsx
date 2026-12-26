import React, { useEffect, useRef } from "react";
import { motion, useSpring } from "motion/react";
import { useReducedMotion } from "../../hooks/useReducedMotion";


export function Action({ run, kind = "", children, disabled, immediate = true }: React.PropsWithChildren<{
  run: () => void; kind?: string; disabled?: boolean; immediate?: boolean;
}>) {
  const reduced = useReducedMotion();
  const spring = { stiffness: 480, damping: 34 };
  const x = useSpring(0, spring), y = useSpring(0, spring);
  const rotateX = useSpring(0, spring), rotateY = useSpring(0, spring);
  const clear = () => { x.set(0); y.set(0); rotateX.set(0); rotateY.set(0); };
  const beatRef = useRef<number>(0);

  useEffect(() => () => window.clearTimeout(beatRef.current), []);

  return <motion.button type="button" className={"ec-action " + kind}
    style={{ x, y, rotateX, rotateY, transformPerspective: 780 }}
    whileHover={reduced ? undefined : { scale: 1.018 }}
    whileTap={reduced ? undefined : { scale: 0.962 }}
    transition={{ type: "spring", ...spring }}
    onPointerMove={e => {
      if (reduced || e.pointerType !== "mouse") return;
      const rect = e.currentTarget.getBoundingClientRect();
      const dx = (e.clientX - rect.left) / rect.width - 0.5;
      const dy = (e.clientY - rect.top) / rect.height - 0.5;
      x.set(dx * 6); y.set(dy * 5 - 2);
      rotateX.set(-dy * 7); rotateY.set(dx * 7);
    }}
    onPointerLeave={clear} onBlur={clear}
    disabled={disabled}
    onClick={e => {
      window.clearTimeout(beatRef.current);
      if (!reduced) {
        const r = e.currentTarget.getBoundingClientRect();
        const cx = e.detail ? e.clientX - r.left : r.width / 2;
        const cy = e.detail ? e.clientY - r.top : r.height / 2;
        const ripple = e.currentTarget.querySelector<HTMLElement>(".ec-ripple");
        if (ripple) {
          ripple.style.background = `radial-gradient(circle at ${cx}px ${cy}px, #ffffff85, transparent 65%)`;
          ripple.animate(
            [{ opacity: 0.92, scale: "0.62" }, { opacity: 0, scale: "1.55" }],
            { duration: 280, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "none" }
          );
        }
      }
      if (reduced || immediate || !e.detail) {
        clear();
        run();
        return;
      }
      beatRef.current = window.setTimeout(() => {
        clear();
        run();
      }, 65);
    }}>
    <span className="ec-ripple" aria-hidden />

    {children}
  </motion.button>;
}
