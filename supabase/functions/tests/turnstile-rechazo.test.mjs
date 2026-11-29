// Turnstile rechazado: sin token válido no se toca la base de datos.
// Necesita las funciones servidas con OTRA configuración (ver README):
//   - secreto 2x (siempre falla) con TURNSTILE_PERMITIR_PRUEBA=si, o
//   - secreto 1x (siempre pasa) SIN TURNSTILE_PERMITIR_PRUEBA: es lo que pasaría
//     si alguien pusiera un secreto de prueba en producción → tiene que rechazar.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";

const CONTENEDOR = process.env.SUPABASE_DB_CONTAINER ?? "supabase_db_bar-extremadura";
const sql = (texto) => new Promise((ok, mal) => {
  const p = spawn("docker", ["exec", "-i", CONTENEDOR, "psql", "-U", "postgres", "-At", "-q", "-v", "ON_ERROR_STOP=1"]);
  let out = "", err = "";
  p.stdout.on("data", (d) => (out += d));
  p.stderr.on("data", (d) => (err += d));
  p.on("close", (c) => (c === 0 ? ok(out.trim()) : mal(new Error(err))));
  p.stdin.end(texto);
});

const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date());
let fecha = new Date(Date.parse(hoy + "T12:00:00Z") + 3 * 86_400_000);
while (fecha.getUTCDay() === 2) fecha = new Date(fecha.getTime() + 86_400_000); // nunca martes
const FECHA = fecha.toISOString().slice(0, 10);

test(`Turnstile rechazado (${process.env.ESCENARIO ?? "?"}): 403 y nada guardado`, async () => {
  const telefono = "+34699887766";
  await sql(`delete from public.reservas where telefono = '${telefono}'`);
  const res = await fetch("http://127.0.0.1:54321/functions/v1/crear-reserva", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "http://localhost:3000" },
    body: JSON.stringify({
      fecha: FECHA, hora: "14:00", turno_id: 1, personas: 2, nombre: "Cliente Prueba",
      telefono, acepta_privacidad: true, turnstile_token: "XXXX.DUMMY.TOKEN.XXXX",
    }),
  });
  const json = await res.json();
  assert.equal(res.status, 403, JSON.stringify(json));
  assert.equal(json.codigo, "captcha_no_valido");
  assert.equal(Number(await sql(`select count(*) from public.reservas where telefono = '${telefono}'`)), 0);
});
