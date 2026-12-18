// Capacidade operacional 6x1 × 5x2 (módulo puro, sem DOM): simulação matemática pela QUANTIDADE de funcionários,
// com as regras do modelo de dimensionamento 6x1 → 5x2 (Calculadora e Painel do HTML de referência).
//
// Não lê a escala lançada: nem dias trabalhados, nem folgas, nem feriados. A única entrada da base é quantos
// funcionários únicos estão nos filtros (N). O resto são premissas informadas na página:
//   jornada semanal por funcionário: 6x1 = 44 h, 5x2 = 42 h (transição) ou 40 h (final), editáveis;
//   dias trabalhados por semana: 6 na 6x1, 5 na 5x2;
//   tamanho da equipe: 1 (individual), 2 (dupla) ou 3 (trio) pessoas; os resultados de quantidade saem em equipes;
//   semanas por mês = 52 ÷ 12.
//
// Fórmulas (as do modelo de referência):
//   horas por semana = N × jornada semanal;  por mês = × 52/12;
//   dias trabalhados (diárias) por semana = N × dias;  por mês = × 52/12;  em equipes = ÷ tamanho;
//   média trabalhando por dia = dias trabalhados por semana ÷ 7 (estimativa, não é a presença de uma data);
//   jornada diária = jornada semanal ÷ dias;
//   déficit de horas = máximo entre 0 e (horas 6x1 − horas 5x2);  perda = déficit ÷ horas 6x1;
//   FTE de reposição = déficit ÷ jornada nova;
//   contratar para repor as horas = teto(FTE ÷ tamanho) equipes (× tamanho = pessoas);
//   contratar para preservar os dias trabalhados = teto((diárias 6x1 − diárias 5x2) ÷ dias 5x2 ÷ tamanho) equipes
//     (objetivo diferente: não somar ao cálculo por horas);
//   capacidade após contratar = horas 5x2 + pessoas contratadas × jornada nova.
//
// Peso por função: peso 1 = cada funcionário é 1 unidade operacional; peso 2 = cada funcionário vale 0,5, porque
// trabalha em dupla com a mesma jornada (entrada, almoço, saída e folgas): 2 funcionários = 1 unidade operacional
// (1 equipe). O peso DIVIDE a quantidade:
//   unidades operacionais = soma de (1 ÷ peso) de cada funcionário = funcionários ÷ peso médio;
//   peso médio = funcionários ÷ unidades operacionais (1 = todos com peso 1; 2 = todos com peso 2);
//   todos os cálculos acima usam as unidades operacionais no lugar de N (dias, médias, horas, déficit, reposição);
//   equipes adicionais = teto(…) sobre as unidades (o único arredondamento, só no resultado final);
//   funcionários adicionais = equipes adicionais × pessoas por equipe × peso médio;
//   os funcionários reais continuam separados (total de funcionários e quadro após contratar).

export const DIAS = Object.freeze({ s6: 6, s5: 5 });
export const SEMANAS_MES = 52 / 12;
export const PREMISSAS_PADRAO = Object.freeze({ jornada6: 44, jornada5: 42, tamanho: 1 });
export const CENARIOS_5X2 = Object.freeze([{ horas: 42, nome: 'transição' }, { horas: 40, nome: 'final' }]);
export const TAMANHOS = Object.freeze({ 1: 'Individual (1 pessoa)', 2: 'Dupla (2 pessoas)', 3: 'Trio (3 pessoas)' });
export const DIMENSOES = Object.freeze({ gestor: 'Gestor', municipio: 'Cidade', cargo: 'Função', setor: 'Setor', equipe_escala: 'Equipe' });

const pad = n => String(n).padStart(2, '0');

// "8h24" a partir de horas decimais (8,4). Negativo com "−".
export function horasTexto(h) {
  if (h === null || h === undefined || !Number.isFinite(h)) return '—';
  const s = h < 0 ? '−' : '', m = Math.round(Math.abs(h) * 60);
  return s + Math.floor(m / 60).toLocaleString('pt-BR') + 'h' + pad(m % 60);
}
export const num = (v, c = 0) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }));
export const pct = (v, c = 2) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }) + '%');
// Inteiro sem casas; fracionado com 2 (ex.: 47 pessoas em duplas = 23,50 equipes).
export const qtd = v => num(v, Number.isFinite(v) && Math.abs(v - Math.round(v)) < 1e-9 ? 0 : 2);
// Com sinal: "+1h04", "−2h00", "−8".
export const comSinal = (v, fmt) => (!Number.isFinite(v) ? '—' : Math.abs(v) < 1e-9 ? fmt(0) : (v > 0 ? '+' : '−') + fmt(Math.abs(v)));

