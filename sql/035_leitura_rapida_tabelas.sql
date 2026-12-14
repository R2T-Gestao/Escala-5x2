-- Aplicar uma vez no SQL Editor, depois da 029.
-- 035: leitura mais rápida das tabelas ligadas ao funcionário e conferência leve de alterações.
--
-- 1. Regras de acesso (RLS) de horarios_jornada, padroes_escala, ferias e regime_dsr_funcionario.
--    Antes (021, 023, 026 e 027), cada linha procurava o funcionário e chamava pode_ver_funcionario (que consulta o
--    perfil, o setor e o gestor), linha por linha: leituras de tabelas pequenas levavam perto de 1 segundo.
--    Agora usam a mesma regra da 029 (jornadas): a lista de funcionários visíveis (funcionarios_visiveis) é montada
--    uma vez por consulta, e cada linha só confere se o funcionário está nessa lista.
--    Quem vê o quê não muda: é a mesma regra (pode_ver_funcionario) de antes.
--
-- 2. ultima_alteracao(): um marcador que muda sempre que algo é gravado (o número do último registro da auditoria,
--    que registra funcionários, jornadas, férias, horários, padrões, gestores e perfis, e a data da última alteração
--    da configuração da escala). O site confere esse marcador a cada minuto e só recarrega tudo quando ele muda.
--    Não devolve nenhum dado de funcionário.
--
-- Não altera dados nem as rotinas de gravação. Para desfazer: sql/035_rollback.sql.
begin;

do $$begin
  if to_regprocedure('public.funcionarios_visiveis()') is null then
    raise exception 'Aplique a 029 antes da 035';
  end if;
end $$;

do $$
declare t text;
begin
  foreach t in array array['horarios_jornada', 'padroes_escala', 'ferias', 'regime_dsr_funcionario'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists %I on public.%I', t || '_ler', t);
      execute format('create policy %I on public.%I for select to authenticated '
        'using (funcionario_id in (select public.funcionarios_visiveis()))', t || '_ler', t);
    end if;
  end loop;
end $$;

create or replace function public.ultima_alteracao() returns text
language sql stable security definer set search_path = '' as $$
  select case when public.meu_perfil() is null then null else
    coalesce((select max(a.id) from public.auditoria a), 0)::text || '|' ||
    coalesce((select max(c.atualizado_em) from public.config_escala c)::text, '')
  end
$$;
revoke execute on function public.ultima_alteracao() from public, anon;
grant execute on function public.ultima_alteracao() to authenticated;

commit;
