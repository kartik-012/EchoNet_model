import React, { useEffect, useState } from "react";
import { motion } from "motion/react";
import { GlassCard } from "./ui/GlassCard";
import { Activity, ShieldCheck, HeartPulse, Sparkles } from "lucide-react";

interface FloatingCardsProps {
  visible?: boolean;
  onInspectPipeline?: () => void;
  onInspectValidation?: () => void;
}

export const FloatingCards: React.FC<FloatingCardsProps> = ({
  visible = true,
  onInspectPipeline,
  onInspectValidation,
}) => {
  const [efCount, setEfCount] = useState(0);

  useEffect(() => {
    if (!visible) return;
    const duration = 1500;
    const startTime = performance.now();

    const updateCounter = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const ease = 1 - Math.pow(1 - progress, 3);
      setEfCount(Math.round(ease * 58));

      if (progress < 1) {
        requestAnimationFrame(updateCounter);
      }
    };

    const animId = requestAnimationFrame(updateCounter);
    return () => cancelAnimationFrame(animId);
  }, [visible]);

  const springIn = (delay: number) => ({
    initial: { opacity: 0, y: 14, scale: 0.96 },
    animate: visible
      ? { opacity: 1, y: 0, scale: 1 }
      : { opacity: 0, y: 14, scale: 0.96 },
    transition: {
      type: "spring" as const,
      stiffness: 220,
      damping: 22,
      delay,
    },
  });

  return (
    <div className="pointer-events-none absolute inset-0 z-20">
      {/* Card 1: Top-Left Ejection Fraction KPI */}
      <motion.div
        {...springIn(0.1)}
        className="pointer-events-auto absolute top-3 left-2 hidden lg:block animate-float-1"
      >
        <GlassCard
          interactive
          onClick={onInspectValidation}
          className="w-[205px] p-3.5"
        >
          <div className="flex items-center justify-between pb-1">
            <span className="font-mono text-[10px] font-medium tracking-wider text-[#A1A1B0] uppercase">
              Ejection Fraction
            </span>
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#3DDC97] opacity-75" />
              <span className="relative inline-flex size-2 rounded-full bg-[#3DDC97]" />
            </span>
          </div>
          <div className="flex items-baseline gap-1.5 pt-0.5">
            <span className="font-mono text-[34px] font-medium text-[#F5F5F7] tracking-tight leading-none">
              {efCount}%
            </span>
            <span className="text-[11px] font-medium text-[#3DDC97]">Normal LVEF</span>
          </div>
          <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[rgba(255,255,255,0.08)]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#4C8DFF] to-[#3DDC97] transition-all duration-1000"
              style={{ width: `${efCount}%` }}
            />
          </div>
        </GlassCard>
      </motion.div>

      {/* Card 2: Top-Right Model Consensus Confidence */}
      <motion.div
        {...springIn(0.2)}
        className="pointer-events-auto absolute top-5 right-2 hidden lg:block animate-float-2"
      >
        <GlassCard
          interactive
          onClick={onInspectValidation}
          className="w-[196px] p-3.5"
        >
          <div className="flex items-center gap-1.5 text-[#7FD6FF]">
            <ShieldCheck className="size-3.5" />
            <span className="font-mono text-[10px] font-medium tracking-wider uppercase">
              Model Confidence
            </span>
          </div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="font-mono text-[22px] font-medium text-[#F5F5F7]">94.2%</span>
            <span className="font-mono text-[11px] text-[#A1A1B0]">R3D-18</span>
          </div>
          <p className="mt-0.5 text-[11px] text-[#A1A1B0]">
            Apical-4-Chamber Consensus
          </p>
        </GlassCard>
      </motion.div>

      {/* Card 3: Bottom-Left Animated ECG Waveform */}
      <motion.div
        {...springIn(0.3)}
        className="pointer-events-auto absolute bottom-14 left-2 hidden xl:block animate-float-3"
      >
        <GlassCard
          interactive
          onClick={onInspectPipeline}
          className="w-[224px] p-3.5"
        >
          <div className="flex items-center justify-between pb-1">
            <div className="flex items-center gap-1.5 text-[#A78BFA]">
              <Activity className="size-3.5" />
              <span className="font-mono text-[10px] font-medium tracking-wider uppercase">
                Cardiac Rhythm
              </span>
            </div>
            <span className="font-mono text-[11px] text-[#F5F5F7]">72 BPM</span>
          </div>

          <div className="relative mt-1.5 h-8 w-full overflow-hidden rounded-lg border border-[rgba(255,255,255,0.06)] bg-[rgba(0,0,0,0.35)]">
            <svg className="size-full" viewBox="0 0 200 40" preserveAspectRatio="none">
              <path
                d="M 0,20 L 30,20 L 40,20 L 45,15 L 50,22 L 55,2 L 60,35 L 65,18 L 70,20 L 110,20 L 120,20 L 125,15 L 130,22 L 135,2 L 140,35 L 145,18 L 150,20 L 200,20"
                fill="none"
                stroke="rgba(134,85,255,0.22)"
                strokeWidth="1.5"
              />
              <path
                d="M 0,20 L 30,20 L 40,20 L 45,15 L 50,22 L 55,2 L 60,35 L 65,18 L 70,20 L 110,20 L 120,20 L 125,15 L 130,22 L 135,2 L 140,35 L 145,18 L 150,20 L 200,20"
                fill="none"
                stroke="#8655FF"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="animate-ecg-trace"
              />
            </svg>
            <div className="absolute top-1/2 left-[28%] -translate-y-1/2 size-1.5 rounded-full bg-[#FF4D6D] animate-ping" />
          </div>
        </GlassCard>
      </motion.div>

      {/* Card 4: Bottom-Right Hemodynamic Status */}
      <motion.div
        {...springIn(0.4)}
        className="pointer-events-auto absolute bottom-12 right-2 hidden lg:block animate-float-4"
      >
        <GlassCard
          interactive
          onClick={onInspectPipeline}
          className="w-[196px] p-3.5"
        >
          <div className="flex items-center gap-1.5 text-[#A1A1B0]">
            <HeartPulse className="size-3.5 text-[#FF4D6D]" />
            <span className="font-mono text-[10px] font-medium tracking-wider uppercase">
              Telemetry Status
            </span>
          </div>
          <p className="mt-1 text-[12px] font-medium text-[#F5F5F7]">
            ESV Excursion Stable
          </p>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#3DDC97]">
            <Sparkles className="size-3" />
            <span>Simpson Consensus OK</span>
          </div>
        </GlassCard>
      </motion.div>
    </div>
  );
};
