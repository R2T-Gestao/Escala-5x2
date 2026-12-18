// Escalas › Tabela: coluna Equipe (equipe da escala, 041) entre Colaborador e Sexo, linhas agrupadas por equipe na
// ordem das equipes (ITABUNA - 1, ITABUNA - 2...), presa à esquerda ao rolar para o lado, e a tabela mais larga.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SEM_EQUIPE, equipeDe, compararEquipes, ordenarPorEquipe } from '../js/equipes-escala.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const app = read('js/app.js'), css = read('css/style.css');

test('ordem das equipes: pelo nome, números em ordem numérica, sem equipe por último', () => {
  const nomes = ['ITABUNA - 2', '', 'BARREIRAS - 1', 'ITABUNA - 10', 'ITABUNA - 1', 'Itabuna - 3', 'EUNÁPOLIS - 1', null];
  assert.deepEqual([...nomes].sort(compararEquipes),
    ['BARREIRAS - 1', 'EUNÁPOLIS - 1', 'ITABUNA - 1', 'ITABUNA - 2', 'Itabuna - 3', 'ITABUNA - 10', '', null]);
  assert.equal(equipeDe({ equipe_escala: '  ITABUNA - 1 ' }), 'ITABUNA - 1');
  assert.equal(equipeDe({}), '');
  assert.equal(SEM_EQUIPE, 'Sem equipe');
});

test('agrupa por equipe sem mudar a ordem das pessoas dentro de cada equipe', () => {
  const pessoas = [
    { name: 'ZAQUEL', equipe_escala: 'ITABUNA - 2' },
    { name: 'ANA' },
    { name: 'PATRICK', equipe_escala: 'ITABUNA - 1' },
    { name: 'MARCELO', equipe_escala: 'ITABUNA - 2' },
    { name: 'JOSSIEL', equipe_escala: 'ITABUNA - 1' },
    { name: 'BRUNO', equipe_escala: '' }
  ];
  const ordem = ordenarPorEquipe(pessoas);
  assert.deepEqual(ordem.map(p => p.name), ['PATRICK', 'JOSSIEL', 'ZAQUEL', 'MARCELO', 'ANA', 'BRUNO']);
  assert.equal(pessoas[0].name, 'ZAQUEL');   // não altera a lista original
});

test('tabela: coluna Equipe entre Colaborador e Sexo, só quando alguém mostrado tem equipe', () => {
  assert.match(app, /import \{ SEM_EQUIPE, equipeDe, compararEquipes, ordenarPorEquipe \} from '\.\/equipes-escala\.js\?v=/);
  assert.match(app, /const shownEmps=viewEmps\(\),withTeam=shownEmps\.some\(e=>equipeDe\(e\)\),tEmps=withTeam\?ordenarPorEquipe\(shownEmps\):shownEmps;/);
  assert.match(app, /Colaborador <small>'\+tEmps\.length\+'<\/small><\/th>'\r?\n\s+\+\(withTeam\?'<th scope="col" class="eq-col" rowspan="2">Equipe<\/th>':''\)\+'<th scope="col" class="sx-col" rowspan="2">Sexo<\/th>'/);
  assert.match(app, /<\/th>'\r?\n\s+\+\(withTeam\?'<td class="eq-col'\+\(team\?'':' none'\)\+'"[^\n]*esc\(team\|\|SEM_EQUIPE\)\+'<\/td>':''\)\+'<td class="sx-col">'/);
  // Linha de separação na primeira pessoa de cada equipe.
  assert.match(app, /teamStart=withTeam&&prevTeam!==null&&team!==prevTeam/);
  assert.match(app, /teamStart\?'eq-first':''/);
  assert.match(css, /\.cycle-sheet tbody tr\.eq-first > \* \{ border-top: 2px solid var\(--sh-sep\); \}/);
  // Lista do filtro Equipe na mesma ordem das equipes da tabela.
  assert.match(app, /sort\(kind==='team'\?compararEquipes:/);
});

test('coluna Equipe presa à esquerda (depois do nome) ao rolar a grade para o lado', () => {
  assert.match(css, /\.cycle-sheet \.eq-col \{ position: sticky; left: var\(--nm-w\);/);
  assert.match(css, /\.cycle-sheet th\.nm \{ position: sticky; left: 0; z-index: 2; width: var\(--nm-w\); min-width: var\(--nm-w\); max-width: var\(--nm-w\); \}/);
  assert.match(css, /\.cycle-sheet thead tr\.wk-row th\.eq-col \{ z-index: 6; left: var\(--nm-w\);/);
  assert.match(css, /\.cycle-sheet thead tr\.count-row td\.eq-col \{ z-index: 5; left: var\(--nm-w\); \}/);
  // Dias com largura mínima de leitura: se não couberem, a caixa rola para o lado (scroll-x, ligado pelo app.js).
  assert.match(css, /\.cycle-sheet \{ width: 100%; min-width: calc\(var\(--nm-w\) \+ var\(--eq-on\) \+ var\(--sx-w\) \+ var\(--dsr-w\) \+ var\(--days, 35\) \* var\(--day-min\)\); table-layout: fixed; \}/);
  assert.match(css, /\.cycle-sheet-wrap\.scroll-x \{ max-height: calc\(100vh - 120px\); overflow: auto; \}/);
  assert.match(css, /\.cycle-sheet-wrap\.scroll-x \.cycle-sheet \{ --sticky-top: 0px; \}/);
  assert.match(app, /style="--days:'\+days\.length\+'"/);
  assert.match(app, /wrap\.classList\.toggle\('scroll-x',sheet\.offsetWidth>wrap\.clientWidth\+1\)/);
  assert.match(app, /window\.addEventListener\('resize',/);
});

test('Tabela usa a largura da janela (página mais larga só na Tabela de Escalas)', () => {
  assert.match(app, /const on=page==='schedule'&&mode==='t';\r?\n\s+document\.body\.classList\.toggle\('sheet-wide',on\);/);
  assert.match(app, /\$\('\.lg'\)\.hidden=mode==='t';\r?\n\s+wideSheet\(\);/);
  assert.match(app, /if\(page==='analysis'\)analysisPage\.show\(\);\r?\n\s+wideSheet\(\);/);
  assert.match(css, /body\.sheet-wide main \{ max-width: none;/);
});
