// Test de concurrencia de crear_reserva() contra el Supabase LOCAL (supabase start).
//
// 20 sesiones de Postgres piden a la vez 4 plazas para el mismo turno (40 de aforo).
// Para que salgan de verdad a la vez, todas esperan en una "barrera" (un advisory
// lock que tiene este script) y se sueltan juntas.
//
//  1. Con la función real: tienen que entrar exactamente 10 y sumar 40. Se repite 3 veces.
//  2. Con una copia SIN el candado (y una pausa entre contar e insertar): se tiene que
//     pasar del aforo. Si no se pasa, el test no estaría probando nada.
//
// Uso:  npm run test:concurrencia
// Solo toca la base local (docker exec al contenedor de la base de datos).

import { spawn } from "node:child_process";

const CONTENEDOR = process.env.SUPABASE_DB_CONTAINER ?? "supabase_db_bar-extremadura";
const FECHA = "2026-12-19"; // sábado
const AHORA = "2026-12-04 11:00 Europe/Madrid";
const AFORO = 40;
const SESIONES = 20;
const PERSONAS = 4;
const BARRERA = 424242;
const PREFIJO_TEL = "+3469555";

function psql(sql) {
  return new Promise((resolve) => {
    const p = spawn("docker", ["exec", "-i", CONTENEDOR, "psql", "-U", "postgres", "-At", "-q", "-v", "ON_ERROR_STOP=1"]);
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    p.on("close", (code) => resolve({ code, out: out.trim(), err: err.trim() }));
    p.stdin.end(sql);
  });
}

async function sql(texto) {
  const r = await psql(texto);
  if (r.code !== 0) throw new Error(r.err);
  return r.out;
}

const limpiar = () => sql(`delete from public.reservas where fecha = '${FECHA}' and telefono like '${PREFIJO_TEL}%';`);

async function ronda(funcion) {
  await limpiar();

  // La barrera: este proceso coge el lock en exclusiva y lo suelta a los 3 s.
  const barrera = psql(`select pg_advisory_lock(${BARRERA}); select pg_sleep(3); select pg_advisory_unlock(${BARRERA});`);
  await new Promise((r) => setTimeout(r, 500));

  const sesiones = Array.from({ length: SESIONES }, (_, i) => {
    const tel = PREFIJO_TEL + String(i).padStart(4, "0");
    return psql(`
      select pg_advisory_lock_shared(${BARRERA});
      select pg_advisory_unlock_shared(${BARRERA});
      select ${funcion}('${FECHA}', '14:00', 1::smallint, ${PERSONAS}::smallint, 'Concurrente ${i}',
                        '${tel}', null, null, true, null, '${AHORA}');`);
  });

  const resultados = await Promise.all(sesiones);
  await barrera;

  const ok = resultados.filter((r) => r.code === 0).length;
  const sinPlazas = resultados.filter((r) => r.err.includes("sin_plazas")).length;
  const otros = resultados.filter((r) => r.code !== 0 && !r.err.includes("sin_plazas"));
  const suma = Number(await sql(`
    select coalesce(sum(personas), 0) from public.reservas
    where fecha = '${FECHA}' and turno_id = 1 and estado in ('pendiente', 'confirmada');`));

  if (otros.length) throw new Error("Errores inesperados:\n" + otros.map((r) => r.err).join("\n"));
  return { ok, sinPlazas, suma };
}

async function crearCopiaSinCandado() {
  let def = await sql(`select pg_get_functiondef('public.crear_reserva(date, time, smallint, smallint, text, text, text, text, boolean, text, timestamptz)'::regprocedure);`);
  const original = def;
  def = def.replace("FUNCTION public.crear_reserva(", "FUNCTION public.crear_reserva_sin_candado(");
  def = def.replace(/^.*pg_advisory_xact_lock.*$/m, "");
  def = def.replace(
    "if v_ocupadas + p_personas > v_turno.max_personas then",
    "perform pg_sleep(0.3);\n  if v_ocupadas + p_personas > v_turno.max_personas then",
  );
  if (def === original || def.includes("pg_advisory_xact_lock") || !def.includes("pg_sleep(0.3)")) {
    throw new Error("No he podido crear la copia sin candado (¿ha cambiado crear_reserva?)");
  }
  await sql(def + ";");
}

let fallos = 0;
const comprobar = (cond, texto) => {
  console.log(`${cond ? "ok  " : "MAL "} ${texto}`);
  if (!cond) fallos++;
};

try {
  console.log(`Con candado: ${SESIONES} solicitudes de ${PERSONAS} personas a la vez, aforo ${AFORO}`);
  for (let i = 1; i <= 3; i++) {
    const r = await ronda("public.crear_reserva");
    comprobar(r.ok === AFORO / PERSONAS && r.sinPlazas === SESIONES - AFORO / PERSONAS && r.suma === AFORO,
      `ronda ${i}: ${r.ok} creadas, ${r.sinPlazas} sin plazas, ${r.suma}/${AFORO} personas`);
  }

  console.log("\nSin candado (para comprobar que el test detecta el problema):");
  await crearCopiaSinCandado();
  try {
    const r = await ronda("public.crear_reserva_sin_candado");
    comprobar(r.suma > AFORO, `se pasa del aforo, como se esperaba: ${r.ok} creadas, ${r.suma}/${AFORO} personas`);
  } finally {
    await sql("drop function if exists public.crear_reserva_sin_candado;");
  }
} finally {
  await limpiar();
}

console.log(fallos ? `\n${fallos} comprobación(es) fallida(s)` : "\nTodo bien");
process.exit(fallos ? 1 : 0);
