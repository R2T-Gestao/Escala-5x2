-- Banco de teste com migrações 001–046 e auth.uid() lendo request.jwt.claim.sub.
-- A fixture de auth.users contém apenas id. Não executar no projeto Supabase. Dados fictícios.
-- Confere a migração 046: login com perfis.editar_a_partir_de só altera a partir da data.
begin;
insert into auth.users(id) values ('46000000-0000-4000-8000-0000000000aa'), ('46000000-0000-4000-8000-0000000000bb');
insert into public.perfis(id,nome,perfil) values
  ('46000000-0000-4000-8000-0000000000aa','Geral Com Data','geral'),
  ('46000000-0000-4000-8000-0000000000bb','Geral Sem Data','geral');
update public.perfis set editar_a_partir_de = date '2027-01-11' where id = '46000000-0000-4000-8000-0000000000aa';
insert into public.funcionarios(id,nome,sexo,equipe,matricula,ativo) values
  ('4600000f-0000-4000-8000-000000000001','Pessoa Um','M','SETOR A','4601',true),
  ('4600000f-0000-4000-8000-000000000002','Pessoa Dois','F','SETOR A','4602',true);
-- Sem login (SQL Editor) não há limite: grava antes e depois da data.
insert into public.jornadas(funcionario_id,data,situacao) values
  ('4600000f-0000-4000-8000-000000000001','2027-01-05','trabalho'),
  ('4600000f-0000-4000-8000-000000000001','2027-01-12','trabalho');
insert into public.ferias(funcionario_id,inicio,retorno) values ('4600000f-0000-4000-8000-000000000002','2027-01-04','2027-02-03');
-- Versão do lançamento (controle de conflito de salvar_jornada).
create function public.versao_teste_046(p_data date) returns timestamptz language sql stable as $f$
  select atualizado_em from public.jornadas where funcionario_id = '4600000f-0000-4000-8000-000000000001' and data = p_data $f$;
grant execute on function public.versao_teste_046(date) to authenticated;
set local role authenticated;
set local request.jwt.claim.sub='46000000-0000-4000-8000-0000000000aa';
set constraints all immediate;

