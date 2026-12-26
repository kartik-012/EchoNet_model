import { publicDemo } from "../../lib/api";
import { efBand } from "../../lib/lvef";
import type { StudyResult } from "../../lib/api";
import type { jsPDF } from "jspdf";
import { lvFrame, lvPath } from "./lvGeometry";

export const sheetWidth = 800;
export type Layout = "portrait" | "landscape";
export const sheetHeight = (layout: Layout) => (layout === "portrait" ? 684 : 532);
export const sections = ["Study summary", "Ultrasound frames", "AI attention", "Volume curve"] as const;
export type Section = (typeof sections)[number];

async function decode(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

// One layout pass for screen and print. PDF labels stay selectable at every zoom.
export async function renderSheet(
  s: StudyResult,
  frame: number,
  enabled: Section[],
  layout: Layout,
  dpi = 150,
  pdf?: jsPDF,
) {
  const demo = s.sourceMode === "demo_preset";
  const original = s.cineloopFrames?.[frame] || (demo ? "/thumb_bmode.jpg" : undefined);
  const map =
    s.attentionFrames?.[frame] ||
    (demo ? "/thumb_heatmap.png" : frame === 16 ? s.gradcamHeatmapImg : undefined);
  const [summary, echo, attention, curve] = sections.map((k) => enabled.includes(k));
  const ring = attention && lvFrame(s.lvContours, frame);
  const [scan, heat] = await Promise.all([
    (echo || attention) && original ? decode(original) : undefined,
    (ring || (attention && publicDemo && !s.lvContours)) && map ? decode(map) : undefined,
  ]);
  const width = sheetWidth,
    height = sheetHeight(layout),
    wide = layout === "landscape";
  const page = pdf?.internal.pageSize;
  const scale = page ? Math.min((page.width - 48) / width, (page.height - 48) / height) : 1;
  const left = page ? (page.width - width * scale) / 2 : 0,
    top = page ? (page.height - height * scale) / 2 : 0;
  const density = pdf ? (dpi * scale) / 72 : 2;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * density);
  canvas.height = Math.round(height * density);
  const c = canvas.getContext("2d")!;
  c.scale(canvas.width / width, canvas.height / height);
  const ink = "#081420",
    muted = "#3b5368",
    violet = "#155bb7",
    rule = "#c2d6e1";
  const labels: Array<() => void> = [];
  function text(
    value: string,
    x: number,
    y: number,
    size: number,
    bold = false,
    color = ink,
    align: "left" | "right" | "center" = "left",
    max = 740,
  ) {
    c.font = (bold ? "bold " : "") + size + (bold ? "px Outfit Variable, sans-serif" : "px Geist, sans-serif");
    const fit = Math.min(size, (size * max) / Math.max(1, c.measureText(value).width));
    if (pdf && /^[\x20-\x7e\u00b7\u00d7]+$/.test(value)) {
      labels.push(() => {
        pdf.setFont("helvetica", bold ? "bold" : "normal");
        pdf.setFontSize(fit * scale);
        pdf.setTextColor(color);
        pdf.text(value.replace(/·/g, "-"), left + x * scale, top + y * scale, { align });
      });
    } else {
      c.fillStyle = color;
      c.textAlign = align;
      c.fillText(value, x, y, max);
    }
  }
  function box(x: number, y: number, w: number, h: number, r: number, color: string, border?: string) {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fillStyle = color;
    c.fill();
    if (border) {
      c.strokeStyle = border;
      c.lineWidth = 1;
      c.stroke();
    }
  }
  function line(x: number, y: number, x2: number, y2: number, color = rule, weight = 1) {
    c.strokeStyle = color;
    c.lineWidth = weight;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x2, y2);
    c.stroke();
  }
  box(0, 0, width, height, 0, "white");
  const name = s.filename || s.patientHash;
  const band = efBand(s.lvef);
  const ef = s.lvef.toFixed(1) + "%";
  const head = wide ? 49 : 79;
  const logoY = head / 2;
  c.beginPath();
  c.moveTo(32, logoY);
  for (const [x, y] of [
    [45, 0],
    [50, -16],
    [56, 13],
    [61, -6],
    [65, 0],
    [77, 0],
  ])
    c.lineTo(x, logoY + y);
  c.strokeStyle = "#2177d5";
  c.lineWidth = 3;
  c.lineJoin = "round";
  c.stroke();
  text("EchoNet-AI", 88, logoY + 9, 27, true);
  line(268, logoY - 15, 268, logoY + 15, "#87a8bb");
  box(292, logoY - 14, 158, 28, 7, "#e5f5ff");
  text(demo ? "DEMO STUDY" : "RESEARCH STUDY", 371, logoY + 5, 14, true, "#164b84", "center");
  text(name, 768, logoY + 6, 16, false, muted, "right", 290);
  line(32, head, 768, head, "#80a3b7");
  text("Cardiac analysis report", 30, head + (wide ? 36 : 47), wide ? 32 : 39, true);
  let y = head + (wide ? 50 : 65);
  if (summary) {
    const h = wide ? 67 : 88;
    box(564, y, 204, h, 10, band.color + "30");
    text("Predicted LVEF", 666, y + h * 0.23, 14, true, ink, "center");
    text(ef, 666, y + h * 0.63, wide ? 26 : 33, true, band.ink, "center");
    text(band.label + " · " + band.range.replace("–", "-"), 666, y + h * 0.89, wide ? 12 : 14, true, band.ink, "center", 190);
    const fields = [
      ["Study", name],
      ["Model", "R3D-18"],
      ["Frames", String(s.sourceFrames ?? s.cineloopFrames?.length ?? 32)],
      ["Frame rate", s.sourceFps ? Number(s.sourceFps.toFixed(2)) + " fps" : "Unavailable"],
    ];
    const starts = [32, 208, 320, 427, 548];
    fields.forEach(([label, value], i) => {
      const x = starts[i],
        w = starts[i + 1] - x - 16;
      if (i) line(x - 13, y + 10, x - 13, y + h - 13);
      text(label, x, y + h * 0.34, 14, false, muted);
      text(value, x, y + h * 0.68, 17, true, ink, "left", w);
    });
    y += h + 10;
    if (s.actualEf != null) {
      text(
        "Reference LVEF " +
          s.actualEf +
          "%   ·   Absolute error " +
          Math.abs(s.lvef - s.actualEf).toFixed(2) +
          " pp",
        32,
        y,
        13,
        false,
        efBand(s.actualEf).ink,
      );
      y += 11;
    }
  }
  const footer = height - 46;
  const pics = [...(echo ? ["Ultrasound"] : []), ...(attention ? ["AI attention"] : [])];
  const chartH = curve ? (pics.length ? (wide ? 135 : 169) : Math.min(300, footer - y - 10)) : 0;
  if (pics.length) {
    const h = footer - y - chartH - 16,
      w = (736 - 14 * (pics.length - 1)) / pics.length;
    pics.forEach((label, j) => {
      const x = 32 + j * (w + 14),
        overlay = label === "AI attention";
      box(x, y, w, h, 9, "#020507");
      if (scan && (!overlay || heat)) {
        const ratio = Math.min(w / scan.width, h / scan.height);
        const iw = scan.width * ratio,
          ih = scan.height * ratio;
        c.save();
        c.beginPath();
        c.roundRect(x, y, w, h, 9);
        c.clip();
        c.drawImage(scan, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
        if (overlay && heat) {
          c.globalAlpha = 0.72;
          c.translate(x + (w - iw) / 2, y + (h - ih) / 2);
          c.scale(iw / 112, ih / 112);
          if (ring) c.clip(new Path2D(lvPath(ring)));
          c.drawImage(heat, 0, 0, 112, 112);
        }
        c.restore();
      } else text("Unavailable for this frame", x + w / 2, y + h / 2, 15, false, "white", "center");
      box(x + 9, y + 9, 153, 25, 6, "#171c29", "#606778");
      text((overlay && heat && !ring ? "Full Grad-CAM" : label) + "  ·  Frame " + (frame + 1), x + 85, y + 26, 13, true, "white", "center", 142);
    });
    y += h + 10;
  }
  if (curve) {
    text("LV volume curve", 32, y + 18, 18, true);
    text("Illustrative cycle", 193, y + 18, 14, false, muted);
    const x0 = 90,
      y0 = y + 33,
      h = chartH - 76,
      w = 440;
    const max = Math.max(20, Math.ceil(Math.max(...s.volumeCurve.map((v) => v.volumeMl)) / 20) * 20);
    for (let n = 0; n <= 4; n++) {
      const yy = y0 + (h * n) / 4;
      line(x0, yy, x0 + w, yy, "#d9e8f1");
      text(String((max * (4 - n)) / 4), x0 - 8, yy + 4, 12, false, muted, "right");
    }
    const last = Math.max(1, s.volumeCurve.length - 1);
    for (const n of [0, 7, 15, 23, 31]) {
      const x = x0 + (w * n) / last;
      line(x, y0, x, y0 + h, "#d9e8f1");
      text(String(n + 1), x, y0 + h + 16, 12, false, muted, "center");
    }
    text("mL", 32, y0 + 10, 12, false, muted);
    text("Sample frame", 310, y0 + h + 31, 12, false, muted, "center");
    const points = s.volumeCurve.map((v, j) => [x0 + (w * j) / last, y0 + h * (1 - v.volumeMl / max)]);
    c.beginPath();
    points.forEach(([x, y]) => c.lineTo(x, y));
    c.strokeStyle = violet;
    c.lineWidth = 2.5;
    c.stroke();
    c.lineTo(x0 + w, y0 + h);
    c.lineTo(x0, y0 + h);
    const wash = c.createLinearGradient(0, y0, 0, y0 + h);
    wash.addColorStop(0, "#a5deff99");
    wash.addColorStop(1, "#e4f5ff55");
    c.fillStyle = wash;
    c.fill();
    points.forEach(([x, y], j) => {
      if (!(j % 4) || j === last) box(x - 3, y - 3, 6, 6, 3, "white", violet);
    });
    const rows = [
      ["EDV", s.edv],
      ["ESV", s.esv],
      ["SV", s.strokeVolume],
    ] as const;
    text(
      s.volumeSource === "reference" ? "Reference volumes" : "Illustrative volumes",
      563,
      y + 18,
      14,
      true,
      muted,
    );
    box(560, y + 26, 208, chartH - 38, 8, "#f9fdff", "#c4dae7");
    rows.forEach(([key, value], j) => {
      const dy = (chartH - 38) / 3;
      const yy = y + 26 + j * dy;
      if (j) line(571, yy, 757, yy);
      text(key, 575, yy + dy / 2 + 5, 14);
      text(value.toFixed(1) + " mL", 753, yy + dy / 2 + 5, 15, true, ink, "right");
    });
  }
  line(32, footer, 768, footer, "#89a7b8");
  text("Research prototype  ·  Not for clinical diagnosis", 32, footer + 25, 12, false, muted);
  text(s.id + "  ·  " + s.timestamp, 768, footer + 25, 12, false, muted, "right", 455);
  if (pdf) {
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.97), "JPEG", left, top, width * scale, height * scale);
    labels.forEach((draw) => draw());
  }
  return canvas;
}
