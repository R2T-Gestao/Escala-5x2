-- Banco de teste com migrações 001–040 e auth.uid() lendo request.jwt.claim.sub.
-- A fixture de auth.users contém apenas id. Não executar no projeto Supabase. Dados fictícios.
-- Confere a migração 040: afastamento por doença (sigla AF), na tabela das férias com tipo 'doenca'.
begin;
insert into auth.users(id) values ('40000000-0000-4000-8000-0000000000aa'), ('40000000-0000-4000-8000-0000000000bb');
insert into public.perfis(id,nome,perfil) values
  ('40000000-0000-4000-8000-0000000000aa','Geral Teste','geral'),
  ('40000000-0000-4000-8000-0000000000bb','Diretoria Teste','diretoria');
insert into public.funcionarios(id,nome,sexo,equipe,matricula,ativo) values
  ('4000000f-0000-4000-8000-000000000001','Pessoa Afastada','M','SETOR A','4001',true),
  ('4000000f-0000-4000-8000-000000000002','Pessoa Um Dia','F','SETOR A','4002',true);
-- Lançamentos antes do afastamento (01/01/2027 é feriado nacional: fica como feriado não trabalhado).
insert into public.jornadas(funcionario_id,data,situacao) values
  ('4000000f-0000-4000-8000-000000000001','2026-12-30','trabalho'),
  ('4000000f-0000-4000-8000-000000000001','2026-12-31','trabalho'),
  ('4000000f-0000-4000-8000-000000000001','2027-01-01','feriado'),
  ('4000000f-0000-4000-8000-000000000001','2027-01-04','trabalho'),
  ('4000000f-0000-4000-8000-000000000001','2027-01-05','trabalho'),
  ('4000000f-0000-4000-8000-000000000001','2027-01-06','trabalho');
set local role authenticated;
set local request.jwt.claim.sub='40000000-0000-4000-8000-0000000000aa';
set constraints all immediate;

-- Afastamento de 31/12 a 05/01: apaga o trabalho desses dias e mantém o feriado não trabalhado.
do $$
declare r jsonb; f record;
begin
  r := public.salvar_afastamento('4000000f-0000-4000-8000-000000000001', date '2026-12-31', date '2027-01-05');
  if (r->>'removidos')::integer <> 3 then raise exception 'Falha: removidos = % (esperado 3)', r->>'removidos'; end if;
  select * into f from public.ferias where id = (r->>'id')::uuid;
  if f.tipo <> 'doenca' or f.inicio <> date '2026-12-31' or f.retorno <> date '2027-01-06' then
    raise exception 'Falha: afastamento gravado como % de % a %', f.tipo, f.inicio, f.retorno;
  end if;
  if not exists (select 1 from public.jornadas where funcionario_id='4000000f-0000-4000-8000-000000000001' and data='2027-01-01' and situacao='feriado') then
    raise exception 'Falha: apagou o feriado não trabalhado';
  end if;
  if (select count(*) from public.jornadas where funcionario_id='4000000f-0000-4000-8000-000000000001') <> 3 then
    raise exception 'Falha: sobraram % lançamentos (esperado 3: 30/12, 01/01 e 06/01)',
      (select count(*) from public.jornadas where funcionario_id='4000000f-0000-4000-8000-000000000001');
  end if;
end $$;

-- Trabalho ou DSR no afastamento: bloqueado, com a mensagem do afastamento.
do $$
begin
  perform public.salvar_jornada('4000000f-0000-4000-8000-000000000001', date '2027-01-04', 'trabalho', null);
  raise exception 'Falha: aceitou trabalho no afastamento';
exception when check_violation then
  if sqlerrm not like 'Funcionário afastado por doença em 04/01/2027%' then raise exception 'Falha: mensagem %', sqlerrm; end if;
end $$;
do $$
begin
  perform public.salvar_jornada('4000000f-0000-4000-8000-000000000001', date '2027-01-05', 'folga', null);
  raise exception 'Falha: aceitou DSR no afastamento';
exception when check_violation then null;
end $$;

-- Cruzar com férias ou com outro afastamento: recusado.
do $$
begin
  perform public.salvar_ferias('4000000f-0000-4000-8000-000000000001', date '2027-01-05', date '2027-01-30');
  raise exception 'Falha: aceitou férias cruzando o afastamento';
exception when unique_violation then
  if sqlerrm not like 'Já existem férias ou afastamento%' then raise exception 'Falha: mensagem %', sqlerrm; end if;
end $$;
do $$
begin
  perform public.salvar_afastamento('4000000f-0000-4000-8000-000000000001', date '2027-01-05', date '2027-01-05');
  raise exception 'Falha: aceitou afastamento cruzando outro';
exception when unique_violation then null;
end $$;
-- Último dia antes do início: recusado.
do $$
begin
  perform public.salvar_afastamento('4000000f-0000-4000-8000-000000000002', date '2027-01-10', date '2027-01-09');
  raise exception 'Falha: aceitou último dia antes do início';
exception when check_violation then null;
end $$;

-- Afastamento de 1 dia: aceito (sem mínimo). Férias continuam com mínimo de 20 dias.
do $$
declare r jsonb;
begin
  r := public.salvar_afastamento('4000000f-0000-4000-8000-000000000002', date '2027-01-10', date '2027-01-10');
  if (select retorno from public.ferias where id = (r->>'id')::uuid) <> date '2027-01-11' then raise exception 'Falha: afastamento de 1 dia'; end if;
  begin
    perform public.salvar_ferias('4000000f-0000-4000-8000-000000000002', date '2027-02-01', date '2027-02-20');
    raise exception 'Falha: aceitou férias de 19 dias';
  exception when check_violation then null;
  end;
  -- Excluir o afastamento: mesma função das férias.
  if not public.remover_ferias((r->>'id')::uuid) then raise exception 'Falha: não excluiu o afastamento'; end if;
end $$;

-- Login só de consulta (diretoria): não cadastra afastamento.
set local request.jwt.claim.sub='40000000-0000-4000-8000-0000000000bb';
do $$
begin
  perform public.salvar_afastamento('4000000f-0000-4000-8000-000000000002', date '2027-01-12', date '2027-01-13');
  raise exception 'Falha: diretoria cadastrou afastamento';
exception when insufficient_privilege then null;
end $$;

-- Direto na tabela: período vazio recusado mesmo no afastamento.
reset role;
do $$
begin
  insert into public.ferias(funcionario_id,inicio,retorno,tipo) values ('4000000f-0000-4000-8000-000000000002','2027-03-01','2027-03-01','doenca');
  raise exception 'Falha: aceitou afastamento sem dias';
exception when check_violation then null;
end $$;

select 'Afastamento por doença (040) OK' as resultado;
rollback;
