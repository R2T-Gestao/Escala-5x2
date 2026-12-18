// Página Análise: capacidade operacional 6x1 × 5x2 pela quantidade de funcionários (simulação matemática, sem escala).
// Exemplos da especificação e casos de borda. Nomes, gestores e matrículas fictícios.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calcularCapacidade, consolidar, funcionariosUnicos, linhasComparativo, resumo, paraMinutos, deMinutos, diasNoMes, normalizarPremissas,
  horasTexto, num, pct, formatar, PREMISSAS_PADRAO } from '../js/analise-capacidade.js';
import { graficoBarras, linhaGrupo, CAB_GRUPOS } from '../js/analise-page.js';
import { filtrarFuncionarios, CAMPOS } from '../js/filtros-funcionarios.js';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const perto = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, a + ' ≠ ' + b);
const prem = (h6, h5, diasMes = 30) => ({ jornada6Min: h6, jornada5Min: h5, diasMes });

test('exemplo da especificação: 47 funcionários com 8h24 nas duas escalas e mês de 30 dias', () => {
  const r = calcularCapacidade(47, prem(504, 504, 30));
  assert.deepEqual([r.s6.funcionarios, r.s5.funcionarios, r.s6.diasSemana, r.s5.diasSemana, r.s6.folgasSemana, r.s5.folgasSemana], [47, 47, 6, 5, 1, 2]);
  assert.deepEqual([r.s6.jornadasSemana, r.s5.jornadasSemana], [282, 235]);
  assert.deepEqual([num(r.s6.mediaDia, 2), num(r.s5.mediaDia, 2), num(r.reducaoMediaDia, 2)], ['40,29', '33,57', '6,71']);
  assert.deepEqual([horasTexto(r.s6.horasSemana), horasTexto(r.s5.horasSemana)], ['2.368h48', '1.974h00']);
  assert.deepEqual([horasTexto(r.s6.horasMes), horasTexto(r.s5.horasMes)], ['10.152h00', '8.460h00']);
  assert.deepEqual([horasTexto(r.horasFaltantesSemana), horasTexto(r.horasFaltantesMes)], ['394h48', '1.692h00']);
  assert.equal(pct(r.reducaoHorasPct), '16,67%');
  assert.equal(pct(r.reducaoMediaDiaPct), '16,67%');
  perto(r.s6.horasDia, 2368.8 / 7); perto(r.s5.horasDia, 1974 / 7);
  perto(r.s6.jornadasMes, 282 * 30 / 7);
  assert.deepEqual([r.necessarios, r.contratacoes, r.aumento, r.igual], [57, 10, false, false]);   // 2.368,8 ÷ 42 = 56,4 → 57
  assert.deepEqual(PREMISSAS_PADRAO, { jornada6Min: 504, jornada5Min: 504, diasMes: 30 });
});

test('jornadas semanais equivalentes (7h20 × 6 = 8h48 × 5 = 44h): horas iguais, nenhuma contratação; só os funcionários por dia caem', () => {
  const r = calcularCapacidade(47, prem(440, 528));
  assert.equal(r.s6.horasSemana, r.s5.horasSemana);
  assert.deepEqual([r.horasFaltantesSemana, r.reducaoHorasPct, r.igual, r.aumento, r.necessarios, r.contratacoes], [0, 0, true, false, 47, 0]);
  assert.equal(pct(r.reducaoMediaDiaPct), '16,67%');
  assert.ok(resumo(r).some(x => /capacidade semanal é a mesma/.test(x)));
  // 50 funcionários: a conta em minutos não arredonda 50,0000001 para 51.
  assert.equal(calcularCapacidade(50, prem(440, 528)).necessarios, 50);
});

