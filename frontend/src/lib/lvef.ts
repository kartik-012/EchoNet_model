// General adult display guide. AHA typical range with ASE/EACVI lower
// severity bands (2015 chamber quantification, supplemental table 3).
// These labels describe the displayed estimate, never a diagnosis.
export const efBands = [
  { to: 30, label: "Severely reduced", range: "<30%", color: "#ff647d", ink: "#a61938" },
  { to: 40, label: "Moderately reduced", range: "30–40%", color: "#ff9851", ink: "#a34309" },
  { to: 50, label: "Mildly reduced", range: ">40–<50%", color: "#ffda65", ink: "#805900" },
  { to: 70, label: "Normal range", range: "50–70%", color: "#46e5ad", ink: "#006648" },
  { to: 100, label: "Above typical", range: ">70%", color: "#66c6ff", ink: "#09599c" },
];
export const efScale = efBands.map((b,i) => b.color + " " + (efBands[i-1]?.to ?? 0) + "% " + b.to + "%").join(", ");
export const efGuide = ["General adult LVEF guide", ...efBands.map(b => b.range + "  " + b.label),
  "Reference ranges vary. LVEF alone cannot diagnose heart failure."].join("\n");
export function efBand(estimate: number) {
  const clamped = Number.isFinite(estimate) ? Math.min(100, Math.max(0, estimate)) : 50;
  const value = Number(clamped.toFixed(1));
  if (value < 30) return efBands[0];
  if (value <= 40) return efBands[1];
  if (value < 50) return efBands[2];
  if (value <= 70) return efBands[3];
  return efBands[4];
}
