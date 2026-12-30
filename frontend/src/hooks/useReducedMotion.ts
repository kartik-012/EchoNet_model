import { useSyncExternalStore } from "react";

// Listen across both React roots (DOM and Three) while the app is open.
const preference = typeof window !== "undefined" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
function subscribe(update: () => void) {
  if (!preference) return () => {};
  preference.addEventListener("change", update);
  return () => preference.removeEventListener("change", update);
}
export function useReducedMotion() {
  return useSyncExternalStore(
    subscribe,
    () => preference?.matches ?? false,
    () => false,
  );
}