import { reportedMae } from "../../lib/benchmark";
import { publicDemo } from "../../lib/api";
import { efBand, efBands, efScale, efGuide } from "../../lib/lvef";
import React, { memo, useState, useEffect, useMemo, useRef, useLayoutEffect } from "react";
import { motion } from "motion/react";
import {
  Heart,
  Activity,
  Layers,
  Film,
  ChartColumnIncreasing,
  ScanLine,
  Maximize,
  Minimize,
  RotateCcw,
  CheckCircle2,
  CircleAlert,
  Info,
  Grid2x2,
  Columns2,
  Square,
  Search,
  Pin,
  MessageSquarePlus,
  ArrowRight,
  Box,
  FlaskConical,
  FileText,
  X,
} from "lucide-react";
import type { StudyResult as Result } from "../../lib/api";
import { cases, referencePreview } from "./UploadScreen";
import type { Player } from "./ReportWorkspace";
import "./clinicalConsole.css";
import { motionEnergy } from "./motionEnergy";
import { LvMask, ScanFrame, prepareScans, type MaskStyle } from "./LvMask";

import { prepareHeat } from "./heatDisplay";

const seq = (n: number) => Array.from({ length: n }, (_, i) => i);
const pos = (i: number, n: number) => (100 * i) / Math.max(1, n - 1);
const path = (v: number[], h: number, min = 0, max = Math.max(...v)) =>
  v.map((y, i) => [pos(i, v.length), h - (h * (y - min)) / (max - min || 1)].join(",")).join(" ");
const frameName = (i: number) => "F" + (i + 1);
type Pixels = {
  motion: (HTMLCanvasElement | ImageData)[];
  energy: number[];

  width: number;
  height: number;
};
const cache = new WeakMap<object, Promise<Pixels>>();
// Reuse already decoded pixels on the first render, avoiding a second layout
// of the scan grid, timeline and quality card immediately after mounting.
const decoded = new WeakMap<object, Pixels>();
// Keep one worker alive between studies. Disposing its graphics context during
// report preparation can synchronously stall Chrome's renderer.
let idleMotionWorker: Worker | undefined;
if (import.meta.hot) import.meta.hot.dispose(() => idleMotionWorker?.terminate());
export function pixels(s: Result) {
  // The staged and final report share the same immutable array of decoded study frames.
  const key = s.cineloopFrames ?? s;
  const existing = cache.get(key);
  if (existing) return existing;
  const load = async (src: string) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    return image;
  };
  const task = (async () => {
    const frames = s.cineloopFrames || [];
    const fallback = async () => {
      const motion: HTMLCanvasElement[] = [], energy: number[] = [];
      const measure = motionEnergy();
      let deadline = performance.now() + 4;
      for (const src of frames) {
        const image = await load(src);
        const c = document.createElement("canvas");
        c.width = image.naturalWidth;
        c.height = image.naturalHeight;
        const ctx = c.getContext("2d", {willReadFrequently:true})!;
        ctx.drawImage(image, 0, 0);
        const data = ctx.getImageData(0, 0, c.width, c.height);
        energy.push(measure(data));
        ctx.putImageData(data, 0, 0);
        motion.push(c);
        if (performance.now() >= deadline) {
          await new Promise<void>(r => setTimeout(r, 0));
          deadline = performance.now() + 4;
        }
      }
      return {motion, energy};
    };
    const compute = async () => {
      if (!window.OffscreenCanvas || !window.Worker) return fallback();
      let worker: Worker | undefined;
      try {
        worker = idleMotionWorker ?? new Worker(new URL("./motion.worker.ts", import.meta.url), {type:"module"});
        idleMotionWorker = undefined;
        const result = await new Promise<Pick<Pixels,"motion"|"energy">>((resolve,reject) => {
          worker!.onmessage = e => e.data ? resolve(e.data) : reject();
          worker!.onerror = worker!.onmessageerror = () => reject();
          worker!.postMessage(frames);
        });
        worker.onmessage = worker.onerror = worker.onmessageerror = null;
        if (!idleMotionWorker) {
          idleMotionWorker = worker;
          worker = undefined;
        }
        return result;
      } catch {
        return fallback();
      } finally {
        worker?.terminate();
      }
    };
    const [{motion, energy}] = await Promise.all([
      compute(), prepareScans(frames).catch(() => undefined), s.attentionFrames && prepareHeat(s.attentionFrames).catch(() => undefined)
    ]);
    const {width, height} = motion[0];
    const result = { width, height, energy, motion };
    decoded.set(key, result);
    return result;
  })();
  cache.set(key, task);
  task.catch(() => cache.delete(key));
  return task;
}
function Raster({ src, threshold = 0 }: { src: HTMLImageElement | HTMLCanvasElement | ImageData; threshold?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const c = ref.current!,
      ctx = c.getContext("2d", { willReadFrequently: true })!;
    if (src instanceof ImageData) {
      ctx.putImageData(src, 0, 0);
      return;
    }
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(src, 0, 0);
    if (threshold) {
      const data = ctx.getImageData(0, 0, c.width, c.height);
      // Backend PNG alpha encodes sqrt(normalized CAM intensity).
      const cutoff = 255 * Math.sqrt(threshold);
      for (let i = 3; i < data.data.length; i += 4) if (data.data[i] < cutoff) data.data[i] = 0;
      ctx.putImageData(data, 0, 0);
    }
  }, [src, threshold]);
  return <canvas ref={ref} width={src.width} height={src.height} />;
}
// Keep the grid stable while the processing page is in front. Advance only
// after React committed the previous card and the browser had a paint turn.
const cardCount = 8;
const PreparedCards = React.createContext(cardCount);
export function ReportPreparation({ active, children }: React.PropsWithChildren<{ active: boolean }>) {
  const [count, setCount] = useState(active ? cardCount : 0);
  useLayoutEffect(() => {
    if (count === cardCount) return;
    if (active) {
      setCount(cardCount);
      return;
    }
    const frame = requestAnimationFrame(() => {
      React.startTransition(() => setCount(current => Math.max(current, count + 1)));
    });
    return () => cancelAnimationFrame(frame);
  }, [active, count]);

  // Manual navigation must reveal the complete report even on a throttled tab.
  return <PreparedCards.Provider value={active ? cardCount : count}>{children}</PreparedCards.Provider>;
}

