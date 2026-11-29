// Validación del cuerpo de crear-reserva. Módulo puro: se testea con Node.
// Las reglas de negocio (día abierto, aforo, máximo de personas…) las vuelve a
// comprobar crear_reserva() en SQL; aquí solo se mira la forma de los datos.

import { normalizarTelefono } from "./telefono.ts";

export type SolicitudReserva = {
  fecha: string; // YYYY-MM-DD
  hora: string; // HH:MM
  turno_id: number;
  personas: number;
  nombre: string;
  telefono: string; // E.164
  email: string | null;
  comentario: string | null;
  acepta_privacidad: true;
  turnstile_token: string;
};

export type Resultado =
  | { ok: true; datos: SolicitudReserva }
  | { ok: false; campos: string[] };

const CAMPOS = [
  "fecha", "hora", "turno_id", "personas", "nombre", "telefono",
  "email", "comentario", "acepta_privacidad", "turnstile_token",
] as const;

export function esFecha(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

function esHora(v: unknown): v is string {
  return typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
}

function esEntero(v: unknown, min: number, max: number): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
}

function texto(v: unknown): string | null {
  return typeof v === "string" ? v.trim() : null;
}

export function validarSolicitud(cuerpo: unknown): Resultado {
  if (typeof cuerpo !== "object" || cuerpo === null || Array.isArray(cuerpo)) {
    return { ok: false, campos: ["cuerpo"] };
  }
  const c = cuerpo as Record<string, unknown>;
  const campos: string[] = [];

  for (const k of Object.keys(c)) {
    if (!(CAMPOS as readonly string[]).includes(k)) campos.push(k); // campos que no esperamos
  }

  if (!esFecha(c.fecha)) campos.push("fecha");
  if (!esHora(c.hora)) campos.push("hora");
  if (!esEntero(c.turno_id, 1, 32767)) campos.push("turno_id");
  if (!esEntero(c.personas, 1, 100)) campos.push("personas");

  const nombre = texto(c.nombre);
  if (!nombre || nombre.length < 2 || nombre.length > 80) campos.push("nombre");

  const telefono = normalizarTelefono(c.telefono);
  if (!telefono) campos.push("telefono");

  let email: string | null = null;
  if (c.email !== undefined && c.email !== null && c.email !== "") {
    const e = texto(c.email)?.toLowerCase() ?? "";
    if (e.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) campos.push("email");
    else email = e;
  }

  let comentario: string | null = null;
  if (c.comentario !== undefined && c.comentario !== null) {
    const t = texto(c.comentario);
    if (t === null || t.length > 500) campos.push("comentario");
    else comentario = t || null;
  }

  if (c.acepta_privacidad !== true) campos.push("acepta_privacidad");

  const token = c.turnstile_token;
  if (typeof token !== "string" || token.length < 1 || token.length > 2048) campos.push("turnstile_token");

  if (campos.length) return { ok: false, campos };

  return {
    ok: true,
    datos: {
      fecha: c.fecha as string,
      hora: c.hora as string,
      turno_id: c.turno_id as number,
      personas: c.personas as number,
      nombre: nombre!,
      telefono: telefono!,
      email,
      comentario,
      acepta_privacidad: true,
      turnstile_token: token as string,
    },
  };
}
