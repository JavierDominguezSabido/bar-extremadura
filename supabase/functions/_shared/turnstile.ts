// Verificación del token de Cloudflare Turnstile.
// https://developers.cloudflare.com/turnstile/get-started/server-side-validation/

const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

// Secretos de prueba oficiales de Cloudflare (1x = siempre pasa, 2x = siempre
// falla, 3x = token ya usado).
const SECRETO_DE_PRUEBA = /^[123]x0{31}AA$/;

export type ResultadoTurnstile =
  | { ok: true; prueba: boolean }
  | { ok: false; motivo: "rechazado" | "no_disponible"; codigos: string[] };

type Respuesta = {
  success?: boolean;
  hostname?: string;
  action?: string;
  "error-codes"?: string[];
  metadata?: { result_with_testing_key?: boolean };
};

export async function verificarTurnstile(opciones: {
  token: string;
  ip: string | null;
  secreto: string;
  hostnames: string[];
  accion: string;
  // Solo en local (TURNSTILE_PERMITIR_PRUEBA=si). En producción no existe, así
  // que si alguien pusiera ahí un secreto de prueba, se rechazaría todo en
  // vez de aceptarlo todo.
  permitirPrueba: boolean;
}): Promise<ResultadoTurnstile> {
  const form = new FormData();
  form.append("secret", opciones.secreto);
  form.append("response", opciones.token);
  form.append("idempotency_key", crypto.randomUUID());
  if (opciones.ip) form.append("remoteip", opciones.ip);

  let datos: Respuesta;
  try {
    const res = await fetch(SITEVERIFY, { method: "POST", body: form, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return { ok: false, motivo: "no_disponible", codigos: [`http_${res.status}`] };
    datos = await res.json();
  } catch (e) {
    return { ok: false, motivo: "no_disponible", codigos: [e instanceof Error ? e.name : "fetch"] };
  }

  const prueba = datos.metadata?.result_with_testing_key === true || SECRETO_DE_PRUEBA.test(opciones.secreto);
  if (prueba && !opciones.permitirPrueba) {
    return { ok: false, motivo: "rechazado", codigos: ["clave_de_prueba_no_permitida"] };
  }

  if (!datos.success) return { ok: false, motivo: "rechazado", codigos: datos["error-codes"] ?? [] };

  // Con las claves de prueba Cloudflare devuelve hostname "example.com" y sin
  // acción (comprobado el 29/11/2026): esas dos comprobaciones solo valen con
  // las claves reales.
  if (!prueba) {
    if (!datos.hostname || !opciones.hostnames.includes(datos.hostname)) {
      return { ok: false, motivo: "rechazado", codigos: ["hostname_no_permitido"] };
    }
    if (datos.action !== opciones.accion) {
      return { ok: false, motivo: "rechazado", codigos: ["accion_incorrecta"] };
    }
  }
  return { ok: true, prueba };
}
