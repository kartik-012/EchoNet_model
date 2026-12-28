import {
  BufferAttribute,
  CatmullRomCurve3,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  SRGBColorSpace,
  Texture,
  Vector3,
  WebGLRenderer,
} from "three";

// Model units follow the 420 x 420 cutaway. Positive z points toward the viewer.
const distance = 680;
const smooth = (x: number) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};

// Keep the great vessels anchored. Below the valves, radial contraction,
// long-axis shortening and a small apical twist increase toward the apex.
function contract(x: number, y: number, z: number, strength: number) {
  const wall = smooth((y - 103) / 154);
  const apex = smooth((y - 160) / 240);
  const axis = 209 + 40 * apex;
  const angle = strength * apex * 0.11;
  const u = (x - axis) * (1 - strength * wall * 0.105);
  const v = z * (1 - strength * wall * 0.12);
  return new Vector3(
    axis + u * Math.cos(angle) + v * Math.sin(angle),
    y - strength * wall * (y - 138) * 0.072,
    v * Math.cos(angle) - u * Math.sin(angle),
  );
}

function surface(x: number, y: number, strength: number) {
  const dome = Math.max(0, 1 - ((x - 210) / 172) ** 2 - ((y - 238) / 201) ** 2);
  const cavity = Math.exp(-(((x - 255) / 40) ** 2 + ((y - 251) / 72) ** 2));
  const z = 68 * dome - 43 * cavity;
  const k = (distance - z) / distance;
  const p = contract(210 + (x - 210) * k, 210 + (y - 210) * k, z, strength);
  return p.set(p.x - 210, 210 - p.y, p.z);
}

// Project the cutaway onto a curved, recessed surface at rest. The GPU blends
// the ventricular mesh between relaxed and contracted positions each frame.
export function createHeart(canvas: HTMLCanvasElement, image: HTMLImageElement) {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: false });
  if (!gl) return null;
  const renderer = new WebGLRenderer({ canvas, context: gl, alpha: true });
  const scene = new Scene();
  const camera = new PerspectiveCamera((2 * Math.atan(210 / distance) * 180) / Math.PI, 1, 1, 900);
  camera.position.z = distance;
  const geometry = new PlaneGeometry(420, 420, 64, 64);
  const rest = geometry.getAttribute("position") as BufferAttribute;
  const squeezed = rest.clone();
  for (let i = 0; i < rest.count; i++) {
    const x = rest.getX(i) + 210,
      y = 210 - rest.getY(i);
    const a = surface(x, y, 0),
      b = surface(x, y, 1);
    rest.setXYZ(i, a.x, a.y, a.z);
    squeezed.setXYZ(i, b.x, b.y, b.z);
  }
  geometry.morphAttributes.position = [squeezed];
  let map = new Texture(image);
  map.colorSpace = SRGBColorSpace;
  map.needsUpdate = true;
  const material = new MeshBasicMaterial({ map });
  const heart = new Mesh(geometry, material);
  scene.add(heart);
  return {
    upgrade(full: HTMLImageElement) {
      const previous = map;
      map = new Texture(full);
      map.colorSpace = SRGBColorSpace;
      map.needsUpdate = true;
      material.map = map;
      previous.dispose();
    },
    draw(strength: number) {
      heart.morphTargetInfluences![0] = strength;
      renderer.render(scene, camera);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      map.dispose();
      renderer.dispose();
    },
  };
}

const curves = [
  [
    [282, 142, -5],
    [264, 165, 6],
    [254, 199, 13],
    [261, 242, 7],
    [254, 282, -8],
    [239, 302, 4],
  ],
  [
    [240, 286, 3],
    [246, 239, 18],
    [232, 197, 9],
    [203, 156, -10],
    [192, 110, 12],
    [215, 69, 16],
    [256, 55, 4],
    [279, 76, -14],
  ],
].map((points) => {
  const curve = new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(x, y, z)));
  const basis = curve.computeFrenetFrames(240, false);
  return curve.getSpacedPoints(240).map((center, i) => ({
    center,
    normal: basis.normals[i],
    binormal: basis.binormals[i],
  }));
});

function project(point: Vector3, strength: number) {
  const p = contract(point.x, point.y, point.z, strength);
  const k = distance / (distance - p.z);
  return p.set(210 + (p.x - 210) * k, 210 + (p.y - 210) * k, p.z);
}

// Cache the radial light falloff instead of blurring every particle every frame.
function sprite(rgb: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, "white");
  glow.addColorStop(0.19, "rgb(" + rgb + ")");
  glow.addColorStop(0.38, "rgba(" + rgb + ",.45)");
  glow.addColorStop(1, "rgba(" + rgb + ",0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 64, 64);
  return canvas;
}

export function flowPainter(ctx: CanvasRenderingContext2D) {
  const lights = [sprite("62,226,255"), sprite("255,151,87")];
  const offset = new Vector3();
  return (pump: number, travel: number, strength: number) => {
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, 420, 420);
    ctx.globalCompositeOperation = "lighter";
    curves.forEach((path, phase) => {
      const opacity = phase ? pump : 1 - pump;
      if (opacity < 0.002) return;
      const light = lights[phase];
      const spot = (p: Vector3, r: number) => ctx.drawImage(light, p.x - r, p.y - r, r * 2, r * 2);
      ctx.globalAlpha = opacity * 0.4;
      spot(project(new Vector3(255, 253, 0), strength), 52);
      // The stream follows a circular cross section in the curve's local
      // normal plane. Deeper cells appear smaller and dimmer.
      for (let i = 0; i < 80; i++) {
        const t = (travel + i * 0.618034) % 1;
        const f = t * 240,
          j = Math.floor(f);
        const { center, normal, binormal } = path[j];
        const radius = (2 + (i % 9)) * Math.sin(Math.PI * t);
        const angle = i * 2.4 + t * 5;
        offset
          .lerpVectors(center, path[j + 1].center, f - j)
          .addScaledVector(normal, radius * Math.cos(angle))
          .addScaledVector(binormal, radius * Math.sin(angle));
        const point = project(offset, strength);
        const depth = 0.82 + point.z * 0.012;
        ctx.globalAlpha = Math.min(1, opacity * depth * Math.min(1, t * 9, (1 - t) * 9));
        spot(point, depth * (phase ? 6 + (i % 4) : 3.4 + (i % 4)));
      }
      for (let i = 0; i < 3; i++) {
        const t = (travel + i / 3) % 1;
        const j = Math.floor(240 * t);
        const a = project(path[j].center, strength),
          b = project(path[j + 1].center, strength);
        a.lerp(b, 240 * t - j);
        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
        ctx.globalAlpha = opacity * Math.min(1, t * 10, (1 - t) * 10);
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.moveTo(6, 0);
        ctx.lineTo(-4, 4);
        ctx.lineTo(-2, 0);
        ctx.lineTo(-4, -4);
        ctx.fill();
        ctx.restore();
      }
    });
    ctx.globalAlpha = 1;
    const target = surface(268, 261, strength);
    const k = distance / (distance - target.z);
    return [210 + target.x * k, 210 - target.y * k];
  };
}
