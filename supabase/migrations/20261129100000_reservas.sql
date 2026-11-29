-- =====================================================================
-- Fase 2 · Reservas: tablas, RLS y funciones
--
-- Fechas y horas de reserva = hora de pared en Europe/Madrid
-- (fecha date + hora time, sin zona). Para compararlas con "ahora":
--   (fecha + hora) at time zone 'Europe/Madrid'   -> timestamptz
-- Días de la semana en ISO: 1 = lunes … 7 = domingo (martes = 2).
--
-- El anónimo no tiene ningún permiso. El dueño (usuario autenticado con
-- app_metadata.rol = 'dueno') puede todo. Las Edge Functions usan la
-- service role, que se salta RLS y es la única que puede llamar a
-- disponibilidad() y crear_reserva().
-- =====================================================================

-- ---------------------------------------------------------------------
-- Esquema privado (no expuesto por la API) para funciones auxiliares
-- ---------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;  -- las políticas RLS llaman a private.es_dueno()

-- ¿El usuario actual es el dueño? app_metadata solo lo puede escribir la service role.
create function private.es_dueno()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'rol') = 'dueno', false)
$$;
revoke all on function private.es_dueno() from public;
grant execute on function private.es_dueno() to authenticated;

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end
$$;
revoke all on function private.set_updated_at() from public;

-- ---------------------------------------------------------------------
-- turnos
-- ---------------------------------------------------------------------
create table public.turnos (
  id            smallint generated always as identity primary key,
  nombre        text       not null check (char_length(btrim(nombre)) between 1 and 40),
  hora_inicio   time(0)    not null,
  hora_fin      time(0)    not null,   -- última hora a la que se puede reservar (no la de cierre)
  intervalo_min smallint   not null default 15 check (intervalo_min in (5, 10, 15, 20, 30, 60)),
  max_personas  smallint   not null check (max_personas between 1 and 500),  -- aforo del turno
  dias_semana   smallint[] not null default '{1,2,3,4,5,6,7}'
                check (cardinality(dias_semana) > 0
                       and dias_semana <@ '{1,2,3,4,5,6,7}'::smallint[]),
  activo        boolean    not null default true,
  orden         smallint   not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint turnos_horas_ok check (hora_fin >= hora_inicio)  -- ningún turno cruza medianoche
);

create trigger turnos_updated_at before update on public.turnos
  for each row execute function private.set_updated_at();

-- Turnos provisionales (los confirma el dueño y los cambia desde el panel).
-- El martes no hace falta quitarlo aquí: lo cierra ajustes.dias_cierre.
insert into public.turnos (nombre, hora_inicio, hora_fin, intervalo_min, max_personas, orden) values
  ('Comida', '13:00', '15:30', 30, 40, 1),
  ('Cena',   '20:30', '23:00', 30, 40, 2);

-- ---------------------------------------------------------------------
-- ajustes (una sola fila)
-- ---------------------------------------------------------------------
create table public.ajustes (
  id                   boolean    primary key default true check (id),  -- fuerza fila única
  dias_cierre          smallint[] not null default '{2}'                -- martes
                       check (dias_cierre <@ '{1,2,3,4,5,6,7}'::smallint[]),
  antelacion_min_horas smallint   not null default 2  check (antelacion_min_horas between 0 and 168),
  dias_max_antelacion  smallint   not null default 30 check (dias_max_antelacion between 1 and 365),
  max_personas_reserva smallint   not null default 10 check (max_personas_reserva between 1 and 100),
  reservas_abiertas    boolean    not null default true,
  updated_at           timestamptz not null default now()
);

insert into public.ajustes default values;

create trigger ajustes_updated_at before update on public.ajustes
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------
-- cierres (vacaciones, festivos, "cerrar reservas hoy")
-- "Cerrar reservas hoy" = fecha_inicio = fecha_fin = hoy, turno_id null.
-- ---------------------------------------------------------------------
create table public.cierres (
  id           bigint   generated always as identity primary key,
  fecha_inicio date     not null,
  fecha_fin    date     not null,
  turno_id     smallint references public.turnos (id) on delete cascade,  -- null = todo el día
  motivo       text     check (motivo is null or char_length(motivo) <= 120),
  created_at   timestamptz not null default now(),
  constraint cierres_rango_ok check (fecha_fin >= fecha_inicio and fecha_fin - fecha_inicio <= 366)
);

create index cierres_fechas_idx on public.cierres (fecha_fin, fecha_inicio);

