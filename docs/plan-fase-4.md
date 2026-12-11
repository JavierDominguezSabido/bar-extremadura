# Plan · Fase 4 — panel del dueño (`/panel`)

> **Estado (29/11/2026):** plan **aprobado por Javi** con cambios (reservas por teléfono, editar reservas, `probar-aviso` solo para el dueño y limpieza de las reservas PRUEBA). Rama `fase-4/panel`, creada desde `main` (`f4ed5fd`).
> - ✅ Migración [`20261129150000_panel.sql`](../supabase/migrations/20261129150000_panel.sql) y sus tests (commit `fbe7d04`, subido a la rama). Nada aplicado en remoto.
> - ✅ Edge Functions (`reserva_id` en el push y `probar-aviso`), el panel entero (login, reservas, ajustes, avisos, contraseña nueva) y la PWA (manifest, iconos, `sw.js`, `_headers`).
>   - Tests: `db:test` 409/409, `test:concurrencia` 6 rondas, `test:realtime`, `test:panel` 14, `test:funciones:unidad` 10 y `test:funciones` 44.
>   - Probado a mano en el navegador (sección 6.2).
> - ✅ Remoto (6.3) aplicado el 29/11. Variables de build: ya no hacen falta (el build de Cloudflare usa los valores públicos de `PRODUCCION` en `src/lib/env-publico.ts`; la preview de esta rama fallaba por eso).
> - ✅ Fusionada en `main` en 12/2026 junto con la web pública y el formulario (Javi autorizó hacerlo sin esperar).
> - ✅ Prueba en el móvil (6.4) hecha por Javi el 11/12/2026 en producción, con una reserva real desde la web (email + push): "todo funciona correctamente".
> - ✅ Limpieza (11/12/2026, con el OK de Javi): borradas las 3 reservas de prueba ("PRUEBA tiempo real", "prueba", "Prueba"); no había suscripciones de preview. Comprobado: 0 y 0.

Punto de partida (fase 2, ya en producción):
- `authenticated` tiene CRUD en `turnos`, `cierres`, `reservas` y `push_suscripciones`, y SELECT/UPDATE en `ajustes`. La RLS lo limita al dueño (`private.es_dueno()` = `app_metadata.rol = 'dueno'`). `anon` no tiene nada.
- El push de `crear-reserva` ya manda `{ title, body, url: SITE_URL/panel/?fecha=…, tag: reserva-<id> }`.
- Ya existen `normalizarTelefono()` (E.164) y `formato.ts` (fechas en español, `hoyEnMadrid()`), los dos puros, en `supabase/functions/_shared/`.
- Producción: `https://bar-extremadura.barextremadura-monesterio.workers.dev`. Proyecto de Supabase `woiizgaiihfbgdgjtwsi`. Clave VAPID pública en `docs/plan-fase-2.md`.

---

## 0. Decisiones (aprobadas por Javi el 29/11/2026; ✏️ = cambiada por él)

| | Propuesta | Por qué |
|---|---|---|
| **D1** ✏️ | **Realtime + recarga de respaldo** (sección 3.3). Al implementarlo se cambia Postgres Changes por **Broadcast en un canal privado** (solo el dueño), porque con Postgres Changes a `anon` le llegaba un aviso vacío por cada cambio. | Instantáneo con el panel abierto. La recarga cubre lo que Realtime no puede (móvil en segundo plano). No abre nada a `anon` y no le cuenta ni cuándo hay movimiento. |
| **D2** | **Estados con reglas en la base de datos**: `pendiente → confirmada / rechazada / cancelada` y `confirmada → cancelada`. Y además **"Recuperar"** (`rechazada / cancelada → confirmada`) solo si hay plazas. | Durante el servicio es muy fácil pulsar "Rechazar" sin querer. Sin "Recuperar", ese error no tiene arreglo desde el panel. |
| **D3** | **Cancelar** no abre WhatsApp directamente: sale una hoja con **"Cancelar y avisar por WhatsApp"** o **"Cancelar sin avisar"** (por si la cancelación la pidió el propio cliente). Confirmar y Rechazar sí abren WhatsApp siempre. | Si el cliente llama para cancelar, no tiene sentido mandarle un mensaje. |
| **D4** ✏️ | **Cambiado por Javi:** el dueño **crea** reservas desde el panel (las que le llegan por teléfono o WhatsApp, `origen = 'telefono'`, ya confirmadas) y **edita** fecha, hora, turno, personas y comentario. Con dos funciones SQL (`security definer`, solo el dueño) y el mismo candado de aforo que `crear_reserva()`. Si el turno está lleno, el panel avisa y deja **forzar**. Borrar sigue prohibido (para eso está cancelar). Con la tabla, el dueño solo puede hacer `SELECT` y `UPDATE (estado)`. | Las reservas por teléfono también ocupan sitio y tienen que contar en el aforo. Con funciones en vez de `INSERT`/`UPDATE` libres, las reglas están en un solo sitio. |
| **D5** | Validaciones nuevas en la base de datos: turnos activos que no se solapen el mismo día, horario que cuadre con el intervalo, y que no se puedan cerrar los 7 días de la semana. | Son "datos imposibles" que hoy la base de datos acepta (sección 2). |
| **D6** | "Cerrar reservas hoy" para **todo el día** y también **por turno** ("cerrar solo la cena de hoy"). | Lo habitual: la comida está llena y la cena no. Usa la misma tabla `cierres`. |
| **D7** | El "hoy" del panel cambia a las **04:00** de Madrid, no a las 00:00. | A las 00:30, recogiendo después de la cena, el dueño tiene que seguir viendo las reservas de esa noche. |
| **D8** | `trailingSlash: true` en `next.config.ts` (URLs `/panel/`, `/panel/ajustes/`). | El service worker en `/panel/sw.js` solo controla las URLs que empiezan por `/panel/`. Ahora la página se sirve en `/panel`, sin barra, y quedaría fuera (sección 4.1). |
| **D9** | "¿Has olvidado la contraseña?" desde el panel (email de Supabase Auth). | Sin esto, si el dueño la olvida, la tiene que cambiar Javi desde el dashboard. Hay que configurar a mano las URLs de Auth y la plantilla en español (sección 7). |
| **D10** ✏️ | Edge Function nueva **`probar-aviso`**: manda un push de prueba a los dispositivos del dueño. **Solo el dueño autenticado** (se valida el JWT y `rol = 'dueno'`): sin token o con un token no válido → 401; otro usuario → 403. Con tests. | Es la única forma de probar el push en el iPhone sin el formulario (fase 3). **Se queda después de la fase** porque la usa el botón "Enviar aviso de prueba" de la pantalla Avisos (sirve para comprobar los avisos al cambiar de móvil). Si Javi prefiere quitar el botón, se borra la función al terminar. |
| **D11** ✏️ | La URL de Supabase, la clave publishable y la clave VAPID pública van en las **variables de build de Cloudflare**, no en el repo (ningún `.env*` se sube). `next.config.ts` comprueba en cada build que solo estén las permitidas y con su forma (`src/lib/env-publico.ts`): si no, el build falla. | Javi pidió la opción más segura frente a un secreto metido por error. En el repo, un secreto se publica en GitHub con el `git push`, antes de que nada lo pueda parar. En Cloudflare, el build falla antes de publicar nada (y lo que no empieza por `NEXT_PUBLIC_` nunca llega al JavaScript). |
| **D12** ✏️ | Para probarlo en el móvil, **reservas de prueba en producción** con el nombre "PRUEBA …" y tu teléfono. Al terminar se borran **todas**, y se comprueba con una consulta que no queda ninguna (sección 6.4). | En el plan Free no hay branching: **las previews usan la base de datos de producción** (sección 6.3). |
| **D13** | Los textos de WhatsApp, fijos en el código en esta fase (sección 3.2). | Que el dueño los pueda editar desde Ajustes se puede añadir después si lo pide. |
| **D14** | Cómo se aplican las reglas a las reservas del dueño (por teléfono y al editar): **no** se aplican los días de cierre, los cierres, "reservas online cerradas", la antelación ni el máximo por reserva (son reglas de la web). **Sí** se exige un turno activo que funcione ese día, una hora dentro del turno (sin tener que cuadrar con el intervalo: 14:10 vale), una fecha de hoy a un año como mucho, y como máximo 100 personas. "Recuperar" sigue sin poder forzar. | El dueño puede aceptar por teléfono una reserva aunque la web esté cerrada ese día. Lo que no tiene sentido (ayer, un turno que no existe) se rechaza. Si quiere recuperar una reserva sin plazas, puede subir el aforo o volver a apuntarla como reserva nueva forzando. |

