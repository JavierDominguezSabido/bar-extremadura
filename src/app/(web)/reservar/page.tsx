import type { Metadata } from "next";
import { Reservar } from "@/web/Reservar";

export const metadata: Metadata = {
  title: "Reservar mesa",
  description: "Reserva mesa en el Bar Extremadura de Monesterio: elige día, hora y cuántos sois. Te confirmamos por WhatsApp.",
  alternates: { canonical: "/reservar/" },
};

export default function PaginaReservar() {
  return (
    <div className="web-seccion web-estrecha">
      <Reservar />
    </div>
  );
}
