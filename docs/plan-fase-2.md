# Plan · Fase 2 — base de datos y Edge Functions de reservas

> **Estado (29/11/2026):** plan aprobado con las decisiones de abajo.
> **Hecho en local:** migraciones + tests de base de datos (159 pgTAP) + test de concurrencia, todo en verde.
> **Pendiente:** spike de Web Push, Edge Functions, keepalive. **Nada aplicado en remoto.**
> Rama: `fase-2/reservas-backend` (sin commit ni push hasta que lo apruebes).

## Decisiones (Javi, 29/11/2026)

| | Decisión |
|---|---|
| A | `turnos.dias_semana`: sí. |
| B | `cierres` con `fecha_inicio` y `fecha_fin`: sí. |
| C | "Cerrar reservas hoy" = un cierre de hoy (`inicio = fin = hoy`, `turno_id null`): sí. |
| D | Las `pendiente` ocupan plaza; `rechazada` y `cancelada` la liberan. |
| E | **Provisionales** (el dueño los cambia desde el panel; se confirman con él antes de lanzar): Comida 13:00–15:30 y Cena 20:30–23:00, todos los días menos martes, cada 30 min, 40 personas por turno. Antelación mínima 2 h, máxima 30 días, máximo 10 personas por reserva (más → mensaje de llamar/WhatsApp). |
| F | Anti-abuso: máx. **3 solicitudes por teléfono y día** y **10 por IP y hora**. `ip_hash` a null a los **7 días**. |
| G | RGPD: borrado de reservas a los **12 meses**. |
| — | Keepalive diario. |
| — | Turnstile en local y en previews: **claves de prueba oficiales** de Cloudflare, nunca las reales. |

Detalles de cómo se aplican:
- "Hora de fin" de un turno = **última hora a la que se puede reservar** (como dice PRODUCT.md): la comida admite reservas hasta las 15:30 y la cena hasta las 23:00. Si el dueño se refiere a la hora de cierre, se cambia en el panel.
- "Todos los días menos martes": los turnos tienen `dias_semana` = todos y el martes lo cierra `ajustes.dias_cierre = {2}`. Así, si un día se abre el martes, basta con cambiar `dias_cierre`.
- Los turnos provisionales y la fila de ajustes van **en la migración** (en remoto también existirán), no en un seed. Los tests crean sus propios datos.
- "Por teléfono y día" = día natural en Madrid según `created_at` (se reinicia a medianoche de Madrid). Cuentan todas las solicitudes, también las rechazadas y canceladas.
- "Por IP y hora" = ventana móvil de 60 minutos.

---

## 1. Migraciones (hechas, en local)

| Archivo | Qué hace |
|---|---|
| [`supabase/migrations/20261129100000_reservas.sql`](../supabase/migrations/20261129100000_reservas.sql) | Tablas, `CHECK`, índices, datos iniciales, permisos, RLS y las funciones `disponibilidad()` y `crear_reserva()`. |
| [`supabase/migrations/20261129100100_mantenimiento_rgpd.sql`](../supabase/migrations/20261129100100_mantenimiento_rgpd.sql) | `private.mantenimiento_rgpd()` + trabajo diario de `pg_cron` a las 03:30 UTC: `ip_hash` a null a los 7 días y borrado de reservas de hace más de 12 meses. |

Esos archivos son la fuente de verdad del SQL; aquí solo va el resumen.

- Fechas y horas de reserva = hora de pared de Madrid (`fecha date` + `hora time`). Para compararlas con "ahora": `(fecha + hora) at time zone 'Europe/Madrid'`. La base sigue en UTC; la zona va siempre explícita.
- Días de la semana ISO (1 = lunes … 7 = domingo; martes = 2).
- Teléfono en E.164 (`+34604177963`), garantizado por un `CHECK`.
- **Dueño** = usuario autenticado con `app_metadata.rol = 'dueno'` en el JWT (`private.es_dueno()`). `app_metadata` solo se puede cambiar con la service role. Además, el registro de usuarios está desactivado. Aunque alguien consiguiera crearse una cuenta, no vería nada.
- Se quitan todos los permisos por defecto de `anon` y `authenticated`. `authenticated` solo tiene los necesarios, y RLS los limita al dueño. La fila de `ajustes` no se puede borrar ni duplicar.
- `disponibilidad()` y `crear_reserva()` solo las puede ejecutar la `service_role` (las Edge Functions). Las dos aceptan `p_ahora` (por defecto `now()`) solo para los tests; la Edge Function no lo pasa.
- Índice único (fecha, turno, teléfono) entre las activas → evita el doble envío.

