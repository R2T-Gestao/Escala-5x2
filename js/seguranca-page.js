// Página Segurança e Auditoria (migração 044): só o login geral. O banco recusa os outros perfis em todas as funções
// seg_*; o site só esconde o botão. Só consulta, menos "Encerrar sessão". A auditoria não pode ser alterada.
//
// Sem dependência do navegador na importação: os testes usam as funções de formatação abaixo.

export const canSeeSecurity = role => role === 'geral';

const pad = n => String(n).padStart(2, '0');
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const dataISO = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());

// Data e hora no horário de Brasília, como no restante do sistema.
export function dataHora(valor, { segundos = false } = {}) {
  if (!valor) return '';
  const d = new Date(valor);
  if (Number.isNaN(+d)) return '';
  return d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', ...(segundos ? { second: '2-digit' } : {}) }).replace(',', '');
}

export function duracao(inicio, fim) {
  const ms = new Date(fim) - new Date(inicio);
  if (!(ms >= 0)) return '';
  const min = Math.floor(ms / 60000);
  return min < 60 ? min + ' min' : Math.floor(min / 60) + 'h' + pad(min % 60);
}

export const TABELAS = {
  funcionarios: 'Funcionários', jornadas: 'Escala (lançamentos)', ferias: 'Férias e afastamentos', horarios_jornada: 'Horários de jornada',
  padroes_escala: 'Padrão de escala', regime_dsr_funcionario: 'Regime de DSR', gestores: 'Gestores', gestores_compartilhados: 'Gestores compartilhados',
  perfis: 'Perfis de acesso', perfil_equipes: 'Setores do perfil', logins_consulta_gestor: 'Gestor consulta', acessos_sessoes: 'Sessões do site',
};
export const OPERACOES = { INSERT: 'Inclusão', UPDATE: 'Alteração', DELETE: 'Exclusão', SCRIPT: 'Script SQL', ENCERRAR_SESSAO: 'Sessão encerrada' };
export const EVENTOS = {
  login: 'Entrou', logout: 'Saiu (botão Sair)', pagina: 'Abriu a página', exportacao: 'Exportou planilha', inatividade: 'Saída por inatividade',
  expirada: 'Sessão passou do tempo máximo', sem_perfil: 'Barrado: sem perfil ativo', encerrada_admin: 'Sessão encerrada pelo login geral',
};
export const PAGINAS = { schedule: 'Escalas', generator: 'Gerar escala', employees: 'Funcionários', hours: 'Jornada', pattern: 'Padrão', security: 'Segurança' };
export const MOTIVOS = {
  logout: 'Botão Sair', inatividade: 'Inatividade (saída automática)', expirada: 'Tempo máximo da sessão',
  encerrada_admin: 'Encerrada pelo login geral', sem_perfil: 'Conta sem perfil ativo ou bloqueada',
};
export const nomeTabela = t => TABELAS[t] || (String(t || '').startsWith('admin:') ? 'Script ' + String(t).slice(6) : t || '');
export const comoSaiu = s => MOTIVOS[s.motivo_fim]
  || (Date.now() - new Date(s.ultima_atividade) < 15 * 60000 ? 'Ainda no site' : 'Sem saída registrada (fechou o navegador)');

// Campos técnicos que não interessam no resumo de uma alteração.
const TECNICOS = new Set(['id', 'criado_em', 'atualizado_em', 'criado_por', 'atualizado_por', 'empresa_id', 'usuario_id']);
const SITUACOES = { trabalho: 'T', folga: 'D', feriado: 'FE', folga_feriado: 'FC' };
const valorCurto = v => {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'sim' : 'não';
  if (typeof v === 'object') return JSON.stringify(v).slice(0, 60);
  return String(v).slice(0, 60);
};

