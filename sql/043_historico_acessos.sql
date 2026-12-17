-- 043 — Histórico de acessos e sessões (segurança, fase 3). Execute após a 042. Para desfazer: sql/043_rollback.sql.
--
-- Registra quem entrou no site, quando, por quanto tempo, de onde (IP) e com qual navegador, as páginas abertas, as
-- exportações e as saídas (pelo botão Sair, por inatividade ou por tempo máximo). Também as tentativas de login com
-- erro. Nada disso aparece para os usuários: as tabelas não têm GRANT; o site só chama as funções abaixo.
--
-- O que é confirmado pelo servidor e o que é informado pelo navegador
-- - Confirmado pelo servidor: o usuário (auth.uid() do token), o perfil, os horários (now() do banco, em UTC) e o
--   IP de origem (cabeçalhos da requisição que chegam ao Supabase).
-- - Informado pelo navegador: o user-agent (navegador, sistema e tipo de aparelho são deduzidos dele), a página
--   aberta e o tipo de exportação. Na tentativa de login com erro, o e-mail digitado também vem do navegador.
-- Os horários ficam em UTC; as consultas mostram no horário de Brasília (America/Sao_Paulo).
--
-- Consumo do Supabase: o site manda 1 chamada no login, 1 a cada 2 minutos só enquanto a pessoa usa o site (parada,
-- não manda nada), 1 por troca de página e 1 por exportação. Cada usuário tem um limite de eventos por minuto, e as
-- tentativas de login com erro têm limite por IP e geral: o excesso é ignorado, sem erro.
--
-- Saída automática: o site sai sozinho depois de inatividade_min sem uso (o servidor também confere, com 5 minutos
-- de tolerância) e quando a sessão passa de sessao_max_horas. Quem burlar o site continua limitado pelas regras do
-- banco (RLS); a duração da sessão do próprio Supabase (Authentication > Sessions) é do plano Pro.
--
-- Configuração (tabela config_seguranca, editável pelo SQL Editor; a página de Segurança virá na fase 4):
-- inatividade_min 30, sessao_max_horas 8, ativo_min 5 e inativo_min 15 (situação em usuarios_online.sql),
-- retencao_dias 365 (para a rotina de retenção futura). Exemplo:
--   update public.config_seguranca set valores = valores || '{"inatividade_min": 20}', atualizado_em = now();
--
-- Não altera dados existentes. Pode rodar de novo.
-- Validar: sql/admin/verificar_migracoes.sql (coluna 043_historico_acessos), sql/admin/usuarios_online.sql e
-- sql/admin/historico_acessos.sql.
begin;

create table if not exists public.config_seguranca (
  id smallint primary key default 1 check (id = 1),
  valores jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now()
);
insert into public.config_seguranca (id, valores) values (1,
  '{"inatividade_min":30,"sessao_max_horas":8,"ativo_min":5,"inativo_min":15,"retencao_dias":365}')
on conflict (id) do nothing;

create table if not exists public.acessos_sessoes (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null,
  perfil text,
  inicio timestamptz not null default now(),
  ultima_atividade timestamptz not null default now(),
  fim timestamptz,
  motivo_fim text check (motivo_fim in ('logout', 'inatividade', 'expirada', 'encerrada_admin', 'sem_perfil')),
  ip text,
  user_agent text,
  navegador text,
  sistema text,
  dispositivo text
);
create index if not exists acessos_sessoes_usuario_idx on public.acessos_sessoes (usuario_id, inicio desc);
create index if not exists acessos_sessoes_abertas_idx on public.acessos_sessoes (ultima_atividade desc) where fim is null;
create index if not exists acessos_sessoes_inicio_idx on public.acessos_sessoes (inicio desc);

create table if not exists public.acessos_eventos (
  id bigint generated always as identity primary key,
  sessao_id uuid references public.acessos_sessoes(id) on delete cascade,
  usuario_id uuid not null,
  criado_em timestamptz not null default now(),
  tipo text not null check (tipo in ('login', 'logout', 'pagina', 'exportacao', 'inatividade', 'expirada', 'sem_perfil')),
  detalhe text check (detalhe is null or length(detalhe) <= 120)
);
create index if not exists acessos_eventos_data_idx on public.acessos_eventos (criado_em desc);
create index if not exists acessos_eventos_usuario_idx on public.acessos_eventos (usuario_id, criado_em desc);
create index if not exists acessos_eventos_sessao_idx on public.acessos_eventos (sessao_id);

create table if not exists public.acessos_tentativas (
  id bigint generated always as identity primary key,
  criado_em timestamptz not null default now(),
  email text check (email is null or length(email) <= 160),
  ip text,
  user_agent text
);
create index if not exists acessos_tentativas_data_idx on public.acessos_tentativas (criado_em desc);
create index if not exists acessos_tentativas_ip_idx on public.acessos_tentativas (ip, criado_em desc);

alter table public.config_seguranca enable row level security;
alter table public.acessos_sessoes enable row level security;
alter table public.acessos_eventos enable row level security;
alter table public.acessos_tentativas enable row level security;
revoke all on public.config_seguranca, public.acessos_sessoes, public.acessos_eventos, public.acessos_tentativas from public, anon, authenticated;

