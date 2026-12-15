-- 039: folga por trabalhar no feriado (sigla FC, situação 'folga_feriado').
-- Quem trabalha (T) num dia de feriado ganha uma folga a mais, que não é DSR. Regras no banco:
--   * Cada FC precisa de um feriado trabalhado no MESMO ciclo (16 a 15; o primeiro vai de 14/12/2026 a 15/01/2027):
--     no ciclo, o número de FC não pode passar o número de feriados trabalhados.
--   * FC não cai em dia de feriado nem nas férias.
--   * FC não conta como DSR: a semana continua precisando de 2 DSR (o dia da FC não está disponível para DSR) e
--     continua com no máximo 2 DSR. FC é descanso: quebra a contagem de dias seguidos de trabalho.
-- Lança: salvar_jornada (site, página Escalas) e salvar_escala_lote, com os mesmos perfis de antes.
-- Pode rodar mais de uma vez. Desfazer: sql/039_rollback.sql (só sem nenhuma FC lançada).
begin;

do $$begin
  if to_regprocedure('public.eh_feriado_funcionario(uuid,date)') is null then
    raise exception 'Aplique a migração 017 (sql/017_dsr_semanal_regime.sql) antes da 039.';
  end if;
  if to_regprocedure('public.inicio_ciclo_dsr(date)') is null then
    raise exception 'Aplique a migração 028 (sql/028_ciclo_mes_calendario.sql) antes da 039.';
  end if;
  if to_regprocedure('public.bloquear_jornada_em_ferias()') is null then
    raise exception 'Aplique a migração 026 (sql/026_ferias.sql) antes da 039.';
  end if;
end $$;

-- 1. Nova situação.
alter table public.jornadas drop constraint if exists jornadas_situacao_check;
alter table public.jornadas add constraint jornadas_situacao_check
  check (situacao in ('trabalho','folga','feriado','folga_feriado'));

-- Troca um trecho no corpo de uma função. Já trocado: não faz nada. Trecho não encontrado: para tudo.
create or replace function pg_temp.trocar(p_funcao regprocedure, p_antes text, p_depois text) returns void
language plpgsql as $$
declare v_def text := pg_get_functiondef(p_funcao);
begin
  if position(p_depois in v_def) > 0 then return; end if;
  if position(p_antes in v_def) = 0 then
    raise exception '039: % diferente do esperado (não achei: %). Revise a 039 antes de aplicar.', p_funcao, p_antes;
  end if;
  execute replace(v_def, p_antes, p_depois);
end $$;

-- 2. Lançamento individual e publicação em lote aceitam a FC (no lote, junto com os feriados, antes dos trabalhos).
select pg_temp.trocar('public.salvar_jornada(uuid,date,text,timestamptz)',
  $q$p_situacao not in ('trabalho','folga','feriado')$q$, $q$p_situacao not in ('trabalho','folga','feriado','folga_feriado')$q$);
select pg_temp.trocar('public.salvar_escala_lote(jsonb,boolean)',
  $q$not in ('','trabalho','folga','feriado')$q$, $q$not in ('','trabalho','folga','feriado','folga_feriado')$q$);
select pg_temp.trocar('public.salvar_escala_lote(jsonb,boolean)',
  $q$when 2 then e->>'situacao' = 'feriado'$q$, $q$when 2 then e->>'situacao' in ('feriado','folga_feriado')$q$);

-- 3. Regra das 2 DSR por semana (032): o dia da FC não está disponível para DSR, como o trabalho e o feriado.
--    Lançar FC também confere a semana (antes só trabalho e feriado conferiam).
select pg_temp.trocar('public.validar_dsr_mensal_trigger()',
  $q$if new.situacao not in ('trabalho','feriado') then return new; end if;$q$,
  $q$if new.situacao not in ('trabalho','feriado','folga_feriado') then return new; end if;$q$);
do $$
declare v_def text := pg_get_functiondef('public.validar_dsr_mensal_trigger()'::regprocedure);
begin
  if position($q$situacao in ('trabalho','feriado','folga_feriado')$q$ in v_def) = 0 then
    if position($q$situacao in ('trabalho','feriado')$q$ in v_def) = 0 then
      raise exception '039: validar_dsr_mensal_trigger diferente do esperado. Revise a 039 antes de aplicar.';
    end if;
    execute replace(v_def, $q$situacao in ('trabalho','feriado')$q$, $q$situacao in ('trabalho','feriado','folga_feriado')$q$);
  end if;
end $$;

