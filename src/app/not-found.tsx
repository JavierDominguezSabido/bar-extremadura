import Link from "next/link";
import { Logotipo } from "@/web/Logotipo";
import "./(web)/web.css";

export default function NotFound() {
  return (
    <main className="web web-seccion web-estrecha web-no-encontrada">
      <Link href="/" aria-label="Bar Extremadura, inicio" className="web-marca"><Logotipo /></Link>
      <h1>Esta página no existe</h1>
      <p>Puede que el enlace esté mal o que la página ya no exista. Desde el inicio llegas a todo.</p>
      <p className="web-acciones">
        <Link href="/" className="web-btn web-btn-primario">Ir al inicio</Link>
        <Link href="/reservar/" className="web-btn web-btn-borde">Reservar mesa</Link>
      </p>
    </main>
  );
}
