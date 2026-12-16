import React, { useRef } from "react";
import { motion } from "motion/react";
import { HeroScene } from "../3d/HeroScene";
import { FloatingCards } from "../FloatingCards";
import { GlassCard } from "../ui/GlassCard";
import { useLenisScroll } from "../../hooks/useLenisScroll";
import {
  ArrowRight,
  Cpu,
  BarChart2,
  ShieldAlert,
  Sparkles,
  RotateCcw,
} from "lucide-react";

interface StartScreenProps {
  onStartAnalysis: () => void;
  onOpenPipeline: () => void;
  onOpenValidation: () => void;
  onReplayIntro?: () => void;
  introProgress?: number;
  introActive?: boolean;
}

export const StartScreen: React.FC<StartScreenProps> = ({
  onStartAnalysis,
  onOpenPipeline,
  onOpenValidation,
  onReplayIntro,
  introProgress = 1.0,
  introActive = false,
}) => {
  const scrollWrapperRef = useRef<HTMLDivElement>(null);
  const scrollContentRef = useRef<HTMLDivElement>(null);

  useLenisScroll(scrollWrapperRef, scrollContentRef, true);

  const staggerItem = (delay: number) => ({
    initial: { opacity: 0, y: 18 },
    animate: { opacity: 1, y: 0 },
    transition: {
      duration: 0.55,
      ease: [0.16, 1, 0.3, 1] as const,
      delay,
    },
  });

  return (
    <div
      ref={scrollWrapperRef}
      className="pacs-scroll relative h-full w-full overflow-y-auto lg:overflow-hidden bg-[#050507] px-4 sm:px-6 lg:px-8"
    >
      {/* Background Luminescent Orbs reacting softly to 3D cardiac light */}
      <div className="pointer-events-none fixed inset-0 z-0 opacity-45">
        <div className="absolute top-1/4 left-1/4 size-[380px] rounded-full bg-[#8655FF]/12 blur-[130px]" />
        <div className="absolute bottom-1/4 right-1/4 size-[420px] rounded-full bg-[#4C8DFF]/10 blur-[150px]" />
      </div>

      <div
        ref={scrollContentRef}
        className="relative z-10 mx-auto flex min-h-full w-full max-w-7xl flex-col lg:flex-row items-center justify-between py-6 lg:py-4 gap-6"
      >
        {/* Left Column (42%): Title, Staggered Telemetry KPIs & Primary CTAs */}
        <div className="w-full lg:w-[42%] flex flex-col justify-center space-y-4 lg:space-y-5 z-20">
          <motion.div
            {...staggerItem(0.05)}
            className="inline-flex items-center gap-2 rounded-full border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] px-3.5 py-1.5 backdrop-blur-md self-start"
          >
            <span className="size-2 rounded-full bg-[#8655FF] animate-pulse" />
            <span className="font-mono text-[11px] tracking-wider text-[#A1A1B0] uppercase">
              Deep Learning Cardiac Biomechanics · VTU
            </span>
          </motion.div>

          <motion.div {...staggerItem(0.12)}>
            <h1 className="text-[44px] sm:text-[52px] lg:text-[58px] font-medium tracking-[-0.03em] text-[#F5F5F7] leading-[1.06]">
              EchoNet-AI
            </h1>
            <h2 className="mt-2 text-[18px] sm:text-[21px] font-normal tracking-[-0.015em] text-[#A78BFA] leading-[1.3]">
              Automated Cardiac Ejection Fraction Estimation Using Deep Learning
            </h2>
          </motion.div>

          <motion.p
            {...staggerItem(0.18)}
            className="text-[14px] sm:text-[15px] leading-[1.6] text-[#A1A1B0] max-w-lg"
          >
            An end-to-end spatiotemporal deep learning framework mapping 32-frame apical four-chamber echocardiographic loops directly to continuous Left Ventricular Ejection Fraction (LVEF) telemetry in real time.
          </motion.p>

          {/* Interactive 3D-Tilt KPI Cards */}
          <motion.div
            {...staggerItem(0.24)}
            className="grid grid-cols-3 gap-3 pt-1 max-w-lg"
          >
            <GlassCard
              interactive
              onClick={onOpenPipeline}
              className="p-3 md:p-3.5"
              title="Inspect R3D-18 Pipeline"
            >
              <span className="font-mono text-[10px] text-[#A1A1B0] uppercase">
                Architecture
              </span>
              <p className="font-mono text-[16px] font-medium text-[#7FD6FF] mt-0.5">
                R3D-18
              </p>
            </GlassCard>

            <GlassCard
              interactive
              onClick={onOpenValidation}
              className="p-3 md:p-3.5"
              title="View Validation Benchmarks"
            >
              <span className="font-mono text-[10px] text-[#A1A1B0] uppercase">
                Test MAE
              </span>
              <p className="font-mono text-[16px] font-medium text-[#3DDC97] mt-0.5">
                4.84%
              </p>
            </GlassCard>

            <GlassCard
              interactive
              onClick={onOpenPipeline}
              className="p-3 md:p-3.5"
              title="Inspect Inference Speed"
            >
              <span className="font-mono text-[10px] text-[#A1A1B0] uppercase">
                PACS Latency
              </span>
              <p className="font-mono text-[16px] font-medium text-[#8655FF] mt-0.5">
                1.15s
              </p>
            </GlassCard>
          </motion.div>

          {/* Primary & Secondary Action Suite */}
          <motion.div
            {...staggerItem(0.3)}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1"
          >
            <motion.button
              type="button"
              whileHover={{ scale: 1.02, y: -1 }}
              whileTap={{ scale: 0.98 }}
              onClick={onStartAnalysis}
              className="flex min-h-12 items-center justify-center gap-2.5 rounded-full border border-[rgba(134,85,255,0.65)] bg-[#8655FF] px-6 py-3 text-[14px] font-medium text-white shadow-[0_0_28px_rgba(134,85,255,0.4)] hover:shadow-[0_0_42px_rgba(134,85,255,0.65)] transition-shadow cursor-pointer"
            >
              <Sparkles className="size-4" />
              <span>Analyze Echocardiogram</span>
              <ArrowRight className="size-4" />
            </motion.button>

            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={onOpenPipeline}
              className="flex min-h-12 items-center justify-center gap-2 rounded-full border border-[rgba(255,255,255,0.14)] bg-[rgba(255,255,255,0.04)] px-5 py-3 text-[13px] font-medium text-[#F5F5F7] backdrop-blur-md transition-colors hover:border-[rgba(255,255,255,0.28)] hover:bg-[rgba(255,255,255,0.08)] cursor-pointer"
            >
              <Cpu className="size-4 text-[#A78BFA]" />
              <span>Pipeline Spec</span>
            </motion.button>
          </motion.div>

          {/* Secondary Quick Links + Medical Disclaimer */}
          <motion.div {...staggerItem(0.36)} className="space-y-2.5 pt-1">
            <div className="flex flex-wrap items-center gap-4 text-[12px] text-[#A1A1B0]">
              <button
                type="button"
                onClick={onOpenValidation}
                className="inline-flex items-center gap-1.5 hover:text-[#3DDC97] transition-colors cursor-pointer"
              >
                <BarChart2 className="size-3.5 text-[#3DDC97]" />
                <span>View Benchmark Results</span>
              </button>

              {onReplayIntro && (
                <button
                  type="button"
                  onClick={onReplayIntro}
                  className="inline-flex items-center gap-1.5 hover:text-[#A78BFA] transition-colors cursor-pointer"
                >
                  <RotateCcw className="size-3.5 text-[#8655FF]" />
                  <span>Replay 3D Intro</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 text-[#A1A1B0]">
              <ShieldAlert className="size-4 text-[#E8B84A] shrink-0" />
              <span className="text-[11px] leading-tight">
                Research prototype. Not a certified medical device. Not for clinical diagnosis.
              </span>
            </div>
          </motion.div>
        </div>

        {/* Right Column (58%): Interactive 3D Particle Heart + Orbit + Floating Telemetry */}
        <div className="relative w-full lg:w-[58%] h-[380px] sm:h-[480px] lg:h-[calc(100vh-5.5rem)] flex items-center justify-center">
          <HeroScene
            progress={introProgress}
            introActive={introActive}
            showControls={!introActive}
          />
          <FloatingCards
            visible={!introActive}
            onInspectPipeline={onOpenPipeline}
            onInspectValidation={onOpenValidation}
          />
        </div>
      </div>
    </div>
  );
};
