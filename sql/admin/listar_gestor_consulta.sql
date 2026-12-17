-- CONSULTAR OS USUÁRIOS COM PERFIL GESTOR CONSULTA (somente leitura: não altera nada). Precisa da 038.
-- O resultado tem e-mails reais: não salve a saída no repositório (se precisar guardar, use sql/admin/privado/).
--
-- Cole no SQL Editor e clique em Run. Uma linha por login de consulta e gestor que ele vê, com a quantidade de
-- funcionários ativos desse gestor, a situação do login e o último acesso (horário de Brasília).
-- Login sem nenhum gestor ligado aparece com "Nenhum gestor ligado": ele entra, mas não vê funcionários.
select u.email as "E-mail", p.nome as "Nome",
  case when u.banned_until > now() then 'Bloqueado' when not p.ativo then 'Acesso revogado' else 'Ativo' end as "Situação",
  coalesce(g.nome, 'Nenhum gestor ligado') as "Gestor que consulta",
  case when g.id is null then null when not g.ativo then 'gestor desativado' end as "Obs.",
  (select count(*) from public.funcionarios f where f.gestor_id = g.id and f.ativo) as "Funcionários ativos",
  coalesce(to_char(u.last_sign_in_at at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI'), 'Nunca entrou') as "Último acesso",
  u.id as "UUID"
from public.perfis p
join auth.users u on u.id = p.id
left join public.logins_consulta_gestor c on c.usuario_id = p.id
left join public.gestores g on g.id = c.gestor_id
where p.perfil = 'gestor_consulta'
order by u.email, g.nome;
