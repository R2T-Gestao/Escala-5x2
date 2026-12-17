-- Desfaz a 042 (revisão de permissões). Não apaga dados.
-- Volta: a auditoria aceita UPDATE/DELETE/TRUNCATE pelo SQL Editor (o site continua sem acesso a ela), os objetos
-- novos voltam a receber os privilégios padrão do Supabase e normalizar_municipio volta a ser executável por todos.
begin;
drop trigger if exists auditoria_sem_alteracao on public.auditoria;
drop trigger if exists auditoria_sem_truncate on public.auditoria;
drop function if exists public.auditoria_imutavel();
drop function if exists public.auditoria_imutavel_linha();
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;
alter default privileges in schema public grant execute on functions to public, anon, authenticated;
do $$begin
  if to_regprocedure('public.normalizar_municipio(text)') is not null then
    grant execute on function public.normalizar_municipio(text) to public, anon;
  end if;
end $$;
notify pgrst, 'reload schema';
commit;
