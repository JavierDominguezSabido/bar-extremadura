// Cómo se ordena la lista de un día en el panel. Módulo puro: se testea con Node.
//   1. Pendientes (de todos los turnos), por hora.
//   2. Confirmadas, agrupadas por turno (en el orden de los turnos), por hora,
//      con la ocupación del turno (pendientes + confirmadas: las dos ocupan plaza).
//   3. Anuladas (rechazadas y canceladas), al final.
import type { Reserva, Turno } from "./tipos.ts";
import { esActiva } from "./tipos.ts";

export type GrupoTurno = { turno: Turno; reservas: Reserva[]; ocupadas: number };
export type Dia = { pendientes: Reserva[]; turnos: GrupoTurno[]; anuladas: Reserva[]; personas: number };

const porHora = (a: Reserva, b: Reserva) => a.hora.localeCompare(b.hora) || a.created_at.localeCompare(b.created_at);

export function agruparDia(reservas: Reserva[], turnos: Turno[]): Dia {
  const ordenados = [...turnos].sort((a, b) => a.orden - b.orden || a.hora_inicio.localeCompare(b.hora_inicio));
  const pendientes = reservas.filter((r) => r.estado === "pendiente").sort(porHora);
  const anuladas = reservas.filter((r) => !esActiva(r)).sort(porHora);

  const grupos: GrupoTurno[] = ordenados
    .map((turno) => {
      const delTurno = reservas.filter((r) => r.turno_id === turno.id);
      return {
        turno,
        reservas: delTurno.filter((r) => r.estado === "confirmada").sort(porHora),
        ocupadas: delTurno.filter(esActiva).reduce((s, r) => s + r.personas, 0),
      };
    })
    // Se enseñan los turnos activos y los que tienen alguna reserva activa ese día
    .filter((g) => g.turno.activo || g.ocupadas > 0);

  return {
    pendientes,
    turnos: grupos,
    anuladas,
    personas: reservas.filter(esActiva).reduce((s, r) => s + r.personas, 0),
  };
}