// Teto com tolerância de arredondamento, como no modelo de referência: up(4,0000000001) = 4.
export const teto = v => Math.ceil(Math.max(0, v) - 1e-10) + 0;

// Jornada semanal "44", "42,5" → número de 1 a 80 h (como no modelo de referência); fora disso → null.
export function paraHoras(texto) {
  const v = Number(String(texto ?? '').trim().replace(',', '.'));
  return String(texto ?? '').trim() !== '' && Number.isFinite(v) && v >= 1 && v <= 80 ? v : null;
}

export function normalizarPremissas(p = {}) {
  const h = (v, padrao) => (Number.isFinite(Number(v)) && Number(v) >= 1 && Number(v) <= 80 ? Number(v) : padrao);
  const t = Number(p.tamanho);
  return { jornada6: h(p.jornada6, PREMISSAS_PADRAO.jornada6), jornada5: h(p.jornada5, PREMISSAS_PADRAO.jornada5), tamanho: [1, 2, 3].includes(t) ? t : 1 };
}

// Como chamar a quantidade: pessoas (tamanho 1, sem peso 2) ou equipes (duplas, trios ou unidades operacionais do peso
// por função). emEquipes = os resultados de quantidade estão em equipes, não em funcionários.
export function unidade(tamanho = 1, comPeso = false) {
  if (tamanho > 1 || comPeso) return { tamanho, emEquipes: true, um: 'equipe', varios: 'equipes', Varios: 'Equipes', tipo: tamanho === 2 ? 'duplas' : tamanho === 3 ? 'trios' : 'unidades operacionais' };
  return { tamanho: 1, emEquipes: false, um: 'pessoa', varios: 'pessoas', Varios: 'Pessoas', tipo: 'individual' };
}
const um = v => Math.abs(v - 1) < 1e-9;
export const qtdUnidade = (v, u) => qtd(v) + ' ' + (um(v) ? u.um : u.varios);
export const qtdEquipes = v => qtd(v) + (um(v) ? ' equipe' : ' equipes');
export const adicionais = v => (um(v) ? 'adicional' : 'adicionais');

const divide = (a, b) => (b ? a / b : null);

function escala(n, dias, jornada, tamanho) {
  const diarias = n * dias, horasSemana = n * jornada;
  return { funcionarios: n, equipes: n / tamanho, diasSemana: dias, folgasSemana: 7 - dias, jornadaSemanal: jornada, jornadaDia: jornada / dias,
    diariasSemana: diarias, diariasMes: diarias * SEMANAS_MES, mediaDia: diarias / 7,
    // As mesmas quantidades em equipes (÷ tamanho); com tamanho 1 são iguais às de pessoas.
    diasSemanaU: diarias / tamanho, diasMesU: (diarias * SEMANAS_MES) / tamanho, mediaDiaU: diarias / 7 / tamanho,
    horasSemana, horasMes: horasSemana * SEMANAS_MES, horasDia: horasSemana / 7 };
}

