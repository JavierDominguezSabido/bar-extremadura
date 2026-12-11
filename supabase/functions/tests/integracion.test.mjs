// Tests de integración de las Edge Functions contra el Supabase LOCAL.
//
// Requisitos: `npm run db:start` y las funciones sirviéndose con el .env local
// (`npm run functions:serve`). Turnstile usa el secreto de PRUEBA que siempre pasa.
// Resend se sustituye por un servidor falso en 127.0.0.1:54400 que levanta este
// test (RESEND_API_URL del .env local apunta a él).
//
// OJO: borra las reservas, cierres y suscripciones push de la base LOCAL.
//
// npm run test:funciones
// Con SERVE_LOG=<archivo de salida de functions serve> también comprueba que los
// fallos de los avisos quedan registrados en el log, y antes de empezar espera a
// que ESE `functions serve` esté listo (recomendado: ver esperarFunciones()).

import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";

const FUNCIONES = "http://127.0.0.1:54321/functions/v1";
const ORIGEN = "http://localhost:3000";
const CONTENEDOR = process.env.SUPABASE_DB_CONTAINER ?? "supabase_db_bar-extremadura";
const EMAIL_AVISOS = "barextremadura.monesterio@gmail.com";

// ---------------------------------------------------------------------
// Base de datos local (docker exec psql)
// ---------------------------------------------------------------------
function sql(texto) {
  return new Promise((resolve, reject) => {
    const p = spawn("docker", ["exec", "-i", CONTENEDOR, "psql", "-U", "postgres", "-At", "-q", "-v", "ON_ERROR_STOP=1"]);
    let out = "", err = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    p.on("close", (code) => (code === 0 ? resolve(out.trim()) : reject(new Error(err))));
    p.stdin.end(texto);
  });
}
const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;

const ESTADO_INICIAL = `
  delete from public.reservas;
  delete from public.cierres;
  delete from public.push_suscripciones;
  delete from auth.users where email = 'dueno@test.local';
  update public.ajustes set dias_cierre = '{2}', antelacion_min_horas = 2, dias_max_antelacion = 30,
                            max_personas_reserva = 10, reservas_abiertas = true;
  update public.turnos set hora_inicio = '13:00', hora_fin = '15:30', intervalo_min = 30, max_personas = 40,
                           dias_semana = '{1,2,3,4,5,6,7}', activo = true where id = 1;
  update public.turnos set hora_inicio = '20:30', hora_fin = '23:00', intervalo_min = 30, max_personas = 40,
                           dias_semana = '{1,2,3,4,5,6,7}', activo = true where id = 2;`;

// ---------------------------------------------------------------------
// Fechas (en Madrid, como las funciones)
// ---------------------------------------------------------------------
const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date());
const masDias = (fecha, n) => new Date(Date.parse(fecha + "T12:00:00Z") + n * 86_400_000).toISOString().slice(0, 10);
const isodow = (fecha) => ((new Date(fecha + "T12:00:00Z").getUTCDay() + 6) % 7) + 1;
// Primer día con ese día de la semana (1 = lunes … 7 = domingo) a partir de hoy + minimo
function proximo(dia, minimo = 2) {
  let f = masDias(hoy, minimo);
  while (isodow(f) !== dia) f = masDias(f, 1);
  return f;
}
const SABADO = proximo(6);
const DOMINGO = proximo(7);
const MARTES = proximo(2);

// ---------------------------------------------------------------------
// Resend falso
// ---------------------------------------------------------------------
const resend = { modo: "ok", peticiones: [] };
const servidor = createServer((req, res) => {
  let cuerpo = "";
  req.on("data", (d) => (cuerpo += d));
  req.on("end", () => {
    resend.peticiones.push({ url: req.url, headers: req.headers, body: cuerpo ? JSON.parse(cuerpo) : null });
    if (resend.modo === "colgado") return; // no contesta nunca
    const [status, body] = { ok: [200, { id: "email-falso" }], error500: [500, { message: "caído" }], error422: [422, { message: "datos" }] }[resend.modo];
    res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
  });
});