test('44h na 6x1 (7h20) × 42h na 5x2 (8h24): faltam 94h por semana (4,55%) e 3 funcionários', () => {
  const r = calcularCapacidade(47, prem(440, 504, 31));
  assert.deepEqual([horasTexto(r.s6.horasSemana), horasTexto(r.s5.horasSemana), horasTexto(r.horasFaltantesSemana)], ['2.068h00', '1.974h00', '94h00']);
  assert.equal(pct(r.reducaoHorasPct), '4,55%');
  perto(r.horasFaltantesMes, 94 * 31 / 7);
  assert.deepEqual([r.necessarios, r.contratacoes], [50, 3]);   // 2.068 ÷ 42 = 49,2 → 50
});

test('5x2 com mais capacidade: aparece como aumento e sem contratação', () => {
  const r = calcularCapacidade(10, prem(360, 540));   // 6h × 6 = 36h; 9h × 5 = 45h
  assert.equal(r.aumento, true);
  assert.equal(horasTexto(-r.horasFaltantesSemana), '90h00');
  assert.equal(pct(-r.reducaoHorasPct), '25,00%');
  assert.deepEqual([r.necessarios, r.contratacoes], [8, 0]);
  assert.ok(resumo(r).some(x => /5x2 tem mais capacidade/.test(x) && /aumento de 90h00/.test(x)));
});

test('filtros sem funcionários e divisões por zero: nada de NaN nem Infinity', () => {
  const r = calcularCapacidade(0, prem(504, 504));
  assert.deepEqual([r.n, r.s6.horasSemana, r.s5.mediaDia, r.reducaoHorasPct, r.reducaoMediaDiaPct, r.necessarios, r.contratacoes], [0, 0, 0, null, null, 0, 0]);
  assert.deepEqual(resumo(r), ['Nenhum funcionário nos filtros escolhidos. Escolha outros filtros para ver o comparativo.']);
  const z = calcularCapacidade(5, prem(504, 0));
  assert.deepEqual([z.necessarios, z.contratacoes, z.s5.horasSemana], [null, null, 0]);
  assert.ok(resumo(z).some(x => /jornada zero na 5x2/.test(x)));
  const nada = calcularCapacidade(3, prem(0, 0));
  assert.deepEqual([nada.reducaoHorasPct, nada.necessarios], [null, null]);
  for (const l of linhasComparativo(r)) for (const v of [l.v6, l.v5, l.faltante ?? 0]) assert.ok(Number.isFinite(v), l.indicador);
  assert.deepEqual([num(null), pct(undefined), horasTexto(NaN), num(Infinity)], ['—', '—', '—', '—']);
  assert.equal(calcularCapacidade(-4).n, 0);
  assert.equal(calcularCapacidade('abc').n, 0);
});

test('premissas: jornada em hh:mm, dias do mês selecionado e valores fora do intervalo', () => {
  assert.deepEqual(['08:24', '7h20', ' 8:48 ', '00:00', '24:00'].map(paraMinutos), [504, 440, 528, 0, 1440]);
  assert.deepEqual(['', 'abc', '10:75', '25:00', null].map(paraMinutos), [null, null, null, null, null]);
  assert.deepEqual([deMinutos(504), deMinutos(440)], ['08:24', '07:20']);
  assert.deepEqual([diasNoMes(2027, 2), diasNoMes(2028, 2), diasNoMes(2026, 12), diasNoMes(2027, 4)], [28, 29, 31, 30]);
  assert.deepEqual(normalizarPremissas({ jornada6Min: -5, jornada5Min: 2000, diasMes: 40 }), PREMISSAS_PADRAO);
  assert.deepEqual(normalizarPremissas({ jornada6Min: 440, jornada5Min: 528, diasMes: 28 }), { jornada6Min: 440, jornada5Min: 528, diasMes: 28 });
  const fev = calcularCapacidade(47, prem(504, 504, 28));
  assert.equal(horasTexto(fev.s6.horasMes), horasTexto(2368.8 * 4));   // 28 dias = 4 semanas
});