// Função de cada pessoa (cargo); sem cargo → "Sem função".
export const funcaoDe = p => String(p?.cargo ?? p?.role ?? '').trim() || 'Sem função';
// Peso de uma função: só 2 conta como peso 2; o resto é 1.
export const pesoDe = (pesos, funcao) => (Number(pesos?.[funcao]) === 2 ? 2 : 1);
// Unidades operacionais das pessoas: cada uma vale 1 ÷ peso (peso 2 = 0,5).
export const unidadesOperacionais = (pessoas = [], pesos = {}) => pessoas.reduce((t, x) => t + 1 / pesoDe(pesos, funcaoDe(x)), 0);
// Peso médio = funcionários ÷ unidades operacionais (1 quando ninguém tem peso 2 ou não há pessoas).
export function pesoMedio(pessoas = [], pesos = {}) {
  const u = unidadesOperacionais(pessoas, pesos);
  return pessoas.length && u ? pessoas.length / u : 1;
}
// Funções das pessoas, com a quantidade e o peso de cada uma (mais pessoas primeiro).
export function funcoesComPeso(pessoas = [], pesos = {}) {
  const m = new Map();
  for (const x of pessoas) { const f = funcaoDe(x); m.set(f, (m.get(f) || 0) + 1); }
  return [...m].map(([funcao, n]) => ({ funcao, n, peso: pesoDe(pesos, funcao) })).sort((a, b) => b.n - a.n || a.funcao.localeCompare(b.funcao, 'pt-BR'));
}

// Comparativo para N funcionários. fatorPeso = peso médio (1 = sem peso): os cálculos usam N ÷ peso médio unidades
// operacionais. Nenhum valor intermediário é arredondado; só as equipes adicionais (teto) no fim.
export function calcularCapacidade(n, premissas = PREMISSAS_PADRAO, fatorPeso = 1) {
  const p = normalizarPremissas(premissas), N = Math.max(0, Math.floor(Number(n) || 0)), s = p.tamanho;
  const fator = Number.isFinite(Number(fatorPeso)) && Number(fatorPeso) >= 1 ? Number(fatorPeso) : 1, U = N / fator, comPeso = Math.abs(fator - 1) > 1e-12;
  const s6 = escala(U, DIAS.s6, p.jornada6, s), s5 = escala(U, DIAS.s5, p.jornada5, s);
  const deficitSemana = Math.max(0, s6.horasSemana - s5.horasSemana), fte = deficitSemana / p.jornada5;
  // Funcionários reais por equipe adicional: pessoas por equipe × peso médio (dupla do peso 2 = 2 funcionários).
  const porEquipe = s * fator;
  const equipesHoras = teto(fte / s), pessoasHoras = equipesHoras * porEquipe, horasApos = s5.horasSemana + equipesHoras * s * p.jornada5;
  const diariasMenos = s6.diariasSemana - s5.diariasSemana, equipesDiarias = teto(diariasMenos / DIAS.s5 / s);
  return {
    n: N, unidades: U, premissas: p, unidade: unidade(s, comPeso), equipes: U / s, s6, s5, pesoFator: fator, comPeso, pessoasPorEquipe: porEquipe,
    // Déficit das unidades operacionais (o que aparece em todos os resultados) e o que seria sem o peso (comparação).
    deficitSemana, deficitMes: deficitSemana * SEMANAS_MES, deficitDia: deficitSemana / 7, perdaPct: divide(deficitSemana * 100, s6.horasSemana),
    deficitRealSemana: deficitSemana * fator, deficitRealMes: deficitSemana * fator * SEMANAS_MES,
    aumento: s5.horasSemana > s6.horasSemana, igual: s5.horasSemana === s6.horasSemana,
    diariasMenosSemana: diariasMenos, diariasMenosSemanaU: diariasMenos / s, diariasVariacaoPct: divide((s5.diariasSemana - s6.diariasSemana) * 100, s6.diariasSemana),
    mediaDiaDeficit: s6.mediaDia - s5.mediaDia, mediaDiaDeficitU: (s6.mediaDia - s5.mediaDia) / s,
    jornadaDiaDiferenca: s5.jornadaDia - s6.jornadaDia, jornadaSemanalDiferenca: s5.jornadaSemanal - s6.jornadaSemanal,
    fte, equipesHoras, pessoasHoras, quadroApos: N + pessoasHoras, horasApos, saldoSemana: horasApos - s6.horasSemana, capacidadeAposPct: divide(horasApos * 100, s6.horasSemana),
    equipesDiarias, pessoasDiarias: equipesDiarias * porEquipe,
    // Dias trabalhados por semana na 5x2 com as equipes para preservar os dias (cada uma trabalha 5 dias).
    diasAposU: (s5.diariasSemana + equipesDiarias * s * DIAS.s5) / s,
  };
}

