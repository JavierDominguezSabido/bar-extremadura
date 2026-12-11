// Cabecera Range ("bytes=0-1", "bytes=100-", "bytes=-500") → trozo a servir.
// Safari en el iPhone no reproduce un vídeo si el servidor no responde 206 a
// las peticiones por rangos, y los static assets de Workers devuelven 200.
// null = sin rango que atender (se sirve entero); "invalido" = 416.
// Módulo puro: se testea con Node en src/lib/panel/panel.test.ts.
export function leerRango(cabecera: string | null, total: number): { inicio: number; fin: number } | null | "invalido" {
  const m = cabecera ? /^bytes=(\d*)-(\d*)$/.exec(cabecera.trim()) : null;
  if (!m || (m[1] === "" && m[2] === "")) return null; // ausente, varios rangos u otra unidad
  let inicio: number, fin: number;
  if (m[1] === "") {
    inicio = Math.max(0, total - Number(m[2]));
    fin = total - 1;
  } else {
    inicio = Number(m[1]);
    fin = m[2] === "" ? total - 1 : Math.min(Number(m[2]), total - 1);
  }
  if (inicio >= total || inicio > fin) return "invalido";
  return { inicio, fin };
}
