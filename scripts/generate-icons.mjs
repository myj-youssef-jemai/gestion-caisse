// Génère toutes les icônes à partir du logo source (scripts/logo-source.png, fond transparent).
// Usage : node scripts/generate-icons.mjs
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const root = path.resolve(import.meta.dirname, "..");
const source = path.join(root, "scripts", "logo-source.png");

// Logo recadré (marges transparentes retirées, halo conservé), centré dans un carré transparent.
const trimmed = await sharp(source).trim({ threshold: 30 }).toBuffer({ resolveWithObject: true });
const side = Math.max(trimmed.info.width, trimmed.info.height);
const square = await sharp(trimmed.data)
  .extend({
    top: Math.floor((side - trimmed.info.height) / 2),
    bottom: Math.ceil((side - trimmed.info.height) / 2),
    left: Math.floor((side - trimmed.info.width) / 2),
    right: Math.ceil((side - trimmed.info.width) / 2),
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  })
  .png()
  .toBuffer();

const png = (size) => sharp(square).resize(size, size, { kernel: "lanczos3" }).png({ compressionLevel: 9 }).toBuffer();
const write = async (rel, size) => {
  fs.writeFileSync(path.join(root, rel), await png(size));
  console.log(`${rel} (${size}×${size})`);
};

await write("public/logo.png", 256); // logo affiché dans l'application
await write("src/app/icon.png", 256); // onglet du navigateur
await write("src/app/apple-icon.png", 180); // écran d'accueil iPhone / iPad
await write("public/icon-192.png", 192); // application installée (manifeste) : Android, Chrome, Edge
await write("public/icon-512.png", 512);

// Variante « maskable » : Android découpe l'icône (cercle, goutte…) ; le logo tient dans la zone sûre (80 %).
const MASKABLE = 512;
const inner = Math.round(MASKABLE * 0.72);
fs.writeFileSync(
  path.join(root, "public/icon-maskable-512.png"),
  await sharp({
    create: { width: MASKABLE, height: MASKABLE, channels: 4, background: { r: 18, g: 18, b: 17, alpha: 1 } },
  })
    .composite([{ input: await png(inner), gravity: "center" }])
    .png({ compressionLevel: 9 })
    .toBuffer(),
);
console.log(`public/icon-maskable-512.png (${MASKABLE}×${MASKABLE})`);

// favicon.ico : 16, 32 et 48 px (format ICO contenant des PNG).
const sizes = [16, 32, 48];
const images = await Promise.all(sizes.map(png));
const header = Buffer.alloc(6 + 16 * sizes.length);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
sizes.forEach((size, i) => {
  const e = 6 + 16 * i;
  header.writeUInt8(size, e);
  header.writeUInt8(size, e + 1);
  header.writeUInt16LE(1, e + 4); // plans
  header.writeUInt16LE(32, e + 6); // bits par pixel
  header.writeUInt32LE(images[i].length, e + 8);
  header.writeUInt32LE(offset, e + 12);
  offset += images[i].length;
});
fs.writeFileSync(path.join(root, "src/app/favicon.ico"), Buffer.concat([header, ...images]));
console.log("src/app/favicon.ico (16, 32, 48)");
