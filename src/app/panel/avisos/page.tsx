import type { Metadata } from "next";
import { Avisos } from "@/panel/Avisos";

export const metadata: Metadata = { title: "Avisos · Reservas" };

export default function PaginaAvisos() {
  return <Avisos />;
}
