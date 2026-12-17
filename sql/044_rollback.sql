-- Desfaz a 044 (página Segurança e Auditoria). Não apaga histórico nem auditoria: só tira as funções de consulta.
-- O site continua funcionando; a página Segurança passa a mostrar que falta a migração.
begin;
drop function if exists public.seg_resumo();
drop function if exists public.seg_online();
drop function if exists public.seg_sessoes(date, date, text, int);
drop function if exists public.seg_eventos(date, date, text, text, int);
drop function if exists public.seg_tentativas(date, date);
drop function if exists public.seg_auditoria(date, date, text, text, text, text, int);
drop function if exists public.seg_encerrar_sessao(uuid);
drop function if exists public.seg_periodo(date, date);
drop function if exists public.seg_exigir_geral();
-- Eventos 'encerrada_admin' continuam no histórico; a regra antiga não os aceitaria, por isso a regra fica como está.
notify pgrst, 'reload schema';
commit;
