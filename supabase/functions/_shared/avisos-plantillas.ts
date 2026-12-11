// Textos del email y del push de "reserva nueva". Módulo puro: se testea con Node.
// Todo lo que escribe el cliente se escapa antes de meterlo en el HTML.

import { escaparHtml, fechaCorta, fechaLarga, hora } from "./formato.ts";

export type ReservaNueva = {
  id: string;
  fecha: string;
  hora: string;
  turno: string;
  personas: number;
  nombre: string;
  telefono: string; // E.164
  email: string | null;
  comentario: string | null;
};

const personas = (n: number) => `${n} ${n === 1 ? "persona" : "personas"}`;

// Enlace al panel en ese día y, si se pasa, en esa reserva: /panel/?fecha=…&reserva=…
export function urlPanel(siteUrl: string, fecha: string, reservaId?: string): string {
  const base = `${siteUrl.replace(/\/+$/, "")}/panel/?fecha=${fecha}`;
  return reservaId ? `${base}&reserva=${reservaId}` : base;
}

export function email(r: ReservaNueva, siteUrl: string) {
  const panel = urlPanel(siteUrl, r.fecha, r.id);
  const tel = r.telefono;
  const wa = `https://wa.me/${tel.replace(/^\+/, "")}`;
  const e = escaparHtml;

  const subject = `Nueva reserva · ${fechaCorta(r.fecha)} · ${hora(r.hora)} · ${personas(r.personas)}`;

  const filas: [string, string][] = [
    ["Día", e(fechaLarga(r.fecha))],
    ["Hora", `${e(hora(r.hora))} (${e(r.turno)})`],
    ["Personas", String(r.personas)],
    ["Nombre", e(r.nombre)],
    ["Teléfono", `<a href="tel:${e(tel)}">${e(tel)}</a> · <a href="${e(wa)}">WhatsApp</a>`],
    ["Email", r.email ? `<a href="mailto:${e(r.email)}">${e(r.email)}</a>` : "—"],
    ["Comentario", r.comentario ? e(r.comentario).replace(/\r?\n/g, "<br>") : "—"],
  ];

  const html = `<!doctype html>
<html lang="es"><body style="font-family:system-ui,sans-serif;font-size:16px;line-height:1.5;color:#111">
<h1 style="font-size:20px">Nueva solicitud de reserva</h1>
<p>Está <b>pendiente</b>: confírmala o recházala desde el panel.</p>
<table cellpadding="6" style="border-collapse:collapse">
${filas.map(([k, v]) => `<tr><td style="color:#555;vertical-align:top">${k}</td><td><b>${v}</b></td></tr>`).join("\n")}
</table>
<p><a href="${e(panel)}" style="display:inline-block;background:#111;color:#fff;padding:12px 18px;border-radius:6px;text-decoration:none">Abrir el panel</a></p>
</body></html>`;

  const text = [
    "Nueva solicitud de reserva (pendiente)",
    "",
    `Día: ${fechaLarga(r.fecha)}`,
    `Hora: ${hora(r.hora)} (${r.turno})`,
    `Personas: ${r.personas}`,
    `Nombre: ${r.nombre}`,
    `Teléfono: ${tel} (WhatsApp: ${wa})`,
    `Email: ${r.email ?? "—"}`,
    `Comentario: ${r.comentario ?? "—"}`,
    "",
    `Panel: ${panel}`,
  ].join("\n");

  return { subject, html, text };
}

// El push va cifrado de extremo a extremo, pero se manda lo mínimo: sin teléfono.
export function push(r: ReservaNueva, siteUrl: string) {
  return {
    title: "Nueva reserva",
    body: `${fechaCorta(r.fecha)} · ${hora(r.hora)} · ${personas(r.personas)} · ${r.nombre}`,
    url: urlPanel(siteUrl, r.fecha, r.id),
    tag: `reserva-${r.id}`,
    reserva_id: r.id,
  };
}

// Qué hacer según la respuesta del servicio de push.
export function estadoPush(status: number): "ok" | "caducada" | "error" {
  if (status >= 200 && status < 300) return "ok";
  if (status === 404 || status === 410) return "caducada";
  return "error";
}