// ---------------------------------------------------------------------
// Peticiones
// ---------------------------------------------------------------------
let contador = 0;
const telNuevo = () => "+3463" + String(1_000_000 + ++contador).slice(-7);
const ipNueva = () => `198.51.${Math.floor(contador / 250)}.${(contador % 250) + 1}`;

function solicitud(cambios = {}) {
  return {
    fecha: SABADO, hora: "14:00", turno_id: 1, personas: 2, nombre: "Cliente Prueba",
    telefono: telNuevo(), acepta_privacidad: true, turnstile_token: "XXXX.DUMMY.TOKEN.XXXX",
    ...cambios,
  };
}

async function reservar(cuerpo, { ip = ipNueva(), origen = ORIGEN, cabeceras = {} } = {}) {
  const headers = { "content-type": "application/json", "cf-connecting-ip": ip, ...cabeceras };
  if (origen) headers.origin = origen;
  const res = await fetch(`${FUNCIONES}/crear-reserva`, {
    method: "POST", headers, body: typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo),
  });
  const texto = await res.text();
  let json = null;
  try { json = JSON.parse(texto); } catch { /* no es JSON */ }
  return { status: res.status, json, texto };
}

async function disponibilidad(params) {
  const res = await fetch(`${FUNCIONES}/disponibilidad?${new URLSearchParams(params)}`, { headers: { origin: ORIGEN } });
  return { status: res.status, json: await res.json(), headers: res.headers };
}

const reservasCon = (tel) => sql(`select count(*) from public.reservas where telefono = ${lit(tel)}`).then(Number);

// Una respuesta de error tiene exactamente estas claves y no repite lo que mandó el cliente
function esError(r, status, codigo, enviado) {
  assert.equal(r.status, status, r.texto);
  assert.equal(r.json?.codigo, codigo, r.texto);
  assert.equal(r.json.ok, false);
  assert.ok(typeof r.json.mensaje === "string" && r.json.mensaje.length > 5);
  const claves = Object.keys(r.json).sort();
  assert.deepEqual(claves, codigo === "datos_no_validos" ? ["campos", "codigo", "mensaje", "ok"] : ["codigo", "mensaje", "ok"]);
  if (enviado) {
    for (const dato of [enviado.nombre, enviado.telefono, enviado.email].filter(Boolean)) {
      assert.ok(!r.texto.includes(dato), `la respuesta no repite "${dato}"`);
    }
  }
}

