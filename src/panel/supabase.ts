"use client";
// Cliente de Supabase del panel (solo en el navegador). En el frontend solo van
// la URL y la clave publishable: todo lo demás lo protegen la RLS y las funciones.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let cliente: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (!cliente) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const clave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !clave) throw new Error("Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
    cliente = createClient(url, clave, {
      auth: {
        // La sesión se queda guardada en el móvil y el token se renueva solo.
        persistSession: true,
        autoRefreshToken: true,
        // Para el enlace de "he olvidado la contraseña" (llega con el token en la URL)
        detectSessionInUrl: true,
        storageKey: "bar-extremadura-panel",
      },
    });
  }
  return cliente;
}

export const COLUMNAS_RESERVA =
  "id, created_at, fecha, hora, turno_id, personas, nombre, telefono, email, comentario, estado, origen";

export const VAPID_PUBLICA = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
// Origen de producción, para marcar los dispositivos que se suscriben desde una preview
export const ORIGEN_PRODUCCION = "https://bar-extremadura.barextremadura-monesterio.workers.dev";
