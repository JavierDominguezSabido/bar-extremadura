import type { Metadata } from "next";
import { Ajustes } from "@/panel/Ajustes";

export const metadata: Metadata = { title: "Ajustes · Reservas" };

export default function PaginaAjustes() {
  return <Ajustes />;
}
