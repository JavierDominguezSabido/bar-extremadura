# Plan · Fase 2 — base de datos y Edge Functions de reservas

> **Estado (29/11/2026):**
> - ✅ Migraciones y tests de base de datos (210 pgTAP + concurrencia).
> - ✅ Edge Functions `disponibilidad` y `crear-reserva`, con 10 tests unitarios, 36 de integración y 2 escenarios de Turnstile rechazado.
> - ✅ Keepalive diario en el Worker (probado con `wrangler dev --test-scheduled` contra producción).
> - ✅ Web Push: **`@pushforge/builder` elegida**. Probada desde el runtime de Supabase hasta Chrome: 201, notificación recibida, y 410 al darse de baja. Firefox no se ha probado (Javi no lo usa); el iPhone, en la fase 4.
> - ✅ **Desplegado en producción** (sección 6): 3 migraciones, dueño marcado, 10 secretos y las 2 funciones. Las pruebas de humo pasan.
>
> Datos: producción = `https://bar-extremadura.barextremadura-monesterio.workers.dev`; el dueño entra al panel con `barextremadura.monesterio@gmail.com`.
> Supabase: proyecto `woiizgaiihfbgdgjtwsi` (eu-west-1, Postgres 17.12.0.002, igual que en local). Site key de Turnstile (pública, para la fase 3): `0x4AAAAAAGYN1fxIsOZoPPoq`.
> Clave VAPID pública de producción (para el panel en la fase 4): `BBoFBlkEtwdo6DLlc1NOaA2IF2zte794SwRXoMyUhDDieKHve3HLL-6Hiwf_Jup8ye9pvXQ7faDlS0RSAhLQdAc`.

## Decisiones (Javi, 29/11/2026)

| | Decisión |
|---|---|
| A | `turnos.dias_semana`: sí. |
| B | `cierres` con `fecha_inicio` y `fecha_fin`: sí. |
| C | "Cerrar reservas hoy" = un cierre de hoy (`inicio = fin = hoy`, `turno_id null`). |
| D | Las `pendiente` ocupan plaza; `rechazada` y `cancelada` la liberan. |
| E | **Provisionales** (se confirman con el dueño antes de lanzar): Comida 13:00–15:30 y Cena 20:30–23:00, todos los días menos martes, cada 30 min, 40 personas por turno. Antelación mínima 2 h, máxima 30 días, máximo 10 personas por reserva. |
| F | Anti-abuso: máx. 3 solicitudes por teléfono y día y 10 por IP y hora. `ip_hash` a null a los 7 días. |
| G | RGPD: borrado de reservas a los 12 meses. |
| — | Keepalive diario. |
| — | **Turnstile:** claves de prueba en local y en previews. En las previews el formulario se prueba hasta el envío; el flujo completo, en producción. **Nunca el secreto de prueba en producción.** |

Cómo se aplican:
- La "hora de fin" de un turno es la **última hora reservable**.
- El martes lo cierra `ajustes.dias_cierre = {2}`; los turnos tienen `dias_semana` = todos.
- Los turnos provisionales y la fila de ajustes van en la migración.
- "Por teléfono y día" = día natural de Madrid según `created_at` (cuentan también las rechazadas). "Por IP y hora" = ventana móvil de 60 min.

---

## 1. Migraciones ✅

| Archivo | Qué hace |
|---|---|
| [`20261129100000_reservas.sql`](../supabase/migrations/20261129100000_reservas.sql) | Tablas, `CHECK`, índices, datos iniciales, permisos, RLS, `disponibilidad()` y `crear_reserva()`. |
| [`20261129100100_mantenimiento_rgpd.sql`](../supabase/migrations/20261129100100_mantenimiento_rgpd.sql) | `private.mantenimiento_rgpd()` + `pg_cron` diario a las 03:30 UTC. |
| [`20261129120000_permisos_service_role.sql`](../supabase/migrations/20261129120000_permisos_service_role.sql) | Permisos explícitos para `service_role`: CRUD en las 5 tablas, secuencias y EXECUTE en las 2 funciones. Nada para `anon` ni `authenticated`. |

