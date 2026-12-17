-- ATENÇÃO (repositório público): copie este modelo para sql/admin/privado/ antes de preencher com e-mails reais.
--
-- REVOGAR ACESSOS: de um usuário (uma linha) ou de vários de uma vez (uma linha por e-mail).
--
-- Revogar tira o acesso aos dados: desativa o perfil, desfaz os vínculos de gestor consulta (os gestores que ele
-- via) e encerra as sessões abertas. A conta continua em Authentication e o histórico continua na auditoria; nada
-- é apagado de auth.users nem de perfis. Para barrar também o login, use bloquear_desbloquear_usuarios.sql.
-- Para devolver o acesso: o script do perfil (ex.: criar_login_gestor_consulta.sql ou alterar_perfil_usuario.sql).
--
-- Passo a passo: troque os e-mails de exemplo em "values", clique em Run e confira a coluna "Situação".
--
-- Proteções
-- - Contas geral e administrador são PROTEGIDAS: só são revogadas com permitir_privilegiado = true (abaixo), e o
--   último login geral ativo nunca é revogado.
-- - O login do gestor (gestores.usuario_id) não é desligado do gestor: com o perfil desativado ele já não vê nada.
-- - Transação: se der qualquer erro, nada é gravado. Rodar de novo mostra "Já revogado".
-- - Auditoria: os gatilhos gravam as mudanças em public.auditoria, e o script grava mais uma linha por conta
--   revogada (operação SCRIPT, tabela admin:revogar_acessos) com os gestores que ela via.
begin;
create temp table opcoes on commit drop as select false as permitir_privilegiado;

create temp table lista on commit drop as
select distinct lower(btrim(email)) as email from (values
  ('pessoa@empresa.com.br'),
  ('outra.pessoa@empresa.com.br')
) as v(email)
where btrim(coalesce(email, '')) <> '';

create temp table decisao on commit drop as
select l.email, u.id as usuario_id, p.perfil, p.ativo,
  case when to_regclass('public.logins_consulta_gestor') is null then null else
    (select string_agg(g.nome, ', ' order by g.nome) from public.logins_consulta_gestor c
      join public.gestores g on g.id = c.gestor_id where c.usuario_id = u.id) end as gestores_que_via,
  case
    when u.id is null then 'Usuário não encontrado'
    when p.id is null then 'Sem perfil: nada a revogar'
    when not p.ativo then 'Já revogado'
    when p.perfil in ('geral', 'administrador') and not (select permitir_privilegiado from opcoes) then 'Protegido'
    when p.perfil = 'geral' and not exists (select 1 from public.perfis x where x.perfil = 'geral' and x.ativo
           and x.id not in (select u2.id from auth.users u2 join lista l2 on lower(btrim(u2.email)) = l2.email))
      then 'Protegido: é o último login geral ativo'
    else 'Acesso revogado'
  end as situacao
from lista l
left join auth.users u on lower(btrim(u.email)) = l.email
left join public.perfis p on p.id = u.id;

update public.perfis p set ativo = false
  from decisao d where d.usuario_id = p.id and d.situacao = 'Acesso revogado';

do $$begin
  if to_regclass('public.logins_consulta_gestor') is not null then
    delete from public.logins_consulta_gestor c using decisao d
     where d.usuario_id = c.usuario_id and d.situacao = 'Acesso revogado';
  end if;
end $$;

create temp table sessoes on commit drop as select null::uuid as usuario_id, null::text as aviso where false;
do $$declare r record; n int;
begin
  if to_regclass('auth.sessions') is null then return; end if;
  for r in select usuario_id from decisao where situacao = 'Acesso revogado' loop
    begin
      execute 'delete from auth.sessions where user_id = $1' using r.usuario_id;
      get diagnostics n = row_count;
      insert into sessoes values (r.usuario_id, n || ' sessão(ões) encerrada(s)');
    exception when others then
      insert into sessoes values (r.usuario_id, 'sessões não encerradas (sem permissão): os dados já estão bloqueados');
    end;
  end loop;
end $$;

insert into public.auditoria (usuario_id, operacao, tabela, registro_id, valores_anteriores, valores_novos)
select null, 'SCRIPT', 'admin:revogar_acessos', d.usuario_id::text,
  jsonb_build_object('email', d.email, 'perfil', d.perfil, 'ativo', true, 'gestores_que_via', d.gestores_que_via),
  jsonb_build_object('email', d.email, 'perfil', d.perfil, 'ativo', false, 'situacao', d.situacao)
from decisao d where d.situacao = 'Acesso revogado';

select d.email as "E-mail", case when d.usuario_id is null then '—' else coalesce(d.perfil, 'Sem perfil') end as "Perfil",
  d.situacao as "Situação", coalesce(d.gestores_que_via, '') as "Gestores que via (desligados)", coalesce(s.aviso, '') as "Sessões"
from decisao d left join sessoes s on s.usuario_id = d.usuario_id order by d.email;
commit;
