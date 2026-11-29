// Validaciones de Ajustes en el panel. Son las MISMAS reglas que la base de
// datos (CHECK y triggers de las migraciones); el panel las comprueba antes para
// dar un mensaje claro, y la base de datos las vuelve a comprobar.
// Módulo puro: se testea con Node.
import type { Ajustes, Reserva, Turno } from "./tipos.ts";
import { esActiva } from "./tipos.ts";
import { diasEntre, isodow } from "./fechas.ts";

export const INTERVALOS = [5, 10, 15, 20, 30, 60];
export const DIAS_SEMANA = [
  { n: 1, corto: "L", largo: "lunes" }, { n: 2, corto: "M", largo: "martes" },
  { n: 3, corto: "X", largo: "miércoles" }, { n: 4, corto: "J", largo: "jueves" },
  { n: 5, corto: "V", largo: "viernes" }, { n: 6, corto: "S", largo: "sábado" },
  { n: 7, corto: "D", largo: "domingo" },
];

// "13:30" o "13:30:00" → 810 (minutos). null si no es una hora válida.
export function minutos(h: string): number | null {
  const m = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(h ?? "");
  if (!m) return null;
  const [hh, mm, ss] = [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)];
  if (hh > 23 || mm > 59 || ss !== 0) return null;
  return hh * 60 + mm;
}

