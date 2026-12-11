-- =====================================================================
-- Fase 4 · Panel del dueño
--
-- 1. reservas.origen ('web' | 'telefono') y privacidad según el origen.
-- 2. Permisos mínimos: el dueño solo LEE reservas y les cambia el ESTADO.
--    Crear y editar va por dos funciones (security definer, solo el dueño):
--    crear_reserva_manual() y editar_reserva(). Borrar sigue prohibido.
-- 3. Cambios de estado permitidos (trigger) y "Recuperar" con aforo.
-- 4. Aforo: un único sitio (private.comprobar_aforo) con el MISMO candado
--    que crear_reserva().
-- 5. Validaciones de turnos, ajustes y cierres (datos imposibles).
-- 6. crear_reserva(): las reservas por teléfono no cuentan en el límite
--    anti-abuso de 3 solicitudes por teléfono y día.
-- 7. Aviso al panel en tiempo real: Broadcast en un canal PRIVADO que solo
--    puede escuchar el dueño (no Postgres Changes: ver la sección 7).
--
-- A anon no se le da NADA (05_permisos y 06_panel lo comprueban).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Origen de la reserva
-- Las de teléfono las apunta el dueño: el cliente no ha marcado ninguna
-- casilla, así que acepta_privacidad queda en false (no se inventa).
-- ---------------------------------------------------------------------
alter table public.reservas
  add column origen text not null default 'web' check (origen in ('web', 'telefono'));

alter table public.reservas drop constraint reservas_acepta_privacidad_check;
alter table public.reservas add constraint reservas_acepta_privacidad_check
  check (acepta_privacidad or origen = 'telefono');

-- ---------------------------------------------------------------------
-- 2. Permisos: el dueño (authenticated + RLS) solo lee y cambia el estado
-- ---------------------------------------------------------------------
revoke insert, update, delete on public.reservas from authenticated;
grant update (estado) on public.reservas to authenticated;

-- ---------------------------------------------------------------------
-- 4. Aforo (va antes porque lo usa el trigger de estados)
-- Mismo candado que crear_reserva(): pg_advisory_xact_lock por (fecha, turno),
-- hasta el final de la transacción. Con el candado puesto, cuenta las plazas
-- ocupadas (sin contar p_excluir) y, si no caben p_personas y no se fuerza,
-- lanza sin_plazas con {ocupadas, max_personas} en el DETAIL (para el panel).
-- Es security invoker: desde el trigger corre como el dueño (la RLS le deja
-- verlo todo); desde las funciones de abajo, como su propietario.
-- ---------------------------------------------------------------------
create function private.comprobar_aforo(
  p_fecha    date,
  p_turno_id smallint,
  p_personas integer,
  p_excluir  uuid,
  p_forzar   boolean
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_max      integer;
  v_ocupadas integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('reserva:' || p_fecha || ':' || p_turno_id, 0));

  select t.max_personas into v_max from public.turnos t where t.id = p_turno_id;

  select coalesce(sum(r.personas), 0) into v_ocupadas
  from public.reservas r
  where r.fecha = p_fecha and r.turno_id = p_turno_id
    and r.estado in ('pendiente', 'confirmada')
    and (p_excluir is null or r.id <> p_excluir);

  if v_ocupadas + p_personas > v_max and not coalesce(p_forzar, false) then
    raise exception using errcode = 'P0001', message = 'sin_plazas',
      detail = json_build_object('ocupadas', v_ocupadas, 'max_personas', v_max)::text;
  end if;