---

## 1. Login y sesión (requisito 1)

- `@supabase/supabase-js` (versión exacta fijada en `package.json`; hoy la última es la 2.119.2) desde el cliente. La web sigue siendo 100 % estática: el HTML de `/panel/` no lleva ningún dato.
- `createClient(URL, PUBLISHABLE_KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "bar-extremadura-panel" } })`. La sesión se guarda en `localStorage` y el refresh token se renueva solo. En Supabase no caduca por defecto, así que el dueño no tendría que volver a entrar.
- Login con **email + contraseña** (`signInWithPassword`). Inputs grandes con `autocomplete="username"` y `"current-password"` para que el gestor de contraseñas del móvil los rellene. El registro ya está desactivado en Supabase.
- **Puerta del panel** (`<PanelShell>`, componente de cliente en `src/app/panel/layout.tsx`):
  1. Mientras carga, pantalla en blanco con "Cargando…".
  2. Sin sesión: formulario de login.
  3. Con sesión: `getUser()` (lo valida el servidor de Auth) y se comprueba `app_metadata.rol === "dueno"`. Si no es el dueño: "Esta cuenta no tiene acceso al panel", `signOut()` y no se pide ningún dato.
  4. Si es el dueño, se muestra el panel.
  - La seguridad de verdad está en la RLS: aunque alguien se saltara la puerta, sin el rol las consultas devuelven vacío (está probado en `01_rls.test.sql`).
- **iPhone:** la app instalada en la pantalla de inicio tiene un almacenamiento distinto del de Safari, así que hay que entrar una vez dentro de la app. Las apps de la pantalla de inicio no tienen el límite de 7 días que Safari aplica a las webs. Las instrucciones de instalación lo avisan.
- "Cerrar sesión", en Ajustes (y al cerrar sesión también se borra la suscripción push de ese móvil).
- (D9) "¿Has olvidado la contraseña?" → `resetPasswordForEmail(email, { redirectTo: <origen>/panel/restablecer/ })` → página `/panel/restablecer/` con la nueva contraseña (`updateUser`).
- El panel siempre lleva `robots: noindex, nofollow`, también después del lanzamiento.

## 2. Base de datos: migración nueva (requisitos 3 y 6) ✅ en local

Archivo: [`supabase/migrations/20261129150000_panel.sql`](../supabase/migrations/20261129150000_panel.sql). Aplicado solo en local (`db reset`).

| | Qué hace |
|---|---|
| **Origen** | Columna nueva `reservas.origen` (`'web'` o `'telefono'`, por defecto `'web'`). La privacidad pasa a `check (acepta_privacidad or origen = 'telefono')`: las de teléfono guardan `false`, porque el cliente no ha marcado ninguna casilla y no se inventa que sí. |
| **Permisos** | `authenticated` en `reservas`: `SELECT` + `UPDATE (estado)`, y nada más (sin `INSERT`, `DELETE` ni `UPDATE` de otras columnas). Los demás permisos, igual. A `anon` no se le da nada. |
| **`crear_reserva_manual(fecha, hora, turno_id, personas, nombre, telefono, email?, comentario?, forzar?)`** | `security definer`. Si no es el dueño, `42501 solo_dueno`. Valida según D14, comprueba el aforo con el candado, entra **confirmada** con `origen = 'telefono'` y sin `ip_hash`. Sin Turnstile ni límites anti-abuso. El teléfono llega ya en E.164 (lo normaliza el panel con `normalizarTelefono()`). |
| **`editar_reserva(id, fecha, hora, turno_id, personas, comentario, forzar?)`** | `security definer`, solo el dueño. Bloquea la fila (`for update`). Solo se pueden editar las pendientes y confirmadas que no son de un día pasado (si no, `no_editable` o `no_existe`). Si cambian la fecha, la hora o el turno, se validan como en D14. Si cambia el día o el turno, o **suben** las personas, se comprueba el aforo **sin contar la propia reserva**. Si solo bajan las personas o cambia el comentario, no se comprueba (un turno que ya estaba lleno no bloquea un cambio que no lo empeora). No toca el estado, el origen ni los datos del cliente. |
| **Aforo** | `private.comprobar_aforo()`: el **mismo** `pg_advisory_xact_lock('reserva:<fecha>:<turno>')` que `crear_reserva()`. Lo usan las dos funciones y "Recuperar". Si no caben, lanza `sin_plazas` con `DETAIL = {"ocupadas": 36, "max_personas": 40}`, para que el panel pueda decir "Quedaría en 42 de 40. ¿Guardar igualmente?" y repetir con `forzar = true`. |
| **Estados** | Trigger `reservas_cambio_estado`: `pendiente → confirmada/rechazada/cancelada`, `confirmada → cancelada` y `rechazada/cancelada → confirmada` ("Recuperar", con aforo y sin forzar). Cualquier otro cambio → `cambio_no_permitido`. |
| **Turnos** | Check `turnos_intervalo_cuadra` (el horario cuadra con el intervalo, sin segundos) + trigger `turnos_sin_solape` (dos turnos activos que comparten día no se solapan ni se tocan). |
| **Ajustes y cierres** | Check `ajustes_algun_dia_abierto` (no se pueden cerrar los 7 días) + índice único `cierres_sin_duplicados`. |
| **Anti-abuso** | `crear_reserva()` (la de la web) se reemplaza con un solo cambio: en el límite de 3 solicitudes por teléfono y día solo cuentan las de la web. Si no, un cliente al que el dueño ya le ha apuntado 3 reservas por teléfono no podría pedir por la web. |
| **Tiempo real** | Trigger `reservas_avisar_panel` → Broadcast en el canal **privado** `panel:reservas` (sin datos personales), más la única política de `realtime.messages`: solo el dueño lee ese canal. `reservas` **no** se mete en la publicación de Postgres Changes (3.3). |

