-- Desfaz a 045 (alertas, gráficos, configuração e limpeza). Não apaga histórico, configuração nem auditoria.
-- Os limites de alerta gravados em config_seguranca ficam guardados, sem uso.
begin;
drop function if exists public.seg_alertas(int);
drop function if exists public.seg_graficos(int);
drop function if exists public.seg_limpar_historico(boolean);
drop function if exists public.seg_salvar_config(jsonb);
drop function if exists public.seg_config();
drop function if exists public.seg_config_faixas();
drop index if exists public.acessos_eventos_tipo_data_idx;
drop index if exists public.acessos_tentativas_email_idx;
drop index if exists public.auditoria_tabela_data_idx;
-- Volta os padrões da 043.
create or replace function public.config_seguranca_valores() returns jsonb
language sql stable security definer set search_path = '' as $$
  select '{"inatividade_min":30,"sessao_max_horas":8,"ativo_min":5,"inativo_min":15,"retencao_dias":365}'::jsonb
         || coalesce((select valores from public.config_seguranca where id = 1), '{}'::jsonb)
$$;
revoke execute on function public.config_seguranca_valores() from public, anon, authenticated;
notify pgrst, 'reload schema';
commit;
