-- Permisos y RLS: el anónimo no puede nada, un usuario autenticado que no es
-- el dueño tampoco, el dueño puede todo. Nadie salvo la service role puede
-- llamar a disponibilidad() y crear_reserva().
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Los recuentos de abajo cuentan desde cero: se vacía dentro de esta transacción
-- (se deshace al final), por si la base local tiene datos de prueba (npm run panel:local).
delete from public.reservas;

-- RLS activado en las 5 tablas
select ok(c.relrowsecurity, 'RLS activado en ' || c.relname)
from pg_class c
where c.relnamespace = 'public'::regnamespace
  and c.relname in ('turnos', 'ajustes', 'cierres', 'reservas', 'push_suscripciones')
order by c.relname;

-- Datos de prueba (como postgres)
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'dueno@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'otro@test.local');
insert into public.reservas (fecha, hora, turno_id, personas, nombre, telefono, acepta_privacidad)
  values ('2026-12-05', '14:00', 1, 2, 'Ana', '+34600000001', true);
insert into public.cierres (fecha_inicio, fecha_fin, motivo) values ('2026-12-24', '2026-12-25', 'Navidad');
insert into public.push_suscripciones (user_id, endpoint, p256dh, auth) values
  ('11111111-1111-1111-1111-111111111111', 'https://push.example/dueno', repeat('a', 87), repeat('b', 22)),
  ('22222222-2222-2222-2222-222222222222', 'https://push.example/otro',  repeat('a', 87), repeat('b', 22));

-- ---------------------------------------------------------------------
-- Anónimo: ningún permiso
-- ---------------------------------------------------------------------
set local role anon;

select throws_ok('select * from public.' || t, '42501', null, 'anon no lee ' || t)
from unnest(array['turnos', 'ajustes', 'cierres', 'reservas', 'push_suscripciones']) t;

select throws_ok(
  $$insert into public.reservas (fecha, hora, turno_id, personas, nombre, telefono, acepta_privacidad)
    values ('2026-12-05', '14:00', 1, 2, 'Malo', '+34600000009', true)$$,
  '42501', null, 'anon no inserta reservas');
select throws_ok($$update public.reservas set estado = 'confirmada'$$, '42501', null, 'anon no cambia reservas');
select throws_ok($$delete from public.reservas$$, '42501', null, 'anon no borra reservas');
select throws_ok($$update public.ajustes set reservas_abiertas = false$$, '42501', null, 'anon no cambia ajustes');
select throws_ok($$insert into public.cierres (fecha_inicio, fecha_fin) values ('2026-12-05', '2026-12-05')$$,
  '42501', null, 'anon no inserta cierres');
select throws_ok($$delete from public.turnos$$, '42501', null, 'anon no borra turnos');
select throws_ok(
  $$insert into public.push_suscripciones (user_id, endpoint, p256dh, auth)
    values ('22222222-2222-2222-2222-222222222222', 'https://push.example/x', repeat('a', 87), repeat('b', 22))$$,
  '42501', null, 'anon no inserta suscripciones push');

select throws_ok($$select * from public.disponibilidad('2026-12-05', '2026-12-05')$$,
  '42501', null, 'anon no llama a disponibilidad()');
select throws_ok(
  $$select public.crear_reserva('2026-12-05', '14:00', 1::smallint, 2::smallint, 'Ana', '+34600000002',
                                null, null, true, null)$$,
  '42501', null, 'anon no llama a crear_reserva()');
select throws_ok($$select private.es_dueno()$$, '42501', null, 'anon no entra en el esquema private');

reset role;

-- ---------------------------------------------------------------------
-- Autenticado que NO es el dueño (p. ej. si alguien activara el registro)
-- ---------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to
  '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated", "app_metadata": {}}';

select is_empty('select * from public.' || t, 'no-dueño no ve nada en ' || t)
from unnest(array['turnos', 'ajustes', 'cierres', 'reservas', 'push_suscripciones']) t;

select throws_ok(
  $$insert into public.reservas (fecha, hora, turno_id, personas, nombre, telefono, acepta_privacidad)
    values ('2026-12-05', '14:00', 1, 2, 'Malo', '+34600000009', true)$$,
  '42501', null, 'no-dueño no inserta reservas');
select results_eq(
  $$with u as (update public.reservas set estado = 'confirmada' returning 1) select count(*)::int from u$$,
  array[0], 'no-dueño no cambia reservas');
select throws_ok($$delete from public.reservas$$, '42501', null,
  'no-dueño no borra reservas (desde la fase 4 nadie con authenticated tiene DELETE)');
select results_eq(
  $$with u as (update public.ajustes set reservas_abiertas = false returning 1) select count(*)::int from u$$,
  array[0], 'no-dueño no cambia ajustes');
select throws_ok($$insert into public.turnos (nombre, hora_inicio, hora_fin, max_personas) values ('X', '10:00', '11:00', 5)$$,
  '42501', null, 'no-dueño no crea turnos');
