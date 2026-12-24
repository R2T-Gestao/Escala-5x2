// Segurança, fase 3: histórico de acessos e sessões (043) e saída automática por inatividade.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { criarMonitorAcesso, mensagemEncerramento, semMigracao, SINAL_MS, CHAVE_SESSAO } from '../js/acessos.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const MIN = 60000;

function cenario({ respostas = {}, erro = null, salvo = null } = {}) {
  let t = 1_000_000;
  const chamadas = [], encerrados = [], dados = new Map();
  if (salvo) dados.set(CHAVE_SESSAO, JSON.stringify(salvo));
  const armazenamento = { getItem: k => dados.get(k) ?? null, setItem: (k, v) => dados.set(k, v), removeItem: k => dados.delete(k) };
  const rpc = async (fn, args) => {
    chamadas.push([args.p_evento, args.p_sessao, args.p_detalhe]);
    if (erro) throw erro;
    const r = respostas[args.p_evento];
    return typeof r === 'function' ? r(args) : r ?? { situacao: 'ativa' };
  };
  const m = criarMonitorAcesso({ rpc, armazenamento, agora: () => t, aoEncerrar: motivo => encerrados.push(motivo) });
  return { m, chamadas, encerrados, dados, avancar: ms => { t += ms; } };
}
const LOGIN = { login: { situacao: 'ativa', sessao: 's1', inatividade_min: 30 } };

test('login abre uma sessão só, mesmo chamado várias vezes (troca de token, duas chamadas do showSession)', async () => {
  const c = cenario({ respostas: LOGIN });
  await Promise.all([c.m.iniciar('u1', { novoLogin: true }), c.m.iniciar('u1')]);
  await c.m.iniciar('u1');
  assert.deepEqual(c.chamadas, [['login', null, 'senha']]);
  assert.equal(c.m.sessao, 's1');
  assert.deepEqual(JSON.parse(c.dados.get(CHAVE_SESSAO)), { uid: 'u1', sessao: 's1' });
});

test('página recarregada continua a mesma sessão; sessão desconhecida abre outra; encerrada sai', async () => {
  let c = cenario({ salvo: { uid: 'u1', sessao: 's0' }, respostas: { atividade: { situacao: 'ativa', sessao: 's0' } } });
  await c.m.iniciar('u1');
  assert.deepEqual(c.chamadas, [['atividade', 's0', null]]);
  c = cenario({ salvo: { uid: 'u1', sessao: 's0' }, respostas: { ...LOGIN, atividade: { situacao: 'desconhecida' } } });
  await c.m.iniciar('u1');
  assert.deepEqual(c.chamadas.map(x => x[0]), ['atividade', 'login']);
  assert.equal(c.chamadas[1][2], 'sessao retomada');
  c = cenario({ salvo: { uid: 'u1', sessao: 's0' }, respostas: { atividade: { situacao: 'expirada' } } });
  await c.m.iniciar('u1');
  assert.deepEqual(c.encerrados, ['expirada']);
  // Sessão guardada de outra conta não é usada.
  c = cenario({ salvo: { uid: 'u2', sessao: 'sX' }, respostas: LOGIN });
  await c.m.iniciar('u1');
  assert.deepEqual(c.chamadas.map(x => x[0]), ['login']);
});

test('sinal de atividade a cada 2 minutos só quando há uso; parado não manda nada', async () => {
  const c = cenario({ respostas: LOGIN });
  await c.m.iniciar('u1', { novoLogin: true });
  c.avancar(SINAL_MS); await c.m.verificar();
  assert.equal(c.chamadas.length, 1, 'sem uso, sem sinal');
  c.m.uso(); c.avancar(30000); await c.m.verificar();
  assert.deepEqual(c.chamadas.at(-1), ['atividade', 's1', null]);
  c.m.uso(); c.avancar(30000); await c.m.verificar();
  assert.equal(c.chamadas.length, 2, 'no máximo 1 sinal a cada 2 minutos');
});

