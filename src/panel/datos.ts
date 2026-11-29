"use client";
// Consultas y cambios del panel contra Supabase (con la sesión del dueño).
// Todos devuelven { error: ErrorPanel } en vez de lanzar.
import { COLUMNAS_RESERVA, supabase } from "./supabase";
import { leerError, type ErrorPanel } from "@/lib/panel/errores";
import type { Ajustes, Cierre, Estado, Reserva, Turno } from "@/lib/panel/tipos";

export type Resultado<T> = { ok: true; datos: T } | { ok: false; error: ErrorPanel };

const ok = <T,>(datos: T): Resultado<T> => ({ ok: true, datos });
const mal = (e: unknown): Resultado<never> => ({ ok: false, error: leerError(e) });

async function intentar<T>(f: () => Promise<T>): Promise<Resultado<T>> {
  try { return ok(await f()); } catch (e) { return mal(e); }
}

function o<T>(r: { data: T | null; error: unknown }): T {
  if (r.error) throw r.error;
  return r.data as T;
}

export type DatosDia = {
  reservas: Reserva[];
  turnos: Turno[];
  cierres: Cierre[];   // los que cubren ese día
  ajustes: Ajustes;
  pendientesOtrosDias: { id: string; fecha: string }[];
};

export function cargarDia(fecha: string, hoyCalendario: string): Promise<Resultado<DatosDia>> {
  const sb = supabase();
  return intentar(async () => {
    const [r, t, c, a, p] = await Promise.all([
      sb.from("reservas").select(COLUMNAS_RESERVA).eq("fecha", fecha).order("hora"),
      sb.from("turnos").select("*").order("orden").order("hora_inicio"),
      sb.from("cierres").select("*").lte("fecha_inicio", fecha).gte("fecha_fin", fecha),
      sb.from("ajustes").select("dias_cierre, antelacion_min_horas, dias_max_antelacion, max_personas_reserva, reservas_abiertas").single(),
      sb.from("reservas").select("id, fecha").eq("estado", "pendiente").gte("fecha", hoyCalendario).neq("fecha", fecha).order("fecha").limit(50),
    ]);
    return {
      reservas: o(r) as Reserva[], turnos: o(t) as Turno[], cierres: o(c) as Cierre[],
      ajustes: o(a) as Ajustes, pendientesOtrosDias: o(p) as { id: string; fecha: string }[],
    };
  });
}

export function buscarReserva(id: string): Promise<Resultado<Reserva | null>> {
  return intentar(async () => o(await supabase().from("reservas").select(COLUMNAS_RESERVA).eq("id", id).maybeSingle()) as Reserva | null);
}

// Solo cambia si sigue en el estado que se veía: si otro móvil ya la cambió, no pisa nada.
export async function cambiarEstado(r: Reserva, nuevo: Estado): Promise<Resultado<"hecho" | "ya_cambiada">> {
  return intentar(async () => {
    const filas = o(await supabase().from("reservas").update({ estado: nuevo }).eq("id", r.id).eq("estado", r.estado).select("id")) as { id: string }[];
    return filas.length ? "hecho" : "ya_cambiada";
  });
}

export type DatosReservaManual = {
  fecha: string; hora: string; turno_id: number; personas: number;
  nombre: string; telefono: string; email: string | null; comentario: string | null;
};

export function crearReservaManual(d: DatosReservaManual, forzar: boolean): Promise<Resultado<string>> {
  return intentar(async () => o(await supabase().rpc("crear_reserva_manual", {
    p_fecha: d.fecha, p_hora: d.hora, p_turno_id: d.turno_id, p_personas: d.personas, p_nombre: d.nombre,
    p_telefono: d.telefono, p_email: d.email, p_comentario: d.comentario, p_forzar: forzar,
  })) as string);
}

export function editarReserva(id: string, d: Pick<DatosReservaManual, "fecha" | "hora" | "turno_id" | "personas" | "comentario">, forzar: boolean): Promise<Resultado<null>> {
  return intentar(async () => {
    o(await supabase().rpc("editar_reserva", {
      p_id: id, p_fecha: d.fecha, p_hora: d.hora, p_turno_id: d.turno_id, p_personas: d.personas,
      p_comentario: d.comentario, p_forzar: forzar,
    }));
    return null;
  });
}

