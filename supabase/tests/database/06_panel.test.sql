-- Fase 4 · Panel del dueño:
--   permisos (anon sigue sin nada), cambios de estado, "Recuperar" con aforo,
--   crear_reserva_manual(), editar_reserva(), validaciones de turnos, ajustes
--   y cierres, origen de las reservas y Realtime.
-- Las funciones del dueño usan now(), así que las fechas son relativas a hoy (Madrid).
-- Turnos: 1 = Comida 13:00–15:30, 2 = Cena 20:30–23:00, cada 30 min, 40 personas.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------
-- Fechas
-- ---------------------------------------------------------------------
create function pg_temp.hoy() returns date
language sql stable as $$ select (now() at time zone 'Europe/Madrid')::date $$;

-- n-ésimo día que no es martes, a partir de pasado mañana (todos dentro de los 30 días de la web)
create function pg_temp.f(n int) returns date
language sql stable as $$
  select d::date from generate_series(pg_temp.hoy() + 2, pg_temp.hoy() + 40, interval '1 day') d
  where extract(isodow from d) <> 2
  order by d offset n - 1 limit 1
$$;

create function pg_temp.martes() returns date
language sql stable as $$
  select d::date from generate_series(pg_temp.hoy() + 1, pg_temp.hoy() + 7, interval '1 day') d
  where extract(isodow from d) = 2
$$;

-- Atajos (se ejecutan con el rol que esté puesto en ese momento)
create function pg_temp.manual(
  p_fecha date, p_hora time, p_turno int, p_personas int, p_tel text,
  p_nombre text default 'Cliente Teléfono', p_email text default null,
  p_coment text default null, p_forzar boolean default false
) returns uuid
language sql as $$
  select public.crear_reserva_manual(p_fecha, p_hora, p_turno::smallint, p_personas::smallint, p_nombre,
                                     p_tel, p_email, p_coment, p_forzar)
$$;

create function pg_temp.editar(
  p_id uuid, p_fecha date, p_hora time, p_turno int, p_personas int,
  p_coment text default null, p_forzar boolean default false
) returns void
language sql as $$
  select public.editar_reserva(p_id, p_fecha, p_hora, p_turno::smallint, p_personas::smallint, p_coment, p_forzar)
$$;

-- Inserta como postgres (datos de partida)
create function pg_temp.r(
  p_id uuid, p_fecha date, p_hora time, p_turno int, p_personas int, p_tel text,
  p_estado text default 'pendiente', p_nombre text default 'Cliente Web'
) returns void
language sql as $$
  insert into public.reservas (id, fecha, hora, turno_id, personas, nombre, telefono, estado, acepta_privacidad)
  values (p_id, p_fecha, p_hora, p_turno::smallint, p_personas::smallint, p_nombre, p_tel, p_estado, true)
$$;

-- Cambia el estado y devuelve cuántas filas cambió
create function pg_temp.estado(p_id text, p_estado text) returns int
language sql as $$
  with u as (update public.reservas set estado = p_estado where id = p_id::uuid returning 1)
  select count(*)::int from u
$$;

-- Ocupación de un turno (pendientes + confirmadas)
create function pg_temp.ocupadas(p_fecha date, p_turno int) returns int
language sql stable as $$
  select coalesce(sum(personas), 0)::int from public.reservas
  where fecha = p_fecha and turno_id = p_turno and estado in ('pendiente', 'confirmada')
$$;

-- Ejecuta una sentencia y devuelve el DETAIL del error (o 'sin_error')
create function pg_temp.detalle(p_sql text) returns text
language plpgsql as $$
declare v text;
begin
  execute p_sql;
  return 'sin_error';
exception when others then
  get stacked diagnostics v = pg_exception_detail;
  return v;
end
$$;

select ok(pg_temp.f(12) <= pg_temp.hoy() + 30, 'las fechas de prueba caen dentro de los 30 días');

-- ---------------------------------------------------------------------
-- Datos de partida (como postgres)
-- ---------------------------------------------------------------------
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'dueno@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'otro@test.local');

-- Para los cambios de estado (f2, cena)
select pg_temp.r('e0000000-0000-0000-0000-000000000001', pg_temp.f(2), '21:00', 2, 2, '+34611000001');
select pg_temp.r('e0000000-0000-0000-0000-000000000002', pg_temp.f(2), '21:00', 2, 2, '+34611000002');
select pg_temp.r('e0000000-0000-0000-0000-000000000003', pg_temp.f(2), '21:00', 2, 2, '+34611000003');
select pg_temp.r('e0000000-0000-0000-0000-000000000004', pg_temp.f(2), '21:00', 2, 2, '+34611000004', 'confirmada');
select pg_temp.r('e0000000-0000-0000-0000-000000000005', pg_temp.f(2), '21:00', 2, 2, '+34611000005', 'rechazada');
select pg_temp.r('e0000000-0000-0000-0000-000000000006', pg_temp.f(2), '21:00', 2, 2, '+34611000006', 'cancelada');
select pg_temp.r('e0000000-0000-0000-0000-000000000007', pg_temp.f(2), '21:00', 2, 2, '+34611000007', 'confirmada');
select pg_temp.r('e0000000-0000-0000-0000-000000000008', pg_temp.f(2), '21:00', 2, 2, '+34611000008', 'rechazada');
select pg_temp.r('e0000000-0000-0000-0000-000000000009', pg_temp.f(2), '21:00', 2, 2, '+34611000009', 'cancelada');

