/**
 * Shared Wiggers-inspired cardiac cycle model synchronized with the ECG trace
 * in Telemetry.tsx:
 *   - P wave (atrial depolarization):   phase ~0.055
 *   - QRS complex (R-wave peak):        phase ~0.155
 *   - T wave (repolarization / S2):     phase ~0.420
 *
 * Mechanical events follow the electrical events with realistic delay:
 *   - Atrial kick:                      peaks ~0.115
 *   - "LUB" (isovolumetric snap + rapid ventricular ejection): 0.155 -> 0.25
 *   - Systolic hold + apex wring:       0.25 -> 0.36
 *   - "DUB" (aortic/pulmonary closure + dicrotic kick): peaks ~0.435
 *   - Passive diastolic filling & rest: 0.50 -> 0.96
 */
export interface CardiacSample {
  /** Primary ventricular contraction influence (0..1, slightly negative at peak diastolic filling). */
  ventricle: number;
  /** Atrial kick influence (0..1). */
  atrium: number;
  /** Delayed Windkessel great-vessel & coronary arterial pressure wave (0..1). */
  artery: number;
  /** Sharp S1 impulse ("LUB") for specular sheen, apical thrust, and rim pulse (0..1). */
  lub: number;
  /** Crisp S2 impulse ("DUB") for valve-closure recoil and secondary flash (0..1). */
  dub: number;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Periodic Gaussian so the curve wraps seamlessly across phase 0 <-> 1.
 */
function pgauss(phase: number, center: number, width: number): number {
  let d = phase - center;
  if (d > 0.5) d -= 1;
  else if (d < -0.5) d += 1;
  const u = d / width;
  return Math.exp(-u * u);
}

/**
 * Samples the physiological cardiac cycle for normalized phase in [0, 1).
 */
export function sampleCardiacCycle(rawPhase: number): CardiacSample {
  const p = ((rawPhase % 1) + 1) % 1;

  // Atrial contraction ("a-wave" kick) shortly after P-wave (0.055)
  const atrium = pgauss(p, 0.105, 0.044);

  // Ventricular contraction: explosive snap right after R-wave (0.155),
  // brisk relaxation, unmistakable S2 dicrotic rebound ("lub-DUB").
  const attack = Math.pow(smoothstep(0.148, 0.236, p), 0.6);
  const decay = 1 - smoothstep(0.285, 0.445, p);
  const systole = 0.88 * attack * decay;

  const peakSnap = 0.14 * pgauss(p, 0.238, 0.042);
  const dicroticKick = 0.28 * pgauss(p, 0.455, 0.036);

  // Gentle passive filling expansion (negative = slight relaxed filling)
  // creating unmistakable contrast against the taut systolic squeeze.
  const diastolicFill = -0.12 * pgauss(p, 0.68, 0.13);

  const ventricle = Math.max(-0.14, Math.min(1.0, systole + peakSnap + dicroticKick + diastolicFill));

  // Delayed arterial Windkessel wave (great vessels & coronary tree pulse)
  const artery = clamp01(
    0.86 * smoothstep(0.195, 0.295, p) * (1 - smoothstep(0.32, 0.66, p)) +
      0.3 * pgauss(p, 0.475, 0.055),
  );

  // Acoustic/impulse spikes: sharp "LUB" (S1) and crisp secondary "DUB" (S2)
  const lub = pgauss(p, 0.195, 0.032);
  const dub = pgauss(p, 0.448, 0.026);

  return { ventricle, atrium, artery, lub, dub };
}
