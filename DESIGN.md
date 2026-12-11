# DESIGN.md — diseño

## Estado
**Rediseño 12/2026: dirección "Casa de comidas con oficio"**, en la web pública, el panel, los iconos, el email y la imagen para compartir. Sale de comparar 3 prototipos (A cinematográfica, B casa de comidas, C dehesa editorial): base clara de B, sobriedad tipográfica y noche de los postres de A, y contención de C. El porqué, la comparativa y las capturas (antes, prototipos, después) están en `docs/rediseno/` (`decision.md`, `resumen.md`). No copiar diseños de otros proyectos de Javi (Iguana Garage, LiftTrack).

## Idea
Un restaurante de pueblo bien hecho, no un restaurante de diseño. Los colores salen del bar de verdad: paredes crema, **manteles mostaza**, esparto y luz cálida; los postres se grabaron sobre negro. Nada de toros, flamenco ni azulejo. **Ajuste 12/2026 (Javi):** la mostaza en grande se veía poco limpia, así que la web abre y cierra en **noche** (cabecera, portada, postres, cierre y pie) y lee en crema por dentro. La mostaza queda en las fotos (los manteles de verdad) y en detalles. Lo memorable es ese contraste: noche con el salón cálido arriba y crema para leer. Todo lo demás es tranquilo: listas con puntos de carta en lugar de tarjetas y fotos grandes sin marco.

## Color (variables en `src/app/(web)/web.css`; el panel, en `src/app/panel/panel.css`)
| Nombre | Valor | Papel | Contraste |
|---|---|---|---|
| crema | `#f6eedc` | fondo de la web | — |
| loza | `#fffdf8` | superficies: opciones, campos, tarjetas del panel | — |
| tinta | `#2b2118` | texto y botón principal | 13,6:1 sobre crema |
| suave | `#66563f` | texto secundario | 6,1:1 sobre crema |
| mostaza | `#c99a3a` | solo detalles: filete del aviso y de "Solicitud recibida". **Nunca texto sobre crema** (2,2:1) | — |
| mostaza-texto | `#8a5d10` | acento y subrayado de enlaces sobre crema, la nota 4,4 | 5,0:1 |
| linea | `#b9a57d` | filetes y puntos de carta (decorativo) | — |
| borde-campo | `#857459` | bordes de campos y opciones | 3,9:1 (≥3:1) |
| noche | `#15110d` | postres y pie | — |
| hueso / hueso-suave | `#efe6d3` / `#b5a88f` | texto sobre noche | 15,1:1 / 8,0:1 |
| oro | `#e0b457` | acento y foco sobre noche y sobre tinta | 9,7:1 |
| error | `#a3261b` | errores de formulario | 6,4:1 |

Regla: botón principal = **tinta** sobre fondos claros; sobre noche (clase `.web-oscuro`: cabecera, portada, cierre; y la barra fija) pasa a **hueso** con texto noche (15:1) y el de borde, a contorno hueso. El oro queda para el filete de los datos de la portada y el foco sobre oscuro. El foco es un anillo de 3 px en tinta (oro sobre oscuro).

## Tipografía
- **Ibarra Real Nova** (títulos y logotipo; 400 y 600). Recupera los tipos del impresor Joaquín Ibarra (s. XVIII): tradición tipográfica española, sobria y con oficio.
- **Libre Franklin** (texto; 400 y 600). Grotesca de cartel y periódico, muy legible al sol.
- Autoalojadas en `src/fonts/` (WOFF2, subconjunto latino con ñ, tildes, ¿¡ y €; licencia OFL al lado), cargadas con `next/font/local` en `src/app/fuentes.ts` con `font-display: swap`. Son 4 archivos y unos 66 KB. Variables CSS: `--f-serif` y `--f-sans`.
- Escala (texto base 18 px): h1 `clamp(2.45rem, 10.5vw, 4.4rem)`/1,0 · h2 `clamp(2rem, 7.5vw, 3.1rem)`/1,04 · h3 1,35rem/1,2 · texto 1rem/1,55 · secundario 0,9–0,95rem. Títulos en 600 con `text-wrap: balance`.
- Comparativa de parejas (Ibarra + Franklin, Young Serif + Figtree, Cormorant + Public Sans): `docs/rediseno/tipografia/`.

## Logotipo
Solo tipográfico (`src/web/Logotipo.tsx`, estilos en `src/app/marca.css`): "BAR" pequeño y espaciado, **EXTREMADURA** en Ibarra 600 con espaciado amplio y "Monesterio" entre dos filetes, como la etiqueta de un jamón. El tono viene del rótulo del vídeo de postres ("BAR / EXTREMADURA"), pero no es ese rótulo. Toma el color del texto que lo rodea (tinta sobre crema, hueso sobre noche). Se escala con `font-size`.
- **Icono** (PWA del panel y favicon): la E del logotipo en hueso sobre noche, con "BAR" encima y un filete debajo. El favicon de 32 px lleva solo la E.
- `npm run marca` (`scripts/imagenes-marca.mjs`) genera con Chrome sin ventana y Sharp los iconos del panel (`public/panel/`), los de la web (`public/icono-32.png`, `icono-192.png`, `apple-touch-icon.png`) y la imagen para compartir `public/og.jpg` (1200×630: el comedor y el logotipo sobre noche). Se ejecuta en local y los archivos se suben.