Códigos de error que traduce el panel: `solo_dueno`, `sin_plazas` (+ DETAIL), `ya_existe`, `datos_no_validos`, `turno_no_valido`, `dia_sin_turno`, `hora_no_valida`, `fecha_pasada`, `demasiado_lejos`, `no_existe`, `no_editable`, `cambio_no_permitido`, `turnos_solapados`, más `23505` (duplicado al recuperar o en cierres) y `23514` (checks).

**Lo que se queda en avisos del panel (no en la base de datos), porque no es imposible, solo raro:**
- Cambiar un turno (horas, días, aforo) o cerrar un día cuando ya hay reservas futuras que quedan fuera. Se guarda, pero antes se avisa: "Hay 3 reservas que quedan fuera; no se anulan solas: revísalas" (con la lista).
- Ningún turno activo, o `max_personas_reserva` mayor que el aforo de todos los turnos.
- Borrar un turno que tiene reservas: la FK `on delete restrict` lo impide. El panel ofrece "Desactivar" y solo deja "Borrar" si no tiene reservas.

**Antes del `db push --remote`** (con el OK de Javi): comprobar en producción (solo lectura) que no hay cierres duplicados ni turnos que incumplan las restricciones nuevas. Ahora mismo solo están los dos provisionales, que sí cumplen (150 min % 30 = 0 y no se solapan).

### Tests de base de datos ✅ (en local)
- **Nuevo [`06_panel.test.sql`](../supabase/tests/database/06_panel.test.sql)** (168 comprobaciones, con fechas relativas a hoy porque las funciones del dueño usan `now()`):
  - **anon:** sin `SELECT`, `INSERT` ni `UPDATE` en ninguna columna de `reservas`; sin `EXECUTE` en las funciones nuevas ni en las de `private`; sin acceso al esquema `private`. Y en la práctica, 42501 al crear, editar, cambiar estados o leer.
  - **No-dueño:** `solo_dueno` al crear y al editar (también con `rol` puesto en `user_metadata`, que el usuario sí puede escribir); 0 filas al cambiar estados; no ha creado nada.
  - **Dueño:** 42501 en `UPDATE` directo de personas u origen y en `DELETE`.
  - **Estados:** las 6 transiciones permitidas pasan, las 7 prohibidas no. "Recuperar" sin plazas → `sin_plazas`; con plazas → 40/40; con el teléfono ya activo en ese turno → 23505.
  - **Reserva manual:** sale confirmada, con origen teléfono, sin privacidad ni IP y con los datos limpios. Se puede en martes, en un día con cierre, con las reservas online cerradas, con más de 10 personas, hoy sin antelación, a las 14:10 y a 366 días. No se puede: ayer, a 367 días, fuera del turno, con segundos, en un turno que no existe o está desactivado, en un día que el turno no funciona, 0 o 101 personas, teléfono sin E.164, nombre de una letra, duplicado. Aforo: 36 + 6 → `sin_plazas` con el DETAIL correcto; forzando → 42/40, y la web deja de ofrecer horas de ese turno.
  - **Editar:** comentario (sin tocar el estado, el origen ni el cliente); hora + subir personas; `sin_plazas` sin contar la propia reserva; forzar; bajar personas por encima del aforo sin forzar; cambiar de turno y volver (`sin_plazas`); hora fuera, ayer, a más de un año, duplicado, 0 personas, comentario de 501 caracteres, reserva inexistente, cancelada, rechazada o de un día pasado. En un turno desactivado se puede cambiar el comentario, pero no la hora.
  - **Turnos, ajustes y cierres:** intervalo que no cuadra (al crear y al editar), solapes (al crear, al compartir día, al activar y al editar horas), los 7 días cerrados (también desordenados o repetidos), cierres duplicados (todo el día y por turno).
  - **Origen:** una de la web sin privacidad no se puede guardar; un origen inventado tampoco. Con 3 reservas por teléfono hoy, el mismo cliente aún puede pedir por la web.
  - **Tiempo real:**
    - la publicación de Postgres Changes está vacía;
    - cada cambio (también los del dueño con su rol) deja un aviso broadcast privado con solo `id, reserva_id, cambio, fecha, fecha_anterior`;
    - cambiar solo `ip_hash` no avisa, y una reserva nueva deja exactamente uno;
    - en `realtime.messages` hay solo la política de lectura del dueño;
    - `anon` y el no-dueño no leen el canal, y nadie (ni el dueño) puede insertar avisos falsos;
    - el dueño no lee otros canales.
- **Actualizados:**
  - `01_rls`: el dueño ya no puede `INSERT`, `DELETE` ni `UPDATE` de los datos (42501); el no-dueño, `DELETE` → 42501.
  - `02_disponibilidad`: el caso del intervalo de 20 min pasa a 13:00–15:20, porque 13:00–15:30 cada 20 ya no se puede guardar.
  - `05_permisos`: permisos exactos de `authenticated` en `reservas`, columna por columna, y de las funciones nuevas (solo `authenticated`; ni `anon`, ni `service_role`, ni PUBLIC).
- **`test:concurrencia`** (6 rondas, todas pasan):
  1. Web 20 × 4 → 10 (×3).
  2. Control sin candado → 80/40.
  3. Por teléfono 20 × 4 → 10.
  4. **10 por la web + 10 por teléfono a la vez → 40 justas.**
  5. **Recuperar** 10 × 4 con 32/40 → 2.
  6. **Editar** 10 reservas de 2 → 6 a la vez → 5.
- **Nuevo `npm run test:realtime`** ([`scripts/test-realtime.mjs`](../scripts/test-realtime.mjs), supabase-js contra el stack local):
  - Ver 3.3: el dueño recibe los 4 avisos del canal privado; `anon` (por el canal privado, uno público con el mismo nombre o Postgres Changes) y el no-dueño, **0**.
- Dependencia nueva: `@supabase/supabase-js` **2.119.0** (versión exacta; la 2.119.2 tiene menos de dos semanas).

## 3. Reservas (requisito 2)

### 3.1 Pantalla
- **Cabecera fija:** `◀  Hoy · sáb 5 dic  ▶`, botón "Hoy" y selector de fecha. Si el día está cerrado: banda "Hoy no se aceptan reservas online" con el motivo.
- **Interruptor "Cerrar reservas hoy"** (D6) arriba del todo, con una confirmación. Debajo, "Cerrar solo: Comida / Cena".
  - Cerrar = `insert` en `cierres` (`hoy, hoy, turno_id | null, "Cerrado desde el panel"`).
  - Reabrir = `delete` de ese cierre de un solo día.
  - Si hoy cae dentro de un cierre de varios días (vacaciones), se muestra "Cerrado por: Vacaciones (hasta el 10 dic)" y se edita desde Ajustes.
- **Orden:**
  1. **Pendientes** (de ese día, por hora), con fondo destacado y la etiqueta "PENDIENTE" escrita, no solo con color.
  2. **Confirmadas**, agrupadas por turno con su total: "Comida · 18 de 40 personas".
  3. **Rechazadas y canceladas**, plegadas: "Ver anuladas (2)".
