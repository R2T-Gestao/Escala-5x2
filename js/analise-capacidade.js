// Capacidade operacional 6x1 × 5x2 (módulo puro, sem DOM): simulação matemática pela QUANTIDADE de funcionários.
//
// Não lê a escala lançada: nem dias trabalhados, nem folgas, nem feriados. A única entrada da base é quantos
// funcionários únicos estão nos filtros (N). O resto são premissas informadas na página:
//   H6 = horas efetivamente trabalhadas por dia na 6x1 (sem o intervalo), em minutos;
//   H5 = idem na 5x2;
//   D  = dias do mês de referência (para as estimativas mensais).
//
// Fórmulas (iguais nas duas escalas, trocando 6 por 5 e H6 por H5):
//   jornadas semanais = N × dias;  média estimada de funcionários por dia = N × dias ÷ 7;
//   horas semanais = N × dias × H;  horas médias por dia = horas semanais ÷ 7;  horas mensais = horas semanais × D ÷ 7.
//   horas faltantes = horas 6x1 − horas 5x2 (negativo = aumento de capacidade na 5x2);
//   redução % = (horas 6x1 − horas 5x2) ÷ horas 6x1 × 100;
//   funcionários necessários na 5x2 = arredondar para cima (horas semanais 6x1 ÷ (5 × H5));
//   contratações = máximo entre 0 e (necessários − N).
// As médias por dia são estimativas (não são as pessoas presentes em uma data) e os valores mensais também.

export const DIAS = Object.freeze({ s6: 6, s5: 5 });
export const PREMISSAS_PADRAO = Object.freeze({ jornada6Min: 504, jornada5Min: 504, diasMes: 30 });   // 8h24 nas duas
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

// "08:24" → 504 minutos. Vazio ou inválido → null.
export function paraMinutos(texto) {
  const m = /^\s*(\d{1,2})\s*[:h]\s*(\d{1,2})\s*$/.exec(String(texto ?? ''));
  if (!m || +m[2] > 59) return null;
  const v = +m[1] * 60 + +m[2];
  return v >= 0 && v <= 24 * 60 ? v : null;
}
export const deMinutos = min => pad(Math.floor(min / 60)) + ':' + pad(min % 60);

// Dias do mês: mes de 1 a 12.
export const diasNoMes = (ano, mes) => new Date(ano, mes, 0).getDate();

// Premissas válidas: jornada de 0 a 24 h (inteira, em minutos), mês de 28 a 31 dias.
export function normalizarPremissas(p = {}) {
  const jornada = (v, padrao) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 0 && n <= 1440 ? n : padrao; };
  const d = Math.round(Number(p.diasMes));
  return { jornada6Min: jornada(p.jornada6Min, PREMISSAS_PADRAO.jornada6Min), jornada5Min: jornada(p.jornada5Min, PREMISSAS_PADRAO.jornada5Min),
    diasMes: d >= 28 && d <= 31 ? d : PREMISSAS_PADRAO.diasMes };
}

const divide = (a, b) => (b ? a / b : null);

function escala(n, dias, jornadaMin, fatorMes) {
  const jornadas = n * dias, minSemana = jornadas * jornadaMin, horasSemana = minSemana / 60;
  return { funcionarios: n, diasSemana: dias, folgasSemana: 7 - dias, jornadaDia: jornadaMin / 60, cargaSemanal: (dias * jornadaMin) / 60,
    jornadasSemana: jornadas, jornadasMes: jornadas * fatorMes, mediaDia: jornadas / 7,
    horasDia: horasSemana / 7, horasSemana, horasMes: horasSemana * fatorMes, minSemana };
}

