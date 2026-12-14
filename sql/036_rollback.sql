-- Reverte a 036: a saída volta a não poder passar da meia-noite (regra da 021).
-- Antes, confira se há jornadas que viram a noite: elas continuam gravadas, mas não poderão ser alteradas sem
-- ajustar o horário. Para listar:
--   select funcionario_id, vigente_desde, entrada_min, carga_min, almoco_min, inicio_almoco_min
--   from public.horarios_jornada
--   where entrada_min + carga_min + almoco_min >= 1440 or (almoco_min > 0 and inicio_almoco_min <= entrada_min);
-- Não altera dados.
begin;

create or replace function public.horario_jornada_erro(
  p_carga integer, p_almoco integer, p_entrada integer, p_inicio_almoco integer
) returns text language plpgsql immutable set search_path = '' as $$
declare v_saida integer; v_carga_max constant integer := 600; v_dia constant integer := 1440;
begin
  if p_carga is null then return 'Informe a jornada diária no formato HH:mm.'; end if;
  if p_almoco is null then return 'Informe a duração do almoço no formato HH:mm.'; end if;
  if p_entrada is null then return 'Informe o horário de entrada no formato HH:mm.'; end if;
  if p_almoco > 0 and p_inicio_almoco is null then return 'Informe o horário de início do almoço no formato HH:mm.'; end if;
  if p_carga <= 0 then return 'A jornada diária deve ser maior que 00:00.'; end if;
  if p_carga > v_carga_max then return 'A jornada diária não pode passar de 10:00 (CLT, art. 59).'; end if;
  if p_almoco < 0 then return 'A duração do almoço não pode ser negativa.'; end if;
  if p_entrada < 0 or p_entrada >= v_dia then return 'Horário de entrada inválido.'; end if;
  if p_almoco > 0 and (p_inicio_almoco < 0 or p_inicio_almoco >= v_dia) then return 'Horário de início do almoço inválido.'; end if;
  if p_almoco > 0 and p_inicio_almoco <= p_entrada then return 'O almoço deve começar depois da entrada.'; end if;
  if p_almoco > 0 and p_inicio_almoco >= p_entrada + p_carga then return 'O almoço deve começar antes de completar a jornada.'; end if;
  v_saida := p_entrada + p_carga + p_almoco;
  if v_saida >= v_dia then return 'A saída passaria da meia-noite. Antecipe a entrada ou reduza a jornada ou o almoço.'; end if;
  if p_carga > 360 and p_almoco < 60 then return 'Jornada acima de 6h exige intervalo de pelo menos 1h (CLT, art. 71).'; end if;
  if p_carga > 240 and p_almoco < 15 then return 'Jornada acima de 4h exige intervalo de pelo menos 15min (CLT, art. 71, § 1º).'; end if;
  return null;
end $$;

commit;
