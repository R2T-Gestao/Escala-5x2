-- CORRIGIR LOGINS GESTOR CONSULTA QUE NÃO VEEM NENHUM FUNCIONÁRIO. Execute após a 038.
-- Não precisa preencher nada. O resultado tem e-mails reais: não salve a saída no repositório (use sql/admin/privado/).
--
-- O gestor consulta só vê os funcionários dos gestores ligados ao e-mail dele (tabela logins_consulta_gestor). Uma
-- conta que virou gestor consulta sem essa ligação (por exemplo, pelo alterar_perfil_usuario.sql) entra no site, mas
-- não vê nenhum funcionário. Isso acontece principalmente quando o login de um gestor (perfil gestor) é trocado para
-- gestor consulta: ele deixa de usar o vínculo de gestor e passa a precisar do vínculo de consulta.
--
-- O que este script faz
-- 1. Acha os logins gestor consulta ativos sem nenhum gestor ligado.
-- 2. Se a conta é o login de um gestor (gestores.usuario_id), liga a conta a esse gestor: ela passa a ver os
--    funcionários dele, só para consulta.
-- 3. As outras contas aparecem como "Falta escolher o gestor". Ligue com criar_login_gestor_consulta.sql, com uma
--    linha ('e-mail', 'NOME DO GESTOR').
-- 4. No fim, mostra todos os logins gestor consulta, com os gestores que veem e quantos funcionários ativos.
--
-- Não apaga nada e não muda perfis. Pode rodar de novo. Roda numa transação. Cada ligação nova fica na auditoria
-- (gatilho da 038 e uma linha SCRIPT, tabela admin:corrigir_gestor_consulta_sem_gestor).
begin;
do $$begin
  if to_regclass('public.logins_consulta_gestor') is null then
    raise exception 'Rode antes a migração sql/038_login_gestor_consulta.sql (ela cria o perfil gestor_consulta).';
  end if;
end $$;

create temp table sem_gestor on commit drop as
select p.id as usuario_id, u.email
from public.perfis p join auth.users u on u.id = p.id
where p.perfil = 'gestor_consulta' and p.ativo
  and not exists (select 1 from public.logins_consulta_gestor c where c.usuario_id = p.id);

create temp table ligados on commit drop as
with novos as (
  insert into public.logins_consulta_gestor (usuario_id, gestor_id)
  select s.usuario_id, g.id from sem_gestor s join public.gestores g on g.usuario_id = s.usuario_id
  on conflict (usuario_id, gestor_id) do nothing
  returning usuario_id, gestor_id)
select n.usuario_id, n.gestor_id, g.nome as gestor from novos n join public.gestores g on g.id = n.gestor_id;

insert into public.auditoria (usuario_id, operacao, tabela, registro_id, valores_anteriores, valores_novos)
select null, 'SCRIPT', 'admin:corrigir_gestor_consulta_sem_gestor', l.usuario_id::text,
  jsonb_build_object('email', s.email, 'gestores', '[]'::jsonb),
  jsonb_build_object('email', s.email, 'gestor', l.gestor, 'motivo', 'era o login desse gestor')
from ligados l join sem_gestor s on s.usuario_id = l.usuario_id;

select u.email as "E-mail",
  coalesce(g.nome, '—') as "Gestor que consulta",
  case when l.usuario_id is not null then 'Corrigido agora: ligado ao gestor de quem era o login'
       when g.id is null then 'Falta escolher o gestor: use criar_login_gestor_consulta.sql com (''e-mail'', ''NOME DO GESTOR'')'
       else 'OK' end as "Situação",
  (select count(*) from public.funcionarios f where f.gestor_id = g.id and f.ativo) as "Funcionários ativos"
from public.perfis p
join auth.users u on u.id = p.id
left join public.logins_consulta_gestor c on c.usuario_id = p.id
left join public.gestores g on g.id = c.gestor_id
left join ligados l on l.usuario_id = p.id and l.gestor_id = g.id
where p.perfil = 'gestor_consulta' and p.ativo
order by case when g.id is null then 0 when l.usuario_id is not null then 1 else 2 end, u.email, g.nome;
commit;
