import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.js';
import { semDiasDeFerias } from './ferias.js?v=afastamento';
import { semDiasBloqueados } from './limite-edicao.js?v=limite';

export const configured = Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY && window.supabase);
export const db = configured
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    }) : null;

function check(result) {
  if (result.error) throw result.error;
  return result.data;
}

export async function all(table, columns, query = q => q) {
  const out = [];
  for (let offset = 0; ; offset += 1000) {
    const rows = check(await query(db.from(table).select(columns)).range(offset, offset + 999));
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}

// '*' inclui editar_a_partir_de (migração 046) quando existir, sem quebrar bancos anteriores.
export const profile = async id => check(await db.from('perfis').select('*').eq('id', id).maybeSingle());
// '*' inclui municipio (migração 017) quando existir, sem quebrar bancos anteriores.
export const employees = () => all('funcionarios', '*', q => q.order('nome'));
export const journeys = (start, end) => all('jornadas', 'id,funcionario_id,data,situacao,atualizado_em',
  q => q.gte('data', start).lte('data', end).order('data').order('id'));
export const allJourneys = () => all('jornadas', 'id,funcionario_id,data,situacao', q => q.order('data').order('id'));
export const saveEmployee = payload => db.rpc('salvar_funcionario', payload).then(check);
export const saveJourney = payload => db.rpc('salvar_jornada', payload).then(check);
export const companySettings = async () => check(await db.rpc('configuracao_do_setor'));
// Migração 017: regime de DSR, meta de dezembro e feriados da empresa (somente leitura na tela).
export const scheduleConfig = async () => check(await db.from('config_escala').select('regras,feriados').eq('id', 1).maybeSingle());
// Dias de férias (migração 026) com Trabalho ou DSR e dias antes da data do login (046) saem do lote antes de
// enviar: o banco recusaria o lote inteiro. bloqueados = quantos ficaram de fora pela data.
export async function saveScheduleBatch(items, overwrite = false) {
  const { itens: liberados, bloqueados } = semDiasBloqueados(items);
  const { itens, ignorados } = semDiasDeFerias(liberados);
  if (!itens.length) return { inseridos: 0, alterados: 0, mantidos: 0, ferias: ignorados.length, bloqueados };
  const out = check(await db.rpc('salvar_escala_lote', { p_itens: itens, p_sobrescrever: overwrite }));
  return { ...out, ferias: ignorados.length, bloqueados };
}
export const importEmployees = items => db.rpc('importar_funcionarios', { p_itens: items }).then(check);
// Migração 018: gestores (nome e situação) e vínculo funcionário → gestor.
export const managers = async () => check(await db.from('gestores').select('id,nome,ativo').order('nome'));
export const setManager = (employeeId, managerId) =>
  db.rpc('definir_gestor', { p_funcionario: employeeId, p_gestor: managerId }).then(check);
// Migração 021: jornada de horário por funcionário, com vigência (minutos inteiros).
// Migração 037: horarios_dia (horário diferente em alguns dias da semana). Sem a 037, a coluna não existe e a leitura
// repete sem ela (todos os dias com o horário principal).
const HOURS_COLUMNS = 'id,funcionario_id,vigente_desde,carga_min,almoco_min,entrada_min,inicio_almoco_min,atualizado_em';
const hoursQuery = q => q.order('funcionario_id').order('vigente_desde').order('id');
export const workHours = () => all('horarios_jornada', HOURS_COLUMNS + ',horarios_dia', hoursQuery)
  .catch(error => { if (error?.code === '42703' || /horarios_dia/.test(error?.message || '')) return all('horarios_jornada', HOURS_COLUMNS, hoursQuery); throw error; });
export const saveWorkHours = payload => db.rpc('salvar_horario_jornada', payload).then(check);
export const removeWorkHours = id => db.rpc('remover_horario_jornada', { p_id: id }).then(check);
// Migração 023: padrão de escala (dias da semana de trabalho) por funcionário.
export const schedulePatterns = () => all('padroes_escala', 'funcionario_id,dias,atualizado_em', q => q.order('funcionario_id'));
export const saveSchedulePattern = (ids, dias) => db.rpc('salvar_padrao_escala', { p_funcionarios: ids, p_dias: dias }).then(check);
// Migração 026: férias (início e volta ao trabalho). Gravar apaga os lançamentos dos dias de férias.
// Migração 040: coluna tipo ('ferias' ou 'doenca', afastamento por doença). Sem a 040 a coluna não existe: lê só as
// férias e marca a lista com comTipo = false (o botão Afastamento fica escondido).
const VACATION_COLUMNS = 'id,funcionario_id,inicio,retorno,atualizado_em', vacationQuery = q => q.order('inicio').order('id');
export const vacations = () => all('ferias', VACATION_COLUMNS + ',tipo', vacationQuery).then(rows => Object.assign(rows, { comTipo: true }))
  .catch(error => {
    if (error?.code === '42703' || /tipo/.test(error?.message || '')) return all('ferias', VACATION_COLUMNS, vacationQuery).then(rows => Object.assign(rows, { comTipo: false }));
    throw error;
  });
export const saveVacation = (employeeId, start, back) => db.rpc('salvar_ferias', { p_funcionario: employeeId, p_inicio: start, p_retorno: back }).then(check);
// Afastamento por doença (040): primeiro e último dia. Exclui com removeVacation, como as férias.
export const saveSickLeave = (employeeId, start, end) => db.rpc('salvar_afastamento', { p_funcionario: employeeId, p_inicio: start, p_fim: end }).then(check);
export const removeVacation = id => db.rpc('remover_ferias', { p_id: id }).then(check);
// Migração 027: regime de DSR de cada funcionário por ciclo, escolhido em "Gerar escala" ('semanal' | 'compensatorio').
export const dsrRegimes = () => all('regime_dsr_funcionario', 'funcionario_id,ciclo_inicio,regime', q => q.order('ciclo_inicio').order('funcionario_id'));
export const setDsrRegime = (employeeIds, cycleStart, regime) =>
  db.rpc('definir_regime_dsr', { p_funcionarios: employeeIds, p_ciclo: cycleStart, p_regime: regime }).then(check);
// Setor do login (perfil_equipes; RLS mostra só as linhas do próprio usuário).
export const mySectors = async () => check(await db.from('perfil_equipes').select('equipe')).map(row => row.equipe);
export const importRows = rows => db.rpc('importar_csv', { p_linhas: rows }).then(check);
export const migrateLocal = (origin, emps, rec) => db.rpc('migrar_local', {
  p_origem: origin, p_funcionarios: emps, p_jornadas: rec
}).then(check);
