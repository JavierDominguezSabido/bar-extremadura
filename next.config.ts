import type { NextConfig } from "next";

// Web 100 % estática: `next build` genera la carpeta out/ que sirve Cloudflare.
// Nada que necesite servidor Node (ni Server Actions, ni Route Handlers dinámicos,
// ni middleware). Las imágenes se optimizan antes con scripts/optimizar-imagenes.mjs,
// por eso se desactiva el loader de imágenes por defecto.
const nextConfig: NextConfig = {
  output: "export",
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
