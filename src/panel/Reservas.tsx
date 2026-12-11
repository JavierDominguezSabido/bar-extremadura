"use client";
// Pantalla principal: reservas de un día (hoy por defecto).
// - Pendientes arriba, confirmadas por turno, anuladas plegadas.
// - Confirmar / Rechazar / Cancelar / Recuperar → cambia el estado y, si toca,
//   WhatsApp al cliente con el mensaje ya escrito (solo si se ha guardado).
// - Se actualiza sola: canal privado de Realtime + recarga al volver a la app,
//   al recuperar la conexión, cada 60 s y cuando llega un push.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "./supabase";
import { usePanel, Hoja } from "./ui";
import { buscarReserva, cambiarEstado, cargarDia, cerrarDia, borrarCierre, type DatosDia } from "./datos";
import { FormReserva } from "./FormReserva";
import { ponerInsignia } from "./push";
import { agruparDia } from "@/lib/panel/ordenar";
import { esFecha, fechaCorta, haceCuanto, hhmm, isodow, masDias, nombreDia } from "@/lib/panel/fechas";
import { enlaceLlamar, enlaceWhatsApp, telefonoLegible, textoWhatsApp, type TipoMensaje } from "@/lib/panel/whatsapp";
import { DIAS_SEMANA } from "@/lib/panel/validar-ajustes";
import type { Estado, Reserva, Turno } from "@/lib/panel/tipos";
import { Icono } from "./iconos";

type Accion = { r: Reserva; tipo: "rechazar" | "cancelar" | "recuperar" };
type Hecho = { r: Reserva; titulo: string; mensaje: TipoMensaje | null };

