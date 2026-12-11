import Link from "next/link";
import "./(web)/web.css";

export default function NotFound() {
  return (
    <main className="web web-seccion web-estrecha web-no-encontrada">
      <h1>Página no encontrada</h1>
      <p>Puede que el enlace esté mal o que la página ya no exista.</p>
      <p className="web-acciones">
        <Link href="/" className="web-btn web-btn-primario">Ir al inicio</Link>
        <Link href="/reservar/" className="web-btn web-btn-borde">Reservar mesa</Link>
      </p>
    </main>
  );
}
