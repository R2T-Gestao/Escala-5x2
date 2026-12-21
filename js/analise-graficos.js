// Gráficos da página Análise (SVG em texto, sem bibliotecas), no padrão de relatório (Power BI): grade leve, rótulo
// de dados em cada barra (na cor do texto, não da série), cores fixas por série (6x1, 5x2, déficit, 5x2 com
// adicionais), diferenças em selos com seta e dica com o valor ao passar o mouse (<title>). As cores vêm do CSS (classes s6, s5, def, apos); nada de estilo em linha, para a página e o HTML
// baixado usarem a mesma marcação.
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r1 = v => Math.round(v * 10) / 10;
// Largura aproximada de um texto (px) para decidir se o rótulo cabe dentro da barra.
const largura = (t, px = 13) => String(t ?? '').length * px * 0.58;

// Nome em até 2 linhas de no máximo `max` letras; o que sobrar vira "…" (o nome inteiro fica na dica).
export function quebrar(texto, max = 24) {
  const palavras = String(texto ?? '').trim().split(/\s+/).filter(Boolean), linhas = [];
  let atual = '';
  for (const p of palavras) {
    if (!atual) atual = p;
    else if ((atual + ' ' + p).length <= max) atual += ' ' + p;
    else { linhas.push(atual); atual = p; }
  }
  if (atual) linhas.push(atual);
  if (!linhas.length) return [''];
  const corta = l => (l.length > max ? l.slice(0, max - 1) + '…' : l);
  if (linhas.length <= 2) return linhas.map(corta);
  const segunda = linhas.slice(1).join(' ');
  return [corta(linhas[0]), segunda.length > max ? segunda.slice(0, max - 1) + '…' : segunda];
}
const tspans = (linhas, x, y, dy = 16) => linhas.map((l, i) => '<tspan x="' + x + '" y="' + r1(y + (i - (linhas.length - 1) / 2) * dy) + '">' + esc(l) + '</tspan>').join('');

