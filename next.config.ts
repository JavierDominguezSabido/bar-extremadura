import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { comprobarEnvPublico } from "./src/lib/env-publico";

// Web 100 % estática: `next build` genera la carpeta out/ que sirve Cloudflare.
// Nada que necesite servidor Node (ni Server Actions, ni Route Handlers dinámicos,
// ni middleware). Las imágenes se optimizan antes con scripts/optimizar-imagenes.mjs,
// por eso se desactiva el loader de imágenes por defecto.
const nextConfig: NextConfig = {
  output: "export",
  // URLs con barra final (/panel/, /panel/ajustes/): el service worker del panel
  // (/panel/sw.js) solo controla lo que empieza por /panel/, y /panel sin barra
  // quedaría fuera.
  trailingSlash: true,
  images: {
    unoptimized: true,
  },
};

export default function config(phase: string): NextConfig {
  if (phase === PHASE_PRODUCTION_BUILD) {
    // Las NEXT_PUBLIC_* acaban en el JavaScript público: si hay alguna que no
    // está permitida o tiene forma de secreto, el build falla (src/lib/env-publico.ts).
    // WORKERS_CI = build de Cloudflare (Workers Builds).
    const errores = comprobarEnvPublico(process.env, Boolean(process.env.WORKERS_CI));
    if (errores.length) {
      throw new Error(`Variables públicas del frontend:\n- ${errores.join("\n- ")}`);
    }
  }
  return nextConfig;
}
