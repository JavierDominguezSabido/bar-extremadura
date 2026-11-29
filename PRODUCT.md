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
- **Reservas:** vista de hoy por defecto, cambiar de día; cada reserva muestra hora, personas, nombre, teléfono y comentario.
  - Botones: **Confirmar**, **Rechazar**, **Cancelar**. Al confirmar/rechazar se abre WhatsApp con el mensaje al cliente ya escrito (`wa.me/<tel>?text=...`); el dueño solo pulsa enviar.
  - Botón de llamar.
- **Ajustes** (todo editable, nada fijo en el código):
  - Turnos: nombre, hora de inicio, hora de fin de reservas, intervalo entre horas (p. ej. cada 15 min), máximo de personas por turno, activo sí/no.
  - Días de cierre semanales (por defecto: martes).
  - Días/turnos cerrados sueltos (vacaciones, festivos) con motivo.
  - **"Cerrar reservas hoy"** de un toque (cuando está lleno).
  - Antelación mínima (horas) y máxima (días), máximo de personas por reserva.
- **Avisos:** botón "Activar avisos" para Web Push + instrucciones para instalar la app (iPhone: Compartir → Añadir a pantalla de inicio; Android: Instalar). En iPhone los avisos solo funcionan con la app abierta desde la pantalla de inicio (iOS 16.4+).
- El manifest de la PWA solo cubre `/panel` (instalar la web pública no tiene sentido).

## Avisos de reserva nueva
- Email al email del bar (Resend) con todos los datos y un enlace al panel.
- Web Push a todos los dispositivos suscritos.
- El email es el respaldo: ninguna reserva puede depender solo del push.

## Datos (borrador; la migración definitiva se revisa antes de aplicarla)
- `reservas`: id, created_at, fecha, hora, turno_id, personas, nombre, telefono, email (nullable), comentario, estado (`pendiente` | `confirmada` | `rechazada` | `cancelada`), acepta_privacidad, ip_hash (anti-abuso, opcional).
- `turnos`: id, nombre, hora_inicio, hora_fin, intervalo_min, max_personas, activo, orden.
- `ajustes` (una fila): dias_cierre (por defecto `{2}` = martes), antelacion_min_horas, dias_max_antelacion, max_personas_reserva, reservas_abiertas.
- `cierres`: fecha, turno_id (null = todo el día), motivo.
- `push_suscripciones`: endpoint, p256dh, auth, dispositivo, created_at.
- RLS: el anónimo no accede a ninguna tabla salvo lo imprescindible para mostrar disponibilidad (mejor a través de una función que devuelva solo horas libres, nunca datos personales). El dueño autenticado accede a todo.

## Edge Functions
- `disponibilidad`: dada una fecha, devuelve los turnos y horas con plazas libres (sin datos personales).
- `crear-reserva`: verifica Turnstile → valida contra ajustes/turnos/cierres/aforo (en hora de Madrid) → inserta → envía email + push. Limitar abusos (p. ej. máximo de solicitudes por teléfono/día).
- La librería de Web Push para Deno se elige y se prueba en el plan de esa fase.

## Mantenimiento
- Keepalive: Cron Trigger de Cloudflare (gratis) que hace una consulta ligera a Supabase cada pocos días, para que el proyecto Free no se pause por inactividad. No usar GitHub Actions para esto (GitHub desactiva los cron en repos sin actividad).
- Borrado automático de reservas antiguas (por ejemplo, más de 12 meses) para cumplir el RGPD (pendiente de decidir el plazo).

## Legal (RGPD)
- Política de privacidad: responsable (el bar), datos recogidos, finalidad (gestionar la reserva), plazo de conservación, derechos, contacto (email del bar).
- Aviso legal con los datos del titular (pendiente: nombre/NIF del titular del negocio).

## Fases
0. Cuentas con el email del bar: Cloudflare (Workers + Turnstile), Supabase y Resend. El repo va en el GitHub de Javi (sirve para su portfolio). Repo base con Next.js estático desplegado en Cloudflare.
1. Diseño: 3 direcciones distintas con contenido y material real → elegir → tipografía → implementar la web pública.
2. Base de datos + Edge Functions de reservas (plan y migración revisados antes).
3. Formulario de reserva público.
4. Panel del dueño + PWA + Web Push + email.
5. Textos legales, SEO local (Google: título, descripción, datos estructurados `Restaurant`), y cambiar el botón "Reservar una mesa" de Google Maps para que apunte a la web.
   - **Al lanzar:** quitar el `robots: { index: false, follow: false }` de `src/app/layout.tsx` (se puso para la página "próximamente") y añadir `robots.txt` + `sitemap.xml`.

## Pendiente del dueño
- Horario completo y turnos (se pueden configurar después desde el panel).
- Carta con precios.
- Si su móvil es iPhone o Android (solo cambia las instrucciones de instalación).
- Datos del titular para el aviso legal.
- Material audiovisual (lo aporta el amigo de Javi).
