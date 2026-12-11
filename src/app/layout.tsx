import type { Metadata, Viewport } from "next";
import { BAR } from "@/web/datos";
import { sans, serif } from "./fuentes";
import "./marca.css";

export const metadata: Metadata = {
  metadataBase: new URL(BAR.web),
  title: {
    default: "Bar Extremadura · Restaurante en Monesterio (Badajoz)",
    template: "%s · Bar Extremadura, Monesterio",
  },
  description:
    "Cocina extremeña y jamón ibérico de Monesterio en el Paseo de Extremadura, con aparcamiento en la puerta. Reserva mesa online. Martes cerrado.",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "es_ES",
    siteName: "Bar Extremadura",
    title: "Bar Extremadura · Monesterio",
    description: "Cocina extremeña y jamón de Monesterio. Reserva mesa online.",
    images: [{ url: "/og.jpg", width: 1200, height: 630, alt: "Bar Extremadura, Monesterio: el comedor con manteles mostaza" }],
  },
  icons: {
    icon: [{ url: "/icono-32.png", sizes: "32x32", type: "image/png" }, { url: "/icono-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
  formatDetection: { telephone: false },
  // Hasta el lanzamiento (datos del titular en el aviso legal),
  // que Google no la indexe. Al lanzar: quitar esta línea.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#15110d",
};

// Raíz mínima: cada parte (web pública, panel) pone sus propios estilos.
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" className={`${serif.variable} ${sans.variable}`}>
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  );
}
