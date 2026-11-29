// Normaliza un teléfono a E.164 (+34604177963). Devuelve null si no es válido.
// Módulo puro: se testea con Node.
//
// - Españoles: 9 cifras que empiezan por 6, 7, 8 o 9, con o sin +34 / 0034.
// - Extranjeros: con prefijo internacional (+ o 00), de 8 a 15 cifras en total.

export function normalizarTelefono(entrada: unknown): string | null {
  if (typeof entrada !== "string" || entrada.length > 30) return null;

  let t = entrada.trim().replace(/[\s.\-()/]/g, "");
  if (t.startsWith("00")) t = "+" + t.slice(2);

  if (/^[6789]\d{8}$/.test(t)) return "+34" + t;

  if (/^\+[1-9]\d{7,14}$/.test(t)) {
    if (t.startsWith("+34")) return /^\+34[6789]\d{8}$/.test(t) ? t : null;
    return t;
  }
  return null;
}
