import { Recovery } from "../Recovery";
import { apiOrigin, publicDemo } from "../../lib/api";
import { efBand, efBands, efGuide } from "../../lib/lvef";
import React, { useState, useEffect, useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Activity,
  ArrowLeft,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Download,
  Expand,
  Boxes,
  Film,
  Info,
  HeartPulse,
  ArrowDownLeft,
  ArrowUpRight,
  FlaskConical,
  Link2,
  Layers,
  RotateCcw,
  Pause,
  Play,
  Plus,
  Repeat,
  ScanLine,
  Upload,
} from "lucide-react";
import { runClinicalInference, type StudyResult as Result, type StoredStudySummary } from "../../lib/api";
const Details = React.lazy(() => import("./DashboardScreen").then(m => ({ default: m.DashboardScreen })));
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { notify } from "../Feedback";
import "./reports.css";
export { pixels as preparePixels } from "./ClinicalConsole";
import { ClinicalConsole, ReportPreparation } from "./ClinicalConsole";
import { LvMask, ScanFrame, type MaskStyle } from "./LvMask";
import { FlowHeart } from "./FlowHeart";
import "./readout.css";
import "./patientSummary.css";
import "./review.css";
import { ExportReport } from "./ExportReport";

interface Props {
  exportRequest: number;
  result: Result;
  active: boolean;
  studyHistory: StoredStudySummary[];
  onNewAnalysis: () => void;
  recent: Result[];
}
const pct = (s: Result) => s.lvef.toFixed(1) + "%";
const discrepancy = (s: Result) =>
  s.actualEf == null ? "" : Math.abs(s.lvef - s.actualEf).toFixed(2) + " pp";
const title = (s: Result) => s.filename || s.patientHash;
const image = (s: Result, i: number) => s.cineloopFrames?.[i] || "/thumb_bmode.jpg";
const heat = (s: Result, i: number) =>
  s.attentionFrames?.[i] ||
  (s.sourceMode === "demo_preset" ? "/thumb_heatmap.png" : i === 16 ? s.gradcamHeatmapImg : undefined);
