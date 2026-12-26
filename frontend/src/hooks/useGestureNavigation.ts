import { useEffect, useRef } from "react";

interface GestureNavigationOptions {
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  onToggleCommandPalette?: () => void;
  onSelectScreenIndex?: (index: number) => void;
  shortcuts?: Record<string, (() => void) | undefined>;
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
  shortcuts,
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
          target.tagName === "SELECT" || target.tagName === "TEXTAREA" ||
          target.isContentEditable);

      if(document.querySelector('dialog[open], [role="dialog"]') || document.fullscreenElement) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onToggleCommandPalette?.();
        return;
      }

      if (disabled || isTyping || e.repeat || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const action = shortcuts?.[e.key.toLowerCase()];
      if (action) { e.preventDefault(); action(); return; }

      if (!e.metaKey && !e.ctrlKey && !e.altKey && ["1", "2", "3", "4"].includes(e.key)) {
        onSelectScreenIndex?.(Number(e.key) - 1);
      }
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (disabled || e.touches.length !== 1 || document.querySelector('dialog[open], [role="dialog"]')) {
        touchStartRef.current.blocked=true;
        return;
      }
      const target = e.target as HTMLElement | null;
      const blocked = Boolean(
        target?.closest("canvas, button, a, input, select, textarea, video, [contenteditable], [role=slider], [role=button], .pacs-scroll, [data-no-swipe='true']")
      );

      const scrolling = e.composedPath().some(node => node instanceof HTMLElement &&
        node !== document.body && /auto|scroll/.test(getComputedStyle(node).overflowX + getComputedStyle(node).overflowY) &&
        (node.scrollWidth > node.clientWidth || node.scrollHeight > node.clientHeight));
      touchStartRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        time: performance.now(),
        blocked: blocked || scrolling,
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
  }, [disabled, shortcuts, onSelectScreenIndex, onSwipeLeft, onSwipeRight, onToggleCommandPalette]);
}