test('funcionários únicos e consolidado por gestor com total geral dos filtros', () => {
  const p = (id, gestor, extra = {}) => ({ id, nome: 'Pessoa ' + id, gestor, municipio: 'Cidade A', cargo: 'Técnico', ...extra });
  const lista = [p('1', 'Gestor A'), p('2', 'Gestor A'), p('3', 'Gestor B'), p('1', 'Gestor A'), p('4', ''), p('5', 'Gestor A')];
  assert.equal(funcionariosUnicos(lista).length, 5);
  const c = consolidar(lista, 'gestor', prem(504, 504));
  assert.deepEqual(c.grupos.map(g => [g.grupo, g.n]), [['Gestor A', 3], ['Gestor B', 1], ['Sem gestor', 1]]);
  assert.deepEqual([c.total.grupo, c.total.n], ['Total geral', 5]);
  assert.equal(c.grupos.reduce((s, g) => s + g.n, 0), c.total.n);
  perto(c.grupos.reduce((s, g) => s + g.horasFaltantesSemana, 0), c.total.horasFaltantesSemana);
  // Cada gestor arredonda para cima: a soma das linhas (1 + 1 + 1) passa do total (1).
  assert.deepEqual([c.grupos.map(g => g.contratacoes), c.total.contratacoes], [[1, 1, 1], 1]);
  assert.deepEqual(consolidar(lista, 'municipio', prem(504, 504)).grupos.map(g => [g.grupo, g.n]), [['Cidade A', 5]]);
  assert.deepEqual(consolidar([], 'gestor').total.n, 0);
  // Filtro de um ou mais gestores (o mesmo componente das outras telas) antes do cálculo.
  const pessoas = [p('a', 'Gestor A'), p('b', 'Gestor B'), p('c', 'Gestor C')].map(x => ({ ...x, name: x.nome }));
  assert.equal(consolidar(filtrarFuncionarios(pessoas, { manager: ['Gestor A', 'Gestor C'] })).total.n, 2);
  assert.ok(CAMPOS.some(x => x.key === 'team'));
});

test('tabela comparativa e linha do consolidado: os indicadores pedidos, formatados', () => {
  const r = calcularCapacidade(47, prem(504, 504));
  const l = Object.fromEntries(linhasComparativo(r).map(x => [x.indicador, x]));
  for (const nome of ['Funcionários', 'Dias trabalhados por funcionário na semana', 'Dias de folga por funcionário na semana', 'Jornadas trabalhadas por semana',
    'Jornadas trabalhadas no mês (estimativa)', 'Média estimada de funcionários trabalhando por dia', 'Horas trabalhadas por dia (média)', 'Horas trabalhadas por semana', 'Horas trabalhadas no mês (estimativa)']) assert.ok(l[nome], nome);
  assert.deepEqual([formatar(l['Horas trabalhadas por semana'].faltante, 'h'), pct(l['Horas trabalhadas por semana'].reducao)], ['394h48', '16,67%']);
  assert.equal(formatar(l['Média estimada de funcionários trabalhando por dia'].v6, 'dec'), '40,29');
  const g = consolidar(Array.from({ length: 47 }, (_, i) => ({ id: 'x' + i, gestor: 'Gestor A' })), 'gestor', prem(504, 504)).total;
  assert.equal(CAB_GRUPOS.length + 1, linhaGrupo(g).length);
  assert.deepEqual(linhaGrupo(g), ['Total geral', '47', '282', '235', '40,29', '33,57', '6,71', '2.368h48', '1.974h00', '394h48', '10.152h00', '8.460h00', '1.692h00', '16,67%', '57', '10']);
});