// Escala "bonita" do eixo: passos de 1, 2, 2,5 ou 5 × 10^n, com folga no topo.
export function escalaEixo(max, n = 4) {
  if (!(max > 0)) return { topo: 1, passos: [0, 1] };
  const bruto = max / n, mag = 10 ** Math.floor(Math.log10(bruto)), r = bruto / mag;
  const passo = (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * mag;
  let topo = Math.ceil(max / passo - 1e-9) * passo;
  if (topo - max < passo * 0.15) topo += passo;
  const passos = [];
  for (let v = 0; v <= topo + passo / 2; v += passo) passos.push(Math.round(v * 1e6) / 1e6);
  return { topo, passos };
}

// Barra vertical com os cantos de cima arredondados (a base fica reta, no eixo).
const coluna = (x, y, w, h, cls) => {
  const r = Math.min(5, h, w / 2);
  return '<path class="an-bar ' + esc(cls) + '" d="M' + r1(x) + ',' + r1(y + h) + 'V' + r1(y + r) + 'Q' + r1(x) + ',' + r1(y) + ' ' + r1(x + r) + ',' + r1(y) + 'H' + r1(x + w - r)
    + 'Q' + r1(x + w) + ',' + r1(y) + ' ' + r1(x + w) + ',' + r1(y + r) + 'V' + r1(y + h) + 'Z"/>';
};
// Barra horizontal com a ponta direita arredondada (o início fica reto, no eixo).
const barraH = (x, y, w, h, cls) => {
  const r = Math.min(4, w / 2, h / 2);
  return '<path class="an-bar ' + esc(cls) + '" d="M' + r1(x) + ',' + r1(y) + 'H' + r1(x + w - r) + 'Q' + r1(x + w) + ',' + r1(y) + ' ' + r1(x + w) + ',' + r1(y + r) + 'V' + r1(y + h - r)
    + 'Q' + r1(x + w) + ',' + r1(y + h) + ' ' + r1(x + w - r) + ',' + r1(y + h) + 'H' + r1(x) + 'Z"/>';
};
const abre = (titulo, W, H, rotulo) => '<svg class="an-chart an-chart-lg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(titulo + ': ' + rotulo) + '">';

// Sinal de uma diferença já escrita ("−41", "+45", "0"): define a cor do selo (queda, alta ou igual).
const sinal = t => (/^[−-]/.test(String(t).trim()) ? 'neg' : /^\+/.test(String(t).trim()) ? 'pos' : 'zero');
const SETA = { neg: '▼', pos: '▲', zero: '■' };

// Colunas comparativas (6x1 → 5x2 → 5x2 com adicionais), no padrão de relatório: colunas com o valor em cima, o nome
// do cenário embaixo (com uma segunda linha opcional, `sub`), uma linha fina ligando o topo de uma coluna ao da
// seguinte e, no vão entre elas, um selo com a diferença (seta e cor pelo sinal: queda, alta ou igual).
// itens: [{ rotulo, sub, valor, texto, classe }]; ligacoes[i] = { texto, sub } entre o item i e o i + 1 (null = só a
// linha). eixo = como escrever os valores do eixo.
export function graficoColunas({ titulo, itens, ligacoes = [], eixo = v => String(v), W = 560, H = 340 }) {
  const L = 58, R = 12, T = 30, B = 60, ph = H - T - B, n = Math.max(1, itens.length), slot = (W - L - R) / n, bw = Math.min(84, slot * 0.42);
  const { topo, passos } = escalaEixo(Math.max(0, ...itens.map(i => i.valor || 0)));
  const y = v => T + ph * (1 - Math.max(0, v) / topo), base = T + ph;
  let svg = abre(titulo, W, H, itens.map(i => i.rotulo + ' ' + i.texto).join(', '));
  for (const p of passos) svg += '<line class="an-grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + r1(y(p)) + '" y2="' + r1(y(p)) + '"/><text class="an-ax" x="' + (L - 10) + '" y="' + r1(y(p) + 4) + '" text-anchor="end">' + esc(eixo(p)) + '</text>';
  const pos = itens.map((it, i) => ({ x: L + slot * i + (slot - bw) / 2, y: y(it.valor || 0) }));
  // Linhas e selos primeiro, para as colunas e os valores ficarem por cima.
  for (let i = 0; i < itens.length - 1; i++) {
    const a = pos[i], b = pos[i + 1], x1 = a.x + bw, x2 = b.x, lig = ligacoes[i];
    svg += '<g class="an-ligacao' + (lig?.texto ? ' ' + sinal(lig.texto) : '') + '"><line class="an-link" x1="' + r1(x1) + '" y1="' + r1(a.y) + '" x2="' + r1(x2) + '" y2="' + r1(b.y) + '"/>';
    if (lig?.texto) {
      const w = Math.max(largura(lig.texto, 13) + 18, largura(lig.sub || '', 11)) + 16, h = lig.sub ? 38 : 24, xm = (x1 + x2) / 2;
      let ym = Math.max(a.y, b.y) + 14;
      if (ym + h > base - 6) ym = Math.min(a.y, b.y) - h - 14;
      svg += '<rect class="an-pill" x="' + r1(xm - w / 2) + '" y="' + r1(ym) + '" width="' + r1(w) + '" height="' + h + '" rx="6"/>'
        + '<text class="an-pill-t" x="' + r1(xm) + '" y="' + r1(ym + 16.5) + '" text-anchor="middle"><tspan class="an-seta">' + SETA[sinal(lig.texto)] + ' </tspan><tspan>' + esc(lig.texto) + '</tspan></text>'
        + (lig.sub ? '<text class="an-pill-s" x="' + r1(xm) + '" y="' + r1(ym + 31) + '" text-anchor="middle">' + esc(lig.sub) + '</text>' : '');
    }
    svg += '</g>';
  }
  itens.forEach((it, i) => {
    const { x, y: yt } = pos[i], h = base - yt, cx = r1(x + bw / 2);
    svg += '<g class="an-col"><title>' + esc(it.rotulo + (it.sub ? ' (' + it.sub + ')' : '') + ': ' + it.texto) + '</title><rect class="an-hit" x="' + r1(L + slot * i) + '" y="' + T + '" width="' + r1(slot) + '" height="' + (ph + B) + '"/>'
      + (h > 0.5 ? coluna(x, yt, bw, h, it.classe) : '')
      + '<text class="an-val" x="' + cx + '" y="' + r1(yt - 9) + '" text-anchor="middle">' + esc(it.texto) + '</text>'
      + '<text class="an-cat" x="' + cx + '" y="' + (base + 24) + '" text-anchor="middle">' + esc(it.rotulo) + '</text>'
      + (it.sub ? '<text class="an-cat-sub" x="' + cx + '" y="' + (base + 42) + '" text-anchor="middle">' + esc(it.sub) + '</text>' : '') + '</g>';
  });
  return svg + '<line class="an-base" x1="' + L + '" x2="' + (W - R) + '" y1="' + base + '" y2="' + base + '"/></svg>';
}

// 6x1 × 5x2 por grupo (Agrupar por), em barras agrupadas: duas barras finas por grupo com o valor no fim de cada uma
// e, numa coluna à direita, a diferença num selo; uma linha pontilhada liga as barras do grupo à sua diferença.
// grupos: [{ rotulo, v6, v5, t6, t5, delta, dica }].
export function graficoGrupos({ titulo, grupos, W = 640, L = 200, R = 112, linha = 50, barra = 14, cabecalho = 'Diferença' }) {
  const T = 24, H = T + Math.max(1, grupos.length) * linha + 6, area = W - L - R - 70, max = Math.max(0, ...grupos.flatMap(g => [g.v6 || 0, g.v5 || 0])) || 1, gap = 3;
  let svg = abre(titulo, W, H, grupos.map(g => g.rotulo + ' 6x1 ' + g.t6 + ', 5x2 ' + g.t5 + ' (' + g.delta + ')').join('; '));
  svg += '<text class="an-ax an-ax-h" x="' + (W - 6) + '" y="14" text-anchor="end">' + esc(cabecalho) + '</text>'
    + '<line class="an-base" x1="' + L + '" x2="' + L + '" y1="' + T + '" y2="' + (H - 4) + '"/>';
  grupos.forEach((g, i) => {
    const y0 = T + i * linha, y6 = y0 + (linha - 2 * barra - gap) / 2, y5 = y6 + barra + gap, ym = y6 + barra + gap / 2;
    const w6 = g.v6 > 0 ? Math.max(3, (g.v6 / max) * area) : 0, w5 = g.v5 > 0 ? Math.max(3, (g.v5 / max) * area) : 0;
    const fim = Math.max(w6 + largura(g.t6, 12) + 8, w5 + largura(g.t5, 12) + 8);
    const dw = largura(g.delta, 12.5) + 18, dx = W - 6 - dw, xa = L + fim + 10, xb = dx - 8;
    svg += '<g class="an-col"><title>' + esc((g.dica || g.rotulo) + ' · 6x1 ' + g.t6 + ' · 5x2 ' + g.t5 + ' · ' + g.delta) + '</title>'
      + '<rect class="an-hit" x="0" y="' + y0 + '" width="' + W + '" height="' + linha + '"/>'
      + (i ? '<line class="an-sep" x1="0" x2="' + W + '" y1="' + y0 + '" y2="' + y0 + '"/>' : '')
      + '<text class="an-lab" text-anchor="end">' + tspans(quebrar(g.rotulo, Math.max(8, Math.floor((L - 18) / 7.6))), L - 12, ym + 4.5, 15) + '</text>'
      + (w6 ? barraH(L, y6, w6, barra, 's6') : '') + (w5 ? barraH(L, y5, w5, barra, 's5') : '')
      + '<text class="an-val an-val-sm" x="' + r1(L + w6 + 6) + '" y="' + r1(y6 + barra / 2 + 4) + '">' + esc(g.t6) + '</text>'
      + '<text class="an-val an-val-sm" x="' + r1(L + w5 + 6) + '" y="' + r1(y5 + barra / 2 + 4) + '">' + esc(g.t5) + '</text>'
      + (w6 && w5 && xb - xa > 6 ? '<line class="an-link" x1="' + r1(xa) + '" y1="' + r1(ym) + '" x2="' + r1(xb) + '" y2="' + r1(ym) + '"/>' : '')
      + '<rect class="an-dchip ' + sinal(g.delta) + '" x="' + r1(dx) + '" y="' + r1(ym - 11) + '" width="' + r1(dw) + '" height="22" rx="5"/>'
      + '<text class="an-delta" x="' + r1(dx + dw / 2) + '" y="' + r1(ym + 4.5) + '" text-anchor="middle">' + esc(g.delta) + '</text></g>';
  });
  return svg + '</svg>';
}

// Ranking em barras horizontais (uma série): nome do grupo à esquerda em até 2 linhas, valor escrito no fim da barra.
// itens: [{ rotulo, valor, texto, classe, dica }]. Comprimento pelo valor absoluto.
export function graficoBarras({ titulo, itens, W = 560, L = 200, R = 130, linha = 44, barra = 20, grande = false }) {
  const T = 4, H = T + Math.max(1, itens.length) * linha + 4, max = Math.max(0, ...itens.map(i => Math.abs(i.valor) || 0)) || 1, area = W - L - R, maxLetras = Math.max(8, Math.floor((L - 18) / 7.6));
  let svg = '<svg class="an-chart' + (grande ? ' an-chart-lg' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(titulo + ': ' + itens.map(i => i.rotulo + ' ' + i.texto).join(', ')) + '">';
  svg += '<line class="an-base" x1="' + L + '" x2="' + L + '" y1="' + T + '" y2="' + (H - 4) + '"/>';
  itens.forEach((it, i) => {
    const y0 = T + i * linha, yb = y0 + (linha - barra) / 2, w = it.valor ? Math.max(3, (Math.abs(it.valor) / max) * area) : 0;
    svg += '<g class="an-col"><title>' + esc((it.dica || it.rotulo) + ': ' + it.texto) + '</title><rect class="an-hit" x="0" y="' + y0 + '" width="' + W + '" height="' + linha + '"/>'
      + '<text class="an-lab" text-anchor="end">' + tspans(quebrar(it.rotulo, maxLetras), L - 12, yb + barra / 2 + 4.5, 15) + '</text>'
      + (w > 0 ? barraH(L, yb, w, barra, it.classe) : '')
      + '<text class="an-val" x="' + r1(L + w + 8) + '" y="' + r1(yb + barra / 2 + 5) + '">' + esc(it.texto) + '</text></g>';
  });
  return svg + '</svg>';
}

// Perda de horas: cada linha é uma barra das horas da 6x1 (100%) dividida em horas da 5x2 + déficit, com os valores
// escritos (5x2 dentro da barra, déficit e % à direita). linhas: [{ rotulo, h6, h5, texto5, textoDeficit }].
export function graficoPerda({ titulo, linhas, W = 560, L = 84, R = 150, linha = 66, barra = 40 }) {
  const H = Math.max(1, linhas.length) * linha + 8, area = W - L - R;
  let svg = '<svg class="an-chart an-chart-lg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(titulo + ': ' + linhas.map(l => l.rotulo + ' ' + l.texto5 + ' na 5x2, ' + l.textoDeficit).join('; ')) + '">';
  linhas.forEach((l, i) => {
    const yb = 4 + i * linha + (linha - barra) / 2, cheio = Math.max(l.h6, l.h5) || 1, w5 = Math.max(0, (Math.min(l.h5, l.h6) / cheio) * area), wd = l.h6 > l.h5 ? area - w5 : 0;
    svg += '<g class="an-col"><title>' + esc(l.rotulo + ': 5x2 ' + l.texto5 + ' · ' + l.textoDeficit) + '</title><rect class="an-hit" x="0" y="' + (4 + i * linha) + '" width="' + W + '" height="' + linha + '"/>'
      + '<text class="an-lab" x="' + (L - 12) + '" y="' + r1(yb + barra / 2 + 5) + '" text-anchor="end">' + esc(l.rotulo) + '</text>'
      + (w5 > 0 ? '<rect class="an-bar s5" x="' + L + '" y="' + r1(yb) + '" width="' + r1(Math.max(1, w5 - (wd > 0 ? 2 : 0))) + '" height="' + barra + '" rx="4"/>' : '')
      + (wd > 0 ? '<rect class="an-bar def" x="' + r1(L + w5) + '" y="' + r1(yb) + '" width="' + r1(Math.max(2, wd)) + '" height="' + barra + '" rx="3"/>' : '')
      + (w5 > 90 ? '<text class="an-in" x="' + (L + 12) + '" y="' + r1(yb + barra / 2 + 5) + '">5x2 ' + esc(l.texto5) + '</text>' : '')
      + (wd > 0 ? '<rect class="an-mark def" x="' + r1(L + area + 12) + '" y="' + r1(yb + barra / 2 - 5) + '" width="10" height="10" rx="2"/>' : '')
      + '<text class="an-val an-val-def" x="' + r1(L + area + (wd > 0 ? 28 : 12)) + '" y="' + r1(yb + barra / 2 + 5) + '">' + esc(l.textoDeficit) + '</text></g>';
  });
  return svg + '</svg>';
}
