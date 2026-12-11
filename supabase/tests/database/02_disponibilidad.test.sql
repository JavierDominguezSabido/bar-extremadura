-- disponibilidad(): días de cierre, cierres, turnos, antelación, aforo y
-- zona horaria. "Ahora" fijo: viernes 4/12/2026 a las 11:00 en Madrid.
-- Turnos de la migración: 1 = Comida 13:00–15:30, 2 = Cena 20:30–23:00,
-- cada 30 min, 40 personas. Ajustes: martes cerrado, 2 h, 30 días, 10 pers.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Disponibilidad de un solo día
create function pg_temp.d(p_dia date, p_ahora timestamptz default '2026-12-04 11:00 Europe/Madrid')
returns table (fecha date, turno_id smallint, turno text, hora time, max_personas integer)
language sql as $$ select * from public.disponibilidad(p_dia, p_dia, p_ahora) $$;

-- Horas de un turno en un día, como texto 'HH:MI'
create function pg_temp.horas(p_dia date, p_turno int, p_ahora timestamptz default '2026-12-04 11:00 Europe/Madrid')
returns text[]
language sql as $$
  select coalesce(array_agg(to_char(hora, 'HH24:MI') order by hora), '{}')
  from pg_temp.d(p_dia, p_ahora) where turno_id = p_turno
$$;

create function pg_temp.n(p_dia date, p_ahora timestamptz default '2026-12-04 11:00 Europe/Madrid')
returns int
language sql as $$ select count(*)::int from pg_temp.d(p_dia, p_ahora) $$;

create sequence pg_temp.tel;

-- Inserta p_cuantas reservas de p_personas cada una (teléfonos distintos)
create function pg_temp.ocupar(p_dia date, p_turno int, p_cuantas int, p_personas int, p_estado text default 'pendiente')
returns void
language sql as $$
  insert into public.reservas (fecha, hora, turno_id, personas, nombre, telefono, estado, acepta_privacidad)
  select p_dia, (select hora_inicio from public.turnos where id = p_turno), p_turno, p_personas,
         'Cliente ' || i, '+3461' || lpad(nextval('pg_temp.tel')::text, 7, '0'),
         p_estado, true
  from generate_series(1, p_cuantas) i
$$;

-- ---------------------------------------------------------------------
-- Horas generadas
-- ---------------------------------------------------------------------
select is(pg_temp.horas('2026-12-05', 1), array['13:00', '13:30', '14:00', '14:30', '15:00', '15:30'],
  'sábado: comida de 13:00 a 15:30 cada 30 min (la de fin incluida)');
select is(pg_temp.horas('2026-12-05', 2), array['20:30', '21:00', '21:30', '22:00', '22:30', '23:00'],
  'sábado: cena de 20:30 a 23:00 cada 30 min');
select is(pg_temp.n('2026-12-05'), 12, 'sábado: 12 horas en total');
select is((select array_agg(distinct max_personas) from pg_temp.d('2026-12-05')), array[10],
  'sin reservas, cada hora admite el máximo por reserva (10)');

-- (Desde la fase 4 el horario tiene que cuadrar con el intervalo: 06_panel.test.sql)
update public.turnos set intervalo_min = 20, hora_fin = '15:20' where id = 1;
select is(pg_temp.horas('2026-12-05', 1),
  array['13:00', '13:20', '13:40', '14:00', '14:20', '14:40', '15:00', '15:20'],
  'intervalo de 20 min (13:00–15:20): la última es 15:20');
update public.turnos set intervalo_min = 30, hora_fin = '15:30' where id = 1;

-- ---------------------------------------------------------------------
-- Días de cierre semanales, rango y reservas abiertas
-- ---------------------------------------------------------------------
select is(pg_temp.n('2026-12-08'), 0, 'martes cerrado');
select is(pg_temp.n('2026-12-07'), 12, 'lunes abierto');
update public.ajustes set dias_cierre = '{1,2}';
select is(pg_temp.n('2026-12-07'), 0, 'si se añade el lunes a dias_cierre, el lunes cierra');
update public.ajustes set dias_cierre = '{}';
select is(pg_temp.n('2026-12-08'), 12, 'sin días de cierre, el martes abre');
update public.ajustes set dias_cierre = '{2}';

