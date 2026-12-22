// Migração 046: login com data (perfis.editar_a_partir_de) só altera a partir dela.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { definirLimiteEdicao, limiteEdicao, diaBloqueado, textoLimite, semDiasBloqueados, avisoBloqueados, dataBR } from '../js/limite-edicao.js';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('limite de edição: sem data não bloqueia nada', () => {
  definirLimiteEdicao(null);
  assert.equal(limiteEdicao(), null);
  assert.equal(diaBloqueado('2020-01-01'), false);
  assert.equal(textoLimite(), '');
  const itens = [{ data: '2020-01-01' }];
  assert.deepEqual(semDiasBloqueados(itens), { itens, bloqueados: 0 });
  assert.equal(avisoBloqueados(3), '');
  definirLimiteEdicao('lixo');
  assert.equal(limiteEdicao(), null);
});

test('limite de edição: com data, só os dias anteriores ficam bloqueados', () => {
  definirLimiteEdicao('2027-01-11');
  assert.equal(diaBloqueado('2027-01-10'), true);
  assert.equal(diaBloqueado('2027-01-11'), false);
  assert.equal(diaBloqueado('2027-02-01'), false);
  assert.equal(dataBR('2027-01-11'), '11/01/2027');
  assert.match(textoLimite(), /a partir de 11\/01\/2027/);
  const r = semDiasBloqueados([{ data: '2027-01-09' }, { data: '2027-01-11' }, { data: '2027-01-10' }, { data: '2027-01-12' }]);
  assert.deepEqual(r.itens.map(x => x.data), ['2027-01-11', '2027-01-12']);
  assert.equal(r.bloqueados, 2);
  assert.match(avisoBloqueados(1), /1 lançamento antes de 11\/01\/2027 ficou de fora/);
  assert.match(avisoBloqueados(2), /2 lançamentos antes de 11\/01\/2027 ficaram de fora/);
  assert.equal(avisoBloqueados(0), '');
  definirLimiteEdicao(null);
});

test('046: gatilhos nas tabelas, funções fechadas para a API e rollback', () => {
  const sql = read('sql/046_edicao_a_partir_de.sql'), rb = read('sql/046_rollback.sql');
  assert.match(sql, /add column if not exists editar_a_partir_de date/);
  for (const [trg, tab] of [['limite_edicao_jornada', 'jornadas'], ['limite_edicao_ferias', 'ferias'], ['limite_edicao_horario', 'horarios_jornada']]) {
    assert.match(sql, new RegExp(`create trigger ${trg} before insert or update or delete on public\\.${tab}`));
    assert.match(rb, new RegExp(`drop trigger if exists ${trg} on public\\.${tab}`));
  }
  // Só perfil ativo; sem login (SQL Editor) não há limite.
  assert.match(sql, /where p\.id = auth\.uid\(\) and p\.ativo/);
  for (const fn of sql.match(/create or replace function public\.\w+\([^)]*\)[^$]*/g)) assert.match(fn, /security definer set search_path = ''/);
  assert.match(sql, /revoke execute on function public\.minha_data_edicao\(\)[\s\S]*from public, anon, authenticated;/);
  // Mensagem passa direto na tela (23514, como as outras regras do banco).
  assert.match(sql, /só altera a partir de %[^']*' *,[\s\S]*?errcode = '23514'/);
  assert.match(rb, /drop column if exists editar_a_partir_de/);
  assert.match(read('sql/admin/verificar_migracoes.sql'), /as "046_edicao_a_partir_de";/);
});

test('046: modelo de administração sem dados reais', () => {
  const adm = read('sql/admin/limitar_edicao_por_data.sql');
  assert.match(adm, /^-- ATENÇÃO \(repositório público\): copie este modelo para sql\/admin\/privado\//);
  const emails = adm.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) || [];
  assert.ok(emails.length > 0 && emails.every(e => /@empresa\.com\.br$/.test(e)), emails.join(', '));
  assert.match(adm, /'admin:limitar_edicao_por_data'/);
});

test('046 no site: lê a data do perfil, trava os dias e tira dos lotes', () => {
  const app = read('js/app.js'), data = read('js/data.js');
  assert.match(data, /db\.from\('perfis'\)\.select\('\*'\)/);
  assert.match(data, /const \{ itens: liberados, bloqueados \} = semDiasBloqueados\(items\);/);
  assert.equal((app.match(/definirLimiteEdicao\(p\.editar_a_partir_de\)/g) || []).length, 2);
  assert.match(app, /async function setSt\(id,ds,v\)\{\r?\n  if\(!canLaunch\(\)\)return;\r?\n  if\(diaBloqueado\(ds\)\)\{toast\(textoLimite\(\)\);return\}/);
  assert.match(app, /can=canLaunchOn\(key\(d\)\)/);
  assert.match(app, /if\(diaBloqueado\(\$\('#dB'\)\.dataset\.d\)\)\{toast\(textoLimite\(\)\);return\}/);
  assert.match(app, /canLaunchOn\(f\.inicio\)\?'<button type="button" class="clear-filters" data-vac-del=/);
  assert.match(read('js/jornada-page.js'), /diaBloqueado\(desde\)/);
  for (const f of ['js/generator-page.js', 'js/padrao-page.js', 'js/escala-fixa.js']) assert.match(read(f), /avisoBloqueados\(/, f);
});
