// POST /functions/v1/probar-aviso
// Manda un push de prueba a los dispositivos del DUEÑO que la llama (botón
// "Enviar aviso de prueba" de la pantalla Avisos del panel).
//
// Solo el dueño autenticado:
//   - sin token, con un token no válido o caducado, o con la clave publishable → 401 no_autenticado
//   - un usuario sin app_metadata.rol = 'dueno'                                → 403 solo_dueno
// El token se valida contra Auth (auth.getUser), no basta con decodificarlo.
// verify_jwt va en false en config.jsonc (como en las otras): la comprobación la hace la función.
//
// El aviso lleva a la última reserva pendiente (si hay), para probar también
// que al tocar la notificación se abre esa reserva; si no, a la pantalla Avisos.
import { admin, cors, json, origenOk, registrar, respuestaError, SITE_URL, textoError } from "../_shared/entorno.ts";
import { enviarPushA } from "../_shared/avisos.ts";
import { urlPanel } from "../_shared/avisos-plantillas.ts";
import { hoyEnMadrid } from "../_shared/formato.ts";

const METODOS = "POST, OPTIONS";

Deno.serve(async (req) => {
  const c = cors(req, METODOS);
  if (req.method === "OPTIONS") return new Response(null, { status: origenOk(req) ? 204 : 403, headers: c });
  if (req.method !== "POST") return respuestaError("metodo_no_permitido", { ...c, Allow: METODOS });
  if (!origenOk(req)) return respuestaError("origen_no_permitido", c);

  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return respuestaError("no_autenticado", c);

  try {
    const db = admin();
    const { data, error } = await db.auth.getUser(token);
    if (error || !data?.user) return respuestaError("no_autenticado", c);
    if (data.user.app_metadata?.rol !== "dueno") {
      registrar("info", "probar_aviso_rechazado", { motivo: "sin_rol" });
      return respuestaError("solo_dueno", c);
    }

    const { data: pendiente } = await db.from("reservas")
      .select("id, fecha")
      .eq("estado", "pendiente")
      .gte("fecha", hoyEnMadrid())
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const base = SITE_URL.replace(/\/+$/, "");
    const url = pendiente ? urlPanel(SITE_URL, pendiente.fecha, pendiente.id) : `${base}/panel/avisos/`;

    const r = await enviarPushA(
      {
        title: "Prueba de avisos",
        body: "Si ves esto, los avisos de reservas funcionan en este móvil.",
        url,
        tag: "prueba-avisos",
        ...(pendiente ? { reserva_id: pendiente.id } : {}),
      },
      { contexto: "probar_aviso" },
      data.user.id,
    );
    registrar(r.fallidos ? "error" : "info", "probar_aviso", { ...r });
    return json({ ok: true, ...r }, 200, c);
  } catch (e) {
    registrar("error", "probar_aviso_error", { error: textoError(e) });
    return respuestaError("error_interno", c);
  }
});
