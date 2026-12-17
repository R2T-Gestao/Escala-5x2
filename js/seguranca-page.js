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

export const NIVEIS = { alto: 'Alto', medio: 'Médio', info: 'Info' };
ABAS.alertas = {
  titulo: 'Alertas de segurança',
  colunas: [['Nível', 8], ['Alerta', 34], ['Detalhe', 60], ['Conta', 30], ['Quando', 17]],
  linhas: rows => rows.map(r => [NIVEIS[r.nivel] || r.nivel, r.titulo, r.detalhe || '', r.email || '', dataHora(r.quando)]),
};
ABAS.graficos = {
  titulo: 'Acessos e alterações por dia',
  colunas: [['Dia', 12], ['Acessos', 10], ['Pessoas', 10], ['Alterações', 12], ['Logins com erro', 15]],
  linhas: rows => rows.map(d => [String(d.dia).split('-').reverse().join('/'), Number(d.acessos) || 0, Number(d.pessoas) || 0,
    Number(d.alteracoes) || 0, Number(d.tentativas) || 0]),
};

// Campos da aba Configurações (faixas vêm do banco).
export const CAMPOS_CONFIG = [
  ['Sessão', [['inatividade_min', 'Sair por inatividade depois de (minutos sem uso)'], ['sessao_max_horas', 'Duração máxima da sessão (horas)'],
    ['ativo_min', 'Online: "Ativo" até (minutos sem uso)'], ['inativo_min', 'Online: "Inativo" até (minutos sem uso)']]],
  ['Alertas', [['alerta_tentativas', 'Tentativas de login com erro no mesmo e-mail, em 1 hora'], ['alerta_emails_por_ip', 'E-mails diferentes tentados pelo mesmo IP, no dia'],
    ['alerta_hora_inicio', 'Acesso fora do horário: a partir de (hora, 0 a 23)'], ['alerta_hora_fim', 'Acesso fora do horário: até (hora, 0 a 23)'],
    ['alerta_exportacoes', 'Extrações de planilha pela mesma conta, em 1 hora'], ['alerta_massa', 'Lançamentos da escala alterados ou apagados pela mesma conta, em 10 minutos']]],
  ['Histórico', [['retencao_dias', 'Guardar o histórico de acessos por (dias, mínimo 90). A auditoria de alterações nunca é apagada.']]],
];

