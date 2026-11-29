// GET /functions/v1/disponibilidad
//   ?fecha=YYYY-MM-DD               → turnos y horas libres de ese día
//   ?desde=YYYY-MM-DD&hasta=…       → días con alguna hora libre (calendario, ≤ 62 días)
// Solo devuelve fecha, turno, hora y cuántas personas caben: nunca datos de reservas.
import { admin, cors, json, origenOk, registrar, respuestaError, textoError } from "../_shared/entorno.ts";
import { diasDisponibles, diasEntre, type FilaDisponibilidad, turnosDelDia } from "../_shared/disponibilidad.ts";
import { esFecha } from "../_shared/validacion.ts";

const METODOS = "GET, OPTIONS";

Deno.serve(async (req) => {
  const c = cors(req, METODOS);
  if (req.method === "OPTIONS") return new Response(null, { status: origenOk(req) ? 204 : 403, headers: c });
  if (req.method !== "GET") return respuestaError("metodo_no_permitido", { ...c, Allow: METODOS });

  const q = new URL(req.url).searchParams;
  const fecha = q.get("fecha");
  const desde = fecha ?? q.get("desde");
  const hasta = fecha ?? q.get("hasta");
  if (!esFecha(desde) || !esFecha(hasta) || diasEntre(desde, hasta) < 0 || diasEntre(desde, hasta) > 62) {
    return respuestaError("parametros_no_validos", c);
  }

  try {
    const db = admin();
    const [disp, ajustes] = await Promise.all([
      db.rpc("disponibilidad", { p_desde: desde, p_hasta: hasta }),
      db.from("ajustes").select("max_personas_reserva").single(),
    ]);
    if (disp.error) throw new Error(disp.error.message);
    if (ajustes.error) throw new Error(ajustes.error.message);

    const filas = (disp.data ?? []) as FilaDisponibilidad[];
    const max_personas_reserva = ajustes.data.max_personas_reserva as number;
    const cuerpo = fecha
      ? { fecha, max_personas_reserva, turnos: turnosDelDia(filas, fecha) }
      : { desde, hasta, max_personas_reserva, dias: diasDisponibles(filas) };

    // 15 s de caché como mucho: cambia en cuanto alguien reserva.
    return json(cuerpo, 200, { ...c, "Cache-Control": "public, max-age=15" });
  } catch (e) {
    registrar("error", "disponibilidad_error", { error: textoError(e) });
    return respuestaError("error_interno", c);
  }
});