function ReportCard({ order, className, children }: React.PropsWithChildren<{ order: number; className: string }>) {
  const ready = React.useContext(PreparedCards) >= order;
  return <section className={className}>{ready && children}</section>;
}

const Validation = memo(function Validation() {
  const [rows, set] = useState<number[][]>();
  useEffect(() => {
    const c = new AbortController();
    fetch("/reports/test-subset.json", { signal: c.signal })
      .then((r) => r.json())
      .then((data) => set(data.filter((p: number[]) => p.length === 2 && p.every(Number.isFinite))))
      .catch(() => {
        if (!c.signal.aborted) set([]);
      });
    return () => c.abort();
  }, []);
  if (!rows?.length) return <div>{rows ? "Validation unavailable" : "Loading cohort…"}</div>;
  const n = rows.length,
    mean = rows.reduce((v, [a]) => v + a, 0) / n;
  const mae = rows.reduce((v, [a, b]) => v + Math.abs(a - b), 0) / n;
  const r2 =
    1 - rows.reduce((v, [a, b]) => v + (a - b) ** 2, 0) / rows.reduce((v, [a]) => v + (a - mean) ** 2, 0);
  const max = Math.max(80, Math.ceil(Math.max(...rows.flat()) / 10) * 10);
  return (
    <ReportCard order={3} className="cc-card cc-validation">
      <h2>
        <ChartColumnIncreasing />
        Model validation<small>Plot: {n} cases</small>
      </h2>
      <div>
        <svg viewBox="0 0 240 180" aria-label="Predicted versus reference EF" role="img">
          {seq(max / 10 + 1)
            .filter((i) => i % 2 === 0)
            .map((i) => (
              <g key={i} transform={"translate(" + (i * 1800) / max + " 0)"}>
                <path d="M36 8v136" stroke="#ffffff22" />
                <text x="36" y="157">
                  {10 * i}
                </text>
              </g>
            ))}
          {seq(max / 10 + 1)
            .filter((i) => i % 2 === 0)
            .map((i) => (
              <g key={i} transform={"translate(0 " + (-i * 1360) / max + ")"}>
                <path d="M36 144h180" stroke="#ffffff22" />
                <text x="24" y="147">
                  {10 * i}
                </text>
              </g>
            ))}
          <path d="M36 144L216 8" stroke="#51f3dc" strokeWidth="2" />
          {rows.map(([x, y], i) => (
            <circle
              key={i}
              cx={36 + (x * 180) / max}
              cy={144 - (y * 136) / max}
              r="2.2"
              fill="#92d7ff"
              opacity=".82"
            >
              <title>
                {x}% → {y}%
              </title>
            </circle>
          ))}
          <text x="126" y="174">
            Reference EF (%)
          </text>
          <text transform="translate(9 76) rotate(-90)">Predicted EF (%)</text>
        </svg>
        <aside>
          <div title={`Project-reported MAE. The ${n} plotted cases have a separate MAE of ${mae.toFixed(2)} pp.`}>
            Project MAE<b>{reportedMae.toFixed(2)} pp</b>
          </div>
          <div>
            Plot R²<b>{r2.toFixed(3)}</b>
          </div>
        </aside>
      </div>
    </ReportCard>
  );
});
function Reference({ item, onPick }: { item: (typeof cases)[number]; onPick: () => void }) {
  const [url, set] = useState("");
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    referencePreview(item.file)
      .then((v) => set(v.frames[0]))
      .catch(() => setMissing(true));
  }, [item]);
  return (
    <button title={item.file + " · Reference LVEF"} onClick={onPick} disabled={!publicDemo && missing}>
      {url ? <img alt="" src={url} /> : <Film />}
      <span>
        {item.file.slice(0, 9)}
        <em>{publicDemo ? "CAMUS · 32 frames" : missing ? "Local dataset only" : "A4C · 32 frames"}</em>
      </span>
      <strong style={{color:efBand(+item.ef).color}} title={efBand(+item.ef).label}>EF {item.ef}%</strong>
      <span>
        Compare studies <ArrowRight />
      </span>
    </button>
  );
}
// Seamless periodic waveforms (period = 100 units, repeated twice at 0..100 and 100..200
// so translateX(-50%) scrolls continuously with zero seam).
function buildPeriodicWave(kind: number, steps = 64): { line: string; area: string } {
  const sample = (u: number): number => {
    // u in [0, 1) — two cardiac beats per tile period for realistic monitor cadence
    const p = (u * 2) % 1;
    if (kind === 0) {
      // EDV: smooth filling rise + gentle plateau + rapid systolic drop
      if (p < 0.18) return 0.22 + 0.62 * Math.pow(Math.sin((p / 0.18) * (Math.PI / 2)), 1.6);
      if (p < 0.48) return 0.84 - 0.12 * ((p - 0.18) / 0.3);
      if (p < 0.66) return 0.72 - 0.56 * Math.sin(((p - 0.48) / 0.18) * (Math.PI / 2));
      return 0.16 + 0.06 * ((p - 0.66) / 0.34);
    }
    if (kind === 1) {
      // ESV: clean low-baseline systolic contraction dip & smooth return
      const b = Math.exp(-Math.pow((p - 0.34) / 0.1, 2));
      const d = Math.exp(-Math.pow((p - 0.56) / 0.14, 2));
      return 0.68 - 0.52 * b + 0.14 * d;
    }
    if (kind === 2) {
      // SV: crisp ejection pulse envelope
      const peak = Math.exp(-Math.pow((p - 0.28) / 0.095, 2));
      const dicrotic = 0.28 * Math.exp(-Math.pow((p - 0.52) / 0.11, 2));
      return 0.16 + 0.7 * peak + dicrotic;
    }
    // CO: refined continuous arterial/ECG-inspired beat trace
    const pWave = 0.16 * Math.exp(-Math.pow((p - 0.16) / 0.045, 2));
    const qDip = -0.16 * Math.exp(-Math.pow((p - 0.29) / 0.02, 2));
    const rPeak = 0.82 * Math.exp(-Math.pow((p - 0.34) / 0.026, 2));
    const sDip = -0.22 * Math.exp(-Math.pow((p - 0.39) / 0.022, 2));
    const tWave = 0.26 * Math.exp(-Math.pow((p - 0.58) / 0.07, 2));
    return Math.max(0.05, Math.min(0.95, 0.28 + pWave + qDip + rPeak + sDip + tWave));
  };

  const pts: string[] = [];
  for (let i = 0; i <= steps * 2; i++) {
    const x = (i / steps) * 100;
    const u = (i % steps) / steps;
    const y = 20 - sample(u) * 16.5;
    pts.push(`${x.toFixed(2)},${y.toFixed(2)}`);
  }
  const line = pts.join(" ");
  const area = `0,22 ${line} 200,22`;
  return { line, area };
}

