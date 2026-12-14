import test from 'node:test';
import assert from 'node:assert/strict';
import {
  JORNADA_REGRAS, AVISO_LIMITE_5X2, parseHHMM, formatHHMM, horarioPadrao, calcularHorario,
  validarHorario, indexarHorarios, horarioEm, vigenciasNoPeriodo, colunasJornada,
  para12h, de12h, formatAmPm, inicioAlmocoNaJornada, formatHoraDoDia, turnoDoHorario, descreverTurno
} from '../js/jornada-horario.js';
import { readFileSync } from 'node:fs';

const h = (carga, almoco, entrada, inicioAlmoco) =>
  ({ carga: parseHHMM(carga), almoco: parseHHMM(almoco), entrada: parseHHMM(entrada), inicioAlmoco: parseHHMM(inicioAlmoco) });

test('HH:mm vira minutos inteiros e volta, inclusive totais acima de 24h', () => {
  assert.equal(parseHHMM('08:24'), 504);
  assert.equal(parseHHMM('8:24'), 504);
  assert.equal(parseHHMM('00:00'), 0);
  for (const invalid of ['', '8', '08:60', '08h24', '-01:00', null, undefined]) assert.equal(parseHHMM(invalid), null, String(invalid));
  assert.equal(formatHHMM(504), '08:24');
  assert.equal(formatHHMM(1488), '24:48');
  assert.equal(formatHHMM(0), '00:00');
  assert.equal(formatHHMM(-1), '');
  assert.equal(formatHHMM(1.5), '');
});

test('padrão é 08:24 de jornada e 02:00 de almoço, e pode ser alterado sem mexer no original', () => {
  const padrao = horarioPadrao();
  assert.equal(formatHHMM(padrao.carga), '08:24');
  assert.equal(formatHHMM(padrao.almoco), '02:00');
  padrao.carga = 480;
  assert.equal(horarioPadrao().carga, 504);
  assert.throws(() => { JORNADA_REGRAS.padrao.carga = 1; });
});

test('exemplo da especificação: término do almoço 14:00 e saída 18:24', () => {
  const horario = h('08:24', '02:00', '08:00', '12:00');
  const { fimAlmoco, saida } = calcularHorario(horario);
  assert.equal(formatHHMM(fimAlmoco), '14:00');
  assert.equal(formatHHMM(saida), '18:24');
  assert.deepEqual(validarHorario(horario), { erros: [], avisos: [], fimAlmoco, saida });
});

test('alterar qualquer campo recalcula término do almoço e saída', () => {
  assert.equal(formatHHMM(calcularHorario(h('08:00', '02:00', '08:00', '12:00')).saida), '18:00');
  assert.equal(formatHHMM(calcularHorario(h('08:24', '01:00', '08:00', '12:00')).saida), '17:24');
  assert.equal(formatHHMM(calcularHorario(h('08:24', '01:00', '08:00', '12:00')).fimAlmoco), '13:00');
  assert.equal(formatHHMM(calcularHorario(h('08:24', '02:00', '07:00', '11:30')).saida), '17:24');
  assert.equal(formatHHMM(calcularHorario(h('08:24', '02:00', '07:00', '11:30')).fimAlmoco), '13:30');
});

test('jornada acima de 8h24 salva com o aviso da escala 5x2', () => {
  const result = validarHorario(h('09:00', '02:00', '08:00', '12:00'));
  assert.deepEqual(result.erros, []);
  assert.deepEqual(result.avisos, [AVISO_LIMITE_5X2]);
  assert.deepEqual(validarHorario(h('08:24', '02:00', '08:00', '12:00')).avisos, []);
  assert.deepEqual(validarHorario(h('08:00', '02:00', '08:00', '12:00')).avisos, []);
});

test('campos vazios ou inválidos bloqueiam o salvamento', () => {
  assert.match(validarHorario(h('', '02:00', '08:00', '12:00')).erros[0], /jornada diária/);
  assert.match(validarHorario(h('08:24', 'x', '08:00', '12:00')).erros[0], /duração do almoço/);
  assert.match(validarHorario(h('08:24', '02:00', '', '12:00')).erros[0], /entrada/);
  assert.match(validarHorario(h('08:24', '02:00', '08:00', '')).erros[0], /início do almoço/);
  assert.match(validarHorario(h('00:00', '00:00', '08:00', '')).erros[0], /maior que 00:00/);
  assert.match(validarHorario(h('24:00', '02:00', '08:00', '12:00')).erros.join(), /entrada|jornada/);
  assert.match(validarHorario({ carga: 504, almoco: 120, entrada: 1440, inicioAlmoco: 720 }).erros[0], /entrada inválido/);
});

