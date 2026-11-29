-- Mantenimiento RGPD: ip_hash a null a los 7 días y borrado a los 12 meses.
-- "Ahora" fijo: 4/12/2026 a las 11:00 en Madrid.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into public.reservas
  (created_at, fecha, hora, turno_id, personas, nombre, telefono, acepta_privacidad, ip_hash)
values
  ('2026-11-27 10:59 Europe/Madrid', '2026-12-10', '14:00', 1, 2, 'IP de hace 7 días y 1 min', '+34600000001', true, repeat('a', 64)),
  ('2026-11-27 11:01 Europe/Madrid', '2026-12-10', '14:00', 1, 2, 'IP de hace casi 7 días',    '+34600000002', true, repeat('b', 64)),
  ('2025-11-01 12:00 Europe/Madrid', '2025-12-03', '14:00', 1, 2, 'Reserva de hace 12 meses y 1 día', '+34600000003', true, null),
  ('2025-11-01 12:00 Europe/Madrid', '2025-12-04', '14:00', 1, 2, 'Reserva de hace 12 meses justos',  '+34600000004', true, null);

select results_eq(
  $$select ips_borradas, reservas_borradas from private.mantenimiento_rgpd('2026-12-04 11:00 Europe/Madrid')$$,
  $$values (1, 1)$$,
  'borra 1 ip_hash y 1 reserva');

select is((select ip_hash from public.reservas where telefono = '+34600000001'), null, 'ip_hash de más de 7 días: borrado');
select is((select ip_hash from public.reservas where telefono = '+34600000002'), repeat('b', 64), 'ip_hash de menos de 7 días: se queda');
select is((select count(*)::int from public.reservas where telefono = '+34600000001'), 1, 'la reserva sigue, solo pierde la IP');
select is((select count(*)::int from public.reservas where telefono = '+34600000003'), 0, 'reserva de hace más de 12 meses: borrada');
select is((select count(*)::int from public.reservas where telefono = '+34600000004'), 1, 'reserva de hace 12 meses justos: se queda');

select results_eq(
  $$select schedule, active from cron.job where jobname = 'mantenimiento-rgpd'$$,
  $$values ('30 3 * * *'::text, true)$$,
  'el trabajo de pg_cron está programado todos los días');

select * from finish();
rollback;
