// Test de concurrencia del aforo contra el Supabase LOCAL (supabase start).
//
// Muchas sesiones de Postgres piden plazas a la vez para el mismo turno (40 de aforo).
// Para que salgan de verdad a la vez, todas esperan en una "barrera" (un advisory
// lock que tiene este script) y se sueltan juntas.
//
//  1. crear_reserva() (la web): 20 × 4 personas → exactamente 10 y 40 personas. 3 rondas.
//  2. Control: una copia de crear_reserva() SIN el candado (y con una pausa entre contar
//     e insertar) se tiene que pasar del aforo. Si no se pasa, el test no probaría nada.
//  3. crear_reserva_manual() (el dueño, sin forzar): 20 × 4 → exactamente 10.
//  4. Mezcla: 10 por la web + 10 por teléfono a la vez, 4 personas cada una → 40 justas.
//  5. "Recuperar" (cancelada → confirmada) con 32/40 ocupadas: 10 × 4 a la vez → solo 2.
//  6. editar_reserva(): 10 reservas de 2 (20/40) suben a 6 a la vez → solo 5.
//
// Uso:  npm run test:concurrencia
// Solo toca la base local (docker exec al contenedor de la base de datos).

import { spawn } from "node:child_process";

const CONTENEDOR = process.env.SUPABASE_DB_CONTAINER ?? "supabase_db_bar-extremadura";
const FECHA = "2026-12-19"; // sábado (las rondas 1–2 usan un "ahora" fijo)
const AHORA = "2026-12-04 11:00 Europe/Madrid";
const AFORO = 40;
const SESIONES = 20;
const PERSONAS = 4;
const BARRERA = 424242;
const PREFIJO_TEL = "+3469555";
// Para las funciones del dueño (usan now()): sesión con el JWT del dueño
const COMO_DUENO = `set request.jwt.claims = '{"app_metadata": {"rol": "dueno"}}';`;

// Las rondas 3–6 usan now(): una fecha que no sea martes, a 5–6 días de hoy (dentro de los 30 de la web)
const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date());
const masDias = (f, n) => new Date(Date.parse(f + "T12:00:00Z") + n * 86_400_000).toISOString().slice(0, 10);
const esMartes = (f) => new Date(f + "T12:00:00Z").getUTCDay() === 2;
const FECHA_HOY = esMartes(masDias(hoy, 5)) ? masDias(hoy, 6) : masDias(hoy, 5);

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

const tel = (i) => PREFIJO_TEL + String(i).padStart(4, "0");
const limpiar = () => sql(`delete from public.reservas where telefono like '${PREFIJO_TEL}%';`);
const ocupadas = async (fecha) => Number(await sql(`
  select coalesce(sum(personas), 0) from public.reservas
  where fecha = '${fecha}' and turno_id = 1 and estado in ('pendiente', 'confirmada');`));

// Lanza las sentencias a la vez (una sesión cada una) y cuenta cuántas salen bien
async function aLaVez(sentencias) {
  // La barrera: este proceso coge el lock en exclusiva y lo suelta a los 3 s.
  const barrera = psql(`select pg_advisory_lock(${BARRERA}); select pg_sleep(3); select pg_advisory_unlock(${BARRERA});`);
  await new Promise((r) => setTimeout(r, 500));

  const resultados = await Promise.all(sentencias.map((s) => psql(`
    ${COMO_DUENO}
    select pg_advisory_lock_shared(${BARRERA});
    select pg_advisory_unlock_shared(${BARRERA});
    ${s}`)));
  await barrera;

  const ok = resultados.filter((r) => r.code === 0).length;
  const sinPlazas = resultados.filter((r) => r.err.includes("sin_plazas")).length;
  const otros = resultados.filter((r) => r.code !== 0 && !r.err.includes("sin_plazas"));
  if (otros.length) throw new Error("Errores inesperados:\n" + otros.map((r) => r.err).join("\n"));
  return { ok, sinPlazas };
}

const web = (fecha, i, ahora) => `
  select public.crear_reserva('${fecha}', '14:00', 1::smallint, ${PERSONAS}::smallint, 'Concurrente ${i}',
                              '${tel(i)}', null, null, true, null${ahora ? `, '${ahora}'` : ""});`;
const manual = (fecha, i) => `
  select public.crear_reserva_manual('${fecha}', '14:00', 1::smallint, ${PERSONAS}::smallint, 'Teléfono ${i}',
                                     '${tel(i)}');`;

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
const indices = (n, desde = 0) => Array.from({ length: n }, (_, i) => i + desde);

