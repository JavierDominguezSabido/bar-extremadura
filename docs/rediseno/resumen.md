# Rediseño visual · resumen (11/12/2026)

Todo el aspecto del proyecto (web pública, panel, iconos, email e imagen para compartir) pasa a una sola dirección. **El comportamiento no cambia:** la lógica de reservas, panel, avisos y base de datos es la misma y todas las pruebas pasan.

## Qué he elegido y por qué
- **Dirección: "Casa de comidas con oficio"**, una mezcla de los prototipos. La base clara es la de B (crema de las paredes, mostaza de los manteles), porque es lo que mejor se lee al sol en el móvil y es el bar de verdad. De A me llevo la tipografía sobria en mayúsculas espaciadas y la noche para los postres, que se grabaron sobre negro. De C, la contención: listas en lugar de tarjetas y fotos grandes sin marco. Lo memorable es el **"mantel" mostaza** de la portada y del cierre. Razonamiento completo y tabla comparativa: [decision.md](decision.md).
- **Tipografía: Ibarra Real Nova + Libre Franklin.** Ibarra recupera los tipos del impresor Joaquín Ibarra (s. XVIII): tradición española, sobria, con oficio. Franklin es una grotesca de cartel muy legible. Son 2 familias y 4 archivos (unos 66 KB), autoalojadas, en subconjunto latino y con `font-display: swap`. Se compararon con Young Serif + Figtree y Cormorant + Public Sans ([captura](tipografia/comparativa-movil.jpg)).
- **Logotipo** solo tipográfico: "BAR", **EXTREMADURA** espaciada y "Monesterio" entre dos filetes, como la etiqueta de un jamón. El tono viene del rótulo "BAR / EXTREMADURA" del vídeo de postres, sin copiarlo. El icono de la app es la E sobre noche (antes, sobre mostaza: ver el ajuste más abajo).

## Qué ha cambiado
- **Portada:** el vídeo del salón a sangre y, debajo, el mantel mostaza con el titular "Comida de casa a pie de carretera", "Reservar mesa", "Cómo llegar" y los datos (4,4 en Google, 10–20 €, martes cerrado). Todo eso cabe en el primer pantallazo del móvil. Después vienen: el jamón en grande, la carta como carta impresa, los postres sobre negro (vídeo a sangre y fotos pegadas, con el poster cambiado del soplete a la piña ya gratinada), el comedor, "¿Vas de camino?" con el teléfono en grande, el horario con puntos de guía, el mapa (que solo se carga al pulsar), las opiniones, el cierre en mostaza y el pie oscuro. La barra fija Reservar · Llamar · WhatsApp se mantiene.
- **/reservar/, privacidad, aviso legal y 404:** el mismo sistema. El formulario usa las mismas clases y el mismo código, solo con otro aspecto.
- **Panel:** colores de la marca en claro (crema y tinta) y oscuro (noche y oro), títulos en Ibarra y texto en Franklin a 18 px, la pendiente con borde mostaza grueso, estados siempre con texto, iconos de trazo en la barra inferior en lugar de emojis, hojas con filete mostaza, y login y contraseña nueva con el logotipo. Los tamaños de botones (48/56 px), la hora y las personas en grande no cambian.
- **Iconos de la PWA y favicon** a partir del logotipo (`npm run marca`, `scripts/imagenes-marca.mjs`, que sustituye a `iconos-panel.mjs`).
- **Email de reserva nueva** con la marca y compatible con Gmail: tablas, estilos en línea y sin fuentes ni imágenes externas. Mismos datos y mismos tests.
- **Imagen para compartir** (`public/og.jpg`, 1200×630) con el comedor y el logotipo.
- **Documentos:** DESIGN.md reescrito con las decisiones reales, y PRODUCT.md y AGENTS.md actualizados.

## Capturas
| | Antes | Después |
|---|---|---|
| Portada, móvil | [antes/web-movil.jpg](antes/web-movil.jpg) | [despues/web-movil.jpg](despues/web-movil.jpg) · [primer pantallazo](despues/web-movil-pantalla.jpg) |
| Portada, ordenador | [antes/web-ordenador.jpg](antes/web-ordenador.jpg) | [despues/web-ordenador.jpg](despues/web-ordenador.jpg) |
| Portada, tableta | — | [despues/web-tableta.jpg](despues/web-tableta.jpg) |
| /reservar/, móvil | [antes/reservar-movil.jpg](antes/reservar-movil.jpg) | [despues/reservar-movil.jpg](despues/reservar-movil.jpg) |
| Panel, móvil | [antes/panel-movil.jpg](antes/panel-movil.jpg) | [claro](despues/panel-movil.jpg) · [oscuro](despues/panel-movil-oscuro.jpg) · [login](despues/panel-login-pantalla.jpg) · [ajustes](despues/panel-ajustes-movil.jpg) · [avisos](despues/panel-avisos-movil.jpg) |
| Otros | — | [privacidad](despues/privacidad-movil.jpg) · [404](despues/404-movil-pantalla.jpg) · [email](despues/email-movil.jpg) · [icono](despues/icono-panel.png) · [Open Graph](despues/og.jpg) |

