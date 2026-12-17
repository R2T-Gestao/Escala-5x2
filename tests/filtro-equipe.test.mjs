// Filtro "Equipe" (equipe da escala, migração 041): aparece só quando algum funcionário mostrado tem equipe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cycleScheduleSheet } from '../js/extracoes.js?v=filtro-equipe';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const app = read('js/app.js'), html = read('index.html');

test('filtro Equipe: escondido até alguém ter equipe; some e limpa a seleção quando ninguém dos outros filtros tem', () => {
  assert.match(html, /<div class="manager-filter" id="teamFilter" hidden><details><summary><span class="mf-title">Equipe:<\/span> <b id="tfLabel">Todas<\/b><\/summary><div id="tfList" class="mf-list" role="group" aria-label="Filtrar por equipe da escala"><\/div><\/details><\/div><div class="manager-filter" id="cityFilter">/);
  assert.match(app, /t:e=>!teamFilter\.size\|\|teamFilter\.has\(e\.equipe_escala\|\|''\),/);
  assert.match(app, /team:\{set:\(\)=>teamFilter,facet:'t',field:'equipe_escala',box:'#teamFilter',list:'#tfList',label:'#tfLabel',none:'Sem equipe',many:'equipes',optional:true\}/);
  assert.match(app, /if\(f\.optional\)\{const has=base\.some\(e=>e\[f\.field\]\);\$\(f\.box\)\.hidden=!has;if\(!has\)\{set\.clear\(\);return\}\}/);
  // Renderizado antes das contas e das outras listas.
  assert.match(app, /function renderView\(\)\{\r?\n\s+analysisCache=new Map\(\);\r?\n[^\n]*\r?\n\s+renderScopeFilter\('team'\);/);
  assert.match(app, /teamFilter\.clear\(\);/);
  assert.match(app, /if\(teamFilter\.size\)parts\.push\('Equipes: '\+listed\(teamFilter,v=>v\|\|'Sem equipe'\)\);/);
  // O filtro não depende de gestor: vale para quem tiver equipe cadastrada.
  assert.doesNotMatch(app.slice(app.indexOf('team:{'), app.indexOf('function renderScopeFilter')), /gestor/i);
});

test('extração do ciclo: coluna Equipe só quando alguém tem equipe', () => {
  const cycle = { start: new Date(2026, 11, 14), end: new Date(2027, 0, 15) };
  const base = { cycle, codeAt: () => 'T', dsrOf: () => ({ granted: 10, label: '2/semana', missing: 0 }) };
  const com = cycleScheduleSheet({ ...base, employees: [{ name: 'Pessoa A', equipe_escala: 'Equipe 1' }, { name: 'Pessoa B' }] });
  const i = com.columns.findIndex(c => c.header === 'Equipe');
  assert.equal(com.columns[i - 1].header, 'Setor');
  assert.deepEqual(com.rows.map(r => r[i]), ['Equipe 1', '']);
  const sem = cycleScheduleSheet({ ...base, employees: [{ name: 'Pessoa A' }] });
  assert.ok(!sem.columns.some(c => c.header === 'Equipe'));
});

test('migração 041, rollback, modelo de cadastro e verificação', () => {
  const sql = read('sql/041_equipe_escala.sql');
  assert.match(sql, /alter table public\.funcionarios add column if not exists equipe_escala text;/);
  assert.match(sql, /check \(equipe_escala is null or length\(btrim\(equipe_escala\)\) between 1 and 40\)/);
  assert.match(read('sql/041_rollback.sql'), /drop column if exists equipe_escala/);
  const tpl = read('sql/admin/definir_equipe_escala.sql');
  assert.match(tpl, /ATENÇÃO \(repositório público\)/);
  assert.match(tpl, /\('000001', 'Equipe 1'\)/);
  assert.match(read('sql/admin/verificar_migracoes.sql'), /as "041_equipe_escala"[,;]/);
});
