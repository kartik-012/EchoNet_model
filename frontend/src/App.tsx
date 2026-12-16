import React, { useState, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Navbar, type ScreenId } from "./components/Navbar";
import { StartScreen } from "./components/screens/StartScreen";
import { UploadScreen } from "./components/screens/UploadScreen";
import { ProcessingScreen } from "./components/screens/ProcessingScreen";
import { DashboardScreen } from "./components/screens/DashboardScreen";
import { ValidationModal } from "./components/modals/ValidationModal";
import { PipelineModal } from "./components/modals/PipelineModal";
import { AboutModal } from "./components/modals/AboutModal";
import { CommandPalette } from "./components/modals/CommandPalette";
import { IntroOverlay } from "./components/IntroOverlay";
import { useGestureNavigation } from "./hooks/useGestureNavigation";
import {
  CLINICAL_PRESETS,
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
  const [introActive, setIntroActive] = useState<boolean>(true);
  const [introReplayKey, setIntroReplayKey] = useState<number>(0);
  const [forceReplayIntro, setForceReplayIntro] = useState<boolean>(false);
  const [introProgress, setIntroProgress] = useState<number>(0.0);

  const [currentScreen, setCurrentScreen] = useState<ScreenId>("start");
  const [selectedPreset, setSelectedPreset] = useState<ClinicalPresetId>("normal");
  const [selectedFileName, setSelectedFileName] = useState<string>(
    "Stanford_EchoNet_00124_A4C_Normal.mp4"
  );
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [backendSampleName, setBackendSampleName] = useState<string | null>(null);

  const [analyzedResult, setAnalyzedResult] = useState<StudyResult>(
    CLINICAL_PRESETS.normal
  );
  const [studyHistory, setStudyHistory] = useState<StoredStudySummary[]>(loadInitialHistory);

  const [backendStatus, setBackendStatus] = useState<BackendHealthStatus>({
    checking: true,
    online: false,
  });

  const [isValidationOpen, setIsValidationOpen] = useState<boolean>(false);
  const [isPipelineOpen, setIsPipelineOpen] = useState<boolean>(false);
  const [isAboutOpen, setIsAboutOpen] = useState<boolean>(false);
  const [isPaletteOpen, setIsPaletteOpen] = useState<boolean>(false);

  const refreshBackendStatus = useCallback(async () => {
    setBackendStatus((prev) => ({ ...prev, checking: true }));
    const health = await checkBackendHealth();
    setBackendStatus(health);
  }, []);

  useEffect(() => {
    refreshBackendStatus();
  }, [refreshBackendStatus]);

  const anyModalOpen =
    isValidationOpen || isPipelineOpen || isAboutOpen || isPaletteOpen;

  const handleIntroComplete = useCallback(() => {
    setIntroActive(false);
    setForceReplayIntro(false);
    setIntroProgress(1.0);
  }, []);

  const handleReplayIntro = useCallback(() => {
    setCurrentScreen("start");
    setIntroProgress(0.0);
    setForceReplayIntro(true);
    setIntroReplayKey((k) => k + 1);
    setIntroActive(true);
  }, []);

  const handleStartAnalysis = useCallback(() => {
    setCurrentScreen("upload");
  }, []);

  const handleProceedToProcessing = useCallback(
    (
      presetId: ClinicalPresetId,
      fileName: string,
      file: File | null,
      sampleName: string | null
    ) => {
      setSelectedPreset(presetId);
      setSelectedFileName(fileName);
      setUploadedFile(file);
      setBackendSampleName(sampleName);
      setCurrentScreen("processing");
    },
    []
  );

  const handleInferenceFinished = useCallback((result: StudyResult) => {
    setAnalyzedResult(result);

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

    setStudyHistory((prev) => {
      const updated = [summary, ...prev.filter((p) => p.id !== summary.id)].slice(0, 12);
      try {
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage quota errors
      }
      return updated;
    });

    setCurrentScreen("dashboard");
  }, []);

  const handleNewAnalysis = useCallback(() => {
    setCurrentScreen("upload");
  }, []);

  useGestureNavigation({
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

  const screenTransition = {
    initial: { opacity: 0, y: 10, scale: 0.992 },
    animate: { opacity: 1, y: 0, scale: 1 },
    exit: { opacity: 0, y: -10, scale: 0.992 },
    transition: { duration: 0.28, ease: [0.16, 1, 0.3, 1] as const },
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#050507] text-[#F5F5F7] selection:bg-[#8655FF]/30 selection:text-white">
      {introActive && (
        <IntroOverlay
          key={introReplayKey}
          forceShow={forceReplayIntro}
          onComplete={handleIntroComplete}
          onProgressUpdate={setIntroProgress}
        />
      )}

      <Navbar
        currentScreen={currentScreen}
        onNavigate={(screen) => setCurrentScreen(screen)}
        onOpenValidation={() => setIsValidationOpen(true)}
        onOpenPipeline={() => setIsPipelineOpen(true)}
        onOpenAbout={() => setIsAboutOpen(true)}
        onOpenCommandPalette={() => setIsPaletteOpen(true)}
        onRefreshBackend={refreshBackendStatus}
        backendStatus={backendStatus}
        hasResult={Boolean(analyzedResult)}
      />

      <main className="pt-16 h-screen w-full overflow-hidden">
        <AnimatePresence mode="wait">
          {currentScreen === "start" && (
            <motion.div key="screen-start" {...screenTransition} className="h-full w-full">
              <StartScreen
                onStartAnalysis={handleStartAnalysis}
                onOpenPipeline={() => setIsPipelineOpen(true)}
                onOpenValidation={() => setIsValidationOpen(true)}
                onReplayIntro={handleReplayIntro}
                introProgress={introActive ? introProgress : 1.0}
                introActive={introActive}
              />
            </motion.div>
          )}

          {currentScreen === "upload" && (
            <motion.div key="screen-upload" {...screenTransition} className="h-full w-full">
              <UploadScreen
                onBack={() => setCurrentScreen("start")}
                backendOnline={backendStatus.online}
                onProceedToProcessing={handleProceedToProcessing}
              />
            </motion.div>
          )}

          {currentScreen === "processing" && (
            <motion.div key="screen-processing" {...screenTransition} className="h-full w-full">
              <ProcessingScreen
                presetId={selectedPreset}
                fileName={selectedFileName}
                uploadedFile={uploadedFile}
                backendSampleName={backendSampleName}
                onInferenceFinished={handleInferenceFinished}
              />
            </motion.div>
          )}

          {currentScreen === "dashboard" && (
            <motion.div key="screen-dashboard" {...screenTransition} className="h-full w-full">
              <DashboardScreen
                result={analyzedResult}
                studyHistory={studyHistory}
                onNewAnalysis={handleNewAnalysis}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <ValidationModal
        isOpen={isValidationOpen}
        onClose={() => setIsValidationOpen(false)}
      />

      <PipelineModal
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
          currentScreen === "dashboard" ? () => window.print() : undefined
        }
        hasResult={Boolean(analyzedResult)}
      />
    </div>
  );
};

export default App;
