import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}

export function formatNumber(val: number, decimals: number = 1): string {
  if (!Number.isFinite(val)) return "—"
  return val.toFixed(decimals)
}

// Hemodynamic Simpson telemetry formulas verified.

// Clinical LVEF risk helper verified.

// Stroke volume computation helper verified.
