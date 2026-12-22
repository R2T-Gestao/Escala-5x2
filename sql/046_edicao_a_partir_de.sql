-- 046 — Alterar só a partir de uma data, por login. Execute após a 045. Para desfazer: sql/046_rollback.sql.
--
-- Coluna nova perfis.editar_a_partir_de (vazia = sem limite, como hoje). Com uma data, aquele login só altera dias a
-- partir dela; os dias anteriores ficam só para consulta. Vale para qualquer perfil que grava (geral, administrador,
-- gestor), por qualquer caminho: clique no dia, Modo seleção, lançamento em lote, Gerar escala, Padrão, Dias fixos,
-- Limpar escala, importação.
--  * Escala (jornadas): não cria, não muda e não apaga lançamento de dia anterior à data.
--  * Férias e afastamentos: não cria, não muda e não exclui período que comece antes da data.
--  * Jornada de horário: não cria nem cancela vigência que comece antes da data.
-- A conferência fica em gatilhos nas tabelas: vale também chamando a API direto. Sem login (SQL Editor, scripts de
-- sql/admin) não há limite.
-- A data é definida por SQL (modelo em sql/admin/limitar_edicao_por_data.sql); o site só lê a do próprio login.
-- Não altera dados nem as funções do site. Pode rodar de novo.
-- Validar: sql/admin/verificar_migracoes.sql (coluna 046_edicao_a_partir_de).
begin;

alter table public.perfis add column if not exists editar_a_partir_de date;
comment on column public.perfis.editar_a_partir_de is
  'Login só altera escala, férias/afastamentos e jornada de horário a partir desta data. Vazio = sem limite.';

-- Data limite do login atual (perfil ativo). Sem login ou sem data: null (sem limite).
create or replace function public.minha_data_edicao() returns date
language sql stable security definer set search_path = '' as $$
  select p.editar_a_partir_de from public.perfis p where p.id = auth.uid() and p.ativo
$$;

create or replace function public.recusar_antes_da_data_edicao(p_data date) returns void
language plpgsql stable security definer set search_path = '' as $$
declare v date := public.minha_data_edicao();
begin
  if v is not null and p_data is not null and p_data < v then
    raise exception 'Bloqueado: seu login só altera a partir de %; o dia % fica só para consulta.',
      pg_catalog.to_char(v, 'DD/MM/YYYY'), pg_catalog.to_char(p_data, 'DD/MM/YYYY') using errcode = '23514';
  end if;
end $$;

-- Escala: confere o dia antigo (alterar/apagar) e o novo (criar/alterar).
create or replace function public.limite_edicao_jornada() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op <> 'INSERT' then perform public.recusar_antes_da_data_edicao(old.data); end if;
  if tg_op <> 'DELETE' then perform public.recusar_antes_da_data_edicao(new.data); end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists limite_edicao_jornada on public.jornadas;
create trigger limite_edicao_jornada before insert or update or delete on public.jornadas
  for each row execute function public.limite_edicao_jornada();

-- Férias e afastamentos: o período inteiro precisa começar na data ou depois.
create or replace function public.limite_edicao_ferias() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op <> 'INSERT' then perform public.recusar_antes_da_data_edicao(old.inicio); end if;
  if tg_op <> 'DELETE' then perform public.recusar_antes_da_data_edicao(new.inicio); end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists limite_edicao_ferias on public.ferias;
create trigger limite_edicao_ferias before insert or update or delete on public.ferias
  for each row execute function public.limite_edicao_ferias();

-- Jornada de horário: a vigência precisa começar na data ou depois.
create or replace function public.limite_edicao_horario() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op <> 'INSERT' then perform public.recusar_antes_da_data_edicao(old.vigente_desde); end if;
  if tg_op <> 'DELETE' then perform public.recusar_antes_da_data_edicao(new.vigente_desde); end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists limite_edicao_horario on public.horarios_jornada;
create trigger limite_edicao_horario before insert or update or delete on public.horarios_jornada
  for each row execute function public.limite_edicao_horario();

revoke execute on function public.minha_data_edicao(), public.recusar_antes_da_data_edicao(date),
  public.limite_edicao_jornada(), public.limite_edicao_ferias(), public.limite_edicao_horario()
  from public, anon, authenticated;

notify pgrst, 'reload schema';
commit;
