-- Desfaz a 040: tira o afastamento por doença. Só roda sem nenhum afastamento cadastrado: exclua antes os
-- afastamentos (botão Afastamento, na página Escalas), senão nada é alterado.
begin;

do $$begin
  if exists (select 1 from public.ferias where tipo = 'doenca') then
    raise exception 'Há afastamento por doença cadastrado. Exclua esses afastamentos antes de desfazer a 040.';
  end if;
end $$;

drop function if exists public.salvar_afastamento(uuid, date, date);

-- Bloqueio na escala só de férias (mesma regra: tudo menos o feriado não trabalhado).
create or replace function public.bloquear_jornada_em_ferias()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.situacao <> 'feriado' and exists(
    select 1 from public.ferias v
    where v.funcionario_id = new.funcionario_id and new.data >= v.inicio and new.data < v.retorno) then
    raise exception 'Funcionário de férias em %: não é possível lançar Trabalho, DSR nem folga de feriado (FC)', to_char(new.data, 'DD/MM/YYYY')
      using errcode = '23514';
  end if;
  return new;
end $$;
revoke execute on function public.bloquear_jornada_em_ferias() from public, anon, authenticated;

do $$
declare v_def text := pg_get_functiondef('public.salvar_ferias(uuid,date,date)'::regprocedure);
begin
  if position('Já existem férias ou afastamento cadastrados' in v_def) > 0 then
    execute replace(v_def, 'Já existem férias ou afastamento cadastrados', 'Já existem férias cadastradas');
  end if;
end $$;

alter table public.ferias drop constraint if exists ferias_dias;
alter table public.ferias add constraint ferias_dias check (retorno - inicio >= 20);
alter table public.ferias drop constraint if exists ferias_tipo_check;
alter table public.ferias drop column if exists tipo;

notify pgrst, 'reload schema';
commit;
