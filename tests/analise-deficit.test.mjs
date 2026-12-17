// Página Análise, parte 2: necessidade por dia da semana, déficit, gargalos e simulações. Dados fictícios.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calcularComparativo, datasEntre } from '../js/analise-escala.js';
import { calcularDeficit, normalizarNecessidade, temNecessidade, dimensionar, simularContratacao, redistribuir } from '../js/analise-deficit.js';
import { graficoNecessidade, lerNecessidade, gravarNecessidade, CHAVE_NECESSIDADE } from '../js/analise-page.js';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const perto = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, a + ' ≠ ' + b);
const SEMANA = datasEntre(new Date(2027, 0, 4), new Date(2027, 0, 10));
const pessoa = (i, codigos) => ({ id: 'p' + i, nome: 'Pessoa ' + i, gestor: 'Gestor A', dias: Object.fromEntries(SEMANA.map((k, j) => [k, { codigo: codigos[j], horas: 8.4 }])) });
const CINCO_DOIS = ['T', 'T', 'T', 'T', 'T', 'D', 'D'];
const dez = () => calcularComparativo({ pessoas: Array.from({ length: 10 }, (_, i) => pessoa(i, CINCO_DOIS)), datas: SEMANA });

test('necessidade digitada: vazio = sem necessidade; negativo, texto e acima do limite são ignorados; vírgula decimal', () => {
  assert.deepEqual(normalizarNecessidade(['10', '', '-1', 'abc', '2,5', null, 7]), [10, null, null, null, 2.5, null, 7]);
  assert.deepEqual(normalizarNecessidade(null), [null, null, null, null, null, null, null]);
  assert.deepEqual(normalizarNecessidade(['100000']), [null, null, null, null, null, null, null]);
  assert.equal(temNecessidade([null, 0]), true); assert.equal(temNecessidade([null, null]), false);
});

test('déficit, excedente, cobertura, datas abaixo e gargalos (10 pessoas na 5x2, semana cheia)', () => {
  const d = calcularDeficit(dez(), [8, 8, 8, 8, 12, 4, null]), t = d.totais;
  assert.equal(t.deficitDP, 6); assert.equal(t.excedenteDP, 8);
  assert.equal(t.necessidadeDP, 48); assert.equal(t.atendidoDP, 42); perto(t.cobertura, 87.5);
  assert.equal(t.datasAbaixo, 2); assert.equal(t.datasComNecessidade, 6);
  perto(t.deficitHoras, 6 * 8.4);
  assert.equal(d.porDia[4].falta, 2); assert.equal(d.porDia[0].sobra, 2); assert.equal(d.porDia[6].falta, null); assert.equal(d.porDia[6].cobertura, null);
  assert.deepEqual(d.gargalos.map(g => [g.data, g.falta]), [['2027-01-09', 4], ['2027-01-08', 2]]);
});

test('dimensionamento: o maior entre o dia mais descoberto e os dias-pessoa (5 por pessoa nova); horas à parte', () => {
  const dm = dimensionar([0, 0, 0, 0, 2, 4, 0], 8.4);
  assert.deepEqual([dm.porDia, dm.porDiasPessoa, dm.porHoras, dm.pessoas], [4, 2, 2, 4]);
  assert.equal(dimensionar([3, 3, 3, 3, 3, 3, 3]).pessoas, 5);   // 21 dias-pessoa ÷ 5 = 4,2 → 5
  assert.equal(dimensionar([0, 0, 0, 0, 0, 0, 0]).pessoas, 0);
  assert.equal(dimensionar([0.4, 0, 0, 0, 0, 0, 0]).pessoas, 1);
});

test('simulação de contratar: cada pessoa nova nos 5 dias com maior falta', () => {
  const f = [0, 0, 0, 0, 2, 4, 0];
  const quatro = simularContratacao(f, 4);
  assert.equal(quatro.antes, 6); assert.equal(quatro.depois, 0); assert.equal(quatro.novos[5], 4);
  assert.equal(quatro.novos.reduce((a, b) => a + b, 0), 20);
  const um = simularContratacao(f, 1);
  assert.equal(um.depois, 4); assert.deepEqual(um.falta, [0, 0, 0, 0, 1, 3, 0]);
  assert.equal(simularContratacao(f, -3).pessoas, 0); assert.equal(simularContratacao(f, 'x').depois, 6);
});

test('redistribuir folgas: mesmo total de dias-pessoa, sem passar dos disponíveis; dia sem necessidade fica como está', () => {
  const res = dez(), d = calcularDeficit(res, [8, 8, 8, 8, 12, 4, null]), rd = d.redistribuicao;
  assert.equal(rd.antes, 6); perto(rd.depois, 2);   // sexta precisa de 12, mas só há 10 pessoas disponíveis
  perto(rd.linhas.filter(l => !l.mantido).reduce((s, l) => s + l.sugerida, 0), 50);
  assert.ok(rd.linhas.every(l => l.sugerida === null || l.sugerida <= l.disponiveis + 1e-9));
  assert.equal(rd.linhas[6].mantido, true); assert.equal(rd.linhas[6].sugerida, 0);
  // Necessidade maior que o quadro: tudo é reduzido na mesma proporção.
  const r2 = calcularDeficit(res, [20, 20, 20, 20, 20, 20, null]).redistribuicao;
  perto(r2.linhas[0].sugerida, 50 / 6); perto(r2.linhas.slice(0, 6).reduce((s, l) => s + l.sugerida, 0), 50);
  // Férias reduzem os disponíveis do dia.
  const ferias = calcularComparativo({ pessoas: [pessoa(1, ['F', 'T', 'T', 'T', 'T', 'D', 'D']), pessoa(2, CINCO_DOIS)], datas: SEMANA });
  assert.equal(ferias.cobertura[0].mediaDisp, 1); assert.equal(ferias.cobertura[1].mediaDisp, 2);
  assert.equal(redistribuir(calcularDeficit(ferias, [2, 2, 2, 2, 2, 2, 2]).porDia).linhas[0].sugerida <= 1, true);
});

