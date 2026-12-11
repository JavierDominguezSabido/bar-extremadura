# Rediseño visual · decisión (11/12/2026)

Javi pidió que eligiera yo. Aquí están las 3 direcciones, la comparativa y por qué gana una mezcla.

## Las 3 direcciones (prototipos en `/prototipos/a/`, `/b/` y `/c/`, ya borrados)

| | A · "Al servicio de su gusto" | B · "Casa de comidas" | C · "Dehesa contemporánea" |
|---|---|---|---|
| Idea | Cinematográfica, como el rótulo del vídeo de postres | El salón: crema, mostaza de los manteles, esparto, pizarra | Editorial: tipografía enorme, retícula de revista, tierra |
| Fondo | Negro `#0d0b09` | Crema `#f7f0e1` | Papel `#f3efe6` |
| Acento | Dorado `#d6a645` | Mostaza `#c89430` + tinta marrón | Encina `#2e3b2b`, corcho, pimentón |
| Tipografía | Cormorant Garamond + Public Sans | Young Serif + Figtree | Newsreader + Instrument Sans |
| Logotipo | BAR / EXTREMADURA espaciado entre dos esquinas de marco | Placa de doble filete: BAR · EXTREMADURA · Casa de comidas | "*bar* Extremadura" en minúscula editorial con un punto corcho |
| Portada móvil | Vídeo a sangre con el logotipo en grande | Foto/vídeo del salón arriba, titular y botones debajo, datos en tabla | Titular enorme, foto apaisada, botones debajo |
| Panel | Oscuro, dorado | Tarjetas blancas sobre crema, pendiente en mostaza | Líneas finas, sin tarjetas |
| Móvil al sol | Flojo: fondo negro con reflejos, texto claro fino | **El mejor**: texto oscuro sobre claro, contraste alto | Bueno, pero letra fina y muy pequeña en la lista |
| Primer pantallazo (375 px) | Bonito, pero el titular es el logotipo: no dice qué se come | **Dice qué es, dónde y "Reservar" sin hacer scroll** | Titular grande que se come media pantalla |
| Parecido al bar real | Los postres sí; el salón (crema y luz cálida) no | **Es el salón** | Genérico de "restaurante de diseño" |
| Riesgo | Parece un restaurante caro (no lo es: 10–20 €) | Que la pizarra y la "polaroid" caigan en atrezo | Que parezca plantilla de revista |

Capturas: [A móvil](prototipos/a-movil.jpg) · [A ordenador](prototipos/a-ordenador.jpg) · [B móvil](prototipos/b-movil.jpg) · [B ordenador](prototipos/b-ordenador.jpg) · [C móvil](prototipos/c-movil.jpg) · [C ordenador](prototipos/c-ordenador.jpg). Primer pantallazo en el móvil: [A](prototipos/a-movil-pantalla.jpg) · [B](prototipos/b-movil-pantalla.jpg) · [C](prototipos/c-movil-pantalla.jpg).

## Referencias (sin UXKIN: buscadas en internet)
- **Lucero** (identidad y web de Aron Koehoorn): huye del rojo y amarillo típicos y apuesta por una paleta profunda (azul marino y crema) con serif clásica. Lo que me llevo: **evitar el tópico con una paleta sacada del sitio**, no de la bandera. No me llevo su ilustración (un toro dibujado), que es justo el tópico que Javi no quiere.
- **Eleven Madison Park** (elevenmadisonpark.com): navegación de texto, casi sin adornos y la foto a pantalla completa. Lo que me llevo: **contención**. Pocas piezas, la foto manda y nada de tarjetas decorativas.
- **Otoño** (Tres Tipos Gráficos, jamón 100 % ibérico): el nombre y el envase hablan de la dehesa y la bellota con papel y grabado, sin folclore. Lo que me llevo: **tono de etiqueta de producto** (filetes finos, mayúsculas espaciadas, papel). No copio sus grabados.
- **El rótulo del vídeo de postres** ("BAR / EXTREMADURA · AL SERVICIO DE SU GUSTO", serif en mayúsculas espaciadas): de ahí sale el tono del logotipo, no el logotipo.

## Decisión: B como base, con la sobriedad de A → "Casa de comidas con oficio"
Pensando en quien llega desde Google Maps con el móvil, a menudo en la carretera o en la calle al sol y con 4G flojo:

1. **Base clara de B.** Texto casi negro sobre crema es lo que mejor se lee al sol (A, con fondo negro, refleja y cansa). Y es el bar de verdad: paredes crema, manteles mostaza, esparto y luz cálida. El primer pantallazo dice qué es, dónde y "Reservar mesa" sin hacer scroll.
2. **De A me llevo la tipografía sobria y la noche de los postres.** El logotipo usa mayúsculas espaciadas, como el rótulo, y los postres van sobre negro, a sangre, igual que se grabaron. El contraste con el resto de la página marca el momento "postre casero".
3. **De C me llevo la contención editorial.** Listas con filetes en lugar de tarjetas con borde, mucho aire y fotos grandes sin marco.
4. **Lo que descarto de B:** la pizarra con marco de madera y la foto "polaroid" torcida (atrezo). La carta pasa a ser una lista de carta impresa con puntos guía.

## Tipografía: Ibarra Real Nova + Libre Franklin
Comparé 3 parejas con los mismos textos ([captura](tipografia/comparativa-movil.jpg)):

| Pareja | A favor | En contra |
|---|---|---|
| **Ibarra Real Nova + Libre Franklin** | Ibarra es la recuperación de los tipos del impresor aragonés Joaquín Ibarra (s. XVIII): tradición tipográfica española, sobria, con oficio. En mayúsculas espaciadas recuerda al rótulo. Franklin es una grotesca de cartel y periódico, muy legible a 18 px | Ibarra no tiene versalitas (no hacen falta) |
| Young Serif + Figtree | Mucho carácter de cartel | Un solo peso (todo "grita"), está muy de moda y tira a cafetería |
| Cormorant Garamond + Public Sans | Elegante | Demasiado fina para leer al sol y en pantallas baratas, y parece de restaurante caro |

**Elegida: Ibarra Real Nova (400 y 600) para títulos y logotipo + Libre Franklin (400 y 600) para el texto.** Son 2 familias y 4 archivos WOFF2 de subconjunto latino (con ñ, tildes, ¿¡ y €), unos 66 KB en total. Van autoalojadas con `next/font/local` y `font-display: swap`, y tienen licencia OFL (gratis).