-- Configuração com os padrões para o que faltar.
create or replace function public.config_seguranca_valores() returns jsonb
language sql stable security definer set search_path = '' as $$
  select '{"inatividade_min":30,"sessao_max_horas":8,"ativo_min":5,"inativo_min":15,"retencao_dias":365}'::jsonb
         || coalesce((select valores from public.config_seguranca where id = 1), '{}'::jsonb)
$$;

-- IP e user-agent da requisição (cabeçalhos que chegam ao Supabase). IP inválido fica vazio.
create or replace function public.requisicao_origem(out ip text, out user_agent text)
language plpgsql stable security definer set search_path = '' as $$
declare h jsonb; v text;
begin
  begin h := nullif(current_setting('request.headers', true), '')::jsonb; exception when others then h := null; end;
  v := btrim(coalesce(h->>'cf-connecting-ip', split_part(h->>'x-forwarded-for', ',', 1), h->>'x-real-ip', ''));
  begin ip := host(v::inet); exception when others then ip := null; end;
  user_agent := left(h->>'user-agent', 300);
end $$;

-- Navegador, sistema e aparelho deduzidos do user-agent (informação do navegador, aproximada).
create or replace function public.descrever_user_agent(p_ua text, out navegador text, out sistema text, out dispositivo text)
language sql immutable set search_path = '' as $$
  select
    case when p_ua is null then null when p_ua ~ 'Edg/' then 'Edge' when p_ua ~ 'OPR/|Opera' then 'Opera'
         when p_ua ~ 'SamsungBrowser' then 'Samsung Internet' when p_ua ~ 'Firefox/|FxiOS' then 'Firefox'
         when p_ua ~ 'Chrome/|CriOS' then 'Chrome' when p_ua ~ 'Safari/' then 'Safari' else 'Outro' end,
    case when p_ua is null then null when p_ua ~ 'Windows' then 'Windows' when p_ua ~ 'Android' then 'Android'
         when p_ua ~ 'iPhone|iPad|iPod' then 'iOS' when p_ua ~ 'Mac OS X|Macintosh' then 'macOS'
         when p_ua ~ 'CrOS' then 'ChromeOS' when p_ua ~ 'Linux' then 'Linux' else 'Outro' end,
    case when p_ua is null then null when p_ua ~ 'iPad|Tablet' or (p_ua ~ 'Android' and p_ua !~ 'Mobile') then 'Tablet'
         when p_ua ~ 'Mobile|iPhone|iPod' then 'Celular' else 'Computador' end
$$;

-- O site registra a sessão e os eventos. Retorna a situação da sessão: o site sai sozinho se não for 'ativa'.
-- p_evento: login | atividade | pagina | exportacao | logout | inatividade.
create or replace function public.registrar_acesso(p_evento text, p_sessao uuid default null, p_detalhe text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); v_perfil text; v_cfg jsonb := public.config_seguranca_valores();
  v_s public.acessos_sessoes; v_origem record; v_ua record; v_detalhe text; v_recentes int;
