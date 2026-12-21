// Página Análise: capacidade operacional 6x1 × 5x2 pela QUANTIDADE de funcionários dos filtros, com as regras do
// modelo de dimensionamento 6x1 → 5x2 (jornada semanal, 52/12 semanas por mês, FTE e teto por tamanho de equipe).
// Não lê a escala lançada (dias, folgas, férias, feriados): é uma simulação matemática. Todos os perfis que veem a
// escala, cada um no seu escopo (o banco só devolve os funcionários que a conta pode ver). Nada vai para o banco: só
// os pesos por função ficam salvos neste navegador (botão "Salvar pesos", em analise-pesos.js).
// Duas visões: análise por dias trabalhados e análise por déficit de horas, cada uma com cards, gráficos e a tabela
// do "Agrupar por". Os cálculos ficam em analise-capacidade.js, os gráficos em analise-graficos.js e o HTML baixado
// em analise-apresentacao.js; aqui só a interface e a planilha.
import { PREMISSAS_PADRAO, DIMENSOES, DIAS, TAMANHOS, CENARIOS_5X2, SEMANAS_MES, calcularCapacidade, consolidar, funcoesComPeso, funcionariosUnicos, linhasComparativo, linhasDeficit, formatar, resumo,
  paraHoras, horasTexto, num, pct, qtd, qtdUnidade, qtdEquipes, comSinal } from './analise-capacidade.js?v=visual';
import { createMultiFilters } from './filtros-funcionarios.js?v=analise';
import { esc, graficoColunas, graficoGrupos, graficoBarras, graficoPerda } from './analise-graficos.js?v=visual';
import { lerPesos, salvarPesos, mesmosPesos } from './analise-pesos.js?v=visual';
import { montarApresentacao, baixarHtml } from './analise-apresentacao.js?v=visual';

export { esc, graficoColunas, graficoGrupos, graficoBarras, graficoPerda };

const tabela = (cab, linhas, cls = '', rodape = null) => '<div class="an-table-wrap"><table class="an-table ' + cls + '"><thead><tr>' + cab.map(c => '<th scope="col">' + esc(c) + '</th>').join('') + '</tr></thead><tbody>'
  + (linhas.length ? linhas.map(l => '<tr>' + l.map(v => '<td>' + esc(v) + '</td>').join('') + '</tr>').join('') : '<tr><td colspan="' + cab.length + '" class="an-empty">Nenhum funcionário nos filtros escolhidos.</td></tr>')
  + '</tbody>' + (rodape && linhas.length ? '<tfoot>' + rodape.map(r => '<tr>' + r.map(v => '<td>' + esc(v) + '</td>').join('') + '</tr>').join('') + '</tfoot>' : '') + '</table></div>';

// Colunas da tabela do "Agrupar por" em cada visão ('dias' ou 'horas'). As quantidades (dias, média por dia,
// adicionais) saem em equipes quando o tamanho é 2 ou 3 ou quando há peso por função (peso 2 = 2 funcionários por
// equipe). Os funcionários reais ficam numa coluna separada das equipes (unidades operacionais).
export function cabGrupos(vista, u, comPeso = false) {
  const eqs = u.tamanho > 1 || comPeso, e = eqs ? ' (equipes)' : '', base = ['Funcionários reais', ...(eqs ? ['Equipes'] : []), ...(comPeso ? ['Peso médio'] : [])];
  return vista === 'horas'
    ? [...base, 'Horas/semana 6x1', 'Horas/semana 5x2', 'Déficit de horas/semana', 'Déficit de horas/mês (estimativa)', 'Perda de horas', 'FTE de reposição', u.Varios + ' p/ repor as horas']
    : [...base, 'Dias trab./semana 6x1' + e, 'Dias trab./semana 5x2' + e, 'Dias a menos/semana' + e, 'Média/dia 6x1' + e, 'Média/dia 5x2' + e, 'Déficit/dia' + e, u.Varios + ' p/ preservar os dias'];
}
export function linhaGrupo(vista, g, comPeso = false) {
  const base = [g.grupo, qtd(g.n), ...(g.unidade.tamanho > 1 || comPeso ? [qtd(g.equipes)] : []), ...(comPeso ? [num(g.pesoFator, 2)] : [])];
  return vista === 'horas'
    ? [...base, horasTexto(g.s6.horasSemana), horasTexto(g.s5.horasSemana), horasTexto(g.deficitSemana), horasTexto(g.deficitMes), pct(g.perdaPct), num(g.fte, 2), qtd(g.equipesHoras)]
    : [...base, qtd(g.s6.diasSemanaU), qtd(g.s5.diasSemanaU), qtd(g.diariasMenosSemanaU), num(g.s6.mediaDiaU, 2), num(g.s5.mediaDiaU, 2), num(g.mediaDiaDeficitU, 2), qtd(g.equipesDiarias)];
}

// Card dos resultados: rótulo, valor grande e nota. pares = [[rótulo, valor, classe]] mostra 2 valores lado a lado
// (6x1 e 5x2, ou semana e mês) no lugar de um só.
export function card(rotulo, valor, nota = '', classe = '', pares = null) {
  const corpo = pares ? '<div class="an-pair">' + pares.map(([r, v, c]) => '<div class="' + (c || '') + '"><small>' + esc(r) + '</small><b>' + esc(v) + '</b></div>').join('') + '</div>' : '<strong>' + esc(valor) + '</strong>';
  return '<div class="an-card ' + classe + '"><span class="an-card-t">' + esc(rotulo) + '</span>' + corpo + (nota ? '<em>' + esc(nota) + '</em>' : '') + '</div>';
}

const fig = (titulo, nota, svg, legenda = '', cls = '') => '<figure class="an-fig' + (cls ? ' ' + cls : '') + '"><figcaption><strong>' + esc(titulo) + '</strong>' + (nota ? '<span>' + esc(nota) + '</span>' : '') + '</figcaption>' + legenda + svg + '</figure>';
const legenda = itens => '<div class="an-legend" aria-hidden="true">' + itens.map(([c, r]) => '<span><i class="' + c + '"></i>' + esc(r) + '</span>').join('') + '</div>';
// Diferença entre duas barras (selo da linha que liga as barras): valor e %.
const variacao = (a, b, fmt) => ({ texto: comSinal(b - a, fmt), sub: a ? comSinal(((b - a) * 100) / a, v => pct(v, 1)) : '' });
const eixoN = v => num(v, Number.isInteger(v) ? 0 : 1), eixoH = v => num(v) + 'h';
const VAZIO = '<p class="an-vazio">Nenhum funcionário nos filtros escolhidos.</p>';