-- 4. Férias: não aceitam FC, e cadastrar férias apaga a FC do período, como faz com trabalho e DSR.
select pg_temp.trocar('public.bloquear_jornada_em_ferias()',
  $q$if new.situacao in ('trabalho', 'folga') and exists($q$, $q$if new.situacao in ('trabalho', 'folga', 'folga_feriado') and exists($q$);
select pg_temp.trocar('public.bloquear_jornada_em_ferias()',
  $q$não é possível lançar Trabalho nem DSR$q$, $q$não é possível lançar Trabalho, DSR nem folga de feriado (FC)$q$);
select pg_temp.trocar('public.salvar_ferias(uuid,date,date)',
  $q$j.situacao in ('trabalho', 'folga');$q$, $q$j.situacao in ('trabalho', 'folga', 'folga_feriado');$q$);

-- 5. Ciclo da escala que contém a data (como cycleFor no site): de dia_inicio_ciclo até a véspera no mês seguinte.
--    Com ciclo de 16 a 15, o primeiro ciclo vai de 14/12/2026 a 15/01/2027 e o anterior termina em 13/12/2026.
create or replace function public.ciclo_escala(p_data date, out inicio date, out fim date)
language plpgsql stable security definer set search_path = '' as $$
declare v_dia integer := coalesce(public.config_escala_valor('dia_inicio_ciclo'),'1')::integer;
begin
  inicio := public.inicio_ciclo_dsr(p_data);
  fim := (inicio + interval '1 month')::date - 1;
  if v_dia = 16 and inicio in (date '2026-11-16', date '2026-12-16') then
    if inicio = date '2026-12-16' or p_data >= date '2026-12-14' then
      inicio := date '2026-12-14'; fim := date '2027-01-15';
    else
      fim := date '2026-12-13';
    end if;
  end if;
end $$;
revoke execute on function public.ciclo_escala(date) from public, anon;
grant execute on function public.ciclo_escala(date) to authenticated;

-- 6. Regra da FC: no dia de feriado não pode; no ciclo, FC ≤ feriados trabalhados. Conferida no fim da gravação
--    (gatilho adiado), para a publicação em lote poder gravar a FC antes do trabalho no feriado.
-- security definer: a regra é conferida no fim da gravação (gatilho adiado), já fora da função que gravou, com o
-- login do site; ela precisa ler todos os dias da pessoa e a lista de feriados.
create or replace function public.validar_folga_feriado() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_func uuid; v_data date; v_ini date; v_fim date; v_fc integer; v_trab integer; k integer;
begin
  for k in 1..2 loop
    -- k = 1: a linha nova (inserida ou alterada); k = 2: a antiga (apagada ou alterada).
    if k = 1 then
      if tg_op = 'DELETE' or new.situacao not in ('folga_feriado','trabalho') then continue; end if;
      v_func := new.funcionario_id; v_data := new.data;
      if new.situacao = 'folga_feriado' and public.eh_feriado_funcionario(v_func, v_data) then
        raise exception 'Bloqueado: % é feriado. A folga por trabalhar no feriado (FC) vai em outro dia do ciclo.',
          pg_catalog.to_char(v_data,'DD/MM/YYYY') using errcode = '23514';
      end if;
    else
      if tg_op = 'INSERT' or old.situacao not in ('folga_feriado','trabalho') then continue; end if;
      v_func := old.funcionario_id; v_data := old.data;
    end if;
    select c.inicio, c.fim into v_ini, v_fim from public.ciclo_escala(v_data) c;
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_func::text, 0));
    select count(*) into v_fc from public.jornadas
     where funcionario_id = v_func and situacao = 'folga_feriado' and data between v_ini and v_fim;
    if v_fc = 0 then continue; end if;
    select count(*) into v_trab from public.jornadas
     where funcionario_id = v_func and situacao = 'trabalho' and data between v_ini and v_fim
       and public.eh_feriado_funcionario(v_func, data);
    if v_fc > v_trab then
      raise exception 'Bloqueado: no ciclo de % a % ficariam % folga(s) de feriado (FC) para % feriado(s) trabalhado(s). Cada FC precisa de um feriado trabalhado (T) no mesmo ciclo.',
        pg_catalog.to_char(v_ini,'DD/MM/YY'), pg_catalog.to_char(v_fim,'DD/MM/YY'), v_fc, v_trab
        using errcode = '23514';
    end if;
  end loop;
  return null;
end $$;
revoke execute on function public.validar_folga_feriado() from public, anon, authenticated;

drop trigger if exists validar_folga_feriado on public.jornadas;
create constraint trigger validar_folga_feriado
  after insert or update of situacao, data, funcionario_id or delete on public.jornadas
  deferrable initially deferred
  for each row execute function public.validar_folga_feriado();

notify pgrst, 'reload schema';
commit;
