-- QUEM ESTÁ NO SITE AGORA. Execute após a 043. Só lê dados: não precisa preencher nada.
-- O resultado tem e-mails e IPs reais: não salve a saída no repositório (use sql/admin/privado/).
--
-- Situação, pela última atividade registrada (configuração em public.config_seguranca):
-- - Ativo: usou o site nos últimos ativo_min minutos (padrão 5).
-- - Inativo: está com o site aberto, mas parado há mais de ativo_min e menos de inativo_min minutos (padrão 15).
-- - Offline: sessão sem saída registrada e parada há mais de inativo_min minutos (fechou o navegador ou a aba).
-- O site manda um sinal a cada 2 minutos enquanto a pessoa usa; a última atividade pode atrasar até 2 minutos.
-- Mostra as sessões abertas das últimas 24 horas. Horários no horário de Brasília.
-- IP, navegador, sistema e aparelho vêm da requisição e do navegador: servem de referência, não de prova.
with cfg as (select public.config_seguranca_valores() as c),
s as (
  select s.*, now() - s.ultima_atividade as parado
  from public.acessos_sessoes s
  where s.fim is null and s.ultima_atividade > now() - interval '24 hours'
)
select
  case when s.parado <= make_interval(mins => (cfg.c->>'ativo_min')::int) then 'Ativo'
       when s.parado <= make_interval(mins => (cfg.c->>'inativo_min')::int) then 'Inativo'
       else 'Offline' end as "Situação",
  coalesce(u.email, s.usuario_id::text) as "E-mail",
  coalesce(p.perfil, s.perfil, 'sem perfil') || case when p.ativo is false then ' (bloqueado)' else '' end as "Perfil",
  to_char(s.inicio at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') as "Entrou",
  to_char(s.ultima_atividade at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') as "Última atividade",
  to_char(justify_hours(date_trunc('minute', greatest(s.ultima_atividade - s.inicio, interval '0'))), 'HH24"h"MI') as "Tempo no site",
  coalesce(s.ip, '—') as "IP",
  concat_ws(' · ', s.navegador, s.sistema, s.dispositivo) as "Navegador e aparelho",
  (select count(*) from public.acessos_sessoes o where o.usuario_id = s.usuario_id and o.fim is null
     and o.ultima_atividade > now() - make_interval(mins => (cfg.c->>'inativo_min')::int)) as "Sessões abertas da conta"
from s cross join cfg
left join auth.users u on u.id = s.usuario_id
left join public.perfis p on p.id = s.usuario_id
order by 1, s.ultima_atividade desc;
