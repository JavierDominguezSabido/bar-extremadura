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
npm run db:test            # tests de base de datos (pgTAP, supabase/tests/)
npm run test:concurrencia  # 20 reservas a la vez contra el mismo turno (no se pasa del aforo)
npm run db:stop
```

Nada se aplica al proyecto remoto sin revisión (ver AGENTS.md).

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
material/                originales de fotos y vídeos (no se sube al repo)
```
