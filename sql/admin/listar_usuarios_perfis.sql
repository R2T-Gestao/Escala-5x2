-- CONSULTAR TODOS OS USUÁRIOS E SEUS PERFIS (somente leitura: não altera nada).
-- O resultado tem e-mails reais: não salve a saída no repositório (se precisar guardar, use sql/admin/privado/).
--
-- Cole no SQL Editor e clique em Run. Mostra cada conta de Authentication com o perfil no sistema, a situação,
-- os gestores que ela vê (gestor e gestor consulta), a data de criação e o último acesso (horário de Brasília).
--
-- Situação
-- - Ativo: tem perfil ativo e acessa os dados do perfil.
-- - Sem perfil: a conta existe em Authentication, mas não vê nada (a tela mostra "Conta sem perfil ativo").
-- - Acesso revogado: perfil desativado (revogar_acessos.sql). Pode voltar com o script do perfil.
-- - Bloqueado: perfil desativado e login barrado (bloquear_desbloquear_usuarios.sql).
-- Para ver só os gestores consulta: listar_gestor_consulta.sql.
select u.email as "E-mail",
  coalesce(p.nome, '') as "Nome",
  case coalesce(p.perfil, '') when '' then 'Sem perfil' when 'gestor_consulta' then 'Gestor Consulta'
    when 'administrador' then 'Administrador' when 'geral' then 'Geral' when 'gerente' then 'Gerente' when 'gestor' then 'Gestor'
    when 'diretoria' then 'Diretoria' when 'visualizacao' then 'Visualização' when 'funcionario' then 'Funcionário'
    else p.perfil end as "Perfil",
  case when u.banned_until > now() then 'Bloqueado'
       when p.id is null then 'Sem perfil'
       when not p.ativo then 'Acesso revogado'
       else 'Ativo' end as "Situação",
  coalesce((select string_agg(g.nome, ', ' order by g.nome) from public.gestores g where g.usuario_id = u.id), '') as "Login do gestor",
  case when to_regclass('public.logins_consulta_gestor') is null then '' else
    coalesce((select string_agg(g.nome, ', ' order by g.nome) from public.logins_consulta_gestor c
              join public.gestores g on g.id = c.gestor_id where c.usuario_id = u.id), '') end as "Gestores que consulta",
  to_char(u.created_at at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as "Conta criada em",
  coalesce(to_char(u.last_sign_in_at at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI'), 'Nunca entrou') as "Último acesso",
  case when u.last_sign_in_at is null or u.last_sign_in_at < now() - interval '30 days' then 'Sim' else '' end as "Sem acesso há 30+ dias",
  u.id as "UUID"
from auth.users u
left join public.perfis p on p.id = u.id
order by case when p.perfil in ('geral', 'administrador') then 0 when p.id is null then 2 else 1 end, p.perfil, u.email;
