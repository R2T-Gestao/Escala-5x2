// Página Análise: comparativo 6x1 (simulada) × 5x2 (escalada). Todos os perfis que veem a escala, cada um no seu
// escopo (o banco só devolve os funcionários que a conta pode ver). Só leitura: nada é gravado.
// Os cálculos ficam em analise-escala.js; aqui só a interface, os gráficos e a planilha.
import { PREMISSAS_PADRAO, FOLGAS_6X1, DIMENSOES, DIAS_SEMANA, SITUACOES, calcularComparativo, porGrupo, resumoGerencial, teorico, periodoDe,
  periodoVizinho, datasEntre, faixaSemanas, composicao, chave, deChave, br, horasTexto, num, pct } from './analise-escala.js?v=analise';
import { createMultiFilters } from './filtros-funcionarios.js?v=analise';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TIPOS = { semana: 'Semana', mes: 'Mês', ciclo: 'Ciclo' };
const SERIES = [{ nome: '6x1 (simulada)', classe: 's6' }, { nome: '5x2 (escalada)', classe: 's5' }];

// Escala "redonda" do eixo: 1, 2 ou 5 × 10^k.
export function escalaRedonda(max) {
  if (!(max > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(max)), f = max / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}

// Colunas agrupadas (2 séries lado a lado) com o valor em cima de cada barra, legenda e dica em cada grupo.
export function graficoAgrupado({ titulo, categorias, series, formato = v => num(v, 1), destaque = [] }) {
  const W = 760, H = 250, L = 44, R = 8, T = 22, B = 40, pw = W - L - R, ph = H - T - B, n = categorias.length || 1;
  const max = escalaRedonda(Math.max(0, ...series.flatMap(s => s.valores.map(v => v || 0))) * 1.12);
  const passo = pw / n, bw = Math.max(4, Math.min(30, (passo * 0.7) / series.length)), gap = 2;
  const y = v => T + ph - ((v || 0) / max) * ph, base = T + ph;
  const rotulo = categorias.map((c, i) => c + ': ' + series.map(s => s.nome + ' ' + formato(s.valores[i])).join(', ')).join('; ');
  let svg = '<svg class="an-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(titulo + '. ' + rotulo) + '">';
  for (const v of [0, max / 2, max]) svg += '<line class="an-grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text class="an-ax" x="' + (L - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + esc(num(v, v < 10 && v % 1 ? 1 : 0)) + '</text>';
  categorias.forEach((cat, i) => {
    const largura = series.length * bw + (series.length - 1) * gap, x0 = L + passo * i + (passo - largura) / 2;
    svg += '<g class="an-col"><title>' + esc(cat + ' · ' + series.map(s => s.nome + ': ' + formato(s.valores[i])).join(' · ')) + '</title>'
      + '<rect class="an-hit" x="' + (L + passo * i) + '" y="' + T + '" width="' + passo + '" height="' + ph + '"/>';
    series.forEach((s, j) => {
      const v = s.valores[i] || 0, x = x0 + j * (bw + gap), h = base - y(v), r = Math.min(4, bw / 2, h);
      if (h > 0) svg += '<path class="an-bar ' + s.classe + '" d="M' + x + ',' + base + 'V' + (base - h + r) + 'Q' + x + ',' + (base - h) + ' ' + (x + r) + ',' + (base - h) + 'H' + (x + bw - r) + 'Q' + (x + bw) + ',' + (base - h) + ' ' + (x + bw) + ',' + (base - h + r) + 'V' + base + 'Z"/>';
      svg += '<text class="an-val" x="' + (x + bw / 2) + '" y="' + (base - h - 5) + '" text-anchor="middle">' + esc(formato(s.valores[i])) + '</text>';
    });
    svg += '<text class="an-ax an-cat' + (destaque[i] ? ' an-muted' : '') + '" x="' + (L + passo * i + passo / 2) + '" y="' + (H - 22) + '" text-anchor="middle">' + esc(cat) + '</text>';
    if (destaque[i]) svg += '<text class="an-ax an-muted" x="' + (L + passo * i + passo / 2) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(destaque[i]) + '</text>';
    svg += '</g>';
  });
  return svg + '</svg>';
}

// Barras horizontais (perda de horas por grupo): nome à esquerda, valor e % no fim.
export function graficoPerdas({ titulo, itens }) {
  const W = 760, linha = 30, H = Math.max(1, itens.length) * linha + 6, L = 210, R = 130, max = Math.max(1, ...itens.map(i => Math.abs(i.valor)));
  let svg = '<svg class="an-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(titulo + ': ' + itens.map(i => i.rotulo + ' ' + i.texto).join(', ')) + '">';
  itens.forEach((it, i) => {
    const yb = 4 + i * linha + 6, w = Math.max(it.valor ? 3 : 0, (Math.abs(it.valor) / max) * (W - L - R)), r = Math.min(4, w / 2);
    const nome = it.rotulo.length > 30 ? it.rotulo.slice(0, 29) + '…' : it.rotulo;
    svg += '<g class="an-col"><title>' + esc(it.rotulo + ': ' + it.texto) + '</title><rect class="an-hit" x="0" y="' + (4 + i * linha) + '" width="' + W + '" height="' + linha + '"/>'
      + '<text class="an-lab" x="' + (L - 10) + '" y="' + (yb + 13) + '" text-anchor="end">' + esc(nome) + '</text>'
      + (w > 0 ? '<path class="an-bar ' + (it.valor >= 0 ? 'perda' : 'ganho') + '" d="M' + L + ',' + yb + 'H' + (L + w - r) + 'Q' + (L + w) + ',' + yb + ' ' + (L + w) + ',' + (yb + r) + 'V' + (yb + 18 - r) + 'Q' + (L + w) + ',' + (yb + 18) + ' ' + (L + w - r) + ',' + (yb + 18) + 'H' + L + 'Z"/>' : '')
      + '<text class="an-val" x="' + (L + w + 8) + '" y="' + (yb + 13) + '">' + esc(it.texto) + '</text></g>';
  });
  return svg + '</svg>';
}

const legenda = () => '<div class="an-legend">' + SERIES.map(s => '<span><i class="' + s.classe + '"></i>' + esc(s.nome) + '</span>').join('') + '</div>';
const tabela = (cab, linhas, cls = '') => '<div class="an-table-wrap"><table class="an-table ' + cls + '"><thead><tr>' + cab.map(c => '<th scope="col">' + esc(c) + '</th>').join('') + '</tr></thead><tbody>'
  + (linhas.length ? linhas.map(l => '<tr>' + l.map(v => '<td>' + esc(v) + '</td>').join('') + '</tr>').join('') : '<tr><td colspan="' + cab.length + '" class="an-empty">Sem dados para os filtros escolhidos.</td></tr>') + '</tbody></table></div>';
const sinal = v => (v > 0 ? '−' : v < 0 ? '+' : '') + horasTexto(Math.abs(v));

// Linhas das tabelas (as mesmas na tela e na planilha).
export const LINHAS = {
  cobertura: res => [...res.cobertura.map(c => [c.nome, c.datas, num(c.media6, 1), num(c.media5, 1), num(c.diferenca, 1), pct(c.reducaoPct), c.datas ? num(c.min5) + ' a ' + num(c.max5) : 'sem dados']),
    ['Segunda a sexta (ponderada)', res.segSex.datas, num(res.segSex.media6, 1), num(res.segSex.media5, 1), num(res.segSex.diferenca, 1), pct(res.segSex.reducaoPct), '']],
  semanas: res => res.semanas.map(s => [br(s.inicio) + ' a ' + br(s.fim) + (s.parcial ? ' (incompleta: ' + s.dias + ' de 7 dias no período)' : ''), num(s.dp6, 1), num(s.dp5), horasTexto(s.h6), horasTexto(s.h5), sinal(s.h6 - s.h5)]),
  grupos: grupos => grupos.map(g => [g.grupo, g.n, num(g.dp6, 1), num(g.dp5), horasTexto(g.h6), horasTexto(g.h5), sinal(g.diferenca), pct(g.reducaoPct)]),
};

export function initAnalysisPage({ carregar, cicloDe, toast, explain, download, onExport, stamp = () => '' }) {
  const $ = s => document.querySelector(s);
  let periodo = periodoDe('ciclo', new Date(), cicloDe), pessoas = [], faixaCarregada = '', busy = false, resultado = null, grupos = [], dimensao = 'gestor', seq = 0;
  const premissas = { ...PREMISSAS_PADRAO };
  const filtros = createMultiFilters({ manager: '#anManager', city: '#anCity', role: '#anRole', sector: '#anSector', team: '#anTeam', employee: '#anEmp' }, () => { preencher(); calcular(); }, { chips: '#anChips' });

  $('#anFolga').innerHTML = Object.entries(FOLGAS_6X1).map(([k, v]) => '<option value="' + k + '">' + esc(v) + '</option>').join('');
  $('#anDim').innerHTML = Object.entries(DIMENSOES).map(([k, v]) => '<option value="' + k + '">' + esc(v) + '</option>').join('');
  $('#anCarga').value = premissas.carga6x1;

  const textoPeriodo = () => TIPOS[periodo.tipo] + ' ' + br(chave(periodo.inicio)) + ' a ' + br(chave(periodo.fim));
  const pessoasFiltradas = () => filtros.apply(pessoas);
  function textoFiltros() {
    const f = filtros.read(), nomes = { manager: 'Gestor', city: 'Cidade', role: 'Função', sector: 'Setor', team: 'Equipe', employee: 'Funcionário' };
    const partes = Object.entries(nomes).filter(([k]) => f[k]?.length).map(([k, rot]) => rot + ': ' + f[k].map(v => filtros.labelOf(k, v)).join(', '));
    return partes.length ? partes.join(' · ') : 'Sem filtros (todos os funcionários do seu acesso)';
  }
  function preencher() { filtros.fill(pessoas); }

  function desenharPeriodo() {
    const faixa = faixaSemanas(periodo.inicio, periodo.fim), comp = composicao(datasEntre(periodo.inicio, periodo.fim));
    document.querySelectorAll('[data-antipo]').forEach(b => { const on = b.dataset.antipo === periodo.tipo; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    $('#anPeriodo').textContent = br(chave(periodo.inicio)) + ' a ' + br(chave(periodo.fim));
    $('#anComp').innerHTML = '<span><b>' + comp.dias + '</b> dias</span>' + DIAS_SEMANA.map((d, i) => '<span>' + esc(d.slice(0, 3)) + ' <b>' + comp.porDia[i] + '</b></span>').join('')
      + '<span class="an-faixa">Semanas mostradas: ' + esc(br(chave(faixa.inicio)) + ' (seg) a ' + br(chave(faixa.fim)) + ' (dom)') + '</span>';
  }

  async function atualizar() {
    desenharPeriodo();
    const faixa = faixaSemanas(periodo.inicio, periodo.fim), id = chave(faixa.inicio) + '|' + chave(faixa.fim), meu = ++seq;
    if (id !== faixaCarregada) {
      busy = true; $('#anStatus').textContent = 'Carregando a escala do período…';
      try {
        const lista = await carregar(chave(faixa.inicio), chave(faixa.fim));
        if (meu !== seq) return;
        pessoas = lista; faixaCarregada = id; $('#anTeamWrap').hidden = !pessoas.some(p => p.equipe_escala); preencher();
      } catch (error) { if (meu === seq) { $('#anStatus').textContent = ''; toast(explain(error)); } return; }
      finally { if (meu === seq) busy = false; }
    }
    calcular();
  }

  function calcular() {
    const datas = datasEntre(periodo.inicio, periodo.fim), lista = pessoasFiltradas();
    premissas.carga6x1 = Math.min(60, Math.max(20, Number($('#anCarga').value) || PREMISSAS_PADRAO.carga6x1));
    premissas.folga6x1 = $('#anFolga').value;
    resultado = calcularComparativo({ pessoas: lista, datas, premissas });
    grupos = porGrupo(resultado, dimensao);
    $('#anStatus').textContent = '';
    $('#anFiltrosAtivos').textContent = textoPeriodo() + ' · ' + textoFiltros();
    desenhar();
  }

  function card(rotulo, v6, v5, nota = '', classe = '') {
    return '<div class="an-card ' + classe + '"><span class="an-card-t">' + esc(rotulo) + '</span>'
      + (v6 === null ? '<strong>' + esc(v5) + '</strong>' : '<div class="an-pair"><div><small>6x1 sim.</small><b>' + esc(v6) + '</b></div><div><small>5x2</small><strong>' + esc(v5) + '</strong></div></div>')
      + (nota ? '<em>' + esc(nota) + '</em>' : '') + '</div>';
  }

  function desenhar() {
    const r = resultado, t = r.totais, q = r.qualidade, d = r.decomposicao;
    $('#anCards').innerHTML = [
      card('Funcionários', null, num(t.funcionarios), num(t.datas) + ' datas no período'),
      card('Dias-pessoa', num(t.dp6, 1), num(t.dp5), t.reducaoDp >= 0 ? '−' + num(t.reducaoDp, 1) + ' (' + pct(t.reducaoDpPct) + ')' : '+' + num(-t.reducaoDp, 1)),
      card('Pessoas por dia (média)', num(t.mediaPessoasDia6, 1), num(t.mediaPessoasDia5, 1)),
      card('DSR no período', num(t.dsr6, 1), num(t.dsr5), q.dsrAutomatico ? num(q.dsrAutomatico) + ' DSR automático(s) sem lançamento' : ''),
      card('Horas disponíveis', horasTexto(t.h6), horasTexto(t.h5), 'jornada: ' + horasTexto(t.jornada6) + ' × ' + horasTexto(t.jornadaMedia5) + ' (média)'),
      card('Redução de horas', null, horasTexto(t.reducaoH), pct(t.reducaoHPct) + ' das horas da 6x1', t.reducaoH > 0 ? 'perda' : ''),
      card('Capacidade mantida', null, pct(t.capacidadeMantida), 'horas 5x2 ÷ horas 6x1'),
      card('Dados incompletos', null, num(q.semLancamento), q.semLancamento ? 'dias-pessoa sem lançamento (' + pct(q.semLancamentoPct) + ')' : 'todos os dias com lançamento', q.semLancamento ? 'aviso' : 'ok'),
    ].join('');

    const sem = r.semanas, nomesSem = sem.map(s => br(s.inicio).slice(0, 5) + '–' + br(s.fim).slice(0, 5));
    $('#anGraficos').innerHTML =
      '<figure class="an-fig"><figcaption><strong>Pessoas trabalhando por dia da semana</strong><span>média das datas do período · ' + esc(textoPeriodo()) + '</span></figcaption>' + legenda()
      + graficoAgrupado({ titulo: 'Pessoas trabalhando por dia da semana', categorias: DIAS_SEMANA.map(x => x.slice(0, 3)), series: [{ ...SERIES[0], valores: r.cobertura.map(c => c.media6) }, { ...SERIES[1], valores: r.cobertura.map(c => c.media5) }] })
      + '</figure>'
      + '<figure class="an-fig"><figcaption><strong>Horas disponíveis por semana</strong><span>em horas, arredondadas; semanas de segunda a domingo; as incompletas contam só as datas do período</span></figcaption>' + legenda()
      + graficoAgrupado({ titulo: 'Horas por semana', categorias: nomesSem, series: [{ ...SERIES[0], valores: sem.map(s => s.h6) }, { ...SERIES[1], valores: sem.map(s => s.h5) }], formato: v => num(Math.round(v || 0)), destaque: sem.map(s => (s.parcial ? 'incompleta (' + s.dias + '/7)' : '')) })
      + '</figure>';

    $('#anCobertura').innerHTML = tabela(['Dia', 'Datas', 'Média 6x1 (sim.)', 'Média 5x2', 'Diferença (pessoas)', 'Redução', 'Mín. a máx. 5x2'], LINHAS.cobertura(r), 'an-num');
    $('#anSemanas').innerHTML = tabela(['Semana', 'Dias-pessoa 6x1', 'Dias-pessoa 5x2', 'Horas 6x1', 'Horas 5x2', 'Diferença'], LINHAS.semanas(r), 'an-num');

    const ponte = [['Horas 6x1 (simulada)', horasTexto(t.h6), ''], ['Efeito do quadro (mesmas pessoas)', sinal(-d.efeitoQuadro), 'N1 − N0 = 0'],
      ['Efeito dos dias (menos dias de trabalho)', sinal(-d.efeitoDias), '(dias-pessoa 5x2 − dias-pessoa 6x1) × ' + horasTexto(d.h0)],
      ['Efeito da jornada (jornada diária maior)', sinal(-d.efeitoJornada), 'horas 5x2 − dias-pessoa 5x2 × ' + horasTexto(d.h0)], ['Horas 5x2 (escalada)', horasTexto(t.h5), d.confere ? 'a soma dos efeitos fecha com a diferença' : 'ATENÇÃO: não fecha']];
    $('#anCausas').innerHTML = tabela(['Passo', 'Horas', 'Como é calculado'], ponte, 'an-ponte');

    const top = grupos.slice(0, 12);
    $('#anGrupoGrafico').innerHTML = top.length ? graficoPerdas({ titulo: 'Perda de horas por ' + DIMENSOES[dimensao].toLowerCase(), itens: top.map(g => ({ rotulo: g.grupo, valor: g.diferenca, texto: sinal(g.diferenca) + ' (' + pct(g.reducaoPct) + ')' })) }) : '';
    $('#anGrupos').innerHTML = tabela([DIMENSOES[dimensao], 'Pessoas', 'Dias-pessoa 6x1', 'Dias-pessoa 5x2', 'Horas 6x1', 'Horas 5x2', 'Diferença', 'Redução'], LINHAS.grupos(grupos), 'an-num');

    $('#anResumo').innerHTML = '<ul>' + resumoGerencial(r, grupos).map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>';
    const te = teorico(t.funcionarios, r.premissas.carga6x1, 42);
    $('#anPremissas').innerHTML = '<ul>'
      + '<li><b>6x1 simulada:</b> 6 dias e 1 DSR por semana, ' + esc(num(r.premissas.carga6x1)) + ' h por semana (' + esc(horasTexto(r.premissas.h6)) + ' por dia). Folga: ' + esc(FOLGAS_6X1[r.premissas.folga6x1].toLowerCase()) + '. Mesmas pessoas e datas da 5x2.</li>'
      + '<li><b>5x2 escalada:</b> a escala lançada no sistema (T), com a jornada cadastrada de cada dia, sem o almoço. Não é ponto: não mede horas realizadas.</li>'
      + '<li><b>Fora dos dois cenários:</b> férias (' + num(q.ferias) + '), afastamento (' + num(q.afastamento) + '), feriado não trabalhado (' + num(q.feriado) + '), folga de feriado FC (' + num(q.folgaFeriado) + ') e sem lançamento (' + num(q.semLancamento) + '), em dias-pessoa.</li>'
      + '<li><b>Referência teórica</b> (semana cheia, ' + num(t.funcionarios) + ' pessoas): 6x1 = ' + num(te.dp6) + ' dias-pessoa e ' + num(te.h6) + ' h; 5x2 com 42 h = ' + num(te.dp5) + ' dias-pessoa e ' + num(te.h5) + ' h (−' + pct(te.reducaoDpPct) + ' em dias, −' + pct(te.reducaoHPct) + ' em horas). Os valores reais acima variam com feriados, férias e folgas.</li>'
      + (q.semJornada ? '<li><b>Sem jornada cadastrada:</b> ' + num(q.semJornada) + ' pessoa(s); usada a jornada padrão de 8h24.</li>' : '')
      + '<li>Hora noturna reduzida não é aplicada; a jornada que passa da meia-noite conta no dia da entrada.</li></ul>';
  }

  async function exportar() {
    if (!resultado) { toast('Aguarde o cálculo.'); return; }
    const r = resultado, t = r.totais, info = [textoPeriodo() + ' · Semanas de segunda a domingo', 'Filtros: ' + textoFiltros(),
      '6x1 SIMULADA por cálculo (' + num(r.premissas.carga6x1) + ' h/semana, folga: ' + FOLGAS_6X1[r.premissas.folga6x1].toLowerCase() + '). 5x2 = escala lançada (não é ponto).', stamp()];
    const linhasBase = r.base.length <= 60000 ? r.base : [];
    const primeira = info.length + 4, ultima = info.length + 3 + Math.max(1, linhasBase.length);
    const col = c => "Base!$" + c + "$" + primeira + ":$" + c + "$" + ultima;
    const f = (formula, valor) => ({ formula, result: valor });
    const conferencia = linhasBase.length ? [
      ['Dias-pessoa 6x1 (simulada)', num(t.dp6, 2), f('SUMIFS(' + col('F') + ',' + col('D') + ',"6x1 simulado")', Number(t.dp6.toFixed(4))), '=SOMASES(Base[Trabalho];Base[Escala];"6x1 simulado")'],
      ['Dias-pessoa 5x2 (escalada)', num(t.dp5), f('COUNTIFS(' + col('D') + ',"5x2 escalado",' + col('E') + ',"T")', t.dp5), '=CONT.SES(Base[Escala];"5x2 escalado";Base[Situação];"T")'],
      ['DSR 5x2', num(t.dsr5), f('COUNTIFS(' + col('D') + ',"5x2 escalado",' + col('E') + ',"D")', t.dsr5), '=CONT.SES(Base[Escala];"5x2 escalado";Base[Situação];"D")'],
      ['Horas 6x1 (simulada)', num(t.h6, 2), f('SUMIFS(' + col('G') + ',' + col('D') + ',"6x1 simulado")', Number(t.h6.toFixed(4))), '=SOMASES(Base[HorasDec];Base[Escala];"6x1 simulado")'],
      ['Horas 5x2 (escalada)', num(t.h5, 2), f('SUMIFS(' + col('G') + ',' + col('D') + ',"5x2 escalado")', Number(t.h5.toFixed(4))), '=SOMASES(Base[HorasDec];Base[Escala];"5x2 escalado")'],
    ] : [];
    const indicadores = [['Funcionários', num(t.funcionarios), ''], ['Datas no período', num(t.datas), ''], ['Dias-pessoa', num(t.dp6, 2), num(t.dp5)], ['Redução de dias-pessoa', num(t.reducaoDp, 2), pct(t.reducaoDpPct)],
      ['DSR', num(t.dsr6, 2), num(t.dsr5)], ['Média de pessoas por dia', num(t.mediaPessoasDia6, 2), num(t.mediaPessoasDia5, 2)], ['Média de dias por funcionário', num(t.mediaDiasFunc6, 2), num(t.mediaDiasFunc5, 2)],
      ['Horas disponíveis', horasTexto(t.h6), horasTexto(t.h5)], ['Horas disponíveis (decimal)', num(t.h6, 2), num(t.h5, 2)], ['Redução de horas', horasTexto(t.reducaoH), pct(t.reducaoHPct)],
      ['Capacidade mantida', '', pct(t.capacidadeMantida)], ['Jornada diária', horasTexto(t.jornada6), horasTexto(t.jornadaMedia5) + ' (média)'],
      ['Efeito dos dias', sinal(-r.decomposicao.efeitoDias), ''], ['Efeito da jornada', sinal(-r.decomposicao.efeitoJornada), ''], ['Dias-pessoa sem lançamento (fora dos dois)', '', num(r.qualidade.semLancamento)]];
    const sheets = [
      { name: 'Resumo', columns: [{ header: 'Indicador', width: 42 }, { header: '6x1 (simulada)', width: 18 }, { header: '5x2 (escalada)', width: 22 }], rows: indicadores },
      { name: 'Cobertura por dia', columns: ['Dia', 'Datas', 'Média 6x1 (sim.)', 'Média 5x2', 'Diferença (pessoas)', 'Redução', 'Mín. a máx. 5x2'].map((header, i) => ({ header, width: i ? 16 : 28 })), rows: LINHAS.cobertura(r) },
      { name: 'Por semana', columns: ['Semana', 'Dias-pessoa 6x1', 'Dias-pessoa 5x2', 'Horas 6x1', 'Horas 5x2', 'Diferença'].map((header, i) => ({ header, width: i ? 16 : 52 })), rows: LINHAS.semanas(r) },
      { name: 'Por ' + DIMENSOES[dimensao].toLowerCase(), columns: [DIMENSOES[dimensao], 'Pessoas', 'Dias-pessoa 6x1', 'Dias-pessoa 5x2', 'Horas 6x1', 'Horas 5x2', 'Diferença', 'Redução'].map((header, i) => ({ header, width: i ? 15 : 36 })), rows: LINHAS.grupos(grupos) },
      { name: 'Base', tableName: 'Base', freeze: 3, columns: [{ header: 'Matrícula', width: 12 }, { header: 'Funcionário', width: 32 }, { header: 'Data', width: 12, date: true }, { header: 'Escala', width: 14 }, { header: 'Situação', width: 10 }, { header: 'Trabalho', width: 10 }, { header: 'HorasDec', width: 10 }],
        rows: linhasBase.map(b => [b.p.matricula || '', b.p.nome, deChave(b.data), b.escala, b.situacao, b.trabalho, b.horas]) },
      { name: 'Conferência', columns: [{ header: 'Indicador', width: 30 }, { header: 'Sistema', width: 16 }, { header: 'Excel (fórmula)', width: 18 }, { header: 'Fórmula em português (tabela Base)', width: 70 }], rows: conferencia },
      { name: 'Premissas', columns: [{ header: 'Premissa ou regra', width: 120, wrap: true }], rows: [
        ['6x1 simulada por cálculo: 6 dias de trabalho e 1 DSR por semana, ' + num(r.premissas.carga6x1) + ' h/semana (' + horasTexto(r.premissas.h6) + ' por dia). Folga: ' + FOLGAS_6X1[r.premissas.folga6x1] + '.'],
        ['Na folga "distribuída igualmente", cada dia disponível conta 6/7 de dia trabalhado (coluna Trabalho da Base = 0,8571).'],
        ['5x2 = escala lançada no sistema (T), com a jornada cadastrada de cada dia, sem o almoço. Sem cadastro: 8h24 (padrão). Não é ponto.'],
        ['Disponível para comparar = T ou D. Férias (F), afastamento (AF), feriado não trabalhado (FE), folga de feriado (FC) e sem lançamento ficam fora dos dois cenários.'],
        ['Redução % = (6x1 − 5x2) ÷ 6x1 × 100. Capacidade mantida = horas 5x2 ÷ horas 6x1 × 100. Média de pessoas por dia = dias-pessoa ÷ datas do período.'],
        ['Causas: efeito dos dias = (dias-pessoa 5x2 − dias-pessoa 6x1) × jornada 6x1; efeito da jornada = horas 5x2 − dias-pessoa 5x2 × jornada 6x1. A soma fecha com a diferença.'],
        ['Semanas de segunda a domingo; a semana que cruza o início ou o fim do período conta só as datas do período (incompleta).'],
        ...(linhasBase.length ? [] : [['A aba Base ficou vazia porque passaria de 60.000 linhas: reduza o período ou use filtros.']])] },
    ];
    try {
      await download({ filename: 'analise_6x1_5x2_' + chave(periodo.inicio) + '_a_' + chave(periodo.fim) + '.xlsx', title: 'Comparativo 6x1 (simulada) × 5x2 (escalada)', info, sheets });
      onExport?.('Análise 6x1 × 5x2');
      toast('Planilha extraída.', true);
    } catch (error) { toast(error?.message || 'Falha ao extrair a planilha.'); }
  }

  document.querySelectorAll('[data-antipo]').forEach(b => { b.onclick = () => { periodo = periodoDe(b.dataset.antipo, periodo.inicio, cicloDe); atualizar(); }; });
  $('#anPrev').onclick = () => { periodo = periodoVizinho(periodo, -1, cicloDe); atualizar(); };
  $('#anNext').onclick = () => { periodo = periodoVizinho(periodo, 1, cicloDe); atualizar(); };
  $('#anHoje').onclick = () => { periodo = periodoDe(periodo.tipo, new Date(), cicloDe); atualizar(); };
  $('#anIr').addEventListener('change', ev => { if (ev.target.value) { periodo = periodoDe(periodo.tipo, deChave(ev.target.value), cicloDe); atualizar(); } });
  $('#anCarga').addEventListener('change', () => { if (resultado) calcular(); });
  $('#anFolga').addEventListener('change', () => { if (resultado) calcular(); });
  $('#anDim').addEventListener('change', ev => { dimensao = ev.target.value; if (resultado) calcular(); });
  $('#anExport').onclick = exportar;

  return {
    show: atualizar,
    // Dados mudaram (escala salva, outra conta): recarrega na próxima vez.
    invalidar: () => { faixaCarregada = ''; },
    get busy() { return busy; },
  };
}

export { SITUACOES };
