"use client";
// Ajustes: reservas online, turnos, días de cierre, cierres por fechas,
// antelación y grupos, y la cuenta. Todo lo imposible se valida aquí (con las
// mismas reglas que la base de datos, que lo vuelve a comprobar); lo raro se
// avisa y se deja guardar.
import { useCallback, useEffect, useState } from "react";
import { Errores, Hoja, usePanel } from "./ui";
import {
  borrarCierre, borrarTurno, cargarAjustes, crearCierre, guardarAjustes, guardarTurno, reservasFuturas,
  type DatosAjustes, type TurnoGuardable,
} from "./datos";
import { fechaCorta, hhmm } from "@/lib/panel/fechas";
import {
  afectadasPorCierre, avisosAjustes, DIAS_SEMANA, fueraDelTurno, horasDelTurno, INTERVALOS, porEncimaDelAforo,
  validarAjustes, validarCierre, validarDiasCierre, validarTurno,
} from "@/lib/panel/validar-ajustes";
import type { Reserva, Turno } from "@/lib/panel/tipos";

const diasTexto = (dias: number[]) =>
  dias.length === 7 ? "todos los días" : DIAS_SEMANA.filter((d) => dias.includes(d.n)).map((d) => d.corto).join(" ");

export function Ajustes() {
  const { hoyCalendario, avisar, usuario, salir } = usePanel();
  const [datos, setDatos] = useState<DatosAjustes | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [turnoEditado, setTurnoEditado] = useState<TurnoGuardable | null>(null);

  const [version, setVersion] = useState(0);
  const cargar = useCallback(() => setVersion((v) => v + 1), []);
  useEffect(() => {
    let vivo = true;
    cargarAjustes(hoyCalendario).then((r) => {
      if (!vivo) return;
      if (!r.ok) { setError(r.error.mensaje); return; }
      setError(null);
      setDatos(r.datos);
    });
    return () => { vivo = false; };
  }, [hoyCalendario, version]);

  async function cambiarOnline(abiertas: boolean) {
    if (!abiertas && !confirm("¿Apagar las reservas online? Nadie podrá reservar por la web hasta que las vuelvas a encender.")) return;
    const r = await guardarAjustes({ reservas_abiertas: abiertas });
    if (!r.ok) avisar(r.error.mensaje, "error"); else avisar(abiertas ? "Reservas online encendidas." : "Reservas online apagadas.");
    cargar();
  }

  if (error) return <main className="pnl-contenido"><div className="pnl-aviso pnl-aviso-peligro" role="alert">{error} <button type="button" className="pnl-btn" onClick={cargar}>Reintentar</button></div></main>;
  if (!datos) return <main className="pnl-contenido"><p className="pnl-suave">Cargando…</p></main>;

  const avisos = avisosAjustes(datos.ajustes, datos.turnos);

  return (
    <main className="pnl-contenido">
      <h1 style={{ margin: "8px 0 16px" }}>Ajustes</h1>
      {avisos.length > 0 && (
        <div className="pnl-aviso pnl-aviso-atencion" role="status"><ul>{avisos.map((a) => <li key={a}>{a}</li>)}</ul></div>
      )}

      <section className="pnl-bloque">
        <h2>Reservas online</h2>
        <div className="pnl-interruptor">
          <span>{datos.ajustes.reservas_abiertas ? <>Se aceptan reservas por la web</> : <strong>Apagadas: nadie puede reservar por la web</strong>}</span>
          <button type="button" className={`pnl-btn ${datos.ajustes.reservas_abiertas ? "pnl-btn-peligro" : "pnl-btn-primario"}`}
            onClick={() => cambiarOnline(!datos.ajustes.reservas_abiertas)}>
            {datos.ajustes.reservas_abiertas ? "Apagar" : "Encender"}
          </button>
        </div>
        <p className="pnl-suave" style={{ marginTop: 8 }}>Para cerrar solo hoy (o solo un turno de hoy), usa el botón de la pantalla Reservas.</p>
      </section>

      <section className="pnl-bloque">
        <h2>Turnos</h2>
        <ul className="pnl-lista">
          {datos.turnos.map((t) => (
            <li key={t.id}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                <div>
                  <strong>{t.nombre}</strong>{!t.activo && <span className="pnl-etiqueta pnl-etiqueta-anulada" style={{ marginLeft: 8 }}>Desactivado</span>}<br />
                  <span className="pnl-num">{hhmm(t.hora_inicio)}–{hhmm(t.hora_fin)} · cada {t.intervalo_min} min · {t.max_personas} personas</span><br />
                  <span className="pnl-suave">{diasTexto(t.dias_semana)}</span>
                </div>
                <button type="button" className="pnl-btn" onClick={() => setTurnoEditado({ ...t })}>Cambiar</button>
              </div>
            </li>
          ))}
        </ul>
        <button type="button" className="pnl-btn pnl-btn-ancho" style={{ marginTop: 8 }}
          onClick={() => setTurnoEditado({ nombre: "", hora_inicio: "13:00:00", hora_fin: "15:00:00", intervalo_min: 30, max_personas: 40, dias_semana: [1, 2, 3, 4, 5, 6, 7], activo: true, orden: Math.max(0, ...datos.turnos.map((t) => t.orden)) + 1 })}>
          + Añadir turno
        </button>
      </section>

      {/* key: si cambian los datos guardados, el bloque empieza de nuevo con ellos */}
      <DiasCierre key={`dias-${datos.ajustes.dias_cierre.join()}`} datos={datos} onCambio={cargar} />
      <CierresPorFechas datos={datos} onCambio={cargar} />
      <AntelacionYGrupos key={`ant-${datos.ajustes.antelacion_min_horas}-${datos.ajustes.dias_max_antelacion}-${datos.ajustes.max_personas_reserva}`}
        datos={datos} onCambio={cargar} />

      <section className="pnl-bloque">
        <h2>Cuenta</h2>
        <p>{usuario.email}</p>
        <button type="button" className="pnl-btn pnl-btn-ancho" onClick={async () => { if (confirm("¿Cerrar sesión en este móvil? También se apagan los avisos aquí.")) await salir(); }}>
          Cerrar sesión
        </button>
      </section>

      <Hoja abierta={!!turnoEditado} alCerrar={() => setTurnoEditado(null)} titulo={turnoEditado?.id ? `Turno: ${turnoEditado.nombre}` : "Turno nuevo"}>
        {turnoEditado && <EditarTurno inicial={turnoEditado} turnos={datos.turnos}
          alTerminar={(texto) => { setTurnoEditado(null); if (texto) avisar(texto); cargar(); }} />}
      </Hoja>
    </main>
  );
}

