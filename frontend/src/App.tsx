import { Recovery, useDialogFocus } from "./components/Recovery";
import { Cpu, BarChart2 } from "lucide-react";
import "./workflow-motion.css";
import "./premium.css";
import { useScreenSlide } from "./hooks/useScreenSlide";
import { Feedback } from "./components/Feedback";
import React, { useState, useCallback, useEffect } from "react";
import { Atmosphere } from "./components/screens/Atmosphere";
import { MotionConfig } from "motion/react";
import { useReducedMotion } from "./hooks/useReducedMotion";
import { Navbar, ResearchTabs, type ScreenId } from "./components/Navbar";
import { StartScreen } from "./components/screens/StartScreen";
import { UploadScreen, warmReferenceStudies } from "./components/screens/UploadScreen";
import { ProcessingScreen } from "./components/screens/ProcessingScreen";
const loadDashboard = () => import("./components/screens/ReportWorkspace");
const DashboardScreen = React.lazy(()=>loadDashboard().then(m=>({default:m.DashboardScreen})));
const ValidationModal = React.lazy(()=>import("./components/modals/ValidationModal").then(m=>({default:m.ValidationModal})));
import { PipelineModal } from "./components/modals/PipelineModal";
import { AboutModal } from "./components/modals/AboutModal";
import { CommandPalette } from "./components/modals/CommandPalette";
import { IntroOverlay } from "./components/IntroOverlay";
import { useGestureNavigation } from "./hooks/useGestureNavigation";
import {
  checkBackendHealth,
  type BackendHealthStatus,
  type ClinicalPresetId,
  type StoredStudySummary,
  type StudyResult,
} from "./lib/api";

const HISTORY_STORAGE_KEY = "echonet_study_history_v1";