## Forma
- Esquinas casi rectas en la web (3 px, como un rótulo); el panel va aparte (ver Panel del dueño). Sin sombras decorativas en la web.
- Espaciado: márgenes laterales de 20 px (móvil), 32 px (≥600) y 48 px (≥900); secciones de 56 px (móvil) a 88 px (ordenador); ancho máximo de 1180 px (fotos a sangre hasta 1440 px).

## Componentes de la web
- **Botones** de 54 px (46 px el de la cabecera): principal (tinta), borde (contorno de 2 px en tinta). Texto que dice lo que pasa ("Reservar mesa", "Cómo llegar").
- **Cabecera** en noche con el logotipo en hueso; desde 900 px, enlaces Carta, Postres, Horario, Dónde estamos y "Reservar".
- **Portada:** vídeo del salón a sangre (sobre la foto `portada`) y debajo, sobre noche, el titular, los botones y una tabla de 3 datos (4,4 en Google, 10–20 €, martes cerrado). En el primer pantallazo del móvil (375×812) caben el titular, "Reservar mesa" y la barra fija. En tableta (600–899 px) la foto se limita a `min(50vw, 40svh)` de alto para que también quepan el titular y los botones. Desde 900 px, foto o vídeo a la izquierda (58 %) y el texto a la derecha.
- **Jamón:** foto grande a sangre con el nombre del producto.
- **Carta:** lista con puntos entre plato y plato (2 columnas desde 600 px). Sin precios hasta que el dueño pase la carta.
- **Postres (noche):** vídeo de la piña a sangre (poster: la piña ya gratinada) y 3 fotos pegadas (en el móvil, el brownie a lo ancho y 2 en fila; en tableta, 3 en fila; en ordenador, dentro del ancho de la página: texto y vídeo en 16:9 arriba, sin recortarlo ni ampliarlo, y las 3 fotos en fila debajo con aire hasta el comedor).
- **Comedor**, **¿Vas de camino?** (el teléfono en grande, en Ibarra), **Horario** (con puntos de guía entre día y horario), **Dónde estamos** (mapa que solo se carga al pulsar), **opiniones** (la nota 4,4 en grande y enlace a Google, sin copiar reseñas) y **cierre** en noche, seguido del pie.
- **Pie** en noche con el logotipo, contacto y enlaces legales (áreas táctiles de 44 px).
- **Barra fija** en el móvil (hasta 900 px): Reservar (hueso) · Llamar · WhatsApp sobre noche.
- **Formulario de reserva:** pasos separados por puntos de carta, opciones de 56 px en loza con borde de 2 px (seleccionada = tinta), contador con botones cuadrados de 56 px y aviso/error con filete a la izquierda. El comportamiento no cambia.
- **404 y legales:** mismo sistema (el 404 lleva el logotipo y el crema llega a los bordes en cualquier ancho).

## Fotos y vídeos (12/2026)
El material son 4 vídeos 4K en `material/` (no se suben): `salon extremadura nuevo.mov`, `postre final extremadura.mov`, `mouse 1.mov` y `mouse 2.mov`. Las fotos son fotogramas sacados con ffmpeg (`winget install Gyan.FFmpeg`) y guardados como JPG en `material/` con su clave:

| Clave | De dónde sale | Dónde se usa |
|---|---|---|
| `portada` | salón, 3,5 s | portada (y primer fotograma del vídeo), imagen para compartir |
| `salon/comedor`, `salon/mesa` | salón, 5 s y 9,5 s (recorte 4:3) | "El comedor" (la mesa, solo desde 900 px) |
| `platos/jamon` | salón, 15,5 s (plato de jamón y caña) | bloque del jamón |
| `postres/pina`, `postres/brownie`, `postres/canela` | postre, 6 s, 19,5 s y 15 s | la piña es el poster del vídeo; el resto, "Postres caseros" |
| `postres/mousse` | mouse 1, 2,8 s (sin las bandas negras) | "Postres caseros" |

Después, `npm run media` genera `public/media/` y `src/media/manifest.json`. `<Foto>` (`src/web/Foto.tsx`) pinta una foto si está en el manifest y nada si no está (va dentro de `<picture>`: en las retículas, se coloca el `picture`). Para más platos: `material/platos/<plato>.jpg` con la clave que tiene en `src/web/datos.ts`.

