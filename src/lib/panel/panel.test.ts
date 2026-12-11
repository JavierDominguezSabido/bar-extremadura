// Tests de los módulos puros del panel (Node, sin red).
// npm run test:panel
import { test } from "node:test";
import assert from "node:assert/strict";
import { ahoraEnMadrid, diaDelPanel, esFecha, fechaCorta, haceCuanto, hoyEnMadrid, isodow, masDias, nombreDia } from "./fechas.ts";
import { enlaceLlamar, enlaceWhatsApp, fechaParaMensaje, nombreDePila, telefonoLegible, textoWhatsApp } from "./whatsapp.ts";
import { agruparDia } from "./ordenar.ts";
import {
  afectadasPorCierre, avisosAjustes, fueraDelTurno, horasDelTurno, porEncimaDelAforo, seSolapan,
  validarAjustes, validarCierre, validarDiasCierre, validarTurno, type TurnoEditable,
} from "./validar-ajustes.ts";
import { leerError } from "./errores.ts";
import { base64urlABytes, bytesABase64url, etiquetaDispositivo, plataforma } from "./plataforma.ts";
import type { Reserva, Turno } from "./tipos.ts";

// ---------------------------------------------------------------------
// Fechas
// ---------------------------------------------------------------------
test("hoy en Madrid y corte de las 04:00", () => {
  // 29/11/2026 (invierno, UTC+1)
  assert.equal(hoyEnMadrid(new Date("2026-11-29T22:59:00Z")), "2026-11-29"); // 23:59 en Madrid
  assert.equal(hoyEnMadrid(new Date("2026-11-29T23:30:00Z")), "2026-11-30"); // 00:30 en Madrid
  assert.equal(diaDelPanel(new Date("2026-11-29T23:30:00Z")), "2026-11-29", "a las 00:30 sigue siendo el día de la cena");
  assert.equal(diaDelPanel(new Date("2026-11-30T02:59:00Z")), "2026-11-29", "a las 03:59 también");
  assert.equal(diaDelPanel(new Date("2026-11-30T03:00:00Z")), "2026-11-30", "a las 04:00 ya es el día siguiente");
  // Verano (UTC+2): 03:30 en Madrid el 15/7 = 01:30 UTC
  assert.equal(diaDelPanel(new Date("2026-07-15T01:30:00Z")), "2026-07-14");
  assert.equal(diaDelPanel(new Date("2026-07-15T02:00:00Z")), "2026-07-15");
  assert.deepEqual(ahoraEnMadrid(new Date("2026-07-15T12:05:00Z")), { fecha: "2026-07-15", hora: 14, minuto: 5 });
});

test("cambios de hora (marzo y octubre) no mueven los días", () => {
  assert.equal(masDias("2026-03-28", 1), "2026-03-29");
  assert.equal(masDias("2026-03-29", 1), "2026-03-30");
  assert.equal(masDias("2026-10-25", 1), "2026-10-26");
  assert.equal(masDias("2026-10-25", -1), "2026-10-24");
  // Noche del cambio de octubre: a las 02:30 (hora repetida) sigue siendo el día 24 en el panel
  assert.equal(diaDelPanel(new Date("2026-10-25T00:30:00Z")), "2026-10-24");
  assert.equal(diaDelPanel(new Date("2026-10-25T03:00:00Z")), "2026-10-25"); // 04:00 de invierno
  assert.equal(masDias("2026-12-31", 1), "2027-01-01");
});