export function aHora(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

export type TurnoEditable = Pick<Turno, "nombre" | "hora_inicio" | "hora_fin" | "intervalo_min" | "max_personas" | "dias_semana" | "activo"> & { id?: number };

// Horas que se ofrecen en la web: inicio, inicio + intervalo, …, fin
export function horasDelTurno(t: Pick<Turno, "hora_inicio" | "hora_fin" | "intervalo_min">): string[] {
  const i = minutos(t.hora_inicio), f = minutos(t.hora_fin);
  if (i === null || f === null || f < i || !INTERVALOS.includes(t.intervalo_min)) return [];
  const horas: string[] = [];
  for (let m = i; m <= f; m += t.intervalo_min) horas.push(aHora(m));
  return horas;
}

// Dos turnos activos que comparten algún día no pueden solaparse ni tocarse
export function seSolapan(a: TurnoEditable, b: TurnoEditable): boolean {
  if (!a.activo || !b.activo) return false;
  if (!a.dias_semana.some((d) => b.dias_semana.includes(d))) return false;
  const [ai, af, bi, bf] = [a.hora_inicio, a.hora_fin, b.hora_inicio, b.hora_fin].map(minutos);
  if (ai === null || af === null || bi === null || bf === null) return false;
  return ai <= bf && bi <= af;
}

export function validarTurno(t: TurnoEditable, otros: TurnoEditable[]): string[] {
  const e: string[] = [];
  const nombre = (t.nombre ?? "").trim();
  if (nombre.length < 1 || nombre.length > 40) e.push("El nombre tiene que tener entre 1 y 40 letras.");
  const i = minutos(t.hora_inicio), f = minutos(t.hora_fin);
  if (i === null) e.push("La hora de inicio no es válida.");
  if (f === null) e.push("La última hora no es válida.");
  if (!INTERVALOS.includes(t.intervalo_min)) e.push("El intervalo tiene que ser de 5, 10, 15, 20, 30 o 60 minutos.");
  if (i !== null && f !== null) {
    if (f < i) e.push("La última hora no puede ser anterior a la de inicio (un turno no puede pasar de medianoche).");
    else if (INTERVALOS.includes(t.intervalo_min) && (f - i) % t.intervalo_min !== 0) {
      const abajo = f - ((f - i) % t.intervalo_min);
      const arriba = abajo + t.intervalo_min;
      e.push(`De ${aHora(i)} a ${aHora(f)} no cuadra con un intervalo de ${t.intervalo_min} min: ` +
        `la última hora tendría que ser ${aHora(abajo)}${arriba < 24 * 60 ? ` o ${aHora(arriba)}` : ""}.`);
    }
  }
  if (!Number.isInteger(t.max_personas) || t.max_personas < 1 || t.max_personas > 500) {
    e.push("El aforo tiene que estar entre 1 y 500 personas.");
  }
  if (!t.dias_semana.length) e.push("Elige al menos un día de la semana.");
  for (const o of otros) {
    if (o.id !== undefined && o.id === t.id) continue;
    if (seSolapan(t, o)) e.push(`Se solapa con "${o.nombre}" (${o.hora_inicio.slice(0, 5)}–${o.hora_fin.slice(0, 5)}) algún día de la semana.`);
  }
  return e;
}

export function validarDiasCierre(dias: number[]): string | null {
  return [1, 2, 3, 4, 5, 6, 7].every((d) => dias.includes(d))
    ? "No se pueden cerrar los 7 días. Para no aceptar ninguna reserva online, apaga \"Aceptar reservas online\"."
    : null;
}

export type CierreEditable = { fecha_inicio: string; fecha_fin: string; turno_id: number | null; motivo: string };

export function validarCierre(c: CierreEditable, hoy: string, existentes: CierreEditable[] = []): string[] {
  const e: string[] = [];
  if (!c.fecha_inicio || !c.fecha_fin) return ["Elige las dos fechas."];
  if (c.fecha_fin < c.fecha_inicio) e.push("La fecha final no puede ser anterior a la inicial.");
  else if (diasEntre(c.fecha_inicio, c.fecha_fin) > 366) e.push("Un cierre no puede durar más de un año.");
  if (c.fecha_fin < hoy) e.push("Ese cierre ya ha pasado.");
  if ((c.motivo ?? "").length > 120) e.push("El motivo puede tener como mucho 120 letras.");
  if (existentes.some((x) => x.fecha_inicio === c.fecha_inicio && x.fecha_fin === c.fecha_fin && (x.turno_id ?? 0) === (c.turno_id ?? 0))) {
    e.push("Ya hay un cierre igual.");
  }
  return e;
}

export function validarAjustes(a: Pick<Ajustes, "antelacion_min_horas" | "dias_max_antelacion" | "max_personas_reserva">): string[] {
  const e: string[] = [];
  const entero = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;
  if (!entero(a.antelacion_min_horas, 0, 168)) e.push("La antelación mínima tiene que estar entre 0 y 168 horas (una semana).");
  if (!entero(a.dias_max_antelacion, 1, 365)) e.push("La antelación máxima tiene que estar entre 1 y 365 días.");
  if (!entero(a.max_personas_reserva, 1, 100)) e.push("El máximo de personas por reserva tiene que estar entre 1 y 100.");
  return e;
}

// Cosas que no son imposibles pero sí raras: se avisa y se deja guardar
export function avisosAjustes(a: Pick<Ajustes, "max_personas_reserva" | "reservas_abiertas" | "dias_cierre">, turnos: Turno[]): string[] {
  const av: string[] = [];
  const activos = turnos.filter((t) => t.activo);
  if (!a.reservas_abiertas) av.push("Las reservas online están apagadas: nadie puede reservar por la web.");
  if (!activos.length) av.push("No hay ningún turno activo: nadie puede reservar por la web.");
  else {
    const maxAforo = Math.max(...activos.map((t) => t.max_personas));
    if (a.max_personas_reserva > maxAforo) {
      av.push(`El máximo por reserva (${a.max_personas_reserva}) es mayor que el aforo de cualquier turno (${maxAforo}).`);
    }
    const abiertos = [1, 2, 3, 4, 5, 6, 7].filter((d) => !a.dias_cierre.includes(d));
    if (!abiertos.some((d) => activos.some((t) => t.dias_semana.includes(d)))) {
      av.push("Ningún turno activo funciona en los días que abres: nadie puede reservar por la web.");
    }
  }
  return av;
}

// Reservas activas a partir de hoy que quedarían fuera de un turno tal y como se va a guardar
export function fueraDelTurno(t: TurnoEditable & { id: number }, reservas: Reserva[], hoy: string): Reserva[] {
  const i = minutos(t.hora_inicio), f = minutos(t.hora_fin);
  return reservas.filter((r) => {
    if (r.turno_id !== t.id || !esActiva(r) || r.fecha < hoy) return false;
    const h = minutos(r.hora.slice(0, 5));
    return !t.activo || !t.dias_semana.includes(isodow(r.fecha)) || h === null || i === null || f === null || h < i || h > f;
  });
}

// Días (fecha + turno) que quedarían por encima del nuevo aforo
export function porEncimaDelAforo(turnoId: number, maxPersonas: number, reservas: Reserva[], hoy: string): { fecha: string; ocupadas: number }[] {
  const porDia = new Map<string, number>();
  for (const r of reservas) {
    if (r.turno_id !== turnoId || !esActiva(r) || r.fecha < hoy) continue;
    porDia.set(r.fecha, (porDia.get(r.fecha) ?? 0) + r.personas);
  }
  return [...porDia].filter(([, n]) => n > maxPersonas).map(([fecha, ocupadas]) => ({ fecha, ocupadas })).sort((a, b) => a.fecha.localeCompare(b.fecha));
}

// Reservas activas que caen en unos días de cierre semanales o en un cierre por fechas
export function afectadasPorCierre(
  reservas: Reserva[], hoy: string,
  cierre: { dias_semana?: number[]; fecha_inicio?: string; fecha_fin?: string; turno_id?: number | null },
): Reserva[] {
  return reservas.filter((r) => {
    if (!esActiva(r) || r.fecha < hoy) return false;
    if (cierre.dias_semana) return cierre.dias_semana.includes(isodow(r.fecha));
    if (cierre.fecha_inicio && cierre.fecha_fin) {
      return r.fecha >= cierre.fecha_inicio && r.fecha <= cierre.fecha_fin && (cierre.turno_id == null || cierre.turno_id === r.turno_id);
    }
    return false;
  });
}
