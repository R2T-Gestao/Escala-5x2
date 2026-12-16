-- Desfaz a 041 (equipe da escala): apaga a coluna equipe_escala e as equipes cadastradas nela.
-- O site continua funcionando (o filtro "Equipe" some).
begin;
alter table public.funcionarios drop constraint if exists funcionario_equipe_escala_valida;
alter table public.funcionarios drop column if exists equipe_escala;
notify pgrst, 'reload schema';
commit;