-- Para "Recuperar" con aforo (f2, comida): 38 de 40 ocupadas
select pg_temp.r('a0000000-0000-0000-0000-000000000001', pg_temp.f(2), '14:00', 1, 38, '+34612000001', 'confirmada');
select pg_temp.r('a0000000-0000-0000-0000-000000000002', pg_temp.f(2), '14:00', 1, 4, '+34612000002', 'cancelada');
select pg_temp.r('a0000000-0000-0000-0000-000000000003', pg_temp.f(2), '14:00', 1, 2, '+34612000003', 'rechazada');
-- Mismo teléfono: una activa y otra cancelada en el mismo turno
select pg_temp.r('a0000000-0000-0000-0000-000000000004', pg_temp.f(3), '21:00', 2, 2, '+34612000004', 'confirmada');
select pg_temp.r('a0000000-0000-0000-0000-000000000005', pg_temp.f(3), '21:30', 2, 2, '+34612000004', 'cancelada');

-- Para editar (f8, comida): 30 ocupadas por otra + la que se edita (4)
select pg_temp.r('d0000000-0000-0000-0000-000000000001', pg_temp.f(8), '14:00', 1, 4, '+34613000001');
select pg_temp.r('d0000000-0000-0000-0000-000000000002', pg_temp.f(8), '13:30', 1, 30, '+34613000002', 'confirmada');
select pg_temp.r('d0000000-0000-0000-0000-000000000003', pg_temp.f(8), '14:00', 1, 2, '+34613000003', 'cancelada');
-- Mismo teléfono que la que se edita, en f9 comida
select pg_temp.r('d0000000-0000-0000-0000-000000000004', pg_temp.f(9), '13:00', 1, 2, '+34613000001', 'confirmada');
-- Una de ayer
insert into public.reservas (id, created_at, fecha, hora, turno_id, personas, nombre, telefono, estado, acepta_privacidad)
values ('d0000000-0000-0000-0000-000000000005', now() - interval '3 days', pg_temp.hoy() - 1, '14:00', 1, 2,
        'Ayer', '+34613000005', 'confirmada', true);

-- ---------------------------------------------------------------------
-- anon: NADA, tampoco en lo nuevo
-- ---------------------------------------------------------------------
select ok(not has_column_privilege('anon', 'public.reservas', c, p), 'anon sin ' || p || ' en reservas.' || c)
from unnest(array['id', 'fecha', 'hora', 'turno_id', 'personas', 'nombre', 'telefono', 'email', 'comentario',
                  'estado', 'origen', 'acepta_privacidad', 'ip_hash']) c,
     unnest(array['SELECT', 'INSERT', 'UPDATE']) p;

select ok(not has_function_privilege('anon', f, 'EXECUTE'), 'anon no ejecuta ' || f)
from unnest(array[
  'public.crear_reserva_manual(date, time, smallint, smallint, text, text, text, text, boolean)',
  'public.editar_reserva(uuid, date, time, smallint, smallint, text, boolean)',
  'private.comprobar_aforo(date, smallint, integer, uuid, boolean)',
  'private.validar_hueco_dueno(date, time, smallint)',
  'private.reservas_cambio_estado()',
  'private.turnos_sin_solape()',
  'private.reservas_avisar_panel()'
]) f;

select ok(not has_schema_privilege('anon', 'private', 'USAGE'), 'anon no entra en el esquema private');

set local role anon;
select throws_ok($$select pg_temp.manual(pg_temp.f(1), '14:00', 1, 2, '+34619000001')$$,
  '42501', null, 'anon no crea reservas manuales');
select throws_ok($$select pg_temp.editar('d0000000-0000-0000-0000-000000000001', pg_temp.f(8), '14:00', 1, 2)$$,
  '42501', null, 'anon no edita reservas');
select throws_ok($$update public.reservas set estado = 'confirmada'$$, '42501', null, 'anon no cambia estados');
select throws_ok($$select count(*) from public.reservas$$, '42501', null, 'anon no lee reservas');
reset role;

-- ---------------------------------------------------------------------
-- Autenticado que NO es el dueño
-- ---------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to
  '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated", "app_metadata": {}}';

