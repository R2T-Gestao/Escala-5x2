-- 040: afastamento por doença (sigla AF). Funciona como as férias (026): nos dias de afastamento não se lança
-- Trabalho, DSR nem folga de feriado (FC), e o que já estiver lançado nesses dias é apagado ao cadastrar.
--  * Fica na mesma tabela das férias (public.ferias), com a nova coluna tipo = 'doenca' ('ferias' nas férias).
--    Assim um afastamento não cruza com férias nem com outro afastamento do mesmo funcionário.
--  * Sem mínimo de dias (as férias continuam com mínimo de 20). Informa-se o primeiro e o último dia; no banco,
--    retorno = dia seguinte ao último (como nas férias).
--  * Quem grava e exclui: os mesmos das férias (geral, administrador e gestor, com pode_gerir_funcionario).
--    Exclui pela mesma função das férias (remover_ferias).
-- Pode rodar mais de uma vez. Desfazer: sql/040_rollback.sql (só sem nenhum afastamento cadastrado).
begin;

do $$begin
  if to_regclass('public.ferias') is null then
    raise exception 'Aplique a migração 026 (sql/026_ferias.sql) antes da 040.';
  end if;
end $$;

-- 1. Tipo do período e mínimo de 20 dias só para férias.
alter table public.ferias add column if not exists tipo text not null default 'ferias';
alter table public.ferias drop constraint if exists ferias_tipo_check;
alter table public.ferias add constraint ferias_tipo_check check (tipo in ('ferias', 'doenca'));
alter table public.ferias drop constraint if exists ferias_dias;
alter table public.ferias add constraint ferias_dias check (retorno > inicio and (tipo <> 'ferias' or retorno - inicio >= 20));

-- 2. Bloqueio na escala: mesma regra, com a mensagem de cada tipo. Recusa tudo que não for feriado não trabalhado
--    (Trabalho, DSR e, com a 039, a folga de feriado).
create or replace function public.bloquear_jornada_em_ferias()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_tipo text;
begin
  if new.situacao = 'feriado' then return new; end if;
  select v.tipo into v_tipo from public.ferias v
   where v.funcionario_id = new.funcionario_id and new.data >= v.inicio and new.data < v.retorno limit 1;
  if v_tipo is not null then
    raise exception '%', pg_catalog.format('%s em %s: não é possível lançar Trabalho, DSR nem folga de feriado (FC)',
      case v_tipo when 'doenca' then 'Funcionário afastado por doença' else 'Funcionário de férias' end,
      pg_catalog.to_char(new.data, 'DD/MM/YYYY')) using errcode = '23514';
  end if;
  return new;
end $$;
revoke execute on function public.bloquear_jornada_em_ferias() from public, anon, authenticated;

-- 3. Férias: a mensagem de período cruzado passa a citar também o afastamento.
do $$
declare v_def text := pg_get_functiondef('public.salvar_ferias(uuid,date,date)'::regprocedure);
  v_antes constant text := 'Já existem férias cadastradas neste período para o funcionário';
  v_depois constant text := 'Já existem férias ou afastamento cadastrados neste período para o funcionário';
begin
  if position(v_depois in v_def) = 0 then
    if position(v_antes in v_def) = 0 then
      raise exception '040: salvar_ferias diferente do esperado. Revise a 040 antes de aplicar.';
    end if;
    execute replace(v_def, v_antes, v_depois);
  end if;
end $$;

-- 4. Grava um afastamento por doença (primeiro e último dia) e apaga os lançamentos desses dias, menos o feriado
--    não trabalhado. Retorna {id, removidos}.
create or replace function public.salvar_afastamento(p_funcionario uuid, p_inicio date, p_fim date)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_perfil text := public.meu_perfil(); v_func record; v_id uuid; v_removidos integer := 0;
begin
  if auth.uid() is null then raise exception 'Sessão expirada' using errcode = '42501'; end if;
  if v_perfil is null or v_perfil not in ('geral', 'administrador', 'gestor') then
    raise exception 'Sem permissão para cadastrar afastamento' using errcode = '42501';
  end if;
  if p_funcionario is null or p_inicio is null or p_fim is null then
    raise exception 'Informe o funcionário, o primeiro e o último dia do afastamento' using errcode = '22023';
  end if;
  if p_fim < p_inicio then
    raise exception 'O último dia do afastamento precisa ser no mesmo dia ou depois do início' using errcode = '23514';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_funcionario::text, 0));
  select equipe, gestor_id into v_func from public.funcionarios where id = p_funcionario;
  if not found then raise exception 'Funcionário inexistente' using errcode = '23503'; end if;
  if not public.pode_gerir_funcionario(v_func.equipe, v_func.gestor_id) then
    raise exception 'Sem permissão para este funcionário' using errcode = '42501';
  end if;
  if exists(select 1 from public.ferias v where v.funcionario_id = p_funcionario
      and p_inicio < v.retorno and v.inicio <= p_fim) then
    raise exception 'Já existem férias ou afastamento cadastrados neste período para o funcionário' using errcode = '23505';
  end if;
  delete from public.jornadas j where j.funcionario_id = p_funcionario
    and j.data between p_inicio and p_fim and j.situacao <> 'feriado';
  get diagnostics v_removidos = row_count;
  insert into public.ferias (funcionario_id, inicio, retorno, tipo) values (p_funcionario, p_inicio, p_fim + 1, 'doenca')
    returning id into v_id;
  return jsonb_build_object('id', v_id, 'removidos', v_removidos);
end $$;
revoke execute on function public.salvar_afastamento(uuid, date, date) from public, anon;
grant execute on function public.salvar_afastamento(uuid, date, date) to authenticated;

notify pgrst, 'reload schema';
commit;
