// Las dos familias de la marca, autoalojadas (subconjunto latino, OFL) y con
// font-display: swap: con 4G flojo se lee primero con la del sistema.
// Ibarra Real Nova: títulos y logotipo. Libre Franklin: texto.
import localFont from "next/font/local";

export const serif = localFont({
  src: [
    { path: "../fonts/ibarra-real-nova-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/ibarra-real-nova-latin-600-normal.woff2", weight: "600", style: "normal" },
  ],
  variable: "--f-serif",
  display: "swap",
  fallback: ["Georgia", "Times New Roman", "serif"],
});

export const sans = localFont({
  src: [
    { path: "../fonts/libre-franklin-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/libre-franklin-latin-600-normal.woff2", weight: "600", style: "normal" },
  ],
  variable: "--f-sans",
  display: "swap",
  fallback: ["system-ui", "-apple-system", "Segoe UI", "Roboto", "Arial", "sans-serif"],
});
