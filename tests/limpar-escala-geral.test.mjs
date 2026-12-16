// "Limpar escala" (apagar em massa num período) só para o login geral; Dias fixos continua para quem lança escala.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const app = read('js/app.js'), fixed = read('js/escala-fixa.js');
// escala-fixa.js importa data.js (precisa do navegador): as duas funções são lidas do código-fonte.
const fn = name => new Function('return ' + fixed.match(new RegExp('export const ' + name + ' = (role => [^;]+);'))[1])();
const canClearSchedule = fn('canClearSchedule'), canFixDays = fn('canFixDays');

test('Limpar escala: só o perfil geral', () => {
  assert.equal(canClearSchedule('geral'), true);
  for (const r of ['administrador', 'gestor', 'gerente', 'diretoria', 'gestor_consulta', '', undefined]) assert.equal(canClearSchedule(r), false, String(r));
  // Dias fixos não muda.
  for (const r of ['geral', 'administrador', 'gestor']) assert.equal(canFixDays(r), true, r);
});

test('botão escondido e travado para os outros perfis', () => {
  assert.match(app, /\$\('#bClear'\)\.hidden=!canClearSchedule\(role\)\|\|!S\.schedule\?\.installed;/);
  assert.match(app, /\$\('#bClear'\)\.onclick=\(\)=>\{if\(!canClearSchedule\(role\)\)return;/);
  assert.match(fixed, /if \(nextMode === 'clear' && !canClearSchedule\(state\(\)\.role\)\) return;/);
  assert.match(fixed, /!canClearSchedule\(state\(\)\.role\) \|\| validarPeriodoLimpeza/);
});
