// Página Análise: capacidade operacional 6x1 × 5x2 pela quantidade de funcionários (simulação matemática, sem escala),
// com as regras do modelo de dimensionamento (jornada semanal, 52/12 semanas, FTE, teto por tamanho de equipe).
// Nomes, gestores e matrículas fictícios.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calcularCapacidade, consolidar, funcionariosUnicos, linhasComparativo, linhasDeficit, resumo, paraHoras, normalizarPremissas, unidade, teto, pesoMedio, pesoDe, funcaoDe, funcoesComPeso,
  horasTexto, num, pct, qtd, comSinal, formatar, PREMISSAS_PADRAO, SEMANAS_MES, CENARIOS_5X2, TAMANHOS } from '../js/analise-capacidade.js';
import { graficoBarras, graficoPerda, linhaGrupo, cabGrupos } from '../js/analise-page.js';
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
  for (const nome of ['Funcionários', 'Dias trabalhados por funcionário na semana', 'Jornada semanal por funcionário', 'Jornada diária por funcionário (jornada semanal ÷ dias)',
    'Dias trabalhados por semana', 'Dias trabalhados por mês (estimativa)', 'Pessoas trabalhando por dia, em média (estimativa)', 'Horas trabalhadas por semana', 'Horas trabalhadas por mês (estimativa)']) assert.ok(l[nome], nome);
  const jd = l['Jornada diária por funcionário (jornada semanal ÷ dias)'];
  assert.deepEqual([formatar(jd.v6, jd.tipo), formatar(jd.v5, jd.tipo), comSinal(jd.diferenca, v => formatar(v, 'h'))], ['7h20', '8h24', '+1h04']);
  assert.equal(comSinal(l['Horas trabalhadas por semana'].diferenca, horasTexto), '−16h00');
  const def = Object.fromEntries(linhasDeficit(r).map(x => [x[0], x[1]]));
  assert.deepEqual([def['Déficit de horas por semana'], def['FTE de reposição'], def['Pessoas adicionais para repor as horas'], def['Pessoas adicionais para preservar os dias trabalhados']], ['16h00', '0,38', '1', '2']);
  const eq = calcularCapacidade(46, prem(44, 40, 2));
  assert.ok(linhasComparativo(eq).some(x => x.indicador === 'Dias trabalhados por semana (em equipes)' && x.v6 === 138));
  assert.ok(linhasDeficit(eq).some(x => x[0] === 'Equipes adicionais para repor as horas' && x[1] === '3 (6 pessoas)'));
  const g = consolidar(Array.from({ length: 8 }, (_, i) => ({ id: 'x' + i, gestor: 'Gestor A' })), 'gestor', prem(44, 42)).total;
  assert.equal(cabGrupos(g.unidade).length + 1, linhaGrupo(g).length);
  assert.deepEqual(linhaGrupo(g), ['Total geral', '8', '48', '40', '6,86', '5,71', '1,14', '352h00', '336h00', '16h00', '69h20', '4,55%', '1', '2']);
  const g2 = { grupo: 'Gestor B', ...eq };
  assert.equal(cabGrupos(eq.unidade).length + 1, linhaGrupo(g2).length);
  assert.ok(cabGrupos(eq.unidade).includes('Equipes p/ repor as horas'));
});

