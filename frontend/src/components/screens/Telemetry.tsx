import { Recovery } from "../Recovery";
import { efBand } from "../../lib/lvef";
import { lazy, Suspense, useEffect, useRef, useState, useMemo } from "react";
import { Activity, MapPin, RotateCcw, X, Heart, Waves, Orbit, Layers, SlidersHorizontal } from "lucide-react";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { landmarks, type Inspection } from "../3d/landmarks";
import { notify } from "../Feedback";
import { Action } from "./Action";

const sceneModule = import("../3d/HeroScene").then((m) => ({ default: m.HeroScene }));
const Scene = lazy(() => sceneModule);
function trace(t: number) {
  const x = t % 1;
  const peak = (c: number, w: number) => Math.exp(-(((x - c) / w) ** 2));
  return (
    33 -
    4 * peak(0.055, 0.026) +
    6 * peak(0.13, 0.014) -
    28 * peak(0.155, 0.012) +
    11 * peak(0.18, 0.017) -
    8 * peak(0.42, 0.074)
  );
}
const path = Array.from(
  { length: 481 },
  (_, i) => (i ? "L" : "M") + i / 2 + " " + trace(i / 120).toFixed(2),
).join("");
function Waveform({ beat, paused }: { beat: () => number; paused: boolean }) {
  const marker = useRef<SVGCircleElement>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (paused) return;
    let id = 0;
    function draw() {
      const t = reduced ? 1.155 : beat() % 4;
      marker.current?.setAttribute("cx", String(t * 60));
      marker.current?.setAttribute("cy", String(trace(t)));
      if (!reduced) id = requestAnimationFrame(draw);
    }
    draw();
    return () => cancelAnimationFrame(id);
  }, [beat, reduced, paused]);
  return (
    <svg className="ec-wave" viewBox="0 0 240 52" aria-hidden>
      <path d={path} fill="none" stroke="#68e9c3" strokeWidth="1.8" />
      <circle r="4" fill="#d4fff3" ref={marker} />
    </svg>
  );
}