select throws_ok($$select pg_temp.manual(pg_temp.f(1), '14:00', 1, 2, '+34619000002')$$,
  '42501', 'solo_dueno', 'no-dueño no crea reservas manuales');
select throws_ok($$select pg_temp.editar('d0000000-0000-0000-0000-000000000001', pg_temp.f(8), '14:00', 1, 2)$$,
  '42501', 'solo_dueno', 'no-dueño no edita reservas');
select results_eq(
  $$with u as (update public.reservas set estado = 'confirmada' returning 1) select count(*)::int from u$$,
  array[0], 'no-dueño no cambia estados (la RLS no le deja ver ninguna)');

-- Con app_metadata.rol en user_metadata (que el usuario sí puede escribir) tampoco
set local request.jwt.claims to
  '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated", "app_metadata": {}, "user_metadata": {"rol": "dueno"}}';
select throws_ok($$select pg_temp.manual(pg_temp.f(1), '14:00', 1, 2, '+34619000003')$$,
  '42501', 'solo_dueno', 'el rol en user_metadata no sirve');
reset role;

select is(pg_temp.ocupadas(pg_temp.f(1), 1), 0, 'ni anon ni el no-dueño han creado nada');

-- ---------------------------------------------------------------------
-- Dueño
-- ---------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to
  '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated", "app_metadata": {"rol": "dueno"}}';

-- Permisos directos: solo el estado
select throws_ok($$update public.reservas set personas = 3 where id = 'd0000000-0000-0000-0000-000000000001'$$,
  '42501', null, 'dueño no cambia personas con UPDATE directo');
select throws_ok($$update public.reservas set origen = 'web'$$, '42501', null, 'dueño no cambia el origen');
select throws_ok($$delete from public.reservas where id = 'd0000000-0000-0000-0000-000000000003'$$,
  '42501', null, 'dueño no borra reservas');

-- ---------------------------------------------------------------------
-- Cambios de estado
-- ---------------------------------------------------------------------
select is(pg_temp.estado('e0000000-0000-0000-0000-000000000001', 'confirmada'), 1, 'pendiente → confirmada');
select is(pg_temp.estado('e0000000-0000-0000-0000-000000000002', 'rechazada'), 1, 'pendiente → rechazada');
select is(pg_temp.estado('e0000000-0000-0000-0000-000000000003', 'cancelada'), 1, 'pendiente → cancelada');
select is(pg_temp.estado('e0000000-0000-0000-0000-000000000004', 'cancelada'), 1, 'confirmada → cancelada');
select is(pg_temp.estado('e0000000-0000-0000-0000-000000000005', 'confirmada'), 1, 'rechazada → confirmada (recuperar)');
select is(pg_temp.estado('e0000000-0000-0000-0000-000000000006', 'confirmada'), 1, 'cancelada → confirmada (recuperar)');
select is(pg_temp.estado('e0000000-0000-0000-0000-000000000001', 'confirmada'), 1, 'confirmada → confirmada (sin cambio) no falla');

select throws_ok($$select pg_temp.estado('e0000000-0000-0000-0000-000000000007', 'pendiente')$$,
  'P0001', 'cambio_no_permitido', 'confirmada → pendiente no');
select throws_ok($$select pg_temp.estado('e0000000-0000-0000-0000-000000000007', 'rechazada')$$,
  'P0001', 'cambio_no_permitido', 'confirmada → rechazada no');
select throws_ok($$select pg_temp.estado('e0000000-0000-0000-0000-000000000008', 'pendiente')$$,
  'P0001', 'cambio_no_permitido', 'rechazada → pendiente no');
select throws_ok($$select pg_temp.estado('e0000000-0000-0000-0000-000000000008', 'cancelada')$$,
  'P0001', 'cambio_no_permitido', 'rechazada → cancelada no');
select throws_ok($$select pg_temp.estado('e0000000-0000-0000-0000-000000000009', 'pendiente')$$,
  'P0001', 'cambio_no_permitido', 'cancelada → pendiente no');
select throws_ok($$select pg_temp.estado('e0000000-0000-0000-0000-000000000009', 'rechazada')$$,
  'P0001', 'cambio_no_permitido', 'cancelada → rechazada no');
select throws_ok($$select pg_temp.estado('e0000000-0000-0000-0000-000000000009', 'borrada')$$,
  'P0001', 'cambio_no_permitido', 'estado inventado no');

-- Recuperar con aforo: 38/40 ocupadas
select throws_ok($$select pg_temp.estado('a0000000-0000-0000-0000-000000000002', 'confirmada')$$,
  'P0001', 'sin_plazas', 'recuperar 4 personas con 2 plazas libres: sin_plazas');
