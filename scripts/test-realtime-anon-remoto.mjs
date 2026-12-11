// Test de SOLO LECTURA contra el Supabase REMOTO: anon no recibe nada del aviso
// en tiempo real del panel. No crea usuarios ni datos.
//
// Se suscribe como anon (con la clave publishable, que es pública):
//   - al canal Broadcast PRIVADO 'panel:reservas'  → la unión tiene que fallar;
//   - a un canal PÚBLICO con el mismo nombre       → 0 avisos (y, con "Allow public
//     access" desactivado en Realtime → Settings, la unión también falla);
//   - a Postgres Changes de public.reservas        → 0 avisos.
// Mientras escucha, alguien tiene que provocar un cambio en una reserva (desde el
// panel, o una reserva PRUEBA por SQL). Que el trigger ha mandado el aviso se
// comprueba aparte, en realtime.messages (o con el panel del dueño abierto).
// También comprueba que anon no puede leer reservas ni llamar a las funciones del dueño.
//
// Uso:
//   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_PUBLISHABLE_KEY=sb_publishable_… \
//     node scripts/test-realtime-anon-remoto.mjs [segundos=90]

import { createClient } from "@supabase/supabase-js";

const URL_API = process.env.SUPABASE_URL;
const PUBLICA = process.env.SUPABASE_PUBLISHABLE_KEY;
const SEGUNDOS = Number(process.argv[2] ?? 90);
if (!URL_API || !PUBLICA) throw new Error("Faltan SUPABASE_URL y SUPABASE_PUBLISHABLE_KEY");
if (!PUBLICA.startsWith("sb_publishable_")) throw new Error("Solo con la clave publishable (nunca con una secreta)");

const CANAL = "panel:reservas";
const sinSesion = { auth: { persistSession: false, autoRefreshToken: false } };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

let fallos = 0;
const comprobar = (cond, texto) => {
  console.log(`${cond ? "ok  " : "MAL "} ${texto}`);
  if (!cond) fallos++;
};

async function suscribir(tipo) {
  const c = createClient(URL_API, PUBLICA, sinSesion);
  await c.realtime.setAuth();
  const mensajes = [];
  const estados = [];
  const canal = tipo === "postgres_changes"
    ? c.channel("pc-anon").on("postgres_changes", { event: "*", schema: "public", table: "reservas" }, (m) => mensajes.push(m))
    : c.channel(CANAL, { config: { private: tipo === "privado" } }).on("broadcast", { event: "*" }, (m) => mensajes.push(m));
  await new Promise((resolve) => {
    const fin = setTimeout(resolve, 10_000);
    canal.subscribe((s, err) => {
      estados.push(err ? `${s} (${err.message})` : s);
      if (["SUBSCRIBED", "CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(s)) {
        clearTimeout(fin);
        resolve();
      }
    });
  });
  return { c, mensajes, estados, get unido() { return estados.at(-1) === "SUBSCRIBED"; } };
}

const s = {
  privado: await suscribir("privado"),
  publico: await suscribir("publico"),
  postgresChanges: await suscribir("postgres_changes"),
};
console.log("Suscripciones de anon:");
for (const [k, v] of Object.entries(s)) console.log(`   ${k}: ${v.estados.join(" → ") || "sin respuesta"}`);
comprobar(!s.privado.unido, "anon NO se puede unir al canal privado");
console.log(s.publico.unido
  ? "info el canal público se acepta (Realtime permite canales públicos), pero no tiene que recibir nada"
  : "info el canal público se rechaza (Realtime solo permite canales privados)");

const { error: eSelect } = await s.publico.c.from("reservas").select("id").limit(1);
comprobar(eSelect?.code === "42501", `anon no puede leer reservas (${eSelect?.code ?? "sin error"})`);
const { error: eRpc } = await s.publico.c.rpc("crear_reserva_manual", {
  p_fecha: "2026-12-01", p_hora: "14:00", p_turno_id: 1, p_personas: 2, p_nombre: "Anónimo", p_telefono: "+34600000000",
});
comprobar(eRpc?.code === "42501", `anon no puede llamar a crear_reserva_manual (${eRpc?.code ?? "sin error"})`);

console.log(`\nEscuchando ${SEGUNDOS} s. Provoca ahora un cambio en una reserva…`);
const inicio = Date.now();
await espera(SEGUNDOS * 1000);
console.log(`(fin de la escucha, ${Math.round((Date.now() - inicio) / 1000)} s)`);

for (const [k, v] of Object.entries(s)) {
  comprobar(v.mensajes.length === 0, `${k}: 0 avisos (${v.mensajes.length})`);
}
for (const v of Object.values(s)) await v.c.removeAllChannels();

console.log(fallos ? `\n${fallos} comprobación(es) fallida(s)` : "\nTodo bien (anon no ha recibido nada)");
process.exit(fallos ? 1 : 0);
