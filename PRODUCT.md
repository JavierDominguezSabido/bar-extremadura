# PRODUCT.md — qué es y qué hace

## El bar
- **Nombre:** Bar Extremadura. Restaurante extremeño, 10-20 € por persona.
- **Dirección:** Paseo de Extremadura, 109, 06260 Monesterio (Badajoz). Buen acceso desde la carretera y aparcamiento en la puerta (mucha clientela de paso en viajes largos).
- **Teléfono / WhatsApp:** 604 17 79 63 (`https://wa.me/34604177963`).
- **Email del bar:** barextremadura.monesterio@gmail.com.
- **Cierra los martes.** Resto del horario: pendiente de confirmar con el dueño.
- **Servicios:** comer allí, recogida y a domicilio.
- **Platos populares (Google Maps):** bocadillo/tapa de jamón ibérico, piña con crema catalana, chipirones a la plancha, ensaladilla de gambas, carrilladas en salsa, pulpo a la gallega con papas asadas, churros, granizado de limón, serranito, presa, chocos. La carta completa con precios está pendiente de que la pase el dueño.
- **Valoración en Google:** 4,4 (más de 700 reseñas). Se destaca: jamón de Monesterio, trato cercano, postres caseros, buena relación calidad-precio.

## Objetivo
1. Una web que haga que la gente quiera venir (fotos y vídeos reales de calidad).
2. Que se pueda reservar mesa desde la propia web, sin coste y sin depender de plataformas de pago.
3. Que el dueño gestione las reservas desde el móvil con un panel sencillo.

## Web pública (mobile-first: casi todos llegan desde Google Maps en el móvil)
- Portada con vídeo/imagen y un botón claro de **Reservar**.
- Platos destacados / carta.
- Horario (martes cerrado), ubicación con mapa y botón "Cómo llegar", teléfono y WhatsApp.
- Enlace a las reseñas de Google (no copiar textos de reseñas en la web).
- Página de reserva.
- Política de privacidad y aviso legal.

## Reserva (flujo del cliente)
1. Elige día → solo aparecen los días abiertos (nunca martes, ni días cerrados) dentro del rango permitido.
2. Elige turno y hora → solo aparecen horas con plazas libres.
3. Número de personas (máximo configurable; para grupos más grandes, mensaje "llámanos o escríbenos por WhatsApp").
4. Nombre, teléfono (obligatorio), email (opcional), comentario (alergias, trona, etc.).
5. Casilla obligatoria de aceptar la política de privacidad + Turnstile.
6. Al enviar: pantalla "Solicitud recibida. Te confirmaremos por WhatsApp". La reserva queda **pendiente** hasta que el dueño la confirma.

## Panel del dueño (`/panel`, PWA instalable)
- Login con Supabase Auth (un único usuario: el dueño).
- **Reservas:** vista de hoy por defecto (el "hoy" del panel cambia a las 04:00, para seguir viendo la cena de esa noche), cambiar de día; pendientes arriba, confirmadas por turno con su ocupación, anuladas plegadas; aviso de pendientes en otros días. Cada reserva muestra hora, personas, nombre, teléfono y comentario.
  - Botones: **Confirmar**, **Rechazar**, **Cancelar** y **Recuperar** (una rechazada o cancelada vuelve a confirmada, solo si hay plazas). Solo se permiten esos cambios de estado (lo controla la base de datos). Al confirmar/rechazar se abre WhatsApp con el mensaje al cliente ya escrito (`wa.me/<tel>?text=...`), solo después de guardar; al cancelar, el dueño elige avisar o no.
  - Botón de llamar.
  - **Reservas por teléfono / WhatsApp:** el dueño las apunta desde el panel (`origen = 'telefono'`, entran confirmadas, cuentan en el aforo, sin Turnstile ni límites anti-abuso; no se les aplican los cierres de la web). Si el turno está lleno, el panel avisa con las cifras y deja "Guardar igualmente".
  - **Cambiar** fecha, turno, hora, personas y comentario de una reserva activa (mismo control de aforo, también con "Guardar igualmente"). Borrar no se puede: se cancela.
  - Se actualiza sola: canal privado de Realtime (solo el dueño) + recarga al volver a la app y cada 60 s.
- **Ajustes** (todo editable, nada fijo en el código):
  - Turnos: nombre, hora de inicio, hora de fin de reservas, intervalo entre horas (p. ej. cada 15 min), máximo de personas por turno, activo sí/no.
  - Días de cierre semanales (por defecto: martes).
  - Días/turnos cerrados sueltos (vacaciones, festivos) con motivo.
  - **"Cerrar reservas hoy"** de un toque (cuando está lleno), para todo el día o solo un turno.
  - Antelación mínima (horas) y máxima (días), máximo de personas por reserva.
- **Avisos:** botón "Activar avisos" para Web Push + "Enviar aviso de prueba" (Edge Function `probar-aviso`, solo el dueño) + instrucciones para instalar la app (iPhone: Compartir → Añadir a pantalla de inicio; Android: Instalar). En iPhone los avisos solo funcionan con la app instalada en la pantalla de inicio (iOS 16.4+). Al tocar un aviso se abre el panel en esa reserva.
- El manifest de la PWA solo cubre `/panel` (instalar la web pública no tiene sentido).

