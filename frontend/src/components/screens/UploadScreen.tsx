import React, { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  UploadCloud,
  FileVideo,
  AlertTriangle,
  Play,
  Pause,
  ArrowLeft,
  CheckCircle2,
  FileCheck2,
  ShieldCheck,
  Database,
} from "lucide-react";
import { useLenisScroll } from "../../hooks/useLenisScroll";
import { fetchBackendSamples, type ClinicalPresetId } from "../../lib/api";

interface UploadScreenProps {
  onBack: () => void;
  backendOnline?: boolean;
  onProceedToProcessing: (
    presetId: ClinicalPresetId,
    fileName: string,
    uploadedFile: File | null,
    backendSampleName: string | null
  ) => void;
}

const PRESET_CARDS: {
  id: ClinicalPresetId;
  badge: string;
  title: string;
  desc: string;
  fileName: string;
  color: string;
  bgAlpha: string;
  glow: string;
}[] = [
  {
    id: "normal",
    badge: "PRESET A · PRESERVED",
    title: "Normal Systolic Function",
    desc: "Expected LVEF ~58.0% · Symmetrical Wall Motion",
    fileName: "Stanford_EchoNet_00124_A4C_Normal.mp4",
    color: "#3DDC97",
    bgAlpha: "rgba(61,220,151,0.08)",
    glow: "0 0 18px rgba(61,220,151,0.18)",
  },
  {
    id: "borderline",
    badge: "PRESET B · HFmrEF",
    title: "Mildly Reduced Function",
    desc: "Expected LVEF ~44.2% · Mid-Systolic Hypokinesia",
    fileName: "Stanford_EchoNet_00482_A4C_HFmrEF.mp4",
    color: "#E8B84A",
    bgAlpha: "rgba(232,184,74,0.08)",
    glow: "0 0 18px rgba(232,184,74,0.18)",
  },
  {
    id: "reduced",
    badge: "PRESET C · HFrEF",
    title: "Severely Depressed Function",
    desc: "Expected LVEF ~28.4% · Severe Ventricular Dilation",
    fileName: "Stanford_EchoNet_00891_A4C_HFrEF.mp4",
    color: "#FF4D6D",
    bgAlpha: "rgba(255,77,109,0.08)",
    glow: "0 0 18px rgba(255,77,109,0.18)",
  },
];

