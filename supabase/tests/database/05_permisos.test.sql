-- Permisos exactos por rol. Con "auto_expose_new_tables": false (como en la
-- nube), nada depende de los permisos automáticos de Supabase: todo lo que
-- tiene cada rol viene de un GRANT explícito de las migraciones.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Los recuentos de abajo cuentan desde cero: se vacía dentro de esta transacción
-- (se deshace al final), por si la base local tiene datos de prueba (npm run panel:local).
delete from public.reservas;

-- ---------------------------------------------------------------------
-- service_role (Edge Functions): CRUD en las 5 tablas, secuencias y EXECUTE
-- en las dos funciones que llaman por RPC
-- ---------------------------------------------------------------------
select ok(has_table_privilege('service_role', 'public.' || t, p), 'service_role ' || p || ' en ' || t)
from unnest(array['turnos', 'ajustes', 'cierres', 'reservas', 'push_suscripciones']) t,
     unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE']) p;

select ok(has_sequence_privilege('service_role', 'public.' || s, 'USAGE'), 'service_role USAGE en ' || s)
from unnest(array['turnos_id_seq', 'cierres_id_seq', 'push_suscripciones_id_seq']) s;

select ok(has_function_privilege('service_role', f, 'EXECUTE'), 'service_role EXECUTE en ' || f)
from unnest(array[
  'public.disponibilidad(date, date, timestamptz)',
  'public.crear_reserva(date, time, smallint, smallint, text, text, text, text, boolean, text, timestamptz)'
]) f;

-- ---------------------------------------------------------------------
-- anon: NADA de nada (ni en tablas, ni en secuencias, ni en funciones)
-- ---------------------------------------------------------------------
select table_privs_are('public', t, 'anon', '{}'::text[], 'anon sin ningún permiso en ' || t)
from unnest(array['turnos', 'ajustes', 'cierres', 'reservas', 'push_suscripciones']) t;

select sequence_privs_are('public', s, 'anon', '{}'::text[], 'anon sin ningún permiso en ' || s)
from unnest(array['turnos_id_seq', 'cierres_id_seq', 'push_suscripciones_id_seq']) s;

-- ---------------------------------------------------------------------
-- authenticated: exactamente lo que da la primera migración (RLS lo limita al dueño)
-- ---------------------------------------------------------------------
select table_privs_are('public', t, 'authenticated', array['SELECT', 'INSERT', 'UPDATE', 'DELETE'],
                       'authenticated: solo CRUD en ' || t)
from unnest(array['turnos', 'cierres', 'push_suscripciones']) t;

-- reservas (fase 4): SELECT en la tabla y UPDATE solo en la columna estado.
-- Crear y editar va por crear_reserva_manual() / editar_reserva(); borrar, nunca.
select table_privs_are('public', 'reservas', 'authenticated', array['SELECT'],
                       'authenticated: en la tabla reservas solo SELECT');
select ok(has_column_privilege('authenticated', 'public.reservas', 'estado', 'UPDATE'),
          'authenticated: UPDATE en reservas.estado');
select ok(not has_column_privilege('authenticated', 'public.reservas', c, 'UPDATE'),
          'authenticated: sin UPDATE en reservas.' || c)
from unnest(array['id', 'created_at', 'updated_at', 'fecha', 'hora', 'turno_id', 'personas', 'nombre',
                  'telefono', 'email', 'comentario', 'acepta_privacidad', 'ip_hash', 'origen']) c;
select ok(not has_column_privilege('authenticated', 'public.reservas', c, 'INSERT'),
          'authenticated: sin INSERT en reservas.' || c)
from unnest(array['fecha', 'hora', 'turno_id', 'personas', 'nombre', 'telefono', 'estado', 'origen']) c;

-- Funciones del dueño: solo authenticated (dentro comprueban es_dueno()).
select ok(has_function_privilege('authenticated', f, 'EXECUTE'), 'authenticated ejecuta ' || f)
from unnest(array[
  'public.crear_reserva_manual(date, time, smallint, smallint, text, text, text, text, boolean)',
  'public.editar_reserva(uuid, date, time, smallint, smallint, text, boolean)'
]) f;
select ok(not has_function_privilege(r, f, 'EXECUTE'), r || ' no ejecuta ' || f)
from unnest(array['anon', 'service_role']) r,
     unnest(array[
       'public.crear_reserva_manual(date, time, smallint, smallint, text, text, text, text, boolean)',
       'public.editar_reserva(uuid, date, time, smallint, smallint, text, boolean)'
     ]) f;
select is_empty(
  $$select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
    where p.oid in ('public.crear_reserva_manual(date, time, smallint, smallint, text, text, text, text, boolean)'::regprocedure,
                    'public.editar_reserva(uuid, date, time, smallint, smallint, text, boolean)'::regprocedure)
      and a.grantee = 0$$,
  'las funciones del dueño no se pueden ejecutar por PUBLIC');
select table_privs_are('public', 'ajustes', 'authenticated', array['SELECT', 'UPDATE'],
                       'authenticated: solo SELECT y UPDATE en ajustes');

select sequence_privs_are('public', s, 'authenticated', array['USAGE'], 'authenticated: solo USAGE en ' || s)
from unnest(array['turnos_id_seq', 'cierres_id_seq', 'push_suscripciones_id_seq']) s;

-- ---------------------------------------------------------------------
-- Funciones de reservas: nadie salvo service_role (ni anon, ni authenticated, ni PUBLIC)
-- ---------------------------------------------------------------------
select ok(not has_function_privilege(r, f, 'EXECUTE'), r || ' no ejecuta ' || f)
from unnest(array['anon', 'authenticated']) r,
     unnest(array[
       'public.disponibilidad(date, date, timestamptz)',
       'public.crear_reserva(date, time, smallint, smallint, text, text, text, text, boolean, text, timestamptz)'
     ]) f;

select is_empty(
  $$select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
    where p.oid in ('public.disponibilidad(date, date, timestamptz)'::regprocedure,
                    'public.crear_reserva(date, time, smallint, smallint, text, text, text, text, boolean, text, timestamptz)'::regprocedure)
      and a.grantee = 0$$,
  'las funciones de reservas no se pueden ejecutar por PUBLIC');

-- ---------------------------------------------------------------------
-- Y en la práctica: la service_role lee y escribe a través de las funciones
-- ---------------------------------------------------------------------
set local role service_role;
select isnt_empty($$select * from public.disponibilidad('2026-12-05', '2026-12-05', '2026-12-04 11:00 Europe/Madrid')$$,
  'service_role obtiene disponibilidad');
select lives_ok(
  $$select public.crear_reserva('2026-12-05', '14:00', 1::smallint, 2::smallint, 'Ana', '+34600000001',
                                null, null, true, null, '2026-12-04 11:00 Europe/Madrid')$$,
  'service_role crea una reserva');
select results_eq($$select count(*)::int from public.reservas$$, array[1], 'service_role lee reservas');
select results_eq($$select count(*)::int from public.ajustes$$, array[1], 'service_role lee ajustes');
select lives_ok($$delete from public.push_suscripciones where false$$, 'service_role puede borrar suscripciones caducadas');
reset role;

select * from finish();
rollback;
