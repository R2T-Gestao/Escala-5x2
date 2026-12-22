-- Desfaz a 046 (alterar só a partir de uma data): tira os gatilhos e apaga a coluna perfis.editar_a_partir_de
-- (as datas cadastradas se perdem). Os logins voltam a alterar qualquer dia, como antes. O site continua funcionando.
begin;
drop trigger if exists limite_edicao_jornada on public.jornadas;
drop trigger if exists limite_edicao_ferias on public.ferias;
drop trigger if exists limite_edicao_horario on public.horarios_jornada;
drop function if exists public.limite_edicao_jornada();
drop function if exists public.limite_edicao_ferias();
drop function if exists public.limite_edicao_horario();
drop function if exists public.recusar_antes_da_data_edicao(date);
drop function if exists public.minha_data_edicao();
alter table public.perfis drop column if exists editar_a_partir_de;
notify pgrst, 'reload schema';
commit;
