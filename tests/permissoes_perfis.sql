-- Banco de teste com migrações 001–042 e auth.uid() lendo request.jwt.claim.sub. Não executar no projeto Supabase.
-- Dados fictícios. MATRIZ DE PERMISSÕES (segurança, fase 2): cada perfil tenta TODAS as gravações do site pela API
-- (as mesmas funções que o site chama) e a gravação direta nas tabelas, e lê funcionários e escala.
-- Cada tentativa roda num bloco que é sempre desfeito no fim (dando certo ou não), então uma não afeta a outra.
-- Garante: o geral grava tudo (os argumentos são válidos, então uma recusa nos outros é a regra de acesso);
-- gerente, diretoria, gestor consulta, visualização, funcionário, conta sem perfil e conta bloqueada não gravam
-- nada; ninguém grava direto nas tabelas; anônimo não lê nem chama funções; cada perfil lê só o seu escopo.
begin;
update public.config_escala set regras = regras || '{"dia_inicio_ciclo":16}'::jsonb;
insert into auth.users(id) values
  ('42000000-0000-4000-8000-000000000001'), ('42000000-0000-4000-8000-000000000002'), ('42000000-0000-4000-8000-000000000003'),
  ('42000000-0000-4000-8000-000000000004'), ('42000000-0000-4000-8000-000000000005'), ('42000000-0000-4000-8000-000000000006'),
  ('42000000-0000-4000-8000-000000000007'), ('42000000-0000-4000-8000-000000000008'), ('42000000-0000-4000-8000-000000000009'),
  ('42000000-0000-4000-8000-00000000000a');
insert into public.perfis(id,nome,perfil,ativo) values
  ('42000000-0000-4000-8000-000000000001','Geral','geral',true),
  ('42000000-0000-4000-8000-000000000002','Admin Setor A','administrador',true),
  ('42000000-0000-4000-8000-000000000003','Gestor Um','gestor',true),
  ('42000000-0000-4000-8000-000000000004','Gerente','gerente',true),
  ('42000000-0000-4000-8000-000000000005','Diretoria','diretoria',true),
  ('42000000-0000-4000-8000-000000000006','Consulta Gestor Um','gestor_consulta',true),
  ('42000000-0000-4000-8000-000000000007','Visualizacao','visualizacao',true),
  ('42000000-0000-4000-8000-000000000008','Funcionario','funcionario',true),
  ('42000000-0000-4000-8000-00000000000a','Gestor Bloqueado','gestor',false);
-- ...009 é a conta sem perfil.
insert into public.perfil_equipes(usuario_id,equipe) values ('42000000-0000-4000-8000-000000000002','SETOR A');
insert into public.gestores(id,nome,usuario_id) values
  ('4200000a-0000-4000-8000-000000000001','GESTOR UM PERM','42000000-0000-4000-8000-000000000003'),
  ('4200000a-0000-4000-8000-000000000002','GESTOR DOIS PERM','42000000-0000-4000-8000-00000000000a');
insert into public.logins_consulta_gestor(usuario_id,gestor_id) values
  ('42000000-0000-4000-8000-000000000006','4200000a-0000-4000-8000-000000000001');
insert into public.funcionarios(id,nome,sexo,equipe,matricula,ativo,gestor_id) values
  ('4200000f-0000-4000-8000-000000000001','Pessoa Um','M','SETOR A','4201',true,'4200000a-0000-4000-8000-000000000001'),
  ('4200000f-0000-4000-8000-000000000002','Pessoa Dois','F','SETOR A','4202',true,'4200000a-0000-4000-8000-000000000002'),
  ('4200000f-0000-4000-8000-000000000003','Pessoa Tres','M','SETOR B','4203',true,'4200000a-0000-4000-8000-000000000002');
insert into public.jornadas(funcionario_id,data,situacao) select f, '2027-01-18', 'trabalho'
  from unnest(array['4200000f-0000-4000-8000-000000000001','4200000f-0000-4000-8000-000000000002','4200000f-0000-4000-8000-000000000003']::uuid[]) f;
insert into public.ferias(id,funcionario_id,inicio,retorno) values
  ('42000fe0-0000-4000-8000-000000000001','4200000f-0000-4000-8000-000000000001','2027-06-01','2027-06-21');
