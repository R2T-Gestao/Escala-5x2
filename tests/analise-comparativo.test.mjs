// Página Análise: comparativo 6x1 (simulada) × 5x2 (escalada). Exemplos da especificação e casos de borda.
// Nomes e matrículas fictícios.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calcularComparativo, porGrupo, resumoGerencial, teorico, periodoDe, periodoVizinho, datasEntre, faixaSemanas, composicao,
  horasTexto, pct, chave, DIMENSOES, FOLGAS_6X1 } from '../js/analise-escala.js';
import { graficoAgrupado, graficoPerdas, escalaRedonda, LINHAS } from '../js/analise-page.js';
import { filtrarFuncionarios, CAMPOS } from '../js/filtros-funcionarios.js';
import { indexarHorarios, horarioEm, horarioNoDia } from '../js/jornada-horario.js';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const perto = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, a + ' ≠ ' + b);
const SEMANA = datasEntre(new Date(2027, 0, 4), new Date(2027, 0, 10));   // segunda 04/01/2027 a domingo 10/01/2027
// Pessoa com um código por data (lista na ordem das datas) e a mesma jornada todos os dias.
const pessoa = (i, codigos, horas = 8.4, extra = {}) => ({ id: 'p' + i, nome: 'Pessoa ' + i, matricula: String(1000 + i), gestor: 'Gestor A', setor: 'Setor X', municipio: 'Cidade A', cargo: 'Técnico', equipe_escala: '',
  dias: Object.fromEntries(SEMANA.map((k, j) => [k, { codigo: codigos[j], horas }])), ...extra });
const CINCO_DOIS = ['T', 'T', 'T', 'T', 'T', 'D', 'D'];

test('exemplo da especificação: 47 pessoas numa semana cheia (282 × 235 dias-pessoa, 2.068h × 1.974h)', () => {
  const pessoas = Array.from({ length: 47 }, (_, i) => pessoa(i, CINCO_DOIS));
  const r = calcularComparativo({ pessoas, datas: SEMANA, premissas: { carga6x1: 44, folga6x1: 'proporcional' } }), t = r.totais;
  perto(t.dp6, 282); assert.equal(t.dp5, 235); perto(t.reducaoDp, 47);
  perto(t.dsr6, 47); assert.equal(t.dsr5, 94);
  assert.equal(t.mediaPessoasDia6.toFixed(2), '40.29'); assert.equal(t.mediaPessoasDia5.toFixed(2), '33.57');
  assert.equal(t.reducaoDpPct.toFixed(2), '16.67');
  perto(t.h6, 2068); perto(t.h5, 1974); perto(t.reducaoH, 94);
  assert.equal(t.reducaoHPct.toFixed(2), '4.55');
  assert.equal(horasTexto(t.h6), '2.068h00'); assert.equal(horasTexto(t.h5), '1.974h00');
  // Decomposição: −344h40 (menos dias) + 250h40 (jornada maior) = −94h.
  const d = r.decomposicao;
  assert.equal(d.efeitoQuadro, 0);
  assert.equal(horasTexto(d.efeitoDias), '−344h40'); assert.equal(horasTexto(d.efeitoJornada), '250h40');
  perto(d.efeitoQuadro + d.efeitoDias + d.efeitoJornada, -94); assert.equal(d.confere, true);
  // Cobertura: média 6x1 = 47 × 6/7 todos os dias; 5x2 = 47 de segunda a sexta e 0 no fim de semana.
  assert.equal(r.cobertura[0].media5, 47); assert.equal(r.cobertura[5].media5, 0);
  perto(r.cobertura[6].media6, 47 * 6 / 7);
  assert.equal(r.segSex.media5, 47); assert.equal(r.segSex.datas, 5);
  // Referência teórica igual ao calculado numa semana cheia.
  const te = teorico(47);
  assert.deepEqual([te.dp6, te.dp5, te.dsr6, te.dsr5, te.h6, te.h5], [282, 235, 47, 94, 2068, 1974]);
  assert.equal(te.reducaoHPct.toFixed(2), '4.55');
});

