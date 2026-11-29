# DESIGN.md — diseño

## Estado
**El diseño de la web pública está ABIERTO.** No hay layout, paleta ni tipografía decididos. No copiar diseños de otros proyectos de Javi (Iguana Garage, LiftTrack). Cuando se elija una dirección, este archivo se reescribe con las decisiones reales.

## Proceso
1. Prototipar **3 direcciones claramente distintas** usando el contenido y el material reales del bar (nada de lorem ipsum ni fotos de stock).
2. Javi elige una (o mezcla partes).
3. Paso aparte para elegir la tipografía.
4. Implementar.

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
- **Provisional (fase 4, hasta la marca):** colores neutros (blanco, casi negro, grises) en variables CSS de `src/app/panel/panel.css`; tema oscuro con `prefers-color-scheme`, el claro es el de referencia. Fuente del sistema, texto de 18 px, hora y personas grandes. Botones de 48 px (56 px los principales). Estados siempre con texto ("PENDIENTE", "CONFIRMADA") además del color. Barra inferior con Reservas · Ajustes · Avisos; confirmaciones y formularios en hojas inferiores (`<dialog>`). Iconos provisionales "BE" (`scripts/iconos-panel.mjs`).