test('valores negativos são recusados', () => {
  assert.match(validarHorario({ carga: -10, almoco: 120, entrada: 480, inicioAlmoco: 720 }).erros[0], /maior que 00:00/);
  assert.match(validarHorario({ carga: 504, almoco: -1, entrada: 480, inicioAlmoco: 720 }).erros.join(), /negativa/);
  assert.match(validarHorario({ carga: 504, almoco: 120, entrada: -5, inicioAlmoco: 720 }).erros.join(), /entrada inválido/);
});

test('almoço fora do período de trabalho é incoerente', () => {
  // Início do almoço igual ou antes da entrada é do dia seguinte: depois do fim da jornada.
  assert.match(validarHorario(h('08:24', '02:00', '08:00', '08:00')).erros[0], /antes de 04:24 PM/);
  assert.match(validarHorario(h('08:24', '02:00', '08:00', '07:00')).erros[0], /antes de 04:24 PM/);
  // Entrada 08:00 + 8h24 = 16:24: almoço a partir de 16:24 não deixa trabalho depois dele.
  assert.match(validarHorario(h('08:24', '02:00', '08:00', '16:24')).erros[0], /antes de 04:24 PM/);
  assert.deepEqual(validarHorario(h('08:24', '02:00', '08:00', '16:23')).erros, []);
});

test('intervalo incompatível com a jornada (CLT, art. 71) bloqueia', () => {
  assert.match(validarHorario(h('08:24', '00:30', '08:00', '12:00')).erros[0], /acima de 6h exige intervalo de pelo menos 1h/);
  assert.match(validarHorario(h('08:24', '00:00', '08:00', '')).erros[0], /acima de 6h/);
  assert.match(validarHorario(h('05:00', '00:10', '08:00', '10:00')).erros[0], /acima de 4h exige intervalo de pelo menos 15min/);
  assert.deepEqual(validarHorario(h('06:00', '00:15', '08:00', '11:00')).erros, []);
  assert.deepEqual(validarHorario(h('04:00', '00:00', '08:00', '')).erros, []);
  assert.deepEqual(validarHorario(h('08:24', '03:00', '07:00', '11:00')).avisos.length, 1);
  assert.match(validarHorario(h('08:24', '03:00', '07:00', '11:00')).avisos[0], /acordo escrito/);
});

test('jornada que vira a noite: saída no dia seguinte é permitida (036); acima de 10h bloqueia', () => {
  // Entrada 12:00 PM, 10h de jornada e 2h de almoço: sai à meia-noite (dia seguinte).
  const noite = validarHorario(h('10:00', '02:00', '12:00', '16:00'));
  assert.deepEqual(noite.erros, []);
  assert.equal(noite.saida, 1440);
  assert.equal(formatHoraDoDia(noite.saida), '00:00 (+1 dia)');
  // Entrada 22:00, almoço à 01:00 (dia seguinte), saída 08:24 do dia seguinte.
  const madrugada = validarHorario(h('08:24', '02:00', '22:00', '01:00'));
  assert.deepEqual(madrugada.erros, []);
  assert.equal(madrugada.fimAlmoco, 1440 + 180);
  assert.equal(formatHoraDoDia(madrugada.saida), '08:24 (+1 dia)');
  assert.equal(inicioAlmocoNaJornada(1320, 60), 1500);
  assert.equal(inicioAlmocoNaJornada(480, 720), 720);
  // Almoço do dia seguinte depois do fim da jornada continua bloqueado.
  assert.match(validarHorario(h('08:24', '02:00', '22:00', '07:00')).erros[0], /entrada às 10:00 PM e jornada de 08:24, o início do almoço deve ser antes de 06:24 AM \(dia seguinte\)/);
  assert.match(validarHorario(h('08:24', '02:00', '14:00', '18:00')).erros.join(), /^$/);
  assert.match(validarHorario(h('10:01', '01:00', '06:00', '10:00')).erros[0], /não pode passar de 10:00/);
  const dez = validarHorario(h('10:00', '01:00', '06:00', '10:00'));
  assert.deepEqual(dez.erros, []);
  assert.deepEqual(dez.avisos, [AVISO_LIMITE_5X2]);
});

test('regras vêm da configuração, sem valores fixos no cálculo', () => {
  const regras = { ...JORNADA_REGRAS, limite5x2: 480, padrao: { carga: 480, almoco: 60, entrada: 540, inicioAlmoco: 780 } };
  assert.deepEqual(validarHorario(h('08:24', '02:00', '08:00', '12:00'), regras).avisos, [AVISO_LIMITE_5X2]);
  assert.equal(horarioEm(new Map(), 'x', '2027-01-01', regras).carga, 480);
});

