function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Fast 3x3 Gaussian-weighted kernel ([1,2,1; 2,4,2; 1,2,1] / 16)
 * melts 8x8 codec macroblock boundaries and fine speckle noise.
 */
function gaussian3x3(src: Float32Array, dst: Float32Array, width: number, height: number): void {
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - 1) * width;
    const y1 = y * width;
    const y2 = Math.min(height - 1, y + 1) * width;
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - 1);
      const x2 = Math.min(width - 1, x + 1);
      dst[y1 + x] =
        (src[y0 + x0] +
          2 * src[y0 + x] +
          src[y0 + x2] +
          2 * src[y1 + x0] +
          4 * src[y1 + x] +
          2 * src[y1 + x2] +
          src[y2 + x0] +
          2 * src[y2 + x] +
          src[y2 + x2]) *
        0.0625;
    }
  }
}

/**
 * Fast separable box blur (radius = 3 -> 7x7 envelope) used to cleanly fade
 * out 8x8 MPEG ringing blocks clinging to the diagonal ultrasound fan edge.
 */
function boxBlur7x7(
  src: Float32Array,
  tmp: Float32Array,
  dst: Float32Array,
  width: number,
  height: number,
): void {
  const r = 3;
  const inv = 1 / 7;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let sum = src[row] * (r + 1);
    for (let i = 1; i <= r; i++) sum += src[row + Math.min(width - 1, i)];
    for (let x = 0; x < width; x++) {
      tmp[row + x] = sum * inv;
      sum += src[row + Math.min(width - 1, x + r + 1)] - src[row + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < width; x++) {
    let sum = tmp[x] * (r + 1);
    for (let i = 1; i <= r; i++) sum += tmp[Math.min(height - 1, i) * width + x];
    for (let y = 0; y < height; y++) {
      dst[y * width + x] = sum * inv;
      sum += tmp[Math.min(height - 1, y + r + 1) * width + x] - tmp[Math.max(0, y - r) * width + x];
    }
  }
}

export function motionEnergy() {
  // Clinical tissue-motion overlay composited over crisp B-mode echo anatomy.
  // Eliminates dark muddy purple haze and 8x8 codec staircase edges outside the fan.
  let prior: Float32Array | undefined;
  let lum: Float32Array | undefined;
  let smooth: Float32Array | undefined;
  let diffRaw: Float32Array | undefined;
  let diffSmooth: Float32Array | undefined;
  let envMin: Float32Array | undefined;
  let envTmp: Float32Array | undefined;
  let envOut: Float32Array | undefined;

  const NOISE_FLOOR = 3.5;
  const SCALE = 44.0;

  const ramp: readonly [number, number, number][] = [
    [0, 0, 0],
    [22, 118, 200], // subtle cool blue-cyan drift
    [20, 212, 224], // vibrant teal wall excursion
    [255, 168, 42], // warm amber contraction
    [255, 224, 88], // bright solar gold peak
    [255, 252, 228], // crisp white-gold core
  ];
  const alphaRamp = [0.0, 0.28, 0.54, 0.74, 0.84, 0.88];

  return (data: ImageData) => {
    const { width, height, data: px } = data;
    const count = width * height;
    if (!lum || lum.length !== count) {
      lum = new Float32Array(count);
      smooth = new Float32Array(count);
      diffRaw = new Float32Array(count);
      diffSmooth = new Float32Array(count);
      envMin = new Float32Array(count);
      envTmp = new Float32Array(count);
      envOut = new Float32Array(count);
    }
    const currLum = lum;
    const currSmooth = smooth!;
    const rawArr = diffRaw!;
    const motArr = diffSmooth!;
    const minArr = envMin!;
    const tmpArr = envTmp!;
    const envArr = envOut!;

    // 1. Grayscale luminance + 3x3 smoothing
    for (let i = 0, j = 0; i < count; i++, j += 4) {
      currLum[i] = 0.299 * px[j] + 0.587 * px[j + 1] + 0.114 * px[j + 2];
    }
    gaussian3x3(currLum, currSmooth, width, height);

    // First frame has no predecessor yet: render crisp B-mode anatomy (no black flash).
    if (!prior || prior.length !== count) {
      prior = currSmooth.slice();
      boxBlur7x7(currSmooth, tmpArr, envArr, width, height);
      for (let i = 0, j = 0; i < count; i++, j += 4) {
        const g = currLum[i];
        const mask = smoothstep(6, 22, envArr[i]);
        const base = Math.min(255, g * 0.92 + (g > 16 ? 12 : 0)) * mask;
        px[j] = base;
        px[j + 1] = base;
        px[j + 2] = base;
      }
      return 0;
    }

    // 2. Smooth sector envelope from the minimum of consecutive frames
    //    so 8x8 ringing blocks clinging outside the diagonal fan edge vanish smoothly.
    for (let i = 0; i < count; i++) {
      const p = prior[i];
      const c = currSmooth[i];
      minArr[i] = c < p ? c : p;
      rawArr[i] = Math.abs(c - p);
    }
    boxBlur7x7(minArr, tmpArr, envArr, width, height);
    gaussian3x3(rawArr, motArr, width, height);

    // 3. Composite bright clinical motion overlay directly over crisp B-mode scan.
    let sum = 0;
    let activePixels = 0;
    for (let i = 0, j = 0; i < count; i++, j += 4) {
      const g = currLum[i];
      const env = envArr[i];
      const baseMask = smoothstep(6, 22, env);
      const base = Math.min(255, g * 0.92 + (g > 16 ? 12 : 0)) * baseMask;

      const sector = smoothstep(14, 34, env);
      const d = Math.max(0, motArr[i] - NOISE_FLOOR) * sector;
      if (d <= 0) {
        px[j] = base;
        px[j + 1] = base;
        px[j + 2] = base;
        continue;
      }

      sum += d;
      activePixels++;
      const norm = Math.min(1, d / SCALE);
      const v = Math.min(4.999, Math.pow(norm, 0.68) * 5);
      const idx = Math.floor(v);
      const f = v - idx;
      const a0 = alphaRamp[idx];
      const alpha = a0 + (alphaRamp[idx + 1] - a0) * f;
      const invA = 1 - alpha;
      const c0 = ramp[idx];
      const c1 = ramp[idx + 1];
      px[j] = base * invA + (c0[0] + (c1[0] - c0[0]) * f) * alpha;
      px[j + 1] = base * invA + (c0[1] + (c1[1] - c0[1]) * f) * alpha;
      px[j + 2] = base * invA + (c0[2] + (c1[2] - c0[2]) * f) * alpha;
    }

    prior.set(currSmooth);
    return activePixels ? sum / count : 0;
  };
}
