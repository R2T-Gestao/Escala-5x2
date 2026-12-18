// Equipe da escala (funcionarios.equipe_escala, migração 041) na Tabela da página Escalas.
// Ordem das equipes: pelo nome, com os números em ordem numérica ("ITABUNA - 1", "ITABUNA - 2", ..., "ITABUNA - 10"),
// sem diferença de maiúsculas e acentos. "Sem equipe" fica por último.

export const SEM_EQUIPE = 'Sem equipe';

export const equipeDe = e => String(e?.equipe_escala ?? '').trim();

const COLLATOR = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });

export function compararEquipes(a, b) {
  const x = String(a ?? '').trim(), y = String(b ?? '').trim();
  if (!x || !y) return (!x) - (!y);
  return COLLATOR.compare(x, y);
}

// Agrupa por equipe, na ordem das equipes, sem mudar a ordem dos funcionários dentro de cada equipe (sort estável).
export const ordenarPorEquipe = funcionarios =>
  [...funcionarios].sort((a, b) => compararEquipes(equipeDe(a), equipeDe(b)));
