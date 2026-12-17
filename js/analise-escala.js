// Análise comparativa 6x1 × 5x2 (módulo puro, sem DOM): todos os cálculos da página Análise ficam aqui, testáveis.
//
// Fontes e definições
// - 5x2 = escala LANÇADA no sistema (escalado, disponibilidade prevista). Não é ponto: não mede horas realizadas.
// - 6x1 = SIMULADA por cálculo, com as mesmas pessoas e as mesmas datas: 6 dias de trabalho e 1 DSR por semana, com a
//   carga semanal informada (padrão 44 h → 7h20 por dia). Nenhuma escala 6x1 é gravada ou lida do banco.
// - Situação de cada pessoa e data (a mesma da Tabela e das extrações): T trabalho, D DSR (inclusive o DSR automático,
//   que a regra obriga e ainda não foi lançado), F férias, AF afastamento, FE feriado não trabalhado, FC folga por
//   trabalhar no feriado, '' sem lançamento.
// - Disponível para comparar = T ou D. Férias, afastamento, feriado não trabalhado e FC ficam fora nos dois cenários
//   (a pessoa também não trabalharia na 6x1). Sem lançamento também fica fora nos dois e aparece na qualidade dos dados.
// - Horas da 5x2 = jornada cadastrada daquele dia (vigência e dia da semana), já sem o almoço; sem cadastro, o padrão
//   8h24 (sinalizado). A jornada que vira a noite conta inteira no dia da entrada. Hora noturna reduzida não é aplicada.
// - Horas da 6x1 = dias simulados × (carga semanal ÷ 6).
// - Período: as métricas usam só as datas escolhidas; as semanas são sempre de segunda a domingo, e a semana que
//   cruza o início ou o fim do período aparece como incompleta.

export const DIAS_6X1 = 6;
export const PREMISSAS_PADRAO = Object.freeze({ carga6x1: 44, folga6x1: 'proporcional' });
export const FOLGAS_6X1 = Object.freeze({
  proporcional: 'Distribuída igualmente na semana (6 de cada 7 dias disponíveis)',
  domingo: 'Sempre no domingo',
  dsr_atual: 'No dia do 1º DSR da pessoa na semana (5x2)',
});
export const SITUACOES = Object.freeze({ T: 'Trabalho', D: 'DSR', F: 'Férias', AF: 'Afastamento', FE: 'Feriado não trabalhado', FC: 'Folga de feriado (FC)', '': 'Sem lançamento' });
export const DIAS_SEMANA = Object.freeze(['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']);
// Chaves = campos da pessoa (setor = centro de custo do cadastro; equipe_escala = equipe da escala, 041).
export const DIMENSOES = Object.freeze({ gestor: 'Gestor', setor: 'Setor', municipio: 'Cidade', cargo: 'Função', equipe_escala: 'Equipe' });

const pad = n => String(n).padStart(2, '0');
export const chave = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const deChave = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const somaDias = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
// 0 = segunda ... 6 = domingo.
export const diaSemana = d => (d.getDay() + 6) % 7;
export const br = k => k.split('-').reverse().join('/');
const arred = (v, c = 2) => Math.round((v + Number.EPSILON) * 10 ** c) / 10 ** c;

// "8h24" a partir de horas decimais (8,4). Negativo com sinal.
export function horasTexto(h) {
  if (h === null || h === undefined || Number.isNaN(h)) return 'sem dados';
  const s = h < 0 ? '−' : '', m = Math.round(Math.abs(h) * 60);
  return s + Math.floor(m / 60).toLocaleString('pt-BR') + 'h' + pad(m % 60);
}
export const num = (v, c = 0) => (v === null || v === undefined || Number.isNaN(v) ? 'sem dados' : v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }));
export const pct = (v, c = 1) => (v === null || v === undefined || !Number.isFinite(v) ? 'sem dados' : v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }) + '%');
const divide = (a, b) => (b ? a / b : null);

// Período escolhido: semana (segunda a domingo), mês-calendário ou ciclo (função do sistema, 16 → 15).
export function periodoDe(tipo, ref, cicloDe) {
  if (tipo === 'semana') { const ini = somaDias(ref, -diaSemana(ref)); return { tipo, inicio: ini, fim: somaDias(ini, 6) }; }
  if (tipo === 'mes') return { tipo, inicio: new Date(ref.getFullYear(), ref.getMonth(), 1), fim: new Date(ref.getFullYear(), ref.getMonth() + 1, 0) };
  const c = cicloDe(ref);
  return { tipo: 'ciclo', inicio: c.start, fim: c.end };
}
// Período seguinte ou anterior do mesmo tipo.
export function periodoVizinho(p, passo, cicloDe) {
  if (p.tipo === 'semana') return periodoDe('semana', somaDias(p.inicio, 7 * passo), cicloDe);
  if (p.tipo === 'mes') return periodoDe('mes', new Date(p.inicio.getFullYear(), p.inicio.getMonth() + passo, 1), cicloDe);
  return periodoDe('ciclo', passo > 0 ? somaDias(p.fim, 1) : somaDias(p.inicio, -1), cicloDe);
}
export function datasEntre(inicio, fim) { const out = []; for (let d = inicio; +d <= +fim; d = somaDias(d, 1)) out.push(chave(d)); return out; }
// Semanas completas (segunda a domingo) que cobrem o período: a faixa mostrada na tela e carregada do banco.
export const faixaSemanas = (inicio, fim) => ({ inicio: somaDias(inicio, -diaSemana(inicio)), fim: somaDias(fim, 6 - diaSemana(fim)) });

