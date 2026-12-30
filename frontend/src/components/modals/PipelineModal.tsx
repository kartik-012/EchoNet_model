import { publicDemo } from "../../lib/api";
import {Research} from "../screens/Research";
import { notify } from "../Feedback";
import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { X, Video, Cpu, Scan, Activity, CheckCircle2, Copy, Check } from "lucide-react";

interface PipelineModalProps {
  header: React.ReactNode;
  isOpen: boolean;
  onClose: () => void;
}

const PIPELINE_STEPS = [
  {id:1, number:"01", title:"Video sampling", subtitle:"Apical four-chamber video", icon:Video,
    description:"Decode the study and sample 32 frames for the network.", tensorShape:"Input · 1 × 3 × 32 × 112 × 112",
    codeSnippet:"clip = sample_frames(video, 32)  # schematic"},
  {id:2, number:"02", title:"R3D-18", subtitle:"Video regression", icon:Cpu,
    description:"The spatiotemporal network estimates LVEF. Grad-CAM visualizes model activation.", tensorShape:"Output · LVEF (%)",
    codeSnippet:"predicted_ef = r3d18(clip)"},
  {id:3, number:"03", title:publicDemo ? "LVNet-112" : "nnU-Net v2", subtitle:"LV segmentation", icon:Scan,
    description:"When available, the segmentation network returns LV cavity contours for the overlay. Missing contours are not measurements.", tensorShape:"Output · per-frame contours",
    codeSnippet:"contours = extract_contours(segment(frames))"},
  {id:4, number:"04", title:"Auxiliary fusion", subtitle:"Illustrative only", icon:Activity,
    description:"The backend simulates a Simpson value from the R3D-18 estimate. Its weighted hybrid is illustrative, not an independent measurement or the primary prediction.", tensorShape:"70% simulated Simpson + 30% R3D-18",
    codeSnippet:"simpson = round(predicted_ef + sin(predicted_ef * 0.1) * 1.8, 1)\nhybrid = round(0.70 * simpson + 0.30 * predicted_ef, 1)"},
];

export const PipelineModal: React.FC<PipelineModalProps> = ({ isOpen, onClose, header }) => {
  const [activeStepId, setActiveStepId] = useState<number>(1);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = React.useRef<number>();
  useEffect(() => () => clearTimeout(copyTimerRef.current), []);

  const currentStep =
    PIPELINE_STEPS.find((s) => s.id === activeStepId) || PIPELINE_STEPS[0];

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("keydown", handleKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, onClose]);

  const handleCopySnippet = () => {
    navigator.clipboard?.writeText(currentStep.codeSnippet).then(()=>{
    notify("PyTorch kernel copied");
    setCopied(true);
    clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopied(false), 1600);
    }).catch(()=>notify("Clipboard unavailable")) ?? notify("Clipboard unavailable");
  };

  const [details,show]=React.useState(false);
  useEffect(()=>{if(!isOpen)show(false)},[isOpen]);
  if(isOpen&&!details)return <Research header={header} validation={false} close={onClose} details={()=>show(true)}/>;
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="EchoNet-AI Deep Learning Architecture Pipeline"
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
            className="pacs-scroll relative w-full max-w-5xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[rgba(255,255,255,0.14)] bg-[#0B0B12] p-6 sm:p-8 shadow-2xl text-[#F5F5F7]"
          >
            <button
              type="button"
              onClick={onClose}
              className="absolute top-5 right-5 flex size-10 items-center justify-center rounded-xl text-[#A1A1B0] hover:text-white hover:bg-[rgba(255,255,255,0.08)] cursor-pointer transition-colors"
              aria-label="Close Architecture Modal"
            >
              <X className="size-5" />
            </button>

            <div className="flex items-center gap-3 mb-6">
              <div className="flex size-10 items-center justify-center rounded-xl border border-[rgba(134,85,255,0.4)] bg-[rgba(134,85,255,0.1)] text-[#8655FF]">
                <Cpu className="size-5" />
              </div>
              <div>
                <span className="font-mono text-[11px] font-medium text-[#8655FF] uppercase tracking-wider">
                  Neural Processing Specification
                </span>
                <h3 className="text-[22px] font-medium text-[#F5F5F7]">
                  EchoNet-AI Deep Learning Architecture
                </h3>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
              <div className="md:col-span-5 space-y-2.5">
                {PIPELINE_STEPS.map((step) => {
                  const Icon = step.icon;
                  const isActive = step.id === activeStepId;
                  return (
                    <motion.button
                      key={step.id}
                      type="button"
                      whileHover={{ x: 3 }}
                      whileTap={{ scale: 0.985 }}
                      onClick={() => setActiveStepId(step.id)}
                      className={`w-full text-left rounded-xl border p-3.5 cursor-pointer transition-all ${
                        isActive
                          ? "border-[rgba(134,85,255,0.55)] bg-[rgba(134,85,255,0.1)] shadow-[0_0_20px_rgba(134,85,255,0.14)]"
                          : "border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] hover:border-[rgba(255,255,255,0.2)]"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`p-1.5 rounded-lg ${
                              isActive
                                ? "bg-[#8655FF] text-white"
                                : "bg-[rgba(255,255,255,0.04)] text-[#A1A1B0]"
                            }`}
                          >
                            <Icon className="size-4" />
                          </div>
                          <div>
                            <span className="font-mono text-[10px] text-[#8655FF]">
                              STAGE {step.number}
                            </span>
                            <h4 className="text-[14px] font-medium text-[#F5F5F7]">
                              {step.title}
                            </h4>
                          </div>
                        </div>
                        {isActive && <CheckCircle2 className="size-4 text-[#8655FF]" />}
                      </div>
                    </motion.button>
                  );
                })}
              </div>

              <div className="md:col-span-7 rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(0,0,0,0.35)] p-5 flex flex-col justify-between">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[rgba(255,255,255,0.08)]">
                    <div>
                      <span className="font-mono text-[10px] text-[#A78BFA] uppercase">
                        Stage {currentStep.number} Inspector
                      </span>
                      <h4 className="text-[16px] font-medium text-[#F5F5F7]">
                        {currentStep.subtitle}
                      </h4>
                    </div>
                    <span className="rounded-full border border-[rgba(127,214,255,0.3)] bg-[rgba(127,214,255,0.08)] px-2.5 py-0.5 font-mono text-[10px] text-[#7FD6FF]">
                      {currentStep.tensorShape}
                    </span>
                  </div>

                  <p className="mt-3 text-[13px] leading-relaxed text-[#A1A1B0]">
                    {currentStep.description}
                  </p>
                </div>

                <div className="mt-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase text-[#A1A1B0]">
                      PyTorch Kernel Snippet:
                    </span>
                    <button
                      type="button"
                      onClick={handleCopySnippet}
                      className="flex items-center gap-1.5 rounded-md border border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.04)] px-2 py-1 font-mono text-[10px] text-[#A1A1B0] hover:text-white cursor-pointer"
                    >
                      {copied ? (
                        <>
                          <Check className="size-3 text-[#3DDC97]" />
                          <span className="text-[#3DDC97]">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="size-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="mt-1.5 overflow-x-auto rounded-lg border border-[rgba(255,255,255,0.06)] bg-[#050507] p-3.5 font-mono text-[11px] text-[#A78BFA]">
                    <code>{currentStep.codeSnippet}</code>
                  </pre>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
