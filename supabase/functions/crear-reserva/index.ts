// POST /functions/v1/crear-reserva
// Turnstile → validación → crear_reserva() (reglas, anti-abuso, aforo e insert
// en una transacción) → avisos (email + push).
// Los avisos NUNCA hacen fallar la reserva: si fallan, la reserva ya está
// guardada (el dueño la ve en el panel) y el fallo queda en los logs.
import { admin, cors, env, json, origenOk, registrar, respuestaError, SITE_URL, textoError } from "../_shared/entorno.ts";
import { errorDeReserva } from "../_shared/errores.ts";
import { validarSolicitud } from "../_shared/validacion.ts";
import { verificarTurnstile } from "../_shared/turnstile.ts";
import { fuenteDeLaIp, hashIp, ipDeLaPeticion } from "../_shared/ip.ts";
import { enviarEmail, enviarPush } from "../_shared/avisos.ts";
import type { ReservaNueva } from "../_shared/avisos-plantillas.ts";
import { listaDeOrigenes } from "../_shared/cors.ts";

const METODOS = "POST, OPTIONS";
const MAX_BYTES = 4096;
const TIEMPO_MAX_AVISOS = 9000;

Deno.serve(async (req) => {
  const c = cors(req, METODOS);
  if (req.method === "OPTIONS") return new Response(null, { status: origenOk(req) ? 204 : 403, headers: c });
  if (req.method !== "POST") return respuestaError("metodo_no_permitido", { ...c, Allow: METODOS });
  if (!origenOk(req)) return respuestaError("origen_no_permitido", c);

  // ---- Cuerpo: JSON de 4 KB como mucho --------------------------------
  if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
    return respuestaError("cuerpo_no_valido", c);
  }
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES) return respuestaError("cuerpo_demasiado_grande", c);
  let cuerpo: unknown;
  try {
    const bruto = await req.text();
    if (new TextEncoder().encode(bruto).length > MAX_BYTES) return respuestaError("cuerpo_demasiado_grande", c);
    cuerpo = JSON.parse(bruto);
  } catch {
    return respuestaError("cuerpo_no_valido", c);
  }

  const v = validarSolicitud(cuerpo);
  if (!v.ok) return respuestaError("datos_no_validos", c, { campos: v.campos });
  const d = v.datos;

  // ---- Turnstile: sin token válido no se toca la base de datos ---------
  const ip = ipDeLaPeticion(req.headers);
  const secreto = env("TURNSTILE_SECRET_KEY");
  if (!secreto) {
    registrar("error", "configuracion", { falta: "TURNSTILE_SECRET_KEY" });
    return respuestaError("error_interno", c);
  }
  const t = await verificarTurnstile({
    token: d.turnstile_token,
    ip,
    secreto,
    hostnames: listaDeOrigenes(env("ALLOWED_HOSTNAMES")),
    accion: "reserva",
    permitirPrueba: env("TURNSTILE_PERMITIR_PRUEBA") === "si",
  });
  if (!t.ok) {
    registrar("info", "turnstile_rechazado", { motivo: t.motivo, codigos: t.codigos, ip_fuente: fuenteDeLaIp(req.headers) });
    return respuestaError(t.motivo === "no_disponible" ? "captcha_no_disponible" : "captcha_no_valido", c);
  }

  // ---- Crear la reserva (todo se valida otra vez en SQL) ----------------
  const secretoIp = env("IP_HASH_SECRET");
  if (!secretoIp) registrar("error", "configuracion", { falta: "IP_HASH_SECRET" });
  const ipHash = ip && secretoIp ? await hashIp(ip, secretoIp) : null;

  let id: string;
  let turno: string;
  try {
    const db = admin();
    const r = await db.rpc("crear_reserva", {
      p_fecha: d.fecha,
      p_hora: d.hora,
      p_turno_id: d.turno_id,
      p_personas: d.personas,
      p_nombre: d.nombre,
      p_telefono: d.telefono,
      p_email: d.email,
      p_comentario: d.comentario,
      p_acepta_privacidad: d.acepta_privacidad,
      p_ip_hash: ipHash,
    });
    if (r.error) {
      const e = errorDeReserva(r.error);
      if (e.codigo === "error_interno") registrar("error", "crear_reserva_error", { error: r.error.message, code: r.error.code });
      else registrar("info", "reserva_rechazada", { codigo: e.codigo });
      return json({ ok: false, codigo: e.codigo, mensaje: e.mensaje }, e.status, c);
    }
    id = r.data as string;
    const tu = await db.from("turnos").select("nombre").eq("id", d.turno_id).single();
    turno = tu.data?.nombre ?? "";
  } catch (e) {
    registrar("error", "crear_reserva_error", { error: textoError(e) });
    return respuestaError("error_interno", c);
  }
  registrar("info", "reserva_creada", { reserva_id: id, turnstile_prueba: t.prueba, ip_fuente: fuenteDeLaIp(req.headers) });

  // ---- Avisos: la reserva ya está guardada pase lo que pase ------------
  const reserva: ReservaNueva = {
    id, fecha: d.fecha, hora: d.hora, turno, personas: d.personas,
    nombre: d.nombre, telefono: d.telefono, email: d.email, comentario: d.comentario,
  };
  const tiempo = (ms: number) => new Promise<never>((_, mal) => setTimeout(() => mal(new Error(`más de ${ms} ms`)), ms));
  const [email, push] = await Promise.allSettled([
    Promise.race([enviarEmail(reserva, SITE_URL), tiempo(TIEMPO_MAX_AVISOS)]),
    Promise.race([enviarPush(reserva, SITE_URL), tiempo(TIEMPO_MAX_AVISOS)]),
  ]);
  if (email.status === "rejected") registrar("error", "aviso_email_fallido", { reserva_id: id, error: textoError(email.reason) });
  else registrar("info", "aviso_email_enviado", { reserva_id: id });
  if (push.status === "rejected") registrar("error", "aviso_push_fallido", { reserva_id: id, error: textoError(push.reason) });
  else registrar(push.value.fallidos ? "error" : "info", "aviso_push", { reserva_id: id, ...push.value });

  return json({ ok: true }, 201, c);
});
