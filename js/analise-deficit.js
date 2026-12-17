// Déficit e simulações da página Análise (módulo puro, sem DOM). Usa o resultado de calcularComparativo.
//
// Necessidade: pessoas trabalhando por dia, uma para cada dia da semana (segunda a domingo), informada na página e
// guardada só no navegador. Dia sem número = sem necessidade informada: fica fora do déficit e da cobertura, e na
// redistribuição mantém a cobertura atual.
// - Data em que ninguém tem lançamento = sem dados: fica fora do déficit (não se sabe quem vai trabalhar). As médias
//   do déficit usam só as datas com lançamento; a data com parte das pessoas sem lançamento entra e fica marcada.
// - Déficit e excedente por data: necessidade − pessoas em T na 5x2 escalada (só a parte positiva de cada lado).
//   Somados no período, em dias-pessoa; em horas, × jornada média da 5x2 escalada.
// - Cobertura da necessidade = dias-pessoa atendidos (o menor entre escalado e necessidade, por data) ÷ necessidade.
// - Simulações por semana média (média de cada dia da semana no período). São estimativas: não geram escala, não
//   conferem as regras de domingo nem de dias seguidos e não publicam nada. Para lançar, use Gerar escala.

export const DIAS_POR_PESSOA_5X2 = 5;
export const CARGA_5X2 = 42;
const EPS = 1e-9;
const soma = xs => xs.reduce((s, x) => s + x, 0);
// Data com pelo menos uma pessoa com lançamento (ou sem ninguém no filtro: nada a saber).
export const comDados = x => !(x.pessoas > 0 && x.vazio >= x.pessoas);

// Valores digitados → 7 números ≥ 0 ou null (vazio). Texto inválido, negativo ou acima de 99.999 vira null.
export function normalizarNecessidade(valores) {
  return Array.from({ length: 7 }, (_, i) => {
    const v = valores?.[i];
    if (v === null || v === undefined || String(v).trim() === '') return null;
    const n = Number(String(v).replace(',', '.'));
    return Number.isFinite(n) && n >= 0 && n <= 99999 ? n : null;
  });
}
export const temNecessidade = nec => normalizarNecessidade(nec).some(v => v !== null);

export function calcularDeficit(res, necessidade) {
  const nec = normalizarNecessidade(necessidade), jornada = res.totais.jornadaMedia5 || 8.4;
  const porDia = res.cobertura.map((c, i) => {
    const todas = res.porData.filter(x => x.dow === i), xs = todas.filter(comDados), n = nec[i], com = n !== null && xs.length > 0;
    const media5 = xs.length ? soma(xs.map(x => x.p5)) / xs.length : null, mediaDisp = xs.length ? soma(xs.map(x => x.disp)) / xs.length : null;
    const deficitDP = com ? soma(xs.map(x => Math.max(0, n - x.p5))) : 0, excedenteDP = com ? soma(xs.map(x => Math.max(0, x.p5 - n))) : 0;
    return { dow: i, nome: c.nome, datas: xs.length, semDados: todas.length - xs.length, necessidade: n, media5, min5: xs.length ? Math.min(...xs.map(x => x.p5)) : null, mediaDisp,
      falta: com ? Math.max(0, n - media5) : null, sobra: com ? Math.max(0, media5 - n) : null,
      cobertura: com && n > 0 ? (soma(xs.map(x => Math.min(x.p5, n))) / (n * xs.length)) * 100 : null,
      abaixo: com ? xs.filter(x => x.p5 < n - EPS).length : 0, deficitDP, excedenteDP,
      necessidadeDP: com ? n * xs.length : 0, atendidoDP: com ? soma(xs.map(x => Math.min(x.p5, n))) : 0 };
  });
  const t = campo => soma(porDia.map(d => d[campo]));
  const necessidadeDP = t('necessidadeDP'), atendidoDP = t('atendidoDP');
  const totais = { deficitDP: t('deficitDP'), excedenteDP: t('excedenteDP'), necessidadeDP, atendidoDP,
    cobertura: necessidadeDP ? (atendidoDP / necessidadeDP) * 100 : null, datasAbaixo: t('abaixo'),
    datasComNecessidade: soma(porDia.filter(d => d.necessidade !== null).map(d => d.datas)), datasSemDados: soma(porDia.filter(d => d.necessidade !== null).map(d => d.semDados)), jornada };
  totais.deficitHoras = totais.deficitDP * jornada;
  totais.excedenteHoras = totais.excedenteDP * jornada;
  // Gargalos: as datas com maior falta.
  const gargalos = res.porData.filter(comDados).map(x => ({ data: x.data, dow: x.dow, escalado: x.p5, necessidade: nec[x.dow], falta: nec[x.dow] === null ? 0 : nec[x.dow] - x.p5, semLancamento: x.vazio }))
    .filter(x => x.falta > EPS).sort((a, b) => b.falta - a.falta || a.data.localeCompare(b.data)).slice(0, 8);
  const faltas = porDia.map(d => d.falta ?? 0);
  return { porDia, totais, gargalos, dimensionamento: dimensionar(faltas, jornada), redistribuicao: redistribuir(porDia), necessidade: nec };
}

