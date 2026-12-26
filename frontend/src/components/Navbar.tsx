import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  LayoutGrid, CloudUpload, Activity, FileChartColumn,
  BarChart2,
  Cpu,
  GraduationCap,
  Menu,
  X,
  Command,
} from "lucide-react";
import { useStepHighlight } from "../hooks/useScreenSlide";
import { useReducedMotion } from "../hooks/useReducedMotion";

import type { BackendHealthStatus } from "../lib/api";

export type ScreenId = "start" | "upload" | "processing" | "dashboard";

interface NavbarProps {
  highlightRef: React.Ref<HTMLSpanElement>;
  currentScreen: ScreenId;
  onNavigate: (screen: ScreenId) => void;
  onOpenValidation: () => void;
  onOpenPipeline: () => void;
  onOpenAbout: () => void;
  onOpenCommandPalette?: () => void;
  onRefreshBackend?: () => void;
  backendStatus?: BackendHealthStatus;
  hasResult?: boolean;
}

const workflowSteps = [
  { id: "start", title: "Overview", Icon: LayoutGrid },
  { id: "upload", title: "Upload", Icon: CloudUpload },
  { id: "processing", title: "Processing", Icon: Activity },
  { id: "dashboard", title: "Report", Icon: FileChartColumn },
] as const;

type TabsProps = Pick<NavbarProps, "currentScreen" | "hasResult" | "onNavigate" | "highlightRef">;
function available(id: ScreenId, current: ScreenId, hasResult = true) {
  if (id === "dashboard") return hasResult;
  return id !== "processing" || current === "processing";
}

function WorkflowTabs({currentScreen, hasResult, onNavigate, highlightRef}: TabsProps) {
  return (
    <nav className="workflow-tabs" aria-label="Diagnostic Workflow Steps">
      <span ref={highlightRef} aria-hidden="true"/>
      {workflowSteps.map(({id, title, Icon}) => (
        <button key={id} type="button" aria-current={currentScreen === id ? "step" : undefined}
          disabled={!available(id, currentScreen, hasResult)} onClick={() => onNavigate(id)}>
          <Icon aria-hidden="true" strokeWidth={1.8}/><span>{title}</span>
        </button>
      ))}
    </nav>
  );
}

// Research dialogs live in the browser top layer and need their own highlight.
export function ResearchTabs({mainPill, ...props}: Omit<TabsProps, "highlightRef"> & {
  mainPill: React.RefObject<HTMLSpanElement | null>;
}) {
  const {highlightRef, align} = useStepHighlight(useReducedMotion());
  React.useLayoutEffect(() => { align(); }, [props.currentScreen]);
  const navigate = (screen: ScreenId) => {
    // Hand the visible hover position back to the page before the dialog closes.
    const from = highlightRef.current;
    const to = mainPill.current;
    if (from && to && screen !== props.currentScreen) {
      to.style.transitionDuration = "0ms";
      to.style.translate = getComputedStyle(from).translate;
      void getComputedStyle(to).translate;
    }
    props.onNavigate(screen);
  };
  return <WorkflowTabs {...props} onNavigate={navigate} highlightRef={highlightRef}/>;
}

