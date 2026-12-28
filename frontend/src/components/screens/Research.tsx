import { reportedMae } from "../../lib/benchmark";
import React, { useEffect, useState, useRef } from "react";
import {
  Activity,
  Minus,
  Plus,
  RotateCcw,
  BookOpen,
  Database,
  GitBranch,
  TriangleAlert,
  Crosshair,
  Film,
  Layers,
  Box,
  Orbit,
  ZoomIn,
} from "lucide-react";
import { layers } from "./Network";

import { ArchitectureMap, BlockDiagram } from "./ArchitectureMap";
import "./researchView.css";
const descriptions = [
  [
    "32 frames",
    "Each frame is resized to 112 × 112 pixels. The network receives RGB data in temporal order.",
  ],
  [
    "64 channels",
    "A 3 × 7 × 7 convolution encodes local motion and spatial edges before normalization and activation.",
  ],
  ["64 channels", "Two residual blocks refine local features at the original temporal resolution."],
  [
    "128 channels",
    "The first downsampling block halves the spatial and temporal dimensions while expanding the feature channels.",
  ],
  ["256 channels", "Deeper features integrate patterns from a longer portion of the sampled clip."],
  [
    "512 channels",
    "Grad-CAM uses this final feature grid. Four temporal positions and a 7 × 7 spatial grid are interpolated over the video.",
  ],
  [
    "1 prediction",
    "Global average pooling and a linear layer produce one estimate of LVEF for the entire clip.",
  ],
];
function Architecture() {
  const [index, select] = useState(3),
    [zoom, scale] = useState(1),
    [rotation, rotate] = useState(0);
  const [tool, setTool] = useState<"Orbit" | "Zoom">("Orbit");
  const drag = useRef<{ x: number; rotation: number; zoom: number } | null>(null);
  const adjust = (z: number) => scale(Math.min(1.7, Math.max(0.6, z)));
  const residual = index >= 2 && index <= 5;
  return (
    <div className="arch-layout">
      <div className="orbit-area">
        <div
          className="scene-clip"
          onPointerDown={(e) => {
            drag.current = { x: e.clientX, rotation, zoom };
          }}
          onPointerUp={() => {
            drag.current = null;
          }}
          onPointerCancel={() => {
            drag.current = null;
          }}
          onPointerMove={(e) => {
            if (!drag.current || e.buttons !== 1) return;
            const dx = e.clientX - drag.current.x;
            if (Math.abs(dx) < 5 && !e.currentTarget.hasPointerCapture(e.pointerId)) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            if (tool === "Orbit") rotate(Math.max(-50, Math.min(50, drag.current.rotation + dx / 6)));
            else adjust(drag.current.zoom + dx / 320);
          }}
        >
          <ArchitectureMap index={index} select={select} zoom={zoom} rotation={rotation} />
        </div>
        <div className="tools">
          <label>
            Stage{" "}
            <select aria-label="Layer" value={index} onChange={(e) => select(+e.target.value)}>
              {layers.map((l, i) => (
                <option key={l} value={i}>
                  {l} · R3D-18
                </option>
              ))}
            </select>
          </label>
          <button aria-pressed={tool === "Orbit"} onClick={() => setTool("Orbit")} title="Drag to orbit">
            <Orbit />
            Orbit
          </button>
          <button aria-pressed={tool === "Zoom"} onClick={() => setTool("Zoom")} title="Drag to zoom">
            <ZoomIn />
            Zoom
          </button>
          <button aria-label="Zoom out" onClick={() => adjust(zoom - 0.1)}>
            <Minus />
          </button>
          <output>{Math.round(zoom * 100)}%</output>
          <button aria-label="Zoom in" onClick={() => adjust(zoom + 0.1)}>
            <Plus />
          </button>
          <button
            onClick={() => {
              scale(1);
              rotate(0);
              select(3);
              setTool("Orbit");
            }}
          >
            <RotateCcw />
            Reset
          </button>
        </div>
      </div>
      <aside className="surface" key={index}>
        <h2>
          {layers[index]}
          <i />
        </h2>
        <BlockDiagram index={index} />
        {residual ? (
          ["3D convolution", "Batch normalization", "Residual connection", "ReLU"].map((label, i) => {
            const Icon = [Box, Layers, GitBranch, Activity][i];
            return (
              <div key={label}>
                <Icon />
                {label}
                <code>
                  {
                    [
                      descriptions[index][0],
                      "ε = 1e−5",
                      index === 2 ? "Identity" : "Projection + identity",
                      "max(0, x)",
                    ][i]
                  }
                </code>
              </div>
            );
          })
        ) : (
          <strong>{descriptions[index][0]}</strong>
        )}
        <p>{descriptions[index][1]}</p>
      </aside>
    </div>
  );
}
function Validation() {
  const [data, set] = useState<number[][]>(),
    [info, open] = useState(0);
  useEffect(() => {
    fetch("/reports/test-subset.json")
      .then((r) => r.json())
      .then(set)
      .catch(() => set([]));
  }, []);
  if (!data?.length) return <p>{data ? "Sample unavailable" : "Loading test sample…"}</p>;
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const errors = data.map(([x, y]) => y - x),
    avg = mean(data.map((d) => d[0])),
    mse = mean(errors.map((d) => d * d));
  const limit = Math.max(30, Math.ceil(Math.max(...errors.map(Math.abs)) / 30) * 30);
  const bins = Array.from(
    { length: limit },
    (_, i) => errors.filter((d) => Math.min(limit - 1, Math.floor((d + limit) / 2)) === i).length,
  );
  const peak = Math.ceil(Math.max(...bins) / 5) * 5;
  const metrics = [
    ["Project MAE", reportedMae.toFixed(2) + " pp"],
    ["Sample RMSE", Math.sqrt(mse).toFixed(2) + " pp"],
    ["Sample R²", (1 - mse / mean(data.map(([x]) => (x - avg) ** 2))).toFixed(2)],
    ["Frames", "32"],
  ];
  return (
    <>
      <div className="research-metrics">
        {metrics.map(([l, v]) => (
          <article className="surface" key={l}>
            {React.createElement([Crosshair, Activity, Layers, Film][metrics.findIndex((m) => m[0] === l)])}
            <span>{l}</span>
            <i />
            <strong>{v}</strong>
          </article>
        ))}
      </div>
      <div className="plots">
        {["Predicted vs. reference LVEF", "Error distribution"].map((title, k) => (
          <article key={title} className="surface plot-card"
            onPointerMove={e => {
              const el = e.currentTarget;
              const box = el.getBoundingClientRect();
              const title = (e.target as Element).querySelector(":scope > title")?.textContent;
              el.style.setProperty("--px", e.clientX-box.left+"px");
              el.style.setProperty("--py", e.clientY-box.top+"px");
              el.querySelector("output")!.textContent = title || "";
            }} onPointerLeave={e => {e.currentTarget.querySelector("output")!.textContent=""}}>
            <output aria-hidden="true"/>
            <h2>{title}</h2>

            <svg viewBox="-18 0 558 280" role="img" aria-label={title}>
              <text x="-130" y="0" textAnchor="middle" transform="rotate(-90)">
                {k ? "Count" : "Prediction (%)"}
              </text>
              {Array.from({ length: k ? 7 : 11 }, (_, i) => (
                <path key={i} d={"M" + (40 + (k ? 80 : 48) * i) + " 20v220"} stroke="#ffffff1c" />
              ))}
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <g key={i}>
                  <path d={"M40 " + (240 - i * 44) + "h480"} stroke="#ffffff19" />
                  <text x={30} y={245 - i * 44} textAnchor="end">
                    {k ? (i * peak) / 5 : 20 * i}
                  </text>
                </g>
              ))}
              {Array.from({ length: k ? 7 : 11 }, (_, i) => (
                <text key={i} x={40 + (k ? 80 : 48) * i} y="267" textAnchor="middle">
                  {k ? Math.round((limit * (i - 3)) / 3) : 10 * i}
                </text>
              ))}
              {k ? (
                bins.map((v, i) => (
                  <rect
                    key={i}
                    style={{animationDelay:i*10+"ms"}} x={40 + (480 / limit) * i}
                    width={480 / limit - 2}
                    rx="2"
                    y={240 - (v * 220) / peak}
                    height={(v * 220) / peak}
                    fill="#b497ff"
                  >
                    <title>
                      {2 * i - limit} to {2 * i - limit + 2} pp · {v} studies
                    </title>
                  </rect>
                ))
              ) : (
                <>
                  <path d="M40 240L520 20" strokeDasharray="5 6" stroke="#62efd5" strokeWidth="1.7" />
                  {data.map(([x, y], i) => (
                    <circle
                      key={i}
                      style={{animationDelay:(i%24)*10+"ms"}} cx={40 + x * 4.8}
                      cy={240 - y * 2.2}
                      r="2.75"
                      fill="#ba9aff"
                      opacity=".85"
                    >
                      <title>
                        Reference {x}% · Prediction {y}%
                      </title>
                    </circle>
                  ))}
                </>
              )}
            </svg>
            <center>{k ? "Prediction − reference (pp)" : "Reference (%)"}</center>
          </article>
        ))}
      </div>
      <div className="tools">
        {["Dataset", "Methodology", "Limitations"].map((t, i) => (
          <button key={t} aria-pressed={info === i} onClick={() => open(i)}>
            {React.createElement([Database, GitBranch, TriangleAlert][i])}
            {t}
          </button>
        ))}
        <a href="/reports/EchoNet_AI_Publication_Ready_Paper.pdf" target="_blank" rel="noreferrer">
          <BookOpen /> View research paper
        </a>
      </div>
      <p>
        {
          [
            data.length +
              " EchoNet-Dynamic test studies. Sample MAE: " + mean(errors.map(Math.abs)).toFixed(2) + " pp. Project MAE is reported separately.",
            "Random seed 42. One 32-frame clip per study. Errors use percentage points (pp).",
            "Subset only. These estimates do not establish performance on other datasets or clinical suitability.",
          ][info]
        }
      </p>
    </>
  );
}
export function Research({
  header,
  validation,
  close,
  details,
}: {
  header: React.ReactNode;
  validation: boolean;
  close: () => void;
  details: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closing = useRef(false);
  const requestClose = () => {
    const el = dialog.current;
    if (!el || closing.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      close();
      return;
    }
    closing.current = true;
    const anim = el.animate(
      [
        { opacity: 1, transform: "scale(1) translate3d(0,0,0)" },
        { opacity: 0, transform: "scale(0.975) translate3d(0,10px,0)" },
      ],
      { duration: 190, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" },
    );
    anim.onfinish = () => {
      closing.current = false;
      close();
    };
  };
  React.useLayoutEffect(() => {
    const el = dialog.current!;
    closing.current = false;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="research research-view"
      data-validation={validation}
      data-no-swipe="true"
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
      aria-label={validation ? "Validation" : "Architecture"}
    >
      {header}
      <div>
        <div className="research-title">
          <h1>{validation ? "Research & validation" : "Model architecture"}</h1>
          {validation && <small>EchoNet-Dynamic · TEST subset</small>}
          <button onClick={details}>
            {validation ? "Compare cohorts" : "Implementation details"}
          </button>
        </div>
        {!validation && <p>R3D-18 · Spatiotemporal network</p>}
        {validation ? <Validation /> : <Architecture />}
      </div>
    </dialog>
  );
}
