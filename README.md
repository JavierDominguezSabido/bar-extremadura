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

## Estructura

```
src/app/                 páginas (Next.js App Router)
worker/index.ts          Worker de Cloudflare (404 + Cron Trigger de keepalive)
wrangler.jsonc           configuración del Worker
scripts/                 utilidades (optimización de imágenes)
public/media/            imágenes optimizadas para web
src/media/manifest.json  tamaños de cada imagen (lo genera npm run media)
supabase/migrations/     migraciones SQL
material/                originales de fotos y vídeos (no se sube al repo)
```