test('peso por função: peso 2 duplica o déficit da função; reposição pelo déficit ponderado; quadro e horas reais iguais', () => {
  // Regra do modelo: déficit de 4 h com peso 2 passa a valer 8 h.
  const um = calcularCapacidade(1, prem(44, 40), 2);
  assert.deepEqual([um.deficitSemana, um.deficitPonderadoSemana, num(um.fte, 2), um.equipesHoras], [4, 8, '0,20', 1]);
  // 10 pessoas, 4 numa função com peso 2: peso médio 1,4.
  const ps = Array.from({ length: 10 }, (_, i) => ({ id: 'p' + i, gestor: i < 5 ? 'Gestor A' : 'Gestor B', cargo: i < 4 ? 'Função Dupla' : 'Função Solo' }));
  const pesos = { 'Função Dupla': 2 };
  assert.equal(pesoMedio(ps, pesos), 1.4);
  const c = consolidar(ps, 'gestor', prem(44, 40), pesos), t = c.total;
  assert.deepEqual([t.pesoFator, t.comPeso, t.deficitSemana, t.deficitPonderadoSemana, num(t.fte, 2), t.equipesHoras, t.equipesDiarias], [1.4, true, 40, 56, '1,40', 2, 3]);
  assert.deepEqual([t.s6.horasSemana, t.s5.horasSemana, t.n, t.s5.diasSemanaU], [440, 400, 10, 50]);   // o peso não muda as horas nem o quadro
  // Cada gestor usa o peso médio das suas pessoas: A tem 4 de 5 com peso 2 (1,8), B nenhum (1).
  assert.deepEqual(c.grupos.map(g => [g.grupo, g.pesoFator, g.deficitPonderadoSemana]), [['Gestor A', 1.8, 36], ['Gestor B', 1, 20]]);
  // Com duplas: teto(1,4 ÷ 2) = 1 dupla; dias: teto(10 × 1,4 ÷ 5 ÷ 2) = 2 duplas.
  const d = consolidar(ps, 'gestor', prem(44, 40, 2), pesos).total;
  assert.deepEqual([d.equipesHoras, d.pessoasHoras, d.equipesDiarias], [1, 2, 2]);
  // Sem peso 2 tudo continua igual ao cálculo normal.
  const sem = consolidar(ps, 'gestor', prem(44, 40), {}).total;
  assert.deepEqual([sem.pesoFator, sem.comPeso, sem.deficitPonderadoSemana, sem.equipesHoras], [1, false, 40, 1]);
  assert.deepEqual([pesoDe({ a: 2 }, 'a'), pesoDe({ a: 3 }, 'a'), pesoDe({}, 'a'), pesoMedio([], pesos), funcaoDe({}), funcaoDe({ role: ' X ' })], [2, 1, 1, 1, 'Sem função', 'X']);
  assert.deepEqual(funcoesComPeso(ps, pesos), [{ funcao: 'Função Solo', n: 6, peso: 1 }, { funcao: 'Função Dupla', n: 4, peso: 2 }]);
  assert.equal(calcularCapacidade(5, prem(44, 42), 0.5).pesoFator, 1);   // peso médio abaixo de 1 é inválido
  const def = Object.fromEntries(linhasDeficit(t).map(x => [x[0], x[1]]));
  assert.deepEqual([def['Peso médio aplicado ao déficit'], def['Déficit ponderado de horas por semana']], ['1,40×', '56h00']);
  assert.ok(resumo(t).some(x => /peso médio 1,40×/.test(x) && /de 40h00 para 56h00/.test(x)));
  assert.equal(cabGrupos(t.unidade, true).length + 1, linhaGrupo(t, true).length);
  assert.equal(linhaGrupo(t, true)[2], '1,40×');
});

test('gráfico de barras: valor escrito em cada barra, rótulo acessível, texto escapado e sem estilo em linha', () => {
  const svg = graficoBarras({ titulo: 'Horas <x>', itens: [{ rotulo: '6x1', valor: 352, texto: '352h00', classe: 's6' }, { rotulo: '<b>5x2</b>', valor: 0, texto: '0h00', classe: 's5' }] });
  assert.match(svg, /aria-label="Horas &lt;x&gt;: 6x1 352h00, &lt;b&gt;5x2&lt;\/b&gt; 0h00"/);
  assert.match(svg, />352h00</); assert.match(svg, /class="an-bar s6"/);
  assert.doesNotMatch(svg, /class="an-bar s5"/);   // valor zero: sem barra, só o texto
  assert.doesNotMatch(svg, /<b>5x2/); assert.doesNotMatch(svg, /style=/); assert.doesNotMatch(svg, /NaN/);
});

