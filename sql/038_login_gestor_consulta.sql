-- 038: perfil 'gestor_consulta' (login de consulta por gestor). É um login separado, que não mexe no login do gestor:
-- tem o mesmo acesso do login da diretoria (034), mas vê só os funcionários dos gestores ligados a ele na tabela
-- logins_consulta_gestor (um ou mais gestores por login; um gestor pode ter vários logins de consulta).
-- No site: só a página Escalas, nas visões Tabela e Semanal, sem o filtro de DSR, sem Gerar escala, Padrão,
-- Funcionários e Jornada e sem os botões de lançar; consulta e extrai as planilhas (.xlsx).
-- No banco: as funções que gravam aceitam só os perfis da lista delas (e pode_gerir_funcionario devolve false para
-- este perfil), então recusam o gestor_consulta. O login do gestor (gestores.usuario_id, perfil 'gestor') não muda.
-- Criar os logins: sql/admin/criar_login_gestor_consulta.sql. Pode rodar mais de uma vez. Desfazer: sql/038_rollback.sql.
begin;

do $$begin
  if to_regclass('public.gestores') is null then
    raise exception 'Aplique a migração 018 (sql/018_gestor_por_matricula.sql) antes da 038.';
  end if;
  if not exists (select 1 from pg_constraint where conname = 'perfis_perfil_check'
                 and pg_get_constraintdef(oid) like '%diretoria%') then
    raise exception 'Aplique a migração 034 (sql/034_login_diretoria.sql) antes da 038.';
  end if;
end $$;

alter table public.perfis drop constraint if exists perfis_perfil_check;
alter table public.perfis add constraint perfis_perfil_check
  check (perfil in ('administrador','gestor','visualizacao','funcionario','geral','gerente','diretoria','gestor_consulta'));

-- Quais gestores cada login de consulta vê. Só o SQL Editor grava; o site não lê a tabela (a permissão é conferida
-- na função abaixo).
create table if not exists public.logins_consulta_gestor (
  id uuid primary key default gen_random_uuid(),   -- a auditoria (001) exige um id
  usuario_id uuid not null references public.perfis(id) on delete cascade,
  gestor_id uuid not null references public.gestores(id) on delete cascade,
  criado_em timestamptz not null default now(),
  unique (usuario_id, gestor_id)
);
drop trigger if exists auditar_logins_consulta_gestor on public.logins_consulta_gestor;
create trigger auditar_logins_consulta_gestor after insert or update or delete on public.logins_consulta_gestor
for each row execute function public.auditar_alteracao();
alter table public.logins_consulta_gestor enable row level security;
revoke all on public.logins_consulta_gestor from public, anon, authenticated;

-- O login atual (gestor_consulta) vê os funcionários ligados a p_gestor? Só gestor ativo ligado ao login.
create or replace function public.consulta_ve_gestor(p_gestor uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select p_gestor is not null and public.meu_perfil() = 'gestor_consulta' and exists (
    select 1 from public.logins_consulta_gestor c
    join public.gestores g on g.id = c.gestor_id and g.ativo
    where c.usuario_id = auth.uid() and c.gestor_id = p_gestor)
$$;
revoke execute on function public.consulta_ve_gestor(uuid) from public, anon;
grant execute on function public.consulta_ve_gestor(uuid) to authenticated;

-- Leitura: o gestor_consulta vê os funcionários dos gestores ligados a ele. O perfil gestor não muda.
-- Gravação (pode_gerir_funcionario) não muda: para este perfil continua false.
create or replace function public.pode_ver_funcionario(p_equipe text, p_gestor uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select case public.meu_perfil()
    when 'gestor' then public.acessa_gestor(p_gestor)
    when 'gestor_consulta' then public.consulta_ve_gestor(p_gestor)
    else public.pode_ver_equipe(p_equipe)
  end
$$;

-- Configuração da empresa: o gestor_consulta recebe a cobertura de todos os setores, como o gestor.
create or replace function public.configuracao_do_setor() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare config jsonb;
begin
  if to_regclass('public.empresas') is null then return null; end if;
  select jsonb_build_object('id',e.id,'nome',e.nome,'logo_url',e.logo_url,
    'cor_primaria',e.cor_primaria,'tema',e.tema,'regras',e.regras,
    'cobertura',case when p.perfil in ('geral','gestor','gerente','diretoria','gestor_consulta') then e.cobertura
      else jsonb_build_object('geral',e.cobertura->'geral','equipes',
        case when (e.cobertura->'equipes') ? pe.equipe
          then jsonb_build_object(pe.equipe,e.cobertura->'equipes'->pe.equipe)
          else '{}'::jsonb end) end) into config
  from public.perfis p left join public.perfil_equipes pe on pe.usuario_id=p.id
    join public.empresas e on e.id=p.empresa_id
  where p.id=auth.uid() and p.ativo and (p.perfil in ('geral','gestor','gerente','diretoria','gestor_consulta') or pe.usuario_id is not null)
  limit 1;
  return config;
end $$;

commit;