select is(pg_temp.estado('a0000000-0000-0000-0000-000000000003', 'confirmada'), 1,
  'recuperar 2 personas con 2 plazas libres: sí');
select is(pg_temp.ocupadas(pg_temp.f(2), 1), 40, 'la comida queda en 40/40');
select throws_ok($$select pg_temp.estado('a0000000-0000-0000-0000-000000000005', 'confirmada')$$,
  '23505', null, 'recuperar si el teléfono ya tiene otra activa en el turno: duplicado');

-- ---------------------------------------------------------------------
-- crear_reserva_manual()
-- ---------------------------------------------------------------------
select lives_ok(
  $$select pg_temp.manual(pg_temp.f(1), '14:00', 1, 4, '+34614000001', '  Luis Gómez  ', ' LUIS@Example.ES ', ' Trona ')$$,
  'reserva por teléfono');
select results_eq(
  $$select estado, origen, acepta_privacidad, ip_hash, nombre, email, comentario, personas::int
    from public.reservas where telefono = '+34614000001'$$,
  $$values ('confirmada'::text, 'telefono'::text, false, null::text, 'Luis Gómez'::text,
            'luis@example.es'::text, 'Trona'::text, 4)$$,
  'entra confirmada, con origen teléfono, sin privacidad marcada ni ip, y con los datos limpios');

-- Lo que es de la web no se aplica
select lives_ok($$select pg_temp.manual(pg_temp.martes(), '14:00', 1, 2, '+34614000002')$$,
  'en martes (día de cierre de la web) sí');
insert into public.cierres (fecha_inicio, fecha_fin, motivo) values (pg_temp.f(4), pg_temp.f(4), 'Completo');
select lives_ok($$select pg_temp.manual(pg_temp.f(4), '14:00', 1, 2, '+34614000003')$$,
  'en un día cerrado con un cierre sí');
update public.ajustes set reservas_abiertas = false;
select lives_ok($$select pg_temp.manual(pg_temp.f(5), '14:00', 1, 2, '+34614000004')$$,
  'con las reservas online cerradas sí');
update public.ajustes set reservas_abiertas = true;
select lives_ok($$select pg_temp.manual(pg_temp.f(5), '21:00', 2, 20, '+34614000005')$$,
  'más personas que el máximo por reserva de la web (10) sí');
select lives_ok($$select pg_temp.manual(pg_temp.hoy(), '13:00', 1, 2, '+34614000006')$$,
  'hoy, aunque la hora ya haya pasado o no haya antelación');
select lives_ok($$select pg_temp.manual(pg_temp.f(5), '14:10', 1, 2, '+34614000007')$$,
  'una hora del turno que no cuadra con el intervalo (14:10) sí');
select lives_ok($$select pg_temp.manual(pg_temp.hoy() + 366, '14:00', 1, 2, '+34614000008')$$,
  'dentro de un año (366 días) sí');

-- Lo que no tiene sentido, no
select throws_ok($$select pg_temp.manual(pg_temp.hoy() - 1, '14:00', 1, 2, '+34614000101')$$,
  'P0001', 'fecha_pasada', 'ayer no');
select throws_ok($$select pg_temp.manual(pg_temp.hoy() + 367, '14:00', 1, 2, '+34614000102')$$,
  'P0001', 'demasiado_lejos', 'a más de un año no');
select throws_ok($$select pg_temp.manual(pg_temp.f(5), '16:00', 1, 2, '+34614000103')$$,
  'P0001', 'hora_no_valida', 'después de la última hora del turno no');
select throws_ok($$select pg_temp.manual(pg_temp.f(5), '12:59', 1, 2, '+34614000104')$$,
  'P0001', 'hora_no_valida', 'antes de que empiece el turno no');
select throws_ok($$select pg_temp.manual(pg_temp.f(5), '14:10:30', 1, 2, '+34614000105')$$,
  'P0001', 'hora_no_valida', 'con segundos no');
select throws_ok($$select pg_temp.manual(pg_temp.f(5), '14:00', 99, 2, '+34614000106')$$,
  'P0001', 'turno_no_valido', 'un turno que no existe no');
insert into public.turnos (nombre, hora_inicio, hora_fin, intervalo_min, max_personas, dias_semana, activo)
values ('Desayuno', '09:00', '10:30', 30, 10,
        array(select g from generate_series(1, 7) g where g <> extract(isodow from pg_temp.f(5)))::smallint[], false);
select throws_ok(
  $$select pg_temp.manual(pg_temp.f(5), '09:00', (select id from public.turnos where nombre = 'Desayuno'), 2, '+34614000107')$$,
  'P0001', 'turno_no_valido', 'un turno desactivado no');