test("utilidades de fecha", () => {
  assert.ok(esFecha("2026-12-05"));
  for (const f of ["2026-02-30", "2026-12-5", "05/12/2026", "", null]) assert.ok(!esFecha(f), String(f));
  assert.equal(isodow("2026-12-07"), 1);
  assert.equal(isodow("2026-12-08"), 2);
  assert.equal(isodow("2026-12-06"), 7);
  assert.equal(fechaCorta("2026-12-05"), "sáb 5 dic");
  assert.equal(nombreDia("2026-11-29", "2026-11-29"), "Hoy");
  assert.equal(nombreDia("2026-11-30", "2026-11-29"), "Mañana");
  assert.equal(nombreDia("2026-11-28", "2026-11-29"), "Ayer");
  assert.equal(nombreDia("2026-12-05", "2026-11-29"), "Sábado");
  const ahora = new Date("2026-11-29T12:00:00Z");
  assert.equal(haceCuanto("2026-11-29T11:59:40Z", ahora), "hace un momento");
  assert.equal(haceCuanto("2026-11-29T11:48:00Z", ahora), "hace 12 min");
  assert.equal(haceCuanto("2026-11-29T09:00:00Z", ahora), "hace 3 h");
  assert.equal(haceCuanto("2026-11-28T09:00:00Z", ahora), "hace 1 día");
});

// ---------------------------------------------------------------------
// WhatsApp y teléfono
// ---------------------------------------------------------------------
test("teléfonos → enlaces de WhatsApp y de llamada", () => {
  assert.equal(enlaceWhatsApp("604177963"), "https://wa.me/34604177963");
  assert.equal(enlaceWhatsApp("+34 604 17 79 63"), "https://wa.me/34604177963");
  assert.equal(enlaceWhatsApp("0034604177963"), "https://wa.me/34604177963");
  assert.equal(enlaceWhatsApp("+34604177963"), "https://wa.me/34604177963");
  assert.equal(enlaceWhatsApp("+351912345678"), "https://wa.me/351912345678", "extranjero");
  assert.equal(enlaceWhatsApp("12345"), null, "inválido: sin WhatsApp");
  assert.equal(enlaceWhatsApp("+34504177963"), null, "español que no empieza por 6-9");
  assert.equal(enlaceLlamar("604177963"), "tel:+34604177963");
  assert.equal(enlaceLlamar("abc"), null);
  assert.equal(telefonoLegible("+34604177963"), "604 17 79 63");
  assert.equal(telefonoLegible("+351912345678"), "+351912345678");
});

test("textos de WhatsApp y codificación del enlace", () => {
  const r = { nombre: "  Ana María Pérez ", fecha: "2026-12-05", hora: "14:00:00", personas: 4 };
  assert.equal(nombreDePila(r.nombre), "Ana");
  assert.equal(fechaParaMensaje("2026-12-05", "2026-11-29"), "sábado 5 de diciembre");
  assert.equal(fechaParaMensaje("2027-01-02", "2026-11-29"), "sábado 2 de enero de 2027", "otro año: con el año");

  const confirmar = textoWhatsApp("confirmar", r, "2026-11-29");
  assert.equal(confirmar,
    "Hola, Ana. Te confirmamos la reserva en Bar Extremadura para el sábado 5 de diciembre a las 14:00, 4 personas. " +
    "Si al final no podéis venir, avísanos por aquí, por favor. ¡Hasta pronto!");
  assert.match(textoWhatsApp("rechazar", r, "2026-11-29"), /no nos queda sitio para el sábado 5 de diciembre a las 14:00 \(4 personas\)/);
  assert.match(textoWhatsApp("cancelar", r, "2026-11-29"), /anular tu reserva del sábado 5 de diciembre a las 14:00/);
  assert.match(textoWhatsApp("cambio", { ...r, personas: 1 }, "2026-11-29"), /queda para el sábado 5 de diciembre a las 14:00, 1 persona\./);

  const url = enlaceWhatsApp("604177963", confirmar)!;
  assert.ok(url.startsWith("https://wa.me/34604177963?text="));
  assert.equal(decodeURIComponent(url.split("?text=")[1]), confirmar, "se decodifica igual (tildes, ñ, ¡, comas)");
  assert.ok(!/[ ñáéíóú¡,]/.test(url.split("?text=")[1]), "va todo codificado");
  assert.match(enlaceWhatsApp("604177963", "a&b=c#d")!, /\?text=a%26b%3Dc%23d$/);
});

