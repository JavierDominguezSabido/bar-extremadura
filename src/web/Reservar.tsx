"use client";
// Formulario de reserva. Habla solo con las Edge Functions `disponibilidad` y
// `crear-reserva` (la base de datos no se puede tocar con la clave pública).
// Orden: personas → día → hora → datos → enviar. Las horas se filtran por
// las plazas libres para ese número de personas.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { fechaCorta, hoyEnMadrid, masDias, nombreDia } from "@/lib/panel/fechas";
import { BAR, ENLACES } from "./datos";

const FUNCIONES = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1`;
// La site key real solo vale en el dominio de producción (así está dado de alta
// en Turnstile). En local y en las previews, la de prueba de Cloudflare.
const HOST_PRODUCCION = new URL(BAR.web).hostname;
const SITE_KEY_REAL = "0x4AAAAAAGYN1fxIsOZoPPoq";
const SITE_KEY_PRUEBA = "1x00000000000000000000AA";
const DIAS_A_MOSTRAR = 14;

type Hora = { hora: string; max_personas: number };
type Turno = { id: number; nombre: string; horas: Hora[] };
type Eleccion = { turno_id: number; turno: string; hora: string };

const MENSAJE_CAMPO: Record<string, string> = {
  nombre: "Escribe tu nombre (mínimo 2 letras).",
  telefono: "Revisa el teléfono: 9 cifras, o con prefijo si es extranjero (+33…).",
  email: "Revisa el email (o déjalo vacío).",
  comentario: "El comentario es demasiado largo (máximo 500 caracteres).",
  acepta_privacidad: "Tienes que aceptar la política de privacidad.",
};

const SIN_CONEXION = `No hemos podido conectar. Revisa la cobertura y vuelve a intentarlo, o llámanos al ${BAR.telefono}.`;

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, o: Record<string, unknown>) => string;
      reset: (id?: string) => void;
      remove: (id?: string) => void;
    };
  }
}

async function pedir<T>(url: string, init?: RequestInit): Promise<{ ok: boolean; status: number; datos: T }> {
  const r = await fetch(url, init);
  const datos = (await r.json().catch(() => ({}))) as T;
  return { ok: r.ok, status: r.status, datos };
}

export function Reservar() {
  const hoy = hoyEnMadrid();
  const [maxPersonas, setMaxPersonas] = useState<number | null>(null);
  const [dias, setDias] = useState<string[] | null>(null);
  const [errorCarga, setErrorCarga] = useState("");
  const [verTodos, setVerTodos] = useState(false);

  const [personas, setPersonas] = useState(2);
  const [fecha, setFecha] = useState<string | null>(null);
  const [turnos, setTurnos] = useState<Turno[] | null>(null);
  const [cargandoHoras, setCargandoHoras] = useState(false);
  const [eleccion, setEleccion] = useState<Eleccion | null>(null);

  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [email, setEmail] = useState("");
  const [comentario, setComentario] = useState("");
  const [acepta, setAcepta] = useState(false);
  const [token, setToken] = useState("");

  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [camposMal, setCamposMal] = useState<string[]>([]);
  const [hecho, setHecho] = useState(false);

  // ---- Días con hueco -------------------------------------------------
  const cargarDias = useCallback(() => {
    pedir<{ dias?: string[]; max_personas_reserva?: number }>(
      `${FUNCIONES}/disponibilidad?desde=${hoy}&hasta=${masDias(hoy, 62)}`,
    ).then((r) => {
      if (!r.ok || !r.datos.dias) throw new Error();
      setDias(r.datos.dias);
      setMaxPersonas(r.datos.max_personas_reserva ?? 10);
    }).catch(() => setErrorCarga(SIN_CONEXION));
  }, [hoy]);
  useEffect(cargarDias, [cargarDias]);

  // ---- Horas del día elegido --------------------------------------------
  const cargarHoras = useCallback(async (f: string) => {
    setCargandoHoras(true);
    setTurnos(null);
    try {
      const r = await pedir<{ turnos?: Turno[] }>(`${FUNCIONES}/disponibilidad?fecha=${f}`);
      if (!r.ok || !r.datos.turnos) throw new Error();
      setTurnos(r.datos.turnos);
    } catch {
      setError(SIN_CONEXION);
    } finally {
      setCargandoHoras(false);
    }
  }, []);

  function elegirDia(f: string) {
    setFecha(f);
    setEleccion(null);
    setError("");
    cargarHoras(f);
  }

  // Si cambian las personas y la hora elegida ya no tiene sitio, se quita.
  function cambiarPersonas(n: number) {
    setPersonas(n);
    const h = turnos?.find((t) => t.id === eleccion?.turno_id)?.horas.find((x) => x.hora === eleccion?.hora);
    if (eleccion && (!h || h.max_personas < n)) setEleccion(null);
  }

  // ---- Turnstile: se pinta cuando aparece el paso de los datos -----------
  const cajaTurnstile = useRef<HTMLDivElement>(null);
  const idTurnstile = useRef<string | null>(null);
  const mostrarDatos = !!eleccion;
  useEffect(() => {
    if (!mostrarDatos || !cajaTurnstile.current) return;
    const el = cajaTurnstile.current;
    const pintar = () => {
      if (!window.turnstile || idTurnstile.current) return;
      idTurnstile.current = window.turnstile.render(el, {
        sitekey: location.hostname === HOST_PRODUCCION ? SITE_KEY_REAL : SITE_KEY_PRUEBA,
        action: "reserva",
        language: "es",
        callback: (t: string) => setToken(t),
        "expired-callback": () => setToken(""),
        "error-callback": () => setToken(""),
      });
    };
    if (window.turnstile) pintar();
    else if (!document.getElementById("turnstile-js")) {
      const s = document.createElement("script");
      s.id = "turnstile-js";
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      s.async = true;
      s.onload = pintar;
      s.onerror = () => setError("No se ha podido cargar la comprobación anti-spam. Revisa la conexión o llámanos.");
      document.head.appendChild(s);
    } else {
      document.getElementById("turnstile-js")!.addEventListener("load", pintar, { once: true });
    }
    return () => {
      if (idTurnstile.current) window.turnstile?.remove(idTurnstile.current);
      idTurnstile.current = null;
      setToken("");
    };
  }, [mostrarDatos]);

  function nuevoToken() {
    setToken("");
    if (idTurnstile.current) window.turnstile?.reset(idTurnstile.current);
  }

  // ---- Enviar ------------------------------------------------------------
  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!fecha || !eleccion) return;
    setError("");
    setCamposMal([]);
    if (!acepta) { setCamposMal(["acepta_privacidad"]); return; }
    if (!token) { setError("Espera a que termine la comprobación anti-spam (el recuadro de Cloudflare)."); return; }

    setEnviando(true);
    try {
      const cuerpo: Record<string, unknown> = {
        fecha, hora: eleccion.hora, turno_id: eleccion.turno_id, personas,
        nombre, telefono, acepta_privacidad: true, turnstile_token: token,
      };
      if (email.trim()) cuerpo.email = email.trim();
      if (comentario.trim()) cuerpo.comentario = comentario.trim();
      const r = await pedir<{ ok?: boolean; codigo?: string; mensaje?: string; campos?: string[] }>(
        `${FUNCIONES}/crear-reserva`,
        { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) },
      );
      if (r.ok) {
        setHecho(true);
        window.scrollTo({ top: 0 });
        return;
      }
      nuevoToken(); // cada token de Turnstile vale para un solo envío
      const d = r.datos;
      if (d.codigo === "datos_no_validos" && d.campos?.length) {
        setCamposMal(d.campos);
        setError("Revisa los datos marcados.");
      } else {
        setError(d.mensaje ?? SIN_CONEXION);
      }
      if (d.codigo && ["sin_plazas", "hora_no_valida", "dia_cerrado", "turno_no_valido", "demasiado_pronto"].includes(d.codigo)) {
        setEleccion(null);
        cargarHoras(fecha);
      }
    } catch {
      nuevoToken();
      setError(SIN_CONEXION);
    } finally {
      setEnviando(false);
    }
  }

  // ---- Pantallas ---------------------------------------------------------
  if (hecho && fecha && eleccion) {
    return (
      <div className="web-reserva-hecha" role="status">
        <h1>Solicitud recibida</h1>
        <p className="web-entrada">
          Te confirmaremos la reserva por WhatsApp al <strong>{telefono}</strong>. Hasta entonces queda pendiente.
        </p>
        <dl className="web-resumen">
          <div><dt>Día</dt><dd>{nombreDia(fecha, hoy)}, {fechaCorta(fecha)}</dd></div>
          <div><dt>Hora</dt><dd>{eleccion.hora} ({eleccion.turno.toLowerCase()})</dd></div>
          <div><dt>Personas</dt><dd>{personas}</dd></div>
        </dl>
        <p>¿Necesitas cambiar algo? Llámanos al <a href={ENLACES.llamar}>{BAR.telefono}</a> o escríbenos por <a href={ENLACES.whatsapp} target="_blank" rel="noopener">WhatsApp</a>.</p>
        <Link href="/" className="web-btn web-btn-borde">Volver al inicio</Link>
      </div>
    );
  }

  const diasVisibles = dias ? (verTodos ? dias : dias.slice(0, DIAS_A_MOSTRAR)) : [];
  const turnosConSitio = turnos?.map((t) => ({ ...t, horas: t.horas.filter((h) => h.max_personas >= personas) }))
    .filter((t) => t.horas.length) ?? [];
  const mal = (c: string) => camposMal.includes(c);

  return (
    <form onSubmit={enviar} className="web-form" noValidate>
      <h1>Reservar mesa</h1>
      <p className="web-sub">
        Elige cuántos sois, el día y la hora. Te confirmamos por WhatsApp. ¿Prefieres hablar? <a href={ENLACES.llamar}>{BAR.telefono}</a>
      </p>

      {/* 1. Personas */}
      <fieldset className="web-paso">
        <legend>¿Cuántos sois?</legend>
        <div className="web-contador">
          <button type="button" onClick={() => cambiarPersonas(Math.max(1, personas - 1))} disabled={personas <= 1} aria-label="Una persona menos">−</button>
          <output aria-live="polite">{personas} {personas === 1 ? "persona" : "personas"}</output>
          <button type="button" onClick={() => cambiarPersonas(Math.min(maxPersonas ?? 10, personas + 1))}
            disabled={maxPersonas !== null && personas >= maxPersonas} aria-label="Una persona más">+</button>
        </div>
        {maxPersonas !== null && (
          <p className="web-nota-campo">
            ¿Sois más de {maxPersonas}? <a href={ENLACES.llamar}>Llámanos</a> o escríbenos por <a href={ENLACES.whatsapp} target="_blank" rel="noopener">WhatsApp</a>.
          </p>
        )}
      </fieldset>

      {/* 2. Día */}
      <fieldset className="web-paso">
        <legend>¿Qué día?</legend>
        {errorCarga ? (
          <div className="web-aviso" role="alert">
            <p>{errorCarga}</p>
            <button type="button" className="web-btn web-btn-borde" onClick={() => { setErrorCarga(""); cargarDias(); }}>Reintentar</button>
          </div>
        ) : dias === null ? (
          <p className="web-cargando">Cargando días…</p>
        ) : dias.length === 0 ? (
          <p className="web-aviso">Ahora mismo no hay días libres para reservar por la web. Llámanos al <a href={ENLACES.llamar}>{BAR.telefono}</a>.</p>
        ) : (
          <>
            <div className="web-opciones">
              {diasVisibles.map((d) => (
                <button key={d} type="button" className="web-opcion" aria-pressed={fecha === d} onClick={() => elegirDia(d)}>
                  <span>{nombreDia(d, hoy)}</span>
                  <small>{fechaCorta(d)}</small>
                </button>
              ))}
            </div>
            {!verTodos && dias.length > DIAS_A_MOSTRAR && (
              <button type="button" className="web-enlace" onClick={() => setVerTodos(true)}>Ver más días</button>
            )}
            <p className="web-nota-campo">Los martes cerramos.</p>
          </>
        )}
      </fieldset>

      {/* 3. Hora */}
      {fecha && (
        <fieldset className="web-paso">
          <legend>¿A qué hora? <span className="web-legend-extra">{nombreDia(fecha, hoy)}, {fechaCorta(fecha)}</span></legend>
          {cargandoHoras ? (
            <p className="web-cargando">Buscando horas libres…</p>
          ) : turnos && turnosConSitio.length === 0 ? (
            <p className="web-aviso">
              Ese día ya no queda sitio para {personas} {personas === 1 ? "persona" : "personas"} por la web. Prueba otro día o llámanos al <a href={ENLACES.llamar}>{BAR.telefono}</a>.
            </p>
          ) : (
            turnosConSitio.map((t) => (
              <div key={t.id} className="web-turno">
                <h3>{t.nombre}</h3>
                <div className="web-opciones web-opciones-horas">
                  {t.horas.map((h) => (
                    <button key={h.hora} type="button" className="web-opcion"
                      aria-pressed={eleccion?.turno_id === t.id && eleccion.hora === h.hora}
                      onClick={() => setEleccion({ turno_id: t.id, turno: t.nombre, hora: h.hora })}>
                      {h.hora}
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </fieldset>
      )}

      {/* 4. Datos */}
      {mostrarDatos && (
        <fieldset className="web-paso">
          <legend>Tus datos</legend>
          <label className="web-campo">
            <span>Nombre</span>
            <input value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="name" required maxLength={80}
              aria-invalid={mal("nombre")} />
            {mal("nombre") && <small className="web-error-campo">{MENSAJE_CAMPO.nombre}</small>}
          </label>
          <label className="web-campo">
            <span>Teléfono (te confirmamos por WhatsApp)</span>
            <input value={telefono} onChange={(e) => setTelefono(e.target.value)} type="tel" inputMode="tel" autoComplete="tel"
              required maxLength={30} aria-invalid={mal("telefono")} />
            {mal("telefono") && <small className="web-error-campo">{MENSAJE_CAMPO.telefono}</small>}
          </label>
          <label className="web-campo">
            <span>Email <em>(opcional)</em></span>
            <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="email" maxLength={254}
              aria-invalid={mal("email")} />
            {mal("email") && <small className="web-error-campo">{MENSAJE_CAMPO.email}</small>}
          </label>
          <label className="web-campo">
            <span>Comentario <em>(opcional: alergias, trona, carrito…)</em></span>
            <textarea value={comentario} onChange={(e) => setComentario(e.target.value)} rows={3} maxLength={500}
              aria-invalid={mal("comentario")} />
            {mal("comentario") && <small className="web-error-campo">{MENSAJE_CAMPO.comentario}</small>}
          </label>
          <label className="web-check">
            <input type="checkbox" checked={acepta} onChange={(e) => setAcepta(e.target.checked)} required
              aria-invalid={mal("acepta_privacidad")} />
            <span>He leído y acepto la <Link href="/privacidad/" target="_blank">política de privacidad</Link>.</span>
          </label>
          {mal("acepta_privacidad") && <small className="web-error-campo">{MENSAJE_CAMPO.acepta_privacidad}</small>}

          <div ref={cajaTurnstile} className="web-turnstile" />

          {error && <p className="web-aviso web-aviso-error" role="alert">{error}</p>}

          <button type="submit" className="web-btn web-btn-primario web-btn-ancho" disabled={enviando}>
            {enviando ? "Enviando…" : `Pedir mesa · ${fechaCorta(fecha!)} · ${eleccion!.hora} · ${personas} p.`}
          </button>
          <p className="web-nota-campo">La reserva queda pendiente hasta que te la confirmemos por WhatsApp.</p>
        </fieldset>
      )}

      {!mostrarDatos && error && <p className="web-aviso web-aviso-error" role="alert">{error}</p>}
    </form>
  );
}
