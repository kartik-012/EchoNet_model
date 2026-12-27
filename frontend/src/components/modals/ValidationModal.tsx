import { reportedMae } from "../../lib/benchmark";
import {Research} from "../screens/Research";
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
  header: React.ReactNode;
  isOpen: boolean;
  onClose: () => void;
}

// Keep project reporting separate from the measured cohort comparison.
const BENCHMARK_BAR_DATA = [
  { method: "EchoNet subset", mae: 5.03, color: "#7FD6FF" },
  { method: "CAMUS", mae: 16.58, color: "#3DDC97" },
];

export const ValidationModal: React.FC<ValidationModalProps> = ({ isOpen, onClose, header }) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  const [details,show]=React.useState(false);
  useEffect(()=>{if(!isOpen)show(false)},[isOpen]);
  if(isOpen&&!details)return <Research header={header} validation={true} close={onClose} details={()=>show(true)}/>;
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
                  Reported project MAE: {reportedMae.toFixed(2)} pp
                </span>
                <h3 className="text-[22px] font-medium text-[#F5F5F7]">
                  EchoNet-AI Validation &amp; Model Performance
                </h3>
              </div>
            </div>

            {/* 4 Primary KPI Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
              {BENCHMARK_BAR_DATA.map((row,i) => <div key={row.method} className="rounded-xl border border-white/10 p-4 col-span-2">
                <span>{row.method} · {i ? 50 : 128} cases</span>
                <p style={{color: row.color}} className="text-2xl">{row.mae} pp MAE</p>
              </div>)}
            </div>

            {/* Interactive Recharts MAE Comparison Chart */}
            <div className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(0,0,0,0.3)] p-4 mb-5">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[13px] font-medium text-[#F5F5F7]">
                  Mean Absolute Error Comparison (% Points — Lower is Better)
                </span>
                <span className="font-mono text-[10px] text-[#3DDC97]">Separate cohorts</span>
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
                      unit=" pp"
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
                                MAE: {d.mae} pp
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
            <p className="text-sm text-slate-300">Mean absolute error in LVEF percentage points from public/reports/test-subset.json and reports/camus_validation_results.csv. The cohorts are separate. Neither error is a confidence interval for an individual study.</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
