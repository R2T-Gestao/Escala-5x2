// Afastamento por doença (sigla AF, migração 040): como as férias, na mesma tabela, com tipo 'doenca'. Informa-se o
// primeiro e o último dia, sem mínimo de dias. Dados fictícios.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { definirFerias, feriasNoDia, feriasCarregadas, validarAfastamento, validarFerias, descreverFerias, ehAfastamento,
  retornoDoAfastamento, afastadoNoDia, deFerias, semDiasDeFerias, indexarFerias } from '../js/ferias.js?v=afastamento';
import { scheduleRows, LABELS } from '../js/xlsx-export.js?v=afastamento';
import { CODE_TONES, periodSummarySheet } from '../js/extracoes.js?v=afastamento';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const rows = [
  { id: 'f1', funcionario_id: 'p1', inicio: '2027-01-05', retorno: '2027-01-25' },                    // férias (sem tipo: antes da 040)
  { id: 'a1', funcionario_id: 'p1', inicio: '2027-02-10', retorno: '2027-02-13', tipo: 'doenca' }      // afastamento de 10 a 12/02
];

test('registro: afastamento guarda o tipo; sem tipo continua férias', () => {
  const idx = indexarFerias(rows);
  assert.deepEqual(idx.get('p1').map(f => f.tipo), ['ferias', 'doenca']);
  definirFerias(rows);
  assert.equal(afastadoNoDia('p1', '2027-02-12'), true);
  assert.equal(afastadoNoDia('p1', '2027-02-13'), false, 'o retorno já não é afastamento');
  assert.equal(afastadoNoDia('p1', '2027-01-10'), false, 'férias não são afastamento');
  assert.equal(deFerias('p1', '2027-02-11'), true, 'nas regras, afastamento vale como férias');
  assert.equal(ehAfastamento(feriasNoDia(feriasCarregadas(), 'p1', '2027-02-10')), true);
});

test('validação: primeiro e último dia, sem mínimo, sem cruzar férias nem outro afastamento', () => {
  const mine = indexarFerias(rows).get('p1');
  assert.equal(retornoDoAfastamento('2027-03-01'), '2027-03-02');
  assert.deepEqual(validarAfastamento('2027-03-01', '2027-03-01', mine), [], 'afastamento de 1 dia');
  assert.match(validarAfastamento('2027-03-02', '2027-03-01', mine)[0], /mesmo dia ou depois do início/);
  assert.match(validarAfastamento('', '2027-03-01', mine)[0], /primeiro e o último dia/);
  assert.match(validarAfastamento('2027-01-20', '2027-01-30', mine)[0], /Já existem férias de 05\/01\/2027 a 24\/01\/2027/);
  assert.match(validarAfastamento('2027-02-12', '2027-02-15', mine)[0], /Já existe afastamento por doença de 10\/02\/2027 a 12\/02\/2027/);
  // Férias que cruzam um afastamento citam o afastamento.
  assert.match(validarFerias('2027-02-01', '2027-02-28', mine).join(' '), /afastamento por doença de 10\/02\/2027/);
});

test('descrição: afastamento com primeiro e último dia; férias com a volta', () => {
  assert.equal(descreverFerias({ inicio: '2027-02-10', retorno: '2027-02-13', tipo: 'doenca' }), 'Afastamento por doença de 10/02/2027 a 12/02/2027 (3 dias)');
  assert.equal(descreverFerias({ inicio: '2027-03-01', retorno: '2027-03-02', tipo: 'doenca' }), 'Afastamento por doença de 01/03/2027 a 01/03/2027 (1 dia)');
  assert.match(descreverFerias({ inicio: '2027-01-05', retorno: '2027-01-25' }), /^Férias de 05\/01\/2027 a 24\/01\/2027 · volta 25\/01\/2027/);
});

test('publicação em lote: tira Trabalho, DSR e FC dos dias de afastamento; feriado e apagar continuam', () => {
  definirFerias(rows);
  const out = semDiasDeFerias([
    { funcionario_id: 'p1', data: '2027-02-10', situacao: 'trabalho' },
    { funcionario_id: 'p1', data: '2027-02-11', situacao: 'folga_feriado' },
    { funcionario_id: 'p1', data: '2027-02-12', situacao: 'feriado' },
    { funcionario_id: 'p1', data: '2027-02-12', situacao: '' },
    { funcionario_id: 'p1', data: '2027-02-15', situacao: 'trabalho' }
  ]);
  assert.deepEqual(out.ignorados.map(x => x.data), ['2027-02-10', '2027-02-11']);
  assert.equal(out.itens.length, 3);
});

