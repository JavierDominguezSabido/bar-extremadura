// Envío de los avisos de "reserva nueva": email (Resend) y Web Push.
// Ninguno puede hacer fallar la reserva: quien los llama los recoge con
// Promise.allSettled y registra los fallos.
import { buildPushHTTPRequest } from "npm:@pushforge/builder@2.0.5";
import { admin, env, registrar } from "./entorno.ts";
import { email as plantillaEmail, estadoPush, push as plantillaPush, type ReservaNueva } from "./avisos-plantillas.ts";

const RESEND_URL = "https://api.resend.com/emails";
const REMITENTE = "Reservas Bar Extremadura <onboarding@resend.dev>";

// ---------------------------------------------------------------------
// Email (el respaldo: tiene que llegar aunque falle el push)
// ---------------------------------------------------------------------
export async function enviarEmail(r: ReservaNueva, siteUrl: string): Promise<void> {
  const clave = env("RESEND_API_KEY");
  const para = env("EMAIL_AVISOS");
  if (!clave || !para) throw new Error("Faltan RESEND_API_KEY o EMAIL_AVISOS");

  // RESEND_API_URL solo se define en local, para apuntar a un servidor de pruebas.
  const url = env("RESEND_API_URL") ?? RESEND_URL;
  const { subject, html, text } = plantillaEmail(r, siteUrl);
  const cuerpo = JSON.stringify({
    from: REMITENTE,
    to: [para],
    subject,
    html,
    text,
    ...(r.email ? { reply_to: r.email } : {}),
  });

  let ultimo = "";
  for (let intento = 1; intento <= 2; intento++) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${clave}`,
          "Content-Type": "application/json",
          // Si el primer intento sí llegó, Resend no manda el email dos veces.
          "Idempotency-Key": `reserva-${r.id}`,
        },
        body: cuerpo,
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) return;
      ultimo = `HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`;
      if (res.status < 500 && res.status !== 429) break; // error nuestro: reintentar no sirve
    } catch (e) {
      ultimo = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
    }
    if (intento === 1) await new Promise((ok) => setTimeout(ok, 500));
  }
  throw new Error(`Resend: ${ultimo}`);
}

// ---------------------------------------------------------------------
// Web Push
// ---------------------------------------------------------------------
export type ResultadoPush = { enviados: number; caducadas: number; fallidos: number };

// Reserva nueva → a todos los dispositivos suscritos (los del dueño)
export function enviarPush(r: ReservaNueva, siteUrl: string): Promise<ResultadoPush> {
  return enviarPushA(plantillaPush(r, siteUrl), { reserva_id: r.id });
}

// Envía un payload a todas las suscripciones o, con userId, solo a las de ese usuario.
// `contexto` solo sirve para los registros (ids, nunca datos personales).
export async function enviarPushA(
  payload: Record<string, unknown>,
  contexto: Record<string, string>,
  userId?: string,
): Promise<ResultadoPush> {
  const privada = env("VAPID_PRIVATE_KEY");
  const contacto = env("VAPID_SUBJECT");
  if (!privada || !contacto) throw new Error("Faltan VAPID_PRIVATE_KEY o VAPID_SUBJECT");

  let consulta = admin().from("push_suscripciones").select("id, endpoint, p256dh, auth");
  if (userId) consulta = consulta.eq("user_id", userId);
  const { data: subs, error } = await consulta;
  if (error) throw new Error(`push_suscripciones: ${error.message}`);

  let enviados = 0, caducadas = 0, fallidos = 0;

  await Promise.all((subs ?? []).map(async (s) => {
    const servicio = safeHost(s.endpoint);
    try {
      const { endpoint, headers, body } = await buildPushHTTPRequest({
        privateJWK: privada,
        subscription: { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        // TTL de 12 h: el JWT de VAPID caduca a la vez, y algunos servicios
        // rechazan los que caducan justo a las 24 h.
        message: { payload, adminContact: contacto, options: { ttl: 43_200, urgency: "high" } },
      });
      const res = await fetch(endpoint, { method: "POST", headers, body, signal: AbortSignal.timeout(8000) });
      const estado = estadoPush(res.status);
      if (estado === "ok") {
        enviados++;
      } else if (estado === "caducada") {
        caducadas++;
        await admin().from("push_suscripciones").delete().eq("id", s.id);
        registrar("info", "push_suscripcion_caducada_borrada", { suscripcion_id: s.id, servicio, status: res.status });
      } else {
        fallidos++;
        registrar("error", "push_fallido", { ...contexto, suscripcion_id: s.id, servicio, status: res.status, respuesta: (await res.text()).slice(0, 200) });
      }
    } catch (e) {
      fallidos++;
      registrar("error", "push_fallido", { ...contexto, suscripcion_id: s.id, servicio, error: e instanceof Error ? `${e.name}: ${e.message}` : String(e) });
    }
  }));

  return { enviados, caducadas, fallidos };
}

function safeHost(url: string): string {
  try { return new URL(url).host; } catch { return "?"; }
}
