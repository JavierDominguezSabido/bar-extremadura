# Bar Extremadura

Web del Bar Extremadura (Monesterio, Badajoz): web pública, reservas online y panel para el dueño.

- **Frontend:** Next.js 16 (App Router, TypeScript) exportado como web estática (`out/`).
- **Hosting:** Cloudflare Workers con static assets, desplegado automáticamente desde `main` (Workers Builds). Cada rama tiene su URL de preview.
- **Backend:** Supabase (Postgres + RLS, Auth, Edge Functions).

La documentación del proyecto está en [AGENTS.md](AGENTS.md), [PRODUCT.md](PRODUCT.md) y [DESIGN.md](DESIGN.md).

## Desarrollo

Requiere Node 26 (ver `.node-version`).

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # genera out/
npm run preview    # build + Worker en local (http://localhost:8787)
npm run lint
npm run typecheck
npm run media      # optimiza material/ → public/media/ (AVIF + WebP)
```

### Supabase en local

Requiere Docker Desktop abierto. La CLI va como dependencia de desarrollo (`npx supabase …`).

```bash
npm run db:start           # levanta Supabase local (Postgres, Auth, API, Studio en http://127.0.0.1:54323)
npm run db:reset           # rehace la base local desde las migraciones
npm run db:test            # tests de base de datos (pgTAP, supabase/tests/), con permisos como en la nube
npm run test:concurrencia  # reservas a la vez (web, teléfono, recuperar, editar): no se pasa del aforo
npm run test:realtime      # el aviso en tiempo real solo le llega al dueño (anon y otros usuarios, nada)
# En REMOTO, solo lectura (no crea nada): anon no puede unirse al canal del panel ni recibe avisos
# SUPABASE_URL=https://<ref>.supabase.co SUPABASE_PUBLISHABLE_KEY=sb_publishable_… node scripts/test-realtime-anon-remoto.mjs 90
npm run db:stop
```

### Panel del dueño en local

Necesita `.env.local` (no se sube) con el Supabase local:

```
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<PUBLISHABLE_KEY de `npx supabase status`>
NEXT_PUBLIC_VAPID_PUBLIC_KEY=<la VAPID_PUBLIC_KEY de supabase/functions/.env>
```

```bash
npm run panel:local        # usuarios de prueba (dueno@local.test y sinrol@local.test) y reservas de ejemplo
npm run functions:serve    # para "Enviar aviso de prueba" y para crear reservas como la web
npm run dev                # http://localhost:3000/panel/
npm run test:panel         # módulos puros del panel (fechas, WhatsApp, validaciones…)
```

En el build de Cloudflare, esas variables salen de los valores públicos de producción de `src/lib/env-publico.ts` (una variable de build de Cloudflare con valor tiene prioridad). El build falla si alguna no es la esperada.

### Web pública y formulario de reserva en local

Con Supabase local, `npm run functions:serve` y `npm run dev` (tiene que ser el puerto 3000: es el origen permitido en `supabase/functions/.env`), `http://localhost:3000/reservar/` reserva contra la base local con la clave de prueba de Turnstile. Las fotos se añaden con `npm run media` (ver DESIGN.md).

La contraseña de los usuarios de prueba está en `scripts/panel-local.mjs` (solo existen en el Supabase local).

### Edge Functions en local

Antes, copia `supabase/functions/.env.example` a `supabase/functions/.env` y genera unas claves VAPID de prueba (`npx @pushforge/builder vapid`).

```bash
npm run functions:serve        # disponibilidad, crear-reserva y probar-aviso en http://127.0.0.1:54321/functions/v1/
npm run test:funciones:unidad  # módulos puros de _shared (Node, sin red)
npm run test:funciones         # integración (con functions:serve en marcha; mejor con SERVE_LOG=<log de serve>)
```

`test:funciones` borra las reservas de la base **local**. El caso de Turnstile rechazado necesita servir las funciones con otro secreto: con `TURNSTILE_SECRET_KEY` de prueba `2x…` (o sin `TURNSTILE_PERMITIR_PRUEBA`), y entonces `node --test supabase/functions/tests/turnstile-rechazo.test.mjs`.

El Kong local de Supabase responde él mismo a los preflight de CORS con `*`; las cabeceras CORS de las funciones solo se pueden comprobar en remoto.

El local tiene `"auto_expose_new_tables": false`, igual que la nube: cada tabla nueva necesita sus `GRANT` explícitos (también para `service_role`).

Si `supabase start` falla al descargar `postgrest:v17.1` después de un `supabase link`, borra `supabase/.temp/rest-version`.

Nada se aplica al proyecto remoto sin revisión (ver AGENTS.md). Con la CLI 3.x, los comandos contra el remoto llevan `--remote` (si no, apuntan a la base local).

## Estructura

```
src/app/                 páginas (Next.js App Router)
worker/index.ts          Worker de Cloudflare (404 + Cron Trigger de keepalive)
wrangler.jsonc           configuración del Worker
scripts/                 utilidades (optimización de imágenes, test de concurrencia)
public/media/            imágenes optimizadas para web
src/media/manifest.json  tamaños de cada imagen (lo genera npm run media)
supabase/config.jsonc    configuración de Supabase (local)
supabase/migrations/     migraciones SQL
supabase/tests/          tests de base de datos (pgTAP)
supabase/functions/      Edge Functions (Deno): disponibilidad, crear-reserva, _shared/ y tests/
material/                originales de fotos y vídeos (no se sube al repo)
```
