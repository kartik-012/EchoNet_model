import type { Preview } from "../components/screens/StudyViewer";

// A file object belongs to a single selection. Never match by filename or size.
const studies = new WeakMap<File, Promise<Record<string, unknown> | null>>();

const limit = 4 * 1024 * 1024;

// A reversible transport encoding, never a video transcode. Stop immediately
// when a compressed file would still need the large-upload service.
async function pack(file: File, signal: AbortSignal): Promise<Blob | null> {
  if (file.size <= limit) return file;
  if (typeof CompressionStream === "undefined") return null;
  const reader = file.stream().pipeThrough(new CompressionStream("deflate"), {signal}).getReader();
  const parts: BlobPart[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return new Blob(parts);
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
}

export function startStudy(file: File, origin: string, show: (preview: Preview) => void, fallback: () => void) {

  const form = new FormData();
  form.append("file", file);
  const controller = new AbortController();
  let shown = false;
  let timer: number | undefined;
  const result = (async () => {
    const direct = await pack(file, controller.signal).catch(() => null);
    if (controller.signal.aborted) return null;
    timer = window.setTimeout(() => controller.abort("timeout"), direct ? 20000 : 150000);
    const headers = new Headers();
    if (direct) {
      headers.set("X-Echo-Study", "1");
      headers.set("Content-Type", "application/octet-stream");
      if (direct !== file) headers.set("X-Echo-Compression", "deflate");
    }
    const response = await fetch(direct ? "/api/compute" : origin + "/api/study", {
      method: "POST", body: direct ?? form, signal: controller.signal, cache: "no-store",
      headers,
    });
    if (!response.ok || !response.body) throw new Error("Unavailable");
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    for (;;) {
      const {done, value} = await reader.read();
      if (done) throw new Error("Incomplete response");
      buffer += value;
      let end: number;
      while ((end = buffer.indexOf("\n")) >= 0) {
        const row = JSON.parse(buffer.slice(0, end));
        buffer = buffer.slice(end + 1);
        if (controller.signal.aborted) return null;
        if (!shown) {
          if (!row.frames?.length || (row.eligible && row.frames.length !== 32)) throw new Error("Invalid preview");
          shown = true;
          show(row);
          if (!row.eligible) return null;
        } else {
          if (!Number.isFinite(row.predicted_ef) || row.attention_frames?.length !== 32 ||
              row.lv_contours?.length !== 32) throw new Error("Invalid result");
          return { ...row, filename: file.name };
        }
      }
    }
  })().catch(() => {
    if (!shown && controller.signal.reason !== "replaced") fallback();
    return null;
  }).finally(() => clearTimeout(timer));
  studies.set(file, result);
  return { abort() { controller.abort("replaced"); studies.delete(file); } };
}

export function pendingStudy(file: File) {
  return studies.get(file);
}
