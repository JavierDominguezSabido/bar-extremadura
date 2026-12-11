import type { Metadata, Viewport } from "next";
import { PanelShell } from "@/panel/PanelShell";
import "./panel.css";

// El manifest y el service worker solo existen dentro de /panel/: la web
// pública no se puede instalar. El panel nunca se indexa (tampoco al lanzar).
export const metadata: Metadata = {
  // Sin la plantilla de la web pública: las páginas del panel ponen su título entero.
  title: { absolute: "Reservas · Bar Extremadura", template: "%s" },
  description: "Panel de reservas del Bar Extremadura.",
  robots: { index: false, follow: false },
  manifest: "/panel/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Reservas", statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/panel/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/panel/apple-touch-icon.png", sizes: "180x180" }],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f2f3" },
    { media: "(prefers-color-scheme: dark)", color: "#0e0e0f" },
  ],
};

export default function PanelLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <PanelShell>{children}</PanelShell>;
}
