-- 041: equipe da escala no cadastro do funcionário (ex.: "Equipe 1", "Equipe 2"), para o filtro "Equipe" da página
-- Escalas. É diferente do setor (coluna equipe): serve para separar as turmas de um gestor que trabalham em dias
-- diferentes. Opcional: sem equipe, o funcionário fica em "Sem equipe" e o filtro só aparece quando algum funcionário
-- mostrado tem equipe.
--  * Por enquanto é cadastrada por SQL (modelo em sql/admin/definir_equipe_escala.sql); o site só lê.
--  * Não muda permissões: a coluna é lida junto com o resto do cadastro, por quem já vê o funcionário.
-- Pode rodar mais de uma vez. Desfazer: sql/041_rollback.sql.
begin;

alter table public.funcionarios add column if not exists equipe_escala text;
alter table public.funcionarios drop constraint if exists funcionario_equipe_escala_valida;
alter table public.funcionarios add constraint funcionario_equipe_escala_valida
  check (equipe_escala is null or length(btrim(equipe_escala)) between 1 and 40);
comment on column public.funcionarios.equipe_escala is
  'Equipe da escala (ex.: Equipe 1). Filtro "Equipe" da página Escalas. Diferente do setor (equipe).';

notify pgrst, 'reload schema';
commit;
