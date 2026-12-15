-- Desfaz a 039: tira a folga por trabalhar no feriado (FC). Só roda sem nenhuma FC lançada: troque ou limpe antes
-- os dias com FC, senão nada é alterado.
begin;

do $$begin
  if exists (select 1 from public.jornadas where situacao = 'folga_feriado') then
    raise exception 'Há folga de feriado (FC) lançada. Troque ou limpe esses dias antes de desfazer a 039.';
  end if;
end $$;

drop trigger if exists validar_folga_feriado on public.jornadas;
drop function if exists public.validar_folga_feriado();
drop function if exists public.ciclo_escala(date);

create or replace function pg_temp.voltar(p_funcao regprocedure, p_novo text, p_antigo text) returns void
language plpgsql as $$
declare v_def text := pg_get_functiondef(p_funcao);
begin
  if position(p_novo in v_def) > 0 then execute replace(v_def, p_novo, p_antigo); end if;
end $$;

select pg_temp.voltar('public.salvar_jornada(uuid,date,text,timestamptz)',
  $q$p_situacao not in ('trabalho','folga','feriado','folga_feriado')$q$, $q$p_situacao not in ('trabalho','folga','feriado')$q$);
select pg_temp.voltar('public.salvar_escala_lote(jsonb,boolean)',
  $q$not in ('','trabalho','folga','feriado','folga_feriado')$q$, $q$not in ('','trabalho','folga','feriado')$q$);
select pg_temp.voltar('public.salvar_escala_lote(jsonb,boolean)',
  $q$when 2 then e->>'situacao' in ('feriado','folga_feriado')$q$, $q$when 2 then e->>'situacao' = 'feriado'$q$);
select pg_temp.voltar('public.validar_dsr_mensal_trigger()',
  $q$('trabalho','feriado','folga_feriado')$q$, $q$('trabalho','feriado')$q$);
select pg_temp.voltar('public.bloquear_jornada_em_ferias()',
  $q$('trabalho', 'folga', 'folga_feriado')$q$, $q$('trabalho', 'folga')$q$);
select pg_temp.voltar('public.bloquear_jornada_em_ferias()',
  $q$não é possível lançar Trabalho, DSR nem folga de feriado (FC)$q$, $q$não é possível lançar Trabalho nem DSR$q$);
select pg_temp.voltar('public.salvar_ferias(uuid,date,date)',
  $q$('trabalho', 'folga', 'folga_feriado')$q$, $q$('trabalho', 'folga')$q$);

alter table public.jornadas drop constraint if exists jornadas_situacao_check;
alter table public.jornadas add constraint jornadas_situacao_check
  check (situacao in ('trabalho','folga','feriado'));

notify pgrst, 'reload schema';
commit;
