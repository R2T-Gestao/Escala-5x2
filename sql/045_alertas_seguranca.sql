-- 045 — Alertas, gráficos, configuração e limpeza do histórico de acessos (segurança, fase 5). Execute após a 044.
-- Para desfazer: sql/045_rollback.sql.
--
-- Funções para a página Segurança, todas só para o login geral (as outras contas recebem erro 42501):
-- - seg_alertas(dias): situações que merecem atenção, calculadas na hora (sem rotina agendada):
--   muitas tentativas de login com erro no mesmo e-mail (por hora) ou o mesmo IP tentando vários e-mails (por dia);
--   acesso fora do horário; a mesma conta aberta em IPs diferentes ao mesmo tempo; muitas extrações de planilha (por
--   hora); alteração ou exclusão em massa na escala (por 10 minutos); mudança de perfil, bloqueio, gestor consulta
--   ligado ou desligado; configuração de segurança alterada, histórico limpo e sessão encerrada.
-- - seg_graficos(dias): acessos, pessoas, alterações e logins com erro por dia, e acessos por perfil.
-- - seg_config() e seg_salvar_config(valores): tempos de sessão, limites dos alertas e retenção. Cada mudança fica
--   na auditoria (CONFIG_SEGURANCA).
-- - seg_limpar_historico(confirmar): apaga sessões, eventos e tentativas de login com mais de retencao_dias (mínimo
--   90). Sem confirmar, só mostra quantos seriam apagados. Fica na auditoria (LIMPAR_HISTORICO). A auditoria de
--   alterações NUNCA é apagada por aqui (ela continua imutável, 042).
--
-- Também cria índices para as consultas dos alertas continuarem rápidas com o histórico crescendo.
-- Não altera dados existentes. Pode rodar de novo.
begin;
do $$begin
  if to_regprocedure('public.seg_exigir_geral()') is null then
    raise exception 'Rode antes a migração sql/044_pagina_seguranca.sql.';
  end if;
end $$;

create index if not exists acessos_eventos_tipo_data_idx on public.acessos_eventos (tipo, criado_em desc);
create index if not exists acessos_tentativas_email_idx on public.acessos_tentativas (email, criado_em desc);
create index if not exists auditoria_tabela_data_idx on public.auditoria (tabela, criado_em desc);

-- Padrões novos (os valores já gravados em config_seguranca continuam valendo).
create or replace function public.config_seguranca_valores() returns jsonb
language sql stable security definer set search_path = '' as $$
  select '{"inatividade_min":30,"sessao_max_horas":8,"ativo_min":5,"inativo_min":15,"retencao_dias":365,
           "alerta_tentativas":5,"alerta_emails_por_ip":3,"alerta_hora_inicio":22,"alerta_hora_fim":6,
           "alerta_exportacoes":20,"alerta_massa":200}'::jsonb
         || coalesce((select valores from public.config_seguranca where id = 1), '{}'::jsonb)
$$;

-- Faixas aceitas em seg_salvar_config.
create or replace function public.seg_config_faixas() returns jsonb
language sql immutable set search_path = '' as $$
  select '{"inatividade_min":[5,240],"sessao_max_horas":[1,24],"ativo_min":[1,60],"inativo_min":[2,240],
           "retencao_dias":[90,3650],"alerta_tentativas":[3,100],"alerta_emails_por_ip":[2,50],
           "alerta_hora_inicio":[0,23],"alerta_hora_fim":[0,23],"alerta_exportacoes":[3,500],"alerta_massa":[10,5000]}'::jsonb
$$;

create or replace function public.seg_config() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.seg_exigir_geral();
  return jsonb_build_object('valores', public.config_seguranca_valores(), 'faixas', public.seg_config_faixas());
end $$;

