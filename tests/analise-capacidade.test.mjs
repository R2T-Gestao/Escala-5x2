// Página Análise: capacidade operacional 6x1 × 5x2 pela quantidade de funcionários (simulação matemática, sem escala),
// com as regras do modelo de dimensionamento (jornada semanal, 52/12 semanas, FTE, teto por tamanho de equipe).
// Nomes, gestores e matrículas fictícios.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calcularCapacidade, consolidar, unidadesOperacionais, funcionariosUnicos, linhasComparativo, linhasDeficit, resumo, paraHoras, normalizarPremissas, unidade, teto, pesoMedio, pesoDe, funcaoDe, funcoesComPeso,
  horasTexto, num, pct, qtd, comSinal, formatar, PREMISSAS_PADRAO, SEMANAS_MES, CENARIOS_5X2, TAMANHOS } from '../js/analise-capacidade.js';
import { graficoBarras, graficoPerda, graficoColunas, graficoGrupos, linhaGrupo, cabGrupos } from '../js/analise-page.js';
import { quebrar, escalaEixo } from '../js/analise-graficos.js';
import { lerPesos, salvarPesos, mesmosPesos, limparPesos } from '../js/analise-pesos.js';
import { montarPptx, quadroPessoal } from '../js/analise-pptx.js';
import { filtrarFuncionarios, CAMPOS } from '../js/filtros-funcionarios.js';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const perto = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, a + ' ≠ ' + b);
const prem = (jornada6, jornada5, tamanho = 1) => ({ jornada6, jornada5, tamanho });

test('premissas do modelo: 44h × 42h, individual, 52/12 semanas; cenários 42h e 40h; tamanhos 1, 2 e 3', () => {
  assert.deepEqual(PREMISSAS_PADRAO, { jornada6: 44, jornada5: 42, tamanho: 1 });
  perto(SEMANAS_MES, 52 / 12);
  assert.deepEqual(CENARIOS_5X2.map(c => c.horas), [42, 40]);
  assert.deepEqual(Object.keys(TAMANHOS), ['1', '2', '3']);
  assert.deepEqual(['44', '42,5', ' 40 ', '80', '1'].map(paraHoras), [44, 42.5, 40, 80, 1]);
  assert.deepEqual(['', 'abc', '0', '81', null, '-4'].map(paraHoras), [null, null, null, null, null, null]);
  assert.deepEqual(normalizarPremissas({ jornada6: 0, jornada5: 200, tamanho: 4 }), PREMISSAS_PADRAO);
  assert.deepEqual(normalizarPremissas({ jornada6: 44, jornada5: 40, tamanho: 3 }), { jornada6: 44, jornada5: 40, tamanho: 3 });
  assert.deepEqual([teto(4.0000000001), teto(4.2), teto(-3), teto(0)], [4, 5, 0, 0]);
});

test('exemplo do modelo: 145 pessoas, 44h na 6x1 e 40h na 5x2 (final)', () => {
  const r = calcularCapacidade(145, prem(44, 40));
  assert.deepEqual([r.s6.horasSemana, r.s5.horasSemana, r.deficitSemana], [6380, 5800, 580]);
  assert.deepEqual([num(r.s6.horasMes, 2), num(r.s5.horasMes, 2), num(r.deficitMes, 2)], ['27.646,67', '25.133,33', '2.513,33']);
  assert.equal(num(r.fte, 2), '14,50');
  assert.deepEqual([r.equipesHoras, r.pessoasHoras, r.quadroApos, r.horasApos, r.saldoSemana], [15, 15, 160, 6400, 20]);
  assert.equal(pct(r.capacidadeAposPct, 1), '100,3%');
  assert.equal(pct(r.perdaPct, 1), '9,1%');
  assert.deepEqual([r.s6.diariasSemana, r.s5.diariasSemana, pct(r.diariasVariacaoPct, 1)], [870, 725, '-16,7%']);
  assert.equal(r.equipesDiarias, 29);   // teto(145 ÷ 5)
  // Transição (42h): FTE 290 ÷ 42 = 6,90 → 7.
  const t = calcularCapacidade(145, prem(44, 42));
  assert.deepEqual([t.deficitSemana, num(t.fte, 2), t.equipesHoras, t.horasApos], [290, '6,90', 7, 6384]);
});

test('8 pessoas: dias trabalhados 48 → 40, média por dia 6,86 → 5,71 (déficit 1,14) e jornada 7h20 → 8h24', () => {
  const r = calcularCapacidade(8, prem(44, 42));
  assert.deepEqual([r.s6.diasSemanaU, r.s5.diasSemanaU], [48, 40]);
  assert.deepEqual([qtd(r.s6.diasMesU), qtd(r.s5.diasMesU)], ['208', '173,33']);
  assert.deepEqual([num(r.s6.mediaDiaU, 2), num(r.s5.mediaDiaU, 2), num(r.mediaDiaDeficitU, 2)], ['6,86', '5,71', '1,14']);
  assert.deepEqual([horasTexto(r.s6.jornadaDia), horasTexto(r.s5.jornadaDia), comSinal(r.jornadaDiaDiferenca, horasTexto), comSinal(r.jornadaSemanalDiferenca, horasTexto)], ['7h20', '8h24', '+1h04', '−2h00']);
  assert.deepEqual([r.deficitSemana, horasTexto(r.deficitDia), r.equipesHoras, r.equipesDiarias], [16, '2h17', 1, 2]);
});