Prototipos: [prototipos/](prototipos/) (A, B y C en móvil, primer pantallazo y ordenador).

## Skills usadas y en qué paso
| Paso | Skill |
|---|---|
| Elegir y documentar la dirección (referencias reales buscadas en internet: Lucero, Eleven Madison Park, Otoño de Tres Tipos Gráficos) | `website-design:web-design-system` |
| Plan de secciones y textos de la portada | `website-design:landing-page` |
| Plan de diseño revisado contra los tópicos (quitar antetítulos en mayúsculas, cadenas con puntos medios y números decorativos) e implementación de la web y el panel | `frontend-design:frontend-design` |
| Revisión en móvil (375), tableta (768) y ordenador (1280 y 1440), con teclado, tema oscuro del panel y estados del formulario y las hojas | `ui-design-review:ui-review` |
| Comparación con sistemas de reserva reales (OpenTable, TheFork) | `ui-design-review:ui-compare` |
| Arreglos de la revisión | `ui-design-review:ui-polish` |

UXKIN no se usó (es de pago y no está conectado).

## Revisión de UI: qué salió y qué se hizo
- **Arreglado:** los enlaces del pie tenían un área táctil de menos de 44 px. En tableta, los postres salían a pantalla completa uno tras otro (ahora van 3 en fila). La tapa del mapa era una caja vacía de 300 px que parecía sin terminar (ahora mide 160 px).
- **Comprobado:** el foco con teclado es visible (anillo de 3 px en tinta, oro sobre oscuro). El contraste AA de todos los pares de color está en la tabla de DESIGN.md (texto ≥4,5:1, bordes de campos ≥3:1; la mostaza nunca va como texto sobre crema). El formulario funciona igual: día → hora → datos → Turnstile → "Pedir mesa…". La hoja "Cambiar reserva" del panel se ve bien en oscuro.
- **Se queda así a propósito:** en el panel, a 375 px, la etiqueta "PENDIENTE" baja a la línea de debajo de la hora: no cabe junto a una hora de 1,75rem y "4 personas" sin encoger lo que más importa.
- **Comparación (ui-compare):** OpenTable y TheFork piden personas, fecha y hora y luego los datos, pero OpenTable abre su web en otra pestaña. Aquí todo pasa en la misma página y en el mismo orden, y el botón final resume la reserva ("Pedir mesa · sáb 12 dic · 13:30 · 2 p."). La diferencia que hay que mantener es que la reserva queda **pendiente** y se confirma por WhatsApp: la pantalla final lo dice claramente. No he abierto pantallas reales de esos productos (sin UXKIN): la comparación sale de sus guías de integración.

## Comprobaciones (todas en verde)
`npm run lint` · `npm run typecheck` · `npm run test:panel` (16) · `npm run test:funciones:unidad` (10) · `npm run db:test` (409) · `npm run test:concurrencia` · `npm run test:realtime` · `npm run test:funciones` con `SERVE_LOG` (44) · `npm run build` y la web servida con `wrangler dev` (/, /reservar/, /panel/, 404, fuentes, og.jpg).

## Despliegue (11/12/2026)
- `rediseno/visual` fusionada en `main` y subida. Cloudflare la publicó en unos 30 s.
- `crear-reserva` desplegada en Supabase (por la plantilla del email). Prueba de humo: OPTIONS → 204 y POST vacío → 400 `datos_no_validos`. Sigue sin pedir JWT y **no se creó ninguna reserva**.
- En https://bar-extremadura.barextremadura-monesterio.workers.dev responden 200: `/`, `/reservar/` (carga los días reales), `/panel/` (login con el logotipo), `/privacidad/`, `/aviso-legal/`, `og.jpg`, iconos y manifest. Una página que no existe da 404 con la página nueva. [Captura de producción en el móvil](despues/produccion-movil-pantalla.jpg).
- No entré en el panel de producción: no tengo la contraseña, y no hacía falta.

