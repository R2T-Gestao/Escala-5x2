-- Aplicar uma vez no SQL Editor, depois da 021.
-- 036: jornada que vira a noite. A saída (entrada + jornada + almoço) pode passar da meia-noite e fica no dia
-- seguinte (ex.: entrada 12:00 PM, jornada 10:00 e almoço 02:00 → saída 12:00 AM do dia seguinte; entrada 10:00 PM,
-- saída 08:24 AM do dia seguinte). O início do almoço continua gravado como horário do dia (0 a 1439 minutos): um
-- horário menor ou igual ao da entrada é do dia seguinte (entrada 20:00, almoço 01:00).
-- Só troca a função de conferência public.horario_jornada_erro (usada na gravação e na regra da tabela). As outras
-- regras (jornada até 10h, intervalo mínimo da CLT) não mudam. Não altera dados. Para desfazer: sql/036_rollback.sql.
begin;

do $$begin
  if to_regprocedure('public.horario_jornada_erro(integer,integer,integer,integer)') is null then
    raise exception 'Aplique a 021 antes da 036';
  end if;
end $$;

create or replace function public.horario_jornada_erro(
  p_carga integer, p_almoco integer, p_entrada integer, p_inicio_almoco integer
) returns text language plpgsql immutable set search_path = '' as $$
-- 036: jornada que vira a noite (saída no dia seguinte).
declare v_inicio integer; v_carga_max constant integer := 600; v_dia constant integer := 1440;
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
  -- Início do almoço com horário menor ou igual ao da entrada é do dia seguinte (entrada 20:00, almoço 01:00).
  v_inicio := case when p_inicio_almoco <= p_entrada then p_inicio_almoco + v_dia else p_inicio_almoco end;
  if p_almoco > 0 and v_inicio >= p_entrada + p_carga then return 'O almoço deve começar antes de completar a jornada.'; end if;
  -- A saída (entrada + jornada + almoço) pode passar da meia-noite: fica no dia seguinte.
  if p_carga > 360 and p_almoco < 60 then return 'Jornada acima de 6h exige intervalo de pelo menos 1h (CLT, art. 71).'; end if;
  if p_carga > 240 and p_almoco < 15 then return 'Jornada acima de 4h exige intervalo de pelo menos 15min (CLT, art. 71, § 1º).'; end if;
  return null;
end $$;

commit;
