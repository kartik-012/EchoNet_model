import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { ChevronLeft, ChevronRight, Maximize, Minimize, Pause, Play, Repeat, Hand } from "lucide-react";

export type Preview = {
  video?: string; count: number; width: number; height: number; fps: number | null; bytes: number;
  required: number; size: number; frames: string[]; model: boolean; eligible: boolean; still: boolean;
};

function CineRibbon({ frames, index, onSeek, pause, loop, position, playing, visible }: {
  frames: string[]; index: number; onSeek: (index: number) => void;
  pause: () => void; loop: boolean; position: number; playing: boolean; visible: boolean;
}) {
  const drag = useRef<{ id: number; x: number; start: number; pitch: number; tap: number; moved: boolean } | null>(null);
  const count = frames.length;
  const [dragPosition, setDragPosition] = useState<number | null>(null);
  const reduced = useReducedMotion();
  // Match the playback clock without accelerating and braking at every frame.
  const cursor = reduced ? index : dragPosition ?? (playing ? position : index);
  const move = (i: number) => onSeek(loop ? ((i % count) + count) % count : Math.max(0, Math.min(count-1, i)));
  return <div className="cine-ribbon" role="slider" tabIndex={visible?0:-1}
    aria-label="Scrub sampled frames" aria-valuemin={1} aria-valuemax={count} aria-valuenow={index+1}
    aria-valuetext={`Frame ${index+1} of ${count}`}
    data-sliding={playing || dragPosition !== null || reduced}
    onKeyDown={e => {
      const targets: Record<string,number> = {
        ArrowLeft:index-1, ArrowDown:index-1, ArrowRight:index+1, ArrowUp:index+1,
        Home:0, End:count-1, PageUp:index+5, PageDown:index-5,
      };
      if (!Object.hasOwnProperty.call(targets, e.key)) return;
      e.preventDefault();
      move(targets[e.key]);
    }}
    onPointerDown={e => {
      if (!e.isPrimary || e.button !== 0) return;
      const el = e.currentTarget;
      const tile = (e.target as Element).closest<HTMLElement>("[data-frame]");
      const pitch = el.querySelector<HTMLElement>("[aria-current=true]")!.offsetWidth;
      drag.current = { id:e.pointerId, x:e.clientX, start:index, pitch:Math.max(1,pitch),
        tap:tile ? Number(tile.dataset.frame) : index, moved:false };
      el.setPointerCapture(e.pointerId);
      pause();
    }}
    onPointerMove={e => {
      const d = drag.current;
      if (!d || e.pointerId !== d.id) return;
      const dx = d.x - e.clientX;
      if (Math.abs(dx) > 4) d.moved = true;
      if (d.moved) {
        const next = d.start + dx / d.pitch;
        setDragPosition(loop ? next : Math.max(0, Math.min(count - 1, next)));
        move(Math.round(next));
      }
    }}
    onPointerUp={e => {
      const d = drag.current;
      if (d && d.id === e.pointerId && !d.moved) onSeek(d.tap);
    }}
    onLostPointerCapture={() => { drag.current = null; setDragPosition(null); }}>
    {frames.map((src, i) => {
      // Keep neighboring frames mounted across the loop seam.
      let offset = i - cursor;
      if (loop) offset -= count * Math.round(offset / count);
      const distance = Math.abs(offset);
      if (distance > 5) return null;
      // Follow the same curved path between frame centers, including 32 → 1.
      const x = offset * (109 - 4.1 * distance);
      const proximity = Math.exp(-distance*distance*1.45);
      return <span key={i} data-frame={i} aria-current={i===index} className="cine-tile"
        style={{
          transform: `translate(-50%, -50%) translate(${x}%, ${-1.6*distance**2}%) rotateZ(${-offset*0.85}deg) perspective(450px) rotateY(${-offset*6}deg) scale(${.975 + proximity*.035 - distance*.043})`,
          opacity: Math.min(.93 + .07*proximity - distance*.045, Math.max(0,(4.54 - distance)*1.8)),
          zIndex: 6-Math.round(distance),
        }}>
        <img draggable={false} src={src} alt="" />
        {i+1}
      </span>;
    })}
    <span className="cine-selection" aria-hidden />
  </div>;
}