- **Aviso "Hay 2 pendientes en otros días → Ver"**, para que una solicitud de la semana que viene no se pierda por estar mirando hoy.
- **Tarjeta:** hora y personas en grande, nombre, teléfono, comentario (si hay, destacado: alergias, trona) y "recibida hace 12 min".
  - Botones (≥ 56 px de alto):
    - Pendiente: **Confirmar** (principal, a todo el ancho), **Rechazar**, **Llamar** (`tel:`) y WhatsApp sin texto.
    - Confirmada: **Cancelar**, Llamar y WhatsApp.
    - Anulada: **Recuperar** (D2).
  - Rechazar, Cancelar y Recuperar piden una segunda pulsación (hoja inferior). Confirmar es un toque.
- **Días pasados:** solo lectura.
- **"+ Nueva reserva"** (botón fijo, D4): hoja con día (por defecto, el que se está viendo), turno, hora (las del turno en botones, y "otra hora" para escribirla), personas, nombre, teléfono, email y comentario.
  - El teléfono se normaliza con `normalizarTelefono()` antes de llamar a `crear_reserva_manual()`.
  - Si devuelve `sin_plazas`: "La comida quedaría en 42 de 40 personas. ¿Guardarla igualmente?" → **Guardar igualmente** (repite con `forzar = true`) o Volver.
  - No se abre WhatsApp (el cliente acaba de hablar con el dueño), pero en la tarjeta queda el botón por si quiere mandar la confirmación por escrito.
  - Las reservas por teléfono llevan la etiqueta "Teléfono".
- **"Editar"** en las pendientes y confirmadas de hoy en adelante: la misma hoja, con fecha, turno, hora, personas y comentario (el nombre y el teléfono no se editan). Con el mismo aviso de `sin_plazas` y "Guardar igualmente". Si cambia el día o la hora de una reserva confirmada, al guardar se ofrece "Avisar por WhatsApp del cambio".
- **Enlace directo:** `/panel/?fecha=2026-12-05&reserva=<uuid>` abre ese día, baja hasta la tarjeta y la resalta. Si la reserva no es de ese día, se busca por id.

### 3.2 Cambiar el estado y abrir WhatsApp
1. `update reservas set estado = :nuevo where id = :id and estado = :actual`, con `returning`. El filtro por el estado actual evita pisar un cambio hecho desde otro dispositivo: si vuelven 0 filas, sale "Esta reserva ya ha cambiado" y se recarga.
2. **Solo si se guarda bien**, se abre WhatsApp (nunca se avisa al cliente de algo que no ha quedado guardado):
   - se intenta abrir solo (`location.href = wa.me/...`);
   - y en la hoja queda un botón grande **"Enviar WhatsApp a Ana"** (un `<a>`), por si el navegador bloquea la apertura automática después de una operación asíncrona (pasa en iOS). En el móvil se comprueba qué ocurre de verdad (sección 6.4).
3. Teléfono: `normalizarTelefono()` (el de la Edge Function: un solo código para los dos sitios) → E.164 (`604177963` → `+34604177963`) → `https://wa.me/34604177963?text=<encodeURIComponent(texto)>`. Si el teléfono no fuera válido, no sale el botón de WhatsApp, solo el de llamar.
4. Errores: sin conexión → "No se ha guardado: no hay conexión". `cambio_no_permitido`, `sin_plazas` y `ya_existe` → un texto claro para cada uno.

**Textos (D13)** (fecha con `fechaLarga()`, sin el año si es del año en curso):
- **Confirmar:** "Hola, Ana. Te confirmamos la reserva en Bar Extremadura para el sábado 5 de diciembre a las 14:00, 4 personas. Si al final no podéis venir, avísanos por aquí, por favor. ¡Hasta pronto!"
- **Rechazar:** "Hola, Ana. Lo sentimos mucho, pero no nos queda sitio para el sábado 5 de diciembre a las 14:00 (4 personas). Si te viene bien otra hora u otro día, dínoslo por aquí y lo miramos."
- **Cancelar (avisando):** "Hola, Ana. Te escribimos del Bar Extremadura: tenemos que anular tu reserva del sábado 5 de diciembre a las 14:00. Disculpa las molestias. Si quieres, te buscamos otro hueco."
- **Recuperar:** el mismo texto que Confirmar.

### 3.3 Que la lista se actualice sola → **Realtime + recarga de respaldo** (D1)

> ✏️ **Cambio respecto al plan aprobado (29/11/2026):** iba a ser Postgres Changes, pero al probarlo en local **a `anon` le llegaba un aviso por cada cambio** de `reservas`. El aviso no llevaba datos (solo `errors: ["Error 401: Unauthorized"]`), pero sí le decía a cualquiera con la clave publishable *cuándo* se crea o cambia una reserva. Se cambia a **Broadcast en un canal privado**, al que `anon` ni siquiera se puede unir. Es lo que Supabase recomienda ahora para esto.

**Cómo:**
- Un trigger (`reservas_avisar_panel`) publica en el canal Broadcast **privado** `panel:reservas` un mensaje por cada alta o cambio que se ve en el panel: `{ reserva_id, cambio: insert|update, fecha, fecha_anterior }`, sin ningún dato personal.
- Solo el dueño puede unirse: es la única política sobre `realtime.messages` (SELECT para `authenticated` con `es_dueno()` y ese canal). No hay política de INSERT, así que nadie puede mandar avisos falsos.
- El panel se une con `channel("panel:reservas", { config: { private: true } })` después de `realtime.setAuth()`. **El aviso solo sirve para avisar:** cuando llega, se vuelve a pedir la lista del día con la consulta normal (con 300 ms de espera para agrupar los cambios). Así la lista siempre sale de la misma consulta. `reserva_id` sirve para resaltar la reserva nueva; `fecha_anterior`, para recargar también el día del que se ha movido una reserva.
- De respaldo, se recarga también:
  - al volver a la app (`visibilitychange` → visible),
  - al recuperar la conexión (`online`),
  - cada 60 s mientras está a la vista,
  - y cuando el service worker recibe un push con el panel abierto (`postMessage`).
- Indicador discreto "Actualizado a las 21:14", que se pone en naranja si Realtime está desconectado.
- Con el panel abierto, una reserva nueva aparece resaltada unos segundos (y vibra en Android).
- Icono de la app con el número de pendientes (`navigator.setAppBadge`, cuando el navegador lo admite).

**Por qué no solo recarga:** con recargar cada X segundos, en pleno servicio la reserva tarda en aparecer hasta X segundos, y bajar X significa más peticiones y más batería. Con Realtime aparece al momento. En el plan Free sobra margen (200 conexiones simultáneas y 2 millones de mensajes al mes; aquí habrá 1–2 conexiones y unos pocos mensajes al día).

**Por qué no solo Realtime:** cuando el móvil pone la app en segundo plano (sobre todo iOS), cierra el WebSocket y los cambios de ese rato se pierden. Para eso están el push (que avisa) y la recarga al volver (que pone la lista al día).

**Sin abrir nada a `anon`:** a `anon` no se le da ningún permiso nuevo, `reservas` no está en la publicación de Postgres Changes y el canal es privado. El trigger es `security definer` (lo ejecuta `postgres`, que tiene BYPASSRLS) para poder escribir en `realtime.messages` también cuando el cambio lo hace el dueño con su rol. `realtime.send()` atrapa sus errores, así que un fallo de Realtime **nunca** hace fallar una reserva.