// ---------------------------------------------------------------------
// Orden de la lista
// ---------------------------------------------------------------------
const turno = (id: number, nombre: string, i: string, f: string, extra: Partial<Turno> = {}): Turno => ({
  id, nombre, hora_inicio: i + ":00", hora_fin: f + ":00", intervalo_min: 30, max_personas: 40,
  dias_semana: [1, 2, 3, 4, 5, 6, 7], activo: true, orden: id, ...extra,
});
const COMIDA = turno(1, "Comida", "13:00", "15:30");
const CENA = turno(2, "Cena", "20:30", "23:00");
let n = 0;
const res = (cambios: Partial<Reserva>): Reserva => ({
  id: `r${++n}`, created_at: `2026-11-29T10:${String(n).padStart(2, "0")}:00Z`, fecha: "2026-12-05", hora: "14:00:00",
  turno_id: 1, personas: 2, nombre: "X", telefono: "+34600000000", email: null, comentario: null,
  estado: "confirmada", origen: "web", ...cambios,
});

test("lista del día: pendientes arriba, confirmadas por turno, anuladas al final", () => {
  const rs = [
    res({ id: "c-cena", hora: "21:00:00", turno_id: 2, personas: 4 }),
    res({ id: "p-cena", hora: "20:30:00", turno_id: 2, estado: "pendiente", personas: 3 }),
    res({ id: "c-1400", hora: "14:00:00", personas: 6 }),
    res({ id: "c-1300", hora: "13:00:00", personas: 2 }),
    res({ id: "p-1330", hora: "13:30:00", estado: "pendiente", personas: 5 }),
    res({ id: "anulada", hora: "13:00:00", estado: "cancelada", personas: 10 }),
    res({ id: "rechazada", hora: "21:00:00", turno_id: 2, estado: "rechazada", personas: 8 }),
  ];
  const d = agruparDia(rs, [CENA, COMIDA]);
  assert.deepEqual(d.pendientes.map((r) => r.id), ["p-1330", "p-cena"]);
  assert.deepEqual(d.turnos.map((g) => g.turno.nombre), ["Comida", "Cena"]);
  assert.deepEqual(d.turnos[0].reservas.map((r) => r.id), ["c-1300", "c-1400"]);
  assert.equal(d.turnos[0].ocupadas, 13, "comida: 2 + 6 confirmadas + 5 pendientes; las anuladas no cuentan");
  assert.equal(d.turnos[1].ocupadas, 7);
  assert.deepEqual(d.anuladas.map((r) => r.id), ["anulada", "rechazada"]);
  assert.equal(d.personas, 20);
});

test("lista del día: los turnos desactivados solo salen si tienen reservas", () => {
  const merienda = turno(3, "Merienda", "17:00", "18:00", { activo: false });
  assert.deepEqual(agruparDia([], [COMIDA, merienda]).turnos.map((g) => g.turno.nombre), ["Comida"]);
  assert.deepEqual(agruparDia([res({ turno_id: 3 })], [COMIDA, merienda]).turnos.map((g) => g.turno.nombre), ["Comida", "Merienda"]);
});

// ---------------------------------------------------------------------
// Validaciones (los mismos casos que 06_panel.test.sql)
// ---------------------------------------------------------------------
const editable = (t: Turno): TurnoEditable => ({ ...t });

