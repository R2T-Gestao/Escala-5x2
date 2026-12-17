-- ATENÇÃO (repositório público): copie este modelo para sql/admin/privado/ antes de preencher com e-mails,
-- nomes ou matrículas reais. A pasta privado/ é ignorada pelo git; aqui fica só o modelo.
--
-- LIGAR VÁRIOS E-MAILS AO PERFIL GESTOR CONSULTA (gestor_consulta), de uma vez. Execute após a 038.
--
-- O gestor consulta é um login só de leitura: vê a página Escalas (Tabela e Semanal), extrai as planilhas como a
-- diretoria e não altera nada. Ele vê SÓ os funcionários dos gestores ligados ao e-mail dele. Por isso cada linha
-- da lista é um par ('e-mail', 'NOME DO GESTOR'). Este script NÃO mexe no login (e-mail) do gestor.
--
-- Passo a passo
-- 0. Rode antes a migração sql/038_login_gestor_consulta.sql.
-- 1. Veja o nome exato dos gestores em listar_gestores.sql.
-- 2. Crie cada conta em Authentication → Users → Add user (marque "Auto Confirm User"), se ainda não existir.
-- 3. Troque as linhas de exemplo em "values" abaixo: uma linha por par ('e-mail', 'NOME DO GESTOR').
--    Para um login ver mais de um gestor, repita o e-mail em outra linha com o outro gestor.
--    Mantenha as aspas simples; a última linha não leva vírgula.
-- 4. Clique em Run e confira a tabela do resultado: E-mail | Gestor | Perfil anterior | Perfil atual | Situação.
--
-- O que o script faz e garante
-- - Procura cada e-mail em Authentication (auth.users) e pega o UUID da conta sozinho. Espaços nas pontas e
--   maiúsculas/minúsculas não importam (no e-mail e no nome do gestor); acentos e grafia do nome do gestor, sim.
-- - Não duplica nada: linha repetida conta uma vez, e um vínculo que já existe não é criado de novo.
-- - Mostra quem já tinha o perfil ("Já vinculado") e quem não existe em Authentication ("Usuário não encontrado").
-- - PROTEGE as contas com outro perfil (geral, administrador, gerente, gestor, diretoria, visualização, funcionário)
--   e o login de qualquer gestor que ainda não é gestor consulta: elas não são alteradas ("Protegido"). Para trocar uma conta da DIRETORIA para
--   gestor consulta, mude converter_diretoria para true logo abaixo (ela passa a ver só os gestores da lista).
-- - Conta BLOQUEADA (bloquear_desbloquear_usuarios.sql) não é reativada por aqui ("Bloqueado"). Conta com o acesso
--   revogado (revogar_acessos.sql) volta a ter acesso ("Reativado").
-- - Pode rodar de novo quantas vezes quiser: o resultado é o mesmo, sem inconsistências.
-- - Tudo roda numa transação: se der qualquer erro, nada é gravado. Linhas com problema (e-mail ou gestor não
--   encontrado, conta protegida) não alteram nada; as demais são aplicadas.
-- - Auditoria: os gatilhos da 001/038 gravam em public.auditoria cada mudança em perfis e nos vínculos, e o script
--   grava mais uma linha por e-mail alterado (operação SCRIPT, tabela admin:criar_login_gestor_consulta) com o
--   perfil anterior, o atual e o gestor.
--
-- Para desfazer: revogar_acessos.sql (tira o acesso e os vínculos) ou, para tirar só um gestor de um login,
-- delete from public.logins_consulta_gestor where ... (no SQL Editor).
begin;
do $$begin
  if to_regclass('public.logins_consulta_gestor') is null then
    raise exception 'Rode antes a migração sql/038_login_gestor_consulta.sql (ela cria o perfil gestor_consulta).';
  end if;
end $$;

-- Opção: true deixa trocar uma conta da DIRETORIA para gestor consulta. As demais contas com perfil continuam protegidas.
create temp table opcoes on commit drop as select false as converter_diretoria;

create temp table lista on commit drop as
select distinct lower(btrim(email)) as email, upper(btrim(gestor)) as gestor from (values
  ('pessoa@empresa.com.br', 'NOME DO GESTOR'),
  ('outra.pessoa@empresa.com.br', 'OUTRO GESTOR')
) as v(email, gestor)
where btrim(coalesce(email, '')) <> '';

create temp table alvo on commit drop as
select l.email, l.gestor, u.id as usuario_id, g.id as gestor_id, coalesce(g.nome, l.gestor) as nome_gestor,
  (select count(*) from public.gestores x where upper(btrim(x.nome)) = l.gestor) as gestores_com_nome,
  p.perfil as perfil_anterior, p.ativo as ativo_anterior,
  coalesce(u.banned_until > now(), false) as bloqueado,
  exists (select 1 from public.gestores x where x.usuario_id = u.id) as login_de_gestor,
  exists (select 1 from public.logins_consulta_gestor c where c.usuario_id = u.id and c.gestor_id = g.id) as ja_ligado
