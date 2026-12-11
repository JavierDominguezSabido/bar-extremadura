import { BarraAcciones, Cabecera, Pie } from "@/web/Marco";
import "./web.css";

// Web pública: cabecera, contenido, pie y la barra fija de Reservar/Llamar/WhatsApp.
export default function WebLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="web">
      <a href="#contenido" className="web-saltar">Saltar al contenido</a>
      <Cabecera />
      <main id="contenido">{children}</main>
      <Pie />
      <BarraAcciones />
    </div>
  );
}
