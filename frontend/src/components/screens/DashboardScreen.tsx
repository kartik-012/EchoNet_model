import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { jsPDF } from "jspdf";
import {
  FileCode,
  RotateCcw,
  Eye,
  Layers,
  Heart,
  CheckCircle2,
  AlertTriangle,
  FileCheck2,
  ShieldCheck,
  Printer,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Download,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
} from "recharts";
import { useLenisScroll } from "../../hooks/useLenisScroll";
import type { StudyResult } from "../../lib/api";

interface DashboardScreenProps {
  result: StudyResult;
  onNewAnalysis: () => void;
}

export const DashboardScreen: React.FC<DashboardScreenProps> = ({
  result,
  onNewAnalysis,
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useLenisScroll(wrapperRef, contentRef, true);

  const [showMask, setShowMask] = useState(true);
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [heatmapIntensity, setHeatmapIntensity] = useState(65);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  // Interactive 32-Frame Cine Loop Scrubber
  const [activeFrameIdx, setActiveFrameIdx] = useState(0);
  const [isCinePlaying, setIsCinePlaying] = useState(true);

  const totalFrames = result.volumeCurve.length || 32;
  const activePoint = result.volumeCurve[activeFrameIdx] || result.volumeCurve[0];

  // Calculate normalized contraction ratio [0 = ES min, 1 = ED max] for live ventricular SVG morphing
  const volSpan = Math.max(1, result.edv - result.esv);
  const expansionFactor = Math.max(
    0,
    Math.min(1, ((activePoint?.volumeMl ?? result.edv) - result.esv) / volSpan)
  );

  // Cine loop playback (30 FPS feel -> ~60ms/frame in PACS scrub)
  useEffect(() => {
    if (!isCinePlaying || showResetConfirm) return;
    const interval = setInterval(() => {
      setActiveFrameIdx((prev) => (prev + 1) % totalFrames);
    }, 65);
    return () => clearInterval(interval);
  }, [isCinePlaying, showResetConfirm, totalFrames]);

  // Dashboard clinical keyboard shortcuts (Space, Left/Right arrows, M, G, Esc)
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (showResetConfirm && e.key === "Escape") {
        setShowResetConfirm(false);
        return;
      }

      if (e.key === " ") {
        e.preventDefault();
        setIsCinePlaying((p) => !p);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setIsCinePlaying(false);
        setActiveFrameIdx((prev) => (prev + 1) % totalFrames);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setIsCinePlaying(false);
        setActiveFrameIdx((prev) => (prev - 1 + totalFrames) % totalFrames);
      } else if (e.key.toLowerCase() === "m") {
        setShowMask((m) => !m);
      } else if (e.key.toLowerCase() === "g") {
        setShowHeatmap((h) => !h);
      }
    };

    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [showResetConfirm, totalFrames]);

  const getCategoryTheme = (category: StudyResult["category"]) => {
    switch (category) {
      case "preserved":
        return {
          color: "#3DDC97",
          bgAlpha: "rgba(61,220,151,0.1)",
          border: "rgba(61,220,151,0.3)",
        };
      case "mildly_reduced":
        return {
          color: "#E8B84A",
          bgAlpha: "rgba(232,184,74,0.1)",
          border: "rgba(232,184,74,0.3)",
        };
      case "reduced":
        return {
          color: "#FF4D6D",
          bgAlpha: "rgba(255,77,109,0.1)",
          border: "rgba(255,77,109,0.3)",
        };
    }
  };

  const theme = getCategoryTheme(result.category);

  // Interpolated live cavity path for Frame Scrubber SVG
  const wTop = 68 + expansionFactor * 10; // 68..78 right upper
  const wLeftTop = 100 - wTop;
  const wMid = 66 + expansionFactor * 10; // 66..76 right lower
  const wLeftMid = 100 - wMid;
  const apexY = 82 + expansionFactor * 8; // 82..90
  const baseY = 30 - expansionFactor * 8; // 30..22
  const liveCavityPath = `M 50,${baseY} Q ${wTop},42 ${wMid},${apexY - 14} Q 50,${apexY} ${wLeftMid},${apexY - 14} Q ${wLeftTop},42 50,${baseY} Z`;

  const handleExportJson = () => {
    const dataStr =
      "data:text/json;charset=utf-8," +
      encodeURIComponent(
        JSON.stringify(
          {
            studyId: result.id,
            patientHash: result.patientHash,
            timestamp: result.timestamp,
            lvef: result.lvef,
            edv: result.edv,
            esv: result.esv,
            strokeVolume: result.strokeVolume,
            maskCoordinates: result.maskCoordinates,
            volumeCurve: result.volumeCurve,
          },
          null,
          2
        )
      );
    const downloadAnchor = document.createElement("a");
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `${result.patientHash}_telemetry_masks.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleDownloadPdf = () => {
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const pageW = doc.internal.pageSize.getWidth();

    doc.setFillColor(11, 11, 18);
    doc.rect(0, 0, pageW, 28, "F");
    doc.setTextColor(134, 85, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.text("ECHONET-AI DIAGNOSTIC CLINICAL DOSSIER", 14, 12);

    doc.setTextColor(220, 220, 230);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(
      `Study ID: ${result.patientHash}  |  Timestamp: ${result.timestamp}  |  View: Apical 4-Chamber`,
      14,
      20
    );

    doc.setTextColor(20, 25, 40);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.text(`Predicted LVEF: ${result.lvef.toFixed(1)}%`, 14, 42);
    doc.setFontSize(11);
    doc.text(`Stratification: ${result.categoryLabel}`, 14, 50);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(
      `95% Confidence Interval: [${result.confidenceInterval[0]}% - ${result.confidenceInterval[1]}%]   |   Model MAE: 4.84%`,
      14,
      58
    );

    doc.setDrawColor(210, 215, 225);
    doc.line(14, 64, pageW - 14, 64);

    doc.setFont("helvetica", "bold");
    doc.text("QUANTITATIVE HEMODYNAMIC TELEMETRY", 14, 72);
    doc.setFont("helvetica", "normal");
    doc.text(`• End-Diastolic Volume (EDV): ${result.edv} mL`, 16, 80);
    doc.text(`• End-Systolic Volume (ESV): ${result.esv} mL`, 16, 87);
    doc.text(`• Stroke Volume (SV): ${result.strokeVolume} mL`, 16, 94);
    doc.text(`• Cardiac Output (CO): ${result.cardiacOutput} L/min  @ ${result.heartRate} BPM`, 16, 101);

    doc.setFont("helvetica", "bold");
    doc.text("AUTOMATED CLINICAL IMPRESSION", 14, 114);
    doc.setFont("helvetica", "normal");
    const wrapped = doc.splitTextToSize(result.clinicalImpression, pageW - 28);
    doc.text(wrapped, 14, 121);

    doc.setFontSize(8);
    doc.setTextColor(120, 125, 140);
    doc.text(
      "Research prototype. Not a certified medical device. Generated by EchoNet-AI PACS Workstation.",
      14,
      280
    );

    doc.save(`${result.patientHash}_clinical_report.pdf`);
  };

  return (
    <div
      ref={wrapperRef}
      className="pacs-scroll h-full w-full overflow-y-auto bg-[#050507] px-4 sm:px-6 lg:px-8 py-4"
    >
      <div
        ref={contentRef}
        className="w-full max-w-7xl mx-auto flex flex-col justify-between min-h-full space-y-4"
      >
        {/* Top Study Header & Action Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-[rgba(255,255,255,0.08)] gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-xl border border-[rgba(134,85,255,0.4)] bg-[rgba(134,85,255,0.1)] text-[#8655FF]">
              <FileCheck2 className="size-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[14px] font-medium text-[#F5F5F7]">
                  STUDY: {result.patientHash}
                </span>
                <span
                  className="rounded-full border px-2.5 py-0.5 font-mono text-[10px]"
                  style={{
                    backgroundColor: theme.bgAlpha,
                    borderColor: theme.border,
                    color: theme.color,
                  }}
                >
                  {result.categoryLabel}
                </span>
              </div>
              <p className="font-mono text-[11px] text-[#A1A1B0] mt-0.5">
                Acquisition: Transthoracic A4C · {result.timestamp} · PACS Node: JCE-VTU-PACS
              </p>
            </div>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="flex min-h-9 items-center gap-1.5 rounded-lg border border-[rgba(255,255,255,0.12)] bg-[rgba(255,255,255,0.04)] px-3 py-1.5 text-[12px] font-medium text-[#F5F5F7] transition-all hover:border-[#7FD6FF]/50 hover:bg-[rgba(255,255,255,0.08)] active:scale-95 cursor-pointer"
            >
              <Download className="size-3.5 text-[#7FD6FF]" />
              <span>Export PDF</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="flex min-h-9 items-center gap-1.5 rounded-lg border border-[rgba(255,255,255,0.12)] bg-[rgba(255,255,255,0.04)] px-3 py-1.5 text-[12px] font-medium text-[#F5F5F7] transition-all hover:bg-[rgba(255,255,255,0.08)] active:scale-95 cursor-pointer"
            >
              <Printer className="size-3.5 text-[#A1A1B0]" />
              <span>Print</span>
            </button>

            <button
              type="button"
              onClick={handleExportJson}
              className="flex min-h-9 items-center gap-1.5 rounded-lg border border-[rgba(255,255,255,0.12)] bg-[rgba(255,255,255,0.04)] px-3 py-1.5 text-[12px] font-medium text-[#F5F5F7] transition-all hover:border-[#A78BFA]/50 hover:bg-[rgba(255,255,255,0.08)] active:scale-95 cursor-pointer"
            >
              <FileCode className="size-3.5 text-[#A78BFA]" />
              <span>JSON Masks</span>
            </button>

            <button
              type="button"
              onClick={() => setShowResetConfirm(true)}
              className="flex min-h-9 items-center gap-1.5 rounded-lg border border-[rgba(134,85,255,0.5)] bg-[#8655FF] px-3.5 py-1.5 text-[12px] font-medium text-white shadow-md shadow-violet-500/20 hover:bg-[#7846ea] active:scale-95 transition-all cursor-pointer"
            >
              <RotateCcw className="size-3.5" />
              <span>New Analysis</span>
            </button>
          </div>
        </div>

        {/* Main 3-Column Clinical Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 items-stretch">
          {/* Column 1: LVEF Dial Gauge & Biomarkers (4 cols) */}
          <div className="lg:col-span-4 flex flex-col justify-between space-y-3">
            <div className="rounded-2xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.025)] p-4 text-center backdrop-blur-xl">
              <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-[#A1A1B0]">
                Left Ventricular Ejection Fraction (LVEF)
              </span>

              <div className="relative mx-auto my-3 flex size-40 items-center justify-center">
                <svg className="size-full -rotate-90 transform" viewBox="0 0 120 120">
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="transparent"
                    stroke="rgba(255, 255, 255, 0.08)"
                    strokeWidth="8"
                    strokeDasharray="326.7"
                    strokeDashoffset="65"
                    strokeLinecap="round"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="transparent"
                    stroke={theme.color}
                    strokeWidth="9"
                    strokeDasharray="326.7"
                    strokeDashoffset={326.7 - (326.7 - 65) * (result.lvef / 100)}
                    strokeLinecap="round"
                    className="transition-all duration-1000 ease-out"
                  />
                </svg>

                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-mono text-[38px] font-medium text-[#F5F5F7] tracking-tight">
                    {result.lvef.toFixed(1)}%
                  </span>
                  <span className="font-mono text-[10px] text-[#A1A1B0]">
                    95% CI: [{result.confidenceInterval[0]}% – {result.confidenceInterval[1]}%]
                  </span>
                </div>
              </div>

              <div
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium"
                style={{
                  backgroundColor: theme.bgAlpha,
                  borderColor: theme.border,
                  color: theme.color,
                }}
              >
                <Heart className="size-3 fill-current" />
                <span>{result.categoryLabel}</span>
              </div>
            </div>

            <div className="rounded-2xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.025)] p-4 flex-1 flex flex-col justify-between backdrop-blur-xl">
              <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-[#A1A1B0]">
                Quantitative Hemodynamic Biomarkers
              </span>

              <div className="grid grid-cols-2 gap-2.5 mt-2">
                <div className="rounded-xl border border-[rgba(255,255,255,0.06)] bg-[rgba(0,0,0,0.32)] p-2.5">
                  <span className="font-mono text-[10px] text-[#A1A1B0]">EDV</span>
                  <p className="font-mono text-[17px] font-medium text-[#F5F5F7]">
                    {result.edv} <span className="text-[11px] text-[#A1A1B0]">mL</span>
                  </p>
                </div>

                <div className="rounded-xl border border-[rgba(255,255,255,0.06)] bg-[rgba(0,0,0,0.32)] p-2.5">
                  <span className="font-mono text-[10px] text-[#A1A1B0]">ESV</span>
                  <p className="font-mono text-[17px] font-medium text-[#F5F5F7]">
                    {result.esv} <span className="text-[11px] text-[#A1A1B0]">mL</span>
                  </p>
                </div>

                <div className="rounded-xl border border-[rgba(255,255,255,0.06)] bg-[rgba(0,0,0,0.32)] p-2.5">
                  <span className="font-mono text-[10px] text-[#A1A1B0]">Stroke Vol (SV)</span>
                  <p className="font-mono text-[17px] font-medium text-[#F5F5F7]">
                    {result.strokeVolume} <span className="text-[11px] text-[#A1A1B0]">mL</span>
                  </p>
                </div>

                <div className="rounded-xl border border-[rgba(255,255,255,0.06)] bg-[rgba(0,0,0,0.32)] p-2.5">
                  <span className="font-mono text-[10px] text-[#A1A1B0]">Cardiac Out (CO)</span>
                  <p className="font-mono text-[17px] font-medium text-[#F5F5F7]">
                    {result.cardiacOutput} <span className="text-[11px] text-[#A1A1B0]">L/min</span>
                  </p>
                </div>
              </div>

              <div className="mt-2 pt-2 border-t border-[rgba(255,255,255,0.06)] flex items-center justify-between text-[11px] font-mono text-[#A1A1B0]">
                <span>Heart Rate: {result.heartRate} BPM</span>
                <span className="text-[#3DDC97]">Model MAE: 4.84%</span>
              </div>
            </div>
          </div>

          {/* Column 2: Interactive Cine Loop Inspector + Keyframes + Impression (5 cols) */}
          <div className="lg:col-span-5 flex flex-col justify-between space-y-3">
            <div className="rounded-2xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.025)] p-4 flex-1 flex flex-col justify-between backdrop-blur-xl">
              <div className="flex flex-wrap items-center justify-between pb-2 border-b border-[rgba(255,255,255,0.08)] gap-2">
                <div>
                  <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-[#A78BFA]">
                    Interactive Ventricular Kinematics
                  </span>
                  <h4 className="text-[15px] font-medium text-[#F5F5F7]">
                    Cine Loop & ED/ES Delineation
                  </h4>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={showMask}
                    onClick={() => setShowMask(!showMask)}
                    title="Toggle Mask [M]"
                    className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-medium cursor-pointer transition-all ${
                      showMask
                        ? "border-[rgba(61,220,151,0.45)] bg-[rgba(61,220,151,0.14)] text-[#3DDC97]"
                        : "border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.03)] text-[#A1A1B0]"
                    }`}
                  >
                    <Layers className="size-3" />
                    <span>Mask [M]</span>
                  </button>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={showHeatmap}
                    onClick={() => setShowHeatmap(!showHeatmap)}
                    title="Toggle Grad-CAM [G]"
                    className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-medium cursor-pointer transition-all ${
                      showHeatmap
                        ? "border-[rgba(134,85,255,0.45)] bg-[rgba(134,85,255,0.14)] text-[#A78BFA]"
                        : "border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.03)] text-[#A1A1B0]"
                    }`}
                  >
                    <Eye className="size-3" />
                    <span>Grad-CAM [G]</span>
                  </button>
                </div>
              </div>

              {/* Dynamic Live Cine Frame + Peak Reference Cards */}
              <div className="grid grid-cols-3 gap-2.5 mt-3">
                {/* Live Scrubbed Frame */}
                <div className="col-span-1 rounded-xl border border-[rgba(134,85,255,0.35)] bg-[#030306] p-2">
                  <div className="flex items-center justify-between pb-1 font-mono text-[9px]">
                    <span className="text-[#8655FF]">F{String(activeFrameIdx + 1).padStart(2, "0")} LIVE</span>
                    <span className="text-[#F5F5F7]">{activePoint?.volumeMl} mL</span>
                  </div>
                  <div className="relative h-28 w-full rounded-lg bg-[#080811] flex items-center justify-center overflow-hidden border border-[rgba(255,255,255,0.05)]">
                    <svg className="size-full" viewBox="0 0 100 100">
                      <defs>
                        <radialGradient id="gradcam-grad-live" cx="50%" cy="54%" r="48%">
                          <stop offset="0%" stopColor="#FF4D6D" stopOpacity={0.7 * (heatmapIntensity / 100)} />
                          <stop offset="45%" stopColor="#8655FF" stopOpacity={0.55 * (heatmapIntensity / 100)} />
                          <stop offset="100%" stopColor="#050507" stopOpacity="0" />
                        </radialGradient>
                      </defs>
                      <path
                        d="M 50,10 L 88,90 A 60,60 0 0,1 12,90 Z"
                        fill="rgba(255,255,255,0.025)"
                        stroke="rgba(255,255,255,0.06)"
                        strokeWidth="0.5"
                      />
                      {showHeatmap && (
                        <circle cx="50" cy="56" r={22 + expansionFactor * 7} fill="url(#gradcam-grad-live)" />
                      )}
                      <path
                        d={liveCavityPath}
                        fill="rgba(134,85,255,0.18)"
                        stroke={showMask ? "#7FD6FF" : "rgba(255,255,255,0.25)"}
                        strokeWidth={showMask ? "1.8" : "1"}
                        strokeDasharray={showMask ? "none" : "2,2"}
                      />
                    </svg>
                    <span className="absolute bottom-1 left-1.5 font-mono text-[8px] uppercase text-[#A78BFA]">
                      {activePoint?.phase}
                    </span>
                  </div>
                </div>

                {/* Reference ED Frame */}
                <div className="col-span-1 rounded-xl border border-[rgba(255,255,255,0.08)] bg-[#030306] p-2">
                  <div className="flex items-center justify-between pb-1 font-mono text-[9px]">
                    <span className="text-[#7FD6FF]">ED PEAK</span>
                    <span className="text-[#A1A1B0]">{result.edv} mL</span>
                  </div>
                  <div className="relative h-28 w-full rounded-lg bg-[#080811] flex items-center justify-center overflow-hidden border border-[rgba(255,255,255,0.04)]">
                    <svg className="size-full" viewBox="0 0 100 100">
                      <path
                        d="M 50,10 L 88,90 A 60,60 0 0,1 12,90 Z"
                        fill="rgba(255,255,255,0.025)"
                        stroke="rgba(255,255,255,0.06)"
                        strokeWidth="0.5"
                      />
                      {showHeatmap && (
                        <circle
                          cx="50"
                          cy="56"
                          r="28"
                          fill="url(#gradcam-grad-live)"
                          opacity={heatmapIntensity / 100}
                        />
                      )}
                      <path
                        d="M 50,22 Q 78,40 76,75 Q 50,90 24,75 Q 22,40 50,22 Z"
                        fill="rgba(76,141,255,0.18)"
                        stroke={showMask ? "#3DDC97" : "rgba(255,255,255,0.25)"}
                        strokeWidth={showMask ? "1.8" : "1"}
                        strokeDasharray={showMask ? "none" : "2,2"}
                      />
                    </svg>
                    <span className="absolute bottom-1 left-1.5 font-mono text-[8px] text-[#525266]">
                      MAX FILL
                    </span>
                  </div>
                </div>

                {/* Reference ES Frame */}
                <div className="col-span-1 rounded-xl border border-[rgba(255,255,255,0.08)] bg-[#030306] p-2">
                  <div className="flex items-center justify-between pb-1 font-mono text-[9px]">
                    <span className="text-[#FF4D6D]">ES NADIR</span>
                    <span className="text-[#A1A1B0]">{result.esv} mL</span>
                  </div>
                  <div className="relative h-28 w-full rounded-lg bg-[#080811] flex items-center justify-center overflow-hidden border border-[rgba(255,255,255,0.04)]">
                    <svg className="size-full" viewBox="0 0 100 100">
                      <path
                        d="M 50,10 L 88,90 A 60,60 0 0,1 12,90 Z"
                        fill="rgba(255,255,255,0.025)"
                        stroke="rgba(255,255,255,0.06)"
                        strokeWidth="0.5"
                      />
                      {showHeatmap && (
                        <circle
                          cx="50"
                          cy="58"
                          r="22"
                          fill="url(#gradcam-grad-live)"
                          opacity={heatmapIntensity / 100}
                        />
                      )}
                      <path
                        d="M 50,30 Q 68,45 66,70 Q 50,82 34,70 Q 32,45 50,30 Z"
                        fill="rgba(255,77,109,0.18)"
                        stroke={showMask ? "#FF4D6D" : "rgba(255,255,255,0.25)"}
                        strokeWidth={showMask ? "1.8" : "1"}
                        strokeDasharray={showMask ? "none" : "2,2"}
                      />
                    </svg>
                    <span className="absolute bottom-1 left-1.5 font-mono text-[8px] text-[#525266]">
                      PEAK SYSTOLE
                    </span>
                  </div>
                </div>
              </div>

              {/* Interactive Frame Scrubber + Grad-CAM Opacity Controls */}
              <div className="mt-3 pt-2.5 border-t border-[rgba(255,255,255,0.06)] space-y-2.5">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIsCinePlaying(false);
                      setActiveFrameIdx((p) => (p - 1 + totalFrames) % totalFrames);
                    }}
                    aria-label="Previous Frame"
                    className="flex size-7 items-center justify-center rounded-lg border border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.03)] text-[#A1A1B0] hover:text-white cursor-pointer"
                  >
                    <SkipBack className="size-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsCinePlaying((p) => !p)}
                    aria-label={isCinePlaying ? "Pause Cine Loop (Space)" : "Play Cine Loop (Space)"}
                    className="flex size-7 items-center justify-center rounded-lg border border-[#8655FF]/50 bg-[#8655FF]/20 text-white hover:bg-[#8655FF] transition-colors cursor-pointer"
                  >
                    {isCinePlaying ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsCinePlaying(false);
                      setActiveFrameIdx((p) => (p + 1) % totalFrames);
                    }}
                    aria-label="Next Frame"
                    className="flex size-7 items-center justify-center rounded-lg border border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.03)] text-[#A1A1B0] hover:text-white cursor-pointer"
                  >
                    <SkipForward className="size-3.5" />
                  </button>

                  <input
                    type="range"
                    data-no-swipe="true"
                    min={0}
                    max={totalFrames - 1}
                    value={activeFrameIdx}
                    aria-label="Scrub echocardiogram frame"
                    onChange={(e) => {
                      setIsCinePlaying(false);
                      setActiveFrameIdx(Number(e.target.value));
                    }}
                    className="pacs-slider flex-1"
                  />

                  <span className="font-mono text-[10px] text-[#7FD6FF] w-14 text-right">
                    {activeFrameIdx + 1}/{totalFrames}
                  </span>
                </div>

                {showHeatmap && (
                  <div className="flex items-center gap-3 text-[10px] font-mono text-[#A1A1B0]">
                    <span className="shrink-0">Grad-CAM Gain</span>
                    <input
                      type="range"
                      data-no-swipe="true"
                      min={15}
                      max={100}
                      value={heatmapIntensity}
                      aria-label="Adjust Grad-CAM intensity"
                      onChange={(e) => setHeatmapIntensity(Number(e.target.value))}
                      className="pacs-slider flex-1"
                    />
                    <span className="w-8 text-right text-[#A78BFA]">{heatmapIntensity}%</span>
                  </div>
                )}
              </div>
            </div>

            {/* Clinical Impression */}
            <div className="rounded-2xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.025)] p-3.5 backdrop-blur-xl">
              <div className="flex items-center gap-1.5 pb-1 text-[#3DDC97]">
                <CheckCircle2 className="size-4" />
                <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-[#F5F5F7]">
                  Automated Clinical Impression (AI Diagnostic Report)
                </span>
              </div>
              <p className="text-[12px] leading-relaxed text-[#A1A1B0]">
                {result.clinicalImpression}
              </p>
            </div>
          </div>

          {/* Column 3: Synchronized Volume Curve & Consensus (3 cols) */}
          <div className="lg:col-span-3 flex flex-col justify-between space-y-3">
            <div className="rounded-2xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.025)] p-4 flex-1 flex flex-col justify-between backdrop-blur-xl">
              <div className="flex items-center justify-between pb-2">
                <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-[#A78BFA]">
                  Volume-Time Curve
                </span>
                <span className="font-mono text-[10px] text-[#7FD6FF]">
                  F{activeFrameIdx + 1} · {activePoint?.volumeMl} mL
                </span>
              </div>

              <div className="h-44 w-full pt-1">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={result.volumeCurve}
                    margin={{ top: 5, right: 5, left: -25, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="volumeColorD" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#8655FF" stopOpacity={0.45} />
                        <stop offset="95%" stopColor="#8655FF" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <XAxis
                      dataKey="frame"
                      stroke="#525266"
                      tickLine={false}
                      tick={{ fill: "#A1A1B0", fontSize: 10, fontFamily: "Geist Mono" }}
                    />
                    <YAxis
                      domain={["auto", "auto"]}
                      stroke="#525266"
                      tickLine={false}
                      tick={{ fill: "#A1A1B0", fontSize: 10, fontFamily: "Geist Mono" }}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const data = payload[0].payload;
                          return (
                            <div className="rounded-lg border border-[rgba(255,255,255,0.14)] bg-[#0B0B12]/95 p-2 font-mono text-[10px] shadow-xl backdrop-blur-md">
                              <p className="text-[#8655FF]">
                                Frame {data.frame} ({data.timeSec}s)
                              </p>
                              <p className="text-[#F5F5F7] font-medium text-[12px]">
                                {data.volumeMl} mL
                              </p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <ReferenceLine
                      x={activeFrameIdx + 1}
                      stroke="#7FD6FF"
                      strokeWidth={1.5}
                      strokeDasharray="3 3"
                    />
                    <Area
                      type="monotone"
                      dataKey="volumeMl"
                      stroke="#8655FF"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#volumeColorD)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[rgba(255,255,255,0.06)] text-[10px] font-mono text-[#A1A1B0]">
                <span>EDV: {result.edv}</span>
                <span>ESV: {result.esv}</span>
                <span className="text-[#7FD6FF]">SV: {result.strokeVolume} mL</span>
              </div>
            </div>

            <div className="rounded-2xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.025)] p-4 space-y-2 backdrop-blur-xl">
              <div className="flex items-center gap-2 text-[#F5F5F7]">
                <ShieldCheck className="size-4 text-[#8655FF]" />
                <span className="font-mono text-[11px] font-medium">Model Consensus</span>
              </div>
              <div className="space-y-1 font-mono text-[11px] text-[#A1A1B0]">
                <div className="flex justify-between">
                  <span>3D ResNet Kinematics:</span>
                  <span className="text-[#F5F5F7]">65% Weight</span>
                </div>
                <div className="flex justify-between">
                  <span>Simpson&apos;s Biplane Rule:</span>
                  <span className="text-[#F5F5F7]">35% Weight</span>
                </div>
                <div className="flex justify-between">
                  <span>Attention Confidence:</span>
                  <span className="text-[#3DDC97]">{result.attentionConfidence}%</span>
                </div>
              </div>
              <p className="pt-1 text-[10px] text-[#A1A1B0]/70 font-mono">
                Keys: Space Play · ←→ Scrub · M Mask · G Grad-CAM
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Animated Reset Confirmation Modal */}
      <AnimatePresence>
        {showResetConfirm && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Confirm New Analysis"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowResetConfirm(false);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 10 }}
              transition={{ type: "spring", stiffness: 320, damping: 28 }}
              className="w-full max-w-md rounded-2xl border border-[rgba(255,255,255,0.12)] bg-[#0B0B12] p-6 shadow-2xl text-[#F5F5F7]"
            >
              <div className="flex items-center gap-3 text-[#E03131]">
                <AlertTriangle className="size-6" />
                <h4 className="text-[18px] font-medium">Start New Analysis?</h4>
              </div>
              <p className="mt-2 text-[13px] text-[#A1A1B0] leading-relaxed">
                This will clear the current telemetry session for study {result.patientHash} and return to the Upload Studio.
              </p>
              <div className="mt-6 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowResetConfirm(false)}
                  className="min-h-10 rounded-lg border border-[rgba(255,255,255,0.12)] px-4 py-2 text-[12px] text-[#A1A1B0] hover:text-[#F5F5F7] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowResetConfirm(false);
                    onNewAnalysis();
                  }}
                  className="min-h-10 rounded-lg border border-[#E03131] bg-[#E03131] px-4 py-2 text-[12px] font-medium text-white hover:bg-red-700 cursor-pointer shadow-lg shadow-red-900/40"
                >
                  Confirm &amp; Return to Upload
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
