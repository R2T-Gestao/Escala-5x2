// Segurança, fase 4: página Segurança e Auditoria (044), só para o login geral.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canSeeSecurity, ABAS, resumoAlteracao, duracao, dataHora, nomeTabela, comoSaiu, esc, semMigracao044 } from '../js/seguranca-page.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('só o login geral vê a página', () => {
  assert.equal(canSeeSecurity('geral'), true);
  for (const r of ['administrador', 'gestor', 'gerente', 'diretoria', 'gestor_consulta', 'visualizacao', 'funcionario', null, undefined]) assert.equal(canSeeSecurity(r), false, String(r));
});

test('044: toda função confere o login geral no banco, com search_path e sem acesso para anon', () => {
  const sql = read('sql/044_pagina_seguranca.sql');
  const funcs = ['seg_resumo', 'seg_online', 'seg_sessoes', 'seg_eventos', 'seg_tentativas', 'seg_auditoria', 'seg_encerrar_sessao'];
  for (const f of funcs) {
    const corpo = sql.slice(sql.indexOf(`create or replace function public.${f}(`), sql.indexOf('end $$;', sql.indexOf(`create or replace function public.${f}(`)));
    assert.match(corpo, /security definer set search_path = ''/, f);
    assert.match(corpo, /perform public\.seg_exigir_geral\(\);/, f);
  }
  assert.match(sql, /if public\.meu_perfil\(\) is distinct from 'geral' then\s+raise exception '[^']+' using errcode = '42501';/);
  assert.match(sql, /from public, anon, authenticated;\s+grant execute on function public\.seg_resumo\(\)[^;]+to authenticated;/);
  assert.doesNotMatch(sql, /to anon/);
  // Só leitura da auditoria: nenhuma alteração ou exclusão; só a linha que registra o encerramento de sessão.
  assert.doesNotMatch(sql, /(update|delete from)\s+public\.auditoria/i);
  assert.match(sql, /insert into public\.auditoria \(usuario_id, operacao, tabela, registro_id, valores_anteriores, valores_novos\)\s+values \(auth\.uid\(\), 'ENCERRAR_SESSAO'/);
  assert.match(sql, /if p_ate - p_de > 366 then/);
  assert.match(sql, /least\(greatest\(coalesce\(p_limite, 500\), 1\), 2000\)/);
  assert.match(sql, /'encerrada_admin'\)\);/);
  const rb = read('sql/044_rollback.sql');
  for (const f of funcs) assert.match(rb, new RegExp(`drop function if exists public\\.${f}\\(`));
  assert.match(read('sql/admin/verificar_migracoes.sql'), /as "044_pagina_seguranca"[,;]/);
});

test('resumo da auditoria: escala, alteração de campos, inclusão', () => {
  assert.equal(resumoAlteracao({ operacao: 'UPDATE', tabela: 'jornadas', valores_anteriores: { data: '2026-12-20', situacao: 'trabalho' }, valores_novos: { data: '2026-12-20', situacao: 'folga' } }), '20/12/2026: T → D');
  assert.equal(resumoAlteracao({ operacao: 'DELETE', tabela: 'jornadas', valores_anteriores: { data: '2026-12-21', situacao: 'trabalho' } }), '21/12/2026: removido T');
  assert.equal(resumoAlteracao({ operacao: 'UPDATE', tabela: 'funcionarios', valores_anteriores: { nome: 'A', cargo: 'X', atualizado_em: '1' }, valores_novos: { nome: 'A', cargo: 'Y', atualizado_em: '2' } }), 'cargo: X → Y');
  assert.equal(resumoAlteracao({ operacao: 'UPDATE', tabela: 'perfis', valores_anteriores: { ativo: true }, valores_novos: { ativo: false } }), 'ativo: sim → não');
  assert.equal(resumoAlteracao({ operacao: 'SCRIPT', tabela: 'admin:x', valores_novos: { email: 'pessoa@empresa.com.br', perfil: 'diretoria' } }), 'email: pessoa@empresa.com.br · perfil: diretoria');
  assert.equal(nomeTabela('admin:revogar_acessos'), 'Script revogar_acessos');
  assert.equal(nomeTabela('jornadas'), 'Escala (lançamentos)');
});