test('inatividade: sai sozinho depois do tempo configurado, registra e avisa', async () => {
  const c = cenario({ respostas: { login: { situacao: 'ativa', sessao: 's1', inatividade_min: 20 } } });
  await c.m.iniciar('u1', { novoLogin: true });
  c.avancar(19 * MIN); await c.m.verificar();
  assert.deepEqual(c.encerrados, []);
  c.avancar(1 * MIN); await c.m.verificar();
  assert.deepEqual(c.chamadas.at(-1), ['inatividade', 's1', null]);
  assert.deepEqual(c.encerrados, ['inatividade']);
  assert.equal(c.dados.has(CHAVE_SESSAO), false);
  assert.match(mensagemEncerramento('inatividade'), /inatividade/);
});

test('uso em outra aba conta (armazenamento compartilhado)', async () => {
  const c = cenario({ respostas: LOGIN });
  await c.m.iniciar('u1', { novoLogin: true });
  c.avancar(25 * MIN); c.dados.set('jt_acesso_ultima_atividade', String(1_000_000 + 25 * MIN));
  c.avancar(10 * MIN); await c.m.verificar();
  assert.deepEqual(c.encerrados, []);
});

test('bloqueado ou encerrado pelo administrador no meio do uso: o próximo sinal faz sair', async () => {
  for (const situacao of ['sem_perfil', 'encerrada_admin']) {
    const c = cenario({ respostas: { ...LOGIN, atividade: { situacao } } });
    await c.m.iniciar('u1', { novoLogin: true });
    c.avancar(1000); c.m.uso(); c.avancar(SINAL_MS); await c.m.verificar();
    assert.deepEqual(c.encerrados, [situacao]);
  }
});

test('páginas e exportações; a página inicial não conta; Sair registra e esquece a sessão', async () => {
  const c = cenario({ respostas: LOGIN });
  c.m.pagina('schedule');
  await c.m.iniciar('u1', { novoLogin: true });
  await c.m.pagina('schedule');
  await c.m.pagina('generator');
  await c.m.exportacao('Escala do ciclo');
  await c.m.sair();
  assert.deepEqual(c.chamadas.map(x => x[0] + ':' + (x[2] ?? '')), ['login:senha', 'pagina:generator', 'exportacao:Escala do ciclo', 'logout:']);
  assert.equal(c.m.sessao, null);
  assert.equal(c.dados.has(CHAVE_SESSAO), false);
});

test('banco sem a 043: desliga o registro sem erro, e a inatividade continua com 30 minutos', async () => {
  const c = cenario({ erro: { code: 'PGRST202', message: 'Could not find the function public.registrar_acesso' } });
  await c.m.iniciar('u1', { novoLogin: true });
  assert.equal(c.m.desligado, true);
  await c.m.pagina('generator'); await c.m.exportacao('x');
  assert.equal(c.chamadas.length, 1);
  c.avancar(30 * MIN); await c.m.verificar();
  assert.deepEqual(c.encerrados, ['inatividade']);
  assert.equal(semMigracao({ code: '42501' }), false);
});

