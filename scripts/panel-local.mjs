// Prepara el Supabase LOCAL para probar el panel a mano (npm run panel:local):
//   - usuario dueño:      dueno@local.test     (app_metadata.rol = 'dueno')
//   - usuario sin rol:    sinrol@local.test    (tiene que ver "sin acceso")
//     Contraseña de los dos: la de PANEL_LOCAL_PASSWORD o, si no, "solo-local-1234".
//     Solo existen en el Supabase local de tu ordenador.
//   - reservas de ejemplo para hoy y mañana (teléfonos +3469999…), borrando antes
//     las de ejemplo anteriores. Con --sin-reservas no toca las reservas.
// Se niega a ejecutarse si la API no es la local.
import { spawnSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";

const st = spawnSync("npx supabase status -o json", { encoding: "utf8", shell: true });
const local = JSON.parse(st.stdout.slice(st.stdout.indexOf("{")));
if (!local.API_URL?.startsWith("http://127.0.0.1")) throw new Error("Solo contra el Supabase local");

const CONTRASENA = process.env.PANEL_LOCAL_PASSWORD ?? "solo-local-1234";
const admin = createClient(local.API_URL, local.SECRET_KEY ?? local.SERVICE_ROLE_KEY, { auth: { persistSession: false } });

async function usuario(email, appMetadata) {
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const existente = data.users.find((u) => u.email === email);
  const datos = { password: CONTRASENA, email_confirm: true, app_metadata: appMetadata };
  const r = existente
    ? await admin.auth.admin.updateUserById(existente.id, datos)
    : await admin.auth.admin.createUser({ email, ...datos });
  if (r.error) throw r.error;
  console.log(`ok  ${email}${appMetadata.rol ? " (dueño)" : " (sin rol)"}`);
}

await usuario("dueno@local.test", { rol: "dueno" });
await usuario("sinrol@local.test", {});

if (!process.argv.includes("--sin-reservas")) {
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date());
  const manana = new Date(Date.parse(hoy + "T12:00:00Z") + 86_400_000).toISOString().slice(0, 10);
  await admin.from("reservas").delete().like("telefono", "+3469999%");
  const r = (fecha, hora, turno_id, personas, nombre, n, estado, extra = {}) => ({
    fecha, hora, turno_id, personas, nombre, telefono: `+346999900${String(n).padStart(2, "0")}`,
    estado, acepta_privacidad: true, ...extra,
  });
  const { error } = await admin.from("reservas").insert([
    r(hoy, "13:30", 1, 4, "Ana Pérez", 1, "pendiente", { comentario: "Una trona, por favor" }),
    r(hoy, "14:00", 1, 2, "Luis Gómez", 2, "confirmada"),
    r(hoy, "14:30", 1, 6, "Familia Sánchez", 3, "confirmada", { comentario: "Alergia al marisco (uno de los niños)" }),
    r(hoy, "21:00", 2, 2, "Marta Ruiz", 4, "pendiente", { email: "marta@example.com" }),
    r(hoy, "21:30", 2, 3, "Pedro López", 5, "cancelada"),
    r(manana, "13:00", 1, 5, "Grupo Peregrinos", 6, "pendiente"),
  ]);
  if (error) throw error;
  console.log(`ok  6 reservas de ejemplo (${hoy} y ${manana})`);
}