**Lección (29/11/2026):** los proyectos nuevos de Supabase en la nube no dan permisos automáticos a los roles de la API sobre las tablas nuevas, y el stack local sí los daba. Por eso en producción las funciones fallaban con `permission denied for table turnos`, mientras que en local todo pasaba. Desde entonces el local tiene `"auto_expose_new_tables": false` (como la nube) y [`05_permisos.test.sql`](../supabase/tests/database/05_permisos.test.sql) comprueba los permisos exactos de cada rol. **Cada tabla nueva necesita sus `GRANT` explícitos.**

Lo esencial: hora de pared de Madrid; dueño = `app_metadata.rol = 'dueno'`; el anónimo no tiene ningún permiso; `disponibilidad()` y `crear_reserva()` solo las puede ejecutar la `service_role`.

## 2. Disponibilidad y aforo ✅

Todo en SQL. `crear_reserva()` vuelve a validar todo y toma un `pg_advisory_xact_lock` por (fecha, turno) antes de contar e insertar. Probado: 20 solicitudes simultáneas contra 40 plazas → 10 creadas, en 3 rondas. Sin el candado se llega a 80/40. Por HTTP: 15 a la vez → 10 creadas y 5 `sin_plazas`.

## 3. Edge Functions ✅ (en local)

```
supabase/functions/
  _shared/
    errores.ts · telefono.ts · validacion.ts · cors.ts · formato.ts       puros (se testean con Node)
    disponibilidad.ts · avisos-plantillas.ts · ip.ts                       puros
    entorno.ts · turnstile.ts · avisos.ts                                  dependen de Deno / red
  disponibilidad/index.ts
  crear-reserva/index.ts
  tests/  unidad.test.ts · integracion.test.mjs · turnstile-rechazo.test.mjs
  .env.example
```

`verify_jwt: false` para las dos en `supabase/config.jsonc` (comprobado: sin esa línea, la función pide JWT).

### `disponibilidad` (GET)
- `?fecha=YYYY-MM-DD` → `{ fecha, max_personas_reserva, turnos: [{ id, nombre, horas: [{ hora, max_personas }] }] }`
- `?desde=…&hasta=…` (≤ 62 días) → `{ desde, hasta, max_personas_reserva, dias: [...] }`
- `Cache-Control: public, max-age=15`. Parámetros mal → 400 `parametros_no_validos`. Otro método → 405.

### `crear-reserva` (POST)
1. Origen permitido (si no, 403), JSON ≤ 4 KB (413) y validación de campos (400 `datos_no_validos` con la lista `campos`; se rechazan los campos que no esperamos, p. ej. `estado`).
2. **Turnstile** (`siteverify` con `idempotency_key` y `remoteip`). Con las claves de prueba Cloudflare devuelve `hostname: "example.com"`, sin `action` y con `metadata.result_with_testing_key: true` (comprobado). Por eso:
   - un resultado de prueba solo se acepta si `TURNSTILE_PERMITIR_PRUEBA=si`, que existe **solo en local**. Si alguien pusiera un secreto de prueba en producción, se rechazaría todo (probado);
   - con la clave real se exigen `hostname` ∈ `ALLOWED_HOSTNAMES` y `action === "reserva"`.
3. Teléfono a E.164 y `ip_hash` = HMAC-SHA256(IP, `IP_HASH_SECRET`). La IP sale de `cf-connecting-ip`, luego `x-real-ip` y luego `x-forwarded-for`; el log apunta de qué cabecera salió (solo el nombre).
4. `rpc('crear_reserva')`. Cada código → HTTP: 409 `sin_plazas`/`ya_existe`, 422 reglas de calendario y `grupo_grande`, 429 límites, 400 datos. Los errores de la base de datos que no son nuestros → 500 `error_interno`, sin detalles.
5. **Avisos, después de guardar:** email y push en paralelo (`Promise.allSettled`, máximo 9 s cada uno). Si fallan, la reserva sigue guardada, se responde 201 y queda un registro `aviso_email_fallido` / `aviso_push_fallido` / `push_fallido` con el id de la reserva.
   - Email (Resend): un reintento si es 5xx/429/red, ninguno si es 4xx. `Idempotency-Key: reserva-<id>`. Todo lo que escribe el cliente va escapado.
   - Push: TTL 12 h (el JWT de VAPID caduca a la vez; algunos servicios rechazan los de 24 h justas), urgencia alta. Si responde 404/410, se borra la suscripción; un error de red no la borra. El payload no lleva teléfono ni email.
6. `201 { ok: true }`, sin nada más.

