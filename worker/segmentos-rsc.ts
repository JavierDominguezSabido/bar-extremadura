// Precargas de Next (RSC por segmento). Next 16.4 con `output: 'export'` las
// escribe como carpetas (panel/ajustes/__next.panel/ajustes/__PAGE__.txt), pero
// el cliente las pide con puntos (panel/ajustes/__next.panel.ajustes.__PAGE__.txt)
// y daban 404: la navegación funcionaba, pero sin precarga. Si una versión nueva
// de Next lo arregla, esto deja de usarse solo (el archivo ya existirá con ese nombre).
// Módulo puro (sin tipos del Worker): se testea con Node en src/lib/panel/panel.test.ts.
export function rutaSegmentoRsc(pathname: string): string | null {
  const m = /^(.*\/)__next\.([^/]+\.__PAGE__)\.txt$/.exec(pathname);
  if (!m || !m[2].includes(".")) return null;
  return `${m[1]}__next.${m[2].split(".").join("/")}.txt`;
}