// Comparativo para N funcionários.
export function calcularCapacidade(n, premissas = PREMISSAS_PADRAO) {
  const p = normalizarPremissas(premissas), N = Math.max(0, Math.floor(Number(n) || 0)), fatorMes = p.diasMes / 7;
  const s6 = escala(N, DIAS.s6, p.jornada6Min, fatorMes), s5 = escala(N, DIAS.s5, p.jornada5Min, fatorMes);
  const faltaSemana = s6.horasSemana - s5.horasSemana;
  // Em minutos inteiros, sem erro de arredondamento: 47 × 6 × 504 ÷ (5 × 504) = 56,4 → 57.
  const porPessoa5 = DIAS.s5 * p.jornada5Min;
  const necessarios = porPessoa5 > 0 ? Math.ceil(s6.minSemana / porPessoa5) : null;
  const reducaoHorasPct = divide(faltaSemana * 100, s6.horasSemana);
  return {
    n: N, premissas: p, fatorMes, s6, s5,
    reducaoMediaDia: s6.mediaDia - s5.mediaDia, reducaoMediaDiaPct: divide((s6.mediaDia - s5.mediaDia) * 100, s6.mediaDia),
    reducaoJornadasSemana: s6.jornadasSemana - s5.jornadasSemana, reducaoJornadasMes: s6.jornadasMes - s5.jornadasMes,
    horasFaltantesDia: s6.horasDia - s5.horasDia, horasFaltantesSemana: faltaSemana, horasFaltantesMes: faltaSemana * fatorMes,
    reducaoHorasPct, aumento: faltaSemana < 0, igual: faltaSemana === 0,
    necessarios, contratacoes: necessarios === null ? null : Math.max(0, necessarios - N),
  };
}

// Cada funcionário uma vez só (pelo id; sem id, pela matrícula ou pelo nome).
export function funcionariosUnicos(lista = []) {
  const vistos = new Map();
  for (const p of lista) { const k = String(p?.id ?? p?.matricula ?? p?.nome ?? ''); if (k && !vistos.has(k)) vistos.set(k, p); }
  return [...vistos.values()];
}

// Grupos (gestor, cidade...) com o mesmo cálculo de cada um e o total geral dos filtros.
export function consolidar(lista, dimensao = 'gestor', premissas = PREMISSAS_PADRAO) {
  const pessoas = funcionariosUnicos(lista), grupos = new Map(), rotulo = (DIMENSOES[dimensao] || dimensao).toLowerCase();
  for (const p of pessoas) {
    const g = String(p[dimensao] ?? '').trim() || 'Sem ' + rotulo;
    grupos.set(g, (grupos.get(g) || 0) + 1);
  }
  const linhas = [...grupos].map(([grupo, n]) => ({ grupo, ...calcularCapacidade(n, premissas) }))
    .sort((a, b) => b.n - a.n || a.grupo.localeCompare(b.grupo, 'pt-BR'));
  return { pessoas, grupos: linhas, total: { grupo: 'Total geral', ...calcularCapacidade(pessoas.length, premissas) } };
}

// Linhas do comparativo (as mesmas na tela e na planilha): [indicador, 6x1, 5x2, faltante na 5x2, redução %, tipo].
export function linhasComparativo(r) {
  const { s6, s5 } = r, falta = (a, b) => a - b, red = (a, b) => divide((a - b) * 100, a);
  return [
    { indicador: 'Funcionários', v6: s6.funcionarios, v5: s5.funcionarios, tipo: 'int' },
    { indicador: 'Dias trabalhados por funcionário na semana', v6: s6.diasSemana, v5: s5.diasSemana, tipo: 'int' },
    { indicador: 'Dias de folga por funcionário na semana', v6: s6.folgasSemana, v5: s5.folgasSemana, tipo: 'int' },
    { indicador: 'Jornada diária (sem intervalo)', v6: s6.jornadaDia, v5: s5.jornadaDia, tipo: 'h' },
    { indicador: 'Carga semanal por funcionário', v6: s6.cargaSemanal, v5: s5.cargaSemanal, tipo: 'h' },
    { indicador: 'Jornadas trabalhadas por semana', v6: s6.jornadasSemana, v5: s5.jornadasSemana, tipo: 'int', falta: true },
    { indicador: 'Jornadas trabalhadas no mês (estimativa)', v6: s6.jornadasMes, v5: s5.jornadasMes, tipo: 'dec', falta: true },
    { indicador: 'Média estimada de funcionários trabalhando por dia', v6: s6.mediaDia, v5: s5.mediaDia, tipo: 'dec', falta: true },
    { indicador: 'Horas trabalhadas por dia (média)', v6: s6.horasDia, v5: s5.horasDia, tipo: 'h', falta: true },
    { indicador: 'Horas trabalhadas por semana', v6: s6.horasSemana, v5: s5.horasSemana, tipo: 'h', falta: true },
    { indicador: 'Horas trabalhadas no mês (estimativa)', v6: s6.horasMes, v5: s5.horasMes, tipo: 'h', falta: true },
  ].map(l => (l.falta ? { ...l, faltante: falta(l.v6, l.v5), reducao: red(l.v6, l.v5) } : l));
}

