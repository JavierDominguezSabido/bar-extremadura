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
    ["Teléfono", `<a href="tel:${e(tel)}" style="color:#2b2118">${e(tel)}</a> · <a href="${e(wa)}" style="color:#2b2118">WhatsApp</a>`],
    ["Email", r.email ? `<a href="mailto:${e(r.email)}" style="color:#2b2118">${e(r.email)}</a>` : "—"],
    ["Comentario", r.comentario ? e(r.comentario).replace(/\r?\n/g, "<br>") : "—"],
  ];

  // Email con la marca (crema, mostaza y tinta), hecho para Gmail: tablas y
  // estilos en línea, sin fuentes web (Georgia hace de Ibarra) ni imágenes.
  // Las celdas de valor se quedan como <td><b>…</b></td>: heredan el estilo de la tabla.
  const serif = "Georgia,'Times New Roman',serif";
  const sans = "Arial,Helvetica,sans-serif";
  const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>Nueva solicitud de reserva</title></head>
<body style="margin:0;padding:0;background:#f6eedc">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6eedc"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fffdf8;border-top:6px solid #c99a3a;font-family:${sans};font-size:16px;line-height:1.5;color:#2b2118">
<tr><td align="center" style="padding:28px 24px 8px;font-family:${serif};color:#2b2118;text-transform:uppercase;line-height:1">
<div style="font-size:11px;letter-spacing:6px">Bar</div>
<div style="font-size:24px;font-weight:bold;letter-spacing:3px;padding:4px 0">Extremadura</div>
<div style="font-size:9px;letter-spacing:4px;border-top:1px solid #2b2118;display:inline-block;padding-top:4px">Monesterio</div>
</td></tr>
<tr><td style="padding:20px 24px 4px">
<h1 style="font-family:${serif};font-size:26px;line-height:1.15;margin:0 0 10px;color:#2b2118">Nueva solicitud de reserva</h1>
<p style="margin:0"><span style="display:inline-block;background:#fff4d6;border:2px solid #c99a3a;color:#6b4a0c;font-weight:bold;font-size:13px;letter-spacing:1px;padding:2px 8px">PENDIENTE</span> Confírmala o recházala desde el panel.</p>
</td></tr>
<tr><td style="padding:12px 24px">
<table role="presentation" width="100%" cellpadding="8" cellspacing="0" style="border-collapse:collapse;font-family:${sans};font-size:16px;color:#2b2118">
${filas.map(([k, v]) => `<tr style="border-bottom:1px dotted #b9a57d"><td width="100" style="color:#66563f;vertical-align:top">${k}</td><td><b>${v}</b></td></tr>`).join("\n")}
</table>
</td></tr>
<tr><td style="padding:12px 24px 28px">
<a href="${e(panel)}" style="display:inline-block;background:#2b2118;color:#fffdf8;font-weight:bold;padding:14px 22px;border-radius:3px;text-decoration:none">Abrir el panel</a>
</td></tr>
</table>
<p style="font-family:${sans};font-size:13px;color:#66563f;margin:14px 0 0">Aviso automático de la web del Bar Extremadura.</p>
</td></tr></table>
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
