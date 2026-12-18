// Peso por função da página Análise, salvo neste navegador (botão "Salvar pesos") para não precisar escolher de novo
// a cada acesso. Só guarda as funções com peso 2 ({ 'Função': 2 }); as demais têm peso 1. Não vai para o banco.
// storage é injetável nos testes.
const CHAVE = 'analisePesosFuncao';

// Só nomes de função não vazios com peso 2.
export function limparPesos(pesos) {
  const o = pesos && typeof pesos === 'object' && !Array.isArray(pesos) ? pesos : {};
  return Object.fromEntries(Object.entries(o).filter(([k, v]) => String(k).trim() && Number(v) === 2).map(([k]) => [String(k).slice(0, 200), 2]));
}

export function lerPesos(storage = globalThis.localStorage) {
  try { return limparPesos(JSON.parse(storage?.getItem(CHAVE) || '{}')); } catch { return {}; }
}

// true = gravou; false = navegador sem armazenamento (os pesos valem só nesta aba).
export function salvarPesos(pesos, storage = globalThis.localStorage) {
  try { if (!storage) return false; storage.setItem(CHAVE, JSON.stringify(limparPesos(pesos))); return true; } catch { return false; }
}

export const mesmosPesos = (a, b) => JSON.stringify(Object.keys(limparPesos(a)).sort()) === JSON.stringify(Object.keys(limparPesos(b)).sort());
