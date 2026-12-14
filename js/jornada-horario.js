// Jornada de horário: regras de cálculo e validação centralizadas (módulo puro, sem DOM).
// Todos os valores são minutos inteiros: durações (jornada, almoço) e horários do dia (00:00 = 0, 23:59 = 1439).
// Jornada que vira a noite (migração 036): a saída pode passar da meia-noite (dia seguinte), e um início de almoço
// gravado com horário menor ou igual ao da entrada é o do dia seguinte (entrada 20:00, almoço 01:00).
// O banco (migração 021, public.horario_jornada_erro) repete as mesmas regras de bloqueio.

export const JORNADA_REGRAS = Object.freeze({
  // Padrão da nova escala 5×2 (a partir de 14/12/2026): 8h24 por dia = 42h por semana.
  padrao: Object.freeze({ carga: 8 * 60 + 24, almoco: 2 * 60, entrada: 8 * 60, inicioAlmoco: 12 * 60 }),
  // Acima deste valor o salvamento é permitido, com aviso.
  limite5x2: 8 * 60 + 24,
  // Bloqueio: 8h normais + 2h extras por dia (CLT, art. 59).
  cargaMaxima: 10 * 60,
  // CLT, art. 71: jornada acima de 6h exige 1h de intervalo; acima de 4h, 15 min.
  intervaloMinimo: Object.freeze([
    Object.freeze({ acimaDe: 6 * 60, minimo: 60, artigo: 'CLT, art. 71' }),
    Object.freeze({ acimaDe: 4 * 60, minimo: 15, artigo: 'CLT, art. 71, § 1º' })
  ]),
  // Intervalo acima de 2h depende de acordo escrito ou convenção coletiva (aviso).
  intervaloMaximoSemAcordo: 2 * 60,
  minutosNoDia: 24 * 60
});

export const AVISO_LIMITE_5X2 = 'Atenção! A jornada informada ultrapassa o limite diário padrão de 8h24min da nova escala 5x2. Verifique a conformidade da jornada.';

const pad = n => String(n).padStart(2, '0');