-- ---------------------------------------------------------------------
-- reservas
-- ---------------------------------------------------------------------
create table public.reservas (
  id                uuid     primary key default gen_random_uuid(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  fecha             date     not null,
  hora              time(0)  not null,
  turno_id          smallint not null references public.turnos (id) on delete restrict,
  personas          smallint not null check (personas between 1 and 100),
  nombre            text     not null check (char_length(btrim(nombre)) between 2 and 80),
  telefono          text     not null check (telefono ~ '^\+[1-9][0-9]{7,14}$'),  -- E.164
  email             text     check (email is null
                                    or (char_length(email) <= 254
                                        and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  comentario        text     check (comentario is null or char_length(comentario) <= 500),
  estado            text     not null default 'pendiente'
                    check (estado in ('pendiente', 'confirmada', 'rechazada', 'cancelada')),
  acepta_privacidad boolean  not null check (acepta_privacidad),
  ip_hash           text     check (ip_hash is null or ip_hash ~ '^[0-9a-f]{32,64}$')  -- se borra a los 7 días
);

create trigger reservas_updated_at before update on public.reservas
  for each row execute function private.set_updated_at();

-- Aforo: personas activas por día y turno (lo usan disponibilidad y crear_reserva)
create index reservas_aforo_idx on public.reservas (fecha, turno_id) include (personas)
  where estado in ('pendiente', 'confirmada');
-- Panel: reservas de un día por hora (y purga por fecha)
create index reservas_fecha_hora_idx on public.reservas (fecha, hora);
-- Anti-abuso
create index reservas_telefono_idx on public.reservas (telefono, created_at desc);
create index reservas_ip_idx on public.reservas (ip_hash, created_at desc) where ip_hash is not null;
-- Doble envío: un teléfono no puede tener dos solicitudes activas en el mismo día y turno
create unique index reservas_una_activa_por_turno on public.reservas (fecha, turno_id, telefono)
  where estado in ('pendiente', 'confirmada');

-- ---------------------------------------------------------------------
-- push_suscripciones (dispositivos del dueño)
-- ---------------------------------------------------------------------
create table public.push_suscripciones (
  id          bigint generated always as identity primary key,
  user_id     uuid   not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint    text   not null unique
              check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh      text   not null check (char_length(p256dh) between 80 and 100),  -- 65 bytes en base64url
  auth        text   not null check (char_length(auth) between 16 and 30),     -- 16 bytes en base64url
  dispositivo text   check (dispositivo is null or char_length(dispositivo) <= 120),
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Permisos y RLS
-- Supabase da por defecto permisos a anon/authenticated en public: se quitan
-- y se dan solo los necesarios. La service role se salta RLS.
-- ---------------------------------------------------------------------
alter table public.turnos             enable row level security;
alter table public.ajustes            enable row level security;
alter table public.cierres            enable row level security;
alter table public.reservas           enable row level security;
alter table public.push_suscripciones enable row level security;

revoke all on public.turnos, public.ajustes, public.cierres, public.reservas, public.push_suscripciones
  from public, anon, authenticated;
revoke all on sequence public.turnos_id_seq, public.cierres_id_seq, public.push_suscripciones_id_seq
  from public, anon, authenticated;

grant select, insert, update, delete
  on public.turnos, public.cierres, public.reservas, public.push_suscripciones to authenticated;
grant select, update on public.ajustes to authenticated;   -- la fila única no se borra ni se duplica
grant usage on sequence public.turnos_id_seq, public.cierres_id_seq, public.push_suscripciones_id_seq
  to authenticated;

create policy "dueño gestiona turnos" on public.turnos
  for all to authenticated
  using ((select private.es_dueno())) with check ((select private.es_dueno()));

create policy "dueño lee ajustes" on public.ajustes
  for select to authenticated using ((select private.es_dueno()));
create policy "dueño cambia ajustes" on public.ajustes
  for update to authenticated
  using ((select private.es_dueno())) with check ((select private.es_dueno()));

create policy "dueño gestiona cierres" on public.cierres
  for all to authenticated
  using ((select private.es_dueno())) with check ((select private.es_dueno()));

create policy "dueño gestiona reservas" on public.reservas
  for all to authenticated
  using ((select private.es_dueno())) with check ((select private.es_dueno()));

create policy "dueño gestiona sus dispositivos" on public.push_suscripciones
  for all to authenticated
  using ((select private.es_dueno()) and user_id = (select auth.uid()))
  with check ((select private.es_dueno()) and user_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- disponibilidad(p_desde, p_hasta): horas libres. SIN datos personales:
-- solo fecha, turno, hora y cuántas personas caben como máximo.
-- p_ahora solo existe para los tests; la Edge Function no lo pasa.
-- ---------------------------------------------------------------------
create function public.disponibilidad(
  p_desde date,
  p_hasta date,
  p_ahora timestamptz default now()
)
returns table (fecha date, turno_id smallint, turno text, hora time, max_personas integer)
language sql
stable
set search_path = ''
as $$
  with lim as (
    select greatest(p_desde, (p_ahora at time zone 'Europe/Madrid')::date)                     as desde,
           least(p_hasta, (p_ahora at time zone 'Europe/Madrid')::date + a.dias_max_antelacion) as hasta,
           a.dias_cierre, a.antelacion_min_horas, a.max_personas_reserva
    from public.ajustes a
    where a.id
      and a.reservas_abiertas
      and p_hasta - p_desde between 0 and 62          -- como mucho ~2 meses por llamada
  ),
  dias as (
    select g::date as fecha, lim.antelacion_min_horas, lim.max_personas_reserva
    from lim, generate_series(lim.desde, lim.hasta, interval '1 day') g
    where extract(isodow from g)::smallint <> all (lim.dias_cierre)
  ),
  turnos_dia as (
    select d.fecha, d.antelacion_min_horas, d.max_personas_reserva,
           t.id, t.nombre, t.hora_inicio, t.hora_fin, t.intervalo_min, t.max_personas, t.orden
    from dias d
    join public.turnos t
      on t.activo and extract(isodow from d.fecha)::smallint = any (t.dias_semana)
    where not exists (
      select 1 from public.cierres c
      where d.fecha between c.fecha_inicio and c.fecha_fin
        and (c.turno_id is null or c.turno_id = t.id)
    )
  ),
  ocupacion as (
    select r.fecha, r.turno_id, sum(r.personas)::int as ocupadas
    from public.reservas r, lim
    where r.estado in ('pendiente', 'confirmada')
      and r.fecha between lim.desde and lim.hasta
    group by r.fecha, r.turno_id
  ),
  huecos as (
    select td.fecha, td.id as turno_id, td.nombre as turno, td.orden,
           (td.hora_inicio + make_interval(mins => n * td.intervalo_min))::time as hora,
           least(td.max_personas - coalesce(o.ocupadas, 0), td.max_personas_reserva) as max_personas,
           td.antelacion_min_horas
    from turnos_dia td
    left join ocupacion o on o.fecha = td.fecha and o.turno_id = td.id
    cross join lateral generate_series(
      0, (extract(epoch from td.hora_fin - td.hora_inicio)::int / 60) / td.intervalo_min
    ) n
  )
  select h.fecha, h.turno_id, h.turno, h.hora, h.max_personas
  from huecos h
  where h.max_personas > 0
    and ((h.fecha + h.hora) at time zone 'Europe/Madrid')
        >= p_ahora + make_interval(hours => h.antelacion_min_horas)
  order by h.fecha, h.orden, h.hora
$$;

-- ---------------------------------------------------------------------
-- crear_reserva(...): valida TODO otra vez (no se fía de lo que mostró
-- disponibilidad), aplica los límites anti-abuso, bloquea el turno,
-- comprueba el aforo e inserta. Todo en una transacción.
-- Errores: excepción P0001 con un código en el mensaje (lo traduce la
-- Edge Function). p_ahora solo existe para los tests.
-- ---------------------------------------------------------------------
create function public.crear_reserva(
  p_fecha             date,
  p_hora              time,
  p_turno_id          smallint,
  p_personas          smallint,
  p_nombre            text,
  p_telefono          text,
  p_email             text,
  p_comentario        text,
  p_acepta_privacidad boolean,
  p_ip_hash           text,
  p_ahora             timestamptz default now()
)
returns uuid
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_aj        public.ajustes;
  v_turno     public.turnos;
  v_hoy       date := (p_ahora at time zone 'Europe/Madrid')::date;
  v_inicio_dia timestamptz := v_hoy::timestamp at time zone 'Europe/Madrid';  -- 00:00 de hoy en Madrid
  v_dow       smallint := extract(isodow from p_fecha)::smallint;
  v_ocupadas  integer;
  v_id        uuid;
begin
  select * into v_aj from public.ajustes where id;

  if not v_aj.reservas_abiertas then
    raise exception using errcode = 'P0001', message = 'reservas_cerradas';
  end if;

  select * into v_turno from public.turnos where id = p_turno_id and activo;
  if not found then
    raise exception using errcode = 'P0001', message = 'turno_no_valido';
  end if;

  if p_personas is null or p_personas < 1 or p_personas > v_aj.max_personas_reserva then
    raise exception using errcode = 'P0001', message = 'grupo_grande';
  end if;

  if v_dow = any (v_aj.dias_cierre)
     or not (v_dow = any (v_turno.dias_semana))
     or exists (select 1 from public.cierres c
                where p_fecha between c.fecha_inicio and c.fecha_fin
                  and (c.turno_id is null or c.turno_id = p_turno_id)) then
    raise exception using errcode = 'P0001', message = 'dia_cerrado';
  end if;

  -- La hora tiene que ser una de las del turno (inicio, inicio + intervalo, …, fin)
  if p_hora is null or p_hora < v_turno.hora_inicio or p_hora > v_turno.hora_fin
     or extract(epoch from p_hora - v_turno.hora_inicio)::int % (v_turno.intervalo_min * 60) <> 0 then
    raise exception using errcode = 'P0001', message = 'hora_no_valida';
  end if;

  if ((p_fecha + p_hora) at time zone 'Europe/Madrid')
     < p_ahora + make_interval(hours => v_aj.antelacion_min_horas) then
    raise exception using errcode = 'P0001', message = 'demasiado_pronto';
  end if;

  if p_fecha > v_hoy + v_aj.dias_max_antelacion then
    raise exception using errcode = 'P0001', message = 'demasiado_lejos';
  end if;

  -- Anti-abuso: máx. 3 solicitudes por teléfono y día (de Madrid) y 10 por IP y hora.
  -- Cuentan todas, también las rechazadas y canceladas.
  if (select count(*) from public.reservas r
      where r.telefono = p_telefono
        and r.created_at >= v_inicio_dia
        and r.created_at <  v_inicio_dia + interval '1 day') >= 3 then
    raise exception using errcode = 'P0001', message = 'limite_telefono';
  end if;

  if p_ip_hash is not null
     and (select count(*) from public.reservas r
          where r.ip_hash = p_ip_hash and r.created_at > p_ahora - interval '1 hour') >= 10 then
    raise exception using errcode = 'P0001', message = 'limite_ip';
  end if;

  -- Aforo. Candado por (fecha, turno) que dura hasta el final de la transacción:
  -- dos solicitudes simultáneas para el mismo turno pasan de una en una.
  -- En READ COMMITTED cada sentencia ve lo confirmado hasta ese momento, así que
  -- la segunda ya cuenta las personas de la primera.
  perform pg_advisory_xact_lock(hashtextextended('reserva:' || p_fecha || ':' || p_turno_id, 0));

  select coalesce(sum(r.personas), 0) into v_ocupadas
  from public.reservas r
  where r.fecha = p_fecha and r.turno_id = p_turno_id and r.estado in ('pendiente', 'confirmada');

  if v_ocupadas + p_personas > v_turno.max_personas then
    raise exception using errcode = 'P0001', message = 'sin_plazas';
  end if;

  insert into public.reservas
    (created_at, fecha, hora, turno_id, personas, nombre, telefono, email, comentario,
     acepta_privacidad, ip_hash)
  values
    (p_ahora, p_fecha, p_hora, p_turno_id, p_personas, btrim(p_nombre), p_telefono,
     nullif(lower(btrim(p_email)), ''), nullif(btrim(p_comentario), ''),
     p_acepta_privacidad, p_ip_hash)
  returning id into v_id;

  return v_id;
exception
  when unique_violation then
    raise exception using errcode = 'P0001', message = 'ya_existe';
  when check_violation or not_null_violation then
    raise exception using errcode = 'P0001', message = 'datos_no_validos';
end
$$;

-- Solo la service role (Edge Functions) puede llamar a estas funciones.
revoke all on function public.disponibilidad(date, date, timestamptz) from public, anon, authenticated;
revoke all on function public.crear_reserva(date, time, smallint, smallint, text, text, text, text, boolean, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.disponibilidad(date, date, timestamptz) to service_role;
grant execute on function public.crear_reserva(date, time, smallint, smallint, text, text, text, text, boolean, text, timestamptz)
  to service_role;