select throws_ok(
  $$insert into public.push_suscripciones (endpoint, p256dh, auth)
    values ('https://push.example/x', repeat('a', 87), repeat('b', 22))$$,
  '42501', null, 'no-dueño no registra dispositivos push');
select throws_ok($$select * from public.disponibilidad('2026-12-05', '2026-12-05')$$,
  '42501', null, 'no-dueño no llama a disponibilidad()');
select throws_ok(
  $$select public.crear_reserva('2026-12-05', '14:00', 1::smallint, 2::smallint, 'Ana', '+34600000002',
                                null, null, true, null)$$,
  '42501', null, 'no-dueño no llama a crear_reserva()');

reset role;

-- ---------------------------------------------------------------------
-- Dueño: puede todo (salvo borrar o duplicar la fila de ajustes)
-- ---------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to
  '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated", "app_metadata": {"rol": "dueno"}}';

select results_eq('select count(*)::int from public.reservas', array[1], 'dueño ve las reservas');
select results_eq('select count(*)::int from public.turnos', array[2], 'dueño ve los turnos');
select results_eq('select count(*)::int from public.cierres', array[1], 'dueño ve los cierres');
select results_eq('select count(*)::int from public.ajustes', array[1], 'dueño ve los ajustes');

-- Desde la fase 4 el dueño no inserta ni borra directamente: crea y edita con
-- crear_reserva_manual() / editar_reserva() y anula cancelando (06_panel.test.sql).
select throws_ok(
  $$insert into public.reservas (fecha, hora, turno_id, personas, nombre, telefono, acepta_privacidad)
    values ('2026-12-06', '21:00', 2, 4, 'Luis', '+34600000003', true)$$,
  '42501', null, 'dueño no inserta reservas directamente');
select results_eq(
  $$with u as (update public.reservas set estado = 'confirmada' where nombre = 'Ana' returning 1)
    select count(*)::int from u$$,
  array[1], 'dueño confirma reservas');
select throws_ok($$delete from public.reservas$$, '42501', null, 'dueño no borra reservas');
select throws_ok($$update public.reservas set nombre = 'Otro'$$, '42501', null,
  'dueño no cambia los datos de una reserva directamente (solo el estado)');

select lives_ok($$insert into public.turnos (nombre, hora_inicio, hora_fin, max_personas) values ('Desayuno', '09:00', '10:30', 20)$$,
  'dueño crea turnos');
select results_eq(
  $$with u as (update public.turnos set max_personas = 30 where nombre = 'Desayuno' returning 1) select count(*)::int from u$$,
  array[1], 'dueño cambia turnos');
select lives_ok($$insert into public.cierres (fecha_inicio, fecha_fin, motivo) values ('2026-12-04', '2026-12-04', 'Completo')$$,
  'dueño cierra hoy');
select results_eq(
  $$with u as (update public.ajustes set max_personas_reserva = 8 returning 1) select count(*)::int from u$$,
  array[1], 'dueño cambia ajustes');
select throws_ok($$insert into public.ajustes default values$$, '42501', null, 'nadie duplica la fila de ajustes');
select throws_ok($$delete from public.ajustes$$, '42501', null, 'nadie borra la fila de ajustes');

select results_eq('select endpoint from public.push_suscripciones', array['https://push.example/dueno'],
  'dueño solo ve sus dispositivos');
select lives_ok(
  $$insert into public.push_suscripciones (endpoint, p256dh, auth, dispositivo)
    values ('https://push.example/movil', repeat('a', 87), repeat('b', 22), 'Móvil')$$,
  'dueño registra un dispositivo (user_id = el suyo por defecto)');
select throws_ok(
  $$insert into public.push_suscripciones (user_id, endpoint, p256dh, auth)
    values ('22222222-2222-2222-2222-222222222222', 'https://push.example/ajeno', repeat('a', 87), repeat('b', 22))$$,
  '42501', null, 'dueño no registra dispositivos a nombre de otro');

select throws_ok($$select * from public.disponibilidad('2026-12-05', '2026-12-05')$$,
  '42501', null, 'ni el dueño llama a disponibilidad() directamente');
select throws_ok(
  $$select public.crear_reserva('2026-12-05', '14:00', 1::smallint, 2::smallint, 'Ana', '+34600000002',
                                null, null, true, null)$$,
  '42501', null, 'ni el dueño llama a crear_reserva() directamente');

reset role;

-- ---------------------------------------------------------------------
-- service_role (Edge Functions): sí puede llamar a las funciones
-- ---------------------------------------------------------------------
set local role service_role;
select lives_ok($$select * from public.disponibilidad('2026-12-05', '2026-12-05')$$,
  'service_role llama a disponibilidad()');
reset role;

-- disponibilidad() no devuelve datos personales: solo estas columnas
select is(
  pg_get_function_result('public.disponibilidad(date, date, timestamptz)'::regprocedure),
  'TABLE(fecha date, turno_id smallint, turno text, hora time without time zone, max_personas integer)',
  'disponibilidad() solo devuelve fecha, turno, hora y plazas');

select * from finish();
rollback;