function loadInitialHistory(): StoredStudySummary[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const App: React.FC = () => {
  useDialogFocus();
  const [introActive, setIntroActive] = useState(() => { try { return !sessionStorage.getItem("echo.intro") } catch { return true } });
  const [introReplayKey, setIntroReplayKey] = useState<number>(0);
  const [introProgress, setIntroProgress] = useState<number>(0.0);

  const [{ currentScreen, previousScreen }, setRoute] = useState<{
    currentScreen: ScreenId; previousScreen: ScreenId | null;
  }>({ currentScreen: "start", previousScreen: null });
  const [processingFrames,setProcessingFrames]=useState<string[]>([]);
  const reportAvailable=React.useRef(false);
  const [recent,setRecent] = useState<StudyResult[]>([]);
  const [reportVisited, setReportVisited] = useState(false);
  const [studySession, setStudySession] = useState(0);
  const setCurrentScreen = useCallback((next: ScreenId) => {
    const navigate = () => setRoute(route => route.currentScreen === next ? route : {
      currentScreen: next, previousScreen: route.currentScreen,
    });
    if (next === "dashboard" && !reportAvailable.current) next="upload";
    if (next === "dashboard") {
      // Keep the current panels visible while the first lazy report loads.
      React.startTransition(() => {
        setReportVisited(true);
        navigate();
      });
    } else {
      if (next === "upload") setStudySession(id => id || 1);
      navigate();
    }
  }, []);
  // Prepare the study shell while idle, before the first navigation gesture.
  useEffect(() => {
    if (studySession || introActive) return;
    const warm = () => React.startTransition(() => setStudySession(id => id || 1));
    if (!window.requestIdleCallback) {
      const timer = window.setTimeout(warm, 220);
      return () => clearTimeout(timer);
    }
    const id = window.requestIdleCallback(warm, { timeout: 500 });
    return () => window.cancelIdleCallback(id);
  }, [introActive, studySession]);
  const [reportReady, setReportReady] = useState(false);
  const researchHeader = (validation:boolean) => {
    const leave = () => {setIsPipelineOpen(false);setIsValidationOpen(false)};
    return <header>
      <strong><svg viewBox="0 0 56 36" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M1 20H10L14 15L20 26L27 2L33 33L39 14L43 20H55"/></svg>EchoNet-AI</strong>
      <ResearchTabs mainPill={highlightRef} currentScreen={currentScreen} hasResult={reportAvailable.current}
        onNavigate={screen => {leave(); setCurrentScreen(screen)}}/>
      <section className="workflow-actions">
       <button aria-pressed={!validation} onClick={()=>{setIsValidationOpen(false);setIsPipelineOpen(true)}}><Cpu/>Architecture</button>
       <button aria-pressed={validation} onClick={()=>{setIsPipelineOpen(false);setIsValidationOpen(true)}}><BarChart2/>Validation</button>
       <button aria-label="Back" title="Back (Esc)" onClick={leave}>×</button>
      </section>
    </header>
  };
  const fromInference = reportReady && currentScreen === "dashboard";
  useEffect(() => {
    if (currentScreen !== "dashboard") setReportReady(false);
    if (currentScreen === "upload" || currentScreen === "processing") void loadDashboard().catch(() => {});
  }, [currentScreen]);
  const [selectedPreset, setSelectedPreset] = useState<ClinicalPresetId>("normal");
  const [selectedFileName, setSelectedFileName] = useState<string>(
    "Stanford_EchoNet_00124_A4C_Normal.mp4"
  );
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [backendSampleName, setBackendSampleName] = useState<string | null>(null);

  const [analyzedResult, setAnalyzedResult] = useState<StudyResult>();
  const [prepared, setPrepared] = useState<StudyResult>();
  const withFps = React.useMemo(() => {
    const cache = new WeakMap<StudyResult, StudyResult>();
    return (result: StudyResult) => {
      let prepared = cache.get(result);
      if (!prepared) {
        prepared = { ...result, sourceFps: sourceFps.current };
        cache.set(result, prepared);
      }
      return prepared;
    };
  }, []);
  const prepareReport = useCallback((result: StudyResult) => {
    React.startTransition(() => setPrepared(withFps(result)));
  }, []);
  const staged = currentScreen === "processing" ? prepared : undefined;
  const report = staged ?? (reportVisited ? analyzedResult : undefined);
  useEffect(() => {
    if (currentScreen !== "processing") setPrepared(undefined);
  }, [currentScreen]);
  const [studyHistory, setStudyHistory] = useState<StoredStudySummary[]>(loadInitialHistory);

  const [backendStatus, setBackendStatus] = useState<BackendHealthStatus>({
    checking: true,
    online: false,
  });

  const [isValidationOpen, setIsValidationOpen] = useState<boolean>(false);
  const [validationVisited, setValidationVisited] = useState<boolean>(false);
  useEffect(() => {
    if (isValidationOpen) setValidationVisited(true);
  }, [isValidationOpen]);
  const [isPipelineOpen, setIsPipelineOpen] = useState<boolean>(false);
  const [isAboutOpen, setIsAboutOpen] = useState<boolean>(false);
  const [isPaletteOpen, setIsPaletteOpen] = useState<boolean>(false);

  const refreshBackendStatus = useCallback(async () => {
    setBackendStatus((prev) => ({ ...prev, checking: true }));
    const start = performance.now();
    const health = await checkBackendHealth();
    setBackendStatus({...health, latency: Math.round(performance.now()-start)});
    if (health.online) warmReferenceStudies();
  }, []);

  useEffect(() => {
    refreshBackendStatus();
    const id = setInterval(() => { if (!document.hidden) refreshBackendStatus() }, 60000);
    return () => clearInterval(id);
  }, [refreshBackendStatus]);

  const anyModalOpen =
    isValidationOpen || isPipelineOpen || isAboutOpen || isPaletteOpen;

  const handleIntroComplete = useCallback(() => {
    try { sessionStorage.setItem("echo.intro", "1"); } catch { /* private storage */ }
    setIntroActive(false);
    setIntroProgress(1.0);
  }, []);

  const handleReplayIntro = useCallback(() => {
    setCurrentScreen("start");
    setIntroProgress(0.0);
    setIntroReplayKey((k) => k + 1);
    setIntroActive(true);
  }, []);

  const handleStartAnalysis = useCallback(() => {
    setCurrentScreen("upload");
  }, []);

  const sourceFps = React.useRef<number | undefined>(undefined);
  const handleProceedToProcessing = useCallback(
    (
      presetId: ClinicalPresetId,
      fileName: string,
      file: File | null,
      sampleName: string | null, frames:string[], fps?:number | null
    ) => {
      sourceFps.current = fps && fps > 0 ? fps : undefined;
      setProcessingFrames(frames);
      setSelectedPreset(presetId);
      setSelectedFileName(fileName);
      setUploadedFile(file);
      setBackendSampleName(sampleName);
      setCurrentScreen("processing");
    },
    []
  );

  const handleInferenceFinished = useCallback((result: StudyResult) => {
    result = withFps(result);
    reportAvailable.current=true;

    // Persist compact clinical telemetry summary for side-by-side comparison
    const summary: StoredStudySummary = {
      id: result.id,
      patientHash: result.patientHash,
      timestamp: result.timestamp,
      sourceMode: result.sourceMode,
      lvef: result.lvef,
      edv: result.edv,
      esv: result.esv,
      strokeVolume: result.strokeVolume,
      cardiacOutput: result.cardiacOutput,
      category: result.category,
      categoryLabel: result.categoryLabel,
      volumeCurve: result.volumeCurve,
    };

    React.startTransition(() => {
      setAnalyzedResult(result);
      setRecent(old => [result, ...old].slice(0, 5));
      setStudyHistory((prev) => {
        const updated = [summary, ...prev.filter((p) => p.id !== summary.id)].slice(0, 12);
        try {
          localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // Ignore storage quota errors
        }
        return updated;
      });
      setReportReady(true);
      setCurrentScreen("dashboard");
    });
  }, []);

  const handleNewAnalysis = useCallback(() => {
    reportAvailable.current=false;
    setProcessingFrames([]);
    setStudySession(id => id + 1);
    setUploadedFile(null);
    setBackendSampleName(null);
    setSelectedFileName("");
    setCurrentScreen("upload");
  }, []);

  const [exportRequest, requestExport] = useState(0);
  const openExport = reportAvailable.current ? () => {
    requestExport(n => n + 1);
    setCurrentScreen("dashboard");
  } : undefined;
  useGestureNavigation({
    shortcuts: { a: () => setIsPipelineOpen(true), v: () => setIsValidationOpen(true),
      t: () => setIsAboutOpen(true), r: handleReplayIntro, p: openExport },
    disabled: introActive || anyModalOpen || currentScreen === "processing",
    onToggleCommandPalette: () => setIsPaletteOpen((o) => !o),
    onSelectScreenIndex: (index) => {
      const order: ScreenId[] = ["start", "upload", "processing", "dashboard"];
      const target = order[index];
      if (!target) return;
      if (target === "processing" && currentScreen !== "processing") return;
      setCurrentScreen(target);
    },
    onSwipeLeft: () => {
      if (currentScreen === "start") setCurrentScreen("upload");
      else if (currentScreen === "upload") setCurrentScreen("dashboard");
    },
    onSwipeRight: () => {
      if (currentScreen === "dashboard") setCurrentScreen("upload");
      else if (currentScreen === "upload") setCurrentScreen("start");
    },
  });


  const reducedMotion = useReducedMotion();
  const { stage, heartOffscreen, highlightRef } = useScreenSlide(currentScreen, reducedMotion);
  const loadingReport = <div role="status" className="m-auto">Loading workstation…</div>;

  return (
    <MotionConfig reducedMotion={reducedMotion?"always":"never"}>
    <div className="relative h-screen w-screen overflow-hidden bg-[#050507] text-[#F5F5F7] selection:bg-[#8655FF]/30 selection:text-white">
      {introActive && (
        <IntroOverlay
          key={introReplayKey}
          onComplete={handleIntroComplete}
          onProgressUpdate={setIntroProgress}
        />
      )}

      <Feedback/>
      <Navbar
        highlightRef={highlightRef}
        currentScreen={currentScreen}
        onNavigate={(screen) => setCurrentScreen(screen)}
        onOpenValidation={() => setIsValidationOpen(true)}
        onOpenPipeline={() => setIsPipelineOpen(true)}
        onOpenAbout={() => setIsAboutOpen(true)}
        onOpenCommandPalette={() => setIsPaletteOpen(true)}
        onRefreshBackend={refreshBackendStatus}
        backendStatus={backendStatus}
        hasResult={reportAvailable.current}
      />

      <main ref={stage} className="workflow-stage relative isolate grid grid-cols-1 grid-rows-1 pt-16 h-screen w-full overflow-hidden">
        {currentScreen !== "start" && (
          <div className="workflow-ambient no-print" aria-hidden>
            <Atmosphere />
          </div>
        )}
        <React.Suspense fallback={loadingReport}>
          {/* Keep one scene and simulation clock alive. Hidden screens skip WebGL draws. */}
            <div key="screen-start"
              data-panel="start" aria-hidden={currentScreen !== "start"}
              className="screen-overview h-full w-full col-start-1 row-start-1 min-w-0 min-h-0">
              <StartScreen
                offscreen={heartOffscreen || isPipelineOpen || isValidationOpen}
                onStartAnalysis={handleStartAnalysis}
                onOpenPipeline={() => setIsPipelineOpen(true)}
                onOpenValidation={() => setIsValidationOpen(true)}
                onReplayIntro={handleReplayIntro}
                introProgress={introActive ? introProgress : 1.0}
                introActive={introActive}
              />
            </div>

          {/* Only a confirmed New Analysis replaces the mounted study and its playback clock. */}
          {studySession > 0 && (
            <div key="screen-upload"
              data-panel="upload" aria-hidden={currentScreen !== "upload"}
              data-return-study={currentScreen === "upload" && previousScreen === "processing" || undefined}
              className="screen-study h-full w-full col-start-1 row-start-1 min-w-0 min-h-0">
              <UploadScreen
                key={studySession}
                visible={currentScreen === "upload"}
                leaving={currentScreen === "processing"}
                onProceedToProcessing={handleProceedToProcessing}
              />
            </div>
          )}

          {studySession > 0 && (
              <ProcessingScreen key="screen-processing" frames={processingFrames}
                active={currentScreen==="processing"}
                presetId={selectedPreset}
                fileName={selectedFileName}
                uploadedFile={uploadedFile}
                backendSampleName={backendSampleName}
                onBack={handleStartAnalysis}
                onPrepared={prepareReport} onInferenceFinished={handleInferenceFinished}
              />
          )}

          {report && (
            <div key="screen-dashboard" data-panel="dashboard" data-preparing={staged ? "" : undefined} ref={panel => { if (panel) panel.inert = currentScreen !== "dashboard"; }} aria-hidden={currentScreen !== "dashboard"}
              data-report-arrival={fromInference || undefined}
              className="h-full w-full col-start-1 row-start-1 min-w-0 min-h-0">
              <Recovery label="Report" key={report.id}><DashboardScreen exportRequest={exportRequest} active={currentScreen === "dashboard"}
                result={report} recent={recent} studyHistory={studyHistory} onNewAnalysis={handleNewAnalysis} /></Recovery>
            </div>
          )}
        </React.Suspense>
      </main>

      {validationVisited && (
        <React.Suspense fallback={isValidationOpen ? <div role="status" className="fixed inset-0 z-30 grid place-items-center bg-black/60 backdrop-blur-sm">Loading benchmarks…</div> : null}>
          <ValidationModal header={researchHeader(true)}
            isOpen={isValidationOpen}
            onClose={() => setIsValidationOpen(false)}
          />
        </React.Suspense>
      )}

      <PipelineModal header={researchHeader(false)}
        isOpen={isPipelineOpen}
        onClose={() => setIsPipelineOpen(false)}
      />

      <AboutModal isOpen={isAboutOpen} onClose={() => setIsAboutOpen(false)} />

      <CommandPalette
        isOpen={isPaletteOpen}
        onClose={() => setIsPaletteOpen(false)}
        onNavigate={(screen) => setCurrentScreen(screen)}
        onOpenPipeline={() => setIsPipelineOpen(true)}
        onOpenValidation={() => setIsValidationOpen(true)}
        onOpenAbout={() => setIsAboutOpen(true)}
        onReplayIntro={handleReplayIntro}
        onPrintReport={
          openExport
        }
        hasResult={reportAvailable.current}
      />
    </div>
    </MotionConfig>
  );
};

export default App;