## 2. Disponibilidad y aforo (hecho, en local)

El cálculo está entero en SQL (`public.disponibilidad`), así las reglas y la zona horaria están en un solo sitio. Para cada día del rango (como mucho 62 días por llamada):

1. Entre hoy (en Madrid) y hoy + `dias_max_antelacion`.
2. `reservas_abiertas = true`.
3. El día de la semana no está en `dias_cierre`.
4. Turnos `activo` cuyo `dias_semana` incluye ese día.
5. Sin cierre que cubra esa fecha (de todo el día o de ese turno).
6. Horas de `hora_inicio` a `hora_fin`, cada `intervalo_min`.
7. Se quitan las horas que, en hora real de Madrid, caen antes de `ahora + antelacion_min_horas` (tiene en cuenta el cambio de hora).
8. Aforo por turno: se quitan las horas si `max_personas − ocupadas ≤ 0`. Cada hora devuelve `max_personas = min(libres, max_personas_reserva)`.

**Reservas simultáneas:** `crear_reserva()` vuelve a validar todo dentro de una transacción. Toma un `pg_advisory_xact_lock` por (fecha, turno), con eso suma las ocupadas y solo después inserta. Las solicitudes simultáneas para el mismo turno pasan de una en una; las de otros turnos no esperan. **Comprobado:** 20 solicitudes de 4 personas soltadas a la vez contra 40 plazas → exactamente 10 creadas y 40/40 en 3 rondas. Con una copia sin el candado se llega a 80/40, así que el test sí detecta el problema.

Fuera del candado, a propósito: si el dueño confirma desde el panel una reserva rechazada o mete cambios a mano, puede pasarse del aforo. En la fase 4 el panel le avisará.

## 3. Edge Functions (pendiente)

```
supabase/functions/
  _shared/      cors.ts · admin.ts · errores.ts · telefono.ts · turnstile.ts · email.ts · push.ts · fechas.ts
  disponibilidad/index.ts
  crear-reserva/index.ts
  tests/        integración con deno test
```

`verify_jwt = false` en las dos (son públicas). CORS solo para los orígenes del bar.

### `disponibilidad` (GET, sin datos personales)
- `?desde=…&hasta=…` → `{ dias: ["2026-12-02", …], max_personas_reserva: 10 }` (calendario).
- `?fecha=…` → `{ fecha, turnos: [ { id, nombre, horas: [ { hora: "13:00", max_personas: 10 } ] } ] }`.
- `Cache-Control: max-age=15`. Un test comprueba que la respuesta solo tiene esas claves.

### `crear-reserva` (POST)
1. Solo `POST` JSON ≤ 4 KB, CORS y validación del esquema (`zod`).
2. **Turnstile** (`siteverify` con `idempotency_key` y `remoteip`): se exige `success`, `action === "reserva"` y `hostname` permitido. Con las claves de prueba es probable que `hostname` y `action` no traigan los valores reales. Lo compruebo al escribir la función, y si es así, esas dos comprobaciones solo se hacen con la clave real. Si falla → 403 y no se toca la base de datos.
3. Normalizar: teléfono a E.164, textos recortados, `ip_hash` = HMAC-SHA256(IP, `IP_HASH_SECRET`).
4. `rpc('crear_reserva')`. Códigos → HTTP: `sin_plazas`/`ya_existe` 409 · `grupo_grande` y las reglas de calendario 422 · `limite_telefono`/`limite_ip` 429 · `datos_no_validos` 400. Los mensajes al cliente van en español.
5. Avisos en paralelo (`Promise.allSettled`, máximo ~5 s). Un fallo aquí no hace fallar la reserva:
   - Email con Resend (respaldo obligatorio): de `onboarding@resend.dev` al email del bar, con `Idempotency-Key` = id de la reserva, datos escapados, enlaces `tel:`/`wa.me` y al panel, y un reintento si falla.
   - Web Push a todas las suscripciones, con TTL 24 h y urgencia alta. Si responde 404/410, se borra esa suscripción.
6. `201 { ok: true, id }`.

### Web Push: spike antes de elegir
Candidatas, en este orden: `npm:@pushforge/builder` (Web Crypto, sin dependencias) → `jsr:@negrel/webpush` (Deno nativa, sin cambios desde 2024) → `npm:web-push` (usa `crypto.createECDH`, que puede fallar en el runtime). La prueba se hace con una función temporal en `supabase functions serve` y una página HTML en `localhost` con un service worker, enviando a Chrome (FCM) y a Firefox (Mozilla). Para darla por buena: respuesta 201, notificación bien descifrada, el 410 se detecta y no hay errores de "Not implemented". Apple se prueba en la fase 4 desde la PWA instalada en el iPhone, y se repite un envío real tras el deploy en remoto.