update public.turnos set activo = true where nombre = 'Desayuno';
select throws_ok(
  $$select pg_temp.manual(pg_temp.f(5), '09:00', (select id from public.turnos where nombre = 'Desayuno'), 2, '+34614000108')$$,
  'P0001', 'dia_sin_turno', 'un día que ese turno no funciona no');
select throws_ok($$select pg_temp.manual(pg_temp.f(5), '14:00', 1, 0, '+34614000109')$$,
  'P0001', 'datos_no_validos', '0 personas no');
select throws_ok($$select pg_temp.manual(pg_temp.f(5), '14:00', 1, 101, '+34614000110')$$,
  'P0001', 'datos_no_validos', 'más de 100 personas no');
select throws_ok($$select pg_temp.manual(pg_temp.f(5), '14:00', 1, 2, '604177963')$$,
  'P0001', 'datos_no_validos', 'teléfono sin normalizar no (lo normaliza el panel)');
select throws_ok($$select pg_temp.manual(pg_temp.f(5), '14:00', 1, 2, '+34614000111', 'A')$$,
  'P0001', 'datos_no_validos', 'nombre de una letra no');
select throws_ok($$select pg_temp.manual(pg_temp.f(1), '14:30', 1, 2, '+34614000001')$$,
  'P0001', 'ya_existe', 'el mismo teléfono ya tiene una activa en ese turno');

-- Aforo y forzar (f6, comida)
select lives_ok($$select pg_temp.manual(pg_temp.f(6), '14:00', 1, 36, '+34614000201')$$, '36 de 40');
select throws_ok($$select pg_temp.manual(pg_temp.f(6), '14:00', 1, 6, '+34614000202')$$,
  'P0001', 'sin_plazas', '6 más no caben: sin_plazas');
select is(
  pg_temp.detalle($$select pg_temp.manual(pg_temp.f(6), '14:00', 1, 6, '+34614000202')$$)::jsonb,
  '{"ocupadas": 36, "max_personas": 40}'::jsonb,
  'sin_plazas dice al panel cuántas hay ocupadas y el aforo');
select lives_ok($$select pg_temp.manual(pg_temp.f(6), '14:00', 1, 6, '+34614000202', p_forzar => true)$$,
  'forzando, se guarda igualmente');
select is(pg_temp.ocupadas(pg_temp.f(6), 1), 42, 'la comida queda en 42/40');
select lives_ok($$select pg_temp.manual(pg_temp.f(6), '21:00', 2, 4, '+34614000203')$$,
  'la cena del mismo día no se ve afectada');
reset role;
select is_empty(
  $$select 1 from public.disponibilidad(pg_temp.f(6), pg_temp.f(6)) where turno_id = 1$$,
  'con la comida por encima del aforo, la web no ofrece ninguna hora de comida ese día');
set local role authenticated;

-- ---------------------------------------------------------------------
-- editar_reserva() (f8, comida: 30 de otra + 4 de la que se edita)
-- ---------------------------------------------------------------------
select lives_ok($$select pg_temp.editar('d0000000-0000-0000-0000-000000000001', pg_temp.f(8), '14:00', 1, 4, ' Sin gluten ')$$,
  'cambiar solo el comentario');
select results_eq(
  $$select comentario, estado, origen, nombre, telefono from public.reservas where id = 'd0000000-0000-0000-0000-000000000001'$$,
  $$values ('Sin gluten'::text, 'pendiente'::text, 'web'::text, 'Cliente Web'::text, '+34613000001'::text)$$,
  'cambia el comentario y no toca el estado, el origen ni los datos del cliente');
select lives_ok($$select pg_temp.editar('d0000000-0000-0000-0000-000000000001', pg_temp.f(8), '14:30', 1, 6)$$,
  'cambiar la hora y subir a 6 personas (36/40)');
select throws_ok($$select pg_temp.editar('d0000000-0000-0000-0000-000000000001', pg_temp.f(8), '14:30', 1, 12)$$,
  'P0001', 'sin_plazas', 'subir a 12 (42/40): sin_plazas');
select is(
  pg_temp.detalle($$select pg_temp.editar('d0000000-0000-0000-0000-000000000001', pg_temp.f(8), '14:30', 1, 12)$$)::jsonb,
  '{"ocupadas": 30, "max_personas": 40}'::jsonb,
  'al editar, sin_plazas no cuenta la propia reserva');
select lives_ok($$select pg_temp.editar('d0000000-0000-0000-0000-000000000001', pg_temp.f(8), '14:30', 1, 12, p_forzar => true)$$,
  'forzando, sí');
select is(pg_temp.ocupadas(pg_temp.f(8), 1), 42, 'la comida queda en 42/40');
select lives_ok($$select pg_temp.editar('d0000000-0000-0000-0000-000000000001', pg_temp.f(8), '14:30', 1, 11)$$,
  'bajar personas con el turno por encima del aforo no necesita forzar');