test('exemplo da especificação: 700 h × 600 h = redução de 14,29% e capacidade mantida de 85,71%', () => {
  const pessoas = Array.from({ length: 10 }, (_, i) => pessoa(i, CINCO_DOIS, 12));
  const t = calcularComparativo({ pessoas, datas: SEMANA, premissas: { carga6x1: 70 } }).totais;
  perto(t.h6, 700); perto(t.h5, 600);
  assert.equal(pct(t.reducaoHPct, 2), '14,29%'); assert.equal(pct(t.capacidadeMantida, 2), '85,71%');
});

test('folga da 6x1: no domingo ou no 1º DSR da pessoa dá dias inteiros; a proporcional dá 6/7 por dia', () => {
  const p = [pessoa(1, ['T', 'D', 'T', 'T', 'T', 'T', 'D'])];
  const dom = calcularComparativo({ pessoas: p, datas: SEMANA, premissas: { folga6x1: 'domingo' } });
  assert.equal(dom.totais.dp6, 6); assert.equal(dom.cobertura[6].media6, 0); assert.equal(dom.cobertura[1].media6, 1);
  const dsr = calcularComparativo({ pessoas: p, datas: SEMANA, premissas: { folga6x1: 'dsr_atual' } });
  assert.equal(dsr.totais.dp6, 6); assert.equal(dsr.cobertura[1].media6, 0); assert.equal(dsr.cobertura[6].media6, 1);
  const prop = calcularComparativo({ pessoas: p, datas: SEMANA });
  perto(prop.totais.dp6, 6); perto(prop.cobertura[3].media6, 6 / 7);
  // Base da planilha: uma linha por pessoa, data e cenário; a soma da coluna Trabalho fecha com os dias-pessoa.
  assert.equal(prop.base.length, 14);
  perto(prop.base.filter(b => b.escala === '6x1 simulado').reduce((s, b) => s + b.trabalho, 0), 6, 1e-3);
  assert.equal(prop.base.filter(b => b.escala === '5x2 escalado' && b.situacao === 'T').length, 5);
  assert.deepEqual(Object.keys(FOLGAS_6X1), ['proporcional', 'domingo', 'dsr_atual']);
});

test('férias, afastamento, feriado e FC saem dos dois cenários; sem lançamento também, e aparece na qualidade', () => {
  const p = [pessoa(1, ['F', 'F', 'T', 'T', 'T', 'D', 'D']), pessoa(2, ['AF', 'FE', 'T', 'FC', 'T', 'D', '']), pessoa(3, CINCO_DOIS)];
  const r = calcularComparativo({ pessoas: p, datas: SEMANA, premissas: { folga6x1: 'proporcional' } }), t = r.totais;
  assert.equal(t.diasDisponiveis, 5 + 3 + 7);
  assert.equal(t.dp5, 3 + 2 + 5);
  perto(t.dp6, (5 + 3 + 7) * 6 / 7);
  assert.deepEqual([r.qualidade.ferias, r.qualidade.afastamento, r.qualidade.feriado, r.qualidade.folgaFeriado, r.qualidade.semLancamento], [2, 1, 1, 1, 1]);
  assert.equal(r.qualidade.pessoasSemLancamento, 1);
  assert.ok(resumoGerencial(r).some(x => /sem lançamento/.test(x)));
  // Por grupo: a soma dos grupos fecha com o total.
  p[1].gestor = ''; const g = porGrupo(r, 'gestor');
  assert.ok(g.some(x => x.grupo === 'Sem gestor'));
  perto(g.reduce((s, x) => s + x.h5, 0), t.h5); perto(g.reduce((s, x) => s + x.dp6, 0), t.dp6);
  assert.equal(g.reduce((s, x) => s + x.n, 0), 3);
  assert.deepEqual(Object.keys(DIMENSOES), ['gestor', 'setor', 'municipio', 'cargo', 'equipe_escala']);
});

