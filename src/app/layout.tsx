import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "Bar Extremadura · Monesterio",
  description: "Restaurante extremeño en Monesterio (Badajoz).",
  // Mientras la web sea solo "próximamente", que Google no la indexe.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
          padding: "16px",
          boxSizing: "border-box",
          fontFamily: "system-ui, sans-serif",
          textAlign: "center",
          background: "#fff",
          color: "#111",
        }}
      >
        {children}
      </body>
    </html>
  );
}
