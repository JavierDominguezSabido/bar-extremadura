// Test del aviso en tiempo real al panel contra el Supabase LOCAL (supabase start).
//
// El panel escucha el canal Broadcast PRIVADO 'panel:reservas', que alimenta el
// trigger reservas_avisar_panel (migración 20261129150000_panel.sql).
//
// Se suscriben:
//   - el dueño, al canal privado                       → tiene que recibir los avisos;
//   - un usuario sin rol de dueño, al canal privado    → no puede unirse, 0 avisos;
//   - anon, al canal privado                           → no puede unirse, 0 avisos;
//   - anon, a un canal PÚBLICO con el mismo nombre     → 0 avisos;
//   - anon, a Postgres Changes de public.reservas      → 0 avisos (la tabla no está
//     en la publicación; con Postgres Changes a anon le llegaba un aviso vacío por
//     cada cambio, y por eso se descartó).
// Después: una reserva por la web (service_role), el dueño la confirma, la edita y
// apunta otra por teléfono con crear_reserva_manual() desde supabase-js.
// De paso comprueba que anon y el no-dueño no pueden llamar a las funciones del dueño.
//
// Uso:  npm run test:realtime
// Crea y borra sus propios usuarios y reservas (teléfonos +34697770…).

import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

// ---------------------------------------------------------------------
// Claves del stack local
// ---------------------------------------------------------------------
const estado = spawnSync("npx supabase status -o json", { encoding: "utf8", shell: true });
const local = JSON.parse(estado.stdout.slice(estado.stdout.indexOf("{")));
const URL_API = local.API_URL;
const PUBLICA = local.PUBLISHABLE_KEY ?? local.ANON_KEY;
const SECRETA = local.SECRET_KEY ?? local.SERVICE_ROLE_KEY;
if (!URL_API?.startsWith("http://127.0.0.1")) throw new Error("Esto solo se ejecuta contra el stack local");

const CANAL = "panel:reservas";
const PREFIJO_TEL = "+3469777";
const USUARIOS = { dueno: "dueno-realtime@test.local", otro: "otro-realtime@test.local" };
const CONTRASENA = randomBytes(18).toString("base64url");

const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date());
const masDias = (f, n) => new Date(Date.parse(f + "T12:00:00Z") + n * 86_400_000).toISOString().slice(0, 10);
const FECHA = masDias(hoy, 5);
const FECHA_NUEVA = masDias(hoy, 6);

const sinSesion = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(URL_API, SECRETA, sinSesion);
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

let fallos = 0;
const comprobar = (cond, texto) => {
  console.log(`${cond ? "ok  " : "MAL "} ${texto}`);
  if (!cond) fallos++;
};

async function borrarUsuarios() {
  const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw error;
  for (const u of data.users.filter((u) => Object.values(USUARIOS).includes(u.email))) {
    await admin.auth.admin.deleteUser(u.id);
  }
}

async function limpiar() {
  const { error } = await admin.from("reservas").delete().like("telefono", `${PREFIJO_TEL}%`);
  if (error) throw error;
}

async function crearUsuario(email, appMetadata) {
  const { error } = await admin.auth.admin.createUser({
    email, password: CONTRASENA, email_confirm: true, app_metadata: appMetadata,
  });
  if (error) throw error;
}

async function cliente(email) {
  const c = createClient(URL_API, PUBLICA, sinSesion);
  if (email) {
    const { error } = await c.auth.signInWithPassword({ email, password: CONTRASENA });
    if (error) throw error;
  }
  await c.realtime.setAuth(); // los canales privados necesitan el JWT antes de unirse
  return c;
}