const HEMO_WAVES = [0, 1, 2, 3].map((k) => buildPeriodicWave(k));

function useEfCountUp(target: number) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    let raf = 0;
    const duration = 1250;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      // Critically smooth ease-out-quint
      const eased = 1 - Math.pow(1 - t, 5);
      setShown(target * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
      else setShown(target);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return shown;
}

const Measures = memo(function Measures({ s, data }: { s: Result; data?: Pixels }) {
  const ef = Number(s.lvef.toFixed(1));
  const shownEf = useEfCountUp(ef);
  const band = efBand(ef);
  const efRef = useRef<HTMLDivElement>(null);
  const tipAngle = (ef / 100) * 360 - 90;
  const tipRad = (tipAngle * Math.PI) / 180;
  const tipX = 60 + Math.cos(tipRad) * 53;
  const tipY = 60 + Math.sin(tipRad) * 53;
  const gradId = useMemo(() => "efArcGrad-" + s.id.replace(/[^a-zA-Z0-9_-]/g, ""), [s.id]);
  const glowId = useMemo(() => "efGlow-" + s.id.replace(/[^a-zA-Z0-9_-]/g, ""), [s.id]);

  const onEfMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = efRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    const py = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
    el.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
    el.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
    el.style.setProperty("--rx", `${((px - 0.5) * 14).toFixed(2)}deg`);
    el.style.setProperty("--ry", `${((0.5 - py) * 14).toFixed(2)}deg`);
    el.dataset.hover = "true";
  };
  const onEfLeave = () => {
    const el = efRef.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
    el.style.setProperty("--mx", "50%");
    el.style.setProperty("--my", "50%");
    delete el.dataset.hover;
  };

  const entries = [
    ["EDV", s.edv.toFixed(1), "mL", "#97d9ff"],
    ["ESV", s.esv.toFixed(1), "mL", "#4ccfff"],
    ["SV", s.strokeVolume.toFixed(1), "mL", "#57ebca"],
    ["CO", ((s.strokeVolume * s.heartRate) / 1000).toFixed(2), "L/min", "#ffce71"],
  ];
  const flags: [[boolean, string], [boolean, string], [boolean, string]] = [
    [s.cineloopFrames?.length === 32, (s.cineloopFrames?.length || 0) + " frames"],
    [
      data?.width === 112 && data.height === 112,
      data ? data.width + " × " + data.height + " input" : "Decoding input",
    ],
    [
      s.attentionFrames?.length === 32,
      s.attentionFrames?.length === 32 ? "Grad-CAM available" : "Grad-CAM incomplete",
    ],
  ];
  return (
    <aside className="cc-left">
      <ReportCard order={4} className="cc-card cc-ef">
        <h2>
          <Heart className="cc-heart-beat" />
          Cardiac function
        </h2>
        <div
          ref={efRef}
          className="cc-ef-stage"
          style={{ "--ef-color": band.color, "--ef-pct": `${ef}%` } as React.CSSProperties}
          title={efGuide}
          onPointerMove={onEfMove}
          onPointerLeave={onEfLeave}
        >
          <span className="cc-ef-aura" aria-hidden="true" />
          <span className="cc-ef-sheen" aria-hidden="true" />
          <div className="cc-ring" aria-label={"Estimated LVEF " + s.lvef.toFixed(1) + "%"}>
            <span className="cc-ring-pulse" aria-hidden="true" />
            <span className="cc-ring-core" aria-hidden="true" />
            <svg className="cc-ring-orbit" viewBox="0 0 140 140" aria-hidden="true">
              <circle
                cx="70"
                cy="70"
                r="66"
                stroke={band.color}
                strokeWidth="1.2"
                strokeDasharray="18 14 4 14 28 22"
                strokeLinecap="round"
                opacity="0.65"
              />
              <circle
                cx="70"
                cy="70"
                r="61.5"
                stroke="#ffffff"
                strokeWidth="0.6"
                strokeDasharray="1.5 6"
                opacity="0.3"
              />
            </svg>
            <svg viewBox="0 0 120 120" aria-hidden="true">
              <defs>
                <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor={band.color} />
                  <stop offset="55%" stopColor={band.color} stopOpacity="0.92" />
                  <stop offset="100%" stopColor={band.color} />
                </linearGradient>
                <filter id={glowId} filterUnits="userSpaceOnUse" x="-20" y="-20" width="160" height="160">
                  <feGaussianBlur stdDeviation="2.2" result="soft" />
                  <feComponentTransfer in="soft" result="dim">
                    <feFuncA type="linear" slope="0.45" />
                  </feComponentTransfer>
                  <feMerge>
                    <feMergeNode in="dim" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>
              <circle className="cc-ring-track" cx="60" cy="60" r="53" stroke="#2c445a" strokeDasharray="9.4 1" />
              <circle
                className="cc-ring-progress"
                cx="60"
                cy="60"
                r="53"
                stroke={`url(#${gradId})`}
                filter={`url(#${glowId})`}
                pathLength="100"
                strokeDasharray="100"
                strokeDashoffset={100 - ef}
                strokeLinecap="round"
                transform="rotate(-90 60 60)"
              />
              <g className="cc-ring-tip">
                <circle cx={tipX} cy={tipY} r="7.5" fill={band.color} opacity="0.22" />
                <circle cx={tipX} cy={tipY} r="3.8" fill="#f4fffb" stroke={band.color} strokeWidth="2" />
              </g>
            </svg>
            <span className="cc-ring-readout">
              <b>{shownEf.toFixed(1)}%</b>
              <em>LVEF</em>
            </span>
          </div>
          <div className="cc-ef-status">
            <strong>{band.label}</strong>
            <span>{publicDemo && s.actualEf != null ? "Reference " + s.actualEf + "%" : band.range}</span>
            <small className="cc-ef-chip"><Box /> {s.sourceMode === "demo_preset" ? "Demo" : "R3D-18"}</small>
          </div>
        </div>
        <div
          className="cc-scale"
          title={efGuide}
          role="img"
          aria-label={efGuide}
          style={{ "--ef-scale": efScale, "--ef-color": band.color } as React.CSSProperties}
        >
          <i style={{ left: ef + "%" }} />
          {[0, ...efBands.map(b => b.to)].map((v) => (
            <span key={v} style={{ left: v + "%" }}>{v}</span>
          ))}
        </div>
      </ReportCard>
      <ReportCard order={8} className="cc-card cc-hemo">
        <h2 title={"CO assumes " + s.heartRate + " bpm. Sparklines are illustrative."}>
          <Activity className="cc-hemo-icon" />
          Hemodynamics<small>{s.volumeSource === "reference" ? "Ref + derived" : "Illustrative"}</small>
        </h2>
        <div className="cc-hemo-grid">
          {entries.map(([key, val, unit, color], i) => {
            const wave = HEMO_WAVES[i];
            const gid = `hemoFill-${key}-${i}`;
            const dur = [3.6, 4.1, 3.8, 3.2][i];
            return (
              <div
                key={key}
                className="cc-hemo-tile"
                style={{ "--tint": color, "--wave-dur": `${dur}s` } as React.CSSProperties}
                title={
                  key === "CO" ? "Illustrative output at " + s.heartRate + " bpm" : "Illustrative continuous waveform"
                }
              >
                <div className="cc-hemo-meta">
                  <span className="cc-hemo-label">{key}</span>
                  <b className="cc-hemo-val">
                    {val} <em>{unit}</em>
                  </b>
                </div>
                <div className="cc-hemo-scope" aria-hidden="true">
                  <svg className="cc-hemo-track" viewBox="0 0 200 22" preserveAspectRatio="none">
                    <defs>
                      <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={color} stopOpacity="0.28" />
                        <stop offset="100%" stopColor={color} stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <polygon points={wave.area} fill={`url(#${gid})`} />
                    <polyline
                      fill="none"
                      stroke={color}
                      strokeWidth="1.65"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                      points={wave.line}
                    />
                  </svg>
                  <i className="cc-hemo-sweep" />
                </div>
              </div>
            );
          })}
        </div>
      </ReportCard>
      <ReportCard order={1} className="cc-card cc-quality">
        <h2>
          <Layers />
          Study quality
        </h2>
        <div>
          {flags.map(([ok, t]) => (
            <div key={t}>
              {ok ? <CheckCircle2 /> : <CircleAlert />}
              {t}
            </div>
          ))}
        </div>
      </ReportCard>
    </aside>
  );
});

