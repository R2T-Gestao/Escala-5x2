// Histórico de acessos e saída automática (migração 043).
//
// O site registra a entrada, as páginas abertas, as exportações e a saída, e manda um sinal de atividade a cada
// 2 minutos só enquanto a pessoa usa o site. Depois de muito tempo sem uso (inatividade_min, padrão 30), ou quando a
// sessão passa do tempo máximo, o site sai sozinho. Sem a 043 no banco, o registro desliga sem erro e só a saída
// por inatividade continua (com o padrão de 30 minutos).
//
// Sem dependência do navegador na importação: os testes usam relógio e armazenamento falsos.

export const SINAL_MS = 2 * 60 * 1000;
export const VERIFICAR_MS = 30 * 1000;
export const INATIVIDADE_PADRAO_MIN = 30;
export const EVENTOS_DE_USO = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll', 'mousemove'];
export const CHAVE_SESSAO = 'jt_acesso_sessao';
export const CHAVE_ATIVIDADE = 'jt_acesso_ultima_atividade';
const SITUACOES_QUE_ENCERRAM = new Set(['inatividade', 'expirada', 'encerrada_admin', 'sem_perfil']);

const MENSAGENS = {
  inatividade: 'Sessão encerrada por inatividade. Entre de novo.',
  expirada: 'Sua sessão passou do tempo máximo. Entre de novo.',
  encerrada_admin: 'Sua sessão foi encerrada pelo administrador.',
  sem_perfil: 'Conta sem perfil ativo. Solicite acesso ao administrador.',
};
export const mensagemEncerramento = motivo => MENSAGENS[motivo] || 'Sessão encerrada. Entre de novo.';

// Banco sem a migração 043: a função não existe.
export const semMigracao = error => ['PGRST202', '42883'].includes(error?.code)
  || /registrar_acesso|could not find the function/i.test(String(error?.message || ''));

export function criarMonitorAcesso({ rpc, aoEncerrar, armazenamento = null, agora = () => Date.now() }) {
  let uid = null, sessao = null, iniciando = null, desligado = false, encerrando = false;
  let inatividadeMin = INATIVIDADE_PADRAO_MIN, ultimoUso = agora(), ultimoSinal = agora(), ultimoGravado = 0, ultimaPagina = null;

  const ler = chave => { try { return armazenamento?.getItem(chave) ?? null; } catch { return null; } };
  const gravar = (chave, valor) => { try { valor == null ? armazenamento?.removeItem(chave) : armazenamento?.setItem(chave, valor); } catch { /* sem armazenamento */ } };
  // Várias abas do site contam como uso da mesma pessoa.
  const usoMaisRecente = () => Math.max(ultimoUso, Number(ler(CHAVE_ATIVIDADE)) || 0);

  async function chamar(evento, detalhe = null) {
    if (desligado || !uid) return null;
    try {
      return await rpc('registrar_acesso', { p_evento: evento, p_sessao: sessao, p_detalhe: detalhe });
    } catch (error) {
      if (semMigracao(error)) desligado = true;
      return null;
    }
  }

  function limpar() {
    uid = null; sessao = null; iniciando = null; ultimaPagina = null;
    gravar(CHAVE_SESSAO, null);
  }

  async function encerrar(motivo) {
    if (encerrando) return;
    encerrando = true;
    limpar();
    try { await aoEncerrar?.(motivo); } finally { encerrando = false; }
  }

  function aplicar(resposta) {
    if (!resposta) return true;
    if (Number(resposta.inatividade_min) > 0) inatividadeMin = Number(resposta.inatividade_min);
    if (resposta.sessao) { sessao = resposta.sessao; gravar(CHAVE_SESSAO, JSON.stringify({ uid, sessao })); }
    if (SITUACOES_QUE_ENCERRAM.has(resposta.situacao)) { encerrar(resposta.situacao); return false; }
    return true;
  }

  return {
    get sessao() { return sessao; },
    get inatividadeMin() { return inatividadeMin; },
    get desligado() { return desligado; },

    // Chamado quando a sessão do site abre (login ou página recarregada). Repetir com a mesma conta não faz nada.
    iniciar(usuarioId, { novoLogin = false } = {}) {
      if (!usuarioId) return Promise.resolve();
      if (uid === usuarioId && (sessao || iniciando)) return iniciando || Promise.resolve();
      uid = usuarioId; sessao = null;
      ultimoUso = agora(); ultimoSinal = agora(); this.uso();
      iniciando = (async () => {
        let salva = null;
        try { salva = JSON.parse(ler(CHAVE_SESSAO) || 'null'); } catch { salva = null; }
        if (!novoLogin && salva?.uid === usuarioId && salva.sessao) {
          sessao = salva.sessao;
          const r = await chamar('atividade');
          if (uid !== usuarioId) return;
          if (r?.situacao === 'ativa' || r === null) { aplicar(r); return; }
          if (SITUACOES_QUE_ENCERRAM.has(r?.situacao)) { aplicar(r); return; }
          sessao = null; // desconhecida ou encerrada pelo botão Sair: abre outra
        }
        const r = await chamar('login', novoLogin ? 'senha' : 'sessao retomada');
        if (uid === usuarioId) aplicar(r);
      })().finally(() => { iniciando = null; });
      return iniciando;
    },

    // A pessoa mexeu no site (mouse, teclado, toque, rolagem).
    uso() {
      ultimoUso = agora();
      if (ultimoUso - ultimoGravado > 15000) { ultimoGravado = ultimoUso; gravar(CHAVE_ATIVIDADE, String(ultimoUso)); }
    },

    pagina(nome) {
      if (!nome || nome === ultimaPagina) return null;
      const primeira = ultimaPagina === null;
      ultimaPagina = nome;
      return primeira || !sessao ? null : chamar('pagina', nome).then(r => { aplicar(r); return r; });
    },

    exportacao(nome) {
      if (!sessao) return null;
      return chamar('exportacao', nome || 'Planilha').then(r => { aplicar(r); return r; });
    },

    // A cada 30 segundos: sai por inatividade ou manda o sinal de atividade (só se houve uso desde o último).
    async verificar() {
      if (!uid || encerrando) return;
      const t = agora(), uso = usoMaisRecente();
      if (t - uso >= inatividadeMin * 60000) {
        await chamar('inatividade');
        await encerrar('inatividade');
        return;
      }
      if (sessao && t - ultimoSinal >= SINAL_MS && uso > ultimoSinal) {
        ultimoSinal = t;
        aplicar(await chamar('atividade'));
      }
    },

    // Botão Sair.
    async sair() {
      if (uid && sessao) await chamar('logout');
      limpar();
    },

    // Sessão do Supabase acabou por outro motivo (outra aba saiu, token inválido): só esquece a sessão local.
    parar() { uid = null; sessao = null; iniciando = null; ultimaPagina = null; },
  };
}
