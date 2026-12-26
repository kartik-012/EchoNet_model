// One delegated light source, including controls in lazily mounted dialogs.
export function installLighting() {
  const fine = matchMedia("(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)");
  let target: HTMLElement | null = null;
  let frame = 0;
  function reset() {
    cancelAnimationFrame(frame);
    target?.removeAttribute("data-lit");
    target = null;
  }
  document.addEventListener("pointermove", e => {
    const next = fine.matches && e.target instanceof Element
      ? e.target.closest<HTMLElement>("button:enabled, .flow-heart, .sheet-stage, .study-drop") : null;
    if (next !== target) reset();
    if (!next) return;
    target = next;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const rect = next.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const y = (e.clientY - rect.top) / rect.height;
      next.style.setProperty("--mx", x*100 + "%");
      next.style.setProperty("--my", y*100 + "%");
      next.style.setProperty("--pull", (x-.5)*7 + "px " + ((y-.5)*7-1) + "px");
      next.style.setProperty("--tilt", "perspective(850px) rotateX("+(0.5-y)*6+"deg) rotateY("+(x-.5)*7+"deg)");
      next.dataset.lit = "";
    });
  }, {passive:true});
  document.addEventListener("pointerleave", reset);
  fine.addEventListener("change", reset);
}