test('período: semana de segunda a domingo, mês de 28 a 31 dias, ciclo da função do sistema e semanas incompletas', () => {
  const s = periodoDe('semana', new Date(2027, 0, 7));
  assert.equal(chave(s.inicio), '2027-01-04'); assert.equal(chave(s.fim), '2027-01-10');
  assert.equal(chave(periodoVizinho(s, 1).inicio), '2027-01-11');
  const dias = m => datasEntre(periodoDe('mes', m).inicio, periodoDe('mes', m).fim).length;
  assert.deepEqual([dias(new Date(2027, 1, 10)), dias(new Date(2028, 1, 10)), dias(new Date(2027, 3, 1)), dias(new Date(2027, 0, 20))], [28, 29, 30, 31]);
  const ciclo = periodoDe('ciclo', new Date(2027, 0, 20), d => ({ start: new Date(d.getFullYear(), d.getMonth() - (d.getDate() < 16), 16), end: new Date(d.getFullYear(), d.getMonth() + (d.getDate() >= 16), 15) }));
  assert.equal(chave(ciclo.inicio), '2027-01-16'); assert.equal(chave(ciclo.fim), '2027-02-15');
  const comp = composicao(datasEntre(ciclo.inicio, ciclo.fim));
  assert.equal(comp.dias, 31); assert.equal(comp.porDia.reduce((a, b) => a + b, 0), 31);
  assert.equal(comp.porDia[5], 5);   // 16/01/2027 é sábado: 5 sábados no ciclo
  const faixa = faixaSemanas(ciclo.inicio, ciclo.fim);
  assert.equal(chave(faixa.inicio), '2027-01-11'); assert.equal(chave(faixa.fim), '2027-02-21');
  // Semanas incompletas nas pontas: só as datas do período entram na conta.
  const datas = datasEntre(new Date(2027, 0, 6), new Date(2027, 0, 10));
  const r = calcularComparativo({ pessoas: [pessoa(1, CINCO_DOIS)], datas });
  assert.equal(r.semanas.length, 1); assert.equal(r.semanas[0].parcial, true); assert.equal(r.semanas[0].dias, 5);
  assert.equal(r.totais.dp5, 3); assert.equal(r.totais.datas, 5);
  assert.match(LINHAS.semanas(r)[0][0], /incompleta: 5 de 7/);
});

test('horas: jornada de cada dia da semana e turno que passa da meia-noite contam no dia da entrada', () => {
  const idx = indexarHorarios([{ id: 1, funcionario_id: 'p1', vigente_desde: '2026-12-14', carga_min: 480, almoco_min: 60, entrada_min: 22 * 60, inicio_almoco_min: 2 * 60,
    horarios_dia: { 6: { carga: 240, almoco: 0, entrada: 8 * 60, inicio_almoco: null } } }]);
  assert.equal(horarioNoDia(horarioEm(idx, 'p1', '2027-01-04'), 1).carga / 60, 8);   // segunda, 22:00 → 07:00
  assert.equal(horarioNoDia(horarioEm(idx, 'p1', '2027-01-09'), 6).carga / 60, 4);   // sábado diferente
  const app = read('js/app.js');
  assert.match(app, /horarioNoDia\(horarioEm\(S\.hours,e\.id,k\),d\.getDay\(\)\)/);
  assert.match(app, /horas:h\.carga\/60/);
});

test('filtro de equipe da escala (041) no componente de filtros', () => {
  assert.ok(CAMPOS.some(c => c.key === 'team'));
  const lista = [{ id: 'a', name: 'A', equipe_escala: 'Equipe 1' }, { id: 'b', name: 'B', equipe_escala: '' }, { id: 'c', name: 'C', equipe_escala: 'Equipe 2' }];
  assert.deepEqual(filtrarFuncionarios(lista, { team: ['Equipe 1'] }).map(e => e.id), ['a']);
  assert.deepEqual(filtrarFuncionarios(lista, {}).map(e => e.id), ['a', 'b', 'c']);
});

