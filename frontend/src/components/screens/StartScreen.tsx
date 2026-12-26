import { useIsPresent } from "motion/react";
import React, { useRef } from "react";
import { Layers, Crosshair, Zap, Play, ChartNoAxesColumn, RotateCcw } from "lucide-react";
import { Action } from "./Action";
import { Telemetry } from "./Telemetry";
import { PulseField } from "./PulseField";

import "./start.css";
import "./cinematic.css";

interface StartScreenProps {
  offscreen?: boolean;
  onStartAnalysis: () => void;
  onOpenPipeline: () => void;
  onOpenValidation: () => void;
  onReplayIntro?: () => void;
  introProgress?: number;
  introActive?: boolean;
}

function Words({ text }: { text: string }) {
  return <>{text.split(" ").map((word, i) =>
    <React.Fragment key={i}><span>{word}</span>{" "}</React.Fragment>)}</>;
}

export const StartScreen: React.FC<StartScreenProps> = ({
  onStartAnalysis, onOpenPipeline, onOpenValidation, onReplayIntro, introActive = false, offscreen,
}) => {
  const present = useIsPresent();
  const root = useRef<HTMLDivElement>(null);
  return <div className={present ? "echo-start" : "echo-start screen-out"} ref={root}>

    <PulseField intro={introActive} paused={!!offscreen}/>
    <div className="ec-layout">
      <div className="ec-copy">
        <div className="ec-kicker">RESEARCH PREVIEW</div>
        <h1 aria-label="EchoNet-AI">{Array.from("EchoNet-AI", (letter, index) =>
          <span key={index} aria-hidden>{letter}</span>)}</h1>
        <h2>Automated cardiac <br/>ejection fraction estimation</h2>
        <p className="ec-description"><Words text="Explore cardiac motion across 32 echocardiogram frames." /></p>
      </div>
      <div className="ec-actions">
        <div className="ec-metrics">
          {[
            { label: "Model", value: "R3D-18", Icon: Layers, run: onOpenPipeline },
            { label: "Frames", value: "32", Icon: Crosshair, run: onOpenValidation },
            { label: "Input", value: "112 × 112", Icon: Zap, run: onOpenPipeline },
          ].map(({ label, value, Icon, run }) => <div key={label}>
            <Action run={run} kind="ec-glass">
              <span className="ec-label"><Icon />{label}</span>
              <strong>{value}</strong>
            </Action>
          </div>)}
        </div>
        <div className="ec-primary">
          <Action kind="ec-analyze" run={onStartAnalysis}><Play fill="currentColor" />Analyze Echocardiogram</Action>
          <Action kind="ec-spec" run={onOpenPipeline}><Layers />Architecture</Action>
        </div>
        <div className="ec-links">
          {onReplayIntro && <><Action run={() => {
            if (root.current) root.current.scrollTop = 0;
            onReplayIntro();
          }}><RotateCcw />Replay intro</Action><i/></>}
          <Action run={onOpenValidation}><ChartNoAxesColumn />Benchmarks</Action>
        </div>
      </div>
      <p className="ec-disclaimer"><Words text="Research prototype • Not for clinical diagnosis" /></p>
      <div className="ec-credit">
        <a href="https://sketchfab.com/3d-models/realistic-human-heart-3f8072336ce94d18b3d0d055a1ece089" target="_blank" rel="noreferrer">Heart by neshallads</a>
        {" · "}<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>
      </div>
      <Telemetry offscreen={offscreen} introActive={introActive} pipeline={onOpenPipeline} validation={onOpenValidation} />
    </div>
  </div>;
};
