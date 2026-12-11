"use client";
import { useState } from "react";
import { supabase } from "./supabase";
import { leerError } from "@/lib/panel/errores";
import { Logotipo } from "@/web/Logotipo";

export function Login({ sinAcceso }: { sinAcceso?: boolean }) {
  const [email, setEmail] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(sinAcceso ? "Esta cuenta no tiene acceso al panel." : null);
  const [modo, setModo] = useState<"entrar" | "olvido" | "enviado">("entrar");

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password: contrasena });
    setEnviando(false);
    if (error) {
      const e2 = leerError(error);
      setError(e2.codigo === "sin_conexion" ? e2.mensaje : "El email o la contraseña no son correctos.");
    }
    // Si va bien, PanelShell se entera por onAuthStateChange
  }

  async function olvido(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    const { error } = await supabase().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${location.origin}/panel/restablecer/`,
    });
    setEnviando(false);
    if (error) setError(leerError(error).codigo === "sin_conexion" ? "No hay conexión." : "No se ha podido enviar. Prueba dentro de un rato.");
    else setModo("enviado");
  }

  return (
    <main className="pnl-pantalla-centrada">
      <div className="pnl-caja">
        <Logotipo className="pnl-logo" />
        <h1>Reservas</h1>
        <p className="pnl-suave">Panel del dueño</p>
        {modo === "enviado" ? (
          <>
            <p role="status">Si ese email tiene cuenta, te hemos mandado un enlace para poner una contraseña nueva. Ábrelo en este móvil.</p>
            <button type="button" className="pnl-btn pnl-btn-ancho" onClick={() => setModo("entrar")}>Volver</button>
          </>
        ) : (
          <form onSubmit={modo === "entrar" ? entrar : olvido} style={{ marginTop: 16 }}>
            <label className="pnl-campo">
              <span>Email</span>
              <input type="email" autoComplete="username" inputMode="email" required value={email}
                onChange={(e) => setEmail(e.target.value)} />
            </label>
            {modo === "entrar" && (
              <label className="pnl-campo">
                <span>Contraseña</span>
                <input type="password" autoComplete="current-password" required value={contrasena}
                  onChange={(e) => setContrasena(e.target.value)} />
              </label>
            )}
            {error && <p className="pnl-errores" role="alert" style={{ paddingLeft: 0 }}>{error}</p>}
            <button type="submit" className="pnl-btn pnl-btn-primario pnl-btn-grande pnl-btn-ancho" disabled={enviando}>
              {enviando ? "Un momento…" : modo === "entrar" ? "Entrar" : "Enviarme el enlace"}
            </button>
            <button type="button" className="pnl-btn pnl-btn-fantasma pnl-btn-ancho" style={{ marginTop: 8 }}
              onClick={() => { setModo(modo === "entrar" ? "olvido" : "entrar"); setError(null); }}>
              {modo === "entrar" ? "¿Has olvidado la contraseña?" : "Volver a entrar con contraseña"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