test('gráficos: valor escrito em cada barra, rótulo acessível, texto escapado e sem estilo em linha', () => {
  const svg = graficoAgrupado({ titulo: 'T <x>', categorias: ['Seg', 'Ter'], series: [{ nome: '6x1 (simulada)', classe: 's6', valores: [40.29, 40.29] }, { nome: '5x2 (escalada)', classe: 's5', valores: [47, 0] }] });
  assert.match(svg, /aria-label="T &lt;x&gt;\. Seg: 6x1 \(simulada\) 40,3/);
  assert.match(svg, />47,0</); assert.match(svg, /class="an-bar s6"/);
  assert.doesNotMatch(svg, /style=/);
  const h = graficoPerdas({ titulo: 'Perda', itens: [{ rotulo: '<b>Gestor</b>', valor: 10, texto: '−10h00' }] });
  assert.match(h, /&lt;b&gt;Gestor/); assert.doesNotMatch(h, /<b>Gestor/);
  assert.deepEqual([escalaRedonda(0), escalaRedonda(43), escalaRedonda(180), escalaRedonda(2068)], [1, 50, 200, 5000]);
});

test('página: botão para todos os perfis (cada um no seu escopo), só leitura e 6x1 sempre rotulada como simulada', () => {
  const html = read('index.html'), app = read('js/app.js'), page = read('js/analise-page.js'), calc = read('js/analise-escala.js');
  assert.match(html, /<button id="bAnalysis" hidden>Análise<\/button>/);
  assert.match(html, /id="analysisPage" hidden/);
  for (const id of ['anManager', 'anCity', 'anRole', 'anSector', 'anTeam', 'anEmp', 'anCarga', 'anFolga', 'anExport', 'anChips']) assert.match(html, new RegExp('id="' + id + '"'));
  assert.match(app, /\$\('#bAnalysis'\)\.hidden=false;/);
  assert.match(app, /\['analysis','analysisPage','bAnalysis'\]/);
  assert.match(app, /if\(soConsulta\(\)&&page!=='analysis'\)page='schedule';/);
  // Os dados vêm só da leitura da escala (RLS do banco: cada perfil recebe só os funcionários dele); S.rec volta no finally.
  assert.match(app, /const rows=await journeys\(/);
  assert.match(app, /finally\{S\.rec=saved\}/);
  assert.match(app, /ativos\(\)\.map\(e=>/);
  for (const src of [page, calc]) {
    assert.doesNotMatch(src, /\b(rpc|saveJourney|saveScheduleBatch|\.insert\(|\.update\(|\.delete\(|\.upsert\()/);
    assert.doesNotMatch(src, /style="/);
  }
  assert.match(page, /6x1 \(simulada\)/); assert.match(page, /6x1 sim\./);
  assert.match(calc, /simulada por cálculo/);
  assert.ok(resumoGerencial(calcularComparativo({ pessoas: [pessoa(1, CINCO_DOIS)], datas: SEMANA })).some(x => /simulada/.test(x)));
  assert.match(html, /app\.js\?v=(analise|deficit)/); assert.match(html, /style\.css\?v=(analise|deficit)/);
  assert.match(app, /analise-page\.js\?v=(analise|deficit)/);
});

test('planilha: aba Base em tabela do Excel, fórmulas CONT.SES/SOMASES de conferência e premissas', () => {
  const page = read('js/analise-page.js'), ext = read('js/extracoes.js');
  assert.match(ext, /name: sheet\.tableName \|\| 'Tabela' \+ \(index \+ 1\)/);
  assert.match(page, /name: 'Base', tableName: 'Base'/);
  for (const c of ['Matrícula', 'Data', 'Escala', 'Situação', 'Trabalho', 'HorasDec']) assert.match(page, new RegExp("header: '" + c + "'"));
  assert.match(page, /SUMIFS\(/); assert.match(page, /COUNTIFS\(/);
  assert.match(page, /=CONT\.SES\(Base\[Escala\];"5x2 escalado";Base\[Situação\];"T"\)/);
  assert.match(page, /=SOMASES\(Base\[HorasDec\];Base\[Escala\];"6x1 simulado"\)/);
  assert.match(page, /name: 'Premissas'/);
  assert.match(page, /onExport\?\.\('Análise 6x1 × 5x2'\)/);
});
