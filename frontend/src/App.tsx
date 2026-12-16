import React, { useState, useCallback } from "react";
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
  type ClinicalPresetId,
  type StudyResult,
} from "./lib/api";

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
  const [analyzedResult, setAnalyzedResult] = useState<StudyResult>(
    CLINICAL_PRESETS.normal
  );

  const [isValidationOpen, setIsValidationOpen] = useState<boolean>(false);
  const [isPipelineOpen, setIsPipelineOpen] = useState<boolean>(false);
  const [isAboutOpen, setIsAboutOpen] = useState<boolean>(false);
  const [isPaletteOpen, setIsPaletteOpen] = useState<boolean>(false);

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
    (presetId: ClinicalPresetId, fileName: string) => {
      setSelectedPreset(presetId);
      setSelectedFileName(fileName);
      setCurrentScreen("processing");
    },
    []
  );

  const handleInferenceFinished = useCallback((result: StudyResult) => {
    setAnalyzedResult(result);
    setCurrentScreen("dashboard");
  }, []);

  const handleNewAnalysis = useCallback(() => {
    setCurrentScreen("upload");
  }, []);

  // Swipe & Keyboard Gesture Controls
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
      {/* 3D Acoustic Singularity Intro Overlay (synced live to 3D ParticleHeart) */}
      {introActive && (
        <IntroOverlay
          key={introReplayKey}
          forceShow={forceReplayIntro}
          onComplete={handleIntroComplete}
          onProgressUpdate={setIntroProgress}
        />
      )}

      {/* Fixed Navigation Bar */}
      <Navbar
        currentScreen={currentScreen}
        onNavigate={(screen) => setCurrentScreen(screen)}
        onOpenValidation={() => setIsValidationOpen(true)}
        onOpenPipeline={() => setIsPipelineOpen(true)}
        onOpenAbout={() => setIsAboutOpen(true)}
        onOpenCommandPalette={() => setIsPaletteOpen(true)}
        hasResult={Boolean(analyzedResult)}
      />

      {/* Fluid Spatial Screen Router */}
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
                onProceedToProcessing={handleProceedToProcessing}
              />
            </motion.div>
          )}

          {currentScreen === "processing" && (
            <motion.div key="screen-processing" {...screenTransition} className="h-full w-full">
              <ProcessingScreen
                presetId={selectedPreset}
                fileName={selectedFileName}
                onInferenceFinished={handleInferenceFinished}
              />
            </motion.div>
          )}

          {currentScreen === "dashboard" && (
            <motion.div key="screen-dashboard" {...screenTransition} className="h-full w-full">
              <DashboardScreen
                result={analyzedResult}
                onNewAnalysis={handleNewAnalysis}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Modals & Quick Command Palette */}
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