test('043: tabelas fechadas, funções com search_path, limites, origem pelo servidor e rollback', () => {
  const sql = read('sql/043_historico_acessos.sql');
  for (const t of ['config_seguranca', 'acessos_sessoes', 'acessos_eventos', 'acessos_tentativas']) {
    assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security;`));
    assert.match(sql, new RegExp(`create table if not exists public\\.${t} \\(`));
  }
  assert.match(sql, /revoke all on public\.config_seguranca, public\.acessos_sessoes, public\.acessos_eventos, public\.acessos_tentativas from public, anon, authenticated;/);
  assert.doesNotMatch(sql, /grant (select|insert|update|delete|all)[^;]* on (table )?public\.(acessos|config_seguranca)/i);
  for (const f of ['registrar_acesso', 'registrar_tentativa_login', 'requisicao_origem', 'config_seguranca_valores'])
    assert.match(sql, new RegExp(`function public\\.${f}\\([^]*?security definer set search_path = ''`));
  assert.match(sql, /grant execute on function public\.registrar_acesso\(text, uuid, text\) to authenticated;/);
  assert.match(sql, /grant execute on function public\.registrar_tentativa_login\(text\) to anon, authenticated;/);
  assert.match(sql, /v_uid uuid := auth\.uid\(\)/);
  assert.match(sql, /where id = p_sessao and usuario_id = v_uid/, 'uma conta não mexe na sessão de outra');
  assert.match(sql, /v_recentes >= 30/);
  assert.match(sql, />= 10\s+or \(select count\(\*\) from public\.acessos_tentativas where criado_em > now\(\) - interval '1 hour'\) >= 500/);
  assert.match(sql, /current_setting\('request\.headers', true\)/);
  assert.match(sql, /host\(v::inet\)/);
  assert.match(sql, /"inatividade_min":30,"sessao_max_horas":8/);
  const rb = read('sql/043_rollback.sql');
  for (const t of ['acessos_eventos', 'acessos_tentativas', 'acessos_sessoes', 'config_seguranca']) assert.match(rb, new RegExp(`drop table if exists public\\.${t};`));
  assert.match(read('sql/admin/verificar_migracoes.sql'), /as "043_historico_acessos"[,;]/);
  assert.match(read('sql/admin/validar_permissoes.sql'), /proname <> 'registrar_tentativa_login'/);
});

test('scripts de consulta: só leem, horário de Brasília e aviso de dados reais', () => {
  for (const f of ['sql/admin/usuarios_online.sql', 'sql/admin/historico_acessos.sql']) {
    const sql = read(f);
    assert.doesNotMatch(sql.replace(/--.*$/gm, '').replace(/'[^']*'/g, "''"), /\b(insert|update|delete|alter|drop|truncate|grant|revoke)\b/i, f);
    assert.match(sql, /America\/Sao_Paulo/);
    assert.ok(sql.includes('sql/admin/privado/'), f);
  }
  assert.match(read('sql/admin/usuarios_online.sql'), /'Ativo'[^]*'Inativo'[^]*'Offline'/);
  assert.match(read('sql/admin/historico_acessos.sql'), /Tentativas de login com erro/);
});

test('site: registra login, página, exportação e saída; inatividade sai só desta conta neste navegador', () => {
  const app = read('js/app.js');
  assert.match(app, /import \{ criarMonitorAcesso, mensagemEncerramento, EVENTOS_DE_USO, VERIFICAR_MS \} from '\.\/acessos\.js\?v=acessos';/);
  assert.match(app, /acesso\.iniciar\(current\.id,\{novoLogin:loginAgora\}\)/);
  assert.match(app, /db\.rpc\('registrar_tentativa_login',\{p_email:email\}\)/);
  assert.match(app, /await acesso\.sair\(\);\r?\n  await db\.auth\.signOut\(\);/);
  assert.match(app, /await db\.auth\.signOut\(\{scope:'local'\}\)/);
  assert.match(app, /acesso\.exportacao\(x\.title\);/);
  assert.match(app, /setInterval\(\(\)=>acesso\.verificar\(\),VERIFICAR_MS\)/);
  assert.match(read('js/generator-page.js'), /new CustomEvent\('jt:exportacao', \{ detail: 'Gerar escala' \}\)/);
  assert.match(read('index.html'), /app\.js\?v=(acessos|seguranca|alertas|analise|deficit|capacidade|equipes|tabela-equipe|analise-tabela|analise-resultados|analise-visoes|analise-peso|analise-visual|analise-pptx|limite-edicao|sem-analise-padrao)/);
  assert.match(app, /generator-page\.js\?v=(acessos|limite)/);
});
