// Enlaces de WhatsApp y de llamada, y los textos que el dueño manda al cliente.
// El teléfono se normaliza con el MISMO código que la Edge Function.
// Módulo puro: se testea con Node.
import { normalizarTelefono } from "../../../supabase/functions/_shared/telefono.ts";
import { fechaLarga } from "../../../supabase/functions/_shared/formato.ts";
import { hhmm } from "./fechas.ts";

export { normalizarTelefono };

export type TipoMensaje = "confirmar" | "rechazar" | "cancelar" | "cambio";

export type DatosMensaje = { nombre: string; fecha: string; hora: string; personas: number };

const BAR = "Bar Extremadura";

// "sábado 5 de diciembre" (sin el año si es el año en curso)
export function fechaParaMensaje(fecha: string, hoy: string): string {
  const larga = fechaLarga(fecha);
  return fecha.slice(0, 4) === hoy.slice(0, 4) ? larga.replace(/ de \d{4}$/, "") : larga;
}

const personas = (n: number) => `${n} ${n === 1 ? "persona" : "personas"}`;

// Solo el nombre de pila: "Ana Pérez" → "Ana"
export function nombreDePila(nombre: string): string {
  return nombre.trim().split(/\s+/)[0] ?? "";
}

export function textoWhatsApp(tipo: TipoMensaje, r: DatosMensaje, hoy: string): string {
  const hola = `Hola, ${nombreDePila(r.nombre)}.`;
  const cuando = `el ${fechaParaMensaje(r.fecha, hoy)} a las ${hhmm(r.hora)}`;
  switch (tipo) {
    case "confirmar":
      return `${hola} Te confirmamos la reserva en ${BAR} para ${cuando}, ${personas(r.personas)}. ` +
        "Si al final no podéis venir, avísanos por aquí, por favor. ¡Hasta pronto!";
    case "rechazar":
      return `${hola} Lo sentimos mucho, pero no nos queda sitio para ${cuando} (${personas(r.personas)}). ` +
        "Si te viene bien otra hora u otro día, dínoslo por aquí y lo miramos.";
    case "cancelar":
      return `${hola} Te escribimos del ${BAR}: tenemos que anular tu reserva del ${fechaParaMensaje(r.fecha, hoy)} ` +
        `a las ${hhmm(r.hora)}. Disculpa las molestias. Si quieres, te buscamos otro hueco.`;
    case "cambio":
      return `${hola} Te escribimos del ${BAR}: tu reserva queda para ${cuando}, ${personas(r.personas)}. ` +
        "Si no te viene bien, dínoslo por aquí. ¡Hasta pronto!";
  }
}

// https://wa.me/34604177963?text=… (o null si el teléfono no es válido)
export function enlaceWhatsApp(telefono: string, texto?: string): string | null {
  const e164 = normalizarTelefono(telefono);
  if (!e164) return null;
  const base = `https://wa.me/${e164.slice(1)}`;
  return texto ? `${base}?text=${encodeURIComponent(texto)}` : base;
}

export function enlaceLlamar(telefono: string): string | null {
  const e164 = normalizarTelefono(telefono);
  return e164 ? `tel:${e164}` : null;
}

// "+34604177963" → "604 17 79 63"; los extranjeros, tal cual
export function telefonoLegible(telefono: string): string {
  const e164 = normalizarTelefono(telefono);
  if (!e164) return telefono;
  if (e164.startsWith("+34")) {
    const n = e164.slice(3);
    return `${n.slice(0, 3)} ${n.slice(3, 5)} ${n.slice(5, 7)} ${n.slice(7)}`;
  }
  return e164;
}
