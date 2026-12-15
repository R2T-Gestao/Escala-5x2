-- Desfaz a 038: tira o perfil 'gestor_consulta' e a tabela logins_consulta_gestor. Antes, passe esses logins para
-- outro perfil (ou apague o perfil deles), senão a restrição de perfis não volta e nada é alterado.
-- O login dos gestores (perfil 'gestor') não é afetado.
begin;

do $$begin
  if exists (select 1 from public.perfis where perfil = 'gestor_consulta') then
    raise exception 'Há login com perfil gestor_consulta. Troque o perfil desses logins antes de desfazer a 038.';
  end if;
end $$;

alter table public.perfis drop constraint if exists perfis_perfil_check;
alter table public.perfis add constraint perfis_perfil_check
  check (perfil in ('administrador','gestor','visualizacao','funcionario','geral','gerente','diretoria'));

create or replace function public.pode_ver_funcionario(p_equipe text, p_gestor uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select case public.meu_perfil()
    when 'gestor' then public.acessa_gestor(p_gestor)
    else public.pode_ver_equipe(p_equipe)
  end
$$;

drop function if exists public.consulta_ve_gestor(uuid);
drop table if exists public.logins_consulta_gestor;

create or replace function public.configuracao_do_setor() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare config jsonb;
begin
  if to_regclass('public.empresas') is null then return null; end if;
  select jsonb_build_object('id',e.id,'nome',e.nome,'logo_url',e.logo_url,
    'cor_primaria',e.cor_primaria,'tema',e.tema,'regras',e.regras,
    'cobertura',case when p.perfil in ('geral','gestor','gerente','diretoria') then e.cobertura
      else jsonb_build_object('geral',e.cobertura->'geral','equipes',
        case when (e.cobertura->'equipes') ? pe.equipe
          then jsonb_build_object(pe.equipe,e.cobertura->'equipes'->pe.equipe)
          else '{}'::jsonb end) end) into config
  from public.perfis p left join public.perfil_equipes pe on pe.usuario_id=p.id
    join public.empresas e on e.id=p.empresa_id
  where p.id=auth.uid() and p.ativo and (p.perfil in ('geral','gestor','gerente','diretoria') or pe.usuario_id is not null)
  limit 1;
  return config;
end $$;

commit;
