-- 044 — Página Segurança e Auditoria (segurança, fase 4). Execute após a 043. Para desfazer: sql/044_rollback.sql.
--
-- Funções de consulta para a página Segurança do site. Todas recusam quem não é o login geral (erro 42501): a regra
-- fica no banco, não só no site. Elas só leem, menos seg_encerrar_sessao, que encerra uma sessão do site.
--
-- - seg_resumo(): números do painel (online agora, acessos e tentativas com erro, alterações de hoje).
-- - seg_online(): quem está no site agora (Ativo, Inativo, Offline), como sql/admin/usuarios_online.sql.
-- - seg_sessoes(de, ate, email, limite): sessões do período, com duração e como saiu.
-- - seg_eventos(de, ate, email, tipo, limite): entradas, páginas, exportações e saídas.
-- - seg_tentativas(de, ate): tentativas de login com erro, por e-mail digitado e IP.
-- - seg_auditoria(de, ate, email, tabela, operacao, texto, limite): alterações registradas pela auditoria, com o
--   funcionário a que se referem. Só leitura: a auditoria continua sem alteração nem exclusão (042).
-- - seg_encerrar_sessao(sessao): encerra uma sessão do site. O site daquela pessoa sai na próxima ação (até 2 minutos
--   de uso). Não bloqueia a conta: ela pode entrar de novo. Para bloquear, use sql/admin/bloquear_desbloquear_usuarios.sql.
--   Fica registrado na auditoria (operação ENCERRAR_SESSAO).
--
-- Datas: de e ate são dias no horário de Brasília (America/Sao_Paulo), com ate incluído. Período máximo de 366 dias;
-- no máximo 2000 linhas por consulta.
--
-- Não altera dados existentes. Pode rodar de novo.
begin;
do $$begin
  if to_regprocedure('public.registrar_acesso(text,uuid,text)') is null then
    raise exception 'Rode antes a migração sql/043_historico_acessos.sql.';
  end if;
end $$;

-- Evento de sessão encerrada pelo administrador.
alter table public.acessos_eventos drop constraint if exists acessos_eventos_tipo_check;
alter table public.acessos_eventos add constraint acessos_eventos_tipo_check
  check (tipo in ('login', 'logout', 'pagina', 'exportacao', 'inatividade', 'expirada', 'sem_perfil', 'encerrada_admin'));

create or replace function public.seg_exigir_geral() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.meu_perfil() is distinct from 'geral' then
    raise exception 'Somente o login geral acessa a página Segurança.' using errcode = '42501';
  end if;
end $$;

-- Período em horário de Brasília → intervalo em UTC. Recusa período invertido ou maior que 366 dias.
create or replace function public.seg_periodo(p_de date, p_ate date, out ini timestamptz, out fim timestamptz)
language plpgsql stable set search_path = '' as $$
begin
  if p_de is null or p_ate is null or p_ate < p_de then raise exception 'Período inválido.' using errcode = '22023'; end if;
  if p_ate - p_de > 366 then raise exception 'Escolha um período de até 366 dias.' using errcode = '22023'; end if;
  ini := p_de::timestamp at time zone 'America/Sao_Paulo';
  fim := (p_ate + 1)::timestamp at time zone 'America/Sao_Paulo';
end $$;

create or replace function public.seg_resumo() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c jsonb := public.config_seguranca_valores(); hoje timestamptz := date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
begin
  perform public.seg_exigir_geral();
  return jsonb_build_object(
    'ativos', (select count(distinct usuario_id) from public.acessos_sessoes where fim is null
               and ultima_atividade > now() - make_interval(mins => (c->>'ativo_min')::int)),
    'inativos', (select count(distinct usuario_id) from public.acessos_sessoes s where fim is null
               and ultima_atividade <= now() - make_interval(mins => (c->>'ativo_min')::int)
               and ultima_atividade > now() - make_interval(mins => (c->>'inativo_min')::int)
               and not exists (select 1 from public.acessos_sessoes o where o.usuario_id = s.usuario_id and o.fim is null
                               and o.ultima_atividade > now() - make_interval(mins => (c->>'ativo_min')::int))),
    'sessoes_hoje', (select count(*) from public.acessos_sessoes where inicio >= hoje),
    'pessoas_hoje', (select count(distinct usuario_id) from public.acessos_sessoes where inicio >= hoje and perfil is not null),
    'tentativas_24h', (select count(*) from public.acessos_tentativas where criado_em > now() - interval '24 hours'),
    'alteracoes_hoje', (select count(*) from public.auditoria where criado_em >= hoje),
    'bloqueados', (select count(*) from public.perfis where not ativo),
    'inatividade_min', (c->>'inatividade_min')::int,
    'sessao_max_horas', (c->>'sessao_max_horas')::int,
    'ativo_min', (c->>'ativo_min')::int,
    'inativo_min', (c->>'inativo_min')::int);