Los logs solo llevan ids, códigos y nombres de servicio: comprobado que no aparece ningún teléfono, email, nombre ni IP. En el plan Free los logs de las funciones se guardan poco tiempo (1 día). Si se quiere un histórico de avisos fallidos, habría que añadir una columna o una tabla (no está en esta fase).

### Web Push
- `@pushforge/builder@2.0.5` (solo Web Crypto). **Comprobado en el runtime de Supabase** (edge-runtime 1.79.5, Deno 2.1.4): importa, cifra (aes128gcm), firma el JWT de VAPID y envía.
- ✅ **Prueba real (29/11/2026)** con una función temporal y una página local (ya borradas): Chrome → `fcm.googleapis.com` respondió 201 dos veces, las notificaciones llegaron con el texto descifrado ("ñ á €" incluidos) y tras darse de baja respondió 410. Cifrado: 2–6 ms. Firefox no se ha probado.
- Apple: en la fase 4, desde la PWA instalada en el iPhone.
- Formato de las claves: pública en base64url (frontend) y privada en **JWK** (una línea JSON). Se generan con `npx @pushforge/builder vapid`.

### Keepalive ✅
`worker/index.ts` → `scheduled()` pide `disponibilidad?fecha=<hoy en Madrid>`, con un cron `0 7 * * *`. Si falla, lanza un error y la ejecución sale como fallida en los logs de Cloudflare. `SUPABASE_URL` en `vars` de `wrangler.jsonc` (vacía hasta tener el proyecto remoto). Los cron solo corren en la versión de producción (`main`).

## 4. Anti-abuso ✅
Turnstile → 3 por teléfono y día → 10 por IP y hora → índice único (doble envío) → tamaños. Todo probado por SQL y por HTTP.

---

## 5. Lo que te toca hacer a mano

Producción: `https://bar-extremadura.barextremadura-monesterio.workers.dev`. Dueño: `barextremadura.monesterio@gmail.com`.

1. **Login de la CLI con la cuenta del bar.**
   - En el navegador, entra en supabase.com con `barextremadura.monesterio@gmail.com` (ventana privada si tienes abierta tu cuenta personal).
   - `npx supabase login` → autoriza en esa ventana.
   - `npx supabase projects list` → tiene que salir **solo** `bar-extremadura`. Si salen Iguana Garage o LiftTrack, paramos.
   - Pásame el *Reference ID* (no es secreto).
2. **Auth** (panel de Supabase → Authentication):
   - Sign In / Providers → desactivar **"Allow new users to sign up"**.
   - Users → Add user → Create new user: `barextremadura.monesterio@gmail.com`, una contraseña que guardes tú y "Auto Confirm User". No me pases la contraseña.
3. **Turnstile** (Cloudflare con la cuenta del bar → Turnstile → Add widget):
   - Nombre "Reservas Bar Extremadura", modo **Managed**.
   - Hostname: **solo** `bar-extremadura.barextremadura-monesterio.workers.dev` (las previews usan las claves de prueba).
   - Guarda la **site key** (pública, pásamela para la fase 3) y la **secret key** (no me la pases).
4. **Resend** (cuenta del bar): comprueba que el email de la cuenta es exactamente `barextremadura.monesterio@gmail.com` (sin dominio propio solo puede enviar ahí). API Keys → Create API key → permiso **Sending access**. Guarda la clave `re_…`.
5. **Claves VAPID de producción:** `npx @pushforge/builder vapid`. La pública me la puedes pasar (va al panel en la fase 4); la privada (JWK) no.
6. **`IP_HASH_SECRET`**, en PowerShell (aleatorio criptográfico):
   ```powershell
   $b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)
   ```
7. **Meter los secretos** (después de que yo haga el `link`, paso 1 del plan de abajo). Para que no queden en el historial de la terminal, crea `supabase/.env.produccion` (está ignorado por git) con:
   ```
   TURNSTILE_SECRET_KEY=<secret key de Turnstile>
   RESEND_API_KEY=re_...
   VAPID_PRIVATE_KEY={"kty":"EC","crv":"P-256","x":"...","y":"...","d":"..."}
   VAPID_PUBLIC_KEY=<pública>
   VAPID_SUBJECT=mailto:barextremadura.monesterio@gmail.com
   IP_HASH_SECRET=<el del paso 6>
   EMAIL_AVISOS=barextremadura.monesterio@gmail.com
   SITE_URL=https://bar-extremadura.barextremadura-monesterio.workers.dev
   ALLOWED_ORIGINS=https://bar-extremadura.barextremadura-monesterio.workers.dev,https://*-bar-extremadura.barextremadura-monesterio.workers.dev
   ALLOWED_HOSTNAMES=bar-extremadura.barextremadura-monesterio.workers.dev
   ```
   Después ejecuta `npx supabase secrets set --env-file supabase/.env.produccion`, comprueba con `npx supabase secrets list` (solo enseña los nombres) y **borra el archivo**.
   **No** pongas `TURNSTILE_PERMITIR_PRUEBA` ni `RESEND_API_URL`: son solo para local.