test('formatação: duração, horário de Brasília, como saiu e escape de HTML', () => {
  assert.equal(duracao('2026-12-17T10:00:00Z', '2026-12-17T10:42:00Z'), '42 min');
  assert.equal(duracao('2026-12-17T10:00:00Z', '2026-12-17T12:05:00Z'), '2h05');
  assert.equal(duracao('2026-12-17T10:00:00Z', '2026-12-17T09:00:00Z'), '');
  assert.equal(dataHora('2026-12-17T13:05:00Z'), '17/12/2026 10:05');
  assert.equal(comoSaiu({ motivo_fim: 'inatividade' }), 'Inatividade (saída automática)');
  assert.equal(comoSaiu({ motivo_fim: null, ultima_atividade: new Date(Date.now() - 3600000).toISOString() }), 'Sem saída registrada (fechou o navegador)');
  assert.equal(esc('<img src=x onerror="a">'), '&lt;img src=x onerror=&quot;a&quot;&gt;');
  assert.equal(semMigracao044({ code: 'PGRST202' }), true);
  assert.equal(semMigracao044({ code: '42501' }), false);
});

test('abas: cabeçalhos e linhas com o mesmo número de colunas (tela e planilha)', () => {
  const exemplo = {
    online: [{ situacao: 'Ativo', email: 'a@empresa.com.br', perfil: 'geral', inicio: '2026-12-17T10:00:00Z', ultima_atividade: '2026-12-17T10:30:00Z' }],
    sessoes: [{ email: 'a@empresa.com.br', inicio: '2026-12-17T10:00:00Z', fim: '2026-12-17T10:30:00Z', motivo_fim: 'logout', paginas: '3', exportacoes: '1' }],
    eventos: [{ criado_em: '2026-12-17T10:00:00Z', tipo: 'pagina', detalhe: 'security' }],
    tentativas: [{ email: null, ip: '192.0.2.1', tentativas: '4', email_existe: false }],
    auditoria: [{ criado_em: '2026-12-17T10:00:00Z', operacao: 'INSERT', tabela: 'ferias', valores_novos: { inicio: '2027-01-04', fim: '2027-02-02' } }],
  };
  for (const [aba, lista] of Object.entries(exemplo)) {
    const def = ABAS[aba], [linha] = def.linhas(lista);
    assert.equal(linha.length, def.colunas.length, aba);
  }
  assert.equal(ABAS.eventos.linhas(exemplo.eventos)[0][3], 'Segurança');
  assert.equal(ABAS.tentativas.linhas(exemplo.tentativas)[0][0], '(vazio)');
});

test('site: botão só para o geral, página guardada no showPage, escape em tudo e exportação registrada', () => {
  const app = read('js/app.js'), page = read('js/seguranca-page.js'), html = read('index.html');
  assert.match(html, /<button id="bSecurity" hidden>Segurança<\/button>/);
  assert.match(html, /<section class="page-section" id="securityPage" hidden>/);
  assert.match(app, /\$\('#bSecurity'\)\.hidden=!canSeeSecurity\(role\);/);
  assert.match(app, /if\(page==='security'&&!canSeeSecurity\(role\)\)page='schedule';/);
  assert.match(app, /initSecurityPage\(\{rpc:rpcCall,toast,explain,download:downloadExtraction,onExport:t=>acesso\.exportacao\(t\)/);
  assert.match(page, /linha\.map\(\(v, c\) => '<td'[^\n]*esc\(v\)/);
  assert.match(page, /confirm\('Encerrar a sessão de /);
  assert.match(html, /app\.js\?v=(sem-analise-padrao|seguranca|alertas|analise|deficit|capacidade|equipes|tabela-equipe|analise-tabela|analise-resultados|analise-visoes|analise-peso|analise-visual|analise-pptx|limite-edicao)/);
  assert.match(html, /style\.css\?v=(sem-analise-padrao|seguranca|alertas|analise|deficit|capacidade|equipes|tabela-equipe|analise-tabela|analise-resultados|analise-visoes|analise-peso|analise-visual|analise-pptx|limite-edicao)/);
});
