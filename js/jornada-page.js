// Tela Jornada: configura a jornada de horário de um ou vários funcionários (migração 021).
// Cálculo e validação ficam em jornada-horario.js; aqui só a interface.
import { JORNADA_REGRAS, AVISO_LIMITE_5X2, parseHHMM, formatHHMM, horarioPadrao, validarHorario, horarioEm,
  para12h, de12h, inicioAlmocoNaJornada, turnoDoHorario, descreverTurno, normalizeHHMM, normalize12h, horaAmPm,
  DIAS_SEMANA, ORDEM_SEMANA, gruposPorDia, paraHorariosDia, validarHorariosDia, descreverHorariosDia, cargaMaximaDaSemana } from './jornada-horario.js?v=jornada-dia';
export { normalizeHHMM };
import { saveWorkHours, removeWorkHours } from './data.js?v=limite';
import { diaBloqueado, limiteEdicao, dataBR } from './limite-edicao.js?v=limite';
import { createNameMultiFilters } from './filtros-funcionarios.js?v=modalidades';

const $ = s => document.querySelector(s);
const pad = n => String(n).padStart(2, '0');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const todayKey = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const br = k => k ? k.slice(8, 10) + '/' + k.slice(5, 7) + '/' + k.slice(0, 4) : '';
// Gravam: login geral (todos), administrador (próprio setor) e gestor (seus funcionários). Os demais simulam.
export const canEditHours = role => ['geral', 'administrador', 'gestor'].includes(role);
// Durações em HH:mm; horários do dia (entrada e início do almoço) em 12 horas, com AM (manhã) ou PM (tarde e noite) ao lado.
const FIELDS = [['carga', '#hCarga'], ['almoco', '#hAlmoco'], ['entrada', '#hEntrada', '#hEntradaP'], ['inicioAlmoco', '#hInicio', '#hInicioP']];

