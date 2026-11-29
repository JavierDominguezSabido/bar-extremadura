"use client";
// Hoja para apuntar una reserva que llega por teléfono / WhatsApp, o para cambiar
// una existente (fecha, turno, hora, personas y comentario; el cliente no se toca).
// Si el turno está lleno, avisa con las cifras y deja "Guardar igualmente".
import { useMemo, useState } from "react";
import { crearReservaManual, editarReserva } from "./datos";
import { Errores, usePanel } from "./ui";
import { fechaCorta, hhmm, isodow, masDias, nombreDia } from "@/lib/panel/fechas";
import { normalizarTelefono } from "@/lib/panel/whatsapp";
import { horasDelTurno, minutos } from "@/lib/panel/validar-ajustes";
import type { Reserva, Turno } from "@/lib/panel/tipos";

export type FinFormulario = { id: string; fecha: string; avisarCambio?: Reserva };

export function FormReserva({ reserva, fechaInicial, turnos, alTerminar }: {
  reserva?: Reserva; fechaInicial: string; turnos: Turno[]; alTerminar: (r: FinFormulario) => void;
}) {
  const { hoyCalendario } = usePanel();
  const editando = !!reserva;
  const [fecha, setFecha] = useState(reserva?.fecha ?? (fechaInicial < hoyCalendario ? hoyCalendario : fechaInicial));
  const [turnoId, setTurnoId] = useState<number | null>(reserva?.turno_id ?? null);
  const [hora, setHora] = useState(reserva ? hhmm(reserva.hora) : "");
  const [otraHora, setOtraHora] = useState(false);
  const [personas, setPersonas] = useState(reserva?.personas ?? 2);
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [email, setEmail] = useState("");
  const [comentario, setComentario] = useState(reserva?.comentario ?? "");
  const [errores, setErrores] = useState<string[]>([]);
  const [lleno, setLleno] = useState<{ ocupadas: number; max: number } | null>(null);
  const [enviando, setEnviando] = useState(false);

  // Turnos que funcionan ese día (más el de la reserva, aunque ya no esté activo)
  const disponibles = useMemo(() => {
    const dow = isodow(fecha);
    return turnos.filter((t) => (t.activo && t.dias_semana.includes(dow)) || (reserva && t.id === reserva.turno_id && fecha === reserva.fecha));
  }, [turnos, fecha, reserva]);
  const turno = disponibles.find((t) => t.id === turnoId) ?? null;
  const horas = turno ? horasDelTurno(turno) : [];
  const horaFueraDeLista = !!hora && !horas.includes(hora);

  function elegirFecha(f: string) {
    if (!f) return;
    setFecha(f);
    setLleno(null);
    const dow = isodow(f);
    if (turno && !(turno.activo && turno.dias_semana.includes(dow))) { setTurnoId(null); setHora(""); }
  }

  function validar(): string[] {
    const e: string[] = [];
    if (!fecha || fecha < hoyCalendario) e.push("Elige un día de hoy en adelante.");
    if (fecha > masDias(hoyCalendario, 366)) e.push("Como mucho, con un año de antelación.");
    if (!turno) e.push("Elige el turno.");
    const m = minutos(hora);
    if (m === null) e.push("Elige la hora.");
    else if (turno && (m < (minutos(turno.hora_inicio.slice(0, 5)) ?? 0) || m > (minutos(turno.hora_fin.slice(0, 5)) ?? 0))) {
      e.push(`La hora tiene que estar entre las ${hhmm(turno.hora_inicio)} y las ${hhmm(turno.hora_fin)}.`);
    }
    if (!Number.isInteger(personas) || personas < 1 || personas > 100) e.push("Personas: entre 1 y 100.");
    if (!editando) {
      if (nombre.trim().length < 2) e.push("Escribe el nombre (al menos 2 letras).");
      if (!normalizarTelefono(telefono)) e.push("El teléfono no es válido (9 cifras, o con prefijo si es extranjero).");
      if (email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) e.push("El email no es válido (o déjalo vacío).");
    }
    if (comentario.length > 500) e.push("El comentario puede tener como mucho 500 letras.");
    return e;
  }

  async function guardar(forzar: boolean) {
    const e = validar();
    setErrores(e);
    if (e.length || !turno) return;
    setEnviando(true);
    const comun = { fecha, hora, turno_id: turno.id, personas, comentario: comentario.trim() || null };
    const r = editando
      ? await editarReserva(reserva!.id, comun, forzar)
      : await crearReservaManual({ ...comun, nombre: nombre.trim(), telefono: normalizarTelefono(telefono)!, email: email.trim() || null }, forzar);
    setEnviando(false);
    if (!r.ok) {
      if (r.error.codigo === "sin_plazas" && r.error.plazas) {
        setLleno({ ocupadas: r.error.plazas.ocupadas, max: r.error.plazas.max_personas });
        return;
      }
      setErrores([r.error.mensaje]);
      return;
    }
    const id = editando ? reserva!.id : (r.datos as string);
    const cambioDeHueco = editando && (fecha !== reserva!.fecha || hora !== hhmm(reserva!.hora) || personas !== reserva!.personas);
    alTerminar({
      id, fecha,
      avisarCambio: editando && reserva!.estado === "confirmada" && cambioDeHueco
        ? { ...reserva!, fecha, hora: hora + ":00", personas, turno_id: turno.id } : undefined,
    });
  }

  if (lleno && turno) {
    return (
      <div>
        <p className="pnl-aviso pnl-aviso-atencion" role="alert">
          <strong>{turno.nombre}, {nombreDia(fecha, hoyCalendario).toLowerCase()} {fechaCorta(fecha)}: no hay plazas suficientes.</strong><br />
          Hay {lleno.ocupadas} de {lleno.max} personas; con esta reserva quedaría en <strong>{lleno.ocupadas + personas} de {lleno.max}</strong>.
        </p>
        <div className="pnl-acciones">
          <button type="button" className="pnl-btn pnl-btn-primario pnl-btn-grande" disabled={enviando} onClick={() => guardar(true)}>Guardar igualmente</button>
          <button type="button" className="pnl-btn pnl-btn-grande" onClick={() => setLleno(null)}>Volver</button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); guardar(false); }} noValidate>
      {editando && (
        <p className="pnl-suave">{reserva!.nombre} · {reserva!.telefono}{reserva!.estado === "pendiente" ? " · sigue pendiente" : ""}</p>
      )}

      <label className="pnl-campo">
        <span>Día</span>
        <input type="date" value={fecha} min={hoyCalendario} max={masDias(hoyCalendario, 366)} onChange={(e) => elegirFecha(e.target.value)} required />
        <small>{nombreDia(fecha, hoyCalendario)} {fechaCorta(fecha)}</small>
      </label>

      <fieldset className="pnl-campo" style={{ border: 0, padding: 0, margin: "0 0 14px" }}>
        <legend style={{ fontWeight: 600, marginBottom: 6 }}>Turno</legend>
        {disponibles.length === 0 && <p className="pnl-aviso pnl-aviso-atencion">Ese día no funciona ningún turno.</p>}
        <div className="pnl-chips">
          {disponibles.map((t) => (
            <button key={t.id} type="button" className="pnl-chip" aria-pressed={t.id === turnoId}
              onClick={() => { setTurnoId(t.id); setLleno(null); if (!horasDelTurno(t).includes(hora)) setHora(""); }}>
              {t.nombre}
            </button>
          ))}
        </div>
      </fieldset>

      {turno && (
        <fieldset className="pnl-campo" style={{ border: 0, padding: 0, margin: "0 0 14px" }}>
          <legend style={{ fontWeight: 600, marginBottom: 6 }}>Hora</legend>
          <div className="pnl-horas">
            {horas.map((h) => (
              <button key={h} type="button" className="pnl-chip" aria-pressed={h === hora && !otraHora} onClick={() => { setHora(h); setOtraHora(false); }}>{h}</button>
            ))}
            <button type="button" className="pnl-chip" aria-pressed={otraHora || horaFueraDeLista} onClick={() => setOtraHora(true)}>Otra</button>
          </div>
          {(otraHora || horaFueraDeLista) && (
            <input type="time" step={300} aria-label="Otra hora" value={hora} min={hhmm(turno.hora_inicio)} max={hhmm(turno.hora_fin)}
              onChange={(e) => setHora(e.target.value.slice(0, 5))} style={{ marginTop: 8 }} />
          )}
        </fieldset>
      )}

      <div className="pnl-campo">
        <span id="etq-personas">Personas</span>
        <div className="pnl-contador">
          <button type="button" className="pnl-btn pnl-btn-icono" aria-label="Una persona menos" onClick={() => setPersonas(Math.max(1, personas - 1))}>−</button>
          <input type="number" inputMode="numeric" min={1} max={100} aria-labelledby="etq-personas" value={personas}
            onChange={(e) => setPersonas(Number(e.target.value))} />
          <button type="button" className="pnl-btn pnl-btn-icono" aria-label="Una persona más" onClick={() => setPersonas(Math.min(100, personas + 1))}>+</button>
        </div>
      </div>

      {!editando && (
        <>
          <label className="pnl-campo">
            <span>Nombre</span>
            <input type="text" autoComplete="off" value={nombre} maxLength={80} onChange={(e) => setNombre(e.target.value)} required />
          </label>
          <label className="pnl-campo">
            <span>Teléfono</span>
            <input type="tel" inputMode="tel" autoComplete="off" value={telefono} onChange={(e) => setTelefono(e.target.value)} required />
            <small>Para llamarle o escribirle por WhatsApp.</small>
          </label>
          <label className="pnl-campo">
            <span>Email (opcional)</span>
            <input type="email" inputMode="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
        </>
      )}
      <label className="pnl-campo">
        <span>Comentario (opcional)</span>
        <textarea value={comentario} maxLength={500} onChange={(e) => setComentario(e.target.value)} placeholder="Alergias, trona, terraza…" />
      </label>

      <Errores lista={errores} />
      <button type="submit" className="pnl-btn pnl-btn-primario pnl-btn-grande pnl-btn-ancho" disabled={enviando}>
        {enviando ? "Guardando…" : editando ? "Guardar cambios" : "Apuntar reserva (confirmada)"}
      </button>
    </form>
  );
}
