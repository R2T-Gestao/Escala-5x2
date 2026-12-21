// "Baixar apresentação (PowerPoint)" da página Análise: um arquivo .pptx widescreen 16:9, com gráficos e tabelas
// nativos (editáveis no PowerPoint), montado no navegador com a biblioteca PptxGenJS. Usa só os resultados já
// calculados em analise-capacidade.js para os filtros e as premissas escolhidos: nenhuma regra nova de cálculo.
// A cobertura de segunda a domingo é a média por dia do modelo (dias trabalhados por semana ÷ 7) em cada dia,
// porque o modelo não define em que dia caem as folgas.
import { TAMANHOS, SEMANAS_MES, linhasComparativo, formatar, horasTexto, num, pct, qtd, qtdUnidade, comSinal } from './analise-capacidade.js?v=pptx';

// Biblioteca oficial PptxGenJS (com JSZip), carregada só quando necessária e conferida por SRI.
const PPTXGEN = {
  src: 'https://cdn.jsdelivr.net/npm/pptxgenjs@4.0.1/dist/pptxgen.bundle.js',
  integrity: 'sha384-qb0Xhi7LLYpvW1HCK6oMrmDLSY9sy7vwm6ZlV6KjtrlL9yg30+YN4neTwnmX+Kp8',
};
let carregando = null;
export function carregarPptxGen(doc = globalThis.document) {
  if (globalThis.PptxGenJS) return Promise.resolve(globalThis.PptxGenJS);
  carregando ??= new Promise((resolve, reject) => {
    const script = doc.createElement('script');
    Object.assign(script, { src: PPTXGEN.src, integrity: PPTXGEN.integrity, crossOrigin: 'anonymous', async: true });
    script.onload = () => (globalThis.PptxGenJS ? resolve(globalThis.PptxGenJS) : reject(new Error('Biblioteca de apresentações indisponível.')));
    script.onerror = () => { carregando = null; reject(new Error('Não foi possível carregar a biblioteca de apresentações. Verifique a conexão.')); };
    doc.head.append(script);
  });
  return carregando;
}

// Identidade visual: azul-marinho e vermelho da R2 Telecom; as séries usam as mesmas cores da página (6x1, 5x2,
// déficit e 5x2 com adicionais), validadas para daltonismo.
export const CORES = Object.freeze({
  navy: '0A2257', red: 'E30613', yellow: 'FFC800', tx: '1D2733', mut: '5D6B7C', bd: 'DFE5EE', soft: 'F4F6FA', white: 'FFFFFF', capaTx: 'C9D6EA',
  s6: '3346B8', s5: '1A8CF0', def: 'E0642C', apos: '00A888', cinza: '9AA6B8',
});
const C = CORES, F = 'Calibri', W = 13.333, MX = 0.6, CW = W - 2 * MX;
const DIAS_SEMANA = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];

// Opções novas a cada chamada (a PptxGenJS altera os objetos de opções que recebe).
const txt = (o = {}) => ({ fontFace: F, margin: 0, isTextBox: true, color: C.tx, ...o });
const arred = (v, c = 2) => Math.round((Number(v) || 0) * 10 ** c) / 10 ** c;
const inteiros = vs => vs.every(v => Math.abs(v - Math.round(v)) < 1e-9);
const fmtQtd = vs => (inteiros(vs) ? '#,##0' : '#,##0.00');
const FMT_H = '#,##0"h"';
const plural = (v, um, varios) => qtd(v) + ' ' + (Math.abs(v - 1) < 1e-9 ? um : varios);

// Card de indicador: rótulo com marcador da série, valor em destaque e nota.
function cartao(slide, pptx, { x, y, w, h = 1.55, rotulo, valor, nota = '', cor = null, tam = 28 }) {
  slide.addShape(pptx.ShapeType.roundRect, { x, y, w, h, fill: { color: C.soft }, line: { color: C.bd, width: 0.75 }, rectRadius: 0.08 });
  if (cor) slide.addShape(pptx.ShapeType.roundRect, { x: x + 0.22, y: y + 0.24, w: 0.15, h: 0.15, fill: { color: cor }, line: { color: cor, width: 0 }, rectRadius: 0.03 });
  slide.addText(rotulo, txt({ x: x + (cor ? 0.47 : 0.22), y: y + 0.14, w: w - (cor ? 0.69 : 0.44), h: 0.36, fontSize: 12, bold: true, color: C.mut, valign: 'middle' }));
  slide.addText(valor, txt({ x: x + 0.22, y: y + 0.52, w: w - 0.44, h: 0.6, fontSize: tam, bold: true, color: C.navy, valign: 'middle' }));
  if (nota) slide.addText(nota, txt({ x: x + 0.22, y: y + 1.12, w: w - 0.44, h: Math.max(0.3, h - 1.2), fontSize: 11, color: C.mut, valign: 'top' }));
}

