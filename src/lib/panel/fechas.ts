// Fechas del panel. Las fechas de reserva son fechas "de pared" de Madrid
// (YYYY-MM-DD); se operan como texto y en UTC para que no se muevan con la
// zona del móvil ni con los cambios de hora. Módulo puro: se testea con Node.

export const ZONA = "Europe/Madrid";
// El "hoy" del panel cambia a las 04:00 (a las 00:30, recogiendo después de la
// cena, el dueño tiene que seguir viendo las reservas de esa noche).
export const HORA_CORTE = 4;

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const DIAS_CORTOS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export function esFecha(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + "T12:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

// Fecha y hora de Madrid en este instante
export function ahoraEnMadrid(ahora: Date = new Date()): { fecha: string; hora: number; minuto: number } {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(ahora).map((x) => [x.type, x.value]),
  );
  return { fecha: `${p.year}-${p.month}-${p.day}`, hora: Number(p.hour), minuto: Number(p.minute) };
}

// Día de calendario de Madrid (para la base de datos: "no editable si es de un día pasado")
export function hoyEnMadrid(ahora: Date = new Date()): string {
  return ahoraEnMadrid(ahora).fecha;
}

// Día que el panel enseña por defecto (con el corte de las 04:00)
export function diaDelPanel(ahora: Date = new Date()): string {
  const m = ahoraEnMadrid(ahora);
  return m.hora < HORA_CORTE ? masDias(m.fecha, -1) : m.fecha;
}

export function masDias(fecha: string, n: number): string {
  return new Date(Date.parse(fecha + "T12:00:00Z") + n * 86_400_000).toISOString().slice(0, 10);
}

// 1 = lunes … 7 = domingo
export function isodow(fecha: string): number {
  return ((new Date(fecha + "T12:00:00Z").getUTCDay() + 6) % 7) + 1;
}

export function diasEntre(desde: string, hasta: string): number {
  return Math.round((Date.parse(hasta + "T12:00:00Z") - Date.parse(desde + "T12:00:00Z")) / 86_400_000);
}

// "sáb 5 dic"
export function fechaCorta(fecha: string): string {
  const d = new Date(fecha + "T12:00:00Z");
  return `${DIAS_CORTOS[d.getUTCDay()]} ${d.getUTCDate()} ${MESES_CORTOS[d.getUTCMonth()]}`;
}

// "Hoy", "Mañana", "Ayer" o el día de la semana con mayúscula
export function nombreDia(fecha: string, hoy: string): string {
  const n = diasEntre(hoy, fecha);
  if (n === 0) return "Hoy";
  if (n === 1) return "Mañana";
  if (n === -1) return "Ayer";
  const dia = DIAS[new Date(fecha + "T12:00:00Z").getUTCDay()];
  return dia[0].toUpperCase() + dia.slice(1);
}

// "13:00:00" → "13:00"
export function hhmm(h: string): string {
  return h.slice(0, 5);
}

// "hace un momento", "hace 5 min", "hace 2 h", "hace 3 días"
export function haceCuanto(desde: string, ahora: Date = new Date()): string {
  const min = Math.floor((ahora.getTime() - new Date(desde).getTime()) / 60_000);
  if (min < 1) return "hace un momento";
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? "hace 1 día" : `hace ${d} días`;
}