create or replace function public.seg_salvar_config(p_valores jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare faixas jsonb := public.seg_config_faixas(); antes jsonb := public.config_seguranca_valores(); depois jsonb;
        k text; v jsonb; n numeric; mudou jsonb := '{}'::jsonb;
begin
  perform public.seg_exigir_geral();
  if p_valores is null or jsonb_typeof(p_valores) <> 'object' then raise exception 'Nada para salvar.' using errcode = '22023'; end if;
  for k, v in select * from jsonb_each(p_valores) loop
    if not faixas ? k then raise exception 'Configuração desconhecida: %', k using errcode = '22023'; end if;
    if jsonb_typeof(v) <> 'number' then raise exception '% precisa ser um número.', k using errcode = '22023'; end if;
    n := v::text::numeric;
    if n <> trunc(n) or n < (faixas->k->>0)::numeric or n > (faixas->k->>1)::numeric then
      raise exception '% precisa ficar entre % e %.', k, faixas->k->>0, faixas->k->>1 using errcode = '22023';
    end if;
    if antes->k is distinct from v then mudou := mudou || jsonb_build_object(k, v); end if;
  end loop;
  depois := antes || mudou;
  if (depois->>'inativo_min')::int <= (depois->>'ativo_min')::int then
    raise exception 'O tempo de inativo precisa ser maior que o de ativo.' using errcode = '22023';
  end if;
  if mudou = '{}'::jsonb then return jsonb_build_object('mensagem', 'Nada mudou.', 'valores', depois); end if;
  insert into public.config_seguranca (id, valores, atualizado_em) values (1, mudou, now())
  on conflict (id) do update set valores = public.config_seguranca.valores || excluded.valores, atualizado_em = now();
  insert into public.auditoria (usuario_id, operacao, tabela, registro_id, valores_anteriores, valores_novos)
  select auth.uid(), 'CONFIG_SEGURANCA', 'config_seguranca', '1',
         (select jsonb_object_agg(key, antes->key) from jsonb_object_keys(mudou) key), mudou;
  return jsonb_build_object('mensagem', 'Configuração salva.', 'valores', public.config_seguranca_valores());
end $$;

create or replace function public.seg_limpar_historico(p_confirmar boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare dias int := greatest((public.config_seguranca_valores()->>'retencao_dias')::int, 90);
        limite timestamptz := now() - make_interval(days => dias); ns bigint; ne bigint; nt bigint;
begin
  perform public.seg_exigir_geral();
  select count(*) into ns from public.acessos_sessoes where coalesce(fim, ultima_atividade) < limite;
  select count(*) into ne from public.acessos_eventos e join public.acessos_sessoes s on s.id = e.sessao_id
   where coalesce(s.fim, s.ultima_atividade) < limite;
  select count(*) into nt from public.acessos_tentativas where criado_em < limite;
  if coalesce(p_confirmar, false) and ns + nt > 0 then
    delete from public.acessos_sessoes where coalesce(fim, ultima_atividade) < limite; -- os eventos vão junto
    delete from public.acessos_tentativas where criado_em < limite;
    insert into public.auditoria (usuario_id, operacao, tabela, registro_id, valores_anteriores, valores_novos)
    values (auth.uid(), 'LIMPAR_HISTORICO', 'acessos_sessoes', 'retencao:' || dias,
            null, jsonb_build_object('retencao_dias', dias, 'antes_de', limite, 'sessoes', ns, 'eventos', ne, 'tentativas', nt));
  end if;
  return jsonb_build_object('retencao_dias', dias, 'antes_de', limite, 'sessoes', ns, 'eventos', ne, 'tentativas', nt,
                            'apagado', coalesce(p_confirmar, false) and ns + nt > 0);
end $$;

create or replace function public.seg_graficos(p_dias int default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare n int := least(greatest(coalesce(p_dias, 30), 7), 90); hoje date := (now() at time zone 'America/Sao_Paulo')::date;
        ini timestamptz := (hoje - (n - 1))::timestamp at time zone 'America/Sao_Paulo';
begin
  perform public.seg_exigir_geral();
  return jsonb_build_object(
    'dias', (select jsonb_agg(jsonb_build_object('dia', d.dia,
                'acessos', (select count(*) from public.acessos_sessoes s where s.inicio >= d.ini and s.inicio < d.fim and s.perfil is not null),
                'pessoas', (select count(distinct s.usuario_id) from public.acessos_sessoes s where s.inicio >= d.ini and s.inicio < d.fim and s.perfil is not null),
                'alteracoes', (select count(*) from public.auditoria a where a.criado_em >= d.ini and a.criado_em < d.fim),
                'tentativas', (select count(*) from public.acessos_tentativas t where t.criado_em >= d.ini and t.criado_em < d.fim))
              order by d.dia)
             from (select g::date as dia, g::date::timestamp at time zone 'America/Sao_Paulo' as ini,
                          (g::date + 1)::timestamp at time zone 'America/Sao_Paulo' as fim
                   from generate_series(hoje - (n - 1), hoje, interval '1 day') g) d),
    'perfis', coalesce((select jsonb_agg(jsonb_build_object('perfil', x.perfil, 'acessos', x.qt) order by x.qt desc)
              from (select coalesce(s.perfil, 'sem perfil') as perfil, count(*) as qt from public.acessos_sessoes s
                    where s.inicio >= ini group by 1) x), '[]'::jsonb));
end $$;

create or replace function public.seg_alertas(p_dias int default 7)
returns table (nivel text, tipo text, titulo text, detalhe text, email text, quando timestamptz, aba text, tabela text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare c jsonb := public.config_seguranca_valores();
        ini timestamptz := now() - make_interval(days => least(greatest(coalesce(p_dias, 7), 1), 90));
        h_ini int := (c->>'alerta_hora_inicio')::int; h_fim int := (c->>'alerta_hora_fim')::int;
begin
  perform public.seg_exigir_geral();
  return query
  with
  tent_email as (
    select t.email, count(*) as qt, max(t.criado_em) as ult
    from public.acessos_tentativas t where t.criado_em >= ini and t.email is not null
    group by t.email, date_trunc('hour', t.criado_em) having count(*) >= (c->>'alerta_tentativas')::int),
  tent_ip as (
    select t.ip, count(distinct t.email) as emails, count(*) as qt, max(t.criado_em) as ult
    from public.acessos_tentativas t where t.criado_em >= ini and t.ip is not null
    group by t.ip, (t.criado_em at time zone 'America/Sao_Paulo')::date
    having count(distinct t.email) >= (c->>'alerta_emails_por_ip')::int),
  fora as (
    select s.usuario_id, s.inicio, s.ip, extract(hour from s.inicio at time zone 'America/Sao_Paulo')::int as hora
    from public.acessos_sessoes s where s.inicio >= ini and s.perfil is not null and h_ini <> h_fim),
  fora_hor as (
    select * from fora f where case when h_ini > h_fim then f.hora >= h_ini or f.hora < h_fim else f.hora >= h_ini and f.hora < h_fim end),
  simult as (
    select distinct on (a.usuario_id, (greatest(a.inicio, b.inicio) at time zone 'America/Sao_Paulo')::date)
           a.usuario_id, a.ip as ip1, b.ip as ip2, greatest(a.inicio, b.inicio) as qd
    from public.acessos_sessoes a
    join public.acessos_sessoes b on b.usuario_id = a.usuario_id and b.inicio > a.inicio
     and a.ip is not null and b.ip is not null and a.ip <> b.ip
     and b.inicio < coalesce(a.fim, a.ultima_atividade)
    where a.inicio >= ini and b.inicio >= ini and a.perfil is not null and b.perfil is not null
    order by a.usuario_id, (greatest(a.inicio, b.inicio) at time zone 'America/Sao_Paulo')::date, greatest(a.inicio, b.inicio) desc),
  export as (
    select e.usuario_id, count(*) as qt, max(e.criado_em) as ult from public.acessos_eventos e
    where e.criado_em >= ini and e.tipo = 'exportacao'
    group by e.usuario_id, date_trunc('hour', e.criado_em) having count(*) >= (c->>'alerta_exportacoes')::int),
  massa as (
    select a.usuario_id, count(*) as qt, count(*) filter (where a.operacao = 'DELETE') as apagados, max(a.criado_em) as ult
    from public.auditoria a where a.criado_em >= ini and a.tabela = 'jornadas' and a.operacao in ('UPDATE', 'DELETE')
    group by a.usuario_id, date_bin('10 minutes', a.criado_em, timestamptz '2000-01-01')
    having count(*) >= (c->>'alerta_massa')::int),
  perf as (
    select a.usuario_id, a.criado_em, a.operacao, a.tabela, a.valores_anteriores as va, a.valores_novos as vn
    from public.auditoria a
    where a.criado_em >= ini
      and ((a.tabela = 'perfis' and (a.operacao <> 'UPDATE' or a.valores_anteriores->'perfil' is distinct from a.valores_novos->'perfil'
                                     or a.valores_anteriores->'ativo' is distinct from a.valores_novos->'ativo'))
           or a.tabela = 'logins_consulta_gestor'
           or a.operacao in ('CONFIG_SEGURANCA', 'LIMPAR_HISTORICO', 'ENCERRAR_SESSAO'))),
  todos as (
    select 'alto' as nv, 'tentativas_email' as tp, 'Muitas tentativas de login com erro' as tt,
           t.qt || ' tentativas em 1 hora com este e-mail (possível tentativa de adivinhar a senha)' as dt,
           t.email as em, t.ult as qd, 'tentativas' as ab, null::text as tb
    from tent_email t
    union all
    select 'alto', 'tentativas_ip', 'Mesmo IP tentando vários e-mails',
           'IP ' || t.ip || ': ' || t.emails || ' e-mails diferentes, ' || t.qt || ' tentativas no dia', null, t.ult, 'tentativas', null
    from tent_ip t
    union all
    select 'medio', 'simultaneo', 'Mesma conta em dois lugares ao mesmo tempo',
           'IPs ' || s.ip1 || ' e ' || s.ip2 || ' com sessões abertas juntas (pode ser troca de rede do celular)', u.email::text, s.qd, 'sessoes', null
    from simult s left join auth.users u on u.id = s.usuario_id
    union all
    select 'medio', 'exportacoes', 'Muitas extrações de planilha',
           e.qt || ' extrações em 1 hora', u.email::text, e.ult, 'eventos', null
    from export e left join auth.users u on u.id = e.usuario_id
    union all
    select 'medio', 'massa', 'Alteração em massa na escala',
           m.qt || ' lançamentos alterados ou apagados em 10 minutos (' || m.apagados || ' apagados)',
           coalesce(u.email::text, 'SQL Editor / sistema'), m.ult, 'auditoria', 'jornadas'
    from massa m left join auth.users u on u.id = m.usuario_id
    union all
    select 'info', 'fora_horario', 'Acesso fora do horário',
           'Entrou às ' || to_char(f.inicio at time zone 'America/Sao_Paulo', 'HH24:MI') || coalesce(' · IP ' || f.ip, ''),
           u.email::text, f.inicio, 'sessoes', null
    from fora_hor f left join auth.users u on u.id = f.usuario_id
    union all
    select case when p.tabela = 'perfis' and p.vn->>'perfil' in ('geral', 'administrador') then 'medio' else 'info' end,
           case when p.tabela = 'perfis' then 'perfil' when p.tabela = 'logins_consulta_gestor' then 'gestor_consulta' else 'seguranca' end,
           case when p.operacao = 'CONFIG_SEGURANCA' then 'Configuração de segurança alterada'
                when p.operacao = 'LIMPAR_HISTORICO' then 'Histórico de acessos antigo apagado'
                when p.operacao = 'ENCERRAR_SESSAO' then 'Sessão encerrada pelo login geral'
                when p.tabela = 'logins_consulta_gestor' then case when p.operacao = 'DELETE' then 'Gestor desligado de um gestor consulta' else 'Gestor ligado a um gestor consulta' end
                when p.operacao = 'INSERT' then 'Conta com perfil novo'
                when p.operacao = 'DELETE' then 'Perfil de conta removido'
                when p.va->'ativo' is distinct from p.vn->'ativo' then case when (p.vn->>'ativo')::boolean then 'Conta desbloqueada' else 'Conta bloqueada' end
                else 'Perfil de acesso alterado' end,
           case when p.operacao = 'CONFIG_SEGURANCA' then left(p.vn::text, 160)
                when p.operacao = 'LIMPAR_HISTORICO' then (p.vn->>'sessoes') || ' sessões e ' || (p.vn->>'tentativas') || ' tentativas com mais de ' || (p.vn->>'retencao_dias') || ' dias'
                when p.operacao = 'ENCERRAR_SESSAO' then 'Sessão de ' || coalesce(p.vn->>'email', '?')
                when p.tabela = 'logins_consulta_gestor' then 'Conta ' || coalesce(uc.email::text, '?') || ' · gestor ' || coalesce(g.nome, '?')
                when p.operacao = 'UPDATE' then coalesce(up.email::text, '?') || ': ' || coalesce(p.va->>'perfil', '—') || ' → ' || coalesce(p.vn->>'perfil', '—')
                     || case when p.va->'ativo' is distinct from p.vn->'ativo' then ' · ativo: ' || coalesce(p.vn->>'ativo', '—') else '' end
                else coalesce(up.email::text, '?') || ': ' || coalesce(p.vn->>'perfil', p.va->>'perfil', '—') end,
           coalesce(u.email::text, 'SQL Editor / sistema'), p.criado_em, 'auditoria',
           case when p.tabela in ('perfis', 'logins_consulta_gestor') then p.tabela end
    from perf p
    left join auth.users u on u.id = p.usuario_id
    left join auth.users up on p.tabela = 'perfis' and up.id::text = coalesce(p.vn->>'id', p.va->>'id')
    left join auth.users uc on p.tabela = 'logins_consulta_gestor' and uc.id::text = coalesce(p.vn->>'usuario_id', p.va->>'usuario_id')
    left join public.gestores g on p.tabela = 'logins_consulta_gestor' and g.id::text = coalesce(p.vn->>'gestor_id', p.va->>'gestor_id')
  )
  select t.nv, t.tp, t.tt, t.dt, t.em, t.qd, t.ab, t.tb from todos t
  order by case t.nv when 'alto' then 0 when 'medio' then 1 else 2 end, t.qd desc
  limit 300;
end $$;

revoke execute on function public.seg_config_faixas(), public.seg_config(), public.seg_salvar_config(jsonb),
  public.seg_limpar_historico(boolean), public.seg_graficos(int), public.seg_alertas(int) from public, anon, authenticated;
grant execute on function public.seg_config(), public.seg_salvar_config(jsonb), public.seg_limpar_historico(boolean),
  public.seg_graficos(int), public.seg_alertas(int) to authenticated;

notify pgrst, 'reload schema';
commit;
