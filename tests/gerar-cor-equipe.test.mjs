// Gerar escala "Por equipe": nomes agrupados por equipe (de cima para baixo) e cada equipe com a sua cor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gerarPorGrupo } from '../js/modalidades-escala.js?v=cor-equipe';
import { novoPadrao } from '../js/padrao-grupo.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const page = read('js/generator-page.js'), css = read('css/style.css');

test('gerarPorGrupo informa a equipe de cada funcionário só no modo Por equipe', () => {
  const employees = ['a', 'b', 'c', 'd'].map((id, k) => ({ id, nome: 'Pessoa ' + id.toUpperCase(), sexo: k % 2 ? 'F' : 'M', equipe: 'Setor ' + (k % 2 ? 'B' : 'A') }));
  const base = { employees, padrao: novoPadrao(2, 1), start: new Date(2027, 0, 16), end: new Date(2027, 1, 15), tentativas: 1 };
  const eq = gerarPorGrupo({ ...base, porEquipe: true });
  assert.deepEqual(Object.keys(eq.equipePorId).sort(), ['a', 'b', 'c', 'd']);
  employees.forEach((e, pi) => assert.equal(eq.equipePorId[e.id], eq.atribuicao[pi].linha));
  assert.equal(gerarPorGrupo({ ...base, porEquipe: false }).equipePorId, null);
});

test('prévia e passo 3: ordem por equipe, etiqueta "Equipe N" e cor da equipe', () => {
  assert.match(page, /if \(res\.equipePorId\) ordem\.sort\(\(a, b\) => \(eqDe\(employees\[a\]\) \?\? 99\) - \(eqDe\(employees\[b\]\) \?\? 99\) \|\| a - b\);/);
  assert.match(page, /class="eq-row eq\$\{eq % 10\}\$\{novaEquipe \? ' eq-first' : ''\}"/);
  assert.match(page, /<span class="eq-tag">Equipe \$\{eq \+ 1\}<\/span>/);
  assert.match(page, /if \(eq\) ordemPick\.sort\(\(x, y\) => atrib\[x\]\.linha - atrib\[y\]\.linha \|\| x - y\);/);
  // 10 cores (o desenho vai até 10 equipes); o texto fica na cor do texto, a cor da equipe só no fundo e na faixa.
  for (let k = 1; k < 10; k++) assert.match(css, new RegExp(`\\.eq-row\\.eq${k} \\{ --eqc: #[0-9a-f]{6}; \\}`));
  assert.match(css, /\.eq-tag \{[^}]*color: var\(--tx\);/);
  assert.match(css, /\.gen-grid tr\.eq-row th\.nm \{ background: color-mix\(in srgb, var\(--eqc\) 12%, var\(--card\)\); box-shadow: inset 5px 0 0 var\(--eqc\);/);
});