// Resumo legível de uma linha da auditoria: o que mudou (alteração) ou os dados principais (inclusão e exclusão).
export function resumoAlteracao({ operacao, tabela, valores_anteriores: antes, valores_novos: depois }) {
  if (tabela === 'jornadas') {
    const v = depois || antes || {};
    const sit = x => SITUACOES[x?.situacao] || x?.situacao || '—';
    const dia = v.data ? v.data.split('-').reverse().join('/') : '';
    if (operacao === 'UPDATE') return dia + ': ' + sit(antes) + ' → ' + sit(depois);
    return dia + ': ' + (operacao === 'DELETE' ? 'removido ' + sit(antes) : sit(depois));
  }
  if (operacao === 'UPDATE' && antes && depois) {
    const mudou = Object.keys({ ...antes, ...depois })
      .filter(k => !TECNICOS.has(k) && JSON.stringify(antes[k]) !== JSON.stringify(depois[k]))
      .map(k => k + ': ' + valorCurto(antes[k]) + ' → ' + valorCurto(depois[k]));
    return mudou.length ? mudou.join(' · ').slice(0, 400) : 'sem mudança visível';
  }
  const v = depois || antes;
  if (!v) return '';
  const principais = ['nome', 'email', 'perfil', 'motivo_fim', 'matricula', 'cargo', 'inicio', 'fim', 'dias', 'ativo']
    .filter(k => k in v).map(k => k + ': ' + valorCurto(v[k]));
  return (principais.length ? principais : Object.keys(v).filter(k => !TECNICOS.has(k)).slice(0, 4).map(k => k + ': ' + valorCurto(v[k])))
    .join(' · ').slice(0, 400);
}

// Colunas e linhas de cada aba: as mesmas na tela e na planilha.
export const ABAS = {
  online: {
    titulo: 'Usuários online',
    colunas: [['Situação', 10], ['E-mail', 32], ['Perfil', 16], ['Entrou', 17], ['Última atividade', 17], ['Tempo no site', 12], ['IP', 16], ['Navegador e aparelho', 36]],
    linhas: rows => rows.map(r => [r.situacao, r.email || '', (r.perfil || 'sem perfil') + (r.bloqueado ? ' (bloqueado)' : ''), dataHora(r.inicio),
      dataHora(r.ultima_atividade), duracao(r.inicio, r.ultima_atividade), r.ip || '', [r.navegador, r.sistema, r.dispositivo].filter(Boolean).join(' · ')]),
  },
  sessoes: {
    titulo: 'Histórico de acessos',
    colunas: [['E-mail', 32], ['Perfil', 16], ['Entrou', 17], ['Saiu ou última atividade', 20], ['Duração', 10], ['Como saiu', 30], ['Páginas', 9],
      ['Exportações', 11], ['IP', 16], ['Navegador e aparelho', 36]],
    linhas: rows => rows.map(r => [r.email || '', r.perfil || 'sem perfil', dataHora(r.inicio), dataHora(r.fim || r.ultima_atividade),
      duracao(r.inicio, r.fim || r.ultima_atividade), comoSaiu(r), Number(r.paginas) || 0, Number(r.exportacoes) || 0, r.ip || '',
      [r.navegador, r.sistema, r.dispositivo].filter(Boolean).join(' · ')]),
  },
  eventos: {
    titulo: 'Eventos de acesso',
    colunas: [['Quando', 20], ['E-mail', 32], ['Evento', 30], ['Detalhe', 36]],
    linhas: rows => rows.map(r => [dataHora(r.criado_em, { segundos: true }), r.email || '', EVENTOS[r.tipo] || r.tipo,
      r.tipo === 'pagina' ? PAGINAS[r.detalhe] || r.detalhe || '' : r.detalhe || '']),
  },
  tentativas: {
    titulo: 'Tentativas de login com erro',
    colunas: [['E-mail digitado', 32], ['IP', 16], ['Tentativas', 11], ['Primeira', 17], ['Última', 17], ['E-mail existe', 13]],
    linhas: rows => rows.map(r => [r.email || '(vazio)', r.ip || '', Number(r.tentativas) || 0, dataHora(r.primeira), dataHora(r.ultima),
      r.email_existe ? 'Sim' : 'Não']),
  },
  auditoria: {
    titulo: 'Auditoria de alterações',
    colunas: [['Quando', 20], ['Quem alterou', 30], ['Operação', 14], ['Onde', 22], ['Referente a', 30], ['O que mudou', 60], ['Registro', 38]],
    linhas: rows => rows.map(r => [dataHora(r.criado_em, { segundos: true }), r.email || '', OPERACOES[r.operacao] || r.operacao, nomeTabela(r.tabela),
      r.referente || '', resumoAlteracao(r), r.registro_id || '']),
  },
};