select is(pg_temp.n('2026-12-03'), 0, 'ayer: nada');
select is(pg_temp.n('2027-01-03'), 12, 'hoy + 30 días (domingo 3/1): abierto');
select is(pg_temp.n('2027-01-04'), 0, 'hoy + 31 días: fuera de rango');
select is((select count(*)::int from public.disponibilidad('2026-12-04', '2027-02-05', '2026-12-04 11:00 Europe/Madrid')),
  0, 'rango de más de 62 días: nada');
select is((select count(*)::int from public.disponibilidad('2026-12-06', '2026-12-05', '2026-12-04 11:00 Europe/Madrid')),
  0, 'rango al revés: nada');
select is((select count(*)::int from public.disponibilidad('2026-12-04', '2027-01-04', '2026-12-04 11:00 Europe/Madrid')),
  27 * 12, 'de hoy a hoy + 30: 31 días, 4 martes fuera = 27 días × 12 horas');

update public.ajustes set reservas_abiertas = false;
select is(pg_temp.n('2026-12-05'), 0, 'reservas_abiertas = false: nada');
update public.ajustes set reservas_abiertas = true;

-- ---------------------------------------------------------------------
-- Turnos: activo y dias_semana
-- ---------------------------------------------------------------------
update public.turnos set activo = false where id = 2;
select is(pg_temp.horas('2026-12-05', 2), '{}'::text[], 'turno inactivo: no aparece');
select is(pg_temp.n('2026-12-05'), 6, 'turno inactivo: solo queda la comida');
update public.turnos set activo = true where id = 2;

update public.turnos set dias_semana = '{5,6}' where id = 2;   -- cena solo viernes y sábado
select is(pg_temp.n('2026-12-05'), 12, 'cena solo vie/sáb: el sábado hay cena');
select is(pg_temp.horas('2026-12-06', 2), '{}'::text[], 'cena solo vie/sáb: el domingo no hay cena');
select is(pg_temp.horas('2026-12-06', 1), array['13:00', '13:30', '14:00', '14:30', '15:00', '15:30'],
  'cena solo vie/sáb: el domingo sí hay comida');
update public.turnos set dias_semana = '{1,2,3,4,5,6,7}' where id = 2;

-- ---------------------------------------------------------------------
-- Cierres
-- ---------------------------------------------------------------------
insert into public.cierres (fecha_inicio, fecha_fin, motivo) values ('2026-12-05', '2026-12-05', 'Boda');
select is(pg_temp.n('2026-12-05'), 0, 'cierre de todo el día');
delete from public.cierres;

insert into public.cierres (fecha_inicio, fecha_fin, turno_id, motivo) values ('2026-12-06', '2026-12-06', 2, 'Sin cena');
select is(pg_temp.horas('2026-12-06', 2), '{}'::text[], 'cierre de un turno: la cena no sale');
select is(pg_temp.n('2026-12-06'), 6, 'cierre de un turno: la comida sí');
delete from public.cierres;

insert into public.cierres (fecha_inicio, fecha_fin, motivo) values ('2026-12-10', '2026-12-12', 'Vacaciones');
select is(pg_temp.n('2026-12-09') + pg_temp.n('2026-12-13'), 24, 'vacaciones: el día antes y el después, abiertos');
select is(pg_temp.n('2026-12-10') + pg_temp.n('2026-12-11') + pg_temp.n('2026-12-12'), 0,
  'vacaciones del 10 al 12: los tres días cerrados');
delete from public.cierres;

insert into public.cierres (fecha_inicio, fecha_fin, motivo) values ('2026-12-04', '2026-12-04', 'Completo');
select is(pg_temp.n('2026-12-04'), 0, '"Cerrar reservas hoy": hoy no queda nada');
select is(pg_temp.n('2026-12-05'), 12, '"Cerrar reservas hoy": mañana abre normal');
delete from public.cierres;

-- ---------------------------------------------------------------------
-- Antelación mínima (2 h) y "hoy"
-- ---------------------------------------------------------------------
select is((pg_temp.horas('2026-12-04', 1))[1], '13:00', 'a las 11:00, la primera hora de hoy es 13:00 (justo 2 h)');
select is((pg_temp.horas('2026-12-04', 1, '2026-12-04 11:01 Europe/Madrid'))[1], '13:30', 'a las 11:01 ya es 13:30');
select is(pg_temp.horas('2026-12-04', 1, '2026-12-04 12:55 Europe/Madrid'), array['15:00', '15:30'],
  'a las 12:55 solo quedan 15:00 y 15:30');