**`test:realtime`** (Node + supabase-js contra el stack local; ✅ 5 de 5 ejecuciones seguidas):
1. Se suscriben: el dueño al canal privado; un usuario sin rol y `anon` al canal privado (los dos reciben `CHANNEL_ERROR`); `anon` a un canal **público** con el mismo nombre, y `anon` a Postgres Changes de `reservas`. Los usuarios de prueba se crean con la API de admin y se borran al terminar.
2. Una reserva por la web (`service_role`) → el dueño la confirma → la cambia de día con `editar_reserva` → apunta otra por teléfono con `crear_reserva_manual`.
3. El dueño recibe los 4 avisos, con la fecha anterior en el cambio de día y sin datos personales. Los otros cuatro, **0**. Por la API, `anon` → 42501 y el no-dueño → `solo_dueno` (también en `editar_reserva`).

## 4. PWA solo para `/panel` (requisito 4)

### 4.1 Rutas y alcance
- `trailingSlash: true` (D8): `out/panel/index.html` se sirve en `/panel/` (Cloudflare redirige `/panel` → `/panel/`; hay que comprobar que mantiene `?fecha=`). Se ajusta `urlPanel()` en `avisos-plantillas.ts` para que genere exactamente esa forma.
- Manifest y service worker **solo** dentro de `/panel/`. La web pública no enlaza ni el manifest ni el service worker.
- La web es estática y no hay rutas dinámicas: el detalle de una reserva va por query (`?reserva=`), nunca `/panel/reserva/[id]`.

### 4.2 Archivos
```
public/panel/
  manifest.webmanifest   id "/panel/", start_url "/panel/", scope "/panel/", display "standalone",
                         name "Bar Extremadura · Reservas", short_name "Reservas", lang "es",
                         colores neutros, iconos 192, 512 y 512 maskable
  sw.js                  service worker escrito a mano (sin Workbox, next-pwa ni serwist)
  icon-192.png  icon-512.png  icon-maskable-512.png  apple-touch-icon.png (180)
scripts/iconos-panel.mjs genera los iconos provisionales con Sharp a partir de un SVG ("BE" sobre gris
                         oscuro). Se ejecuta una vez y los PNG se suben al repo; cuando haya marca, se cambian.
public/_headers          cabeceras para /panel/* (sección 4.5)
```
En `src/app/panel/layout.tsx`: `metadata.manifest = "/panel/manifest.webmanifest"`, `appleWebApp` (título y barra de estado), `icons.apple` y `themeColor`. El registro (`navigator.serviceWorker.register("/panel/sw.js", { scope: "/panel/" })`) se hace en `<PanelShell>`.

### 4.3 Service worker (`sw.js`)
- `push`: lee el JSON `{ title, body, url, tag, reserva_id }` → `showNotification(title, { body, tag, data: { url }, icon, badge, lang: "es", requireInteraction: false })`. Si hay alguna ventana del panel abierta, le hace `postMessage({ tipo: "reserva_nueva" })` para que recargue.
- `notificationclick`: de `data.url` coge solo la ruta y la query, y la abre **en su propio origen** (así una preview no manda al dueño a producción). Si ya hay una ventana del panel, la enfoca y la lleva a esa URL; si no, `clients.openWindow()`.
- `pushsubscriptionchange`: no se puede autenticar desde el service worker, así que el panel resincroniza la suscripción cada vez que se abre (4.4).
- **Sin caché de datos ni de páginas** en esta fase: el panel siempre muestra datos al día y no hay versiones viejas atascadas. (Chrome ya no exige un `fetch` handler para poder instalar.) Si la cobertura del bar diera problemas, se añade una página "Sin conexión" más adelante.
- `skipWaiting()` + `clients.claim()` para que una versión nueva entre sin tener que cerrar la app.

### 4.4 Avisos (pantalla `/panel/avisos/`)
- **Detecta** iPhone/iPad (también el iPadOS que se presenta como Mac), Android u otro, y si la app ya está instalada (`display-mode: standalone` / `navigator.standalone`).
- **iPhone sin instalar:** no sale "Activar avisos" (en Safari no existe `PushManager`), solo las instrucciones:
  1. Pulsa **Compartir** (el cuadrado con la flecha).
  2. **Añadir a pantalla de inicio** → Añadir.
  3. Abre **Reservas** desde el icono y entra con tu email y contraseña.
  4. Vuelve aquí y pulsa **Activar avisos**.
  - Si ya está instalada pero no hay `PushManager`: "Necesitas iOS 16.4 o posterior: actualiza el iPhone".
- **Android:** botón **"Instalar app"** con `beforeinstallprompt`. Si el navegador no lo ofrece: "Menú ⋮ → Instalar aplicación (o Añadir a pantalla de inicio)". En Android los avisos funcionan también sin instalar, pero se recomienda instalarla.
- **"Activar avisos"** (siempre con un toque, que iOS lo exige):
  1. `Notification.requestPermission()`.
  2. `pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: <VAPID pública> })`.
  3. `upsert` en `push_suscripciones` (`endpoint, p256dh, auth, dispositivo`) con `onConflict: "endpoint"`. `user_id` lo pone la base de datos (`auth.uid()`). `dispositivo` es una etiqueta automática ("iPhone", "Android · Chrome"), con un sufijo "· preview" si el origen no es producción.
- **Estados que se muestran:**
  - "Avisos activados en este móvil ✓", con "Enviar aviso de prueba" (D10) y "Desactivar en este móvil" (`unsubscribe` + `delete` de la fila).
  - "Has bloqueado los avisos", con cómo volver a permitirlos (Ajustes del iPhone → Notificaciones → Reservas; en Android, la información del sitio).
  - "Este navegador no admite avisos".
- **Lista de dispositivos con avisos** (etiqueta y fecha), con un botón para quitar cada uno.
- **Resincronización** cada vez que se abre el panel: si el permiso está concedido y la suscripción del navegador no está en la tabla (o ha cambiado de endpoint), se vuelve a guardar.
- Aviso fijo: "Si los avisos fallan, siempre te llega el email" (el email es el respaldo).

### 4.5 Cabeceras (`public/_headers`, Workers static assets)
- `/panel/*`:
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: no-referrer`
  - `X-Content-Type-Options: nosniff`
  - CSP: `default-src 'self'`; `connect-src 'self' https://woiizgaiihfbgdgjtwsi.supabase.co wss://woiizgaiihfbgdgjtwsi.supabase.co`; `img-src 'self' data:`; `script-src 'self' 'unsafe-inline'` (el export estático de Next mete scripts inline y no se pueden usar nonces); `frame-ancestors 'none'`.
- `/panel/sw.js`: `Cache-Control: no-cache`.
- Hay que comprobar en la preview que Cloudflare aplica `_headers`.

## 5. Ajustes (requisito 3) y diseño (requisito 5)

