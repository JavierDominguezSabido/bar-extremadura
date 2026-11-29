-- crear_reserva(): reglas, anti-abuso, aforo y validación de datos.
-- "Ahora" fijo: viernes 4/12/2026 a las 11:00 en Madrid.
-- Turnos: 1 = Comida 13:00–15:30, 2 = Cena 20:30–23:00, cada 30 min, 40 pers.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create sequence pg_temp.tel;
create function pg_temp.tel() returns text
language sql as $$ select '+3462' || lpad(nextval('pg_temp.tel')::text, 7, '0') $$;

-- Atajo con valores por defecto válidos (teléfono nuevo en cada llamada)
create function pg_temp.reservar(
  p_fecha    date,
  p_hora     time,
  p_turno    int         default 1,
  p_personas int         default 2,
  p_tel      text        default null,
  p_ip       text        default null,
  p_ahora    timestamptz default '2026-12-04 11:00 Europe/Madrid',
  p_nombre   text        default 'Ana Pérez',
  p_email    text        default null,
  p_coment   text        default null,
  p_acepta   boolean     default true
) returns uuid
language sql as $$
  select public.crear_reserva(p_fecha, p_hora, p_turno::smallint, p_personas::smallint, p_nombre,
                              coalesce(p_tel, pg_temp.tel()), p_email, p_coment, p_acepta, p_ip, p_ahora)
$$;

-- ---------------------------------------------------------------------
-- Caso normal
-- ---------------------------------------------------------------------
select lives_ok(
  $$select pg_temp.reservar('2026-12-05', '14:00', p_tel => '+34604177963', p_nombre => '  Ana Pérez  ',
                            p_email => ' ANA@Example.COM ', p_coment => '   ')$$,
  'reserva válida');
select results_eq(
  $$select estado, nombre, email, comentario, created_at, ip_hash from public.reservas where telefono = '+34604177963'$$,
  $$values ('pendiente'::text, 'Ana Pérez'::text, 'ana@example.com'::text, null::text,
            '2026-12-04 11:00 Europe/Madrid'::timestamptz, null::text)$$,
  'queda pendiente, con nombre y email limpios, comentario vacío = null y created_at = ahora');
select lives_ok($$select pg_temp.reservar('2026-12-04', '13:00')$$, 'hoy justo con 2 h de antelación');
select lives_ok($$select pg_temp.reservar('2027-01-03', '23:00', 2)$$, 'el último día y la última hora permitidos');
select lives_ok($$select pg_temp.reservar('2026-12-05', '14:00', p_personas => 10)$$, '10 personas (el máximo)');
select lives_ok($$select pg_temp.reservar('2026-12-05', '14:00', p_coment => 'Una trona, alergia al marisco')$$,
  'con comentario');

-- ---------------------------------------------------------------------
-- Reglas del calendario
-- ---------------------------------------------------------------------
select throws_ok($$select pg_temp.reservar('2026-12-05', '14:00', p_personas => 11)$$,
  'P0001', 'grupo_grande', 'más de 10 personas');
select throws_ok($$select pg_temp.reservar('2026-12-05', '14:00', p_personas => 0)$$,
  'P0001', 'grupo_grande', '0 personas');

select throws_ok($$select pg_temp.reservar('2026-12-08', '14:00')$$, 'P0001', 'dia_cerrado', 'martes');
insert into public.cierres (fecha_inicio, fecha_fin, motivo) values ('2026-12-10', '2026-12-12', 'Vacaciones');
select throws_ok($$select pg_temp.reservar('2026-12-11', '14:00')$$, 'P0001', 'dia_cerrado', 'en vacaciones');
insert into public.cierres (fecha_inicio, fecha_fin, turno_id) values ('2026-12-13', '2026-12-13', 2);
select throws_ok($$select pg_temp.reservar('2026-12-13', '21:00', 2)$$, 'P0001', 'dia_cerrado', 'turno cerrado ese día');
select lives_ok($$select pg_temp.reservar('2026-12-13', '14:00', 1)$$, '…el otro turno de ese día sí');
update public.turnos set dias_semana = '{5,6}' where id = 2;
select throws_ok($$select pg_temp.reservar('2026-12-06', '21:00', 2)$$, 'P0001', 'dia_cerrado',
  'cena un domingo con la cena solo vie/sáb');
update public.turnos set dias_semana = '{1,2,3,4,5,6,7}' where id = 2;