from lista l
left join auth.users u on lower(btrim(u.email)) = l.email
left join public.gestores g on upper(btrim(g.nome)) = l.gestor
  and (select count(*) from public.gestores x where upper(btrim(x.nome)) = l.gestor) = 1
left join public.perfis p on p.id = u.id;

create temp table decisao on commit drop as
select a.*,
  case
    when a.usuario_id is null then 'Usuário não encontrado'
    when a.gestores_com_nome > 1 then 'Gestor com nome repetido: use o nome exato de listar_gestores.sql'
    when a.gestor_id is null then 'Gestor não encontrado: confira o nome em listar_gestores.sql'
    when a.login_de_gestor and a.perfil_anterior is distinct from 'gestor_consulta' then 'Protegido: é o login de um gestor'
    when a.perfil_anterior = 'diretoria' and not (select converter_diretoria from opcoes) then 'Protegido'
    when coalesce(a.perfil_anterior, 'gestor_consulta') not in ('gestor_consulta', 'diretoria') then 'Protegido'
    when a.bloqueado then 'Bloqueado: não alterado (use bloquear_desbloquear_usuarios.sql)'
    when a.perfil_anterior is null then 'Atualizado'
    when a.perfil_anterior = 'diretoria' then 'Convertido da diretoria'
    when not a.ativo_anterior then 'Reativado'
    when a.ja_ligado then 'Já vinculado'
    else 'Gestor adicionado ao login'
  end as situacao
from alvo a;

create temp table aplicar on commit drop as
select * from decisao where situacao in ('Atualizado', 'Convertido da diretoria', 'Reativado', 'Gestor adicionado ao login', 'Já vinculado');

-- Nome do login: o do primeiro gestor dele (aparece no topo do site como "nome · gestor (consulta)").
insert into public.perfis (id, nome, perfil, ativo)
select distinct on (usuario_id) usuario_id, 'Consulta ' || nome_gestor, 'gestor_consulta', true
from aplicar order by usuario_id, nome_gestor
on conflict (id) do update set perfil = 'gestor_consulta', ativo = true,
  nome = case when public.perfis.perfil = 'gestor_consulta' then public.perfis.nome else excluded.nome end
where public.perfis.perfil is distinct from 'gestor_consulta' or not public.perfis.ativo;

insert into public.logins_consulta_gestor (usuario_id, gestor_id)
select usuario_id, gestor_id from aplicar
on conflict (usuario_id, gestor_id) do nothing;

create temp table resultado on commit drop as
select d.email, d.nome_gestor, d.usuario_id, d.perfil_anterior, p.perfil as perfil_atual, d.situacao
from decisao d left join public.perfis p on p.id = d.usuario_id;

insert into public.auditoria (usuario_id, operacao, tabela, registro_id, valores_anteriores, valores_novos)
select null, 'SCRIPT', 'admin:criar_login_gestor_consulta', r.usuario_id::text,
  jsonb_build_object('email', r.email, 'perfil', r.perfil_anterior),
  jsonb_build_object('email', r.email, 'perfil', r.perfil_atual, 'gestor', r.nome_gestor, 'situacao', r.situacao)
from resultado r
where r.situacao in ('Atualizado', 'Convertido da diretoria', 'Reativado', 'Gestor adicionado ao login');

select r.email as "E-mail", r.nome_gestor as "Gestor",
  case when r.usuario_id is null then '—' else
    case coalesce(r.perfil_anterior, '') when '' then 'Sem perfil' when 'gestor_consulta' then 'Gestor Consulta'
      when 'administrador' then 'Administrador' when 'geral' then 'Geral' when 'gerente' then 'Gerente' when 'gestor' then 'Gestor'
      when 'diretoria' then 'Diretoria' when 'visualizacao' then 'Visualização' when 'funcionario' then 'Funcionário'
      else r.perfil_anterior end end as "Perfil anterior",
  case when r.usuario_id is null then '—' else
    case coalesce(r.perfil_atual, '') when '' then 'Sem perfil' when 'gestor_consulta' then 'Gestor Consulta'
      when 'administrador' then 'Administrador' when 'geral' then 'Geral' when 'gerente' then 'Gerente' when 'gestor' then 'Gestor'
      when 'diretoria' then 'Diretoria' when 'visualizacao' then 'Visualização' when 'funcionario' then 'Funcionário'
      else r.perfil_atual end end as "Perfil atual",
  r.situacao as "Situação",
  (select count(*) from public.funcionarios f join public.gestores g on g.id = f.gestor_id
    where upper(btrim(g.nome)) = upper(btrim(r.nome_gestor)) and f.ativo) as "Funcionários ativos do gestor"
from resultado r
order by r.email, r.nome_gestor;
commit;
