// Página Análise: comparativo 6x1 (simulada) × 5x2 (escalada). Todos os perfis que veem a escala, cada um no seu
// escopo (o banco só devolve os funcionários que a conta pode ver). Só leitura: nada é gravado.
// Os cálculos ficam em analise-escala.js; aqui só a interface, os gráficos e a planilha.
import { PREMISSAS_PADRAO, FOLGAS_6X1, DIMENSOES, DIAS_SEMANA, SITUACOES, calcularComparativo, porGrupo, resumoGerencial, teorico, periodoDe,
  periodoVizinho, datasEntre, faixaSemanas, composicao, chave, deChave, br, horasTexto, num, pct } from './analise-escala.js?v=deficit';
import { createMultiFilters } from './filtros-funcionarios.js?v=analise';
import { calcularDeficit, simularContratacao, normalizarNecessidade, temNecessidade, CARGA_5X2 } from './analise-deficit.js?v=deficit';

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

// Barras (pessoas trabalhando na 5x2) com a necessidade marcada por um traço escuro mais largo que a barra.
// O valor da barra fica em cima dela; a necessidade fica escrita embaixo do nome do dia.
export function graficoNecessidade({ titulo, categorias, valores, metas }) {
  const W = 760, H = 250, L = 44, R = 8, T = 22, B = 44, pw = W - L - R, ph = H - T - B, n = categorias.length || 1;
  const max = escalaRedonda(Math.max(0, ...valores.map(v => v || 0), ...metas.map(v => v || 0)) * 1.12);
  const passo = pw / n, bw = Math.max(6, Math.min(40, passo * 0.45)), y = v => T + ph - ((v || 0) / max) * ph, base = T + ph;
  const rotulo = categorias.map((c, i) => c + ': 5x2 ' + num(valores[i], 1) + (metas[i] === null ? '' : ', necessidade ' + num(metas[i], 1))).join('; ');
  let svg = '<svg class="an-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(titulo + '. ' + rotulo) + '">';
  for (const v of [0, max / 2, max]) svg += '<line class="an-grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text class="an-ax" x="' + (L - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + esc(num(v, v < 10 && v % 1 ? 1 : 0)) + '</text>';
  categorias.forEach((cat, i) => {
    const v = valores[i] || 0, m = metas[i], cx = L + passo * i + passo / 2, x = cx - bw / 2, h = base - y(v), r = Math.min(4, bw / 2, h);
    const falta = m !== null && m > v + 1e-9;
    svg += '<g class="an-col"><title>' + esc(cat + ' · 5x2 (escalada): ' + num(valores[i], 1) + (m === null ? ' · sem necessidade informada' : ' · necessidade: ' + num(m, 1) + (falta ? ' · faltam ' + num(m - v, 1) : ''))) + '</title>'
      + '<rect class="an-hit" x="' + (L + passo * i) + '" y="' + T + '" width="' + passo + '" height="' + ph + '"/>';
    if (h > 0) svg += '<path class="an-bar s5" d="M' + x + ',' + base + 'V' + (base - h + r) + 'Q' + x + ',' + (base - h) + ' ' + (x + r) + ',' + (base - h) + 'H' + (x + bw - r) + 'Q' + (x + bw) + ',' + (base - h) + ' ' + (x + bw) + ',' + (base - h + r) + 'V' + base + 'Z"/>';
    if (m !== null) svg += '<line class="an-meta" x1="' + (x - 7) + '" x2="' + (x + bw + 7) + '" y1="' + y(m) + '" y2="' + y(m) + '"/>';
    const topo = Math.min(base - h, m === null ? base : y(m));
    svg += '<text class="an-val" x="' + cx + '" y="' + (topo - 6) + '" text-anchor="middle">' + esc(num(valores[i], 1)) + '</text>'
      + '<text class="an-ax an-cat" x="' + cx + '" y="' + (H - 26) + '" text-anchor="middle">' + esc(cat) + '</text>'
      + '<text class="an-ax' + (falta ? ' an-falta' : '') + '" x="' + cx + '" y="' + (H - 10) + '" text-anchor="middle">' + esc(m === null ? '—' : 'nec. ' + num(m, m % 1 ? 1 : 0)) + '</text></g>';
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

// Necessidade de pessoas por dia guardada só no navegador: { [login]: { [gestores do filtro ou '*']: [7 números ou null] } }.
export const CHAVE_NECESSIDADE = 'jt_analise_necessidade';
export function lerNecessidade(armazenamento, usuario, escopo) {
  try { const tudo = JSON.parse(armazenamento?.getItem(CHAVE_NECESSIDADE) || '{}'); return normalizarNecessidade(tudo?.[usuario]?.[escopo]); }
  catch { return normalizarNecessidade(null); }
}
export function gravarNecessidade(armazenamento, usuario, escopo, necessidade) {
  let tudo = {};
  try { tudo = JSON.parse(armazenamento?.getItem(CHAVE_NECESSIDADE) || '{}'); } catch { tudo = {}; }
  if (!tudo || typeof tudo !== 'object' || Array.isArray(tudo)) tudo = {};
  if (!tudo[usuario] || typeof tudo[usuario] !== 'object' || Array.isArray(tudo[usuario])) tudo[usuario] = {};
  if (temNecessidade(necessidade)) tudo[usuario][escopo] = normalizarNecessidade(necessidade); else delete tudo[usuario][escopo];
  if (!Object.keys(tudo[usuario]).length) delete tudo[usuario];
  try { armazenamento?.setItem(CHAVE_NECESSIDADE, JSON.stringify(tudo)); return true; } catch { return false; }
}

export function initAnalysisPage({ carregar, cicloDe, toast, explain, download, onExport, stamp = () => '', usuario = () => '', armazenamento = globalThis.localStorage }) {
  const $ = s => document.querySelector(s);
  let periodo = periodoDe('ciclo', new Date(), cicloDe), pessoas = [], faixaCarregada = '', busy = false, resultado = null, grupos = [], dimensao = 'gestor', seq = 0;
  const premissas = { ...PREMISSAS_PADRAO };
  const filtros = createMultiFilters({ manager: '#anManager', city: '#anCity', role: '#anRole', sector: '#anSector', team: '#anTeam', employee: '#anEmp' }, () => { preencher(); trocarEscopo(); calcular(); }, { chips: '#anChips' });
  let necessidade = normalizarNecessidade(null), escopoAtual = null, usuarioAtual = null, deficit = null;
  $('#anNec').innerHTML = DIAS_SEMANA.map((d, i) => '<label class="an-nec-dia"><span>' + esc(d.slice(0, 3)) + '</span><input type="number" min="0" max="99999" step="1" inputmode="numeric" data-nec="' + i + '" aria-label="Necessidade de pessoas na ' + esc(d.toLowerCase()) + '"></label>').join('');
  const escopo = () => { const g = filtros.read().manager || []; return g.length ? [...g].sort().join('|') : '*'; };
  const textoEscopo = () => { const g = filtros.read().manager || []; return g.length ? 'Gestor: ' + g.map(v => filtros.labelOf('manager', v)).join(', ') : 'Todos os gestores do seu acesso'; };
  function mostrarNecessidade() { document.querySelectorAll('[data-nec]').forEach(i => { const v = necessidade[+i.dataset.nec]; i.value = v === null ? '' : String(v); }); }
  // Troca de gestor no filtro (ou de login): carrega a necessidade guardada para esse escopo.
  function trocarEscopo() {
    const e = escopo(), u = String(usuario() || '-');
    if (e === escopoAtual && u === usuarioAtual) return;
    escopoAtual = e; usuarioAtual = u; necessidade = lerNecessidade(armazenamento, u, e); mostrarNecessidade();
    $('#anNecEscopo').textContent = 'Salvo neste navegador para: ' + textoEscopo();
  }
  function mudouNecessidade() {
    necessidade = normalizarNecessidade([...document.querySelectorAll('[data-nec]')].map(i => i.value));
    if (!gravarNecessidade(armazenamento, usuarioAtual || '-', escopoAtual || '*', necessidade)) toast('Não foi possível salvar a necessidade neste navegador.');
    desenharDeficit();
  }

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
    desenharDeficit();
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

  function desenharDeficit() {
    if (!resultado) return;
    trocarEscopo();
    const r = resultado, sim = $('#anSim');
    if (!temNecessidade(necessidade)) {
      deficit = null; sim.hidden = true;
      $('#anDeficit').innerHTML = '<p class="an-vazio">Sem necessidade informada. Preencha quantas pessoas precisam trabalhar em cada dia para ver o déficit, os gargalos e as simulações. Referência: a 6x1 simulada teria em média ' + esc(num(r.segSex.media6, 1)) + ' pessoas de segunda a sexta, ' + esc(num(r.cobertura[5].media6, 1)) + ' no sábado e ' + esc(num(r.cobertura[6].media6, 1)) + ' no domingo (use o botão para copiar).</p>';
      return;
    }
    const d = deficit = calcularDeficit(r, necessidade), t = d.totais, dm = d.dimensionamento;
    const cardsDef = [
      card('Déficit no período', null, num(t.deficitDP, 1), 'dias-pessoa abaixo da necessidade · ' + horasTexto(t.deficitHoras), t.deficitDP > 0 ? 'perda' : 'ok'),
      card('Excedente no período', null, num(t.excedenteDP, 1), 'dias-pessoa acima da necessidade · ' + horasTexto(t.excedenteHoras)),
      card('Cobertura da necessidade', null, pct(t.cobertura), 'dias-pessoa atendidos ÷ necessidade'),
      card('Datas abaixo da necessidade', null, num(t.datasAbaixo) + ' de ' + num(t.datasComNecessidade), (t.datasAbaixo ? 'veja os gargalos abaixo' : 'nenhuma data abaixo') + (t.datasSemDados ? ' · ' + num(t.datasSemDados) + ' data(s) sem lançamento ficaram fora' : ''), t.datasAbaixo ? 'aviso' : 'ok'),
      card('Pessoas a mais (estimativa)', null, num(dm.pessoas), dm.pessoas ? 'na 5x2, para cobrir a falta média de cada dia' : 'a necessidade média já está coberta'),
    ].join('');
    const linhasDia = d.porDia.map(x => [x.nome, x.necessidade === null ? '—' : num(x.necessidade, x.necessidade % 1 ? 1 : 0), num(x.media5, 1), x.datas ? num(x.min5) : 'sem dados', x.falta === null ? '—' : num(x.falta, 1), x.sobra === null ? '—' : num(x.sobra, 1), pct(x.cobertura), x.necessidade === null ? '—' : num(x.abaixo) + ' de ' + num(x.datas), x.semDados ? num(x.semDados) : '']);
    const gargalos = d.gargalos.map(g => [br(g.data), DIAS_SEMANA[g.dow], num(g.necessidade, g.necessidade % 1 ? 1 : 0), num(g.escalado), num(g.falta, 1), g.semLancamento ? num(g.semLancamento) + ' sem lançamento' : '']);
    $('#anDeficit').innerHTML = '<div class="an-cards">' + cardsDef + '</div>'
      + '<figure class="an-fig"><figcaption><strong>Pessoas trabalhando na 5x2 × necessidade</strong><span>média das datas do período; o traço escuro é a necessidade informada</span></figcaption>'
      + '<div class="an-legend"><span><i class="s5"></i>5x2 (escalada)</span><span><i class="meta"></i>Necessidade</span></div>'
      + graficoNecessidade({ titulo: 'Pessoas trabalhando na 5x2 e necessidade por dia da semana', categorias: DIAS_SEMANA.map(x => x.slice(0, 3)), valores: d.porDia.map(x => x.media5), metas: d.porDia.map(x => x.necessidade) }) + '</figure>'
      + '<h4>Por dia da semana</h4><p class="hours-hint">Médias só das datas com lançamento; a data em que ninguém tem lançamento fica fora (não se sabe quem vai trabalhar).</p>' + tabela(['Dia', 'Necessidade', 'Média 5x2', 'Pior data 5x2', 'Falta (média)', 'Sobra (média)', 'Cobertura', 'Datas abaixo', 'Datas sem dados'], linhasDia, 'an-num')
      + '<h4>Gargalos: datas com maior falta</h4>' + (gargalos.length ? tabela(['Data', 'Dia', 'Necessidade', 'Escalados (T)', 'Falta', 'Atenção'], gargalos, 'an-num') : '<p class="an-vazio">Nenhuma data abaixo da necessidade.</p>');
    sim.hidden = false;
    $('#anDimensionamento').innerHTML = '<ul>'
      + '<li>Falta média por semana: <b>' + esc(num(dm.faltaSemana, 1)) + ' dias-pessoa</b> (' + esc(horasTexto(dm.horasSemana)) + '); maior falta num dia: <b>' + esc(num(dm.maiorFalta, 1)) + ' pessoas</b>.</li>'
      + '<li>Pelo dia mais descoberto: <b>' + esc(num(dm.porDia)) + '</b> pessoa(s). Pelos dias-pessoa (cada pessoa nova trabalha 5 dias): <b>' + esc(num(dm.porDiasPessoa)) + '</b>. Pelas horas (' + CARGA_5X2 + ' h por semana cada): <b>' + esc(num(dm.porHoras)) + '</b>.</li>'
      + '<li><b>Mínimo para cobrir a média de todos os dias: ' + esc(num(dm.pessoas)) + ' pessoa(s)</b>, o maior entre o dia mais descoberto e os dias-pessoa. Pelas horas o número pode ser menor, mas as horas não cobrem o dia em que falta gente.</li></ul>';
    desenharContratacao();
    const rd = d.redistribuicao;
    $('#anSimRedistribuir').innerHTML = '<p class="hours-hint">Mesmo quadro e os mesmos ' + esc(num(rd.diasPessoaSemana, 1)) + ' dias-pessoa por semana, mudando só em que dia cada folga cai, sem passar das pessoas disponíveis no dia. Falta por semana: de <b>' + esc(num(rd.antes, 1)) + '</b> para <b>' + esc(num(rd.depois, 1)) + '</b>.'
      + (rd.depois >= rd.antes - 0.05 && rd.antes > 0 ? ' <b>Redistribuir não reduz a falta:</b> a necessidade (com o limite de pessoas disponíveis em cada dia) passa dos dias-pessoa escalados; a falta só pode ser dividida de outro jeito entre os dias. Para reduzir, é preciso contratar.' : '') + '</p>'
      + tabela(['Dia', 'Necessidade', 'Disponíveis (média)', 'Atual 5x2', 'Sugerida', 'Falta antes', 'Falta depois'], rd.linhas.map(l => [l.nome, l.necessidade === null ? '— (mantido)' : num(l.necessidade, l.necessidade % 1 ? 1 : 0), num(l.disponiveis, 1), num(l.atual, 1), num(l.sugerida, 1), l.faltaAntes === null ? '—' : num(l.faltaAntes, 1), l.faltaDepois === null ? '—' : num(l.faltaDepois, 1)]), 'an-num');
  }

  function desenharContratacao() {
    if (!deficit) return;
    const faltas = deficit.porDia.map(x => x.falta ?? 0), campo = $('#anContratar');
    const n = campo.value === '' ? deficit.dimensionamento.pessoas : Math.max(0, Math.min(999, Math.floor(Number(campo.value) || 0)));
    campo.placeholder = String(deficit.dimensionamento.pessoas);
    const sc = simularContratacao(faltas, n), semanas = resultado.totais.datas / 7;
    $('#anSimContratacao').innerHTML = '<p class="hours-hint">' + esc(num(sc.pessoas)) + ' pessoa(s) a mais na 5x2, cada uma trabalhando nos 5 dias com maior falta: falta por semana de <b>' + esc(num(sc.antes, 1)) + '</b> para <b>' + esc(num(sc.depois, 1)) + '</b> dias-pessoa; + ' + esc(horasTexto(sc.pessoas * CARGA_5X2 * semanas)) + ' no período (' + CARGA_5X2 + ' h por semana cada).' + (campo.value === '' ? ' Valor sugerido; digite outro número para simular.' : '') + '</p>'
      + tabela(['Dia', 'Necessidade', 'Média 5x2', 'Pessoas novas no dia', 'Depois', 'Falta depois'], deficit.porDia.map((x, i) => [x.nome, x.necessidade === null ? '—' : num(x.necessidade, x.necessidade % 1 ? 1 : 0), num(x.media5, 1), num(sc.novos[i]), num((x.media5 || 0) + sc.novos[i], 1), x.necessidade === null ? '—' : num(sc.falta[i], 1)]), 'an-num');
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
        ...(linhasBase.length ? [] : [['A aba Base ficou vazia porque passaria de 60.000 linhas: reduza o período ou use filtros.']]),
        ...(deficit ? [['Necessidade (' + textoEscopo() + '): ' + DIAS_SEMANA.map((x, i) => x.slice(0, 3) + ' ' + (deficit.necessidade[i] === null ? '—' : num(deficit.necessidade[i], 1))).join(', ') + '. Informada na página e guardada só no navegador.'],
          ['Déficit e excedente por data = necessidade − pessoas em T na 5x2 (só a parte positiva). Em horas: × jornada média da 5x2 (' + horasTexto(deficit.totais.jornada) + '). Cobertura = dias-pessoa atendidos ÷ necessidade.'],
          ['Simulações por semana média: estimativas que não geram escala, não conferem as regras de domingo nem de dias seguidos e não publicam nada.']] : [])] },
    ];
    if (deficit) {
      const d = deficit, dm = d.dimensionamento, campo = $('#anContratar'), sc = simularContratacao(d.porDia.map(x => x.falta ?? 0), campo.value === '' ? dm.pessoas : campo.value);
      const n1 = v => (v === null ? '' : Number(v.toFixed(2)));
      sheets.splice(4, 0,
        { name: 'Déficit por dia', columns: ['Dia', 'Necessidade', 'Média 5x2', 'Pior data 5x2', 'Falta (média)', 'Sobra (média)', 'Cobertura %', 'Datas abaixo', 'Datas com lançamento', 'Datas sem dados', 'Déficit (dias-pessoa)', 'Excedente (dias-pessoa)'].map((header, i) => ({ header, width: i ? 14 : 16 })),
          rows: d.porDia.map(x => [x.nome, x.necessidade ?? '', n1(x.media5), x.min5 ?? '', n1(x.falta), n1(x.sobra), n1(x.cobertura), x.necessidade === null ? '' : x.abaixo, x.datas, x.semDados, n1(x.deficitDP), n1(x.excedenteDP)]) },
        { name: 'Gargalos', columns: [{ header: 'Data', width: 12, date: true }, { header: 'Dia', width: 12 }, { header: 'Necessidade', width: 13 }, { header: 'Escalados (T)', width: 14 }, { header: 'Falta', width: 10 }, { header: 'Sem lançamento', width: 15 }],
          rows: d.gargalos.map(g => [deChave(g.data), DIAS_SEMANA[g.dow], g.necessidade, g.escalado, n1(g.falta), g.semLancamento || '']) },
        { name: 'Simulações', columns: [{ header: 'Simulação', width: 34 }, { header: 'Dia', width: 12 }, { header: 'Necessidade', width: 13 }, { header: 'Atual 5x2', width: 12 }, { header: 'Simulado', width: 12 }, { header: 'Falta depois', width: 13 }],
          rows: [...d.porDia.map((x, i) => ['Contratar ' + sc.pessoas + ' pessoa(s) na 5x2', x.nome, x.necessidade ?? '', n1(x.media5), n1((x.media5 || 0) + sc.novos[i]), x.necessidade === null ? '' : n1(sc.falta[i])]),
            ...d.redistribuicao.linhas.map(l => ['Redistribuir folgas (mesmo quadro)', l.nome, l.necessidade ?? '', n1(l.atual), n1(l.sugerida), n1(l.faltaDepois)]),
            ['Dimensionamento: mínimo ' + dm.pessoas + ' (dia mais descoberto ' + dm.porDia + ', dias-pessoa ' + dm.porDiasPessoa + ', horas ' + dm.porHoras + ')', '', '', '', '', '']] });
    }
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
  $('#anNec').addEventListener('input', mudouNecessidade);
  $('#anContratar').addEventListener('input', desenharContratacao);
  $('#anNecRef').onclick = () => { if (!resultado) return; resultado.cobertura.forEach((c, i) => { const el = document.querySelector('[data-nec="' + i + '"]'); el.value = c.media6 === null ? '' : String(Math.round(c.media6)); }); mudouNecessidade(); };
  $('#anNecCopia').onclick = () => { const seg = document.querySelector('[data-nec="0"]').value; for (let i = 1; i <= 4; i++) document.querySelector('[data-nec="' + i + '"]').value = seg; mudouNecessidade(); };
  $('#anNecLimpar').onclick = () => { document.querySelectorAll('[data-nec]').forEach(i => { i.value = ''; }); $('#anContratar').value = ''; mudouNecessidade(); };

  return {
    show: atualizar,
    // Dados mudaram (escala salva, outra conta): recarrega na próxima vez.
    invalidar: () => { faixaCarregada = ''; },
    get busy() { return busy; },
  };
}

export { SITUACOES };