### 5.1 Ajustes (`/panel/ajustes/`)
| Bloque | Qué se puede hacer | Validación en el panel (la base de datos la repite) |
|---|---|---|
| **Reservas online** | Interruptor "Aceptar reservas online" (`reservas_abiertas`). | Si se apaga, se pide confirmación. |
| **Turnos** | Tarjeta por turno: "Comida · 13:00–15:30 · cada 30 min · 40 personas · L M X J V S D · Activo". Editar, añadir, desactivar, borrar (solo sin reservas) y ordenar. | Nombre de 1 a 40 caracteres. Inicio ≤ última hora. El horario cuadra con el intervalo. Intervalo ∈ {5, 10, 15, 20, 30, 60}. Aforo de 1 a 500. Al menos un día. Sin solaparse con otro turno activo. Vista previa en vivo: "Horas: 13:00, 13:30 … 15:30 (6)". |
| **Días de cierre** | 7 botones L M X J V S D (martes marcado). | No se pueden cerrar los 7 (para eso está el interruptor de arriba). |
| **Cierres por fechas** | Lista de los próximos (vacaciones, festivos), con añadir (desde, hasta, todo el día o un turno, motivo) y borrar. Los pasados, plegados. | Hasta ≥ desde, ≤ 366 días, no del todo en el pasado, motivo ≤ 120 caracteres, sin duplicados. |
| **Cerrar hoy** | El mismo interruptor que en Reservas (todo el día o por turno). | — |
| **Antelación y grupos** | Antelación mínima en horas (0–168), máxima en días (1–365), máximo de personas por reserva (1–100). | Rangos de la base de datos. Aviso si el máximo por reserva supera el aforo de todos los turnos. |
| **Cuenta** | Email de la sesión y "Cerrar sesión". | — |

- **Antes de guardar** un cambio que afecte a reservas futuras (horario, días, aforo, cierre de un día o de un rango), se consultan las reservas activas afectadas y se avisa con la lista: "No se anulan solas. Revísalas en Reservas".
- Cada error de la base de datos (`P0001` con código, `23514` check, `23505` duplicado, `23503` FK) se traduce a una frase en español. Nunca se enseña el error en crudo.
- Las validaciones del panel van en un módulo puro (`src/lib/panel/validar-ajustes.ts`), con tests que usan los mismos casos que pgTAP.

### 5.2 Diseño del panel (provisional, neutro)
- **Navegación:** barra inferior fija con 3 pestañas grandes: **Reservas · Ajustes · Avisos**. Respeta la zona segura del iPhone (`env(safe-area-inset-bottom)`).
- **Tipografía:** la del sistema (no se descarga ninguna fuente), texto de 17–18 px, hora y personas a 24–28 px, números tabulares.
- **Colores** (variables CSS, para cambiarlos cuando se decida la marca): fondo blanco, texto casi negro, grises para lo secundario.
  - Estados siempre con texto y color: Pendiente (ámbar oscuro sobre ámbar claro), Confirmada (verde), Anulada (gris).
  - Contraste ≥ AA (el texto principal, a nivel AAA, por el sol).
  - Tema oscuro con `prefers-color-scheme`, pero el claro es el de referencia.
- **Botones:** ≥ 48 px, y ≥ 56 px los de acción; una acción principal por tarjeta; nada que dependa de pasar el ratón por encima ni de deslizar.
- Sin animaciones (solo el resaltado de una reserva nueva, y se quita con `prefers-reduced-motion`).
- **CSS Modules**, sin librerías de UI. Los estilos de "próximamente" pasan del `layout.tsx` raíz a `page.tsx`, para que el panel no herede el centrado.

### 5.3 Estructura del código
```
src/app/layout.tsx                 raíz mínima (html lang="es", body sin estilos de página)
src/app/page.tsx                   "próximamente" (con sus estilos)
src/app/panel/layout.tsx           metadata (manifest, noindex, apple, themeColor) + <PanelShell>
src/app/panel/page.tsx             Reservas
src/app/panel/ajustes/page.tsx
src/app/panel/avisos/page.tsx
src/app/panel/restablecer/page.tsx (D9)
src/panel/                         componentes y hooks de cliente (supabase.ts, sesion.tsx, reservas/, ajustes/, avisos/)
src/lib/panel/                     puros, con tests en Node:
  fechas.ts       "hoy" del panel (corte a las 04:00, D7), día anterior/siguiente, ¿pasado?
  whatsapp.ts     enlace wa.me + textos (usa normalizarTelefono y fechaLarga de _shared)
  ordenar.ts      pendientes / confirmadas por turno / anuladas, totales por turno
  validar-ajustes.ts
  errores.ts      código de la base de datos → mensaje en español
  plataforma.ts   iPhone / Android / instalada
src/lib/env-publico.ts             qué NEXT_PUBLIC_* se permiten y con qué forma (next.config.ts lo comprueba; D11)
.env.local (no se sube)            los mismos valores apuntando al stack local
```
`useSearchParams` va dentro de `<Suspense>` (lo exige el export estático).

## 6. Edge Functions, tests y pruebas

### 6.1 Cambios en las Edge Functions
- **`crear-reserva`:** el payload del push añade `reserva_id`, y la `url` pasa a `/panel/?fecha=…&reserva=<id>`. El enlace del email, igual. Se ajusta el test unitario de `avisos-plantillas`. Hay que volver a desplegarla.
- **`probar-aviso`** (nueva, D10), `POST`:
  - **Solo el dueño autenticado.** Se valida el JWT con `auth.getUser(token)` (contra Auth, no basta con decodificarlo) y que `app_metadata.rol === "dueno"`: sin token, con un token caducado o no válido, o con la clave publishable sola → **401**; un usuario sin el rol → **403**. ✏️ `verify_jwt` va en **`false`** en `config.jsonc`, como las otras dos: el token lo valida la propia función contra Auth (es lo que recomienda Supabase con las claves de firma de JWT nuevas), y así el 401/403 sale siempre de ella. ✅ 8 tests de integración (401 sin token, con un token inventado o con la clave publishable; 403 sin rol o con un origen ajeno; 405; 200 con 0 dispositivos; solo envía a los dispositivos del dueño).
  - CORS: los mismos orígenes que `crear-reserva`.
  - Manda el push **solo a las suscripciones de ese usuario**: "Prueba de avisos · Si ves esto, los avisos funcionan en este móvil". La `url` lleva a la última reserva pendiente, si hay alguna (así en el iPhone se prueba también lo de tocar la notificación); si no, a `/panel/avisos/`.
  - Devuelve `{ enviados, caducadas, fallidos }`.
  - Reutiliza `enviarPush()` de `_shared/avisos.ts`, que pasa a aceptar un filtro por `user_id` y un payload.
  - Necesita los permisos que ya tiene `service_role` y ningún secreto nuevo.