export function Reservas() {
  const { hoy, hoyCalendario, avisar } = usePanel();
  const router = useRouter();
  const params = useSearchParams();
  const fechaUrl = params.get("fecha");
  const reservaUrl = params.get("reserva");
  const fecha = esFecha(fechaUrl) ? fechaUrl : hoy;

  const [datosDe, setDatosDe] = useState<(DatosDia & { fecha: string }) | null>(null);
  const [version, setVersion] = useState(0);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [actualizado, setActualizado] = useState<Date | null>(null);
  const [conectado, setConectado] = useState(false);
  const [destacada, setDestacada] = useState<string | null>(null);
  const [verAnuladas, setVerAnuladas] = useState(false);
  const [accion, setAccion] = useState<Accion | null>(null);
  const [hecho, setHecho] = useState<Hecho | null>(null);
  const [formulario, setFormulario] = useState<{ reserva?: Reserva } | null>(null);
  const [detalle, setDetalle] = useState<Reserva | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const fechaRef = useRef(fecha);
  fechaRef.current = fecha;

  // ------------------------------ Carga ------------------------------
  // Los datos solo valen para el día con el que se cargaron: al cambiar de día
  // se enseña "Cargando…" hasta que llegan los del día nuevo.
  const datos = datosDe && datosDe.fecha === fecha ? datosDe : null;
  const cargar = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let vivo = true;
    cargarDia(fecha, hoyCalendario).then((r) => {
      if (!vivo) return;
      if (!r.ok) { setErrorCarga(r.error.mensaje); return; }
      setErrorCarga(null);
      setDatosDe({ ...r.datos, fecha });
      setActualizado(new Date());
      if (fecha === hoy) ponerInsignia(r.datos.reservas.filter((x) => x.estado === "pendiente").length + r.datos.pendientesOtrosDias.length);
    });
    return () => { vivo = false; };
  }, [fecha, hoyCalendario, hoy, version]);

  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recargarPronto = useCallback(() => {
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(cargar, 300); // agrupa varios avisos seguidos
  }, [cargar]);

  // Canal privado de Realtime (solo el dueño puede unirse)
  useEffect(() => {
    const sb = supabase();
    let canal: ReturnType<typeof sb.channel> | null = null;
    let vivo = true;
    (async () => {
      await sb.realtime.setAuth();
      if (!vivo) return;
      canal = sb.channel("panel:reservas", { config: { private: true } })
        .on("broadcast", { event: "reserva" }, (m) => {
          const p = m.payload as { reserva_id?: string; cambio?: string; fecha?: string; fecha_anterior?: string | null };
          if (p.fecha === fechaRef.current || p.fecha_anterior === fechaRef.current || p.cambio === "insert") recargarPronto();
          if (p.cambio === "insert" && p.fecha === fechaRef.current && p.reserva_id) {
            setDestacada(p.reserva_id);
            navigator.vibrate?.(200);
          }
        })
        .subscribe((s) => setConectado(s === "SUBSCRIBED"));
    })();
    return () => { vivo = false; if (canal) sb.removeChannel(canal); };
  }, [recargarPronto]);

  // Recarga de respaldo
  useEffect(() => {
    const alVolver = () => { if (document.visibilityState === "visible") recargarPronto(); };
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("online", recargarPronto);
    window.addEventListener("panel:recargar", recargarPronto);
    const id = setInterval(() => { if (document.visibilityState === "visible") cargar(); }, 60_000);
    return () => {
      document.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("online", recargarPronto);
      window.removeEventListener("panel:recargar", recargarPronto);
      clearInterval(id);
    };
  }, [cargar, recargarPronto]);

  // Enlace directo ?reserva=: se resalta y se baja hasta ella; si no es de
  // este día, se va a su día. A los 5 s se quita de la URL (y el resaltado).
  useEffect(() => {
    if (!reservaUrl || !datos) return;
    let vivo = true;
    let id: ReturnType<typeof setTimeout> | undefined;
    if (datos.reservas.some((r) => r.id === reservaUrl)) {
      requestAnimationFrame(() => document.getElementById(`reserva-${reservaUrl}`)?.scrollIntoView({ block: "center" }));
      id = setTimeout(() => irA(fecha), 5000);
    } else {
      buscarReserva(reservaUrl).then((r) => {
        if (!vivo) return;
        if (r.ok && r.datos && r.datos.fecha !== fecha) irA(r.datos.fecha, reservaUrl);
        else if (r.ok && !r.datos) { avisar("Esa reserva ya no existe.", "error"); irA(fecha); }
      });
    }
    return () => { vivo = false; if (id) clearTimeout(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reservaUrl, datos]);

  // Reserva nueva que acaba de entrar con el panel abierto: resaltada 5 s
  useEffect(() => {
    if (!destacada) return;
    const id = setTimeout(() => setDestacada(null), 5000);
    return () => clearTimeout(id);
  }, [destacada]);

  function irA(f: string, reserva?: string) {
    const q = new URLSearchParams();
    if (f !== hoy) q.set("fecha", f);
    if (reserva) q.set("reserva", reserva);
    const s = q.toString();
    router.replace(s ? `/panel/?${s}` : "/panel/");
  }

  // ------------------------------ Acciones ---------------------------
  async function cambiar(r: Reserva, nuevo: Estado, mensaje: TipoMensaje | null, titulo: string) {
    setOcupado(true);
    const res = await cambiarEstado(r, nuevo);
    setOcupado(false);
    setAccion(null);
    if (!res.ok) {
      avisar(res.error.codigo === "sin_plazas"
        ? "No hay plazas para recuperarla. Sube el aforo del turno o apúntala como reserva nueva forzando."
        : res.error.mensaje, "error");
      cargar();
      return;
    }
    if (res.datos === "ya_cambiada") { avisar("Esta reserva acaba de cambiar (quizá desde otro móvil). Revisa la lista.", "error"); cargar(); return; }
    cargar();
    // Solo después de guardar: WhatsApp al cliente con el texto ya escrito
    const url = mensaje ? enlaceWhatsApp(r.telefono, textoWhatsApp(mensaje, r, hoy)) : null;
    if (url) window.open(url, "_blank", "noopener");
    setHecho({ r: { ...r, estado: nuevo }, titulo, mensaje });
  }

  // ------------------------------ Vista ------------------------------
  const dia = useMemo(() => (datos ? agruparDia(datos.reservas, datos.turnos) : null), [datos]);
  const pasado = fecha < hoy;
  const editable = fecha >= hoyCalendario;
  const turnosPorId = useMemo(() => new Map((datos?.turnos ?? []).map((t) => [t.id, t])), [datos]);
  const otrosDias = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of datos?.pendientesOtrosDias ?? []) m.set(p.fecha, (m.get(p.fecha) ?? 0) + 1);
    return [...m];
  }, [datos]);

  const confirmar = (r: Reserva) => cambiar(r, "confirmada", "confirmar", "Reserva confirmada");
  const props = { pasado, destacada: destacada ?? reservaUrl, turnosPorId, ocupado, onAccion: setAccion,
    onConfirmar: confirmar, onAbrir: setDetalle };
  const pendientesHoy = dia?.pendientes.length ?? 0;

  return (
    <>
      <header className="pnl-cab">
        <div className="pnl-cab-fila">
          <div className="pnl-cab-dia">
            <h1>{nombreDia(fecha, hoy)}</h1>
            <span>{fechaCorta(fecha)}</span>
          </div>
          <div className="pnl-cab-flechas">
            <button type="button" className="pnl-btn-redondo" aria-label="Día anterior" onClick={() => irA(masDias(fecha, -1))}><Icono nombre="anterior" /></button>
            <button type="button" className="pnl-btn-redondo" aria-label="Día siguiente" onClick={() => irA(masDias(fecha, 1))}><Icono nombre="siguiente" /></button>
          </div>
        </div>
        <div className="pnl-estado-conexion">
          {fecha !== hoy && <button type="button" className="pnl-enlace" onClick={() => irA(hoy)}>Volver a hoy</button>}
          <label className="pnl-enlace" style={{ position: "relative" }}>
            Elegir día
            <input type="date" value={fecha} aria-label="Elegir día"
              style={{ position: "absolute", inset: 0, opacity: 0, minHeight: 0, width: "100%" }}
              onChange={(e) => esFecha(e.target.value) && irA(e.target.value)} />
          </label>
          <span>
            {actualizado ? `Actualizado ${actualizado.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" })}` : ""}
            {!conectado && actualizado && <span className="pnl-desconectado"> · sin aviso en directo</span>}
          </span>
        </div>
      </header>

      <main className={`pnl-contenido ${editable ? "pnl-contenido-con-flotante" : ""}`}>
        {errorCarga && (
          <div className="pnl-aviso pnl-aviso-peligro" role="alert">
            {errorCarga} <button type="button" className="pnl-btn" onClick={cargar}>Reintentar</button>
          </div>
        )}
        {!datos && !errorCarga && <p className="pnl-suave">Cargando…</p>}

        {datos && dia && (
          <>
            <div className="pnl-resumen">
              <span className="pnl-chip-info"><b>{pendientesHoy}</b> por confirmar · {dia.personas} {dia.personas === 1 ? "persona" : "personas"}</span>
              {otrosDias.map(([f, n]) => (
                <button key={f} type="button" className="pnl-chip-info" onClick={() => irA(f)}
                  aria-label={`${n} por confirmar el ${nombreDia(f, hoy)} ${fechaCorta(f)}`}>
                  {nombreDia(f, hoy)} {fechaCorta(f)}: <b>{n}</b>
                </button>
              ))}
            </div>

            {!pasado && <CierresDelDia fecha={fecha} datos={datos} onCambio={cargar} />}

            {pendientesHoy > 0 && (
              <section>
                <div className="pnl-seccion"><h2>Por confirmar</h2></div>
                <div className="pnl-grupo">{dia.pendientes.map((r) => <FilaReserva key={r.id} r={r} {...props} />)}</div>
              </section>
            )}

            {dia.turnos.map((g) => {
              const lleno = g.ocupadas >= g.turno.max_personas;
              return (
                <section key={g.turno.id}>
                  <div className="pnl-seccion">
                    <h2>{g.turno.nombre}</h2>
                    <span className={`pnl-num ${lleno ? "pnl-lleno" : ""}`}>
                      {g.ocupadas} de {g.turno.max_personas}{g.ocupadas > g.turno.max_personas ? " (por encima del aforo)" : lleno ? " · lleno" : ""}
                    </span>
                  </div>
                  <div className={`pnl-aforo ${lleno ? "pnl-aforo-lleno" : ""}`} aria-hidden="true">
                    <i style={{ width: `${Math.min(100, (g.ocupadas / Math.max(1, g.turno.max_personas)) * 100)}%` }} />
                  </div>
                  <div className="pnl-grupo">
                    {g.reservas.length === 0 && <p className="pnl-vacio">Sin reservas confirmadas</p>}
                    {g.reservas.map((r) => <FilaReserva key={r.id} r={r} {...props} />)}
                  </div>
                </section>
              );
            })}

            {dia.anuladas.length > 0 && (
              <section>
                <button type="button" className="pnl-btn pnl-btn-ancho" style={{ marginTop: 24 }} aria-expanded={verAnuladas}
                  onClick={() => setVerAnuladas(!verAnuladas)}>
                  {verAnuladas ? "Ocultar anuladas" : `Ver anuladas (${dia.anuladas.length})`}
                </button>
                {verAnuladas && <div className="pnl-grupo" style={{ marginTop: 12 }}>{dia.anuladas.map((r) => <FilaReserva key={r.id} r={r} {...props} />)}</div>}
              </section>
            )}
          </>
        )}
      </main>

      {editable && datos && (
        <button type="button" className="pnl-flotante" aria-label="Nueva reserva" onClick={() => setFormulario({})}>
          <Icono nombre="mas" />
        </button>
      )}

      {/* Detalle de una reserva: datos y acciones */}
      <Hoja abierta={!!detalle} alCerrar={() => setDetalle(null)} titulo={detalle ? `${hhmm(detalle.hora)} · ${detalle.nombre}` : ""}>
        {detalle && (
          <DetalleReserva r={detalle} turno={turnosPorId.get(detalle.turno_id)} hoy={hoy} pasado={pasado} editable={editable} ocupado={ocupado}
            onConfirmar={() => { setDetalle(null); confirmar(detalle); }}
            onAccion={(tipo) => { setDetalle(null); setAccion({ r: detalle, tipo }); }}
            onEditar={() => { setDetalle(null); setFormulario({ reserva: detalle }); }} />
        )}
      </Hoja>

      {/* Confirmaciones de Rechazar / Cancelar / Recuperar */}
      <Hoja abierta={!!accion} alCerrar={() => setAccion(null)}
        titulo={accion?.tipo === "rechazar" ? "¿Rechazar la reserva?" : accion?.tipo === "cancelar" ? "¿Cancelar la reserva?" : "¿Recuperar la reserva?"}>
        {accion && (
          <>
            <ResumenReserva r={accion.r} turno={turnosPorId.get(accion.r.turno_id)} hoy={hoy} />
            <div className="pnl-acciones">
              {accion.tipo === "rechazar" && (
                <button type="button" className="pnl-btn pnl-btn-peligro pnl-btn-lleno pnl-btn-grande" disabled={ocupado}
                  onClick={() => cambiar(accion.r, "rechazada", "rechazar", "Reserva rechazada")}>Sí, rechazar</button>
              )}
              {accion.tipo === "cancelar" && (
                <>
                  <button type="button" className="pnl-btn pnl-btn-peligro pnl-btn-lleno pnl-btn-grande" disabled={ocupado}
                    onClick={() => cambiar(accion.r, "cancelada", "cancelar", "Reserva cancelada")}>Cancelar y avisar por WhatsApp</button>
                  <button type="button" className="pnl-btn pnl-btn-peligro pnl-btn-grande" disabled={ocupado}
                    onClick={() => cambiar(accion.r, "cancelada", null, "Reserva cancelada")}>Cancelar sin avisar (lo ha pedido el cliente)</button>
                </>
              )}
              {accion.tipo === "recuperar" && (
                <button type="button" className="pnl-btn pnl-btn-primario pnl-btn-grande" disabled={ocupado}
                  onClick={() => cambiar(accion.r, "confirmada", "confirmar", "Reserva recuperada y confirmada")}>Sí, recuperarla y confirmarla</button>
              )}
              <button type="button" className="pnl-btn pnl-btn-grande" onClick={() => setAccion(null)}>No, volver</button>
            </div>
          </>
        )}
      </Hoja>

      {/* Resultado: botón de WhatsApp por si no se ha abierto solo */}
      <Hoja abierta={!!hecho} alCerrar={() => setHecho(null)} titulo={hecho ? `${hecho.titulo} ✓` : ""}>
        {hecho && <HechoWhatsApp hecho={hecho} hoy={hoy} alCerrar={() => setHecho(null)} />}
      </Hoja>

      <Hoja abierta={!!formulario} alCerrar={() => setFormulario(null)} titulo={formulario?.reserva ? "Cambiar reserva" : "Nueva reserva"}>
        {formulario && datos && (
          <FormReserva reserva={formulario.reserva} fechaInicial={fecha} turnos={datos.turnos}
            alTerminar={(r) => {
              setFormulario(null);
              if (r.fecha !== fechaRef.current) irA(r.fecha, r.id); else { setDestacada(r.id); cargar(); }
              if (r.avisarCambio) setHecho({ r: r.avisarCambio, titulo: "Reserva cambiada", mensaje: "cambio" });
              else avisar(formulario.reserva ? "Reserva cambiada." : "Reserva apuntada (confirmada).");
            }} />
        )}
      </Hoja>
    </>
  );
}