// ---------------------------------------------------------------------
function ListaAfectadas({ reservas, texto }: { reservas: Reserva[]; texto: string }) {
  if (!reservas.length) return null;
  return (
    <div className="pnl-aviso pnl-aviso-atencion" role="alert">
      <strong>{texto}</strong> No se anulan solas: revísalas en Reservas.
      <ul>
        {reservas.slice(0, 12).map((r) => <li key={r.id}>{fechaCorta(r.fecha)} {hhmm(r.hora)} · {r.personas} p. · {r.nombre}</li>)}
        {reservas.length > 12 && <li>… y {reservas.length - 12} más</li>}
      </ul>
    </div>
  );
}

function EditarTurno({ inicial, turnos, alTerminar }: { inicial: TurnoGuardable; turnos: Turno[]; alTerminar: (texto?: string) => void }) {
  const { hoyCalendario } = usePanel();
  const [t, setT] = useState<TurnoGuardable>({ ...inicial, hora_inicio: hhmm(inicial.hora_inicio), hora_fin: hhmm(inicial.hora_fin) });
  const [errores, setErrores] = useState<string[]>([]);
  const [afectadas, setAfectadas] = useState<{ fuera: Reserva[]; aforo: { fecha: string; ocupadas: number }[] } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const cambiar = (c: Partial<TurnoGuardable>) => { setT({ ...t, ...c }); setAfectadas(null); };
  const horas = horasDelTurno(t);

  async function guardar(aunAsi: boolean) {
    const e = validarTurno(t, turnos);
    setErrores(e);
    if (e.length) return;
    setEnviando(true);
    if (t.id && !aunAsi) {
      const r = await reservasFuturas(hoyCalendario, t.id);
      if (r.ok) {
        const fuera = fueraDelTurno({ ...t, id: t.id }, r.datos, hoyCalendario);
        const aforo = porEncimaDelAforo(t.id, t.max_personas, r.datos, hoyCalendario);
        if (fuera.length || aforo.length) { setAfectadas({ fuera, aforo }); setEnviando(false); return; }
      }
    }
    const r = await guardarTurno(t);
    setEnviando(false);
    if (!r.ok) { setErrores([r.error.codigo === "turnos_solapados" ? r.error.mensaje : r.error.mensaje]); return; }
    alTerminar(t.id ? "Turno guardado." : "Turno añadido.");
  }

  async function borrar() {
    if (!t.id || !confirm(`¿Borrar el turno "${t.nombre}"? Si tiene reservas no se puede: desactívalo.`)) return;
    const r = await borrarTurno(t.id);
    if (!r.ok) { setErrores([r.error.codigo === "turno_con_reservas" ? r.error.mensaje : r.error.mensaje]); return; }
    alTerminar("Turno borrado.");
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); guardar(false); }} noValidate>
      <label className="pnl-campo">
        <span>Nombre</span>
        <input type="text" value={t.nombre} maxLength={40} onChange={(e) => cambiar({ nombre: e.target.value })} />
      </label>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <label className="pnl-campo">
          <span>Primera hora</span>
          <input type="time" step={300} value={t.hora_inicio} onChange={(e) => cambiar({ hora_inicio: e.target.value.slice(0, 5) })} />
        </label>
        <label className="pnl-campo">
          <span>Última hora</span>
          <input type="time" step={300} value={t.hora_fin} onChange={(e) => cambiar({ hora_fin: e.target.value.slice(0, 5) })} />
        </label>
      </div>
      <p className="pnl-suave" style={{ marginTop: -6 }}>La última hora es la última a la que se puede reservar, no la de cerrar.</p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <label className="pnl-campo">
          <span>Cada</span>
          <select value={t.intervalo_min} onChange={(e) => cambiar({ intervalo_min: Number(e.target.value) })}>
            {INTERVALOS.map((i) => <option key={i} value={i}>{i} min</option>)}
          </select>
        </label>
        <label className="pnl-campo">
          <span>Aforo (personas)</span>
          <input type="number" inputMode="numeric" min={1} max={500} value={t.max_personas} onChange={(e) => cambiar({ max_personas: Number(e.target.value) })} />
        </label>
      </div>
      <fieldset className="pnl-campo" style={{ border: 0, padding: 0, margin: "0 0 14px" }}>
        <legend style={{ fontWeight: 600, marginBottom: 6 }}>Días</legend>
        <div className="pnl-chips">
          {DIAS_SEMANA.map((d) => (
            <button key={d.n} type="button" className="pnl-chip" aria-pressed={t.dias_semana.includes(d.n)} aria-label={d.largo}
              onClick={() => cambiar({ dias_semana: t.dias_semana.includes(d.n) ? t.dias_semana.filter((x) => x !== d.n) : [...t.dias_semana, d.n] })}>
              {d.corto}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="pnl-interruptor">
        <span>{t.activo ? "Activo (se puede reservar)" : "Desactivado (no se ofrece)"}</span>
        <button type="button" className="pnl-btn" onClick={() => cambiar({ activo: !t.activo })}>{t.activo ? "Desactivar" : "Activar"}</button>
      </div>
      <p className="pnl-suave pnl-num" style={{ margin: "12px 0" }}>
        {horas.length ? <>Horas que se ofrecen ({horas.length}): {horas.join(", ")}</> : "Con estos datos no sale ninguna hora."}
      </p>

      <Errores lista={errores} />
      {afectadas && (
        <>
          <ListaAfectadas reservas={afectadas.fuera} texto={`Hay ${afectadas.fuera.length} reserva(s) que quedan fuera del nuevo horario o días.`} />
          {afectadas.aforo.length > 0 && (
            <div className="pnl-aviso pnl-aviso-atencion">
              <strong>Con aforo {t.max_personas}, estos días ya quedan por encima:</strong>
              <ul>{afectadas.aforo.map((a) => <li key={a.fecha}>{fechaCorta(a.fecha)}: {a.ocupadas} personas</li>)}</ul>
            </div>
          )}
          <button type="button" className="pnl-btn pnl-btn-primario pnl-btn-grande pnl-btn-ancho" disabled={enviando} onClick={() => guardar(true)}>Guardar igualmente</button>
        </>
      )}
      {!afectadas && (
        <button type="submit" className="pnl-btn pnl-btn-primario pnl-btn-grande pnl-btn-ancho" disabled={enviando}>{enviando ? "Guardando…" : "Guardar"}</button>
      )}
      {t.id && <button type="button" className="pnl-btn pnl-btn-peligro pnl-btn-ancho" style={{ marginTop: 8 }} onClick={borrar}>Borrar turno</button>}
    </form>
  );
}

// ---------------------------------------------------------------------
function DiasCierre({ datos, onCambio }: { datos: DatosAjustes; onCambio: () => void }) {
  const { hoyCalendario, avisar } = usePanel();
  const [dias, setDias] = useState<number[]>(datos.ajustes.dias_cierre);
  const [afectadas, setAfectadas] = useState<Reserva[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cambiado = [...dias].sort().join() !== [...datos.ajustes.dias_cierre].sort().join();

  async function guardar(aunAsi: boolean) {
    const e = validarDiasCierre(dias);
    setError(e);
    if (e) return;
    const nuevos = dias.filter((d) => !datos.ajustes.dias_cierre.includes(d));
    if (!aunAsi && nuevos.length) {
      const r = await reservasFuturas(hoyCalendario);
      if (r.ok) {
        const af = afectadasPorCierre(r.datos, hoyCalendario, { dias_semana: nuevos });
        if (af.length) { setAfectadas(af); return; }
      }
    }
    const r = await guardarAjustes({ dias_cierre: [...dias].sort() });
    if (!r.ok) { setError(r.error.mensaje); return; }
    setAfectadas(null);
    avisar("Días de cierre guardados.");
    onCambio();
  }

  return (
    <section className="pnl-bloque">
      <h2>Días de cierre (cada semana)</h2>
      <p className="pnl-suave">Esos días la web no ofrece horas. Por teléfono puedes apuntar igualmente.</p>
      <div className="pnl-chips" style={{ margin: "8px 0 12px" }}>
        {DIAS_SEMANA.map((d) => (
          <button key={d.n} type="button" className="pnl-chip" aria-pressed={dias.includes(d.n)} aria-label={`${d.largo}: ${dias.includes(d.n) ? "cerrado" : "abierto"}`}
            onClick={() => { setAfectadas(null); setDias(dias.includes(d.n) ? dias.filter((x) => x !== d.n) : [...dias, d.n]); }}>
            {d.corto}
          </button>
        ))}
      </div>
      <p>Cerrado: {dias.length ? DIAS_SEMANA.filter((d) => dias.includes(d.n)).map((d) => d.largo).join(", ") : "ningún día"}</p>
      {error && <p className="pnl-errores" role="alert" style={{ paddingLeft: 0 }}>{error}</p>}
      {afectadas && <ListaAfectadas reservas={afectadas} texto={`Hay ${afectadas.length} reserva(s) en esos días.`} />}
      {cambiado && (
        <button type="button" className="pnl-btn pnl-btn-primario pnl-btn-ancho" onClick={() => guardar(!!afectadas)}>
          {afectadas ? "Guardar igualmente" : "Guardar días de cierre"}
        </button>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------
function CierresPorFechas({ datos, onCambio }: { datos: DatosAjustes; onCambio: () => void }) {
  const { hoyCalendario, avisar } = usePanel();
  const vacio = { fecha_inicio: hoyCalendario, fecha_fin: hoyCalendario, turno_id: null as number | null, motivo: "" };
  const [nuevo, setNuevo] = useState(vacio);
  const [abierto, setAbierto] = useState(false);
  const [errores, setErrores] = useState<string[]>([]);
  const [afectadas, setAfectadas] = useState<Reserva[] | null>(null);
  const nombreTurno = (id: number | null) => (id === null ? "Todo el día" : datos.turnos.find((t) => t.id === id)?.nombre ?? "Turno");

  async function guardar(aunAsi: boolean) {
    const existentes = datos.cierres.map((c) => ({ ...c, motivo: c.motivo ?? "" }));
    const e = validarCierre(nuevo, hoyCalendario, existentes);
    setErrores(e);
    if (e.length) return;
    if (!aunAsi) {
      const r = await reservasFuturas(hoyCalendario);
      if (r.ok) {
        const af = afectadasPorCierre(r.datos, hoyCalendario, nuevo);
        if (af.length) { setAfectadas(af); return; }
      }
    }
    const r = await crearCierre(nuevo);
    if (!r.ok) { setErrores([r.error.mensaje]); return; }
    setNuevo(vacio); setAbierto(false); setAfectadas(null);
    avisar("Cierre añadido.");
    onCambio();
  }

  async function quitar(id: number) {
    if (!confirm("¿Quitar este cierre? La web volverá a ofrecer esas fechas.")) return;
    const r = await borrarCierre(id);
    if (!r.ok) avisar(r.error.mensaje, "error"); else avisar("Cierre quitado.");
    onCambio();
  }

  return (
    <section className="pnl-bloque">
      <h2>Cierres por fechas</h2>
      <p className="pnl-suave">Vacaciones, festivos… La web no ofrece horas esos días (o ese turno).</p>
      {datos.cierres.length === 0 && <p className="pnl-vacio">No hay ningún cierre próximo.</p>}
      <ul className="pnl-lista">
        {datos.cierres.map((c) => (
          <li key={c.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
            <span>
              <strong>{c.fecha_inicio === c.fecha_fin ? fechaCorta(c.fecha_inicio) : `${fechaCorta(c.fecha_inicio)} – ${fechaCorta(c.fecha_fin)}`}</strong>
              {" · "}{nombreTurno(c.turno_id)}{c.motivo ? ` · ${c.motivo}` : ""}
            </span>
            <button type="button" className="pnl-btn" onClick={() => quitar(c.id)}>Quitar</button>
          </li>
        ))}
      </ul>
      {!abierto ? (
        <button type="button" className="pnl-btn pnl-btn-ancho" style={{ marginTop: 8 }} onClick={() => setAbierto(true)}>+ Añadir cierre</button>
      ) : (
        <form style={{ marginTop: 12 }} onSubmit={(e) => { e.preventDefault(); guardar(!!afectadas); }} noValidate>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <label className="pnl-campo"><span>Desde</span>
              <input type="date" min={hoyCalendario} value={nuevo.fecha_inicio}
                onChange={(e) => { setAfectadas(null); setNuevo({ ...nuevo, fecha_inicio: e.target.value, fecha_fin: nuevo.fecha_fin < e.target.value ? e.target.value : nuevo.fecha_fin }); }} />
            </label>
            <label className="pnl-campo"><span>Hasta</span>
              <input type="date" min={nuevo.fecha_inicio} value={nuevo.fecha_fin} onChange={(e) => { setAfectadas(null); setNuevo({ ...nuevo, fecha_fin: e.target.value }); }} />
            </label>
          </div>
          <label className="pnl-campo"><span>Qué se cierra</span>
            <select value={nuevo.turno_id ?? ""} onChange={(e) => { setAfectadas(null); setNuevo({ ...nuevo, turno_id: e.target.value ? Number(e.target.value) : null }); }}>
              <option value="">Todo el día</option>
              {datos.turnos.map((t) => <option key={t.id} value={t.id}>Solo {t.nombre.toLowerCase()}</option>)}
            </select>
          </label>
          <label className="pnl-campo"><span>Motivo (opcional)</span>
            <input type="text" maxLength={120} value={nuevo.motivo} placeholder="Vacaciones, festivo…" onChange={(e) => setNuevo({ ...nuevo, motivo: e.target.value })} />
          </label>
          <Errores lista={errores} />
          {afectadas && <ListaAfectadas reservas={afectadas} texto={`Hay ${afectadas.length} reserva(s) en esas fechas.`} />}
          <div className="pnl-fila-botones">
            <button type="submit" className="pnl-btn pnl-btn-primario">{afectadas ? "Guardar igualmente" : "Guardar cierre"}</button>
            <button type="button" className="pnl-btn" onClick={() => { setAbierto(false); setErrores([]); setAfectadas(null); setNuevo(vacio); }}>Cancelar</button>
          </div>
        </form>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------
function AntelacionYGrupos({ datos, onCambio }: { datos: DatosAjustes; onCambio: () => void }) {
  const { avisar } = usePanel();
  const inicial = {
    antelacion_min_horas: datos.ajustes.antelacion_min_horas,
    dias_max_antelacion: datos.ajustes.dias_max_antelacion,
    max_personas_reserva: datos.ajustes.max_personas_reserva,
  };
  const [v, setV] = useState(inicial);
  const [errores, setErrores] = useState<string[]>([]);
  const cambiado = JSON.stringify(v) !== JSON.stringify(inicial);

  async function guardar() {
    const e = validarAjustes(v);
    setErrores(e);
    if (e.length) return;
    const r = await guardarAjustes(v);
    if (!r.ok) { setErrores([r.error.mensaje]); return; }
    avisar("Guardado.");
    onCambio();
  }

  const campo = (clave: keyof typeof v, texto: string, ayuda: string, min: number, max: number) => (
    <label className="pnl-campo">
      <span>{texto}</span>
      <input type="number" inputMode="numeric" min={min} max={max} value={Number.isNaN(v[clave]) ? "" : v[clave]}
        onChange={(e) => setV({ ...v, [clave]: e.target.value === "" ? NaN : Number(e.target.value) })} />
      <small>{ayuda}</small>
    </label>
  );

  return (
    <section className="pnl-bloque">
      <h2>Antelación y grupos (web)</h2>
      {campo("antelacion_min_horas", "Antelación mínima (horas)", "Con cuántas horas de antelación como poco se puede reservar por la web.", 0, 168)}
      {campo("dias_max_antelacion", "Antelación máxima (días)", "Hasta cuántos días por delante se puede reservar por la web.", 1, 365)}
      {campo("max_personas_reserva", "Máximo de personas por reserva", "Para grupos más grandes, la web dice que llamen o escriban por WhatsApp.", 1, 100)}
      <Errores lista={errores} />
      {cambiado && <button type="button" className="pnl-btn pnl-btn-primario pnl-btn-ancho" onClick={guardar}>Guardar</button>}
    </section>
  );
}
