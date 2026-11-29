import { Suspense } from "react";
import { Reservas } from "@/panel/Reservas";

// Reservas (hoy por defecto). ?fecha=YYYY-MM-DD cambia de día y ?reserva=<id>
// abre esa reserva (lo usan el push y el email).
export default function PaginaReservas() {
  return (
    <Suspense fallback={<p className="pnl-contenido pnl-suave">Cargando…</p>}>
      <Reservas />
    </Suspense>
  );
}