// Duração e quantidade de cada dia da semana no período (datas reais).
export function composicao(datas) {
  const porDia = [0, 0, 0, 0, 0, 0, 0];
  for (const k of datas) porDia[diaSemana(deChave(k))]++;
  return { dias: datas.length, porDia, semanasEquivalentes: arred(datas.length / 7, 2) };
}

/**
 * Comparativo. pessoas: [{ id, nome, matricula, gestor, setor, municipio, cargo, equipe_escala, semJornada,
 *   dias: { 'AAAA-MM-DD': { codigo, auto, horas } } }] — dias deve cobrir as semanas completas do período (para a
 *   folga da 6x1 no dia do DSR atual); horas = jornada daquele dia (decimal), mesmo em dia sem trabalho.
 * datas: chaves das datas do período (as métricas usam só elas).
 */
export function calcularComparativo({ pessoas, datas, premissas = PREMISSAS_PADRAO }) {
  const carga6 = Number(premissas.carga6x1) > 0 ? Number(premissas.carga6x1) : PREMISSAS_PADRAO.carga6x1;
  const folga = FOLGAS_6X1[premissas.folga6x1] ? premissas.folga6x1 : 'proporcional';
  const h6 = carga6 / DIAS_6X1, noPeriodo = new Set(datas);
  const porData = new Map(datas.map(k => [k, { data: k, dow: diaSemana(deChave(k)), p5: 0, p6: 0, h5: 0, h6: 0, disp: 0, vazio: 0, pessoas: pessoas.length }]));
  const componentes = { T: 0, D: 0, F: 0, AF: 0, FE: 0, FC: 0, '': 0 };
  let dsrAuto = 0;
  const linhas = [], base = [];

  for (const p of pessoas) {
    const r = { pessoa: p, disp: 0, dp5: 0, dp6: 0, h5: 0, h6: 0, dsr5: 0, dsr6: 0, comp: { T: 0, D: 0, F: 0, AF: 0, FE: 0, FC: 0, '': 0 } };
    // Folga da 6x1 em cada semana (segunda da semana → data da folga), para os modos domingo e DSR atual.
    const folgaDaSemana = new Map();
    for (const k of datas) {
      const d = deChave(k), seg = chave(somaDias(d, -diaSemana(d)));
      if (folgaDaSemana.has(seg)) continue;
      let alvo = chave(somaDias(deChave(seg), 6));
      if (folga === 'dsr_atual') for (let i = 0; i < 7; i++) { const x = chave(somaDias(deChave(seg), i)); if (p.dias?.[x]?.codigo === 'D') { alvo = x; break; } }
      folgaDaSemana.set(seg, alvo);
    }
    for (const k of datas) {
      const dia = p.dias?.[k] || { codigo: '' }, c = SITUACOES[dia.codigo] !== undefined ? dia.codigo : '';
      const d = deChave(k), info = porData.get(k), disponivel = c === 'T' || c === 'D';
      r.comp[c]++; componentes[c]++;
      if (c === 'D' && dia.auto) dsrAuto++;
      const t5 = c === 'T' ? 1 : 0, horas5 = t5 ? Number(dia.horas) || 0 : 0;
      let t6 = 0;
      if (disponivel) {
        if (folga === 'proporcional') t6 = DIAS_6X1 / 7;
        else t6 = folgaDaSemana.get(chave(somaDias(d, -diaSemana(d)))) === k ? 0 : 1;
      }
      r.disp += disponivel ? 1 : 0; r.dp5 += t5; r.dp6 += t6; r.h5 += horas5; r.h6 += t6 * h6;
      r.dsr5 += c === 'D' ? 1 : 0; r.dsr6 += disponivel ? 1 - t6 : 0;
      info.p5 += t5; info.p6 += t6; info.disp += disponivel ? 1 : 0; info.vazio += c === '' ? 1 : 0; info.h5 += horas5; info.h6 += t6 * h6;
      base.push({ p, data: k, escala: '6x1 simulado', situacao: disponivel ? (t6 === 1 ? 'T' : t6 === 0 ? 'D' : 'T parcial') : c, trabalho: arred(t6, 4), horas: arred(t6 * h6, 4) });
      base.push({ p, data: k, escala: '5x2 escalado', situacao: c, trabalho: t5, horas: arred(horas5, 4) });
    }
    linhas.push(r);
  }

  const soma = campo => linhas.reduce((s, r) => s + r[campo], 0);
  const n = pessoas.length, nd = datas.length;
  const dp5 = soma('dp5'), dp6 = soma('dp6'), h5 = soma('h5'), hs6 = soma('h6'), dsr5 = soma('dsr5'), dsr6 = soma('dsr6');
  const totais = {
    funcionarios: n, datas: nd, diasDisponiveis: soma('disp'),
    dp6, dp5, reducaoDp: dp6 - dp5, reducaoDpPct: divide((dp6 - dp5) * 100, dp6),
    dsr6, dsr5,
    mediaPessoasDia6: divide(dp6, nd), mediaPessoasDia5: divide(dp5, nd),
    mediaDiasFunc6: divide(dp6, n), mediaDiasFunc5: divide(dp5, n),
    h6: hs6, h5, reducaoH: hs6 - h5, reducaoHPct: divide((hs6 - h5) * 100, hs6), capacidadeMantida: divide(h5 * 100, hs6),
    jornadaMedia5: divide(h5, dp5), jornada6: h6, carga6x1: carga6,
  };

  // Cobertura por dia da semana: média, mínimo e máximo de pessoas trabalhando nas datas daquele dia.
  const cobertura = DIAS_SEMANA.map((nome, dow) => {
    const xs = [...porData.values()].filter(x => x.dow === dow);
    const media = campo => divide(xs.reduce((s, x) => s + x[campo], 0), xs.length);
    const m6 = media('p6'), m5 = media('p5');
    return { dow, nome, datas: xs.length, media6: m6, media5: m5, min6: xs.length ? Math.min(...xs.map(x => x.p6)) : null, max6: xs.length ? Math.max(...xs.map(x => x.p6)) : null,
      min5: xs.length ? Math.min(...xs.map(x => x.p5)) : null, max5: xs.length ? Math.max(...xs.map(x => x.p5)) : null,
      mediaDisp: media('disp'), diferenca: m6 === null ? null : m6 - m5, reducaoPct: m6 ? ((m6 - m5) / m6) * 100 : null, h6: media('h6'), h5: media('h5') };
  });
  const uteis = cobertura.slice(0, 5), du = uteis.reduce((s, c) => s + c.datas, 0);
  const ponderada = campo => divide(uteis.reduce((s, c) => s + (c[campo] ?? 0) * c.datas, 0), du);
  const segSex = { datas: du, media6: ponderada('media6'), media5: ponderada('media5') };
  segSex.diferenca = segSex.media6 === null ? null : segSex.media6 - segSex.media5;
  segSex.reducaoPct = segSex.media6 ? (segSex.diferenca / segSex.media6) * 100 : null;

  // Horas por semana (segunda a domingo), com a semana incompleta marcada.
  const semanas = [];
  for (const x of porData.values()) {
    const d = deChave(x.data), seg = chave(somaDias(d, -diaSemana(d)));
    let s = semanas.find(w => w.inicio === seg);
    if (!s) semanas.push(s = { inicio: seg, fim: chave(somaDias(deChave(seg), 6)), dias: 0, h6: 0, h5: 0, dp6: 0, dp5: 0 });
    s.dias++; s.h6 += x.h6; s.h5 += x.h5; s.dp6 += x.p6; s.dp5 += x.p5;
  }
  semanas.forEach(s => { s.parcial = s.dias < 7; });

  // Causas (decomposição sequencial). Mesmas pessoas nos dois cenários → efeito do quadro = 0.
  const efeitoQuadro = 0, efeitoDias = (dp5 - dp6) * h6, efeitoJornada = h5 - dp5 * h6;
  const decomposicao = { h0: h6, efeitoQuadro, efeitoDias, efeitoJornada, total: h5 - hs6, confere: Math.abs(efeitoQuadro + efeitoDias + efeitoJornada - (h5 - hs6)) < 1e-6 };

  const qualidade = {
    semLancamento: componentes[''], pessoasSemLancamento: linhas.filter(r => r.comp[''] > 0).length,
    dsrAutomatico: dsrAuto, semJornada: pessoas.filter(p => p.semJornada).length,
    ferias: componentes.F, afastamento: componentes.AF, feriado: componentes.FE, folgaFeriado: componentes.FC,
    semLancamentoPct: divide(componentes[''] * 100, n * nd),
  };
  return { totais, cobertura, segSex, porData: [...porData.values()], semanas, decomposicao, componentes, qualidade, linhas, base, premissas: { carga6x1: carga6, folga6x1: folga, h6 } };
}

