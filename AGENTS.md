# AGENTS.md — cómo se trabaja en este repo

## Proyecto
Web del Bar Extremadura (Paseo de Extremadura, 109, 06260 Monesterio, Badajoz): web pública + reservas online + panel privado para el dueño. Coste total 0 € (solo planes gratuitos).

## Stack (decidido, no cambiar sin aprobación)
- **Frontend:** Next.js (App Router) + TypeScript, con `output: 'export'` (web 100 % estática). No usar nada que necesite servidor Node: ni Server Actions, ni Route Handlers dinámicos, ni middleware, ni el loader de imágenes por defecto.
- **Hosting:** Cloudflare Workers con static assets (no Pages, no Vercel, no Netlify, no Render).
  - Límite: cada archivo ≤ 25 MiB (vídeos incluidos). Máx. 20.000 archivos.
  - El Worker solo existe para el Cron Trigger de keepalive de Supabase (ver abajo). Las páginas se sirven como estáticos.
- **Backend:** Supabase (plan Free), proyecto nuevo en la cuenta `barextremadura.monesterio@gmail.com`.
  - Postgres + RLS, Supabase Auth (un solo usuario: el dueño), Edge Functions (Deno) para todo lo que necesite servidor.
  - No tocar ningún otro proyecto de Supabase (Iguana Garage, LiftTrack…).
- **Avisos al dueño:** email con Resend (cuenta creada con el email del bar; sin dominio propio solo puede enviar a ese email, que es justo lo que necesitamos) + Web Push en la PWA del panel.
- **Anti-spam:** Cloudflare Turnstile en el formulario; el token se verifica en la Edge Function. La site key está en `src/web/Reservar.tsx`: la real solo en el dominio de producción (es el único dado de alta en Turnstile) y la de prueba de Cloudflare en local y en las previews.
- **URLs con barra final** (`trailingSlash: true`): el service worker del panel (`/panel/sw.js`) solo controla lo que empieza por `/panel/`.
- **Variables públicas del frontend (`NEXT_PUBLIC_*`):** en el build de Cloudflare (producción y previews) salen de `PRODUCCION` en `src/lib/env-publico.ts` (son públicas: URL de Supabase, clave publishable y VAPID pública), salvo que haya una **variable de build** con valor en Cloudflare (Workers Builds → Settings → Build → Variables), que tiene prioridad. En local, `.env.local` (no se sube) apunta al Supabase local. Ningún `.env*` se sube al repo. Solo se permiten las de `src/lib/env-publico.ts`: `next.config.ts` lo comprueba en cada build y falla si hay otro nombre, un valor con otra forma o algo que parezca un secreto.
- **Las previews de Cloudflare usan la base de datos de PRODUCCIÓN** (en el plan Free de Supabase no hay branching): lo que se prueba en una preview son datos reales.
- **Worker:** además del keepalive, traduce las precargas de Next por segmento que el export de Next 16.4 guarda con otro nombre (`worker/segmentos-rsc.ts`).
- **Imágenes:** se optimizan con Sharp con `npm run media` (`scripts/optimizar-imagenes.mjs`: AVIF/WebP + varios tamaños). El script se ejecuta en local, no en el build de Cloudflare (allí no está `material/`), y lo que genera en `public/media/` (más `src/media/manifest.json`) se sube al repo. Nunca se suben originales pesados a `public/`.
- **Marca:** los iconos (panel y web) y la imagen para compartir (`public/og.jpg`) se generan en local con `npm run marca` (`scripts/imagenes-marca.mjs`, usa Chrome sin ventana) y se suben. Las fuentes van autoalojadas en `src/fonts/` (`next/font/local`): nada de fuentes de servicios externos.

## Seguridad y secretos
- Nunca subir secretos al repo. Local: `.env.local` (en `.gitignore`). Edge Functions: `supabase secrets set`.
- En el frontend solo van la URL de Supabase, la clave publishable, la VAPID pública y la site key de Turnstile.
- La service role key, la secret key de Turnstile, la API key de Resend y las claves VAPID privadas viven SOLO en los secretos de Supabase.
- La tabla `reservas` no se puede leer ni escribir con la clave anónima. Las reservas se crean solo a través de la Edge Function.

## Forma de trabajar (obligatorio)
- Una rama por tarea, creada desde `main` actualizado. Nada de commit/push/merge hasta que Javi lo apruebe. Borrar las ramas ya fusionadas.
- Base de datos y funciones nuevas: primero el plan (y la migración SQL), Javi lo revisa, y después el código. Nunca cambiar producción sin aprobación.
- Las migraciones van en `supabase/migrations/` y se aplican con la CLI (`npx supabase`, fijada en `package.json`). Cada tabla nueva lleva sus `GRANT` explícitos para cada rol que la use (también `service_role`): en la nube no hay permisos automáticos.
- Antes de cualquier cambio en remoto, se prueba en local (Docker Desktop + `npm run db:start`): `npm run db:test`, `npm run test:concurrencia`, `npm run test:realtime`, `npm run test:panel` y los tests de las funciones (`test:funciones:unidad` y, con `SERVE_LOG`, `test:funciones`) tienen que pasar.
- Después de desplegar, Javi lo prueba en su móvil real.
- Si un documento (PRODUCT.md, DESIGN.md, AGENTS.md) se queda desactualizado, se actualiza en la misma rama.

## Material audiovisual
- Los originales (fotos y vídeos del amigo de Javi) van en `material/` (en `.gitignore`).
- Las versiones optimizadas para web van en `public/media/`.
- Los vídeos para web: H.264 MP4 (+ WebM opcional), sin audio para los de fondo, por debajo de 25 MiB, con imagen `poster`.

## Hora
Todo lo relacionado con fechas y horas de reserva va en `Europe/Madrid`, tanto en el frontend como en la Edge Function y en SQL.
