-- Aplicar uma vez no SQL Editor, depois da 021 (e da 036, se quiser jornadas que viram a noite).
-- 037: horário diferente em alguns dias da semana (ex.: sábado com entrada 08:00 e jornada de 04:00).
--
-- horarios_jornada ganha a coluna horarios_dia (jsonb), opcional: os dias da semana com horário próprio, chave
-- '0' (domingo) a '6' (sábado), cada um com carga, almoco, entrada e inicio_almoco em minutos, como as colunas da
-- jornada. Os dias que não estão nela seguem o horário principal. Vazio (null) = mesmo horário todos os dias.
-- Exemplo: {"6": {"carga": 240, "almoco": 0, "entrada": 480, "inicio_almoco": null}}.
-- Cada dia passa pelas mesmas regras do horário principal (horario_jornada_erro: jornada até 10h, intervalo da CLT).
--
-- salvar_horario_jornada ganha o parâmetro p_horarios_dia (opcional): quem chama sem ele continua funcionando.
-- Não altera os dados já gravados. Para desfazer: sql/037_rollback.sql.
begin;

do $$begin
  if to_regprocedure('public.horario_jornada_erro(integer,integer,integer,integer)') is null then
    raise exception 'Aplique a 021 antes da 037';
  end if;
end $$;

-- Confere os horários por dia. Devolve a mensagem do primeiro erro (com o nome do dia), ou null.
create or replace function public.horarios_dia_erro(p jsonb) returns text
language plpgsql immutable set search_path = '' as $$
declare
  v_dia text; v jsonb; v_erro text; v_almoco integer;
  v_nomes constant text[] := array['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
begin
  if p is null then return null; end if;
  if pg_catalog.jsonb_typeof(p) <> 'object' then return 'Horários por dia inválidos.'; end if;
  for v_dia, v in select key, value from pg_catalog.jsonb_each(p) loop
    if v_dia !~ '^[0-6]$' then return 'Dia da semana inválido nos horários por dia.'; end if;
    if pg_catalog.jsonb_typeof(v) <> 'object'
      or coalesce(v->>'carga', '') !~ '^-?[0-9]+$' or coalesce(v->>'almoco', '') !~ '^-?[0-9]+$'
      or coalesce(v->>'entrada', '') !~ '^-?[0-9]+$'
      or (v->>'inicio_almoco' is not null and v->>'inicio_almoco' !~ '^-?[0-9]+$') then
      return v_nomes[v_dia::integer + 1] || ': informe jornada, almoço, entrada e início do almoço.';
    end if;
    v_almoco := (v->>'almoco')::integer;
    v_erro := public.horario_jornada_erro((v->>'carga')::integer, v_almoco, (v->>'entrada')::integer,
      case when v_almoco > 0 then (v->>'inicio_almoco')::integer end);
    if v_erro is not null then return v_nomes[v_dia::integer + 1] || ': ' || v_erro; end if;
  end loop;
  return null;
end $$;

alter table public.horarios_jornada add column if not exists horarios_dia jsonb;
alter table public.horarios_jornada drop constraint if exists horarios_dia_coerentes;
alter table public.horarios_jornada add constraint horarios_dia_coerentes
  check (public.horarios_dia_erro(horarios_dia) is null);

-- Mesma função da 021, com p_horarios_dia no fim. A versão anterior sai para não haver duas com o mesmo nome.
drop function if exists public.salvar_horario_jornada(uuid[], date, integer, integer, integer, integer);
drop function if exists public.salvar_horario_jornada(uuid[], date, integer, integer, integer, integer, jsonb);
create function public.salvar_horario_jornada(
  p_funcionarios uuid[], p_vigente_desde date, p_carga integer, p_almoco integer,
  p_entrada integer, p_inicio_almoco integer default null, p_horarios_dia jsonb default null
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_perfil text := public.meu_perfil(); v_erro text; v_id uuid; v_ids uuid[]; v_func record; v_total integer := 0;
  v_inicio integer := case when p_almoco > 0 then p_inicio_almoco end;
  v_dias jsonb := case when p_horarios_dia is null or p_horarios_dia = '{}'::jsonb then null else p_horarios_dia end;
begin
  if auth.uid() is null then raise exception 'Sessão expirada' using errcode = '42501'; end if;
  if v_perfil is null or v_perfil not in ('geral', 'administrador', 'gestor') then
    raise exception 'Sem permissão para alterar a jornada' using errcode = '42501';
  end if;
  select array_agg(distinct x order by x) into v_ids from unnest(p_funcionarios) x where x is not null;
  if v_ids is null then
    raise exception 'Escolha ao menos um funcionário' using errcode = '22023';
  end if;
  if cardinality(v_ids) > 5000 then
    raise exception 'No máximo 5000 funcionários por vez' using errcode = '22023';
  end if;
  if p_vigente_desde is null then raise exception 'Informe a data de início da vigência' using errcode = '22023'; end if;
  if p_vigente_desde < public.hoje_operacao() then
    raise exception 'A vigência não pode começar antes de hoje: a jornada dos dias passados é preservada.' using errcode = '22023';
  end if;
  v_erro := public.horario_jornada_erro(p_carga, p_almoco, p_entrada, v_inicio);
  if v_erro is not null then raise exception '%', v_erro using errcode = '23514'; end if;
  v_erro := public.horarios_dia_erro(v_dias);
  if v_erro is not null then raise exception '%', v_erro using errcode = '23514'; end if;

  foreach v_id in array v_ids loop
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_id::text, 0));
    select nome, equipe, gestor_id, ativo into v_func from public.funcionarios where id = v_id;
    if not found then raise exception 'Funcionário inexistente' using errcode = '23503'; end if;
    if not public.pode_gerir_horario(v_func.equipe, v_func.gestor_id) then
      raise exception 'Sem permissão para alterar a jornada de %', v_func.nome using errcode = '42501';
    end if;
    if not v_func.ativo then
      raise exception '% está desativado; a jornada não pode ser alterada', v_func.nome using errcode = '42501';
    end if;
    insert into public.horarios_jornada(funcionario_id, vigente_desde, carga_min, almoco_min, entrada_min,
      inicio_almoco_min, horarios_dia, criado_por, atualizado_por)
    values (v_id, p_vigente_desde, p_carga, p_almoco, p_entrada, v_inicio, v_dias, auth.uid(), auth.uid())
    on conflict (funcionario_id, vigente_desde) do update set
      carga_min = excluded.carga_min, almoco_min = excluded.almoco_min, entrada_min = excluded.entrada_min,
      inicio_almoco_min = excluded.inicio_almoco_min, horarios_dia = excluded.horarios_dia, atualizado_por = auth.uid(), atualizado_em = pg_catalog.now()
      where (public.horarios_jornada.carga_min, public.horarios_jornada.almoco_min, public.horarios_jornada.entrada_min,
        public.horarios_jornada.inicio_almoco_min, public.horarios_jornada.horarios_dia) is distinct from
        (excluded.carga_min, excluded.almoco_min, excluded.entrada_min, excluded.inicio_almoco_min, excluded.horarios_dia);
    v_total := v_total + 1;
  end loop;
  return v_total;
end $$;

revoke execute on function public.horarios_dia_erro(jsonb), public.salvar_horario_jornada(uuid[], date, integer, integer, integer, integer, jsonb) from public, anon;
grant execute on function public.horarios_dia_erro(jsonb), public.salvar_horario_jornada(uuid[], date, integer, integer, integer, integer, jsonb) to authenticated;

notify pgrst, 'reload schema';

commit;