interface Props {
  introActive: boolean;
  pipeline: () => void;
  validation: () => void;
  offscreen?: boolean;
}
export function Telemetry({ introActive, pipeline, validation, offscreen }: Props) {
  const leaders = useRef<SVGSVGElement>(null);
  const [tools, openTools] = useState(false);
  const [mode, setMode] = useState<Inspection["mode"]>("Tissue");
  const [ef, setEf] = useState(58),
    [cut, setCut] = useState(0);
  const [pins, setPins] = useState(false),
    [focus, setFocus] = useState(-1),
    [home, setHome] = useState(0);
  const pulse = useRef(-5000);
  const [angle, setAngle] = useState(0);
  const [tempo, setTempo] = useState<number>();
  const bpm = tempo ?? Math.round(72 + ((58 - ef) * 2) / 3);
  const [audio, setAudio] = useState<AudioContext>();
  const color = efBand(ef).color;
  const clock = useRef({ start: performance.now(), offset: 0, bpm });
  const opening = useMemo(() => ({ current: document.querySelector<HTMLVideoElement>("#opening-heart") }), []);
  const beat = useMemo(
    () => () => {
      const c = clock.current;
      const video = opening.current;
      if (video && !video.paused && video.readyState >= 2) {
        c.offset = video.currentTime * 72 / 60;
        c.start = performance.now();
      } else if (video && !video.isConnected) {
        opening.current = null;
      }
      return c.offset + ((performance.now() - c.start) * c.bpm) / 60000;
    },
    [opening],
  );
  useEffect(() => {
    clock.current = { offset: beat(), start: performance.now(), bpm };
  }, [bpm, beat]);
  useEffect(() => {
    if (!audio) return;
    let last = -1;
    const timer = setInterval(() => {
      if (offscreen || introActive || document.hidden) return;
      const t = beat();
      const index = 2*Math.floor(t) + Number(t%1 >= .36);
      if (last === index) return;
      last = index;
      const tone = audio.createOscillator(), gain = audio.createGain(), now = audio.currentTime;
      tone.frequency.setValueAtTime(index%2 ? 94 : 74, now);
      tone.frequency.exponentialRampToValueAtTime(38, now+.12);
      gain.gain.setValueAtTime(0,now);
      gain.gain.linearRampToValueAtTime(.12,now+.012);
      gain.gain.exponentialRampToValueAtTime(.0001,now+.15);
      tone.connect(gain).connect(audio.destination);
      tone.start(); tone.stop(now+.16);
    }, 25);
    return () => clearInterval(timer);
  }, [audio, beat, introActive, offscreen]);
  useEffect(() => () => { if (audio) void audio.close(); }, [audio]);
  function inspect(id: number) {
    setFocus(id);
    setHome((h) => h + 1);
  }
  function reset() {
    setAngle(0);
    inspect(-1);
    setPins(false);
    setCut(0);
    notify("3D camera reset");
  }
  function fire() {
    pulse.current = performance.now();
    clock.current = { offset: 0.11, start: performance.now(), bpm };
  }
  useEffect(() => {
    if (introActive) {
      openTools(false);
      setMode("Tissue");
      setFocus(-1);
      setPins(false);
      setCut(0);
      setEf(58); setAngle(0); setTempo(undefined); setAudio(undefined);
    }
  }, [introActive]);
  const mark = landmarks[focus];
  return (
    <div className="ec-visual" data-no-swipe="true" style={{ "--mint": color } as React.CSSProperties}>
      <div className="ec-model" onClick={fire}>
        <div className="ec-depth">
          <Recovery label="Heart viewer"><Suspense
            fallback={
              <div className="heart-loader">
                <img alt="Loading heart" src="/models/heart-preview.webp" />
              </div>
            }
          >
            <Scene
              offscreen={offscreen}
              introActive={introActive}
              settings={{ angle, leaders, mode, ef, bpm, color, cut, pins, focus, home, inspect, beat, pulse }}
            />
          </Suspense></Recovery>
        </div>
        <svg
          ref={leaders}
          className="heart-leads"
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none"
          aria-hidden
        >
          {[0, 1].map((i) => (
            <g key={i}>
              <path />
              <circle r="7.5" />
            </g>
          ))}
        </svg>
      </div>
      <div className="ec-panels" aria-label="Simulated telemetry">
        <div className="ec-panel">
          <Action run={validation} kind="ec-glass">
            <span>Demo LVEF</span>
            <strong style={{color}} title={efBand(ef).label}>{ef}%</strong>
            <i className="ef-orbit" style={{ "--fill": ef + "%", background: "conic-gradient("+color+" var(--fill), #252838 var(--fill))" } as React.CSSProperties} />
          </Action>
        </div>
        <div className="ec-panel">
          <button className="ec-glass ec-monitor" onClick={pipeline}>
            <Waveform beat={beat} paused={!!offscreen || introActive} />
            <span>
              {bpm} BPM <i /> Simulated
            </span>
          </button>
        </div>
      </div>
      {mark && (
        <aside className="landmark" role="status">
          <button aria-label="Close landmark" onClick={() => inspect(-1)}>
            <X size={16} />
          </button>
          <b>
            {focus + 1} · {mark.name}
          </b>
          <p>{mark.note}</p>
          <small>Illustrative location</small>
        </aside>
      )}
      {cut > 0 && <span className="cut-note">Illustrative LV cavity · {cut}% cut</span>}
      <div className="heart-dock" aria-label="Heart simulation">
        <div className="mode-row">
          {(["Tissue", "Flow", "Neural", "Crystal"] as const).map((m) => {
            const Icon = { Tissue: Heart, Flow: Waves, Neural: Orbit, Crystal: Layers }[m];
            return (
              <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)} title={m + " rendering"}>
                <Icon />
                {{ Tissue: "Anatomy", Flow: "Flow", Neural: "AI Vision", Crystal: "X-Ray" }[m]}
              </button>
            );
          })}
        </div>
        <button
          className="sim-toggle"
          title="Heart controls"
          aria-expanded={tools}
          aria-label="Heart controls"
          onClick={() => openTools(!tools)}
        >
          <SlidersHorizontal size={16} />
        </button>
        {tools && (
          <div className="sim-tools">
            <button
              title="Anatomical landmarks"
              aria-label="Anatomical landmarks"
              aria-pressed={pins}
              onClick={() => {
                setPins(!pins);
                inspect(-1);
                setCut(0);
              }}
            >
              <MapPin size={16} />
            </button>
            <button title="Systolic pulse" aria-label="Systolic pulse" onClick={fire}>
              <Activity size={17} />
            </button>
            <button title="Reset orbit" aria-label="Reset orbit" onClick={reset}>
              <RotateCcw size={16} />
            </button>
            <button aria-pressed={mode==="Wire"} onClick={() => setMode(mode==="Wire" ? "Tissue" : "Wire")}>Wire</button>
            <button onClick={() => {inspect(-1); setAngle((angle+1)%3)}} title="Cycle camera angle">{["Front","Side","Back"][angle]}</button>
            {typeof AudioContext !== "undefined" && <button aria-pressed={!!audio} onClick={() => setAudio(audio ? undefined : new AudioContext())}>Sound</button>}
            <label>Tempo <output>{bpm}</output><input aria-label="Simulated beats per minute" type="range" min="45" max="125" value={bpm} onChange={e => setTempo(+e.target.value)}/></label>
            <label>
              Simulate EF <output style={{color}} aria-hidden="true">{ef}%</output>
              <input
                aria-label="Simulate EF"
                type="range"
                min="28"
                max="58"
                value={ef}
                onChange={(e) => setEf(+e.target.value)}
              />
            </label>
            <label>
              Cut <output style={{color}} aria-hidden="true">{cut}%</output>
              <input
                aria-label="Cross-section cut"
                type="range"
                value={cut}
                onChange={(e) => {
                  setCut(+e.target.value);
                  if (pins) {
                    setPins(false);
                    inspect(-1);
                  }
                }}
              />
            </label>
          </div>
        )}
      </div>
    </div>
  );
}