select lives_ok($$select pg_temp.editar('d0000000-0000-0000-0000-000000000001', pg_temp.f(8), '15:00', 1, 11, 'Llegan tarde')$$,
  'cambiar hora y comentario sin cambiar de turno ni subir personas tampoco');
select lives_ok($$select pg_temp.editar('d0000000-0000-0000-0000-000000000001', pg_temp.f(8), '21:00', 2, 11)$$,
  'pasarla a la cena');
select results_eq(
  $$select turno_id::int, hora from public.reservas where id = 'd0000000-0000-0000-0000-000000000001'$$,
  $$values (2, '21:00'::time)$$, 'ahora es de la cena a las 21:00');
update public.reservas set estado = 'confirmada' where id = 'd0000000-0000-0000-0000-000000000003'; -- recuperar 2 (32/40)
select throws_ok($$select pg_temp.editar('d0000000-0000-0000-0000-000000000001', pg_temp.f(8), '14:00', 1, 11)$$,
  'P0001', 'sin_plazas', 'volver a la comida con 11 (32 + 11 > 40): sin_plazas');
select throws_ok($$select pg_temp.editar('d0000000-0000-0000-0000-000000000001', pg_temp.f(8), '19:00', 2, 11)$$,
  'P0001', 'hora_no_valida', 'una hora fuera de la cena no');
select throws_ok($$select pg_temp.editar('d0000000-0000-0000-0000-000000000001', pg_temp.hoy() - 1, '21:00', 2, 11)$$,
  'P0001', 'fecha_pasada', 'moverla a ayer no');
select throws_ok($$select pg_temp.editar('d0000000-0000-0000-0000-000000000001', pg_temp.hoy() + 367, '21:00', 2, 11)$$,
  'P0001', 'demasiado_lejos', 'moverla a más de un año no');
select throws_ok($$select pg_temp.editar('d0000000-0000-0000-0000-000000000001', pg_temp.f(9), '13:30', 1, 11)$$,
  'P0001', 'ya_existe', 'moverla a un turno donde ese teléfono ya tiene otra no');
select throws_ok($$select pg_temp.editar('d0000000-0000-0000-0000-000000000001', pg_temp.f(8), '21:00', 2, 0)$$,
  'P0001', 'datos_no_validos', '0 personas no');
select throws_ok($$select pg_temp.editar('d0000000-0000-0000-0000-000000000001', pg_temp.f(8), '21:00', 2, 11, repeat('x', 501))$$,
  'P0001', 'datos_no_validos', 'comentario de más de 500 caracteres no');
select throws_ok($$select pg_temp.editar('00000000-0000-0000-0000-000000000000', pg_temp.f(8), '21:00', 2, 2)$$,
  'P0001', 'no_existe', 'una reserva que no existe');
select throws_ok($$select pg_temp.editar('e0000000-0000-0000-0000-000000000009', pg_temp.f(2), '21:00', 2, 2)$$,
  'P0001', 'no_editable', 'una cancelada no se edita');
select throws_ok($$select pg_temp.editar('e0000000-0000-0000-0000-000000000002', pg_temp.f(2), '21:00', 2, 2)$$,
  'P0001', 'no_editable', 'una rechazada no se edita');
select throws_ok($$select pg_temp.editar('d0000000-0000-0000-0000-000000000005', pg_temp.hoy() - 1, '14:00', 1, 2, 'x')$$,
  'P0001', 'no_editable', 'una de un día pasado no se edita');

-- Turno desactivado: si no cambia el hueco, se puede editar; si cambia la hora, no
update public.turnos set activo = false where id = 2;
select lives_ok($$select pg_temp.editar('d0000000-0000-0000-0000-000000000001', pg_temp.f(8), '21:00', 2, 10, 'ok')$$,
  'en un turno ya desactivado se puede cambiar el comentario y bajar personas');
select throws_ok($$select pg_temp.editar('d0000000-0000-0000-0000-000000000001', pg_temp.f(8), '21:30', 2, 10)$$,
  'P0001', 'turno_no_valido', 'pero no cambiarle la hora');
update public.turnos set activo = true where id = 2;

-- ---------------------------------------------------------------------
-- Turnos: datos imposibles
-- ---------------------------------------------------------------------
select throws_ok(
  $$insert into public.turnos (nombre, hora_inicio, hora_fin, intervalo_min, max_personas) values ('Merienda', '17:00', '18:20', 30, 10)$$,
  '23514', null, 'un horario que no cuadra con el intervalo no');
select throws_ok($$update public.turnos set hora_fin = '15:20' where id = 1$$,
  '23514', null, 'tampoco al editar (13:00–15:20 cada 30)');
