-- =====================================================================
-- Permisos explícitos para service_role (las Edge Functions).
--
-- En los proyectos nuevos de Supabase, las tablas nuevas de public NO dan
-- permisos automáticos a anon / authenticated / service_role: hay que darlos
-- con GRANT. La primera migración ya lo hacía para authenticated (el dueño),
-- pero no para service_role, y en producción las funciones fallaban con
-- "permission denied for table turnos" (29/11/2026).
--
-- Solo service_role. A anon y authenticated no se les da nada aquí.
-- =====================================================================

-- Tablas que usan las Edge Functions (directamente o a través de
-- disponibilidad() y crear_reserva(), que son security invoker).
grant select, insert, update, delete
  on public.turnos, public.ajustes, public.cierres, public.reservas, public.push_suscripciones
  to service_role;

grant usage, select
  on sequence public.turnos_id_seq, public.cierres_id_seq, public.push_suscripciones_id_seq
  to service_role;

-- Ya se daba en 20261129100000_reservas.sql; se repite aquí para que todos los
-- permisos de service_role queden juntos y explícitos.
grant execute on function public.disponibilidad(date, date, timestamptz) to service_role;
grant execute on function public.crear_reserva(date, time, smallint, smallint, text, text, text, text, boolean, text, timestamptz)
  to service_role;
