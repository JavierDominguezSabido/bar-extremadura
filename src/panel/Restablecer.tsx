"use client";
// /panel/restablecer/: se llega desde el enlace del email de "he olvidado la
// contraseña". supabase-js lee el token del enlace y abre una sesión de
// recuperación; aquí se pone la contraseña nueva.
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "./supabase";
import { Logotipo } from "@/web/Logotipo";

export function Restablecer() {
  const [listo, setListo] = useState<"esperando" | "si" | "no">("esperando");
  const [contrasena, setContrasena] = useState("");
  const [repetida, setRepetida] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [hecho, setHecho] = useState(false);

  useEffect(() => {
    const sb = supabase();
    const { data } = sb.auth.onAuthStateChange((evento) => {
      if (evento === "PASSWORD_RECOVERY" || evento === "SIGNED_IN") setListo("si");
    });
    sb.auth.getSession().then(({ data: d }) => { if (d.session) setListo("si"); });
    const id = setTimeout(() => setListo((l) => (l === "esperando" ? "no" : l)), 4000);
    return () => { data.subscription.unsubscribe(); clearTimeout(id); };
  }, []);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (contrasena.length < 10) { setError("Usa al menos 10 caracteres."); return; }
    if (contrasena !== repetida) { setError("Las dos contraseñas no coinciden."); return; }
    const { error } = await supabase().auth.updateUser({ password: contrasena });
    if (error) { setError("No se ha podido cambiar. Pide otro enlace."); return; }
    setHecho(true);
  }

  return (
    <main className="pnl-pantalla-centrada">
      <div className="pnl-caja">
        <Logotipo className="pnl-logo" />
        <h1>Contraseña nueva</h1>
        {hecho ? (
          <>
            <p role="status">Contraseña cambiada. Si usas la app instalada, ábrela y entra con la contraseña nueva.</p>
            <Link className="pnl-btn pnl-btn-primario pnl-btn-ancho" href="/panel/">Ir al panel</Link>
          </>
        ) : listo === "no" ? (
          <>
            <p>Este enlace no es válido o ha caducado. Pide otro desde la pantalla de entrar.</p>
            <Link className="pnl-btn pnl-btn-ancho" href="/panel/">Volver</Link>
          </>
        ) : listo === "esperando" ? (
          <p className="pnl-suave">Comprobando el enlace…</p>
        ) : (
          <form onSubmit={guardar} style={{ marginTop: 16 }}>
            <label className="pnl-campo"><span>Contraseña nueva</span>
              <input type="password" autoComplete="new-password" value={contrasena} onChange={(e) => setContrasena(e.target.value)} />
            </label>
            <label className="pnl-campo"><span>Repítela</span>
              <input type="password" autoComplete="new-password" value={repetida} onChange={(e) => setRepetida(e.target.value)} />
            </label>
            {error && <p className="pnl-errores" role="alert" style={{ paddingLeft: 0 }}>{error}</p>}
            <button type="submit" className="pnl-btn pnl-btn-primario pnl-btn-grande pnl-btn-ancho">Guardar</button>
          </form>
        )}
      </div>
    </main>
  );
}
