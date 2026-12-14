// Migração 035: regras de acesso das tabelas do funcionário com a permissão conferida uma vez por consulta (como a 029)
// e conferência leve de alterações no site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const TABLES = ['horarios_jornada', 'padroes_escala', 'ferias', 'regime_dsr_funcionario'];

test('migração 035: as quatro tabelas usam funcionarios_visiveis; rollback volta à regra por linha', () => {
  const sql = read('sql/035_leitura_rapida_tabelas.sql'), rb = read('sql/035_rollback.sql');
  assert.match(sql, /raise exception 'Aplique a 029 antes da 035'/);
  for (const t of TABLES) { assert.ok(sql.includes(`'${t}'`), t); assert.ok(rb.includes(`'${t}'`), t); }
  assert.match(sql, /execute format\('drop policy if exists %I on public\.%I', t \|\| '_ler', t\);/);
  assert.match(sql, /'using \(funcionario_id in \(select public\.funcionarios_visiveis\(\)\)\)', t \|\| '_ler', t\);/);
  assert.match(rb, /'using \(exists\(select 1 from public\.funcionarios f where f\.id = funcionario_id '\r?\n\s+'and public\.pode_ver_funcionario\(f\.equipe, f\.gestor_id\)\)\)', t \|\| '_ler', t\);/);
  // As regras de antes (021, 023, 026, 027) são exatamente as que o rollback recria.
  for (const [file, t] of [['021_horario_jornada', 'horarios_jornada'], ['023_padrao_escala', 'padroes_escala'], ['026_ferias', 'ferias'], ['027_regime_dsr_funcionario', 'regime_dsr_funcionario']])
    assert.match(read(`sql/${file}.sql`), new RegExp(`create policy ${t}_ler on public\\.${t} for select to authenticated\\r?\\n  using \\(exists\\(select 1 from public\\.funcionarios f where f\\.id = funcionario_id\\r?\\n    and public\\.pode_ver_funcionario\\(f\\.equipe, f\\.gestor_id\\)\\)\\);`));
  // Marcador de alteração: só para login com perfil ativo, sem dados de funcionário.
  assert.match(sql, /create or replace function public\.ultima_alteracao\(\) returns text\r?\nlanguage sql stable security definer set search_path = ''/);
  assert.match(sql, /select case when public\.meu_perfil\(\) is null then null else/);
  assert.match(sql, /coalesce\(\(select max\(a\.id\) from public\.auditoria a\), 0\)::text/);
  assert.match(sql, /revoke execute on function public\.ultima_alteracao\(\) from public, anon;/);
  assert.match(rb, /drop function if exists public\.ultima_alteracao\(\);/);
  assert.doesNotMatch(rb, /drop function[^;]*funcionarios_visiveis/);   // a 029 continua
  assert.match(read('sql/admin/verificar_migracoes.sql'), /"035_leitura_rapida_tabelas"/);
  assert.match(read('docs/CONFIGURACAO_SUPABASE.md'), /## Migração 035 — leitura mais rápida das tabelas do funcionário/);
});

test('site: a cada minuto só confere o marcador; recarrega tudo quando muda, sem a 035 ou a cada 10 minutos', () => {
  const app = read('js/app.js');
  assert.match(app, /const changeMark=async\(\)=>\{const\{data,error\}=await db\.rpc\('ultima_alteracao'\);if\(error\)throw error;return data\?\?null\};/);
  assert.match(app, /if\(Date\.now\(\)-lastFull>=FULL_RELOAD_MS\|\|lastMark===null\)return refresh\(\);/);
  assert.match(app, /let mark;try\{mark=await changeMark\(\)\}catch\{return refresh\(\)\}\r?\n  if\(mark===null\|\|mark!==lastMark\)return refresh\(\);/);
  assert.match(app, /const FULL_RELOAD_MS=600000;/);
  // O marcador é lido antes dos dados e só vale depois de carregar tudo.
  const r = app.slice(app.indexOf('async function refresh(){'));
  assert.ok(r.indexOf('const mark=await changeMark().catch(()=>null);') < r.indexOf('await Promise.all('));
  assert.match(r, /if\(seq===loadSeq\)\{lastMark=mark;lastFull=Date\.now\(\)\}/);
  assert.match(app, /setInterval\(checkChanges,60000\);\r?\n  document\.addEventListener\('visibilitychange',checkChanges\);/);
  assert.doesNotMatch(app, /setInterval\(\(\)=>\{if\(user&&document\.visibilityState==='visible'\)refresh\(\)\},60000\)/);
});
