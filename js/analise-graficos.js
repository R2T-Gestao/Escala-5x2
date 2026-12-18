// Gráficos da página Análise (SVG em texto, sem bibliotecas), no padrão de painel empresarial: grade leve, rótulo de
// dados em cada barra, cores fixas por série (6x1, 5x2, déficit, 5x2 com adicionais) e dica com o valor ao passar o
// mouse (<title>). As cores vêm do CSS (classes s6, s5, def, apos); nada de estilo em linha, para a página e o HTML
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

// Colunas comparativas (6x1 → 5x2 → 5x2 com adicionais) com uma linha ligando o topo das barras e a diferença entre
// elas num selo no meio. itens: [{ rotulo, valor, texto, classe }]; ligacoes[i] = { texto, sub } entre o item i e o
// i + 1 (null = só a linha). eixo = como escrever os valores do eixo.
export function graficoColunas({ titulo, itens, ligacoes = [], eixo = v => String(v), W = 560, H = 340 }) {
  const L = 62, R = 14, T = 34, B = 54, ph = H - T - B, n = Math.max(1, itens.length), slot = (W - L - R) / n, bw = Math.min(118, slot * 0.5);
  const { topo, passos } = escalaEixo(Math.max(0, ...itens.map(i => i.valor || 0)));
  const y = v => T + ph * (1 - Math.max(0, v) / topo), base = T + ph;
  let svg = abre(titulo, W, H, itens.map(i => i.rotulo + ' ' + i.texto).join(', '));
  for (const p of passos) svg += '<line class="an-grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + r1(y(p)) + '" y2="' + r1(y(p)) + '"/><text class="an-ax" x="' + (L - 8) + '" y="' + r1(y(p) + 4) + '" text-anchor="end">' + esc(eixo(p)) + '</text>';
  const pos = itens.map((it, i) => ({ x: L + slot * i + (slot - bw) / 2, y: y(it.valor || 0) }));
  itens.forEach((it, i) => {
    const { x, y: yt } = pos[i], h = base - yt;
    svg += '<g class="an-col"><title>' + esc(it.rotulo + ': ' + it.texto) + '</title><rect class="an-hit" x="' + r1(L + slot * i) + '" y="' + T + '" width="' + r1(slot) + '" height="' + (ph + B) + '"/>'
      + (h > 0.5 ? coluna(x, yt, bw, h, it.classe) : '')
      + '<text class="an-val" x="' + r1(x + bw / 2) + '" y="' + r1(yt - 9) + '" text-anchor="middle">' + esc(it.texto) + '</text>'
      + '<text class="an-cat" text-anchor="middle">' + tspans(quebrar(it.rotulo, 18), r1(x + bw / 2), base + 22, 16) + '</text></g>';
  });
  // Linha ligando as barras e a diferença no vão entre elas.
  for (let i = 0; i < itens.length - 1; i++) {
    const a = pos[i], b = pos[i + 1], x1 = a.x + bw, x2 = b.x, lig = ligacoes[i];
    svg += '<g class="an-ligacao"><line class="an-link" x1="' + r1(x1) + '" y1="' + r1(a.y) + '" x2="' + r1(x2) + '" y2="' + r1(b.y) + '"/>'
      + '<circle class="an-link-dot" cx="' + r1(x1) + '" cy="' + r1(a.y) + '" r="4"/><circle class="an-link-dot" cx="' + r1(x2) + '" cy="' + r1(b.y) + '" r="4"/>';
    if (lig?.texto) {
      const w = Math.max(largura(lig.texto, 13), largura(lig.sub || '', 11.5)) + 16, h = lig.sub ? 38 : 24, xm = (x1 + x2) / 2;
      let ym = Math.max(a.y, b.y) + 16;
      if (ym + h > base - 4) ym = Math.min(a.y, b.y) - h - 22;
      svg += '<rect class="an-pill" x="' + r1(xm - w / 2) + '" y="' + r1(ym) + '" width="' + r1(w) + '" height="' + h + '" rx="7"/>'
        + '<text class="an-pill-t" x="' + r1(xm) + '" y="' + r1(ym + 16) + '" text-anchor="middle">' + esc(lig.texto) + '</text>'
        + (lig.sub ? '<text class="an-pill-s" x="' + r1(xm) + '" y="' + r1(ym + 31) + '" text-anchor="middle">' + esc(lig.sub) + '</text>' : '');
    }
    svg += '</g>';
  }
  return svg + '<line class="an-base" x1="' + L + '" x2="' + (W - R) + '" y1="' + base + '" y2="' + base + '"/></svg>';
}

