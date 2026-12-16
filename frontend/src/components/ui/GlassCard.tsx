import React, { useRef, useState, useCallback, useEffect } from "react";
import { cn } from "../../lib/utils";

export interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
  interactive?: boolean;
  tilt?: boolean;
  highlight?: boolean;
}

export const GlassCard: React.FC<GlassCardProps> = ({
  children,
  className,
  interactive = false,
  tilt,
  highlight = false,
  ...props
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const sheenRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const [isHovered, setIsHovered] = useState(false);

  const enableTilt = tilt ?? interactive;

  const prefersReduced =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const applyPointerEffect = useCallback(
    (clientX: number, clientY: number) => {
      if (!interactive || prefersReduced || !cardRef.current) return;

      const card = cardRef.current;
      const rect = card.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const xPct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
      const yPct = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));

      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        if (sheenRef.current) {
          sheenRef.current.style.background = `radial-gradient(circle 220px at ${xPct}% ${yPct}%, rgba(134, 85, 255, 0.22), rgba(76, 141, 255, 0.08) 45%, transparent 72%)`;
        }
        if (enableTilt && cardRef.current) {
          const rotY = ((xPct - 50) / 50) * 5.5;
          const rotX = -((yPct - 50) / 50) * 5.5;
          cardRef.current.style.transform = `perspective(900px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translateY(-3px)`;
        }
      });
    },
    [enableTilt, interactive, prefersReduced]
  );

  const resetPointerEffect = useCallback(() => {
    setIsHovered(false);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (cardRef.current) {
      cardRef.current.style.transform = "";
    }
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <div
      ref={cardRef}
      data-slot="glass-card"
      onMouseMove={(e) => applyPointerEffect(e.clientX, e.clientY)}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={resetPointerEffect}
      onTouchMove={(e) => {
        if (e.touches[0]) {
          setIsHovered(true);
          applyPointerEffect(e.touches[0].clientX, e.touches[0].clientY);
        }
      }}
      onTouchEnd={resetPointerEffect}
      className={cn(
        "relative rounded-[16px] border border-[rgba(255,255,255,0.08)]",
        "bg-[rgba(255,255,255,0.035)] backdrop-blur-[24px] saturate-[140%]",
        "shadow-[inset_0_1px_1px_0_rgba(255,255,255,0.08),0_24px_48px_-12px_rgba(134,85,255,0.08)]",
        interactive &&
          "transition-[border-color,box-shadow,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:border-[rgba(255,255,255,0.22)] hover:shadow-[inset_0_1px_1px_0_rgba(255,255,255,0.16),0_28px_56px_-12px_rgba(134,85,255,0.22)] active:scale-[0.985] cursor-pointer will-change-transform",
        highlight &&
          "border-[rgba(134,85,255,0.4)] shadow-[inset_0_1px_1px_0_rgba(255,255,255,0.14),0_24px_48px_-12px_rgba(134,85,255,0.2)]",
        "p-4 md:p-6",
        className
      )}
      {...props}
    >
      {/* Dynamic cursor-tracked specular radial glow */}
      {interactive && (
        <div
          ref={sheenRef}
          className={cn(
            "pointer-events-none absolute inset-0 rounded-[16px] transition-opacity duration-300",
            isHovered ? "opacity-100" : "opacity-0"
          )}
        />
      )}

      {/* Top 1px specular highlight edge */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] rounded-t-[16px] bg-gradient-to-r from-transparent via-[rgba(255,255,255,0.24)] to-transparent" />

      {/* Content wrapper */}
      <div className="relative z-10">{children}</div>
    </div>
  );
};