test("turnos: horas, intervalo que cuadra y solapes", () => {
  assert.deepEqual(horasDelTurno(COMIDA), ["13:00", "13:30", "14:00", "14:30", "15:00", "15:30"]);
  assert.deepEqual(validarTurno(editable(COMIDA), [editable(CENA)]), []);

  const noCuadra = validarTurno({ ...editable(COMIDA), hora_fin: "15:20" }, []);
  assert.equal(noCuadra.length, 1);
  assert.match(noCuadra[0], /no cuadra con un intervalo de 30 min: la última hora tendría que ser 15:00 o 15:30/);
  assert.ok(validarTurno({ ...editable(COMIDA), hora_fin: "12:00" }, []).some((e) => /anterior a la de inicio/.test(e)));
  assert.ok(validarTurno({ ...editable(COMIDA), intervalo_min: 25 }, []).some((e) => /intervalo/.test(e)));
  assert.ok(validarTurno({ ...editable(COMIDA), max_personas: 0 }, []).some((e) => /aforo/.test(e)));
  assert.ok(validarTurno({ ...editable(COMIDA), max_personas: 501 }, []).some((e) => /aforo/.test(e)));
  assert.ok(validarTurno({ ...editable(COMIDA), dias_semana: [] }, []).some((e) => /al menos un día/.test(e)));
  assert.ok(validarTurno({ ...editable(COMIDA), nombre: "  " }, []).some((e) => /nombre/.test(e)));
  assert.ok(validarTurno({ ...editable(COMIDA), hora_inicio: "13:00:30" }, []).some((e) => /inicio no es válida/.test(e)), "con segundos no");

  const tarde = { nombre: "Tarde", hora_inicio: "15:00", hora_fin: "16:00", intervalo_min: 30, max_personas: 10, dias_semana: [1, 2, 3, 4, 5, 6, 7], activo: true };
  assert.ok(validarTurno(tarde, [editable(COMIDA)]).some((e) => /Se solapa con "Comida"/.test(e)));
  assert.ok(seSolapan({ ...tarde, hora_inicio: "15:30", hora_fin: "16:30" }, editable(COMIDA)), "tocarse también es solaparse");
  assert.ok(!seSolapan({ ...tarde, hora_inicio: "16:00", hora_fin: "17:00" }, editable(COMIDA)));
  assert.ok(!seSolapan({ ...tarde, dias_semana: [6] }, { ...tarde, dias_semana: [7] }), "otro día sí");
  assert.ok(!seSolapan({ ...tarde, activo: false }, editable(COMIDA)), "desactivado no cuenta");
  assert.deepEqual(validarTurno({ ...editable(COMIDA), hora_fin: "15:00" }, [editable(COMIDA), editable(CENA)]), [], "no se compara consigo mismo");
});

test("días de cierre, cierres y ajustes generales", () => {
  assert.ok(validarDiasCierre([1, 2, 3, 4, 5, 6, 7]));
  assert.ok(validarDiasCierre([7, 6, 5, 4, 3, 2, 1, 1]));
  assert.equal(validarDiasCierre([1, 2, 3, 4, 5, 6]), null);
  assert.equal(validarDiasCierre([2]), null);

  const hoy = "2026-11-29";
  assert.deepEqual(validarCierre({ fecha_inicio: "2026-12-24", fecha_fin: "2026-12-26", turno_id: null, motivo: "Navidad" }, hoy), []);
  assert.ok(validarCierre({ fecha_inicio: "2026-12-26", fecha_fin: "2026-12-24", turno_id: null, motivo: "" }, hoy).length);
  assert.ok(validarCierre({ fecha_inicio: "2026-11-01", fecha_fin: "2026-11-02", turno_id: null, motivo: "" }, hoy).some((e) => /ya ha pasado/.test(e)));
  assert.ok(validarCierre({ fecha_inicio: "2026-12-01", fecha_fin: "2028-01-01", turno_id: null, motivo: "" }, hoy).some((e) => /más de un año/.test(e)));
  assert.ok(validarCierre({ fecha_inicio: "2026-12-01", fecha_fin: "2026-12-01", turno_id: null, motivo: "x".repeat(121) }, hoy).some((e) => /120/.test(e)));
  const existente = { fecha_inicio: "2026-12-01", fecha_fin: "2026-12-01", turno_id: null, motivo: "" };
  assert.ok(validarCierre({ ...existente, motivo: "otra vez" }, hoy, [existente]).some((e) => /igual/.test(e)));
  assert.deepEqual(validarCierre({ ...existente, turno_id: 1 }, hoy, [existente]), [], "por turno y de todo el día pueden convivir");

  assert.deepEqual(validarAjustes({ antelacion_min_horas: 2, dias_max_antelacion: 30, max_personas_reserva: 10 }), []);
  assert.equal(validarAjustes({ antelacion_min_horas: -1, dias_max_antelacion: 0, max_personas_reserva: 101 }).length, 3);
  assert.equal(validarAjustes({ antelacion_min_horas: 1.5, dias_max_antelacion: 30, max_personas_reserva: 10 }).length, 1);
});

