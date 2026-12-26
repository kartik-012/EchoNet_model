import React from "react";

export class Recovery extends React.Component<React.PropsWithChildren<{ label: string }>, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed ? <section role="alert" className="echo-recovery">
      <strong>{this.props.label} unavailable</strong>
      <button onClick={() => this.setState({failed:false})}>Retry</button>
    </section> : this.props.children;
  }
}

// Track animated overlays until unmount, including drawers rendered in portals.
export function useDialogFocus() {
  React.useEffect(() => {
    let current: HTMLElement | undefined;
    let trigger: HTMLElement | null = null;
    const focusable = () => Array.from(current!.querySelectorAll<HTMLElement>(
      'button:not(:disabled), a[href], input:not(:disabled), select, textarea, [tabindex="0"]'
    )).filter(el => el.getClientRects().length && !el.closest("[inert]"));
    function sync() {
      const next = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]'))
        .filter(el => !el.classList.contains("intro-veil") && !el.closest("[inert]") && el.getClientRects().length).pop();
      if (current === next) return;
      if (current && !next && !document.querySelector("dialog[open]")) trigger?.focus({preventScroll:true});
      if (!current && next) trigger = document.activeElement as HTMLElement;
      current = next;
      if (next && !next.contains(document.activeElement)) {
        next.tabIndex = -1;
        (focusable()[0] || next).focus({preventScroll:true});
      }
    }
    function trap(e: KeyboardEvent) {
      if (e.key !== "Tab" || !current || document.querySelector("dialog[open]")) return;
      const list = focusable();
      const index = list.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      (list[(index + (e.shiftKey ? -1 : 1) + list.length) % list.length] || current).focus();
    }
    const observer = new MutationObserver(sync);
    observer.observe(document.body, {childList:true, subtree:true});
    sync();
    document.addEventListener("keydown", trap, true);
    return () => {observer.disconnect(); document.removeEventListener("keydown", trap, true)};
  }, []);
}
