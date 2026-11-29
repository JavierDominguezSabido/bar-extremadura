// Da forma a las filas de public.disponibilidad() para el formulario.
// Módulo puro: se testea con Node. Solo salen fecha, turno, hora y plazas:
// nunca datos de reservas.

import { hora } from "./formato.ts";

export type FilaDisponibilidad = {
  fecha: string;
  turno_id: number;
  turno: string;
  hora: string;
  max_personas: number;
};

export type Turno = {
  id: number;
  nombre: string;
  horas: { hora: string; max_personas: number }[];
};

// Para el calendario: los días con alguna hora libre, en orden.
export function diasDisponibles(filas: FilaDisponibilidad[]): string[] {
  return [...new Set(filas.map((f) => f.fecha))].sort();
}

// Para un día: turnos (en el orden que vienen, que es el de turnos.orden) con sus horas.
export function turnosDelDia(filas: FilaDisponibilidad[], fecha: string): Turno[] {
  const turnos = new Map<number, Turno>();
  for (const f of filas) {
    if (f.fecha !== fecha) continue;
    if (!turnos.has(f.turno_id)) turnos.set(f.turno_id, { id: f.turno_id, nombre: f.turno, horas: [] });
    turnos.get(f.turno_id)!.horas.push({ hora: hora(f.hora), max_personas: f.max_personas });
  }
  return [...turnos.values()];
}

// Diferencia en días entre dos fechas YYYY-MM-DD (hasta − desde).
export function diasEntre(desde: string, hasta: string): number {
  return Math.round((Date.parse(hasta + "T00:00:00Z") - Date.parse(desde + "T00:00:00Z")) / 86_400_000);
}