test('página: os 8 cards dos resultados (Ponto X), cálculo por equipe, para todos os perfis no seu escopo, só leitura e sem ler a escala', () => {
  const html = read('index.html'), app = read('js/app.js'), page = read('js/analise-page.js'), calc = read('js/analise-capacidade.js');
  assert.match(html, /<button id="bAnalysis" hidden>Análise<\/button>/);
  assert.match(html, /id="analysisPage" hidden/);
  for (const id of ['anManager', 'anCity', 'anRole', 'anSector', 'anTeam', 'anEmp', 'anTam', 'anH6', 'anH5', 'anCenarios', 'anExport', 'anGrupoGraficos', 'anChips', 'anCards', 'anComparativo', 'anDeficit', 'anGraficos', 'anGrupos', 'anDim', 'anPesosBox', 'anPesos', 'anPesos1', 'anPesos2'])
    assert.match(html, new RegExp('id="' + id + '"'));
  for (const velho of ['anMes', 'anCausas', 'anCarga', 'anFolga', 'anNec', 'data-antipo']) assert.doesNotMatch(html, new RegExp('id="' + velho + '"'));
  // Ponto X: os indicadores dos resultados, nesta ordem.
  const cards = ["card('Total de funcionários'", "card('Dias trabalhados por semana · 6x1'", "card('Dias trabalhados por semana · 5x2'", "card('Horas por semana'", "card('Horas por mês'",
    "card('Déficit de horas'", "card('Perda de horas'", "card(u.Varios + ' para preservar os dias trabalhados'"];
  const pos = cards.map(c => page.indexOf(c));
  assert.ok(pos.every(i => i > 0), 'todos os cards');
  assert.deepEqual([...pos].sort((a, b) => a - b), pos);
  assert.equal((page.match(/\bcard\(/g) || []).length, 9);   // a função + os 8 cards
  // Sem o botão "Voltar para 44h × 42h"; Agrupar por nos filtros; Peso por função no fim, fechado e com peso 1.
  assert.doesNotMatch(html, /anPadrao|Voltar para 44h/); assert.doesNotMatch(page, /anPadrao/);
  const sec = html.slice(html.indexOf('id="analysisPage"'), html.indexOf('</main>'));
  assert.ok(sec.indexOf('id="anDim"') < sec.indexOf('id="anManager"') && sec.indexOf('id="anDim"') > sec.indexOf('class="panel an-filters"'));
  assert.ok(sec.indexOf('id="anCards"') < sec.indexOf('id="anGrupos"') && sec.indexOf('id="anGrupos"') < sec.indexOf('id="anComparativo"'));
  assert.ok(sec.lastIndexOf('<details') === sec.indexOf('<details class="panel an-pesos" id="anPesosBox">'));
  assert.ok(sec.indexOf('id="anPesosBox"') > sec.indexOf('id="anPremissas"'));
  assert.match(sec, /<details class="panel an-pesos" id="anPesosBox"><summary>/);
  assert.match(page, /let pesos = \{\};/);
  assert.match(app, /\$\('#bAnalysis'\)\.hidden=false;/);
  assert.match(app, /\['analysis','analysisPage','bAnalysis'\]/);
  assert.match(app, /if\(soConsulta\(\)&&page!=='analysis'\)page='schedule';/);
  const loader = app.slice(app.indexOf('const analysisPeople='), app.indexOf('const analysisPage='));
  assert.match(loader, /ativos\(\)\.map\(e=>/);
  assert.doesNotMatch(loader, /journeys|info\(|S\.rec|horario|draft/);
  for (const src of [page, calc]) {
    assert.doesNotMatch(src, /\b(rpc|journeys|saveJourney|saveScheduleBatch|\.insert\(|\.update\(|\.delete\(|\.upsert\(|localStorage)/);
    assert.doesNotMatch(src, /style="/);
  }
  assert.match(page, /\(estimativa\)/);
  assert.match(html, /app\.js\?v=(equipes|analise-tabela|analise-resultados)/); assert.match(html, /style\.css\?v=(equipes|analise-tabela|analise-resultados)/);
  assert.match(app, /analise-page\.js\?v=resultados/); assert.match(page, /analise-capacidade\.js\?v=equipes/);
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
