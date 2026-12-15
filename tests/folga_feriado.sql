-- Banco de teste com migrações 001–039 e auth.uid() lendo request.jwt.claim.sub.
-- A fixture de auth.users contém apenas id. Não executar no projeto Supabase. Dados fictícios.
-- Confere a migração 039: folga por trabalhar no feriado (FC, 'folga_feriado').
begin;
-- Ciclo de 16 a 15 (o primeiro vai de 14/12/2026 a 15/01/2027). 25/12 e 01/01 são feriados nacionais.
update public.config_escala set regras = regras || '{"dia_inicio_ciclo":16}'::jsonb where id = 1;
insert into auth.users(id) values ('39000000-0000-4000-8000-0000000000aa');
insert into public.perfis(id,nome,perfil) values ('39000000-0000-4000-8000-0000000000aa','Geral Teste','geral');
insert into public.funcionarios(id,nome,sexo,equipe,matricula,ativo) values
  ('3900000f-0000-4000-8000-000000000001','Pessoa Feriado','M','SETOR A','3901',true),
  ('3900000f-0000-4000-8000-000000000002','Pessoa Sem Feriado','M','SETOR A','3902',true);
set local role authenticated;
set local request.jwt.claim.sub='39000000-0000-4000-8000-0000000000aa';
-- As regras adiadas (FC e máximo de DSR) são conferidas a cada comando, para o teste ver cada erro.
set constraints all immediate;

do $$
declare c record;
begin
  select * into c from public.ciclo_escala(date '2026-12-25');
  if c.inicio <> date '2026-12-14' or c.fim <> date '2027-01-15' then raise exception 'Falha: ciclo de 25/12 = % a %', c.inicio, c.fim; end if;
  select * into c from public.ciclo_escala(date '2027-01-20');
  if c.inicio <> date '2027-01-16' or c.fim <> date '2027-02-15' then raise exception 'Falha: ciclo de 20/01 = % a %', c.inicio, c.fim; end if;
  select * into c from public.ciclo_escala(date '2026-12-10');
  if c.inicio <> date '2026-11-16' or c.fim <> date '2026-12-13' then raise exception 'Falha: ciclo de 10/12 = % a %', c.inicio, c.fim; end if;
end $$;

-- Semana de 21 a 27/12: trabalha no feriado 25/12 (T) e folga 26 e 27 (DSR). Lote com a FC de 29/12 junto.
-- O lote grava a FC antes do trabalho: a regra da FC é conferida no fim (adiada), como no banco de verdade.
set constraints all deferred;
select public.salvar_escala_lote(jsonb_build_array(
  jsonb_build_object('funcionario_id','3900000f-0000-4000-8000-000000000001','data','2026-12-21','situacao','trabalho'),
  jsonb_build_object('funcionario_id','3900000f-0000-4000-8000-000000000001','data','2026-12-22','situacao','trabalho'),
  jsonb_build_object('funcionario_id','3900000f-0000-4000-8000-000000000001','data','2026-12-23','situacao','trabalho'),
  jsonb_build_object('funcionario_id','3900000f-0000-4000-8000-000000000001','data','2026-12-24','situacao','trabalho'),
  jsonb_build_object('funcionario_id','3900000f-0000-4000-8000-000000000001','data','2026-12-25','situacao','trabalho'),
  jsonb_build_object('funcionario_id','3900000f-0000-4000-8000-000000000001','data','2026-12-26','situacao','folga'),
  jsonb_build_object('funcionario_id','3900000f-0000-4000-8000-000000000001','data','2026-12-27','situacao','folga'),
  jsonb_build_object('funcionario_id','3900000f-0000-4000-8000-000000000001','data','2026-12-29','situacao','folga_feriado')), false);
-- Confere agora o que ficou adiado (o lote está certo: 1 FC para 1 feriado trabalhado).
set constraints all immediate;
do $$
begin
  if (select situacao from public.jornadas where funcionario_id='3900000f-0000-4000-8000-000000000001' and data='2026-12-29') <> 'folga_feriado' then
    raise exception 'Falha: o lote não gravou a FC';
  end if;
end $$;

-- Segunda FC no mesmo ciclo com um só feriado trabalhado: bloqueada.
do $$
begin
  perform public.salvar_jornada('3900000f-0000-4000-8000-000000000001', date '2026-12-30', 'folga_feriado', null);
  raise exception 'Falha: aceitou 2 FC para 1 feriado trabalhado';