export function initAnalysisPage({ carregar, toast, explain, download, onExport, stamp = () => '' }) {
  const $ = s => document.querySelector(s);
  let pessoas = [], carregado = false, busy = false, seq = 0, dimensao = 'gestor', dados = null, vista = 'dias';
  // Peso por função ({ 'Função': 2 }): começa com os pesos salvos neste navegador (todas com peso 1 se não houver).
  let pesos = lerPesos(), salvos = { ...pesos };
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

  // Visões: análise por dias trabalhados e análise por déficit de horas (abas).
  function mostrarVista(v) {
    vista = v === 'horas' ? 'horas' : 'dias';
    for (const b of document.querySelectorAll('#analysisPage [data-vista]')) {
      const on = b.dataset.vista === vista;
      b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1;
    }
    $('#anVistaDias').hidden = vista !== 'dias'; $('#anVistaHoras').hidden = vista !== 'horas';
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
    $('#anTamNota').textContent = t.unidade.emEquipes ? 'resultados em equipes (' + t.unidade.tipo + ')' : 'resultados em pessoas';
    $('#anFiltrosAtivos').textContent = qtd(t.n) + ' funcionário(s) reais' + (t.unidade.emEquipes ? ' = ' + qtdEquipes(t.equipes) + (t.comPeso ? ' pelo peso por função (peso médio ' + num(t.pesoFator, 2) + ')' : '') : '')
      + ' · ' + textoFiltros();
    for (const b of document.querySelectorAll('#analysisPage [data-cen]')) b.classList.toggle('on', Number(b.dataset.cen) === t.premissas.jornada5);
    desenharPesos(c.pessoas, t.premissas);
    desenhar();
  }

  // Peso por função: as funções das pessoas dos filtros, com o efeito do peso em cada uma.
  function desenharPesos(lista, prem) {
    const fs = funcoesComPeso(lista, pesos), com2 = fs.filter(f => f.peso === 2).length;
    $('#anPesosBadge').textContent = com2 ? com2 + ' função(ões) com peso 2' : 'todas com peso 1';
    $('#anPesosBadge').classList.toggle('on', com2 > 0);
    $('#anPesos').innerHTML = fs.length ? fs.map(f => {
      const r = calcularCapacidade(f.n, prem, f.peso);
      return '<div class="an-peso' + (f.peso === 2 ? ' p2' : '') + '"><div class="an-peso-top"><span class="an-peso-nome">' + esc(f.funcao) + '</span><span class="an-peso-n">' + qtd(f.n) + ' funcionário(s)</span></div>'
        + '<div class="an-seg" role="group" aria-label="Peso da função ' + esc(f.funcao) + '">'
        + '<button type="button" data-pfun="' + esc(f.funcao) + '" data-p="1" class="' + (f.peso === 1 ? 'on' : '') + '" aria-pressed="' + (f.peso === 1) + '">Peso 1 · individual</button>'
        + '<button type="button" data-pfun="' + esc(f.funcao) + '" data-p="2" class="' + (f.peso === 2 ? 'on' : '') + '" aria-pressed="' + (f.peso === 2) + '">Peso 2 · dupla (÷ 2)</button></div>'
        + '<span class="an-peso-ef">' + esc(qtd(f.n)) + ' funcionário(s) = <b>' + esc(qtd(r.unidades)) + '</b> unidade(s) operacional(is) · déficit <b>' + esc(horasTexto(r.deficitSemana)) + '</b> por semana</span></div>';
    }).join('') : '<p class="an-vazio">Nenhum funcionário nos filtros escolhidos.</p>';
    estadoPesos();
  }
  function estadoPesos() {
    const igual = mesmosPesos(pesos, salvos), st = $('#anPesosStatus');
    $('#anPesosSalvar').disabled = igual;
    st.textContent = !igual ? 'Alterações não salvas: clique em Salvar pesos para manter no próximo acesso.'
      : Object.keys(salvos).length ? 'Pesos salvos neste navegador: valem nos próximos acessos.' : 'Todas as funções com peso 1 (padrão).';
    st.classList.toggle('pendente', !igual);
  }

  function desenhar() {
    const t = dados.total, u = t.unidade, s = u.tamanho, e = u.emEquipes, vazio = !t.n, g = dados.grupos, rot = DIMENSOES[dimensao], rotm = rot.toLowerCase(), eqT = e ? ' (em ' + u.varios + ')' : '';
    const h6 = horasTexto(t.s6.jornadaSemanal), h5 = horasTexto(t.s5.jornadaSemanal), base = t.comPeso ? qtd(t.unidades) + ' unidades operacionais' : qtd(t.n) + ' funcionário(s)';
    // Títulos conforme a unidade: em equipes quando há peso 2 ou cálculo por dupla/trio.
    const dt = e ? 'Dias trabalhados pelas equipes por semana' : 'Dias trabalhados por semana', hs = e ? 'Horas das equipes' : 'Horas';
    const func = v => qtd(v) + ' funcionário' + (Math.abs(v - 1) < 1e-9 ? '' : 's');
    // Funcionários reais separados das equipes (unidades operacionais).
    const cardTotal = e && !vazio
      ? card('Funcionários reais e equipes', '', t.comPeso ? 'equipes = funcionários ÷ peso (peso médio ' + num(t.pesoFator, 2) + (s > 1 ? ', ÷ ' + s : '') + ')' : 'equipes = funcionários ÷ ' + s, 'total par', [['Funcionários reais', qtd(t.n), ''], ['Equipes', qtd(t.equipes), '']])
      : card('Funcionários reais', qtd(t.n), vazio ? 'nenhum funcionário nos filtros' : 'únicos nos filtros escolhidos', 'total' + (vazio ? ' aviso' : ''));

    // ── Visão 1: análise por dias trabalhados ──
    $('#anCardsDias').innerHTML = [
      cardTotal,
      card(dt + ' · 6x1', qtd(t.s6.diasSemanaU), base + ' × ' + DIAS.s6 + ' dias' + (s > 1 ? ' ÷ ' + s : ''), 's6'),
      card(dt + ' · 5x2', qtd(t.s5.diasSemanaU), base + ' × ' + DIAS.s5 + ' dias' + (s > 1 ? ' ÷ ' + s : ''), 's5'),
      card('Déficit de dias por semana' + (e ? ' (equipes)' : ''), qtd(t.diariasMenosSemanaU), vazio ? 'sem funcionários' : comSinal(t.diariasVariacaoPct, v => pct(v, 1)) + ' na 5x2 · ' + qtd(t.s6.diasMesU - t.s5.diasMesU) + ' por mês (estimativa)', t.diariasMenosSemanaU > 0 ? 'perda' : 'ok'),
      card('Média de ' + u.varios + ' trabalhando por dia', '', 'estimativa (dias trabalhados ÷ 7) · déficit de ' + num(t.mediaDiaDeficitU, 2) + ' por dia', 'par', [['6x1', num(t.s6.mediaDiaU, 2), 's6'], ['5x2', num(t.s5.mediaDiaU, 2), 's5']]),
      card(u.Varios + ' adicionais para preservar os dias', vazio ? '0' : qtd(t.equipesDiarias),
        t.equipesDiarias ? (e ? func(t.pessoasDiarias) + ' adicionais · ' : '') + 'a 5x2 volta a ' + qtd(t.diasAposU) + ' dias trabalhados por semana (6x1: ' + qtd(t.s6.diasSemanaU) + ')' : 'sem dias trabalhados a menos', t.equipesDiarias > 0 ? 'pres' : 'ok'),
    ].join('');
    const apos = t.equipesDiarias > 0, subApos = '+ ' + qtdUnidade(t.equipesDiarias, u), mediaApos = t.diasAposU / 7;
    $('#anGraficosDias').innerHTML = vazio ? VAZIO
      : fig(dt, apos ? '6x1, 5x2 e 5x2 com os adicionais para preservar os dias · diferença entre as colunas' : '6x1 e 5x2 · diferença entre as colunas',
        graficoColunas({ titulo: 'Dias trabalhados por semana', eixo: eixoN,
          itens: [{ rotulo: '6x1', sub: 'antes', valor: t.s6.diasSemanaU, texto: qtd(t.s6.diasSemanaU), classe: 's6' }, { rotulo: '5x2', sub: 'depois', valor: t.s5.diasSemanaU, texto: qtd(t.s5.diasSemanaU), classe: 's5' },
            ...(apos ? [{ rotulo: '5x2 + adicionais', sub: subApos, valor: t.diasAposU, texto: qtd(t.diasAposU), classe: 'apos' }] : [])],
          ligacoes: [variacao(t.s6.diasSemanaU, t.s5.diasSemanaU, qtd), ...(apos ? [variacao(t.s5.diasSemanaU, t.diasAposU, qtd)] : [])] }))
      + fig('Média de ' + u.varios + ' trabalhando por dia', 'estimativa: dias trabalhados por semana ÷ 7',
        graficoColunas({ titulo: 'Média de ' + u.varios + ' trabalhando por dia', eixo: eixoN,
          itens: [{ rotulo: '6x1', sub: 'antes', valor: t.s6.mediaDiaU, texto: num(t.s6.mediaDiaU, 2), classe: 's6' }, { rotulo: '5x2', sub: 'depois', valor: t.s5.mediaDiaU, texto: num(t.s5.mediaDiaU, 2), classe: 's5' },
            ...(apos ? [{ rotulo: '5x2 + adicionais', sub: subApos, valor: mediaApos, texto: num(mediaApos, 2), classe: 'apos' }] : [])],
          ligacoes: [variacao(t.s6.mediaDiaU, t.s5.mediaDiaU, v => num(v, 2)), ...(apos ? [variacao(t.s5.mediaDiaU, mediaApos, v => num(v, 2))] : [])] }));

    // ── Visão 2: análise por déficit de horas ──
    $('#anCardsHoras').innerHTML = [
      cardTotal,
      card(hs + ' por semana', '', (t.comPeso ? qtd(t.unidades) + ' unidades operacionais × ' : 'jornada semanal ') + h6 + ' e ' + h5, 'par', [['6x1', horasTexto(t.s6.horasSemana), 's6'], ['5x2', horasTexto(t.s5.horasSemana), 's5']]),
      card(hs + ' por mês', '', 'estimativa: horas por semana × 52 ÷ 12', 'par', [['6x1', horasTexto(t.s6.horasMes), 's6'], ['5x2', horasTexto(t.s5.horasMes), 's5']]),
      card('Déficit de horas', '', t.deficitSemana > 0 ? 'horas 6x1 − horas 5x2 · ' + horasTexto(t.deficitDia) + ' por dia, em média' : t.aumento ? 'a 5x2 tem mais horas que a 6x1' : 'sem déficit de horas',
        'par perda', [['por semana', horasTexto(t.deficitSemana), 'def'], ['por mês', horasTexto(t.deficitMes), 'def']]),
      card('Perda de horas', pct(t.perdaPct, 2), t.deficitSemana > 0 ? 'déficit ÷ horas da 6x1 (' + horasTexto(t.deficitSemana) + ' de ' + horasTexto(t.s6.horasSemana) + ' por semana)' : 'sem perda de horas', t.deficitSemana > 0 ? 'perda' : 'ok'),
      card(u.Varios + ' adicionais para repor as horas', vazio ? '0' : qtd(t.equipesHoras),
        t.equipesHoras ? (e ? func(t.pessoasHoras) + ' adicionais · ' : '') + 'FTE ' + num(t.fte, 2) + ' · capacidade após: ' + horasTexto(t.horasApos) + ' por semana (' + comSinal(t.saldoSemana, horasTexto) + ' vs. 6x1)' : 'sem déficit de horas para repor', t.equipesHoras > 0 ? 'pres' : 'ok'),
    ].join('');
    const contrata = t.equipesHoras > 0, subContrata = '+ ' + qtdUnidade(t.equipesHoras, u);
    $('#anGraficosHoras').innerHTML = vazio ? VAZIO
      : fig(hs + ' por semana', 'déficit de ' + horasTexto(t.deficitSemana) + ' por semana (' + pct(t.perdaPct, 1) + ')',
        graficoColunas({ titulo: 'Horas por semana', eixo: eixoH,
          itens: [{ rotulo: '6x1', sub: 'antes', valor: t.s6.horasSemana, texto: horasTexto(t.s6.horasSemana), classe: 's6' }, { rotulo: '5x2', sub: 'depois', valor: t.s5.horasSemana, texto: horasTexto(t.s5.horasSemana), classe: 's5' },
            ...(contrata ? [{ rotulo: '5x2 + adicionais', sub: subContrata, valor: t.horasApos, texto: horasTexto(t.horasApos), classe: 'apos' }] : [])],
          ligacoes: [variacao(t.s6.horasSemana, t.s5.horasSemana, horasTexto), ...(contrata ? [variacao(t.s5.horasSemana, t.horasApos, horasTexto)] : [])] }))
      + fig(hs + ' por mês (estimativa)', 'déficit de ' + horasTexto(t.deficitMes) + ' por mês · horas por semana × 52 ÷ 12',
        graficoColunas({ titulo: 'Horas por mês', eixo: eixoH,
          itens: [{ rotulo: '6x1', sub: 'antes', valor: t.s6.horasMes, texto: horasTexto(t.s6.horasMes), classe: 's6' }, { rotulo: '5x2', sub: 'depois', valor: t.s5.horasMes, texto: horasTexto(t.s5.horasMes), classe: 's5' }],
          ligacoes: [variacao(t.s6.horasMes, t.s5.horasMes, horasTexto)] }))
      + fig('Déficit e perda de horas', 'barra inteira = horas da 6x1 (100%): parte coberta pela 5x2 e déficit',
        graficoPerda({ titulo: 'Déficit e perda de horas', W: 1040, L: 96, R: 200, linha: 54, barra: 30, linhas: [
          { rotulo: 'Semana', h6: t.s6.horasSemana, h5: t.s5.horasSemana, texto5: horasTexto(t.s5.horasSemana), textoDeficit: t.deficitSemana > 0 ? '−' + horasTexto(t.deficitSemana) + ' (' + pct(t.perdaPct, 1) + ')' : 'sem déficit' },
          { rotulo: 'Mês', h6: t.s6.horasMes, h5: t.s5.horasMes, texto5: horasTexto(t.s5.horasMes), textoDeficit: t.deficitMes > 0 ? '−' + horasTexto(t.deficitMes) + ' (' + pct(t.perdaPct, 1) + ')' : 'sem déficit' }] }),
        legenda([['s5', 'Horas cobertas pela 5x2'], ['def', 'Déficit (perda)']]), 'an-fig-wide');

    // ── Agrupar por: gráficos e tabela de cada visão ──
    const TOP = 10, porN = (a, b) => b.n - a.n || a.grupo.localeCompare(b.grupo, 'pt-BR');
    const maiores = (k, lista = g.filter(x => x[k] > 0)) => ({ itens: lista.slice().sort((a, b) => b[k] - a[k] || porN(a, b)).slice(0, TOP), total: lista.length });
    const nota = (n, total, texto) => texto + (total > n ? ' · os ' + n + ' maiores de ' + total + '; a tabela mostra todos' : '');
    const dica = x => x.grupo + ' · ' + qtd(x.n) + ' funcionário(s) reais' + (e ? ' = ' + qtdEquipes(x.equipes) : '');
    const compara = g.slice().sort(porN).slice(0, TOP), varios = !vazio && g.length > 1;
    const leg65 = legenda([['s6', '6x1'], ['s5', '5x2']]);
    const pres = maiores('equipesDiarias'), def = maiores('deficitSemana');
    for (const id of ['#anGrupoTituloDias', '#anGrupoTituloHoras']) $(id).textContent = 'Por ' + rotm;
    $('#anGrupoGraficosDias').innerHTML = !varios ? ''
      : fig(dt + ': 6x1 × 5x2, por ' + rotm, nota(compara.length, g.length, 'por semana · à direita, a diferença 5x2 − 6x1'),
        graficoGrupos({ titulo: 'Dias trabalhados por semana, por ' + rotm, grupos: compara.map(x => ({ rotulo: x.grupo, dica: dica(x), v6: x.s6.diasSemanaU, v5: x.s5.diasSemanaU, t6: qtd(x.s6.diasSemanaU), t5: qtd(x.s5.diasSemanaU),
          delta: comSinal(x.s5.diasSemanaU - x.s6.diasSemanaU, qtd) + ' dias' })) }), leg65)
      + (pres.itens.length ? fig(u.Varios + ' adicionais para preservar os dias, por ' + rotm, nota(pres.itens.length, pres.total, 'cada ' + rotm + ' calculado e arredondado para cima separadamente'),
        graficoBarras({ titulo: u.Varios + ' adicionais para preservar os dias, por ' + rotm, grande: true, itens: pres.itens.map(x => ({ rotulo: x.grupo, dica: dica(x) + ' · ' + qtd(x.diariasMenosSemanaU) + ' dias a menos por semana' + (e ? ' · ' + func(x.pessoasDiarias) + ' adicionais' : ''), valor: x.equipesDiarias, texto: qtdUnidade(x.equipesDiarias, u), classe: 'apos' })) })) : '');
    $('#anGrupoGraficosHoras').innerHTML = !varios ? ''
      : fig(hs + ' por semana: 6x1 × 5x2, por ' + rotm, nota(compara.length, g.length, 'por semana · à direita, a diferença 5x2 − 6x1'),
        graficoGrupos({ titulo: 'Horas por semana, por ' + rotm, grupos: compara.map(x => ({ rotulo: x.grupo, dica: dica(x), v6: x.s6.horasSemana, v5: x.s5.horasSemana, t6: horasTexto(x.s6.horasSemana), t5: horasTexto(x.s5.horasSemana),
          delta: comSinal(x.s5.horasSemana - x.s6.horasSemana, horasTexto) })) }), leg65)
      + (def.itens.length ? fig('Déficit de horas por semana, por ' + rotm, nota(def.itens.length, def.total, 'horas 6x1 − horas 5x2 e a perda em %'),
        graficoBarras({ titulo: 'Déficit de horas por semana, por ' + rotm, grande: true, itens: def.itens.map(x => ({ rotulo: x.grupo, dica: dica(x), valor: x.deficitSemana, texto: horasTexto(x.deficitSemana) + ' (' + pct(x.perdaPct, 1) + ')', classe: 'def' })) })) : '');
    for (const v of ['dias', 'horas']) {
      const sufixo = v === 'dias' ? 'Dias' : 'Horas';
      $('#anGrupos' + sufixo).innerHTML = tabela([rot, ...cabGrupos(v, u, t.comPeso)], g.map(x => linhaGrupo(v, x, t.comPeso)), 'an-num an-grupos', [linhaGrupo(v, t, t.comPeso)]);
    }

    // ── Detalhes do cálculo (as duas visões) ──
    $('#anComparativo').innerHTML = tabela(['Indicador', '6x1 (antes)', '5x2 (depois)', 'Diferença (5x2 − 6x1)', 'Variação'],
      linhasComparativo(t).map(l => [l.indicador, formatar(l.v6, l.tipo), formatar(l.v5, l.tipo), l.dif ? comSinal(l.diferenca, v => formatar(v, l.tipo)) : '', l.dif ? comSinal(l.variacao, v => pct(v, 1)) : '']), 'an-num');
    $('#anDeficit').innerHTML = tabela(['Indicador', 'Valor', 'Como é calculado'], vazio ? [] : linhasDeficit(t), 'an-deficit');
    $('#anResumo').innerHTML = '<ul>' + resumo(t, g).map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>';
    $('#anPremissas').innerHTML = '<ul>'
      + '<li><b>Base:</b> só a quantidade de funcionários únicos (ativos) nos filtros. Não usa os dias, as folgas, as férias nem os feriados lançados na escala: é uma simulação matemática.</li>'
      + '<li><b>6x1:</b> 6 dias de trabalho e 1 folga por semana, ' + esc(h6) + ' por semana (' + esc(horasTexto(t.s6.jornadaDia)) + ' por dia). <b>5x2:</b> 5 dias e 2 folgas, ' + esc(h5) + ' por semana (' + esc(horasTexto(t.s5.jornadaDia)) + ' por dia). Jornada diária = jornada semanal ÷ dias. Cenários do modelo: 42h (transição) e 40h (final).</li>'
      + '<li><b>Tamanho da equipe:</b> ' + esc(TAMANHOS[s]) + '. Equipes = funcionários ÷ ' + s + '; dias trabalhados, média por dia e adicionais aparecem em ' + esc(u.varios) + '. As horas são sempre a soma das horas das pessoas (pessoa-hora).</li>'
      + '<li><b>Mês (estimativa):</b> 52 ÷ 12 = ' + esc(num(SEMANAS_MES, 2)) + ' semanas; valores mensais = valores semanais × 52 ÷ 12.</li>'
      + '<li><b>Média por dia</b> = dias trabalhados por semana ÷ 7: é uma média estimada, não a quantidade de pessoas presentes em uma data.</li>'
      + '<li><b>Déficit de horas</b> = máximo entre 0 e (horas 6x1 − horas 5x2). <b>Perda</b> = déficit ÷ horas 6x1. <b>FTE</b> = déficit ÷ jornada nova.</li>'
      + '<li><b>Peso por função:</b> peso 1 = cada funcionário é 1 unidade operacional; peso 2 = trabalha em dupla com a mesma jornada (entrada, almoço, saída e folgas), vale 0,5: 2 funcionários = 1 equipe. Unidades operacionais = funcionários ÷ peso'
      + (t.comPeso ? ' = ' + esc(qtd(t.unidades)) + ' (' + esc(qtd(t.n)) + ' funcionários reais, peso médio ' + esc(num(t.pesoFator, 2)) + ')' : ' (hoje todas com peso 1)') + '. Vale para todos os resultados das duas visões. Funcionários adicionais = equipes adicionais × funcionários por equipe. Só as equipes adicionais são arredondadas (para cima); os valores intermediários não.</li>'
      + '<li><b>Adicionais para repor as horas</b> = teto(FTE' + (s > 1 ? ' ÷ ' + s : '') + ')' + (e ? ' equipes (× ' + esc(qtd(t.pessoasPorEquipe)) + ' = funcionários)' : '') + '. <b>Para preservar os dias trabalhados</b> = teto(dias trabalhados a menos ÷ 5' + (s > 1 ? ' ÷ ' + s : '') + '): objetivo diferente, não somar ao cálculo por horas.</li>'
      + '<li><b>Por ' + esc(rotm) + ':</b> cada linha é calculada e arredondada separadamente; o total geral usa a quantidade total dos filtros.</li></ul>';
  }

  // Apresentação em HTML para enviar: configurações + as duas visões + detalhes, com os mesmos cards, gráficos e tabelas.
  function baixarApresentacao() {
    if (!dados) { toast('Aguarde o cálculo.'); return; }
    const t = dados.total, p = t.premissas, u = t.unidade, s = u.tamanho, rot = DIMENSOES[dimensao], rotm = rot.toLowerCase();
    const p2 = funcoesComPeso(dados.pessoas, pesos).filter(f => f.peso === 2).map(f => f.funcao);
    const html = id => $(id).innerHTML;
    const vistaHtml = sufixo => '<div class="an-cards">' + html('#anCards' + sufixo) + '</div><div class="an-charts">' + html('#anGraficos' + sufixo) + '</div>'
      + '<h3>Por ' + esc(rotm) + '</h3>' + (html('#anGrupoGraficos' + sufixo) ? '<div class="an-charts">' + html('#anGrupoGraficos' + sufixo) + '</div>' : '') + '<div class="ap-tabela">' + html('#anGrupos' + sufixo) + '</div>';
    const hoje = new Date(), data = hoje.getFullYear() + '-' + String(hoje.getMonth() + 1).padStart(2, '0') + '-' + String(hoje.getDate()).padStart(2, '0');
    const doc = montarApresentacao({
      titulo: 'Capacidade operacional 6x1 × 5x2',
      subtitulo: qtd(t.n) + ' funcionário(s) · ' + textoFiltros(),
      config: [
        ['Filtros', textoFiltros()],
        ['Funcionários reais', qtd(t.n) + ' únicos' + (u.emEquipes ? ' = ' + qtdEquipes(t.equipes) + (t.comPeso ? ' (unidades operacionais)' : '') : '')],
        ['Cálculo por equipe', TAMANHOS[s]],
        ['Jornada semanal 6x1', horasTexto(p.jornada6) + ' em 6 dias (' + horasTexto(t.s6.jornadaDia) + ' por dia)'],
        ['Jornada semanal 5x2', horasTexto(p.jornada5) + ' em 5 dias (' + horasTexto(t.s5.jornadaDia) + ' por dia)'],
        ['Agrupar por', rot],
        ['Peso por função', p2.length ? 'peso 2: ' + p2.join(', ') + ' (dupla: funcionários ÷ 2) · peso médio ' + num(t.pesoFator, 2) : 'todas as funções com peso 1'],
        ['Mês (estimativa)', '52 ÷ 12 = ' + num(SEMANAS_MES, 2) + ' semanas'],
      ],
      vistas: [
        { titulo: 'Análise por dias trabalhados', sub: 'Dias trabalhados por semana, média de ' + u.varios + ' por dia e ' + u.varios + ' adicionais para preservar os dias.', legenda: legenda([['s6', '6x1 (antes)'], ['s5', '5x2 (depois)'], ['apos', '5x2 + adicionais']]), html: vistaHtml('Dias') },
        { titulo: 'Análise por déficit de horas', sub: 'Horas por semana e por mês, déficit, perda e ' + u.varios + ' adicionais para repor as horas.', legenda: legenda([['s6', '6x1 (antes)'], ['s5', '5x2 (depois)'], ['def', 'Déficit'], ['apos', '5x2 + adicionais']]), html: vistaHtml('Horas') },
      ],
      detalhes: [{ titulo: 'Resumo', html: '<div class="an-text">' + html('#anResumo') + '</div>' }, { titulo: 'Comparativo 6x1 × 5x2', html: html('#anComparativo') },
        { titulo: 'Déficit e contratação', html: html('#anDeficit') }, { titulo: 'Premissas e fórmulas', html: '<div class="an-text">' + html('#anPremissas') + '</div>' }],
      carimbo: stamp() + ' · Simulação pela quantidade de funcionários: não usa os dias nem as folgas lançados na escala.',
    });
    try {
      baixarHtml('apresentacao_analise_6x1_5x2_' + data + '.html', doc);
      onExport?.('Apresentação da análise 6x1 × 5x2 (HTML)');
      toast('Apresentação baixada.', true);
    } catch (error) { toast(error?.message || 'Falha ao baixar a apresentação.'); }
  }

  async function exportar() {
    if (!dados) { toast('Aguarde o cálculo.'); return; }
    const t = dados.total, p = t.premissas, u = t.unidade, s = u.tamanho, rot = DIMENSOES[dimensao];
    const info = ['Filtros: ' + textoFiltros(), qtd(t.n) + ' funcionário(s) únicos · ' + TAMANHOS[s] + ' · jornada semanal 6x1 ' + horasTexto(p.jornada6) + ' e 5x2 ' + horasTexto(p.jornada5) + ' · mês = 52 ÷ 12 semanas'
      + (t.comPeso ? ' · peso 2: ' + funcoesComPeso(dados.pessoas, pesos).filter(f => f.peso === 2).map(f => f.funcao).join(', ') + ' (peso médio ' + num(t.pesoFator, 2) + ', ' + qtd(t.unidades) + ' unidades operacionais)' : ''),
      'Simulação pela quantidade de funcionários: não usa os dias nem as folgas da escala. Médias por dia e valores mensais são estimativas.', stamp()];
    const R = info.length + 4, L = i => R + i, f = (formula, result, numFmt) => ({ value: { formula, result }, ...(numFmt ? { numFmt } : {}) });
    const v = (value, numFmt) => ({ value, ...(numFmt ? { numFmt } : {}) });
    const INT = '#,##0', DEC = '#,##0.00', PCT = '0.00%';
    const B = i => 'B' + L(i), C = i => 'C' + L(i);
    const s6 = t.s6, s5 = t.s5, eq = s > 1 ? ' (em equipes)' : '';
    // Linha com 6x1 (B) e 5x2 (C) por fórmula e a diferença (D = C − B).
    const linha = (i, nome, fb, fc, r6, r5, fmt, texto = '') => [nome, f(fb, r6, fmt), f(fc, r5, fmt), f(C(i) + '-' + B(i), r5 - r6, fmt), texto];
    const hh = (a, b) => horasTexto(a) + ' · ' + horasTexto(b) + ' · ' + comSinal(b - a, horasTexto);
    // Pesos por função das pessoas dos filtros: o peso médio da aba Comparativo é fórmula sobre esta lista
    // (funcionários ÷ soma de funcionários ÷ peso). As unidades operacionais (linha 14 = funcionários ÷ peso médio)
    // entram em todos os cálculos.
    const fs = funcoesComPeso(dados.pessoas, pesos), fimPesos = R + fs.length - 1;
    const pesoCelula = fs.length ? f('IF(' + B(0) + '=0,1,' + B(0) + '/SUMPRODUCT(Pesos!$B$' + R + ':$B$' + fimPesos + '/Pesos!$C$' + R + ':$C$' + fimPesos + '))', t.pesoFator, DEC) : v(1, DEC);
    const comparativo = [
      ['Funcionários reais', v(t.n, INT), f(B(0), t.n, INT), '', ''],
      ['Pessoas por equipe (1, 2 ou 3)', v(s, INT), f(B(1), s, INT), '', TAMANHOS[s]],
      ['Equipes (unidades operacionais ÷ pessoas por equipe)', f(B(14) + '/' + B(1), t.equipes, DEC), f(C(14) + '/' + C(1), t.equipes, DEC), '', ''],
      ['Dias trabalhados por funcionário na semana', v(DIAS.s6, INT), v(DIAS.s5, INT), f(C(3) + '-' + B(3), DIAS.s5 - DIAS.s6, INT), ''],
      ['Jornada semanal por funcionário (horas)', v(p.jornada6, DEC), v(p.jornada5, DEC), f(C(4) + '-' + B(4), p.jornada5 - p.jornada6, DEC), hh(p.jornada6, p.jornada5)],
      ['Semanas por mês (52 ÷ 12)', f('52/12', SEMANAS_MES, DEC), f(B(5), SEMANAS_MES, DEC), '', ''],
      linha(6, 'Jornada diária por funcionário (horas decimais)', B(4) + '/' + B(3), C(4) + '/' + C(3), s6.jornadaDia, s5.jornadaDia, DEC, hh(s6.jornadaDia, s5.jornadaDia)),
      linha(7, 'Dias trabalhados por semana' + eq, B(14) + '*' + B(3) + '/' + B(1), C(14) + '*' + C(3) + '/' + C(1), s6.diasSemanaU, s5.diasSemanaU, DEC),
      linha(8, 'Dias trabalhados por mês' + eq + ' (estimativa)', B(7) + '*' + B(5), C(7) + '*' + C(5), s6.diasMesU, s5.diasMesU, DEC),
      linha(9, u.Varios + ' trabalhando por dia, em média (estimativa)', B(7) + '/7', C(7) + '/7', s6.mediaDiaU, s5.mediaDiaU, DEC),
      linha(10, 'Horas trabalhadas por semana', B(14) + '*' + B(4), C(14) + '*' + C(4), s6.horasSemana, s5.horasSemana, DEC, hh(s6.horasSemana, s5.horasSemana)),
      linha(11, 'Horas trabalhadas por mês (estimativa)', B(10) + '*' + B(5), C(10) + '*' + C(5), s6.horasMes, s5.horasMes, DEC, hh(s6.horasMes, s5.horasMes)),
      linha(12, 'Horas trabalhadas por dia, em média', B(10) + '/7', C(10) + '/7', s6.horasDia, s5.horasDia, DEC, hh(s6.horasDia, s5.horasDia)),
      ['Peso médio por função (aba Pesos)', pesoCelula, '', '', t.comPeso ? 'funções com peso 2' : 'todas as funções com peso 1'],
      ['Unidades operacionais (funcionários ÷ peso médio): base dos cálculos', f(B(0) + '/' + B(13), t.unidades, DEC), f(C(0) + '/' + B(13), t.unidades, DEC), '', ''],
    ];
    // Déficit e contratação: fórmulas sobre a aba Comparativo (já com o peso por função).
    const K = (col, i) => 'Comparativo!$' + col + '$' + L(i), D = i => 'B' + L(i);
    const deficit = [
      ['Déficit de horas por semana', f('MAX(0,' + K('B', 10) + '-' + K('C', 10) + ')', t.deficitSemana, DEC), 'máximo entre 0 e (horas 6x1 − horas 5x2) · ' + horasTexto(t.deficitSemana)],
      ['Peso médio por função', f(K('B', 13), t.pesoFator, DEC), 'funcionários ÷ unidades operacionais (aba Pesos) · já incluído nas horas'],
      ['Déficit de horas por semana sem o peso', f(D(0) + '*' + D(1), t.deficitRealSemana, DEC), 'se cada funcionário contasse como 1 · só para comparação · ' + horasTexto(t.deficitRealSemana)],
      ['Déficit de horas por mês (estimativa)', f(D(0) + '*' + K('B', 5), t.deficitMes, DEC), 'déficit semanal × 52 ÷ 12 · ' + horasTexto(t.deficitMes)],
      ['Déficit de horas por dia, em média', f(D(0) + '/7', t.deficitDia, DEC), 'déficit semanal ÷ 7 · ' + horasTexto(t.deficitDia)],
      ['Perda de horas', f('IF(' + K('B', 10) + '=0,"",' + D(0) + '/' + K('B', 10) + ')', t.perdaPct === null ? '' : t.perdaPct / 100, PCT), 'déficit ÷ horas 6x1'],
      ['Déficit de ' + u.varios + ' trabalhando por dia, em média', f(K('B', 9) + '-' + K('C', 9), t.mediaDiaDeficitU, DEC), 'média por dia 6x1 − média por dia 5x2'],
      ['FTE de reposição', f(D(0) + '/' + K('C', 4), t.fte, DEC), 'déficit ÷ jornada nova'],
      [u.Varios + ' adicionais para repor as horas', f('ROUNDUP(ROUND(' + D(7) + '/' + K('B', 1) + ',6),0)', t.equipesHoras, INT), 'teto(FTE ÷ pessoas por equipe)'],
      ['Funcionários contratados para repor as horas', f(D(8) + '*' + K('B', 1) + '*' + K('B', 13), t.pessoasHoras, DEC), 'adicionais × pessoas por equipe × peso médio'],
      ['Quadro após contratar (funcionários reais)', f(K('B', 0) + '+' + D(9), t.quadroApos, DEC), 'funcionários reais + funcionários contratados'],
      ['Capacidade após contratar, por semana (horas)', f(K('C', 10) + '+' + D(8) + '*' + K('B', 1) + '*' + K('C', 4), t.horasApos, DEC), 'horas 5x2 + adicionais × pessoas por equipe × jornada nova · ' + horasTexto(t.horasApos)],
      ['Saldo após contratar vs. 6x1, por semana (horas)', f(D(11) + '-' + K('B', 10), t.saldoSemana, DEC), 'capacidade após − horas 6x1 · ' + comSinal(t.saldoSemana, horasTexto)],
      [u.Varios + ' adicionais para preservar os dias trabalhados', f('ROUNDUP(ROUND((' + K('B', 14) + '*' + K('B', 3) + '-' + K('C', 14) + '*' + K('C', 3) + ')/' + K('C', 3) + '/' + K('B', 1) + ',6),0)', t.equipesDiarias, INT),
        'teto(dias trabalhados a menos ÷ 5 ÷ pessoas por equipe) · objetivo diferente: não somar ao cálculo por horas'],
    ];
    // Por grupo: fórmulas com a quantidade da linha (B), o peso médio (P) e as premissas da aba Comparativo. Q =
    // unidades operacionais (B ÷ P), base das equipes, dos dias e das horas. O peso de cada linha é o valor do momento da
    // extração; o do total vem da aba Comparativo.
    const P = { s: K('B', 1), d6: K('B', 3), d5: K('C', 3), h6: K('B', 4), h5: K('C', 4), W: K('B', 5) };
    const grupos = dados.grupos, ultima = R + grupos.length - 1;
    const linhaG = (g, i, nCell, pesoCel) => {
      const c = x => x + (R + i);
      return [g.grupo, nCell, f(c('Q') + '/' + P.s, g.equipes, DEC),
        f(c('Q') + '*' + P.d6 + '/' + P.s, g.s6.diasSemanaU, DEC), f(c('Q') + '*' + P.d5 + '/' + P.s, g.s5.diasSemanaU, DEC),
        f(c('D') + '/7', g.s6.mediaDiaU, DEC), f(c('E') + '/7', g.s5.mediaDiaU, DEC), f(c('F') + '-' + c('G'), g.mediaDiaDeficitU, DEC),
        f(c('Q') + '*' + P.h6, g.s6.horasSemana, DEC), f(c('Q') + '*' + P.h5, g.s5.horasSemana, DEC), f('MAX(0,' + c('I') + '-' + c('J') + ')', g.deficitSemana, DEC),
        f(c('K') + '*' + P.W, g.deficitMes, DEC), f('IF(' + c('I') + '=0,"",' + c('K') + '/' + c('I') + ')', g.perdaPct === null ? '' : g.perdaPct / 100),
        f('ROUNDUP(ROUND(' + c('K') + '/' + P.h5 + '/' + P.s + ',6),0)', g.equipesHoras, INT), f('ROUNDUP(ROUND((' + c('D') + '-' + c('E') + ')/' + P.d5 + ',6),0)', g.equipesDiarias, INT),
        pesoCel, f(c('B') + '/' + c('P'), g.unidades, DEC)];
    };
    const linhasGrupo = grupos.map((g, i) => linhaG(g, i, v(g.n, INT), v(g.pesoFator, DEC)));
    if (grupos.length) linhasGrupo.push(linhaG(t, grupos.length, f('SUM(B' + R + ':B' + ultima + ')', t.n, INT), f(K('B', 13), t.pesoFator, DEC)));
    const e = s > 1 ? ' (equipes)' : '';
    const cabG = ['Funcionários reais', 'Equipes', 'Dias trab./semana 6x1' + e, 'Dias trab./semana 5x2' + e, 'Média/dia 6x1' + e, 'Média/dia 5x2' + e, 'Déficit/dia' + e, 'Horas/semana 6x1', 'Horas/semana 5x2',
      'Déficit de horas/semana', 'Déficit de horas/mês (estimativa)', 'Perda de horas', u.Varios + ' p/ repor as horas', u.Varios + ' p/ preservar os dias', 'Peso médio', 'Unidades operacionais'];
    const sheets = [
      { name: 'Comparativo', columns: [{ header: 'Indicador', width: 62 }, { header: '6x1 (antes)', width: 14 }, { header: '5x2 (depois)', width: 14 }, { header: 'Diferença (5x2 − 6x1)', width: 18 },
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
        ['Dias trabalhados por semana = unidades operacionais × dias (÷ pessoas por equipe). Média por dia = dias trabalhados por semana ÷ 7 (estimativa, não é a presença de uma data). Horas por semana = unidades operacionais × jornada semanal.'],
        ['Mês (estimativa) = 52 ÷ 12 semanas.'],
        ['Déficit de horas = máximo entre 0 e (horas 6x1 − horas 5x2). Perda = déficit ÷ horas 6x1. FTE = déficit ÷ jornada nova. Adicionais para repor as horas = teto(FTE ÷ pessoas por equipe).'],
        ['Adicionais para preservar os dias trabalhados = teto(dias trabalhados a menos ÷ 5 ÷ pessoas por equipe): objetivo diferente, não somar ao cálculo por horas.'],
        ['Peso por função: peso 1 = cada funcionário é 1 unidade operacional; peso 2 = trabalha em dupla com a mesma jornada (entrada, almoço, saída e folgas) e vale 0,5: 2 funcionários = 1 equipe. Unidades operacionais = funcionários ÷ peso médio e entram em todos os cálculos: equipes, dias, médias, horas, déficit e reposição. Funcionários adicionais = equipes adicionais × pessoas por equipe × peso médio. Só as equipes adicionais são arredondadas para cima. Mude o peso na aba Pesos e o total é recalculado; o peso médio de cada linha da aba Por ' + rot.toLowerCase() + ' é o valor do momento da extração.'],
        ['Cada ' + rot.toLowerCase() + ' é calculado e arredondado separadamente; a linha Total geral usa a quantidade total.'],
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
  const abas = [...document.querySelectorAll('#analysisPage [data-vista]')];
  for (const b of abas) {
    b.onclick = () => mostrarVista(b.dataset.vista);
    b.onkeydown = ev => {
      if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
      const prox = abas[(abas.indexOf(b) + (ev.key === 'ArrowRight' ? 1 : abas.length - 1)) % abas.length];
      mostrarVista(prox.dataset.vista); prox.focus(); ev.preventDefault();
    };
  }
  mostrarVista('dias');
  $('#anPesos').addEventListener('click', ev => {
    const b = ev.target.closest('button[data-pfun]');
    if (!b) return;
    if (b.dataset.p === '2') pesos[b.dataset.pfun] = 2; else delete pesos[b.dataset.pfun];
    if (carregado) calcular(); else estadoPesos();
  });
  $('#anPesos1').onclick = () => { pesos = {}; if (carregado) calcular(); else estadoPesos(); };
  $('#anPesos2').onclick = () => { for (const f of funcoesComPeso(funcionariosUnicos(filtros.apply(pessoas)))) pesos[f.funcao] = 2; if (carregado) calcular(); else estadoPesos(); };
  $('#anPesosSalvar').onclick = () => {
    if (salvarPesos(pesos)) { salvos = { ...pesos }; toast('Pesos salvos neste navegador.', true); }
    else toast('O navegador não deixou salvar os pesos: eles valem só até fechar a página.');
    estadoPesos();
  };
  estadoPesos();
  $('#anExport').onclick = exportar;
  $('#anApresentacao').onclick = baixarApresentacao;

  return {
    show: atualizar,
    // Funcionários mudaram (cadastro, outra conta): recarrega na próxima vez.
    invalidar: () => { carregado = false; },
    get busy() { return busy; },
  };
}