test("avisos de cosas raras (se deja guardar)", () => {
  const base = { max_personas_reserva: 10, reservas_abiertas: true, dias_cierre: [2] };
  assert.deepEqual(avisosAjustes(base, [COMIDA, CENA]), []);
  assert.ok(avisosAjustes({ ...base, max_personas_reserva: 50 }, [COMIDA, CENA]).some((a) => /mayor que el aforo/.test(a)));
  assert.ok(avisosAjustes(base, [{ ...COMIDA, activo: false }]).some((a) => /ningún turno activo/.test(a)));
  assert.ok(avisosAjustes({ ...base, reservas_abiertas: false }, [COMIDA]).some((a) => /apagadas/.test(a)));
  assert.ok(avisosAjustes({ ...base, dias_cierre: [1, 2, 3, 4, 5] }, [{ ...COMIDA, dias_semana: [1, 2] }]).some((a) => /Ningún turno activo funciona/.test(a)));

  const hoy = "2026-11-29";
  const rs = [
    res({ id: "dentro", fecha: "2026-12-05", hora: "14:00:00" }),
    res({ id: "fuera", fecha: "2026-12-05", hora: "15:30:00" }),
    res({ id: "pasada", fecha: "2026-11-20", hora: "15:30:00" }),
    res({ id: "anulada", fecha: "2026-12-05", hora: "15:30:00", estado: "cancelada" }),
    res({ id: "domingo", fecha: "2026-12-06", hora: "13:00:00" }),
  ];
  const nuevo = { ...COMIDA, hora_fin: "15:00:00", dias_semana: [1, 2, 3, 4, 5, 6] };
  assert.deepEqual(fueraDelTurno(nuevo, rs, hoy).map((r) => r.id), ["fuera", "domingo"]);
  assert.deepEqual(fueraDelTurno({ ...COMIDA, activo: false }, rs, hoy).map((r) => r.id), ["dentro", "fuera", "domingo"]);
  assert.deepEqual(porEncimaDelAforo(1, 3, rs, hoy), [{ fecha: "2026-12-05", ocupadas: 4 }]);
  assert.deepEqual(afectadasPorCierre(rs, hoy, { dias_semana: [7] }).map((r) => r.id), ["domingo"]);
  assert.deepEqual(afectadasPorCierre(rs, hoy, { fecha_inicio: "2026-12-05", fecha_fin: "2026-12-05", turno_id: 2 }).map((r) => r.id), []);
  assert.deepEqual(afectadasPorCierre(rs, hoy, { fecha_inicio: "2026-12-05", fecha_fin: "2026-12-06", turno_id: null }).map((r) => r.id), ["dentro", "fuera", "domingo"]);
});