// Cada funcionário uma vez só (pelo id; sem id, pela matrícula ou pelo nome).
export function funcionariosUnicos(lista = []) {
  const vistos = new Map();
  for (const p of lista) { const k = String(p?.id ?? p?.matricula ?? p?.nome ?? ''); if (k && !vistos.has(k)) vistos.set(k, p); }
  return [...vistos.values()];
}

// Grupos (gestor, cidade...) com o mesmo cálculo de cada um e o total geral dos filtros.
// Cada grupo é arredondado separadamente; somaGrupos guarda a soma das linhas (arredonda em cada grupo e depois
// soma), que pode passar do cálculo único do total. A página não mostra essa soma.
// pesos = { 'Função': 2 }: cada grupo usa o peso médio das suas pessoas.
export function consolidar(lista, dimensao = 'gestor', premissas = PREMISSAS_PADRAO, pesos = {}) {
  const pessoas = funcionariosUnicos(lista), grupos = new Map(), rotulo = (DIMENSOES[dimensao] || dimensao).toLowerCase();
  for (const p of pessoas) {
    const g = String(p[dimensao] ?? '').trim() || 'Sem ' + rotulo;
    if (!grupos.has(g)) grupos.set(g, []);
    grupos.get(g).push(p);
  }
  const linhas = [...grupos].map(([grupo, ps]) => ({ grupo, ...calcularCapacidade(ps.length, premissas, pesoMedio(ps, pesos)) }))
    .sort((a, b) => b.n - a.n || a.grupo.localeCompare(b.grupo, 'pt-BR'));
  const soma = k => linhas.reduce((s, g) => s + g[k], 0);
  return { pessoas, grupos: linhas, total: { grupo: 'Total geral', ...calcularCapacidade(pessoas.length, premissas, pesoMedio(pessoas, pesos)),
    somaGrupos: { equipesHoras: soma('equipesHoras'), pessoasHoras: soma('pessoasHoras'), equipesDiarias: soma('equipesDiarias') } } };
}

// Linhas do comparativo (as mesmas na tela e na planilha). tipo: 'n' quantidade, 'h' horas; dif = 5x2 − 6x1.
export function linhasComparativo(r) {
  const { s6, s5 } = r, u = r.unidade, s = u.tamanho, eq = u.emEquipes ? ' (em ' + u.varios + ')' : '';
  const l = [
    { indicador: 'Funcionários reais', v6: r.n, v5: r.n, tipo: 'n' },
    ...(u.emEquipes ? [{ indicador: 'Equipes (' + u.tipo + ': funcionários' + (r.comPeso ? ' ÷ peso médio ' + num(r.pesoFator, 2) : '') + (s > 1 ? ' ÷ ' + s : '') + ')', v6: r.equipes, v5: r.equipes, tipo: 'n' }] : []),
    { indicador: 'Dias trabalhados por funcionário na semana', v6: s6.diasSemana, v5: s5.diasSemana, tipo: 'n', dif: true },
    { indicador: 'Folgas por funcionário na semana', v6: s6.folgasSemana, v5: s5.folgasSemana, tipo: 'n', dif: true },
    { indicador: 'Jornada semanal por funcionário', v6: s6.jornadaSemanal, v5: s5.jornadaSemanal, tipo: 'h', dif: true },
    { indicador: 'Jornada diária por funcionário (jornada semanal ÷ dias)', v6: s6.jornadaDia, v5: s5.jornadaDia, tipo: 'h', dif: true },
    { indicador: 'Dias trabalhados por semana' + eq, v6: s6.diasSemanaU, v5: s5.diasSemanaU, tipo: 'n', dif: true },
    { indicador: 'Dias trabalhados por mês' + eq + ' (estimativa)', v6: s6.diasMesU, v5: s5.diasMesU, tipo: 'n', dif: true },
    { indicador: u.Varios + ' trabalhando por dia, em média (estimativa)', v6: s6.mediaDiaU, v5: s5.mediaDiaU, tipo: 'n', dif: true },
    { indicador: 'Horas trabalhadas por semana', v6: s6.horasSemana, v5: s5.horasSemana, tipo: 'h', dif: true },
    { indicador: 'Horas trabalhadas por mês (estimativa)', v6: s6.horasMes, v5: s5.horasMes, tipo: 'h', dif: true },
    { indicador: 'Horas trabalhadas por dia, em média', v6: s6.horasDia, v5: s5.horasDia, tipo: 'h', dif: true },
  ];
  return l.map(x => (x.dif ? { ...x, diferenca: x.v5 - x.v6, variacao: divide((x.v5 - x.v6) * 100, x.v6) } : x));
}

