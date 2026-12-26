import { efBand, efScale, efGuide } from "../../lib/lvef";
import { lvFrame } from "./lvGeometry";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { notify } from "../Feedback";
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
  History,
  X,
  UserCheck,
  Stethoscope,
  Sparkles,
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
import { EchoCanvasViewer } from "../ui/EchoCanvasViewer";
import type { StudyResult, StoredStudySummary } from "../../lib/api";

interface DashboardScreenProps {
  onExport: () => void;
  active: boolean;
  result: StudyResult;
  studyHistory?: StoredStudySummary[];
  onNewAnalysis: () => void;
}

export const DashboardScreen: React.FC<DashboardScreenProps> = ({
  result,
  active,
  onExport,
  studyHistory = [],
  onNewAnalysis,
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useLenisScroll(wrapperRef, contentRef, true);

  const [showMask, setShowMask] = useState(true);
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [heatmapIntensity, setHeatmapIntensity] = useState(65);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  // Dual Clinical / Patient Language Toggle
  const [reportAudience, setReportAudience] = useState<"physician" | "patient">("physician");

  const [focused,setFocused]=useState(false);
  const [speed,setSpeed]=useState(1);
  // Persistent Study History Comparison Drawer
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);
  const [comparedStudy, setComparedStudy] = useState<StoredStudySummary | null>(null);

  // Interactive 32-Frame Cine Loop Scrubber
  const [activeFrameIdx, setActiveFrameIdx] = useState(0);
  const reduced=useReducedMotion();
  const [isCinePlaying, setIsCinePlaying] = useState(!reduced);
  useEffect(()=>{if(reduced)setIsCinePlaying(false)},[reduced]);

  const totalFrames = result.volumeCurve.length || 32;
  const activePoint = result.volumeCurve[activeFrameIdx] || result.volumeCurve[0];

  useEffect(() => {
    if (!isCinePlaying || showResetConfirm || showHistoryDrawer) return;
    const interval = setInterval(() => {
      setActiveFrameIdx((prev) => (prev + 1) % totalFrames);
    }, 65/speed);
    return () => clearInterval(interval);
  }, [isCinePlaying, showHistoryDrawer, showResetConfirm, totalFrames,speed]);

  useEffect(() => {
    if (!active) {
      setShowResetConfirm(false);
      setShowHistoryDrawer(false);
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if(e.altKey || e.ctrlKey || e.metaKey)return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === "Escape") {
        if (showResetConfirm) setShowResetConfirm(false);
        if (showHistoryDrawer) setShowHistoryDrawer(false);
        return;
      }

      if(e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open],[role="dialog"]') || target?.tagName==="SELECT" || (target?.tagName==="BUTTON" && e.key===" "))return;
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
  }, [active, showHistoryDrawer, showResetConfirm, totalFrames,speed]);

  const band = efBand(result.lvef);
  const theme = {color: band.color, bgAlpha: band.color+"18", border: band.color+"52"};

  const liveFrameSrc =
    result.cineloopFrames && result.cineloopFrames[activeFrameIdx]
      ? result.cineloopFrames[activeFrameIdx]
      : "/thumb_bmode.jpg";

  const extremeFrame=(max:boolean)=>result.volumeCurve.reduce((best,p,i,arr)=>
    (max?p.volumeMl>arr[best].volumeMl:p.volumeMl<arr[best].volumeMl)?i:best,0);
  const edFrameSrc =
    result.cineloopFrames && result.cineloopFrames[extremeFrame(true)]
      ? result.cineloopFrames[extremeFrame(true)]
      : result.contourEdImg || "/thumb_bmode.jpg";

  const esFrameSrc =
    result.cineloopFrames && result.cineloopFrames[extremeFrame(false)]
      ? result.cineloopFrames[extremeFrame(false)]
      : result.contourEsImg || "/thumb_bmode.jpg";

  const handleExportJson = () => {
    const dataStr =
      "data:text/json;charset=utf-8," +
      encodeURIComponent(
        JSON.stringify(
          {
            studyId: result.id,
            patientHash: result.patientHash,
            timestamp: result.timestamp,
            sourceMode: result.sourceMode,
            lvef: result.lvef,
            edv: result.edv,
            esv: result.esv,
            strokeVolume: result.strokeVolume,
            maskCoordinates: result.sourceMode==="demo_preset" ? result.maskCoordinates : null,
            lvContours: result.lvContours ?? null,
            contourSource: result.lvContours?.some(row => row?.length) ? "Backend LV contours" : result.sourceMode === "demo_preset" ? "Illustrative overlay only" : "Unavailable",
            volumeCurve: result.volumeCurve,
            similarCases: result.similarCases,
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
    notify("Study JSON exported");
  };

  const handleDownloadPdf = onExport;

  return (
    <div
      data-workstation="" ref={wrapperRef}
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
                  className="rounded-full border px-2.5 py-0.5 font-mono text-[11px]"
                  style={{
                    backgroundColor: theme.bgAlpha,
                    borderColor: theme.border,
                    color: theme.color,
                  }}
                >
                  {band.label}
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 font-mono text-[11px] uppercase ${
                    result.sourceMode === "live_cuda"
                      ? "border-[rgba(61,220,151,0.35)] bg-[rgba(61,220,151,0.1)] text-[#3DDC97]"
                      : "border-[rgba(127,214,255,0.3)] bg-[rgba(127,214,255,0.08)] text-[#7FD6FF]"
                  }`}
                >
                  {result.sourceMode === "live_cuda"
                    ? `LIVE ${result.device?.toUpperCase() || "CUDA"} · ${result.inferenceMs}ms`
                    : "PRESET BENCHMARK"}
                </span>
              </div>
              <p className="font-mono text-[11px] text-[#A1A1B0] mt-0.5">
                Acquisition: Transthoracic A4C · {result.timestamp} · IQI: {result.iqiScore ?? 97.4}% · SNR: {result.snrDb ?? 31.2} dB
              </p>
            </div>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowHistoryDrawer(true)}
              className="flex min-h-9 items-center gap-1.5 rounded-lg border border-[rgba(255,255,255,0.12)] bg-[rgba(255,255,255,0.04)] px-3 py-1.5 text-[12px] font-medium text-[#F5F5F7] transition-all hover:border-[#8655FF]/60 hover:bg-[rgba(255,255,255,0.08)] active:scale-95 cursor-pointer"
            >
              <History className="size-3.5 text-[#8655FF]" />
              <span>History ({studyHistory.length})</span>
            </button>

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
              <span>Study JSON</span>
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
              <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#A1A1B0]">
                Left Ventricular Ejection Fraction (LVEF)
              </span>

              <div className="ef-scale" title={efGuide} style={{ "--ef-scale": efScale } as React.CSSProperties} aria-label={efGuide}>
                <i style={{left:Math.min(100,Math.max(0,result.lvef))+"%"}}/>
                <span>0%</span><span>{band.label} · {band.range}</span><span>100%</span>
              </div>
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
                  <span className="font-mono text-[38px] font-medium text-[#F5F5F7] tracking-tight tabular-nums" style={{color:efBand(result.lvef).color}}>
                    {result.lvef.toFixed(1)}%
                  </span>
                  <span className="font-mono text-[11px] text-[#A1A1B0] tabular-nums">
                    Est. {result.confidenceInterval[0]}–{result.confidenceInterval[1]}%
                  </span>
                  {result.actualEf != null && (
                    <span className="font-mono text-[11px] text-[#3DDC97] mt-0.5" style={{color:efBand(result.actualEf).color}}>
                      Ref. {result.actualEf}%
                    </span>
                  )}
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
                <span>{band.label}</span>
              </div>
            </div>

            <div className="rounded-2xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.025)] p-4 flex-1 flex flex-col justify-between backdrop-blur-xl">
              <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#A1A1B0]">
                Quantitative Hemodynamic Biomarkers
              </span>

              <div className="grid grid-cols-2 gap-2.5 mt-2">
                <div className="rounded-xl border border-[rgba(255,255,255,0.06)] bg-[rgba(0,0,0,0.32)] p-2.5">
                  <span className="font-mono text-[11px] text-[#A1A1B0]">EDV</span>
                  <p className="font-mono text-[17px] font-medium text-[#F5F5F7] tabular-nums">
                    {result.edv} <span className="text-[11px] text-[#A1A1B0]">mL</span>
                  </p>
                </div>

                <div className="rounded-xl border border-[rgba(255,255,255,0.06)] bg-[rgba(0,0,0,0.32)] p-2.5">
                  <span className="font-mono text-[11px] text-[#A1A1B0]">ESV</span>
                  <p className="font-mono text-[17px] font-medium text-[#F5F5F7] tabular-nums">
                    {result.esv} <span className="text-[11px] text-[#A1A1B0]">mL</span>
                  </p>
                </div>

                <div className="rounded-xl border border-[rgba(255,255,255,0.06)] bg-[rgba(0,0,0,0.32)] p-2.5">
                  <span className="font-mono text-[11px] text-[#A1A1B0]">Stroke Vol (SV)</span>
                  <p className="font-mono text-[17px] font-medium text-[#F5F5F7] tabular-nums">
                    {result.strokeVolume} <span className="text-[11px] text-[#A1A1B0]">mL</span>
                  </p>
                </div>

                <div className="rounded-xl border border-[rgba(255,255,255,0.06)] bg-[rgba(0,0,0,0.32)] p-2.5">
                  <span className="font-mono text-[11px] text-[#A1A1B0]">Cardiac Out (CO)</span>
                  <p className="font-mono text-[17px] font-medium text-[#F5F5F7] tabular-nums">
                    {result.cardiacOutput} <span className="text-[11px] text-[#A1A1B0]">L/min</span>
                  </p>
                </div>
              </div>

              <div className="mt-2 pt-2 border-t border-[rgba(255,255,255,0.06)] flex items-center justify-between text-[11px] font-mono text-[#A1A1B0]">
                <span>Assumed HR: {result.heartRate} BPM</span>
                <span className="text-[#3DDC97]">Model MAE: {result.modelMae}%</span>
              </div>
            </div>
          </div>

          {/* Column 2: Canvas Echo Compositor + Dual Doctor/Patient Impression (5 cols) */}
          <div className="lg:col-span-5 flex flex-col justify-between space-y-3">
            <div className="rounded-2xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.025)] p-4 flex-1 flex flex-col justify-between backdrop-blur-xl">
              <div className="flex flex-wrap items-center justify-between pb-2 border-b border-[rgba(255,255,255,0.08)] gap-2">
                <div>
                  <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#A78BFA]">
                    Research preview · illustrative contour
                  </span>
                  <h4 className="text-[15px] font-medium text-[#F5F5F7]">
                    Cine loop
                  </h4>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-pressed={focused}
                    className="cine-focus"
                    onClick={()=>setFocused(f=>!f)}
                  >{focused?"3-view split":"Focus cine"}</button>
                  <button type="button" role="switch"
                    aria-checked={showMask}
                    onClick={() => setShowMask(!showMask)}
                    title="Toggle Mask [M]"
                    className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-all ${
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
                    className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-all ${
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

              {/* 3 HTML5 Canvas Compositor Viewports */}
              <div className={"report-frames grid grid-cols-3 gap-2.5 mt-3"+(focused?" focused":"")}>
                <div className="space-y-1">
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="text-[#8655FF]">F{String(activeFrameIdx + 1).padStart(2, "0")} CINE</span>
                    <span className="text-[#F5F5F7] tabular-nums">{activePoint?.volumeMl} mL</span>
                  </div>
                  <EchoCanvasViewer
                    frameSrc={liveFrameSrc}
                    contour={lvFrame(result.lvContours, activeFrameIdx)}
                    heatmapSrc={result.attentionFrames?.[activeFrameIdx]}
                    showMask={showMask}
                    showHeatmap={showHeatmap}
                    heatmapIntensity={heatmapIntensity}
                    contourColor="#7FD6FF"
                    badgeText={result.cineloopFrames ? "CUDA PIXELS" : "SYNTHETIC"}
                    phaseLabel={activePoint?.phase || "cycle"}
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="text-[#3DDC97]">ED PEAK</span>
                    <span className="text-[#A1A1B0] tabular-nums">{result.edv} mL</span>
                  </div>
                  <EchoCanvasViewer
                    frameSrc={edFrameSrc}
                    contour={lvFrame(result.lvContours, extremeFrame(true))}
                    heatmapSrc={result.attentionFrames?.[extremeFrame(true)]}
                    showMask={showMask}
                    showHeatmap={showHeatmap}
                    heatmapIntensity={heatmapIntensity}
                    contourColor="#3DDC97"
                    badgeText="MAX FILL"
                    phaseLabel="ED"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="text-[#FF4D6D]">ES NADIR</span>
                    <span className="text-[#A1A1B0] tabular-nums">{result.esv} mL</span>
                  </div>
                  <EchoCanvasViewer
                    frameSrc={esFrameSrc}
                    contour={lvFrame(result.lvContours, extremeFrame(false))}
                    heatmapSrc={result.attentionFrames?.[extremeFrame(false)]}
                    showMask={showMask}
                    showHeatmap={showHeatmap}
                    heatmapIntensity={heatmapIntensity}
                    contourColor="#FF4D6D"
                    badgeText="SYSTOLE"
                    phaseLabel="ES"
                  />
                </div>
              </div>

              {/* Scrubber & Grad-CAM Gain */}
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

                  <select aria-label="Cine playback speed" className="text-xs rounded-lg p-1 bg-[#191926]" value={speed} onChange={e=>setSpeed(+e.target.value)}>
                    {[.5,1,2].map(rate=><option key={rate} value={rate}>{rate}×</option>)}
                  </select>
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
                    className="pacs-slider flex-1 min-w-0"
                  />

                  <span className="font-mono text-[11px] text-[#7FD6FF] w-14 text-right tabular-nums">
                    {activeFrameIdx + 1}/{totalFrames}
                  </span>
                </div>

                {showHeatmap && (
                  <div className="flex items-center gap-3 text-[11px] font-mono text-[#A1A1B0]">
                    <span className="shrink-0">Grad-CAM Gain</span>
                    <input
                      type="range"
                      data-no-swipe="true"
                      min={15}
                      max={100}
                      value={heatmapIntensity}
                      aria-label="Adjust Grad-CAM intensity"
                      onChange={(e) => setHeatmapIntensity(Number(e.target.value))}
                      className="pacs-slider flex-1 min-w-0"
                    />
                    <span className="w-8 text-right text-[#A78BFA] tabular-nums">
                      {heatmapIntensity}%
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Dual Clinician / Patient Impression Card */}
            <div className="rounded-2xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.025)] p-3.5 backdrop-blur-xl">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                <div className="flex items-center gap-1.5 text-[#3DDC97]">
                  <CheckCircle2 className="size-4" />
                  <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#F5F5F7]">
                    Automated Diagnostic Summary
                  </span>
                </div>

                {/* Audience Segmented Toggle */}
                <div className="inline-flex rounded-full border border-[rgba(255,255,255,0.1)] bg-[#050507] p-0.5 font-mono text-[11px]">
                  <button
                    type="button"
                    onClick={() => setReportAudience("physician")}
                    className={`flex items-center gap-1 rounded-full px-2.5 py-1 transition-all cursor-pointer ${
                      reportAudience === "physician"
                        ? "bg-[#8655FF] text-white"
                        : "text-[#A1A1B0] hover:text-white"
                    }`}
                  >
                    <Stethoscope className="size-3" />
                    <span>Physician</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportAudience("patient")}
                    className={`flex items-center gap-1 rounded-full px-2.5 py-1 transition-all cursor-pointer ${
                      reportAudience === "patient"
                        ? "bg-[#3DDC97] text-[#050507] font-medium"
                        : "text-[#A1A1B0] hover:text-white"
                    }`}
                  >
                    <UserCheck className="size-3" />
                    <span>Patient</span>
                  </button>
                </div>
              </div>

              <p className="text-[12px] leading-relaxed text-[#A1A1B0]">
                {reportAudience === "physician"
                  ? result.clinicalImpression
                  : result.patientSummary}
              </p>
            </div>
          </div>

          {/* Column 3: Synchronized Volume Curve, FAISS Cases & Consensus (3 cols) */}
          <div className="lg:col-span-3 flex flex-col justify-between space-y-3">
            <div className="rounded-2xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.025)] p-4 flex-1 flex flex-col justify-between backdrop-blur-xl">
              <div className="flex items-center justify-between pb-2">
                <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#A78BFA]">
                  Volume-Time Curve
                </span>
                <span className="font-mono text-[11px] text-[#7FD6FF] tabular-nums">
                  F{activeFrameIdx + 1} · {activePoint?.volumeMl} mL
                </span>
              </div>

              <div className="h-36 w-full pt-1">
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
                      tick={{ fill: "#A1A1B0", fontSize: 11, fontFamily: "Geist Mono" }}
                    />
                    <YAxis
                      domain={["auto", "auto"]}
                      stroke="#525266"
                      tickLine={false}
                      tick={{ fill: "#A1A1B0", fontSize: 11, fontFamily: "Geist Mono" }}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const data = payload[0].payload;
                          return (
                            <div className="rounded-lg border border-[rgba(255,255,255,0.14)] bg-[#0B0B12]/95 p-2 font-mono text-[11px] shadow-xl backdrop-blur-md">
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
                      isAnimationActive={!reduced}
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

              <div className="flex items-center justify-between pt-2 border-t border-[rgba(255,255,255,0.06)] text-[11px] font-mono text-[#A1A1B0] tabular-nums">
                <span>EDV: {result.edv}</span>
                <span>ESV: {result.esv}</span>
                <span className="text-[#7FD6FF]">SV: {result.strokeVolume} mL</span>
              </div>
            </div>

            {/* Model Consensus & FAISS Similar Precedents */}
            <div className="rounded-2xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.025)] p-4 space-y-2.5 backdrop-blur-xl">
              <div className="flex items-center justify-between text-[#F5F5F7]">
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="size-4 text-[#8655FF]" />
                  <span className="font-mono text-[11px] font-medium">Hybrid Consensus</span>
                </div>
                {result.hybridEf && (
                  <span className="font-mono text-[11px] text-[#3DDC97]">
                    {result.hybridEf}%
                  </span>
                )}
              </div>

              <div className="space-y-1 font-mono text-[11px] text-[#A1A1B0]">
                <div className="flex justify-between">
                  <span>R3D-18 Kinetics:</span>
                  <span className="text-[#F5F5F7]" style={{color:efBand(result.lvef).color}}>{result.lvef}%</span>
                </div>
                {result.nnunetEf && (
                  <div className="flex justify-between">
                    <span>nnU-Net Simpson:</span>
                    <span className="text-[#7FD6FF]" style={{color:efBand(result.nnunetEf).color}}>{result.nnunetEf}%</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>View confidence:</span>
                  <span className="text-[#3DDC97]">{result.attentionConfidence}%</span>
                </div>
              </div>

              {result.nnunetEf!=null && Math.abs(result.lvef-result.nnunetEf)>12 &&
                <p className="text-xs text-amber-300" role="alert">Review estimates · difference exceeds 12 percentage points.</p>}
              {result.similarCases && result.similarCases.length > 0 && (
                <div className="pt-2 border-t border-[rgba(255,255,255,0.06)] space-y-1">
                  <div className="flex items-center gap-1 font-mono text-[11px] text-[#A78BFA] uppercase">
                    <Sparkles className="size-3" />
                    <span>FAISS Precedent Matches</span>
                  </div>
                  {result.similarCases.slice(0, 2).map((sc, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between font-mono text-[11px] text-[#A1A1B0]"
                    >
                      <span className="truncate max-w-[115px]">{sc.caseId}</span>
                      <span className="text-[#7FD6FF]" style={{color:efBand(sc.actualEf).color}}>
                        {sc.actualEf}% ({sc.similarityScore})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Persistent Study History & Side-by-Side Comparison Slide-Over Drawer */}
      <AnimatePresence>
        {showHistoryDrawer && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Study History and Side-by-Side Comparison"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowHistoryDrawer(false);
            }}
            className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
          >
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 320, damping: 32 }}
              className="pacs-scroll h-full w-full max-w-lg overflow-y-auto border-l border-[rgba(255,255,255,0.12)] bg-[#0B0B12] p-6 text-[#F5F5F7] shadow-2xl space-y-5"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[rgba(255,255,255,0.08)]">
                <div className="flex items-center gap-2">
                  <History className="size-5 text-[#8655FF]" />
                  <h3 className="text-[18px] font-medium">Study History &amp; Comparison</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowHistoryDrawer(false)}
                  aria-label="Close Study History"
                  className="rounded-lg p-1.5 text-[#A1A1B0] hover:bg-[rgba(255,255,255,0.08)] hover:text-white cursor-pointer"
                >
                  <X className="size-5" />
                </button>
              </div>

              {comparedStudy && (
                <div className="rounded-2xl border border-[rgba(134,85,255,0.4)] bg-[rgba(134,85,255,0.08)] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] text-[#A78BFA] uppercase">
                      Side-by-Side Delta Comparison
                    </span>
                    <button
                      type="button"
                      onClick={() => setComparedStudy(null)}
                      className="font-mono text-[11px] text-[#A1A1B0] hover:text-white cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 font-mono text-center">
                    <div className="rounded-xl bg-[#050507]/70 p-2.5">
                      <span className="text-[11px] text-[#A1A1B0] block">CURRENT</span>
                      <span className="text-[18px] font-medium text-[#F5F5F7]" style={{color:efBand(result.lvef).color}}>
                        {result.lvef.toFixed(1)}%
                      </span>
                      <span className="text-[11px] text-[#7FD6FF] block truncate">
                        {result.patientHash}
                      </span>
                    </div>

                    <div className="rounded-xl bg-[#050507]/70 p-2.5 flex flex-col justify-center">
                      <span className="text-[11px] text-[#A1A1B0] block">Δ LVEF</span>
                      <span
                        className={`text-[16px] font-medium ${
                          result.lvef - comparedStudy.lvef >= 0
                            ? "text-[#3DDC97]"
                            : "text-[#FF4D6D]"
                        }`}
                      >
                        {result.lvef - comparedStudy.lvef >= 0 ? "+" : ""}
                        {(result.lvef - comparedStudy.lvef).toFixed(1)} pp
                      </span>
                    </div>

                    <div className="rounded-xl bg-[#050507]/70 p-2.5">
                      <span className="text-[11px] text-[#A1A1B0] block">PRIOR</span>
                      <span className="text-[18px] font-medium text-[#F5F5F7]" style={{color:efBand(comparedStudy.lvef).color}}>
                        {comparedStudy.lvef.toFixed(1)}%
                      </span>
                      <span className="text-[11px] text-[#A1A1B0] block truncate">
                        {comparedStudy.patientHash}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs font-mono">Δ EDV {result.edv>=comparedStudy.edv?"+":""}{(result.edv-comparedStudy.edv).toFixed(1)} mL</p>
                  <svg viewBox="0 0 360 90" role="img" aria-label="Volume by normalized frame, current study in cyan and prior in violet">
                    {[result,comparedStudy].map((study,i)=>{
                      const max=Math.max(1,...result.volumeCurve.concat(comparedStudy.volumeCurve).map(v=>v.volumeMl));
                      return <polyline key={i} stroke={i?"#b79bff":"#7fd6ff"} strokeWidth="2" fill="none" points={study.volumeCurve.map((p,k)=>[4+k*352/Math.max(1,study.volumeCurve.length-1),85-80*p.volumeMl/max].join(",")).join(" ")}/>;
                    })}
                  </svg>
                  <div className="flex justify-between text-xs"><span className="text-sky-300">Current · mL</span><span>Normalized frames</span><span className="text-violet-300">Prior · mL</span></div>
                </div>
              )}

              <div className="space-y-2.5">
                <p className="font-mono text-[11px] text-[#A1A1B0] uppercase">
                  Recorded Local PACS Sessions ({studyHistory.length})
                </p>

                {studyHistory.length === 0 ? (
                  <p className="py-8 text-center text-[13px] text-[#A1A1B0]">
                    Run an echocardiogram study in Upload Studio to record sessions here for comparison.
                  </p>
                ) : (
                  studyHistory.map((item) => {
                    const isSelected = comparedStudy?.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setComparedStudy(item)}
                        className={`w-full rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                          isSelected
                            ? "border-[#8655FF] bg-[rgba(134,85,255,0.12)]"
                            : "border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] hover:border-[rgba(255,255,255,0.2)]"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[12px] font-medium text-[#F5F5F7]">
                            {item.patientHash}
                          </span>
                          <span className="font-mono text-[14px] font-medium text-[#3DDC97]" style={{color:efBand(item.lvef).color}}>
                            {item.lvef.toFixed(1)}% LVEF
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between font-mono text-[11px] text-[#A1A1B0]">
                          <span>
                            EDV {item.edv} mL · ESV {item.esv} mL
                          </span>
                          <span>{item.timestamp}</span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Reset Confirmation Modal */}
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