begin
  if v_uid is null then raise exception 'Sem sessão' using errcode = '42501'; end if;
  if p_evento not in ('login', 'atividade', 'pagina', 'exportacao', 'logout', 'inatividade') then
    raise exception 'Evento inválido' using errcode = '22023';
  end if;
  v_detalhe := nullif(left(btrim(regexp_replace(coalesce(p_detalhe, ''), '[[:cntrl:]<>"''`\\]', '', 'g')), 120), '');
  v_perfil := public.meu_perfil();
  -- Limite por usuário: no máximo 30 eventos por minuto; o excesso é ignorado (sinal de atividade, saída e
  -- inatividade não contam).
  if p_evento in ('login', 'pagina', 'exportacao') then
    select count(*) into v_recentes from public.acessos_eventos
     where usuario_id = v_uid and criado_em > now() - interval '1 minute';
  end if;

  if p_evento = 'login' then
    if v_recentes >= 30 then return jsonb_build_object('situacao', 'ignorado'); end if;
    -- Fecha as sessões abertas deste usuário que passaram do tempo (limpeza sem rotina agendada).
    update public.acessos_sessoes set fim = least(now(), ultima_atividade + make_interval(mins => (v_cfg->>'inatividade_min')::int)),
           motivo_fim = case when inicio < now() - make_interval(hours => (v_cfg->>'sessao_max_horas')::int) then 'expirada' else 'inatividade' end
     where usuario_id = v_uid and fim is null
       and (ultima_atividade < now() - make_interval(mins => (v_cfg->>'inatividade_min')::int)
            or inicio < now() - make_interval(hours => (v_cfg->>'sessao_max_horas')::int));
    select * into v_origem from public.requisicao_origem();
    select * into v_ua from public.descrever_user_agent(v_origem.user_agent);
    insert into public.acessos_sessoes (usuario_id, perfil, ip, user_agent, navegador, sistema, dispositivo, fim, motivo_fim)
    values (v_uid, v_perfil, v_origem.ip, v_origem.user_agent, v_ua.navegador, v_ua.sistema, v_ua.dispositivo,
            case when v_perfil is null then now() end, case when v_perfil is null then 'sem_perfil' end)
    returning * into v_s;
    insert into public.acessos_eventos (sessao_id, usuario_id, tipo, detalhe)
    values (v_s.id, v_uid, case when v_perfil is null then 'sem_perfil' else 'login' end, v_detalhe);
    return jsonb_build_object('situacao', case when v_perfil is null then 'sem_perfil' else 'ativa' end, 'sessao', v_s.id,
      'inatividade_min', (v_cfg->>'inatividade_min')::int, 'sessao_max_horas', (v_cfg->>'sessao_max_horas')::int);
  end if;

  select * into v_s from public.acessos_sessoes where id = p_sessao and usuario_id = v_uid;
  if v_s.id is null then return jsonb_build_object('situacao', 'desconhecida'); end if;
  if v_s.fim is not null then return jsonb_build_object('situacao', coalesce(v_s.motivo_fim, 'encerrada')); end if;
  if v_perfil is null then
    update public.acessos_sessoes set fim = now(), motivo_fim = 'sem_perfil' where id = v_s.id;
    insert into public.acessos_eventos (sessao_id, usuario_id, tipo) values (v_s.id, v_uid, 'sem_perfil');
    return jsonb_build_object('situacao', 'sem_perfil');
  end if;
  if v_s.inicio < now() - make_interval(hours => (v_cfg->>'sessao_max_horas')::int) then
    update public.acessos_sessoes set fim = now(), motivo_fim = 'expirada' where id = v_s.id;
    insert into public.acessos_eventos (sessao_id, usuario_id, tipo) values (v_s.id, v_uid, 'expirada');
    return jsonb_build_object('situacao', 'expirada');
  end if;

  if p_evento <> 'logout'
     and v_s.ultima_atividade < now() - make_interval(mins => (v_cfg->>'inatividade_min')::int + 5) then
    update public.acessos_sessoes set fim = v_s.ultima_atividade + make_interval(mins => (v_cfg->>'inatividade_min')::int),
           motivo_fim = 'inatividade' where id = v_s.id;
    insert into public.acessos_eventos (sessao_id, usuario_id, tipo) values (v_s.id, v_uid, 'inatividade');
    return jsonb_build_object('situacao', 'inatividade');
  end if;

  if p_evento in ('logout', 'inatividade') then
    update public.acessos_sessoes set fim = now(), ultima_atividade = case when p_evento = 'logout' then now() else ultima_atividade end,
           motivo_fim = p_evento where id = v_s.id;
    insert into public.acessos_eventos (sessao_id, usuario_id, tipo) values (v_s.id, v_uid, p_evento);
    return jsonb_build_object('situacao', p_evento);
  end if;
  if p_evento in ('pagina', 'exportacao') and v_recentes >= 30 then return jsonb_build_object('situacao', 'ignorado'); end if;
  -- Atividade, página ou exportação: atualiza a última atividade (no máximo 1 gravação por minuto no sinal).
  if p_evento <> 'atividade' or v_s.ultima_atividade < now() - interval '1 minute' then
    update public.acessos_sessoes set ultima_atividade = now() where id = v_s.id;
  end if;
  if p_evento in ('pagina', 'exportacao') then
    insert into public.acessos_eventos (sessao_id, usuario_id, tipo, detalhe) values (v_s.id, v_uid, p_evento, v_detalhe);
  end if;
  return jsonb_build_object('situacao', 'ativa', 'sessao', v_s.id, 'inatividade_min', (v_cfg->>'inatividade_min')::int,
    'sessao_max_horas', (v_cfg->>'sessao_max_horas')::int);
end $$;

-- Tentativa de login com erro (chamada antes de entrar, sem sessão). Limite: 10 por IP em 10 minutos e 500 por hora
-- no total; o excesso é ignorado. Não diz se o e-mail existe.
create or replace function public.registrar_tentativa_login(p_email text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_origem record;
begin
  select * into v_origem from public.requisicao_origem();
  if (select count(*) from public.acessos_tentativas where ip is not distinct from v_origem.ip and criado_em > now() - interval '10 minutes') >= 10
     or (select count(*) from public.acessos_tentativas where criado_em > now() - interval '1 hour') >= 500 then
    return;
  end if;
  insert into public.acessos_tentativas (email, ip, user_agent)
  values (nullif(left(lower(btrim(coalesce(p_email, ''))), 160), ''), v_origem.ip, v_origem.user_agent);
end $$;

revoke execute on function public.config_seguranca_valores(), public.requisicao_origem(), public.descrever_user_agent(text),
  public.registrar_acesso(text, uuid, text), public.registrar_tentativa_login(text) from public, anon, authenticated;
grant execute on function public.registrar_acesso(text, uuid, text) to authenticated;
grant execute on function public.registrar_tentativa_login(text) to anon, authenticated;

notify pgrst, 'reload schema';
commit;
