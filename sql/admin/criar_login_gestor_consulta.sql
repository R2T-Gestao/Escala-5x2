-- ATENÇÃO (repositório público): copie este modelo para sql/admin/privado/ antes de preencher com e-mails,
-- nomes ou matrículas reais. A pasta privado/ é ignorada pelo git; aqui fica só o modelo.
-- Cria logins de consulta por gestor (perfil 'gestor_consulta'). Execute após a 038.
--
-- É um tipo de login novo e separado: NÃO mexe no login (e-mail) do gestor. Tem o mesmo acesso da diretoria (só a
-- página Escalas, Tabela e Semanal, extrai as planilhas e não altera nada), mas vê só os funcionários dos gestores
-- ligados a ele.
--
-- Passo a passo
-- 0. Rode antes a migração sql/038_login_gestor_consulta.sql.
-- 1. Veja o nome exato dos gestores em listar_gestores.sql.
-- 2. Crie cada conta de consulta em Authentication → Users → Add user → Create new user
--    (e-mail + senha; marque "Auto Confirm User"). Use um e-mail novo, que não seja o login do gestor.
-- 3. Troque as linhas de exemplo em "values" abaixo: uma linha por par ('e-mail', 'NOME DO GESTOR').
--    Para um login ver mais de um gestor, repita o e-mail em outra linha com o outro gestor.
--    Mantenha as aspas simples; a última linha não leva vírgula.
-- 4. Clique em Run e confira a coluna "situacao" de cada linha.
--
-- Cuidados
-- - Só contas novas ou que já são gestor_consulta viram login de consulta. Uma conta que já tem outro perfil
--   (gestor, geral, administrador, gerente, diretoria...) não é alterada: a linha mostra o motivo.
-- - Rodar de novo não duplica nada e reativa o login. Os gestores que o login já via continuam ligados.
-- - Para tirar um gestor de um login: delete from public.logins_consulta_gestor where ... (no SQL Editor).
-- - Maiúsculas e espaços nas pontas não importam; acentos e grafia do nome, sim.
-- - Linhas com problema não alteram nada; as demais são aplicadas.
begin;
do $$begin
  if to_regclass('public.logins_consulta_gestor') is null then
    raise exception 'Rode antes a migração sql/038_login_gestor_consulta.sql (ela cria o perfil gestor_consulta).';
  end if;
end $$;

create temp table lista on commit drop as
select distinct btrim(email) as email, btrim(gestor) as gestor from (values
  ('pessoa@empresa.com.br', 'NOME DO GESTOR'),
  ('outra.pessoa@empresa.com.br', 'OUTRO GESTOR')
) as v(email, gestor);

create temp table alvo on commit drop as
select l.email, l.gestor, u.id as usuario_id, g.id as gestor_id,
  coalesce(g.nome, l.gestor) as nome_gestor, p.perfil as perfil_da_conta
from lista l
left join auth.users u on lower(btrim(u.email)) = lower(l.email)
left join public.gestores g on upper(btrim(g.nome)) = upper(l.gestor)
left join public.perfis p on p.id = u.id;

create temp table aplicar on commit drop as
select * from alvo
where usuario_id is not null and gestor_id is not null
  and coalesce(perfil_da_conta, 'gestor_consulta') = 'gestor_consulta';

-- Nome do login: o do primeiro gestor dele (aparece no topo do site como "nome · gestor (consulta)").
insert into public.perfis (id, nome, perfil, ativo)
select distinct on (usuario_id) usuario_id, 'Consulta ' || nome_gestor, 'gestor_consulta', true
from aplicar order by usuario_id, nome_gestor
on conflict (id) do update set ativo = true;

insert into public.logins_consulta_gestor (usuario_id, gestor_id)
select usuario_id, gestor_id from aplicar
on conflict (usuario_id, gestor_id) do nothing;

select a.email, a.gestor,
  case
    when a.usuario_id is null then 'E-mail não existe em Authentication → Users: crie a conta e rode de novo'
    when a.gestor_id is null then 'Gestor não encontrado: confira o nome em listar_gestores.sql'
    when coalesce(a.perfil_da_conta, 'gestor_consulta') <> 'gestor_consulta'
      then 'Não aplicado: a conta já é ' || a.perfil_da_conta || ' (use um e-mail novo para a consulta)'
    else 'Login de consulta ligado ao gestor'
  end as situacao,
  p.perfil,
  (select count(*) from public.funcionarios f where f.gestor_id = a.gestor_id and f.ativo) as funcionarios_ativos
from alvo a left join public.perfis p on p.id = a.usuario_id
order by a.email, a.gestor;
commit;