async function enLog(evento, reservaId) {
  if (!process.env.SERVE_LOG) return;
  for (let i = 0; i < 20; i++) {
    const log = await readFile(process.env.SERVE_LOG, "utf8");
    if (log.split("\n").some((l) => l.includes(`"evento":"${evento}"`) && l.includes(reservaId))) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  assert.fail(`no aparece "${evento}" para ${reservaId} en el log`);
}

// ---------------------------------------------------------------------
// Esperar a que las funciones estén listas antes del primer test.
//
// Por qué (29/11/2026): al parar `functions serve`, su contenedor
// (supabase_edge_runtime_*) se queda en marcha y sigue respondiendo. Al lanzar
// otro `serve`, este sustituye el contenedor unos segundos después. Si los tests
// empiezan en ese intervalo, las primeras peticiones van al contenedor viejo
// mientras se apaga y el gateway responde 502 (en 1 de 10 ejecuciones fallaban
// así los 2 primeros tests de disponibilidad). Una petición de prueba no basta:
// la contesta el contenedor viejo. Por eso, con SERVE_LOG, se espera a la línea
// "Serving functions on" de ESTE serve (el archivo se reescribe en cada arranque)
// y después a que la función responda 200.
// ---------------------------------------------------------------------
async function esperarFunciones() {
  const limite = Date.now() + 90_000;
  if (process.env.SERVE_LOG) {
    for (;;) {
      const log = await readFile(process.env.SERVE_LOG, "utf8").catch(() => "");
      if (log.includes("Serving functions on")) break;
      if (Date.now() > limite) throw new Error(`functions serve no arranca (sin "Serving functions on" en ${process.env.SERVE_LOG})`);
      await new Promise((r) => setTimeout(r, 250));
    }
  } else {
    console.warn("Aviso: sin SERVE_LOG no se puede saber si `functions serve` acaba de arrancar; " +
      "si lo acabas de lanzar, los primeros tests pueden dar 502.");
  }
  let ultimo = "";
  for (;;) {
    try {
      const r = await fetch(`${FUNCIONES}/disponibilidad?fecha=${hoy}`, { headers: { origin: ORIGEN } });
      await r.text();
      if (r.status === 200) return;
      ultimo = `HTTP ${r.status}`;
    } catch (e) {
      ultimo = e.cause?.code ?? e.message;
    }
    if (Date.now() > limite) throw new Error(`Las funciones no responden (${ultimo})`);
    await new Promise((r) => setTimeout(r, 500));
  }
}

before(async () => {
  await esperarFunciones();
  await new Promise((ok) => servidor.listen(54400, "127.0.0.1", ok));
  await sql(ESTADO_INICIAL);
});
after(async () => {
  await sql(ESTADO_INICIAL);
  servidor.closeAllConnections();
  await new Promise((ok) => servidor.close(ok));
});
beforeEach(async () => {
  resend.modo = "ok";
  resend.peticiones = [];
  await sql(ESTADO_INICIAL);
});

// =====================================================================
describe("disponibilidad", () => {
  test("un día: turnos y horas, sin datos personales", async () => {
    await sql(`insert into public.reservas (fecha, hora, turno_id, personas, nombre, telefono, email, comentario, acepta_privacidad)
               values (${lit(SABADO)}, '14:00', 1, 38, 'NombreSecreto', '+34611222333', 'secreto@example.com', 'ComentarioSecreto', true)`);
    const r = await disponibilidad({ fecha: SABADO });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("cache-control"), "public, max-age=15");
    assert.deepEqual(Object.keys(r.json).sort(), ["fecha", "max_personas_reserva", "turnos"]);
    assert.equal(r.json.max_personas_reserva, 10);
    assert.deepEqual(r.json.turnos.map((t) => t.nombre), ["Comida", "Cena"]);
    for (const t of r.json.turnos) {
      assert.deepEqual(Object.keys(t).sort(), ["horas", "id", "nombre"]);
      for (const h of t.horas) assert.deepEqual(Object.keys(h).sort(), ["hora", "max_personas"]);
    }
    assert.deepEqual(r.json.turnos[0].horas.map((h) => h.hora), ["13:00", "13:30", "14:00", "14:30", "15:00", "15:30"]);
    assert.ok(r.json.turnos[0].horas.every((h) => h.max_personas === 2), "comida con 38 de 40: caben 2");
    assert.ok(r.json.turnos[1].horas.every((h) => h.max_personas === 10));
    const texto = JSON.stringify(r.json);
    for (const s of ["NombreSecreto", "611222333", "secreto@example.com", "ComentarioSecreto", "38"]) {
      assert.ok(!texto.includes(s), `no sale "${s}"`);
    }
  });

  test("calendario: días abiertos, sin martes", async () => {
    const r = await disponibilidad({ desde: hoy, hasta: masDias(hoy, 40) });
    assert.equal(r.status, 200);
    assert.deepEqual(Object.keys(r.json).sort(), ["desde", "dias", "hasta", "max_personas_reserva"]);
    assert.ok(r.json.dias.includes(SABADO));
    assert.ok(!r.json.dias.includes(MARTES));
    assert.ok(r.json.dias.every((d) => isodow(d) !== 2), "ningún martes");
    assert.ok(r.json.dias.every((d) => d <= masDias(hoy, 30)), "nada más allá de 30 días");
  });

  test("un martes no tiene horas", async () => {
    const r = await disponibilidad({ fecha: MARTES });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json.turnos, []);
  });

  for (const [nombre, params] of [
    ["sin parámetros", {}],
    ["fecha imposible", { fecha: "2026-02-30" }],
    ["fecha con otro formato", { fecha: "05/12/2026" }],
    ["rango de 63 días", { desde: hoy, hasta: masDias(hoy, 63) }],
    ["rango al revés", { desde: masDias(hoy, 5), hasta: hoy }],
    ["solo desde", { desde: hoy }],
  ]) {
    test(`400 con ${nombre}`, async () => {
      const r = await disponibilidad(params);
      assert.equal(r.status, 400);
      assert.equal(r.json.codigo, "parametros_no_validos");
    });
  }

  test("405 con POST", async () => {
    const res = await fetch(`${FUNCIONES}/disponibilidad?fecha=${SABADO}`, { method: "POST", headers: { origin: ORIGEN } });
    assert.equal(res.status, 405);
    assert.equal((await res.json()).codigo, "metodo_no_permitido");
  });
});