test('cálculo por equipe (dupla, trio): resultados em equipes, contratação = teto(FTE ÷ tamanho)', () => {
  const d = calcularCapacidade(46, prem(44, 40, 2));
  assert.deepEqual([d.unidade.varios, d.equipes, d.s6.diasSemanaU, d.s5.diasSemanaU], ['equipes', 23, 138, 115]);
  assert.deepEqual([d.deficitSemana, num(d.fte, 2), d.equipesHoras, d.pessoasHoras], [184, '4,60', 3, 6]);   // teto(4,6 ÷ 2) = 3 duplas
  assert.deepEqual([num(d.s6.mediaDiaU, 2), num(d.s5.mediaDiaU, 2), num(d.mediaDiaDeficitU, 2)], ['19,71', '16,43', '3,29']);
  assert.equal(d.equipesDiarias, 5);   // teto(46 ÷ 5 ÷ 2) = teto(4,6)
  const t = calcularCapacidade(9, prem(44, 42, 3));
  assert.deepEqual([t.unidade.tipo, t.equipes, t.equipesHoras, t.pessoasHoras, t.equipesDiarias], ['trios', 3, 1, 3, 1]);
  // Quantidade que não fecha equipes inteiras: 7 em duplas = 3,50 equipes.
  assert.equal(qtd(calcularCapacidade(7, prem(44, 42, 2)).equipes), '3,50');
  assert.deepEqual([unidade(1).Varios, unidade(2).Varios, unidade(3).tipo], ['Pessoas', 'Equipes', 'trios']);
});

test('jornada nova igual ou maior: sem déficit e sem contratação por horas; dias trabalhados continuam caindo', () => {
  const igual = calcularCapacidade(10, prem(40, 40));
  assert.deepEqual([igual.deficitSemana, igual.fte, igual.equipesHoras, igual.igual], [0, 0, 0, true]);
  assert.equal(igual.equipesDiarias, 2);
  assert.ok(resumo(igual).some(x => /horas por semana são iguais/.test(x)));
  const mais = calcularCapacidade(10, prem(40, 44));
  assert.deepEqual([mais.deficitSemana, mais.equipesHoras, mais.aumento], [0, 0, true]);
  assert.ok(resumo(mais).some(x => /5x2 tem mais horas/.test(x)));
});

test('filtros sem funcionários e entradas inválidas: nada de NaN nem Infinity', () => {
  const r = calcularCapacidade(0, prem(44, 42));
  assert.deepEqual([r.n, r.s6.horasSemana, r.s5.mediaDiaU, r.perdaPct, r.diariasVariacaoPct, r.equipesHoras, r.equipesDiarias], [0, 0, 0, null, null, 0, 0]);
  assert.deepEqual(resumo(r), ['Nenhum funcionário nos filtros escolhidos. Escolha outros filtros para ver o comparativo.']);
  for (const l of linhasComparativo(r)) for (const v of [l.v6, l.v5, l.diferenca ?? 0]) assert.ok(Number.isFinite(v), l.indicador);
  assert.deepEqual([num(null), pct(undefined), horasTexto(NaN), num(Infinity), qtd(NaN), comSinal(NaN, qtd)], ['—', '—', '—', '—', '—', '—']);
  assert.equal(calcularCapacidade(-4).n, 0);
  assert.equal(calcularCapacidade('abc').n, 0);
  assert.equal(calcularCapacidade(5, { jornada6: 'x', jornada5: null, tamanho: 'y' }).premissas.jornada5, 42);
});

test('funcionários únicos e consolidado por gestor: total geral pela quantidade total e soma das linhas arredondadas', () => {
  const p = (id, gestor, extra = {}) => ({ id, nome: 'Pessoa ' + id, gestor, municipio: 'Cidade A', cargo: 'Técnico', ...extra });
  const lista = [p('1', 'Gestor A'), p('2', 'Gestor A'), p('3', 'Gestor B'), p('1', 'Gestor A'), p('4', ''), p('5', 'Gestor A')];
  assert.equal(funcionariosUnicos(lista).length, 5);
  const c = consolidar(lista, 'gestor', prem(44, 42));
  assert.deepEqual(c.grupos.map(g => [g.grupo, g.n]), [['Gestor A', 3], ['Gestor B', 1], ['Sem gestor', 1]]);
  assert.deepEqual([c.total.grupo, c.total.n], ['Total geral', 5]);
  perto(c.grupos.reduce((s, g) => s + g.deficitSemana, 0), c.total.deficitSemana);
  // Cada gestor arredonda para cima: a soma das linhas (1 + 1 + 1) passa do total (1).
  assert.deepEqual([c.grupos.map(g => g.equipesHoras), c.total.equipesHoras, c.total.somaGrupos.equipesHoras], [[1, 1, 1], 1, 3]);
  assert.deepEqual(consolidar(lista, 'municipio', prem(44, 42)).grupos.map(g => [g.grupo, g.n]), [['Cidade A', 5]]);
  assert.deepEqual(consolidar([], 'gestor').total.n, 0);
  const pessoas = [p('a', 'Gestor A'), p('b', 'Gestor B'), p('c', 'Gestor C')].map(x => ({ ...x, name: x.nome }));
  assert.equal(consolidar(filtrarFuncionarios(pessoas, { manager: ['Gestor A', 'Gestor C'] })).total.n, 2);
  assert.ok(CAMPOS.some(x => x.key === 'team'));
});

