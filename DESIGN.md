# DESIGN.md — diseño

## Estado
**Dirección implementada (12/2026), ya con el material real** (vídeo del salón en la portada, fotos de postres, comedor y jamón). Javi pidió avanzar sin elegir entre 3 prototipos: hay una sola dirección. No copiar diseños de otros proyectos de Javi (Iguana Garage, LiftTrack).

## Dirección: "casa de comidas de carretera extremeña"
- **Paleta** (variables CSS en `src/app/(web)/web.css`, todo cuelga de `.web`):
  - cal `#faf6ee` (fondo), tinta `#1f1a15` (texto), suave `#5a5047` (texto secundario, 7,3:1)
  - encina `#24382a` (cabecera y portada), ocre `#e0b04f` (acentos sobre oscuro, 6,3:1)
  - pimentón `#9e2b1b` (botón principal y banda; blanco encima 7,5:1)
- **Tipografía:** de momento, fuentes del sistema (nada que descargar con poca cobertura): títulos en serif (`Iowan Old Style`, Palatino, Georgia), texto en `system-ui`, 18 px. **Pendiente:** el paso de elegir tipografía.
- **Portada:** bloque verde encina con textura de rayas suaves, título grande, "Reservar mesa" + "Cómo llegar" y chips de datos (4,4 en Google, 10–20 €, servicios, martes cerrado). Con la foto `portada` en el manifest, se convierte en portada a sangre con degradado para que el texto se lea.
- **Secciones:** lo que más se pide (tarjetas; con foto si existe `platos/<plato>`), postres caseros (vídeo de la piña + 4 fotos), el comedor (2 fotos), banda pimentón "¿Vas de camino?", horario, dónde estamos (mapa de Google que solo se carga al pulsar), opiniones (enlace a Google, sin copiar reseñas) y cierre con "Reservar mesa".
- **Móvil:** barra fija abajo con Reservar · Llamar · WhatsApp (se oculta desde 900 px, donde "Reservar" está en la cabecera).
- **Formulario:** personas (contador) → día (botones, 14 primeros + "Ver más días") → hora (por turno, solo las que tienen sitio para ese número de personas) → datos → Turnstile → "Pedir mesa · sáb 12 dic · 21:00 · 2 p.". Botones de 52–56 px.

## Fotos y vídeos (12/2026)
El material son 4 vídeos 4K en `material/` (no se suben): `salon extremadura nuevo.mov`, `postre final extremadura.mov`, `mouse 1.mov` y `mouse 2.mov`. Las fotos son fotogramas sacados con ffmpeg (`winget install Gyan.FFmpeg`) y guardados como JPG en `material/` con su clave:

| Clave | De dónde sale | Dónde se usa |
|---|---|---|
| `portada` | salón, 3,5 s | foto de portada (y primer fotograma del vídeo) |
| `salon/comedor`, `salon/mesa` | salón, 5 s y 9,5 s (recorte 4:3) | "El comedor" |
| `platos/jamon` | salón, 15,5 s (plato de jamón y caña) | tarjeta del jamón |
| `postres/pina`, `postres/brownie`, `postres/canela` | postre, 6 s, 19,5 s y 15 s | "Postres caseros" |
| `postres/mousse` | mouse 1, 2,8 s (sin las bandas negras) | "Postres caseros" |

Después, `npm run media` genera `public/media/` y `src/media/manifest.json`. `<Foto>` (`src/web/Foto.tsx`) pinta una foto si está en el manifest y nada si no está. Para más platos: `material/platos/<plato>.jpg` con la clave que tiene en `src/web/datos.ts`.

**Vídeos** (`public/media/video/`, H.264 sin audio, `+faststart`; los pinta `src/web/Video.tsx`):
- `salon-720.mp4` (móvil, 0,8 MB) y `salon-1080.mp4` (desde 900 px, 1,7 MB): salón de 3,5 s a 17,2 s, encima de la foto de portada. Aparece con un fundido cuando ya se está reproduciendo.
- `pina-540.mp4` (0,5 MB) + poster `pina-540.webp`: piña flambeada, de 1,5 s a 8 s, en "Postres caseros".
- No se descargan hasta que se ven, se pausan al salir de pantalla y no se reproducen con `prefers-reduced-motion` ni con ahorro de datos.
- Comando (cambiando `-ss`/`-t`/escala/crf): `ffmpeg -ss 3.5 -t 13.7 -i "material/salon extremadura nuevo.mov" -an -vf "scale=1280:720:flags=lanczos,format=yuv420p" -c:v libx264 -preset slow -crf 27 -profile:v high -movflags +faststart -r 25 public/media/video/salon-720.mp4`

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