try {
  console.log(`1. Web: ${SESIONES} solicitudes de ${PERSONAS} personas a la vez, aforo ${AFORO}`);
  for (let ronda = 1; ronda <= 3; ronda++) {
    await limpiar();
    const r = await aLaVez(indices(SESIONES).map((i) => web(FECHA, i, AHORA)));
    const suma = await ocupadas(FECHA);
    comprobar(r.ok === AFORO / PERSONAS && r.sinPlazas === SESIONES - AFORO / PERSONAS && suma === AFORO,
      `ronda ${ronda}: ${r.ok} creadas, ${r.sinPlazas} sin plazas, ${suma}/${AFORO} personas`);
  }

  console.log("\n2. Sin candado (para comprobar que el test detecta el problema):");
  await crearCopiaSinCandado();
  try {
    await limpiar();
    const r = await aLaVez(indices(SESIONES).map((i) =>
      web(FECHA, i, AHORA).replace("public.crear_reserva(", "public.crear_reserva_sin_candado(")));
    const suma = await ocupadas(FECHA);
    comprobar(suma > AFORO, `se pasa del aforo, como se esperaba: ${r.ok} creadas, ${suma}/${AFORO} personas`);
  } finally {
    await sql("drop function if exists public.crear_reserva_sin_candado;");
  }

  console.log(`\n3. Teléfono (crear_reserva_manual, ${FECHA_HOY}): ${SESIONES} × ${PERSONAS} a la vez`);
  await limpiar();
  {
    const r = await aLaVez(indices(SESIONES).map((i) => manual(FECHA_HOY, i)));
    const suma = await ocupadas(FECHA_HOY);
    comprobar(r.ok === AFORO / PERSONAS && suma === AFORO,
      `${r.ok} creadas, ${r.sinPlazas} sin plazas, ${suma}/${AFORO} personas`);
  }

  console.log("\n4. Mezcla: 10 por la web + 10 por teléfono a la vez");
  await limpiar();
  {
    const r = await aLaVez([
      ...indices(10).map((i) => web(FECHA_HOY, i)),
      ...indices(10, 10).map((i) => manual(FECHA_HOY, i)),
    ]);
    const suma = await ocupadas(FECHA_HOY);
    comprobar(r.ok === AFORO / PERSONAS && suma === AFORO,
      `${r.ok} creadas, ${r.sinPlazas} sin plazas, ${suma}/${AFORO} personas`);
  }

  console.log("\n5. Recuperar: 32/40 ocupadas y 10 canceladas de 4 que se recuperan a la vez");
  await limpiar();
  {
    const filas = [
      ...indices(8).map((i) => `('${FECHA_HOY}', '14:00', 1, 4, 'Ocupa ${i}', '${tel(i)}', 'confirmada', true)`),
      ...indices(10, 100).map((i) => `('${FECHA_HOY}', '14:00', 1, 4, 'Cancelada ${i}', '${tel(i)}', 'cancelada', true)`),
    ];
    await sql(`insert into public.reservas (fecha, hora, turno_id, personas, nombre, telefono, estado, acepta_privacidad)
               values ${filas.join(",\n")};`);
    const r = await aLaVez(indices(10, 100).map((i) =>
      `update public.reservas set estado = 'confirmada' where telefono = '${tel(i)}';`));
    const suma = await ocupadas(FECHA_HOY);
    comprobar(r.ok === 2 && r.sinPlazas === 8 && suma === AFORO,
      `${r.ok} recuperadas, ${r.sinPlazas} sin plazas, ${suma}/${AFORO} personas`);
  }

  console.log("\n6. Editar: 10 reservas de 2 (20/40) suben a 6 a la vez");
  await limpiar();
  {
    const filas = indices(10).map((i) => `('${FECHA_HOY}', '14:00', 1, 2, 'Edita ${i}', '${tel(i)}', 'confirmada', true)`);
    await sql(`insert into public.reservas (fecha, hora, turno_id, personas, nombre, telefono, estado, acepta_privacidad)
               values ${filas.join(",\n")};`);
    const r = await aLaVez(indices(10).map((i) => `
      select public.editar_reserva((select id from public.reservas where telefono = '${tel(i)}'),
                                   '${FECHA_HOY}', '14:00', 1::smallint, 6::smallint, null);`));
    const suma = await ocupadas(FECHA_HOY);
    comprobar(r.ok === 5 && r.sinPlazas === 5 && suma === AFORO,
      `${r.ok} editadas, ${r.sinPlazas} sin plazas, ${suma}/${AFORO} personas`);
  }
} finally {
  await limpiar();
}

console.log(fallos ? `\n${fallos} comprobación(es) fallida(s)` : "\nTodo bien");
process.exit(fallos ? 1 : 0);
