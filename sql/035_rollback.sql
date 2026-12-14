-- Reverte a 035: as regras de acesso de horarios_jornada, padroes_escala, ferias e regime_dsr_funcionario voltam a
-- ser as da 021, 023, 026 e 027 (permissão conferida em cada linha) e a função ultima_alteracao() sai.
-- O site continua funcionando sem ela (recarrega tudo a cada minuto, como antes). Não altera dados.
begin;

do $$
declare t text;
begin
  foreach t in array array['horarios_jornada', 'padroes_escala', 'ferias', 'regime_dsr_funcionario'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists %I on public.%I', t || '_ler', t);
      execute format('create policy %I on public.%I for select to authenticated '
        'using (exists(select 1 from public.funcionarios f where f.id = funcionario_id '
        'and public.pode_ver_funcionario(f.equipe, f.gestor_id)))', t || '_ler', t);
    end if;
  end loop;
end $$;

drop function if exists public.ultima_alteracao();

commit;
