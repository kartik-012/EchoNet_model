import React, { useEffect, useRef, useState, useCallback } from "react";
import gsap from "gsap";
import { FastForward, Activity } from "lucide-react";

interface IntroOverlayProps {
  onComplete: () => void;
  onProgressUpdate: (progress: number) => void;
  forceShow?: boolean;
}

const STAGE_LABELS = [
  { threshold: 0.0, code: "01 / 05", text: "ACOUSTIC SINGULARITY — APICAL 4-CHAMBER" },
  { threshold: 0.06, code: "02 / 05", text: "EXTRACTING 45,000 SPATIOTEMPORAL TENSORS" },
  { threshold: 0.26, code: "03 / 05", text: "ATTENTION-GUIDED MYOCARDIAL CONVERGENCE" },
  { threshold: 0.76, code: "04 / 05", text: "CORONARY MESH & CAVITY TESSELLATION" },
  { threshold: 0.96, code: "05 / 05", text: "72 BPM HEMODYNAMIC CONTINUUM ESTABLISHED" },
];

export const IntroOverlay: React.FC<IntroOverlayProps> = ({
  onComplete,
  onProgressUpdate,
  forceShow = false,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const ringRef1 = useRef<HTMLDivElement>(null);
  const ringRef2 = useRef<HTMLDivElement>(null);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);
  const completedRef = useRef(false);

  const [progressPct, setProgressPct] = useState(0);
  const [sceneText, setSceneText] = useState(STAGE_LABELS[0].text);
  const [stageCode, setStageCode] = useState(STAGE_LABELS[0].code);
  const [isCompleted, setIsCompleted] = useState(false);

  const completeIntro = useCallback(
    (instant = false) => {
      if (completedRef.current) return;
      completedRef.current = true;

      if (timelineRef.current) {
        timelineRef.current.kill();
      }
      onProgressUpdate(1.0);
      setProgressPct(100);
      sessionStorage.setItem("echonet_intro_seen", "true");

      if (instant || !containerRef.current) {
        setIsCompleted(true);
        onComplete();
        return;
      }

      gsap.to(containerRef.current, {
        opacity: 0,
        duration: 0.7,
        ease: "power2.out",
        onComplete: () => {
          setIsCompleted(true);
          onComplete();
        },
      });
    },
    [onComplete, onProgressUpdate]
  );

  useEffect(() => {
    completedRef.current = false;
    setIsCompleted(false);

    if (!forceShow && sessionStorage.getItem("echonet_intro_seen") === "true") {
      completeIntro(true);
      return;
    }

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      completeIntro(true);
      return;
    }

    const tl = gsap.timeline({
      onComplete: () => completeIntro(false),
    });
    timelineRef.current = tl;

    const progressProxy = { val: 0.0 };
    const syncStage = (v: number) => {
      onProgressUpdate(v);
      setProgressPct(Math.round(v * 100));
      for (let i = STAGE_LABELS.length - 1; i >= 0; i--) {
        if (v >= STAGE_LABELS[i].threshold) {
          setSceneText(STAGE_LABELS[i].text);
          setStageCode(STAGE_LABELS[i].code);
          break;
        }
      }
    };

    tl.to(progressProxy, {
      val: 0.06,
      duration: 1.6,
      ease: "power1.inOut",
      onUpdate: () => syncStage(progressProxy.val),
    })
      .to(progressProxy, {
        val: 0.28,
        duration: 2.6,
        ease: "power2.inOut",
        onUpdate: () => syncStage(progressProxy.val),
      })
      .to(progressProxy, {
        val: 0.76,
        duration: 2.8,
        ease: "power2.out",
        onUpdate: () => syncStage(progressProxy.val),
      })
      .to(progressProxy, {
        val: 0.96,
        duration: 1.8,
        ease: "power1.inOut",
        onUpdate: () => syncStage(progressProxy.val),
      })
      .to(progressProxy, {
        val: 1.0,
        duration: 1.4,
        ease: "power2.out",
        onUpdate: () => syncStage(progressProxy.val),
      });

    if (ringRef1.current) {
      gsap.to(ringRef1.current, {
        scale: 3.4,
        opacity: 0,
        duration: 1.7,
        repeat: -1,
        ease: "power1.out",
      });
    }
    if (ringRef2.current) {
      gsap.to(ringRef2.current, {
        scale: 3.4,
        opacity: 0,
        duration: 1.7,
        delay: 0.85,
        repeat: -1,
        ease: "power1.out",
      });
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        completeIntro(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      tl.kill();
    };
  }, [completeIntro, forceShow, onProgressUpdate]);

  if (isCompleted) return null;

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label="EchoNet-AI 3D Initialization Sequence"
      className="fixed inset-0 z-50 flex flex-col items-center justify-between p-5 sm:p-8 pointer-events-auto bg-[radial-gradient(circle_at_center,rgba(5,5,7,0.22)_0%,rgba(5,5,7,0.86)_75%)] backdrop-blur-[2px]"
    >
      {/* Top Bar */}
      <div className="flex w-full items-center justify-between max-w-7xl">
        <div className="flex items-center gap-2.5 rounded-full border border-[rgba(255,255,255,0.08)] bg-[#0B0B12]/70 px-3.5 py-1.5 backdrop-blur-xl">
          <Activity className="h-3.5 w-3.5 text-[#8655FF] animate-pulse" />
          <span className="font-mono text-[11px] tracking-wider text-[#F5F5F7] uppercase">
            EchoNet-AI · Spatial Tensor Convergence
          </span>
        </div>

        <button
          type="button"
          onClick={() => completeIntro(false)}
          className="flex min-h-11 items-center gap-2 rounded-full border border-[rgba(255,255,255,0.16)] bg-[#0B0B12]/80 px-4 py-2 text-[12px] font-medium text-[#F5F5F7] backdrop-blur-xl transition-all hover:border-[#8655FF] hover:bg-[#8655FF]/20 active:scale-95 cursor-pointer"
        >
          <span>Skip Intro</span>
          <kbd className="rounded bg-[rgba(255,255,255,0.08)] px-1.5 py-0.5 font-mono text-[10px] text-[#A1A1B0]">
            Esc
          </kbd>
          <FastForward className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Central Concentric Ultrasound Ripples (transparent so live 3D ParticleHeart is visible underneath!) */}
      <div className="relative flex items-center justify-center pointer-events-none">
        <div
          ref={ringRef1}
          className="absolute h-28 w-28 rounded-full border border-[rgba(134,85,255,0.45)]"
        />
        <div
          ref={ringRef2}
          className="absolute h-28 w-28 rounded-full border border-[rgba(76,141,255,0.35)]"
        />
        <div className="h-2.5 w-2.5 rounded-full bg-[#F5F5F7] shadow-[0_0_24px_#8655FF]" />
      </div>

      {/* Bottom Frosted Telemetry Progress HUD */}
      <div className="w-full max-w-xl rounded-2xl border border-[rgba(255,255,255,0.1)] bg-[#0B0B12]/75 px-5 py-4 backdrop-blur-2xl pointer-events-none shadow-2xl">
        <div className="flex items-center justify-between font-mono text-[11px]">
          <span className="text-[#8655FF] tracking-wider">{stageCode} · {sceneText}</span>
          <span className="text-[#F5F5F7] font-medium">{progressPct}%</span>
        </div>

        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[rgba(255,255,255,0.08)]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#4C8DFF] via-[#8655FF] to-[#3DDC97] transition-[width] duration-150 ease-out"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <p className="mt-2 text-center text-[11px] text-[#A1A1B0]">
          Synthesizing 45,000 myocardial particles · Press <span className="font-mono text-[#F5F5F7]">Esc</span> or tap Skip to enter PACS workstation
        </p>
      </div>
    </div>
  );
};