### Keepalive
`worker/index.ts` → `scheduled()` hace `GET {SUPABASE_URL}/functions/v1/disponibilidad?fecha=<hoy>`, con un cron diario `0 7 * * *` en `wrangler.jsonc`. `SUPABASE_URL` va como `vars` del Worker.

## 4. Anti-abuso (hecho en SQL)

1. Turnstile (bots): sin token válido no se llega a la base de datos.
2. Teléfono: máx. 3 solicitudes por día natural de Madrid.
3. IP (`ip_hash`): máx. 10 en 60 minutos. Se borra a los 7 días.
4. Doble envío: índice único → `ya_existe`.
5. Tamaños: cuerpo ≤ 4 KB, `CHECK` de longitudes.

## 5. Secretos y pasos manuales

| Valor | Dónde | ¿Secreto? |
|---|---|---|
| `TURNSTILE_SECRET_KEY` | `supabase secrets set` (en local, la de prueba en `supabase/functions/.env`) | Sí |
| `RESEND_API_KEY` | `supabase secrets set` | Sí |
| `VAPID_PRIVATE_KEY` | `supabase secrets set` | Sí |
| `IP_HASH_SECRET` | `supabase secrets set` | Sí |
| `VAPID_PUBLIC_KEY`, `VAPID_SUBJECT` | `supabase secrets set` (+ frontend en la fase 4) | No |
| `ALLOWED_ORIGINS`, `ALLOWED_HOSTNAMES`, `SITE_URL`, `EMAIL_AVISOS` | `supabase secrets set` | No |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Las inyecta Supabase | — |
| Site key de Turnstile | Frontend: la de prueba en local y previews, la real solo en producción | No |

**Claves de prueba de Turnstile** (públicas, de la documentación de Cloudflare). Site key que siempre pasa: `1x00000000000000000000AA`. Secretos: `1x0000000000000000000000000000000AA` (siempre pasa), `2x0000000000000000000000000000000AA` (siempre falla), `3x0000000000000000000000000000000AA` (token ya usado).

> ⚠️ **Decisión pendiente (para la fase 3):** un token de la site key de prueba solo lo acepta un secreto de prueba. Si las previews usan la site key de prueba contra el Supabase **remoto** (que tendrá el secreto real), `crear-reserva` devolverá 403 desde las previews. Hay tres opciones:
> - (a) En las previews se prueba el formulario hasta el envío, y el flujo completo se prueba en la URL de producción antes de lanzar (sigue con `noindex`).
> - (b) Un segundo proyecto Supabase Free como staging, con el secreto de prueba.
> - (c) Que las previews apunten al Supabase local.
>
> Mi recomendación es (a). En ningún caso pondría el secreto de prueba en el proyecto de producción.

Pasos manuales:
1. ~~Docker Desktop~~ ✅ hecho.
2. Deno (opcional, para los tests de las funciones): `winget install DenoLand.Deno`.
3. **Login de la CLI con la cuenta del bar** (solo hace falta para el remoto): en el navegador, entra en Supabase con `barextremadura.monesterio@gmail.com` (ventana privada si tienes abierta tu cuenta personal) → `npx supabase login` → `npx supabase projects list` tiene que mostrar **solo** `bar-extremadura`. Pásame el *Reference ID* (no es secreto).
4. Auth (panel de Supabase): desactivar "Allow new users to sign up" y crear el usuario del dueño (la contraseña no me la pases). El SQL que le pone `rol = 'dueno'` lo preparo yo.
5. Turnstile (Cloudflare, cuenta del bar): widget "Reservas", modo Managed, hostname de producción. Site key (pública) y secret (no me la pases).
6. Resend (cuenta del bar): comprobar que el email de la cuenta es el del bar → API key con permiso "Sending access".
7. VAPID: `npx web-push generate-vapid-keys --json` (o el formato que pida la librería elegida; te aviso tras el spike).
8. `IP_HASH_SECRET` en PowerShell: `[Convert]::ToBase64String((1..32 | % { [byte](Get-Random -Max 256) }))`
9. Meter los secretos tú: `npx supabase secrets set …`, y comprobar con `npx supabase secrets list`.

## 6. Pruebas en local