exception when check_violation then null;
end $$;
-- FC sem feriado trabalhado no ciclo: bloqueada.
do $$
begin
  perform public.salvar_jornada('3900000f-0000-4000-8000-000000000002', date '2026-12-29', 'folga_feriado', null);
  raise exception 'Falha: aceitou FC sem feriado trabalhado';
exception when check_violation then null;
end $$;
-- FC no próprio dia de feriado: bloqueada.
do $$
begin
  perform public.salvar_jornada('3900000f-0000-4000-8000-000000000002', date '2027-01-01', 'folga_feriado', null);
  raise exception 'Falha: aceitou FC em dia de feriado';
exception when check_violation then null;
end $$;
-- FC em outro ciclo (20/01/2027) pelo feriado de dezembro: bloqueada.
do $$
begin
  perform public.salvar_jornada('3900000f-0000-4000-8000-000000000001', date '2027-01-20', 'folga_feriado', null);
  raise exception 'Falha: aceitou FC em outro ciclo';
exception when check_violation then null;
end $$;
-- Tirar o trabalho do feriado com a FC já lançada: bloqueado.
do $$
declare v timestamptz;
begin
  select atualizado_em into v from public.jornadas where funcionario_id='3900000f-0000-4000-8000-000000000001' and data='2026-12-25';
  perform public.salvar_jornada('3900000f-0000-4000-8000-000000000001', date '2026-12-25', 'feriado', v);
  raise exception 'Falha: deixou tirar o feriado trabalhado com FC no ciclo';
exception when check_violation then null;
end $$;

-- FC não é DSR: a semana de 28/12 a 03/01 com a FC em 29/12 e o feriado 01/01 precisa ainda de 2 DSR.
-- Com trabalho em 28, 30, 31 e 02, só sobra 03/01: bloqueado.
do $$
begin
  perform public.salvar_jornada('3900000f-0000-4000-8000-000000000001', date '2026-12-28', 'trabalho', null);
  perform public.salvar_jornada('3900000f-0000-4000-8000-000000000001', date '2026-12-30', 'trabalho', null);
  perform public.salvar_jornada('3900000f-0000-4000-8000-000000000001', date '2026-12-31', 'trabalho', null);
  perform public.salvar_jornada('3900000f-0000-4000-8000-000000000001', date '2027-01-02', 'trabalho', null);
  raise exception 'Falha: a FC contou como DSR';
exception when check_violation then null;
end $$;
-- Com 2 DSR (02 e 03/01) a semana passa, e a FC continua.
do $$
begin
  perform public.salvar_jornada('3900000f-0000-4000-8000-000000000001', date '2026-12-28', 'trabalho', null);
  perform public.salvar_jornada('3900000f-0000-4000-8000-000000000001', date '2026-12-30', 'trabalho', null);
  perform public.salvar_jornada('3900000f-0000-4000-8000-000000000001', date '2026-12-31', 'trabalho', null);
  perform public.salvar_jornada('3900000f-0000-4000-8000-000000000001', date '2027-01-02', 'folga', null);
  perform public.salvar_jornada('3900000f-0000-4000-8000-000000000001', date '2027-01-03', 'folga', null);
end $$;

-- Férias: não aceitam FC, e cadastrar férias apaga a FC do período.
reset role;
insert into public.ferias(funcionario_id, inicio, retorno) values ('3900000f-0000-4000-8000-000000000002', date '2027-01-05', date '2027-01-26');
set local role authenticated;
do $$
begin
  insert into public.jornadas(funcionario_id,data,situacao) values ('3900000f-0000-4000-8000-000000000002','2027-01-06','folga_feriado');
  raise exception 'Falha: aceitou FC nas férias';
exception when check_violation or insufficient_privilege then null;
end $$;
reset role;
do $$
begin
  insert into public.jornadas(funcionario_id,data,situacao) values ('3900000f-0000-4000-8000-000000000002','2027-01-06','folga_feriado');
  raise exception 'Falha: aceitou FC nas férias (direto na tabela)';
exception when check_violation then null;
end $$;

select 'Folga por trabalhar no feriado (039) OK' as resultado;
rollback;
