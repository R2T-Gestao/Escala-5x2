-- ATENÇÃO (repositório público): copie este modelo para sql/admin/privado/ antes de preencher com e-mails reais.
--
-- BLOQUEAR E DESBLOQUEAR USUÁRIOS (um ou vários: uma linha por e-mail, com a ação).
--
-- Bloquear: desativa o perfil (os dados param de aparecer na hora), barra o login no Supabase (auth.users.banned_until)
-- e encerra as sessões abertas. Os vínculos (gestor, gestores que consulta) são mantidos para o desbloqueio.
-- Desbloquear: libera o login e reativa o perfil, com os mesmos vínculos de antes.
-- Nada é apagado. Para tirar o acesso de vez (sem barrar o login), use revogar_acessos.sql.
--
-- Passo a passo: troque as linhas de exemplo em "values": ('e-mail', 'bloquear') ou ('e-mail', 'desbloquear').
-- Clique em Run e confira a coluna "Situação".
--
-- Proteções
-- - Contas geral e administrador são PROTEGIDAS: só são bloqueadas com permitir_privilegiado = true (abaixo), e o
--   último login geral ativo nunca é bloqueado.
-- - Se o banco não deixar mudar auth.users (permissão do Supabase), o perfil fica desativado mesmo assim (os dados
--   já ficam bloqueados) e a coluna "Login" avisa. Nesse caso, bloqueie também em Authentication → Users.
-- - Transação: se der qualquer erro, nada é gravado. Rodar de novo mostra "Já bloqueado"/"Já desbloqueado".
-- - Auditoria: o gatilho grava a mudança de perfil em public.auditoria, e o script grava mais uma linha por conta
--   (operação SCRIPT, tabela admin:bloquear_desbloquear_usuarios).
begin;
create temp table opcoes on commit drop as select false as permitir_privilegiado;

create temp table lista on commit drop as
select distinct on (lower(btrim(email))) lower(btrim(email)) as email, lower(btrim(acao)) as acao from (values
  ('pessoa@empresa.com.br', 'bloquear'),
  ('outra.pessoa@empresa.com.br', 'desbloquear')
) as v(email, acao)
where btrim(coalesce(email, '')) <> '';

create temp table decisao on commit drop as
select l.email, l.acao, u.id as usuario_id, p.perfil, p.ativo as ativo_anterior,
  coalesce(u.banned_until > now(), false) as bloqueado_antes,
  case
    when u.id is null then 'Usuário não encontrado'
    when l.acao not in ('bloquear', 'desbloquear') then 'Ação inválida: use bloquear ou desbloquear'
    when l.acao = 'bloquear' and coalesce(u.banned_until > now(), false) and not coalesce(p.ativo, false) then 'Já bloqueado'
    when l.acao = 'desbloquear' and not coalesce(u.banned_until > now(), false) and (p.id is null or p.ativo) then 'Já desbloqueado'
    when l.acao = 'desbloquear' and not coalesce(u.banned_until > now(), false)
      then 'Não estava bloqueado (acesso revogado): devolva com o script do perfil'
    when p.perfil in ('geral', 'administrador') and l.acao = 'bloquear' and not (select permitir_privilegiado from opcoes) then 'Protegido'
    when p.perfil = 'geral' and p.ativo and l.acao = 'bloquear' and not exists (select 1 from public.perfis x where x.perfil = 'geral' and x.ativo
           and x.id not in (select u2.id from auth.users u2 join lista l2 on lower(btrim(u2.email)) = l2.email and l2.acao = 'bloquear'))
      then 'Protegido: é o último login geral ativo'
    when l.acao = 'bloquear' then 'Bloqueado'
    else 'Desbloqueado'
  end as situacao
from lista l
left join auth.users u on lower(btrim(u.email)) = l.email
left join public.perfis p on p.id = u.id;

update public.perfis p set ativo = (d.situacao = 'Desbloqueado')
  from decisao d where d.usuario_id = p.id and d.situacao in ('Bloqueado', 'Desbloqueado')
   and p.ativo is distinct from (d.situacao = 'Desbloqueado');

-- Login (auth.users.banned_until) e sessões. Erro de permissão não desfaz o resto: fica registrado em "Login".
create temp table login on commit drop as select null::uuid as usuario_id, null::text as aviso where false;
do $$declare r record; n int := 0;
begin
  for r in select usuario_id, situacao from decisao where situacao in ('Bloqueado', 'Desbloqueado') loop
    begin
      if r.situacao = 'Bloqueado' then
        update auth.users set banned_until = '2999-12-31 00:00:00+00' where id = r.usuario_id;
        n := 0;
        if to_regclass('auth.sessions') is not null then
          execute 'delete from auth.sessions where user_id = $1' using r.usuario_id;
          get diagnostics n = row_count;
        end if;
        insert into login values (r.usuario_id, 'login barrado; ' || n || ' sessão(ões) encerrada(s)');
      else
        update auth.users set banned_until = null where id = r.usuario_id;
        insert into login values (r.usuario_id, 'login liberado');
      end if;
    exception when others then
      insert into login values (r.usuario_id, 'login NÃO alterado (sem permissão em auth.users): faça também em Authentication → Users');
    end;
  end loop;
end $$;

insert into public.auditoria (usuario_id, operacao, tabela, registro_id, valores_anteriores, valores_novos)
select null, 'SCRIPT', 'admin:bloquear_desbloquear_usuarios', d.usuario_id::text,
  jsonb_build_object('email', d.email, 'perfil', d.perfil, 'ativo', d.ativo_anterior, 'login_bloqueado', d.bloqueado_antes),
  jsonb_build_object('email', d.email, 'perfil', d.perfil, 'ativo', d.situacao = 'Desbloqueado' and d.perfil is not null,
    'login_bloqueado', d.situacao = 'Bloqueado', 'situacao', d.situacao, 'login', l.aviso)
from decisao d left join login l on l.usuario_id = d.usuario_id where d.situacao in ('Bloqueado', 'Desbloqueado');

select d.email as "E-mail", case when d.usuario_id is null then '—' else coalesce(d.perfil, 'Sem perfil') end as "Perfil",
  d.acao as "Ação", d.situacao as "Situação", coalesce(l.aviso, '') as "Login"
from decisao d left join login l on l.usuario_id = d.usuario_id order by d.email;
commit;