**Vídeos** (`public/media/video/`, H.264 sin audio, `+faststart`; los pinta `src/web/Video.tsx`):
- `salon-720.mp4` (móvil, 0,8 MB) y `salon-1080.mp4` (desde 900 px, 1,7 MB): salón de 3,5 s a 17,2 s, encima de la foto de portada. Aparece con un fundido cuando ya se está reproduciendo.
- `pina-540.mp4` (0,5 MB) + poster `pina-540.webp` (fotograma de los 4 s: la piña ya gratinada): piña flambeada, de 1,5 s a 8 s, en "Postres caseros".
- No se descargan hasta que se ven, se pausan al salir de pantalla y no se reproducen con `prefers-reduced-motion` ni con ahorro de datos.
- Comando (cambiando `-ss`/`-t`/escala/crf): `ffmpeg -ss 3.5 -t 13.7 -i "material/salon extremadura nuevo.mov" -an -vf "scale=1280:720:flags=lanczos,format=yuv420p" -c:v libx264 -preset slow -crf 27 -profile:v high -movflags +faststart -r 25 public/media/video/salon-720.mp4`

## Restricciones fijas (valen para cualquier dirección)
- **Mobile-first.** La mayoría de visitas llegan desde Google Maps en el móvil, a menudo con poca cobertura (carretera y pueblo).
- **Rendimiento:** la portada se tiene que poder usar rápido con 4G flojo. Vídeo de portada ligero (poster primero, `autoplay muted loop playsinline`, versión más ligera en móvil), imágenes en AVIF/WebP con tamaños adecuados, lazy-load por debajo del primer pantallazo. Como mucho 2 familias tipográficas autoalojadas.
- **Solo material real** del bar (fotos y vídeos del amigo de Javi).
- El botón **Reservar** tiene que estar siempre a mano (en la portada y accesible al hacer scroll en móvil). WhatsApp y llamar también fáciles de encontrar.
- Respetar `prefers-reduced-motion` (sin vídeo en bucle ni animaciones fuertes si el usuario lo pide).
- Accesibilidad: contraste AA, textos legibles al sol (mucha gente lo mira en la calle o en el coche), botones grandes, labels en el formulario, foco visible.
- Idioma: español.

## Panel del dueño ("Grafito", 12/2026)
Elegido por Javi entre 3 propuestas (A Blanco, B Grafito, C Piedra; capturas en `docs/rediseno/panel/`). El panel no lleva los colores de la web: es una herramienta y tiene que ser minimalista. Referencia: los patrones de las apps del iPhone (listas agrupadas, hojas inferiores, acciones en círculos como en Contactos); no se pudo abrir el artículo de diseño de OpenTable para comprobar el suyo.
- **Oscuro (referencia, `prefers-color-scheme`):** fondo `#0e0e0f`, grupos `#1a1a1c`, texto `#f4f4f5`, secundario `#9a9aa0` (6,2:1), botón principal blanco roto con texto negro. **Claro:** fondo `#f2f2f3`, grupos blancos, texto `#111`, secundario `#6b6b70` (5,3:1), botón principal negro. Un solo acento, ámbar, para lo pendiente (`#e6b450` en oscuro, `#875500` en claro, ≥5:1); verde solo en la barra de aforo y rojo para cancelar/rechazar. Los valores y contrastes están en `src/app/panel/panel.css`.
- Todo en Libre Franklin (títulos en 600); Ibarra solo en el logotipo del login. Texto de 18 px, hora en 1,35rem con cifras tabulares, "Hoy" en 2rem.
- **Reservas:** arriba el día y dos flechas redondas; debajo, una píldora con "N por confirmar · N personas" y otra por cada día con pendientes. Secciones con título pequeño en mayúsculas: **Por confirmar** (solo si hay), cada turno con "12 de 40" y una barra fina de aforo, y anuladas plegadas.
- **Fila de reserva:** hora a la izquierda; nombre, personas y comentario entre comillas; flecha a la derecha. Se toca para abrir el **detalle** (hoja inferior): datos (teléfono, email, comentario, de dónde viene) y acciones en círculos de 56 px: Llamar, WhatsApp, Cambiar y Cancelar (o Rechazar / Recuperar). Las pendientes llevan además **Rechazar | Confirmar** a la vista, que es lo único que corre prisa. Las confirmaciones de cada acción son las de siempre.
- Botones en píldora de 48 px (56 px los principales), sin bordes: relleno gris el secundario. Grupos y hojas con esquinas de 16–22 px. Sin sombras salvo el botón "+" de nueva reserva.
- **Pendiente:** punto y texto "Pendiente" en ámbar. Los estados siempre llevan texto.
- Barra inferior con Reservas · Ajustes · Avisos (iconos de trazo de `src/panel/iconos.tsx`); la pestaña activa, en el color del texto.
- Login y "Contraseña nueva" con el logotipo. Manifest y `themeColor` en grafito.

## Email de reserva nueva
`supabase/functions/_shared/avisos-plantillas.ts`: tablas y estilos en línea (Gmail), sin fuentes web ni imágenes (Georgia hace de Ibarra). Fondo crema, caja loza con filete mostaza arriba, logotipo en texto, etiqueta "PENDIENTE", tabla de datos con puntos y botón "Abrir el panel" en tinta. Los datos y los tests son los mismos que antes.
