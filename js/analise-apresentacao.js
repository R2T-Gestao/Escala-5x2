// "Baixar apresentação em HTML" da página Análise: um arquivo .html único (estilos embutidos, sem scripts, sem
// links externos) com as configurações escolhidas e as duas visões (dias trabalhados e déficit de horas), para enviar
// e abrir em qualquer navegador. A marcação dos cards, gráficos e tabelas é a mesma da página (já escapada).
import { esc } from './analise-graficos.js?v=visoes';

// Tema claro fixo, com as mesmas cores das séries da página (validadas para daltonismo).
const CSS = `
:root{--navy:#14284b;--tx:#1d2733;--mut:#5d6b7c;--bd:#dfe5ee;--soft:#f6f8fb;--head:#eef2f8;--card:#fff;
--an-6:#3346b8;--an-5:#1a8cf0;--an-def:#e0642c;--an-apos:#00a888}
*{box-sizing:border-box}
body{margin:0;background:#f3f5f9;color:var(--tx);font:14px/1.45 "Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif}
main{max-width:1280px;margin:0 auto;padding:28px 24px 40px}
header.ap-capa{padding:24px 26px;border-radius:14px;background:var(--navy);color:#fff}
.ap-capa span{opacity:.8;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}
.ap-capa h1{margin:6px 0 4px;font-size:26px}
.ap-capa p{margin:0;opacity:.88}
section.ap-bloco{margin-top:18px;padding:18px 20px;border:1px solid var(--bd);border-radius:14px;background:var(--card)}
.ap-bloco>h2{margin:0 0 4px;color:var(--navy);font-size:20px}
.ap-bloco>p.ap-sub{margin:0 0 14px;color:var(--mut)}
.ap-bloco h3{margin:22px 0 10px;color:var(--navy);font-size:16px}
.ap-config{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px;margin:0}
.ap-config div{padding:10px 12px;border:1px solid var(--bd);border-radius:10px;background:var(--soft)}
.ap-config dt{color:var(--mut);font-size:12px;font-weight:700}
.ap-config dd{margin:2px 0 0;color:var(--navy);font-weight:650;overflow-wrap:anywhere}
.an-legend{display:flex;flex-wrap:wrap;gap:8px 16px;margin:0 0 14px;font-size:13px;font-weight:650}
.an-legend span{display:inline-flex;align-items:center;gap:6px}
.an-legend i{width:12px;height:12px;border-radius:3px}
.an-legend i.s6{background:var(--an-6)}.an-legend i.s5{background:var(--an-5)}.an-legend i.def{background:var(--an-def)}.an-legend i.apos{background:var(--an-apos)}
.an-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin:0 0 18px}
@media (max-width:900px){.an-cards{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:560px){.an-cards{grid-template-columns:1fr}.an-fig{overflow-x:auto}.an-fig .an-chart{min-width:470px}.an-fig-wide .an-chart{min-width:760px}}
.an-card{position:relative;display:grid;align-content:start;gap:6px;padding:16px 18px 15px;overflow:hidden;border:1px solid var(--bd);border-radius:12px;background:var(--card)}
.an-card::before{position:absolute;top:0;right:0;left:0;height:4px;background:var(--navy);content:''}
.an-card.s6::before{background:var(--an-6)}.an-card.s5::before{background:var(--an-5)}
.an-card.par::before{background:linear-gradient(90deg,var(--an-6) 50%,var(--an-5) 50%)}
.an-card.perda::before{background:var(--an-def)}.an-card.pres::before,.an-card.ok::before{background:var(--an-apos)}
.an-card-t{color:var(--mut);font-size:13px;font-weight:700}
.an-card strong{color:var(--navy);font-size:34px;line-height:1.05;font-variant-numeric:tabular-nums}
.an-card em{color:var(--mut);font-size:12px;font-style:normal;line-height:1.4}
.an-pair{display:flex;flex-wrap:wrap;gap:6px 22px;align-items:flex-end}
.an-pair div{display:grid}
.an-pair small{color:var(--mut);font-size:11.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase}
.an-pair b{color:var(--navy);font-size:26px;line-height:1.1;font-variant-numeric:tabular-nums}
.an-charts{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,520px),1fr));gap:16px}
.an-fig-wide{grid-column:1/-1}
.an-fig-wide .an-chart{max-width:1100px}
.ap-tabela{margin-top:16px}
.an-fig{margin:0;padding:14px 16px 10px;border:1px solid var(--bd);border-radius:10px;background:var(--card);break-inside:avoid}
.an-fig figcaption{display:grid;gap:2px;margin-bottom:8px}
.an-fig figcaption strong{color:var(--navy);font-size:15px}
.an-fig figcaption span{color:var(--mut);font-size:12.5px}
.an-fig .an-legend{margin:0 0 6px;font-size:12px}
.an-chart{display:block;width:100%;height:auto;font-family:inherit}
.an-chart .an-grid{stroke:#e8ecf2;stroke-width:1}
.an-chart .an-base{stroke:#b9c3d0;stroke-width:1}
.an-chart .an-sep{stroke:#eef1f5;stroke-width:1}
.an-chart .an-ax{fill:var(--mut);font-size:12px}
.an-chart .an-lab,.an-chart .an-cat{fill:var(--tx);font-size:13.5px;font-weight:600}
.an-chart .an-cat{font-size:14px;font-weight:700}
.an-chart .an-val{fill:var(--navy);font-size:15px;font-weight:800}
.an-chart .an-val-sm{font-size:12.5px;font-weight:750}
.an-chart .an-in{fill:#fff;font-size:14px;font-weight:800}
.an-chart .an-in-sm{font-size:12.5px;font-weight:750}
.an-chart .an-delta{fill:var(--navy);font-size:13px;font-weight:800}
.an-chart .an-bar.s6{fill:var(--an-6)}.an-chart .an-bar.s5{fill:var(--an-5)}.an-chart .an-bar.def{fill:var(--an-def)}.an-chart .an-bar.apos{fill:var(--an-apos)}
.an-chart .an-val-def{fill:var(--an-def)}
.an-chart .an-link{stroke:#4b5b70;stroke-width:2;stroke-dasharray:5 4}
.an-chart .an-link-dot{fill:#fff;stroke:#4b5b70;stroke-width:2}
.an-chart .an-pill{fill:#fff;stroke:#c9d2de;stroke-width:1}
.an-chart .an-pill-t{fill:var(--navy);font-size:13px;font-weight:800}
.an-chart .an-pill-s{fill:var(--mut);font-size:11.5px;font-weight:700}
.an-chart .an-hit{fill:transparent}
.an-table-wrap{max-width:100%;overflow:auto;border:1px solid var(--bd);border-radius:10px}
.an-table{width:100%;border-collapse:collapse;font-size:12.5px}
.an-table th{padding:8px 10px;border-bottom:1px solid var(--bd);background:var(--head);color:var(--navy);text-align:left;vertical-align:bottom}
.an-table td{padding:7px 10px;border-bottom:1px solid var(--bd);white-space:nowrap}
.an-table tbody tr:nth-child(even) td{background:var(--soft)}
.an-table.an-num td:not(:first-child),.an-table.an-num th:not(:first-child){text-align:right;font-variant-numeric:tabular-nums}
.an-table tfoot td{border-top:2px solid var(--bd);background:var(--head);color:var(--navy);font-weight:750}
.an-table.an-deficit td:nth-child(3){color:var(--mut);white-space:normal}
.an-text ul{margin:0;padding-left:18px;display:grid;gap:6px;line-height:1.5}
.an-vazio{color:var(--mut)}
footer{margin-top:18px;color:var(--mut);font-size:12px;text-align:center}
@media print{body{background:#fff}main{padding:0}section.ap-bloco{break-inside:auto}}
`;