// Measure the live elements on either side of a fullscreen layout change.
// No snapshots or duplicate media elements: playback keeps its existing clock.
function useViewerZoom(viewer: React.RefObject<HTMLDivElement | null>, reduced: boolean) {
  const [full,setFull]=useState(false);
  const previous=useRef(new Map<HTMLElement,DOMRect>());
  const slot=useRef({height:0,gridArea:"auto"});
  const expanded=useRef(false);
  const savedScroll=useRef(0);
  const shadeOpacity=useRef(0);

  const change=useCallback((next:boolean)=>{
    const el=viewer.current;
    if(!el || next===expanded.current)return;
    if(next){
      slot.current={height:el.offsetHeight,gridArea:getComputedStyle(el).gridArea};
      savedScroll.current=el.closest(".study-page")?.scrollTop ?? 0;
    }
    previous.current.clear();
    if(!reduced){
      shadeOpacity.current=Number(getComputedStyle(el.querySelector(".cine-backdrop")!).opacity);
      el.querySelectorAll<HTMLElement>(".cine-screen,.view-head h2,.mode-switch,.ribbon-slide,.cine-caption,.cine-controls")
        .forEach(part=>previous.current.set(part,part.getBoundingClientRect()));
    }
    expanded.current=next;
    setFull(next);
  },[viewer,reduced]);

  useLayoutEffect(()=>{
    const el=viewer.current;
    if(!el)return;
    const page=el.closest(".study-page");
    if(!full && page && page.scrollTop!==savedScroll.current && previous.current.size){
      page.scrollTop=savedScroll.current;
    }
    if(reduced || !previous.current.size)return;
    el.classList.add("zooming");
    const options={duration:full?360:290,easing:"cubic-bezier(.22,.8,.18,1)"};
    const animations:Animation[]=[];
    previous.current.forEach((from,part)=>{
      const to=part.getBoundingClientRect();
      if(!from.width || !from.height || !to.width || !to.height)return;
      const x=from.left-to.left+(from.width-to.width)/2;
      const y=from.top-to.top+(from.height-to.height)/2;
      const translate=`translate(${x}px,${y}px)`;
      // Resize the image container without stretching the ultrasound pixels.
      const frames=part.classList.contains("cine-screen") ? [
        {width:from.width+"px",height:from.height+"px",transform:translate},
        {width:to.width+"px",height:to.height+"px",transform:"translate(0,0)"}
      ] : [
        {transform:`${translate} scale(${from.width/to.width},${from.height/to.height})`},
        {transform:"translate(0,0) scale(1)"}
      ];
      animations.push(part.animate(frames,options));
      // The desktop controls cross the top corners of the moving image.
      if(part.closest(".view-head") && window.innerWidth>900){
        animations.push(part.animate([
          {opacity:1},{opacity:0,offset:.17},{opacity:0,offset:.8},{opacity:1}
        ],options));
      }
    });
    previous.current.clear();
    const shade=el.querySelector(".cine-backdrop")!;
    // Keep the underlying panels obscured until the toolbar is nearly home.
    animations.push(shade.animate([{opacity:shadeOpacity.current},{opacity:full?1:0}],{
      duration:options.duration,easing:full?"cubic-bezier(.1,1,.2,1)":"cubic-bezier(.72,0,.8,.35)"
    }));
    let disposed=false;
    Promise.allSettled(animations.map(a=>a.finished)).then(()=>{
      if(!disposed)el.classList.remove("zooming");
    });
    return ()=>{
      disposed=true;
      animations.forEach(a=>a.cancel());
      el.classList.remove("zooming");
    };
  },[full,reduced,viewer]);

  useEffect(()=>{
    const sync=()=>change(document.fullscreenElement===viewer.current);
    const escape=(event:KeyboardEvent)=>{
      if(event.key==="Escape" && expanded.current){
        if(document.fullscreenElement===viewer.current)void document.exitFullscreen().catch(sync);
        else change(false);
      }
    };
    document.addEventListener("fullscreenchange",sync);
    document.addEventListener("keydown",escape);
    return ()=>{
      document.removeEventListener("fullscreenchange",sync);
      document.removeEventListener("keydown",escape);
    };
  },[change,viewer]);

  function toggleFull(){
    const el=viewer.current;
    if(!el)return;
    if(document.fullscreenElement===el){
      void document.exitFullscreen();
    }else if(expanded.current){
      change(false);
    }else{
      change(true);
      // Keep the in-page expansion if native fullscreen is unavailable.
      if(el.requestFullscreen)void el.requestFullscreen().catch(()=>{});
    }
  }
  return {full,toggleFull,slot:slot.current};
}

