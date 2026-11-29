// Formatos de fecha/hora y HTML. Módulo puro: se testea con Node.
// Las fechas de reserva son fechas "de pared" de Madrid (YYYY-MM-DD): se
// formatean en UTC para que el día no se mueva con la zona del servidor.

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const DIAS_CORTOS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
  "septiembre", "octubre", "noviembre", "diciembre"];
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function partes(fecha: string) {
  const d = new Date(fecha + "T12:00:00Z");
  return { dia: d.getUTCDate(), semana: d.getUTCDay(), mes: d.getUTCMonth(), anio: d.getUTCFullYear() };
}

// "sábado 5 de diciembre de 2026"
export function fechaLarga(fecha: string): string {
  const p = partes(fecha);
  return `${DIAS[p.semana]} ${p.dia} de ${MESES[p.mes]} de ${p.anio}`;
}

// "sáb 5 dic"
export function fechaCorta(fecha: string): string {
  const p = partes(fecha);
  return `${DIAS_CORTOS[p.semana]} ${p.dia} ${MESES_CORTOS[p.mes]}`;
}

// "13:00:00" o "13:00" → "13:00"
export function hora(h: string): string {
  return h.slice(0, 5);
}

// Fecha de hoy en Madrid (YYYY-MM-DD)
export function hoyEnMadrid(ahora: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(ahora);
}

export function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
