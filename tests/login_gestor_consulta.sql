-- Banco de teste com migrações 001–038 e auth.uid() lendo request.jwt.claim.sub.
-- A fixture de auth.users contém apenas id. Não executar no projeto Supabase. Dados fictícios.
-- Confere a migração 038: o login de consulta (separado do login do gestor) lê só os funcionários dos gestores
-- ligados a ele em logins_consulta_gestor, mas não grava nada, como a diretoria. O login do gestor não muda.
begin;
insert into auth.users(id) values
  ('38000000-0000-4000-8000-000000000001'), ('38000000-0000-4000-8000-000000000002'), ('38000000-0000-4000-8000-000000000003');
insert into public.perfis(id,nome,perfil) values
  ('38000000-0000-4000-8000-000000000001','Consulta Gestor Um','gestor_consulta'),
  ('38000000-0000-4000-8000-000000000002','Consulta Sem Gestor','gestor_consulta'),
  ('38000000-0000-4000-8000-000000000003','Gestor Um','gestor');
-- O gestor um tem o próprio login (perfil gestor); o login de consulta é outro.
insert into public.gestores(id,nome,usuario_id) values
  ('3800000a-0000-4000-8000-000000000001','GESTOR UM TESTE','38000000-0000-4000-8000-000000000003'),
  ('3800000a-0000-4000-8000-000000000002','GESTOR DOIS TESTE',null);
insert into public.logins_consulta_gestor(usuario_id, gestor_id) values
  ('38000000-0000-4000-8000-000000000001','3800000a-0000-4000-8000-000000000001');
insert into public.funcionarios(id,nome,sexo,equipe,matricula,ativo,gestor_id) values
  ('3800000f-0000-4000-8000-000000000001','Pessoa Gestor Um','M','SETOR A','3801',true,'3800000a-0000-4000-8000-000000000001'),
  ('3800000f-0000-4000-8000-000000000002','Pessoa Gestor Dois','F','SETOR A','3802',true,'3800000a-0000-4000-8000-000000000002');
insert into public.jornadas(funcionario_id,data,situacao) values
  ('3800000f-0000-4000-8000-000000000001','2026-12-01','trabalho'),
  ('3800000f-0000-4000-8000-000000000002','2026-12-01','trabalho');
set local role authenticated;
set local request.jwt.claim.sub='38000000-0000-4000-8000-000000000001';

-- Lê só o funcionário do gestor ligado (funcionários e jornadas), mesmo os dois estando no mesmo setor.
do $$
declare n_f integer; n_j integer;
begin
  select count(*) into n_f from public.funcionarios where matricula in ('3801','3802');
  select count(*) into n_j from public.jornadas where funcionario_id in
    ('3800000f-0000-4000-8000-000000000001','3800000f-0000-4000-8000-000000000002');
  if n_f <> 1 or n_j <> 1 then raise exception 'Falha: gestor_consulta deveria ler só o gestor ligado (funcionários %, jornadas %)', n_f, n_j; end if;
  if not exists (select 1 from public.funcionarios where matricula = '3801') then raise exception 'Falha: gestor_consulta não leu o funcionário do gestor ligado'; end if;
  if public.configuracao_do_setor() is null then raise exception 'Falha: gestor_consulta sem configuração da empresa'; end if;
  if public.meu_gestor() is not null then raise exception 'Falha: gestor_consulta virou login do gestor'; end if;
end $$;
-- Não lê a tabela de vínculos.
do $$
begin
  perform 1 from public.logins_consulta_gestor;
  raise exception 'Falha: gestor_consulta leu logins_consulta_gestor';
exception when insufficient_privilege then null;
end $$;

-- Não lança escala, não publica em lote e não cadastra funcionário.
do $$
begin
  perform public.salvar_jornada('3800000f-0000-4000-8000-000000000001', date '2026-12-02', 'trabalho', null);
  raise exception 'Falha: gestor_consulta lançou escala';
exception when insufficient_privilege then null;
end $$;
do $$
begin
  perform public.salvar_escala_lote(jsonb_build_array(jsonb_build_object('funcionario_id','3800000f-0000-4000-8000-000000000001',
    'data','2026-12-03','situacao','trabalho')), false);
  raise exception 'Falha: gestor_consulta publicou escala';
exception when insufficient_privilege then null;
end $$;
do $$
begin
  perform public.salvar_funcionario(null, 'Novo Teste', 'M', '', null, 'SETOR A', true, null);
  raise exception 'Falha: gestor_consulta cadastrou funcionário';
exception when insufficient_privilege then null;
end $$;
-- Nem grava direto na tabela.
do $$
begin
  insert into public.jornadas(funcionario_id,data,situacao) values ('3800000f-0000-4000-8000-000000000001','2026-12-04','trabalho');
  raise exception 'Falha: gestor_consulta gravou direto em jornadas';
exception when insufficient_privilege then null;
end $$;

-- O login do gestor continua igual: vê o próprio funcionário e é o gestor dele.
set local request.jwt.claim.sub='38000000-0000-4000-8000-000000000003';
do $$
begin
  if public.meu_gestor() is distinct from '3800000a-0000-4000-8000-000000000001'::uuid then raise exception 'Falha: login do gestor mudou'; end if;
  if (select count(*) from public.funcionarios where matricula in ('3801','3802')) <> 1 then raise exception 'Falha: login do gestor mudou o que vê'; end if;
end $$;

-- Um login de consulta pode ver mais de um gestor.
reset role;
insert into public.logins_consulta_gestor(usuario_id, gestor_id)
values ('38000000-0000-4000-8000-000000000001','3800000a-0000-4000-8000-000000000002');
set local role authenticated;
set local request.jwt.claim.sub='38000000-0000-4000-8000-000000000001';
do $$
begin
  if (select count(*) from public.funcionarios where matricula in ('3801','3802')) <> 2 then
    raise exception 'Falha: gestor_consulta deveria ver os dois gestores ligados';
  end if;
end $$;

-- Gestor desativado deixa de aparecer para o login de consulta.
reset role;
update public.gestores set ativo = false where id = '3800000a-0000-4000-8000-000000000002';
set local role authenticated;
do $$
begin
  if (select count(*) from public.funcionarios where matricula in ('3801','3802')) <> 1 then
    raise exception 'Falha: gestor_consulta viu gestor desativado';
  end if;
end $$;

-- Login de consulta sem gestor ligado não vê ninguém.
set local request.jwt.claim.sub='38000000-0000-4000-8000-000000000002';
do $$
begin
  if exists (select 1 from public.funcionarios where matricula in ('3801','3802')) then
    raise exception 'Falha: gestor_consulta sem gestor leu funcionários';
  end if;
end $$;
select 'Login de consulta do gestor (038) OK' as resultado;
rollback;