export const formatar = (v, tipo) => (tipo === 'h' ? horasTexto(v) : qtd(v));

// Déficit e contratação: [indicador, valor, como é calculado].
export function linhasDeficit(r) {
  const u = r.unidade, s = u.tamanho, h5 = horasTexto(r.premissas.jornada5), porEquipe = s > 1 ? ' ÷ ' + s : '', e = u.emEquipes;
  const func = v => ' (' + qtd(v) + ' funcionário' + (Math.abs(v - 1) < 1e-9 ? '' : 's') + ')';
  return [
    ['Déficit de horas por semana', horasTexto(r.deficitSemana), 'máximo entre 0 e (horas 6x1 − horas 5x2)' + (r.comPeso ? ' · das unidades operacionais' : '')],
    ['Déficit de horas por mês (estimativa)', horasTexto(r.deficitMes), 'déficit semanal × 52 ÷ 12'],
    ['Déficit de horas por dia, em média', horasTexto(r.deficitDia), 'déficit semanal ÷ 7'],
    ['Perda de horas', pct(r.perdaPct), 'déficit ÷ horas 6x1'],
    ['Peso médio por função', num(r.pesoFator, 2), r.comPeso ? 'funcionários ÷ unidades operacionais (peso 2 = 2 funcionários por unidade) · vale para todos os resultados' : 'todas as funções com peso 1'],
    ...(r.comPeso ? [['Unidades operacionais', qtd(r.unidades), 'soma de 1 ÷ peso de cada funcionário (' + qtd(r.n) + ' funcionários reais)'],
      ['Déficit de horas por semana sem o peso', horasTexto(r.deficitRealSemana), 'se cada funcionário contasse como 1 · só para comparação']] : []),
    ['Déficit de ' + u.varios + ' trabalhando por dia, em média', qtd(r.mediaDiaDeficitU), 'média por dia 6x1 − média por dia 5x2'],
    ['Dias trabalhados a menos por semana' + (e ? ' (em equipes)' : ''), qtd(r.diariasMenosSemanaU), 'dias trabalhados 6x1 − 5x2'],
    ['FTE de reposição', num(r.fte, 2), 'déficit ÷ jornada nova (' + h5 + ')'],
    [u.Varios + ' adicionais para repor as horas', qtd(r.equipesHoras) + (e ? func(r.pessoasHoras) : ''), 'teto(FTE' + porEquipe + ')' + (e ? ' · funcionários = equipes × ' + qtd(r.pessoasPorEquipe) : '')],
    ['Quadro após contratar (funcionários reais)', qtd(r.quadroApos), 'funcionários reais + funcionários contratados'],
    ['Capacidade após contratar, por semana', horasTexto(r.horasApos), 'horas 5x2 + ' + (e ? 'equipes' : 'pessoas') + ' contratadas × ' + h5],
    ['Saldo da capacidade após contratar vs. 6x1, por semana', comSinal(r.saldoSemana, horasTexto) + ' (' + pct(r.capacidadeAposPct, 1) + ' da 6x1)', 'capacidade após − horas 6x1'],
    [u.Varios + ' adicionais para preservar os dias trabalhados', qtd(r.equipesDiarias) + (e ? func(r.pessoasDiarias) : ''),
      'teto(dias trabalhados a menos ÷ 5' + porEquipe + ') · objetivo diferente: não somar ao cálculo por horas'],
  ];
}

