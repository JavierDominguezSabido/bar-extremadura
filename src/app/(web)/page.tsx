import Link from "next/link";
import { BAR, ENLACES, PLATOS } from "@/web/datos";
import { Foto } from "@/web/Foto";
import { Mapa } from "@/web/Mapa";
import { Video } from "@/web/Video";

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

// El jamón tiene su propia foto grande; la carta lista el resto.
const [JAMON, ...CARTA] = PLATOS;

export default function Inicio() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />

      <section className="web-portada">
        <div className="web-portada-media">
          <Foto clave="portada" alt="" sizes="(min-width: 900px) 58vw, 100vw" prioridad className="web-llenar" />
          <Video src="/media/video/salon-720.mp4" srcGrande="/media/video/salon-1080.mp4" className="web-llenar web-portada-video" />
        </div>
        <div className="web-mantel web-oscuro">
          <h1>Comida de casa a pie de carretera</h1>
          <p className="web-entrada">
            Jamón de Monesterio, guisos de cuchara y postres hechos aquí.
            Aparcas en la puerta y comes tranquilo, vayas de viaje o seas de aquí.
          </p>
          <div className="web-acciones">
            <Link href="/reservar/" className="web-btn web-btn-primario">Reservar mesa</Link>
            <a href={ENLACES.comoLlegar} className="web-btn web-btn-borde" target="_blank" rel="noopener">Cómo llegar</a>
          </div>
          <dl className="web-datos">
            <div><dt>En Google</dt><dd>4,4</dd></div>
            <div><dt>Por persona</dt><dd>10–20 €</dd></div>
            <div><dt>Martes</dt><dd>Cerrado</dd></div>
          </dl>
          <p className="web-servicios">Para comer aquí, para recoger y a domicilio.</p>
        </div>
      </section>

      <section className="web-jamon" aria-labelledby="t-jamon">
        <Foto clave={JAMON.foto} alt="Plato de jamón ibérico cortado y una caña de cerveza" sizes="(min-width: 900px) 62vw, 100vw" className="web-jamon-img" />
        <div className="web-jamon-texto">
          <h2 id="t-jamon">{JAMON.nombre}</h2>
          <p>{JAMON.texto}</p>
        </div>
      </section>

      <section id="carta" className="web-seccion" aria-labelledby="t-carta">
        <h2 id="t-carta">Lo que más se pide</h2>
        <ul className="web-carta">
          {CARTA.map((p) => (
            <li key={p.nombre}>
              <h3>{p.nombre}</h3>
              <p>{p.texto}</p>
            </li>
          ))}
        </ul>
        <p className="web-sub">La carta completa con precios, muy pronto. Cada día hay también platos fuera de carta: pregúntanos.</p>
      </section>

      <section id="postres" className="web-noche" aria-labelledby="t-postres">
        <div className="web-postres">
          <Video src="/media/video/pina-540.mp4" poster="/media/video/pina-540.webp" className="web-postres-video" />
          <div className="web-postres-texto">
            <h2 id="t-postres">Postres caseros</h2>
            <p>Hechos aquí. La piña con crema catalana, gratinada al momento, es de lo que más se pide. También hay churros y granizado de limón.</p>
          </div>
          <figure className="web-postre web-postre-ancho">
            <Foto clave="postres/brownie" alt="Brownie con bola de helado bañada en chocolate caliente, naranja y guinda" sizes="(min-width: 900px) 34vw, 100vw" />
            <figcaption>Brownie con helado y chocolate</figcaption>
          </figure>
          <figure className="web-postre">
            <Foto clave="postres/mousse" alt="Mousse en vaso con galleta, guinda, menta y caramelo" sizes="(min-width: 900px) 17vw, 50vw" />
            <figcaption>Mousse en vaso</figcaption>
          </figure>
          <figure className="web-postre">
            <Foto clave="postres/canela" alt="Postre cremoso en vaso con canela y hojas de menta" sizes="(min-width: 900px) 17vw, 50vw" />
            <figcaption>Crema con canela</figcaption>
          </figure>
        </div>
      </section>

      <section className="web-comedor" aria-labelledby="t-comedor">
        <Foto clave="salon/comedor" alt="Comedor del Bar Extremadura: mesas con mantel mostaza, sillas blancas y lámparas de mimbre" sizes="(min-width: 900px) 60vw, 100vw" className="web-comedor-grande" />
        <div className="web-comedor-texto">
          <h2 id="t-comedor">El comedor</h2>
          <p>Mantel en todas las mesas, persianas de esparto y luz cálida. Para comer tranquilo, aunque vayas de paso.</p>
          <Link href="/reservar/" className="web-btn web-btn-primario">Reservar mesa</Link>
        </div>
        <Foto clave="salon/mesa" alt="Mesa puesta con platos, copas y un bonsái" sizes="(min-width: 900px) 30vw, 100vw" className="web-comedor-mesa" />
      </section>

      <section className="web-seccion web-camino" aria-labelledby="t-camino">
        <h2 id="t-camino">¿Vas de camino?</h2>
        <p>Llámanos o escríbenos por WhatsApp y te lo dejamos preparado para recoger.</p>
        <a href={ENLACES.llamar} className="web-telefono">{BAR.telefono}</a>
        <div className="web-acciones">
          <a href={ENLACES.llamar} className="web-btn web-btn-primario">Llamar</a>
          <a href={ENLACES.whatsapp} className="web-btn web-btn-borde" target="_blank" rel="noopener">Escribir por WhatsApp</a>
        </div>
      </section>

      <div className="web-seccion web-visita">
        <section id="horario" aria-labelledby="t-horario">
          <h2 id="t-horario">Horario</h2>
          <dl className="web-horario">
            <div><dt>Miércoles a lunes</dt><dd>Comidas y cenas</dd></div>
            <div><dt>Martes</dt><dd>Cerrado por descanso</dd></div>
          </dl>
          <p className="web-sub">
            Al <Link href="/reservar/">reservar</Link> verás las horas libres de cada día. Si tienes dudas, llámanos.
          </p>
        </section>

        <section id="donde" aria-labelledby="t-donde">
          <h2 id="t-donde">Dónde estamos</h2>
          <address className="web-direccion">
            {BAR.direccion}<br />{BAR.cp} {BAR.localidad} ({BAR.provincia})
          </address>
          <p className="web-sub">Junto a la carretera, con aparcamiento en la puerta.</p>
          <div className="web-acciones">
            <a href={ENLACES.comoLlegar} className="web-btn web-btn-primario" target="_blank" rel="noopener">Cómo llegar</a>
            <a href={ENLACES.llamar} className="web-btn web-btn-borde">Llamar</a>
          </div>
          <Mapa />
        </section>
      </div>

      <section className="web-seccion web-opiniones" aria-labelledby="t-opiniones">
        <p className="web-nota" aria-hidden="true">4,4</p>
        <div>
          <h2 id="t-opiniones">Lo que dicen de nosotros</h2>
          <p>4,4 de media en Google, con más de 700 opiniones.</p>
          <a href={ENLACES.resenas} className="web-btn web-btn-borde" target="_blank" rel="noopener">Leer las opiniones en Google</a>
        </div>
      </section>

      <section className="web-final web-oscuro" aria-labelledby="t-final">
        <div className="web-seccion">
          <h2 id="t-final">¿Te guardamos mesa?</h2>
          <p>Pídela en un minuto. Te la confirmamos por WhatsApp.</p>
          <Link href="/reservar/" className="web-btn web-btn-primario">Reservar mesa</Link>
        </div>
      </section>
    </>
  );
}
