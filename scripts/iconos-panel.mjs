// Iconos PROVISIONALES de la app del panel (hasta que haya marca, fase 1).
// Genera public/panel/icon-192.png, icon-512.png, icon-maskable-512.png y
// apple-touch-icon.png a partir de un SVG sencillo: "BE" en blanco sobre gris
// oscuro. Se ejecuta a mano una vez (node scripts/iconos-panel.mjs) y los PNG
// se suben al repo.
import sharp from "sharp";
import { mkdir } from "node:fs/promises";

const FONDO = "#222222";
const svg = (tam, margen) => Buffer.from(`
<svg xmlns="http://www.w3.org/2000/svg" width="${tam}" height="${tam}" viewBox="0 0 100 100">
  <rect width="100" height="100" fill="${FONDO}"/>
  <text x="50" y="50" dy="0.35em" text-anchor="middle" fill="#ffffff"
        font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="${42 * (1 - margen)}">BE</text>
  <rect x="${22 + margen * 20}" y="${72 - margen * 8}" width="${56 - margen * 40}" height="4" rx="2" fill="#ffffff" opacity="0.8"/>
</svg>`);

await mkdir("public/panel", { recursive: true });
const salidas = [
  ["public/panel/icon-192.png", 192, 0],
  ["public/panel/icon-512.png", 512, 0],
  // maskable: el contenido dentro del 80 % central (zona segura)
  ["public/panel/icon-maskable-512.png", 512, 0.2],
  ["public/panel/apple-touch-icon.png", 180, 0],
];
for (const [archivo, tam, margen] of salidas) {
  await sharp(svg(tam, margen)).png({ compressionLevel: 9 }).toFile(archivo);
  console.log("ok", archivo);
}