test('vigência: a jornada nova só vale da data em diante e o histórico continua igual', () => {
  const index = indexarHorarios([
    { id: 'b', funcionario_id: 'ana', vigente_desde: '2027-01-16', carga_min: 504, almoco_min: 120, entrada_min: 480, inicio_almoco_min: 720 },
    { id: 'a', funcionario_id: 'ana', vigente_desde: '2026-12-16', carga_min: 480, almoco_min: 120, entrada_min: 480, inicio_almoco_min: 720 }
  ]);
  assert.equal(horarioEm(index, 'ana', '2026-12-15').padrao, true);
  assert.equal(horarioEm(index, 'ana', '2026-12-15').carga, 504);
  assert.equal(horarioEm(index, 'ana', '2026-12-16').carga, 480);
  assert.equal(horarioEm(index, 'ana', '2027-01-15').carga, 480);
  assert.equal(horarioEm(index, 'ana', '2027-01-16').carga, 504);
  assert.equal(horarioEm(index, 'ana', '2027-03-01').vigenteDesde, '2027-01-16');
  assert.equal(horarioEm(index, 'bia', '2027-03-01').padrao, true);
});

test('colunas de jornada do período: padrão, vigência própria e mudança no meio do ciclo', () => {
  const index = indexarHorarios([
    { id: 'a', funcionario_id: 'ana', vigente_desde: '2026-12-01', carga_min: 480, almoco_min: 120, entrada_min: 480, inicio_almoco_min: 720 },
    { id: 'b', funcionario_id: 'ana', vigente_desde: '2027-01-04', carga_min: 504, almoco_min: 60, entrada_min: 420, inicio_almoco_min: 720 },
    { id: 'c', funcionario_id: 'ana', vigente_desde: '2027-02-01', carga_min: 360, almoco_min: 15, entrada_min: 480, inicio_almoco_min: 600 }
  ]);
  assert.deepEqual(colunasJornada(vigenciasNoPeriodo(index, 'bia', '2026-12-16', '2027-01-15')), {
    jornada: '08:24', almoco: '02:00', entrada: '08:00', inicioAlmoco: '12:00', fimAlmoco: '14:00', saida: '18:24', vigencia: 'Padrão'
  });
  const ciclo = vigenciasNoPeriodo(index, 'ana', '2026-12-16', '2027-01-15');
  assert.deepEqual(ciclo.map(h => h.vigenteDesde), ['2026-12-01', '2027-01-04']);
  assert.deepEqual(colunasJornada(ciclo), {
    jornada: '08:00 → 08:24', almoco: '02:00 → 01:00', entrada: '08:00 → 07:00', inicioAlmoco: '12:00',
    fimAlmoco: '14:00 → 13:00', saida: '18:00 → 16:24', vigencia: 'desde 01/12/2026 → desde 04/01/2027'
  });
  assert.equal(colunasJornada(vigenciasNoPeriodo(index, 'ana', '2027-01-20', '2027-01-20')).jornada, '08:24');
  const curta = colunasJornada([{ carga: 240, almoco: 0, entrada: 480, inicioAlmoco: null, padrao: false, vigenteDesde: '2027-03-01' }]);
  assert.equal(curta.inicioAlmoco, '—');
  assert.equal(curta.saida, '12:00');
});

test('horarioAtual: a última jornada cadastrada, sem as anteriores; sem cadastro, o padrão', async () => {
  const { horarioAtual } = await import('../js/jornada-horario.js');
  const index = indexarHorarios([
    { id: '1', funcionario_id: 'ana', vigente_desde: '2026-12-01', carga_min: 504, almoco_min: 120, entrada_min: 480, inicio_almoco_min: 720 },
    { id: '2', funcionario_id: 'ana', vigente_desde: '2027-01-04', carga_min: 480, almoco_min: 60, entrada_min: 420, inicio_almoco_min: 720 }]);
  const c = colunasJornada([horarioAtual(index, 'ana')]);
  assert.equal(c.jornada, '08:00');
  assert.equal(c.entrada, '07:00');
  assert.ok(!c.jornada.includes('→'));
  assert.equal(horarioAtual(index, 'sem-cadastro').padrao, true);
});