// config: [[rótulo, valor]]; vistas: [{ titulo, sub, legenda, html }]; detalhes: [{ titulo, html }].
export function montarApresentacao({ titulo, subtitulo, config = [], vistas = [], detalhes = [], carimbo = '' }) {
  return '<!DOCTYPE html>\n<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
    + '<title>' + esc(titulo) + '</title><style>' + CSS + '</style></head><body><main>'
    + '<header class="ap-capa"><span>Análise 6x1 × 5x2</span><h1>' + esc(titulo) + '</h1><p>' + esc(subtitulo) + '</p></header>'
    + '<section class="ap-bloco"><h2>Configurações da análise</h2><p class="ap-sub">Filtros e premissas usados nos resultados abaixo.</p><dl class="ap-config">'
    + config.map(([r, v]) => '<div><dt>' + esc(r) + '</dt><dd>' + esc(v) + '</dd></div>').join('') + '</dl></section>'
    + vistas.map(v => '<section class="ap-bloco"><h2>' + esc(v.titulo) + '</h2>' + (v.sub ? '<p class="ap-sub">' + esc(v.sub) + '</p>' : '') + (v.legenda || '') + v.html + '</section>').join('')
    + detalhes.map(d => '<section class="ap-bloco"><h2>' + esc(d.titulo) + '</h2>' + d.html + '</section>').join('')
    + '<footer>' + esc(carimbo) + '</footer></main></body></html>';
}

// Baixa o texto como arquivo .html (o navegador salva; nada vai para o servidor).
export function baixarHtml(nome, html, doc = globalThis.document) {
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' })), a = doc.createElement('a');
  a.href = url; a.download = nome; a.hidden = true;
  doc.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