do $$
declare r jsonb; v_id uuid;
begin
  -- O login lê a própria data (o site usa esta leitura); minha_data_edicao() não é chamável pela API.
  if (select editar_a_partir_de from public.perfis where id = auth.uid()) is distinct from date '2027-01-11' then
    raise exception 'Falha: o login não lê a própria data';
  end if;

  -- Escala antes da data: não muda, não apaga, não cria.
  begin
    perform public.salvar_jornada('4600000f-0000-4000-8000-000000000001', date '2027-01-05', 'folga', public.versao_teste_046(date '2027-01-05'));
    raise exception 'Falha: alterou dia antes da data';
  exception when check_violation then
    if sqlerrm not like '%só altera a partir de 11/01/2027%05/01/2027%' then raise exception 'Falha: mensagem %', sqlerrm; end if;
  end;
  begin
    perform public.salvar_jornada('4600000f-0000-4000-8000-000000000001', date '2027-01-05', null, public.versao_teste_046(date '2027-01-05'));
    raise exception 'Falha: apagou dia antes da data';
  exception when check_violation then
    if sqlerrm not like '%só altera a partir de 11/01/2027%' then raise exception 'Falha: recusado por outro motivo: %', sqlerrm; end if;
  end;
  begin
    perform public.salvar_jornada('4600000f-0000-4000-8000-000000000001', date '2027-01-06', 'trabalho', null);
    raise exception 'Falha: criou dia antes da data';
  exception when check_violation then
    if sqlerrm not like '%só altera a partir de 11/01/2027%' then raise exception 'Falha: recusado por outro motivo: %', sqlerrm; end if;
  end;
  begin
    perform public.salvar_escala_lote(jsonb_build_array(
      jsonb_build_object('funcionario_id','4600000f-0000-4000-8000-000000000001','data','2027-01-07','situacao','trabalho'),
      jsonb_build_object('funcionario_id','4600000f-0000-4000-8000-000000000001','data','2027-01-13','situacao','trabalho')), true);
    raise exception 'Falha: lote com dia antes da data foi gravado';
  exception when check_violation then
    if sqlerrm not like '%só altera a partir de 11/01/2027%' then raise exception 'Falha: recusado por outro motivo: %', sqlerrm; end if;
  end;
  if exists(select 1 from public.jornadas where data = date '2027-01-13') then raise exception 'Falha: lote recusado gravou parte'; end if;

  -- Na data e depois: grava normalmente (clique e lote).
  perform public.salvar_jornada('4600000f-0000-4000-8000-000000000001', date '2027-01-11', 'trabalho', null);
  perform public.salvar_jornada('4600000f-0000-4000-8000-000000000001', date '2027-01-12', null, public.versao_teste_046(date '2027-01-12'));
  r := public.salvar_escala_lote(jsonb_build_array(
    jsonb_build_object('funcionario_id','4600000f-0000-4000-8000-000000000001','data','2027-01-13','situacao','trabalho'),
    jsonb_build_object('funcionario_id','4600000f-0000-4000-8000-000000000001','data','2027-01-14','situacao','folga')), true);
  if (select count(*) from public.jornadas where funcionario_id = '4600000f-0000-4000-8000-000000000001' and data >= date '2027-01-11') <> 3 then
    raise exception 'Falha: depois da data deveria ter 3 lançamentos (lote: %)', r;
  end if;
  if not exists(select 1 from public.jornadas where data = date '2027-01-05' and situacao = 'trabalho') then raise exception 'Falha: dia antigo mudou'; end if;

  -- Férias: período que começa antes da data não é criado nem excluído; depois da data, sim.
  begin
    perform public.salvar_ferias('4600000f-0000-4000-8000-000000000001', date '2027-01-08', date '2027-02-07');
    raise exception 'Falha: criou férias começando antes da data';
  exception when check_violation then
    if sqlerrm not like '%só altera a partir de 11/01/2027%' then raise exception 'Falha: recusado por outro motivo: %', sqlerrm; end if;
  end;
  begin
    perform public.remover_ferias((select id from public.ferias where funcionario_id = '4600000f-0000-4000-8000-000000000002'));
    raise exception 'Falha: excluiu férias começando antes da data';
  exception when check_violation then
    if sqlerrm not like '%só altera a partir de 11/01/2027%' then raise exception 'Falha: recusado por outro motivo: %', sqlerrm; end if;
  end;
  r := public.salvar_ferias('4600000f-0000-4000-8000-000000000001', date '2027-01-18', date '2027-02-17');
  perform public.remover_ferias((r->>'id')::uuid);

  -- Jornada de horário: vigência antes da data é recusada; na data, aceita.
  begin
    perform public.salvar_horario_jornada(array['4600000f-0000-4000-8000-000000000001']::uuid[], date '2027-01-04', 480, 120, 480, 720);
    raise exception 'Falha: criou vigência antes da data';
  exception when check_violation then
    if sqlerrm not like '%só altera a partir de 11/01/2027%' then raise exception 'Falha: recusado por outro motivo: %', sqlerrm; end if;
  end;
  perform public.salvar_horario_jornada(array['4600000f-0000-4000-8000-000000000001']::uuid[], date '2027-01-11', 480, 120, 480, 720);
end $$;

-- Outro login, sem data: altera o dia antigo normalmente.
set local request.jwt.claim.sub='46000000-0000-4000-8000-0000000000bb';
do $$
begin
  if (select editar_a_partir_de from public.perfis where id = auth.uid()) is not null then raise exception 'Falha: login sem data com limite'; end if;
  perform public.salvar_jornada('4600000f-0000-4000-8000-000000000001', date '2027-01-05', 'folga', public.versao_teste_046(date '2027-01-05'));
  if not exists(select 1 from public.jornadas where data = date '2027-01-05' and situacao = 'folga') then raise exception 'Falha: login sem data não alterou'; end if;
end $$;

-- As funções da 046 não são chamáveis pela API.
do $$
begin
  if has_function_privilege('authenticated', 'public.minha_data_edicao()', 'execute')
     or has_function_privilege('anon', 'public.recusar_antes_da_data_edicao(date)', 'execute') then
    raise exception 'Falha: funções da 046 abertas para a API';
  end if;
end $$;

select 'ok: 046 alterar só a partir de uma data' as resultado;
rollback;
