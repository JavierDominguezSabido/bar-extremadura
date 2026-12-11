import type { Metadata } from "next";
import { BAR, PENDIENTE, TITULAR } from "@/web/datos";

export const metadata: Metadata = {
  title: "Política de privacidad",
  description: "Cómo trata el Bar Extremadura los datos de las reservas.",
  alternates: { canonical: "/privacidad/" },
};

export default function Privacidad() {
  return (
    <article className="web-seccion web-estrecha web-legal">
      <h1>Política de privacidad</h1>
      <p className="web-sub">Última actualización: diciembre de 2026.</p>

      <h2>Quién es el responsable</h2>
      <p>
        {TITULAR.nombre || PENDIENTE}, NIF {TITULAR.nif || PENDIENTE}, titular del {BAR.nombre}, {BAR.direccion},{" "}
        {BAR.cp} {BAR.localidad} ({BAR.provincia}). Email: <a href={`mailto:${BAR.email}`}>{BAR.email}</a>. Teléfono: {BAR.telefono}.
      </p>

      <h2>Qué datos tratamos</h2>
      <ul>
        <li>Al reservar por la web: nombre, teléfono, email (si lo das), el día, la hora y el número de personas, y el comentario que escribas (por ejemplo, alergias).</li>
        <li>Una huella cifrada de tu dirección IP, que no permite saber tu IP, para frenar envíos masivos o automáticos.</li>
        <li>La comprobación anti-spam de Cloudflare Turnstile, que analiza datos técnicos del navegador para distinguir personas de robots.</li>
      </ul>
      <p>Si en el comentario nos indicas alergias o intolerancias, lo usamos solo para preparar tu visita.</p>

      <h2>Para qué y con qué base</h2>
      <ul>
        <li><strong>Gestionar tu reserva</strong> (confirmarla, avisarte de cambios por WhatsApp o por teléfono): porque nos la pides (medidas precontractuales, art. 6.1.b del RGPD). Los datos de salud del comentario, con tu consentimiento explícito al escribirlos (art. 9.2.a).</li>
        <li><strong>Evitar abusos y spam</strong> en el formulario: interés legítimo (art. 6.1.f).</li>
      </ul>
      <p>No usamos tus datos para publicidad ni los vendemos. Esta web no usa cookies de análisis ni de publicidad.</p>

      <h2>Cuánto tiempo los guardamos</h2>
      <ul>
        <li>Las reservas se borran automáticamente a los 12 meses.</li>
        <li>La huella de la IP se borra a los 7 días.</li>
      </ul>

      <h2>Quién más los trata</h2>
      <p>Proveedores que nos prestan el servicio, con contrato y solo para eso:</p>
      <ul>
        <li><strong>Supabase</strong> (base de datos, servidores en la Unión Europea, Irlanda).</li>
        <li><strong>Cloudflare</strong> (alojamiento de la web y comprobación anti-spam).</li>
        <li><strong>Resend</strong> (nos envía por email el aviso de cada reserva nueva).</li>
        <li><strong>WhatsApp</strong> (Meta), cuando te escribimos para confirmar.</li>
      </ul>
      <p>
        Algunos de ellos pueden tratar datos fuera del Espacio Económico Europeo (por ejemplo, en Estados Unidos), con las
        garantías del RGPD (decisión de adecuación o cláusulas contractuales tipo).
      </p>
      <p>
        El mapa de Google Maps solo se carga si pulsas «Ver el mapa»; desde ese momento se aplica la política de privacidad de Google.
      </p>

      <h2>Tus derechos</h2>
      <p>
        Puedes pedirnos acceder a tus datos, corregirlos, borrarlos, oponerte o limitar su uso, y la portabilidad, escribiendo a{" "}
        <a href={`mailto:${BAR.email}`}>{BAR.email}</a>. Si crees que no los tratamos bien, puedes reclamar ante la Agencia Española
        de Protección de Datos (<a href="https://www.aepd.es" target="_blank" rel="noopener">aepd.es</a>).
      </p>
    </article>
  );
}
