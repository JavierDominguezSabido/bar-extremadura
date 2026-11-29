// Errores de Supabase (PostgREST / funciones SQL) → mensaje en español para el
// dueño. Nunca se enseña el error en crudo. Módulo puro: se testea con Node.

export type ErrorPanel = {
  codigo: string;
  mensaje: string;
  plazas?: { ocupadas: number; max_personas: number }; // solo en sin_plazas
};

const MENSAJES: Record<string, string> = {
  sin_conexion: "No hay conexión. No se ha guardado: inténtalo otra vez.",
  sesion: "La sesión ha caducado. Vuelve a entrar.",
  solo_dueno: "Esta cuenta no tiene acceso al panel.",
  sin_plazas: "No hay plazas suficientes en ese turno.",
  ya_existe: "Ese teléfono ya tiene otra reserva activa en ese día y turno.",
  datos_no_validos: "Revisa los datos: hay alguno que no es válido.",
  turno_no_valido: "Ese turno no existe o está desactivado.",
  dia_sin_turno: "Ese turno no funciona ese día de la semana.",
  hora_no_valida: "Esa hora está fuera del turno.",
  fecha_pasada: "No se puede apuntar una reserva en un día que ya ha pasado.",
  demasiado_lejos: "Como mucho, con un año de antelación.",
  no_existe: "Esa reserva ya no existe.",
  no_editable: "Esa reserva ya no se puede cambiar (está anulada o es de un día pasado).",
  cambio_no_permitido: "Ese cambio de estado no está permitido.",
  ya_cambiada: "Esta reserva acaba de cambiar (quizá desde otro móvil). Revisa la lista.",
  turnos_solapados: "Ese turno se solapa con otro turno activo algún día de la semana.",
  duplicado: "Ya existe uno igual.",
  datos_imposibles: "Esos datos no se pueden guardar: revisa las horas, el intervalo y los días.",
  turno_con_reservas: "Ese turno tiene reservas y no se puede borrar. Desactívalo.",
  error: "Algo ha fallado. Inténtalo otra vez.",
};

export function mensaje(codigo: string): string {
  return MENSAJES[codigo] ?? MENSAJES.error;
}

type ErrorSupabase = { code?: string; message?: string; details?: string | null; name?: string } | null | undefined;

export function leerError(e: ErrorSupabase | unknown): ErrorPanel {
  const err = (e ?? {}) as NonNullable<ErrorSupabase>;
  const texto = `${err.name ?? ""} ${err.message ?? ""}`;
  // fetch sin red (supabase-js lo devuelve como error con este texto)
  if (/Failed to fetch|NetworkError|Load failed|fetch failed|TypeError: Network/i.test(texto)) return de("sin_conexion");
  if (err.code === "PGRST301" || err.code === "PGRST303" || /JWT expired|invalid JWT/i.test(texto)) return de("sesion");

  if (err.code === "P0001" && err.message && MENSAJES[err.message]) {
    const r = de(err.message);
    if (err.message === "sin_plazas" && err.details) {
      try {
        const d = JSON.parse(err.details);
        if (Number.isFinite(d.ocupadas) && Number.isFinite(d.max_personas)) r.plazas = { ocupadas: d.ocupadas, max_personas: d.max_personas };
      } catch { /* sin detalle */ }
    }
    return r;
  }
  if (err.code === "42501") return de(err.message === "solo_dueno" ? "solo_dueno" : "sesion");
  if (err.code === "23505") return de(/reservas_una_activa/.test(err.message ?? "") ? "ya_existe" : "duplicado");
  if (err.code === "23514") return de("datos_imposibles");
  if (err.code === "23503") return de("turno_con_reservas");
  return de("error");
}

function de(codigo: string): ErrorPanel {
  return { codigo, mensaje: mensaje(codigo) };
}
