import { motionEnergy } from "./motionEnergy";

self.onmessage = async ({ data: frames }: MessageEvent<string[]>) => {
  try {
    // Decode all sampled frames in parallel (much faster than serial atob + await).
    const bitmaps = await Promise.all(
      frames.map(async (src) => {
        const blob = await fetch(src).then((r) => r.blob());
        return createImageBitmap(blob);
      }),
    );
    if (!bitmaps.length) {
      self.postMessage({ motion: [], energy: [] });
      return;
    }
    const { width, height } = bitmaps[0];
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    const measure = motionEnergy();
    const motion: ImageData[] = [];
    const energy: number[] = [];
    for (const image of bitmaps) {
      ctx.drawImage(image, 0, 0);
      image.close();
      const data = ctx.getImageData(0, 0, width, height);
      energy.push(measure(data));
      motion.push(data);
    }
    self.postMessage({ motion, energy }, { transfer: motion.map((frame) => frame.data.buffer) });
  } catch {
    self.postMessage(null);
  }
};
