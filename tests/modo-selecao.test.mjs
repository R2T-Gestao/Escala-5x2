// Modo seleção (rascunho) na página Escalas: os cliques mudam só a tela, com as regras de sempre, e "Salvar tudo"
// grava tudo de uma vez (salvar_escala_lote), em vez de gravar e recarregar a escala a cada clique.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const app = read('js/app.js'), html = read('index.html'), css = read('css/style.css');

test('botão Modo seleção e barra "Salvar tudo" na página Escalas', () => {
  assert.match(html, /<button type="button" id="bDraft" class="fixed-days-btn draft-btn" hidden aria-pressed="false"[^>]*>Modo seleção<\/button>/);
  assert.match(html, /<div id="draftBar" class="draft-bar"[^>]*hidden><span id="draftCount"><\/span><button type="button" id="draftDiscard">Descartar<\/button><button type="button" class="p" id="draftSave">Salvar tudo<\/button><div id="draftMsg"><\/div><\/div>/);
  assert.match(app, /\$\('#bDraft'\)\.hidden=!canLaunch\(\);if\(!canLaunch\(\)\)\{draftMode=false;draft\.clear\(\)\}/, 'só para quem lança escala');
  assert.match(css, /#view \.draft \{ outline: 2px dashed #d97706; outline-offset: -3px; \}/);
  assert.match(css, /\.draft-bar \{ position: sticky;/);
});

test('com o modo ligado o clique passa pelas regras e não grava: vai para o rascunho', () => {
  const body = app.slice(app.indexOf('async function setSt('), app.indexOf('const closeSingleDay='));
  // As regras (férias, DSR, 7 dias, FC...) vêm antes do desvio para o rascunho.
  assert.ok(body.indexOf('fcDepende(e,date,v)') < body.indexOf('if(draftMode)'));
  assert.match(body, /if\(draftMode\)\{setDraft\(id,ds,v==='F'&&holidayOf\(e,date\)\?'H':v\);closeSingleDay\(id,ds\);return\}/);
  assert.ok(body.indexOf('if(draftMode)') < body.indexOf('saveJourney('), 'no modo seleção não chama salvar_jornada');
  // Voltar ao que está no banco tira o dia do rascunho.
  assert.match(app, /if\(code===\(\(S\.recDb\?\.\[id\]\|\|\{\}\)\[ds\]\|\|''\)\)draft\.delete\(k\);else draft\.set\(k,code\);/);
});

test('o rascunho sobrevive à atualização automática e aparece tracejado na escala', () => {
  assert.match(app, /const recDb=JSON\.parse\(JSON\.stringify\(rec\)\);applyDraft\(rec,recDb\);/);
  assert.match(app, /function render\(\)\{renderView\(\);markDraft\(\)\}/);
  assert.match(app, /c\.classList\.add\('draft'\)/);
});

test('Salvar tudo: um lote só; se o banco recusar, funcionário por funcionário e depois dia por dia', () => {
  const body = app.slice(app.indexOf('async function saveDraft('), app.indexOf('function discardDraft('));
  assert.match(body, /const DRAFT_SIT=|situacao:DRAFT_SIT\[v\]\|\|null/);
  assert.match(app, /const DRAFT_SIT=\{T:'trabalho',F:'folga',H:'feriado',C:'folga_feriado'\};/);
  assert.match(body, /const r=await saveScheduleBatch\(list,true\)/);
  assert.match(body, /for\(const g of groups\)/);
  assert.match(body, /await saveJourney\(\{p_funcionario:it\.funcionario_id,p_data:it\.data,p_situacao:it\.situacao,p_versao:S\.versions\[it\.funcionario_id\+'\|'\+it\.data\]\?\?null\}\)/);
  assert.match(body, /O banco recusou '\+failed\.length\+' dia\(s\); continuam marcados sem salvar/);
  assert.doesNotMatch(body, /Map\.groupBy/, 'sem Map.groupBy (navegadores antigos)');
});

test('não perde alterações sem querer: descartar pergunta, sair pergunta e o navegador avisa ao fechar', () => {
  assert.match(app, /confirm\('Descartar '\+draft\.size/);
  assert.match(app, /window\.addEventListener\('beforeunload',ev=>\{if\(draft\.size\)\{ev\.preventDefault\(\);ev\.returnValue=''\}\}\);/);
  assert.match(app, /if\(draft\.size&&!confirm\('Há '\+draft\.size\+' alteração\(ões\) sem salvar no modo seleção\. Sair e descartar\?'\)\)return;/);
  assert.match(app, /Há '\+draft\.size\+' alteração\(ões\) sem salvar\. Salvar tudo agora\?/);
});
