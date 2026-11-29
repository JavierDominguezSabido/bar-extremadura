-- =====================================================================
-- Mantenimiento RGPD (todos los días, con pg_cron):
--   · ip_hash a null a los 7 días de crear la solicitud (ya no hace falta
--     para el límite por IP, que mira solo la última hora).
--   · Borrado de las reservas de hace más de 12 meses (por fecha de la
--     reserva, en Europe/Madrid).
-- =====================================================================

create function private.mantenimiento_rgpd(p_ahora timestamptz default now())
returns table (ips_borradas integer, reservas_borradas integer)
language plpgsql
volatile
set search_path = ''
as $$
begin
  update public.reservas
     set ip_hash = null
   where ip_hash is not null
     and created_at < p_ahora - interval '7 days';
  get diagnostics ips_borradas = row_count;

  delete from public.reservas
   where fecha < ((p_ahora at time zone 'Europe/Madrid')::date - interval '12 months')::date;
  get diagnostics reservas_borradas = row_count;

  return next;
end
$$;
revoke all on function private.mantenimiento_rgpd(timestamptz) from public;

create extension if not exists pg_cron with schema pg_catalog;

-- 03:30 UTC (04:30/05:30 en Madrid). cron.schedule con nombre sustituye el trabajo si ya existe.
select cron.schedule(
  'mantenimiento-rgpd',
  '30 3 * * *',
  $$ select * from private.mantenimiento_rgpd() $$
);