select is(pg_temp.horas('2026-12-04', 1, '2026-12-04 13:31 Europe/Madrid'), '{}'::text[],
  'a las 13:31 ya no queda comida hoy');
select is((pg_temp.horas('2026-12-04', 2, '2026-12-04 13:31 Europe/Madrid'))[1], '20:30', '…pero sí cena');
update public.ajustes set antelacion_min_horas = 0;
select is((pg_temp.horas('2026-12-04', 1, '2026-12-04 14:00 Europe/Madrid'))[1], '14:00', 'con antelación 0, la hora actual vale');
update public.ajustes set antelacion_min_horas = 2;

-- Medianoche: a las 00:30 en Madrid en UTC todavía es el día anterior
select is(pg_temp.n('2026-12-03', '2026-12-04 00:30 Europe/Madrid'), 0, 'a las 00:30 del 4, el día 3 ya pasó');
select is(pg_temp.n('2026-12-04', '2026-12-04 00:30 Europe/Madrid'), 12, 'a las 00:30 del 4, el 4 entero disponible');
select is(pg_temp.n('2026-12-04', '2026-12-04 23:30 Europe/Madrid'), 0, 'a las 23:30 ya no queda nada hoy');

-- Cambio de hora (28/3/2027 a las 02:00 pasa a 03:00, UTC+1 → UTC+2)
select is((pg_temp.horas('2027-03-28', 1, '2027-03-28 11:00 Europe/Madrid'))[1], '13:00',
  'día del cambio de hora de marzo, 11:00 → primera 13:00');
select is((pg_temp.horas('2027-03-28', 1, '2027-03-28 11:30 Europe/Madrid'))[1], '13:30',
  'día del cambio de hora de marzo, 11:30 → primera 13:30 (con UTC+1 fijo saldría 13:00)');
select is((pg_temp.horas('2027-03-28', 1, '2027-03-28 09:30+00'))[1], '13:30',
  'lo mismo dado en UTC (09:30 UTC = 11:30 en Madrid)');
-- Cambio de hora de octubre (31/10/2027, UTC+2 → UTC+1)
select is((pg_temp.horas('2027-10-31', 1, '2027-10-31 10:30+00'))[1], '13:30',
  'día del cambio de hora de octubre: 10:30 UTC = 11:30 en Madrid → primera 13:30');

-- ---------------------------------------------------------------------
-- Aforo (40 por turno; pendientes y confirmadas ocupan, el resto no)
-- ---------------------------------------------------------------------
select pg_temp.ocupar('2026-12-05', 1, 19, 2);                -- 38 personas pendientes en la comida
select is((select array_agg(distinct max_personas) from pg_temp.d('2026-12-05') where turno_id = 1), array[2],
  'comida con 38 de 40: cada hora admite 2');
select is((select array_agg(distinct max_personas) from pg_temp.d('2026-12-05') where turno_id = 2), array[10],
  'la cena no se ve afectada');
select pg_temp.ocupar('2026-12-05', 1, 1, 2, 'confirmada');   -- 40 de 40
select is(pg_temp.horas('2026-12-05', 1), '{}'::text[], 'comida llena (40 de 40): desaparece');
select is(pg_temp.n('2026-12-05'), 6, 'comida llena: solo queda la cena');

select pg_temp.ocupar('2026-12-06', 2, 10, 4, 'rechazada');
select pg_temp.ocupar('2026-12-06', 2, 10, 4, 'cancelada');
select is((select array_agg(distinct max_personas) from pg_temp.d('2026-12-06') where turno_id = 2), array[10],
  'rechazadas y canceladas no ocupan plaza');

update public.ajustes set max_personas_reserva = 4;
select is((select array_agg(distinct max_personas) from pg_temp.d('2026-12-07')), array[4],
  'max_personas nunca supera el máximo por reserva');
update public.ajustes set max_personas_reserva = 10;

select * from finish();
rollback;
