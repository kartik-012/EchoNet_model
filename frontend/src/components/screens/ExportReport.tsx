import { efBand } from "../../lib/lvef";
import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  ArrowLeft,
  Plus,
  Printer,
  Download,
  FileText,
  File,
  Image,
  Layers,
  ChartLine,
  ZoomIn,
  ZoomOut,
  Scan,
} from "lucide-react";
import type { StudyResult } from "../../lib/api";
import { renderSheet, sections, sheetHeight, sheetWidth, type Layout, type Section } from "./reportSheet";
import "./exportReport.css";

const icons = [FileText, Image, Layers, ChartLine];
export function ExportReport({
  study,
  frame,
  back,
  restart,
}: {
  study: StudyResult;
  frame: number;
  back: () => void;
  restart: () => void;
}) {
  const [layout, orient] = useState<Layout>("portrait");
  const [paper, size] = useState("a4");
  const [zoom, scale] = useState(100);
  const [full, showPage] = useState(false);
  const [dpi, resolution] = useState(300);
  const [enabled, include] = useState<Section[]>([...sections]);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), 2300);
    return () => clearTimeout(timer);
  }, [saved]);
  const [busy, working] = useState(false);
  const [error, fail] = useState("");
  const [fit, resize] = useState(0.8);
  const stage = useRef<HTMLDivElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const height = sheetHeight(layout);
  const [short, long] = paper === "a4" ? [595.28, 841.89] : [612, 792];
  const [pw, ph] = layout === "portrait" ? [short, long] : [long, short];
  const printScale = Math.min((pw - 48) / sheetWidth, (ph - 48) / height);
  const w = full ? pw / printScale : sheetWidth,
    h = full ? ph / printScale : height;
  useEffect(() => {
    const node = stage.current!;
    const observer = new ResizeObserver(() =>
      resize(Math.max(0.1, Math.min((node.clientWidth - 16) / w, (node.clientHeight - 12) / h))),
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [w, h]);
  useEffect(() => {
    let cancelled = false;
    fail("");
    renderSheet(study, frame, enabled, layout)
      .then((canvas) => {
        if (!cancelled) preview.current?.replaceChildren(canvas);
      })
      .catch(() => {
        if (!cancelled) fail("Unable to render this frame. Return to the report and select another frame.");
      });
    return () => {
      cancelled = true;
    };
  }, [study, frame, enabled, layout]);
  async function download() {
    setSaved(false);
    working(true);
    fail("");
    try {
      const { jsPDF } = await import("jspdf");
      const doc = new jsPDF({ format: paper, orientation: layout, unit: "pt", compress: true });
      doc.setProperties({ title: "Cardiac analysis report · " + study.id, author: "EchoNet-AI" });
      await renderSheet(study, frame, enabled, layout, dpi, doc);
      await doc.save(study.id + "-report.pdf", {returnPromise:true});
      setSaved(true);
    } catch {
      fail("Unable to generate the PDF. Try a lower resolution.");
    } finally {
      working(false);
    }
  }
  const ratio = (fit * zoom) / 100;
  const descriptions = [
    "Study details and predicted LVEF",
    "Selected frame " + (frame + 1) + " of " + (study.cineloopFrames?.length ?? 32),
    "Model attention heatmap",
    "LV volume, EDV, ESV and SV",
  ];
  return (
    <div className="export-desk">
      <section className="print-preview" aria-label="Report preview">
        <div className="sheet-scroll" ref={stage}>
          <div className="print-page sheet-stage" key={layout} style={{ width: w * ratio, height: h * ratio }}>
            <div
              className="print-content"
              ref={preview}
              role="img"
              aria-label={
                "Cardiac analysis report for " +
                (study.filename || study.id) +
                ". " +
                enabled.join(", ") +
                (enabled.includes("Study summary") ? ". Predicted LVEF " + study.lvef.toFixed(1) + "% " + efBand(study.lvef).label : "")
              }
              style={{ width: sheetWidth * ratio, height: height * ratio }}
            />
          </div>
        </div>
        <div className="print-zoom">
          <button aria-label="Zoom out" disabled={zoom <= 50} onClick={() => scale(zoom - 10)}>
            <ZoomOut />
          </button>
          <select aria-label="Preview zoom" value={zoom} onChange={(e) => scale(+e.target.value)}>
            {Array.from({ length: 16 }, (_, j) => 50 + j * 10).map((n) => (
              <option key={n} value={n}>
                {n}%
              </option>
            ))}
          </select>
          <button aria-label="Zoom in" disabled={zoom >= 200} onClick={() => scale(zoom + 10)}>
            <ZoomIn />
          </button>
          <button
            aria-label="Show full page"
            title={full ? "Fit content" : "Show full page with margins"}
            aria-pressed={full}
            onClick={() => {
              scale(100);
              showPage(!full);
            }}
          >
            <Scan />
          </button>
        </div>
      </section>
      <section className="pdf-panel">
        <header>
          <Printer />
          <h1>Export report</h1>
          <button aria-label="Back to report" title="Back to report" onClick={back}>
            <ArrowLeft />
          </button>
          <button aria-label="New Analysis" title="New Analysis" onClick={restart}>
            <Plus />
          </button>
        </header>
        <fieldset disabled={busy}>
          <legend>PDF settings</legend>
          <label>
            Page size
            <select value={paper} onChange={(e) => size(e.target.value)}>
              <option value="a4">A4 (210 × 297 mm)</option>
              <option value="letter">Letter (8.5 × 11 in)</option>
            </select>
          </label>
          <div className="orientation">
            Orientation
            <div role="group" aria-label="Orientation">
              {(["portrait", "landscape"] as const).map((l) => (
                <button key={l} aria-pressed={layout === l} onClick={() => orient(l)}>
                  <File />
                  {l === "portrait" ? "Portrait" : "Landscape"}
                </button>
              ))}
            </div>
          </div>
          <label>
            Resolution
            <select value={dpi} onChange={(e) => resolution(+e.target.value)}>
              {[150, 200, 300].map((n) => (
                <option key={n} value={n}>
                  {n} dpi
                </option>
              ))}
            </select>
          </label>
        </fieldset>
        <div className="print-checks">
          {sections.map((section, j) => {
            const Icon = icons[j];
            return (
              <label key={section}>
                <input
                  type="checkbox"
                  disabled={busy}
                  aria-label={section}
                  checked={enabled.includes(section)}
                  onChange={(e) =>
                    include(e.target.checked ? [...enabled, section] : enabled.filter((k) => k !== section))
                  }
                />
                <Icon />
                <span>
                  {section}
                  <small>{descriptions[j]}</small>
                </span>
              </label>
            );
          })}
        </div>
        {error && <small role="alert">{error}</small>}
        {!enabled.length && <small role="status">Select at least one section to download.</small>}
        <button className="primary" disabled={busy || !enabled.length} onClick={download}>
          {saved ? <Check className="download-check" /> : <Download />}
          <span aria-live="polite">{busy ? "Preparing…" : saved ? "PDF generated" : "Download PDF"}</span>
        </button>
      </section>
    </div>
  );
}