// Tabela por grupo (gestor, setor, cidade, função ou equipe): reconcilia com o total.
export function porGrupo(resultado, dimensao) {
  const grupos = new Map();
  for (const r of resultado.linhas) {
    const g = String(r.pessoa[dimensao] || '').trim() || 'Sem ' + (DIMENSOES[dimensao] || dimensao).toLowerCase();
    const x = grupos.get(g) || { grupo: g, n: 0, dp6: 0, dp5: 0, h6: 0, h5: 0 };
    x.n++; x.dp6 += r.dp6; x.dp5 += r.dp5; x.h6 += r.h6; x.h5 += r.h5;
    grupos.set(g, x);
  }
  return [...grupos.values()].map(x => ({ ...x, diferenca: x.h6 - x.h5, reducaoPct: x.h6 ? ((x.h6 - x.h5) / x.h6) * 100 : null }))
    .sort((a, b) => b.diferenca - a.diferenca || a.grupo.localeCompare(b.grupo, 'pt-BR'));
}

// Referência teórica de uma semana cheia sem ausências (N pessoas): para explicar a conta.
export function teorico(n, carga6 = 44, carga5 = 42) {
  return { dp6: n * 6, dp5: n * 5, dsr6: n, dsr5: n * 2, media6: (n * 6) / 7, media5: (n * 5) / 7, reducaoDpPct: n ? (1 / 6) * 100 : null,
    h6: n * carga6, h5: n * carga5, reducaoHPct: carga6 ? ((carga6 - carga5) / carga6) * 100 : null };
}

