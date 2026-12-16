import fs from "node:fs";
import path from "node:path";

const envPath = "C:/Users/hercu/Downloads/soundwave.env";
const token = fs
  .readFileSync(envPath, "utf8")
  .split(/\r?\n/)
  .find((line) => line.startsWith("FIGMA_TOKEN="))
  .slice("FIGMA_TOKEN=".length)
  .trim();

const fileKey = "ROUykpF9J8fTquHPYsLk0l";
const response = await fetch(`https://api.figma.com/v1/files/${fileKey}/images`, {
  headers: { "X-Figma-Token": token },
});
const payload = await response.json();
if (!response.ok) {
  console.error(payload);
  process.exit(1);
}

const outDir = "public/assets";
const manifest = {};
for (const [ref, url] of Object.entries(payload.meta.images)) {
  const image = await fetch(url);
  const type = image.headers.get("content-type") || "image/png";
  const ext = type.includes("jpeg") ? "jpg" : type.includes("webp") ? "webp" : "png";
  const file = `fill-${ref}.${ext}`;
  fs.writeFileSync(path.join(outDir, file), Buffer.from(await image.arrayBuffer()));
  manifest[ref] = file;
  console.log(file);
}
fs.writeFileSync("data/fill-images.json", JSON.stringify(manifest, null, 1));
