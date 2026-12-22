// Migração 046: data a partir da qual o login altera (perfis.editar_a_partir_de). Sem data = sem limite.
// O banco recusa gravar antes da data; aqui a tela trava esses dias e os lotes deixam esses dias de fora antes de enviar.
// Sem dependência do navegador: os testes importam este módulo.

let limite = null;

export const definirLimiteEdicao = data => { limite = /^\d{4}-\d{2}-\d{2}$/.test(String(data || '')) ? String(data) : null; };
export const limiteEdicao = () => limite;
// ds no formato AAAA-MM-DD.
export const diaBloqueado = ds => Boolean(limite && ds && String(ds) < limite);
export const dataBR = ds => String(ds).slice(8, 10) + '/' + String(ds).slice(5, 7) + '/' + String(ds).slice(0, 4);
export const textoLimite = () => limite ? 'Seu login altera só a partir de ' + dataBR(limite) + '; os dias anteriores ficam só para consulta.' : '';

// Itens de lote ({ data, ... }): separa os dias antes da data.
export function semDiasBloqueados(items) {
  if (!limite) return { itens: items, bloqueados: 0 };
  const itens = items.filter(it => !diaBloqueado(it.data));
  return { itens, bloqueados: items.length - itens.length };
}

// Frase para o fim das mensagens de gravação em lote ('' quando nenhum dia ficou de fora).
export const avisoBloqueados = n => n > 0 && limite
  ? ' ' + n + (n === 1 ? ' lançamento antes de ' : ' lançamentos antes de ') + dataBR(limite) + (n === 1 ? ' ficou' : ' ficaram')
    + ' de fora (seu login altera só a partir dessa data).'
  : '';
