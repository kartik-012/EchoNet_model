import { createHash } from "node:crypto";
import { readFile, writeFile, stat } from "node:fs/promises";

if (!/^https:\/\/[^/]+\/?$/.test(process.env.VITE_API_ORIGIN || "")) {
  throw new Error("Set VITE_API_ORIGIN to the HTTPS origin of the Render backend.");
}
const base = "https://media.githubusercontent.com/media/kartik-012/EchoNet_model/14b47d03c0b3be2778c2540f15f0c383ab8e7693/frontend/public/models/";
for (const [file, hash] of Object.entries({
  "heart.glb": "5ca211d7ced50856a70cdd0df58e38e1ba3091b2007676d62b5f393ba5629ab7",
  "heart-compact.glb": "229c6328d9da48c836f9962ac0bd0251f40f0153575c48356632e00a3bcc5247"
})) {
  const path = new URL("./public/models/" + file, import.meta.url);
  if ((await stat(path)).size < 1024) {
    const response = await fetch(base + file);
    if (!response.ok) throw new Error("Cannot download " + file);
    await writeFile(path, Buffer.from(await response.arrayBuffer()));
  }
  if (createHash("sha256").update(await readFile(path)).digest("hex") !== hash)
    throw new Error("Invalid model file: " + file);
}

// Stage verified, public checkpoint bytes once per deployment. Each immutable
// part fits the static file limit and can be fetched concurrently on cold starts.
const digest = "e8d2a61dad8aed5e119e0c144e539751d887dd6d10c124f024090a5f8a86f84c";
const weights = new URL("./public/weights/", import.meta.url);
const { mkdir } = await import("node:fs/promises");
await mkdir(weights, { recursive: true });
const response = await fetch(base.replace("frontend/public/models/", "backend/model/final_ef_model.pt"));
if (!response.ok) throw new Error("Cannot fetch EF weights");
const bytes = Buffer.from(await response.arrayBuffer());
if (createHash("sha256").update(bytes).digest("hex") !== digest) throw new Error("Invalid EF weights");
const split = Math.ceil(bytes.length / 2);
await Promise.all([bytes.subarray(0, split), bytes.subarray(split)].map((chunk, i) =>
  writeFile(new URL(digest + "-" + i + ".dat", weights), chunk)
));
