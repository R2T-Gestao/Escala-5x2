// Login de consulta por gestor (038): login separado do login do gestor, com o acesso da diretoria, mas só os
// funcionários dos gestores ligados a ele.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('site: gestor_consulta tem as restrições da diretoria (só Escalas, Tabela e Semanal, sem filtro de DSR) e extrai', () => {
  const app = read('js/app.js');
  assert.match(app, /const soConsulta=\(\)=>role==='diretoria'\|\|role==='gestor_consulta';/);
  assert.doesNotMatch(app, /isDiretoria/);
  assert.match(app, /const canExtract=\(\)=>\[[^\]]*'gestor_consulta'[^\]]*\]\.includes\(role\);/);
  // Não lança, não gera, não fixa dias, não edita jornada nem padrão, não cadastra.
  for (const fn of ['canLaunch', 'canGenerate']) {
    const list = app.match(new RegExp(`const ${fn}=\\(\\)=>(\\[[^\\]]*\\])\\.includes\\(role\\)`))[1];
    assert.ok(!list.includes('gestor_consulta'), fn);
  }
  for (const [file, fn] of [['js/escala-fixa.js', 'canFixDays'], ['js/jornada-page.js', 'canEditHours'], ['js/padrao-page.js', 'canEditPattern']])
    assert.ok(!read(file).match(new RegExp(`export const ${fn} = role => (\\[[^\\]]*\\])`))[1].includes('gestor_consulta'), fn);
  // Vê só os gestores ligados: sem o filtro Gestores (é da diretoria, do gerente e do geral).
  assert.ok(!app.match(/const canFilterManagers=\(\)=>\(([^)]*)\)/)[1].includes('gestor_consulta'));
  assert.match(app, /const perfilLabel=p=>[^;]*p==='gestor_consulta'\?'gestor \(consulta\)'/);
  assert.equal((app.match(/\$\('#user'\)\.textContent=`\$\{p\.nome\} · \$\{perfilLabel\(p\.perfil\)\}`;/g) || []).length, 2);
  // A tag do app.js mudou desde antes da 038 (cada funcionalidade nova troca de novo).
  assert.match(read('index.html'), /js\/app\.js\?v=[\w-]+/);
  assert.doesNotMatch(read('index.html'), /js\/app\.js\?v=jornada-cidade/);
});

test('banco (038): gestor_consulta lê como o gestor e não grava; rollback, script de login, verificação e documentação', () => {
  const sql = read('sql/038_login_gestor_consulta.sql'), rb = read('sql/038_rollback.sql');
  assert.match(sql, /check \(perfil in \('administrador','gestor','visualizacao','funcionario','geral','gerente','diretoria','gestor_consulta'\)\)/);
  // Login separado: tabela própria de vínculos; não mexe em meu_gestor nem em gestores.usuario_id.
  assert.match(sql, /create table if not exists public\.logins_consulta_gestor \(/);
  assert.match(sql, /unique \(usuario_id, gestor_id\)/);
  assert.match(sql, /revoke all on public\.logins_consulta_gestor from public, anon, authenticated;/);
  assert.doesNotMatch(sql, /function public\.meu_gestor/);
  assert.doesNotMatch(sql, /update public\.gestores/);
  assert.match(sql, /when 'gestor' then public\.acessa_gestor\(p_gestor\)\r?\n\s+when 'gestor_consulta' then public\.consulta_ve_gestor\(p_gestor\)/);
  assert.equal((sql.match(/p\.perfil in \('geral','gestor','gerente','diretoria','gestor_consulta'\)/g) || []).length, 2);
  // Não mexe nas funções que gravam.
  assert.doesNotMatch(sql, /pode_gerir_funcionario\(p_equipe text/);
  assert.match(rb, /Há login com perfil gestor_consulta\. Troque o perfil desses logins antes de desfazer a 038\./);
  assert.doesNotMatch(rb.slice(rb.indexOf('alter table')), /'gestor_consulta'/);
  const adm = read('sql/admin/criar_login_gestor_consulta.sql');
  assert.match(adm, /ATENÇÃO \(repositório público\)/);
  assert.match(adm, /Rode antes a migração sql\/038_login_gestor_consulta\.sql/);
  assert.match(adm, /\('pessoa@empresa\.com\.br', 'NOME DO GESTOR'\)/);
  assert.match(adm, /NÃO mexe no login \(e-mail\) do gestor/);
  assert.match(adm, /when coalesce\(a\.perfil_anterior, 'gestor_consulta'\) not in \('gestor_consulta', 'diretoria'\) then 'Protegido'/);
  assert.match(adm, /when a\.login_de_gestor and a\.perfil_anterior is distinct from 'gestor_consulta' then 'Protegido: é o login de um gestor'/);
  assert.doesNotMatch(adm, /update public\.gestores|delete from public\.perfil_equipes/);
  const t = read('tests/login_gestor_consulta.sql');
  for (const m of ['Falha: gestor_consulta deveria ler só o gestor ligado', 'Falha: gestor_consulta lançou escala',
    'Falha: gestor_consulta publicou escala', 'Falha: gestor_consulta cadastrou funcionário',
    'Falha: gestor_consulta gravou direto em jornadas', 'Falha: login do gestor mudou', 'Falha: gestor_consulta deveria ver os dois gestores ligados',
    'Falha: gestor_consulta viu gestor desativado', 'Falha: gestor_consulta leu logins_consulta_gestor'])
    assert.ok(t.includes(m), m);
  assert.match(read('sql/admin/verificar_migracoes.sql'), /as "038_login_gestor_consulta"[,;]/);
  assert.match(read('docs/LOGINS_E_GRUPOS.md'), /## Login de consulta por gestor/);
  assert.match(read('docs/CONFIGURACAO_SUPABASE.md'), /## Migração 038 — login de consulta por gestor/);
});