test('gráfico de barras: valor escrito em cada barra, rótulo acessível, texto escapado e sem estilo em linha', () => {
  const svg = graficoBarras({ titulo: 'Horas <x>', itens: [{ rotulo: '6x1', valor: 2368.8, texto: '2.368h48', classe: 's6' }, { rotulo: '<b>5x2</b>', valor: 0, texto: '0h00', classe: 's5' }] });
  assert.match(svg, /aria-label="Horas &lt;x&gt;: 6x1 2\.368h48, &lt;b&gt;5x2&lt;\/b&gt; 0h00"/);
  assert.match(svg, />2\.368h48</); assert.match(svg, /class="an-bar s6"/);
  assert.doesNotMatch(svg, /class="an-bar s5"/);   // valor zero: sem barra, só o texto
  assert.doesNotMatch(svg, /<b>5x2/); assert.doesNotMatch(svg, /style=/); assert.doesNotMatch(svg, /NaN/);
});

test('página: para todos os perfis no seu escopo, só leitura e sem ler a escala', () => {
  const html = read('index.html'), app = read('js/app.js'), page = read('js/analise-page.js'), calc = read('js/analise-capacidade.js');
  assert.match(html, /<button id="bAnalysis" hidden>Análise<\/button>/);
  assert.match(html, /id="analysisPage" hidden/);
  for (const id of ['anManager', 'anCity', 'anRole', 'anSector', 'anTeam', 'anEmp', 'anH6', 'anH5', 'anMes', 'anExport', 'anChips', 'anCards', 'anComparativo', 'anGraficos', 'anGrupos', 'anDim'])
    assert.match(html, new RegExp('id="' + id + '"'));
  for (const velho of ['anCarga', 'anFolga', 'anNec', 'anDeficit', 'data-antipo']) assert.doesNotMatch(html, new RegExp(velho));
  assert.match(app, /\$\('#bAnalysis'\)\.hidden=false;/);
  assert.match(app, /\['analysis','analysisPage','bAnalysis'\]/);
  assert.match(app, /if\(soConsulta\(\)&&page!=='analysis'\)page='schedule';/);
  // Só a quantidade: os ativos que a conta já recebe do banco (RLS); nada de journeys, info() ou horários.
  const loader = app.slice(app.indexOf('const analysisPeople='), app.indexOf('const analysisPage='));
  assert.match(loader, /ativos\(\)\.map\(e=>/);
  assert.doesNotMatch(loader, /journeys|info\(|S\.rec|horario|draft/);
  for (const src of [page, calc]) {
    assert.doesNotMatch(src, /\b(rpc|journeys|saveJourney|saveScheduleBatch|\.insert\(|\.update\(|\.delete\(|\.upsert\(|localStorage)/);
    assert.doesNotMatch(src, /style="/);
  }
  assert.match(page, /média estimada/i); assert.match(page, /\(estimativa\)/);
  assert.match(html, /app\.js\?v=(capacidade|tabela-equipe)/); assert.match(html, /style\.css\?v=(capacidade|tabela-equipe)/);
  assert.match(app, /analise-page\.js\?v=capacidade/); assert.match(page, /analise-capacidade\.js\?v=capacidade/);
});

test('planilha: fórmulas do Excel (premissas na aba Comparativo), total geral por soma e formato numérico por célula', () => {
  const page = read('js/analise-page.js'), ext = read('js/extracoes.js');
  assert.match(page, /name: 'Comparativo'/); assert.match(page, /name: 'Funcionários'/); assert.match(page, /name: 'Premissas'/);
  assert.match(page, /ROUNDUP\(ROUND\(/); assert.match(page, /MAX\(0,/); assert.match(page, /Comparativo!\$B\$/);
  assert.match(page, /f\('SUM\(B' \+ R \+ ':B' \+ ultima \+ '\)'/);
  assert.match(page, /onExport\?\.\('Análise 6x1 × 5x2'\)/);
  assert.match(ext, /const cellFmts = raw\.map/);
  assert.match(ext, /else if \(cellFmts\[r\]\[i\] \|\| c\.numFmt\) cell\.numFmt = cellFmts\[r\]\[i\] \|\| c\.numFmt;/);
});
