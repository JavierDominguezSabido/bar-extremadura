"use client";
// Puerta del panel: sin sesión → login; con sesión pero sin rol de dueño → fuera;
// el dueño → el panel con la barra inferior. La seguridad de verdad está en la
// RLS: sin el rol, las consultas no devuelven nada aunque alguien se salte esto.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { Contexto, useToast, type ContextoPanel } from "./ui";
import { Login } from "./Login";
import { Icono } from "./iconos";
import { desactivarAvisos, registrarServiceWorker, resincronizarAvisos } from "./push";
import { diaDelPanel, hoyEnMadrid } from "@/lib/panel/fechas";
import { leerError } from "@/lib/panel/errores";

type Estado = "cargando" | "fuera" | "sin_acceso" | "dentro";

const esDueno = (u: User | null | undefined) => u?.app_metadata?.rol === "dueno";

export function PanelShell({ children }: { children: ReactNode }) {
  const ruta = usePathname() ?? "/panel/";
  const libre = ruta.startsWith("/panel/restablecer");
  const [estado, setEstado] = useState<Estado>("cargando");
  const [usuario, setUsuario] = useState<User | null>(null);
  const [hoy, setHoy] = useState(() => diaDelPanel());
  const [hoyCalendario, setHoyCalendario] = useState(() => hoyEnMadrid());
  const { avisar, nodo: toast } = useToast();

  // Sesión
  useEffect(() => {
    if (libre) return;
    const sb = supabase();
    let vivo = true;

    async function comprobar(session: Session | null) {
      if (!session) { if (vivo) setEstado("fuera"); return; }
      // getUser() lo valida el servidor de Auth. Sin conexión (en el bar puede
      // pasar) se usa lo que hay en la sesión guardada: la RLS sigue mandando.
      const { data, error } = await sb.auth.getUser();
      let u: User | null = data?.user ?? null;
      if (error) {
        if (leerError(error).codigo === "sin_conexion") u = session.user;
        else { await sb.auth.signOut(); if (vivo) setEstado("fuera"); return; }
      }
      if (!esDueno(u)) {
        await sb.auth.signOut();
        if (vivo) setEstado("sin_acceso");
        return;
      }
      if (vivo) { setUsuario(u); setEstado("dentro"); }
    }

    sb.auth.getSession().then(({ data }) => comprobar(data.session));
    const { data: sub } = sb.auth.onAuthStateChange((evento, session) => {
      // No se llama a Supabase dentro del callback (lo recomienda supabase-js)
      if (evento === "SIGNED_IN") setTimeout(() => comprobar(session), 0);
      if (evento === "SIGNED_OUT") setEstado((e) => (e === "sin_acceso" ? e : "fuera"));
    });
    return () => { vivo = false; sub.subscription.unsubscribe(); };
  }, [libre]);

  // Service worker y avisos (una vez dentro)
  useEffect(() => {
    if (estado !== "dentro") return;
    registrarServiceWorker().then(() => resincronizarAvisos());
    // Al tocar una notificación con el panel abierto, el service worker pide navegar
    const alMensaje = (e: MessageEvent) => {
      if (e.data?.tipo === "reserva_nueva") window.dispatchEvent(new Event("panel:recargar"));
    };
    navigator.serviceWorker?.addEventListener("message", alMensaje);
    return () => navigator.serviceWorker?.removeEventListener("message", alMensaje);
  }, [estado]);

  // El "hoy" cambia solo (a las 04:00 en el panel)
  useEffect(() => {
    const id = setInterval(() => { setHoy(diaDelPanel()); setHoyCalendario(hoyEnMadrid()); }, 60_000);
    return () => clearInterval(id);
  }, []);

  const contexto = useMemo<ContextoPanel | null>(() => usuario && {
    usuario, hoy, hoyCalendario, avisar,
    salir: async () => {
      try { await desactivarAvisos(); } catch { /* sin conexión: se borrará al caducar */ }
      await supabase().auth.signOut();
    },
  }, [usuario, hoy, hoyCalendario, avisar]);

  if (libre) return <div className="pnl">{children}</div>;

  return (
    <div className="pnl">
      {estado === "cargando" && <p className="pnl-pantalla-centrada pnl-suave">Cargando…</p>}
      {(estado === "fuera" || estado === "sin_acceso") && <Login key={estado} sinAcceso={estado === "sin_acceso"} />}
      {estado === "dentro" && contexto && (
        <Contexto.Provider value={contexto}>
          {children}
          <NavInferior ruta={ruta} />
        </Contexto.Provider>
      )}
      {toast}
    </div>
  );
}

function NavInferior({ ruta }: { ruta: string }) {
  const r = ruta.endsWith("/") ? ruta : ruta + "/";
  const items = [
    { href: "/panel/", texto: "Reservas", icono: "reservas" as const, activo: r === "/panel/" },
    { href: "/panel/ajustes/", texto: "Ajustes", icono: "ajustes" as const, activo: r.startsWith("/panel/ajustes/") },
    { href: "/panel/avisos/", texto: "Avisos", icono: "avisos" as const, activo: r.startsWith("/panel/avisos/") },
  ];
  return (
    <nav className="pnl-nav" aria-label="Panel">
      <ul>
        {items.map((i) => (
          <li key={i.href}>
            <Link href={i.href} aria-current={i.activo ? "page" : undefined}>
              <Icono nombre={i.icono} className="pnl-nav-icono" />
              {i.texto}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
