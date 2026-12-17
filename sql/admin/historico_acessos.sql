-- HISTÓRICO DE ACESSOS: SESSÕES, EVENTOS E TENTATIVAS DE LOGIN COM ERRO. Execute após a 043. Só lê dados.
-- O resultado tem e-mails e IPs reais: não salve a saída no repositório. Se precisar guardar ou filtrar, faça uma
-- cópia em sql/admin/privado/ (pasta fora do Git).
--
-- Preencha os filtros abaixo (ou deixe como está para ver os últimos 7 dias de todo mundo) e rode cada consulta:
-- selecione o trecho e clique em Run, ou rode tudo (o SQL Editor mostra o resultado da última).
-- Horários no horário de Brasília. IP, navegador e aparelho servem de referência, não de prova.

-- 1. Sessões: quem entrou, quando, por quanto tempo e como saiu.
with filtro as (select
    7    as dias,      -- últimos N dias
    ''   as email      -- parte do e-mail, ou '' para todos
),
s as (
  select s.*, u.email from public.acessos_sessoes s
  left join auth.users u on u.id = s.usuario_id, filtro f
  where s.inicio > now() - make_interval(days => f.dias)
    and (f.email = '' or u.email ilike '%' || f.email || '%')
)
select coalesce(s.email, s.usuario_id::text) as "E-mail",
  coalesce(s.perfil, 'sem perfil') as "Perfil",
  to_char(s.inicio at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as "Entrou",
  to_char(coalesce(s.fim, s.ultima_atividade) at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as "Saiu ou última atividade",
  to_char(justify_hours(date_trunc('minute', greatest(coalesce(s.fim, s.ultima_atividade) - s.inicio, interval '0'))), 'HH24"h"MI') as "Duração",
  case s.motivo_fim when 'logout' then 'Botão Sair' when 'inatividade' then 'Inatividade (saída automática)'
       when 'expirada' then 'Tempo máximo da sessão' when 'encerrada_admin' then 'Encerrada pelo administrador'
       when 'sem_perfil' then 'Conta sem perfil ativo ou bloqueada'
       else case when s.ultima_atividade > now() - interval '15 minutes' then 'Ainda no site' else 'Sem saída registrada (fechou o navegador)' end
  end as "Como saiu",
  (select count(*) from public.acessos_eventos e where e.sessao_id = s.id and e.tipo = 'pagina') as "Páginas abertas",
  (select count(*) from public.acessos_eventos e where e.sessao_id = s.id and e.tipo = 'exportacao') as "Exportações",
  coalesce(s.ip, '—') as "IP",
  concat_ws(' · ', s.navegador, s.sistema, s.dispositivo) as "Navegador e aparelho"
from s order by s.inicio desc
limit 500;

-- 2. Eventos: páginas abertas, exportações, entradas e saídas, um por linha.
with filtro as (select
    7    as dias,
    ''   as email
)
select to_char(e.criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI:SS') as "Quando",
  coalesce(u.email, e.usuario_id::text) as "E-mail",
  case e.tipo when 'login' then 'Entrou' when 'logout' then 'Saiu (botão Sair)' when 'pagina' then 'Abriu a página'
       when 'exportacao' then 'Exportou planilha' when 'inatividade' then 'Saída por inatividade'
       when 'expirada' then 'Sessão passou do tempo máximo' when 'sem_perfil' then 'Barrado: sem perfil ativo' else e.tipo end as "Evento",
  case when e.tipo = 'pagina' then case e.detalhe when 'schedule' then 'Escala' when 'generator' then 'Gerar escala'
       when 'employees' then 'Funcionários' when 'hours' then 'Jornada' when 'pattern' then 'Padrão' else e.detalhe end
       else coalesce(e.detalhe, '') end as "Detalhe"
from public.acessos_eventos e
left join auth.users u on u.id = e.usuario_id, filtro f
where e.criado_em > now() - make_interval(days => f.dias)
  and (f.email = '' or u.email ilike '%' || f.email || '%')
order by e.criado_em desc
limit 1000;

-- 3. Tentativas de login com erro, agrupadas por e-mail digitado e IP. Muitas tentativas seguidas podem ser alguém
-- tentando adivinhar a senha. O e-mail é o que foi digitado: pode nem existir.
with filtro as (select 7 as dias)
select coalesce(t.email, '(vazio)') as "E-mail digitado",
  coalesce(t.ip, '—') as "IP",
  count(*) as "Tentativas",
  to_char(min(t.criado_em) at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') as "Primeira",
  to_char(max(t.criado_em) at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') as "Última",
  exists(select 1 from auth.users u where lower(u.email) = t.email) as "E-mail existe"
from public.acessos_tentativas t, filtro f
where t.criado_em > now() - make_interval(days => f.dias)
group by t.email, t.ip
order by count(*) desc, max(t.criado_em) desc
limit 200;
