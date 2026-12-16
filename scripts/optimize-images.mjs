import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const assetDir = path.join(process.cwd(), "public", "assets");
const outDir = path.join(assetDir, "opt");
fs.mkdirSync(outDir, { recursive: true });

const targets = [
  ["fill-65ad4b0f0692e3d9042311cf0286d3cdd95cc291.png", 686],
  ["fill-631fa1e5d5ac0497b3b4a6e473530965f6d1ff2b.png", 686],
  ["fill-ece298d0ec2c16f10310d45724b276a6035cb503.png", 256],
  ["fill-be27ba8860cb0bea38e2b1f10fb294b3af2cac4f.png", 2400],
  ["fill-c21a88b269abfc3692336c04564af97fd6aeca87.png", 600],
  ["img-1-1720.png", 226],
  ["img-1-1724.png", 226],
  ["img-1-2077.png", 194],
  ["img-1-2347.png", 206],
  ["img-1-2418.png", 48],
  ["img-1-3117.png", 194],
  ["img-1-3343.png", 686],
  ["img-1-3854.png", 330],
  ["img-1-3858.png", 330],
  ["img-1-3984.png", 330],
  ["img-1-3988.png", 330],
  ["img-1-4076.png", 48],
];

const map = {};

for (const [file, width] of targets) {
  const source = path.join(assetDir, file);
  const metadata = await sharp(source).metadata();
  const targetWidth = Math.min(width, metadata.width ?? width);
  const targetHeight = Math.round(((metadata.height ?? targetWidth) / (metadata.width ?? targetWidth)) * targetWidth);
  const name = `${path.parse(file).name}.webp`;
  await sharp(source)
    .resize({ width: targetWidth, withoutEnlargement: true })
    .webp({ quality: 80, effort: 6 })
    .toFile(path.join(outDir, name));
  map[file] = { src: `/assets/opt/${name}`, width: targetWidth, height: targetHeight };
  const { size } = fs.statSync(path.join(outDir, name));
  console.log(`${file} -> ${name} ${targetWidth}x${targetHeight} ${Math.round(size / 1024)}KB`);
}

fs.writeFileSync(path.join(process.cwd(), "data", "image-map.json"), `${JSON.stringify(map, null, 2)}\n`);

const heroSource = path.join(assetDir, "fill-65ad4b0f0692e3d9042311cf0286d3cdd95cc291.png");
const secondSource = path.join(assetDir, "fill-631fa1e5d5ac0497b3b4a6e473530965f6d1ff2b.png");
await sharp(heroSource).resize({ width: 686 }).webp({ quality: 80, effort: 6 }).toFile(path.join(assetDir, "alert-1.webp"));
await sharp(secondSource).resize({ width: 686 }).webp({ quality: 80, effort: 6 }).toFile(path.join(assetDir, "alert-2.webp"));
console.log("alert-1.webp, alert-2.webp ready");