test('tabelas: comparativo antes/depois com diferença, déficit e linha do consolidado nas unidades certas', () => {
  const r = calcularCapacidade(8, prem(44, 42));
  const l = Object.fromEntries(linhasComparativo(r).map(x => [x.indicador, x]));
  for (const nome of ['Funcionários reais', 'Dias trabalhados por funcionário na semana', 'Jornada semanal por funcionário', 'Jornada diária por funcionário (jornada semanal ÷ dias)',
    'Dias trabalhados por semana', 'Dias trabalhados por mês (estimativa)', 'Pessoas trabalhando por dia, em média (estimativa)', 'Horas trabalhadas por semana', 'Horas trabalhadas por mês (estimativa)']) assert.ok(l[nome], nome);
  const jd = l['Jornada diária por funcionário (jornada semanal ÷ dias)'];
  assert.deepEqual([formatar(jd.v6, jd.tipo), formatar(jd.v5, jd.tipo), comSinal(jd.diferenca, v => formatar(v, 'h'))], ['7h20', '8h24', '+1h04']);
  assert.equal(comSinal(l['Horas trabalhadas por semana'].diferenca, horasTexto), '−16h00');
  const def = Object.fromEntries(linhasDeficit(r).map(x => [x[0], x[1]]));
  assert.deepEqual([def['Déficit de horas por semana'], def['FTE de reposição'], def['Pessoas adicionais para repor as horas'], def['Pessoas adicionais para preservar os dias trabalhados']], ['16h00', '0,38', '1', '2']);
  const eq = calcularCapacidade(46, prem(44, 40, 2));
  assert.ok(linhasComparativo(eq).some(x => x.indicador === 'Dias trabalhados por semana (em equipes)' && x.v6 === 138));
  assert.ok(linhasDeficit(eq).some(x => x[0] === 'Equipes adicionais para repor as horas' && x[1] === '3 (6 funcionários)'));
  const g = consolidar(Array.from({ length: 8 }, (_, i) => ({ id: 'x' + i, gestor: 'Gestor A' })), 'gestor', prem(44, 42)).total;
  for (const v of ['dias', 'horas']) assert.equal(cabGrupos(v, g.unidade).length + 1, linhaGrupo(v, g).length, v);
  assert.deepEqual(linhaGrupo('dias', g), ['Total geral', '8', '48', '40', '8', '6,86', '5,71', '1,14', '2']);
  assert.deepEqual(linhaGrupo('horas', g), ['Total geral', '8', '352h00', '336h00', '16h00', '69h20', '4,55%', '0,38', '1']);
  const g2 = { grupo: 'Gestor B', ...eq };
  for (const v of ['dias', 'horas']) assert.equal(cabGrupos(v, eq.unidade).length + 1, linhaGrupo(v, g2).length, v);
  assert.ok(cabGrupos('horas', eq.unidade).includes('Equipes p/ repor as horas'));
  assert.ok(cabGrupos('dias', eq.unidade).includes('Equipes p/ preservar os dias'));
});