## Ajuste tras la primera revisión de Javi (11/12/2026)
Javi vio la versión publicada y pidió dos cambios:
- **"El color oro del principio… más limpio y profesional con colores oscuros elegantes".** La cabecera, la portada y el cierre pasan de la mostaza a **noche** (`#15110d`) con texto hueso, y la barra fija del móvil también. Sobre noche, el botón principal es hueso con texto noche (15:1). La mostaza queda en las fotos (los manteles de verdad) y en dos detalles del formulario. El icono de la app y la imagen para compartir pasan a noche (`npm run marca`). El panel no cambia.
- **"El vídeo se ve demasiado aumentado en PC y queda muy pegado a lo de abajo".** En ordenador el vídeo de la piña ocupaba media pantalla de alto y se recortaba para llenarla. Ahora va en 16:9 (sin recortar ni ampliar) al lado del texto, dentro del ancho de la página, con las 3 fotos en fila debajo y 88 px de aire antes del comedor, que también va dentro del ancho y con su propio margen.
- Capturas nuevas en `despues/` (web-movil, web-movil-pantalla, web-ordenador, web-tableta, reservar-movil, og.jpg, icono-panel.png); las de la primera versión en mostaza se reemplazaron.

- **Revisión de UI de la versión oscura** (`ui-review` en producción, 375/768/1440 px y teclado): contraste de 8:1 a 15:1 y foco visible. Se arreglaron dos cosas: el 404 en ordenador era una franja crema con blanco a los lados, y en tableta la foto de la portada dejaba "Reservar mesa" debajo de la barra (ahora mide `min(50vw, 40svh)`). Queda sin tocar, por gusto: en ordenador grande el logotipo de la cabecera y el del pie no están alineados.

- **Limpieza del panel (petición de Javi: "súper fácil de entender y manejar, súper clean").** Cada tarjeta tenía 5 botones del mismo peso; ahora solo Rechazar | Confirmar van en grande y el resto (Llamar, WhatsApp, Cambiar, Cancelar/Recuperar) en una fila de iconos con texto al pie. La pendiente pierde el fondo amarillo y se queda con la franja mostaza; la etiqueta de estado va junto al nombre; flechas de trazo para el día; "pendientes en otros días" en botones redondos; el aviso azul de Avisos pasa a crema con filete mostaza. Lo que hace cada botón no cambia. Capturas: `despues/panel-movil.jpg` y `panel-movil-oscuro.jpg`.

- **Panel "Grafito" (12/2026).** A Javi no le gustó la limpieza anterior (colores e interfaz poco minimalista). Se hicieron 3 propuestas con los mismos datos (A Blanco, B Grafito, C Piedra; `panel/comparativa-lista.jpg` y `panel/comparativa-hoja.jpg`) y eligió **B**. El panel deja los colores de la web: grafito en oscuro y blanco en claro, un solo acento ámbar para lo pendiente, todo en Libre Franklin, filas limpias que se tocan para abrir el detalle con las acciones en círculos, y Rechazar | Confirmar a la vista solo en las pendientes. Las confirmaciones, los mensajes de WhatsApp y lo que guarda cada acción no cambian; lo único nuevo es que Llamar, WhatsApp, Cambiar y Cancelar están a un toque más (en el detalle). Capturas: `despues/panel-movil.jpg`, `panel-movil-oscuro.jpg`, `panel-avisos-movil.jpg`.

## Qué no he podido hacer
- **Ver la web en un móvil de verdad** (sol, 4G flojo, iPhone y Android): las capturas son de Chrome con la pantalla del móvil simulada.
- **Probar el email nuevo en Gmail real:** se renderizó en el navegador. El primer email de una reserva real (o una de prueba tuya) es la prueba de verdad.
- **Fotos de más platos:** siguen faltando (carrilladas, presa, pulpo…). La carta funciona sin ellas.

## Qué tienes que probar tú en el móvil
1. Abrir la web desde Google Maps: que en el primer pantallazo se vea el salón, "Reservar mesa" y la barra de abajo, y que se lea bien al sol.
2. Que el vídeo del salón y el de la piña arranquen solos (y no con ahorro de datos).
3. Hacer una reserva de prueba de principio a fin y mirar el **email** en Gmail (en el móvil y en el ordenador). Después, rechazarla desde el panel.
4. El panel instalado: el **icono nuevo** puede tardar en cambiar. Si sigue saliendo "BE", borra la app de la pantalla de inicio y vuelve a añadirla (los avisos hay que activarlos otra vez en ese caso).
5. El panel en modo oscuro (de noche) y en claro: que se lean bien "PENDIENTE", Confirmar y la hora.
6. Compartir el enlace de la web por WhatsApp para ver la imagen nueva (WhatsApp guarda en caché la anterior durante un tiempo).