// ---------------------------------------------------------------------
// Cerrar las reservas online de este día (todo el día o un turno)
// ---------------------------------------------------------------------
function CierresDelDia({ fecha, datos, onCambio }: { fecha: string; datos: DatosDia; onCambio: () => void }) {
  const { avisar, hoy } = usePanel();
  const [abierta, setAbierta] = useState(false);
  const [confirmar, setConfirmar] = useState<{ turno: Turno | null } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const dow = isodow(fecha);
  const cerradoSemana = datos.ajustes.dias_cierre.includes(dow);
  const todoElDia = datos.cierres.find((c) => c.turno_id === null);
  const activosHoy = datos.turnos.filter((t) => t.activo && t.dias_semana.includes(dow));
  const delDia = (c: { fecha_inicio: string; fecha_fin: string }) => c.fecha_inicio === fecha && c.fecha_fin === fecha;

  async function cerrar(turno: Turno | null) {
    setOcupado(true);
    const r = await cerrarDia(fecha, turno?.id ?? null);
    setOcupado(false);
    setConfirmar(null);
    setAbierta(false);
    if (!r.ok) avisar(r.error.mensaje, "error");
    else avisar(turno ? `${turno.nombre}: ya no se aceptan reservas online.` : "Ya no se aceptan reservas online ese día.");
    onCambio();
  }
  async function reabrir(id: number) {
    setOcupado(true);
    const r = await borrarCierre(id);
    setOcupado(false);
    setAbierta(false);
    if (!r.ok) avisar(r.error.mensaje, "error"); else avisar("Reservas online abiertas otra vez.");
    onCambio();
  }

  const quien = fecha === hoy ? "hoy" : "este día";
  if (!datos.ajustes.reservas_abiertas) {
    return <div className="pnl-aviso pnl-aviso-atencion">Las reservas online están apagadas (en Ajustes).</div>;
  }
  if (cerradoSemana) {
    const nombre = DIAS_SEMANA.find((d) => d.n === dow)?.largo ?? "";
    return <div className="pnl-aviso pnl-aviso-info">Los {nombre}s no se aceptan reservas online (día de cierre). Por teléfono sí puedes apuntarlas.</div>;
  }
  // Resumen en una línea; las opciones, en una hoja (para no empujar las pendientes hacia abajo)
  const cerradosTurno = activosHoy.filter((t) => datos.cierres.some((x) => x.turno_id === t.id));
  const resumen = todoElDia
    ? <><strong>Web cerrada {quien}</strong>{todoElDia.motivo ? ` · ${todoElDia.motivo}` : ""}</>
    : cerradosTurno.length
      ? <>Web: <strong>{cerradosTurno.map((t) => t.nombre.toLowerCase()).join(" y ")} cerrada{cerradosTurno.length > 1 ? "s" : ""}</strong> {quien}</>
      : <>Web: reservas <strong>abiertas</strong> {quien}</>;

  return (
    <div className={`pnl-aviso ${todoElDia || cerradosTurno.length ? "pnl-aviso-atencion" : ""}`}
      style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
      <span>{resumen}</span>
      <button type="button" className="pnl-btn" onClick={() => setAbierta(true)}>{todoElDia || cerradosTurno.length ? "Cambiar" : "Cerrar…"}</button>

      <Hoja abierta={abierta} alCerrar={() => { setAbierta(false); setConfirmar(null); }}
        titulo={confirmar ? (confirmar.turno ? `¿Cerrar ${confirmar.turno.nombre.toLowerCase()} ${quien}?` : `¿Cerrar las reservas online ${quien}?`) : `Reservas online ${quien}`}>
        {confirmar ? (
          <>
            <p>La web dejará de ofrecer {confirmar.turno ? `horas de ${confirmar.turno.nombre.toLowerCase()}` : "horas"} {quien === "hoy" ? "hoy" : `el ${fechaCorta(fecha)}`}. Las reservas que ya tienes no se tocan, y por teléfono puedes seguir apuntando.</p>
            <div className="pnl-acciones">
              <button type="button" className="pnl-btn pnl-btn-peligro pnl-btn-lleno pnl-btn-grande" disabled={ocupado} onClick={() => cerrar(confirmar.turno)}>Sí, cerrar</button>
              <button type="button" className="pnl-btn pnl-btn-grande" onClick={() => setConfirmar(null)}>No</button>
            </div>
          </>
        ) : (
          <>
            {todoElDia ? (
              <div className="pnl-interruptor">
                <span><strong>Cerrada todo el día</strong>
                  {!delDia(todoElDia) && <><br /><span className="pnl-suave">Del {fechaCorta(todoElDia.fecha_inicio)} al {fechaCorta(todoElDia.fecha_fin)}: se cambia en Ajustes.</span></>}
                </span>
                {delDia(todoElDia) && <button type="button" className="pnl-btn pnl-btn-primario" disabled={ocupado} onClick={() => reabrir(todoElDia.id)}>Reabrir</button>}
              </div>
            ) : (
              <>
                <div className="pnl-interruptor">
                  <span>Todo el día: <strong>abierta</strong></span>
                  <button type="button" className="pnl-btn pnl-btn-peligro" onClick={() => setConfirmar({ turno: null })}>Cerrar todo</button>
                </div>
                {activosHoy.map((t) => {
                  const c = datos.cierres.find((x) => x.turno_id === t.id);
                  return (
                    <div className="pnl-interruptor" key={t.id}>
                      <span>{t.nombre}: <strong>{c ? "cerrada" : "abierta"}</strong>
                        {c && !delDia(c) && <span className="pnl-suave"> (hasta el {fechaCorta(c.fecha_fin)}, en Ajustes)</span>}</span>
                      {c ? (delDia(c) && <button type="button" className="pnl-btn pnl-btn-primario" disabled={ocupado} onClick={() => reabrir(c.id)}>Reabrir</button>)
                        : <button type="button" className="pnl-btn pnl-btn-peligro" onClick={() => setConfirmar({ turno: t })}>Cerrar</button>}
                    </div>
                  );
                })}
              </>
            )}
            <p className="pnl-suave" style={{ marginTop: 12 }}>Solo afecta a la web. Por teléfono puedes seguir apuntando reservas.</p>
          </>
        )}
      </Hoja>
    </div>
  );
}

