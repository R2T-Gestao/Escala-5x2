// Segurança, fase 2: revisão de permissões (042), matriz de perfis e validação do banco de verdade.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('042: auditoria imutável, objetos novos fechados por padrão e rollback', () => {
  const sql = read('sql/042_revisao_permissoes.sql');
  assert.match(sql, /create trigger auditoria_sem_alteracao before update or delete on public\.auditoria/);
  assert.match(sql, /create trigger auditoria_sem_truncate before truncate on public\.auditoria/);
  assert.match(sql, /current_setting\('auditoria\.retencao', true\)/);
  assert.match(sql, /alter default privileges in schema public revoke all on tables from anon, authenticated;/);
  assert.match(sql, /alter default privileges in schema public revoke execute on functions from public, anon, authenticated;/);
  assert.match(sql, /revoke execute on function public\.normalizar_municipio\(text\) from public, anon;/);
  // Não mexe em dados nem nas funções do site.
  assert.doesNotMatch(sql, /\b(insert into|delete from|update public\.)/i);
  const rb = read('sql/042_rollback.sql');
  for (const t of ['auditoria_sem_alteracao', 'auditoria_sem_truncate']) assert.match(rb, new RegExp(`drop trigger if exists ${t} on public\\.auditoria`));
  assert.match(read('sql/admin/verificar_migracoes.sql'), /as "042_revisao_permissoes"[,;]/);
});

test('matriz de permissões no banco: todos os perfis, gravação pelas funções e direta, leitura e anônimo', () => {
  const sql = read('tests/permissoes_perfis.sql');
  for (const p of ['geral', 'administrador', 'gestor', 'gerente', 'diretoria', 'gestor_consulta', 'visualizacao', 'funcionario', 'sem perfil', 'bloqueado', 'anonimo'])
    assert.ok(sql.includes(`pg_temp.tentar('${p}')`), p);
  for (const f of ['salvar_jornada', 'salvar_escala_lote', 'salvar_ferias', 'salvar_afastamento', 'remover_ferias', 'salvar_horario_jornada',
    'remover_horario_jornada', 'salvar_padrao_escala', 'definir_regime_dsr', 'definir_gestor', 'salvar_funcionario', 'importar_funcionarios'])
    assert.ok(sql.includes(`public.${f}(`), f);
  assert.match(sql, /update public\.perfis set perfil = 'geral' where id = auth\.uid\(\)/);
  assert.match(sql, /raise exception 'gravou sem permissão: %'/);
  assert.match(sql, /^rollback;$/m);
});

test('validar_permissoes.sql só lê e cobre as verificações principais', () => {
  const sql = read('sql/admin/validar_permissoes.sql');
  assert.doesNotMatch(sql.replace(/--.*$/gm, '').replace(/'[^']*'/g, "''"), /\b(insert|update|delete|alter|drop|truncate|grant|revoke)\b/i);
  for (const v of ['Tabelas sem RLS', 'privilégio para anon', 'authenticated pode gravar direto', 'using true', 'SECURITY DEFINER sem search_path',
    'executáveis por anon', 'Auditoria imutável', 'Buckets públicos', 'Gestor consulta sem gestor ligado', 'Contas bloqueadas'])
    assert.ok(sql.includes(v), v);
});

test('documentação: matriz, 042 e configurações do painel do Supabase', () => {
  const m = read('docs/MATRIZ_PERMISSOES.md');
  for (const p of ['geral', 'administrador', 'gestor', 'gerente', 'diretoria', 'gestor_consulta']) assert.ok(m.includes(p), p);
  assert.match(m, /Alterar ou apagar a auditoria \| ❌ \(ninguém\)/);
  const c = read('docs/CONFIGURACAO_SUPABASE.md');
  assert.match(c, /## Migração 042 — revisão de permissões/);
  assert.match(c, /Allow new users to sign up: desligado/);
  assert.match(c, /\*\*Time-box\*\*.*\| Pro \|/);
});