// =====================================================================
describe("crear-reserva: caso normal", () => {
  test("201, queda pendiente y se manda el email con todo escapado", async () => {
    const tel = "611 22 33 44";
    const s = solicitud({
      telefono: tel, nombre: "  Ana <b>Pérez</b> ", email: " Ana@Example.COM ", hora: "14:30", personas: 4,
      comentario: "Alergia <script>alert(1)</script>",
    });
    const r = await reservar(s, { ip: "203.0.113.50" });
    assert.equal(r.status, 201, r.texto);
    assert.deepEqual(r.json, { ok: true }, "la respuesta no devuelve nada más");

    const fila = JSON.parse(await sql(`select row_to_json(r) from public.reservas r where telefono = '+34611223344'`));
    assert.equal(fila.estado, "pendiente");
    assert.equal(fila.nombre, "Ana <b>Pérez</b>");
    assert.equal(fila.email, "ana@example.com");
    assert.equal(fila.hora, "14:30:00");
    assert.equal(fila.personas, 4);
    assert.match(fila.ip_hash, /^[0-9a-f]{64}$/, "se guarda el hash, no la IP");
    assert.ok(!JSON.stringify(fila).includes("203.0.113.50"));

    assert.equal(resend.peticiones.length, 1);
    const p = resend.peticiones[0];
    assert.equal(p.headers.authorization, "Bearer re_prueba_local");
    assert.equal(p.headers["idempotency-key"], `reserva-${fila.id}`);
    assert.deepEqual(p.body.to, [EMAIL_AVISOS]);
    assert.equal(p.body.reply_to, "ana@example.com");
    assert.equal(p.body.from, "Reservas Bar Extremadura <onboarding@resend.dev>");
    assert.match(p.body.subject, /^Nueva reserva · \S+ \d+ \S+ · 14:30 · 4 personas$/);
    assert.ok(!p.body.html.includes("<script>") && !p.body.html.includes("<b>Pérez"), "HTML escapado");
    assert.ok(p.body.html.includes("&lt;script&gt;"));
    assert.ok(p.body.html.includes(`/panel/?fecha=${SABADO}`));
    assert.ok(p.body.html.includes("tel:+34611223344"));
  });

  test("sin email del cliente no hay reply_to", async () => {
    const r = await reservar(solicitud());
    assert.equal(r.status, 201, r.texto);
    assert.equal(resend.peticiones[0].body.reply_to, undefined);
  });

  test("15 solicitudes a la vez de 4 personas para 40 plazas: entran 10", async () => {
    const res = await Promise.all(Array.from({ length: 15 }, () => reservar(solicitud({ personas: 4 }))));
    assert.equal(res.filter((r) => r.status === 201).length, 10);
    assert.equal(res.filter((r) => r.json?.codigo === "sin_plazas").length, 5);
    assert.equal(Number(await sql(`select sum(personas) from public.reservas where fecha = ${lit(SABADO)} and turno_id = 1`)), 40);
  });
});