```bash
npm run db:start           # Supabase local (Docker)
npm run db:reset           # rehace la base desde las migraciones
npm run db:test            # 159 tests pgTAP
npm run test:concurrencia  # 20 a la vez contra el mismo turno
```

### Ya probado ✅ (29/11/2026)
- **RLS (53 tests):** el anónimo no lee, inserta, cambia ni borra nada en las 5 tablas ni llama a las funciones. Un autenticado que no es el dueño no ve nada y no cambia nada. El dueño puede todo, no puede borrar ni duplicar la fila de ajustes y solo ve sus dispositivos push. La `service_role` sí llama a las funciones. `disponibilidad()` solo devuelve fecha, turno, hora y plazas.
- **Por HTTP** con la clave publishable: las 5 tablas → 401 (`42501`); RPC `disponibilidad`/`crear_reserva` → 401; `mantenimiento_rgpd` no está expuesta (404); registro de usuarios → `signup_disabled`.
- **Disponibilidad (47 tests):**
  - horas generadas (incluido un intervalo que no encaja con el fin);
  - martes y otros días de cierre; rango de 30 días; rangos no válidos; `reservas_abiertas`;
  - turno inactivo y `dias_semana`; cierres de día, de turno, de vacaciones y "cerrar hoy";
  - antelación mínima (11:00 / 11:01 / 12:55 / 13:31); medianoche en Madrid frente a UTC;
  - cambios de hora de marzo y octubre (con UTC+1 fijo fallaría);
  - aforo 38/40 → 2 plazas, 40/40 → desaparece; las rechazadas y canceladas no cuentan; tope de personas por reserva.
- **crear_reserva (52 tests):**
  - caso normal (datos limpios, `pendiente`, `created_at`);
  - cada código de error del calendario y de las horas;
  - aforo hasta 40 exactas, y una rechazada o cancelada libera sus plazas;
  - `ya_existe`;
  - límite por teléfono (la 4.ª del día falla, también si hay rechazadas; vuelve a poder tras la medianoche de Madrid);
  - límite por IP (la 11.ª en la hora falla; otra IP sí; vuelve a poder pasada la hora);
  - datos no válidos (teléfono sin E.164, email, nombre, comentario de 501 caracteres, privacidad sin aceptar, `ip_hash` raro).
- **RGPD (7 tests):** IP de 7 días y 1 minuto → borrada; la de casi 7 días se queda; reserva de hace 12 meses y 1 día → borrada; la de 12 meses justos se queda; el trabajo de `pg_cron` está programado.
- **Concurrencia:** ver la sección 2.
- **Los tests detectan fallos:** al darle `SELECT` en `reservas` al anónimo, el test "anon no lee reservas" falla. Al quitar el candado, el test de concurrencia ve 80/40.

### Pendiente (con las Edge Functions)
- Turnstile con las claves de prueba (pasa, falla, token ya usado), sin token, método, JSON roto, cuerpo grande, CORS.
- Normalización de teléfonos (`604177963`, `604 17 79 63`, `+34…`, `0034…`, extranjeros, basura).
- Forma exacta de la respuesta de `disponibilidad`.
- Avisos: sin `RESEND_API_KEY` solo se registra y la reserva se crea igual; un envío real a la bandeja del bar; push real a Chrome; suscripción caducada (410) → se borra; comentario con `<script>` → llega escapado; textos en hora de Madrid.

### En remoto (cada paso con tu OK)
1. `npx supabase link --project-ref <ref>` → `npx supabase db push --dry-run` → te enseño qué se aplica.
2. `npx supabase db push`.
3. Secretos (los metes tú) → `npx supabase functions deploy disponibilidad crear-reserva`.
4. Pruebas de humo: `disponibilidad` responde; `crear-reserva` con un token falso → 403; las tablas cerradas con la clave publishable; el advisor de seguridad sin avisos.

## 7. Orden de trabajo

1. ✅ Plan aprobado y decisiones.
2. ✅ CLI (`supabase@3.4.0` como dependencia de desarrollo), `supabase init` (`config.jsonc`: `project_id`, registro desactivado, sin seed).
3. ✅ Migraciones + tests pgTAP + concurrencia, en local.
4. ⏳ Spike de Web Push → te digo qué librería.
5. ⏳ Edge Functions + tests de integración.
6. ⏳ Keepalive en el Worker.
7. ✅ PRODUCT.md, AGENTS.md y README actualizados con lo decidido (se volverán a tocar con las funciones).
8. ⏳ Revisas el diff → commit. Después, con tu OK: pasos manuales 3–9 y despliegue en remoto.
