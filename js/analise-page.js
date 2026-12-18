// Página Análise: capacidade operacional 6x1 × 5x2 pela QUANTIDADE de funcionários dos filtros, com as regras do
// modelo de dimensionamento 6x1 → 5x2 (jornada semanal, 52/12 semanas por mês, FTE e teto por tamanho de equipe).
// Não lê a escala lançada (dias, folgas, férias, feriados): é uma simulação matemática. Todos os perfis que veem a
// escala, cada um no seu escopo (o banco só devolve os funcionários que a conta pode ver). Só leitura: nada é gravado.
// Os cálculos ficam em analise-capacidade.js; aqui só a interface, os gráficos e a planilha.
import { PREMISSAS_PADRAO, DIMENSOES, DIAS, TAMANHOS, CENARIOS_5X2, SEMANAS_MES, calcularCapacidade, consolidar, funcoesComPeso, funcionariosUnicos, linhasComparativo, linhasDeficit, formatar, resumo,
  paraHoras, horasTexto, num, pct, qtd, qtdUnidade, qtdEquipes, comSinal } from './analise-capacidade.js?v=equipes';
import { createMultiFilters } from './filtros-funcionarios.js?v=analise';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Barras horizontais com o nome à esquerda e o valor escrito no fim de cada barra (sem eixo: o valor está na barra).
// itens: [{ rotulo, valor, texto, classe }]. Comprimento pelo valor absoluto. grande = barras e letras maiores
// (gráficos dos resultados).
export function graficoBarras({ titulo, itens, W = 480, L = 52, R = 120, linha = 34, barra = 20, grande = false }) {
  const H = Math.max(1, itens.length) * linha + 8, max = Math.max(0, ...itens.map(i => Math.abs(i.valor) || 0)) || 1, area = W - L - R, ty = barra / 2 + (grande ? 5.5 : 4);
  let svg = '<svg class="an-chart' + (grande ? ' an-chart-lg' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(titulo + ': ' + itens.map(i => i.rotulo + ' ' + i.texto).join(', ')) + '">';
  itens.forEach((it, i) => {
    const yb = 4 + i * linha + (linha - barra) / 2, w = it.valor ? Math.max(3, (Math.abs(it.valor) / max) * area) : 0, r = Math.min(grande ? 6 : 4, w / 2);
    svg += '<g class="an-col"><title>' + esc(it.rotulo + ': ' + it.texto) + '</title><rect class="an-hit" x="0" y="' + (4 + i * linha) + '" width="' + W + '" height="' + linha + '"/>'
      + '<text class="an-lab" x="' + (L - 10) + '" y="' + (yb + ty) + '" text-anchor="end">' + esc(it.rotulo) + '</text>'
      + (w > 0 ? '<path class="an-bar ' + esc(it.classe) + '" d="M' + L + ',' + yb + 'H' + (L + w - r) + 'Q' + (L + w) + ',' + yb + ' ' + (L + w) + ',' + (yb + r) + 'V' + (yb + barra - r) + 'Q' + (L + w) + ',' + (yb + barra) + ' ' + (L + w - r) + ',' + (yb + barra) + 'H' + L + 'Z"/>' : '')
      + '<text class="an-val" x="' + (L + w + 10) + '" y="' + (yb + ty) + '">' + esc(it.texto) + '</text></g>';
  });
  return svg + '</svg>';
}

// Perda de horas: cada linha é uma barra das horas da 6x1 (100%) dividida em horas da 5x2 + déficit, com os valores
// escritos (5x2 dentro da barra, déficit e % à direita). linhas: [{ rotulo, h6, h5, texto5, textoDeficit }].
export function graficoPerda({ titulo, linhas, W = 560, L = 84, R = 150, linha = 66, barra = 40 }) {
  const H = Math.max(1, linhas.length) * linha + 8, area = W - L - R;
  let svg = '<svg class="an-chart an-chart-lg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(titulo + ': ' + linhas.map(l => l.rotulo + ' ' + l.texto5 + ' na 5x2, ' + l.textoDeficit).join('; ')) + '">';
  linhas.forEach((l, i) => {
    const yb = 4 + i * linha + (linha - barra) / 2, cheio = Math.max(l.h6, l.h5) || 1, w5 = Math.max(0, (Math.min(l.h5, l.h6) / cheio) * area), wd = l.h6 > l.h5 ? area - w5 : 0;
    svg += '<g class="an-col"><title>' + esc(l.rotulo + ': 5x2 ' + l.texto5 + ' · ' + l.textoDeficit) + '</title><rect class="an-hit" x="0" y="' + (4 + i * linha) + '" width="' + W + '" height="' + linha + '"/>'
      + '<text class="an-lab" x="' + (L - 10) + '" y="' + (yb + barra / 2 + 5.5) + '" text-anchor="end">' + esc(l.rotulo) + '</text>'
      + (w5 > 0 ? '<rect class="an-bar s5" x="' + L + '" y="' + yb + '" width="' + w5 + '" height="' + barra + '" rx="6"/>' : '')
      + (wd > 0 ? '<rect class="an-bar def" x="' + (L + w5) + '" y="' + yb + '" width="' + wd + '" height="' + barra + '" rx="3"/>' : '')
      + (w5 > 90 ? '<text class="an-in" x="' + (L + 12) + '" y="' + (yb + barra / 2 + 5.5) + '">5x2 ' + esc(l.texto5) + '</text>' : '')
      + '<text class="an-val an-val-def" x="' + (L + area + 10) + '" y="' + (yb + barra / 2 + 5.5) + '">' + esc(l.textoDeficit) + '</text></g>';
  });
  return svg + '</svg>';
}

const tabela = (cab, linhas, cls = '', rodape = null) => '<div class="an-table-wrap"><table class="an-table ' + cls + '"><thead><tr>' + cab.map(c => '<th scope="col">' + esc(c) + '</th>').join('') + '</tr></thead><tbody>'
  + (linhas.length ? linhas.map(l => '<tr>' + l.map(v => '<td>' + esc(v) + '</td>').join('') + '</tr>').join('') : '<tr><td colspan="' + cab.length + '" class="an-empty">Nenhum funcionário nos filtros escolhidos.</td></tr>')
  + '</tbody>' + (rodape && linhas.length ? '<tfoot>' + rodape.map(r => '<tr>' + r.map(v => '<td>' + esc(v) + '</td>').join('') + '</tr>').join('') + '</tfoot>' : '') + '</table></div>';

// Colunas da tabela por gestor. As quantidades (dias, média por dia, adicionais) saem em equipes quando o tamanho é 2 ou 3.
export function cabGrupos(u, comPeso = false) {
  const e = u.tamanho > 1 ? ' (equipes)' : '';
  return ['Funcionários', ...(u.tamanho > 1 ? ['Equipes'] : []), ...(comPeso ? ['Peso médio'] : []), 'Dias trab./semana 6x1' + e, 'Dias trab./semana 5x2' + e, 'Média/dia 6x1' + e, 'Média/dia 5x2' + e, 'Déficit/dia' + e,
    'Horas/semana 6x1', 'Horas/semana 5x2', 'Déficit de horas/semana', 'Déficit de horas/mês (estimativa)', 'Perda de horas', u.Varios + ' p/ repor as horas', u.Varios + ' p/ preservar os dias'];
}
export const linhaGrupo = (g, comPeso = false) => [g.grupo, qtd(g.n), ...(g.unidade.tamanho > 1 ? [qtd(g.equipes)] : []), ...(comPeso ? [num(g.pesoFator, 2) + '×'] : []), qtd(g.s6.diasSemanaU), qtd(g.s5.diasSemanaU), num(g.s6.mediaDiaU, 2), num(g.s5.mediaDiaU, 2), num(g.mediaDiaDeficitU, 2),
  horasTexto(g.s6.horasSemana), horasTexto(g.s5.horasSemana), horasTexto(g.deficitSemana), horasTexto(g.deficitMes), pct(g.perdaPct), qtd(g.equipesHoras), qtd(g.equipesDiarias)];

export function initAnalysisPage({ carregar, toast, explain, download, onExport, stamp = () => '' }) {
  const $ = s => document.querySelector(s);
  let pessoas = [], carregado = false, busy = false, seq = 0, dimensao = 'gestor', dados = null;
  // Peso por função ({ 'Função': 2 }): fica na memória desta aba até recarregar a página; nada é gravado.
  let pesos = {};
  const filtros = createMultiFilters({ manager: '#anManager', city: '#anCity', role: '#anRole', sector: '#anSector', team: '#anTeam', employee: '#anEmp' }, () => { preencher(); calcular(); }, { chips: '#anChips' });
  $('#anDim').innerHTML = Object.entries(DIMENSOES).map(([k, v]) => '<option value="' + k + '">' + esc(v) + '</option>').join('');
  $('#anTam').innerHTML = Object.entries(TAMANHOS).map(([k, v]) => '<option value="' + k + '">' + esc(v) + '</option>').join('');
  $('#anCenarios').innerHTML = CENARIOS_5X2.map(c => '<button type="button" data-cen="' + c.horas + '">' + c.horas + 'h (' + esc(c.nome) + ')</button>').join('');
  const padrao = () => { $('#anH6').value = PREMISSAS_PADRAO.jornada6; $('#anH5').value = PREMISSAS_PADRAO.jornada5; $('#anTam').value = String(PREMISSAS_PADRAO.tamanho); };
  padrao();

  function preencher() { filtros.fill(pessoas); }
  function textoFiltros() {
    const f = filtros.read(), nomes = { manager: 'Gestor', city: 'Cidade', role: 'Função', sector: 'Setor', team: 'Equipe', employee: 'Funcionário' };
    const partes = Object.entries(nomes).filter(([k]) => f[k]?.length).map(([k, rot]) => rot + ': ' + f[k].map(v => filtros.labelOf(k, v)).join(', '));
    return partes.length ? partes.join(' · ') : 'Sem filtros (todos os funcionários do seu acesso)';
  }
  function premissas() {
    return { jornada6: paraHoras($('#anH6').value) ?? PREMISSAS_PADRAO.jornada6, jornada5: paraHoras($('#anH5').value) ?? PREMISSAS_PADRAO.jornada5, tamanho: Number($('#anTam').value) || 1 };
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
    const lista = filtros.apply(pessoas), c = consolidar(lista, dimensao, premissas(), pesos), t = c.total;
    dados = c;
    $('#anStatus').textContent = '';
    $('#anH6Dia').textContent = '= ' + horasTexto(t.s6.jornadaDia) + ' por dia (÷ 6)' + (paraHoras($('#anH6').value) === null ? ' · valor inválido, usando ' + PREMISSAS_PADRAO.jornada6 + 'h' : '');
    $('#anH5Dia').textContent = '= ' + horasTexto(t.s5.jornadaDia) + ' por dia (÷ 5)' + (paraHoras($('#anH5').value) === null ? ' · valor inválido, usando ' + PREMISSAS_PADRAO.jornada5 + 'h' : '');
    $('#anTamNota').textContent = t.unidade.tamanho > 1 ? 'resultados em equipes (' + t.unidade.tipo + ')' : 'resultados em pessoas';
    $('#anFiltrosAtivos').textContent = qtd(t.n) + ' funcionário(s) únicos' + (t.unidade.tamanho > 1 ? ' = ' + qtdEquipes(t.equipes) : '') + ' · ' + textoFiltros();
    for (const b of document.querySelectorAll('#analysisPage [data-cen]')) b.classList.toggle('on', Number(b.dataset.cen) === t.premissas.jornada5);
    desenharPesos(c.pessoas, t.premissas);
    desenhar();
  }

  // Peso por função: as funções das pessoas dos filtros, com o efeito do peso no déficit de cada uma.
  function desenharPesos(lista, prem) {
    const fs = funcoesComPeso(lista, pesos), com2 = Object.keys(pesos).filter(k => pesos[k] === 2);
    $('#anPesosBadge').textContent = com2.length ? com2.length + ' função(ões) com peso 2' : 'todas com peso 1';
    $('#anPesosBadge').classList.toggle('on', com2.length > 0);
    $('#anPesos').innerHTML = fs.length ? fs.map(f => {
      const d = calcularCapacidade(f.n, prem).deficitSemana;
      return '<div class="an-peso' + (f.peso === 2 ? ' p2' : '') + '"><div class="an-peso-top"><span class="an-peso-nome">' + esc(f.funcao) + '</span><span class="an-peso-n">' + qtd(f.n) + ' pessoa(s)</span></div>'
        + '<div class="an-seg" role="group" aria-label="Peso da função ' + esc(f.funcao) + '">'
        + '<button type="button" data-pfun="' + esc(f.funcao) + '" data-p="1" class="' + (f.peso === 1 ? 'on' : '') + '" aria-pressed="' + (f.peso === 1) + '">Peso 1 · normal</button>'
        + '<button type="button" data-pfun="' + esc(f.funcao) + '" data-p="2" class="' + (f.peso === 2 ? 'on' : '') + '" aria-pressed="' + (f.peso === 2) + '">Peso 2 · duplica</button></div>'
        + '<span class="an-peso-ef">Déficit: ' + esc(horasTexto(d)) + ' → <b>' + esc(horasTexto(d * f.peso)) + '</b> por semana</span></div>';
    }).join('') : '<p class="an-vazio">Nenhum funcionário nos filtros escolhidos.</p>';
  }

  // Card dos resultados: rótulo, valor grande e nota. pares = [[rótulo, valor, classe]] mostra 2 valores lado a lado
  // (6x1 e 5x2, ou semana e mês) no lugar de um só.
  function card(rotulo, valor, nota = '', classe = '', pares = null) {
    const corpo = pares ? '<div class="an-pair">' + pares.map(([r, v, c]) => '<div class="' + (c || '') + '"><small>' + esc(r) + '</small><b>' + esc(v) + '</b></div>').join('') + '</div>' : '<strong>' + esc(valor) + '</strong>';
    return '<div class="an-card ' + classe + '"><span class="an-card-t">' + esc(rotulo) + '</span>' + corpo + (nota ? '<em>' + esc(nota) + '</em>' : '') + '</div>';
  }

  function desenhar() {
    const t = dados.total, u = t.unidade, s = u.tamanho, vazio = !t.n, eqT = s > 1 ? ' (em ' + u.varios + ')' : '';
    const soma = t.somaGrupos, rot = DIMENSOES[dimensao], somaDif = dados.grupos.length > 1 && soma.equipesDiarias !== t.equipesDiarias;
    // Dias trabalhados na 5x2 com as pessoas adicionais para preservar os dias (cada uma trabalha 5 dias).
    const diasApos = (t.s5.diariasSemana + t.pessoasDiarias * DIAS.s5) / s;
    // Ponto X: os indicadores pedidos, nesta ordem.
    $('#anCards').innerHTML = [
      card('Total de funcionários', qtd(t.n), vazio ? 'nenhum funcionário nos filtros' : s > 1 ? '= ' + qtdEquipes(t.equipes) + ' de ' + s + ' pessoas' : 'únicos nos filtros escolhidos', 'total' + (vazio ? ' aviso' : '')),
      card('Dias trabalhados por semana · 6x1', qtd(t.s6.diasSemanaU), qtd(t.n) + ' funcionário(s) × ' + DIAS.s6 + ' dias' + (s > 1 ? ' ÷ ' + s : '') + eqT, 's6'),
      card('Dias trabalhados por semana · 5x2', qtd(t.s5.diasSemanaU), qtd(t.n) + ' funcionário(s) × ' + DIAS.s5 + ' dias' + (s > 1 ? ' ÷ ' + s : '') + ' · ' + comSinal(t.s5.diasSemanaU - t.s6.diasSemanaU, qtd) + ' (' + comSinal(t.diariasVariacaoPct, v => pct(v, 1)) + ')', 's5'),
      card('Horas por semana', '', 'jornada semanal ' + horasTexto(t.s6.jornadaSemanal) + ' × ' + horasTexto(t.s5.jornadaSemanal), 'par', [['6x1', horasTexto(t.s6.horasSemana), 's6'], ['5x2', horasTexto(t.s5.horasSemana), 's5']]),
      card('Horas por mês', '', 'estimativa: horas por semana × 52 ÷ 12', 'par', [['6x1', horasTexto(t.s6.horasMes), 's6'], ['5x2', horasTexto(t.s5.horasMes), 's5']]),
      card('Déficit de horas', '', t.deficitSemana > 0 ? 'horas 6x1 − horas 5x2 · ' + horasTexto(t.deficitDia) + ' por dia, em média' : t.aumento ? 'a 5x2 tem mais horas que a 6x1' : 'sem déficit de horas',
        'par perda', [['por semana', horasTexto(t.deficitSemana), 'def'], ['por mês', horasTexto(t.deficitMes), 'def']]),
      card('Perda de horas', pct(t.perdaPct, 2), t.deficitSemana > 0 ? 'déficit ÷ horas da 6x1 (' + horasTexto(t.deficitSemana) + ' de ' + horasTexto(t.s6.horasSemana) + ' por semana)' : 'sem perda de horas', t.deficitSemana > 0 ? 'perda' : 'ok'),
      card(u.Varios + ' para preservar os dias trabalhados', vazio ? '0' : qtd(t.equipesDiarias),
        (t.equipesDiarias ? (s > 1 ? qtd(t.pessoasDiarias) + ' pessoas · ' : '') + 'voltam a ' + qtd(diasApos) + ' dias trabalhados por semana (6x1: ' + qtd(t.s6.diasSemanaU) + ')' : 'sem dias trabalhados a menos')
        + (t.comPeso ? ' · peso médio ' + num(t.pesoFator, 2) + '×' : '') + (somaDif ? ' · somando cada ' + rot.toLowerCase() + ': ' + qtd(soma.equipesDiarias) : ''), t.equipesDiarias > 0 ? 'pres' : 'ok'),
    ].join('');

    $('#anComparativo').innerHTML = tabela(['Indicador', '6x1 (antes)', '5x2 (depois)', 'Diferença (5x2 − 6x1)', 'Variação'],
      linhasComparativo(t).map(l => [l.indicador, formatar(l.v6, l.tipo), formatar(l.v5, l.tipo), l.dif ? comSinal(l.diferenca, v => formatar(v, l.tipo)) : '', l.dif ? comSinal(l.variacao, v => pct(v, 1)) : '']), 'an-num');
    $('#anDeficit').innerHTML = tabela(['Indicador', 'Valor', 'Como é calculado'], vazio ? [] : linhasDeficit(t), 'an-deficit');

    // Gráficos grandes dos resultados, com o valor escrito em cada barra.
    const fig = (titulo, nota, svg, cls = '') => '<figure class="an-fig' + cls + '"><figcaption><strong>' + esc(titulo) + '</strong><span>' + esc(nota) + '</span></figcaption>' + svg + '</figure>';
    const barras = (titulo, itens, opts = {}) => graficoBarras({ titulo, itens, W: 560, L: 150, R: 130, linha: 58, barra: 36, grande: true, ...opts });
    const par = (v6, v5, fmt) => [{ rotulo: '6x1', valor: v6, texto: fmt(v6), classe: 's6' }, { rotulo: '5x2', valor: v5, texto: fmt(v5), classe: 's5' }];
    const g = dados.grupos;
    $('#anGraficos').innerHTML = vazio ? '<p class="an-vazio">Nenhum funcionário nos filtros escolhidos.</p>'
      : fig('Dias trabalhados por semana' + eqT, '6x1 × 5x2 e a 5x2 com ' + qtdUnidade(t.equipesDiarias, u) + ' para preservar os dias trabalhados',
        barras('Dias trabalhados por semana', [...par(t.s6.diasSemanaU, t.s5.diasSemanaU, qtd),
          ...(t.equipesDiarias ? [{ rotulo: '5x2 + ' + qtd(t.equipesDiarias) + (s > 1 ? ' equipe(s)' : ' pessoa(s)'), valor: diasApos, texto: qtd(diasApos), classe: 'apos' }] : [])]))
      + fig('Horas por semana', 'déficit de ' + horasTexto(t.deficitSemana) + ' por semana (' + pct(t.perdaPct) + ')', barras('Horas por semana', par(t.s6.horasSemana, t.s5.horasSemana, horasTexto)))
      + fig('Horas por mês (estimativa)', 'déficit de ' + horasTexto(t.deficitMes) + ' por mês · horas por semana × 52 ÷ 12', barras('Horas por mês', par(t.s6.horasMes, t.s5.horasMes, horasTexto)))
      + fig('Déficit e perda de horas', 'a barra inteira são as horas da 6x1: a parte azul é o que a 5x2 cobre, a vermelha é o déficit',
        graficoPerda({ titulo: 'Déficit e perda de horas', linhas: [
          { rotulo: 'Semana', h6: t.s6.horasSemana, h5: t.s5.horasSemana, texto5: horasTexto(t.s5.horasSemana), textoDeficit: t.deficitSemana > 0 ? '−' + horasTexto(t.deficitSemana) + ' (' + pct(t.perdaPct, 1) + ')' : 'sem déficit' },
          { rotulo: 'Mês', h6: t.s6.horasMes, h5: t.s5.horasMes, texto5: horasTexto(t.s5.horasMes), textoDeficit: t.deficitMes > 0 ? '−' + horasTexto(t.deficitMes) + ' (' + pct(t.perdaPct, 1) + ')' : 'sem déficit' }] }));

    // Por grupo (Agrupar por): déficit de horas e pessoas para preservar os dias de cada grupo (os 10 maiores).
    const curto = x => (x.length > 24 ? x.slice(0, 23) + '…' : x);
    const top = (k, n = 10) => g.filter(x => x[k] > 0).slice().sort((a, b) => b[k] - a[k] || b.n - a.n).slice(0, n);
    const tDef = top('deficitSemana'), tPres = top('equipesDiarias');
    const maisDe = (lista, k) => (g.filter(x => x[k] > 0).length > lista.length ? ' · os ' + lista.length + ' maiores de ' + g.filter(x => x[k] > 0).length + '; a tabela mostra todos' : '');
    $('#anGrupoGraficos').innerHTML = vazio || g.length < 2 ? ''
      : (tDef.length ? fig('Déficit de horas por semana, por ' + rot.toLowerCase(), 'horas 6x1 − horas 5x2 de cada ' + rot.toLowerCase() + maisDe(tDef, 'deficitSemana'),
        barras('Déficit de horas por semana, por ' + rot.toLowerCase(), tDef.map(x => ({ rotulo: curto(x.grupo), valor: x.deficitSemana, texto: horasTexto(x.deficitSemana) + ' · ' + pct(x.perdaPct, 1), classe: 'def' })), { L: 200, R: 140, linha: 44, barra: 26 })) : '')
      + (tPres.length ? fig(u.Varios + ' para preservar os dias, por ' + rot.toLowerCase(), 'cada ' + rot.toLowerCase() + ' arredondado para cima' + maisDe(tPres, 'equipesDiarias'),
        barras(u.Varios + ' para preservar os dias, por ' + rot.toLowerCase(), tPres.map(x => ({ rotulo: curto(x.grupo), valor: x.equipesDiarias, texto: qtd(x.equipesDiarias) + ' · ' + qtd(x.n) + ' func.', classe: 'apos' })), { L: 200, R: 140, linha: 44, barra: 26 })) : '');

    $('#anGrupoTitulo').textContent = 'Por ' + rot.toLowerCase();
    const totalLinha = linhaGrupo(t, t.comPeso), rodape = [totalLinha];
    if (g.length > 1) {
      const somaLinha = totalLinha.map(() => '');
      somaLinha[0] = 'Soma das linhas (cada ' + rot.toLowerCase() + ' arredondado)';
      somaLinha[somaLinha.length - 2] = qtd(soma.equipesHoras); somaLinha[somaLinha.length - 1] = qtd(soma.equipesDiarias);
      rodape.push(somaLinha);
    }
    $('#anGrupos').innerHTML = tabela([rot, ...cabGrupos(u, t.comPeso)], g.map(x => linhaGrupo(x, t.comPeso)), 'an-num an-grupos', rodape);
    $('#anGrupoNota').hidden = g.length < 2;

    $('#anResumo').innerHTML = '<ul>' + resumo(t, g).map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>';
    const h6 = horasTexto(t.s6.jornadaSemanal), h5 = horasTexto(t.s5.jornadaSemanal);
    $('#anPremissas').innerHTML = '<ul>'
      + '<li><b>Base:</b> só a quantidade de funcionários únicos (ativos) nos filtros. Não usa os dias, as folgas, as férias nem os feriados lançados na escala: é uma simulação matemática.</li>'
      + '<li><b>6x1:</b> 6 dias de trabalho e 1 folga por semana, ' + esc(h6) + ' por semana (' + esc(horasTexto(t.s6.jornadaDia)) + ' por dia). <b>5x2:</b> 5 dias e 2 folgas, ' + esc(h5) + ' por semana (' + esc(horasTexto(t.s5.jornadaDia)) + ' por dia). Jornada diária = jornada semanal ÷ dias. Cenários do modelo: 42h (transição) e 40h (final).</li>'
      + '<li><b>Tamanho da equipe:</b> ' + esc(TAMANHOS[s]) + '. Equipes = funcionários ÷ ' + s + '; dias trabalhados, média por dia e adicionais aparecem em ' + esc(u.varios) + '. As horas são sempre a soma das horas das pessoas (pessoa-hora).</li>'
      + '<li><b>Mês (estimativa):</b> 52 ÷ 12 = ' + esc(num(SEMANAS_MES, 2)) + ' semanas; valores mensais = valores semanais × 52 ÷ 12.</li>'
      + '<li><b>Média por dia</b> = dias trabalhados por semana ÷ 7: é uma média estimada, não a quantidade de pessoas presentes em uma data.</li>'
      + '<li><b>Déficit de horas</b> = máximo entre 0 e (horas 6x1 − horas 5x2). <b>Perda</b> = déficit ÷ horas 6x1. <b>FTE</b> = déficit ponderado ÷ jornada nova.</li>'
      + '<li><b>Peso por função:</b> peso 2 duplica o déficit das pessoas da função (funções que sempre trabalham juntas). Peso médio = soma dos pesos ÷ funcionários' + (t.comPeso ? ' = ' + esc(num(t.pesoFator, 2)) + '×' : ' (hoje todas com peso 1)') + '; déficit ponderado = déficit real × peso médio. O peso entra na reposição (horas e dias trabalhados), não muda o quadro nem as horas reais. Os pesos valem até recarregar a página.</li>'
      + '<li><b>Adicionais para repor as horas</b> = teto(FTE' + (s > 1 ? ' ÷ ' + s : '') + ')' + (s > 1 ? ' equipes (× ' + s + ' = pessoas)' : '') + '. <b>Para preservar os dias trabalhados</b> = teto(dias trabalhados a menos × peso médio ÷ 5' + (s > 1 ? ' ÷ ' + s : '') + '): objetivo diferente, não somar ao cálculo por horas.</li>'
      + '<li><b>Arredondamento:</b> o total geral é calculado com a quantidade total. A linha "Soma das linhas" soma cada ' + esc(rot.toLowerCase()) + ' arredondado separadamente (regra do Painel do modelo), por isso pode passar do total geral.</li></ul>';
  }

  async function exportar() {
    if (!dados) { toast('Aguarde o cálculo.'); return; }
    const t = dados.total, p = t.premissas, u = t.unidade, s = u.tamanho, rot = DIMENSOES[dimensao];
    const info = ['Filtros: ' + textoFiltros(), qtd(t.n) + ' funcionário(s) únicos · ' + TAMANHOS[s] + ' · jornada semanal 6x1 ' + horasTexto(p.jornada6) + ' e 5x2 ' + horasTexto(p.jornada5) + ' · mês = 52 ÷ 12 semanas' + (t.comPeso ? ' · peso 2: ' + Object.keys(pesos).filter(k => pesos[k] === 2).join(', ') + ' (peso médio ' + num(t.pesoFator, 2) + ')' : ''),
      'Simulação pela quantidade de funcionários: não usa os dias nem as folgas da escala. Médias por dia e valores mensais são estimativas.', stamp()];
    const R = info.length + 4, L = i => R + i, f = (formula, result, numFmt) => ({ value: { formula, result }, ...(numFmt ? { numFmt } : {}) });
    const v = (value, numFmt) => ({ value, ...(numFmt ? { numFmt } : {}) });
    const INT = '#,##0', DEC = '#,##0.00', PCT = '0.00%';
    const B = i => 'B' + L(i), C = i => 'C' + L(i);
    const s6 = t.s6, s5 = t.s5, eq = s > 1 ? ' (em equipes)' : '';
    // Linha com 6x1 (B) e 5x2 (C) por fórmula e a diferença (D = C − B).
    const linha = (i, nome, fb, fc, r6, r5, fmt, texto = '') => [nome, f(fb, r6, fmt), f(fc, r5, fmt), f(C(i) + '-' + B(i), r5 - r6, fmt), texto];
    const hh = (a, b) => horasTexto(a) + ' · ' + horasTexto(b) + ' · ' + comSinal(b - a, horasTexto);
    // Pesos por função das pessoas dos filtros: o peso médio da aba Comparativo é fórmula sobre esta lista.
    const fs = funcoesComPeso(dados.pessoas, pesos), fimPesos = R + fs.length - 1;
    const pesoCelula = fs.length ? f('IF(' + 'B' + R + '=0,1,SUMPRODUCT(Pesos!$B$' + R + ':$B$' + fimPesos + ',Pesos!$C$' + R + ':$C$' + fimPesos + ')/' + 'B' + R + ')', t.pesoFator, DEC) : v(1, DEC);
    const comparativo = [
      ['Funcionários', v(t.n, INT), f(B(0), t.n, INT), '', ''],
      ['Pessoas por equipe (1, 2 ou 3)', v(s, INT), f(B(1), s, INT), '', TAMANHOS[s]],
      ['Equipes (funcionários ÷ pessoas por equipe)', f(B(0) + '/' + B(1), s6.equipes, DEC), f(C(0) + '/' + C(1), s5.equipes, DEC), '', ''],
      ['Dias trabalhados por funcionário na semana', v(DIAS.s6, INT), v(DIAS.s5, INT), f(C(3) + '-' + B(3), DIAS.s5 - DIAS.s6, INT), ''],
      ['Jornada semanal por funcionário (horas)', v(p.jornada6, DEC), v(p.jornada5, DEC), f(C(4) + '-' + B(4), p.jornada5 - p.jornada6, DEC), hh(p.jornada6, p.jornada5)],
      ['Semanas por mês (52 ÷ 12)', f('52/12', SEMANAS_MES, DEC), f(B(5), SEMANAS_MES, DEC), '', ''],
      linha(6, 'Jornada diária por funcionário (horas decimais)', B(4) + '/' + B(3), C(4) + '/' + C(3), s6.jornadaDia, s5.jornadaDia, DEC, hh(s6.jornadaDia, s5.jornadaDia)),
      linha(7, 'Dias trabalhados por semana' + eq, B(0) + '*' + B(3) + '/' + B(1), C(0) + '*' + C(3) + '/' + C(1), s6.diasSemanaU, s5.diasSemanaU, DEC),
      linha(8, 'Dias trabalhados por mês' + eq + ' (estimativa)', B(7) + '*' + B(5), C(7) + '*' + C(5), s6.diasMesU, s5.diasMesU, DEC),
      linha(9, u.Varios + ' trabalhando por dia, em média (estimativa)', B(7) + '/7', C(7) + '/7', s6.mediaDiaU, s5.mediaDiaU, DEC),
      linha(10, 'Horas trabalhadas por semana', B(0) + '*' + B(4), C(0) + '*' + C(4), s6.horasSemana, s5.horasSemana, DEC, hh(s6.horasSemana, s5.horasSemana)),
      linha(11, 'Horas trabalhadas por mês (estimativa)', B(10) + '*' + B(5), C(10) + '*' + C(5), s6.horasMes, s5.horasMes, DEC, hh(s6.horasMes, s5.horasMes)),
      linha(12, 'Horas trabalhadas por dia, em média', B(10) + '/7', C(10) + '/7', s6.horasDia, s5.horasDia, DEC, hh(s6.horasDia, s5.horasDia)),
      ['Peso médio aplicado ao déficit (aba Pesos)', pesoCelula, '', '', t.comPeso ? 'funções com peso 2' : 'todas as funções com peso 1'],
    ];
    // Déficit e contratação: fórmulas sobre a aba Comparativo.
    const K = (col, i) => 'Comparativo!$' + col + '$' + L(i), D = i => 'B' + L(i);
    const deficit = [
      ['Déficit real de horas por semana', f('MAX(0,' + K('B', 10) + '-' + K('C', 10) + ')', t.deficitSemana, DEC), 'máximo entre 0 e (horas 6x1 − horas 5x2) · ' + horasTexto(t.deficitSemana)],
      ['Peso médio aplicado ao déficit', f(K('B', 13), t.pesoFator, DEC), 'soma dos pesos das pessoas ÷ funcionários (aba Pesos)'],
      ['Déficit ponderado de horas por semana', f(D(0) + '*' + D(1), t.deficitPonderadoSemana, DEC), 'déficit real × peso médio · é o que entra na reposição · ' + horasTexto(t.deficitPonderadoSemana)],
      ['Déficit real de horas por mês (estimativa)', f(D(0) + '*' + K('B', 5), t.deficitMes, DEC), 'déficit semanal × 52 ÷ 12 · ' + horasTexto(t.deficitMes)],
      ['Déficit real de horas por dia, em média', f(D(0) + '/7', t.deficitDia, DEC), 'déficit semanal ÷ 7 · ' + horasTexto(t.deficitDia)],
      ['Perda de horas', f('IF(' + K('B', 10) + '=0,"",' + D(0) + '/' + K('B', 10) + ')', t.perdaPct === null ? '' : t.perdaPct / 100, PCT), 'déficit real ÷ horas 6x1'],
      ['Déficit de ' + u.varios + ' trabalhando por dia, em média', f(K('B', 9) + '-' + K('C', 9), t.mediaDiaDeficitU, DEC), 'média por dia 6x1 − média por dia 5x2'],
      ['FTE de reposição', f(D(2) + '/' + K('C', 4), t.fte, DEC), 'déficit ponderado ÷ jornada nova'],
      [u.Varios + ' adicionais para repor as horas', f('ROUNDUP(ROUND(' + D(7) + '/' + K('B', 1) + ',6),0)', t.equipesHoras, INT), 'teto(FTE ÷ pessoas por equipe)'],
      ['Pessoas contratadas para repor as horas', f(D(8) + '*' + K('B', 1), t.pessoasHoras, INT), 'adicionais × pessoas por equipe'],
      ['Quadro após contratar (pessoas)', f(K('B', 0) + '+' + D(9), t.quadroApos, INT), 'funcionários + pessoas adicionais'],
      ['Capacidade após contratar, por semana (horas)', f(K('C', 10) + '+' + D(9) + '*' + K('C', 4), t.horasApos, DEC), 'horas 5x2 + pessoas adicionais × jornada nova · ' + horasTexto(t.horasApos)],
      ['Saldo após contratar vs. 6x1, por semana (horas)', f(D(11) + '-' + K('B', 10), t.saldoSemana, DEC), 'capacidade após − horas 6x1 · ' + comSinal(t.saldoSemana, horasTexto)],
      [u.Varios + ' adicionais para preservar os dias trabalhados', f('ROUNDUP(ROUND((' + K('B', 0) + '*' + K('B', 3) + '-' + K('C', 0) + '*' + K('C', 3) + ')*' + D(1) + '/' + K('C', 3) + '/' + K('B', 1) + ',6),0)', t.equipesDiarias, INT),
        'teto(dias trabalhados a menos × peso médio ÷ 5 ÷ pessoas por equipe) · objetivo diferente: não somar ao cálculo por horas'],
    ];
    // Por gestor: fórmulas com a quantidade da linha (coluna B) e as premissas da aba Comparativo. O peso médio de cada
    // linha (coluna P) é o valor calculado com as funções das pessoas daquela linha; o do total vem da aba Comparativo.
    const P = { s: K('B', 1), d6: K('B', 3), d5: K('C', 3), h6: K('B', 4), h5: K('C', 4), W: K('B', 5) };
    const grupos = dados.grupos, ultima = R + grupos.length - 1;
    const linhaG = (g, i, nCell, pesoCel) => {
      const c = x => x + (R + i);
      return [g.grupo, nCell, f(c('B') + '/' + P.s, g.equipes, DEC),
        f(c('B') + '*' + P.d6 + '/' + P.s, g.s6.diasSemanaU, DEC), f(c('B') + '*' + P.d5 + '/' + P.s, g.s5.diasSemanaU, DEC),
        f(c('D') + '/7', g.s6.mediaDiaU, DEC), f(c('E') + '/7', g.s5.mediaDiaU, DEC), f(c('F') + '-' + c('G'), g.mediaDiaDeficitU, DEC),
        f(c('B') + '*' + P.h6, g.s6.horasSemana, DEC), f(c('B') + '*' + P.h5, g.s5.horasSemana, DEC), f('MAX(0,' + c('I') + '-' + c('J') + ')', g.deficitSemana, DEC),
        f(c('K') + '*' + P.W, g.deficitMes, DEC), f('IF(' + c('I') + '=0,"",' + c('K') + '/' + c('I') + ')', g.perdaPct === null ? '' : g.perdaPct / 100),
        f('ROUNDUP(ROUND(' + c('Q') + '/' + P.h5 + '/' + P.s + ',6),0)', g.equipesHoras, INT), f('ROUNDUP(ROUND((' + c('D') + '-' + c('E') + ')*' + c('P') + '/' + P.d5 + ',6),0)', g.equipesDiarias, INT),
        pesoCel, f(c('K') + '*' + c('P'), g.deficitPonderadoSemana, DEC)];
    };
    const linhasGrupo = grupos.map((g, i) => linhaG(g, i, v(g.n, INT), v(g.pesoFator, DEC)));
    if (grupos.length) {
      linhasGrupo.push(linhaG(t, grupos.length, f('SUM(B' + R + ':B' + ultima + ')', t.n, INT), f(K('B', 13), t.pesoFator, DEC)));
      if (grupos.length > 1) linhasGrupo.push(['Soma das linhas (cada ' + rot.toLowerCase() + ' arredondado)', '', '', '', '', '', '', '', '', '', '', '', '',
        f('SUM(N' + R + ':N' + ultima + ')', t.somaGrupos.equipesHoras, INT), f('SUM(O' + R + ':O' + ultima + ')', t.somaGrupos.equipesDiarias, INT)]);
    }
    const e = s > 1 ? ' (equipes)' : '';
    const cabG = ['Funcionários', 'Equipes', 'Dias trab./semana 6x1' + e, 'Dias trab./semana 5x2' + e, 'Média/dia 6x1' + e, 'Média/dia 5x2' + e, 'Déficit/dia' + e, 'Horas/semana 6x1', 'Horas/semana 5x2',
      'Déficit real de horas/semana', 'Déficit real de horas/mês (estimativa)', 'Perda de horas', u.Varios + ' p/ repor as horas', u.Varios + ' p/ preservar os dias', 'Peso médio', 'Déficit ponderado de horas/semana'];
    const sheets = [
      { name: 'Comparativo', columns: [{ header: 'Indicador', width: 58 }, { header: '6x1 (antes)', width: 14 }, { header: '5x2 (depois)', width: 14 }, { header: 'Diferença (5x2 − 6x1)', width: 18 },
        { header: 'Em horas e minutos (6x1 · 5x2 · diferença)', width: 44 }], rows: comparativo },
      { name: 'Déficit e contratação', columns: [{ header: 'Indicador', width: 52 }, { header: 'Valor', width: 14 }, { header: 'Como é calculado', width: 90 }], rows: deficit },
      { name: 'Por ' + rot.toLowerCase(), freeze: 1, columns: [{ header: rot, width: 34 }, ...cabG.map((header, i) => ({ header, width: 15, ...(i === 11 ? { numFmt: PCT } : {}) }))], rows: linhasGrupo },
      { name: 'Pesos', columns: [{ header: 'Função', width: 40 }, { header: 'Pessoas', width: 12, numFmt: INT }, { header: 'Peso (1 ou 2)', width: 14, numFmt: INT }],
        rows: fs.map(x => [x.funcao, x.n, x.peso]) },
      { name: 'Funcionários', columns: ['Matrícula', 'Funcionário', 'Gestor', 'Cidade', 'Função', 'Setor', 'Equipe'].map((header, i) => ({ header, width: [12, 34, 30, 20, 26, 30, 18][i] })),
        rows: dados.pessoas.map(x => [x.matricula || '', x.nome || x.name || '', x.gestor || '', x.municipio || '', x.cargo || x.role || '', x.setor || x.equipe || '', x.equipe_escala || '']) },
      { name: 'Premissas', columns: [{ header: 'Premissa ou regra', width: 120, wrap: true }], rows: [
        ['Base: só a quantidade de funcionários únicos (ativos) nos filtros (aba Funcionários). Não usa os dias, as folgas, as férias nem os feriados lançados na escala.'],
        ['6x1: 6 dias de trabalho e 1 folga por semana, ' + horasTexto(p.jornada6) + ' por semana. 5x2: 5 dias e 2 folgas, ' + horasTexto(p.jornada5) + ' por semana. Jornada diária = jornada semanal ÷ dias.'],
        ['Tamanho da equipe: ' + TAMANHOS[s] + '. Equipes = funcionários ÷ pessoas por equipe; dias trabalhados, média por dia e adicionais em ' + u.varios + '. Horas = soma das horas das pessoas.'],
        ['Dias trabalhados por semana = funcionários × dias (÷ pessoas por equipe). Média por dia = dias trabalhados por semana ÷ 7 (estimativa, não é a presença de uma data). Horas por semana = funcionários × jornada semanal.'],
        ['Mês (estimativa) = 52 ÷ 12 semanas.'],
        ['Déficit de horas = máximo entre 0 e (horas 6x1 − horas 5x2). Perda = déficit ÷ horas 6x1. FTE = déficit ponderado ÷ jornada nova. Adicionais para repor as horas = teto(FTE ÷ pessoas por equipe).'],
        ['Adicionais para preservar os dias trabalhados = teto(dias trabalhados a menos × peso médio ÷ 5 ÷ pessoas por equipe): objetivo diferente, não somar ao cálculo por horas.'],
        ['Peso por função: peso 2 duplica o déficit das pessoas da função. Peso médio = soma dos pesos das pessoas ÷ funcionários; déficit ponderado = déficit real × peso médio; FTE = déficit ponderado ÷ jornada nova. O peso não muda o quadro nem as horas reais. Mude o peso na aba Pesos e o total é recalculado; o peso médio de cada linha da aba Por ' + rot.toLowerCase() + ' é o valor do momento da extração.'],
        ['Cada ' + rot.toLowerCase() + ' é arredondado separadamente; a linha Total geral usa a quantidade total e a linha Soma das linhas soma os arredondamentos.'],
        ['As células das abas Comparativo, Déficit e contratação e Por ' + rot.toLowerCase() + ' são fórmulas: mude a jornada semanal ou as pessoas por equipe na aba Comparativo e tudo é recalculado.']] },
    ];
    try {
      const hoje = new Date();
      await download({ filename: 'analise_capacidade_6x1_5x2_' + hoje.getFullYear() + '-' + String(hoje.getMonth() + 1).padStart(2, '0') + '-' + String(hoje.getDate()).padStart(2, '0') + '.xlsx', title: 'Capacidade operacional 6x1 × 5x2', info, sheets });
      onExport?.('Análise 6x1 × 5x2');
      toast('Planilha extraída.', true);
    } catch (error) { toast(error?.message || 'Falha ao extrair a planilha.'); }
  }

  for (const id of ['#anH6', '#anH5', '#anTam']) { $(id).addEventListener('input', () => { if (carregado) calcular(); }); $(id).addEventListener('change', () => { if (carregado) calcular(); }); }
  $('#anDim').addEventListener('change', ev => { dimensao = ev.target.value; if (carregado) calcular(); });
  for (const b of document.querySelectorAll('#analysisPage [data-cen]')) b.onclick = () => { $('#anH5').value = b.dataset.cen; if (carregado) calcular(); };
  $('#anPesos').addEventListener('click', ev => {
    const b = ev.target.closest('button[data-pfun]');
    if (!b) return;
    if (b.dataset.p === '2') pesos[b.dataset.pfun] = 2; else delete pesos[b.dataset.pfun];
    if (carregado) calcular();
  });
  $('#anPesos1').onclick = () => { pesos = {}; if (carregado) calcular(); };
  $('#anPesos2').onclick = () => { for (const f of funcoesComPeso(funcionariosUnicos(filtros.apply(pessoas)))) pesos[f.funcao] = 2; if (carregado) calcular(); };
  $('#anExport').onclick = exportar;

  return {
    show: atualizar,
    // Funcionários mudaram (cadastro, outra conta): recarrega na próxima vez.
    invalidar: () => { carregado = false; },
    get busy() { return busy; },
  };
}