export function initHoursPage({ state, refresh, toast, explain }) {
  const selected = new Set();
  let busy = false, loadedFor = null;
  // Horários diferentes em alguns dias da semana (037): grupos com os dias marcados e os campos como texto.
  let grupos = [];
  const grupoDeHorario = g => {
    const e = para12h(g.entrada), i = para12h(g.inicioAlmoco);
    return { dias: [...g.dias], carga: formatHHMM(g.carga), almoco: formatHHMM(g.almoco), entrada: e.texto, entradaP: e.periodo,
      inicio: g.almoco > 0 ? i.texto : '', inicioP: g.almoco > 0 ? i.periodo : 'PM' };
  };
  const lerGrupo = g => ({ dias: [...g.dias], carga: parseHHMM(normalizeHHMM(g.carga)), almoco: parseHHMM(normalizeHHMM(g.almoco)),
    entrada: de12h(normalize12h(g.entrada, g.entradaP).texto, normalize12h(g.entrada, g.entradaP).periodo),
    inicioAlmoco: de12h(normalize12h(g.inicio, g.inicioP).texto, normalize12h(g.inicio, g.inicioP).periodo) });
  const ampm = (f, v) => '<select data-gf="' + f + '" aria-label="AM (manhã) ou PM (tarde e noite)"><option value="AM"' + (v === 'AM' ? ' selected' : '') + '>AM</option><option value="PM"' + (v === 'PM' ? ' selected' : '') + '>PM</option></select>';
  const campo = (f, v, label) => '<div><label>' + label + '</label><input data-gf="' + f + '" value="' + esc(v) + '" inputmode="numeric" maxlength="5" placeholder="HH:mm" autocomplete="off"></div>';
  function renderGrupos() {
    $('#hDiasList').innerHTML = grupos.map((g, i) => '<fieldset class="hours-day-group" data-g="' + i + '"><legend>Horário diferente ' + (i + 1) + '</legend>'
      + '<div class="hours-day-chips" role="group" aria-label="Dias da semana com este horário">' + ORDEM_SEMANA.map(d => '<label class="hours-chip"><input type="checkbox" data-gd="' + d + '"' + (g.dias.includes(d) ? ' checked' : '') + '><span>' + DIAS_SEMANA[d] + '</span></label>').join('') + '</div>'
      + '<div class="form-grid hours-grid">' + campo('carga', g.carga, 'Jornada diária') + campo('almoco', g.almoco, 'Duração do almoço')
      + '<div><label>Entrada</label><div class="hours-time"><input data-gf="entrada" value="' + esc(g.entrada) + '" inputmode="numeric" maxlength="5" placeholder="HH:mm" autocomplete="off">' + ampm('entradaP', g.entradaP) + '</div></div>'
      + '<div><label>Início do almoço</label><div class="hours-time"><input data-gf="inicio" value="' + esc(g.inicio) + '" inputmode="numeric" maxlength="5" placeholder="HH:mm" autocomplete="off">' + ampm('inicioP', g.inicioP) + '</div></div></div>'
      + '<div class="hours-day-foot"><p class="hours-day-calc" data-gcalc="' + i + '"></p><button type="button" class="clear hours-day-rm" data-grm="' + i + '">Remover</button></div></fieldset>').join('');
    $('#hDiasAdd').textContent = grupos.length ? '+ Outro horário diferente' : '+ Horário diferente em alguns dias';
    $('#hDiasAdd').hidden = grupos.reduce((n, g) => n + g.dias.length, 0) >= 7;
  }
  // Saída, almoço e turno de cada grupo; os dias já usados num grupo ficam desmarcáveis só nele.
  function updateGrupos() {
    const usados = new Map();
    grupos.forEach((g, i) => g.dias.forEach(d => usados.set(d, i)));
    grupos.forEach((g, i) => {
      const box = document.querySelector('[data-g="' + i + '"]'); if (!box) return;
      box.querySelectorAll('[data-gd]').forEach(c => { const d = Number(c.dataset.gd); c.disabled = usados.has(d) && usados.get(d) !== i; });
      const h = lerGrupo(g), r = validarHorario(h), turno = r.erros.length ? null : turnoDoHorario(h);
      box.querySelector('[data-gf="inicio"]').disabled = box.querySelector('[data-gf="inicioP"]').disabled = h.almoco === 0;
      box.querySelector('[data-gcalc]').textContent = r.erros.length ? '' : (h.almoco > 0 ? 'Almoço ' + horaAmPm(inicioAlmocoNaJornada(h.entrada, h.inicioAlmoco)) + ' – ' + horaAmPm(r.fimAlmoco) + ' · ' : 'Sem almoço · ')
        + 'Saída ' + horaAmPm(r.saida) + ' · Turno: ' + descreverTurno(turno);
    });
  }

  const readField = (id, pid) => {
    if (!pid) return parseHHMM(normalizeHHMM($(id).value));
    const { texto, periodo } = normalize12h($(id).value, $(pid).value);
    return de12h(texto, periodo);
  };
  const readForm = () => Object.fromEntries(FIELDS.map(([name, id, pid]) => [name, readField(id, pid)]));
  const fillForm = h => {
    grupos = gruposPorDia(h.porDia).map(grupoDeHorario);
    renderGrupos();
    for (const [name, id, pid] of FIELDS) {
      if (!pid) { $(id).value = Number.isInteger(h[name]) ? formatHHMM(h[name]) : ''; continue; }
      const { texto, periodo } = para12h(h[name]);
      $(id).value = texto; $(pid).value = periodo;
    }
    update();
  };
  const activeEmps = () => state().emps.filter(e => e.ativo);
  // Filtros: nome (ou matrícula) e função, setor, cidade e gestor de marcar 1 ou mais, que se ajustam entre si (filtros-funcionarios.js).
  const filters = createNameMultiFilters({ name: '#hSearch', role: '#hRole', sector: '#hSector', city: '#hCity', manager: '#hManager' }, () => renderList());
  const shownEmps = () => filters.apply(activeEmps());

  function update() {
    const { role, hoursInstalled } = state(), h = readForm(), result = validarHorario(h);
    const ok = !result.erros.length, dias = grupos.map(lerGrupo), porDia = validarHorariosDia(dias);
    updateGrupos();
    $('#hFim').value = ok && Number.isInteger(result.fimAlmoco) ? horaAmPm(result.fimAlmoco) : '—';
    $('#hSaida').value = ok && Number.isInteger(result.saida) ? horaAmPm(result.saida) : '—';
    const turno = ok ? turnoDoHorario(h) : null;
    $('#hTurno').value = descreverTurno(turno);
    $('#hTurno').classList.toggle('noite', Boolean(turno) && turno.tipo !== 'dia');
    $('#hInicio').disabled = $('#hInicioP').disabled = h.almoco === 0;
    const desde = $('#hDesde').value, past = desde && desde < todayKey();
    const errors = [...result.erros, ...porDia.erros, ...(past ? ['A vigência não pode começar antes de hoje: a jornada dos dias passados é preservada.'] : []),
      ...(!past && diaBloqueado(desde) ? ['Seu login altera só a partir de ' + dataBR(limiteEdicao()) + ': a vigência precisa começar nessa data ou depois.'] : [])];
    $('#hMsgs').innerHTML = errors.map(m => '<p class="hours-msg erro" role="alert">⛔ ' + esc(m) + '</p>').join('') +
      [...result.avisos, ...porDia.avisos].map(m => '<p class="hours-msg aviso">⚠ ' + esc(m) + '</p>').join('');
    const editable = canEditHours(role) && hoursInstalled;
    $('#hSave').hidden = !canEditHours(role);
    $('#hSave').disabled = busy || !editable || !selected.size || errors.length > 0 || !desde;
    $('#hTarget').textContent = !canEditHours(role) ? 'Simulação: seu perfil consulta a jornada. Gravam gestor, administrador e login geral.'
      : !selected.size ? 'Selecione na lista quem recebe esta jornada.'
      : selected.size === 1 ? 'Aplicar a ' + (state().emps.find(e => e.id === [...selected][0])?.name || '1 funcionário')
      : 'Aplicar a ' + selected.size + ' funcionários selecionados';
    return { h, result, errors, dias };
  }

  function renderNotice() {
    const { hoursInstalled } = state();
    $('#hoursNotice').innerHTML = hoursInstalled ? '' : '<div class="hours-notice" role="status"><strong>Migração 021 pendente.</strong> A jornada de horário ainda não está no banco: a simulação funciona, mas salvar fica indisponível. Até lá, a Tabela usa o padrão ' + formatHHMM(JORNADA_REGRAS.padrao.carga) + ' para todos.</div>';
  }

  // Linha embaixo do funcionário com os dias de horário diferente (037).
  const diasRow = (h, span) => h.porDia ? '<tr class="hours-dias-row"><td colspan="' + span + '">' + descreverHorariosDia(h, m => horaAmPm(m, ' (+1)')).map(esc).join('<br>') + '</td></tr>' : '';
  function cellsFor(h) {
    const saida = h.entrada + h.carga + h.almoco, inicio = inicioAlmocoNaJornada(h.entrada, h.inicioAlmoco), turno = turnoDoHorario(h);
    return '<td class="jr">' + formatHHMM(h.carga) + '</td><td>' + formatHHMM(h.almoco) + '</td><td>' + horaAmPm(h.entrada) + '</td><td>' +
      (h.almoco ? horaAmPm(inicio, ' (+1)') + '–' + horaAmPm(inicio + h.almoco, ' (+1)') : '—') + '</td><td>' + horaAmPm(saida, ' (+1)') +
      '</td><td>' + (turno ? '<span class="hours-turno ' + turno.tipo + '" title="' + esc(descreverTurno(turno)) + '">' + (turno.tipo === 'dia' ? 'Dia' : turno.tipo === 'noite' ? 'Noite' : 'Dia/noite') + '</span>' : '—') + '</td>';
  }

  function renderList() {
    const { role, hours } = state(), today = todayKey(), edit = canEditHours(role);
    const pool = activeEmps();
    filters.fill(pool);
    const shown = shownEmps();
    for (const id of [...selected]) if (!pool.some(e => e.id === id)) selected.delete(id);
    $('#hoursCount').textContent = pool.length + ' funcionário' + (pool.length === 1 ? '' : 's') + ' ativo' + (pool.length === 1 ? '' : 's');
    $('#hAllWrap').hidden = !edit;
    $('#hAll').checked = shown.length > 0 && shown.every(e => selected.has(e.id));
    $('#hSelCount').textContent = edit && selected.size ? selected.size + ' selecionado' + (selected.size === 1 ? '' : 's') : '';
    const rows = shown.map(e => {
      const h = horarioEm(hours, e.id, today), next = (hours?.get(e.id) || []).find(x => x.vigenteDesde > today);
      const tag = h.padrao ? '<span class="hours-tag">Padrão</span>' : '<small>desde ' + br(h.vigenteDesde) + '</small>';
      const future = next ? '<small class="hours-next">→ ' + formatHHMM(next.carga) + ' a partir de ' + br(next.vigenteDesde) + '</small>' : '';
      const span = (edit ? 1 : 0) + 8;
      return '<tr class="' + (selected.has(e.id) ? 'sel' : '') + (h.porDia ? ' has-dias' : '') + (cargaMaximaDaSemana(h) > JORNADA_REGRAS.limite5x2 ? ' over' : '') + '">' +
        (edit ? '<td class="ck"><input type="checkbox" data-hsel="' + esc(e.id) + '"' + (selected.has(e.id) ? ' checked' : '') + ' aria-label="Selecionar ' + esc(e.name) + '"></td>' : '') +
        '<th scope="row"><button type="button" class="link" data-hopen="' + esc(e.id) + '">' + esc(e.name) + '</button><small>' + esc([e.role, e.equipe, e.gestor && 'Gestor: ' + e.gestor].filter(Boolean).join(' · ')) + '</small></th>' +
        cellsFor(h) + '<td class="vig">' + tag + future + '</td></tr>' + diasRow(h, span);
    }).join('');
    $('#hList').innerHTML = shown.length ? '<table class="hours-table"><thead><tr>' + (edit ? '<th class="ck" scope="col"><span class="sr-only">Selecionar</span></th>' : '') +
      '<th scope="col">Funcionário</th><th scope="col">Jornada</th><th scope="col">Almoço</th><th scope="col">Entrada</th><th scope="col">Intervalo</th><th scope="col" title="(+1) = dia seguinte">Saída</th><th scope="col">Turno</th><th scope="col">Vigência</th></tr></thead><tbody>' + rows + '</tbody></table>'
      : '<div class="empty">' + (pool.length ? 'Ninguém encontrado com estes filtros.' : 'Nenhum funcionário ativo.') + '</div>';
  }

  function renderHistory() {
    const { role, hours, hoursInstalled } = state(), today = todayKey();
    const id = selected.size === 1 ? [...selected][0] : loadedFor;
    const e = id && state().emps.find(x => x.id === id);
    if (!e) { $('#hHistory').innerHTML = ''; return; }
    const list = [...(hours?.get(id) || [])].reverse();
    const canCancel = canEditHours(role) && hoursInstalled;
    $('#hHistory').innerHTML = '<h4>Vigências de ' + esc(e.name) + '</h4>' + (list.length
      ? '<table class="hours-table history"><thead><tr><th scope="col">A partir de</th><th scope="col">Jornada</th><th scope="col">Almoço</th><th scope="col">Entrada</th><th scope="col">Intervalo</th><th scope="col" title="(+1) = dia seguinte">Saída</th><th scope="col">Turno</th><th scope="col"></th></tr></thead><tbody>' +
        list.map(h => '<tr' + (h.porDia ? ' class="has-dias"' : '') + '><th scope="row">' + br(h.vigenteDesde) + '</th>' + cellsFor(h) + '<td>' + (h.vigenteDesde > today && canCancel && !diaBloqueado(h.vigenteDesde) ? '<button type="button" class="clear" data-hcancel="' + esc(h.id) + '">Cancelar</button>' : h.vigenteDesde > today ? 'Futura' : '') + '</td></tr>' + diasRow(h, 8)).join('') + '</tbody></table>'
      : '<p class="hours-empty">Sem jornada própria: vale o padrão de ' + formatHHMM(JORNADA_REGRAS.padrao.carga) + ' com ' + formatHHMM(JORNADA_REGRAS.padrao.almoco) + ' de almoço.</p>') +
      '<p class="hours-hint">Uma nova jornada vale a partir da data escolhida. Os dias anteriores mantêm a jornada da época.</p>';
  }

  // Ao escolher uma pessoa, o formulário mostra a jornada dela (a próxima vigência, se houver uma agendada).
  function loadEmployee(id) {
    const { hours } = state(), today = todayKey();
    const next = (hours?.get(id) || []).find(x => x.vigenteDesde > today);
    const h = next || horarioEm(hours, id, today);
    loadedFor = id;
    fillForm(h);
    $('#hDesde').value = next ? next.vigenteDesde : diaBloqueado(today) ? limiteEdicao() : today;
    update();
  }

  function render() {
    $('#hDesde').min = todayKey();
    if (!$('#hDesde').value) $('#hDesde').value = todayKey();
    renderNotice(); renderList(); renderHistory(); update();
  }

  $('#hList').addEventListener('change', ev => {
    const box = ev.target.closest('[data-hsel]'); if (!box) return;
    if (box.checked) selected.add(box.dataset.hsel); else selected.delete(box.dataset.hsel);
    if (selected.size === 1) loadEmployee([...selected][0]);
    renderList(); renderHistory(); update();
  });
  $('#hList').addEventListener('click', ev => {
    const b = ev.target.closest('[data-hopen]'); if (!b) return;
    if (canEditHours(state().role)) { selected.clear(); selected.add(b.dataset.hopen); }
    loadEmployee(b.dataset.hopen);
    renderList(); renderHistory();
    $('#hoursFormPanel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
  $('#hAll').addEventListener('change', () => {
    for (const e of shownEmps()) if ($('#hAll').checked) selected.add(e.id); else selected.delete(e.id);
    renderList(); renderHistory(); update();
  });
  for (const [, id, pid] of FIELDS) {
    $(id).addEventListener('input', update);
    $(id).addEventListener('blur', () => {
      if (!pid) $(id).value = normalizeHHMM($(id).value);
      else { const n = normalize12h($(id).value, $(pid).value); $(id).value = n.texto; $(pid).value = n.periodo; }
      update();
    });
    if (pid) $(pid).addEventListener('change', update);
  }
  $('#hDesde').addEventListener('input', update);
  // Horários diferentes: adicionar, remover, marcar dias e digitar (o texto fica no grupo; ao sair do campo, normaliza).
  $('#hDiasAdd').onclick = () => {
    const base = readForm(), livres = ORDEM_SEMANA.filter(d => !grupos.some(g => g.dias.includes(d)));
    const g = grupoDeHorario({ dias: livres.includes(6) ? [6] : [], carga: base.carga ?? 0, almoco: base.almoco ?? 0, entrada: base.entrada ?? 480, inicioAlmoco: base.inicioAlmoco });
    grupos.push(g); renderGrupos(); update();
  };
  $('#hDiasList').addEventListener('click', ev => {
    const b = ev.target.closest('[data-grm]'); if (!b) return;
    grupos.splice(Number(b.dataset.grm), 1); renderGrupos(); update();
  });
  const grupoDo = el => grupos[Number(el.closest('[data-g]')?.dataset.g)];
  $('#hDiasList').addEventListener('change', ev => {
    const g = grupoDo(ev.target); if (!g) return;
    if (ev.target.dataset.gd !== undefined) {
      const d = Number(ev.target.dataset.gd);
      g.dias = ev.target.checked ? [...new Set([...g.dias, d])] : g.dias.filter(x => x !== d);
      $('#hDiasAdd').hidden = grupos.reduce((n, x) => n + x.dias.length, 0) >= 7;
    } else if (ev.target.dataset.gf) g[ev.target.dataset.gf] = ev.target.value;
    update();
  });
  $('#hDiasList').addEventListener('input', ev => { const g = grupoDo(ev.target); if (g && ev.target.dataset.gf) { g[ev.target.dataset.gf] = ev.target.value; update(); } });
  $('#hDiasList').addEventListener('focusout', ev => {
    const g = grupoDo(ev.target), f = ev.target.dataset?.gf; if (!g || !f || ev.target.tagName !== 'INPUT') return;
    if (f === 'entrada' || f === 'inicio') {
      const n = normalize12h(ev.target.value, g[f + 'P']); g[f] = ev.target.value = n.texto; g[f + 'P'] = n.periodo;
      const sel = ev.target.parentElement.querySelector('select'); if (sel) sel.value = n.periodo;
    } else g[f] = ev.target.value = normalizeHHMM(ev.target.value);
    update();
  });
  $('#hDefault').onclick = () => fillForm(horarioPadrao());   // o padrão não tem dias diferentes
  $('#hHistory').addEventListener('click', async ev => {
    const b = ev.target.closest('[data-hcancel]'); if (!b || busy) return;
    if (!confirm('Cancelar esta jornada agendada? A jornada atual continua valendo.')) return;
    busy = true;
    try { await removeWorkHours(b.dataset.hcancel); await refresh(); toast('Jornada agendada cancelada.', true); }
    catch (error) { toast(explain(error)); }
    finally { busy = false; update(); }
  });
  $('#hSave').onclick = async () => {
    const { h, result, errors, dias } = update();
    if (errors.length || !selected.size || busy) return;
    const ids = [...selected], desde = $('#hDesde').value;
    if (ids.length > 1 && !confirm('Aplicar a jornada de ' + formatHHMM(h.carga) + ' (entrada ' + horaAmPm(h.entrada) + ', saída ' + horaAmPm(result.saida) + ') a ' + ids.length + ' funcionários a partir de ' + br(desde) + '?')) return;
    busy = true; update();
    // Sem dias diferentes, o parâmetro não vai (funciona com ou sem a 037; com a 037, apaga os dias diferentes antigos).
    const porDia = paraHorariosDia(dias);
    try {
      await saveWorkHours({ p_funcionarios: ids, p_vigente_desde: desde, p_carga: h.carga, p_almoco: h.almoco,
        p_entrada: h.entrada, p_inicio_almoco: h.almoco > 0 ? h.inicioAlmoco : null, ...(porDia ? { p_horarios_dia: porDia } : {}) });
      await refresh();
      const saved = 'Jornada salva para ' + (ids.length === 1 ? '1 funcionário' : ids.length + ' funcionários') + '.';
      if (result.avisos.includes(AVISO_LIMITE_5X2)) toast(saved + ' ' + AVISO_LIMITE_5X2);
      else toast(saved, true);
    } catch (error) {
      if (porDia && (error?.code === 'PGRST202' || /horarios_dia/.test(error?.message || ''))) toast('Para salvar horário diferente em alguns dias, aplique no Supabase a migração sql/037_jornada_por_dia.sql.');
      else toast(explain(error));
    }
    finally { busy = false; update(); }
  };

  const padrao = horarioPadrao();
  $('#hDefault').textContent = 'Restaurar padrão (' + formatHHMM(padrao.carga) + ' · ' + formatHHMM(padrao.almoco) + ')';
  $('#hRule').textContent = 'Entrada e início do almoço em 12 horas: AM = manhã (12:00 AM é meia-noite), PM = tarde e noite (12:00 PM é meio-dia). Saída = entrada + jornada + almoço; pode passar da meia-noite (dia seguinte, "+1"). Turno noite = trabalho entre 22h e 5h (CLT, art. 73). O almoço não conta como hora trabalhada. Na escala 5×2, o limite diário padrão é ' + formatHHMM(JORNADA_REGRAS.limite5x2) + '; acima dele a jornada é salva com aviso.';
  fillForm(padrao);
  return { show: render, refreshData: render };
}