test('peso por função: peso 2 divide (dupla com a mesma jornada = 1 unidade operacional) em TODOS os resultados', () => {
  // Exemplo da regra: 30 funcionários em dupla (peso 2), 44h × 42h, individual.
  const dupla = Array.from({ length: 30 }, (_, i) => ({ id: 'd' + i, gestor: 'Gestor A', cargo: 'Função Dupla' }));
  const x = consolidar(dupla, 'gestor', prem(44, 42), { 'Função Dupla': 2 }).total;
  assert.deepEqual([x.n, x.unidades, x.equipes, x.pesoFator, x.unidade.Varios], [30, 15, 15, 2, 'Equipes']);
  assert.deepEqual([x.s6.diasSemanaU, x.s5.diasSemanaU, num(x.s6.mediaDiaU, 2), num(x.s5.mediaDiaU, 2), x.diariasMenosSemanaU], [90, 75, '12,86', '10,71', 15]);
  assert.deepEqual([x.equipesDiarias, x.pessoasDiarias], [3, 6]);   // teto(15 ÷ 5) = 3 equipes = 6 funcionários
  assert.deepEqual([x.s6.horasSemana, x.s5.horasSemana, x.deficitSemana, x.deficitRealSemana, x.equipesHoras, x.pessoasHoras], [660, 630, 30, 60, 1, 2]);
  // Um funcionário com peso 2 vale 0,5.
  const um = calcularCapacidade(1, prem(44, 40), 2);
  assert.deepEqual([um.n, um.unidades, um.deficitSemana, um.deficitRealSemana, num(um.fte, 2), um.equipesHoras, um.pessoasHoras], [1, 0.5, 2, 4, '0,05', 1, 2]);
  // 10 pessoas, 4 numa função com peso 2: 6 + 4 × 0,5 = 8 unidades; peso médio = 10 ÷ 8 = 1,25.
  const ps = Array.from({ length: 10 }, (_, i) => ({ id: 'p' + i, gestor: i < 5 ? 'Gestor A' : 'Gestor B', cargo: i < 4 ? 'Função Dupla' : 'Função Solo' }));
  const pesos = { 'Função Dupla': 2 };
  assert.deepEqual([unidadesOperacionais(ps, pesos), pesoMedio(ps, pesos), pesoMedio(ps, {})], [8, 1.25, 1]);
  const c = consolidar(ps, 'gestor', prem(44, 40), pesos), t = c.total;
  assert.deepEqual([t.pesoFator, t.comPeso, t.n, t.unidades, t.equipes, t.unidade.emEquipes], [1.25, true, 10, 8, 8, true]);   // funcionários reais separados
  assert.deepEqual([t.s6.diasSemanaU, t.s5.diasSemanaU, t.diariasMenosSemanaU, num(t.s6.mediaDiaU, 2), num(t.s5.mediaDiaU, 2)], [48, 40, 8, '6,86', '5,71']);
  assert.deepEqual([t.s6.horasSemana, t.s5.horasSemana, t.deficitSemana, t.deficitRealSemana, pct(t.perdaPct, 2)], [352, 320, 32, 40, '9,09%']);
  // Sem arredondar no meio: FTE 0,8 → teto = 1 equipe; funcionários = 1 × 1,25.
  assert.deepEqual([num(t.fte, 2), t.equipesHoras, t.pessoasHoras, t.equipesDiarias, t.pessoasDiarias, t.diasAposU, t.horasApos, t.quadroApos], ['0,80', 1, 1.25, 2, 2.5, 50, 360, 11.25]);
  // Cada gestor usa o peso médio das suas pessoas: A = 4 em dupla + 1 (3 unidades), B = 5 individuais.
  assert.deepEqual(c.grupos.map(g => [g.grupo, g.unidades, g.deficitSemana, g.s6.diasSemanaU]), [['Gestor A', 3, 12, 18], ['Gestor B', 5, 20, 30]]);
  // Com duplas no cálculo por equipe: 8 unidades ÷ 2 = 4 equipes; teto(0,8 ÷ 2) = 1; dias: teto(8 ÷ 5 ÷ 2) = 1.
  const d = consolidar(ps, 'gestor', prem(44, 40, 2), pesos).total;
  assert.deepEqual([d.equipes, d.equipesHoras, d.pessoasHoras, d.equipesDiarias, d.s6.diasSemanaU], [4, 1, 2.5, 1, 24]);
  // Sem peso 2 tudo continua igual ao cálculo normal (e em pessoas).
  const sem = consolidar(ps, 'gestor', prem(44, 40), {}).total;
  assert.deepEqual([sem.pesoFator, sem.comPeso, sem.unidades, sem.deficitSemana, sem.equipesHoras, sem.s6.horasSemana, sem.unidade.Varios], [1, false, 10, 40, 1, 440, 'Pessoas']);
  assert.deepEqual([pesoDe({ a: 2 }, 'a'), pesoDe({ a: 3 }, 'a'), pesoDe({}, 'a'), pesoMedio([], pesos), funcaoDe({}), funcaoDe({ role: ' X ' })], [2, 1, 1, 1, 'Sem função', 'X']);
  assert.deepEqual(funcoesComPeso(ps, pesos), [{ funcao: 'Função Solo', n: 6, peso: 1 }, { funcao: 'Função Dupla', n: 4, peso: 2 }]);
  assert.equal(calcularCapacidade(5, prem(44, 42), 0.5).pesoFator, 1);   // peso médio abaixo de 1 é inválido
  const def = Object.fromEntries(linhasDeficit(t).map(x => [x[0], x[1]]));
  assert.deepEqual([def['Peso médio por função'], def['Unidades operacionais'], def['Déficit de horas por semana'], def['Déficit de horas por semana sem o peso'], def['Equipes adicionais para preservar os dias trabalhados']],
    ['1,25', '8', '32h00', '40h00', '2 (2,50 funcionários)']);
  assert.ok(!linhasDeficit(sem).some(x => x[0] === 'Unidades operacionais'));
  const comp = Object.fromEntries(linhasComparativo(t).map(l => [l.indicador.split(' (')[0], l.v6]));
  assert.deepEqual([comp['Funcionários reais'], comp['Equipes'], comp['Dias trabalhados por semana']], [10, 8, 48]);
  assert.ok(resumo(t).some(x => /peso médio 1,25/.test(x) && /8 unidades operacionais no lugar de 10 funcionários reais/.test(x) && /de 40h00 para 32h00/.test(x)));
  for (const v of ['dias', 'horas']) assert.equal(cabGrupos(v, t.unidade, true).length + 1, linhaGrupo(v, t, true).length, v);
  assert.deepEqual(cabGrupos('dias', t.unidade, true).slice(0, 4), ['Funcionários reais', 'Equipes', 'Peso médio', 'Dias trab./semana 6x1 (equipes)']);
  assert.deepEqual(linhaGrupo('dias', t, true).slice(0, 5), ['Total geral', '10', '8', '1,25', '48']);
  // Grupo sem peso 2 dentro de um total com peso: a mesma quantidade de colunas.
  assert.equal(linhaGrupo('horas', { grupo: 'Gestor B', ...c.grupos[1] }, true).length, cabGrupos('horas', t.unidade, true).length + 1);
});

