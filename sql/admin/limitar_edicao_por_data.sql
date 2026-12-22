-- ATENÇÃO (repositório público): copie este modelo para sql/admin/privado/ antes de preencher com e-mails reais.
--
-- ALTERAR SÓ A PARTIR DE UMA DATA (migração 046), por login: uma linha por e-mail, com a data.
--
-- Com a data, o login só altera a escala, as férias/afastamentos e a jornada de horário a partir dela; os dias
-- anteriores ficam só para consulta (no site aparecem com cadeado e o banco recusa a gravação).
-- Para tirar o limite, use null na data. Vale na hora, sem sair do site (no próximo carregamento da tela).
--
-- Passo a passo: troque as linhas de exemplo em "values": ('e-mail', date 'AAAA-MM-DD') ou ('e-mail', null).
-- Clique em Run e confira a coluna "Situação". No fim aparece a lista de todos os logins com limite.
--
-- - Transação: se der qualquer erro, nada é gravado. Rodar de novo mostra "Sem mudança".
-- - Auditoria: o gatilho grava a mudança do perfil em public.auditoria, e o script grava mais uma linha por conta
--   (operação SCRIPT, tabela admin:limitar_edicao_por_data).
begin;
do $$begin
  if not exists(select 1 from information_schema.columns where table_schema = 'public'
                  and table_name = 'perfis' and column_name = 'editar_a_partir_de') then
    raise exception 'Aplique antes a migração sql/046_edicao_a_partir_de.sql';
  end if;
end $$;

create temp table lista on commit drop as
select distinct on (lower(btrim(email))) lower(btrim(email)) as email, data from (values
  ('pessoa@empresa.com.br', date '2027-01-01'),
  ('outra.pessoa@empresa.com.br', null::date)
) as v(email, data)
where btrim(coalesce(email, '')) <> '';

create temp table decisao on commit drop as
select l.email, l.data, u.id as usuario_id, p.nome, p.perfil, p.editar_a_partir_de as antes,
  case
    when u.id is null then 'Usuário não encontrado'
    when p.id is null then 'Login sem perfil'
    when p.editar_a_partir_de is not distinct from l.data then 'Sem mudança'
    when l.data is null then 'Limite retirado'
    else 'Limite definido'
  end as situacao
from lista l
left join auth.users u on lower(btrim(u.email)) = l.email
left join public.perfis p on p.id = u.id;

update public.perfis p set editar_a_partir_de = d.data
  from decisao d where d.usuario_id = p.id and d.situacao in ('Limite definido', 'Limite retirado');

insert into public.auditoria (usuario_id, operacao, tabela, registro_id, valores_anteriores, valores_novos)
select null, 'SCRIPT', 'admin:limitar_edicao_por_data', d.usuario_id::text,
  jsonb_build_object('email', d.email, 'editar_a_partir_de', d.antes),
  jsonb_build_object('email', d.email, 'editar_a_partir_de', d.data, 'situacao', d.situacao)
from decisao d where d.situacao in ('Limite definido', 'Limite retirado');

select d.email as "E-mail", coalesce(d.perfil, '—') as "Perfil",
  coalesce(to_char(d.antes, 'DD/MM/YYYY'), 'sem limite') as "Antes",
  coalesce(to_char(d.data, 'DD/MM/YYYY'), 'sem limite') as "Agora", d.situacao as "Situação"
from decisao d order by d.email;
commit;

-- Todos os logins com limite (só lê).
select u.email as "E-mail", p.nome as "Nome", p.perfil as "Perfil", p.ativo as "Ativo",
  to_char(p.editar_a_partir_de, 'DD/MM/YYYY') as "Altera a partir de"
from public.perfis p join auth.users u on u.id = p.id
where p.editar_a_partir_de is not null order by p.editar_a_partir_de, u.email;