// ---------------------------------------------------------------------
// Fila de una reserva: se toca para ver el detalle. Las pendientes llevan
// Rechazar | Confirmar a la vista, que es lo único que corre prisa.
// ---------------------------------------------------------------------
const ETIQUETA: Record<Estado, string> = { pendiente: "Pendiente", confirmada: "Confirmada", rechazada: "Rechazada", cancelada: "Cancelada" };
const personas = (n: number) => `${n} ${n === 1 ? "persona" : "personas"}`;

function FilaReserva({ r, pasado, destacada, turnosPorId, ocupado, onAccion, onConfirmar, onAbrir }: {
  r: Reserva; pasado: boolean; destacada: string | null; turnosPorId: Map<number, Turno>;
  ocupado: boolean; onAccion: (a: Accion) => void; onConfirmar: (r: Reserva) => void; onAbrir: (r: Reserva) => void;
}) {
  const pendiente = r.estado === "pendiente";
  const anulada = r.estado === "rechazada" || r.estado === "cancelada";
  const clase = ["pnl-fila", anulada && "pnl-fila-anulada", destacada === r.id && "pnl-fila-destacada"].filter(Boolean).join(" ");
  return (
    <article id={`reserva-${r.id}`} className={clase}>
      <button type="button" className="pnl-fila-abrir" onClick={() => onAbrir(r)}
        aria-label={`${hhmm(r.hora)}, ${personas(r.personas)}, ${r.nombre}, ${ETIQUETA[r.estado]}. Ver detalles`}>
        <span className="pnl-hora">{hhmm(r.hora)}</span>
        <span className="pnl-fila-texto">
          {(pendiente || anulada) && <span className={`pnl-estado pnl-estado-${pendiente ? "pendiente" : "anulada"}`}>{ETIQUETA[r.estado]}</span>}
          <span className="pnl-nombre">{r.nombre}</span>
          <span className="pnl-det">
            {personas(r.personas)}{pendiente ? ` · ${turnosPorId.get(r.turno_id)?.nombre ?? "Turno"}` : ""}{r.origen === "telefono" ? " · por teléfono" : ""}
          </span>
          {r.comentario && <span className="pnl-nota">“{r.comentario}”</span>}
        </span>
        <Icono nombre="siguiente" className="pnl-fila-flecha" />
      </button>
      {!pasado && pendiente && (
        <div className="pnl-decidir">
          <button type="button" className="pnl-btn" onClick={() => onAccion({ r, tipo: "rechazar" })}>Rechazar</button>
          <button type="button" className="pnl-btn pnl-btn-primario" disabled={ocupado} onClick={() => onConfirmar(r)}>Confirmar</button>
        </div>
      )}
    </article>
  );
}

