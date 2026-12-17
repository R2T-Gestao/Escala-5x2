-- ATENÇÃO (repositório público): copie este modelo para sql/admin/privado/ antes de preencher com e-mails reais.
--
-- ALTERAR O PERFIL DE UM USUÁRIO (ou de vários: uma linha por usuário).
--
-- Passo a passo
-- 1. Troque as linhas de exemplo em "values": ('e-mail', 'novo perfil'). Perfis aceitos:
--    geral, administrador, gerente, diretoria, gestor, gestor_consulta.
-- 2. Clique em Run e confira a tabela: E-mail | Perfil anterior | Perfil atual | Situação.
--
-- Proteções
-- - Contas geral e administrador são PROTEGIDAS: não perdem nem ganham esses perfis, a não ser que você mude
--   permitir_privilegiado para true logo abaixo. Mesmo assim, o último login geral ativo nunca perde o perfil.
-- - Conta bloqueada não é alterada (desbloqueie antes em bloquear_desbloquear_usuarios.sql).
-- - Conta sem perfil ganha o perfil novo. Conta com acesso revogado volta a ter acesso, já no perfil novo.
-- - Gestor precisa estar ligado a um gestor (vincular_login_gestor.sql) e gestor consulta precisa dos gestores que
--   vê (criar_login_gestor_consulta.sql); sem isso o login entra, mas não vê funcionários. O resultado avisa.
--   Exceção: o login de um gestor que vira gestor consulta é ligado sozinho ao próprio gestor.
-- - As sessões abertas da conta alterada são encerradas (ela entra de novo já com o perfil novo).
-- - Transação: se der qualquer erro, nada é gravado. Pode rodar de novo sem duplicar nada.
-- - Auditoria: o gatilho grava a mudança em public.auditoria, e o script grava mais uma linha por conta alterada
--   (operação SCRIPT, tabela admin:alterar_perfil_usuario).
begin;
create temp table opcoes on commit drop as select false as permitir_privilegiado;

create temp table lista on commit drop as
select distinct on (lower(btrim(email))) lower(btrim(email)) as email, lower(btrim(perfil)) as perfil_novo from (values
  ('pessoa@empresa.com.br', 'diretoria')
) as v(email, perfil)
where btrim(coalesce(email, '')) <> '';

create temp table decisao on commit drop as
select l.email, l.perfil_novo, u.id as usuario_id, p.perfil as perfil_anterior, p.ativo as ativo_anterior,
  case
    when u.id is null then 'Usuário não encontrado'
    when l.perfil_novo not in ('geral', 'administrador', 'gerente', 'diretoria', 'gestor', 'gestor_consulta')
      then 'Perfil inválido: use geral, administrador, gerente, diretoria, gestor ou gestor_consulta'
    when coalesce(u.banned_until > now(), false) then 'Bloqueado: não alterado'
    when p.perfil = l.perfil_novo and p.ativo then 'Já estava nesse perfil'
    when (p.perfil in ('geral', 'administrador') or l.perfil_novo in ('geral', 'administrador'))
         and not (select permitir_privilegiado from opcoes) then 'Protegido'
    when p.perfil = 'geral' and p.ativo and l.perfil_novo <> 'geral'
         and not exists (select 1 from public.perfis x where x.perfil = 'geral' and x.ativo and x.id <> u.id
                           and x.id not in (select u2.id from auth.users u2 join lista l2 on lower(btrim(u2.email)) = l2.email
                                             where l2.perfil_novo <> 'geral'))
      then 'Protegido: é o último login geral ativo'
    when p.id is null then 'Perfil criado'
    when not p.ativo then 'Perfil alterado e acesso reativado'
    else 'Perfil alterado'
  end as situacao
from lista l
left join auth.users u on lower(btrim(u.email)) = l.email
left join public.perfis p on p.id = u.id;

create temp table aplicar on commit drop as
select * from decisao where situacao in ('Perfil criado', 'Perfil alterado e acesso reativado', 'Perfil alterado');

insert into public.perfis (id, nome, perfil, ativo)
select usuario_id, split_part(email, '@', 1), perfil_novo, true from aplicar
on conflict (id) do update set perfil = excluded.perfil, ativo = true;

-- Login de um gestor que vira gestor consulta: liga ao próprio gestor, para continuar vendo os funcionários dele
-- (só para consulta). Sem isso o login entraria sem ver ninguém.
do $$begin
  if to_regclass('public.logins_consulta_gestor') is not null then
    insert into public.logins_consulta_gestor (usuario_id, gestor_id)
    select a.usuario_id, g.id from aplicar a join public.gestores g on g.usuario_id = a.usuario_id
    where a.perfil_novo = 'gestor_consulta'
    on conflict (usuario_id, gestor_id) do nothing;
  end if;
end $$;

-- Encerra as sessões abertas (Supabase: auth.sessions). Se não houver permissão, o perfil já vale nas consultas.
create temp table sessoes on commit drop as select null::uuid as usuario_id, null::text as aviso where false;
do $$declare r record; n int;
begin
  if to_regclass('auth.sessions') is null then return; end if;
  for r in select usuario_id from aplicar loop
    begin
      execute 'delete from auth.sessions where user_id = $1' using r.usuario_id;
      get diagnostics n = row_count;
      insert into sessoes values (r.usuario_id, n || ' sessão(ões) encerrada(s)');
    exception when others then
      insert into sessoes values (r.usuario_id, 'sessões não encerradas (sem permissão): o perfil novo vale ao entrar de novo');
    end;
  end loop;
end $$;

create temp table resultado on commit drop as
select d.email, d.usuario_id, d.perfil_anterior, p.perfil as perfil_atual,
  d.situacao || case
    when d.situacao not like 'Perfil%' then ''
    when p.perfil = 'gestor' and not exists (select 1 from public.gestores g where g.usuario_id = d.usuario_id)
      then ' (ligue a um gestor: vincular_login_gestor.sql)'
    when p.perfil = 'gestor_consulta' and (to_regclass('public.logins_consulta_gestor') is null
      or not exists (select 1 from public.logins_consulta_gestor c where c.usuario_id = d.usuario_id))
      then ' (ligue aos gestores: criar_login_gestor_consulta.sql)'
    else '' end as situacao,
  s.aviso as sessoes
from decisao d left join public.perfis p on p.id = d.usuario_id left join sessoes s on s.usuario_id = d.usuario_id;

insert into public.auditoria (usuario_id, operacao, tabela, registro_id, valores_anteriores, valores_novos)
select null, 'SCRIPT', 'admin:alterar_perfil_usuario', r.usuario_id::text,
  jsonb_build_object('email', r.email, 'perfil', r.perfil_anterior),
  jsonb_build_object('email', r.email, 'perfil', r.perfil_atual, 'situacao', r.situacao)
from resultado r where r.situacao like 'Perfil%';

select r.email as "E-mail",
  case when r.usuario_id is null then '—' else coalesce(r.perfil_anterior, 'Sem perfil') end as "Perfil anterior",
  case when r.usuario_id is null then '—' else coalesce(r.perfil_atual, 'Sem perfil') end as "Perfil atual",
  r.situacao as "Situação", coalesce(r.sessoes, '') as "Sessões"
from resultado r order by r.email;
commit;
