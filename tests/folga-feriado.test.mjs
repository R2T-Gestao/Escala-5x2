// Folga por trabalhar no feriado (sigla FC, situação 'folga_feriado', migração 039). Quem trabalha (T) num feriado
// ganha uma folga a mais no mesmo ciclo, que não é DSR: a semana continua precisando de 2 DSR. Dados fictícios.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setDsrPolicy } from '../js/schedule-policy.js?v=ciclo-14';
import { setCompanyHolidays } from '../js/holidays.js?v=20261205-1';
import { generateSchedule, validateSchedule, toJourneyItems, SITUACAO, isWork } from '../js/scheduler.js?v=folga-feriado';
import { validateWeeklyDsrWork, weeklyRestRestrictions, weeklyDsr } from '../js/monthly-dsr.js?v=folga-feriado';
import { CODE_TONES, periodSummarySheet } from '../js/extracoes.js?v=folga-feriado';
import { summarizeEmployeeMonth } from '../js/monthly-summary.js?v=folga-feriado';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const date = (y, m, d) => new Date(y, m - 1, d);
const k = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const emp = { id: 'p1', name: 'Pessoa Teste', nome: 'Pessoa Teste', sexo: 'M', sex: 'M' };
const politica = fn => () => { setDsrPolicy({}); setCompanyHolidays([]); try { fn(); } finally { setDsrPolicy({}); } };

test('FC é descanso, não é trabalho nem DSR, e grava como folga_feriado', () => {
  assert.equal(isWork('C'), false);
  assert.equal(SITUACAO.C, 'folga_feriado');
});

test('gerador: a FC já lançada fica no dia, não é publicada de novo e a semana continua com 2 DSR', politica(() => {
  // Semana de 04 a 10/01/2027, sem feriado: FC na terça 05/01.
  const fixed = (id, key) => key === '2027-01-05' ? 'C' : null;
  const r = generateSchedule({ employees: [emp], start: date(2027, 1, 4), end: date(2027, 1, 10), ops: '1111111', fixed });
  const row = r.codes[0], fc = r.days.findIndex(d => d.key === '2027-01-05');
  assert.equal(row[fc], 'C');
  assert.equal(row.filter(c => c === 'F').length, 2, 'a FC não substitui nenhum dos 2 DSR');
  assert.equal(row.filter(isWork).length, 4);
  assert.ok(!toJourneyItems(r).some(x => x.data === '2027-01-05'), 'a FC não volta no lote de publicação');
  // Só a FC e 1 DSR na semana: erro de DSR (FC não conta como DSR).
  const codes = [row.map((c, i) => i === fc ? 'C' : c === 'F' && row.indexOf('F') === i ? 'T' : c)];
  const v = validateSchedule({ employees: [emp], days: r.days, codes });
  assert.ok(v.issues[0].some(x => x.level === 'erro' && /1 DSR \(mínimo 2/.test(x.text)), JSON.stringify(v.issues[0]));
}));

test('regras da semana: o dia da FC não fica disponível para DSR', politica(() => {
  // Semana de 04 a 10/01/2027: FC na segunda e trabalho de terça a quinta. Lançar trabalho na sexta deixaria só
  // sábado e domingo; com trabalho também no sábado, só sobra 1 dia para 2 DSR: bloqueado.
  const rec = { '2027-01-04': 'C', '2027-01-05': 'T', '2027-01-06': 'T', '2027-01-07': 'T', '2027-01-08': 'T' };
  const statusAt = (id, d) => rec[k(d)] || '';
  const isWorking = (id, d) => rec[k(d)] === 'T';
  assert.equal(validateWeeklyDsrWork(emp, date(2027, 1, 8), isWorking, statusAt), '');
  assert.match(validateWeeklyDsrWork(emp, date(2027, 1, 9), isWorking, statusAt), /precisa de 2 DSR/);
  // Sábado e domingo livres são os únicos que sobram: viram descanso obrigatório (DSR automático).
  assert.equal(weeklyRestRestrictions(emp, date(2027, 1, 9), statusAt).length, 1);
  // A FC não entra na contagem de DSR da semana.
  rec['2027-01-09'] = 'F'; rec['2027-01-10'] = 'F';
  assert.equal(weeklyDsr(emp, date(2027, 1, 4), statusAt, () => []).granted, 2);
}));

test('resumo do mês e extração contam a FC à parte, com sigla e cor próprias', () => {
  const dates = [date(2027, 1, 4), date(2027, 1, 5)], rec = { '2027-01-04': 'C', '2027-01-05': 'T' };
  const s = summarizeEmployeeMonth(emp, dates, (id, d) => rec[k(d)] || '', () => []);
  assert.equal(s.fc, 1); assert.equal(s.off, 0); assert.equal(s.worked, 1); assert.equal(s.notWorked, 1);
  assert.deepEqual(CODE_TONES.FC, ['CFF1F5', '0D5E6B']);
  const entry = (n) => ({ e: { name: 'Pessoa', matricula: '1' }, n, cols: { jornada: '8h', entrada: '08:00', inicioAlmoco: '—', almoco: '—', saida: '17:00' } });
  const cycle = { start: date(2026, 12, 14), end: date(2027, 1, 15) };
  const com = periodSummarySheet({ cycle, entries: [entry({ T: 20, D: 10, FE: 1, F: 0, FC: 1 })] });
  assert.ok(com.columns.some(c => c.header === 'Folga de feriado (FC)'));
  const sem = periodSummarySheet({ cycle, entries: [entry({ T: 20, D: 10, FE: 1, F: 0, FC: 0 })] });
  assert.ok(!sem.columns.some(c => /FC/.test(c.header)), 'sem FC no período, sem a coluna');
});

test('site: FC na janela do dia com saldo do ciclo, legenda, filtros e gravação como folga_feriado', () => {
  const app = read('js/app.js'), html = read('index.html');
  assert.match(app, /folga_feriado:'C'\}\)\[r\.situacao\]/);
  assert.match(app, /C:'folga_feriado'\}\)\[v\]/);
  assert.match(app, /const FC_OPTION=\['C','FC','Folga FC'/);
  // Saldo no ciclo da escala (cycleFor): FC já lançadas contra feriados trabalhados.
  assert.match(app, /function fcSaldo\(e,d\)\{\r?\n\s+const c=cycleFor\(d\)/);
  assert.match(app, /if\(s==='C'\)fc\+\+;else if\(s==='T'&&holidayOf\(e,x\)\)trab\+\+/);
  // Não vai em feriado e não tira da semana os dias dos 2 DSR.
  assert.match(app, /if\(holidayOf\(e,d\)\)return 'A folga de feriado \(FC\) não vai em dia de feriado/);
  assert.match(app, /validateWeeklyDsrWork\(e,d,W,st\)\|\|validateCycleDsrWork\(e,d,W,st\)\|\|'';/);
  // Tirar o trabalho do feriado de que a FC depende: bloqueado na janela e no lote.
  assert.match(app, /const message=fcDepende\(e,date,v\)/);
  assert.match(app, /if\(fcDepende\(e,date,v\)\)return 'a folga de feriado \(FC\) do ciclo depende deste feriado trabalhado'/);
  assert.match(app, /fc:'FC',af:'AF',z:''\}/);
  assert.match(html, /<span class="lg-fc">FC · Folga de feriado<\/span>/);
  assert.match(html, /<option value="fc">Folga de feriado \(FC\)<\/option>/);
  assert.match(html, /<kbd>C<\/kbd> Folga FC/);
  assert.match(read('css/style.css'), /td\.fc, td\.fc \.cell-status, \.status-pill\.fc/);
});