// Texto gerencial, só com o que os números mostram.
export function resumoGerencial(res, grupos = []) {
  const t = res.totais, out = [];
  if (!t.funcionarios) return ['Nenhum funcionário nos filtros escolhidos.'];
  out.push('Com ' + num(t.funcionarios) + ' funcionário(s) no período, a 5x2 escalada prevê ' + horasTexto(t.h5) + ' de trabalho, contra ' + horasTexto(t.h6)
    + ' na 6x1 simulada: ' + (t.reducaoH >= 0 ? 'redução' : 'aumento') + ' de ' + horasTexto(Math.abs(t.reducaoH)) + ' (' + pct(Math.abs(t.reducaoHPct ?? 0)) + '). A capacidade mantida é de ' + pct(t.capacidadeMantida) + '.');
  out.push('Em dias-pessoa, a queda é de ' + num(t.reducaoDp, 1) + ' (' + pct(t.reducaoDpPct) + '): em média ' + num(t.mediaPessoasDia5, 1) + ' pessoas trabalhando por dia, contra '
    + num(t.mediaPessoasDia6, 1) + ' na 6x1. A redução de horas é menor que a de dias porque a jornada diária da 5x2 é maior (' + horasTexto(t.jornadaMedia5) + ' em média, contra ' + horasTexto(t.jornada6) + ').');
  const sab = res.cobertura[5], dom = res.cobertura[6];
  if (sab.datas && dom.datas) out.push('Fim de semana: sábado com ' + num(sab.media5, 1) + ' pessoas em média (6x1: ' + num(sab.media6, 1) + ') e domingo com ' + num(dom.media5, 1) + ' (6x1: ' + num(dom.media6, 1) + ').');
  const pior = res.cobertura.filter(c => c.datas && c.reducaoPct !== null).sort((a, b) => b.reducaoPct - a.reducaoPct)[0];
  if (pior) out.push('O dia com maior perda de cobertura é ' + pior.nome.toLowerCase() + ' (' + pct(pior.reducaoPct) + ' a menos).');
  const top = grupos.filter(g => g.diferenca > 0).slice(0, 3);
  if (top.length) out.push('Grupos com maior perda de horas: ' + top.map(g => g.grupo + ' (' + horasTexto(g.diferenca) + ')').join(', ') + '.');
  const d = res.decomposicao;
  out.push('Causas: menos dias de trabalho tiram ' + horasTexto(Math.abs(d.efeitoDias)) + '; a jornada diária maior devolve ' + horasTexto(d.efeitoJornada) + '. O quadro é o mesmo nos dois cenários.');
  const q = res.qualidade;
  if (q.semLancamento) out.push('Atenção: ' + num(q.semLancamento) + ' dia(s)-pessoa sem lançamento (' + pct(q.semLancamentoPct) + ') ficaram fora dos dois cenários. Com a escala completa, os números mudam.');
  if (q.semJornada) out.push(num(q.semJornada) + ' pessoa(s) sem jornada cadastrada: usada a jornada padrão de 8h24.');
  out.push('A 6x1 é simulada por cálculo (premissas na página); a 5x2 é a escala lançada, não o ponto. Nenhum número aqui é hora realizada.');
  return out;
}
