// Optimiza las fotos de material/ para la web.
//
//   npm run media            → procesa solo lo nuevo o modificado
//   npm run media -- --force → lo regenera todo
//
// Por cada foto genera AVIF y WebP en varios anchos (sin ampliar nunca) en
// public/media/, endereza según el EXIF, pasa a sRGB y quita los metadatos
// (incluido el GPS). Escribe src/media/manifest.json con los tamaños para que
// los componentes puedan montar <picture> con srcset.
//
// Se ejecuta en local: material/ no está en el repo, así que lo generado en
// public/media/ y el manifest sí se suben.

import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ORIGEN = path.join(RAIZ, "material");
const DESTINO = path.join(RAIZ, "public", "media");
const MANIFEST = path.join(RAIZ, "src", "media", "manifest.json");

const ANCHOS = [480, 960, 1600, 2400];
const FORMATOS = {
  avif: { quality: 50, effort: 6 },
  webp: { quality: 75, effort: 5 },
};
const EXTENSIONES = new Set([".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff"]);
// Formatos de foto que sharp (binario de npm) no puede leer: se avisa.
const NO_SOPORTADAS = new Set([".heic", ".heif", ".dng", ".cr2", ".nef", ".arw", ".raw"]);

const forzar = process.argv.includes("--force");

/** "Platos/Jamón Ibérico 01.JPG" → "platos/jamon-iberico-01" */
function slug(texto) {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

async function* recorrer(dir) {
  for (const entrada of await readdir(dir, { withFileTypes: true })) {
    if (entrada.name.startsWith(".")) continue;
    const ruta = path.join(dir, entrada.name);
    if (entrada.isDirectory()) yield* recorrer(ruta);
    else if (entrada.isFile()) yield ruta;
  }
}

/** Anchos a generar para una imagen de ancho `ancho`, sin ampliar. */
function anchosPara(ancho) {
  const lista = ANCHOS.filter((w) => w < ancho);
  const tope = Math.min(ancho, ANCHOS[ANCHOS.length - 1]);
  if (!lista.includes(tope)) lista.push(tope);
  return lista;
}

async function leerManifest() {
  try {
    return JSON.parse(await readFile(MANIFEST, "utf8"));
  } catch {
    return {};
  }
}

async function main() {
  if (!existsSync(ORIGEN)) {
    console.log("No existe material/. Nada que hacer.");
    return;
  }

  const anterior = await leerManifest();
  const manifest = {};
  const saltadas = [];
  const errores = [];
  let procesadas = 0;
  let sinCambios = 0;

  for await (const archivo of recorrer(ORIGEN)) {
    const relativo = path.relative(ORIGEN, archivo);
    const ext = path.extname(archivo).toLowerCase();

    if (NO_SOPORTADAS.has(ext)) {
      saltadas.push(relativo);
      continue;
    }
    if (!EXTENSIONES.has(ext)) continue; // vídeos u otros archivos: no son de este script

    const partes = relativo.split(path.sep);
    partes[partes.length - 1] = path.basename(partes[partes.length - 1], path.extname(archivo));
    const clave = partes.map(slug).join("/"); // p. ej. "platos/jamon-iberico-01"

    try {
      const { mtimeMs, size } = await stat(archivo);
      const previa = anterior[clave];
      const salidasExisten =
        previa &&
        previa.anchos.every((w) =>
          Object.keys(FORMATOS).every((f) =>
            existsSync(path.join(DESTINO, `${clave}-${w}.${f}`)),
          ),
        );

      if (!forzar && previa && previa.mtimeMs === mtimeMs && previa.bytes === size && salidasExisten) {
        manifest[clave] = previa;
        sinCambios++;
        continue;
      }

      const meta = await sharp(archivo).metadata();
      // Orientaciones EXIF 5-8 giran 90°: se intercambian ancho y alto.
      const girada = (meta.orientation ?? 1) >= 5;
      const ancho = girada ? meta.height : meta.width;
      const alto = girada ? meta.width : meta.height;
      const anchos = anchosPara(ancho);

      await mkdir(path.dirname(path.join(DESTINO, clave)), { recursive: true });

      for (const w of anchos) {
        for (const [formato, opciones] of Object.entries(FORMATOS)) {
          await sharp(archivo)
            .rotate()
            .resize({ width: w, withoutEnlargement: true })
            .toFormat(formato, opciones)
            .toFile(path.join(DESTINO, `${clave}-${w}.${formato}`));
        }
      }

      manifest[clave] = {
        src: `/media/${clave}`,
        origen: relativo.split(path.sep).join("/"),
        ancho,
        alto,
        anchos,
        formatos: Object.keys(FORMATOS),
        mtimeMs,
        bytes: size,
      };
      procesadas++;
      console.log(`✓ ${relativo} → ${clave} (${anchos.join(", ")} px)`);
    } catch (error) {
      errores.push(`${relativo}: ${error.message}`);
    }
  }

  const ordenado = Object.fromEntries(
    Object.keys(manifest)
      .sort()
      .map((k) => [k, manifest[k]]),
  );
  await mkdir(path.dirname(MANIFEST), { recursive: true });
  await writeFile(MANIFEST, JSON.stringify(ordenado, null, 2) + "\n");

  const huerfanas = Object.keys(anterior).filter((k) => !(k in manifest));

  console.log(`\nProcesadas: ${procesadas} · Sin cambios: ${sinCambios}`);
  if (saltadas.length) {
    console.warn(
      `\n⚠ Formato no soportado (expórtalas a JPG y vuelve a ejecutar):\n  ${saltadas.join("\n  ")}`,
    );
  }
  if (huerfanas.length) {
    console.warn(
      `\n⚠ Ya no están en material/ (sus archivos siguen en public/media/, bórralos a mano si sobran):\n  ${huerfanas.join("\n  ")}`,
    );
  }
  if (errores.length) {
    console.error(`\n✗ Errores:\n  ${errores.join("\n  ")}`);
    process.exitCode = 1;
  }
}

await main();