// Texto gerencial, só com o que os números mostram.
export function resumo(r, grupos = []) {
  if (!r.n) return ['Nenhum funcionário nos filtros escolhidos. Escolha outros filtros para ver o comparativo.'];
  const u = r.unidade, s = u.tamanho, e = u.emEquipes, out = [], j6 = r.s6.jornadaSemanal, j5 = r.s5.jornadaSemanal;
  out.push('Com ' + qtd(r.n) + ' funcionário(s) reais' + (e ? ' (' + qtdEquipes(r.equipes) + (r.comPeso ? ' pelo peso por função' : '') + (s > 1 ? ' de ' + s : '') + ')' : '') + ', a 6x1 tem ' + qtd(r.s6.diasSemanaU) + ' dias trabalhados por semana'
    + (e ? ' pelas equipes' : '') + ' e a 5x2, ' + qtd(r.s5.diasSemanaU) + ' (' + comSinal(r.diariasVariacaoPct, v => pct(v, 1)) + '). Em média, ' + qtd(r.s6.mediaDiaU) + ' ' + u.varios + ' trabalhando por dia na 6x1 e '
    + qtd(r.s5.mediaDiaU) + ' na 5x2: déficit de ' + qtd(r.mediaDiaDeficitU) + ' por dia. São médias estimadas pela quantidade, não a presença de uma data.');
  out.push('Jornada por funcionário: ' + horasTexto(j6) + ' por semana em 6 dias (' + horasTexto(r.s6.jornadaDia) + ' por dia) na 6x1 e ' + horasTexto(j5) + ' em 5 dias ('
    + horasTexto(r.s5.jornadaDia) + ' por dia) na 5x2: ' + comSinal(r.jornadaSemanalDiferenca, horasTexto) + ' por semana e ' + comSinal(r.jornadaDiaDiferenca, horasTexto) + ' por dia.');
  if (r.deficitSemana > 0) out.push('Horas por semana: ' + horasTexto(r.s6.horasSemana) + ' na 6x1 e ' + horasTexto(r.s5.horasSemana) + ' na 5x2. Déficit de ' + horasTexto(r.deficitSemana)
    + ' por semana (' + pct(r.perdaPct) + '), cerca de ' + horasTexto(r.deficitMes) + ' por mês (estimativa) e ' + horasTexto(r.deficitDia) + ' por dia, em média.');
  else if (r.aumento) out.push('A 5x2 tem mais horas por semana: ' + horasTexto(r.s5.horasSemana) + ', contra ' + horasTexto(r.s6.horasSemana) + ' na 6x1. Sem déficit de horas.');
  else out.push('As horas por semana são iguais nas duas escalas (' + horasTexto(r.s6.horasSemana) + '). Sem déficit de horas.');
  if (r.comPeso) out.push('Com o peso por função (peso médio ' + num(r.pesoFator, 2) + '), os cálculos usam ' + qtd(r.unidades) + ' unidades operacionais no lugar de ' + qtd(r.n) + ' funcionários reais'
    + (r.deficitSemana > 0 ? ': o déficit passa de ' + horasTexto(r.deficitRealSemana) + ' para ' + horasTexto(r.deficitSemana) + ' por semana' : '') + '. Quem trabalha em dupla tem a mesma jornada: 2 funcionários = 1 equipe.');
  if (r.equipesHoras > 0) out.push('Para repor as horas: FTE de ' + num(r.fte, 2) + ' → ' + qtdUnidade(r.equipesHoras, u) + ' ' + adicionais(r.equipesHoras) + (e ? ' (' + qtd(r.pessoasHoras) + ' funcionários)' : '')
    + '. Quadro após contratar: ' + qtd(r.quadroApos) + ' funcionários reais, com ' + horasTexto(r.horasApos) + ' por semana (' + comSinal(r.saldoSemana, horasTexto) + ' em relação à 6x1).');
  else out.push('Nenhuma contratação necessária para repor as horas.');
  out.push('Para preservar os dias trabalhados (outro objetivo, não somar ao anterior): ' + qtdUnidade(r.equipesDiarias, u) + (e ? ' (' + qtd(r.pessoasDiarias) + ' funcionários)' : '') + '.');
  const top = grupos.filter(g => g.deficitSemana > 0).slice().sort((a, b) => b.deficitSemana - a.deficitSemana).slice(0, 3);
  if (grupos.length > 1 && top.length) out.push('Maior déficit de horas por semana: ' + top.map(g => g.grupo + ' (' + horasTexto(g.deficitSemana) + ', ' + qtd(g.n) + ' funcionário(s))').join('; ') + '.');
  return out;
}