## 6. Despliegue en remoto ✅ (29/11/2026)

Comandos con la CLI 3.4. Ojo: sin `--remote`, `migration list`, `db push`, `db query` y `db advisors` apuntan a la base **local**. Las consultas de solo lectura contra producción necesitan `--read-only`, y los cambios, `--yes`.

1. ✅ `npx supabase link --project-ref woiizgaiihfbgdgjtwsi`. No pidió contraseña: la CLI usa un rol de acceso temporal.
2. ✅ `migration list --remote` + `db push --remote --dry-run` → 2 migraciones → `db push --remote --yes`.
3. ✅ Comprobaciones:
   - `cron.job` activo;
   - RLS en las 5 tablas;
   - turnos y ajustes provisionales;
   - con la clave publishable, 401 (`42501`) en tablas, insert y RPC;
   - `disable_signup: true`.

   Advisor de seguridad: ningún aviso sobre la base de datos. Solo sale *Leaked Password Protection Disabled* (Auth; función de los planes de pago). Lo damos por bueno: registro cerrado y un único usuario con contraseña fuerte.
4. ✅ Dueño marcado: `barextremadura.monesterio@gmail.com` → `app_metadata.rol = 'dueno'`.
5. ✅ 10 secretos (los metió Javi con `secrets set --env-file`; el archivo se borró).
6. ✅ `functions deploy disponibilidad crear-reserva`: activas, con `verify_jwt: false`.
7. ⚠️ **Fallo:** `disponibilidad` → 500 por los permisos de `service_role` (ver la lección en la sección 1). Se reprodujo en local con la configuración de la nube, se arregló con la migración `20261129120000` (dry-run y push) y se comprobaron los permisos rol por rol en remoto.
8. ✅ Pruebas de humo:
   - `disponibilidad` → 200 (Comida 13:00–15:30 y Cena 20:30–23:00, 6 horas cada una, máximo 10);
   - el calendario, 26 días abiertos sin martes; fecha imposible → 400; martes → sin turnos;
   - `crear-reserva` con el token de prueba → **403 `captcha_no_valido`** (Cloudflare: `invalid-input-response`): el secreto real rechaza los tokens de prueba;
   - origen ajeno → 403; sin token → 400;
   - CORS: producción y previews sí, origen ajeno no (preflight 403);
   - `ip_fuente` en el log: **`cf-connecting-ip`** (la pone Cloudflare y el cliente no la puede falsear);
   - 0 reservas guardadas por las pruebas.
9. ✅ `SUPABASE_URL` en `wrangler.jsonc`. Keepalive probado contra producción con `wrangler dev --test-scheduled`. El cron empezará a correr cuando esta rama llegue a `main`.

**Pendiente (fases siguientes):**
- El flujo completo (Turnstile real → reserva → email en la bandeja del bar → push al móvil) se prueba en la fase 3 con el formulario en producción.
- El push real desde producción, cuando el panel registre el móvil del dueño (fase 4).

**Si `supabase start` falla al descargar `postgrest:v17.1`:** `supabase link` guarda la versión de PostgREST del remoto en `supabase/.temp/rest-version` y esa imagen no está publicada. Borra ese archivo y el local usará la de la CLI.

## 7. Orden de trabajo

1. ✅ Plan y decisiones.
2. ✅ CLI, `supabase init` y migraciones con sus tests. Commit `10d6a32`.
3. ✅ Edge Functions y keepalive, con sus tests. Commit `6b92a10`.
4. ✅ Prueba de Web Push en Chrome → `@pushforge/builder` elegida.
5. ✅ Pasos manuales (sección 5).
6. ✅ Despliegue en remoto y arreglo de permisos (sección 6).
7. ⏳ Merge a `main` (lo hace Javi). Con eso se activa el cron del keepalive.