function DetalleReserva({ r, turno, hoy, pasado, editable, ocupado, onConfirmar, onAccion, onEditar }: {
  r: Reserva; turno?: Turno; hoy: string; pasado: boolean; editable: boolean; ocupado: boolean;
  onConfirmar: () => void; onAccion: (tipo: Accion["tipo"]) => void; onEditar: () => void;
}) {
  const llamar = enlaceLlamar(r.telefono);
  const wa = enlaceWhatsApp(r.telefono);
  const anulada = r.estado === "rechazada" || r.estado === "cancelada";
  return (
    <>
      <p className="pnl-detalle-sub">
        {nombreDia(r.fecha, hoy)} {fechaCorta(r.fecha)} · {personas(r.personas)} · {turno?.nombre ?? "Turno"} · <span className={`pnl-estado-texto pnl-estado-${r.estado}`}>{ETIQUETA[r.estado]}</span>
      </p>
      <div className="pnl-redondos">
        {llamar && <a className="pnl-redondo" href={llamar}><span><Icono nombre="llamar" /></span>Llamar</a>}
        {wa && <a className="pnl-redondo" href={wa} target="_blank" rel="noopener noreferrer"><span><Icono nombre="mensaje" /></span>WhatsApp</a>}
        {editable && !anulada && <button type="button" className="pnl-redondo" onClick={onEditar}><span><Icono nombre="cambiar" /></span>Cambiar</button>}
        {!pasado && r.estado === "pendiente" && (
          <button type="button" className="pnl-redondo pnl-redondo-peligro" onClick={() => onAccion("rechazar")}><span><Icono nombre="anular" /></span>Rechazar</button>
        )}
        {!pasado && r.estado === "confirmada" && (
          <button type="button" className="pnl-redondo pnl-redondo-peligro" onClick={() => onAccion("cancelar")}><span><Icono nombre="anular" /></span>Cancelar</button>
        )}
        {!pasado && anulada && (
          <button type="button" className="pnl-redondo" onClick={() => onAccion("recuperar")}><span><Icono nombre="recuperar" /></span>Recuperar</button>
        )}
      </div>
      {!pasado && r.estado === "pendiente" && (
        <button type="button" className="pnl-btn pnl-btn-primario pnl-btn-grande pnl-btn-ancho" disabled={ocupado} onClick={onConfirmar}>Confirmar</button>
      )}
      <dl className="pnl-datos">
        <div><dt>Teléfono</dt><dd className="pnl-num">{telefonoLegible(r.telefono)}</dd></div>
        {r.email && <div><dt>Email</dt><dd>{r.email}</dd></div>}
        {r.comentario && <div><dt>Comentario</dt><dd>{r.comentario}</dd></div>}
        <div><dt>{r.origen === "web" ? "Pedida" : "Apuntada"}</dt><dd>{r.origen === "web" ? "por la web" : "por teléfono"}, {haceCuanto(r.created_at)}</dd></div>
      </dl>
      {!wa && <p className="pnl-suave">Este teléfono no sirve para WhatsApp.</p>}
    </>
  );
}