// ---------------------------------------------------------------------
// Errores
// ---------------------------------------------------------------------
test("errores de Supabase → mensajes en español", () => {
  const sp = leerError({ code: "P0001", message: "sin_plazas", details: '{"ocupadas" : 36, "max_personas" : 40}' });
  assert.equal(sp.codigo, "sin_plazas");
  assert.deepEqual(sp.plazas, { ocupadas: 36, max_personas: 40 });
  assert.equal(leerError({ code: "P0001", message: "sin_plazas", details: "basura" }).plazas, undefined);
  assert.equal(leerError({ code: "P0001", message: "fecha_pasada" }).codigo, "fecha_pasada");
  assert.equal(leerError({ code: "P0001", message: "inventado" }).codigo, "error");
  assert.equal(leerError({ code: "42501", message: "solo_dueno" }).codigo, "solo_dueno");
  assert.equal(leerError({ code: "42501", message: "permission denied for table reservas" }).codigo, "sesion");
  assert.equal(leerError({ code: "23505", message: 'duplicate key value violates unique constraint "reservas_una_activa_por_turno"' }).codigo, "ya_existe");
  assert.equal(leerError({ code: "23505", message: 'duplicate key value violates unique constraint "cierres_sin_duplicados"' }).codigo, "duplicado");
  assert.equal(leerError({ code: "23514", message: "new row violates check constraint" }).codigo, "datos_imposibles");
  assert.equal(leerError({ code: "23503", message: "fk" }).codigo, "turno_con_reservas");
  assert.equal(leerError({ message: "TypeError: Failed to fetch" }).codigo, "sin_conexion");
  assert.equal(leerError(new TypeError("Load failed")).codigo, "sin_conexion", "Safari");
  assert.equal(leerError(null).codigo, "error");
  for (const e of [sp, leerError(null)]) assert.ok(e.mensaje.length > 10);
});

// ---------------------------------------------------------------------
// Plataforma y push
// ---------------------------------------------------------------------
test("plataforma y etiqueta del dispositivo", () => {
  const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
  const IPAD = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
  const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";
  const SAMSUNG = "Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36";
  assert.equal(plataforma(IPHONE), "iphone");
  assert.equal(plataforma(IPAD, 5), "iphone", "iPadOS se presenta como Mac");
  assert.equal(plataforma(IPAD, 0), "otro", "un Mac de verdad");
  assert.equal(plataforma(ANDROID), "android");
  const prod = "https://bar.example";
  assert.equal(etiquetaDispositivo(IPHONE, 5, prod, prod), "iPhone");
  assert.equal(etiquetaDispositivo(ANDROID, 5, prod, prod), "Android · Chrome");
  assert.equal(etiquetaDispositivo(SAMSUNG, 5, prod, prod), "Android · Samsung Internet");
  assert.equal(etiquetaDispositivo(ANDROID, 5, "https://fase-4-panel-bar.example", prod), "Android · Chrome · preview");
});

test("claves de push en base64url", () => {
  const clave = "BLJpPd7f80Hhpmf9GKQpAhMZ7RehBySGrmBKj5WBpUVgGkj3d9UArZZ2F6cV9PMylhS1tNdE4AL7n8GI8NoN95s";
  const bytes = base64urlABytes(clave);
  assert.equal(bytes.length, 65, "clave pública P-256 sin comprimir");
  assert.equal(bytes[0], 4);
  assert.equal(bytesABase64url(bytes.buffer), clave, "ida y vuelta");
  assert.equal(bytesABase64url(null), "");
});

// ---------------------------------------------------------------------
// Worker: precargas de Next por segmento (desajuste de Next 16.4 con el export)
// ---------------------------------------------------------------------
test("worker: nombre pedido de la precarga → archivo que genera el export", async () => {
  const { rutaSegmentoRsc } = await import("../../../worker/segmentos-rsc.ts");
  assert.equal(rutaSegmentoRsc("/panel/__next.panel.__PAGE__.txt"), "/panel/__next.panel/__PAGE__.txt");
  assert.equal(rutaSegmentoRsc("/panel/ajustes/__next.panel.ajustes.__PAGE__.txt"), "/panel/ajustes/__next.panel/ajustes/__PAGE__.txt");
  assert.equal(rutaSegmentoRsc("/__next.__PAGE__.txt"), null, "la de la raíz ya existe con ese nombre");
  assert.equal(rutaSegmentoRsc("/panel/__next._tree.txt"), null);
  assert.equal(rutaSegmentoRsc("/panel/index.txt"), null);
  assert.equal(rutaSegmentoRsc("/panel/__next.x.y.z.txt"), null, "solo las de página");
});