export function StudyViewer({ data, status, opening, file, visible }: {
  data?: Preview; status: string; opening: boolean; file: File | null; visible: boolean;
}) {
  const reduced = useReducedMotion();
  const viewer = useRef<HTMLDivElement>(null);
  const [ribbon, setRibbon] = useState(true);
  const [position, setPosition] = useState(0);
  const index = Math.round(position) % (data?.frames.length || 1);
  const [manualSpeed, setSpeed] = useState<number>();
  const [loop, setLoop] = useState(true);
  const [playing, setPlaying] = useState(true);
  useEffect(() => { setPlaying(!opening); }, [opening]);
  const {full,toggleFull,slot}=useViewerZoom(viewer,reduced);
  useEffect(() => {
    if (!data) {
      setPosition(0);
      setSourceIndex(0);
      setVideoFailed(false);
      setRibbon(true);
    }
  }, [data]);
  const frames = data?.frames ?? [];
  const count = frames.length;
  const duration = data?.fps ? data.count / data.fps : count / 12;
  // Slow down short cine loops for review without changing frame timestamps.
  // An explicit choice, including 1x, always wins on either player.
  const [nativeDuration, setNativeDuration] = useState(0);
  const seconds = data ? duration : nativeDuration;
  const speed = manualSpeed ?? (!seconds ? 1 : seconds < 1.2 ? 0.25 : seconds < 2.4 ? 0.5 : 1);
  const canPlay = !opening && count > 1;
  const video = useRef<HTMLVideoElement>(null);
  const [videoFailed, setVideoFailed] = useState(false);
  const [localFailed, setLocalFailed] = useState(false);
  const [sourceIndex, setSourceIndex] = useState(0);
  // Keep the source local. The 32 model samples are thumbnails, not a video stream.
  const [localVideo, setLocalVideo] = useState<string>();
  useEffect(() => {
    if (!file || !/\.(webm|mp4|mov|mkv|avi)$/i.test(file.name)) {
      setLocalVideo(undefined);
      return;
    }
    const url = URL.createObjectURL(file);
    setLocalFailed(false);
    setVideoFailed(false);
    setLocalVideo(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const videoUrl = localFailed ? data?.video : localVideo ?? data?.video;
  const handleMediaError = () => {
    // Unsupported local codecs (such as some AVI files) can still have a
    // browser-compatible preview supplied by the server.
    if (localVideo && !localFailed) setLocalFailed(true);
    else setVideoFailed(true);
  };
  const showRibbon = ribbon && !!data?.eligible;
  // Ribbon controls seek model samples. The 2D timeline addresses source frames.
  const hasVideo = !!videoUrl && !videoFailed && (!data || (!!data.fps && canPlay));
  const playable = canPlay || (!data && hasVideo);
  const native = hasVideo && !!data && !showRibbon;
  const length = native ? data!.count : count;
  const active = native ? sourceIndex : index;
  const sourcePosition = (frame:number) =>
    frame * (count-1) / Math.max(1,(data?.count ?? 1)-1);
  const seek = (i:number) => {
    const frame = native ? i : Math.floor(i * ((data?.count ?? 1)-1) / Math.max(1,count-1));
    setPosition(native ? sourcePosition(frame) : i);
    if (!hasVideo) return;
    setSourceIndex(frame);
    if (video.current) video.current.currentTime = frame / data!.fps!;
  };
  useLayoutEffect(() => {
    if (video.current) {
      video.current.defaultPlaybackRate = speed;
      video.current.playbackRate = speed;
    }
  }, [speed,hasVideo,videoUrl]);
  useEffect(() => {
    const el = video.current;
    if (!el || !visible || !hasVideo || !playing) return;
    let cancelled = false;
    el.play().catch(() => {
      if (!cancelled) handleMediaError();
    });
    return () => { cancelled = true; el.pause(); };
  }, [visible, videoUrl, hasVideo, playing]);

  // Attaching the timeline must not restart playback or override a user's pause.
  useEffect(() => {
    const el = video.current;
    if (!el || !visible || !hasVideo || !data?.fps) return;
    const fps=data.fps, last=data.count-1;
    let cancelled = false, frame = 0;
    // Let the decoder present the video independently. Only update the UI
    // when a new source frame is displayed, not at the monitor refresh rate.
    let callback = 0, previous = -1;
    const update = (_now: number, info?: VideoFrameCallbackMetadata) => {
      if (cancelled) return;
      const current = Math.min(last, Math.round((info?.mediaTime ?? el.currentTime) * fps));
      if (current !== previous) {
        previous = current;
        setSourceIndex(current);
        setPosition(current * (count-1) / Math.max(1,last));
      }
      if (typeof el.requestVideoFrameCallback === "function")
        callback = el.requestVideoFrameCallback(update);
      else frame = requestAnimationFrame(update);
    };
    if (playing) update(0);
    else if (el.currentTime > 0) {
      const current = Math.min(last, Math.round(el.currentTime * fps));
      setSourceIndex(current);
      setPosition(current * (count-1) / Math.max(1,last));
    }
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      if (callback) el.cancelVideoFrameCallback(callback);
    };
  }, [visible, videoUrl, hasVideo, playing, count, data]);
  const step = (delta: number) => {
    setPlaying(false);
    seek(loop ? (active + delta + length) % length : Math.max(0, Math.min(length-1, active + delta)));
  };
  useEffect(() => {
    if (!visible || hasVideo || !canPlay || !playing) return;
    // One clock drives the continuous strip and the nearest decoded image.
    let previous = performance.now();
    let frame = 0;
    // Match source timing even for long clips with just 32 sampled frames.
    const period = 1000 * duration / count / speed;
    const tick = (now: number) => {
      const delta = Math.max(0, now - previous) / period;
      previous = now;
      setPosition(p => loop ? (p + delta) % count : Math.min(count - 1, p + delta));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [visible, hasVideo, canPlay, playing, loop, count, speed, duration]);
  useEffect(() => {
    if (!hasVideo && !loop && canPlay && position >= count-1) {
      setPosition(count-1);
      setPlaying(false);
    }
  }, [hasVideo, loop, canPlay, count, position]);
  const scrub = (i: number) => { setPlaying(false); seek(i); };
  const togglePlay = () => {
    if (canPlay && !playing && active === length-1) seek(0);
    if (playing && !hasVideo) setPosition(index);
    setPlaying(!playing);
  };

  useEffect(()=>{
    function keys(e:KeyboardEvent){
      if(!playable || e.defaultPrevented || e.target!==document.body || viewer.current?.closest("[inert]") || document.querySelector('dialog[open],[role="dialog"]'))return;
      if(e.key===" "){e.preventDefault();togglePlay()}
      if(canPlay && (e.key==="ArrowLeft"||e.key==="ArrowRight")){e.preventDefault();step(e.key==="ArrowLeft"?-1:1)}
    }
    document.addEventListener("keydown",keys);
    return ()=>document.removeEventListener("keydown",keys);
  });
  return <>
  {full && <div aria-hidden style={{...slot,visibility:"hidden",pointerEvents:"none"}}/>}
  <div ref={viewer} aria-busy={opening} data-ribbon={showRibbon} className={"study-view" + (full ? " expanded" : "") + (data?.eligible ? " with-ribbon" : "")} data-no-swipe="true">
    <div className="cine-backdrop" aria-hidden/>
    <div className="view-head">
      <h2>Study preview</h2>
      <div className="mode-switch">
        <button aria-pressed={!showRibbon} onClick={() => setRibbon(false)}>2D viewer</button>
        <button disabled={!data?.eligible} aria-pressed={showRibbon} onClick={() => setRibbon(true)}>Cine ribbon</button>
      </div>
    </div>
    <div className="cine-stage" tabIndex={playable ? 0 : -1} role="group"
      aria-label="Study frames. Space plays or pauses. Arrow keys step frames."
      onKeyDown={e => {
        if (!playable) return;
        if (e.key === " ") { e.preventDefault(); togglePlay(); }
        if (canPlay && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
          e.preventDefault();
          step(e.key === "ArrowLeft" ? -1 : 1);
        }
      }}>
      {!data && !hasVideo ? <div className="viewer-status">{status}</div> :
        <div className="cine-screen">
          {videoUrl && !videoFailed && <video ref={video} muted playsInline loop={loop}
            onLoadedMetadata={e => setNativeDuration(e.currentTarget.duration)}
            aria-label="Study video" className="cine-plane cine-video" style={{opacity:hasVideo ? 1 : 0}}
            src={videoUrl} onError={handleMediaError}
            onEnded={() => {
              if (data) { setSourceIndex(data.count-1); setPosition(count-1); }
              setPlaying(false);
            }} />}
          {data && <img draggable={false} alt={`Study frame ${active+1}`} src={frames[index]} className="cine-plane" aria-hidden={hasVideo} style={{visibility:hasVideo ? "hidden" : "visible"}} />}
        </div>}
    </div>
    {data?.eligible && <div className="ribbon-slide" aria-hidden={!showRibbon}>
      <CineRibbon visible={showRibbon} frames={frames} index={index} loop={loop}
      onSeek={scrub} pause={() => setPlaying(false)}
      position={playing ? position : index} playing={playing} />
    </div>}
    <div className="cine-caption">
      <span>{data ? count > 1 ? `${native ? length+" source frames" : count+" sampled frames"} · ${(duration / speed).toFixed(2)} s per loop` : "Single frame" : status}</span>
      {data?.eligible && <span className="cine-hint" aria-hidden={!showRibbon}><Hand/>Drag filmstrip to scrub</span>}
    </div>
    <div className="cine-controls">
      <button className="play-toggle" disabled={!playable} aria-label={playing && playable ? "Pause" : "Play"}
        onClick={togglePlay}>
        {playing && playable ? <Pause fill="currentColor"/> : <Play fill="currentColor"/>}
      </button>
      <button disabled={!canPlay} aria-label="Previous frame" onClick={() => step(-1)}><ChevronLeft /></button>
      <button disabled={!canPlay} aria-label="Next frame" onClick={() => step(1)}><ChevronRight /></button>
      <output>{count ? String(active+1).padStart(2,"0") : "–"} / {length || "–"}</output>
      <input type="range" aria-label="Frame timeline" min="0" max={Math.max(0,length-1)} value={active} disabled={!canPlay}
        style={{backgroundSize: `${100*active / Math.max(1,length-1)}% 100%`}} onChange={e => scrub(+e.target.value)} />
      <select disabled={!playable} aria-label="Playback speed" value={speed} onChange={e => setSpeed(+e.target.value)}>
        {[0.25,0.5,1,1.5,2].map(v => <option key={v} value={v}>{v}×</option>)}
      </select>
      <button disabled={!playable} aria-label="Loop" aria-pressed={loop} onClick={() => setLoop(!loop)}><Repeat /></button>
      <button aria-label={full ? "Exit fullscreen" : "Fullscreen"} onClick={toggleFull}>{full ? <Minimize/> : <Maximize/>}</button>
    </div>
  </div>
  </>;
}
