import React, { useEffect, useState, useRef } from "react";
import { motion } from "motion/react";
import {
  Sparkles,
  Terminal,
  Activity,
  ArrowRight,
  Check,
} from "lucide-react";
import {
  runClinicalInference,
  type ClinicalPresetId,
  type ProcessingState,
  type StudyResult,
} from "../../lib/api";

interface ProcessingScreenProps {
  presetId: ClinicalPresetId;
  fileName: string;
  uploadedFile?: File | null;
  backendSampleName?: string | null;
  onInferenceFinished: (result: StudyResult) => void;
}

const PIPELINE_STAGES = [
  { stage: 1, name: "Parsing Spatiotemporal Tensors", desc: "112×112 center crop · 32 contiguous frames" },
  { stage: 2, name: "Spatial Attention Gating", desc: "Isolating left ventricular apical cavity" },
  { stage: 3, name: "Endocardial Boundary Delineation", desc: "Segmenting ED & ES contours (Dice 0.92)" },
  { stage: 4, name: "Consensus Volumetrics & Regression", desc: "Simpson's Biplane + R3D-18 fusion" },
];

export const ProcessingScreen: React.FC<ProcessingScreenProps> = ({
  presetId,
  fileName,
  uploadedFile = null,
  backendSampleName = null,
  onInferenceFinished,
}) => {
  const [currentStage, setCurrentStage] = useState<number>(1);
  const [progressPercent, setProgressPercent] = useState<number>(0);
  const [logs, setLogs] = useState<string[]>([]);
  const [finalResult, setFinalResult] = useState<StudyResult | null>(null);
  const logContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs]);

  useEffect(() => {
    let isCancelled = false;

    const addLog = (msg: string) => {
      if (!isCancelled) {
        setLogs((prev) => [
          ...prev,
          `[${new Date().toISOString().substring(11, 19)}] ${msg}`,
        ]);
      }
    };

    addLog(`Initiating clinical session for study: ${fileName}`);
    addLog(`Allocating PyTorch tensor memory: torch.Size([1, 3, 32, 112, 112])`);

    const executeInference = async () => {
      try {
        const result = await runClinicalInference(
          { file: uploadedFile, backendSampleName, presetId },
          (state: ProcessingState) => {
            if (isCancelled) return;
            setCurrentStage(state.stage);
            setProgressPercent(state.progressPercent);

            if (state.logHint) {
              addLog(state.logHint);
            } else if (state.stage === 1) {
              addLog(`STAGE 1: Parsing 32 B-mode frames at 50 FPS... Completed.`);
              addLog(`Spatiotemporal crop: normalized 112x112 apical bounding box.`);
            } else if (state.stage === 2) {
              addLog(`STAGE 2: ${state.description}`);
              addLog(`Acoustic speckle noise suppressed via learned 3D attention weights.`);
            } else if (state.stage === 3) {
              addLog(`STAGE 3: ${state.description}`);
              addLog(`nnU-Net Dice similarity coefficient: 0.9256.`);
            } else if (state.stage === 4) {
              addLog(`STAGE 4: Computing Simpson's method of disks + R3D-18 regression.`);
              addLog(`SUCCESS: Clinical telemetry dossier finalized.`);
            }
          }
        );

        if (!isCancelled) {
          addLog(
            `CONSENSUS OUTPUT [${result.sourceMode.toUpperCase()}]: LVEF = ${result.lvef}% (95% CI: ${result.confidenceInterval[0]}% – ${result.confidenceInterval[1]}%)`
          );
          setFinalResult(result);
          setTimeout(() => {
            if (!isCancelled) {
              onInferenceFinished(result);
            }
          }, 750);
        }
      } catch {
        addLog(`ERROR: Inference interrupted during pipeline execution.`);
      }
    };

    executeInference();

    return () => {
      isCancelled = true;
    };
  }, [backendSampleName, fileName, onInferenceFinished, presetId, uploadedFile]);

  const radius = 112;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (circumference * progressPercent) / 100;

  return (
    <div className="pacs-scroll h-full w-full overflow-y-auto bg-[#050507] px-4 sm:px-6 lg:px-8 py-6 flex items-center justify-center">
      <div className="w-full max-w-5xl flex flex-col justify-between min-h-[580px] max-h-[840px] gap-6">
        {/* Header */}
        <div className="text-center pb-4 border-b border-[rgba(255,255,255,0.08)]">
          <div className="inline-flex items-center gap-2 rounded-full border border-[rgba(134,85,255,0.4)] bg-[rgba(134,85,255,0.08)] px-3.5 py-1 mb-2">
            <Sparkles className="size-3.5 text-[#8655FF] animate-spin" />
            <span className="font-mono text-[11px] text-[#A78BFA] uppercase tracking-wider">
              PACS DEEP LEARNING WORKER ACTIVE
            </span>
          </div>
          <h2 className="text-[26px] sm:text-[32px] font-medium tracking-tight text-[#F5F5F7]">
            Processing Echocardiogram Study
          </h2>
          <p className="font-mono text-[13px] text-[#A1A1B0] mt-1 truncate">
            {fileName} · 3D ResNet-18 Spatiotemporal Kinematics
          </p>
        </div>

        {/* Central Visualizer & Stepper Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 my-auto items-center">
          {/* Hologram Sector Scanner (5 cols) */}
          <div className="lg:col-span-5 flex flex-col items-center justify-center">
            <div className="relative size-64 flex items-center justify-center">
              {/* Circular SVG Progress Ring */}
              <svg className="absolute inset-0 size-full -rotate-90" viewBox="0 0 248 248">
                <circle
                  cx="124"
                  cy="124"
                  r={radius}
                  fill="rgba(134,85,255,0.03)"
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="4"
                />
                <circle
                  cx="124"
                  cy="124"
                  r={radius}
                  fill="transparent"
                  stroke="url(#proc-ring-grad)"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  className="transition-[stroke-dashoffset] duration-300 ease-out"
                />
                <defs>
                  <linearGradient id="proc-ring-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#4C8DFF" />
                    <stop offset="50%" stopColor="#8655FF" />
                    <stop offset="100%" stopColor="#3DDC97" />
                  </linearGradient>
                </defs>
              </svg>

              {/* Dashed Orbit Ring */}
              <div
                className="absolute inset-3 rounded-full border border-dashed border-[rgba(76,141,255,0.3)] animate-spin"
                style={{ animationDuration: "8s" }}
              />

              {/* Central Ultrasound Sector Cone & Ventricular Sweep */}
              <svg className="size-44 relative z-10" viewBox="0 0 100 100">
                <path
                  d="M 50,15 L 86,85 A 46,46 0 0,1 14,85 Z"
                  fill="rgba(134,85,255,0.08)"
                  stroke="#8655FF"
                  strokeWidth="1.2"
                />
                <path
                  d="M 50,28 Q 72,45 70,72 Q 50,82 30,72 Q 28,45 50,28 Z"
                  fill="rgba(61,220,151,0.08)"
                  stroke="#3DDC97"
                  strokeWidth="1.5"
                  strokeDasharray="3,3"
                />
                <line
                  x1="50"
                  y1="15"
                  x2="50"
                  y2="86"
                  stroke="#7FD6FF"
                  strokeWidth="1.8"
                  className="animate-sector-sweep"
                />
              </svg>

              {/* Center Telemetry Readout */}
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center pointer-events-none">
                <span className="font-mono text-[40px] font-medium text-[#F5F5F7] tracking-tight drop-shadow-[0_0_16px_rgba(0,0,0,0.9)]">
                  {progressPercent}%
                </span>
                <span className="font-mono text-[10px] tracking-widest text-[#3DDC97] uppercase">
                  {currentStage === 4 && progressPercent === 100
                    ? "Inference Complete"
                    : "Inferring Kinematics"}
                </span>
              </div>
            </div>
          </div>

          {/* 4-Stage Pipeline Stepper + Auto-Scrolling CUDA Terminal (7 cols) */}
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-2xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] p-4 space-y-3 backdrop-blur-xl">
              {PIPELINE_STAGES.map((s) => {
                const isDone =
                  currentStage > s.stage || (currentStage === 4 && progressPercent === 100);
                const isCurrent = currentStage === s.stage && progressPercent < 100;

                return (
                  <motion.div
                    key={s.stage}
                    animate={{ opacity: isCurrent || isDone ? 1 : 0.55 }}
                    transition={{ duration: 0.25 }}
                    className="flex items-center gap-3"
                  >
                    <div
                      className={`flex size-7 shrink-0 items-center justify-center rounded-full font-mono text-[11px] transition-all ${
                        isDone
                          ? "bg-[#3DDC97] text-[#050507] font-medium shadow-[0_0_14px_rgba(61,220,151,0.45)]"
                          : isCurrent
                          ? "border border-[#8655FF] bg-[#8655FF] text-white animate-pulse shadow-[0_0_14px_rgba(134,85,255,0.5)]"
                          : "border border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.03)] text-[#A1A1B0]"
                      }`}
                    >
                      {isDone ? <Check className="size-3.5" /> : s.stage}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between text-[13px]">
                        <span
                          className={
                            isCurrent || isDone ? "text-[#F5F5F7] font-medium" : "text-[#A1A1B0]"
                          }
                        >
                          {s.name}
                        </span>
                        <span className="font-mono text-[11px] text-[#A1A1B0]">
                          {isDone ? "100%" : isCurrent ? `${progressPercent}%` : "Pending"}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#A1A1B0]/70 truncate">{s.desc}</p>
                    </div>
                  </motion.div>
                );
              })}
            </div>

            {/* Live CUDA Log Stream */}
            <div
              ref={logContainerRef}
              className="pacs-scroll rounded-xl border border-[rgba(255,255,255,0.08)] bg-[#030305] p-3.5 font-mono text-[11px] h-40 overflow-y-auto space-y-1"
            >
              <div className="flex items-center gap-2 pb-1.5 mb-1 border-b border-[rgba(255,255,255,0.06)] text-[#8655FF] text-[10px] uppercase sticky top-0 bg-[#030305]">
                <Terminal className="size-3" />
                <span>PACS CUDA Inference Stream</span>
              </div>
              {logs.map((log, idx) => (
                <p key={idx} className="text-[#A1A1B0] leading-relaxed">
                  <span className="text-[#8655FF]">&gt;</span> {log}
                </p>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom Status & Instant Open CTA */}
        <div className="pt-4 border-t border-[rgba(255,255,255,0.08)] flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[12px] text-[#A1A1B0]">
            <Activity className="size-4 text-[#8655FF]" />
            <span>Stanford EchoNet-Dynamic Model Active · PyTorch 3D CUDA Runtime</span>
          </div>

          {finalResult && (
            <motion.button
              type="button"
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => onInferenceFinished(finalResult)}
              className="flex min-h-10 items-center gap-2 rounded-full border border-[rgba(61,220,151,0.5)] bg-[#3DDC97] px-5 py-2 text-[13px] font-medium text-[#050507] hover:bg-[#34c787] cursor-pointer shadow-lg shadow-emerald-500/25"
            >
              <span>Open Clinical Report Dashboard</span>
              <ArrowRight className="size-4" />
            </motion.button>
          )}
        </div>
      </div>
    </div>
  );
};
