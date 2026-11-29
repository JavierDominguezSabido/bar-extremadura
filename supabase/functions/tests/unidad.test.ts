// Tests unitarios de los módulos puros de _shared (sin Deno ni red).
// npm run test:funciones:unidad
import { test } from "node:test";
import assert from "node:assert/strict";

import { normalizarTelefono } from "../_shared/telefono.ts";
import { validarSolicitud } from "../_shared/validacion.ts";
import { CODIGOS, error, errorDeReserva } from "../_shared/errores.ts";
import { cabecerasCors, listaDeOrigenes, origenPermitido } from "../_shared/cors.ts";
import { escaparHtml, fechaCorta, fechaLarga, hoyEnMadrid } from "../_shared/formato.ts";
import { diasDisponibles, diasEntre, turnosDelDia } from "../_shared/disponibilidad.ts";
import { email, estadoPush, push } from "../_shared/avisos-plantillas.ts";
import { fuenteDeLaIp, hashIp, ipDeLaPeticion } from "../_shared/ip.ts";

test("normalizarTelefono", () => {
  const casos: [unknown, string | null][] = [
    ["604177963", "+34604177963"],
    ["604 17 79 63", "+34604177963"],
    ["604-17-79-63", "+34604177963"],
    ["(604) 17.79.63", "+34604177963"],
    ["+34 604 17 79 63", "+34604177963"],
    ["0034604177963", "+34604177963"],
    ["924123456", "+34924123456"],          // fijo
    ["+351912345678", "+351912345678"],     // Portugal
    ["0044 7911 123456", "+447911123456"],  // Reino Unido
    ["+34 504177963", null],                // +34 que no empieza por 6/7/8/9
    ["+3460417796", null],                  // +34 con 8 cifras
    ["504177963", null],
    ["60417796", null],
    ["6041779630", null],
    ["abc", null],
    ["", null],
    ["+0123456789", null],
    [null, null],
    [604177963, null],
    ["6".repeat(40), null],
  ];
  for (const [entrada, esperado] of casos) assert.equal(normalizarTelefono(entrada), esperado, String(entrada));
});

const valida = {
  fecha: "2026-12-05", hora: "14:00", turno_id: 1, personas: 4,
  nombre: "  Ana Pérez ", telefono: "604 17 79 63", email: " ANA@Example.com ",
  comentario: "  Una trona  ", acepta_privacidad: true, turnstile_token: "XXXX.DUMMY.TOKEN.XXXX",
};

test("validarSolicitud: válida y normalizada", () => {
  const r = validarSolicitud(valida);
  assert.ok(r.ok);
  assert.deepEqual(r.datos, {
    fecha: "2026-12-05", hora: "14:00", turno_id: 1, personas: 4, nombre: "Ana Pérez",
    telefono: "+34604177963", email: "ana@example.com", comentario: "Una trona",
    acepta_privacidad: true, turnstile_token: "XXXX.DUMMY.TOKEN.XXXX",
  });
  const sinOpcionales = validarSolicitud({ ...valida, email: "", comentario: "   " });
  assert.ok(sinOpcionales.ok);
  assert.equal(sinOpcionales.datos.email, null);
  assert.equal(sinOpcionales.datos.comentario, null);
  const sinCampos = { ...valida } as Record<string, unknown>;
  delete sinCampos.email;
  delete sinCampos.comentario;
  assert.ok(validarSolicitud(sinCampos).ok, "email y comentario son opcionales");
});

test("validarSolicitud: cada campo mal", () => {
  const casos: [Record<string, unknown>, string][] = [
    [{ fecha: "2026-02-30" }, "fecha"],
    [{ fecha: "5/12/2026" }, "fecha"],
    [{ hora: "14:00:00" }, "hora"],
    [{ hora: "24:00" }, "hora"],
    [{ hora: 14 }, "hora"],
    [{ turno_id: "1" }, "turno_id"],
    [{ turno_id: 1.5 }, "turno_id"],
    [{ personas: 0 }, "personas"],
    [{ personas: 101 }, "personas"],
    [{ personas: "4" }, "personas"],
    [{ nombre: " A " }, "nombre"],
    [{ nombre: "x".repeat(81) }, "nombre"],
    [{ nombre: 7 }, "nombre"],
    [{ telefono: "12345" }, "telefono"],
    [{ email: "no-es-email" }, "email"],
    [{ email: "a@b.c" + "x".repeat(254) }, "email"],
    [{ comentario: "x".repeat(501) }, "comentario"],
    [{ comentario: 5 }, "comentario"],
    [{ acepta_privacidad: false }, "acepta_privacidad"],
    [{ acepta_privacidad: "true" }, "acepta_privacidad"],
    [{ turnstile_token: "" }, "turnstile_token"],
    [{ turnstile_token: "x".repeat(2049) }, "turnstile_token"],
    [{ ip_hash: "abc" }, "ip_hash"],          // campo que no esperamos
    [{ estado: "confirmada" }, "estado"],     // nadie puede elegir el estado
  ];
  for (const [cambio, campo] of casos) {
    const r = validarSolicitud({ ...valida, ...cambio });
    assert.ok(!r.ok, JSON.stringify(cambio));
    assert.deepEqual(r.campos, [campo], JSON.stringify(cambio));
  }
  for (const malo of [null, [], "texto", 5]) assert.deepEqual(validarSolicitud(malo), { ok: false, campos: ["cuerpo"] });
  const vacio = validarSolicitud({});
  assert.ok(!vacio.ok);
  assert.deepEqual(vacio.campos, ["fecha", "hora", "turno_id", "personas", "nombre", "telefono", "acepta_privacidad", "turnstile_token"]);
});