select throws_ok($$select pg_temp.reservar('2026-12-05', '13:15')$$, 'P0001', 'hora_no_valida', 'hora fuera del intervalo (13:15)');
select throws_ok($$select pg_temp.reservar('2026-12-05', '13:07')$$, 'P0001', 'hora_no_valida', 'hora rara (13:07)');
select throws_ok($$select pg_temp.reservar('2026-12-05', '12:30')$$, 'P0001', 'hora_no_valida', 'antes del turno');
select throws_ok($$select pg_temp.reservar('2026-12-05', '16:00')$$, 'P0001', 'hora_no_valida', 'después del turno');
select throws_ok($$select pg_temp.reservar('2026-12-05', '21:00', 1)$$, 'P0001', 'hora_no_valida', 'hora de cena en el turno de comida');
select throws_ok($$select pg_temp.reservar('2026-12-05', '13:00:30')$$, 'P0001', 'hora_no_valida', 'con segundos');

select throws_ok($$select pg_temp.reservar('2026-12-05', '14:00', 99)$$, 'P0001', 'turno_no_valido', 'turno que no existe');
update public.turnos set activo = false where id = 2;
select throws_ok($$select pg_temp.reservar('2026-12-05', '21:00', 2)$$, 'P0001', 'turno_no_valido', 'turno inactivo');
update public.turnos set activo = true where id = 2;

select throws_ok($$select pg_temp.reservar('2026-12-04', '13:00', p_ahora => '2026-12-04 11:01 Europe/Madrid')$$,
  'P0001', 'demasiado_pronto', 'menos de 2 h de antelación');
select throws_ok($$select pg_temp.reservar('2026-12-03', '21:00', 2)$$, 'P0001', 'demasiado_pronto', 'ayer');
select throws_ok($$select pg_temp.reservar('2027-01-04', '14:00')$$, 'P0001', 'demasiado_lejos', 'a 31 días');

update public.ajustes set reservas_abiertas = false;
select throws_ok($$select pg_temp.reservar('2026-12-05', '14:00')$$, 'P0001', 'reservas_cerradas', 'reservas cerradas');
update public.ajustes set reservas_abiertas = true;

-- ---------------------------------------------------------------------
-- Aforo
-- ---------------------------------------------------------------------
-- 2026-12-19 (sábado), comida: 4 × 10 = 40 personas
select pg_temp.reservar('2026-12-19', '13:00', p_personas => 10) from generate_series(1, 3);
select pg_temp.reservar('2026-12-19', '15:30', p_personas => 8);
select throws_ok($$select pg_temp.reservar('2026-12-19', '14:00', p_personas => 3)$$, 'P0001', 'sin_plazas',
  '38 de 40 ocupadas: 3 más no caben');
select lives_ok($$select pg_temp.reservar('2026-12-19', '14:00', p_personas => 2)$$, '…2 sí (40 de 40)');
select throws_ok($$select pg_temp.reservar('2026-12-19', '13:30', p_personas => 1)$$, 'P0001', 'sin_plazas', 'lleno');
select lives_ok($$select pg_temp.reservar('2026-12-19', '21:00', 2, 10)$$, 'la cena de ese día sigue libre');
update public.reservas set estado = 'rechazada'
  where id = (select id from public.reservas where fecha = '2026-12-19' and personas = 2 and turno_id = 1);
select lives_ok($$select pg_temp.reservar('2026-12-19', '13:30', p_personas => 2)$$, 'una rechazada libera sus plazas');
update public.reservas set estado = 'cancelada'
  where id = (select id from public.reservas where fecha = '2026-12-19' and personas = 8);
select lives_ok($$select pg_temp.reservar('2026-12-19', '15:00', p_personas => 8)$$, 'una cancelada libera sus plazas');
select is((select sum(personas)::int from public.reservas
           where fecha = '2026-12-19' and turno_id = 1 and estado in ('pendiente', 'confirmada')),
  40, 'la comida del 19 acaba exactamente en 40');

-- ---------------------------------------------------------------------
-- Doble envío
-- ---------------------------------------------------------------------
select lives_ok($$select pg_temp.reservar('2026-12-20', '14:00', p_tel => '+34600111222')$$, 'primera solicitud');
select throws_ok($$select pg_temp.reservar('2026-12-20', '14:30', p_tel => '+34600111222')$$, 'P0001', 'ya_existe',
  'mismo teléfono, mismo día y turno');
select lives_ok($$select pg_temp.reservar('2026-12-20', '21:00', 2, p_tel => '+34600111222')$$, 'mismo teléfono, otro turno: sí');