// Colunas de uma série com uma cor por coluna (6x1, 5x2, 5x2 com adicionais): rótulo de dados em cima de cada coluna.
function colunas(slide, pptx, { x, y, w, h, titulo, itens, formato }) {
  slide.addChart(pptx.ChartType.bar, [{ name: titulo, labels: itens.map(i => i.rotulo), values: itens.map(i => i.valor) }], {
    x, y, w, h, barDir: 'col', barGapWidthPct: 70, chartColors: itens.map(i => i.cor),
    showTitle: true, title: titulo, titleFontFace: F, titleFontSize: 14, titleColor: C.navy, titleAlign: 'left',
    showValue: true, dataLabelPosition: 'outEnd', dataLabelFormatCode: formato, dataLabelFontFace: F, dataLabelFontSize: 13, dataLabelFontBold: true, dataLabelColor: C.tx,
    catAxisLabelFontFace: F, catAxisLabelFontSize: 13, catAxisLabelColor: C.tx, catAxisLineColor: 'B9C3D0', catGridLine: { style: 'none' },
    valAxisHidden: true, valAxisMinVal: 0, valGridLine: { style: 'none' }, showLegend: false,
  });
}

// Colunas agrupadas com várias séries (cobertura de segunda a domingo; por grupo).
function agrupadas(slide, pptx, { x, y, w, h, titulo, labels, series, formato, barDir = 'col', rotulos = true, tamRotulo = 11 }) {
  slide.addChart(pptx.ChartType.bar, series.map(s => ({ name: s.nome, labels, values: s.valores })), {
    x, y, w, h, barDir, barGrouping: 'clustered', barGapWidthPct: 60, chartColors: series.map(s => s.cor),
    showTitle: !!titulo, title: titulo || '', titleFontFace: F, titleFontSize: 14, titleColor: C.navy, titleAlign: 'left',
    showValue: rotulos, dataLabelPosition: 'outEnd', dataLabelFormatCode: formato, dataLabelFontFace: F, dataLabelFontSize: tamRotulo, dataLabelColor: C.tx,
    catAxisLabelFontFace: F, catAxisLabelFontSize: 12, catAxisLabelColor: C.tx, catAxisLineColor: 'B9C3D0', catGridLine: { style: 'none' },
    valAxisHidden: true, valAxisMinVal: 0, valGridLine: { style: 'none' }, catAxisOrientation: barDir === 'bar' ? 'maxMin' : 'minMax',
    showLegend: series.length > 1, legendPos: 'b', legendFontFace: F, legendFontSize: 12, legendColor: C.tx,
  });
}

// Tabela no padrão da apresentação: cabeçalho azul-marinho, linhas alternadas, números à direita.
function tabela(slide, { x = MX, y, w = CW, colW, cab, linhas, total = null, tam = 12, alturaLinha = 0.34, texto = [0] }) {
  const borda = { type: 'solid', pt: 0.5, color: C.bd };
  const cel = (v, o = {}) => ({ text: String(v ?? ''), options: { fontFace: F, fontSize: tam, color: C.tx, valign: 'middle', border: [borda, borda, borda, borda], ...o } });
  const al = i => (texto.includes(i) ? 'left' : 'right');
  const rows = [cab.map((c, i) => cel(c, { bold: true, color: C.white, fill: { color: C.navy }, align: al(i) })),
    ...linhas.map((l, r) => l.map((v, i) => cel(v, { align: al(i), fill: { color: r % 2 ? C.soft : C.white } }))),
    ...(total ? [total.map((v, i) => cel(v, { bold: true, color: C.navy, align: al(i), fill: { color: 'E6ECF5' } }))] : [])];
  slide.addTable(rows, { x, y, w, colW, rowH: alturaLinha, margin: [3, 6, 3, 6], autoPage: false });
}

function titulo(slide, texto, sub = '') {
  slide.addText(texto, { placeholder: 'title' });
  if (sub) slide.addText(sub, { placeholder: 'sub' });
}

function nota(slide, texto, y = 6.55) {
  slide.addText(texto, txt({ x: MX, y, w: CW, h: 0.32, fontSize: 11, italic: true, color: C.mut, valign: 'top' }));
}

function topicos(slide, itens, { x, y, w, h, tam = 14 }) {
  slide.addText(itens.map((t, i) => ({ text: t, options: { bullet: { indent: 16 }, breakLine: i < itens.length - 1, paraSpaceAfter: 8 } })),
    txt({ x, y, w, h, fontSize: tam, color: C.tx, valign: 'top' }));
}

// Quadro de pessoal: solos (funções com peso 1) e funcionários em dupla (peso 2, 2 funcionários = 1 equipe).
export function quadroPessoal(funcoes = []) {
  const solos = funcoes.filter(f => f.peso !== 2).reduce((s, f) => s + f.n, 0), emDupla = funcoes.filter(f => f.peso === 2).reduce((s, f) => s + f.n, 0);
  return { solos, emDupla, duplas: emDupla / 2 };
}