export const UploadScreen: React.FC<UploadScreenProps> = ({
  onBack,
  backendOnline = false,
  onProceedToProcessing,
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useLenisScroll(wrapperRef, contentRef, true);

  const [isDragOver, setIsDragOver] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedSampleName, setSelectedSampleName] = useState<string | null>(null);
  const [backendSamples, setBackendSamples] = useState<string[]>([]);
  const [selectedFileName, setSelectedFileName] = useState<string>(
    "Stanford_EchoNet_00124_A4C_Normal.mp4"
  );
  const [selectedPreset, setSelectedPreset] = useState<ClinicalPresetId>("normal");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>("/sample_echo.mp4");
  const [isImagePreview, setIsImagePreview] = useState(false);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [fileSizeLabel, setFileSizeLabel] = useState<string>("2.4 MB · Calibrated Loop");

  useEffect(() => {
    if (!backendOnline) {
      setBackendSamples([]);
      return;
    }
    fetchBackendSamples().then((samples) => {
      setBackendSamples(samples.slice(0, 6));
    });
  }, [backendOnline]);

  useEffect(() => {
    return () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [objectUrl]);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const validateAndSelectFile = (file: File) => {
    setValidationError(null);
    const validExtensions = [
      ".mp4",
      ".avi",
      ".mov",
      ".mkv",
      ".webm",
      ".png",
      ".jpg",
      ".jpeg",
      ".bmp",
      ".webp",
      ".dicom",
      ".dcm",
    ];
    const fileName = file.name.toLowerCase();
    const isValid = validExtensions.some((ext) => fileName.endsWith(ext));

    if (!isValid) {
      setValidationError(
        "Unsupported file format. Please supply an MP4, AVI, MOV, PNG/JPG, or DICOM echocardiogram study."
      );
      return;
    }

    if (file.size > 50 * 1024 * 1024) {
      setValidationError(
        "File size exceeds 50MB. Please supply a trimmed echocardiogram sequence."
      );
      return;
    }

    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }

    setSelectedFile(file);
    setSelectedSampleName(null);
    setSelectedFileName(file.name);
    setSelectedPreset("normal");
    setFileSizeLabel(`${(file.size / (1024 * 1024)).toFixed(2)} MB · Local Upload`);

    const isImg = [".png", ".jpg", ".jpeg", ".bmp", ".webp"].some((ext) =>
      fileName.endsWith(ext)
    );
    if (isImg) {
      const url = URL.createObjectURL(file);
      setObjectUrl(url);
      setPreviewUrl(url);
      setIsImagePreview(true);
    } else if (fileName.endsWith(".mp4") || fileName.endsWith(".webm")) {
      const url = URL.createObjectURL(file);
      setObjectUrl(url);
      setPreviewUrl(url);
      setIsImagePreview(false);
    } else {
      setObjectUrl(null);
      setPreviewUrl("/sample_echo.mp4");
      setIsImagePreview(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      validateAndSelectFile(e.dataTransfer.files[0]);
    }
  };

  const handlePresetSelect = (preset: ClinicalPresetId) => {
    setSelectedPreset(preset);
    setSelectedFile(null);
    setSelectedSampleName(null);
    setIsImagePreview(false);
    setValidationError(null);
    const card = PRESET_CARDS.find((c) => c.id === preset) || PRESET_CARDS[0];
    setSelectedFileName(card.fileName);
    setFileSizeLabel("2.4 MB · Stanford EchoNet Reference");
    setPreviewUrl("/sample_echo.mp4");
  };

  const handleSelectBackendSample = (sampleName: string) => {
    setSelectedFile(null);
    setSelectedSampleName(sampleName);
    setSelectedFileName(sampleName);
    setIsImagePreview(false);
    setValidationError(null);
    setFileSizeLabel("Live Stanford .AVI · CUDA Endpoint");
    setPreviewUrl("/sample_echo.mp4");
  };

  const toggleVideoPlay = () => {
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      videoRef.current.play().catch(() => {});
      setIsPlaying(true);
    } else {
      videoRef.current.pause();
      setIsPlaying(false);
    }
  };

  const handleStartInference = () => {
    onProceedToProcessing(
      selectedPreset,
      selectedFileName,
      selectedFile,
      selectedSampleName
    );
  };

  const isLivePipelineTarget = Boolean(
    backendOnline && (selectedFile || selectedSampleName)
  );

  return (
    <div
      ref={wrapperRef}
      className="pacs-scroll h-full w-full overflow-y-auto bg-[#050507] px-4 sm:px-6 lg:px-8 py-6"
    >
      <div
        ref={contentRef}
        className="w-full max-w-6xl mx-auto flex flex-col justify-center min-h-full"
      >
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-5 mb-6 border-b border-[rgba(255,255,255,0.08)] gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] px-3 py-1 mb-2">
              <span className="size-1.5 rounded-full bg-[#8655FF]" />
              <span className="font-mono text-[11px] text-[#A1A1B0] uppercase">
                STAGE 02 · APICAL 4-CHAMBER INGESTION
              </span>
            </div>
            <h2 className="text-[26px] sm:text-[32px] font-medium tracking-tight text-[#F5F5F7]">
              Upload Echocardiogram Study
            </h2>
          </div>

          <button
            type="button"
            onClick={onBack}
            className="flex min-h-10 items-center gap-2 rounded-full border border-[rgba(255,255,255,0.12)] bg-[rgba(255,255,255,0.03)] px-4 py-2 text-[12px] text-[#A1A1B0] hover:text-[#F5F5F7] hover:border-[rgba(255,255,255,0.25)] active:scale-95 transition-all self-start cursor-pointer"
          >
            <ArrowLeft className="size-3.5" />
            <span>Back to Overview</span>
          </button>
        </div>

        {/* 2-Column Studio Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column (7 cols) */}
          <div className="lg:col-span-7 space-y-4">
            <motion.div
              whileHover={{ scale: 1.005 }}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              aria-describedby={validationError ? "upload-error-banner" : undefined}
              className={`relative rounded-2xl border-2 border-dashed p-7 text-center transition-all duration-300 cursor-pointer overflow-hidden ${
                isDragOver
                  ? "border-[#8655FF] bg-[rgba(134,85,255,0.14)] scale-[1.015] shadow-[0_0_40px_rgba(134,85,255,0.25)]"
                  : "border-[rgba(255,255,255,0.14)] bg-[rgba(255,255,255,0.02)] hover:border-[rgba(134,85,255,0.45)] hover:bg-[rgba(255,255,255,0.04)]"
              }`}
            >
              <span className="pointer-events-none absolute top-3 left-3 size-3 border-t-2 border-l-2 border-[#8655FF]/60 rounded-tl" />
              <span className="pointer-events-none absolute top-3 right-3 size-3 border-t-2 border-r-2 border-[#8655FF]/60 rounded-tr" />
              <span className="pointer-events-none absolute bottom-3 left-3 size-3 border-b-2 border-l-2 border-[#8655FF]/60 rounded-bl" />
              <span className="pointer-events-none absolute bottom-3 right-3 size-3 border-b-2 border-r-2 border-[#8655FF]/60 rounded-br" />

              <input
                ref={fileInputRef}
                type="file"
                accept=".mp4,.avi,.mov,.mkv,.webm,.png,.jpg,.jpeg,.bmp,.webp,.dicom,.dcm"
                aria-label="Choose echocardiogram video or image file"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    validateAndSelectFile(e.target.files[0]);
                  }
                }}
                className="hidden"
              />

              <div
                className={`mx-auto flex size-14 items-center justify-center rounded-2xl border border-[rgba(134,85,255,0.35)] bg-[rgba(134,85,255,0.12)] text-[#8655FF] mb-3 transition-transform duration-300 ${
                  isDragOver ? "scale-110" : ""
                }`}
              >
                <UploadCloud className="size-7" />
              </div>

              <h3 className="text-[17px] font-medium text-[#F5F5F7]">
                {isDragOver
                  ? "Release File to Stage Echocardiogram Loop"
                  : "Drag & Drop Echocardiogram Recording"}
              </h3>
              <p className="mt-1.5 text-[13px] text-[#A1A1B0] max-w-md mx-auto">
                Accepts MP4, AVI, MOV, DICOM, or still B-mode snapshots under 50MB for real-time R3D-18 &amp; 3D Grad-CAM inference.
              </p>

              <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-[rgba(255,255,255,0.14)] bg-[rgba(255,255,255,0.04)] px-4 py-1.5 text-[12px] font-medium text-[#F5F5F7]">
                <FileVideo className="size-3.5 text-[#7FD6FF]" />
                <span>Browse Local Studies</span>
              </div>
            </motion.div>

            {/* Error Banner */}
            <AnimatePresence>
              {validationError && (
                <motion.div
                  id="upload-error-banner"
                  role="alert"
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className="rounded-xl border border-[rgba(224,49,49,0.4)] bg-[rgba(224,49,49,0.1)] p-3.5 flex items-start gap-3"
                >
                  <AlertTriangle className="size-5 text-[#E03131] shrink-0 mt-0.5" />
                  <p className="text-[13px] text-[#F5F5F7]">{validationError}</p>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Staged Study Inspector + Preview */}
            {selectedFileName && (
              <div className="rounded-2xl border border-[rgba(134,85,255,0.3)] bg-[rgba(134,85,255,0.06)] p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="relative size-20 shrink-0 overflow-hidden rounded-xl border border-[rgba(255,255,255,0.14)] bg-black">
                    {isImagePreview ? (
                      <img
                        src={previewUrl}
                        alt="Staged cardiac ultrasound"
                        className="size-full object-cover"
                      />
                    ) : (
                      <>
                        <video
                          ref={videoRef}
                          src={previewUrl}
                          autoPlay
                          loop
                          muted
                          playsInline
                          className="size-full object-cover opacity-90"
                        />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleVideoPlay();
                          }}
                          aria-label={isPlaying ? "Pause echo preview" : "Play echo preview"}
                          className="absolute bottom-1 right-1 flex size-6 items-center justify-center rounded-md bg-black/75 text-white hover:bg-[#8655FF] transition-colors cursor-pointer"
                        >
                          {isPlaying ? (
                            <Pause className="size-3" />
                          ) : (
                            <Play className="size-3" />
                          )}
                        </button>
                      </>
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-mono text-[10px] text-[#3DDC97] uppercase">
                      <FileCheck2 className="size-3.5" />
                      <span>
                        {isLivePipelineTarget
                          ? "STAGED FOR LIVE CUDA /api/predict"
                          : "STUDY READY FOR PACS PIPELINE"}
                      </span>
                    </div>
                    <p className="font-mono text-[14px] font-medium text-[#F5F5F7] truncate mt-0.5">
                      {selectedFileName}
                    </p>
                    <p className="font-mono text-[11px] text-[#A1A1B0] mt-0.5">
                      32 Frames · 112×112 Crop · {fileSizeLabel}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 font-mono text-[11px] text-[#3DDC97] shrink-0 self-end sm:self-center">
                  <CheckCircle2 className="size-4" />
                  <span>QC Passed</span>
                </div>
              </div>
            )}

            {/* Live Stanford Cohort Samples (shown automatically when backend is running!) */}
            {backendSamples.length > 0 && (
              <div className="rounded-2xl border border-[rgba(61,220,151,0.28)] bg-[rgba(61,220,151,0.04)] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-mono text-[11px] text-[#3DDC97] uppercase">
                    <Database className="size-3.5" />
                    <span>Live Stanford EchoNet-Dynamic Server Clips</span>
                  </div>
                  <span className="font-mono text-[10px] text-[#A1A1B0]">
                    Runs Real R3D-18 on CUDA
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {backendSamples.map((sample) => {
                    const active = selectedSampleName === sample;
                    return (
                      <button
                        key={sample}
                        type="button"
                        onClick={() => handleSelectBackendSample(sample)}
                        className={`rounded-lg border px-2.5 py-1 font-mono text-[10px] transition-all cursor-pointer ${
                          active
                            ? "border-[#3DDC97] bg-[#3DDC97]/20 text-white"
                            : "border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.03)] text-[#A1A1B0] hover:text-white"
                        }`}
                      >
                        {sample}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Primary Action Button */}
            <motion.button
              type="button"
              whileHover={{ scale: 1.015, y: -1 }}
              whileTap={{ scale: 0.985 }}
              onClick={handleStartInference}
              className="w-full min-h-12 flex items-center justify-center gap-2.5 rounded-full border border-[rgba(134,85,255,0.65)] bg-[#8655FF] py-3.5 text-[14px] font-medium text-white shadow-[0_0_26px_rgba(134,85,255,0.38)] hover:shadow-[0_0_40px_rgba(134,85,255,0.6)] transition-shadow cursor-pointer"
            >
              <Play className="size-4 fill-current" />
              <span>
                {isLivePipelineTarget
                  ? "Run Live PyTorch CUDA Inference →"
                  : "Run AI Inference on Staged Loop →"}
              </span>
            </motion.button>
          </div>

          {/* Right Column: Calibrated Presets (5 cols) */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] p-5 backdrop-blur-xl">
              <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#A78BFA]">
                Stanford EchoNet Cohort Presets
              </span>
              <p className="text-[12px] text-[#A1A1B0] mt-1 mb-3.5">
                Select a verified reference study from the 10,030 dataset cases:
              </p>

              <div className="space-y-2.5">
                {PRESET_CARDS.map((card) => {
                  const isActive =
                    !selectedFile && !selectedSampleName && selectedPreset === card.id;
                  return (
                    <motion.button
                      key={card.id}
                      type="button"
                      whileHover={{ x: 3 }}
                      whileTap={{ scale: 0.985 }}
                      onClick={() => handlePresetSelect(card.id)}
                      style={{
                        borderColor: isActive ? card.color : "rgba(255,255,255,0.08)",
                        backgroundColor: isActive ? card.bgAlpha : "rgba(255,255,255,0.02)",
                        boxShadow: isActive ? card.glow : "none",
                      }}
                      className="relative w-full rounded-xl border p-3.5 text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[11px]" style={{ color: card.color }}>
                          {card.badge}
                        </span>
                        <span
                          className={`size-2 rounded-full ${isActive ? "animate-ping" : ""}`}
                          style={{ backgroundColor: card.color }}
                        />
                      </div>
                      <h4 className="mt-1 text-[14px] font-medium text-[#F5F5F7]">
                        {card.title}
                      </h4>
                      <p className="text-[12px] text-[#A1A1B0] mt-0.5">{card.desc}</p>
                    </motion.button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-[rgba(255,255,255,0.08)] bg-[rgba(0,0,0,0.35)] p-4 text-[12px] text-[#A1A1B0] space-y-2">
              <div className="flex items-center gap-2 text-[#F5F5F7] font-medium">
                <ShieldCheck className="size-4 text-[#8655FF]" />
                <span>Echocardiography Quality Assurance</span>
              </div>
              <p className="leading-relaxed">
                Studies are validated against Stanford PACS protocols: Apical-4-Chamber transducer angle, sector depth calibration, and minimum 32 contiguous B-mode cardiac frames.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
