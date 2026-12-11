// Imágenes de la marca a partir del logotipo (npm run marca). Se ejecuta a mano
// en local y los archivos se suben al repo:
//   public/panel/icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png (PWA del panel)
//   public/icono-32.png, icono-192.png, apple-touch-icon.png (web pública)
//   public/og.jpg (1200×630, para compartir el enlace)
// Las letras son Ibarra Real Nova (src/fonts): Sharp no sabe usar fuentes web,
// así que se pintan con Chrome sin ventana (--headless) y Sharp las comprime.
import sharp from "sharp";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const CHROME = [
  process.env.CHROME,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].find((c) => c && existsSync(c));
if (!CHROME) throw new Error("No encuentro Chrome: pon su ruta en la variable CHROME");

const fuente = (archivo) => readFileSync(`src/fonts/${archivo}`).toString("base64");
const CSS = `
@font-face { font-family: Ibarra; font-weight: 400; src: url(data:font/woff2;base64,${fuente("ibarra-real-nova-latin-400-normal.woff2")}); }
@font-face { font-family: Ibarra; font-weight: 600; src: url(data:font/woff2;base64,${fuente("ibarra-real-nova-latin-600-normal.woff2")}); }
html, body { margin: 0; }
body { font-family: Ibarra; }`;

const FONDO = "#15110d", TEXTO = "#efe6d3"; // noche y hueso, como la portada

// Icono: la E del logotipo en hueso sobre noche. `zona` < 1 encoge el dibujo
// (maskable: todo dentro del 80 % central); `conBar` añade "BAR" encima.
const icono = (zona, conBar) => `<body style="width:512px;height:512px;background:${FONDO};color:${TEXTO};
  display:flex;flex-direction:column;align-items:center;justify-content:center">
  <div style="transform:scale(${zona});display:flex;flex-direction:column;align-items:center">
    ${conBar ? `<div style="font-size:64px;letter-spacing:.5em;margin-right:-.5em;line-height:1">BAR</div>` : ""}
    <div style="font-size:${conBar ? 300 : 400}px;font-weight:600;line-height:.8;margin-top:${conBar ? 34 : 0}px">E</div>
    ${conBar ? `<div style="width:230px;border-top:7px solid ${TEXTO};margin-top:40px"></div>` : ""}
  </div></body>`;

const portada = pathToFileURL(resolve("public/media/portada-1600.webp")).href;
const og = `<body style="width:1200px;height:630px;display:grid;grid-template-columns:640px 560px;background:${FONDO};color:${TEXTO}">
  <div style="background:url(${portada}) center/cover"></div>
  <div style="display:flex;flex-direction:column;justify-content:center;padding:0 56px">
    <div style="display:inline-flex;flex-direction:column;align-items:center;align-self:flex-start;text-transform:uppercase;line-height:1">
      <span style="font-size:20px;letter-spacing:.5em;margin-right:-.5em">Bar</span>
      <span style="font-size:42px;font-weight:600;letter-spacing:.12em;margin:6px -.12em 8px 0">Extremadura</span>
      <span style="display:flex;align-items:center;gap:14px;align-self:stretch;font-size:16px;letter-spacing:.32em">
        <i style="flex:1;border-top:2px solid"></i>Monesterio<i style="flex:1;border-top:2px solid"></i></span>
    </div>
    <p style="font-size:46px;font-weight:600;line-height:1.05;margin:56px 0 18px">Comida de casa a pie de carretera</p>
    <p style="font-size:26px;margin:0;color:#b5a88f">Jamón de Monesterio y postres caseros. Reserva mesa online.</p>
  </div></body>`;

const tmp = mkdtempSync(join(tmpdir(), "marca-"));
function pintar(nombre, html, ancho, alto) {
  const archivo = join(tmp, `${nombre}.html`);
  writeFileSync(archivo, `<!doctype html><meta charset="utf-8"><style>${CSS}</style>${html}`);
  const png = join(tmp, `${nombre}.png`);
  execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files",
    `--window-size=${ancho},${alto}`, "--virtual-time-budget=3000", `--screenshot=${png}`, pathToFileURL(archivo).href], { stdio: "ignore" });
  return png;
}

const conBar = pintar("icono", icono(0.92, true), 512, 512);
const maskable = pintar("maskable", icono(0.72, true), 512, 512);
const soloE = pintar("e", icono(1, false), 512, 512);
const imagen = pintar("og", og, 1200, 630);

const png = (origen, tam, destino) => sharp(origen).resize(tam, tam).png({ compressionLevel: 9, palette: true }).toFile(destino);
await png(conBar, 192, "public/panel/icon-192.png");
await png(conBar, 512, "public/panel/icon-512.png");
await png(maskable, 512, "public/panel/icon-maskable-512.png");
await png(conBar, 180, "public/panel/apple-touch-icon.png");
await png(soloE, 32, "public/icono-32.png");
await png(conBar, 192, "public/icono-192.png");
await png(conBar, 180, "public/apple-touch-icon.png");
await sharp(imagen).resize(1200, 630).jpeg({ quality: 82, mozjpeg: true }).toFile("public/og.jpg");
rmSync(tmp, { recursive: true, force: true });
console.log("ok: iconos del panel, de la web y public/og.jpg");