function ResumenReserva({ r, turno, hoy }: { r: Reserva; turno?: Turno; hoy: string }) {
  return (
    <p>
      <strong>{nombreDia(r.fecha, hoy)} {fechaCorta(r.fecha)} · {hhmm(r.hora)}</strong> ({turno?.nombre ?? "turno"})<br />
      {r.personas} {r.personas === 1 ? "persona" : "personas"} · {r.nombre} · {telefonoLegible(r.telefono)}
    </p>
  );
}

function HechoWhatsApp({ hecho, hoy, alCerrar }: { hecho: Hecho; hoy: string; alCerrar: () => void }) {
  const url = hecho.mensaje ? enlaceWhatsApp(hecho.r.telefono, textoWhatsApp(hecho.mensaje, hecho.r, hoy)) : null;
  return (
    <>
      {url ? (
        <>
          <p>Si WhatsApp no se ha abierto solo, pulsa aquí. El mensaje ya va escrito: solo tienes que enviarlo.</p>
          <a className="pnl-btn pnl-btn-primario pnl-btn-grande pnl-btn-ancho" href={url} target="_blank" rel="noopener noreferrer" onClick={alCerrar}>
            Enviar WhatsApp a {hecho.r.nombre.split(/\s+/)[0]}
          </a>
        </>
      ) : hecho.mensaje ? (
        <p className="pnl-aviso pnl-aviso-atencion">Este teléfono no sirve para WhatsApp: llama al cliente.</p>
      ) : null}
      <button type="button" className="pnl-btn pnl-btn-grande pnl-btn-ancho" style={{ marginTop: 8 }} onClick={alCerrar}>Cerrar</button>
    </>
  );
}