export const semMigracao044 = error => ['PGRST202', '42883'].includes(error?.code) || /could not find the function public\.seg_/i.test(String(error?.message || ''));

export function initSecurityPage({ rpc, toast, explain, download, onExport, sessaoAtual = () => null, stamp = () => '' }) {
  const $ = s => document.querySelector(s);
  let aba = 'online', linhas = [], busy = false;
  const hoje = new Date();
  $('#segAte').value = dataISO(hoje);
  $('#segDe').value = dataISO(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 6));
  $('#segTabela').innerHTML = '<option value="">Todas</option>' + Object.entries(TABELAS).map(([k, v]) => '<option value="' + esc(k) + '">' + esc(v) + '</option>').join('');
  $('#segOperacao').innerHTML = '<option value="">Todas</option>' + Object.entries(OPERACOES).map(([k, v]) => '<option value="' + esc(k) + '">' + esc(v) + '</option>').join('');
  $('#segTipo').innerHTML = '<option value="">Todos</option>' + Object.entries(EVENTOS).map(([k, v]) => '<option value="' + esc(k) + '">' + esc(v) + '</option>').join('');

  const msg = (texto, erro = false) => { $('#segMsg').innerHTML = texto ? '<div class="hours-msg ' + (erro ? 'erro' : 'ok') + '">' + esc(texto) + '</div>' : ''; };
  const filtros = () => ({ de: $('#segDe').value, ate: $('#segAte').value, email: $('#segEmail').value.trim(), tipo: $('#segTipo').value,
    tabela: $('#segTabela').value, operacao: $('#segOperacao').value, texto: $('#segTexto').value.trim() });

  function mostrarFiltros() {
    document.querySelectorAll('[data-segtab]').forEach(b => { const on = b.dataset.segtab === aba; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    document.querySelectorAll('[data-segfiltro]').forEach(el => { el.hidden = !el.dataset.segfiltro.split(' ').includes(aba); });
  }

  function pendente() {
    $('#segNotice').innerHTML = '<div class="hours-notice" role="status"><strong>Migração 044 pendente.</strong> Rode <code>sql/043_historico_acessos.sql</code> (se ainda não rodou) e <code>sql/044_pagina_seguranca.sql</code> no SQL Editor do Supabase.</div>';
    $('#segCards').innerHTML = ''; $('#segTable').innerHTML = ''; $('#segCount').textContent = '';
  }

  async function resumo() {
    const r = await rpc('seg_resumo');
    const card = (rotulo, valor, nota = '', alerta = false) => '<div class="seg-card' + (alerta ? ' alert' : '') + '"><span>' + esc(rotulo) + '</span><strong>' + esc(valor) + '</strong>' + (nota ? '<small>' + esc(nota) + '</small>' : '') + '</div>';
    $('#segCards').innerHTML = [
      card('Ativos agora', r.ativos, 'usaram nos últimos ' + r.ativo_min + ' min'),
      card('Inativos', r.inativos, 'site aberto, parado até ' + r.inativo_min + ' min'),
      card('Acessos hoje', r.sessoes_hoje, r.pessoas_hoje + ' pessoa(s)'),
      card('Login com erro (24h)', r.tentativas_24h, 'tentativas', r.tentativas_24h >= 10),
      card('Alterações hoje', r.alteracoes_hoje, 'na auditoria'),
      card('Contas bloqueadas', r.bloqueados, 'saída automática: ' + r.inatividade_min + ' min sem uso'),
    ].join('');
  }

  async function consultar() {
    const f = filtros();
    if (aba !== 'online' && (!f.de || !f.ate || f.ate < f.de)) { msg('Escolha um período válido.', true); return null; }
    switch (aba) {
      case 'online': return rpc('seg_online');
      case 'sessoes': return rpc('seg_sessoes', { p_de: f.de, p_ate: f.ate, p_email: f.email, p_limite: 2000 });
      case 'eventos': return rpc('seg_eventos', { p_de: f.de, p_ate: f.ate, p_email: f.email, p_tipo: f.tipo, p_limite: 2000 });
      case 'tentativas': return rpc('seg_tentativas', { p_de: f.de, p_ate: f.ate });
      default: return rpc('seg_auditoria', { p_de: f.de, p_ate: f.ate, p_email: f.email, p_tabela: f.tabela, p_operacao: f.operacao, p_texto: f.texto, p_limite: 2000 });
    }
  }

  function desenhar(rows) {
    const def = ABAS[aba], dados = def.linhas(rows), atual = sessaoAtual();
    const acoes = aba === 'online';
    $('#segTable').innerHTML = '<thead><tr>' + def.colunas.map(([c]) => '<th scope="col">' + esc(c) + '</th>').join('') + (acoes ? '<th scope="col"><span class="sr-only">Ações</span></th>' : '') + '</tr></thead><tbody>'
      + (dados.length ? dados.map((linha, i) => '<tr' + (aba === 'online' ? ' class="seg-' + esc(String(rows[i].situacao).toLowerCase()) + '"' : '') + '>'
        + linha.map((v, c) => '<td' + (def.colunas[c][1] >= 36 ? ' class="wrap"' : '') + '>' + esc(v) + '</td>').join('')
        + (acoes ? '<td>' + (rows[i].sessao_id === atual ? '<span class="seg-voce">esta sessão</span>' : '<button type="button" class="clear seg-end" data-segend="' + esc(rows[i].sessao_id) + '" data-segemail="' + esc(rows[i].email || '') + '">Encerrar</button>') + '</td>' : '')
        + '</tr>').join('')
        : '<tr><td colspan="' + (def.colunas.length + (acoes ? 1 : 0)) + '" class="seg-empty">Nenhum registro para os filtros escolhidos.</td></tr>')
      + '</tbody>';
    $('#segCount').textContent = rows.length + (rows.length >= 2000 ? '+ registros (limite de 2000; reduza o período)' : ' registro(s)');
  }

  async function carregar() {
    if (busy) return;
    busy = true; msg(''); $('#segRun').disabled = true;
    try {
      await resumo();
      const rows = await consultar();
      if (rows === null) return;
      $('#segNotice').innerHTML = '';
      linhas = rows || [];
      desenhar(linhas);
    } catch (error) {
      if (semMigracao044(error)) pendente();
      else msg(explain(error), true);
    } finally { busy = false; $('#segRun').disabled = false; }
  }

  async function exportar() {
    if (!linhas.length) { toast('Consulte antes de exportar.'); return; }
    const def = ABAS[aba], f = filtros();
    const info = [aba === 'online' ? 'Situação no momento da consulta' : 'Período: ' + f.de.split('-').reverse().join('/') + ' a ' + f.ate.split('-').reverse().join('/')
      + (f.email ? ' · E-mail: ' + f.email : ''), 'Horário de Brasília. IP e navegador servem de referência, não de prova.', stamp()];
    try {
      await download({ filename: 'seguranca_' + aba + '_' + dataISO(new Date()) + '.xlsx', title: def.titulo, info,
        sheets: [{ name: def.titulo, freeze: 1, columns: def.colunas.map(([header, width]) => ({ header, width })), rows: def.linhas(linhas) }] });
      onExport?.('Segurança: ' + def.titulo);
      toast('Planilha extraída.', true);
    } catch (error) { toast(error?.message || 'Falha ao extrair a planilha.'); }
  }

  document.querySelectorAll('[data-segtab]').forEach(b => { b.onclick = () => { aba = b.dataset.segtab; linhas = []; mostrarFiltros(); carregar(); }; });
  $('#segRun').onclick = carregar;
  $('#segExport').onclick = exportar;
  $('#segFilters').addEventListener('submit', ev => { ev.preventDefault(); carregar(); });
  $('#segTable').addEventListener('click', async ev => {
    const b = ev.target.closest('[data-segend]');
    if (!b) return;
    if (!confirm('Encerrar a sessão de ' + (b.dataset.segemail || 'esta conta') + '? O site dessa pessoa sai na próxima ação. A conta não é bloqueada: ela pode entrar de novo.')) return;
    b.disabled = true;
    try { toast(await rpc('seg_encerrar_sessao', { p_sessao: b.dataset.segend }), true); await carregar(); }
    catch (error) { b.disabled = false; toast(explain(error)); }
  });
  mostrarFiltros();

  return { show: carregar };
}