// Monta a apresentação na instância da PptxGenJS. d = { t (total), grupos, dimensao (rótulo), filtros (texto),
// funcoes (funcoesComPeso), logo ('image/png;base64,...' ou null), data ('dd/mm/aaaa'), carimbo }.
export function montarPptx(pptx, d) {
  const { t, grupos = [], dimensao = 'Grupo', filtros = '', funcoes = [], logo = null, data = '', carimbo = '' } = d;
  const u = t.unidade, s = u.tamanho, e = u.emEquipes, p = t.premissas, s6 = t.s6, s5 = t.s5, quadro = quadroPessoal(funcoes), dimm = dimensao.toLowerCase();
  const h6 = horasTexto(p.jornada6), h5 = horasTexto(p.jornada5), cenario = p.jornada5 === 42 ? ' (transição)' : p.jornada5 === 40 ? ' (final)' : '';
  const unid = v => qtdUnidade(v, u), func = v => plural(v, 'funcionário', 'funcionários');
  const aposH = t.equipesHoras > 0, aposD = t.equipesDiarias > 0, mediaAposD = t.diasAposU / 7;

  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = 'R2 Telecom';
  pptx.company = 'R2 Telecom';
  pptx.title = 'Capacidade operacional 6x1 × 5x2';
  pptx.subject = 'Análise 6x1 × 5x2 · ' + filtros;
  pptx.theme = { headFontFace: F, bodyFontFace: F };

  const logoObj = (x, y, w) => (logo ? [{ image: { x, y, w, h: w * 153 / 273, data: logo } }] : []);
  pptx.defineSlideMaster({ title: 'R2_CAPA', background: { color: C.navy }, objects: [] });
  pptx.defineSlideMaster({
    title: 'R2_CONTEUDO', background: { color: C.white }, margin: [0.5, 0.6, 0.6, 0.6],
    objects: [
      ...logoObj(11.75, 0.32, 0.98),
      { text: { text: 'R2 Telecom · Capacidade operacional 6x1 × 5x2' + (data ? ' · ' + data : ''), options: { x: MX, y: 7.02, w: 9, h: 0.3, fontFace: F, fontSize: 10, color: C.mut, margin: 0 } } },
      { placeholder: { options: { name: 'title', type: 'title', x: MX, y: 0.34, w: 10.9, h: 0.62, fontFace: F, fontSize: 28, bold: true, color: C.navy, align: 'left', valign: 'middle', margin: 0, fit: 'shrink' }, text: '' } },
      { placeholder: { options: { name: 'sub', type: 'body', x: MX, y: 0.96, w: 10.9, h: 0.4, fontFace: F, fontSize: 14, color: C.mut, align: 'left', valign: 'top', margin: 0 }, text: '' } },
    ],
    slideNumber: { x: 12.13, y: 7.02, w: 0.6, h: 0.3, fontFace: F, fontSize: 10, color: C.mut, align: 'right' },
  });
  const nova = secao => pptx.addSlide({ masterName: 'R2_CONTEUDO', sectionTitle: secao });

  // ── Visão geral ──
  pptx.addSection({ title: 'Visão geral' });
  const capa = pptx.addSlide({ masterName: 'R2_CAPA', sectionTitle: 'Visão geral' });
  capa.addShape(pptx.ShapeType.roundRect, { x: MX, y: 0.6, w: 2.3, h: 1.4, fill: { color: C.white }, line: { color: C.white, width: 0 }, rectRadius: 0.1 });
  if (logo) capa.addImage({ x: MX + 0.2, y: 0.71, w: 1.9, h: 1.9 * 153 / 273, data: logo, altText: 'R2 Telecom' });
  capa.addText('ANÁLISE DE CAPACIDADE OPERACIONAL', txt({ x: MX, y: 2.55, w: CW, h: 0.4, fontSize: 14, bold: true, color: C.yellow, charSpacing: 2 }));
  capa.addText('Escala 6x1 × 5x2', txt({ x: MX, y: 2.95, w: CW, h: 0.95, fontSize: 48, bold: true, color: C.white }));
  capa.addText('Dias trabalhados, horas, déficit e contratações pela quantidade de funcionários', txt({ x: MX, y: 3.9, w: CW, h: 0.45, fontSize: 18, color: C.capaTx }));
  capa.addText([
    { text: 'Filtros: ', options: { bold: true, color: C.white } }, { text: filtros, options: { color: C.capaTx, breakLine: true } },
    { text: 'Funcionários: ', options: { bold: true, color: C.white } }, { text: qtd(t.n) + ' reais' + (e ? ' = ' + unid(t.equipes) : ''), options: { color: C.capaTx, breakLine: true } },
    { text: 'Jornada: ', options: { bold: true, color: C.white } }, { text: h6 + ' na 6x1 → ' + h5 + cenario + ' na 5x2 · ' + TAMANHOS[s], options: { color: C.capaTx } },
  ], txt({ x: MX, y: 4.75, w: CW, h: 1.2, fontSize: 14, valign: 'top', paraSpaceAfter: 4 }));
  capa.addText((data ? data + ' · ' : '') + carimbo, txt({ x: MX, y: 6.75, w: CW, h: 0.35, fontSize: 11, color: '9FB0CC' }));

  // Resumo executivo.
  const res = nova('Visão geral');
  titulo(res, t.deficitSemana > 0 ? 'A 5x2 reduz ' + pct(t.perdaPct, 1) + ' das horas semanais' : 'A 5x2 não reduz as horas semanais', 'Resumo executivo com os filtros e as premissas selecionados');
  const cw4 = (CW - 3 * 0.3) / 4;
  [
    { rotulo: 'Funcionários reais', valor: qtd(t.n), nota: e ? '= ' + unid(t.equipes) + (t.comPeso ? ' (peso médio ' + num(t.pesoFator, 2) + ')' : '') : 'únicos nos filtros', cor: C.cinza },
    { rotulo: 'Déficit de horas por semana', valor: horasTexto(t.deficitSemana), nota: t.deficitSemana > 0 ? 'perda de ' + pct(t.perdaPct, 2) + ' · ' + horasTexto(t.deficitMes) + ' por mês' : 'sem déficit de horas', cor: C.def },
    { rotulo: 'Para repor as horas', valor: unid(t.equipesHoras), nota: (e ? func(t.pessoasHoras) + ' adicionais · ' : 'adicionais · ') + 'FTE ' + num(t.fte, 2), cor: C.apos },
    { rotulo: 'Para preservar os dias', valor: unid(t.equipesDiarias), nota: (e ? func(t.pessoasDiarias) + ' adicionais · ' : 'adicionais · ') + 'não somar às horas', cor: C.apos },
  ].forEach((k, i) => cartao(res, pptx, { x: MX + i * (cw4 + 0.3), y: 1.6, w: cw4, ...k }));
  colunas(res, pptx, { x: MX, y: 3.45, w: 6.2, h: 3.4, titulo: 'Horas por semana', formato: FMT_H,
    itens: [{ rotulo: '6x1', valor: arred(s6.horasSemana), cor: C.s6 }, { rotulo: '5x2', valor: arred(s5.horasSemana), cor: C.s5 },
      ...(aposH ? [{ rotulo: '5x2 + ' + unid(t.equipesHoras), valor: arred(t.horasApos), cor: C.apos }] : [])] });
  topicos(res, [
    '6x1: ' + qtd(s6.diasSemanaU) + ' dias trabalhados e ' + horasTexto(s6.horasSemana) + ' por semana.',
    '5x2: ' + qtd(s5.diasSemanaU) + ' dias (' + comSinal(t.diariasVariacaoPct, v => pct(v, 1)) + ') e ' + horasTexto(s5.horasSemana) + ' por semana (' + comSinal(-(t.perdaPct || 0), v => pct(v, 1)) + ').',
    'Repor as horas: ' + unid(t.equipesHoras) + (e ? ' (' + func(t.pessoasHoras) + ')' : '') + (aposH ? '; a 5x2 passa a ' + horasTexto(t.horasApos) + ' por semana.' : '.'),
    'Preservar os dias: ' + unid(t.equipesDiarias) + (e ? ' (' + func(t.pessoasDiarias) + ')' : '') + (aposD ? '; a 5x2 volta a ' + qtd(t.diasAposU) + ' dias por semana.' : '.'),
  ], { x: 7.2, y: 3.65, w: 5.5, h: 3.1, tam: 15 });

  // Parâmetros da análise.
  const par = nova('Visão geral');
  titulo(par, 'Parâmetros da análise', 'Filtros e premissas usados em todos os resultados');
  const p2 = funcoes.filter(f => f.peso === 2);
  tabela(par, { y: 1.6, colW: [3.4, CW - 3.4], cab: ['Parâmetro', 'Valor'], tam: 13, alturaLinha: 0.5, texto: [0, 1], linhas: [
    ['Filtros', filtros],
    ['Funcionários', qtd(t.n) + ' reais' + (t.comPeso ? ' = ' + qtd(t.unidades) + ' unidades operacionais' : '') + (s > 1 ? ' = ' + unid(t.equipes) : '')],
    ['Cálculo por equipe', TAMANHOS[s]],
    ['Jornada semanal 6x1', h6 + ' em 6 dias (' + horasTexto(s6.jornadaDia) + ' por dia)'],
    ['Jornada semanal 5x2', h5 + cenario + ' em 5 dias (' + horasTexto(s5.jornadaDia) + ' por dia)'],
    ['Peso por função', p2.length ? 'peso 2 (dupla, funcionários ÷ 2): ' + p2.map(f => f.funcao).join(', ') + ' · peso médio ' + num(t.pesoFator, 2) : 'todas as funções com peso 1'],
    ['Agrupar por', dimensao],
    ['Mês (estimativa)', '52 ÷ 12 = ' + num(SEMANAS_MES, 2) + ' semanas'],
  ] });

  // Quadro de pessoal: funcionários, equipes e solos.
  const qp = nova('Visão geral');
  titulo(qp, 'Quadro de pessoal: ' + func(t.n) + ' = ' + qtd(t.unidades) + ' unidades operacionais', 'Solos contam 1; quem trabalha em dupla (peso 2) conta 0,5: 2 funcionários = 1 equipe');
  const cw3 = (7.6 - 2 * 0.3) / 3;
  [
    { rotulo: 'Funcionários reais', valor: qtd(t.n), nota: 'únicos nos filtros', cor: C.cinza },
    { rotulo: 'Solos (peso 1)', valor: qtd(quadro.solos), nota: '1 unidade operacional cada', cor: C.s6 },
    { rotulo: 'Em dupla (peso 2)', valor: qtd(quadro.emDupla), nota: '= ' + plural(quadro.duplas, 'dupla', 'duplas'), cor: C.s5 },
    { rotulo: 'Unidades operacionais', valor: qtd(t.unidades), nota: 'solos + duplas · base de todos os cálculos', cor: C.navy },
    { rotulo: 'Peso médio', valor: num(t.pesoFator, 2), nota: 'funcionários ÷ unidades operacionais', cor: C.cinza },
    s > 1 ? { rotulo: 'Equipes (' + u.tipo + ')', valor: qtd(t.equipes), nota: 'unidades operacionais ÷ ' + s, cor: C.navy }
      : { rotulo: 'Cálculo por equipe', valor: 'Individual', nota: 'resultados em ' + u.varios, cor: C.cinza, tam: 24 },
  ].forEach((k, i) => cartao(qp, pptx, { x: MX + (i % 3) * (cw3 + 0.3), y: 1.6 + Math.floor(i / 3) * 1.85, w: cw3, ...k }));
  const fatias = [['Solos', quadro.solos, C.s6], ['Em dupla', quadro.emDupla, C.s5]].filter(f => f[1] > 0);
  qp.addChart(pptx.ChartType.doughnut, [{ name: 'Funcionários', labels: fatias.map(f => f[0]), values: fatias.map(f => f[1]) }], {
    x: 8.6, y: 1.5, w: 4.1, h: 3.9, holeSize: 58, chartColors: fatias.map(f => f[2]), showTitle: true, title: 'Composição do quadro (funcionários)', titleFontFace: F, titleFontSize: 14, titleColor: C.navy,
    showValue: true, showPercent: false, dataLabelColor: C.white, dataLabelFontFace: F, dataLabelFontSize: 13, dataLabelFontBold: true,
    showLegend: true, legendPos: 'b', legendFontFace: F, legendFontSize: 12, legendColor: C.tx,
  });
  if (p2.length) nota(qp, 'Funções com peso 2: ' + p2.map(f => f.funcao + ' (' + qtd(f.n) + ')').join(', ') + '.', 5.4);

  // ── Comparativo 6x1 × 5x2 ──
  pptx.addSection({ title: 'Comparativo 6x1 × 5x2' });
  const comp = nova('Comparativo 6x1 × 5x2');
  titulo(comp, 'Comparativo entre as escalas 6x1 e 5x2', 'Por funcionário e no total' + (e ? ' (dias e médias em ' + u.varios + ')' : ''));
  const lc = linhasComparativo(t);
  tabela(comp, { y: 1.55, colW: [5.4, 1.65, 1.65, 1.85, CW - 10.55], cab: ['Indicador', '6x1 (antes)', '5x2 (depois)', 'Diferença', 'Variação'], tam: 12, alturaLinha: Math.min(0.36, 5.1 / (lc.length + 1)),
    linhas: lc.map(l => [l.indicador, formatar(l.v6, l.tipo), formatar(l.v5, l.tipo), l.dif ? comSinal(l.diferenca, v => formatar(v, l.tipo)) : '', l.dif ? comSinal(l.variacao, v => pct(v, 1)) : '']) });

  // Dias trabalhados: semana e mês.
  const dias = nova('Comparativo 6x1 × 5x2');
  titulo(dias, 'Dias trabalhados: ' + comSinal(-t.diariasMenosSemanaU, qtd) + ' por semana na 5x2 (' + comSinal(t.diariasVariacaoPct, v => pct(v, 1)) + ')', 'Dias trabalhados por semana' + (e ? ' pelas ' + u.varios : '') + ' · análise semanal e mensal');
  colunas(dias, pptx, { x: MX, y: 1.5, w: 7.2, h: 5.2, titulo: 'Dias trabalhados por semana', formato: fmtQtd([s6.diasSemanaU, s5.diasSemanaU]),
    itens: [{ rotulo: '6x1', valor: arred(s6.diasSemanaU), cor: C.s6 }, { rotulo: '5x2', valor: arred(s5.diasSemanaU), cor: C.s5 }] });
  [
    { rotulo: 'Déficit de dias por semana', valor: qtd(t.diariasMenosSemanaU), nota: comSinal(t.diariasVariacaoPct, v => pct(v, 1)) + ' na 5x2', cor: C.def },
    { rotulo: 'Dias trabalhados por mês (estimativa)', valor: qtd(s6.diasMesU) + ' → ' + qtd(s5.diasMesU), nota: '6x1 → 5x2 · ' + comSinal(s5.diasMesU - s6.diasMesU, qtd) + ' por mês', cor: C.s5, tam: 24 },
    { rotulo: 'Por funcionário', valor: '6 → 5 dias', nota: 'folgas por semana: 1 → 2', cor: C.cinza, tam: 24 },
  ].forEach((k, i) => cartao(dias, pptx, { x: 8.2, y: 1.6 + i * 1.75, w: CW - 7.6, ...k }));

  // Análise diária.
  const dia = nova('Comparativo 6x1 × 5x2');
  titulo(dia, 'Média diária: ' + comSinal(-t.mediaDiaDeficitU, v => num(v, 2)) + ' ' + u.varios + ' trabalhando por dia na 5x2', 'Estimativa: dias trabalhados por semana ÷ 7');
  colunas(dia, pptx, { x: MX, y: 1.5, w: 7.2, h: 5.2, titulo: 'Média de ' + u.varios + ' trabalhando por dia', formato: '#,##0.00',
    itens: [{ rotulo: '6x1', valor: arred(s6.mediaDiaU), cor: C.s6 }, { rotulo: '5x2', valor: arred(s5.mediaDiaU), cor: C.s5 }] });
  [
    { rotulo: 'Jornada diária por funcionário', valor: horasTexto(s6.jornadaDia) + ' → ' + horasTexto(s5.jornadaDia), nota: '6x1 → 5x2 · ' + comSinal(t.jornadaDiaDiferenca, horasTexto) + ' por dia', cor: C.s5, tam: 24 },
    { rotulo: 'Horas trabalhadas por dia, em média', valor: horasTexto(s6.horasDia) + ' → ' + horasTexto(s5.horasDia), nota: '6x1 → 5x2 · horas por semana ÷ 7', cor: C.s5, tam: 24 },
    { rotulo: 'Déficit de horas por dia, em média', valor: horasTexto(t.deficitDia), nota: 'déficit semanal ÷ 7', cor: C.def },
  ].forEach((k, i) => cartao(dia, pptx, { x: 8.2, y: 1.6 + i * 1.75, w: CW - 7.6, ...k }));

  // Cobertura de segunda a domingo (média do modelo em cada dia).
  const cob = nova('Comparativo 6x1 × 5x2');
  titulo(cob, 'Cobertura de segunda a domingo', u.Varios + ' trabalhando por dia, em média, em cada dia da semana');
  agrupadas(cob, pptx, { x: MX, y: 1.5, w: CW, h: 4.95, labels: DIAS_SEMANA, formato: '#,##0.00', tamRotulo: 10, series: [
    { nome: '6x1', valores: DIAS_SEMANA.map(() => arred(s6.mediaDiaU)), cor: C.s6 },
    { nome: '5x2', valores: DIAS_SEMANA.map(() => arred(s5.mediaDiaU)), cor: C.s5 },
    ...(aposD ? [{ nome: '5x2 + ' + unid(t.equipesDiarias), valores: DIAS_SEMANA.map(() => arred(mediaAposD)), cor: C.apos }] : [])] });
  nota(cob, 'Estimativa do modelo: em cada dia, dias trabalhados por semana ÷ 7. O modelo não define em que dia caem as folgas; a distribuição real depende da escala lançada.');

  // Horas: semana e mês.
  const hrs = nova('Comparativo 6x1 × 5x2');
  titulo(hrs, 'Horas: ' + comSinal(-t.deficitSemana, horasTexto) + ' por semana e ' + comSinal(-t.deficitMes, horasTexto) + ' por mês na 5x2', 'Horas trabalhadas' + (e ? ' pelas ' + u.varios : '') + ' · ' + h6 + ' na 6x1 e ' + h5 + ' na 5x2');
  colunas(hrs, pptx, { x: MX, y: 1.5, w: 5.95, h: 5.2, titulo: 'Horas por semana', formato: FMT_H,
    itens: [{ rotulo: '6x1', valor: arred(s6.horasSemana), cor: C.s6 }, { rotulo: '5x2', valor: arred(s5.horasSemana), cor: C.s5 }] });
  colunas(hrs, pptx, { x: MX + 6.18, y: 1.5, w: 5.95, h: 5.2, titulo: 'Horas por mês (estimativa)', formato: FMT_H,
    itens: [{ rotulo: '6x1', valor: arred(s6.horasMes), cor: C.s6 }, { rotulo: '5x2', valor: arred(s5.horasMes), cor: C.s5 }] });

  // Déficit de cobertura e perda percentual.
  const dfc = nova('Comparativo 6x1 × 5x2');
  titulo(dfc, t.deficitSemana > 0 ? 'Déficit de cobertura: perda de ' + pct(t.perdaPct, 2) + ' das horas' : 'Sem déficit de horas na 5x2', 'Horas da 6x1 = 100%: parte coberta pela 5x2 e déficit');
  const partes = [['Coberto pela 5x2', arred(Math.min(s5.horasSemana, s6.horasSemana)), C.s5], ['Déficit', arred(t.deficitSemana), C.def]].filter(f => f[1] > 0);
  dfc.addChart(pptx.ChartType.doughnut, [{ name: 'Horas da 6x1 por semana', labels: partes.map(f => f[0]), values: partes.map(f => f[1]) }], {
    x: MX, y: 1.5, w: 5.4, h: 5.2, holeSize: 60, chartColors: partes.map(f => f[2]), showTitle: true, title: 'Horas da 6x1 por semana', titleFontFace: F, titleFontSize: 14, titleColor: C.navy,
    showPercent: true, showValue: false, dataLabelFormatCode: '0.00%', dataLabelColor: C.white, dataLabelFontFace: F, dataLabelFontSize: 14, dataLabelFontBold: true,
    showLegend: true, legendPos: 'b', legendFontFace: F, legendFontSize: 12, legendColor: C.tx,
  });
  const cw2 = (CW - 5.9 - 0.3) / 2;
  [
    { rotulo: 'Déficit por semana', valor: horasTexto(t.deficitSemana), nota: 'horas 6x1 − horas 5x2', cor: C.def },
    { rotulo: 'Déficit por mês (estimativa)', valor: horasTexto(t.deficitMes), nota: 'déficit semanal × 52 ÷ 12', cor: C.def },
    { rotulo: 'Déficit por dia, em média', valor: horasTexto(t.deficitDia), nota: 'déficit semanal ÷ 7', cor: C.def },
    { rotulo: 'Perda de horas', valor: pct(t.perdaPct, 2), nota: 'déficit ÷ horas da 6x1', cor: C.def },
    { rotulo: 'Dias trabalhados a menos', valor: qtd(t.diariasMenosSemanaU), nota: 'por semana' + (e ? ', em ' + u.varios : ''), cor: C.def },
    { rotulo: 'FTE de reposição', valor: num(t.fte, 2), nota: 'déficit ÷ jornada 5x2 (' + h5 + ')', cor: C.cinza },
  ].forEach((k, i) => cartao(dfc, pptx, { x: MX + 5.9 + (i % 2) * (cw2 + 0.3), y: 1.6 + Math.floor(i / 2) * 1.75, w: cw2, ...k }));

  // ── Contratações ──
  pptx.addSection({ title: 'Contratações' });
  const ctr = nova('Contratações');
  titulo(ctr, 'Contratações necessárias na 5x2', 'Dois objetivos diferentes: repor as horas ou preservar os dias trabalhados (escolha um, não some os dois)');
  const painel = (x, rot, eq, pes, linhas) => {
    ctr.addShape(pptx.ShapeType.roundRect, { x, y: 1.6, w: 5.9, h: 4.85, fill: { color: C.soft }, line: { color: C.bd, width: 0.75 }, rectRadius: 0.08 });
    ctr.addShape(pptx.ShapeType.roundRect, { x: x + 0.35, y: 1.98, w: 0.18, h: 0.18, fill: { color: C.apos }, line: { color: C.apos, width: 0 }, rectRadius: 0.03 });
    ctr.addText(rot, txt({ x: x + 0.65, y: 1.85, w: 5, h: 0.44, fontSize: 18, bold: true, color: C.navy, valign: 'middle' }));
    ctr.addText(unid(eq), txt({ x: x + 0.35, y: 2.45, w: 5.2, h: 0.95, fontSize: 48, bold: true, color: C.navy, valign: 'middle' }));
    ctr.addText(e ? '= ' + func(pes) + ' adicionais' : u.Varios + ' adicionais', txt({ x: x + 0.35, y: 3.4, w: 5.2, h: 0.45, fontSize: 18, color: C.tx }));
    topicos(ctr, linhas, { x: x + 0.35, y: 4.1, w: 5.2, h: 2.2, tam: 14 });
  };
  painel(MX, 'Para repor as horas', t.equipesHoras, t.pessoasHoras, [
    'FTE de reposição: ' + num(t.fte, 2) + ' (déficit ÷ ' + h5 + ').',
    'Regra: teto(FTE' + (s > 1 ? ' ÷ ' + s : '') + ')' + (e ? '; funcionários = equipes × ' + qtd(t.pessoasPorEquipe) : '') + '.',
    'Capacidade após: ' + horasTexto(t.horasApos) + ' por semana (' + comSinal(t.saldoSemana, horasTexto) + ' vs. 6x1).',
    'Quadro após: ' + qtd(t.quadroApos) + ' funcionários reais.',
  ]);
  painel(MX + 6.23, 'Para preservar os dias trabalhados', t.equipesDiarias, t.pessoasDiarias, [
    'Dias trabalhados a menos: ' + qtd(t.diariasMenosSemanaU) + ' por semana.',
    'Regra: teto(dias a menos ÷ 5' + (s > 1 ? ' ÷ ' + s : '') + ')' + (e ? '; funcionários = equipes × ' + qtd(t.pessoasPorEquipe) : '') + '.',
    'A 5x2 volta a ' + qtd(t.diasAposU) + ' dias trabalhados por semana (6x1: ' + qtd(s6.diasSemanaU) + ').',
  ]);

  // Antes e depois das contratações.
  const ad = nova('Contratações');
  titulo(ad, 'Antes e depois das contratações', '6x1 (antes), 5x2 (depois) e 5x2 com os adicionais de cada objetivo');
  colunas(ad, pptx, { x: MX, y: 1.5, w: 5.95, h: 4.6, titulo: 'Horas por semana · repor as horas', formato: FMT_H,
    itens: [{ rotulo: '6x1', valor: arred(s6.horasSemana), cor: C.s6 }, { rotulo: '5x2', valor: arred(s5.horasSemana), cor: C.s5 },
      { rotulo: '5x2 + ' + unid(t.equipesHoras), valor: arred(t.horasApos), cor: C.apos }] });
  colunas(ad, pptx, { x: MX + 6.18, y: 1.5, w: 5.95, h: 4.6, titulo: 'Dias trabalhados por semana · preservar os dias', formato: fmtQtd([s6.diasSemanaU, s5.diasSemanaU, t.diasAposU]),
    itens: [{ rotulo: '6x1', valor: arred(s6.diasSemanaU), cor: C.s6 }, { rotulo: '5x2', valor: arred(s5.diasSemanaU), cor: C.s5 },
      { rotulo: '5x2 + ' + unid(t.equipesDiarias), valor: arred(t.diasAposU), cor: C.apos }] });
  ad.addText('Quadro: ' + qtd(t.n) + ' → ' + qtd(t.quadroApos) + ' funcionários reais (' + comSinal(t.pessoasHoras, qtd) + ')', txt({ x: MX + 0.2, y: 6.2, w: 5.6, h: 0.4, fontSize: 14, bold: true, color: C.navy }));
  ad.addText('Quadro: ' + qtd(t.n) + ' → ' + qtd(t.n + t.pessoasDiarias) + ' funcionários reais (' + comSinal(t.pessoasDiarias, qtd) + ')', txt({ x: MX + 6.38, y: 6.2, w: 5.6, h: 0.4, fontSize: 14, bold: true, color: C.navy }));

  // ── Por grupo (Agrupar por) ──
  if (grupos.length > 1) {
    const sec = 'Por ' + dimm;
    pptx.addSection({ title: sec });
    const TOP = 10, top = k => grupos.filter(g => g[k] > 0).slice().sort((a, b) => b[k] - a[k] || b.n - a.n).slice(0, TOP);
    const gd = nova(sec), defs = top('deficitSemana'), pres = top('equipesDiarias');
    titulo(gd, 'Por ' + dimm + ': déficit de horas e adicionais', grupos.length > TOP ? 'Os ' + TOP + ' maiores de ' + grupos.length + '; a tabela a seguir mostra todos' : 'Cada ' + dimm + ' calculado e arredondado separadamente');
    const alto = n => Math.min(5.2, Math.max(3.6, 0.9 + n * 0.42));
    if (defs.length) agrupadas(gd, pptx, { x: MX, y: 1.5, w: 5.95, h: alto(defs.length), barDir: 'bar', titulo: 'Déficit de horas por semana', labels: defs.map(g => g.grupo), formato: FMT_H,
      series: [{ nome: 'Déficit de horas por semana', valores: defs.map(g => arred(g.deficitSemana)), cor: C.def }] });
    if (pres.length) agrupadas(gd, pptx, { x: MX + 6.18, y: 1.5, w: 5.95, h: alto(pres.length), barDir: 'bar', titulo: u.Varios + ' adicionais para preservar os dias', labels: pres.map(g => g.grupo), formato: '#,##0',
      series: [{ nome: u.Varios + ' adicionais', valores: pres.map(g => g.equipesDiarias), cor: C.apos }] });
    if (!defs.length && !pres.length) nota(gd, 'Nenhum ' + dimm + ' com déficit.', 1.6);

    const cab = [dimensao, 'Func. reais', ...(e ? [s > 1 ? 'Equipes' : 'Unid. oper.'] : []), 'Dias/sem 6x1', 'Dias/sem 5x2', 'Dias a menos', u.Varios + ' p/ dias', 'Horas/sem 6x1', 'Horas/sem 5x2', 'Déficit h/sem', 'Perda', u.Varios + ' p/ horas'];
    const linha = g => [g.grupo, qtd(g.n), ...(e ? [qtd(g.equipes)] : []), qtd(g.s6.diasSemanaU), qtd(g.s5.diasSemanaU), qtd(g.diariasMenosSemanaU), qtd(g.equipesDiarias),
      horasTexto(g.s6.horasSemana), horasTexto(g.s5.horasSemana), horasTexto(g.deficitSemana), pct(g.perdaPct, 1), qtd(g.equipesHoras)];
    const resto = cab.length - 1, wNome = 2.6, colW = [wNome, ...Array(resto).fill((CW - wNome) / resto)], POR = 12, paginas = Math.ceil(grupos.length / POR);
    for (let i = 0; i < paginas; i++) {
      const sl = nova(sec), ult = i === paginas - 1;
      titulo(sl, 'Por ' + dimm + ': resultados' + (paginas > 1 ? ' (' + (i + 1) + ' de ' + paginas + ')' : ''), 'Mesmo cálculo para cada ' + dimm + (ult ? '; o total geral usa a quantidade total dos filtros' : ''));
      tabela(sl, { y: 1.55, colW, cab, tam: 11, alturaLinha: 0.36, linhas: grupos.slice(i * POR, (i + 1) * POR).map(linha), total: ult ? linha(t) : null });
    }
  }

  // ── Premissas ──
  pptx.addSection({ title: 'Premissas' });
  const pre = nova('Premissas');
  titulo(pre, 'Premissas e regras do cálculo', 'Simulação pela quantidade de funcionários: não usa os dias nem as folgas lançados na escala');
  topicos(pre, [
    'Base: funcionários únicos (ativos) nos filtros escolhidos.',
    '6x1: 6 dias e 1 folga por semana, ' + h6 + '. 5x2: 5 dias e 2 folgas, ' + h5 + '. Jornada diária = jornada semanal ÷ dias.',
    'Peso por função: peso 1 = 1 unidade operacional; peso 2 (dupla com a mesma jornada) = 0,5. Unidades operacionais = funcionários ÷ peso.',
    'Cálculo por equipe: ' + TAMANHOS[s] + (s > 1 ? '; equipes = unidades operacionais ÷ ' + s : '') + '. Horas = soma das horas das pessoas.',
    'Mês (estimativa) = 52 ÷ 12 semanas. Média por dia = dias trabalhados por semana ÷ 7.',
    'Déficit = máximo entre 0 e (horas 6x1 − horas 5x2). Perda = déficit ÷ horas 6x1. FTE = déficit ÷ jornada 5x2.',
    'Repor as horas = teto(FTE' + (s > 1 ? ' ÷ ' + s : '') + '). Preservar os dias = teto(dias a menos ÷ 5' + (s > 1 ? ' ÷ ' + s : '') + '). Só as equipes adicionais são arredondadas (para cima).',
    'Por ' + dimm + ': cada linha calculada e arredondada separadamente; o total geral usa a quantidade total dos filtros.',
  ], { x: MX, y: 1.6, w: CW, h: 5.2, tam: 15 });

  return pptx;
}

// Logo para a apresentação: a imagem do site em base64 ('image/png;base64,...'), ou null se não carregar.
export async function lerLogo(url = './assets/logo-r2.png') {
  try {
    const blob = await (await fetch(url)).blob();
    const dataUrl = await new Promise((ok, erro) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = erro; r.readAsDataURL(blob); });
    return dataUrl.replace(/^data:/, '');
  } catch { return null; }
}
