// Página Análise: capacidade operacional 6x1 × 5x2 pela QUANTIDADE de funcionários dos filtros. Não lê a escala
// lançada (dias, folgas, férias, feriados): é uma simulação matemática. Todos os perfis que veem a escala, cada um no
// seu escopo (o banco só devolve os funcionários que a conta pode ver). Só leitura: nada é gravado.
// Os cálculos ficam em analise-capacidade.js; aqui só a interface, os gráficos e a planilha.
import { PREMISSAS_PADRAO, DIMENSOES, DIAS, calcularCapacidade, consolidar, linhasComparativo, formatar, resumo, paraMinutos, deMinutos, diasNoMes,
  horasTexto, num, pct } from './analise-capacidade.js?v=capacidade';
import { createMultiFilters } from './filtros-funcionarios.js?v=analise';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

// Barras horizontais com o nome à esquerda e o valor escrito no fim de cada barra (sem eixo: o valor está na barra).
// itens: [{ rotulo, valor, texto, classe }]. Comprimento pelo valor absoluto.
export function graficoBarras({ titulo, itens, W = 480, L = 52, R = 120, linha = 34 }) {
  const H = Math.max(1, itens.length) * linha + 8, max = Math.max(0, ...itens.map(i => Math.abs(i.valor) || 0)) || 1, area = W - L - R;
  let svg = '<svg class="an-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(titulo + ': ' + itens.map(i => i.rotulo + ' ' + i.texto).join(', ')) + '">';
  itens.forEach((it, i) => {
    const yb = 4 + i * linha + (linha - 20) / 2, w = it.valor ? Math.max(3, (Math.abs(it.valor) / max) * area) : 0, r = Math.min(4, w / 2);
    svg += '<g class="an-col"><title>' + esc(it.rotulo + ': ' + it.texto) + '</title><rect class="an-hit" x="0" y="' + (4 + i * linha) + '" width="' + W + '" height="' + linha + '"/>'
      + '<text class="an-lab" x="' + (L - 8) + '" y="' + (yb + 14) + '" text-anchor="end">' + esc(it.rotulo) + '</text>'
      + (w > 0 ? '<path class="an-bar ' + esc(it.classe) + '" d="M' + L + ',' + yb + 'H' + (L + w - r) + 'Q' + (L + w) + ',' + yb + ' ' + (L + w) + ',' + (yb + r) + 'V' + (yb + 20 - r) + 'Q' + (L + w) + ',' + (yb + 20) + ' ' + (L + w - r) + ',' + (yb + 20) + 'H' + L + 'Z"/>' : '')
      + '<text class="an-val" x="' + (L + w + 8) + '" y="' + (yb + 14) + '">' + esc(it.texto) + '</text></g>';
  });
  return svg + '</svg>';
}

const tabela = (cab, linhas, cls = '', rodape = null) => '<div class="an-table-wrap"><table class="an-table ' + cls + '"><thead><tr>' + cab.map(c => '<th scope="col">' + esc(c) + '</th>').join('') + '</tr></thead><tbody>'
  + (linhas.length ? linhas.map(l => '<tr>' + l.map(v => '<td>' + esc(v) + '</td>').join('') + '</tr>').join('') : '<tr><td colspan="' + cab.length + '" class="an-empty">Nenhum funcionário nos filtros escolhidos.</td></tr>')
  + '</tbody>' + (rodape && linhas.length ? '<tfoot><tr>' + rodape.map(v => '<td>' + esc(v) + '</td>').join('') + '</tr></tfoot>' : '') + '</table></div>';

// Diferença "6x1 − 5x2" com o sentido escrito: falta (redução) ou sobra (aumento) na 5x2.
const faltaTexto = (v, fmt) => (v > 0 ? '−' + fmt(v) : v < 0 ? '+' + fmt(-v) : fmt(0));