function Graph({ values: v, frame, go }: { values: number[]; frame: number; go: (i: number) => void }) {
  const max = Math.max(0.01, ...v) * 1.13;
  const x = pos(frame, v.length),
    y = 100 - (100 * v[frame]) / max;
  return (
    <div className="cc-graph" title="Mean normalized Grad-CAM activation">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        <defs>
          <linearGradient id="ccGlow" x2="0" y2="1">
            <stop stopColor="#66c7ff" stopOpacity=".85" />
            <stop offset="1" stopColor="#58c2ff" stopOpacity=".05" />
          </linearGradient>
        </defs>
        <polygon fill="url(#ccGlow)" points={"0,100 " + path(v, 100, 0, max) + " 100,100"} />
        <polyline
          points={path(v, 100, 0, max)}
          fill="none"
          stroke="#a4deff"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {v.map((val, i) => (
        <i key={i} style={{ left: pos(i, v.length) + "%", bottom: (val / max) * 100 + "%" }} />
      ))}
      {[0, 0.25, 0.5, 0.75, 1].map((t) => (
        <span key={t} style={{ bottom: t * 100 + "%" }}>
          {(t * max).toFixed(2)}
        </span>
      ))}
      {[0, 7, 14, 23, 31]
        .filter((i) => i < v.length)
        .map((i) => (
          <em key={i} style={{ left: pos(i, v.length) + "%" }}>
            {i + 1}
          </em>
        ))}
      <div style={{ left: x + "%" }}>
        <i style={{ top: y + "%" }} />
      </div>
      <b style={{ left: Math.min(85, Math.max(15, x)) + "%", top: y + "%" }}>
        {frameName(frame)} · {v[frame].toFixed(3)}
      </b>
      <input
        type="range"
        min={0}
        max={v.length - 1}
        value={frame}
        aria-label="Attention scrubber" aria-valuetext={frameName(frame) + " · " + v[frame].toFixed(3)}
        onChange={(e) => go(+e.target.value)}
      />
    </div>
  );
}
type Props = {
  camVisible: boolean;
  showCam: (value:boolean) => void;
  mask: MaskStyle;
  setMask: (style: MaskStyle) => void;
  s: Result;
  p: Player;
  controls: React.ReactNode;
  compare: (file?: string) => void;
  details: () => void;
  xai: () => void;
  notes: Record<number, string>;
  save: (v: Record<number, string>) => void;
};
const panes = ["Original scan", "3D Grad-CAM", "Motion energy", "ED / ES comparison"];
const modes = ["Quad", "Dual", "Single"];
export function ClinicalConsole({ s, p, controls, compare, details, xai, notes, save, mask, setMask, camVisible, showCam }: Props) {
  const [data, setData] = useState<Pixels | undefined>(() => decoded.get(s.cineloopFrames ?? s)),
    [failed, fail] = useState(false);
  const [layout, layoutTo] = useState(0),
    [focus, setFocus] = useState(0),
    [zoom, magnify] = useState(1),
    [opacity, blend] = useState(78),
    [threshold, cut] = useState(0),
    [guide, guides] = useState(true);
  const [note, edit] = useState<number | null>(null),
    [draft, write] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const root = useRef<HTMLDivElement>(null),
    [full, expand] = useState(false);
  useEffect(() => {
    let live = true;
    if (s.cineloopFrames?.length)
      pixels(s)
        .then((d) => {
          if (live) setData(d);
        })
        .catch(() => {
          if (live) fail(true);
        });
    return () => {
      live = false;
    };
  }, [s]);
  useEffect(() => {
    const update = () => expand(document.fullscreenElement === root.current);
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);
  const f = p.frame,
    n = p.n,
    raw = s.cineloopFrames || [],
    v = s.activity || [],
    heat = s.attentionFrames || [];
  const volume = useMemo(() => s.volumeCurve.map((pt) => pt.volumeMl), [s]);
  const matrix = useRef<HTMLDivElement>(null);
  const sizes = useRef(new Map<string, DOMRect>());
  function setLayout(next: number) {
    const prev = sizes.current;
    prev.clear();
    matrix.current
      ?.querySelectorAll<HTMLElement>("[data-pane]")
      .forEach((el) => prev.set(el.dataset.pane!, el.getBoundingClientRect()));
    layoutTo(next);
  }
  useLayoutEffect(() => {
    if (matchMedia("(prefers-reduced-motion:reduce)").matches) return;
    matrix.current?.querySelectorAll<HTMLElement>("[data-pane]").forEach((el) => {
      const old = sizes.current.get(el.dataset.pane!);
      if (!old) return;
      const rect = el.getBoundingClientRect();
      if (rect.width && rect.height)
        el.animate(
          [
            {
              transformOrigin: "0 0",
              transform:
                "translate(" +
                (old.x - rect.x) +
                "px," +
                (old.y - rect.y) +
                "px) scale(" +
                old.width / rect.width +
                "," +
                old.height / rect.height +
                ")",
            },
            { transformOrigin: "0 0", transform: "none" },
          ],
          { duration: 420, easing: "cubic-bezier(.2,.8,.2,1)" },
        );
    });
    sizes.current.clear();
  }, [layout]);
  const indices = layout === 0 ? [0, 1, 2, 3] : layout === 1 ? [0, 1] : [focus];
  const go = p.go;
  const openNote = (i: number) => {
    go(i);
    edit(i);
    write(notes[i] || "");
    if (!dialog.current?.open) dialog.current?.showModal();
  };
  const reset = () => {
    magnify(1);
    showCam(true);
    blend(78);
    cut(0);
    setMask(s.lvContours?.some(points => points?.length) ? "Outline" : "Off");
    guides(true);
  };
  const ed = 0,
    es = Math.min(16, n - 1);
  const tracks = [v, data?.energy || [], volume];
  // Batch the static attention bars as one vector, independent of the playhead.
  const bars = useMemo(() => {
    const scale = 28 / (Math.max(...v) || 1);
    return v.map((value, i) =>
      `M${i * 100 / n + 0.25} 30v${-value * scale}h${100 / n - 0.55}V30Z`
    ).join("");
  }, [v, n]);
  const scan = (i: number) =>
    raw[i] ? <img alt={"Scan frame " + (i + 1)} src={raw[i]} /> : <span>Frame unavailable</span>;
  const fullscreen = async () => {
    try {
      if (full) await document.exitFullscreen();
      else await root.current!.requestFullscreen();
    } catch {
      expand(!full);
    }
  };
  return (
    <>
      <div className="cc-grid clinical-grid">
        <Measures s={s} data={data} />
        <div className={"cc-center" + (full ? " cc-full" : "")} ref={root}>
          <ReportCard order={7} className="cc-card cc-scenes">
            <h2>
              <Layers />
              Synchronized imaging
              <span className="cc-modes">
                {modes.map((m, i) => {
                  const Icon = [Grid2x2, Columns2, Square][i];
                  const activeMode = layout === i;
                  return (
                    <button key={m} aria-pressed={activeMode} onClick={() => setLayout(i)}>
                      {activeMode && (
                        <motion.span
                          layoutId="console-mode-pill"
                          className="cc-mode-pill"
                          aria-hidden="true"
                          transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        />
                      )}
                      <span className="cc-mode-label">
                        <Icon />
                        {m}
                      </span>
                    </button>
                  );
                })}
              </span>
              <button
                aria-label={full ? "Exit imaging fullscreen" : "Imaging fullscreen"}
                onClick={fullscreen}
              >
                {full ? <Minimize /> : <Maximize />}
              </button>
            </h2>
            <div ref={matrix} className={"cc-matrix cc-mode" + layout}>
              {indices.map((i) => (
                <section key={i} data-pane={i}>
                  <h3>
                    {layout === 2 ? (
                      <select aria-label="Select scan" value={i} onChange={(e) => setFocus(+e.target.value)}>
                        {panes.map((t, k) => (
                          <option key={t} value={k}>
                            {t}
                          </option>
                        ))}
                      </select>
                    ) : (
                      panes[i]
                    )}
                    {i === 1 && s.lvContours?.some(points => points?.length) && (
                      <button className="lv-switch" aria-label="Toggle estimated LV mask"
                        aria-pressed={mask !== "Off"} title={publicDemo ? "Estimated LV cavity · LVNet-112" : "Estimated LV cavity · nnU-Net"}
                        onClick={() => setMask(mask === "Off" ? "Outline" : "Off")}>LV mask</button>
                    )}
                    {i < 3 ? (
                      <span>{frameName(f)}</span>
                    ) : (
                      <button
                        title="Toggle illustrative contour guides"
                        aria-pressed={guide}
                        onClick={() => guides(!guide)}
                      >
                        Illustrative
                      </button>
                    )}
                    <button
                      aria-label={layout === 2 ? "Restore quad" : "Expand " + panes[i]}
                      onClick={() => {
                        setFocus(i);
                        setLayout(layout === 2 ? 0 : 2);
                      }}
                    >
                      {layout === 2 ? <Minimize /> : <Maximize />}
                    </button>
                  </h3>
                  <div className="cc-view">
                    <div
                      className="cc-zoom"
                      onPointerMove={(event) => {
                        if (zoom === 1) return;
                        const el = event.currentTarget,
                          rect = el.parentElement!.getBoundingClientRect();
                        el.style.setProperty("--cx", (100 * (event.clientX - rect.left)) / rect.width + "%");
                        el.style.setProperty("--cy", (100 * (event.clientY - rect.top)) / rect.height + "%");
                      }}
                      style={{ transform: "scale(" + zoom + ")" }}
                    >
                      {i < 2 && (raw[f] ? <ScanFrame frames={raw} frame={f} alt={"Scan frame " + (f + 1)} /> : scan(f))}
                      {i === 1 &&
                        (heat[f] && s.lvContours?.[f] ? (
                          <LvMask contours={s.lvContours} frame={f} frames={heat} threshold={threshold} mode={mask} opacity={camVisible ? opacity / 100 : 0}>
                            <img alt="Grad-CAM" src={heat[f]} />
                          </LvMask>
                        ) : (
                          <span>LV attention unavailable</span>
                        ))}
                      {i === 2 &&
                        (data?.motion[f] ? (
                          <Raster src={data.motion[f]} />
                        ) : (
                          <span>{failed ? "Motion unavailable" : "Analyzing motion…"}</span>
                        ))}
                      {i === 3 &&
                        [ed, es].map((idx, j) => (
                          <button
                            key={j}
                            onClick={() => go(idx)}
                            aria-label={"Show " + (j ? "ES" : "ED") + " anchor"}
                          >
                            {scan(idx)}
                            {guide && raw[idx] && (
                              <svg
                                className="cc-guide"
                                viewBox="0 0 112 112"
                                aria-label="Illustrative ellipse, not segmentation"
                              >
                                <ellipse
                                  cx="53"
                                  cy="58"
                                  rx={j ? 15 : 22}
                                  ry={j ? 25 : 34}
                                  transform="rotate(-10 53 58)"
                                  stroke={j ? "#9adaff" : "#7fffbf"}
                                  strokeWidth="1.6"
                                  fill="none"
                                />
                              </svg>
                            )}
                            <b>
                              {j ? "ES" : "ED"} · {frameName(idx)}
                            </b>
                          </button>
                        ))}
                    </div>
                    {i === 0 && (
                      <aside>
                        {f + 1} / {n}
                        <br />
                        {data && data.width + " × " + data.height}
                        <br />
                        {s.device?.toUpperCase()}
                      </aside>
                    )}
                    {(i === 1 || i === 2) && (
                      <small className={"cc-colorbar bar" + i}>
                        1<i />0
                      </small>
                    )}
                    {i === 2 && f === 0 && <span>First frame · no prior image</span>}
                  </div>
                </section>
              ))}
            </div>
            <div className="cc-tools">
              <label>
                <Search /> Zoom{" "}
                <select aria-label="Zoom" value={zoom} onChange={(e) => magnify(+e.target.value)}>
                  {[1, 1.25, 1.5, 2, 3].map((k) => (
                    <option value={k} key={k}>
                      {k}×
                    </option>
                  ))}
                </select>
              </label>
              <label>
                CAM opacity <b>{camVisible ? opacity : 0}%</b>
                <input
                  aria-label="CAM opacity"
                  type="range"
                  value={camVisible ? opacity : 0}
                  onChange={(e) => {showCam(true); blend(+e.target.value)}}
                />
              </label>
              <label>
                Threshold{" "}
                <select aria-label="Threshold" value={threshold} onChange={(e) => cut(+e.target.value)}>
                  {seq(11).map((i) => (
                    <option value={i / 10} key={i}>
                      {(i / 10).toFixed(2)}
                    </option>
                  ))}
                </select>
              </label>
              <button onClick={reset}>
                <RotateCcw /> Reset
              </button>
            </div>
          </ReportCard>
          <ReportCard order={5} className="cc-card cc-time">
            <h2>
              <Film />
              Cardiac timeline<small>Volume · illustrative</small>
            </h2>
            <div className="cc-tracks">
              <div>
                <span>Frames</span>
                <span>Attention</span>
                <span>Motion</span>
                <span>
                  Volume
                  <br />
                  (mL)
                </span>
              </div>
              <div className="cc-rail">
                <div
                  className="cc-film"
                  style={{
                    transform:
                      "translate3d(" +
                      "calc(" +
                      (((n - 1) / 2 - f) * 100) / n +
                      "% + " +
                      (pos(f, n) - 50) * 0.93 +
                      "cqw),0,0)",
                  }}
                >
                  {/* Keep the selected thumbnail centered while scrubbing. */}
                  {raw.map((src, i) => (
                    <button
                      key={i}
                      onClick={() => go(i)}
                      aria-label={"Timeline frame " + (i + 1)}
                      aria-current={f === i}
                    >
                      <img alt="" src={src} />
                    </button>
                  ))}
                </div>
                <div className="cc-lines">
                  {tracks.map((a, k) =>
                    a.length ? (
                      <svg key={k} viewBox="0 0 100 30" preserveAspectRatio="none">
                        {k === 0 ? (
                          <path fill="#8fd6ff" d={bars} />
                        ) : (
                          <>
                            {k === 2 && (
                              <polygon
                                transform="translate(0 2)"
                                points={"0,30 " + path(a, 26, 0, Math.max(...a)) + " 100,30"}
                                fill="url(#ccGlow)"
                              />
                            )}
                            <polyline
                              transform="translate(0 2)"
                              points={path(a, 26)}
                              fill="none"
                              vectorEffect="non-scaling-stroke"
                              strokeWidth="2"
                              stroke={k === 1 ? "#60faec" : "#a3ddff"}
                            />
                          </>
                        )}
                      </svg>
                    ) : (
                      <span key={k}>Unavailable</span>
                    ),
                  )}
                  <div className="cc-head" style={{ left: pos(f, n) + "%" }}>
                    <b>{f + 1}</b>
                  </div>
                  <input
                    type="range"
                    aria-label="Timeline scrubber"
                    min={0}
                    max={n - 1}
                    value={f}
                    onChange={(e) => go(+e.target.value)}
                  />
                  {[ed, es].map((i, j) => (
                    <button
                      key={j}
                      title={volume[i] + " mL · Illustrative"}
                      onClick={() => go(i)}
                      style={{ left: pos(i, n) + "%", bottom: (volume[i] / Math.max(...volume)) * 34 + "%" }}
                    >
                      {j ? "ES" : "ED"}
                    </button>
                  ))}
                  {Object.keys(notes).map((k) => (
                    <button
                      className="cc-pin"
                      key={k}
                      title={notes[+k]}
                      onClick={() => openNote(+k)}
                      style={{ left: pos(+k, n) + "%" }}
                    >
                      <Pin />
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="cc-controls">
              {controls}
              <button onClick={() => openNote(f)}>
                <Pin />
                Pin note
              </button>
            </div>
          </ReportCard>
          <dialog ref={dialog} onClose={() => edit(null)} className="cc-dialog" aria-label="Frame notes">
            <h2>
              Frame {(note ?? 0) + 1} · Notes
              <button aria-label="Close" onClick={() => dialog.current?.close()}>
                <X />
              </button>
            </h2>
            <textarea
              placeholder="Add a study observation…"
              value={draft}
              onChange={(e) => write(e.target.value)}
              maxLength={1500}
            />
            <p>Notes stay in this report session only.</p>
            {Object.entries(notes).map(([k, v]) => (
              <button key={k} onClick={() => openNote(+k)}>
                F{+k + 1} · {v.slice(0, 42)}
              </button>
            ))}
            <div>
              {note !== null && notes[note] && (
                <button
                  onClick={() => {
                    const copy = { ...notes };
                    delete copy[note];
                    save(copy);
                    dialog.current?.close();
                  }}
                >
                  Delete note
                </button>
              )}
              <button
                disabled={!draft.trim()}
                onClick={() => {
                  save({ ...notes, [note!]: draft.trim() });
                  dialog.current?.close();
                }}
              >
                Save note
              </button>
            </div>
          </dialog>
        </div>
        <aside className="cc-right">
          <ReportCard order={6} className="cc-card cc-att">
            <h2>
              <ChartColumnIncreasing />
              Grad-CAM attention
            </h2>
            {v.length === n ? <Graph values={v} frame={f} go={go} /> : <div>Frame weights unavailable</div>}
            <div className="cc-mini">
              {[-1, 0, 1].map((delta) => {
                const i = (f + delta + n) % n;
                return (
                  <button key={delta} onClick={() => go(i)} aria-label={"Attention frame " + (i + 1)}>
                    <div>
                      {scan(i)}
                      {heat[i] && <LvMask contours={s.lvContours} frame={i} frames={heat} opacity={.8}>
                        <img alt="" src={heat[i]} />
                      </LvMask>}
                    </div>
                    {frameName(i)}
                  </button>
                );
              })}
            </div>
          </ReportCard>
          <ReportCard order={2} className="cc-card cc-refs">
            <h2>
              <Layers />
              Reference studies
            </h2>
            {cases.map((c) => (
              <Reference key={c.file} item={c} onPick={() => compare(c.file)} />
            ))}
          </ReportCard>
          <Validation />
        </aside>
      </div>
      <footer className="cc-footer">
        <span>
          <Info />
          {publicDemo ? "Research only · Volumes and confidence are illustrative" : "Research prototype · Not for clinical diagnosis"}
        </span>
        <button onClick={xai} aria-label="Grad-CAM">
          <FlaskConical /> XAI Lab
        </button>
        <button onClick={() => compare()}>
          <Layers />
          Compare studies
        </button>
        <button onClick={details}>
          <FileText />
          Study details
        </button>
        <button onClick={() => openNote(f)}>
          <MessageSquarePlus />
          Add note
        </button>
      </footer>
    </>
  );
}
