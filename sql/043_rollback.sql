-- Desfaz a 043 (histórico de acessos e sessões). ATENÇÃO: apaga o histórico de acessos, sessões e tentativas de
-- login registrado desde a 043. Exporte antes, se precisar guardar (sql/admin/historico_acessos.sql).
-- O site continua funcionando: sem as funções, ele para de registrar acessos e de sair sozinho por inatividade.
begin;
drop function if exists public.registrar_acesso(text, uuid, text);
drop function if exists public.registrar_tentativa_login(text);
drop function if exists public.requisicao_origem();
drop function if exists public.descrever_user_agent(text);
drop function if exists public.config_seguranca_valores();
drop table if exists public.acessos_eventos;
drop table if exists public.acessos_tentativas;
drop table if exists public.acessos_sessoes;
drop table if exists public.config_seguranca;
notify pgrst, 'reload schema';
commit;