select throws_ok(
  $$insert into public.turnos (nombre, hora_inicio, hora_fin, intervalo_min, max_personas) values ('Tarde', '15:00', '16:00', 30, 10)$$,
  'P0001', 'turnos_solapados', 'un turno que se solapa con la comida no');
select throws_ok(
  $$insert into public.turnos (nombre, hora_inicio, hora_fin, intervalo_min, max_personas) values ('Tarde', '15:30', '16:30', 30, 10)$$,
  'P0001', 'turnos_solapados', 'uno que empieza justo en la última hora de la comida tampoco');
select lives_ok(
  $$insert into public.turnos (nombre, hora_inicio, hora_fin, intervalo_min, max_personas, dias_semana) values ('Merienda', '16:00', '17:00', 30, 10, '{6}')$$,
  'uno que no se solapa sí');
select lives_ok(
  $$insert into public.turnos (nombre, hora_inicio, hora_fin, intervalo_min, max_personas, dias_semana) values ('Tapas', '16:30', '17:30', 30, 10, '{7}')$$,
  'a la misma hora, pero otro día, sí');
select throws_ok($$update public.turnos set dias_semana = '{6,7}' where nombre = 'Tapas'$$,
  'P0001', 'turnos_solapados', 'si pasan a compartir día, no');
select lives_ok(
  $$insert into public.turnos (nombre, hora_inicio, hora_fin, intervalo_min, max_personas, activo) values ('Viejo', '16:30', '17:30', 30, 10, false)$$,
  'un turno desactivado no cuenta para el solape');
select throws_ok($$update public.turnos set activo = true where nombre = 'Viejo'$$,
  'P0001', 'turnos_solapados', 'pero al activarlo, sí');
select throws_ok($$update public.turnos set hora_inicio = '15:00' where nombre = 'Merienda'$$,
  'P0001', 'turnos_solapados', 'ni al editar las horas');

-- ---------------------------------------------------------------------
-- Ajustes y cierres
-- ---------------------------------------------------------------------
select throws_ok($$update public.ajustes set dias_cierre = '{1,2,3,4,5,6,7}'$$,
  '23514', null, 'no se pueden cerrar los 7 días');
select throws_ok($$update public.ajustes set dias_cierre = '{7,6,5,4,3,2,1,1}'$$,
  '23514', null, 'ni con los días desordenados o repetidos');
select lives_ok($$update public.ajustes set dias_cierre = '{1,2,3,4,5,6}'$$, '6 días sí');
update public.ajustes set dias_cierre = '{2}';

select lives_ok($$insert into public.cierres (fecha_inicio, fecha_fin) values (pg_temp.f(12), pg_temp.f(12))$$,
  'cerrar un día');
select throws_ok($$insert into public.cierres (fecha_inicio, fecha_fin, motivo) values (pg_temp.f(12), pg_temp.f(12), 'Otra vez')$$,
  '23505', null, 'cerrar el mismo día dos veces no');
select lives_ok($$insert into public.cierres (fecha_inicio, fecha_fin, turno_id) values (pg_temp.f(12), pg_temp.f(12), 1)$$,
  'cerrar la comida de ese día (distinto de todo el día) sí');
select throws_ok($$insert into public.cierres (fecha_inicio, fecha_fin, turno_id) values (pg_temp.f(12), pg_temp.f(12), 1)$$,
  '23505', null, 'pero no dos veces');
reset role;

-- ---------------------------------------------------------------------
-- Origen y privacidad (como postgres)
-- ---------------------------------------------------------------------
select throws_ok(
  $$insert into public.reservas (fecha, hora, turno_id, personas, nombre, telefono, acepta_privacidad)
    values (pg_temp.f(10), '14:00', 1, 2, 'Web', '+34615000001', false)$$,
  '23514', null, 'una reserva de la web sin aceptar la privacidad no');
select throws_ok(
  $$insert into public.reservas (fecha, hora, turno_id, personas, nombre, telefono, acepta_privacidad, origen)
    values (pg_temp.f(10), '14:00', 1, 2, 'Web', '+34615000002', true, 'instagram')$$,
  '23514', null, 'un origen inventado no');
select results_eq($$select count(*)::int from public.reservas where origen = 'web' and not acepta_privacidad$$,
  array[0], 'ninguna de la web sin privacidad');

-- Anti-abuso: las de teléfono no cuentan en el límite de 3 por teléfono y día de la web
set local request.jwt.claims to '{"app_metadata": {"rol": "dueno"}}';
select pg_temp.manual(pg_temp.f(10), '14:00', 1, 2, '+34616000001');
select pg_temp.manual(pg_temp.f(10), '21:00', 2, 2, '+34616000001');
select pg_temp.manual(pg_temp.f(11), '14:00', 1, 2, '+34616000001');
select lives_ok(
  $$select public.crear_reserva(pg_temp.f(11), '21:00', 2::smallint, 2::smallint, 'Cliente', '+34616000001',
                                null, null, true, null)$$,
  'con 3 reservas por teléfono hoy, el mismo cliente aún puede pedir por la web');