test("errores: cada código de SQL tiene status y mensaje", () => {
  const sql = ["sin_plazas", "ya_existe", "grupo_grande", "dia_cerrado", "hora_no_valida", "turno_no_valido",
    "demasiado_pronto", "demasiado_lejos", "reservas_cerradas", "limite_telefono", "limite_ip", "datos_no_validos"];
  for (const c of sql) {
    assert.ok(CODIGOS.includes(c), c);
    const e = errorDeReserva({ code: "P0001", message: c });
    assert.equal(e.codigo, c);
    assert.ok(e.status >= 400 && e.status < 500, c);
    assert.ok(e.mensaje.length > 10, c);
  }
  assert.equal(errorDeReserva({ code: "P0001", message: "sin_plazas" }).status, 409);
  assert.equal(errorDeReserva({ code: "P0001", message: "limite_ip" }).status, 429);
  assert.equal(errorDeReserva({ code: "P0001", message: "grupo_grande" }).status, 422);
  // Cualquier otro error de la base de datos no se enseña al cliente
  assert.equal(errorDeReserva({ code: "42501", message: "permission denied for function crear_reserva" }).codigo, "error_interno");
  assert.equal(errorDeReserva({ code: "P0001", message: "otra cosa" }).codigo, "error_interno");
  assert.equal(errorDeReserva(null).status, 500);
  assert.equal(error("no_existe").codigo, "error_interno");
  assert.match(error("grupo_grande").mensaje, /604 17 79 63/);
});

test("CORS", () => {
  const permitidos = listaDeOrigenes(" https://bar.ejemplo.workers.dev , https://*-bar.ejemplo.workers.dev,http://localhost:3000 ");
  assert.deepEqual(permitidos, ["https://bar.ejemplo.workers.dev", "https://*-bar.ejemplo.workers.dev", "http://localhost:3000"]);
  assert.ok(origenPermitido("https://bar.ejemplo.workers.dev", permitidos));
  assert.ok(origenPermitido("https://abc123-bar.ejemplo.workers.dev", permitidos), "preview");
  assert.ok(origenPermitido("http://localhost:3000", permitidos));
  assert.ok(!origenPermitido("https://malo.com", permitidos));
  assert.ok(!origenPermitido("https://x.y-bar.ejemplo.workers.dev", permitidos), "el * no casa con puntos");
  assert.ok(!origenPermitido("https://bar.ejemplo.workers.dev.malo.com", permitidos));
  assert.ok(!origenPermitido("http://localhost:3001", permitidos));
  assert.ok(!origenPermitido(null, permitidos));
  assert.ok(!origenPermitido("https://bar.ejemplo.workers.dev", []));
  assert.equal(cabecerasCors("https://malo.com", permitidos, "GET")["Access-Control-Allow-Origin"], undefined);
  assert.equal(cabecerasCors("http://localhost:3000", permitidos, "GET")["Access-Control-Allow-Origin"], "http://localhost:3000");
});

test("formato de fechas y HTML", () => {
  assert.equal(fechaLarga("2026-12-05"), "sábado 5 de diciembre de 2026");
  assert.equal(fechaCorta("2026-12-05"), "sáb 5 dic");
  assert.equal(fechaCorta("2027-03-28"), "dom 28 mar");
  assert.equal(fechaCorta("2026-09-01"), "mar 1 sep");
  assert.equal(hoyEnMadrid(new Date("2026-12-04T23:30:00Z")), "2026-12-05", "00:30 en Madrid ya es el día 5");
  assert.equal(hoyEnMadrid(new Date("2026-07-04T21:59:00Z")), "2026-07-04", "23:59 en verano (UTC+2)");
  assert.equal(hoyEnMadrid(new Date("2026-07-04T22:00:00Z")), "2026-07-05");
  assert.equal(escaparHtml(`<script>alert("x")</script> & 'y'`), "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;y&#39;");
});

