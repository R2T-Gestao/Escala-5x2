// Segurança, fase 1: scripts do SQL Editor para gerenciar usuários (lote do gestor consulta, listar, alterar perfil,
// revogar, bloquear/desbloquear). Testados num banco descartável com contas fictícias; aqui ficam as garantias.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const MODELOS = ['criar_login_gestor_consulta', 'alterar_perfil_usuario', 'revogar_acessos', 'bloquear_desbloquear_usuarios'];
const LEITURA = ['listar_usuarios_perfis', 'listar_gestor_consulta'];

test('modelos públicos: só e-mails de exemplo, aviso de cópia para privado/, transação e auditoria', () => {
  for (const nome of MODELOS) {
    const sql = read(`sql/admin/${nome}.sql`);
    assert.match(sql, /ATENÇÃO \(repositório público\): copie este modelo para sql\/admin\/privado\//, nome);
    const emails = sql.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) || [];
    assert.ok(emails.length && emails.every(e => /@empresa\.com\.br$/.test(e)), nome + ': ' + emails.join(', '));
    assert.match(sql, /^begin;$/m, nome); assert.match(sql, /^commit;$/m, nome);
    assert.match(sql, new RegExp(`'SCRIPT', 'admin:${nome}'`), nome + ': linha na auditoria');
    // E-mail sem diferença de maiúsculas nem espaços.
    assert.match(sql, /lower\(btrim\(email\)\)/, nome);
  }
});

test('scripts de consulta não alteram nada e mostram o horário de Brasília', () => {
  for (const nome of LEITURA) {
    const sql = read(`sql/admin/${nome}.sql`);
    assert.doesNotMatch(sql, /\b(insert|update|delete|alter|drop|truncate)\b/i, nome);
    assert.match(sql, /at time zone 'America\/Sao_Paulo'/, nome);
  }
});

test('lote do gestor consulta: pares e-mail/gestor, situações e proteções', () => {
  const sql = read('sql/admin/criar_login_gestor_consulta.sql');
  for (const s of ["'Usuário não encontrado'", "'Protegido'", "'Protegido: é o login de um gestor'", "'Atualizado'", "'Já vinculado'",
    "'Gestor adicionado ao login'", "'Reativado'", "'Convertido da diretoria'", "'Bloqueado: não alterado"]) assert.ok(sql.includes(s), s);
  assert.match(sql, /select false as converter_diretoria/);
  assert.match(sql, /on conflict \(usuario_id, gestor_id\) do nothing/);
  for (const c of ['"E-mail"', '"Gestor"', '"Perfil anterior"', '"Perfil atual"', '"Situação"']) assert.ok(sql.includes(c), c);
});

test('privilegiados e último login geral protegidos; sessões encerradas; nada apagado', () => {
  for (const nome of ['alterar_perfil_usuario', 'revogar_acessos', 'bloquear_desbloquear_usuarios']) {
    const sql = read(`sql/admin/${nome}.sql`);
    assert.match(sql, /select false as permitir_privilegiado/, nome);
    assert.match(sql, /'Protegido: é o último login geral ativo'/, nome);
    assert.match(sql, /delete from auth\.sessions where user_id = \$1/, nome);
    assert.doesNotMatch(sql, /delete from (auth\.users|public\.perfis)/i, nome);
  }
  const bloq = read('sql/admin/bloquear_desbloquear_usuarios.sql');
  assert.match(bloq, /update auth\.users set banned_until = '2999-12-31 00:00:00\+00'/);
  assert.match(bloq, /exception when others then/);
});

test('documentação lista os scripts', () => {
  const doc = read('docs/LOGINS_E_GRUPOS.md');
  for (const nome of [...MODELOS, ...LEITURA]) assert.ok(doc.includes(`sql/admin/${nome}.sql`), nome);
});

test('gestor consulta sem gestor: correção liga o login do gestor ao próprio gestor; alterar perfil já liga sozinho', () => {
  const fix = read('sql/admin/corrigir_gestor_consulta_sem_gestor.sql');
  assert.match(fix, /select s\.usuario_id, g\.id from sem_gestor s join public\.gestores g on g\.usuario_id = s\.usuario_id/);
  assert.match(fix, /on conflict \(usuario_id, gestor_id\) do nothing/);
  assert.match(fix, /'SCRIPT', 'admin:corrigir_gestor_consulta_sem_gestor'/);
  assert.match(fix, /Falta escolher o gestor/);
  assert.doesNotMatch(fix, /update public\.perfis|delete from/i);
  const alt = read('sql/admin/alterar_perfil_usuario.sql');
  assert.match(alt, /where a\.perfil_novo = 'gestor_consulta'\s+on conflict \(usuario_id, gestor_id\) do nothing;/);
  // O lote não barra mais como "login de um gestor" a conta que já é gestor consulta.
  assert.match(read('sql/admin/criar_login_gestor_consulta.sql'), /when a\.login_de_gestor and a\.perfil_anterior is distinct from 'gestor_consulta' then 'Protegido: é o login de um gestor'/);
  assert.ok(read('docs/LOGINS_E_GRUPOS.md').includes('sql/admin/corrigir_gestor_consulta_sem_gestor.sql'));
});