// "08:24" → 504. Aceita H:mm ou HH:mm; devolve null quando o texto não é um horário válido.
export function parseHHMM(value) {
  const match = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(String(value ?? ''));
  if (!match || Number(match[2]) > 59) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

// 504 → "08:24". Totais acima de 24h continuam em horas (1500 → "25:00").
export function formatHHMM(minutes) {
  if (!Number.isInteger(minutes) || minutes < 0) return '';
  return pad(Math.floor(minutes / 60)) + ':' + pad(minutes % 60);
}

// Duração legível para mensagens: 504 → "8h24min", 120 → "2h", 15 → "15min".
export function formatDuracao(minutes) {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return (h ? h + 'h' : '') + (m || !h ? pad(m) + 'min' : '');
}

export const horarioPadrao = (regras = JORNADA_REGRAS) => ({ ...regras.padrao });

// Horário do dia em 12 horas, com AM (00:00 a 11:59) e PM (12:00 a 23:59): 0 → 12:00 AM, 720 → 12:00 PM, 1200 → 08:00 PM.
export function para12h(minutes) {
  if (!Number.isInteger(minutes) || minutes < 0) return { texto: '', periodo: 'AM' };
  const dia = minutes % (24 * 60), h = Math.floor(dia / 60);
  return { texto: pad(h % 12 || 12) + ':' + pad(dia % 60), periodo: h < 12 ? 'AM' : 'PM' };
}
// "08:00" + "PM" → 1200; "12:30" + "AM" → 30. Hora de 1 a 12; devolve null quando não é um horário válido.
export function de12h(texto, periodo) {
  const minutos = parseHHMM(texto);
  if (minutos === null) return null;
  const h = Math.floor(minutos / 60);
  if (h < 1 || h > 12) return null;
  return (h % 12 + (periodo === 'PM' ? 12 : 0)) * 60 + minutos % 60;
}
// 1200 → "08:00 PM".
export const formatAmPm = minutes => { const { texto, periodo } = para12h(minutes); return texto ? texto + ' ' + periodo : ''; };
// Horário com AM/PM e a marca do dia seguinte: 1560 → "02:00 AM (dia seguinte)".
export const horaAmPm = (minutes, sufixo = ' (dia seguinte)') => Number.isInteger(minutes) && minutes >= 0 ? formatAmPm(minutes) + (minutes >= 24 * 60 ? sufixo : '') : '';

// "824" → "08:24", "8" → "08:00", "8:5" fica como está (inválido). Mantém o que não reconhece.
export function normalizeHHMM(text) {
  const value = String(text || '').trim();
  if (/^\d{1,2}$/.test(value)) return pad(Number(value)) + ':00';
  if (/^\d{3,4}$/.test(value)) return pad(Number(value.slice(0, -2))) + ':' + value.slice(-2);
  const match = /^(\d{1,2})[:h](\d{2})$/i.exec(value);
  return match ? pad(Number(match[1])) + ':' + match[2] : value;
}

// Campo de 12 horas ao sair: "20:00" (24 horas) vira "08:00" com PM; "00:30" vira "12:30" com AM; "8" vira "08:00".
export function normalize12h(text, periodo) {
  const value = normalizeHHMM(text), min = parseHHMM(value);
  if (min === null || min >= 24 * 60) return { texto: value, periodo };
  const h = Math.floor(min / 60);
  if (h >= 1 && h <= 12) return { texto: value, periodo };
  return para12h(min);
}

// Horário noturno (CLT, art. 73, § 2º): das 22h às 5h. Minutos de trabalho nessa faixa (o almoço não conta) e o turno:
// 'dia' (nada no horário noturno), 'noite' (tudo) ou 'misto'.
export const HORARIO_NOTURNO = Object.freeze({ inicio: 22 * 60, fim: 5 * 60 });
export function turnoDoHorario({ carga, almoco, entrada, inicioAlmoco }) {
  if (![carga, almoco, entrada].every(Number.isInteger) || carga <= 0) return null;
  const saida = entrada + carga + almoco, temAlmoco = almoco > 0 && Number.isInteger(inicioAlmoco);
  const inicio = temAlmoco ? inicioAlmocoNaJornada(entrada, inicioAlmoco) : null;
  const trechos = temAlmoco ? [[entrada, inicio], [inicio + almoco, saida]] : [[entrada, saida]];
  const faixas = [];
  // A faixa noturna se repete a cada dia (até 2 dias, para saídas depois da meia-noite).
  for (let d = 0; d <= 1; d++) faixas.push([d * 1440, d * 1440 + HORARIO_NOTURNO.fim], [d * 1440 + HORARIO_NOTURNO.inicio, (d + 1) * 1440]);
  let noturnos = 0;
  for (const [a, b] of trechos) for (const [x, y] of faixas) noturnos += Math.max(0, Math.min(b, y) - Math.max(a, x));
  const trabalhados = trechos.reduce((n, [a, b]) => n + Math.max(0, b - a), 0);
  return { noturnos, tipo: noturnos === 0 ? 'dia' : noturnos >= trabalhados ? 'noite' : 'misto' };
}
export function descreverTurno(turno) {
  if (!turno) return '—';
  return turno.tipo === 'dia' ? 'Dia' : turno.tipo === 'noite' ? 'Noite' : 'Dia e noite (' + formatDuracao(turno.noturnos) + ' entre 22h e 5h)';
}

// Início do almoço contado a partir da meia-noite do dia da entrada: horário menor ou igual ao da entrada é do dia seguinte.
export const inicioAlmocoNaJornada = (entrada, inicioAlmoco) =>
  Number.isInteger(inicioAlmoco) && Number.isInteger(entrada) && inicioAlmoco <= entrada ? inicioAlmoco + 24 * 60 : inicioAlmoco;

// Término do almoço = início + intervalo; saída = entrada + jornada + intervalo (o almoço não conta como trabalho).
// Os dois podem passar de 1440 (dia seguinte).
export function calcularHorario({ carga, almoco, entrada, inicioAlmoco }) {
  const valid = [carga, almoco, entrada].every(Number.isInteger);
  return {
    fimAlmoco: valid && almoco > 0 && Number.isInteger(inicioAlmoco) ? inicioAlmocoNaJornada(entrada, inicioAlmoco) + almoco : null,
    saida: valid ? entrada + carga + almoco : null
  };
}

// Horário do dia com a marca do dia seguinte: 480 → "08:00"; 1560 → "02:00 (+1 dia)".
export const formatHoraDoDia = (minutes, sufixo = ' (+1 dia)') =>
  !Number.isInteger(minutes) || minutes < 0 ? '' : formatHHMM(minutes % (24 * 60)) + (minutes >= 24 * 60 ? sufixo : '');

// Erros impedem salvar; avisos permitem salvar e precisam ser exibidos.
export function validarHorario(horario, regras = JORNADA_REGRAS) {
  const { carga, almoco, entrada, inicioAlmoco } = horario || {};
  const erros = [], avisos = [];
  if (!Number.isInteger(carga)) erros.push('Informe a jornada diária no formato HH:mm.');
  if (!Number.isInteger(almoco)) erros.push('Informe a duração do almoço no formato HH:mm.');
  if (!Number.isInteger(entrada)) erros.push('Informe o horário de entrada no formato HH:mm.');
  if (Number.isInteger(almoco) && almoco > 0 && !Number.isInteger(inicioAlmoco)) erros.push('Informe o horário de início do almoço no formato HH:mm.');
  if (erros.length) return { erros, avisos, ...calcularHorario(horario || {}) };

  if (carga <= 0) erros.push('A jornada diária deve ser maior que 00:00.');
  else if (carga > regras.cargaMaxima) erros.push('A jornada diária não pode passar de ' + formatHHMM(regras.cargaMaxima) + ' (CLT, art. 59).');
  if (almoco < 0) erros.push('A duração do almoço não pode ser negativa.');
  if (entrada < 0 || entrada >= regras.minutosNoDia) erros.push('Horário de entrada inválido.');
  if (almoco > 0 && (inicioAlmoco < 0 || inicioAlmoco >= regras.minutosNoDia)) erros.push('Horário de início do almoço inválido.');
  if (erros.length) return { erros, avisos, ...calcularHorario(horario) };

  const { fimAlmoco, saida } = calcularHorario(horario);
  // Saída depois da meia-noite é permitida (dia seguinte). O almoço tem de cair dentro da jornada.
  if (almoco > 0 && inicioAlmocoNaJornada(entrada, inicioAlmoco) >= entrada + carga) erros.push('O almoço deve começar antes de completar a jornada: com entrada às ' + horaAmPm(entrada) + ' e jornada de ' + formatHHMM(carga) + ', o início do almoço deve ser antes de ' + horaAmPm(entrada + carga) + '.');
  const minimo = regras.intervaloMinimo.find(r => carga > r.acimaDe);
  if (minimo && almoco < minimo.minimo) erros.push('Jornada acima de ' + formatDuracao(minimo.acimaDe) + ' exige intervalo de pelo menos ' + formatDuracao(minimo.minimo) + ' (' + minimo.artigo + ').');

  if (carga > regras.limite5x2) avisos.push(AVISO_LIMITE_5X2);
  if (almoco > regras.intervaloMaximoSemAcordo) avisos.push('Intervalo acima de ' + formatDuracao(regras.intervaloMaximoSemAcordo) + ' só vale com acordo escrito ou convenção coletiva (CLT, art. 71).');
  return { erros, avisos, fimAlmoco, saida };
}

// Linhas de public.horarios_jornada → Map(funcionario_id → vigências em ordem crescente de data).
export function indexarHorarios(rows) {
  const index = new Map();
  for (const row of rows || []) {
    const item = { id: row.id, vigenteDesde: row.vigente_desde, carga: row.carga_min, almoco: row.almoco_min,
      entrada: row.entrada_min, inicioAlmoco: row.inicio_almoco_min ?? null, atualizadoEm: row.atualizado_em ?? null,
      porDia: lerHorariosDia(row.horarios_dia) };
    if (!index.has(row.funcionario_id)) index.set(row.funcionario_id, []);
    index.get(row.funcionario_id).push(item);
  }
  for (const list of index.values()) list.sort((a, b) => a.vigenteDesde.localeCompare(b.vigenteDesde));
  return index;
}

// Jornada vigente na data (AAAA-MM-DD): a última vigência que começou até a data; sem vigência, o padrão.
// Uma nova vigência só vale da sua data em diante, então os dias anteriores mantêm a jornada da época.
export function horarioEm(index, funcionarioId, dataKey, regras = JORNADA_REGRAS) {
  let atual = null;
  for (const item of index?.get(funcionarioId) || []) {
    if (item.vigenteDesde <= dataKey) atual = item; else break;
  }
  return atual ? { ...atual, padrao: false } : { ...horarioPadrao(regras), vigenteDesde: null, padrao: true };
}

// Jornada atual: a última cadastrada no banco (a de vigência mais recente), sem as anteriores; sem cadastro, o padrão.
// Usada no Resumo do período e nas extrações, que mostram só o horário que vale agora.
export function horarioAtual(index, funcionarioId, regras = JORNADA_REGRAS) {
  const lista = index?.get(funcionarioId) || [];
  return lista.length ? { ...lista[lista.length - 1], padrao: false } : { ...horarioPadrao(regras), vigenteDesde: null, padrao: true };
}

// Jornadas que valem entre duas datas (AAAA-MM-DD): a vigente no início e as que começam depois, até o fim.
export function vigenciasNoPeriodo(index, funcionarioId, inicioKey, fimKey, regras = JORNADA_REGRAS) {
  const lista = [horarioEm(index, funcionarioId, inicioKey, regras)];
  for (const item of index?.get(funcionarioId) || []) {
    if (item.vigenteDesde > inicioKey && item.vigenteDesde <= fimKey) lista.push({ ...item, padrao: false });
  }
  return lista;
}

// ── Horário diferente em alguns dias da semana (migração 037) ──────────────────────────────────────────────────────
// porDia: { 0..6 (domingo a sábado, como Date.getDay()): { carga, almoco, entrada, inicioAlmoco } } ou null. Os dias
// que não estão nele seguem o horário principal da vigência.
export const DIAS_SEMANA = Object.freeze(['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']);
export const ORDEM_SEMANA = Object.freeze([1, 2, 3, 4, 5, 6, 0]);   // segunda a domingo
const inteiro = v => Number.isInteger(v) ? v : (typeof v === 'string' && /^-?\d+$/.test(v) ? Number(v) : null);

// Coluna horarios_dia do banco ({"6": {carga, almoco, entrada, inicio_almoco}}) → porDia; vazio ou inválido → null.
export function lerHorariosDia(json) {
  if (!json || typeof json !== 'object') return null;
  const out = {};
  for (const [k, v] of Object.entries(json)) {
    if (!/^[0-6]$/.test(k) || !v || typeof v !== 'object') continue;
    out[k] = { carga: inteiro(v.carga), almoco: inteiro(v.almoco), entrada: inteiro(v.entrada), inicioAlmoco: inteiro(v.inicio_almoco) };
  }
  return Object.keys(out).length ? out : null;
}
// Grupos da tela ([{ dias: [6], carga, almoco, entrada, inicioAlmoco }]) → valor de p_horarios_dia (null sem grupos).
export function paraHorariosDia(grupos) {
  const out = {};
  for (const g of grupos || []) for (const d of g.dias || []) {
    out[d] = { carga: g.carga, almoco: g.almoco, entrada: g.entrada, inicio_almoco: g.almoco > 0 ? g.inicioAlmoco : null };
  }
  return Object.keys(out).length ? out : null;
}
const mesmoHorario = (a, b) => a.carga === b.carga && a.almoco === b.almoco && a.entrada === b.entrada
  && (a.almoco > 0 ? a.inicioAlmoco : null) === (b.almoco > 0 ? b.inicioAlmoco : null);
// porDia → grupos de dias com o mesmo horário, na ordem de segunda a domingo.
export function gruposPorDia(porDia) {
  const grupos = [];
  for (const d of ORDEM_SEMANA) {
    const h = porDia?.[d]; if (!h) continue;
    const g = grupos.find(x => mesmoHorario(x, h));
    if (g) g.dias.push(d); else grupos.push({ dias: [d], ...h });
  }
  return grupos;
}
// Horário que vale num dia da semana (0 = domingo): o do dia, se houver, senão o principal.
export function horarioNoDia(h, dow) {
  const dia = h?.porDia?.[dow];
  return dia ? { ...h, ...dia, diferente: true } : { ...h, diferente: false };
}
// Maior jornada da vigência (o principal ou algum dia diferente): para o aviso do limite da escala 5×2.
export const cargaMaximaDaSemana = h => Math.max(h.carga, ...Object.values(h.porDia || {}).map(x => x.carga));
// "Seg, Qua e Sáb"; dias seguidos viram faixa: "Seg a Sex".
export function nomesDosDias(dias) {
  const ord = ORDEM_SEMANA.filter(d => dias.includes(d)), pos = ord.map(d => ORDEM_SEMANA.indexOf(d));
  if (ord.length >= 3 && pos.every((p, i) => !i || p === pos[i - 1] + 1)) return DIAS_SEMANA[ord[0]] + ' a ' + DIAS_SEMANA[ord.at(-1)];
  const nomes = ord.map(d => DIAS_SEMANA[d]);
  return nomes.length > 1 ? nomes.slice(0, -1).join(', ') + ' e ' + nomes.at(-1) : nomes[0] || '';
}
// Um horário em texto: "08:00–12:00 (jornada 04:00, sem almoço)". hora formata os horários do dia.
export function descreverUmHorario(h, hora = formatHoraDoDia) {
  const saida = h.entrada + h.carga + h.almoco, inicio = inicioAlmocoNaJornada(h.entrada, h.inicioAlmoco);
  const almoco = h.almoco > 0 && Number.isInteger(h.inicioAlmoco) ? 'almoço ' + hora(inicio) + '–' + hora(inicio + h.almoco) : 'sem almoço';
  return hora(h.entrada) + '–' + hora(saida) + ' (jornada ' + formatHHMM(h.carga) + ', ' + almoco + ')';
}
// Os dias diferentes em texto, um grupo por item: ["Sáb: 08:00–12:00 (jornada 04:00, sem almoço)"].
export const descreverHorariosDia = (h, hora = formatHoraDoDia) =>
  gruposPorDia(h?.porDia).map(g => nomesDosDias(g.dias) + ': ' + descreverUmHorario(g, hora));
// Texto de um dia para a planilha: "08:00–18:24 · almoço 12:00–14:00 · jornada 08:24" (+ turno, se pegar a noite).
export function textoDoDia(h) {
  const saida = h.entrada + h.carga + h.almoco, inicio = inicioAlmocoNaJornada(h.entrada, h.inicioAlmoco), turno = turnoDoHorario(h);
  return [formatHoraDoDia(h.entrada) + '–' + formatHoraDoDia(saida),
    h.almoco > 0 && Number.isInteger(h.inicioAlmoco) ? 'almoço ' + formatHoraDoDia(inicio) + '–' + formatHoraDoDia(inicio + h.almoco) : 'sem almoço',
    'jornada ' + formatHHMM(h.carga), ...(turno && turno.tipo !== 'dia' ? ['turno ' + descreverTurno(turno).toLowerCase()] : [])].join(' · ');
}
// Confere os grupos da tela: cada um precisa de dias e de um horário válido; um dia não pode estar em dois grupos.
export function validarHorariosDia(grupos, regras = JORNADA_REGRAS) {
  const erros = [], avisos = [], vistos = new Set();
  (grupos || []).forEach((g, i) => {
    const nome = g.dias?.length ? nomesDosDias(g.dias) : 'Horário diferente ' + (i + 1);
    if (!g.dias?.length) erros.push(nome + ': marque pelo menos um dia da semana.');
    for (const d of g.dias || []) { if (vistos.has(d)) erros.push(DIAS_SEMANA[d] + ' está em mais de um horário diferente.'); vistos.add(d); }
    const r = validarHorario(g, regras);
    erros.push(...r.erros.map(m => nome + ': ' + m));
    avisos.push(...r.avisos.map(m => nome + ': ' + m));
  });
  return { erros, avisos };
}

const dataBR = k => k.slice(8, 10) + '/' + k.slice(5, 7) + '/' + k.slice(0, 4);
// Colunas de jornada em texto (extrações e telas). Quando a jornada muda no período, mostra "08:00 → 08:24".
export function colunasJornada(vigencias) {
  const juntar = valores => valores.filter((v, i) => i === 0 || v !== valores[i - 1]).join(' → ');
  const campo = f => juntar(vigencias.map(f));
  const temAlmoco = h => h.almoco > 0 && Number.isInteger(h.inicioAlmoco);
  return {
    jornada: campo(h => formatHHMM(h.carga)),
    almoco: campo(h => formatHHMM(h.almoco)),
    entrada: campo(h => formatHHMM(h.entrada)),
    inicioAlmoco: campo(h => temAlmoco(h) ? formatHoraDoDia(inicioAlmocoNaJornada(h.entrada, h.inicioAlmoco)) : '—'),
    fimAlmoco: campo(h => temAlmoco(h) ? formatHoraDoDia(inicioAlmocoNaJornada(h.entrada, h.inicioAlmoco) + h.almoco) : '—'),
    saida: campo(h => formatHoraDoDia(h.entrada + h.carga + h.almoco)),
    // Dias da semana com horário diferente (037), um grupo por linha (" · " quebra a linha na planilha).
    porDia: campo(h => descreverHorariosDia(h).join(' · ') || '—'),
    vigencia: campo(h => h.padrao ? 'Padrão' : 'desde ' + dataBR(h.vigenteDesde))
  };
}