// =====================================================================
describe("crear-reserva: errores de la petición", () => {
  test("405 con GET", async () => {
    const res = await fetch(`${FUNCIONES}/crear-reserva`, { headers: { origin: ORIGEN } });
    assert.equal(res.status, 405);
    assert.equal((await res.json()).codigo, "metodo_no_permitido");
  });

  test("403 sin Origin o con un origen que no es el del bar", async () => {
    for (const origen of [null, "https://malo.example", "http://localhost:3001"]) {
      const s = solicitud();
      esError(await reservar(s, { origen }), 403, "origen_no_permitido", s);
      assert.equal(await reservasCon(s.telefono), 0);
    }
  });

  test("400 si no es JSON", async () => {
    esError(await reservar("fecha=2026-12-05", { cabeceras: { "content-type": "application/x-www-form-urlencoded" } }), 400, "cuerpo_no_valido");
    esError(await reservar("{ esto no es json"), 400, "cuerpo_no_valido");
  });

  test("413 si pasa de 4 KB", async () => {
    esError(await reservar(solicitud({ comentario: "x".repeat(5000) })), 413, "cuerpo_demasiado_grande");
  });

  test("400 con los campos que fallan", async () => {
    const s = solicitud({ telefono: "12345", acepta_privacidad: false, estado: "confirmada" });
    delete s.nombre;
    const r = await reservar(s);
    esError(r, 400, "datos_no_validos", s);
    assert.deepEqual(r.json.campos.sort(), ["acepta_privacidad", "estado", "nombre", "telefono"]);
  });

  test("400 sin token de Turnstile", async () => {
    const s = solicitud();
    delete s.turnstile_token;
    const r = await reservar(s);
    esError(r, 400, "datos_no_validos", s);
    assert.deepEqual(r.json.campos, ["turnstile_token"]);
    assert.equal(await reservasCon(s.telefono), 0);
  });
});

// =====================================================================
describe("crear-reserva: reglas (los códigos de crear_reserva)", () => {
  const casos = [
    ["grupo_grande", 422, () => solicitud({ personas: 11 })],
    ["dia_cerrado", 422, () => solicitud({ fecha: MARTES })],
    ["hora_no_valida", 422, () => solicitud({ hora: "13:15" })],
    ["hora_no_valida", 422, () => solicitud({ hora: "21:00", turno_id: 1 })],
    ["turno_no_valido", 422, () => solicitud({ turno_id: 99 })],
    ["demasiado_pronto", 422, () => solicitud({ fecha: masDias(hoy, -1), hora: "21:00", turno_id: 2 })],
    ["demasiado_lejos", 422, () => solicitud({ fecha: proximo(6, 31) })],
  ];
  for (const [codigo, status, crear] of casos) {
    test(`${status} ${codigo}`, async () => {
      const s = crear();
      esError(await reservar(s), status, codigo, s);
      assert.equal(await reservasCon(s.telefono), 0, "no se guarda nada");
      assert.equal(resend.peticiones.length, 0, "no se manda email");
    });
  }

  test("422 reservas_cerradas", async () => {
    await sql("update public.ajustes set reservas_abiertas = false");
    const s = solicitud();
    esError(await reservar(s), 422, "reservas_cerradas", s);
  });

  test("422 dia_cerrado con un cierre de vacaciones", async () => {
    await sql(`insert into public.cierres (fecha_inicio, fecha_fin, motivo) values (${lit(masDias(SABADO, -1))}, ${lit(masDias(SABADO, 1))}, 'Vacaciones')`);
    const s = solicitud();
    esError(await reservar(s), 422, "dia_cerrado", s);
  });

  test("409 sin_plazas", async () => {
    await sql(`insert into public.reservas (fecha, hora, turno_id, personas, nombre, telefono, acepta_privacidad)
               select ${lit(SABADO)}, '13:00', 1, 10, 'Lleno ' || i, '+3465000000' || i, true from generate_series(1, 4) i`);
    const s = solicitud();
    esError(await reservar(s), 409, "sin_plazas", s);
  });

  test("409 ya_existe (mismo teléfono, mismo día y turno)", async () => {
    const s = solicitud();
    assert.equal((await reservar(s)).status, 201);
    esError(await reservar({ ...s, hora: "15:00" }), 409, "ya_existe", s);
    assert.equal(await reservasCon(s.telefono), 1);
  });

  test("429 limite_telefono: la 4.ª solicitud del día", async () => {
    const tel = telNuevo();
    for (const [fecha, turno_id, hora] of [[SABADO, 1, "14:00"], [SABADO, 2, "21:00"], [DOMINGO, 1, "14:00"]]) {
      assert.equal((await reservar(solicitud({ telefono: tel, fecha, turno_id, hora }))).status, 201);
    }
    const s = solicitud({ telefono: tel, fecha: DOMINGO, turno_id: 2, hora: "21:00" });
    esError(await reservar(s), 429, "limite_telefono", s);
    assert.equal(await reservasCon(tel), 3);
  });

  test("429 limite_ip: la 11.ª en una hora desde la misma IP", async () => {
    for (let i = 0; i < 10; i++) assert.equal((await reservar(solicitud(), { ip: "203.0.113.99" })).status, 201);
    const s = solicitud();
    esError(await reservar(s, { ip: "203.0.113.99" }), 429, "limite_ip", s);
    assert.equal((await reservar(solicitud(), { ip: "203.0.113.100" })).status, 201, "otra IP sí");
  });
});

