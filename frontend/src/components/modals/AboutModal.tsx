import React, { useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { X, GraduationCap, Download, ExternalLink, FileText } from "lucide-react";

const PAPER_PDF_URL = "/reports/EchoNet_AI_Publication_Ready_Paper.pdf";
const PAPER_FILENAME = "EchoNet_AI_Publication_Ready_Paper.pdf";

interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AboutModal: React.FC<AboutModalProps> = ({ isOpen, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="EchoNet-AI VTU Publication Paper"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/82 backdrop-blur-md"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 12 }}
            transition={{ type: "spring", stiffness: 340, damping: 30 }}
            className="relative flex flex-col w-full max-w-6xl h-[91vh] overflow-hidden rounded-2xl border border-[rgba(255,255,255,0.14)] bg-[#070B13] shadow-2xl text-[#F5F5F7]"
          >
            {/* Top Viewer Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-[rgba(255,255,255,0.1)] bg-[#0A101C] shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[rgba(56,189,248,0.35)] bg-[rgba(56,189,248,0.1)] text-[#38BDF8]">
                  <GraduationCap className="size-5" />
                </div>
                <div className="min-w-0">
                  <span className="block font-mono text-[10.5px] font-medium text-[#38BDF8] uppercase tracking-wider">
                    VTU Publication Paper · 7 Pages · PDF Preview
                  </span>
                  <h3 className="truncate text-[15px] sm:text-[17px] font-medium text-[#F5F5F7]">
                    EchoNet-AI: Automated Cardiac Ejection Fraction Estimation Using Deep Learning
                  </h3>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={PAPER_PDF_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-9 items-center gap-1.5 rounded-lg border border-[rgba(255,255,255,0.14)] bg-[rgba(255,255,255,0.05)] px-3 py-1.5 text-[12.5px] font-medium text-[#E2E8F0] hover:bg-[rgba(255,255,255,0.1)] hover:border-[rgba(255,255,255,0.28)] transition-colors cursor-pointer"
                >
                  <ExternalLink className="size-3.5 text-[#38BDF8]" />
                  <span className="hidden sm:inline">Open Full</span>
                </a>

                <a
                  href={PAPER_PDF_URL}
                  download={PAPER_FILENAME}
                  className="flex min-h-9 items-center gap-1.5 rounded-lg bg-[#0EA5E9] hover:bg-[#38BDF8] px-3.5 py-1.5 text-[12.5px] font-semibold text-[#06101F] transition-colors cursor-pointer"
                >
                  <Download className="size-3.5" />
                  <span>Download PDF</span>
                </a>

                <button
                  type="button"
                  onClick={onClose}
                  className="flex size-9 items-center justify-center rounded-lg border border-[rgba(255,255,255,0.1)] text-[#A1A1B0] hover:text-white hover:bg-[rgba(255,255,255,0.08)] cursor-pointer transition-colors"
                  aria-label="Close VTU Paper Viewer"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>

            {/* Embedded PDF Document Viewport */}
            <div className="relative flex-1 min-h-0 bg-[#141821]">
              <object
                data={`${PAPER_PDF_URL}#view=FitH&toolbar=1&navpanes=0`}
                type="application/pdf"
                aria-label="EchoNet-AI Publication Ready Paper PDF"
                className="block h-full w-full"
              >
                <div className="flex h-full w-full flex-col items-center justify-center gap-4 p-8 text-center">
                  <div className="flex size-14 items-center justify-center rounded-2xl border border-[rgba(56,189,248,0.3)] bg-[rgba(56,189,248,0.1)] text-[#38BDF8]">
                    <FileText className="size-7" />
                  </div>
                  <div className="max-w-md space-y-1.5">
                    <h4 className="text-[17px] font-medium text-[#F5F5F7]">
                      Inline PDF preview is not supported in this browser
                    </h4>
                    <p className="text-[13px] text-[#94A3B8]">
                      Open or download the formatted publication manuscript directly using the buttons below.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                    <a
                      href={PAPER_PDF_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-10 items-center gap-2 rounded-lg border border-[rgba(255,255,255,0.18)] bg-[rgba(255,255,255,0.06)] px-4 py-2 text-[13px] font-medium text-white hover:bg-[rgba(255,255,255,0.12)]"
                    >
                      <ExternalLink className="size-4 text-[#38BDF8]" />
                      <span>Open Paper in New Tab</span>
                    </a>
                    <a
                      href={PAPER_PDF_URL}
                      download={PAPER_FILENAME}
                      className="flex min-h-10 items-center gap-2 rounded-lg bg-[#0EA5E9] hover:bg-[#38BDF8] px-4 py-2 text-[13px] font-semibold text-[#06101F]"
                    >
                      <Download className="size-4" />
                      <span>Download PDF</span>
                    </a>
                  </div>
                </div>
              </object>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