end $$;

create or replace function public.seg_online()
returns table (situacao text, email text, perfil text, bloqueado boolean, inicio timestamptz, ultima_atividade timestamptz,
               ip text, navegador text, sistema text, dispositivo text, sessao_id uuid)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare c jsonb := public.config_seguranca_valores();
begin
  perform public.seg_exigir_geral();
  return query
  select case when now() - s.ultima_atividade <= make_interval(mins => (c->>'ativo_min')::int) then 'Ativo'
              when now() - s.ultima_atividade <= make_interval(mins => (c->>'inativo_min')::int) then 'Inativo'
              else 'Offline' end,
         u.email::text, coalesce(p.perfil, s.perfil), coalesce(not p.ativo, false), s.inicio, s.ultima_atividade,
         s.ip, s.navegador, s.sistema, s.dispositivo, s.id
  from public.acessos_sessoes s
  left join auth.users u on u.id = s.usuario_id
  left join public.perfis p on p.id = s.usuario_id
  where s.fim is null and s.ultima_atividade > now() - interval '24 hours'
  order by s.ultima_atividade desc
  limit 2000;
end $$;

create or replace function public.seg_sessoes(p_de date, p_ate date, p_email text default '', p_limite int default 500)
returns table (sessao_id uuid, email text, perfil text, inicio timestamptz, fim timestamptz, ultima_atividade timestamptz,
               motivo_fim text, ip text, navegador text, sistema text, dispositivo text, paginas bigint, exportacoes bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare per record;
begin
  perform public.seg_exigir_geral();
  select * into per from public.seg_periodo(p_de, p_ate);
  return query
  select s.id, u.email::text, s.perfil, s.inicio, s.fim, s.ultima_atividade, s.motivo_fim, s.ip, s.navegador, s.sistema, s.dispositivo,
         (select count(*) from public.acessos_eventos e where e.sessao_id = s.id and e.tipo = 'pagina'),
         (select count(*) from public.acessos_eventos e where e.sessao_id = s.id and e.tipo = 'exportacao')
  from public.acessos_sessoes s
  left join auth.users u on u.id = s.usuario_id
  where s.inicio >= per.ini and s.inicio < per.fim
    and (coalesce(p_email, '') = '' or u.email ilike '%' || p_email || '%')
  order by s.inicio desc
  limit least(greatest(coalesce(p_limite, 500), 1), 2000);
end $$;

create or replace function public.seg_eventos(p_de date, p_ate date, p_email text default '', p_tipo text default '', p_limite int default 1000)
returns table (criado_em timestamptz, email text, tipo text, detalhe text, sessao_id uuid)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare per record;
begin
  perform public.seg_exigir_geral();
  select * into per from public.seg_periodo(p_de, p_ate);
  return query
  select e.criado_em, u.email::text, e.tipo, e.detalhe, e.sessao_id
  from public.acessos_eventos e
  left join auth.users u on u.id = e.usuario_id
  where e.criado_em >= per.ini and e.criado_em < per.fim
    and (coalesce(p_email, '') = '' or u.email ilike '%' || p_email || '%')
    and (coalesce(p_tipo, '') = '' or e.tipo = p_tipo)
  order by e.criado_em desc, e.id desc
  limit least(greatest(coalesce(p_limite, 1000), 1), 2000);
end $$;

create or replace function public.seg_tentativas(p_de date, p_ate date)
returns table (email text, ip text, tentativas bigint, primeira timestamptz, ultima timestamptz, email_existe boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare per record;
begin
  perform public.seg_exigir_geral();
  select * into per from public.seg_periodo(p_de, p_ate);
  return query
  select t.email, t.ip, count(*), min(t.criado_em), max(t.criado_em),
         exists(select 1 from auth.users u where lower(u.email) = t.email)
  from public.acessos_tentativas t
  where t.criado_em >= per.ini and t.criado_em < per.fim
  group by t.email, t.ip
  order by count(*) desc, max(t.criado_em) desc
  limit 2000;
end $$;

create or replace function public.seg_auditoria(p_de date, p_ate date, p_email text default '', p_tabela text default '',
  p_operacao text default '', p_texto text default '', p_limite int default 500)
returns table (id bigint, criado_em timestamptz, email text, operacao text, tabela text, registro_id text, referente text,
               valores_anteriores jsonb, valores_novos jsonb)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare per record; uuid_re constant text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
begin
  perform public.seg_exigir_geral();
  select * into per from public.seg_periodo(p_de, p_ate);
  return query
  with a as (
    select a.*, coalesce(a.valores_novos->>'funcionario_id', a.valores_anteriores->>'funcionario_id',
                         case when a.tabela = 'funcionarios' then a.registro_id end) as func_id
    from public.auditoria a
    where a.criado_em >= per.ini and a.criado_em < per.fim
      and (coalesce(p_tabela, '') = '' or a.tabela = p_tabela)
      and (coalesce(p_operacao, '') = '' or a.operacao = p_operacao)
  )
  select a.id, a.criado_em, coalesce(u.email::text, case when a.usuario_id is null then 'SQL Editor / sistema' end),
         a.operacao, a.tabela, a.registro_id,
         coalesce(f.nome, g.nome, nullif(concat_ws(' ', a.valores_novos->>'nome', a.valores_novos->>'email'), '')),
         a.valores_anteriores, a.valores_novos
  from a
  left join auth.users u on u.id = a.usuario_id
  left join public.funcionarios f on a.func_id ~ uuid_re and f.id = a.func_id::uuid
  left join public.gestores g on a.tabela = 'gestores' and a.registro_id ~ uuid_re and g.id = a.registro_id::uuid
  where (coalesce(p_email, '') = '' or u.email ilike '%' || p_email || '%')
    and (coalesce(p_texto, '') = '' or f.nome ilike '%' || p_texto || '%' or a.registro_id = p_texto
         or a.valores_novos::text ilike '%' || p_texto || '%' or a.valores_anteriores::text ilike '%' || p_texto || '%')
  order by a.id desc
  limit least(greatest(coalesce(p_limite, 500), 1), 2000);
end $$;

create or replace function public.seg_encerrar_sessao(p_sessao uuid) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare v_s public.acessos_sessoes; v_email text;
begin
  perform public.seg_exigir_geral();
  update public.acessos_sessoes set fim = now(), motivo_fim = 'encerrada_admin'
   where id = p_sessao and fim is null returning * into v_s;
  if v_s.id is null then return 'Sessão não encontrada ou já encerrada.'; end if;
  select email into v_email from auth.users where id = v_s.usuario_id;
  insert into public.acessos_eventos (sessao_id, usuario_id, tipo, detalhe) values (v_s.id, v_s.usuario_id, 'encerrada_admin', 'pelo login geral');
  insert into public.auditoria (usuario_id, operacao, tabela, registro_id, valores_anteriores, valores_novos)
  values (auth.uid(), 'ENCERRAR_SESSAO', 'acessos_sessoes', v_s.id::text,
          jsonb_build_object('email', v_email, 'inicio', v_s.inicio, 'ultima_atividade', v_s.ultima_atividade),
          jsonb_build_object('email', v_email, 'motivo_fim', 'encerrada_admin'));
  return 'Sessão encerrada. O site dessa pessoa sai na próxima ação.';
end $$;

revoke execute on function public.seg_exigir_geral(), public.seg_periodo(date, date), public.seg_resumo(), public.seg_online(),
  public.seg_sessoes(date, date, text, int), public.seg_eventos(date, date, text, text, int), public.seg_tentativas(date, date),
  public.seg_auditoria(date, date, text, text, text, text, int), public.seg_encerrar_sessao(uuid) from public, anon, authenticated;
grant execute on function public.seg_resumo(), public.seg_online(), public.seg_sessoes(date, date, text, int),
  public.seg_eventos(date, date, text, text, int), public.seg_tentativas(date, date),
  public.seg_auditoria(date, date, text, text, text, text, int), public.seg_encerrar_sessao(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