/**
 * Pessoas a mais na 5x2 para cobrir a falta média de cada dia da semana (faltas: 7 números ≥ 0, segunda a domingo).
 * Cada pessoa nova trabalha 5 dos 7 dias, então são precisas pelo menos max(falta do dia) pessoas e, juntas,
 * 5 × pessoas ≥ soma das faltas. Com as duas condições, sempre existe uma distribuição das folgas que cobre tudo.
 */
export function dimensionar(faltas, jornada = 8.4, carga = CARGA_5X2) {
  const total = soma(faltas), maior = Math.max(0, ...faltas);
  const porDia = Math.ceil(maior - EPS), porDias = Math.ceil(total / DIAS_POR_PESSOA_5X2 - EPS);
  return { faltaSemana: total, maiorFalta: maior, porDia: Math.max(0, porDia), porDiasPessoa: Math.max(0, porDias),
    porHoras: Math.max(0, Math.ceil((total * jornada) / carga - EPS)), pessoas: Math.max(0, porDia, porDias), horasSemana: total * jornada };
}

// Contratar n pessoas na 5x2: cada uma trabalha nos 5 dias com maior falta restante (estimativa por semana média).
export function simularContratacao(faltas, n, dias = DIAS_POR_PESSOA_5X2) {
  const resta = faltas.map(f => f ?? 0), novos = [0, 0, 0, 0, 0, 0, 0], pessoas = Math.max(0, Math.min(9999, Math.floor(Number(n) || 0)));
  for (let p = 0; p < pessoas; p++) {
    const ordem = [0, 1, 2, 3, 4, 5, 6].sort((a, b) => resta[b] - resta[a] || a - b).slice(0, dias);
    for (const d of ordem) { resta[d] -= 1; novos[d]++; }
  }
  const antes = soma(faltas.map(f => Math.max(0, f ?? 0))), depois = soma(resta.map(r => Math.max(0, r)));
  return { pessoas, novos, falta: resta.map(r => Math.max(0, r)), sobra: resta.map(r => Math.max(0, -r)), antes, depois };
}

/**
 * Redistribuir as folgas com o mesmo quadro: os mesmos dias-pessoa por semana (soma da média de cada dia),
 * sem passar das pessoas disponíveis em cada dia (T ou D na escala; férias, afastamento e FC ficam fora).
 * Dia sem necessidade informada mantém a cobertura atual. Os dias com necessidade recebem primeiro até a
 * necessidade (proporcional quando não dá para todos); o que sobrar vai na proporção da necessidade e, se ainda
 * sobrar, para onde ainda cabe gente.
 */
export function redistribuir(porDia) {
  const dias = porDia.filter(d => d.datas > 0);
  const fixos = dias.filter(d => d.necessidade === null), livres = dias.filter(d => d.necessidade !== null);
  const total = soma(livres.map(d => d.media5 || 0));
  const alvo = d => Math.min(d.necessidade, d.mediaDisp ?? d.media5);
  const desejado = soma(livres.map(alvo));
  const sugerida = new Map(fixos.map(d => [d.dow, d.media5]));
  if (desejado >= total - EPS) for (const d of livres) sugerida.set(d.dow, desejado ? alvo(d) * (total / desejado) : 0);
  else {
    let sobra = total - desejado;
    for (const d of livres) sugerida.set(d.dow, alvo(d));
    const folga = d => Math.max(0, (d.mediaDisp ?? d.media5) - sugerida.get(d.dow));
    // Sobra: primeiro na proporção da necessidade de cada dia (mantém o formato da demanda), depois pelo espaço que restar.
    for (const peso of [d => d.necessidade, folga]) {
      const pesos = livres.map(d => (folga(d) > EPS ? peso(d) : 0)), total = soma(pesos);
      if (sobra <= EPS || total <= EPS) continue;
      const add = livres.map((d, i) => Math.min(folga(d), (sobra * pesos[i]) / total));
      livres.forEach((d, i) => sugerida.set(d.dow, sugerida.get(d.dow) + add[i]));
      sobra -= soma(add);
    }
  }
  const linhas = porDia.map(d => {
    const s = d.datas > 0 ? sugerida.get(d.dow) : null, com = d.necessidade !== null && s !== null;
    return { dow: d.dow, nome: d.nome, necessidade: d.necessidade, disponiveis: d.mediaDisp, atual: d.media5, sugerida: s,
      faltaAntes: d.falta, faltaDepois: com ? Math.max(0, d.necessidade - s) : null, mantido: d.necessidade === null };
  });
  const antes = soma(linhas.map(l => l.faltaAntes ?? 0)), depois = soma(linhas.map(l => l.faltaDepois ?? 0));
  return { linhas, diasPessoaSemana: soma(dias.map(d => d.media5 || 0)), antes, depois };
}
