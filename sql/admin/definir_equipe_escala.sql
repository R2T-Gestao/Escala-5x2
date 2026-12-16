-- ATENÇÃO (repositório público): copie este modelo para sql/admin/privado/ antes de preencher com nomes ou
-- matrículas reais. A pasta privado/ é ignorada pelo git; aqui fica só o modelo.
-- Define a equipe da escala (ex.: "Equipe 1") dos funcionários, pela matrícula. Execute após a 041.
-- O filtro "Equipe" da página Escalas aparece quando algum funcionário mostrado tem equipe.
--
-- Passo a passo
-- 1. Troque as linhas de exemplo em "values": uma por funcionário ('matrícula', 'Equipe').
--    Use '' (vazio) para tirar a equipe de alguém. A última linha não leva vírgula.
-- 2. Cole no SQL Editor, clique em Run e confira a coluna "situacao".
-- Matrícula que não existe não altera nada (aparece no resultado). Pode rodar de novo.
begin;
do $$begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'funcionarios' and column_name = 'equipe_escala') then
    raise exception 'Rode antes a migração sql/041_equipe_escala.sql (ela cria a equipe da escala).';
  end if;
end $$;

create temp table lista on commit drop as
select btrim(matricula) as matricula, nullif(btrim(equipe), '') as equipe from (values
  ('000001', 'Equipe 1'),
  ('000002', 'Equipe 2')
) as v(matricula, equipe);

update public.funcionarios f set equipe_escala = l.equipe
  from lista l
 where ltrim(btrim(coalesce(f.matricula, '')), '0') = ltrim(l.matricula, '0')
   and f.equipe_escala is distinct from l.equipe;

select l.matricula, f.nome, l.equipe,
  case when f.id is null then 'Matrícula não encontrada: nada alterado'
       when f.equipe_escala is not distinct from l.equipe then 'OK'
       else 'Não aplicado' end as situacao
  from lista l
  left join public.funcionarios f on ltrim(btrim(coalesce(f.matricula, '')), '0') = ltrim(l.matricula, '0')
 order by l.equipe nulls last, f.nome;
commit;