// Escala "redonda" para o eixo: 1, 2 ou 5 × 10^k.
export function escalaRedonda(max) {
  if (!(max > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(max)), f = max / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}

// Gráfico de colunas (uma série por gráfico): barras finas com topo arredondado, grade discreta, rótulo só no maior
// valor e dica (title) em cada dia, com área de toque maior que a barra.
export function graficoColunas({ titulo, dados }) {
  const W = 720, H = 210, L = 38, R = 8, T = 18, B = 26, pw = W - L - R, ph = H - T - B, n = dados.length || 1;
  const top = escalaRedonda(Math.max(0, ...dados.map(d => d.valor))), passo = pw / n, bw = Math.max(2, Math.min(20, passo * 0.62));
  const y = v => T + ph - (v / top) * ph, base = T + ph, k = Math.ceil(n / 8);
  const iMax = dados.reduce((m, d, i) => (d.valor > (dados[m]?.valor ?? -1) ? i : m), 0);
  let svg = '<svg class="seg-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(titulo + ': ' + dados.map(d => d.rotulo + ' ' + d.valor).join(', ')) + '">';
  for (const v of [0, top / 2, top]) svg += '<line class="seg-grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text class="seg-ax" x="' + (L - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + esc(Math.round(v * 10) / 10) + '</text>';
  dados.forEach((d, i) => {
    const x = L + passo * i + (passo - bw) / 2, h = base - y(d.valor), r = Math.min(4, bw / 2, h);
    svg += '<g class="seg-col"><title>' + esc(d.dica || d.rotulo + ': ' + d.valor) + '</title><rect class="seg-hit" x="' + (L + passo * i) + '" y="' + T + '" width="' + passo + '" height="' + ph + '"/>';
    if (h > 0) svg += '<path class="seg-bar" d="M' + x + ',' + base + 'V' + (base - h + r) + 'Q' + x + ',' + (base - h) + ' ' + (x + r) + ',' + (base - h) + 'H' + (x + bw - r) + 'Q' + (x + bw) + ',' + (base - h) + ' ' + (x + bw) + ',' + (base - h + r) + 'V' + base + 'Z"/>';
    if (i === iMax && d.valor > 0) svg += '<text class="seg-val" x="' + (x + bw / 2) + '" y="' + (base - h - 5) + '" text-anchor="middle">' + esc(d.valor) + '</text>';
    if ((n - 1 - i) % k === 0) svg += '<text class="seg-ax" x="' + (L + passo * i + passo / 2) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(d.rotulo) + '</text>';
    svg += '</g>';
  });
  return svg + '</svg>';
}

// Barras horizontais (poucas categorias): nome à esquerda e valor no fim de cada barra.
export function graficoBarras({ titulo, dados }) {
  const W = 720, linha = 30, H = Math.max(1, dados.length) * linha + 6, L = 150, R = 56, max = Math.max(1, ...dados.map(d => d.valor));
  let svg = '<svg class="seg-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(titulo + ': ' + dados.map(d => d.rotulo + ' ' + d.valor).join(', ')) + '">';
  dados.forEach((d, i) => {
    const yb = 4 + i * linha + 6, w = Math.max(d.valor > 0 ? 3 : 0, (d.valor / max) * (W - L - R)), r = Math.min(4, w / 2);
    svg += '<g class="seg-col"><title>' + esc(d.rotulo + ': ' + d.valor) + '</title><rect class="seg-hit" x="0" y="' + (4 + i * linha) + '" width="' + W + '" height="' + linha + '"/>'
      + '<text class="seg-lab" x="' + (L - 10) + '" y="' + (yb + 13) + '" text-anchor="end">' + esc(d.rotulo) + '</text>'
      + (w > 0 ? '<path class="seg-bar" d="M' + L + ',' + yb + 'H' + (L + w - r) + 'Q' + (L + w) + ',' + yb + ' ' + (L + w) + ',' + (yb + r) + 'V' + (yb + 18 - r) + 'Q' + (L + w) + ',' + (yb + 18) + ' ' + (L + w - r) + ',' + (yb + 18) + 'H' + L + 'Z"/>' : '')
      + '<text class="seg-val" x="' + (L + w + 8) + '" y="' + (yb + 13) + '">' + esc(d.valor) + '</text></g>';
  });
  return svg + '</svg>';
}

const tabelaSimples = (colunas, linhas) => '<table class="seg-table"><thead><tr>' + colunas.map(c => '<th scope="col">' + esc(c) + '</th>').join('') + '</tr></thead><tbody>'
  + linhas.map(l => '<tr>' + l.map(v => '<td>' + esc(v) + '</td>').join('') + '</tr>').join('') + '</tbody></table>';

export function htmlGraficos(g) {
  const dias = g?.dias || [], rot = d => String(d.dia).slice(8, 10) + '/' + String(d.dia).slice(5, 7);
  const serie = (campo, nome) => dias.map(d => ({ rotulo: rot(d), valor: Number(d[campo]) || 0, dica: rot(d) + ': ' + (Number(d[campo]) || 0) + ' ' + nome }));
  const perfis = (g?.perfis || []).map(p => ({ rotulo: p.perfil, valor: Number(p.acessos) || 0 }));
  const bloco = (titulo, nota, svg) => '<figure class="seg-fig"><figcaption><strong>' + esc(titulo) + '</strong><span>' + esc(nota) + '</span></figcaption>' + svg + '</figure>';
  return '<div class="seg-charts">'
    + bloco('Acessos por dia', 'entradas no site com perfil ativo', graficoColunas({ titulo: 'Acessos por dia', dados: serie('acessos', 'acessos') }))
    + bloco('Alterações por dia', 'linhas novas na auditoria (escala, cadastros, perfis)', graficoColunas({ titulo: 'Alterações por dia', dados: serie('alteracoes', 'alterações') }))
    + bloco('Logins com erro por dia', 'tentativas de login que falharam', graficoColunas({ titulo: 'Logins com erro por dia', dados: serie('tentativas', 'tentativas') }))
    + bloco('Acessos por perfil', 'no mesmo período', perfis.length ? graficoBarras({ titulo: 'Acessos por perfil', dados: perfis }) : '<p class="seg-empty">Nenhum acesso no período.</p>')
    + '</div><details class="seg-details"><summary>Ver os números em tabela</summary>' + tabelaSimples(ABAS.graficos.colunas.map(c => c[0]), ABAS.graficos.linhas(dias)) + '</details>';
}

export function htmlConfig({ valores = {}, faixas = {} } = {}) {
  return '<form id="segConfigForm" class="seg-config">' + CAMPOS_CONFIG.map(([grupo, campos]) => '<fieldset><legend>' + esc(grupo) + '</legend>'
    + campos.map(([k, rotulo]) => '<label class="seg-field"><span>' + esc(rotulo) + '</span><input type="number" step="1" data-segcfg="' + esc(k) + '" value="' + esc(valores[k] ?? '')
      + '" min="' + esc(faixas[k]?.[0] ?? '') + '" max="' + esc(faixas[k]?.[1] ?? '') + '" required></label>').join('') + '</fieldset>').join('')
    + '<div class="form-actions"><button class="p" type="submit">Salvar configuração</button></div></form>'
    + '<div class="seg-clean"><h4>Limpar histórico de acessos antigo</h4><p class="hours-hint">Apaga sessões, eventos e tentativas de login com mais de '
    + esc(valores.retencao_dias ?? 365) + ' dias. A auditoria de alterações nunca é apagada. A limpeza fica registrada.</p>'
    + '<div class="form-actions"><button type="button" data-segacao="previa">Ver quantos seriam apagados</button><button type="button" class="clear" data-segacao="limpar">Apagar histórico antigo</button></div><div id="segCleanMsg" class="hours-msgs" aria-live="polite"></div></div>';
}

// Data (AAAA-MM-DD) de um instante no horário de Brasília, para os links dos alertas.
export const diaBrasilia = valor => new Date(valor).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

export const semMigracao045 = error => ['PGRST202', '42883'].includes(error?.code) && /seg_(alertas|graficos|config|salvar_config|limpar_historico)/i.test(String(error?.message || '') + String(error?.details || '') + String(error?.hint || ''));

export function initSecurityPage({ rpc, toast, explain, download, onExport, sessaoAtual = () => null, stamp = () => '' }) {
  const $ = s => document.querySelector(s);
  let aba = 'alertas', linhas = [], busy = false, config = null;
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
    const tabela = !['graficos', 'config'].includes(aba);
    $('#segTableWrap').hidden = !tabela; $('#segExtra').hidden = tabela; $('#segExport').hidden = aba === 'config';
    $('#segRun').textContent = aba === 'config' ? 'Recarregar' : 'Consultar';
  }

  function pendente() {
    $('#segNotice').innerHTML = '<div class="hours-notice" role="status"><strong>Migração 044 pendente.</strong> Rode <code>sql/043_historico_acessos.sql</code> (se ainda não rodou) e <code>sql/044_pagina_seguranca.sql</code> no SQL Editor do Supabase.</div>';
    $('#segCards').innerHTML = ''; $('#segTable').innerHTML = ''; $('#segExtra').innerHTML = ''; $('#segCount').textContent = '';
  }
  function pendente045() {
    $('#segNotice').innerHTML = '<div class="hours-notice" role="status"><strong>Migração 045 pendente.</strong> Alertas, gráficos e configurações precisam de <code>sql/045_alertas_seguranca.sql</code> no SQL Editor do Supabase. As outras abas já funcionam.</div>';
    $('#segTable').innerHTML = ''; $('#segExtra').innerHTML = ''; $('#segCount').textContent = '';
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
    if (!['online', 'alertas', 'graficos', 'config'].includes(aba) && (!f.de || !f.ate || f.ate < f.de)) { msg('Escolha um período válido.', true); return null; }
    const dias = Number($('#segDias').value) || 30;
    switch (aba) {
      case 'alertas': return rpc('seg_alertas', { p_dias: dias });
      case 'graficos': { const g = await rpc('seg_graficos', { p_dias: dias }); $('#segExtra').innerHTML = htmlGraficos(g); return g?.dias || []; }
      case 'config': config = await rpc('seg_config'); $('#segExtra').innerHTML = htmlConfig(config); return [];
      case 'online': return rpc('seg_online');
      case 'sessoes': return rpc('seg_sessoes', { p_de: f.de, p_ate: f.ate, p_email: f.email, p_limite: 2000 });
      case 'eventos': return rpc('seg_eventos', { p_de: f.de, p_ate: f.ate, p_email: f.email, p_tipo: f.tipo, p_limite: 2000 });
      case 'tentativas': return rpc('seg_tentativas', { p_de: f.de, p_ate: f.ate });
      default: return rpc('seg_auditoria', { p_de: f.de, p_ate: f.ate, p_email: f.email, p_tabela: f.tabela, p_operacao: f.operacao, p_texto: f.texto, p_limite: 2000 });
    }
  }

  function desenhar(rows) {
    if (aba === 'alertas') {
      const graves = rows.filter(r => r.nivel !== 'info').length;
      $('#segAlertCount').textContent = graves ? String(graves) : '';
    }
    if (aba === 'graficos' || aba === 'config') { $('#segCount').textContent = aba === 'graficos' ? 'últimos ' + rows.length + ' dias' : ''; return; }
    const def = ABAS[aba], dados = def.linhas(rows), atual = sessaoAtual();
    const acoes = aba === 'online' || aba === 'alertas';
    $('#segTable').innerHTML = '<thead><tr>' + def.colunas.map(([c]) => '<th scope="col">' + esc(c) + '</th>').join('') + (acoes ? '<th scope="col"><span class="sr-only">Ações</span></th>' : '') + '</tr></thead><tbody>'
      + (dados.length ? dados.map((linha, i) => '<tr' + (aba === 'online' ? ' class="seg-' + esc(String(rows[i].situacao).toLowerCase()) + '"' : aba === 'alertas' ? ' class="seg-n-' + esc(rows[i].nivel) + '"' : '') + '>'
        + linha.map((v, c) => '<td' + (def.colunas[c][1] >= 36 ? ' class="wrap"' : '') + '>' + esc(v) + '</td>').join('')
        + (aba === 'alertas' ? '<td><button type="button" class="seg-end" data-segver="' + i + '">Ver</button></td>' : '')
        + (aba === 'online' ? '<td>' + (rows[i].sessao_id === atual ? '<span class="seg-voce">esta sessão</span>' : '<button type="button" class="clear seg-end" data-segend="' + esc(rows[i].sessao_id) + '" data-segemail="' + esc(rows[i].email || '') + '">Encerrar</button>') + '</td>' : '')
        + '</tr>').join('')
        : '<tr><td colspan="' + (def.colunas.length + (acoes ? 1 : 0)) + '" class="seg-empty">' + (aba === 'alertas' ? 'Nenhum alerta no período.' : 'Nenhum registro para os filtros escolhidos.') + '</td></tr>')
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
      if (semMigracao045(error)) pendente045();
      else if (semMigracao044(error)) pendente();
      else msg(explain(error), true);
    } finally { busy = false; $('#segRun').disabled = false; }
  }

  async function exportar() {
    if (!linhas.length) { toast('Consulte antes de exportar.'); return; }
    const def = ABAS[aba], f = filtros();
    const info = [aba === 'online' ? 'Situação no momento da consulta' : ['alertas', 'graficos'].includes(aba) ? 'Últimos ' + $('#segDias').value + ' dias' : 'Período: ' + f.de.split('-').reverse().join('/') + ' a ' + f.ate.split('-').reverse().join('/')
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
    const ver = ev.target.closest('[data-segver]');
    if (ver) {
      const r = linhas[Number(ver.dataset.segver)];
      if (!r) return;
      const dia = diaBrasilia(r.quando);
      $('#segDe').value = dia; $('#segAte').value = dia;
      $('#segEmail').value = r.email && r.email !== 'SQL Editor / sistema' ? r.email : '';
      $('#segTabela').value = r.tabela || ''; $('#segOperacao').value = ''; $('#segTexto').value = '';
      $('#segTipo').value = r.tipo === 'exportacoes' ? 'exportacao' : '';
      aba = r.aba || 'auditoria'; linhas = []; mostrarFiltros(); carregar();
      return;
    }
    const b = ev.target.closest('[data-segend]');
    if (!b) return;
    if (!confirm('Encerrar a sessão de ' + (b.dataset.segemail || 'esta conta') + '? O site dessa pessoa sai na próxima ação. A conta não é bloqueada: ela pode entrar de novo.')) return;
    b.disabled = true;
    try { toast(await rpc('seg_encerrar_sessao', { p_sessao: b.dataset.segend }), true); await carregar(); }
    catch (error) { b.disabled = false; toast(explain(error)); }
  });
  $('#segExtra').addEventListener('submit', async ev => {
    if (ev.target.id !== 'segConfigForm') return;
    ev.preventDefault();
    const valores = {};
    for (const input of ev.target.querySelectorAll('[data-segcfg]')) {
      const k = input.dataset.segcfg, v = Number(input.value);
      if (!Number.isInteger(v)) { toast('Preencha "' + input.closest('label').textContent.trim() + '" com um número inteiro.'); input.focus(); return; }
      if (config?.valores?.[k] !== v) valores[k] = v;
    }
    if (!Object.keys(valores).length) { toast('Nada mudou.'); return; }
    try { const r = await rpc('seg_salvar_config', { p_valores: valores }); toast(r?.mensagem || 'Configuração salva.', true); await carregar(); }
    catch (error) { toast(explain(error)); }
  });
  $('#segExtra').addEventListener('click', async ev => {
    const b = ev.target.closest('[data-segacao]');
    if (!b) return;
    const saida = texto => { $('#segCleanMsg').innerHTML = '<div class="hours-msg ok">' + esc(texto) + '</div>'; };
    const resumoLimpeza = r => r.sessoes + ' sessão(ões), ' + r.eventos + ' evento(s) e ' + r.tentativas + ' tentativa(s) de login com mais de ' + r.retencao_dias + ' dias';
    try {
      b.disabled = true;
      const previa = await rpc('seg_limpar_historico', { p_confirmar: false });
      if (b.dataset.segacao === 'previa') { saida(Number(previa.sessoes) + Number(previa.tentativas) ? 'Seriam apagados: ' + resumoLimpeza(previa) + '.' : 'Nada para apagar: não há registros com mais de ' + previa.retencao_dias + ' dias.'); return; }
      if (!(Number(previa.sessoes) + Number(previa.tentativas))) { saida('Nada para apagar: não há registros com mais de ' + previa.retencao_dias + ' dias.'); return; }
      if (!confirm('Apagar ' + resumoLimpeza(previa) + '? Não dá para desfazer. A auditoria de alterações não é apagada.')) return;
      const r = await rpc('seg_limpar_historico', { p_confirmar: true });
      saida('Apagados: ' + resumoLimpeza(r) + '. A limpeza ficou registrada na auditoria.');
      toast('Histórico antigo apagado.', true);
    } catch (error) { toast(explain(error)); }
    finally { b.disabled = false; }
  });
  mostrarFiltros();

  return { show: carregar };
}