// =====================================================================
describe("crear-reserva: los avisos nunca hacen fallar la reserva", () => {
  const idDe = (tel) => sql(`select id from public.reservas where telefono = ${lit(tel)}`);

  test("Resend devuelve 500: se reintenta una vez, la reserva queda y se registra el fallo", async () => {
    resend.modo = "error500";
    const s = solicitud();
    const r = await reservar(s);
    assert.equal(r.status, 201, r.texto);
    assert.equal(await reservasCon(s.telefono), 1);
    assert.equal(resend.peticiones.length, 2, "un reintento");
    await enLog("aviso_email_fallido", await idDe(s.telefono));
  });

  test("Resend devuelve 422: no se reintenta (es un error nuestro)", async () => {
    resend.modo = "error422";
    const s = solicitud();
    assert.equal((await reservar(s)).status, 201);
    assert.equal(resend.peticiones.length, 1);
    await enLog("aviso_email_fallido", await idDe(s.telefono));
  });

  test("Resend no contesta: la reserva queda y se responde en menos de 12 s", async () => {
    resend.modo = "colgado";
    const s = solicitud();
    const inicio = Date.now();
    const r = await reservar(s);
    const ms = Date.now() - inicio;
    assert.equal(r.status, 201, r.texto);
    assert.ok(ms < 12_000, `${ms} ms`);
    assert.equal(await reservasCon(s.telefono), 1);
    await enLog("aviso_email_fallido", await idDe(s.telefono));
  });

  test("push a un servicio que no existe y a una suscripción con claves rotas: la reserva queda, el email sale", async () => {
    await sql(`insert into auth.users (id, email) values ('11111111-1111-1111-1111-111111111111', 'dueno@test.local') on conflict do nothing;
               insert into public.push_suscripciones (user_id, endpoint, p256dh, auth) values
                 ('11111111-1111-1111-1111-111111111111', 'https://push.invalid/sub1',
                  'BLJpPd7f80Hhpmf9GKQpAhMZ7RehBySGrmBKj5WBpUVgGkj3d9UArZZ2F6cV9PMylhS1tNdE4AL7n8GI8NoN95s', 'aaaaaaaaaaaaaaaaaaaaaa'),
                 ('11111111-1111-1111-1111-111111111111', 'https://push.invalid/sub2', repeat('A', 87), 'aaaaaaaaaaaaaaaaaaaaaa');`);
    const s = solicitud();
    const r = await reservar(s);
    assert.equal(r.status, 201, r.texto);
    assert.equal(await reservasCon(s.telefono), 1);
    assert.equal(resend.peticiones.length, 1, "el email sale aunque falle el push");
    assert.equal(Number(await sql("select count(*) from public.push_suscripciones")), 2, "un fallo de red no borra la suscripción");
    await enLog("push_fallido", await idDe(s.telefono));
  });
});