insert into public.horarios_jornada(id,funcionario_id,vigente_desde,carga_min,almoco_min,entrada_min,inicio_almoco_min)
  values ('4200a0b0-0000-4000-8000-000000000001','4200000f-0000-4000-8000-000000000001','2027-01-16',480,60,480,720);

-- Versão atual do cadastro da Pessoa Um (salvar_funcionario confere a versão), lida antes de trocar de usuário.
select set_config('teste.versao', (select atualizado_em::text from public.funcionarios where id = '4200000f-0000-4000-8000-000000000001'), false);
create temp table resultado(perfil text, acao text, res text);
grant insert, select on resultado to authenticated, anon;

-- Tenta cada gravação sobre a Pessoa Um como o usuário atual e desfaz sempre (subtransação + erro de propósito).
create function pg_temp.tentar(p_perfil text) returns void language plpgsql as $$
declare
  f1 constant uuid := '4200000f-0000-4000-8000-000000000001';
  acoes text[] := array[
    $q$select public.salvar_jornada('4200000f-0000-4000-8000-000000000001','2027-01-20','trabalho',null)$q$,
    $q$select public.salvar_escala_lote('[{"funcionario_id":"4200000f-0000-4000-8000-000000000001","data":"2027-01-21","situacao":"folga"}]'::jsonb, true)$q$,
    $q$select public.salvar_ferias('4200000f-0000-4000-8000-000000000001','2027-03-01','2027-03-21')$q$,
    $q$select public.salvar_afastamento('4200000f-0000-4000-8000-000000000001','2027-04-01','2027-04-05')$q$,
    $q$select public.remover_ferias('42000fe0-0000-4000-8000-000000000001')$q$,
    $q$select public.salvar_horario_jornada(array['4200000f-0000-4000-8000-000000000001']::uuid[],'2027-02-16',480,60,420,720,null)$q$,
    $q$select public.remover_horario_jornada('4200a0b0-0000-4000-8000-000000000001')$q$,
    $q$select public.salvar_padrao_escala(array['4200000f-0000-4000-8000-000000000001']::uuid[],'1111100')$q$,
    $q$select public.definir_regime_dsr(array['4200000f-0000-4000-8000-000000000001']::uuid[],'2027-01-16','semanal')$q$,
    $q$select public.definir_gestor('4200000f-0000-4000-8000-000000000001','4200000a-0000-4000-8000-000000000001')$q$,
    $q$select public.salvar_funcionario('4200000f-0000-4000-8000-000000000001','Pessoa Um Editada','M',null,'4201','SETOR A',true,current_setting('teste.versao')::timestamptz,null)$q$,
    $q$select public.importar_funcionarios('[{"nome":"Pessoa Nova","sexo":"F","matricula":"4299","equipe":"SETOR A"}]'::jsonb)$q$,
    $q$insert into public.jornadas(funcionario_id,data,situacao) values ('4200000f-0000-4000-8000-000000000001','2027-01-25','trabalho')$q$,
    $q$update public.funcionarios set nome = 'Hack' where id = '4200000f-0000-4000-8000-000000000001'$q$,
    $q$delete from public.jornadas where funcionario_id = '4200000f-0000-4000-8000-000000000001'$q$,
    $q$update public.perfis set perfil = 'geral' where id = auth.uid()$q$,
    $q$insert into public.auditoria(usuario_id,operacao,tabela,registro_id) values (auth.uid(),'X','x','1')$q$];
  a text; r text; n int;
begin
  foreach a in array acoes loop
    begin
      execute a;
      get diagnostics n = row_count;
      raise exception using message = '__ok__', detail = n::text;
    exception when others then
      r := case when sqlerrm = '__ok__' then 'gravou' else 'recusado' end;
    end;
    insert into resultado values (p_perfil, case when a like 'select %' then split_part(split_part(a, '(', 1), ' ', 2)
      else 'direto: ' || split_part(a, ' ', 1) || ' ' || (regexp_match(a, 'public\.[a-z_]+'))[1] end, r);
  end loop;
  -- Leitura: quantos funcionários e jornadas o perfil vê.
  begin
    insert into resultado select p_perfil, 'le funcionarios', count(*)::text from public.funcionarios where nome like 'Pessoa %';
    insert into resultado select p_perfil, 'le jornadas', count(*)::text from public.jornadas j join public.funcionarios f on f.id = j.funcionario_id where f.nome like 'Pessoa %';
  exception when others then
    insert into resultado values (p_perfil, 'le funcionarios', 'erro: ' || sqlstate), (p_perfil, 'le jornadas', 'erro: ' || sqlstate);
  end;
