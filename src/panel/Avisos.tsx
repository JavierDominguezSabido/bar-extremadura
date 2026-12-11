"use client";
// Avisos: instalar la app (instrucciones según iPhone o Android), activar los
// avisos en este móvil, mandar uno de prueba y ver los dispositivos con avisos.
// El email al bar es el respaldo: ninguna reserva depende solo del push.
import { useCallback, useEffect, useState } from "react";
import { usePanel } from "./ui";
import { activarAvisos, desactivarAvisos, estaInstalada, soportaPush, suscripcionActual } from "./push";
import { borrarDispositivo, cargarDispositivos, probarAviso, type Dispositivo } from "./datos";
import { plataforma, type Plataforma } from "@/lib/panel/plataforma";
import { fechaCorta } from "@/lib/panel/fechas";

type EventoInstalar = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

export function Avisos() {
  const { avisar } = usePanel();
  type Info = {
    p: Plataforma; instalada: boolean; soporta: boolean; permiso: NotificationPermission | "no";
    endpoint: string | null; dispositivos: Dispositivo[];
  };
  const [info, setInfo] = useState<Info | null>(null);
  const [version, setVersion] = useState(0);
  const [instalar, setInstalar] = useState<EventoInstalar | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const refrescar = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const sub = await suscripcionActual().catch(() => null);
      const d = await cargarDispositivos();
      if (!vivo) return;
      setInfo({
        p: plataforma(navigator.userAgent, navigator.maxTouchPoints),
        instalada: estaInstalada(),
        soporta: soportaPush(),
        permiso: "Notification" in window ? Notification.permission : "no",
        endpoint: sub?.endpoint ?? null,
        dispositivos: d.ok ? d.datos : [],
      });
    })();
    return () => { vivo = false; };
  }, [version]);

  useEffect(() => {
    const alPedir = (e: Event) => { e.preventDefault(); setInstalar(e as EventoInstalar); };
    window.addEventListener("beforeinstallprompt", alPedir);
    return () => window.removeEventListener("beforeinstallprompt", alPedir);
  }, []);

  async function activar() {
    setOcupado(true);
    try {
      const r = await activarAvisos();
      if (r === "activados") avisar("Avisos activados en este móvil.");
      else if (r === "denegado") avisar("Has bloqueado los avisos. Mira abajo cómo volver a permitirlos.", "error");
      else avisar("Este navegador no admite avisos.", "error");
    } catch {
      avisar("No se han podido activar los avisos. Comprueba la conexión e inténtalo otra vez.", "error");
    }
    setOcupado(false);
    refrescar();
  }

  async function desactivar() {
    setOcupado(true);
    try { await desactivarAvisos(); avisar("Avisos desactivados en este móvil."); } catch { avisar("No se ha podido desactivar.", "error"); }
    setOcupado(false);
    refrescar();
  }

  async function probar() {
    setOcupado(true);
    const r = await probarAviso();
    setOcupado(false);
    if (!r.ok) { avisar(r.error.mensaje, "error"); return; }
    const { enviados, fallidos, caducadas } = r.datos;
    if (enviados) avisar(`Aviso de prueba enviado a ${enviados} dispositivo(s). Debería llegar en unos segundos.`);
    else if (caducadas) avisar("La suscripción de este móvil había caducado. Pulsa «Activar avisos» otra vez.", "error");
    else if (fallidos) avisar("No se ha podido enviar el aviso de prueba.", "error");
    else avisar("No hay ningún dispositivo con avisos activados.", "error");
    refrescar();
  }

  async function quitar(d: Dispositivo) {
    if (!confirm(`¿Quitar los avisos de "${d.dispositivo ?? "este dispositivo"}"?`)) return;
    const r = await borrarDispositivo(d.id);
    if (!r.ok) avisar(r.error.mensaje, "error");
    refrescar();
  }

  if (!info) return <main className="pnl-contenido"><p className="pnl-suave">Cargando…</p></main>;
  const { p, instalada, soporta, permiso, endpoint, dispositivos } = info;
  const activos = !!endpoint && permiso === "granted" && dispositivos.some((d) => d.endpoint === endpoint);

  return (
    <main className="pnl-contenido">
      <h1 style={{ margin: "8px 0 16px" }}>Avisos</h1>
      <p className="pnl-aviso pnl-aviso-info">Cada reserva nueva te llega <strong>siempre por email</strong>. Los avisos en el móvil son para enterarte al momento.</p>

      {!instalada && (
        <section className="pnl-bloque">
          <h2>1. Instala la app en este móvil</h2>
          {p === "iphone" && (
            <>
              <ol className="pnl-pasos">
                <li>Abre esta página en <strong>Safari</strong>.</li>
                <li>Pulsa <strong>Compartir</strong> (el cuadrado con una flecha hacia arriba).</li>
                <li>Elige <strong>Añadir a pantalla de inicio</strong> → <strong>Añadir</strong>.</li>
                <li>Abre <strong>Reservas</strong> desde el icono nuevo y entra con tu email y tu contraseña (la app instalada pide entrar una vez).</li>
                <li>Vuelve a esta pantalla y pulsa <strong>Activar avisos</strong>.</li>
              </ol>
              <p className="pnl-suave">En iPhone, los avisos solo funcionan con la app instalada (iOS 16.4 o posterior).</p>
            </>
          )}
          {p === "android" && (
            <>
              {instalar ? (
                <button type="button" className="pnl-btn pnl-btn-primario pnl-btn-grande pnl-btn-ancho"
                  onClick={async () => { await instalar.prompt(); await instalar.userChoice; setInstalar(null); refrescar(); }}>
                  Instalar la app
                </button>
              ) : (
                <ol className="pnl-pasos">
                  <li>Pulsa el menú <strong>⋮</strong> del navegador (arriba a la derecha).</li>
                  <li>Elige <strong>Instalar aplicación</strong> (o <strong>Añadir a pantalla de inicio</strong>).</li>
                  <li>Abre <strong>Reservas</strong> desde el icono nuevo.</li>
                </ol>
              )}
              <p className="pnl-suave">En Android los avisos funcionan también sin instalarla, pero instalada es más cómodo.</p>
            </>
          )}
          {p === "otro" && <p>En el móvil, abre esta página y sigue las instrucciones que salgan aquí.</p>}
        </section>
      )}

      <section className="pnl-bloque">
        <h2>{instalada ? "Avisos en este móvil" : "2. Activa los avisos"}</h2>
        {!soporta ? (
          p === "iphone" && !instalada
            ? <p>Primero instala la app (paso 1). Desde Safari no se pueden activar.</p>
            : p === "iphone"
              ? <p className="pnl-aviso pnl-aviso-atencion">Este iPhone no admite avisos: hace falta iOS 16.4 o posterior. Actualízalo en Ajustes → General → Actualización de software.</p>
              : <p className="pnl-aviso pnl-aviso-atencion">Este navegador no admite avisos. Prueba con Chrome.</p>
        ) : permiso === "denied" ? (
          <div className="pnl-aviso pnl-aviso-atencion">
            <strong>Has bloqueado los avisos en este móvil.</strong>
            {p === "iphone"
              ? <p>Para permitirlos: Ajustes del iPhone → Notificaciones → Reservas → Permitir notificaciones.</p>
              : <p>Para permitirlos: mantén pulsado el icono de la app → Información de la app → Notificaciones; o en el navegador, el candado de la barra de direcciones → Permisos → Notificaciones.</p>}
          </div>
        ) : activos ? (
          <>
            <p><strong>✓ Avisos activados en este móvil.</strong></p>
            <div className="pnl-acciones">
              <button type="button" className="pnl-btn pnl-btn-primario pnl-btn-grande" disabled={ocupado} onClick={probar}>Enviar aviso de prueba</button>
              <button type="button" className="pnl-btn" disabled={ocupado} onClick={desactivar}>Desactivar en este móvil</button>
            </div>
            <p className="pnl-suave" style={{ marginTop: 8 }}>Para probarlo de verdad, cierra la app después de pulsar: el aviso tiene que llegar igual.</p>
          </>
        ) : (
          <button type="button" className="pnl-btn pnl-btn-primario pnl-btn-grande pnl-btn-ancho" disabled={ocupado} onClick={activar}>Activar avisos</button>
        )}
      </section>

      <section className="pnl-bloque">
        <h2>Dispositivos con avisos</h2>
        {dispositivos.length === 0 && <p className="pnl-vacio">Ninguno todavía.</p>}
        <ul className="pnl-lista">
          {dispositivos.map((d) => (
            <li key={d.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
              <span>
                <strong>{d.dispositivo ?? "Dispositivo"}</strong>{d.endpoint === endpoint && " (este)"}<br />
                <span className="pnl-suave">desde el {fechaCorta(d.created_at.slice(0, 10))}</span>
              </span>
              <button type="button" className="pnl-btn" onClick={() => quitar(d)}>Quitar</button>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
