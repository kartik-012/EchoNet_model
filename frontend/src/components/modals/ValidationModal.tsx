import React, { useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { X, CheckCircle2, Info, BarChart2 } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
} from "recharts";

interface ValidationModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const BENCHMARK_BAR_DATA = [
  { method: "EchoNet-AI (Ours)", mae: 4.18, color: "#3DDC97" },
  { method: "Human Sonographer", mae: 5.2, color: "#8655FF" },
  { method: "2D Biplane Simpson", mae: 6.8, color: "#7FD6FF" },
  { method: "Single-Frame Baseline", mae: 7.8, color: "#E8B84A" },
];

export const ValidationModal: React.FC<ValidationModalProps> = ({ isOpen, onClose }) => {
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
          aria-label="EchoNet-AI Validation and Model Performance"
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
              aria-label="Close Validation Modal"
            >
              <X className="size-5" />
            </button>

            <div className="flex items-center gap-3 mb-6">
              <div className="flex size-10 items-center justify-center rounded-xl border border-[rgba(134,85,255,0.4)] bg-[rgba(134,85,255,0.1)] text-[#8655FF]">
                <BarChart2 className="size-5" />
              </div>
              <div>
                <span className="font-mono text-[11px] font-medium text-[#8655FF] uppercase tracking-wider">
                  Empirical Peer-Reviewed Benchmarks
                </span>
                <h3 className="text-[22px] font-medium text-[#F5F5F7]">
                  EchoNet-AI Validation &amp; Model Performance
                </h3>
              </div>
            </div>

            {/* 4 Primary KPI Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
              <div className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] p-4">
                <span className="font-mono text-[11px] text-[#A1A1B0] uppercase">Test MAE</span>
                <p className="mt-1 font-mono text-[24px] font-medium text-[#3DDC97]">4.18%</p>
                <p className="text-[11px] text-[#A1A1B0]">95% CI: 3.89–4.47</p>
              </div>

              <div className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] p-4">
                <span className="font-mono text-[11px] text-[#A1A1B0] uppercase">Correlation (R²)</span>
                <p className="mt-1 font-mono text-[24px] font-medium text-[#8655FF]">0.785</p>
                <p className="text-[11px] text-[#A1A1B0]">Pearson r = 0.886</p>
              </div>

              <div className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] p-4">
                <span className="font-mono text-[11px] text-[#A1A1B0] uppercase">Cavity Dice</span>
                <p className="mt-1 font-mono text-[24px] font-medium text-[#7FD6FF]">92.56%</p>
                <p className="text-[11px] text-[#A1A1B0]">nnU-Net v2 Mask</p>
              </div>

              <div className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] p-4">
                <span className="font-mono text-[11px] text-[#A1A1B0] uppercase">Dataset Volume</span>
                <p className="mt-1 font-mono text-[24px] font-medium text-[#E8B84A]">10,030</p>
                <p className="text-[11px] text-[#A1A1B0]">Stanford Videos</p>
              </div>
            </div>

            {/* Interactive Recharts MAE Comparison Chart */}
            <div className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(0,0,0,0.3)] p-4 mb-5">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[13px] font-medium text-[#F5F5F7]">
                  Mean Absolute Error Comparison (% Points — Lower is Better)
                </span>
                <span className="font-mono text-[10px] text-[#3DDC97]">1,275 Held-Out Test Cases</span>
              </div>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={BENCHMARK_BAR_DATA} margin={{ top: 5, right: 16, left: -16, bottom: 0 }}>
                    <XAxis
                      dataKey="method"
                      stroke="#525266"
                      tickLine={false}
                      tick={{ fill: "#A1A1B0", fontSize: 11, fontFamily: "Geist" }}
                    />
                    <YAxis
                      stroke="#525266"
                      tickLine={false}
                      tick={{ fill: "#A1A1B0", fontSize: 10, fontFamily: "Geist Mono" }}
                      unit="%"
                    />
                    <Tooltip
                      cursor={{ fill: "rgba(255,255,255,0.04)" }}
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const d = payload[0].payload;
                          return (
                            <div className="rounded-lg border border-[rgba(255,255,255,0.14)] bg-[#0B0B12] px-3 py-2 font-mono text-[11px] shadow-xl">
                              <p className="text-[#F5F5F7]">{d.method}</p>
                              <p style={{ color: d.color }} className="font-medium">
                                MAE: {d.mae}%
                              </p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar dataKey="mae" radius={[6, 6, 0, 0]}>
                      {BENCHMARK_BAR_DATA.map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Head-to-Head Table */}
            <div className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(0,0,0,0.3)] p-4 mb-5 overflow-x-auto">
              <div className="flex flex-wrap items-center justify-between pb-3 border-b border-[rgba(255,255,255,0.08)] gap-2">
                <span className="text-[14px] font-medium text-[#F5F5F7]">
                  Clinical Comparison: EchoNet-AI vs. Human Sonographers
                </span>
                <span className="flex items-center gap-1 font-mono text-[11px] text-[#3DDC97]">
                  <CheckCircle2 className="size-3.5" />
                  <span>Statistically Non-Inferior</span>
                </span>
              </div>

              <table className="w-full mt-3 text-left font-mono text-[12px]">
                <thead>
                  <tr className="text-[#A1A1B0] text-[10px] uppercase tracking-wider border-b border-[rgba(255,255,255,0.06)]">
                    <th className="py-2.5 px-3">Evaluation Metric</th>
                    <th className="py-2.5 px-3 text-[#8655FF]">EchoNet-AI (Ours)</th>
                    <th className="py-2.5 px-3 text-white">Human Sonographer</th>
                    <th className="py-2.5 px-3 text-[#A1A1B0]">Standard 2D Biplane</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[rgba(255,255,255,0.04)]">
                  <tr>
                    <td className="py-2.5 px-3 font-sans text-[#A1A1B0]">Mean Absolute Error (MAE)</td>
                    <td className="py-2.5 px-3 text-[#3DDC97] font-medium">4.18%</td>
                    <td className="py-2.5 px-3">5.20%</td>
                    <td className="py-2.5 px-3 text-[#A1A1B0]">6.80%</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-sans text-[#A1A1B0]">Inter-Observer Variability</td>
                    <td className="py-2.5 px-3 text-[#8655FF] font-medium">0.0% (Deterministic)</td>
                    <td className="py-2.5 px-3">8.1% – 12.6%</td>
                    <td className="py-2.5 px-3 text-[#A1A1B0]">11.4%</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-sans text-[#A1A1B0]">Inference Time per Study</td>
                    <td className="py-2.5 px-3 text-[#7FD6FF] font-medium">120 ms (GPU)</td>
                    <td className="py-2.5 px-3">12 – 18 minutes</td>
                    <td className="py-2.5 px-3 text-[#A1A1B0]">15 minutes</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-sans text-[#A1A1B0]">Correlation (R²)</td>
                    <td className="py-2.5 px-3 text-[#8655FF] font-medium">0.785</td>
                    <td className="py-2.5 px-3">0.740</td>
                    <td className="py-2.5 px-3 text-[#A1A1B0]">0.650</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="rounded-xl border border-[rgba(232,184,74,0.3)] bg-[rgba(232,184,74,0.05)] p-4 flex items-start gap-3">
              <Info className="size-5 text-[#E8B84A] shrink-0 mt-0.5" />
              <div className="text-[13px] leading-relaxed text-[#A1A1B0]">
                <strong className="text-[#E8B84A]">CAMUS External Cohort Finding (MAE 11.90%): </strong>
                Testing blindly on 50 CAMUS patients without fine-tuning produced a domain shift (MAE 11.90%), reflecting ultrasound vendor beamforming variations. Reported transparently for scientific rigor.
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
