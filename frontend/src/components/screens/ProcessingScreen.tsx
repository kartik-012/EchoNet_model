import { Recovery } from "../Recovery";
import "./inferenceScene.css";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import React, { useEffect, useState } from "react";
import { Check, Pause, ArrowRight } from "lucide-react";
import { runClinicalInference, type ClinicalPresetId, type StudyResult } from "../../lib/api";

const InferenceScene = React.lazy(() =>
  import("./InferenceScene").then((m) => ({ default: m.InferenceScene })),
);

interface ProcessingScreenProps {
  frames: string[];
  presetId: ClinicalPresetId;
  fileName: string;
  uploadedFile?: File | null;
  backendSampleName?: string | null;
  onPrepared: (result: StudyResult) => void;
  onInferenceFinished: (result: StudyResult) => void;
  onBack: () => void;
}

// Warm the renderer during study preparation without starting inference.
export function ProcessingScreen({
  active,
  ...props
}: ProcessingScreenProps & { active: boolean }) {
  const reduced = useReducedMotion();
  const [warm, setWarm] = useState(false);
  const [leaving, setLeaving] = useState(false);
  React.useLayoutEffect(() => {
    if (active) {
      setWarm(true);
      setLeaving(true);
      return;
    }
    if (reduced) {
      setLeaving(false);
      return;
    }
    const timer = setTimeout(() => setLeaving(false), 660);
    return () => clearTimeout(timer);
  }, [active, reduced]);
  useEffect(() => {
    if (warm) return;
    // Avoid compiling a second WebGL scene during a slide or drop-zone animation.
    let timer = 0;
    function prepare() {
      if (document.querySelector("[data-panel][data-sliding], .studio-study.opening, .intro-veil")) {
        timer = window.setTimeout(prepare, 180);
        return;
      }
      React.startTransition(() => setWarm(true));
    }
    timer = window.setTimeout(prepare, 380);
    return () => clearTimeout(timer);
  }, [warm]);
  const visible = active || leaving;

  return (
    <div
      data-panel="processing"
      className="inference-host h-full w-full col-start-1 row-start-1 min-w-0 min-h-0"
      ref={host => { if (host) host.inert = !active; }}
      aria-hidden={!active}
    >
      {(warm || active) && <section className="inference-room processing-view flow-lab">
        <div className="process-wrap">
          <h1>AI inference</h1>
          <p>Illustrative pipeline · {props.fileName}</p>
          <Recovery label="Inference visualization"><React.Suspense fallback={<div className="inference-art" />}>
            <InferenceScene frames={props.frames} active={visible} />
          </React.Suspense></Recovery>

          {visible && <InferenceRun {...props} active={active} />}
        </div>
      </section>}
    </div>
  );
}
function InferenceRun({
  frames,
  active,
  presetId,
  uploadedFile,
  backendSampleName,
  onPrepared,
  onInferenceFinished,
  onBack,
}: ProcessingScreenProps & { active: boolean }) {
  const [error, setError] = useState("");
  const [hold, setHold] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState<StudyResult>();
  const [sent, setSent] = useState(false);
  useEffect(() => {
    if (!active || !result || hold) return;
    // Let the staged dashboard commit before sliding it into view. Keep a
    // bounded fallback for suspended renders and background browser tabs.
    let frame = 0;
    const finish = () => {
      cancelAnimationFrame(frame);
      clearTimeout(deadline);
      onInferenceFinished(result);
    };
    const deadline = window.setTimeout(finish, 380);
    const check = () => {
      if (document.querySelector('[data-panel="dashboard"][data-preparing]')) finish();
      else frame = requestAnimationFrame(check);
    };
    frame = requestAnimationFrame(check);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(deadline);
    };
  }, [active, result, hold, onInferenceFinished]);
  useEffect(() => {
    const start = performance.now();
    const timer = setInterval(() => setElapsed(Math.round(performance.now()-start)), 200);
    const controller = new AbortController();
    const { signal } = controller;
    // Defer dispatch until the component has survived the StrictMode mount check.
    const task = window.setTimeout(async () => {
      if (!uploadedFile && !backendSampleName) {
        clearInterval(timer);
        setError("Select a study before starting inference.");
        return;
      }
      try {
        setSent(true);
        const result = await runClinicalInference(
          { file: uploadedFile, backendSampleName, presetId, signal },
          () => {},
        );
        if (!signal.aborted) setResult(result);
      } catch (e) {
        if (!signal.aborted) setError(e instanceof Error ? e.message : "Inference failed.");
      } finally {
        clearInterval(timer);
        if (!signal.aborted) setElapsed(Math.round(performance.now() - start));
      }
    }, 0);
    return () => {
      clearInterval(timer);
      clearTimeout(task);
      controller.abort();
    };
  }, [uploadedFile, backendSampleName, presetId, onInferenceFinished]);

  // Lay out the report during the brief completion transition.
  useEffect(() => {
    if (!active || !result) return;
    onPrepared(result);
  }, [active, result, onPrepared]);

  // Prepare the clinical motion maps in parallel with the completion animation.
  useEffect(() => {
    if (!result?.cineloopFrames?.length) return;
    void import("./ReportWorkspace")
      .then(({preparePixels}) => preparePixels(result))
      .catch(() => {}); // The viewer can retry on mount.
  }, [result]);
  const stage = error ? -1 : result ? 4 : sent ? 2 : 0;
  const activeLabels = [
    "Extracting 32-frame temporal clip",
    "Running R3D-18 spacetime convolutions",
    "Computing Grad-CAM saliency maps",
    "Segmenting LV endocardium",
  ];
  const activePhase = activeLabels[Math.floor(elapsed / 900) % activeLabels.length];
  return (
    <div className="process-progress" data-state={error ? "error" : result ? "ready" : "waiting"}>
      <svg className="request-wave" viewBox="0 0 160 30" aria-hidden="true"><path d="M0 16H35l4 -4 4 4h10l5 9 6 -22 6 24 5 -11h19q6 -10 12 0h54"/></svg>
      <div>
        <h2>{error ? "Processing stopped" : result ? "Report ready" : "Analyzing cardiac motion"}</h2>
        {!error && !result && <em className="active-subphase" aria-live="off">{activePhase}</em>}
        <strong>{!error && (result ? "Ready" : (elapsed / 1000).toFixed(1) + " s")}</strong>
        {error ? (
          <button onClick={onBack}>Return to study</button>
        ) : result && hold ? (
          <button onClick={() => onInferenceFinished(result)}>
            Open report <ArrowRight size={16} />
          </button>
        ) : (
          <button aria-pressed={hold} onClick={() => setHold(!hold)}>
            <Pause size={15} />
            {hold ? "Resume" : "Hold"}
          </button>
        )}
      </div>
      <div
        className="completion-track"
        role="progressbar"
        aria-label="Inference progress"
        aria-busy={!result && !error}
        aria-valuetext={error || (result ? "Ready" : "Waiting for inference")}
      >
        <i className={error ? "halted" : result ? "complete" : "pending"} />
      </div>
      <div className="flow-steps">
        {["Video selected", "32-frame preview", "Inference request", "Report"].map((label, i) => (
          <span key={label} className={stage === i ? "running" : ""}>
            {(stage > i && (i !== 1 || frames.length >= 32 || result)) ? <Check size={16} /> : <i />}
            {label}
          </span>
        ))}
      </div>
      <div className="request-details" hidden={!hold && !error}>
        <small role="status">
          {error ||
            (result
              ? elapsed +
                " ms · Response received · " +
                result.device +
                " · " +
                result.inferenceMs +
                " ms inference"
              : elapsed + " ms · " + (sent ? "Request sent" : "Preparing"))}
        </small>
      </div>
    </div>
  );
}
