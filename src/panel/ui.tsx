"use client";
// Piezas comunes del panel: hoja inferior (dialog nativo), mensajes cortos y
// el contexto con el usuario y el "hoy" del panel.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";

// ---------------------------------------------------------------------
// Contexto
// ---------------------------------------------------------------------
export type ContextoPanel = {
  usuario: User;
  hoy: string;           // día del panel (corte a las 04:00)
  hoyCalendario: string; // día de calendario en Madrid
  avisar: (texto: string, tipo?: "ok" | "error") => void;
  salir: () => Promise<void>;
};

export const Contexto = createContext<ContextoPanel | null>(null);

export function usePanel(): ContextoPanel {
  const c = useContext(Contexto);
  if (!c) throw new Error("usePanel fuera del panel");
  return c;
}

// ---------------------------------------------------------------------
// Mensaje corto (toast)
// ---------------------------------------------------------------------
export function useToast() {
  const [toast, setToast] = useState<{ texto: string; tipo: "ok" | "error"; n: number } | null>(null);
  const avisar = useCallback((texto: string, tipo: "ok" | "error" = "ok") => {
    setToast((t) => ({ texto, tipo, n: (t?.n ?? 0) + 1 }));
  }, []);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), toast.tipo === "error" ? 7000 : 4000);
    return () => clearTimeout(id);
  }, [toast]);
  const nodo = toast ? (
    <div className={`pnl-toast ${toast.tipo === "error" ? "pnl-toast-error" : ""}`} role={toast.tipo === "error" ? "alert" : "status"}
      onClick={() => setToast(null)}>
      {toast.texto}
    </div>
  ) : null;
  return { avisar, nodo };
}

// ---------------------------------------------------------------------
// Hoja inferior: <dialog> nativo (foco atrapado, Escape para cerrar)
// ---------------------------------------------------------------------
export function Hoja({ abierta, alCerrar, titulo, children }: {
  abierta: boolean; alCerrar: () => void; titulo: string; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (abierta && !d.open) d.showModal();
    if (!abierta && d.open) d.close();
  }, [abierta]);
  return (
    <dialog ref={ref} className="pnl-hoja" aria-label={titulo}
      onClose={alCerrar}
      onClick={(e) => { if (e.target === ref.current) alCerrar(); }}>
      {abierta && (
        <div className="pnl-hoja-dentro">
          <div className="pnl-hoja-cab">
            <h2>{titulo}</h2>
            <button type="button" className="pnl-btn pnl-btn-fantasma pnl-btn-icono" onClick={alCerrar} aria-label="Cerrar">✕</button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

export function Errores({ lista }: { lista: string[] }) {
  if (!lista.length) return null;
  return <ul className="pnl-errores" role="alert">{lista.map((e) => <li key={e}>{e}</li>)}</ul>;
}