-- ---------------------------------------------------------------------
-- Anti-abuso: 3 por teléfono y día, 10 por IP y hora
-- ---------------------------------------------------------------------
select lives_ok($$select pg_temp.reservar('2026-12-05', '21:00', 2, p_tel => '+34699000001')$$, 'teléfono: 1.ª del día');
select lives_ok($$select pg_temp.reservar('2026-12-06', '21:00', 2, p_tel => '+34699000001')$$, 'teléfono: 2.ª del día');
update public.reservas set estado = 'rechazada' where telefono = '+34699000001' and fecha = '2026-12-06';
select lives_ok($$select pg_temp.reservar('2026-12-07', '21:00', 2, p_tel => '+34699000001',
                                          p_ahora => '2026-12-04 23:59 Europe/Madrid')$$, 'teléfono: 3.ª del día (a las 23:59)');
select throws_ok($$select pg_temp.reservar('2026-12-09', '21:00', 2, p_tel => '+34699000001',
                                           p_ahora => '2026-12-04 23:59:30 Europe/Madrid')$$,
  'P0001', 'limite_telefono', 'teléfono: la 4.ª del mismo día no (las rechazadas cuentan)');
select lives_ok($$select pg_temp.reservar('2026-12-09', '21:00', 2, p_tel => '+34699000001',
                                          p_ahora => '2026-12-05 00:00:30 Europe/Madrid')$$,
  'teléfono: pasada la medianoche de Madrid, vuelve a poder');

select pg_temp.reservar('2026-12-21', '13:00', p_ip => repeat('ab', 16),
                        p_ahora => '2026-12-04 11:00 Europe/Madrid'::timestamptz + i * interval '5 minutes')
from generate_series(0, 9) i;                                      -- 10 solicitudes entre 11:00 y 11:45
select throws_ok($$select pg_temp.reservar('2026-12-21', '21:00', 2, p_ip => repeat('ab', 16),
                                           p_ahora => '2026-12-04 11:50 Europe/Madrid')$$,
  'P0001', 'limite_ip', 'IP: la 11.ª en una hora no');
select lives_ok($$select pg_temp.reservar('2026-12-21', '21:00', 2, p_ip => repeat('cd', 16),
                                          p_ahora => '2026-12-04 11:50 Europe/Madrid')$$, 'otra IP sí');
select lives_ok($$select pg_temp.reservar('2026-12-21', '21:00', 2, p_ip => repeat('ab', 16),
                                          p_ahora => '2026-12-04 12:01 Europe/Madrid')$$,
  'IP: pasada una hora desde la 1.ª, vuelve a poder');

-- ---------------------------------------------------------------------
-- Datos no válidos (los CHECK de la tabla)
-- ---------------------------------------------------------------------
select throws_ok($$select pg_temp.reservar('2026-12-05', '14:00', p_tel => '604177963')$$,
  'P0001', 'datos_no_validos', 'teléfono sin normalizar a E.164');
select throws_ok($$select pg_temp.reservar('2026-12-05', '14:00', p_tel => '+34 604 17 79 63')$$,
  'P0001', 'datos_no_validos', 'teléfono con espacios');
select throws_ok($$select pg_temp.reservar('2026-12-05', '14:00', p_email => 'no-es-un-email')$$,
  'P0001', 'datos_no_validos', 'email no válido');
select throws_ok($$select pg_temp.reservar('2026-12-05', '14:00', p_nombre => ' A ')$$,
  'P0001', 'datos_no_validos', 'nombre de una letra');
select throws_ok($$select pg_temp.reservar('2026-12-05', '14:00', p_nombre => null)$$,
  'P0001', 'datos_no_validos', 'sin nombre');
select throws_ok($$select pg_temp.reservar('2026-12-05', '14:00', p_coment => repeat('x', 501))$$,
  'P0001', 'datos_no_validos', 'comentario de 501 caracteres');
select lives_ok($$select pg_temp.reservar('2026-12-05', '14:00', p_coment => repeat('x', 500))$$,
  'comentario de 500 caracteres: sí');
select throws_ok($$select pg_temp.reservar('2026-12-05', '14:00', p_acepta => false)$$,
  'P0001', 'datos_no_validos', 'sin aceptar la privacidad');
select throws_ok($$select pg_temp.reservar('2026-12-05', '14:00', p_ip => '1.2.3.4')$$,
  'P0001', 'datos_no_validos', 'ip_hash que no es un hash');

select * from finish();
rollback;