### 6.2 Tests automáticos (todos en local)
| Comando | Qué cubre |
|---|---|
| `npm run db:test` ✅ | 01–05 actualizados + `06_panel` (sección 2): 409/409. |
| `npm run test:concurrencia` ✅ | 6 rondas: web, control sin candado, teléfono, mezcla web + teléfono, Recuperar y editar. |
| `npm run test:realtime` ✅ | El dueño recibe los eventos; `anon` y el no-dueño no reciben nada (3.3). |
| `npm run test:funciones:unidad` / `test:funciones` | ✅ Pasan igual con la migración nueva (10 + 36): 10 de 10 ejecuciones seguidas (la primera, justo al arrancar `serve`) y 4 más arrancando `serve` y los tests a la vez. **Arreglado (29/11/2026):** en 1 de cada ~10 ejecuciones fallaban los 2 primeros tests con 502. La causa: al parar `functions serve`, su contenedor sigue respondiendo, y el `serve` siguiente lo sustituye unos segundos después de arrancar. Las peticiones que llegaban en ese cambio daban 502 (en el log del runtime nuevo faltaban justo esas 2). Ahora el `before()` espera a la línea "Serving functions on" de ese `serve` (en `SERVE_LOG`) y a un 200. Ejecutar siempre con `SERVE_LOG`. Se añaden: payload con `reserva_id`, y `probar-aviso`: 401 sin token, con un token no válido y con la clave publishable sola; 403 no-dueño; 200 dueño, y que solo envía a **sus** suscripciones (con un servidor de push falso en local, como ya se hace con Resend). |
| `npm run test:panel` (nuevo) | Módulos de `src/lib/panel`: teléfonos (`604177963`, `+34 604 17 79 63`, `0034…`, extranjero, inválido → sin WhatsApp), textos y codificación del enlace, corte de las 04:00 y cambios de hora (marzo y octubre), orden y totales, validaciones (los mismos casos que pgTAP), mensajes de error. |
| `npm run lint`, `typecheck`, `build` | El export genera `out/panel/index.html`, `out/panel/ajustes/index.html`… y en `out/panel/` están `sw.js`, el manifest y los iconos. |

**Prueba manual en local** (la hago yo en el navegador del panel de Claude con Chrome, en `localhost`, donde el service worker y el push funcionan):
1. Login del dueño / login de un usuario sin rol → "sin acceso".
2. Crear una reserva con `crear-reserva` local (claves de prueba de Turnstile) → aparece sola en el panel abierto → llega el push → al tocarlo se abre esa reserva.
3. Confirmar, rechazar, cancelar y recuperar (con el enlace de WhatsApp correcto).
4. Todos los "datos imposibles" de Ajustes.
5. Cerrar hoy y reabrir, comprobando con `disponibilidad` que cambia.
6. Que la app se pueda instalar (DevTools → Application → Manifest).

**Resultado (29/11/2026, navegador del panel de Claude a 375 × 812, contra el Supabase local):**
- ✅ El usuario sin rol se queda en "Esta cuenta no tiene acceso al panel"; el dueño entra.
- ✅ Una reserva creada con `crear-reserva` aparece sola en menos de 2 s (canal privado).
- ✅ `?reserva=<id>` de otro día salta a ese día, la resalta y a los 5 s limpia la URL.
- ✅ Confirmar y Rechazar: el enlace de WhatsApp lleva el número y el texto correctos. El navegador del panel bloquea la apertura automática, y para eso está el botón "Enviar WhatsApp a …".
- ✅ Reserva por teléfono de 30 personas con la comida en 12 de 40: "quedaría en 42 de 40" → Guardar igualmente → "42 de 40 (por encima del aforo)".
- ✅ "Recuperar" sin plazas: mensaje claro y no cambia nada.
- ✅ Ajustes: un turno sin nombre y solapado no se guarda; bajar el aforo a 30 avisa del día que queda por encima.
- ✅ `probar-aviso` desde el navegador con la sesión del dueño → 200.
- ✅ Con `npm run preview` (el Worker sirviendo `out/`): `/panel?fecha=…` → 307 a `/panel/?fecha=…`, las cabeceras de `_headers` se aplican, el panel funciona con la CSP y el service worker se registra con alcance `/panel/`.
- ❌→✅ Arreglados al probar:
  - el botón de WhatsApp salía negro sobre negro;
  - el bloque de cerrar reservas empujaba las pendientes hacia abajo (ahora es una línea y una hoja);
  - el botón flotante tapaba la última tarjeta;
  - las precargas de Next daban 404 (Worker);
  - `01_rls` y `05_permisos` fallaban si la base local tenía reservas.
- ⏳ **No probado aquí:** recibir un push de verdad (este navegador bloquea las notificaciones). Lo pruebas tú en tu Chrome (6.2b) y en el móvil (6.4).

### 6.2b Prueba de Javi en local (su Chrome, antes de tocar nada en remoto)
1. Docker Desktop abierto; `npm run db:start` (si no está ya) y `npm run panel:local`.
2. En una terminal, `npm run functions:serve`; en otra, `npm run dev`.
3. Chrome → `http://localhost:3000/panel/` → entrar con `dueno@local.test` (contraseña en `scripts/panel-local.mjs`). Probar también `sinrol@local.test`: no tiene que entrar.
4. Avisos → Activar avisos → permitir → "Enviar aviso de prueba" → tiene que llegar la notificación de Chrome. Al tocarla se abre el panel en la reserva pendiente más reciente.
5. Con el panel abierto en una pestaña, crear una reserva "como la web" (el comando está en el mensaje de Claude) → aparece sola y llega el push. Al tocarlo se abre esa reserva.
6. Confirmar / Rechazar / Cancelar (con y sin aviso) / Recuperar, Cambiar, "+ Nueva reserva" (también con el turno lleno), cerrar hoy y reabrir, y Ajustes (intentar datos imposibles).
7. DevTools → Application → Manifest: que se pueda instalar. Con la ventana estrecha (o la vista de móvil de DevTools), que se lea y se pulse bien.

### 6.3 Remoto (cada paso, con aprobación de Javi)
1. `migration list --remote` → `db push --remote --dry-run` → revisión → `db push --remote --yes`. Comprobar:
   - los permisos, rol por rol;
   - que la publicación `supabase_realtime` está **vacía**;
   - que el trigger `reservas_avisar_panel` existe;
   - que en `realtime.messages` está solo la política del dueño.

   ✅ **Aplicada el 29/11** (antes, copia de turnos y ajustes; no había reservas ni cierres). En remoto: `anon` sin ningún permiso en las 5 tablas; `authenticated`: `SELECT` y `UPDATE (estado)` en `reservas`, `EXECUTE` en `crear_reserva_manual` y `editar_reserva` (`security definer`); `crear_reserva` y `disponibilidad` solo `service_role`. Publicación vacía, los 5 triggers y una sola política en `realtime.messages`.
1b. **Realtime en el proyecto (pedido por Javi):**
   - En el dashboard (Realtime → Settings), comprobar si hay una opción para **desactivar el acceso público a los canales** (que solo se permitan canales privados) y, si la hay, **desactivarlo**. El panel solo usa el canal privado, así que no se rompe nada. Apuntar aquí cómo se llama la opción y cómo ha quedado.
   - Después, **repetir allí el test de anon contra el canal** con un script de solo lectura que no crea usuarios ni datos (`scripts/test-realtime-anon-remoto.mjs`, con la clave publishable de producción). Se suscribe como anon al canal privado, a un canal público con el mismo nombre y a Postgres Changes de `reservas`.
   - Mientras está escuchando, tú cambias algo en el panel (por ejemplo, creas una reserva PRUEBA). Tiene que dar: unión al canal privado rechazada y **0 avisos** por las tres vías. Y el panel abierto en tu móvil sí lo recibe.

   ✅ **Test de anon en remoto (29/11):** mientras escuchaba, creé por SQL la reserva "PRUEBA tiempo real" (30/11, con el teléfono del bar) y la confirmé. Canal privado rechazado (`Unauthorized`), 0 avisos por las tres vías, `anon` no puede leer `reservas` ni llamar a `crear_reserva_manual` (42501). Los 2 avisos sí están en `realtime.messages` (privados), así que el trigger funciona.
   - La primera unión dio `MissingPartition` en vez de `Unauthorized`: era la primera conexión de Realtime al proyecto y las particiones de `realtime.messages` se crearon en ese momento. Repetido: `Unauthorized`.
   - ✅ **Realtime → Settings → "Allow public access": desactivado** por Javi el 29/11. Test repetido: el canal público y Postgres Changes se rechazan (`PrivateOnly: This project only allows private channels`), el privado sigue con `Unauthorized`, 0 avisos.
