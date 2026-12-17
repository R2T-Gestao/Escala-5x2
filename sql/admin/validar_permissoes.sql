-- VALIDAR AS PERMISSÕES DO BANCO (somente leitura: não altera nada). Rode no SQL Editor do Supabase.
-- O resultado tem e-mails reais na parte de contas: não salve a saída no repositório (use sql/admin/privado/).
--
-- Confere no banco DE VERDADE o que o teste tests/permissoes_perfis.sql garante no banco de teste, porque o
-- Supabase pode ter permissões a mais (padrões do projeto ou ajustes feitos à mão).
-- Cada linha: Verificação | Situação (OK, ATENÇÃO ou INFO) | Detalhe. Corrija tudo que vier ATENÇÃO.
with
tabelas as (
  select c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p')),
grants as (
  select table_name, grantee, string_agg(privilege_type, ',' order by privilege_type) as privs
  from information_schema.role_table_grants
  where table_schema = 'public' and grantee in ('anon', 'authenticated', 'PUBLIC') group by 1, 2),
funcs as (
  select p.oid, p.proname, p.prosecdef, p.proconfig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prokind = 'f'
    and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')),   -- sem funções de extensões
checagens as (
  select 1 as ordem, 'Tabelas sem RLS (Row Level Security)' as verificacao,
    coalesce(string_agg(relname, ', '), '') as achados from tabelas where not relrowsecurity
  union all
  select 2, 'Tabelas com privilégio para anon (não logado)',
    coalesce(string_agg(table_name || ' (' || privs || ')', ', '), '') from grants where grantee in ('anon', 'PUBLIC')
  union all
  select 3, 'Tabelas em que authenticated pode gravar direto (INSERT/UPDATE/DELETE)',
    coalesce(string_agg(table_name || ' (' || privs || ')', ', '), '') from grants
    where grantee = 'authenticated' and privs ~ '(INSERT|UPDATE|DELETE|TRUNCATE)'
  union all
  select 4, 'Regras de leitura liberadas para todos (using true), fora de config_escala',
    coalesce(string_agg(tablename || '.' || policyname, ', '), '') from pg_policies
    where schemaname = 'public' and btrim(coalesce(qual, '')) = 'true' and tablename <> 'config_escala'
  union all
  select 5, 'Regras de INSERT/UPDATE/DELETE em tabelas (o site grava só pelas funções)',
    coalesce(string_agg(tablename || '.' || policyname || ' (' || cmd || ')', ', '), '') from pg_policies
    where schemaname = 'public' and cmd <> 'SELECT'
  union all
  select 6, 'Funções SECURITY DEFINER sem search_path fixo',
    coalesce(string_agg(proname, ', '), '') from funcs
    where prosecdef and not coalesce(array_to_string(proconfig, ',') ~ 'search_path=', false)
  union all
  select 7, 'Funções do sistema executáveis por anon (não logado)',
    coalesce(string_agg(distinct proname, ', '), '') from funcs where has_function_privilege('anon', oid, 'execute')
      and proname <> 'registrar_tentativa_login' -- 043: registra a tentativa de login com erro, antes de entrar
  union all
  select 8, 'Auditoria imutável (042): bloqueio de UPDATE/DELETE/TRUNCATE',
    case when (select count(*) from pg_trigger where tgrelid = 'public.auditoria'::regclass
               and tgname in ('auditoria_sem_alteracao', 'auditoria_sem_truncate')) = 2 then '' else 'faltam os gatilhos: rode a 042' end
  union all
  select 9, 'Site sem acesso direto à auditoria (só pelas funções do sistema)',
    coalesce((select privs from grants where table_name = 'auditoria' and grantee = 'authenticated'), '')
  union all
  select 10, 'Buckets públicos no Storage',
    case when to_regclass('storage.buckets') is null then ''
      else coalesce((xpath('/row/x/text()', query_to_xml('select string_agg(name, '', '') as x from storage.buckets where public', false, true, '')))[1]::text, '') end
)
select verificacao as "Verificação", case when achados = '' then 'OK' else 'ATENÇÃO' end as "Situação",
  case when achados = '' then 'nenhum problema' else achados end as "Detalhe"
from checagens
union all
-- Contas (INFO: conferir se é o esperado).
select 'Contas por perfil', 'INFO',
  (select string_agg(coalesce(p.perfil, 'sem perfil ativo') || ': ' || n, ', ' order by coalesce(p.perfil, 'sem perfil ativo'))
     from (select p.perfil, count(*) as n from auth.users u left join public.perfis p on p.id = u.id and p.ativo group by 1) p)
union all
select 'Logins geral ativos (o último nunca é removido pelos scripts)', case when (select count(*) from public.perfis where perfil = 'geral' and ativo) = 0 then 'ATENÇÃO' else 'INFO' end,
  coalesce((select string_agg(u.email, ', ') from public.perfis p join auth.users u on u.id = p.id where p.perfil = 'geral' and p.ativo), 'nenhum')
union all
select 'Logins administrador ativos', 'INFO',
  coalesce((select string_agg(u.email, ', ') from public.perfis p join auth.users u on u.id = p.id where p.perfil = 'administrador' and p.ativo), 'nenhum')
union all
select 'Gestor sem gestor ligado (entra, mas não vê funcionários)', case when x is null then 'OK' else 'ATENÇÃO' end, coalesce(x, 'nenhum problema')
  from (select string_agg(u.email, ', ') as x from public.perfis p join auth.users u on u.id = p.id
        where p.perfil = 'gestor' and p.ativo and not exists (select 1 from public.gestores g where g.usuario_id = p.id)) s
union all
select 'Gestor consulta sem gestor ligado (entra, mas não vê funcionários; corrija com corrigir_gestor_consulta_sem_gestor.sql)',
  case when to_regclass('public.logins_consulta_gestor') is null then 'INFO' when x is null then 'OK' else 'ATENÇÃO' end,
  case when to_regclass('public.logins_consulta_gestor') is null then 'migração 038 não aplicada' else coalesce(x, 'nenhum problema') end
  from (select string_agg(u.email, ', ') as x from public.perfis p join auth.users u on u.id = p.id
        where p.perfil = 'gestor_consulta' and p.ativo and to_regclass('public.logins_consulta_gestor') is not null
          and not exists (select 1 from public.logins_consulta_gestor c where c.usuario_id = p.id)) s
union all
select 'Contas sem perfil (não veem nada; confira se deviam existir)', 'INFO',
  coalesce((select string_agg(u.email, ', ' order by u.email) from auth.users u where not exists (select 1 from public.perfis p where p.id = u.id)), 'nenhuma')
union all
select 'Contas bloqueadas', 'INFO',
  coalesce((select string_agg(u.email, ', ' order by u.email) from auth.users u where u.banned_until > now()), 'nenhuma');
