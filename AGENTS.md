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
- **Anti-spam:** Cloudflare Turnstile en el formulario; el token se verifica en la Edge Function.
- **Imágenes:** se optimizan con Sharp con `npm run media` (`scripts/optimizar-imagenes.mjs`: AVIF/WebP + varios tamaños). El script se ejecuta en local, no en el build de Cloudflare (allí no está `material/`), y lo que genera en `public/media/` (más `src/media/manifest.json`) se sube al repo. Nunca se suben originales pesados a `public/`.

## Seguridad y secretos
- Nunca subir secretos al repo. Local: `.env.local` (en `.gitignore`). Edge Functions: `supabase secrets set`.
- En el frontend solo van la URL de Supabase, la clave publishable/anon y la site key de Turnstile.
- La service role key, la secret key de Turnstile, la API key de Resend y las claves VAPID privadas viven SOLO en los secretos de Supabase.
- La tabla `reservas` no se puede leer ni escribir con la clave anónima. Las reservas se crean solo a través de la Edge Function.

## Forma de trabajar (obligatorio)
- Una rama por tarea, creada desde `main` actualizado. Nada de commit/push/merge hasta que Javi lo apruebe. Borrar las ramas ya fusionadas.
- Base de datos y funciones nuevas: primero el plan (y la migración SQL), Javi lo revisa, y después el código. Nunca cambiar producción sin aprobación.
- Las migraciones van en `supabase/migrations/` y se aplican con la CLI (`npx supabase`, fijada en `package.json`). Cada tabla nueva lleva sus `GRANT` explícitos para cada rol que la use (también `service_role`): en la nube no hay permisos automáticos.
- Antes de cualquier cambio en remoto, se prueba en local (Docker Desktop + `npm run db:start`): `npm run db:test` y `npm run test:concurrencia` tienen que pasar.
- Después de desplegar, Javi lo prueba en su móvil real.
- Si un documento (PRODUCT.md, DESIGN.md, AGENTS.md) se queda desactualizado, se actualiza en la misma rama.

## Material audiovisual
- Los originales (fotos y vídeos del amigo de Javi) van en `material/` (en `.gitignore`).
- Las versiones optimizadas para web van en `public/media/`.
- Los vídeos para web: H.264 MP4 (+ WebM opcional), sin audio para los de fondo, por debajo de 25 MiB, con imagen `poster`.

## Hora
Todo lo relacionado con fechas y horas de reserva va en `Europe/Madrid`, tanto en el frontend como en la Edge Function y en SQL.
