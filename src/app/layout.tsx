import type { Metadata, Viewport } from "next";
import { BAR } from "@/web/datos";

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
    images: [{ url: "/media/portada-1600.webp", width: 1600, height: 900, alt: "Comedor del Bar Extremadura" }],
  },
  formatDetection: { telephone: false },
  // Hasta el lanzamiento (datos del titular en el aviso legal),
  // que Google no la indexe. Al lanzar: quitar esta línea.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#24382a",
};

// Raíz mínima: cada parte (web pública, panel) pone sus propios estilos.
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es">
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  );
}
