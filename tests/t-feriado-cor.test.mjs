// Trabalho em feriado: continua a letra T, com cor própria (laranja) no site e nas legendas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const app = read('js/app.js'), html = read('index.html'), css = read('css/style.css');

test('info(): T no feriado ganha a classe th e o título "Trabalho no feriado"; fora do feriado, T comum', () => {
  assert.match(app, /return holidayOf\(e,d\)\?\{c:'t th',t:'● Trabalho no feriado',detail:''\}:\{c:'t',t:'● Trabalho',detail:''\};/);
  // A letra vem da primeira classe: continua T na tela e nas extrações.
  assert.match(app, /const extractCode=\(e,d\)=>SHEET_CODE\[info\(e,d\)\.c\.split\(' '\)\[0\]\]\?\?'';/);
  // Aviso e descanso obrigatório continuam com as cores deles (vêm antes).
  const body = app.slice(app.indexOf("if(c==='T'){"), app.indexOf("c:'t th'"));
  assert.match(body, /c:'bad'/);
  assert.match(body, /c:'exception'/);
});

test('cor laranja (claro e escuro) e legendas', () => {
  assert.match(css, /--thb: #fdba74;\r?\n\s+--tht: #7c2d12;/);
  assert.match(css, /--thb: #7a3b12; --tht: #ffe1c7;/);
  assert.match(css, /td\.t\.th, td\.t\.th \.cell-status, \.status-pill\.t\.th, \.gen-grid td\.HT, \.sheet-legend b\.th \{ background: var\(--thb\); color: var\(--tht\); \}/);
  assert.match(html, /<span class="lg-work">● Trabalho<\/span><span class="lg-th">● Trabalho no feriado<\/span>/);
  assert.match(app, /<b>T<\/b> Trabalho <b class="th">T<\/b> Trabalho no feriado <b class="d">D<\/b> DSR/);
});

test('legenda da Tabela: D verde e FE amarelo pela classe da letra, não pela posição', () => {
  assert.match(app, /<b class="d">D<\/b> DSR <b class="v">F<\/b> Férias <b class="fe">FE<\/b> Feriado/);
  assert.match(css, /\.sheet-legend b\.d \{ background: var\(--d-bg\); color: var\(--d-tx\); \}/);
  assert.match(css, /\.sheet-legend b\.fe \{ background: var\(--holiday-bg\); color: var\(--holiday-text\); \}/);
  assert.doesNotMatch(css, /\.sheet-legend b:nth-of-type/, 'cor pela posição quebra quando entra um item novo');
});
