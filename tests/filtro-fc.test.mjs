// Filtro de DSR: opção "Falta dar FC" (quem trabalhou em feriado no ciclo exibido e ainda não tem a FC lançada).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const app = read('js/app.js'), html = read('index.html');

test('filtro de DSR: opção "Falta dar FC" com a contagem do ciclo exibido', () => {
  assert.match(html, /<option value="fc-pending" data-label="Falta dar FC \(trabalhou no feriado\)">Falta dar FC \(trabalhou no feriado\)<\/option><\/select>/);
  assert.match(app, /const fcPending=e=>\{const s=fcSaldo\(e,extractCycle\(\)\.start\);return s\.trab>s\.fc\};/);
  assert.match(app, /dsrFilter==='fc-pending'\?fcPending\(e\):/);
  assert.match(app, /select\.options\[6\]\.textContent=select\.options\[6\]\.dataset\.label\+' \('\+base\.filter\(fcPending\)\.length\+'\)';/);
  assert.match(app, /'fc-pending':'Falta dar FC'\}\[dsrFilter\]/, 'aparece nos filtros da extração');
});

test('Tabela: com o filtro, o feriado trabalhado fica destacado e o título mostra o saldo de FC', () => {
  assert.match(app, /const fcMark=d=>fcS&&\+d>=\+cycle\.start&&\+d<=\+cycle\.end&&rawSt\(e\.id,d\)==='T'&&holidayOf\(e,d\);/);
  assert.match(app, /\(fcM\?' fc-due':''\)/);
  assert.match(app, /' · feriado trabalhado: '\+fcTexto\(fcS\)\+\(fcS\.livre\?' · falta lançar '\+fcS\.livre\+' FC':''\)/);
  assert.match(read('css/style.css'), /\.cycle-sheet td\.c\.fc-due \{ box-shadow: inset 0 0 0 2px var\(--cbt\); \}/);
});

test('logins de consulta continuam sem o filtro de DSR', () => {
  assert.match(app, /\$\('#dsrFilter'\)\.hidden=soConsulta\(\);if\(soConsulta\(\)\)\{dsrFilter='all';return\}/);
});