test('necessidade guardada só no navegador, por login e por filtro de gestor; dado corrompido não quebra', () => {
  const m = new Map(), arm = { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
  assert.equal(gravarNecessidade(arm, 'u1', '*', [10, 10, 10, 10, 10, 4, null]), true);
  gravarNecessidade(arm, 'u1', 'Gestor A', [5, '', '', '', '', '', '']);
  gravarNecessidade(arm, 'u2', '*', [1, 1, 1, 1, 1, 1, 1]);
  assert.deepEqual(lerNecessidade(arm, 'u1', '*'), [10, 10, 10, 10, 10, 4, null]);
  assert.deepEqual(lerNecessidade(arm, 'u1', 'Gestor A'), [5, null, null, null, null, null, null]);
  assert.deepEqual(lerNecessidade(arm, 'u2', '*'), [1, 1, 1, 1, 1, 1, 1]);
  assert.deepEqual(lerNecessidade(arm, 'u3', '*'), [null, null, null, null, null, null, null]);
  gravarNecessidade(arm, 'u1', 'Gestor A', ['', '', '', '', '', '', '']);
  assert.equal(JSON.parse(m.get(CHAVE_NECESSIDADE)).u1['Gestor A'], undefined);
  m.set(CHAVE_NECESSIDADE, '{quebrado');
  assert.deepEqual(lerNecessidade(arm, 'u1', '*'), [null, null, null, null, null, null, null]);
  assert.equal(gravarNecessidade(arm, 'u1', '*', [3]), true);
  assert.deepEqual(lerNecessidade(arm, 'u1', '*'), [3, null, null, null, null, null, null]);
  const cheio = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } };
  assert.equal(gravarNecessidade(cheio, 'u1', '*', [1]), false);
});

test('gráfico da necessidade: traço da necessidade, falta destacada, rótulo acessível e sem estilo em linha', () => {
  const svg = graficoNecessidade({ titulo: 'Nec <x>', categorias: ['Seg', 'Dom'], valores: [10, 0], metas: [12, null] });
  assert.match(svg, /aria-label="Nec &lt;x&gt;\. Seg: 5x2 10,0, necessidade 12,0; Dom: 5x2 0,0"/);
  assert.equal((svg.match(/class="an-meta"/g) || []).length, 1);
  assert.match(svg, /class="an-ax an-falta"[^>]*>nec\. 12</);
  assert.match(svg, />—</); assert.match(svg, /faltam 2,0/);
  assert.doesNotMatch(svg, /style=/);
});

test('página: seção de necessidade, simulações sem gravar nada e planilha com déficit, gargalos e simulações', () => {
  const html = read('index.html'), app = read('js/app.js'), page = read('js/analise-page.js'), calc = read('js/analise-deficit.js');
  for (const id of ['anNec', 'anNecRef', 'anNecCopia', 'anNecLimpar', 'anDeficit', 'anSim', 'anContratar', 'anSimContratacao', 'anSimRedistribuir', 'anDimensionamento', 'anNecEscopo']) assert.match(html, new RegExp('id="' + id + '"'));
  assert.match(html, /Fica salvo só neste navegador/);
  assert.match(html, /Não geram nem publicam escala/);
  assert.match(app, /usuario:\(\)=>user\?\.id\|\|''/);
  for (const src of [page, calc]) {
    assert.doesNotMatch(src, /\b(rpc|saveJourney|saveScheduleBatch|\.insert\(|\.update\(|\.delete\(|\.upsert\()/);
    assert.doesNotMatch(src, /style="/);
  }
  assert.doesNotMatch(calc, /localStorage|document\./);
  for (const n of ['Déficit por dia', 'Gargalos', 'Simulações']) assert.match(page, new RegExp("name: '" + n + "'"));
  assert.match(html, /app\.js\?v=deficit/); assert.match(app, /analise-page\.js\?v=deficit/);
});

test('data em que ninguém tem lançamento é "sem dados": fica fora do déficit, das médias e dos gargalos', () => {
  const vazio = ['T', 'T', 'T', 'T', '', 'D', 'D'], parcial = ['T', 'T', 'T', 'T', 'T', 'D', ''];
  const res = calcularComparativo({ pessoas: [pessoa(1, vazio), pessoa(2, vazio.map((c, i) => (i === 6 ? '' : c)))], datas: SEMANA });
  const d = calcularDeficit(res, [2, 2, 2, 2, 2, null, 2]);
  assert.equal(d.porDia[4].datas, 0); assert.equal(d.porDia[4].semDados, 1); assert.equal(d.porDia[4].falta, null);
  assert.equal(d.totais.datasSemDados, 1);
  assert.ok(!d.gargalos.some(g => g.data === '2027-01-08'));
  // Domingo: uma pessoa com DSR e outra sem lançamento → entra (0 trabalhando) e fica marcado no gargalo.
  assert.equal(d.porDia[6].datas, 1);
  const dom = d.gargalos.find(g => g.data === '2027-01-10');
  assert.equal(dom.falta, 2); assert.equal(dom.semLancamento, 1);
  // Uma pessoa sem lançamento num dia em que a outra trabalha: a data conta normalmente.
  const r2 = calcularComparativo({ pessoas: [pessoa(1, parcial), pessoa(2, CINCO_DOIS)], datas: SEMANA });
  assert.equal(calcularDeficit(r2, [1, 1, 1, 1, 1, 1, 1]).porDia[6].datas, 1);
});
