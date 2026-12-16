import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Activity,
  BarChart2,
  Cpu,
  GraduationCap,
  ChevronRight,
  Menu,
  X,
  ArrowRight,
  Command,
} from "lucide-react";
import { GithubIcon } from "./ui/GithubIcon";

import type { BackendHealthStatus } from "../lib/api";

export type ScreenId = "start" | "upload" | "processing" | "dashboard";

interface NavbarProps {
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

export const Navbar: React.FC<NavbarProps> = ({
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

  const workflowSteps: { id: ScreenId; number: string; title: string }[] = [
    { id: "start", number: "1", title: "Overview" },
    { id: "upload", number: "2", title: "Upload" },
    { id: "processing", number: "3", title: "Processing" },
    { id: "dashboard", number: "4", title: "Clinical Report" },
  ];

  const getStepStatus = (stepId: ScreenId) => {
    const order: ScreenId[] = ["start", "upload", "processing", "dashboard"];
    const currentIndex = order.indexOf(currentScreen);
    const stepIndex = order.indexOf(stepId);

    if (currentScreen === stepId) return "active";
    if (stepIndex < currentIndex) return "completed";
    return "upcoming";
  };

  return (
    <header className="no-print fixed top-0 left-0 right-0 z-40 h-16 border-b border-[rgba(255,255,255,0.08)] bg-[#050507]/90 backdrop-blur-[24px]">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate("start")}
          className="group flex items-center gap-2.5 text-left transition-transform hover:scale-[1.01] active:scale-[0.98] cursor-pointer"
        >
          <div className="relative flex size-9 items-center justify-center rounded-xl border border-[rgba(134,85,255,0.35)] bg-[rgba(134,85,255,0.1)] shadow-[0_0_16px_rgba(134,85,255,0.2)] transition-transform group-hover:scale-105">
            <Activity className="size-4 text-[#8655FF]" />
            <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-[#3DDC97]" />
          </div>
          <div className="flex flex-col">
            <span className="text-[15px] font-medium tracking-tight text-[#F5F5F7]">
              EchoNet-AI
            </span>
            <span className="font-mono text-[9px] tracking-wider text-[#A1A1B0] uppercase">
              Cardiac DL Platform
            </span>
          </div>
        </button>

        {/* Center 4-Step Clinical Breadcrumb Stepper with Sliding Spring Pill */}
        <nav
          aria-label="Diagnostic Workflow Steps"
          className="hidden md:flex items-center gap-1 rounded-full border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] px-2.5 py-1.5 backdrop-blur-md"
        >
          {workflowSteps.map((step, idx) => {
            const status = getStepStatus(step.id);
            const isClickable =
              step.id === "start" ||
              step.id === "upload" ||
              (step.id === "dashboard" && hasResult) ||
              (step.id === "processing" && currentScreen === "processing");

            return (
              <React.Fragment key={step.id}>
                <button
                  type="button"
                  disabled={!isClickable}
                  aria-current={status === "active" ? "step" : undefined}
                  onClick={() => isClickable && onNavigate(step.id)}
                  className={`relative flex items-center gap-2 rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${
                    status === "active"
                      ? "text-white"
                      : status === "completed"
                      ? "text-[#A78BFA] hover:text-white cursor-pointer"
                      : "text-[#A1A1B0]/60 cursor-not-allowed"
                  }`}
                >
                  {status === "active" && (
                    <motion.span
                      layoutId="nav-active-step"
                      transition={{ type: "spring", stiffness: 360, damping: 30 }}
                      className="absolute inset-0 rounded-full border border-[#8655FF]/50 bg-[#8655FF]/20 shadow-[0_0_14px_rgba(134,85,255,0.3)]"
                    />
                  )}
                  <span
                    className={`relative z-10 flex size-4 items-center justify-center rounded-full font-mono text-[10px] ${
                      status === "active"
                        ? "bg-[#8655FF] text-white"
                        : status === "completed"
                        ? "bg-[#8655FF]/20 text-[#A78BFA]"
                        : "bg-[rgba(255,255,255,0.05)] text-[#A1A1B0]/60"
                    }`}
                  >
                    {step.number}
                  </span>
                  <span className="relative z-10">{step.title}</span>
                </button>
                {idx < workflowSteps.length - 1 && (
                  <ChevronRight className="size-3 text-[rgba(255,255,255,0.2)]" />
                )}
              </React.Fragment>
            );
          })}
        </nav>

        {/* Right Action Suite */}
        <div className="hidden lg:flex items-center gap-2">
          {backendStatus && (
            <button
              type="button"
              onClick={onRefreshBackend}
              title={
                backendStatus.online
                  ? `FastAPI Backend Live (${backendStatus.device?.toUpperCase() || "CUDA"}) — Click to refresh`
                  : "Offline Demo Simulation — Start FastAPI on :8000 for live R3D-18 inference"
              }
              className={`flex h-9 items-center gap-1.5 rounded-full border px-2.5 font-mono text-[10px] uppercase tracking-wider transition-all active:scale-95 cursor-pointer ${
                backendStatus.online
                  ? "border-[rgba(61,220,151,0.35)] bg-[rgba(61,220,151,0.08)] text-[#3DDC97]"
                  : "border-[rgba(232,184,74,0.3)] bg-[rgba(232,184,74,0.06)] text-[#E8B84A]"
              }`}
            >
              <span
                className={`size-1.5 rounded-full ${
                  backendStatus.checking
                    ? "bg-[#7FD6FF] animate-ping"
                    : backendStatus.online
                    ? "bg-[#3DDC97] animate-pulse"
                    : "bg-[#E8B84A]"
                }`}
              />
              <span>
                {backendStatus.checking
                  ? "PROBE..."
                  : backendStatus.online
                  ? `${(backendStatus.device || "CUDA").toUpperCase()} LIVE`
                  : "DEMO MODE"}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenPipeline}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] px-3 text-[12px] text-[#A1A1B0] transition-all hover:border-[rgba(255,255,255,0.22)] hover:text-[#F5F5F7] active:scale-95 cursor-pointer"
          >
            <Cpu className="size-3.5 text-[#7FD6FF]" />
            <span>Architecture</span>
          </button>

          <button
            type="button"
            onClick={onOpenValidation}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] px-3 text-[12px] text-[#A1A1B0] transition-all hover:border-[rgba(255,255,255,0.22)] hover:text-[#F5F5F7] active:scale-95 cursor-pointer"
          >
            <BarChart2 className="size-3.5 text-[#3DDC97]" />
            <span>Validation</span>
          </button>

          <button
            type="button"
            onClick={onOpenAbout}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] px-3 text-[12px] text-[#A1A1B0] transition-all hover:border-[rgba(255,255,255,0.22)] hover:text-[#F5F5F7] active:scale-95 cursor-pointer"
          >
            <GraduationCap className="size-3.5 text-[#A78BFA]" />
            <span>VTU Paper</span>
          </button>

          {onOpenCommandPalette && (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              aria-label="Open Quick Command Palette (Ctrl+K)"
              title="Command Palette (Ctrl+K)"
              className="flex h-9 items-center gap-1.5 rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] px-2.5 font-mono text-[11px] text-[#A1A1B0] transition-all hover:border-[#8655FF]/50 hover:text-[#F5F5F7] active:scale-95 cursor-pointer"
            >
              <Command className="size-3 text-[#8655FF]" />
              <span>K</span>
            </button>
          )}

          <a
            href="https://github.com/kartik-012/EchoNet_model"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="View EchoNet-AI Source on GitHub"
            className="flex size-9 items-center justify-center rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] text-[#A1A1B0] transition-all hover:border-[rgba(255,255,255,0.22)] hover:text-[#F5F5F7] active:scale-95"
          >
            <GithubIcon className="size-4" />
          </a>

          {currentScreen !== "upload" && currentScreen !== "processing" && (
            <button
              type="button"
              onClick={() => onNavigate("upload")}
              className="flex h-9 items-center gap-2 rounded-full border border-[rgba(134,85,255,0.5)] bg-[rgba(134,85,255,0.16)] px-3.5 text-[12px] font-medium text-[#F5F5F7] shadow-[0_0_16px_rgba(134,85,255,0.22)] transition-all hover:bg-[#8655FF] hover:shadow-[0_0_24px_rgba(134,85,255,0.45)] active:scale-95 cursor-pointer"
            >
              <span>Analyze Echo</span>
              <ArrowRight className="size-3.5" />
            </button>
          )}
        </div>

        {/* Mobile Controls */}
        <div className="flex md:hidden items-center gap-2">
          {onOpenCommandPalette && (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              aria-label="Quick Commands"
              className="flex size-10 items-center justify-center rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] text-[#A1A1B0]"
            >
              <Command className="size-4 text-[#8655FF]" />
            </button>
          )}
          {currentScreen !== "upload" && currentScreen !== "processing" && (
            <button
              type="button"
              onClick={() => onNavigate("upload")}
              className="min-h-10 rounded-full bg-[#8655FF] px-3.5 text-[12px] font-medium text-white active:scale-95 transition-transform"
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
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="border-b border-[rgba(255,255,255,0.08)] bg-[#0B0B12]/98 backdrop-blur-2xl p-4 md:hidden shadow-2xl space-y-3"
          >
            <div className="space-y-1">
              <span className="font-mono text-[10px] text-[#A1A1B0] uppercase px-2">
                Navigation
              </span>
              {workflowSteps.map((step) => (
                <button
                  type="button"
                  key={step.id}
                  onClick={() => {
                    onNavigate(step.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex min-h-11 w-full items-center justify-between rounded-xl px-3 py-2 text-[13px] transition-colors ${
                    currentScreen === step.id
                      ? "bg-[#8655FF]/20 text-white font-medium border border-[#8655FF]/30"
                      : "text-[#A1A1B0] hover:bg-[rgba(255,255,255,0.04)]"
                  }`}
                >
                  <span>
                    {step.number}. {step.title}
                  </span>
                  {currentScreen === step.id && (
                    <span className="size-1.5 rounded-full bg-[#8655FF]" />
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
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};
