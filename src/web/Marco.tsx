// Cabecera, pie y barra fija de acciones de la web pública.
import Link from "next/link";
import { BAR, ENLACES } from "./datos";
import { Logotipo } from "./Logotipo";

export function Cabecera() {
  return (
    <header className="web-cabecera web-oscuro">
      <Link href="/" className="web-marca" aria-label="Bar Extremadura, inicio">
        <Logotipo />
      </Link>
      <nav aria-label="Principal" className="web-nav">
        <Link href="/#carta">Carta</Link>
        <Link href="/#postres">Postres</Link>
        <Link href="/#horario">Horario</Link>
        <Link href="/#donde">Dónde estamos</Link>
        <Link href="/reservar/" className="web-btn web-btn-primario web-btn-peq">Reservar</Link>
      </nav>
    </header>
  );
}

export function Pie() {
  return (
    <footer className="web-pie">
      <div className="web-pie-dentro">
        <Logotipo className="web-pie-logo" />
        <address>
          {BAR.direccion}<br />
          {BAR.cp} {BAR.localidad} ({BAR.provincia})<br />
          <a href={ENLACES.llamar}>{BAR.telefono}</a><br />
          <a href={`mailto:${BAR.email}`}>{BAR.email}</a>
        </address>
        <p>Abrimos de miércoles a lunes.<br />Martes cerrado.</p>
        <nav aria-label="Legal" className="web-pie-legal">
          <Link href="/privacidad/">Política de privacidad</Link>
          <Link href="/aviso-legal/">Aviso legal</Link>
        </nav>
      </div>
    </footer>
  );
}

// Siempre a mano en el móvil: Reservar, Llamar y WhatsApp.
export function BarraAcciones() {
  return (
    <nav className="web-barra" aria-label="Acciones rápidas">
      <Link href="/reservar/" className="web-barra-reservar">Reservar</Link>
      <a href={ENLACES.llamar}>Llamar</a>
      <a href={ENLACES.whatsapp} target="_blank" rel="noopener">WhatsApp</a>
    </nav>
  );
}
