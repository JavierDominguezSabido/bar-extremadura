import Link from "next/link";
import { BAR, ENLACES, PLATOS } from "@/web/datos";
import { existeFoto, Foto } from "@/web/Foto";
import { Mapa } from "@/web/Mapa";

// Datos estructurados para Google (ficha de restaurante).
const JSON_LD = {
  "@context": "https://schema.org",
  "@type": "Restaurant",
  name: BAR.nombre,
  url: BAR.web,
  telephone: BAR.telefonoE164,
  email: BAR.email,
  servesCuisine: ["Extremeña", "Española", "Tapas"],
  priceRange: "10–20 €",
  acceptsReservations: true,
  hasMenu: `${BAR.web}/#carta`,
  address: {
    "@type": "PostalAddress",
    streetAddress: BAR.direccion,
    postalCode: BAR.cp,
    addressLocality: BAR.localidad,
    addressRegion: BAR.provincia,
    addressCountry: "ES",
  },
};

export default function Inicio() {
  const conFoto = existeFoto("portada");
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />

      <section className={`web-portada${conFoto ? " web-portada-foto" : ""}`}>
        <Foto clave="portada" alt="" sizes="100vw" prioridad className="web-portada-img" />
        <div className="web-portada-texto">
          <p className="web-antetitulo">Monesterio · Badajoz</p>
          <h1>Cocina extremeña y jamón de Monesterio</h1>
          <p className="web-entrada">
            En el Paseo de Extremadura, a pie de carretera y con aparcamiento en la puerta.
            Para el que va de viaje y para el de aquí.
          </p>
          <div className="web-acciones">
            <Link href="/reservar/" className="web-btn web-btn-primario">Reservar mesa</Link>
            <a href={ENLACES.comoLlegar} className="web-btn web-btn-claro" target="_blank" rel="noopener">Cómo llegar</a>
          </div>
          <ul className="web-datos" aria-label="En resumen">
            <li><strong>4,4</strong> en Google</li>
            <li><strong>10–20 €</strong> por persona</li>
            <li>Comer aquí, recoger o a domicilio</li>
            <li>Martes cerrado</li>
          </ul>
        </div>
      </section>

      <section id="carta" className="web-seccion">
        <h2>Lo que más se pide</h2>
        <p className="web-sub">La carta completa con precios, muy pronto. Pregunta también por los platos del día.</p>
        <ul className="web-platos">
          {PLATOS.map((p) => (
            <li key={p.nombre} className="web-plato">
              <Foto clave={p.foto} alt={p.nombre} sizes="(min-width: 900px) 25vw, (min-width: 600px) 50vw, 100vw" className="web-plato-img" />
              <h3>{p.nombre}</h3>
              <p>{p.texto}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="web-seccion web-banda">
        <h2>¿Vas de camino?</h2>
        <p>
          Estamos en el Paseo de Extremadura, con aparcamiento en la puerta. Si vas con prisa, llámanos
          o escríbenos por WhatsApp y te lo preparamos para recoger.
        </p>
        <div className="web-acciones">
          <a href={ENLACES.llamar} className="web-btn web-btn-claro">Llamar al {BAR.telefono}</a>
          <a href={ENLACES.whatsapp} className="web-btn web-btn-claro" target="_blank" rel="noopener">Escribir por WhatsApp</a>
        </div>
      </section>

      <section id="horario" className="web-seccion">
        <h2>Horario</h2>
        <dl className="web-horario">
          <div><dt>Miércoles a lunes</dt><dd>Comidas y cenas</dd></div>
          <div><dt>Martes</dt><dd>Cerrado por descanso</dd></div>
        </dl>
        <p className="web-sub">
          Al <Link href="/reservar/">reservar</Link> verás las horas libres de cada día. Si tienes dudas, llámanos.
        </p>
      </section>

      <section id="donde" className="web-seccion">
        <h2>Dónde estamos</h2>
        <address className="web-direccion">
          {BAR.direccion}<br />{BAR.cp} {BAR.localidad} ({BAR.provincia})
        </address>
        <div className="web-acciones">
          <a href={ENLACES.comoLlegar} className="web-btn web-btn-primario" target="_blank" rel="noopener">Cómo llegar</a>
          <a href={ENLACES.llamar} className="web-btn web-btn-borde">Llamar</a>
        </div>
        <Mapa />
      </section>

      <section className="web-seccion web-opiniones">
        <h2>Lo que dicen de nosotros</h2>
        <p><strong className="web-nota">4,4</strong> de media en Google, con más de 700 opiniones.</p>
        <a href={ENLACES.resenas} className="web-btn web-btn-borde" target="_blank" rel="noopener">Leer las opiniones en Google</a>
      </section>

      <section className="web-seccion web-final">
        <h2>¿Te guardamos mesa?</h2>
        <p>Pídela en un minuto. Te la confirmamos por WhatsApp.</p>
        <Link href="/reservar/" className="web-btn web-btn-primario">Reservar mesa</Link>
      </section>
    </>
  );
}