test('salvar pesos: só funções com peso 2, no navegador, e lidos de volta no próximo acesso', () => {
  const mem = new Map(), storage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)) };
  assert.deepEqual(lerPesos(storage), {});
  assert.equal(salvarPesos({ 'Função A': 2, 'Função B': 1, '': 2, 'Função C': '2' }, storage), true);
  assert.deepEqual(lerPesos(storage), { 'Função A': 2, 'Função C': 2 });
  assert.equal(mesmosPesos({ 'Função A': 2, 'Função C': 2 }, lerPesos(storage)), true);
  assert.equal(mesmosPesos({ 'Função A': 2 }, lerPesos(storage)), false);
  mem.set('analisePesosFuncao', '{quebrado'); assert.deepEqual(lerPesos(storage), {});
  assert.deepEqual([limparPesos(null), limparPesos([2]), salvarPesos({ a: 2 }, null)], [{}, {}, false]);
  assert.equal(salvarPesos({ a: 2 }, { setItem() { throw new Error('cheio'); } }), false);
  const page = read('js/analise-page.js'), html = read('index.html');
  assert.match(page, /let pesos = lerPesos\(\), salvos = \{ \.\.\.pesos \};/);
  assert.match(page, /\$\('#anPesosSalvar'\)\.onclick = \(\) => \{\s*if \(salvarPesos\(pesos\)\)/);
  assert.match(html, /<button type="button" class="p" id="anPesosSalvar">Salvar pesos<\/button>/);
});

test('gráfico de barras: valor escrito em cada barra, rótulo acessível, texto escapado e sem estilo em linha', () => {
  const svg = graficoBarras({ titulo: 'Horas <x>', itens: [{ rotulo: '6x1', valor: 352, texto: '352h00', classe: 's6' }, { rotulo: '<b>5x2</b>', valor: 0, texto: '0h00', classe: 's5' }] });
  assert.match(svg, /aria-label="Horas &lt;x&gt;: 6x1 352h00, &lt;b&gt;5x2&lt;\/b&gt; 0h00"/);
  assert.match(svg, />352h00</); assert.match(svg, /class="an-bar s6"/);
  assert.doesNotMatch(svg, /class="an-bar s5"/);   // valor zero: sem barra, só o texto
  assert.doesNotMatch(svg, /<b>5x2/); assert.doesNotMatch(svg, /style=/); assert.doesNotMatch(svg, /NaN/);
});