test("disponibilidad: forma de la respuesta", () => {
  const filas = [
    { fecha: "2026-12-05", turno_id: 1, turno: "Comida", hora: "13:00:00", max_personas: 10 },
    { fecha: "2026-12-05", turno_id: 1, turno: "Comida", hora: "13:30:00", max_personas: 4 },
    { fecha: "2026-12-05", turno_id: 2, turno: "Cena", hora: "20:30:00", max_personas: 10 },
    { fecha: "2026-12-07", turno_id: 2, turno: "Cena", hora: "21:00:00", max_personas: 10 },
  ];
  assert.deepEqual(diasDisponibles(filas), ["2026-12-05", "2026-12-07"]);
  assert.deepEqual(turnosDelDia(filas, "2026-12-05"), [
    { id: 1, nombre: "Comida", horas: [{ hora: "13:00", max_personas: 10 }, { hora: "13:30", max_personas: 4 }] },
    { id: 2, nombre: "Cena", horas: [{ hora: "20:30", max_personas: 10 }] },
  ]);
  assert.deepEqual(turnosDelDia(filas, "2026-12-06"), []);
  assert.equal(diasEntre("2026-12-01", "2027-01-31"), 61);
  assert.equal(diasEntre("2027-03-27", "2027-03-29"), 2, "sin saltos por el cambio de hora");
});

const reserva = {
  id: "0b9c1c3e-0000-4000-8000-000000000001", fecha: "2026-12-05", hora: "14:30:00", turno: "Comida", personas: 4,
  nombre: `Ana <b>"Pérez"</b>`, telefono: "+34604177963", email: "ana@example.com",
  comentario: "Alergia <script>alert(1)</script>\nY una trona",
};

test("email: asunto, datos y HTML escapado", () => {
  const m = email(reserva, "https://bar.ejemplo.workers.dev/");
  assert.equal(m.subject, "Nueva reserva · sáb 5 dic · 14:30 · 4 personas");
  assert.ok(!m.html.includes("<script>"), "el comentario no mete HTML");
  assert.ok(!m.html.includes("<b>\"Pérez\"</b>"), "el nombre no mete HTML");
  assert.ok(m.html.includes("&lt;script&gt;alert(1)&lt;/script&gt;<br>Y una trona"));
  assert.ok(m.html.includes('href="tel:+34604177963"'));
  assert.ok(m.html.includes('href="https://wa.me/34604177963"'));
  assert.ok(m.html.includes(`href="https://bar.ejemplo.workers.dev/panel/?fecha=2026-12-05&amp;reserva=${reserva.id}"`));
  assert.ok(m.html.includes("sábado 5 de diciembre de 2026"));
  assert.ok(m.text.includes("Comentario: Alergia <script>alert(1)</script>\nY una trona"), "el texto plano va tal cual");
  const sinOpcionales = email({ ...reserva, email: null, comentario: null, personas: 1 }, "https://x.dev");
  assert.match(sinOpcionales.subject, /1 persona$/);
  assert.ok(sinOpcionales.html.includes("<td><b>—</b></td>"));
});

test("push: payload mínimo y sin teléfono", () => {
  const p = push(reserva, "https://bar.ejemplo.workers.dev");
  assert.deepEqual(Object.keys(p).sort(), ["body", "reserva_id", "tag", "title", "url"]);
  assert.equal(p.reserva_id, reserva.id);
  assert.equal(p.url, `https://bar.ejemplo.workers.dev/panel/?fecha=2026-12-05&reserva=${reserva.id}`, "el push abre esa reserva");
  assert.equal(p.body, `sáb 5 dic · 14:30 · 4 personas · Ana <b>"Pérez"</b>`); // texto plano: la notificación no interpreta HTML
  assert.ok(!JSON.stringify(p).includes("604177963"), "sin teléfono");
  assert.ok(!JSON.stringify(p).includes("ana@example.com"), "sin email");
  assert.equal(estadoPush(201), "ok");
  assert.equal(estadoPush(410), "caducada");
  assert.equal(estadoPush(404), "caducada");
  assert.equal(estadoPush(400), "error");
  assert.equal(estadoPush(429), "error");
  assert.equal(estadoPush(500), "error");
});

test("IP: cabecera y hash", async () => {
  assert.equal(ipDeLaPeticion(new Headers({ "cf-connecting-ip": "203.0.113.7", "x-forwarded-for": "1.1.1.1" })), "203.0.113.7");
  assert.equal(ipDeLaPeticion(new Headers({ "x-real-ip": "203.0.113.8", "x-forwarded-for": "1.1.1.1" })), "203.0.113.8");
  assert.equal(ipDeLaPeticion(new Headers({ "x-forwarded-for": " 203.0.113.9 , 10.0.0.1" })), "203.0.113.9");
  assert.equal(ipDeLaPeticion(new Headers()), null);
  assert.equal(fuenteDeLaIp(new Headers({ "x-real-ip": "203.0.113.8", "x-forwarded-for": "1.1.1.1" })), "x-real-ip");
  assert.equal(fuenteDeLaIp(new Headers()), null);
  const h1 = await hashIp("203.0.113.7", "secreto");
  assert.match(h1, /^[0-9a-f]{64}$/, "encaja con el CHECK de reservas.ip_hash");
  assert.equal(h1, await hashIp("203.0.113.7", "secreto"));
  assert.notEqual(h1, await hashIp("203.0.113.7", "otro secreto"));
  assert.notEqual(h1, await hashIp("203.0.113.8", "secreto"));
});
