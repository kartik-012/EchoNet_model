import type { Preview } from "../components/screens/StudyViewer";

const PLAYABLE_EXT = /\.(mp4|webm|mov)$/i;
const IMG_SIZE = 112;
const NUM_FRAMES = 32;

function frameSignature(ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D): string {
  const d = ctx.getImageData(0, 0, IMG_SIZE, IMG_SIZE).data;
  let sig = "";
  for (let i = 0; i < d.length; i += 2048) sig += d[i].toString(16);
  return sig;
}

/**
 * Extracts 32 evenly spaced 112x112 preview frames locally in the browser using
 * hardware-accelerated <video> decoding, avoiding a slow server upload + transcode
 * round-trip before the user can inspect the study or launch AI inference.
 *
 * Returns null when the file cannot be decoded locally (e.g. AVI/MKV/unsupported
 * codec) so the caller can seamlessly fall back to /api/preview.
 */
export async function extractLocalPreview(file: File): Promise<Preview | null> {
  if (!PLAYABLE_EXT.test(file.name)) return null;

  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;

  const waitEvent = (target: EventTarget, okEvent: string, errEvent: string, timeoutMs: number) =>
    new Promise<boolean>((resolve) => {
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        target.removeEventListener(okEvent, onOk);
        target.removeEventListener(errEvent, onErr);
        resolve(ok);
      };
      const onOk = () => done(true);
      const onErr = () => done(false);
      const timer = window.setTimeout(() => done(false), timeoutMs);
      target.addEventListener(okEvent, onOk, { once: true });
      target.addEventListener(errEvent, onErr, { once: true });
    });

  try {
    const loaded = await waitEvent(video, "loadedmetadata", "error", 4500);
    if (!loaded || !Number.isFinite(video.duration) || video.duration <= 0 || !video.videoWidth || !video.videoHeight) {
      return null;
    }

    const canvas = document.createElement("canvas");
    canvas.width = IMG_SIZE;
    canvas.height = IMG_SIZE;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;

    const frames: string[] = [];
    const distinct = new Set<string>();
    const duration = video.duration;
    const safeEnd = Math.max(0.01, duration - Math.min(0.04, duration * 0.02));

    for (let i = 0; i < NUM_FRAMES; i++) {
      const targetTime = (i / (NUM_FRAMES - 1)) * safeEnd;
      if (Math.abs(video.currentTime - targetTime) > 0.002 || i === 0) {
        video.currentTime = targetTime;
        const seeked = await waitEvent(video, "seeked", "error", 1500);
        if (!seeked) return null;
      }
      ctx.drawImage(video, 0, 0, IMG_SIZE, IMG_SIZE);
      distinct.add(frameSignature(ctx));
      frames.push(canvas.toDataURL("image/jpeg", 0.82));
    }

    // If the clip looks nearly static/ultra-short, defer to server-side OpenCV validation.
    if (distinct.size < 4 || duration < 0.65) {
      return null;
    }

    const estFps = 30;
    const estCount = Math.max(NUM_FRAMES, Math.round(duration * estFps));
    return {
      count: estCount,
      width: video.videoWidth,
      height: video.videoHeight,
      fps: estFps,
      bytes: file.size,
      required: NUM_FRAMES,
      size: IMG_SIZE,
      frames,
      model: true,
      eligible: true,
      still: false,
    };
  } catch {
    return null;
  } finally {
    video.pause();
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}