test('gerador, Padrão e Escala fixa mantêm a FC já lançada', () => {
  assert.match(read('js/generator-page.js'), /G\.rec\[id\]\?\.\[key\] === 'C' \? 'C'/);
  assert.match(read('js/padrao-escala.js'), /const kept = gravado === 'V' \|\| gravado === 'C' \? gravado/);
  for (const f of ['js/generator-page.js', 'js/escala-fixa.js', 'js/padrao-page.js'])
    assert.match(read(f), /const REC = \{ trabalho: 'T', folga: 'F', feriado: 'H', folga_feriado: 'C' \};/, f);
});

test('migração 039: situação nova, regra adiada no ciclo, férias e rollback', () => {
  const sql = read('sql/039_folga_feriado.sql'), rb = read('sql/039_rollback.sql');
  assert.match(sql, /check \(situacao in \('trabalho','folga','feriado','folga_feriado'\)\)/);
  assert.match(sql, /create constraint trigger validar_folga_feriado\s+after insert or update of situacao, data, funcionario_id or delete on public\.jornadas\s+deferrable initially deferred/);
  assert.match(sql, /if v_fc > v_trab then/);
  assert.match(sql, /public\.eh_feriado_funcionario\(v_func, data\)/);
  assert.match(sql, /inicio := date '2026-12-14'; fim := date '2027-01-15';/);
  assert.match(sql, /\('trabalho', 'folga', 'folga_feriado'\)/);
  assert.match(sql, /when 2 then e->>'situacao' in \('feriado','folga_feriado'\)/);
  assert.match(rb, /Há folga de feriado \(FC\) lançada/);
  assert.match(read('sql/admin/verificar_migracoes.sql'), /039_folga_feriado/);
});
