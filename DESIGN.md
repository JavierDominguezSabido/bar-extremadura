# DESIGN.md — diseño

## Estado
**Dirección provisional implementada (12/2026).** Javi pidió avanzar sin esperar a las fotos ni elegir entre 3 prototipos: hay una sola dirección, pensada para funcionar sin fotos y mejorar cuando lleguen. Se puede cambiar cuando haya material real. No copiar diseños de otros proyectos de Javi (Iguana Garage, LiftTrack).

## Dirección: "casa de comidas de carretera extremeña"
- **Paleta** (variables CSS en `src/app/(web)/web.css`, todo cuelga de `.web`):
  - cal `#faf6ee` (fondo), tinta `#1f1a15` (texto), suave `#5a5047` (texto secundario, 7,3:1)
  - encina `#24382a` (cabecera y portada), ocre `#e0b04f` (acentos sobre oscuro, 6,3:1)
  - pimentón `#9e2b1b` (botón principal y banda; blanco encima 7,5:1)
- **Tipografía:** de momento, fuentes del sistema (nada que descargar con poca cobertura): títulos en serif (`Iowan Old Style`, Palatino, Georgia), texto en `system-ui`, 18 px. **Pendiente:** el paso de elegir tipografía.
- **Portada:** bloque verde encina con textura de rayas suaves, título grande, "Reservar mesa" + "Cómo llegar" y chips de datos (4,4 en Google, 10–20 €, servicios, martes cerrado). Con la foto `portada` en el manifest, se convierte en portada a sangre con degradado para que el texto se lea.
- **Secciones:** lo que más se pide (tarjetas; con foto si existe `platos/<plato>`), banda pimentón "¿Vas de camino?", horario, dónde estamos (mapa de Google que solo se carga al pulsar), opiniones (enlace a Google, sin copiar reseñas) y cierre con "Reservar mesa".
- **Móvil:** barra fija abajo con Reservar · Llamar · WhatsApp (se oculta desde 900 px, donde "Reservar" está en la cabecera).
- **Formulario:** personas (contador) → día (botones, 14 primeros + "Ver más días") → hora (por turno, solo las que tienen sitio para ese número de personas) → datos → Turnstile → "Pedir mesa · sáb 12 dic · 21:00 · 2 p.". Botones de 52–56 px.

## Fotos (cuando lleguen)
1. Copiar los originales a `material/` con estos nombres (la clave es la ruta sin extensión): `portada.jpg`, `platos/jamon.jpg`, `platos/carrilladas.jpg`, `platos/presa.jpg`, `platos/pulpo.jpg`, `platos/chipirones.jpg`, `platos/ensaladilla.jpg`, `platos/serranito.jpg`, `platos/postres.jpg`.
2. `npm run media` → genera `public/media/` y `src/media/manifest.json` (se suben al repo).
3. No hay que tocar código: `<Foto>` (`src/web/Foto.tsx`) las pinta si están en el manifest y no pinta nada si no.
4. Vídeo de portada: todavía no está montado (no hay material). Cuando lo haya, ver las restricciones de abajo.

## Restricciones fijas (valen para cualquier dirección)
- **Mobile-first.** La mayoría de visitas llegan desde Google Maps en el móvil, a menudo con poca cobertura (carretera y pueblo).
- **Rendimiento:** la portada se tiene que poder usar rápido con 4G flojo. Vídeo de portada ligero (poster primero, `autoplay muted loop playsinline`, versión más ligera en móvil), imágenes en AVIF/WebP con tamaños adecuados, lazy-load por debajo del primer pantallazo.
- **Solo material real** del bar (fotos y vídeos del amigo de Javi).
- El botón **Reservar** tiene que estar siempre a mano (en la portada y accesible al hacer scroll en móvil). WhatsApp y llamar también fáciles de encontrar.
- Respetar `prefers-reduced-motion` (sin vídeo en bucle ni animaciones fuertes si el usuario lo pide).
- Accesibilidad: contraste AA, textos legibles al sol (mucha gente lo mira en la calle o en el coche), botones grandes, labels en el formulario.
- Idioma: español.

## Panel del dueño
- App sencilla y clara, pensada para usarla rápido en el móvil durante el servicio.
- Prioridad: ver las reservas de hoy y confirmar con un toque.
- Puede compartir colores y tipografía con la web pública cuando estén decididos, pero se prioriza la claridad frente a la estética.
- **Provisional (fase 4):** colores neutros (blanco, casi negro, grises) en variables CSS de `src/app/panel/panel.css`; tema oscuro con `prefers-color-scheme`, el claro es el de referencia. Fuente del sistema, texto de 18 px, hora y personas grandes. Botones de 48 px (56 px los principales). Estados siempre con texto ("PENDIENTE", "CONFIRMADA") además del color. Barra inferior con Reservas · Ajustes · Avisos; confirmaciones y formularios en hojas inferiores (`<dialog>`). Iconos provisionales "BE" (`scripts/iconos-panel.mjs`).
