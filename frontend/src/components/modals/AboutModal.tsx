import React, { useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { X, GraduationCap, Building, FileText, Mail } from "lucide-react";
import { GithubIcon } from "../ui/GithubIcon";
import { GlassCard } from "../ui/GlassCard";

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

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="EchoNet-AI Research Team and VTU Paper"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 14 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            className="pacs-scroll relative w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[rgba(255,255,255,0.14)] bg-[#0B0B12] p-6 sm:p-8 shadow-2xl text-[#F5F5F7]"
          >
            <button
              type="button"
              onClick={onClose}
              className="absolute top-5 right-5 flex size-10 items-center justify-center rounded-xl text-[#A1A1B0] hover:text-white hover:bg-[rgba(255,255,255,0.08)] cursor-pointer transition-colors"
              aria-label="Close Research Team Modal"
            >
              <X className="size-5" />
            </button>

            <div className="flex items-center gap-3 mb-6">
              <div className="flex size-10 items-center justify-center rounded-xl border border-[rgba(134,85,255,0.4)] bg-[rgba(134,85,255,0.1)] text-[#8655FF]">
                <GraduationCap className="size-5" />
              </div>
              <div>
                <span className="font-mono text-[11px] font-medium text-[#8655FF] uppercase tracking-wider">
                  Academic Major Project &amp; Research Attribution
                </span>
                <h3 className="text-[22px] font-medium text-[#F5F5F7]">
                  EchoNet-AI Research Team
                </h3>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
              <GlassCard interactive className="p-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] text-[#8655FF] uppercase tracking-wider">
                      Lead Author &amp; Developer
                    </span>
                    <span className="font-mono text-[11px] text-[#A78BFA]">USN: 2JI23CI016</span>
                  </div>
                  <h4 className="mt-1 text-[16px] font-medium text-[#F5F5F7]">Kartik Raikar</h4>
                  <p className="mt-1 text-[12px] leading-relaxed text-[#A1A1B0]">
                    Dept. of CSE (AI &amp; ML). Designed the 3D-CNN spatiotemporal kinematic model, attention U-Net, and WebGL diagnostic workstation.
                  </p>
                </div>
                <div className="mt-3 pt-2 border-t border-[rgba(255,255,255,0.06)] flex items-center gap-1.5 font-mono text-[11px] text-[#7FD6FF]">
                  <Mail className="size-3 text-[#A1A1B0]" />
                  <a href="mailto:kartikraikar2005@gmail.com" className="hover:underline">
                    kartikraikar2005@gmail.com
                  </a>
                </div>
              </GlassCard>

              <GlassCard interactive className="p-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] text-[#8655FF] uppercase tracking-wider">
                      Co-Author &amp; Research Scholar
                    </span>
                    <span className="font-mono text-[11px] text-[#A78BFA]">USN: 2JI23CI001</span>
                  </div>
                  <h4 className="mt-1 text-[16px] font-medium text-[#F5F5F7]">Abhay Patange</h4>
                  <p className="mt-1 text-[12px] leading-relaxed text-[#A1A1B0]">
                    Dept. of CSE (AI &amp; ML). Implemented DICOM ingestion pipelines, kinematic optical flow tracking, and spatiotemporal QC preprocessing.
                  </p>
                </div>
                <div className="mt-3 pt-2 border-t border-[rgba(255,255,255,0.06)] flex items-center gap-1.5 font-mono text-[11px] text-[#7FD6FF]">
                  <Mail className="size-3 text-[#A1A1B0]" />
                  <a href="mailto:abhay87927@gmail.com" className="hover:underline">
                    abhay87927@gmail.com
                  </a>
                </div>
              </GlassCard>

              <GlassCard interactive className="p-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] text-[#8655FF] uppercase tracking-wider">
                      Co-Author &amp; Research Scholar
                    </span>
                    <span className="font-mono text-[11px] text-[#A78BFA]">USN: 2JI24CI403</span>
                  </div>
                  <h4 className="mt-1 text-[16px] font-medium text-[#F5F5F7]">Chinmayi Magdum</h4>
                  <p className="mt-1 text-[12px] leading-relaxed text-[#A1A1B0]">
                    Dept. of CSE (AI &amp; ML). Conducted CAMUS cross-cohort clinical validation, volume-time curve mathematical integration, and statistical evaluation.
                  </p>
                </div>
                <div className="mt-3 pt-2 border-t border-[rgba(255,255,255,0.06)] flex items-center gap-1.5 font-mono text-[11px] text-[#7FD6FF]">
                  <Mail className="size-3 text-[#A1A1B0]" />
                  <a href="mailto:chinmayimagdum2005@gmail.com" className="hover:underline">
                    chinmayimagdum2005@gmail.com
                  </a>
                </div>
              </GlassCard>

              <GlassCard interactive className="p-4 flex flex-col justify-between">
                <div>
                  <span className="font-mono text-[10px] text-[#4C8DFF] uppercase tracking-wider">
                    Academic Project Guide
                  </span>
                  <h4 className="mt-1 text-[16px] font-medium text-[#F5F5F7]">Dr. Poorna Chandra S</h4>
                  <p className="mt-1 text-[12px] leading-relaxed text-[#A1A1B0]">
                    Associate Professor &amp; Project Guide, Dept. of CSE (AI &amp; ML). Supervised mathematical Simpson consensus, cardiac kinematics formalization, and manuscript drafting.
                  </p>
                </div>
                <div className="mt-3 pt-2 border-t border-[rgba(255,255,255,0.06)] flex items-center gap-1.5 font-mono text-[11px] text-[#7FD6FF]">
                  <Mail className="size-3 text-[#A1A1B0]" />
                  <a href="mailto:drpoornachandra@jainbgm.in" className="hover:underline">
                    drpoornachandra@jainbgm.in
                  </a>
                </div>
              </GlassCard>
            </div>

            <div className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(0,0,0,0.3)] p-4 mb-6">
              <div className="flex items-center gap-2.5 text-[#F5F5F7]">
                <Building className="size-4 text-[#8655FF]" />
                <h5 className="text-[14px] font-medium">
                  Jain College of Engineering, Belagavi – 590014
                </h5>
              </div>
              <p className="mt-1 text-[12px] text-[#A1A1B0]">
                Affiliated to Visvesvaraya Technological University (VTU), Belagavi, Karnataka
              </p>
              <p className="font-mono text-[10px] text-[#A1A1B0]/70 mt-1">
                B.E. Final Year Major Project · Academic Year 2026–2027 · DrillBit Plagiarism Check: 8% (Verified)
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-[rgba(255,255,255,0.08)]">
              <a
                href="/reports/EchoNet_AI_Clean_Technical_Paper.docx"
                download="EchoNet_AI_Clean_Technical_Paper.docx"
                className="flex min-h-10 items-center gap-2 rounded-full border border-[rgba(134,85,255,0.5)] bg-[#8655FF] px-5 py-2 text-[13px] font-medium text-white shadow-lg shadow-violet-500/25 transition-transform hover:scale-105 cursor-pointer"
              >
                <FileText className="size-4" />
                <span>Download Paper (.docx)</span>
              </a>

              <a
                href="/reports/EchoNet_AI_Clean_Technical_Paper.pdf"
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-10 items-center gap-2 rounded-full border border-[rgba(255,255,255,0.18)] bg-[rgba(255,255,255,0.06)] px-4 py-2 text-[13px] text-[#F5F5F7] hover:border-[rgba(255,255,255,0.35)] cursor-pointer"
              >
                <FileText className="size-4 text-[#7FD6FF]" />
                <span>View Formatted PDF</span>
              </a>

              <a
                href="https://github.com/kartik-012/EchoNet_model"
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-10 items-center gap-2 rounded-full border border-[rgba(255,255,255,0.12)] bg-[rgba(255,255,255,0.04)] px-4 py-2 text-[13px] text-[#A1A1B0] hover:border-[rgba(255,255,255,0.25)] hover:text-white cursor-pointer"
              >
                <GithubIcon className="size-4" />
                <span>GitHub</span>
              </a>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