## Avisos de reserva nueva
- Email al email del bar (Resend) con todos los datos y un enlace al panel.
- Web Push a todos los dispositivos suscritos (sin teléfono ni email; lleva el id de la reserva y el enlace `/panel/?fecha=…&reserva=…`).
- El email es el respaldo: ninguna reserva puede depender solo del push.

## Datos
La definición exacta está en `supabase/migrations/` (esto es el resumen). Días de la semana en ISO: 1 = lunes … 7 = domingo.
- `reservas`: id, created_at, fecha, hora (hora de Madrid), turno_id, personas, nombre, telefono (E.164), email (nullable), comentario, estado (`pendiente` | `confirmada` | `rechazada` | `cancelada`), origen (`web` | `telefono`), acepta_privacidad (obligatoria en las de la web; `false` en las de teléfono), ip_hash (anti-abuso; se borra a los 7 días).
- `turnos`: id, nombre, hora_inicio, hora_fin (última hora reservable), intervalo_min, max_personas (aforo del turno), dias_semana (por defecto todos), activo, orden.
  - Provisionales hasta confirmarlos con el dueño: Comida 13:00–15:30 y Cena 20:30–23:00, cada 30 min, 40 personas.
- `ajustes` (una fila): dias_cierre (por defecto `{2}` = martes), antelacion_min_horas (2), dias_max_antelacion (30), max_personas_reserva (10), reservas_abiertas.
- `cierres`: fecha_inicio, fecha_fin, turno_id (null = todo el día), motivo. "Cerrar reservas hoy" = un cierre de hoy.
- `push_suscripciones`: user_id, endpoint, p256dh, auth, dispositivo, created_at.
- Aforo: las reservas `pendiente` y `confirmada` ocupan plaza; `rechazada` y `cancelada` la liberan.
- RLS: el anónimo no tiene ningún permiso. El dueño (usuario con `app_metadata.rol = 'dueno'`) gestiona turnos, ajustes, cierres y sus dispositivos; en `reservas` solo lee y cambia el estado, y crea/edita con `crear_reserva_manual()` y `editar_reserva()`. La disponibilidad y la creación de reservas de la web van solo por Edge Functions (service role), que llaman a `disponibilidad()` y `crear_reserva()`.
- Validaciones en la base de datos: turnos activos sin solaparse, horario que cuadre con el intervalo, al menos un día abierto, cierres sin duplicados.

## Edge Functions
- `disponibilidad`: dada una fecha, devuelve los turnos y horas con plazas libres (sin datos personales).
- `crear-reserva`: verifica Turnstile → valida contra ajustes/turnos/cierres/aforo (en hora de Madrid) → inserta → envía email + push. Anti-abuso: máximo 3 solicitudes por teléfono y día (solo cuentan las de la web), 10 por IP y hora.
- `probar-aviso`: push de prueba a los dispositivos del dueño que la llama (valida el token contra Auth y el rol; si no, 401/403).
- Web Push con `@pushforge/builder` (solo Web Crypto; probado desde el runtime de Supabase hasta Chrome, incluido el 410 al darse de baja). Claves VAPID: pública en base64url, privada en JWK.

## Mantenimiento
- Keepalive: Cron Trigger diario de Cloudflare (gratis) que hace una consulta ligera a Supabase, para que el proyecto Free no se pause por inactividad. No usar GitHub Actions para esto (GitHub desactiva los cron en repos sin actividad).
- RGPD (pg_cron, todos los días): `ip_hash` a null a los 7 días y borrado de las reservas de hace más de 12 meses.

## Legal (RGPD)
- Política de privacidad: responsable (el bar), datos recogidos, finalidad (gestionar la reserva), plazo de conservación, derechos, contacto (email del bar).
- Aviso legal con los datos del titular (pendiente: nombre/NIF del titular del negocio).

## Fases
0. ✅ Cuentas con el email del bar: Cloudflare (Workers + Turnstile), Supabase y Resend. El repo va en el GitHub de Javi (sirve para su portfolio). Repo base con Next.js estático desplegado en Cloudflare.
1. ✅ Diseño: rediseño visual (12/2026) con la dirección "Casa de comidas con oficio", elegida entre 3 prototipos, con la tipografía Ibarra Real Nova + Libre Franklin y el logotipo tipográfico (ver DESIGN.md y `docs/rediseno/`). Pendiente: fotos de más platos.
2. ✅ Base de datos + Edge Functions de reservas.
3. ✅ Formulario de reserva público (`/reservar/`).
4. ✅ Panel del dueño + PWA + Web Push + email. Probado en el móvil de Javi (11/12/2026).
5. ✅ Textos legales (`/privacidad/`, `/aviso-legal/`), SEO local (título, descripción, datos estructurados `Restaurant`), `robots.txt` y `sitemap.xml`.
   - **Al lanzar** (cuando esté el nombre/NIF del titular en `TITULAR` de `src/web/datos.ts`): quitar el `robots: { index: false, follow: false }` de `src/app/layout.tsx` y cambiar el botón "Reservar una mesa" de Google Maps (Google Business Profile → Reservas) para que apunte a `/reservar/`.

## Pendiente del dueño
- Horario completo y turnos (se pueden configurar después desde el panel).
- Carta con precios.
- Si su móvil es iPhone o Android (solo cambia las instrucciones de instalación).
- Datos del titular para el aviso legal.
- Más material audiovisual: hay salón y postres; faltan platos (jamón cortado, carrilladas, presa, pulpo…) y la fachada.