2. `functions deploy crear-reserva probar-aviso` (`probar-aviso` con `verify_jwt: false`, como en `config.jsonc`). Pruebas de humo: `probar-aviso` sin token → 401, con la clave publishable → 401; `crear-reserva` sigue igual.

   ✅ **Desplegadas el 29/11** (`crear-reserva` v2, `probar-aviso` v1, las dos con `verify_jwt=false`). `probar-aviso`: sin token, con la publishable o con un token inventado → 401; desde otro origen → 403; el preflight desde la preview devuelve su origen. `crear-reserva` con el token de prueba de Turnstile → 403 `captcha_no_valido` (no crea nada); `disponibilidad` → 200.
2b. Variables de build en Cloudflare (D11): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` y `NEXT_PUBLIC_VAPID_PUBLIC_KEY` de producción (públicas). Sin ellas, el build de la preview falla.
3. Push de la rama → Workers Builds crea la preview: `https://fase-4-panel-bar-extremadura.barextremadura-monesterio.workers.dev/panel/` (el nombre exacto, el que dé Cloudflare).
4. **Ojo: la preview usa la base de datos de PRODUCCIÓN** (en el plan Free no hay branching). Todo lo que se pruebe ahí son datos reales. Reservas de prueba (D12), todas con un nombre que empieza por **"PRUEBA"** y tu teléfono:
   - las creas **tú desde el panel** con "+ Nueva reserva" (así se prueba también esa pantalla). No mandan email ni push: los avisos solo salen de `crear-reserva`;
   - para ver que una pendiente aparece sola, yo creo 1–2 por SQL (`db query --remote`, con tu OK). Tampoco mandan avisos;
   - el email y el push al bar de una reserva de la web se prueban en la fase 3, cuando el formulario esté en producción (en la preview, Turnstile usa claves de prueba y el secreto real las rechaza). Esas reservas PRUEBA, que sí mandan avisos, también se borran al terminar.

### 6.4 Prueba en tu móvil (con la URL de preview)
- [x] Abrir `/panel/` → entrar. Cerrar el navegador del todo y volver a abrir → sigues dentro. Al día siguiente, también.
- [x] Instalarla (iPhone: Compartir → Añadir a pantalla de inicio; Android: Instalar). Abrir desde el icono → entrar → se ve sin la barra del navegador.
- [x] Activar avisos → "Enviar aviso de prueba" **con la app cerrada** → llega → al tocarlo se abre el panel en la reserva PRUEBA pendiente.
- [x] Con el panel abierto, creo una reserva PRUEBA por SQL → aparece sola en ≤ 2 s. Con la app en segundo plano → al volver ya está.
- [x] Confirmar → se abre WhatsApp con tu número y el texto bien escrito (tildes, ñ, salto de línea). Apuntar si se abrió solo o hizo falta el botón "Enviar WhatsApp".
- [x] Rechazar, Cancelar (con y sin aviso) y Recuperar.
- [x] Llamar → abre el marcador con el número.
- [x] Ajustes: intentar guardar un turno imposible (sale el mensaje y no se guarda). Cerrar hoy → reabrir.
- [x] Al sol: se lee bien y los botones se aciertan con el pulgar.
- [x] **Limpieza** (con tu OK, por `db query --remote`, porque el dueño no puede borrar):
  ```sql
  -- 1. Ver qué se va a borrar
  select id, fecha, hora, nombre, origen, estado from public.reservas where nombre ilike 'PRUEBA%';
  -- 2. Borrar las reservas de prueba y las suscripciones de preview
  delete from public.reservas where nombre ilike 'PRUEBA%';
  delete from public.push_suscripciones where dispositivo like '%· preview';
  -- 3. Comprobar que no queda ninguna (las dos tienen que dar 0)
  select (select count(*) from public.reservas where nombre ilike 'PRUEBA%') as reservas_prueba,
         (select count(*) from public.push_suscripciones where dispositivo like '%· preview') as subs_preview;
  ```
  Y dejar los ajustes, turnos y cierres como estaban (antes de empezar se guarda una copia con un `select`).

El push del iPhone (pendiente desde la fase 2) se da por probado con `probar-aviso`. El aviso que dispara una reserva real (formulario → `crear-reserva` → push), en la fase 3.

## 7. Lo que te toca hacer a mano
1. **Revisar y aprobar** las decisiones D1–D13 y la migración (sección 2).
2. (D9) Supabase → Authentication → **URL Configuration**:
   - Site URL = producción.
   - Redirect URLs: `https://bar-extremadura.barextremadura-monesterio.workers.dev/panel/restablecer/` y `https://*-bar-extremadura.barextremadura-monesterio.workers.dev/panel/restablecer/`.
   - **Email Templates → Reset Password**, en español (te paso el texto).
   - El SMTP por defecto de Supabase solo envía a los emails del equipo de la organización (el del bar lo es) y como mucho 2 por hora. Para esto basta.
3. Aprobar cada paso de remoto (6.3) y la creación y el borrado de los datos de prueba.
4. Probar en el móvil (6.4) y decirme si es iPhone o Android y qué versión. Y, cuando se sepa, cuál es el móvil del dueño.

## 8. Orden de trabajo (cada commit, cuando Javi lo apruebe)
1. ✅ Migración + tests de base de datos + `test:concurrencia` + `test:realtime` (commit `fbe7d04`).
2. ✅ Edge Functions: payload con `reserva_id` + `probar-aviso` + tests (local, sin commit).
3. ✅ Base del panel: `trailingSlash`, separar el layout, cliente de Supabase, `<PanelShell>` con el login (local, sin commit). Las variables públicas van en Cloudflare (paso 2b de 6.3).
4. ✅ Reservas: lista, estados, WhatsApp, tiempo real, enlace directo, reserva por teléfono y cambiar.
5. ✅ Ajustes.
6. ✅ PWA: manifest, iconos, `sw.js`, pantalla de Avisos y `_headers`. Además, el Worker traduce las precargas de Next que el export de Next 16.4 guarda con otro nombre (daban 404).
7. ✅ Documentos en esta misma rama:
   - **PRODUCT.md:** reservas por teléfono (`origen`) y editar, reglas de estado, "Recuperar", cierre por turno, corte de las 04:00, payload del push, `probar-aviso` y el límite anti-abuso solo para la web.
   - **DESIGN.md:** sección del panel con lo provisional.
   - **AGENTS.md:** `trailingSlash`, variables públicas en Cloudflare (con la comprobación del build) y que las previews usan la base de datos de producción.
8. Remoto (6.3) → prueba en el móvil (6.4) → arreglos → merge (lo hace Javi).
