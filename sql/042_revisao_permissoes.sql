-- 042 — Revisão de permissões (segurança, fase 2). Execute após a 041. Para desfazer: sql/042_rollback.sql.
--
-- Revisão feita (banco de teste com 001–041 e o teste tests/permissoes_perfis.sql):
-- - Todas as tabelas de public têm RLS. anon não tem nenhum privilégio; authenticated só tem SELECT (as regras de
--   leitura filtram pelo perfil). Ninguém grava direto nas tabelas: toda gravação passa pelas funções do site.
-- - Toda função SECURITY DEFINER tem search_path vazio. Cada função que grava aceita só uma lista fixa de perfis
--   (geral, administrador e gestor, cada um no seu escopo); diretoria, gerente, gestor consulta, conta sem perfil e
--   conta desativada/bloqueada são recusados, inclusive chamando a API direto.
-- - Todas as regras de acesso passam por meu_perfil(), que só vale para perfil ATIVO.
-- Nada disso precisou mudar. Esta migração só acrescenta reforços:
--
-- 1. Auditoria imutável: public.auditoria não aceita UPDATE, DELETE nem TRUNCATE, nem pelo SQL Editor. Uma rotina
--    de retenção futura só poderá apagar registros antigos ligando, na própria transação,
--    set local auditoria.retencao = 'on' (fica registrado no código, nunca pelo site).
-- 2. Objetos novos fechados por padrão: tabelas e funções criadas depois desta migração (pelo mesmo usuário que a
--    roda, o do SQL Editor) não ficam abertas para anon/authenticated sem um GRANT explícito na própria migração.
--    As migrações deste projeto já fazem GRANT explícito; nada do que existe muda.
-- 3. normalizar_municipio: deixa de ser executável por anon (só authenticated, que é quem usa).
--
-- Não altera dados, tabelas, perfis nem as funções do site. Pode rodar de novo.
-- Validar: sql/admin/verificar_migracoes.sql (coluna 042_revisao_permissoes) e sql/admin/validar_permissoes.sql.
begin;

-- 1. Auditoria imutável.
create or replace function public.auditoria_imutavel() returns trigger
language plpgsql set search_path = '' as $$
begin
  if coalesce(current_setting('auditoria.retencao', true), '') = 'on' and tg_op in ('DELETE', 'TRUNCATE') then
    return null;   -- retenção explícita (rotina futura): deixa apagar
  end if;
  raise exception 'A auditoria não pode ser alterada nem apagada (%).', tg_op using errcode = '42501';
end $$;
-- Linha a linha (UPDATE/DELETE) e na tabela toda (TRUNCATE).
create or replace function public.auditoria_imutavel_linha() returns trigger
language plpgsql set search_path = '' as $$
begin
  if coalesce(current_setting('auditoria.retencao', true), '') = 'on' and tg_op = 'DELETE' then
    return old;
  end if;
  raise exception 'A auditoria não pode ser alterada nem apagada (%).', tg_op using errcode = '42501';
end $$;
revoke execute on function public.auditoria_imutavel(), public.auditoria_imutavel_linha() from public, anon, authenticated;
drop trigger if exists auditoria_sem_alteracao on public.auditoria;
create trigger auditoria_sem_alteracao before update or delete on public.auditoria
  for each row execute function public.auditoria_imutavel_linha();
drop trigger if exists auditoria_sem_truncate on public.auditoria;
create trigger auditoria_sem_truncate before truncate on public.auditoria
  for each statement execute function public.auditoria_imutavel();

-- 2. Objetos novos fechados por padrão (vale para o usuário que roda esta migração).
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

-- 3. normalizar_municipio só para quem está logado.
do $$begin
  if to_regprocedure('public.normalizar_municipio(text)') is not null then
    revoke execute on function public.normalizar_municipio(text) from public, anon;
    grant execute on function public.normalizar_municipio(text) to authenticated;
  end if;
end $$;

notify pgrst, 'reload schema';
commit;
