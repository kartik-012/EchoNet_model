import React, { useState, useEffect, useRef, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Search,
  Sparkles,
  UploadCloud,
  FileCheck2,
  Cpu,
  BarChart2,
  GraduationCap,
  RotateCcw,
  Printer,
  X,
  CornerDownLeft,
} from "lucide-react";
import type { ScreenId } from "../Navbar";

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (screen: ScreenId) => void;
  onOpenPipeline: () => void;
  onOpenValidation: () => void;
  onOpenAbout: () => void;
  onReplayIntro: () => void;
  onPrintReport?: () => void;
  hasResult: boolean;
}

interface CommandItem {
  id: string;
  label: string;
  category: string;
  hotkey: string;
  icon: React.ReactNode;
  disabled?: boolean;
  run: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  onNavigate,
  onOpenPipeline,
  onOpenValidation,
  onOpenAbout,
  onReplayIntro,
  onPrintReport,
  hasResult,
}) => {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const commands: CommandItem[] = useMemo(
    () => [
      {
        id: "nav-start",
        label: "Go to 3D Cardiac Overview",
        category: "Workflow",
        hotkey: "1",
        icon: <Sparkles className="size-4 text-[#8655FF]" />,
        run: () => {
          onNavigate("start");
          onClose();
        },
      },
      {
        id: "nav-upload",
        label: "Go to Echo Upload Studio",
        category: "Workflow",
        hotkey: "2",
        icon: <UploadCloud className="size-4 text-[#7FD6FF]" />,
        run: () => {
          onNavigate("upload");
          onClose();
        },
      },
      {
        id: "nav-dashboard",
        label: "View Clinical Intelligence Report",
        category: "Workflow",
        hotkey: "4",
        disabled: !hasResult,
        icon: <FileCheck2 className="size-4 text-[#3DDC97]" />,
        run: () => {
          if (hasResult) {
            onNavigate("dashboard");
            onClose();
          }
        },
      },
      {
        id: "modal-pipeline",
        label: "Inspect R3D-18 Architecture Pipeline",
        category: "Inspectors",
        hotkey: "A",
        icon: <Cpu className="size-4 text-[#7FD6FF]" />,
        run: () => {
          onClose();
          onOpenPipeline();
        },
      },
      {
        id: "modal-validation",
        label: "View Stanford Validation Benchmarks",
        category: "Inspectors",
        hotkey: "V",
        icon: <BarChart2 className="size-4 text-[#3DDC97]" />,
        run: () => {
          onClose();
          onOpenValidation();
        },
      },
      {
        id: "modal-about",
        label: "Open VTU Paper",
        category: "Documentation",
        hotkey: "T",
        icon: <GraduationCap className="size-4 text-[#A78BFA]" />,
        run: () => {
          onClose();
          onOpenAbout();
        },
      },
      {
        id: "action-replay-intro",
        label: "Replay heart intro",
        category: "Spatial 3D",
        hotkey: "R",
        icon: <RotateCcw className="size-4 text-[#8655FF]" />,
        run: () => {
          onClose();
          onReplayIntro();
        },
      },
      {
        id: "action-print",
        label: "Open PDF export",
        category: "Export",
        hotkey: "P",
        disabled: !onPrintReport || !hasResult,
        icon: <Printer className="size-4 text-[#E8B84A]" />,
        run: () => {
          if (onPrintReport && hasResult) {
            onClose();
            onPrintReport();
          }
        },
      },
    ],
    [
      hasResult,
      onClose,
      onNavigate,
      onOpenAbout,
      onOpenPipeline,
      onOpenValidation,
      onPrintReport,
      onReplayIntro,
    ]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.hotkey.toLowerCase() === q
    );
  }, [commands, query]);

  useEffect(() => {
    if (!isOpen) return;
    setQuery("");
    setSelectedIndex(0);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const timer = setTimeout(() => inputRef.current?.focus(), 40);
    return () => {
      clearTimeout(timer);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!filtered.length) return;
        const step = e.key === "ArrowDown" ? 1 : -1;
        setSelectedIndex((prev) => {
          for (let offset = 1; offset <= filtered.length; offset++) {
            const next = (prev + step * offset + filtered.length) % filtered.length;
            if (!filtered[next].disabled) return next;
          }
          return prev;
        });
      } else if (e.key === "Enter") {
        e.preventDefault();
        const item = filtered[selectedIndex];
        if (item && !item.disabled) {
          item.run();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [filtered, isOpen, onClose, selectedIndex]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="EchoNet-AI Quick Command Palette"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 pt-20 px-4 backdrop-blur-md"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -12 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-[rgba(134,85,255,0.35)] bg-[#0B0B12]/95 shadow-[0_24px_80px_rgba(0,0,0,0.75),0_0_40px_rgba(134,85,255,0.16)] backdrop-blur-2xl"
          >
            {/* Search Bar */}
            <div className="flex items-center gap-3 border-b border-[rgba(255,255,255,0.08)] px-4 py-3.5">
              <Search className="size-4 text-[#8655FF] shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search PACS commands"
                placeholder="Type a command or jump to screen (Upload, Validation, Replay...)"
                className="w-full bg-transparent text-[13px] text-[#F5F5F7] placeholder-[#A1A1B0]/60 focus:outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Command Palette"
                className="rounded-lg p-1.5 text-[#A1A1B0] hover:bg-[rgba(255,255,255,0.08)] hover:text-white cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Command List */}
            <div className="max-h-80 overflow-y-auto p-2 space-y-1">
              {filtered.length === 0 ? (
                <p className="py-8 text-center font-mono text-[12px] text-[#A1A1B0]">
                  No matching clinical actions found.
                </p>
              ) : (
                filtered.map((item, idx) => {
                  const isActive = idx === selectedIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={item.disabled}
                      onMouseEnter={() => setSelectedIndex(idx)}
                      onClick={() => !item.disabled && item.run()}
                      className={`flex min-h-11 w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left transition-all ${
                        item.disabled
                          ? "opacity-40 cursor-not-allowed"
                          : isActive
                          ? "bg-[#8655FF]/20 border border-[#8655FF]/40 text-white cursor-pointer"
                          : "border border-transparent text-[#A1A1B0] hover:bg-[rgba(255,255,255,0.04)] hover:text-[#F5F5F7] cursor-pointer"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex size-8 items-center justify-center rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)]">
                          {item.icon}
                        </div>
                        <div>
                          <p className="text-[13px] font-medium text-[#F5F5F7]">
                            {item.label}
                          </p>
                          <span className="font-mono text-[10px] text-[#A1A1B0] uppercase">
                            {item.category}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {isActive && <CornerDownLeft className="size-3.5 text-[#A78BFA]" />}
                        <kbd className="rounded border border-[rgba(255,255,255,0.12)] bg-[rgba(255,255,255,0.05)] px-1.5 py-0.5 font-mono text-[10px] text-[#A1A1B0]">
                          {item.hotkey}
                        </kbd>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Footer Hints */}
            <div className="flex items-center justify-between border-t border-[rgba(255,255,255,0.08)] bg-[#050507]/80 px-4 py-2 font-mono text-[10px] text-[#A1A1B0]">
              <span>↑↓ Navigate · ↵ Execute · Esc Dismiss</span>
              <span className="text-[#8655FF]">EchoNet PACS Command Bar</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