const sections = ["Clinical", "Patient view", "Grad-CAM", "Compare", "Details", "Export PDF"] as const;
type Section = (typeof sections)[number];
function usePlayer(active: boolean, n: number) {
  const [frame, seek] = useState(0),
    [play, toggle] = useState(true),
    [speed, rate] = useState(1),
    [loop, repeat] = useState(true);
  const latest = useRef(frame);
  React.useLayoutEffect(() => { latest.current = frame; }, [frame]);
  useEffect(() => {
    if (!active || !play || n < 2) return;
    // Schedule against elapsed time so expensive frames do not slow the entire loop.
    const period = 90 / speed;
    let due = performance.now() + period;
    let id = 0;
    function tick(now: number) {
      if (now >= due) {
        const steps = 1 + Math.floor((now - due) / period);
        due += steps * period;
        const next = latest.current + steps;
        if (!loop && next >= n) {
          seek(n - 1);
          toggle(false);
          return;
        }
        latest.current = next % n;
        seek(latest.current);
      }
      id = requestAnimationFrame(tick);
    }
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [active, play, n, loop, speed]);
  function go(i: number) {
    toggle(false);
    seek(Math.min(n - 1, Math.max(0, i)));
  }
  function flip() {
    if (!play && frame === n - 1) seek(0);
    toggle(!play);
  }
  return { frame, seek, play, toggle, speed, rate, loop, repeat, n, go, flip };
}
export type Player = ReturnType<typeof usePlayer>;
function Transport({ p, study, label = "Report" }: { p: Player; study: Result; label?: string }) {
  const tip = useRef<HTMLOutputElement>(null);
  function preview(e: React.PointerEvent<HTMLInputElement>) {
    const el = tip.current;
    if (!el || !study.cineloopFrames) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const i = Math.min(p.n-1, Math.max(0, Math.round((e.clientX-rect.left)/rect.width*(p.n-1))));
    el.hidden = false;
    el.style.left = rect.left - el.offsetParent!.getBoundingClientRect().left + rect.width*i/Math.max(1,p.n-1) + "px";
    if (el.dataset.frame === String(i)) return;
    el.dataset.frame = String(i);
    el.querySelector("img")!.src = image(study,i);
    el.querySelector("span")!.textContent = "Frame " + (i+1);
  }
  return (
    <div className="transport">
      <button aria-label={label + (p.play ? " pause" : " play")} onClick={p.flip}>
        {p.play ? <Pause /> : <Play />}
      </button>
      <button aria-label={label + " previous"} onClick={() => p.go(p.frame - 1)}>
        <ChevronLeft />
      </button>
      <b>
        {p.frame + 1} / {p.n}
      </b>
      <button aria-label={label + " next"} onClick={() => p.go(p.frame + 1)}>
        <ChevronRight />
      </button>
      <input
        onPointerMove={preview}
        onPointerLeave={()=>{if (tip.current) tip.current.hidden=true}}
        aria-label={label + " frame"}
        type="range"
        min="0"
        max={p.n - 1}
        value={p.frame}
        onChange={(e) => p.go(+e.target.value)}
      />
      <output hidden ref={tip} className="cine-tip" aria-hidden="true"><img alt=""/><span/></output>
      <select aria-label={label + " rate"} value={p.speed} onChange={(e) => p.rate(+e.target.value)}>
        {[0.25, 0.5, 1, 1.5, 2].map((n) => (
          <option key={n} value={n}>
            {n}×
          </option>
        ))}
      </select>
      <button aria-label={label + " repeat"} aria-pressed={p.loop} onClick={() => p.repeat(!p.loop)}>
        <Repeat />
      </button>
      <button
        aria-label={label + " fullscreen"}
        onClick={(e) => {
          if (e.currentTarget.closest(".cc-center")) {
            e.currentTarget
              .closest(".cc-center")
              ?.querySelector<HTMLButtonElement>(".cc-scenes h2 > button")
              ?.click();
            return;
          }
          if (document.fullscreenElement) void document.exitFullscreen();
          else
            e.currentTarget
              .closest<HTMLElement>(".viewer")
              ?.requestFullscreen?.()
              .catch(() => notify("Fullscreen unavailable"));
        }}
      >
        <Expand />
      </button>
    </div>
  );
}
function Scan({ s, i, opacity = 0, split = 0, mask = "Off", synced = false }: {
  s: Result; i: number; opacity?: number; split?: number; mask?: MaskStyle; synced?: boolean;
}) {
  const overlay = heat(s, i);
  return (
    <div className="echo-image">
      {synced && s.cineloopFrames?.[i]
        ? <ScanFrame frames={s.cineloopFrames} frame={i} alt="Ultrasound" />
        : <img alt="Ultrasound" src={image(s, i)} draggable={false} />}
      {(opacity > 0 || mask !== "Off") && (
        <LvMask contours={s.lvContours} frame={i} frames={s.attentionFrames} mode={mask} opacity={opacity / 100} split={split}>
          {overlay && <img alt="Grad-CAM" src={overlay} />}
        </LvMask>
      )}
      {(!overlay || !s.lvContours?.[i]) && opacity > 0 && <small>LV attention unavailable for this frame</small>}
    </div>
  );
}
function Curve({
  a,
  b,
  p,
  clinical,
  independent,
}: {
  independent?: Player;
  a: Result;
  b?: Result;
  p: Player;
  clinical?: boolean;
}) {
  const values = [...a.volumeCurve, ...(b?.volumeCurve || [])].map((v) => v.volumeMl);
  const max = Math.max(20, Math.ceil(Math.max(...values) / 20) * 20);
  const points = (s: Result) =>
    s.volumeCurve
      .map((v, i) => [(i * 1000) / (s.volumeCurve.length - 1), 110 - (v.volumeMl / max) * 102].join(","))
      .join(" ");
  const x = (1000 * p.frame) / Math.max(1, p.n - 1);

  const height = (ml: number) => ((110 - (ml / max) * 102) / 116) * 100 + "%";
  return (
    <div className="surface curve">
      <div className="flexline">
        <h3>
          Ventricular volume <small>· Illustrative curve</small>
        </h3>
        <span>
          {" "}
          {clinical && (
            <span className="phase-key">
              End-diastole (ED) <i /> End-systole (ES)
            </span>
          )}
          {b ? "Study A  ·  " : ""}
          {a.volumeCurve[p.frame]?.volumeMl} mL{" "}
          {b && <em> Study B · {b.volumeCurve[independent?.frame ?? p.frame]?.volumeMl} mL</em>}
        </span>
      </div>
      <div className="plot">
        <svg viewBox="0 0 1000 116" preserveAspectRatio="none">
          <defs>
            <linearGradient id={clinical ? "clinicalFade" : "volFade"} x2="0" y2="1">
              <stop stopColor="#84d2ff" stopOpacity=".42" />
              <stop offset="1" stopColor="#64c6ff" stopOpacity=".02" />
            </linearGradient>
          </defs>
          {(clinical ? [10, 35, 60, 85, 110] : [8, 33.5, 59, 84.5, 110]).map((y) => (
            <path key={y} d={"M0 " + y + "h1000"} stroke="#ffffff15" />
          ))}
          <polygon
            points={"0,110 " + points(a) + " 1000,110"}
            fill={clinical ? "url(#clinicalFade)" : "url(#volFade)"}
          />
          {[a, b].map(
            (s, k) =>
              s && (
                <polyline
                  key={k}
                  points={points(s)}
                  stroke={k ? "#58dfec" : "#94d8ff"}
                  strokeWidth="2.5"
                  vectorEffect="non-scaling-stroke"
                  fill="none"
                />
              ),
          )}
          {independent && (
            <path
              d={"M" + (1000 * independent.frame) / Math.max(1, independent.n - 1) + " 0v110"}
              stroke="#58dfec"
              vectorEffect="non-scaling-stroke"
            />
          )}
          <path
            d={"M" + x + " 0v110"}
            stroke={independent ? "#94d8ff" : "white"}
            strokeWidth="1.4"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <>
          {[0, 1, 2, 3, 4].map((t) => (
            <small key={t} className="volume-tick" style={{ top: height((t * max) / 4) }}>
              {(t * max) / 4}
            </small>
          ))}
          {clinical &&
            a.volumeCurve.map(
              ({ phase, volumeMl }, i) =>
                (phase === "ED" || phase === "ES") && (
                  <i
                    key={i}
                    data-phase={phase}
                    style={{
                      left: (i * 100) / Math.max(1, a.volumeCurve.length - 1) + "%",
                      top: height(volumeMl),
                    }}
                  />
                ),
            )}
          <small className="frame-tag" style={{ left: x / 10 + "%" }}>
            {p.frame + 1}
          </small>
        </>
        <input
          aria-label="Volume curve frame"
          type="range"
          min="0"
          max={p.n - 1}
          value={p.frame}
          onChange={(e) => p.go(+e.target.value)}
        />
      </div>
      <div className="axis">
        <span>01</span>
        <span>08</span>
        <span>16</span>
        <span>24</span>
        <span>32</span>
      </div>
    </div>
  );
}
export function DashboardScreen({
  exportRequest,
  result: s,
  active,
  studyHistory,
  onNewAnalysis,
  recent,
}: Props) {
  const reduced = useReducedMotion();
  const [mode, setMode] = useState<Section>("Clinical"),
    [confirm, ask] = useState(false);
  const lastExport = useRef(exportRequest);
  useEffect(() => {
    if (active && lastExport.current !== exportRequest) {
      lastExport.current = exportRequest;
      setMode("Export PDF");
    }
  }, [exportRequest, active]);
  const workspace = useRef<HTMLDivElement>(null);
  const priorMode = useRef(mode);
  React.useLayoutEffect(() => {
    // Actions near the bottom of the report open a new view at its heading.
    if (workspace.current && priorMode.current !== mode) workspace.current.scrollTop = 0;
    priorMode.current = mode;
  }, [mode]);
  const [opacity, blend] = useState(78),
    [split, wipe] = useState(50),
    [visible, show] = useState(true);
  const hasMask = !!s.lvContours?.some(points => points?.length);
  const [mask, setMask] = useState<MaskStyle>(hasMask ? "Outline" : "Off");
  const [compare, select] = useState<Result | undefined>(recent.find((b) => b.id !== s.id));
  const [additional, remember] = useState<Result[]>([]);
  const choices = [...recent, ...additional].filter((r) => r.id !== s.id);
  const [linked, link] = useState(true),
    [pending, busy] = useState(false),
    [error, fail] = useState("");
  const [pump, phase] = useState(true);
  const [paused, setPaused] = useState(false);
  const run = active && !confirm && ["Clinical", "Grad-CAM", "Compare"].includes(mode);
  const p = usePlayer(run, s.cineloopFrames?.length || 32),
    q = usePlayer(run && mode === "Compare" && !linked && !!compare, compare?.cineloopFrames?.length || 32);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!active) ask(false);
  }, [active]);
  useEffect(() => {
    if (!active || mode === "Details") return;
    function keys(e: KeyboardEvent) {
      if (e.key === "Escape" && confirm) ask(false);
      const target = e.target as HTMLElement;
      if (e.altKey || e.ctrlKey || e.metaKey || target.isContentEditable || target.matches("input,textarea,select") ||
          document.querySelector("dialog[open],[role=dialog]") || (e.key === " " && target.closest("button"))) return;
      if (e.key.toLowerCase() === "d") setMode("Details");
      if (!run) return;
      if (["ArrowLeft","ArrowRight"].includes(e.key)) e.preventDefault();
      if (e.key === " ") {
        e.preventDefault();
        p.flip();
      }
      if (e.key === "ArrowLeft") p.go(p.frame - 1);
      if (e.key === "ArrowRight") p.go(p.frame + 1);
      if (e.key.toLowerCase() === "g") show(!visible);
      if (e.key.toLowerCase() === "m" && hasMask) setMask(m => m === "Off" ? "Outline" : "Off");
    }
    document.addEventListener("keydown", keys);
    return () => document.removeEventListener("keydown", keys);
  });
  async function second(file: File) {
    const controller = new AbortController();
    request.current = controller;
    busy(true);
    fail("");
    try {
      if (!/\.(mp4|avi|mov|mkv|webm)$/i.test(file.name)) throw Error("Choose a supported video.");
      if (file.size > 52428800) throw Error("Select a video of 50 MB or less.");
      const meta = new FormData();
      meta.append("file", file);
      const res = await fetch(apiOrigin + "/api/preview", { method: "POST", body: meta, signal: controller.signal });
      if (!res.ok || !(await res.json()).eligible)
        throw Error("Choose a readable video with at least 32 frames.");
      const b = await runClinicalInference({ file, signal: controller.signal }, () => {});
      remember((old) => [b, ...old].slice(0, 4));
      select(b);
      link(true);
    } catch (e) {
      if (!controller.signal.aborted) fail((e as Error).message);
    } finally {
      busy(false);
    }
  }
  const [notes, saveNotes] = useState<Record<number, string>>({});
  async function compareReference(file?: string) {
    setMode("Compare");
    if (!file || pending) return;
    const found = choices.find((item) => item.filename === file);
    if (found) {
      select(found);
      link(true);
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    busy(true);
    fail("");
    select(undefined);
    try {
      const b = await runClinicalInference({ backendSampleName: file, signal: controller.signal }, () => {});
      remember((old) => [b, ...old].slice(0, 4));
      select(b);
      link(true);
    } catch (e) {
      if (!controller.signal.aborted) fail((e as Error).message);
    } finally {
      busy(false);
    }
  }
  function exportComparison() {
    if (!compare) return;
    const href = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            [s, compare].map((t) => ({ id: t.id, lvef: t.lvef, lvefBand: efBand(t.lvef).label, illustrativeVolume: t.volumeCurve })),
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
    );
    const a = document.createElement("a");
    a.href = href;
    a.download = "comparison.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(href), 500);
  }
  const review = mode === "Grad-CAM" || mode === "Compare";
  const summary = mode === "Export PDF" || review || mode === "Clinical" || mode === "Patient view";
  const demo = s.sourceMode === "demo_preset";
  const views = {
    Clinical: "Analysis report",
    "Patient view": "Your study summary",
    "Grad-CAM": "AI explainability",
    Compare: "Compare studies",
    Details: "Study details",
    "Export PDF": "Export report",
  };
  return (
    <div
      ref={workspace}
      data-workstation=""
      data-view={mode}
      className={
        review ? "lab pacs-scroll readout review" : summary ? "lab pacs-scroll readout" : "lab pacs-scroll"
      }
      data-no-swipe="true"
    >
      <div className="lab-inner">
        {mode !== "Export PDF" && (
          <header className="lab-header">
            {mode === "Grad-CAM" && (
              <button className="review-back" onClick={() => setMode("Clinical")}>
                <ArrowLeft /> Back to report
              </button>
            )}
            <div>
              <h1>{views[mode]}</h1>
              {mode === "Clinical" && <span className="cc-status">{demo ? "Demo" : "Complete"}</span>}
              {mode === "Patient view" ? (
                <small title={title(s)}>{title(s)} · {demo ? "Demo study" : "Echocardiogram"}</small>
              ) : mode === "Grad-CAM" ? (
                <small title={title(s)}>
                  {demo ? "Demo overlay" : "3D Grad-CAM"}　·　{title(s)}
                </small>
              ) : (
                mode !== "Compare" && (
                  <small title={title(s)}>
                    {title(s)} ·{" "}
                    {mode === "Clinical"
                      ? (s.cineloopFrames?.length || 0) +
                        " frames · " +
                        (s.device?.toUpperCase() || "Demo") +
                        " " +
                        (s.inferenceMs ? Math.round(s.inferenceMs) + " ms" : "")
                      : demo
                        ? "Demo study"
                        : s.device?.toUpperCase() + " · " + s.inferenceMs + " ms"}
                    {mode !== "Clinical" && " · " + s.id}
                  </small>
                )
              )}
            </div>
            <div className="lab-actions">
              {!["Clinical", "Patient view", "Grad-CAM"].includes(mode) && (
                <button onClick={() => setMode("Clinical")}>
                  <ArrowLeft /> Back to report
                </button>
              )}
              {["Clinical", "Patient view"].includes(mode) && (
                <div className="view-toggle">
                  {(["Clinical", "Patient view"] as const).map((tabMode) => {
                    const selected = mode === tabMode;
                    return (
                      <button
                        key={tabMode}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setMode(tabMode)}
                      >
                        {selected && (
                          <motion.span
                            layoutId="report-view-pill"
                            className="view-toggle-pill"
                            aria-hidden="true"
                            transition={
                              reduced
                                ? { duration: 0 }
                                : { type: "spring", stiffness: 420, damping: 32 }
                            }
                          />
                        )}
                        <span className="view-toggle-label">
                          {(tabMode === "Clinical" ? <ScanLine /> : <Activity />)}
                          {tabMode}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
              {mode === "Compare" && (
                <button className="primary" disabled={!compare} onClick={exportComparison}>
                  <Download /> Export comparison
                </button>
              )}
              {mode !== "Details" && (
                <button title="Export PDF" aria-label="Export PDF" onClick={() => setMode("Export PDF")}>
                  <Download /> {!review && "Export PDF"}
                </button>
              )}
              {mode !== "Details" && (
                <button
                  title="New Analysis"
                  aria-label="New Analysis"
                  className={review ? "" : "primary"}
                  onClick={() => ask(true)}
                >
                  <Plus /> {!review && "New Analysis"}
                </button>
              )}
            </div>
          </header>
        )}
        <AnimatePresence mode="wait" initial={false}>
        <motion.div
          className="lab-body"
          key={mode}
          initial={reduced ? false : { opacity: 0, y: 10, scale: 0.994 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduced ? undefined : { opacity: 0, y: -8, scale: 0.994 }}
          transition={
            reduced
              ? { duration: 0 }
              : { duration: 0.13, ease: [0.22, 1, 0.36, 1] }
          }
        >
          {mode === "Clinical" && (
            <ReportPreparation active={active}>
              <ClinicalConsole camVisible={visible} showCam={show}
                mask={mask}
                setMask={setMask}
                s={s}
                p={p}
                controls={<Transport study={s} p={p} />}
                compare={compareReference}
                details={() => setMode("Details")}
                xai={() => setMode("Grad-CAM")}
                notes={notes}
                save={saveNotes}
              />
            </ReportPreparation>
          )}
          {mode === "Grad-CAM" && (
            <div className="explain-grid">
              <div className="viewer surface">
                <div className="split" data-overlay={visible && opacity > 0}>
                  <Scan s={s} i={p.frame} opacity={visible ? opacity : 0} split={split} mask={mask} synced />
                  <b>Original</b>
                  <b>{!visible || !opacity ? "Map off" : demo ? "Demo overlay" : "AI attention"}</b>
                  <i style={{ left: split + "%" }}>
                    <ArrowLeftRight />
                  </i>
                  <input
                    aria-label="Compare original and Grad-CAM"
                    type="range"
                    min="0"
                    max="100"
                    value={split}
                    onChange={(e) => wipe(+e.target.value)}
                  />
                </div>
                <Transport study={s} p={p} />
              </div>
              <div className="surface options">
                <h2>
                  Overlay controls
                  <button
                    title="Reset overlay"
                    aria-label="Reset overlay"
                    onClick={() => {
                      blend(78);
                      wipe(50);
                      show(true);
                      setMask(hasMask ? "Outline" : "Off");
                    }}
                  >
                    <RotateCcw />
                  </button>
                </h2>
                <label>
                  <Layers /> Attention map
                  <input type="checkbox" checked={visible} onChange={() => show(!visible)} />
                </label>
                <label>
                  Opacity <b>{opacity}%</b>
                </label>
                <input
                  aria-label="Grad-CAM opacity"
                  type="range"
                  value={opacity}
                  onChange={(e) => blend(+e.target.value)}
                />
                <div className="spectrum" />
                <div className="flexline">
                  <small>Low</small>
                  <small>High</small>
                </div>
                <div className="lv-settings">
                  <strong>LV mask</strong>
                  <div role="group" aria-label="LV mask style">
                    {(["Off", "Outline", "Filled"] as const).map(style =>
                      <button key={style} aria-pressed={mask === style} disabled={!hasMask}
                        onClick={() => setMask(style)}>{style}</button>)}
                  </div>
                  <small>{!hasMask ? "No LV mask for this study" : !s.lvContours?.[p.frame]
                    ? "No contour for this frame" : publicDemo ? "LVNet-112 cavity estimate · Separate from Grad-CAM" : "nnU-Net cavity estimate · Separate from Grad-CAM"}</small>
                </div>
                <h3>Frame activity</h3>
                {s.activity ? (
                  <div className="activity-bars">
                    {s.activity.map((n, j) => (
                      <button
                        key={j}
                        aria-label={"Attention frame " + (j + 1)}
                        aria-pressed={p.frame === j}
                        title={"Frame " + (j + 1) + " · " + n.toFixed(3)}
                        onPointerEnter={e => { if(e.pointerType==="mouse" && !p.play) p.go(j) }}
                        onClick={() => p.go(j)}
                        style={{
                          height: Math.max(4, (100 * n) / Math.max(...(s.activity ?? []), 1e-6)) + "%",
                        }}
                      />
                    ))}
                  </div>
                ) : (
                  <small>Demo overlay · Run inference for frame activity.</small>
                )}
                <small className="review-note">
                  <Info />
                  <span>
                    {s.attentionGrid
                      ? "3D Grad-CAM · " +
                        s.attentionGrid.join(" × ") +
                        " activations interpolated across 32 samples. Bars show mean relative activation."
                      : "Illustrative attention map."}{" "}
                    Enhanced color scale inside the estimated LV. Bars use the full frame.
                  </span>
                </small>
              </div>
            </div>
          )}
          {mode === "Compare" && (
            <>
              <div className="comparison-tools">
                <button
                  aria-pressed={linked}
                  onClick={() => {
                    q.seek(p.frame);
                    q.toggle(p.play);
                    q.rate(p.speed);
                    q.repeat(p.loop);
                    link(!linked);
                  }}
                >
                  <Link2 /> Linked playback <i />
                </button>
                <select
                  disabled={pending}
                  aria-label="Choose second study"
                  value={compare?.id || ""}
                  onChange={(e) => select(choices.find((r) => r.id === e.target.value))}
                >
                  <option value="">Choose study B</option>
                  {choices.map((r) => (
                    <option key={r.id} value={r.id}>
                      {title(r)} · {pct(r)} · {efBand(r.lvef).label}
                    </option>
                  ))}
                </select>
                <label className="btn">
                  <Upload />
                  {pending ? "Analyzing study B…" : publicDemo ? "Upload de-identified video" : "Analyze second video"}
                  <input
                    className="study-b-file"
                    aria-label="Analyze second video"
                    type="file"
                    disabled={pending}
                    accept=".mp4,.avi,.mov,.webm,.mkv"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) second(f);
                      e.target.value = "";
                    }}
                  />
                </label>
                {linked && (
                  <button
                    aria-label="Both studies fullscreen"
                    title="Both studies fullscreen"
                    onClick={(e) =>
                      e.currentTarget
                        .closest(".lab-body")
                        ?.querySelector(".comparison-view")
                        ?.requestFullscreen?.()
                        .catch(() => notify("Fullscreen unavailable"))
                    }
                  >
                    <Expand />
                  </button>
                )}
                {compare && (
                  <span className="delta-badge" key={compare.id} title="Difference in percentage points">
                    B − A　{(compare.lvef - s.lvef).toFixed(1)} pp
                  </span>
                )}
              </div>
              {error && <span role="alert">{error}</span>}
              <div className="viewer comparison-view">
                <div className="compare-grid">
                  {[s, compare].map((t, k) =>
                    t ? (
                      <div key={k} className="viewer surface">
                        <h3>
                          <Layers />
                          <span title={title(t) + " · " + t.id}>
                            Study {k ? "B" : "A"} · {t.sourceMode === "demo_preset" ? "Demo · " : ""}
                            {title(t)}
                          </span>{" "}
                          <em style={{color:efBand(t.lvef).color,background:efBand(t.lvef).color+"14",borderColor:efBand(t.lvef).color+"55"}}>
                            LVEF {pct(t)} · {efBand(t.lvef).label}
                          </em>
                        </h3>
                        <Scan synced s={t} i={linked || !k ? p.frame : q.frame} />
                        <Transport study={t} label={k ? "B" : "A"} p={linked || !k ? p : q} />
                      </div>
                    ) : (
                      <div className="surface compare-empty" key={k}>
                        <ArrowLeftRight />
                        <h2>Add a second study</h2>
                        <p>Select a previous result from this session or analyze another video.</p>
                      </div>
                    ),
                  )}
                </div>
              </div>
              <Curve a={s} b={compare} p={p} independent={compare && !linked ? q : undefined} />
            </>
          )}
          {mode === "Patient view" && (
            <>
              <section className="ps-layout" style={{ "--estimate": efBand(s.lvef).color } as React.CSSProperties}>
                <div className="ps-result">
                  <h2><HeartPulse aria-hidden="true" /> {demo ? "Demo" : "Estimated"} ejection fraction</h2>
                  <div className="ps-number">
                    <strong>{s.lvef.toFixed(1)}<span>%</span></strong>
                    <span className="ps-band">{efBand(s.lvef).label}</span>
                  </div>
                  <p className="ps-explain">
                    With each beat, your left ventricle pumps out an estimated <b>{pct(s)}</b> of the blood it holds when full.
                  </p>
                  <div className="ps-guide">
                    <div className="ps-scale-title">LVEF guide <span>Typical range <b>50–70%</b></span></div>
                    <div className="ps-scale" role="img" aria-label={pct(s) + ". " + efGuide} title={efGuide}>
                      {efBands.map((band, i) => <i key={band.to} style={{
                        flex: band.to - (efBands[i-1]?.to ?? 0), background: band.color,
                      }} />)}
                      <span className="ps-marker" style={{left: Math.min(100, Math.max(0, s.lvef))+"%"}} />
                    </div>
                    <div className="ps-ticks" aria-hidden="true">
                      {[0, ...efBands.map(b => b.to)].map(t => <span key={t} style={{left:t+"%"}}>{t}%</span>)}
                    </div>
                  </div>
                  {s.actualEf != null && <div className="ps-ref">Reference <b>{s.actualEf}%</b> · Difference <b>{discrepancy(s)}</b></div>}
                  {s.cineloopFrames?.length ? <button type="button" className="ps-study" onClick={() => setMode("Clinical")}>
                    <img alt="" src={s.cineloopFrames[0]} />
                    <span>Review your scan<small>{s.cineloopFrames.length} frames · Clinical view</small></span>
                    <ChevronRight />
                  </button> : null}
                </div>
                <div className="ps-anatomy">
                  <Recovery label="Flow illustration">
                    <FlowHeart pumping={pump} active={active} paused={paused}/>
                  </Recovery>
                  <div className="ps-controls" role="group" aria-label="Illustrated blood flow">
                    <button aria-pressed={!pump} onClick={() => phase(false)}><ArrowDownLeft/> Filling</button>
                    <button aria-pressed={pump} onClick={() => phase(true)}><ArrowUpRight/> Pumping</button>
                    {!reduced && <button className="ps-play" aria-label={paused ? "Resume blood flow" : "Pause blood flow"}
                      title={paused ? "Resume blood flow" : "Pause blood flow"} onClick={() => setPaused(!paused)}>
                      {paused ? <Play/> : <Pause/>}
                    </button>}
                  </div>
                </div>
              </section>
              <aside className="ps-note">
                <Info aria-hidden="true" />
                <span><b>{demo ? "Demo study" : "Research estimate"}</b> Review this result with a clinician. Ejection fraction alone cannot establish a diagnosis.</span>
              </aside>
            </>
          )}
          {mode === "Export PDF" && (
            <ExportReport
              study={s}
              frame={p.frame}
              back={() => setMode("Clinical")}
              restart={() => ask(true)}
            />
          )}
          {mode === "Details" && (
            <>
              <small>
                Legacy research tools · Volumes, contours, uncertainty, auxiliary metrics and text are
                illustrative.
              </small>
              <div className="details-deck">
                <Recovery label="Study details"><React.Suspense fallback={<p role="status">Loading study details…</p>}>
                <Details onExport={() => setMode("Export PDF")}
                  active={active}
                  result={s}
                  studyHistory={studyHistory}
                  onNewAnalysis={onNewAnalysis}
                />
                </React.Suspense></Recovery>
              </div>
            </>
          )}
        </motion.div>
        </AnimatePresence>
      </div>
      <AnimatePresence>
        {confirm && (
          <motion.div
            className="confirm-shade"
            role="dialog"
            aria-modal="true"
            aria-label="Confirm New Analysis"
            initial={reduced ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.18 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) ask(false);
            }}
          >
            <motion.div
              className="surface"
              initial={reduced ? false : { opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
              transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 360, damping: 28 }}
            >
              <h2>Start New Analysis?</h2>
              <p>Return to Upload and clear the current study preview?</p>
              <div className="lab-actions">
                <button onClick={() => ask(false)}>Cancel</button>
                <button
                  className="primary"
                  onClick={() => {
                    ask(false);
                    setMode("Clinical");
                    onNewAnalysis();
                  }}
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
}