test('página: duas visões (dias trabalhados e déficit de horas) com os seus cards, cálculo por equipe, para todos os perfis no seu escopo, sem gravar no banco e sem ler a escala', () => {
  const html = read('index.html'), app = read('js/app.js'), page = read('js/analise-page.js'), calc = read('js/analise-capacidade.js');
  assert.match(html, /<button id="bAnalysis" hidden>Análise<\/button>/);
  assert.match(html, /id="analysisPage" hidden/);
  for (const id of ['anManager', 'anCity', 'anRole', 'anSector', 'anTeam', 'anEmp', 'anTam', 'anH6', 'anH5', 'anCenarios', 'anExport', 'anApresentacao', 'anChips', 'anComparativo', 'anDeficit', 'anDim', 'anPesosBox', 'anPesos', 'anPesos1', 'anPesos2',
    'anPesosSalvar', 'anPesosStatus', 'anTabDias', 'anTabHoras', 'anVistaDias', 'anVistaHoras', 'anCardsDias', 'anCardsHoras', 'anGraficosDias', 'anGraficosHoras', 'anGrupoGraficosDias', 'anGrupoGraficosHoras', 'anGruposDias', 'anGruposHoras'])
    assert.match(html, new RegExp('id="' + id + '"'));
  for (const velho of ['anMes', 'anCausas', 'anCarga', 'anFolga', 'anNec', 'data-antipo']) assert.doesNotMatch(html, new RegExp('id="' + velho + '"'));
  // Abas das duas visões; a de déficit de horas começa escondida.
  assert.match(html, /role="tablist" aria-label="Visões da análise"/);
  assert.match(html, /<button type="button" role="tab" id="anTabDias" data-vista="dias" aria-controls="anVistaDias" aria-selected="true"><b>Análise por dias trabalhados<\/b>/);
  assert.match(html, /<button type="button" role="tab" id="anTabHoras" data-vista="horas" aria-controls="anVistaHoras" aria-selected="false" tabindex="-1"><b>Análise por déficit de horas<\/b>/);
  assert.match(html, /id="anVistaHoras" role="tabpanel" aria-labelledby="anTabHoras" hidden>/);
  assert.match(html, /<button id="anApresentacao" type="button" class="p">Baixar apresentação \(PowerPoint\)<\/button>/);
  // Cards de cada visão, nesta ordem.
  const ordem = (trecho, cards) => { const pos = cards.map(c => trecho.indexOf(c)); assert.ok(pos.every(i => i >= 0), cards.join()); assert.deepEqual([...pos].sort((a, b) => a - b), pos); };
  const dias = page.slice(page.indexOf("$('#anCardsDias')"), page.indexOf("$('#anGraficosDias')")), horas = page.slice(page.indexOf("$('#anCardsHoras')"), page.indexOf("$('#anGraficosHoras')"));
  ordem(dias, ['cardTotal', "card(dt + ' · 6x1'", "card(dt + ' · 5x2'", "card('Déficit de dias por semana'", "card('Média de ' + u.varios + ' trabalhando por dia'", "card(u.Varios + ' adicionais para preservar os dias'"]);
  ordem(horas, ['cardTotal', "card(hs + ' por semana'", "card(hs + ' por mês'", "card('Déficit de horas'", "card('Perda de horas'", "card(u.Varios + ' adicionais para repor as horas'"]);
  assert.equal((page.match(/\bcard\(/g) || []).length, 13);   // a função + o total (2 formas) + 5 cards em cada visão
  assert.match(page, /card\('Funcionários reais e equipes'/); assert.match(page, /card\('Funcionários reais', qtd\(t\.n\)/);
  assert.match(page, /const dt = e \? 'Dias trabalhados pelas equipes por semana' : 'Dias trabalhados por semana', hs = e \? 'Horas das equipes' : 'Horas';/);
  // Sem a linha "Soma das linhas" na tabela (nem na planilha).
  assert.doesNotMatch(page, /Soma das linhas/); assert.doesNotMatch(html, /Soma das linhas/);
  // Sem o botão "Voltar para 44h × 42h"; Agrupar por nos filtros; Peso por função no fim, fechado e com peso 1.
  assert.doesNotMatch(html, /anPadrao|Voltar para 44h/); assert.doesNotMatch(page, /anPadrao/);
  const sec = html.slice(html.indexOf('id="analysisPage"'), html.indexOf('</main>'));
  assert.ok(sec.indexOf('id="anDim"') < sec.indexOf('id="anManager"') && sec.indexOf('id="anDim"') > sec.indexOf('class="panel an-filters"'));
  assert.ok(sec.indexOf('id="anCardsDias"') < sec.indexOf('id="anGruposDias"') && sec.indexOf('id="anGruposDias"') < sec.indexOf('id="anCardsHoras"') && sec.indexOf('id="anGruposHoras"') < sec.indexOf('id="anComparativo"'));
  assert.ok(sec.lastIndexOf('<details') === sec.indexOf('<details class="panel an-pesos" id="anPesosBox">'));
  assert.ok(sec.indexOf('id="anPesosBox"') > sec.indexOf('id="anPremissas"'));
  assert.match(sec, /<details class="panel an-pesos" id="anPesosBox"><summary>/);
  assert.match(app, /\$\('#bAnalysis'\)\.hidden=false;/);
  assert.match(app, /\['analysis','analysisPage','bAnalysis'\]/);
  assert.match(app, /if\(soConsulta\(\)&&page!=='analysis'\)page='schedule';/);
  const loader = app.slice(app.indexOf('const analysisPeople='), app.indexOf('const analysisPage='));
  assert.match(loader, /ativos\(\)\.map\(e=>/);
  assert.doesNotMatch(loader, /journeys|info\(|S\.rec|horario|draft/);
  for (const src of [page, calc, read('js/analise-graficos.js'), read('js/analise-pptx.js')]) {
    assert.doesNotMatch(src, /\b(rpc|journeys|saveJourney|saveScheduleBatch|\.insert\(|\.update\(|\.delete\(|\.upsert\(|localStorage)/);
    assert.doesNotMatch(src, /style="/);
  }
  assert.match(page, /\(estimativa\)/);
  assert.match(html, /app\.js\?v=(analise-pptx|limite-edicao)/); assert.match(html, /style\.css\?v=(analise-pptx|limite-edicao)/);
  assert.match(app, /analise-page\.js\?v=pptx/);
  for (const m of ['analise-capacidade', 'analise-graficos', 'analise-pesos', 'analise-pptx']) assert.match(page, new RegExp(m + '\\.js\\?v=pptx'));
});

test('planilha: fórmulas do Excel (premissas na aba Comparativo), déficit, total geral por soma e formato numérico por célula', () => {
  const page = read('js/analise-page.js'), ext = read('js/extracoes.js');
  assert.match(page, /SUMPRODUCT\(Pesos!/);
  for (const aba of ['Comparativo', 'Déficit e contratação', 'Pesos', 'Funcionários', 'Premissas']) assert.ok(page.includes("name: '" + aba + "'"), aba);
  assert.match(page, /ROUNDUP\(ROUND\(/); assert.match(page, /MAX\(0,/); assert.match(page, /'52\/12'/); assert.match(page, /Comparativo!\$/);
  assert.match(page, /f\('SUM\(B' \+ R \+ ':B' \+ ultima \+ '\)'/);
  assert.match(page, /onExport\?\.\('Análise 6x1 × 5x2'\)/);
  assert.match(ext, /const cellFmts = raw\.map/);
  assert.match(ext, /else if \(cellFmts\[r\]\[i\] \|\| c\.numFmt\) cell\.numFmt = cellFmts\[r\]\[i\] \|\| c\.numFmt;/);
});

test('gráficos dos resultados: barras grandes e perda de horas (5x2 + déficit = 6x1) com os valores escritos', () => {
  const g = graficoBarras({ titulo: 'Dias', itens: [{ rotulo: '6x1', valor: 282, texto: '282', classe: 's6' }], grande: true, barra: 36, linha: 58 });
  assert.match(g, /class="an-chart an-chart-lg"/); assert.match(g, />282</);
  const p = graficoPerda({ titulo: 'Perda <x>', linhas: [{ rotulo: 'Semana', h6: 352, h5: 336, texto5: '336h00', textoDeficit: '−16h00 (4,5%)' }, { rotulo: 'Mês', h6: 100, h5: 120, texto5: '120h00', textoDeficit: 'sem déficit' }] });
  assert.match(p, /aria-label="Perda &lt;x&gt;: Semana 336h00 na 5x2, −16h00 \(4,5%\); Mês 120h00 na 5x2, sem déficit"/);
  assert.match(p, />5x2 336h00</); assert.match(p, />−16h00 \(4,5%\)</);
  assert.equal((p.match(/class="an-bar def"/g) || []).length, 1);   // a 5x2 com mais horas não tem déficit
  assert.equal((p.match(/class="an-bar s5"/g) || []).length, 2);
  assert.doesNotMatch(p, /NaN|style=/);
});

test('gráficos comparativos: colunas com linha ligando as barras e a diferença; 6x1 × 5x2 por grupo com a linha e o delta', () => {
  const c = graficoColunas({ titulo: 'Dias <x>', eixo: v => String(v), itens: [{ rotulo: '6x1', valor: 282, texto: '282', classe: 's6' }, { rotulo: '5x2', valor: 235, texto: '235', classe: 's5' }, { rotulo: '5x2 + 10 pessoas', valor: 285, texto: '285', classe: 'apos' }],
    ligacoes: [{ texto: '−47', sub: '−16,7%' }, { texto: '+50', sub: '+21,3%' }] });
  assert.match(c, /aria-label="Dias &lt;x&gt;: 6x1 282, 5x2 235, 5x2 \+ 10 pessoas 285"/);
  assert.equal((c.match(/class="an-link"/g) || []).length, 2);   // uma linha entre cada par de barras
  assert.equal((c.match(/class="an-pill"/g) || []).length, 2);
  assert.match(c, />−47</); assert.match(c, />−16,7%</); assert.match(c, />\+50</);
  for (const cls of ['s6', 's5', 'apos']) assert.match(c, new RegExp('class="an-bar ' + cls + '"'));
  assert.doesNotMatch(c, /NaN|Infinity|style=/);
  // Visual de relatório: selo com seta e cor pelo sinal (queda ou alta) e nome do cenário com segunda linha.
  assert.match(c, /<g class="an-ligacao neg">/); assert.match(c, /<g class="an-ligacao pos">/);
  assert.match(c, /<tspan class="an-seta">▼ <\/tspan><tspan>−47<\/tspan>/); assert.match(c, /<tspan class="an-seta">▲ <\/tspan><tspan>\+50<\/tspan>/);
  const cs = graficoColunas({ titulo: 'x', itens: [{ rotulo: '6x1', sub: 'antes', valor: 10, texto: '10', classe: 's6' }, { rotulo: '5x2 + adicionais', sub: '+ 2 equipes', valor: 12, texto: '12', classe: 'apos' }], ligacoes: [{ texto: '+2' }] });
  assert.match(cs, /class="an-cat-sub"[^>]*>antes</); assert.match(cs, /class="an-cat"[^>]*>5x2 \+ adicionais</); assert.match(cs, /class="an-cat-sub"[^>]*>\+ 2 equipes</);
  assert.match(cs, /<title>5x2 \+ adicionais \(\+ 2 equipes\): 12<\/title>/);
  const g = graficoGrupos({ titulo: 'Por gestor', grupos: [{ rotulo: 'CLIENTE A INSTALAÇÃO CIDADE A - RESIDENCIAL', v6: 72, v5: 60, t6: '72', t5: '60', delta: '−12 dias' }, { rotulo: 'B', v6: 0, v5: 0, t6: '0', t5: '0', delta: '0 dias' }] });
  assert.equal((g.match(/class="an-link"/g) || []).length, 1);   // grupo sem valores: sem linha
  assert.match(g, />−12 dias</); assert.match(g, /<title>CLIENTE A INSTALAÇÃO CIDADE A - RESIDENCIAL · 6x1 72 · 5x2 60 · −12 dias<\/title>/);
  assert.match(g, /class="an-dchip neg"/); assert.match(g, /class="an-dchip zero"/); assert.match(g, />Diferença</);
  assert.doesNotMatch(g, /NaN|Infinity|style=/);
  // Rótulos longos do "Agrupar por" em até 2 linhas, sem cortar a primeira palavra.
  assert.deepEqual(quebrar('CLIENTE A INSTALAÇÃO CIDADE A - RESIDENCIAL', 22), ['CLIENTE A INSTALAÇÃO', 'CIDADE A - RESIDENCIAL']);
  assert.deepEqual(quebrar('GESTOR GAMA COM NOME MUITO MAIS COMPRIDO AINDA', 22), ['GESTOR GAMA COM NOME', 'MUITO MAIS COMPRIDO A…']);
  assert.deepEqual(quebrar('ITABUNA - 1', 22), ['ITABUNA - 1']);
  assert.deepEqual([escalaEixo(282).topo, escalaEixo(290).topo, escalaEixo(0).topo, escalaEixo(2596).passos.length > 2], [300, 400, 1, true]);
  const b = graficoBarras({ titulo: 'Preservar', itens: [{ rotulo: 'GESTOR GAMA COM NOME BEM COMPRIDO', valor: 3, texto: '3 pessoas', classe: 'apos' }] });
  assert.match(b, />3 pessoas</); assert.match(b, /<tspan[^>]*>GESTOR GAMA COM NOME<\/tspan><tspan[^>]*>BEM COMPRIDO<\/tspan>/);
});

// PptxGenJS falsa: registra os slides, as seções e cada chamada (texto, forma, gráfico, tabela, imagem).
function pptxFalso() {
  const slides = [], masters = [], secoes = [];
  const addSlide = o => { const sl = { o, itens: [] }; for (const [k, tipo] of [['addText', 'text'], ['addShape', 'shape'], ['addChart', 'chart'], ['addTable', 'table'], ['addImage', 'image'], ['addNotes', 'notes']]) sl[k] = (...a) => sl.itens.push({ tipo, a }); slides.push(sl); return sl; };
  return { slides, masters, secoes, ShapeType: { roundRect: 'roundRect' }, ChartType: { bar: 'bar', doughnut: 'doughnut' }, defineSlideMaster: m => masters.push(m), addSection: x => secoes.push(x.title), addSlide };
}
const textos = sl => sl.itens.filter(i => i.tipo === 'text').map(i => (Array.isArray(i.a[0]) ? i.a[0].map(r => r.text).join('') : i.a[0])).join(' | ');
const graficos = sl => sl.itens.filter(i => i.tipo === 'chart');

test('apresentação em PowerPoint: slides 16:9 com os indicadores dos filtros, gráficos e tabelas nativos e o logo', () => {
  const cargos = ['OFICIAL DE REDE', 'EMENDADOR', 'INSTALADOR', 'TECNICO'], gest = ['GESTOR A', 'GESTOR B', 'GESTOR C', 'GESTOR D', 'GESTOR E'];
  const pessoas = Array.from({ length: 47 }, (_, i) => ({ id: 'p' + i, cargo: cargos[i % 4], gestor: gest[i % 5] })), pesos = { 'OFICIAL DE REDE': 2 };
  const c = consolidar(pessoas, 'gestor', { jornada6: 44, jornada5: 42, tamanho: 1 }, pesos), t = c.total, funcoes = funcoesComPeso(c.pessoas, pesos);
  assert.deepEqual(quadroPessoal(funcoes), { solos: 35, emDupla: 12, duplas: 6 });
  const pptx = pptxFalso();
  montarPptx(pptx, { t, grupos: c.grupos, dimensao: 'Gestor', filtros: 'Gestor: GESTOR <A>', funcoes, logo: 'image/png;base64,AAAA', data: '21/12/2026', carimbo: 'Extraído em hoje' });
  assert.equal(pptx.layout, 'LAYOUT_WIDE');
  assert.deepEqual(pptx.masters.map(m => m.title), ['R2_CAPA', 'R2_CONTEUDO']);
  assert.ok(pptx.masters[1].objects.some(o => o.image?.data === 'image/png;base64,AAAA'));   // logo em todos os slides de conteúdo
  assert.ok(pptx.slides.every(sl => pptx.secoes.includes(sl.o.sectionTitle)));
  assert.equal(pptx.slides.length, 15);
  const todos = pptx.slides.map(textos).join(' || ');
  for (const v of ['Gestor: GESTOR <A>', '82h00', '355h20', '4,55%', '2 equipes', '9 equipes', '2,29 funcionários', '10,32 funcionários', 'Solos (peso 1)', '= 6 duplas', 'Cobertura de segunda a domingo', 'Antes e depois das contratações'])
    assert.ok(todos.includes(v), v);
  // Valores dos gráficos = resultados do cálculo (sem regra nova).
  const charts = pptx.slides.flatMap(graficos), porTitulo = tt => charts.find(g => g.a[2].title === tt);
  assert.deepEqual(porTitulo('Horas por semana').a[1][0].values, [1804, 1722, 1806]);
  assert.deepEqual(porTitulo('Composição do quadro (funcionários)').a[1][0].values, [35, 12]);
  const cob = pptx.slides.find(sl => textos(sl).includes('Cobertura de segunda a domingo')), serie = graficos(cob)[0].a[1];
  assert.deepEqual(serie[0].labels, ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']);
  assert.deepEqual(serie.map(x => x.values[0]), [35.14, 29.29, 35.71]);
  assert.ok(serie.every(x => x.values.every(v => v === x.values[0])));
  // Cores sem "#" e sem transparência no hexadecimal (corrompem o arquivo).
  const json = JSON.stringify([pptx.masters, pptx.slides.map(sl => sl.itens)]);
  assert.doesNotMatch(json, /"#[0-9A-Fa-f]{3,8}"|"[0-9A-Fa-f]{8}"/);
  // Tabela por grupo paginada (12 por slide) com o total geral só na última.
  const muitos = consolidar(Array.from({ length: 30 }, (_, i) => ({ id: 'q' + i, cargo: 'X', gestor: 'G' + String(i).padStart(2, '0') })), 'gestor', { jornada6: 44, jornada5: 42, tamanho: 1 }, {});
  const p2 = pptxFalso();
  montarPptx(p2, { t: muitos.total, grupos: muitos.grupos, dimensao: 'Gestor', filtros: 'x', funcoes: [], logo: null });
  const tabs = p2.slides.filter(sl => /Por gestor: resultados/.test(textos(sl))).map(sl => sl.itens.find(i => i.tipo === 'table').a[0]);
  assert.deepEqual(tabs.map(r => r.length), [13, 13, 8]);   // cabeçalho + 12, cabeçalho + 12, cabeçalho + 6 + total
  assert.equal(tabs[2].at(-1)[0].text, 'Total geral');
  const page = read('js/analise-page.js'), mod = read('js/analise-pptx.js'), html = read('index.html');
  assert.match(page, /\$\('#anApresentacao'\)\.onclick = baixarApresentacao;/);
  assert.match(page, /onExport\?\.\('Apresentação da análise 6x1 × 5x2 \(PowerPoint\)'\)/);
  assert.match(page, /writeFile\(\{ fileName: 'apresentacao_analise_6x1_5x2_' [^\n]*?'\.pptx', compression: true \}\)/);
  assert.match(mod, /src: 'https:\/\/cdn\.jsdelivr\.net\/npm\/pptxgenjs@4\.0\.1\/dist\/pptxgen\.bundle\.js'/);
  assert.match(mod, /integrity: 'sha384-[A-Za-z0-9+/=]{64}'/);
  assert.match(html, /script-src 'self' https:\/\/cdn\.jsdelivr\.net/);
  assert.doesNotMatch(page + html, /apresentação em HTML|analise-apresentacao/i);
});