// Colunas da tabela por gestor (as mesmas na tela e na planilha).
export const CAB_GRUPOS = ['Funcionários', 'Jornadas/semana 6x1', 'Jornadas/semana 5x2', 'Média/dia 6x1 (estimada)', 'Média/dia 5x2 (estimada)', 'Redução média/dia',
  'Horas/semana 6x1', 'Horas/semana 5x2', 'Horas faltantes/semana', 'Horas/mês 6x1 (estimativa)', 'Horas/mês 5x2 (estimativa)', 'Horas faltantes/mês (estimativa)', 'Redução de horas', 'Funcionários necessários na 5x2', 'Funcionários adicionais'];
export const linhaGrupo = g => [g.grupo, num(g.n), num(g.s6.jornadasSemana), num(g.s5.jornadasSemana), num(g.s6.mediaDia, 2), num(g.s5.mediaDia, 2), num(g.reducaoMediaDia, 2),
  horasTexto(g.s6.horasSemana), horasTexto(g.s5.horasSemana), horasTexto(g.horasFaltantesSemana), horasTexto(g.s6.horasMes), horasTexto(g.s5.horasMes), horasTexto(g.horasFaltantesMes),
  pct(g.reducaoHorasPct), num(g.necessarios), num(g.contratacoes)];

export function initAnalysisPage({ carregar, toast, explain, download, onExport, stamp = () => '' }) {
  const $ = s => document.querySelector(s);
  let pessoas = [], carregado = false, busy = false, seq = 0, dimensao = 'gestor', dados = null;
  const filtros = createMultiFilters({ manager: '#anManager', city: '#anCity', role: '#anRole', sector: '#anSector', team: '#anTeam', employee: '#anEmp' }, () => { preencher(); calcular(); }, { chips: '#anChips' });
  const hoje = new Date();
  $('#anDim').innerHTML = Object.entries(DIMENSOES).map(([k, v]) => '<option value="' + k + '">' + esc(v) + '</option>').join('');
  $('#anH6').value = deMinutos(PREMISSAS_PADRAO.jornada6Min);
  $('#anH5').value = deMinutos(PREMISSAS_PADRAO.jornada5Min);
  $('#anMes').value = hoje.getFullYear() + '-' + String(hoje.getMonth() + 1).padStart(2, '0');

  function preencher() { filtros.fill(pessoas); }
  function textoFiltros() {
    const f = filtros.read(), nomes = { manager: 'Gestor', city: 'Cidade', role: 'Função', sector: 'Setor', team: 'Equipe', employee: 'Funcionário' };
    const partes = Object.entries(nomes).filter(([k]) => f[k]?.length).map(([k, rot]) => rot + ': ' + f[k].map(v => filtros.labelOf(k, v)).join(', '));
    return partes.length ? partes.join(' · ') : 'Sem filtros (todos os funcionários do seu acesso)';
  }
  // Mês de referência (AAAA-MM): quantos dias tem. Inválido → o mês atual.
  function mesReferencia() {
    const m = /^(\d{4})-(\d{2})$/.exec($('#anMes').value || ''), ano = m ? +m[1] : hoje.getFullYear(), mes = m ? +m[2] : hoje.getMonth() + 1;
    return { ano, mes, dias: diasNoMes(ano, mes), texto: MESES[mes - 1] + '/' + ano };
  }
  function premissas() {
    const ref = mesReferencia();
    return { jornada6Min: paraMinutos($('#anH6').value) ?? PREMISSAS_PADRAO.jornada6Min, jornada5Min: paraMinutos($('#anH5').value) ?? PREMISSAS_PADRAO.jornada5Min, diasMes: ref.dias, ref };
  }

  async function atualizar() {
    const meu = ++seq;
    if (!carregado) {
      busy = true; $('#anStatus').textContent = 'Carregando os funcionários…';
      try {
        const lista = await carregar();
        if (meu !== seq) return;
        pessoas = lista; carregado = true; $('#anTeamWrap').hidden = !pessoas.some(p => p.equipe_escala); preencher();
      } catch (error) { if (meu === seq) { $('#anStatus').textContent = ''; toast(explain(error)); } return; }
      finally { if (meu === seq) busy = false; }
    }
    calcular();
  }

  function calcular() {
    const p = premissas(), c = consolidar(filtros.apply(pessoas), dimensao, p);
    dados = { ...c, premissas: p };
    $('#anStatus').textContent = '';
    $('#anH6Sem').textContent = '= ' + horasTexto(c.total.s6.cargaSemanal) + ' por semana (× 6)';
    $('#anH5Sem').textContent = '= ' + horasTexto(c.total.s5.cargaSemanal) + ' por semana (× 5)';
    $('#anMesDias').textContent = p.ref.dias + ' dias';
    $('#anFiltrosAtivos').textContent = num(c.total.n) + ' funcionário(s) únicos · ' + textoFiltros();
    desenhar();
  }

  function card(rotulo, valor, nota = '', classe = '') {
    return '<div class="an-card ' + classe + '"><span class="an-card-t">' + esc(rotulo) + '</span><strong>' + esc(valor) + '</strong>' + (nota ? '<em>' + esc(nota) + '</em>' : '') + '</div>';
  }

  function desenhar() {
    const t = dados.total, p = dados.premissas, vazio = !t.n, d = t.premissas.diasMes;
    const h6 = horasTexto(t.s6.jornadaDia), h5 = horasTexto(t.s5.jornadaDia);
    $('#anCards').innerHTML = [
      card('Total de funcionários', num(t.n), vazio ? 'nenhum funcionário nos filtros' : 'únicos nos filtros escolhidos', vazio ? 'aviso' : ''),
      card('Capacidade semanal 6x1', horasTexto(t.s6.horasSemana), num(t.n) + ' × 6 dias × ' + h6),
      card('Capacidade semanal 5x2', horasTexto(t.s5.horasSemana), num(t.n) + ' × 5 dias × ' + h5),
      t.aumento ? card('Aumento de horas na 5x2', horasTexto(-t.horasFaltantesSemana), 'por semana · ≈ ' + horasTexto(-t.horasFaltantesMes) + ' no mês de ' + d + ' dias (estimativa)', 'ok')
        : card('Horas faltantes na 5x2', horasTexto(t.horasFaltantesSemana), 'por semana · ≈ ' + horasTexto(t.horasFaltantesMes) + ' no mês de ' + d + ' dias (estimativa)', t.horasFaltantesSemana > 0 ? 'perda' : ''),
      card(t.aumento ? 'Aumento da capacidade' : 'Redução da capacidade', pct(t.aumento ? -t.reducaoHorasPct : t.reducaoHorasPct), 'horas semanais · funcionários por dia: −' + num(t.reducaoMediaDia, 2) + ' (' + pct(t.reducaoMediaDiaPct) + ')', !t.aumento && t.reducaoHorasPct > 0 ? 'perda' : ''),
      card('Funcionários adicionais', num(t.contratacoes), t.necessarios === null ? 'jornada da 5x2 zerada: não dá para calcular' : 'para a 5x2 alcançar a 6x1 · necessários: ' + num(t.necessarios), t.contratacoes > 0 ? 'aviso' : 'ok'),
    ].join('');

    $('#anComparativo').innerHTML = tabela(['Indicador', '6x1', '5x2', 'Diferença na 5x2', 'Redução'],
      linhasComparativo(t).map(l => [l.indicador, formatar(l.v6, l.tipo), formatar(l.v5, l.tipo), l.falta ? faltaTexto(l.faltante, v => formatar(v, l.tipo)) : '', l.falta ? (l.reducao === null ? '—' : l.reducao < 0 ? '+' + pct(-l.reducao) + ' (aumento)' : pct(l.reducao)) : '']), 'an-num');

    const par = (titulo, nota, v6, v5, fmt) => '<figure class="an-fig"><figcaption><strong>' + esc(titulo) + '</strong><span>' + esc(nota) + '</span></figcaption>'
      + graficoBarras({ titulo, itens: [{ rotulo: '6x1', valor: v6, texto: fmt(v6), classe: 's6' }, { rotulo: '5x2', valor: v5, texto: fmt(v5), classe: 's5' }] }) + '</figure>';
    const reducao = [{ rotulo: 'Funcionários por dia', v: t.reducaoMediaDiaPct, extra: num(t.reducaoMediaDia, 2) }, { rotulo: 'Horas (semana e mês)', v: t.reducaoHorasPct, extra: horasTexto(Math.abs(t.horasFaltantesSemana)) + '/sem.' }];
    $('#anGraficos').innerHTML = vazio ? '<p class="an-vazio">Nenhum funcionário nos filtros escolhidos.</p>'
      : par('Média de funcionários trabalhando por dia', 'média estimada pela quantidade de funcionários (N × dias ÷ 7), não é a presença real de uma data', t.s6.mediaDia, t.s5.mediaDia, v => num(v, 2))
      + par('Horas semanais', 'N × dias × jornada diária, sem intervalo', t.s6.horasSemana, t.s5.horasSemana, horasTexto)
      + par('Horas mensais (estimativa)', 'horas semanais × ' + d + ' ÷ 7 · mês de referência ' + p.ref.texto, t.s6.horasMes, t.s5.horasMes, horasTexto)
      + '<figure class="an-fig"><figcaption><strong>' + esc(t.aumento ? 'Variação da capacidade na 5x2' : 'Redução da capacidade na 5x2') + '</strong><span>em relação à 6x1, em percentual</span></figcaption>'
      + graficoBarras({ titulo: 'Redução da capacidade na 5x2', L: 150, R: 150, itens: reducao.map(x => ({ rotulo: x.rotulo, valor: x.v || 0, classe: x.v < 0 ? 'ganho' : 'perda', texto: x.v === null ? '—' : (x.v < 0 ? '+' + pct(-x.v) + ' (aumento)' : '−' + pct(x.v)) + ' · ' + x.extra })) }) + '</figure>';

    const g = dados.grupos, rot = DIMENSOES[dimensao];
    $('#anGrupoTitulo').textContent = 'Consolidado por ' + rot.toLowerCase();
    $('#anGrupos').innerHTML = tabela([rot, ...CAB_GRUPOS], g.map(linhaGrupo), 'an-num an-grupos', linhaGrupo(t));
    $('#anGrupoNota').hidden = g.length < 2;

    $('#anResumo').innerHTML = '<ul>' + resumo(t, g).map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>';
    const efeitoDias = (t.s5.jornadasSemana - t.s6.jornadasSemana) * t.s6.jornadaDia, efeitoJornada = t.s5.jornadasSemana * (t.s5.jornadaDia - t.s6.jornadaDia);
    const s = v => (v < 0 ? '−' : v > 0 ? '+' : '') + horasTexto(Math.abs(v));
    $('#anCausas').innerHTML = tabela(['Passo', 'Horas por semana', 'Como é calculado'], [
      ['Horas 6x1', horasTexto(t.s6.horasSemana), num(t.n) + ' × 6 × ' + h6],
      ['Efeito dos dias (1 dia a menos de trabalho por funcionário)', s(efeitoDias), '(jornadas 5x2 − jornadas 6x1) × ' + h6],
      ['Efeito da jornada diária', s(efeitoJornada), 'jornadas 5x2 × (' + h5 + ' − ' + h6 + ')'],
      ['Horas 5x2', horasTexto(t.s5.horasSemana), num(t.n) + ' × 5 × ' + h5]], 'an-ponte');
    $('#anPremissas').innerHTML = '<ul>'
      + '<li><b>Base:</b> só a quantidade de funcionários únicos (ativos) nos filtros. Não usa os dias, as folgas, as férias nem os feriados lançados na escala: é uma simulação matemática.</li>'
      + '<li><b>6x1:</b> 6 dias de trabalho e 1 folga por semana, ' + esc(h6) + ' por dia sem o intervalo (' + esc(horasTexto(t.s6.cargaSemanal)) + ' por semana). <b>5x2:</b> 5 dias e 2 folgas, ' + esc(h5) + ' por dia (' + esc(horasTexto(t.s5.cargaSemanal)) + ' por semana).</li>'
      + '<li><b>Média de funcionários por dia</b> = N × dias ÷ 7: é uma média estimada, não a quantidade de pessoas presentes em uma data.</li>'
      + '<li><b>Mês (estimativa):</b> ' + esc(p.ref.texto) + ', ' + d + ' dias; valores mensais = valores semanais × ' + d + ' ÷ 7.</li>'
      + '<li><b>Horas faltantes</b> = horas 6x1 − horas 5x2. <b>Redução</b> = horas faltantes ÷ horas 6x1 × 100. Negativo = a 5x2 tem mais capacidade (aumento).</li>'
      + '<li><b>Funcionários necessários na 5x2</b> = arredondar para cima (horas semanais 6x1 ÷ (5 × ' + esc(h5) + ')). <b>Adicionais</b> = máximo entre 0 e (necessários − N). Cada gestor é arredondado separadamente, então a soma dos gestores pode passar do total geral.</li></ul>';
  }

  async function exportar() {
    if (!dados) { toast('Aguarde o cálculo.'); return; }
    const t = dados.total, p = dados.premissas, h6 = t.s6.jornadaDia, h5 = t.s5.jornadaDia, D = p.diasMes;
    const info = ['Filtros: ' + textoFiltros(), num(t.n) + ' funcionário(s) únicos · jornada diária 6x1 ' + horasTexto(h6) + ' e 5x2 ' + horasTexto(h5) + ' (sem intervalo) · mês de referência ' + p.ref.texto + ' (' + D + ' dias)',
      'Simulação pela quantidade de funcionários: não usa os dias nem as folgas da escala. Médias por dia e valores mensais são estimativas.', stamp()];
    const R = info.length + 4, L = i => R + i, f = (formula, result, numFmt) => ({ value: { formula, result }, ...(numFmt ? { numFmt } : {}) });
    const v = (value, numFmt) => ({ value, ...(numFmt ? { numFmt } : {}) });
    const INT = '#,##0', DEC = '#,##0.00';
    const red = (a, b) => (a ? (a - b) / a : '');
    // Linha com 6x1 (B) e 5x2 (C) por fórmula, faltante (D = B − C) e redução (E = (B − C) ÷ B).
    const linha = (i, nome, fb, fc, r6, r5, fmt, texto) => [nome, f(fb, r6, fmt), f(fc, r5, fmt), f('B' + L(i) + '-C' + L(i), r6 - r5, fmt), f('IF(B' + L(i) + '=0,"",(B' + L(i) + '-C' + L(i) + ')/B' + L(i) + ')', red(r6, r5)), texto];
    const hh = (a, b) => horasTexto(a) + ' · ' + horasTexto(b) + ' · ' + (a > b ? 'faltam ' + horasTexto(a - b) : a < b ? 'sobram ' + horasTexto(b - a) : 'iguais');
    const s6 = t.s6, s5 = t.s5;
    const comparativo = [
      ['Funcionários', v(t.n, INT), v(t.n, INT), '', '', ''],
      ['Dias trabalhados por funcionário na semana', v(DIAS.s6, INT), v(DIAS.s5, INT), '', '', ''],
      ['Dias de folga por funcionário na semana', f('7-B' + L(1), 7 - DIAS.s6, INT), f('7-C' + L(1), 7 - DIAS.s5, INT), '', '', ''],
      ['Jornada diária sem intervalo (horas decimais)', v(h6, DEC), v(h5, DEC), '', '', horasTexto(h6) + ' · ' + horasTexto(h5)],
      ['Dias do mês de referência (' + p.ref.texto + ')', v(D, INT), v(D, INT), '', '', ''],
      ['Carga semanal por funcionário (horas)', f('B' + L(1) + '*B' + L(3), s6.cargaSemanal, DEC), f('C' + L(1) + '*C' + L(3), s5.cargaSemanal, DEC), '', '', horasTexto(s6.cargaSemanal) + ' · ' + horasTexto(s5.cargaSemanal)],
      linha(6, 'Jornadas trabalhadas por semana', 'B' + L(0) + '*B' + L(1), 'C' + L(0) + '*C' + L(1), s6.jornadasSemana, s5.jornadasSemana, INT, ''),
      linha(7, 'Jornadas trabalhadas no mês (estimativa)', 'B' + L(6) + '*B' + L(4) + '/7', 'C' + L(6) + '*C' + L(4) + '/7', s6.jornadasMes, s5.jornadasMes, DEC, ''),
      linha(8, 'Média estimada de funcionários trabalhando por dia', 'B' + L(6) + '/7', 'C' + L(6) + '/7', s6.mediaDia, s5.mediaDia, DEC, ''),
      linha(9, 'Horas trabalhadas por dia (média)', 'B' + L(10) + '/7', 'C' + L(10) + '/7', s6.horasDia, s5.horasDia, DEC, hh(s6.horasDia, s5.horasDia)),
      linha(10, 'Horas trabalhadas por semana', 'B' + L(6) + '*B' + L(3), 'C' + L(6) + '*C' + L(3), s6.horasSemana, s5.horasSemana, DEC, hh(s6.horasSemana, s5.horasSemana)),
      linha(11, 'Horas trabalhadas no mês (estimativa)', 'B' + L(10) + '*B' + L(4) + '/7', 'C' + L(10) + '*C' + L(4) + '/7', s6.horasMes, s5.horasMes, DEC, hh(s6.horasMes, s5.horasMes)),
      ['Funcionários necessários na 5x2 (para a capacidade semanal da 6x1)', '', f('IF(C' + L(1) + '*C' + L(3) + '=0,"",ROUNDUP(ROUND(B' + L(10) + '/(C' + L(1) + '*C' + L(3) + '),6),0))', t.necessarios ?? '', INT), '', '', 'arredondado para cima'],
      ['Funcionários adicionais (contratações)', '', f('IF(C' + L(12) + '="","",MAX(0,C' + L(12) + '-C' + L(0) + '))', t.contratacoes ?? '', INT), '', '', ''],
    ];
    // Por gestor: fórmulas com a quantidade da linha (coluna B) e as premissas da aba Comparativo.
    const P = { d6: "Comparativo!$B$" + L(1), d5: "Comparativo!$C$" + L(1), h6: "Comparativo!$B$" + L(3), h5: "Comparativo!$C$" + L(3), D: "Comparativo!$B$" + L(4) };
    const grupos = dados.grupos, ultima = R + grupos.length - 1;
    const linhaG = (g, i, nCell) => {
      const r = R + i, c = x => x + r;
      return [g.grupo, nCell,
        f(c('B') + '*' + P.d6, g.s6.jornadasSemana, INT), f(c('B') + '*' + P.d5, g.s5.jornadasSemana, INT),
        f(c('C') + '/7', g.s6.mediaDia, DEC), f(c('D') + '/7', g.s5.mediaDia, DEC), f(c('E') + '-' + c('F'), g.reducaoMediaDia, DEC),
        f(c('C') + '*' + P.h6, g.s6.horasSemana, DEC), f(c('D') + '*' + P.h5, g.s5.horasSemana, DEC), f(c('H') + '-' + c('I'), g.horasFaltantesSemana, DEC),
        f(c('H') + '*' + P.D + '/7', g.s6.horasMes, DEC), f(c('I') + '*' + P.D + '/7', g.s5.horasMes, DEC), f(c('K') + '-' + c('L'), g.horasFaltantesMes, DEC),
        f('IF(' + c('H') + '=0,"",' + c('J') + '/' + c('H') + ')', g.reducaoHorasPct === null ? '' : g.reducaoHorasPct / 100),
        f('IF(' + P.d5 + '*' + P.h5 + '=0,"",ROUNDUP(ROUND(' + c('H') + '/(' + P.d5 + '*' + P.h5 + '),6),0))', g.necessarios ?? '', INT),
        f('IF(' + c('O') + '="","",MAX(0,' + c('O') + '-' + c('B') + '))', g.contratacoes ?? '', INT)];
    };
    const linhasGrupo = grupos.map((g, i) => linhaG(g, i, v(g.n, INT)));
    if (grupos.length) linhasGrupo.push(linhaG(t, grupos.length, f('SUM(B' + R + ':B' + ultima + ')', t.n, INT)));
    const rot = DIMENSOES[dimensao];
    const sheets = [
      { name: 'Comparativo', columns: [{ header: 'Indicador', width: 58 }, { header: '6x1', width: 14 }, { header: '5x2', width: 14 }, { header: 'Faltante na 5x2 (6x1 − 5x2)', width: 18 },
        { header: 'Redução', width: 11, numFmt: '0.00%' }, { header: 'Em horas e minutos (6x1 · 5x2 · faltante)', width: 44 }], rows: comparativo },
      { name: 'Por ' + rot.toLowerCase(), freeze: 1, columns: [{ header: rot, width: 34 }, ...CAB_GRUPOS.map((header, i) => ({ header, width: 15, ...(i === 12 ? { numFmt: '0.00%' } : {}) }))], rows: linhasGrupo },
      { name: 'Funcionários', columns: ['Matrícula', 'Funcionário', 'Gestor', 'Cidade', 'Função', 'Setor', 'Equipe'].map((header, i) => ({ header, width: [12, 34, 30, 20, 26, 30, 18][i] })),
        rows: dados.pessoas.map(x => [x.matricula || '', x.nome || x.name || '', x.gestor || '', x.municipio || '', x.cargo || x.role || '', x.setor || x.equipe || '', x.equipe_escala || '']) },
      { name: 'Premissas', columns: [{ header: 'Premissa ou regra', width: 120, wrap: true }], rows: [
        ['Base: só a quantidade de funcionários únicos (ativos) nos filtros (aba Funcionários). Não usa os dias, as folgas, as férias nem os feriados lançados na escala.'],
        ['6x1: 6 dias de trabalho e 1 folga por semana. 5x2: 5 dias e 2 folgas. Jornada diária efetiva, sem o intervalo: 6x1 ' + horasTexto(h6) + ', 5x2 ' + horasTexto(h5) + '.'],
        ['Jornadas semanais = N × dias. Média estimada de funcionários por dia = N × dias ÷ 7 (não é a presença real de uma data). Horas semanais = N × dias × jornada diária. Horas por dia = horas semanais ÷ 7.'],
        ['Mês (estimativa): ' + p.ref.texto + ', ' + D + ' dias. Valores mensais = valores semanais × ' + D + ' ÷ 7.'],
        ['Horas faltantes = horas 6x1 − horas 5x2 (negativo = aumento de capacidade na 5x2). Redução = horas faltantes ÷ horas 6x1.'],
        ['Funcionários necessários na 5x2 = arredondar para cima (horas semanais 6x1 ÷ (5 × jornada 5x2)). Adicionais = máximo entre 0 e (necessários − N). Cada ' + rot.toLowerCase() + ' é arredondado separadamente; a linha Total geral usa a quantidade total.'],
        ['As células das abas Comparativo e Por ' + rot.toLowerCase() + ' são fórmulas: mude a jornada ou os dias do mês na aba Comparativo e tudo é recalculado.']] },
    ];
    try {
      await download({ filename: 'analise_capacidade_6x1_5x2_' + p.ref.ano + '-' + String(p.ref.mes).padStart(2, '0') + '.xlsx', title: 'Capacidade operacional 6x1 × 5x2', info, sheets });
      onExport?.('Análise 6x1 × 5x2');
      toast('Planilha extraída.', true);
    } catch (error) { toast(error?.message || 'Falha ao extrair a planilha.'); }
  }

  for (const id of ['#anH6', '#anH5', '#anMes']) { $(id).addEventListener('input', () => { if (carregado) calcular(); }); $(id).addEventListener('change', () => { if (carregado) calcular(); }); }
  $('#anDim').addEventListener('change', ev => { dimensao = ev.target.value; if (carregado) calcular(); });
  $('#anPadrao').onclick = () => { $('#anH6').value = deMinutos(PREMISSAS_PADRAO.jornada6Min); $('#anH5').value = deMinutos(PREMISSAS_PADRAO.jornada5Min); if (carregado) calcular(); };
  $('#anExport').onclick = exportar;

  return {
    show: atualizar,
    // Funcionários mudaram (cadastro, outra conta): recarrega na próxima vez.
    invalidar: () => { carregado = false; },
    get busy() { return busy; },
  };
}
