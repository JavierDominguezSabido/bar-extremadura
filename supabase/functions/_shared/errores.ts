// Códigos de error de las funciones → status HTTP + mensaje para el cliente.
// Los códigos de crear_reserva() llegan de Postgres (excepción P0001 con el
// código en el mensaje). Módulo puro: sin Deno ni npm, se testea con Node.

export type Error_ = { status: number; codigo: string; mensaje: string };

const LLAMANOS = "llámanos o escríbenos por WhatsApp al 604 17 79 63";
const NO_DISPONIBLE = "Esa hora ya no está disponible. Elige otra, por favor.";

const ERRORES: Record<string, { status: number; mensaje: string }> = {
  // De crear_reserva() (SQL)
  sin_plazas: { status: 409, mensaje: "Esa hora se acaba de llenar. Elige otra, por favor." },
  ya_existe: { status: 409, mensaje: `Ya tenemos una solicitud tuya para ese día y turno. Si quieres cambiarla, ${LLAMANOS}.` },
  grupo_grande: { status: 422, mensaje: `Para grupos grandes, ${LLAMANOS}.` },
  dia_cerrado: { status: 422, mensaje: NO_DISPONIBLE },
  hora_no_valida: { status: 422, mensaje: NO_DISPONIBLE },
  turno_no_valido: { status: 422, mensaje: NO_DISPONIBLE },
  demasiado_pronto: { status: 422, mensaje: `${NO_DISPONIBLE} Para hoy, ${LLAMANOS}.` },
  demasiado_lejos: { status: 422, mensaje: "Todavía no se puede reservar para ese día. Elige una fecha más cercana." },
  reservas_cerradas: { status: 422, mensaje: `Ahora mismo no admitimos reservas por la web; ${LLAMANOS}.` },
  limite_telefono: { status: 429, mensaje: `Hemos recibido varias solicitudes con este teléfono. ${mayuscula(LLAMANOS)}.` },
  limite_ip: { status: 429, mensaje: `Hemos recibido muchas solicitudes desde esta conexión. Prueba más tarde o ${LLAMANOS}.` },
  datos_no_validos: { status: 400, mensaje: "Revisa los datos del formulario." },

  // De las propias funciones
  metodo_no_permitido: { status: 405, mensaje: "Método no permitido." },
  origen_no_permitido: { status: 403, mensaje: "Origen no permitido." },
  no_autenticado: { status: 401, mensaje: "Tienes que entrar en el panel." },
  solo_dueno: { status: 403, mensaje: "Esta cuenta no tiene acceso al panel." },
  cuerpo_no_valido: { status: 400, mensaje: "La solicitud no es válida." },
  cuerpo_demasiado_grande: { status: 413, mensaje: "La solicitud es demasiado grande." },
  parametros_no_validos: { status: 400, mensaje: "Parámetros no válidos." },
  captcha_no_valido: { status: 403, mensaje: "No hemos podido comprobar que no eres un robot. Vuelve a intentarlo." },
  captcha_no_disponible: { status: 503, mensaje: "No hemos podido comprobar que no eres un robot. Vuelve a intentarlo en un momento." },
  error_interno: { status: 500, mensaje: `Ha habido un problema al enviar la solicitud. Inténtalo de nuevo o ${LLAMANOS}.` },
};

function mayuscula(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export function error(codigo: string): Error_ {
  const e = ERRORES[codigo] ?? ERRORES.error_interno;
  return { status: e.status, codigo: ERRORES[codigo] ? codigo : "error_interno", mensaje: e.mensaje };
}

// Error de supabase-js/PostgREST al llamar a crear_reserva(). Solo se aceptan
// los códigos propios (P0001); cualquier otra cosa es un error interno.
export function errorDeReserva(e: { code?: string; message?: string } | null | undefined): Error_ {
  if (e?.code === "P0001" && e.message && e.message in ERRORES) return error(e.message);
  return error("error_interno");
}

export const CODIGOS = Object.keys(ERRORES);