// 6x1 × 5x2 por grupo (Agrupar por): duas barras por grupo, uma linha ligando a ponta de uma à da outra e a
// diferença à direita. grupos: [{ rotulo, v6, v5, t6, t5, delta, dica }].
export function graficoGrupos({ titulo, grupos, W = 640, L = 210, R = 128, linha = 60, barra = 18 }) {
  const T = 6, H = T + Math.max(1, grupos.length) * linha + 4, area = W - L - R, max = Math.max(0, ...grupos.flatMap(g => [g.v6 || 0, g.v5 || 0])) || 1, gap = 5;
  let svg = abre(titulo, W, H, grupos.map(g => g.rotulo + ' 6x1 ' + g.t6 + ', 5x2 ' + g.t5 + ' (' + g.delta + ')').join('; '));
  svg += '<line class="an-base" x1="' + L + '" x2="' + L + '" y1="' + T + '" y2="' + (H - 4) + '"/>';
  grupos.forEach((g, i) => {
    const y0 = T + i * linha, y6 = y0 + (linha - 2 * barra - gap) / 2, y5 = y6 + barra + gap;
    const w6 = g.v6 > 0 ? Math.max(3, (g.v6 / max) * area) : 0, w5 = g.v5 > 0 ? Math.max(3, (g.v5 / max) * area) : 0;
    const dentro6 = w6 > largura(g.t6, 12.5) + 16, dentro5 = w5 > largura(g.t5, 12.5) + 16;
    const val = (w, yb, t, dentro) => '<text class="' + (dentro ? 'an-in an-in-sm' : 'an-val an-val-sm') + '" x="' + r1(dentro ? L + w - 8 : L + w + 7) + '" y="' + r1(yb + barra / 2 + 4.5) + '"' + (dentro ? ' text-anchor="end"' : '') + '>' + esc(t) + '</text>';
    const fim = Math.max(w6 + (dentro6 ? 0 : largura(g.t6, 12.5) + 10), w5 + (dentro5 ? 0 : largura(g.t5, 12.5) + 10));
    svg += '<g class="an-col"><title>' + esc((g.dica || g.rotulo) + ' · 6x1 ' + g.t6 + ' · 5x2 ' + g.t5 + ' · ' + g.delta) + '</title>'
      + '<rect class="an-hit" x="0" y="' + y0 + '" width="' + W + '" height="' + linha + '"/>'
      + (i ? '<line class="an-sep" x1="0" x2="' + W + '" y1="' + y0 + '" y2="' + y0 + '"/>' : '')
      + '<text class="an-lab" text-anchor="end">' + tspans(quebrar(g.rotulo, Math.max(8, Math.floor((L - 18) / 8.6))), L - 12, y0 + linha / 2 + 5, 16) + '</text>'
      + (w6 ? barraH(L, y6, w6, barra, 's6') : '') + (w5 ? barraH(L, y5, w5, barra, 's5') : '')
      + val(w6, y6, g.t6, dentro6) + val(w5, y5, g.t5, dentro5)
      + (w6 && w5 ? '<line class="an-link" x1="' + r1(L + w6) + '" y1="' + r1(y6 + barra / 2) + '" x2="' + r1(L + w5) + '" y2="' + r1(y5 + barra / 2) + '"/>'
        + '<circle class="an-link-dot" cx="' + r1(L + w6) + '" cy="' + r1(y6 + barra / 2) + '" r="3.5"/><circle class="an-link-dot" cx="' + r1(L + w5) + '" cy="' + r1(y5 + barra / 2) + '" r="3.5"/>' : '')
      + '<text class="an-delta" x="' + r1(L + Math.min(fim + 12, area + 12)) + '" y="' + r1(y5 + 1) + '">' + esc(g.delta) + '</text></g>';
  });
  return svg + '</svg>';
}

// Ranking em barras horizontais (uma série): nome do grupo à esquerda em até 2 linhas, valor escrito no fim da barra.
// itens: [{ rotulo, valor, texto, classe, dica }]. Comprimento pelo valor absoluto.
export function graficoBarras({ titulo, itens, W = 560, L = 210, R = 130, linha = 48, barra = 24, grande = false }) {
  const T = 4, H = T + Math.max(1, itens.length) * linha + 4, max = Math.max(0, ...itens.map(i => Math.abs(i.valor) || 0)) || 1, area = W - L - R, maxLetras = Math.max(8, Math.floor((L - 18) / 8.6));
  let svg = '<svg class="an-chart' + (grande ? ' an-chart-lg' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(titulo + ': ' + itens.map(i => i.rotulo + ' ' + i.texto).join(', ')) + '">';
  svg += '<line class="an-base" x1="' + L + '" x2="' + L + '" y1="' + T + '" y2="' + (H - 4) + '"/>';
  itens.forEach((it, i) => {
    const y0 = T + i * linha, yb = y0 + (linha - barra) / 2, w = it.valor ? Math.max(3, (Math.abs(it.valor) / max) * area) : 0;
    svg += '<g class="an-col"><title>' + esc((it.dica || it.rotulo) + ': ' + it.texto) + '</title><rect class="an-hit" x="0" y="' + y0 + '" width="' + W + '" height="' + linha + '"/>'
      + '<text class="an-lab" text-anchor="end">' + tspans(quebrar(it.rotulo, maxLetras), L - 12, yb + barra / 2 + 5, 16) + '</text>'
      + (w > 0 ? barraH(L, yb, w, barra, it.classe) : '')
      + '<text class="an-val" x="' + r1(L + w + 9) + '" y="' + r1(yb + barra / 2 + 5.5) + '">' + esc(it.texto) + '</text></g>';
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
      + '<text class="an-lab" x="' + (L - 12) + '" y="' + r1(yb + barra / 2 + 5.5) + '" text-anchor="end">' + esc(l.rotulo) + '</text>'
      + (w5 > 0 ? '<rect class="an-bar s5" x="' + L + '" y="' + r1(yb) + '" width="' + r1(w5 - (wd > 0 ? 1 : 0)) + '" height="' + barra + '" rx="4"/>' : '')
      + (wd > 0 ? '<rect class="an-bar def" x="' + r1(L + w5 + 1) + '" y="' + r1(yb) + '" width="' + r1(Math.max(1, wd - 1)) + '" height="' + barra + '" rx="4"/>' : '')
      + (w5 > 90 ? '<text class="an-in" x="' + (L + 12) + '" y="' + r1(yb + barra / 2 + 5.5) + '">5x2 ' + esc(l.texto5) + '</text>' : '')
      + '<text class="an-val an-val-def" x="' + r1(L + area + 10) + '" y="' + r1(yb + barra / 2 + 5.5) + '">' + esc(l.textoDeficit) + '</text></g>';
  });
  return svg + '</svg>';
}