test('12 horas: AM de 00:00 a 11:59 (12:00 AM = meia-noite), PM de 12:00 a 23:59 (12:00 PM = meio-dia)', () => {
  assert.deepEqual(para12h(0), { texto: '12:00', periodo: 'AM' });
  assert.deepEqual(para12h(480), { texto: '08:00', periodo: 'AM' });
  assert.deepEqual(para12h(720), { texto: '12:00', periodo: 'PM' });
  assert.deepEqual(para12h(1200), { texto: '08:00', periodo: 'PM' });
  assert.deepEqual(para12h(1440 + 90), { texto: '01:30', periodo: 'AM' });
  assert.equal(de12h('08:00', 'PM'), 1200);
  assert.equal(de12h('12:30', 'AM'), 30);
  assert.equal(de12h('12:00', 'PM'), 720);
  assert.equal(de12h('8:15', 'AM'), 495);
  assert.equal(de12h('13:00', 'PM'), null);
  assert.equal(de12h('00:30', 'AM'), null);
  assert.equal(formatAmPm(1110), '06:30 PM');
  for (let m = 0; m < 1440; m += 7) { const { texto, periodo } = para12h(m); assert.equal(de12h(texto, periodo), m); }
});

test('turno: dia, noite (22h às 5h, CLT art. 73) ou dia e noite', () => {
  assert.equal(turnoDoHorario(h('08:24', '02:00', '08:00', '12:00')).tipo, 'dia');
  const misto = turnoDoHorario(h('10:00', '02:00', '12:00', '16:00'));   // 12:00 PM até a meia-noite
  assert.deepEqual(misto, { noturnos: 120, tipo: 'misto' });
  assert.equal(descreverTurno(misto), 'Dia e noite (2h entre 22h e 5h)');
  // 22:00 às 05:00 com 1h de almoço à 01:00: 6h trabalhadas, todas no horário noturno.
  assert.deepEqual(turnoDoHorario(h('06:00', '01:00', '22:00', '01:00')), { noturnos: 360, tipo: 'noite' });
  assert.equal(descreverTurno(null), '—');
});

test('colunas de jornada: horários do dia seguinte com a marca (+1 dia)', () => {
  const c = colunasJornada([{ carga: 504, almoco: 120, entrada: 1320, inicioAlmoco: 60, padrao: false, vigenteDesde: '2027-01-04' }]);
  assert.equal(c.entrada, '22:00');
  assert.equal(c.inicioAlmoco, '01:00 (+1 dia)');
  assert.equal(c.fimAlmoco, '03:00 (+1 dia)');
  assert.equal(c.saida, '08:24 (+1 dia)');
});

test('tela Jornada: AM/PM na entrada e no início do almoço; turno calculado; 24 horas vira 12 horas ao sair do campo', async () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /<input id="hEntrada"[^>]*><select id="hEntradaP"[^>]*><option value="AM">AM<\/option><option value="PM">PM<\/option><\/select>/);
  assert.match(html, /<input id="hInicio"[^>]*><select id="hInicioP"[^>]*><option value="AM">AM<\/option><option value="PM">PM<\/option><\/select>/);
  assert.match(html, /<output id="hTurno" class="hours-calc"/);

  const { normalize12h, horaAmPm } = await import('../js/jornada-horario.js');
  assert.deepEqual(normalize12h('20:00', 'AM'), { texto: '08:00', periodo: 'PM' });
  assert.deepEqual(normalize12h('0030', 'PM'), { texto: '12:30', periodo: 'AM' });
  assert.deepEqual(normalize12h('7', 'PM'), { texto: '07:00', periodo: 'PM' });
  assert.equal(horaAmPm(1440), '12:00 AM (dia seguinte)');
  assert.equal(horaAmPm(1110), '06:30 PM');
});

test('migração 036: saída depois da meia-noite liberada no banco; rollback volta à regra da 021', () => {
  const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  const sql = read('sql/036_jornada_noturna.sql'), rb = read('sql/036_rollback.sql');
  assert.match(sql, /raise exception 'Aplique a 021 antes da 036'/);
  assert.match(sql, /-- 036: jornada que vira a noite/);
  assert.doesNotMatch(sql, /return 'A saída passaria da meia-noite/);
  assert.match(sql, /v_inicio := case when p_inicio_almoco <= p_entrada then p_inicio_almoco \+ v_dia else p_inicio_almoco end;/);
  assert.match(sql, /if p_carga > v_carga_max then/);
  assert.match(rb, /return 'A saída passaria da meia-noite/);
  assert.match(read('sql/admin/verificar_migracoes.sql'), /"036_jornada_noturna"/);
  assert.match(read('docs/CONFIGURACAO_SUPABASE.md'), /## Migração 036 — jornada que vira a noite/);
});