test('Gerar escala: AF na grade e no Excel; FC sai como FC (antes saía "undefined")', () => {
  assert.equal(LABELS.C, 'FC');
  const days = ['2027-02-09', '2027-02-10'].map(key => ({ key, inPeriod: true, date: new Date(key + 'T12:00') }));
  const r = scheduleRows({ employees: [{ id: 'p1', nome: 'Pessoa', sexo: 'M' }], days, codes: [['C', 'V']] }, { afastado: (id, k) => k === '2027-02-10' });
  assert.deepEqual(r[1].slice(5, 7), ['FC', 'AF']);
  const gen = read('js/generator-page.js');
  assert.match(gen, /const af = c === 'V' && afastadoNoDia\(e\.id, d\.key\);/);
  assert.match(gen, /\$\{af \? 'AF' : CELL\[c\]\}/);
  assert.match(gen, /scheduleRows\(x\.result, \{ afastado: afastadoNoDia \}\)/);
});

test('extração do ciclo: AF com cor própria e coluna no resumo só quando alguém tem', () => {
  assert.deepEqual(CODE_TONES.AF, ['FCE7F3', '9D174D']);
  const entry = n => ({ e: { name: 'Pessoa', matricula: '1' }, n, cols: { jornada: '8h', entrada: '08:00', inicioAlmoco: '—', almoco: '—', saida: '17:00' } });
  const cycle = { start: new Date(2026, 11, 14), end: new Date(2027, 0, 15) };
  assert.ok(periodSummarySheet({ cycle, entries: [entry({ T: 20, D: 10, FE: 0, F: 0, FC: 0, AF: 3 })] }).columns.some(c => c.header === 'Afastamento (AF)'));
  assert.ok(!periodSummarySheet({ cycle, entries: [entry({ T: 20, D: 10, FE: 0, F: 0, FC: 0, AF: 0 })] }).columns.some(c => /AF/.test(c.header)));
});

test('site: botão Afastamento, janela no modo doença, AF nas visões, filtros e legendas', () => {
  const app = read('js/app.js'), html = read('index.html'), data = read('js/data.js');
  assert.match(html, /<button type="button" id="bSickLeave" class="fixed-days-btn" hidden[^>]*>Afastamento<\/button>/);
  assert.match(app, /\$\('#bSickLeave'\)\.hidden=!S\.vacationsInstalled\|\|!S\.sickInstalled;/);
  assert.match(app, /\$\('#bSickLeave'\)\.onclick=\(\)=>openVacation\('doenca'\);/);
  assert.match(app, /const out=sick\?await saveSickLeave\(id,start,back\):await saveVacation\(id,start,back\);/);
  assert.match(app, /title:'Afastamento por doença',start:'Primeiro dia do afastamento',back:'Último dia do afastamento'/);
  assert.match(app, /if\(c==='V'\)return afastado\(e\.id,d\)\?\{c:'af',t:'AF · Afastamento'/);
  assert.match(app, /\['A','AF · Afastamento por doença','af'\]/);
  assert.match(html, /<span class="lg-af">AF · Afastamento<\/span>/);
  assert.match(html, /<option value="af">Afastamento por doença<\/option>/);
  assert.match(app, /<b class="af">AF<\/b> Afastamento por doença/);
  assert.match(read('css/style.css'), /td\.af, td\.af \.cell-status, \.status-pill\.af/);
  // Sem a 040 (sem a coluna tipo), as férias continuam carregando e o botão fica escondido.
  assert.match(data, /error\?\.code === '42703'.*comTipo: false/);
  assert.match(data, /db\.rpc\('salvar_afastamento', \{ p_funcionario: employeeId, p_inicio: start, p_fim: end \}\)/);
});

test('migração 040: tipo nas férias, mínimo de 20 dias só nas férias, bloqueio com mensagem própria, rollback', () => {
  const sql = read('sql/040_afastamento_doenca.sql'), rb = read('sql/040_rollback.sql');
  assert.match(sql, /add column if not exists tipo text not null default 'ferias'/);
  assert.match(sql, /check \(retorno > inicio and \(tipo <> 'ferias' or retorno - inicio >= 20\)\)/);
  assert.match(sql, /'Funcionário afastado por doença'/);
  assert.match(sql, /create or replace function public\.salvar_afastamento\(p_funcionario uuid, p_inicio date, p_fim date\)/);
  assert.match(sql, /values \(p_funcionario, p_inicio, p_fim \+ 1, 'doenca'\)/);
  assert.match(sql, /j\.data between p_inicio and p_fim and j\.situacao <> 'feriado'/);
  assert.match(rb, /Há afastamento por doença cadastrado/);
  assert.match(read('sql/admin/verificar_migracoes.sql'), /040_afastamento_doenca/);
});