// =====================================================================
describe("probar-aviso: solo el dueño autenticado", () => {
  const EMAILS = { dueno: "dueno-aviso@test.local", otro: "otro-aviso@test.local" };
  const CONTRASENA = "prueba-" + Math.random().toString(36).slice(2) + "-Aa1";
  let local, ids = {}, tokens = {};
  const P256DH = "BLJpPd7f80Hhpmf9GKQpAhMZ7RehBySGrmBKj5WBpUVgGkj3d9UArZZ2F6cV9PMylhS1tNdE4AL7n8GI8NoN95s";

  const auth = (ruta, init = {}, clave = local.SECRET_KEY ?? local.SERVICE_ROLE_KEY) =>
    fetch(`${local.API_URL}/auth/v1${ruta}`, {
      ...init,
      headers: { apikey: clave, authorization: `Bearer ${clave}`, "content-type": "application/json", ...init.headers },
    });

  async function borrarUsuarios() {
    await sql(`delete from auth.users where email in (${Object.values(EMAILS).map(lit).join(", ")})`);
  }

  before(async () => {
    const st = spawnSync("npx supabase status -o json", { encoding: "utf8", shell: true });
    local = JSON.parse(st.stdout.slice(st.stdout.indexOf("{")));
    await borrarUsuarios();
    for (const [quien, email] of Object.entries(EMAILS)) {
      const r = await auth("/admin/users", {
        method: "POST",
        body: JSON.stringify({ email, password: CONTRASENA, email_confirm: true, app_metadata: quien === "dueno" ? { rol: "dueno" } : {} }),
      });
      assert.equal(r.status, 200, await r.clone().text());
      ids[quien] = (await r.json()).id;
      const t = await auth("/token?grant_type=password", {
        method: "POST", body: JSON.stringify({ email, password: CONTRASENA }),
      }, local.PUBLISHABLE_KEY ?? local.ANON_KEY);
      assert.equal(t.status, 200, await t.clone().text());
      tokens[quien] = (await t.json()).access_token;
    }
  });
  after(borrarUsuarios);

  async function probar({ token, origen = ORIGEN, metodo = "POST" } = {}) {
    const headers = { "content-type": "application/json" };
    if (origen) headers.origin = origen;
    if (token !== undefined) headers.authorization = `Bearer ${token}`;
    const res = await fetch(`${FUNCIONES}/probar-aviso`, { method: metodo, headers, body: metodo === "POST" ? "{}" : undefined });
    const texto = await res.text();
    let json = null;
    try { json = JSON.parse(texto); } catch { /* no es JSON */ }
    return { status: res.status, json, texto };
  }

  test("sin token → 401", async () => esError(await probar(), 401, "no_autenticado"));
  test("con un token inventado → 401", async () => esError(await probar({ token: "esto.no.vale" }), 401, "no_autenticado"));
  test("con la clave publishable como token → 401", async () =>
    esError(await probar({ token: local.PUBLISHABLE_KEY ?? local.ANON_KEY }), 401, "no_autenticado"));
  test("con el token de un usuario sin rol de dueño → 403", async () =>
    esError(await probar({ token: tokens.otro }), 403, "solo_dueno"));
  test("desde un origen ajeno → 403, aunque sea el dueño", async () =>
    esError(await probar({ token: tokens.dueno, origen: "https://malo.example" }), 403, "origen_no_permitido"));
  test("GET → 405", async () => esError(await probar({ token: tokens.dueno, metodo: "GET" }), 405, "metodo_no_permitido"));

  test("el dueño sin dispositivos → 200 y 0 envíos", async () => {
    const r = await probar({ token: tokens.dueno });
    assert.equal(r.status, 200, r.texto);
    assert.deepEqual(r.json, { ok: true, enviados: 0, caducadas: 0, fallidos: 0 });
  });

  test("el dueño → solo se intenta en SUS dispositivos", async () => {
    await sql(`insert into public.push_suscripciones (user_id, endpoint, p256dh, auth) values
      (${lit(ids.dueno)}, 'https://push.invalid/dueno-aviso', ${lit(P256DH)}, 'aaaaaaaaaaaaaaaaaaaaaa'),
      (${lit(ids.otro)},  'https://push.invalid/otro-aviso-1', ${lit(P256DH)}, 'aaaaaaaaaaaaaaaaaaaaaa'),
      (${lit(ids.otro)},  'https://push.invalid/otro-aviso-2', ${lit(P256DH)}, 'aaaaaaaaaaaaaaaaaaaaaa')`);
    const r = await probar({ token: tokens.dueno });
    assert.equal(r.status, 200, r.texto);
    // push.invalid no existe: falla el envío, pero cuenta que se ha intentado 1 (el suyo), no 3
    assert.deepEqual(r.json, { ok: true, enviados: 0, caducadas: 0, fallidos: 1 });
    assert.equal(Number(await sql("select count(*) from public.push_suscripciones")), 3, "no borra nada por un fallo de red");
  });
});
