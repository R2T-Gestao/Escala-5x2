-- Reverte a 037: tira os horários por dia da semana. APAGA os horários diferentes gravados (ex.: sábado); o horário
-- principal de cada vigência fica. Para guardar antes:
--   select funcionario_id, vigente_desde, horarios_dia from public.horarios_jornada where horarios_dia is not null;
begin;

drop function if exists public.salvar_horario_jornada(uuid[], date, integer, integer, integer, integer, jsonb);
create or replace function public.salvar_horario_jornada(
  p_funcionarios uuid[], p_vigente_desde date, p_carga integer, p_almoco integer,
  p_entrada integer, p_inicio_almoco integer default null
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_perfil text := public.meu_perfil(); v_erro text; v_id uuid; v_ids uuid[]; v_func record; v_total integer := 0;
  v_inicio integer := case when p_almoco > 0 then p_inicio_almoco end;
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
      inicio_almoco_min, criado_por, atualizado_por)
    values (v_id, p_vigente_desde, p_carga, p_almoco, p_entrada, v_inicio, auth.uid(), auth.uid())
    on conflict (funcionario_id, vigente_desde) do update set
      carga_min = excluded.carga_min, almoco_min = excluded.almoco_min, entrada_min = excluded.entrada_min,
      inicio_almoco_min = excluded.inicio_almoco_min, atualizado_por = auth.uid(), atualizado_em = pg_catalog.now()
      where (public.horarios_jornada.carga_min, public.horarios_jornada.almoco_min, public.horarios_jornada.entrada_min,
        public.horarios_jornada.inicio_almoco_min) is distinct from
        (excluded.carga_min, excluded.almoco_min, excluded.entrada_min, excluded.inicio_almoco_min);
    v_total := v_total + 1;
  end loop;
  return v_total;
end $$;

revoke execute on function public.salvar_horario_jornada(uuid[], date, integer, integer, integer, integer) from public, anon;
grant execute on function public.salvar_horario_jornada(uuid[], date, integer, integer, integer, integer) to authenticated;

alter table public.horarios_jornada drop constraint if exists horarios_dia_coerentes;
alter table public.horarios_jornada drop column if exists horarios_dia;
drop function if exists public.horarios_dia_erro(jsonb);

notify pgrst, 'reload schema';

commit;