// Se suscribe y devuelve { estado, mensajes } (los mensajes se van añadiendo)
async function suscribir(c, nombre, tipo) {
  const mensajes = [];
  let estadoCanal = "sin_respuesta";
  const canal = tipo === "postgres_changes"
    ? c.channel(`pc-${nombre}`).on("postgres_changes", { event: "*", schema: "public", table: "reservas" }, (m) => mensajes.push(m))
    : c.channel(CANAL, { config: { private: tipo === "privado" } }).on("broadcast", { event: "reserva" }, (m) => mensajes.push(m));
  await new Promise((resolve) => {
    const fin = setTimeout(resolve, 10_000);
    canal.subscribe((s) => {
      estadoCanal = s;
      if (["SUBSCRIBED", "CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(s)) {
        clearTimeout(fin);
        resolve();
      }
    });
  });
  return { mensajes, get estado() { return estadoCanal; } };
}

const clientes = [];
try {
  await borrarUsuarios();
  await limpiar();
  await crearUsuario(USUARIOS.dueno, { rol: "dueno" });
  await crearUsuario(USUARIOS.otro, {});

  // Un cliente por suscripción (supabase-js no deja dos canales con el mismo nombre en un cliente)
  const dueno = await cliente(USUARIOS.dueno);
  const otro = await cliente(USUARIOS.otro);
  const anonPriv = await cliente();
  const anonPub = await cliente();
  const anonPc = await cliente();
  clientes.push(dueno, otro, anonPriv, anonPub, anonPc);

  const s = {
    dueno: await suscribir(dueno, "dueno", "privado"),
    otro: await suscribir(otro, "otro", "privado"),
    anonPrivado: await suscribir(anonPriv, "anon", "privado"),
    anonPublico: await suscribir(anonPub, "anon", "publico"),
    anonPostgresChanges: await suscribir(anonPc, "anon", "postgres_changes"),
  };
  console.log("Suscripciones: " + Object.entries(s).map(([k, v]) => `${k}=${v.estado}`).join(", "));
  comprobar(s.dueno.estado === "SUBSCRIBED", "el dueño se une al canal privado");
  comprobar(s.otro.estado !== "SUBSCRIBED", "el no-dueño NO se puede unir al canal privado");
  comprobar(s.anonPrivado.estado !== "SUBSCRIBED", "anon NO se puede unir al canal privado");
  await espera(1000);

  // 1. Reserva por la web (como la crearía la Edge Function)
  const { data: web, error: e1 } = await admin.from("reservas").insert({
    fecha: FECHA, hora: "14:00", turno_id: 1, personas: 2, nombre: "Realtime Web",
    telefono: `${PREFIJO_TEL}0001`, acepta_privacidad: true,
  }).select("id").single();
  if (e1) throw e1;

  // 2. El dueño la confirma (UPDATE del estado, con su sesión)
  const { error: e2 } = await dueno.from("reservas").update({ estado: "confirmada" }).eq("id", web.id).eq("estado", "pendiente");
  if (e2) throw e2;

  // 3. El dueño la cambia de día
  const { error: e3 } = await dueno.rpc("editar_reserva", {
    p_id: web.id, p_fecha: FECHA_NUEVA, p_hora: "14:00", p_turno_id: 1, p_personas: 2, p_comentario: null,
  });
  if (e3) throw e3;

  // 4. El dueño apunta una por teléfono
  const argsManual = (nombre, n) => ({
    p_fecha: FECHA, p_hora: "21:00", p_turno_id: 2, p_personas: 4, p_nombre: nombre, p_telefono: `${PREFIJO_TEL}000${n}`,
  });
  const { data: idManual, error: e4 } = await dueno.rpc("crear_reserva_manual", argsManual("Realtime Teléfono", 2));
  if (e4) throw e4;

  // anon y el no-dueño no pueden llamar a las funciones del dueño por la API
  const { error: eAnon } = await anonPub.rpc("crear_reserva_manual", argsManual("Anónimo", 3));
  comprobar(eAnon?.code === "42501", `anon no puede llamar a crear_reserva_manual (${eAnon?.code ?? "sin error"})`);
  const { error: eOtro } = await otro.rpc("crear_reserva_manual", argsManual("No dueño", 4));
  comprobar(eOtro?.code === "42501" && eOtro?.message === "solo_dueno",
    `el no-dueño tampoco (${eOtro?.code ?? "sin error"} ${eOtro?.message ?? ""})`);
  const { error: eEdit } = await otro.rpc("editar_reserva", {
    p_id: web.id, p_fecha: FECHA, p_hora: "14:00", p_turno_id: 1, p_personas: 9, p_comentario: null,
  });
  comprobar(eEdit?.code === "42501", `ni editar_reserva (${eEdit?.code ?? "sin error"})`);

  // Esperar a los 4 avisos del dueño (hasta 8 s) y 3 s más para los que no deberían llegar
  for (let t = 0; t < 80 && s.dueno.mensajes.length < 4; t++) await espera(100);
  await espera(3000);

  const avisos = s.dueno.mensajes.map((m) => m.payload);
  console.log("   avisos del dueño: " + avisos.map((p) => `${p.cambio}:${p.fecha}${p.fecha_anterior ? "←" + p.fecha_anterior : ""}`).join(", "));
  comprobar(avisos.length === 4, `el dueño recibe 4 avisos (${avisos.length})`);
  comprobar(
    avisos.some((p) => p.cambio === "insert" && p.reserva_id === web.id && p.fecha === FECHA) &&
    avisos.some((p) => p.cambio === "update" && p.reserva_id === web.id && p.fecha === FECHA && !p.fecha_anterior) &&
    avisos.some((p) => p.cambio === "update" && p.reserva_id === web.id && p.fecha === FECHA_NUEVA && p.fecha_anterior === FECHA) &&
    avisos.some((p) => p.cambio === "insert" && p.reserva_id === idManual),
    "alta web, confirmación, cambio de día (con la fecha anterior) y alta por teléfono");
  const claves = [...new Set(avisos.flatMap((p) => Object.keys(p)))].sort();
  comprobar(claves.every((k) => ["cambio", "fecha", "fecha_anterior", "id", "reserva_id"].includes(k)),
    `los avisos no llevan datos personales (claves: ${claves.join(", ")})`);

  for (const [quien, sub] of Object.entries(s)) {
    if (quien === "dueno") continue;
    comprobar(sub.mensajes.length === 0, `${quien}: 0 avisos (${sub.mensajes.length})`);
  }

  const { count } = await admin.from("reservas").select("id", { count: "exact", head: true }).like("telefono", `${PREFIJO_TEL}%`);
  comprobar(count === 2, `solo existen las 2 reservas esperadas (${count})`);
} finally {
  for (const c of clientes) await c.removeAllChannels();
  await limpiar();
  await borrarUsuarios();
}

console.log(fallos ? `\n${fallos} comprobación(es) fallida(s)` : "\nTodo bien");
process.exit(fallos ? 1 : 0);
