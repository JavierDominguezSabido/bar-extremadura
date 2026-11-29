import Link from "next/link";
import { estiloProvisional } from "@/lib/estilo-provisional";

export default function NotFound() {
  return (
    <main style={estiloProvisional}>
      <h1>Página no encontrada</h1>
      <p>
        <Link href="/">Volver al inicio</Link>
      </p>
    </main>
  );
}