// "Cerrar reservas online" de un día (todo el día o un turno) = un cierre de ese día
export function cerrarDia(fecha: string, turnoId: number | null): Promise<Resultado<null>> {
  return intentar(async () => {
    const r = await supabase().from("cierres").insert({ fecha_inicio: fecha, fecha_fin: fecha, turno_id: turnoId, motivo: "Cerrado desde el panel" });
    if (r.error && r.error.code !== "23505") throw r.error; // ya estaba cerrado: vale igual
    return null;
  });
}

export function borrarCierre(id: number): Promise<Resultado<null>> {
  return intentar(async () => { o(await supabase().from("cierres").delete().eq("id", id).select("id")); return null; });
}

// --------------------------- Ajustes ---------------------------------
export type DatosAjustes = { turnos: Turno[]; ajustes: Ajustes; cierres: Cierre[] };

export function cargarAjustes(hoy: string): Promise<Resultado<DatosAjustes>> {
  const sb = supabase();
  return intentar(async () => {
    const [t, a, c] = await Promise.all([
      sb.from("turnos").select("*").order("orden").order("hora_inicio"),
      sb.from("ajustes").select("dias_cierre, antelacion_min_horas, dias_max_antelacion, max_personas_reserva, reservas_abiertas").single(),
      sb.from("cierres").select("*").gte("fecha_fin", hoy).order("fecha_inicio"),
    ]);
    return { turnos: o(t) as Turno[], ajustes: o(a) as Ajustes, cierres: o(c) as Cierre[] };
  });
}

// Reservas activas de hoy en adelante (para avisar de las que quedan afectadas por un cambio)
export function reservasFuturas(hoy: string, turnoId?: number): Promise<Resultado<Reserva[]>> {
  return intentar(async () => {
    let q = supabase().from("reservas").select(COLUMNAS_RESERVA).gte("fecha", hoy).in("estado", ["pendiente", "confirmada"]);
    if (turnoId !== undefined) q = q.eq("turno_id", turnoId);
    return o(await q.order("fecha").order("hora")) as Reserva[];
  });
}

export function guardarAjustes(cambios: Partial<Ajustes>): Promise<Resultado<null>> {
  return intentar(async () => { o(await supabase().from("ajustes").update(cambios).eq("id", true).select("id")); return null; });
}

export type TurnoGuardable = Omit<Turno, "id" | "orden"> & { id?: number; orden?: number };

export function guardarTurno(t: TurnoGuardable): Promise<Resultado<null>> {
  const sb = supabase();
  const fila = {
    nombre: t.nombre.trim(), hora_inicio: t.hora_inicio, hora_fin: t.hora_fin, intervalo_min: t.intervalo_min,
    max_personas: t.max_personas, dias_semana: [...t.dias_semana].sort(), activo: t.activo,
    ...(t.orden !== undefined ? { orden: t.orden } : {}),
  };
  return intentar(async () => {
    if (t.id) o(await sb.from("turnos").update(fila).eq("id", t.id).select("id"));
    else o(await sb.from("turnos").insert(fila).select("id"));
    return null;
  });
}

export function borrarTurno(id: number): Promise<Resultado<null>> {
  return intentar(async () => { o(await supabase().from("turnos").delete().eq("id", id).select("id")); return null; });
}

export function crearCierre(c: { fecha_inicio: string; fecha_fin: string; turno_id: number | null; motivo: string }): Promise<Resultado<null>> {
  return intentar(async () => {
    o(await supabase().from("cierres").insert({ ...c, motivo: c.motivo.trim() || null }).select("id"));
    return null;
  });
}

// --------------------------- Avisos ----------------------------------
export type Dispositivo = { id: number; endpoint: string; dispositivo: string | null; created_at: string };

export function cargarDispositivos(): Promise<Resultado<Dispositivo[]>> {
  return intentar(async () => o(await supabase().from("push_suscripciones").select("id, endpoint, dispositivo, created_at").order("created_at")) as Dispositivo[]);
}

export function borrarDispositivo(id: number): Promise<Resultado<null>> {
  return intentar(async () => { o(await supabase().from("push_suscripciones").delete().eq("id", id).select("id")); return null; });
}

export function probarAviso(): Promise<Resultado<{ enviados: number; caducadas: number; fallidos: number }>> {
  return intentar(async () => {
    const { data, error } = await supabase().functions.invoke("probar-aviso", { body: {} });
    if (error) throw error;
    return data as { enviados: number; caducadas: number; fallidos: number };
  });
}
