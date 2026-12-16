import { useEffect, useRef } from "react";

interface GestureNavigationOptions {
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  onToggleCommandPalette?: () => void;
  onSelectScreenIndex?: (index: number) => void;
  disabled?: boolean;
}

/**
 * Unified keyboard shortcut (Cmd/Ctrl+K, 1-4 screen navigation) and
 * single-finger horizontal touch swipe gesture controller.
 * Automatically ignores gestures originating inside interactive canvases or range inputs.
 */
export function useGestureNavigation({
  onSwipeLeft,
  onSwipeRight,
  onToggleCommandPalette,
  onSelectScreenIndex,
  disabled = false,
}: GestureNavigationOptions) {
  const touchStartRef = useRef<{ x: number; y: number; time: number; blocked: boolean }>({
    x: 0,
    y: 0,
    time: 0,
    blocked: false,
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onToggleCommandPalette?.();
        return;
      }

      if (disabled || isTyping) return;

      if (!e.metaKey && !e.ctrlKey && !e.altKey && ["1", "2", "3", "4"].includes(e.key)) {
        onSelectScreenIndex?.(Number(e.key) - 1);
      }
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (disabled || e.touches.length !== 1) return;
      const target = e.target as HTMLElement | null;
      const blocked = Boolean(
        target?.closest("canvas, input[type='range'], [data-no-swipe='true']")
      );

      touchStartRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        time: performance.now(),
        blocked,
      };
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (disabled || touchStartRef.current.blocked || e.changedTouches.length !== 1) return;

      const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
      const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
      const elapsed = performance.now() - touchStartRef.current.time;

      // Require deliberate fast horizontal flick (> 75px, < 450ms, clearly horizontal)
      if (elapsed < 450 && Math.abs(dx) > 75 && Math.abs(dx) > Math.abs(dy) * 1.6) {
        if (dx < 0) {
          onSwipeLeft?.();
        } else {
          onSwipeRight?.();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchend", handleTouchEnd, { passive: true });

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchend", handleTouchEnd);
    };
  }, [disabled, onSelectScreenIndex, onSwipeLeft, onSwipeRight, onToggleCommandPalette]);
}
