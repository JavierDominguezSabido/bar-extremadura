import type { Metadata } from "next";
import { Restablecer } from "@/panel/Restablecer";

export const metadata: Metadata = { title: "Contraseña nueva · Reservas" };

export default function PaginaRestablecer() {
  return <Restablecer />;
}
