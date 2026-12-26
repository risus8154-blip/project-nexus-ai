import { createHash } from "node:crypto";
import { mkdir, cp, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";

const root = process.cwd();
const packageRoot = resolve(root, "node_modules/@mediapipe/tasks-vision");
const sourceWasm = join(packageRoot, "wasm");
const target = resolve(root, "public/models/novara-face");
const targetWasm = join(target, "wasm");
const modelUrl = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const expectedSha256 = "64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff";

await mkdir(targetWasm, { recursive: true });
await cp(sourceWasm, targetWasm, { recursive: true, force: true });
const response = await fetch(modelUrl, { redirect: "error" });
if (!response.ok) throw new Error(`NOVARA Face Landmarker model download failed: HTTP ${response.status}`);
const model = Buffer.from(await response.arrayBuffer());
const actualSha256 = createHash("sha256").update(model).digest("hex");
if (actualSha256 !== expectedSha256) {
  throw new Error(`NOVARA Face Landmarker checksum mismatch: ${actualSha256}`);
}
await writeFile(join(target, "face_landmarker.task"), model);
const licenseResponse = await fetch("https://www.apache.org/licenses/LICENSE-2.0.txt", { redirect: "error" });
if (!licenseResponse.ok) throw new Error("Could not fetch the Apache-2.0 license text for the pinned MediaPipe runtime.");
const licenseText = await licenseResponse.text();
if (!licenseText.includes("Apache License") || !licenseText.includes("Version 2.0")) throw new Error("Unexpected Apache-2.0 license response.");
await writeFile(join(target, "LICENSE-MEDIAPIPE.txt"), licenseText);
await writeFile(join(target, "NOTICE.md"), [
  "NOVARA local face-landmark fitting assets",
  "",
  "Web runtime: @mediapipe/tasks-vision 0.10.21 (Apache-2.0), pinned exactly.",
  "Model: MediaPipe Face Landmarker float16 v1; SHA-256: " + expectedSha256,
  "Model source: " + modelUrl,
  "Model card: https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker",
  "The model and WASM files are served from this application's own origin. No CDN or remote model URL is used by the runtime.",
  "Camera frames and landmark arrays stay in browser memory and are never uploaded by this feature.",
  "",
  "Before public distribution, review all notices for the compiled WASM bundle and its embedded third-party components. See MediaPipe issue #6424 for the outstanding artifact-level notice discussion.",
  "https://github.com/google-ai-edge/mediapipe/issues/6424",
  ""
].join("\n"));
console.log("NOVARA local Face Landmarker assets prepared; model SHA-256 verified.");
