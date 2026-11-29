# Plan · Fase 2 — base de datos y Edge Functions de reservas

> **Estado (29/11/2026):**
> - ✅ Migraciones y tests de base de datos (159 pgTAP + concurrencia). Commit `10d6a32`, subido.
> - ✅ Edge Functions `disponibilidad` y `crear-reserva` en local, con 10 tests unitarios, 36 de integración y 2 escenarios de Turnstile rechazado.
> - ✅ Keepalive diario en el Worker (probado en local con `wrangler dev --test-scheduled`).
> - ✅ Web Push: **`@pushforge/builder` elegida**. Probada desde el runtime de Supabase hasta Chrome: 201, notificación recibida, y 410 al darse de baja. Firefox no se ha probado (Javi no lo usa); el iPhone, en la fase 4.
> - **Nada aplicado en remoto.**
>
> Datos: producción = `https://bar-extremadura.barextremadura-monesterio.workers.dev`; el dueño entra al panel con `barextremadura.monesterio@gmail.com`.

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

## 6. Plan para el remoto (cada paso con tu OK)

1. `npx supabase link --project-ref <ref>`. Te pedirá la contraseña de la base de datos; la escribes tú. Compruebo que el Postgres remoto es la versión 17, como en local.
2. `npx supabase migration list` y **`npx supabase db push --dry-run`** → te enseño exactamente qué se va a aplicar (las 2 migraciones) y paro.
3. Con tu OK: `npx supabase db push`.
4. Comprobaciones en remoto:
   - el advisor de seguridad de Supabase, sin avisos;
   - el trabajo `mantenimiento-rgpd` está en `cron.job`;
   - con la clave publishable, las 5 tablas y las 2 funciones RPC → 401.
5. Marcar al dueño: te paso el SQL y lo ejecutas tú en el SQL Editor, o lo ejecuto yo con tu OK:
   `update auth.users set raw_app_meta_data = raw_app_meta_data || '{"rol":"dueno"}' where email = 'barextremadura.monesterio@gmail.com';`
6. Tú metes los secretos (paso manual 7).
7. Con tu OK: `npx supabase functions deploy disponibilidad crear-reserva`.
8. Pruebas de humo contra el remoto:
   - `disponibilidad?fecha=<sábado>` → las horas provisionales;
   - `crear-reserva` con el token de prueba → **403** (el secreto real rechaza los tokens de prueba: confirma que en producción no se aceptan);
   - en los logs, de qué cabecera sale la IP (`ip_fuente`);
   - las cabeceras CORS con el origen de producción y con uno ajeno;
   - un push real desde la función desplegada.
9. Pongo `SUPABASE_URL` en `wrangler.jsonc` (keepalive), en esta rama.
10. El flujo completo (Turnstile real → reserva → email en la bandeja del bar → push en tu móvil) se prueba en la fase 3 con el formulario en producción.

## 7. Orden de trabajo

1. ✅ Plan y decisiones.
2. ✅ CLI, `supabase init` y migraciones con sus tests. Commit `10d6a32`.
3. ✅ Edge Functions y keepalive, con sus tests.
4. ✅ Prueba de Web Push en Chrome → `@pushforge/builder` elegida.
5. ✅ Spike borrado → commit.
6. ⏳ Pasos manuales (sección 5) y despliegue en remoto (sección 6), cada paso con tu OK.
