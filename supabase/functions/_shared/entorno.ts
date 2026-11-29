// Configuración y utilidades que dependen del runtime de Supabase (Deno).
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.119.2";
import { cabecerasCors, listaDeOrigenes, origenPermitido } from "./cors.ts";
import { error } from "./errores.ts";

export const env = (nombre: string): string | undefined => Deno.env.get(nombre) || undefined;

export const ORIGENES = listaDeOrigenes(env("ALLOWED_ORIGINS"));
export const SITE_URL = env("SITE_URL") ?? "";

let cliente: SupabaseClient | null = null;

// Cliente con la service role: se salta RLS y es el único que puede llamar a
// disponibilidad() y crear_reserva(). Nunca sale de las Edge Functions.
export function admin(): SupabaseClient {
  if (!cliente) {
    const url = env("SUPABASE_URL");
    const clave = env("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !clave) throw new Error("Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY");
    cliente = createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return cliente;
}

export function cors(req: Request, metodos: string): Record<string, string> {
  return cabecerasCors(req.headers.get("origin"), ORIGENES, metodos);
}

export function origenOk(req: Request): boolean {
  return origenPermitido(req.headers.get("origin"), ORIGENES);
}

export function json(cuerpo: unknown, status: number, cabeceras: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...cabeceras },
  });
}

export function respuestaError(codigo: string, cabeceras: Record<string, string> = {}, extra: Record<string, unknown> = {}): Response {
  const e = error(codigo);
  return json({ ok: false, codigo: e.codigo, mensaje: e.mensaje, ...extra }, e.status, cabeceras);
}

// Registro estructurado (una línea JSON). Nunca datos personales: solo ids y códigos.
export function registrar(nivel: "info" | "error", evento: string, datos: Record<string, unknown> = {}) {
  const linea = JSON.stringify({ evento, ...datos });
  if (nivel === "error") console.error(linea);
  else console.log(linea);
}

export function textoError(e: unknown): string {
  return e instanceof Error ? `${e.name}: ${e.message}` : String(e);
}