end
$$;
revoke all on function private.comprobar_aforo(date, smallint, integer, uuid, boolean) from public;
grant execute on function private.comprobar_aforo(date, smallint, integer, uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- 3. Cambios de estado permitidos (para todos los roles)
--    pendiente  → confirmada | rechazada | cancelada
--    confirmada → cancelada
--    rechazada | cancelada → confirmada   ("Recuperar": vuelve a ocupar plaza,
--                                          así que se comprueba el aforo, sin forzar)
-- ---------------------------------------------------------------------
create function private.reservas_cambio_estado()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.estado is not distinct from old.estado then
    return new;
  end if;

  if not (
       (old.estado = 'pendiente'  and new.estado in ('confirmada', 'rechazada', 'cancelada'))
    or (old.estado = 'confirmada' and new.estado = 'cancelada')
    or (old.estado in ('rechazada', 'cancelada') and new.estado = 'confirmada')
  ) then
    raise exception using errcode = 'P0001', message = 'cambio_no_permitido';
  end if;

  if old.estado in ('rechazada', 'cancelada') then
    perform private.comprobar_aforo(new.fecha, new.turno_id, new.personas, new.id, false);
  end if;

  return new;
end
$$;
revoke all on function private.reservas_cambio_estado() from public;

create trigger reservas_cambio_estado before update of estado on public.reservas
  for each row execute function private.reservas_cambio_estado();
-- Si al recuperar el teléfono ya tiene otra reserva activa en ese turno, salta el
-- índice único reservas_una_activa_por_turno (23505): el panel lo traduce.

-- ---------------------------------------------------------------------
-- Reservas del dueño: comprobaciones comunes de fecha, hora y turno.
-- No se aplican los cierres, ni los días de cierre, ni la antelación, ni el
-- máximo por reserva, ni "reservas_abiertas": eso es para la web. El dueño
-- puede apuntar una reserva por teléfono aunque la web esté cerrada.
-- Sí se exige un turno activo que funcione ese día y una hora dentro del
-- turno (sin segundos; no hace falta que cuadre con el intervalo).
-- ---------------------------------------------------------------------
create function private.validar_hueco_dueno(p_fecha date, p_hora time, p_turno_id smallint)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  v_turno public.turnos;
  v_hoy   date := (now() at time zone 'Europe/Madrid')::date;
begin
  if p_fecha is null or p_hora is null or p_turno_id is null then
    raise exception using errcode = 'P0001', message = 'datos_no_validos';
  end if;

  select * into v_turno from public.turnos where id = p_turno_id and activo;
  if not found then
    raise exception using errcode = 'P0001', message = 'turno_no_valido';
  end if;

  if not (extract(isodow from p_fecha)::smallint = any (v_turno.dias_semana)) then
    raise exception using errcode = 'P0001', message = 'dia_sin_turno';
  end if;

  if p_hora < v_turno.hora_inicio or p_hora > v_turno.hora_fin or extract(second from p_hora) <> 0 then
    raise exception using errcode = 'P0001', message = 'hora_no_valida';
  end if;

  if p_fecha < v_hoy then
    raise exception using errcode = 'P0001', message = 'fecha_pasada';
  end if;

  if p_fecha > v_hoy + 366 then
    raise exception using errcode = 'P0001', message = 'demasiado_lejos';
  end if;
end
$$;
revoke all on function private.validar_hueco_dueno(date, time, smallint) from public;

-- ---------------------------------------------------------------------
-- crear_reserva_manual(): reserva que le llega al dueño por teléfono o
-- WhatsApp. Sin Turnstile ni límites anti-abuso; entra ya confirmada.
-- Si el turno está lleno → sin_plazas (con DETAIL); con p_forzar = true se
-- guarda igualmente. El teléfono llega ya en E.164 (lo normaliza el panel).
-- ---------------------------------------------------------------------
create function public.crear_reserva_manual(
  p_fecha      date,
  p_hora       time,
  p_turno_id   smallint,
  p_personas   smallint,
  p_nombre     text,
  p_telefono   text,
  p_email      text    default null,
  p_comentario text    default null,
  p_forzar     boolean default false
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not private.es_dueno() then
    raise exception using errcode = '42501', message = 'solo_dueno';
  end if;

  if p_personas is null or p_personas not between 1 and 100 then
    raise exception using errcode = 'P0001', message = 'datos_no_validos';
  end if;

  perform private.validar_hueco_dueno(p_fecha, p_hora, p_turno_id);
  perform private.comprobar_aforo(p_fecha, p_turno_id, p_personas, null, p_forzar);

  insert into public.reservas
    (fecha, hora, turno_id, personas, nombre, telefono, email, comentario,
     estado, origen, acepta_privacidad, ip_hash)
  values
    (p_fecha, p_hora, p_turno_id, p_personas, btrim(p_nombre), p_telefono,
     nullif(lower(btrim(p_email)), ''), nullif(btrim(p_comentario), ''),
     'confirmada', 'telefono', false, null)
  returning id into v_id;

  return v_id;
exception
  when unique_violation then
    raise exception using errcode = 'P0001', message = 'ya_existe';
  when check_violation or not_null_violation then
    raise exception using errcode = 'P0001', message = 'datos_no_validos';
end
$$;

-- ---------------------------------------------------------------------
-- editar_reserva(): cambia fecha, hora, turno, personas y comentario de una
-- reserva activa (pendiente o confirmada) que no sea de un día pasado.
-- No toca el estado, ni el origen, ni los datos del cliente.
-- - Fecha, hora o turno nuevos → se validan como en crear_reserva_manual.
-- - Otro día/turno o más personas → se comprueba el aforo (con el mismo
--   candado), sin contar la propia reserva; con p_forzar se guarda igual.
-- - Menos personas o solo el comentario → no se comprueba el aforo (si el
--   turno ya estaba por encima, no bloquea un cambio que no lo empeora).
-- ---------------------------------------------------------------------
create function public.editar_reserva(
  p_id         uuid,
  p_fecha      date,
  p_hora       time,
  p_turno_id   smallint,
  p_personas   smallint,
  p_comentario text,
  p_forzar     boolean default false
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_r            public.reservas;
  v_hoy          date := (now() at time zone 'Europe/Madrid')::date;
  v_cambia_hueco boolean;
begin
  if not private.es_dueno() then
    raise exception using errcode = '42501', message = 'solo_dueno';
  end if;

  if p_personas is null or p_personas not between 1 and 100 then
    raise exception using errcode = 'P0001', message = 'datos_no_validos';
  end if;

  -- Bloquea la fila: si a la vez se rechaza desde otro móvil, uno espera al otro.
  select * into v_r from public.reservas where id = p_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'no_existe';
  end if;

  if v_r.estado not in ('pendiente', 'confirmada') or v_r.fecha < v_hoy then
    raise exception using errcode = 'P0001', message = 'no_editable';
  end if;

  v_cambia_hueco := p_fecha is distinct from v_r.fecha or p_turno_id is distinct from v_r.turno_id;

  if v_cambia_hueco or p_hora is distinct from v_r.hora then
    perform private.validar_hueco_dueno(p_fecha, p_hora, p_turno_id);
  end if;

  if v_cambia_hueco or p_personas > v_r.personas then
    perform private.comprobar_aforo(p_fecha, p_turno_id, p_personas, p_id, p_forzar);
  end if;

  update public.reservas
  set fecha = p_fecha, hora = p_hora, turno_id = p_turno_id, personas = p_personas,
      comentario = nullif(btrim(p_comentario), '')
  where id = p_id;
exception
  when unique_violation then
    raise exception using errcode = 'P0001', message = 'ya_existe';
  when check_violation or not_null_violation then
    raise exception using errcode = 'P0001', message = 'datos_no_validos';
end
$$;

-- Solo el dueño (authenticated + es_dueno() dentro). Nadie más: ni anon, ni
-- PUBLIC, ni service_role (las Edge Functions no las necesitan).
revoke all on function public.crear_reserva_manual(date, time, smallint, smallint, text, text, text, text, boolean)
  from public, anon, authenticated, service_role;
revoke all on function public.editar_reserva(uuid, date, time, smallint, smallint, text, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.crear_reserva_manual(date, time, smallint, smallint, text, text, text, text, boolean)
  to authenticated;
grant execute on function public.editar_reserva(uuid, date, time, smallint, smallint, text, boolean)
  to authenticated;

-- ---------------------------------------------------------------------
-- 5. Turnos, ajustes y cierres: datos imposibles
-- ---------------------------------------------------------------------
-- El horario cuadra con el intervalo (13:00–15:30 cada 30 min sí; 13:00–15:20 no), sin segundos.
alter table public.turnos add constraint turnos_intervalo_cuadra
  check (extract(second from hora_inicio) = 0
         and extract(second from hora_fin) = 0
         and (extract(epoch from hora_fin - hora_inicio)::int / 60) % intervalo_min = 0);

-- Dos turnos activos que comparten algún día no pueden solaparse, ni tocarse
-- (si uno acaba a las 15:30 y otro empieza a las 15:30, la misma hora saldría dos veces).
create function private.turnos_sin_solape()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.activo and exists (
    select 1 from public.turnos t
    where t.id <> new.id and t.activo
      and t.dias_semana && new.dias_semana
      and t.hora_inicio <= new.hora_fin and new.hora_inicio <= t.hora_fin
  ) then
    raise exception using errcode = 'P0001', message = 'turnos_solapados';
  end if;
  return new;
end
$$;
revoke all on function private.turnos_sin_solape() from public;

create trigger turnos_sin_solape before insert or update on public.turnos
  for each row execute function private.turnos_sin_solape();

-- Al menos un día de la semana abierto. Para cerrar todo: reservas_abiertas = false.
alter table public.ajustes add constraint ajustes_algun_dia_abierto
  check (not ('{1,2,3,4,5,6,7}'::smallint[] <@ dias_cierre));

-- Sin cierres duplicados (pulsar dos veces "Cerrar hoy" no crea dos filas).
create unique index cierres_sin_duplicados
  on public.cierres (fecha_inicio, fecha_fin, coalesce(turno_id, 0));

-- ---------------------------------------------------------------------
-- 6. crear_reserva() (la de la web): igual que antes, salvo que en el límite
-- de 3 solicitudes por teléfono y día solo cuentan las de la web.
-- CREATE OR REPLACE mantiene sus permisos (solo service_role).
-- ---------------------------------------------------------------------
create or replace function public.crear_reserva(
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
  -- Cuentan todas las de la web, también las rechazadas y canceladas (las de teléfono no).
  if (select count(*) from public.reservas r
      where r.telefono = p_telefono
        and r.origen = 'web'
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

-- ---------------------------------------------------------------------
-- 7. Aviso al panel en tiempo real
--
-- NO se usa Postgres Changes (meter reservas en la publicación
-- supabase_realtime): probado en local, a un cliente anon que se suscribe le
-- llega un aviso por cada cambio, sin datos pero con
-- errors = ["Error 401: Unauthorized"]. Es decir, anon sabría CUÁNDO se crea
-- o se cambia una reserva.
--
-- En su lugar: Broadcast en el canal PRIVADO 'panel:reservas'. Para unirse a
-- un canal privado, Realtime comprueba la RLS de realtime.messages con el JWT
-- del cliente, y solo hay una política: el dueño puede leer ese canal. anon y
-- los demás usuarios no se pueden unir. Nadie puede enviar (no hay política
-- de INSERT): solo este trigger.
--
-- El mensaje no lleva datos personales: id de la reserva, fecha(s) y tipo de
-- cambio. El panel vuelve a pedir la lista con su consulta normal.
-- realtime.send() nunca hace fallar la reserva (atrapa sus errores y deja un
-- WARNING). El trigger es security definer (postgres, que tiene BYPASSRLS)
-- para que pueda escribir en realtime.messages aunque el cambio lo haga el
-- dueño con su rol authenticated.
-- ---------------------------------------------------------------------
create function private.reservas_avisar_panel()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send(
    jsonb_build_object(
      'reserva_id',     new.id,
      'cambio',         lower(tg_op),  -- insert | update
      'fecha',          new.fecha,
      'fecha_anterior', case when tg_op = 'UPDATE' and old.fecha <> new.fecha then old.fecha end
    ),
    'reserva',          -- evento
    'panel:reservas',   -- canal
    true                -- privado
  );
  return null;
end
$$;
revoke all on function private.reservas_avisar_panel() from public;

-- Solo los cambios que se ven en el panel (no, p. ej., el borrado de ip_hash del RGPD)
create trigger reservas_avisar_panel
  after insert or update of estado, fecha, hora, turno_id, personas, comentario on public.reservas
  for each row execute function private.reservas_avisar_panel();

create policy "solo el dueño escucha el canal del panel" on realtime.messages
  for select to authenticated
  using (
    (select private.es_dueno())
    and (select realtime.topic()) = 'panel:reservas'
    and realtime.messages.extension = 'broadcast'
  );