// ---------------------------------------------------------------------
// Variables públicas del frontend (next.config.ts las comprueba en cada build)
// ---------------------------------------------------------------------
test("env público: solo nombres permitidos, con su forma, y nada que parezca secreto", async () => {
  const { comprobarEnvPublico } = await import("../env-publico.ts");
  const vapid = "BBoFBlkEtwdo6DLlc1NOaA2IF2zte794SwRXoMyUhDDieKHve3HLL-6Hiwf_Jup8ye9pvXQ7faDlS0RSAhLQdAc";
  const bueno = {
    NEXT_PUBLIC_SUPABASE_URL: "https://woiizgaiihfbgdgjtwsi.supabase.co",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH",
    NEXT_PUBLIC_VAPID_PUBLIC_KEY: vapid,
    PATH: "/usr/bin", // las que no son NEXT_PUBLIC_ no se miran
  };
  assert.deepEqual(comprobarEnvPublico(bueno, true), []);
  assert.deepEqual(comprobarEnvPublico({ ...bueno, NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321" }, false), [], "en local vale el Supabase local");
  assert.equal(comprobarEnvPublico({ ...bueno, NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321" }, true).length, 1, "en Cloudflare, no");

  const errores = (extra: Record<string, string>) => comprobarEnvPublico({ ...bueno, ...extra }, true);
  // Secretos pegados por error, con un nombre permitido o con uno nuevo
  assert.match(errores({ NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_secret_abcdefghijklmnopqrstuvwxyz" })[0], /secreta de Supabase/);
  assert.match(errores({ NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY: "eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.x" })[0], /JWT/);
  assert.match(errores({ NEXT_PUBLIC_RESEND: "re_123456789abcdef" })[0], /Resend/);
  assert.match(errores({ NEXT_PUBLIC_VAPID_PUBLIC_KEY: '{"kty":"EC","d":"abc"}' })[0], /JWK/);
  assert.match(errores({ NEXT_PUBLIC_OTRA: "hola" })[0], /lista de variables públicas/);
  assert.match(errores({ NEXT_PUBLIC_VAPID_PUBLIC_KEY: vapid.slice(1) })[0], /forma esperada/);
  // Ningún mensaje lleva el valor (saldría en el log de build)
  for (const e of errores({ NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_secret_abcdefghijklmnopqrstuvwxyz" })) assert.doesNotMatch(e, /abcdefghij/);
  // En Cloudflare, las requeridas tienen que estar
  assert.deepEqual(comprobarEnvPublico({}, true).length, 3);
  assert.deepEqual(comprobarEnvPublico({}, false), []);
  // Los valores de producción que usa el build de Cloudflare pasan la comprobación
  const { PRODUCCION } = await import("../env-publico.ts");
  assert.deepEqual(comprobarEnvPublico(PRODUCCION, true), []);
});

// ---------------------------------------------------------------------
// Rangos de los vídeos (worker/rangos.ts)
// ---------------------------------------------------------------------
test("rangos: 206 para Safari, entero si no hay rango, 416 si se sale", async () => {
  const { leerRango } = await import("../../../worker/rangos.ts");
  assert.deepEqual(leerRango("bytes=0-1", 1000), { inicio: 0, fin: 1 });
  assert.deepEqual(leerRango("bytes=500-", 1000), { inicio: 500, fin: 999 });
  assert.deepEqual(leerRango("bytes=-100", 1000), { inicio: 900, fin: 999 });
  assert.deepEqual(leerRango("bytes=900-5000", 1000), { inicio: 900, fin: 999 });
  assert.deepEqual(leerRango("bytes=-5000", 1000), { inicio: 0, fin: 999 });
  assert.equal(leerRango(null, 1000), null);
  assert.equal(leerRango("bytes=0-1,5-9", 1000), null, "varios rangos: se sirve entero");
  assert.equal(leerRango("bytes=-", 1000), null);
  assert.equal(leerRango("bytes=1000-", 1000), "invalido");
  assert.equal(leerRango("bytes=5-2", 1000), "invalido");
});