export const Navbar: React.FC<NavbarProps> = ({
  highlightRef,
  currentScreen,
  onNavigate,
  onOpenValidation,
  onOpenPipeline,
  onOpenAbout,
  onOpenCommandPalette,
  onRefreshBackend,
  backendStatus,
  hasResult = true,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const drawer = React.useRef<HTMLDialogElement>(null);
  React.useLayoutEffect(() => {
    const el = drawer.current;
    if (!mobileMenuOpen || !el) return;
    el.showModal();
    return () => el.close();
  }, [mobileMenuOpen]);
  const health = <button className="live-health" data-online={backendStatus?.online}
    onClick={onRefreshBackend} title="Refresh backend status">
    <i/>{backendStatus?.online ? "Online " + (backendStatus.device || "").toUpperCase() + " · " + backendStatus.latency + " ms" :
      backendStatus?.checking ? "Connecting…" : "Offline · Retry"}
  </button>;
  return (
    <header data-hero className="echo-header no-print fixed top-0 left-0 right-0 z-40 h-16 border-b border-[rgba(255,255,255,0.08)] bg-[#050507]/90 backdrop-blur-[24px]">
      <div className="mx-auto flex h-full max-w-[1720px] items-center justify-between px-4 sm:px-6 lg:px-8">
        <details className="hero-brand" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))e.currentTarget.open=false}} onKeyDown={e=>{if(e.key==="Escape")e.currentTarget.open=false}}>
          <summary title="Project and system menu"><svg viewBox="0 0 56 36" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M1 20H10L14 15L20 26L27 2L33 33L39 14L43 20H55"/></svg>EchoNet-AI</summary>
          <div onClick={e=>{const parent=e.currentTarget.closest("details");if(parent)parent.open=false}}>
            <button onClick={()=>onNavigate("start")}>Overview</button>
            <button onClick={onRefreshBackend}>Refresh backend · {backendStatus?.online?backendStatus.device?.toUpperCase():"Offline"}</button>
            <button onClick={onOpenAbout}>VTU Paper</button>
            <a href="https://github.com/kartik-012/EchoNet_model" target="_blank" rel="noreferrer">GitHub source</a>
            <button onClick={()=>onNavigate("upload")}>Analyze Echo</button>
          </div>
        </details>
        <WorkflowTabs {...{highlightRef, currentScreen, hasResult, onNavigate}} />
        <div className="workflow-actions">
          <button type="button" onClick={onOpenPipeline}><Cpu/>Architecture</button>
          <button type="button" onClick={onOpenValidation}><BarChart2/>Validation</button>
          <button type="button" onClick={onOpenAbout}><GraduationCap/>VTU Paper</button>
          {health}
          {onOpenCommandPalette && (
            <button type="button" onClick={onOpenCommandPalette}
              aria-label="Open Quick Command Palette (Ctrl+K)" title="Command Palette (Ctrl+K)">
              <Command />
            </button>
          )}
        </div>

        {/* Mobile Controls */}
        <div className="flex xl:hidden items-center gap-2">
          {onOpenCommandPalette && (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              aria-label="Quick Commands"
              className="flex size-10 items-center justify-center rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] text-[#A1A1B0]"
            >
              <Command className="size-4 text-[#71deff]" />
            </button>
          )}
          {currentScreen !== "upload" && currentScreen !== "processing" && (
            <button
              type="button"
              onClick={() => onNavigate("upload")}
              className="min-h-10 rounded-full bg-[#1765ce] px-3.5 text-[12px] font-medium text-white active:scale-95 transition-transform"
            >
              Analyze
            </button>
          )}
          <button
            type="button"
            aria-label={mobileMenuOpen ? "Close Navigation Menu" : "Open Navigation Menu"}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="flex size-10 items-center justify-center rounded-lg text-[#A1A1B0] hover:text-white active:scale-95"
          >
            {mobileMenuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

      {/* Animated Mobile Menu Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <dialog ref={drawer} className="nav-sheet" aria-label="Navigation"
            onCancel={() => setMobileMenuOpen(false)}
            onClick={e => {if (e.target === e.currentTarget) setMobileMenuOpen(false)}}>
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="border-b border-[rgba(255,255,255,0.08)] bg-[#071423]/98 backdrop-blur-2xl p-4 xl:hidden shadow-2xl space-y-3"
          >
            <div className="flex justify-between">{health}<button aria-label="Close menu" onClick={() => setMobileMenuOpen(false)}><X/></button></div>
            <div className="space-y-1">
              <span className="font-mono text-[10px] text-[#A1A1B0] uppercase px-2">
                Navigation
              </span>
              {workflowSteps.map((step) => (
                <button
                  type="button"
                  key={step.id}
                  aria-current={currentScreen === step.id ? "step" : undefined}
                  disabled={!available(step.id, currentScreen, hasResult)}
                  onClick={() => {
                    onNavigate(step.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex min-h-11 w-full items-center justify-between rounded-xl px-3 py-2 text-[13px] transition-colors ${
                    currentScreen === step.id
                      ? "bg-[#47cfff]/10 text-[#91eaff] font-semibold"
                      : "text-[#bdcde0] disabled:text-[#8193aa] enabled:hover:bg-white/5"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <step.Icon className="size-4" />{step.title}
                  </span>
                  {currentScreen === step.id && (
                    <span className="size-1.5 rounded-full bg-[#69e1ff]" />
                  )}
                </button>
              ))}
            </div>

            <div className="border-t border-[rgba(255,255,255,0.08)] pt-2 space-y-1">
              <span className="font-mono text-[10px] text-[#A1A1B0] uppercase px-2">
                Documentation
              </span>
              <button
                type="button"
                onClick={() => {
                  onOpenPipeline();
                  setMobileMenuOpen(false);
                }}
                className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 py-2 text-[13px] text-[#A1A1B0] hover:bg-[rgba(255,255,255,0.04)]"
              >
                <Cpu className="size-4 text-[#7FD6FF]" />
                <span>R3D-18 Architecture Pipeline</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenValidation();
                  setMobileMenuOpen(false);
                }}
                className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 py-2 text-[13px] text-[#A1A1B0] hover:bg-[rgba(255,255,255,0.04)]"
              >
                <BarChart2 className="size-4 text-[#3DDC97]" />
                <span>Validation & Benchmarks</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenAbout();
                  setMobileMenuOpen(false);
                }}
                className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 py-2 text-[13px] text-[#A1A1B0] hover:bg-[rgba(255,255,255,0.04)]"
              >
                <GraduationCap className="size-4 text-[#A78BFA]" />
                <span>VTU Paper & Author</span>
              </button>
            </div>
          </motion.div></dialog>
        )}
      </AnimatePresence>
    </header>
  );
};