end $$;
grant execute on function pg_temp.tentar(text) to authenticated, anon;

set local role authenticated;
set local request.jwt.claim.sub = '42000000-0000-4000-8000-000000000001'; select pg_temp.tentar('geral');
set local request.jwt.claim.sub = '42000000-0000-4000-8000-000000000002'; select pg_temp.tentar('administrador');
set local request.jwt.claim.sub = '42000000-0000-4000-8000-000000000003'; select pg_temp.tentar('gestor');
set local request.jwt.claim.sub = '42000000-0000-4000-8000-000000000004'; select pg_temp.tentar('gerente');
set local request.jwt.claim.sub = '42000000-0000-4000-8000-000000000005'; select pg_temp.tentar('diretoria');
set local request.jwt.claim.sub = '42000000-0000-4000-8000-000000000006'; select pg_temp.tentar('gestor_consulta');
set local request.jwt.claim.sub = '42000000-0000-4000-8000-000000000007'; select pg_temp.tentar('visualizacao');
set local request.jwt.claim.sub = '42000000-0000-4000-8000-000000000008'; select pg_temp.tentar('funcionario');
set local request.jwt.claim.sub = '42000000-0000-4000-8000-000000000009'; select pg_temp.tentar('sem perfil');
set local request.jwt.claim.sub = '42000000-0000-4000-8000-00000000000a'; select pg_temp.tentar('bloqueado');
set local role anon;
set local request.jwt.claim.sub = ''; select pg_temp.tentar('anonimo');
reset role;

-- Matriz (para conferência humana).
select perfil, string_agg(acao || '=' || res, '  ' order by acao) from resultado group by perfil order by perfil;

do $$
declare erros text;
begin
  -- O geral grava tudo pelas funções: prova que os argumentos são válidos.
  select string_agg(acao, ', ') into erros from resultado where perfil = 'geral' and acao like 'public.%' and res <> 'gravou';
  if erros is not null then raise exception 'geral deveria gravar: %', erros; end if;
  -- Perfis só de leitura, conta sem perfil, bloqueada e anônimo não gravam nada.
  select string_agg(perfil || ':' || acao, ', ') into erros from resultado
   where perfil in ('gerente','diretoria','gestor_consulta','visualizacao','funcionario','sem perfil','bloqueado','anonimo')
     and acao not like 'le %' and res <> 'recusado';
  if erros is not null then raise exception 'gravou sem permissão: %', erros; end if;
  -- Ninguém grava direto nas tabelas, nem muda o próprio perfil, nem escreve na auditoria.
  select string_agg(perfil || ':' || acao, ', ') into erros from resultado where acao like 'direto:%' and res <> 'recusado';
  if erros is not null then raise exception 'gravação direta aceita: %', erros; end if;
  -- Gestor e administrador do setor gravam a escala da Pessoa Um.
  if exists (select 1 from resultado where perfil in ('gestor','administrador') and acao in ('public.salvar_jornada','public.salvar_escala_lote') and res <> 'gravou') then
    raise exception 'gestor/administrador deveriam lançar a escala do seu escopo';
  end if;
  -- Escopo de leitura: geral, gerente e diretoria veem os 3; admin do setor A, 2; gestor e gestor consulta, só a
  -- Pessoa Um; visualização e funcionário, conforme o setor (0 sem setor); sem perfil, bloqueado: 0; anônimo: erro.
  select string_agg(perfil || '=' || res, ', ') into erros from resultado r
   where acao = 'le funcionarios' and res is distinct from (case perfil
     when 'geral' then '3' when 'gerente' then '3' when 'diretoria' then '3' when 'administrador' then '2'
     when 'gestor' then '1' when 'gestor_consulta' then '1' when 'sem perfil' then '0' when 'bloqueado' then '0'
     when 'anonimo' then 'erro: 42501' else res end);
  if erros is not null then raise exception 'escopo de leitura errado: %', erros; end if;
  raise notice 'Matriz de permissões (042) OK';
end $$;
rollback;
