import type { Metadata } from "next";
import Link from "next/link";
import { BAR, PENDIENTE, TITULAR } from "@/web/datos";

export const metadata: Metadata = {
  title: "Aviso legal",
  description: "Datos del titular de la web del Bar Extremadura.",
  alternates: { canonical: "/aviso-legal/" },
};

export default function AvisoLegal() {
  return (
    <article className="web-seccion web-estrecha web-legal">
      <h1>Aviso legal</h1>

      <h2>Titular de la web</h2>
      <p>En cumplimiento de la Ley 34/2002, de servicios de la sociedad de la información (LSSI):</p>
      <ul>
        <li>Titular: {TITULAR.nombre || PENDIENTE}</li>
        <li>NIF: {TITULAR.nif || PENDIENTE}</li>
        <li>Nombre comercial: {BAR.nombre}</li>
        <li>Domicilio: {BAR.direccion}, {BAR.cp} {BAR.localidad} ({BAR.provincia})</li>
        <li>Email: <a href={`mailto:${BAR.email}`}>{BAR.email}</a></li>
        <li>Teléfono: {BAR.telefono}</li>
      </ul>

      <h2>Uso de la web</h2>
      <p>
        Esta web informa sobre el {BAR.nombre} y permite pedir mesa. Una solicitud de reserva no es firme hasta que la
        confirmamos por WhatsApp o por teléfono. Los platos y horarios pueden cambiar; ante cualquier duda, llámanos.
      </p>

      <h2>Propiedad intelectual</h2>
      <p>Los textos, fotos y vídeos de esta web son del {BAR.nombre} o se usan con permiso. No se pueden copiar sin autorización.</p>

      <h2>Datos personales</h2>
      <p>Cómo tratamos los datos de las reservas: <Link href="/privacidad/">política de privacidad</Link>.</p>
    </article>
  );
}