-- ---------------------------------------------------------------------
-- Aviso en tiempo real: Broadcast en el canal privado 'panel:reservas'
-- (sin Postgres Changes: con él, a anon le llegaba un aviso vacío por cambio)
-- ---------------------------------------------------------------------
create function pg_temp.avisos() returns int
language sql stable as $$
  select count(*)::int from realtime.messages where topic = 'panel:reservas'
$$;

select is_empty($$select 1 from pg_publication_tables where pubname = 'supabase_realtime'$$,
  'ninguna tabla en la publicación de Postgres Changes');

select ok(pg_temp.avisos() > 0, 'los cambios de reservas de este test han dejado avisos en el canal');
select is_empty(
  $$select 1 from realtime.messages
    where topic = 'panel:reservas'
      and not (private and extension = 'broadcast' and event = 'reserva')$$,
  'todos los avisos son broadcast, privados y con el evento "reserva"');
select is_empty(
  $$select k from realtime.messages, jsonb_object_keys(payload) k
    where topic = 'panel:reservas' and k not in ('id', 'reserva_id', 'cambio', 'fecha', 'fecha_anterior')$$,
  'los avisos solo llevan id, reserva_id, cambio, fecha y fecha_anterior (ningún dato personal)');
select ok(
  exists (select 1 from realtime.messages
          where topic = 'panel:reservas' and payload ->> 'reserva_id' = 'd0000000-0000-0000-0000-000000000001'
            and payload ->> 'cambio' = 'update'),
  'una edición hecha por el dueño (editar_reserva) deja aviso');
select ok(
  exists (select 1 from realtime.messages
          where topic = 'panel:reservas' and payload ->> 'reserva_id' = 'e0000000-0000-0000-0000-000000000001'
            and payload ->> 'cambio' = 'update'),
  'un cambio de estado hecho por el dueño (su rol authenticated) deja aviso');

select set_config('t.avisos', pg_temp.avisos()::text, true);
update public.reservas set ip_hash = repeat('a', 32) where id = 'd0000000-0000-0000-0000-000000000002';
select is(pg_temp.avisos(), current_setting('t.avisos')::int, 'cambiar solo ip_hash (RGPD) no avisa');
select pg_temp.manual(pg_temp.f(11), '21:00', 2, 2, '+34617000001');
select is(pg_temp.avisos(), current_setting('t.avisos')::int + 1, 'una reserva nueva deja exactamente un aviso');

-- Una sola política en realtime.messages: leer (unirse) el canal del panel, solo authenticated
select is(
  array(select (p.polname || ' | ' || p.polcmd::text || ' | ' || array_to_string(p.polroles::regrole[], ','))::text
        from pg_policy p where p.polrelid = 'realtime.messages'::regclass),
  array['solo el dueño escucha el canal del panel | r | authenticated'],
  'realtime.messages: solo la política de lectura del dueño (nadie puede enviar)');

-- Quién puede leer el canal (Realtime hace esta misma comprobación al unirse)
set local realtime.topic to 'panel:reservas';

set local role anon;
select is_empty($$select 1 from realtime.messages where topic = 'panel:reservas'$$, 'anon no puede leer el canal');
select pg_temp.detalle($$select realtime.send('{"falso": true}'::jsonb, 'reserva', 'panel:reservas', true)$$);
select throws_ok(
  $$insert into realtime.messages (topic, extension, event, payload, private)
    values ('panel:reservas', 'broadcast', 'reserva', '{"falso": true}', true)$$,
  '42501', null, 'anon no puede enviar avisos falsos');
reset role;

set local role authenticated;
set local request.jwt.claims to
  '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated", "app_metadata": {}}';
select is_empty($$select 1 from realtime.messages where topic = 'panel:reservas'$$, 'el no-dueño no puede leer el canal');

set local request.jwt.claims to
  '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated", "app_metadata": {"rol": "dueno"}}';
select isnt_empty($$select 1 from realtime.messages where topic = 'panel:reservas'$$, 'el dueño sí puede leer el canal');
select throws_ok(
  $$insert into realtime.messages (topic, extension, event, payload, private)
    values ('panel:reservas', 'broadcast', 'reserva', '{"falso": true}', true)$$,
  '42501', null, 'ni el dueño puede enviar avisos a mano');
set local realtime.topic to 'otro:canal';
select is_empty($$select 1 from realtime.messages$$, 'el dueño no puede leer otros canales');
reset role;

select is(
  (select count(*)::int from realtime.messages where payload ? 'falso'),
  0, 'ningún aviso falso ha llegado al canal');

select * from finish();
rollback;
