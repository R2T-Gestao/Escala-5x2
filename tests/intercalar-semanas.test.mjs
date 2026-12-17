// Gerar escala → Padrão de grupo: "Intercalar a cada semana" reveza as linhas (ou equipes) do desenho semana a semana,
// para o sábado e o domingo de trabalho não ficarem sempre com os mesmos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gerarPorGrupo, linhaNaSemana, semanaDoRevezamento, seguidasIntercalando } from '../js/modalidades-escala.js?v=intercalar';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
// Linha 1: trabalha o fim de semana (DSR quarta e quinta). Linha 2: DSR sábado e domingo.
const DESENHO = { pessoas: 2, semanas: 1, dias: ['1100111', '1111100'] };
const start = new Date(2027, 0, 16), end = new Date(2027, 1, 15);
const team = n => Array.from({ length: n }, (_, k) => ({ id: 'p' + k, nome: 'Pessoa ' + k, sexo: 'M', equipe: 'Setor ' + 'AB'[k % 2] }));
const sabados = (res, pi) => res.days.flatMap((d, i) => d.inPeriod && d.dow === 5 ? [res.desenho(pi, i)] : []);

test('semana do revezamento: contada a partir da segunda 14/12/2026, troca na segunda-feira', () => {
  assert.equal(semanaDoRevezamento(new Date(2026, 11, 14)), 0);
  assert.equal(semanaDoRevezamento(new Date(2026, 11, 20)), 0);   // domingo: mesma semana
  assert.equal(semanaDoRevezamento(new Date(2026, 11, 21)), 1);
  assert.equal(semanaDoRevezamento(new Date(2026, 11, 13)), -1);
  assert.deepEqual([0, 1, 2, 3].map(w => linhaNaSemana(0, new Date(2026, 11, 14 + 7 * w), 3)), [0, 1, 2, 0]);
  assert.deepEqual([0, 1].map(w => linhaNaSemana(1, new Date(2026, 11, 14 + 7 * w), 2)), [1, 0]);
});

test('sem intercalar, a linha 1 trabalha todo sábado; intercalando, o sábado de trabalho alterna a cada semana', () => {
  for (const porEquipe of [false, true]) {
    const fixo = gerarPorGrupo({ employees: team(2), padrao: DESENHO, start, end, porEquipe, tentativas: 1 });
    assert.ok(sabados(fixo, 0).every(c => c === 'T'), 'sem intercalar');
    const rod = gerarPorGrupo({ employees: team(2), padrao: DESENHO, start, end, porEquipe, intercalar: true, tentativas: 1 });
    assert.equal(rod.intercalar, true);
    for (const pi of [0, 1]) {
      const s = sabados(rod, pi);
      s.forEach((c, w) => w && assert.notEqual(c, s[w - 1], `pessoa ${pi}, sábado ${w}`));
    }
    // Em todo sábado, um trabalha e o outro folga (o desenho continua cobrindo o dia).
    sabados(rod, 0).forEach((c, w) => assert.notEqual(c, sabados(rod, 1)[w]));
  }
});

test('aviso de dias seguidos na troca de semana', () => {
  // Linha 1 (DSR seg/ter, trabalha qua–dom) → linha 2 (trabalha seg–sex): 5 + 5 = 10 dias seguidos, para quem
  // começa em qualquer das duas (o revezamento volta à linha 1 depois da 2).
  assert.deepEqual(seguidasIntercalando({ pessoas: 2, semanas: 1, dias: ['0011111', '1111100'] }), [10, 10]);
  // Desenho do teste acima: na troca da linha 2 (seg–sex) para a 1 (DSR qua/qui) junta 5 + 3 = 8 dias.
  assert.deepEqual(seguidasIntercalando(DESENHO), [8, 8]);
  // Revezando o domingo com DSR na segunda da outra linha, a troca não passa de 5 dias seguidos.
  assert.deepEqual(seguidasIntercalando({ pessoas: 2, semanas: 1, dias: ['1100111', '0111110'] }), [5, 5]);
});

test('tela: opção no passo do desenho, levada para a geração, com explicação e selo na prévia', () => {
  const html = read('index.html'), page = read('js/generator-page.js');
  assert.match(html, /<input type="checkbox" id="grRodizio" aria-describedby="grRodizioHint">/);
  assert.match(page, /intercalar: \$\('#grRodizio'\)\.checked,/);
  assert.match(page, /intercalar: conf\.intercalar,/);
  assert.match(page, /\$\('#grRodizio'\)\.addEventListener\('change', \(\) => renderGroup\(\)\);/);
  assert.match(page, /faz os dias da \$\{nomeLinha\(linhaNaSemana\(k, s, p\.pessoas\)\)\}/);
  assert.match(page, /Intercalado a cada semana<\/span>/);
});