export const formatar = (v, tipo) => (tipo === 'h' ? horasTexto(v) : tipo === 'dec' ? num(v, 2) : num(v));

// Texto gerencial, só com o que os números mostram.
export function resumo(r, grupos = []) {
  if (!r.n) return ['Nenhum funcionário nos filtros escolhidos. Escolha outros filtros para ver o comparativo.'];
  const p = r.premissas, d = p.diasMes, out = [];
  out.push('Com ' + num(r.n) + ' funcionário(s), a 6x1 teria em média ' + num(r.s6.mediaDia, 2) + ' trabalhando por dia e a 5x2, ' + num(r.s5.mediaDia, 2)
    + ': ' + num(r.reducaoMediaDia, 2) + ' a menos por dia (' + pct(r.reducaoMediaDiaPct) + '). São médias estimadas pela quantidade de funcionários, não as pessoas presentes em uma data.');
  if (r.igual) out.push('A capacidade semanal é a mesma nas duas escalas (' + horasTexto(r.s6.horasSemana) + '), porque a carga semanal por funcionário é igual: '
    + horasTexto(r.s6.cargaSemanal) + ' na 6x1 e ' + horasTexto(r.s5.cargaSemanal) + ' na 5x2.');
  else if (r.aumento) out.push('A 5x2 tem mais capacidade: ' + horasTexto(r.s5.horasSemana) + ' por semana, contra ' + horasTexto(r.s6.horasSemana) + ' na 6x1, um aumento de '
    + horasTexto(-r.horasFaltantesSemana) + ' (' + pct(-r.reducaoHorasPct) + '), cerca de ' + horasTexto(-r.horasFaltantesMes) + ' em um mês de ' + d + ' dias (estimativa).');
  else out.push('Capacidade semanal: ' + horasTexto(r.s6.horasSemana) + ' na 6x1 e ' + horasTexto(r.s5.horasSemana) + ' na 5x2. Ficam faltando '
    + horasTexto(r.horasFaltantesSemana) + ' por semana (' + pct(r.reducaoHorasPct) + ' a menos), cerca de ' + horasTexto(r.horasFaltantesMes) + ' em um mês de ' + d + ' dias (estimativa).');
  if (r.necessarios === null) out.push('Com jornada zero na 5x2 não é possível calcular quantos funcionários seriam necessários.');
  else if (r.contratacoes > 0) out.push('Para alcançar ou superar a capacidade semanal da 6x1, a 5x2 precisaria de ' + num(r.necessarios) + ' funcionários: '
    + num(r.contratacoes) + ' a mais do que os ' + num(r.n) + ' de hoje.');
  else out.push('O quadro atual já alcança a capacidade semanal da 6x1 na 5x2: nenhuma contratação necessária.');
  if (r.s6.cargaSemanal !== r.s5.cargaSemanal) out.push('Carga semanal por funcionário: ' + horasTexto(r.s6.cargaSemanal) + ' na 6x1 (' + horasTexto(r.s6.jornadaDia) + ' × 6) e '
    + horasTexto(r.s5.cargaSemanal) + ' na 5x2 (' + horasTexto(r.s5.jornadaDia) + ' × 5).');
  const top = grupos.filter(g => g.horasFaltantesSemana > 0).slice(0, 3);
  if (grupos.length > 1 && top.length) out.push('Maior falta de horas por semana: ' + top.map(g => g.grupo + ' (' + horasTexto(g.horasFaltantesSemana) + ', ' + num(g.n) + ' funcionário(s))').join('; ') + '.');
  return out;
}
