// Segurança, fase 5: alertas, gráficos, configuração e limpeza do histórico (045).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ABAS, CAMPOS_CONFIG, escalaRedonda, graficoColunas, graficoBarras, htmlGraficos, htmlConfig, diaBrasilia, semMigracao045 } from '../js/seguranca-page.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const sql = read('sql/045_alertas_seguranca.sql');
const corpo = f => sql.slice(sql.indexOf(`create or replace function public.${f}(`), sql.indexOf('end $$;', sql.indexOf(`create or replace function public.${f}(`)));

test('045: todas as funções só para o login geral, com search_path, e sem acesso para anon', () => {
  for (const f of ['seg_config', 'seg_salvar_config', 'seg_limpar_historico', 'seg_graficos', 'seg_alertas']) {
    assert.match(corpo(f), /security definer set search_path = ''/, f);
    assert.match(corpo(f), /perform public\.seg_exigir_geral\(\);/, f);
  }
  assert.match(sql, /from public, anon, authenticated;\s+grant execute on function public\.seg_config\(\)[^;]+to authenticated;/);
  assert.doesNotMatch(sql, /to anon/);
  assert.match(read('sql/admin/verificar_migracoes.sql'), /as "045_alertas_seguranca"[,;]/);
  const rb = read('sql/045_rollback.sql');
  for (const f of ['seg_alertas', 'seg_graficos', 'seg_limpar_historico', 'seg_salvar_config', 'seg_config']) assert.match(rb, new RegExp(`drop function if exists public\\.${f}\\(`));
});

test('045: alertas cobrem tentativas, IP, horário, sessões simultâneas, extrações, massa e perfis', () => {
  const a = corpo('seg_alertas');
  for (const t of ["'tentativas_email'", "'tentativas_ip'", "'fora_horario'", "'simultaneo'", "'exportacoes'", "'massa'", "'perfil'", "'gestor_consulta'", "'seguranca'"]) assert.ok(a.includes(t), t);
  for (const k of ['alerta_tentativas', 'alerta_emails_por_ip', 'alerta_exportacoes', 'alerta_massa']) assert.ok(a.includes(`(c->>'${k}')::int`), k);
  assert.match(a, /a\.tabela = 'jornadas' and a\.operacao in \('UPDATE', 'DELETE'\)/, 'massa: só alteração e exclusão (gerar escala insere e não alerta)');
  assert.match(a, /limit 300;/);
});

test('045: configuração validada no banco e limpeza que nunca apaga a auditoria', () => {
  const cfg = corpo('seg_salvar_config');
  assert.match(cfg, /Configuração desconhecida/);
  assert.match(cfg, /n <> trunc\(n\) or n < \(faixas->k->>0\)::numeric or n > \(faixas->k->>1\)::numeric/);
  assert.match(cfg, /'CONFIG_SEGURANCA'/);
  assert.match(sql, /"retencao_dias":\[90,3650\]/);
  const limpa = corpo('seg_limpar_historico');
  assert.match(limpa, /greatest\(\(public\.config_seguranca_valores\(\)->>'retencao_dias'\)::int, 90\)/);
  assert.match(limpa, /if coalesce\(p_confirmar, false\)/);
  assert.match(limpa, /'LIMPAR_HISTORICO'/);
  assert.doesNotMatch(sql, /(delete from|update|truncate)\s+public\.auditoria/i);
  assert.match(sql, /create index if not exists auditoria_tabela_data_idx/);
});

test('gráficos: escala redonda, uma barra por dia, rótulo só no maior, dica em cada dia e escape', () => {
  assert.deepEqual([0, 3, 7, 12, 260, 999].map(escalaRedonda), [1, 5, 10, 20, 500, 1000]);
  const dados = [{ rotulo: '01/12', valor: 3 }, { rotulo: '02/12', valor: 0 }, { rotulo: '<b>', valor: 9 }];
  const svg = graficoColunas({ titulo: 'Acessos', dados });
  assert.equal((svg.match(/class="seg-bar"/g) || []).length, 2, 'dia com 0 não desenha barra');
  assert.equal((svg.match(/<title>/g) || []).length, 3);
  assert.equal((svg.match(/class="seg-val"/g) || []).length, 1);
  assert.ok(svg.includes('&lt;b&gt;') && !svg.includes('<b>'));
  assert.match(svg, /role="img" aria-label="Acessos: /);
  const barras = graficoBarras({ titulo: 'Perfis', dados: [{ rotulo: 'gestor', valor: 10 }, { rotulo: 'geral', valor: 2 }] });
  assert.equal((barras.match(/class="seg-bar"/g) || []).length, 2);
  const html = htmlGraficos({ dias: [{ dia: '2026-12-16', acessos: 2, pessoas: 1, alteracoes: 5, tentativas: 0 }], perfis: [] });
  assert.match(html, /Ver os números em tabela/);
  assert.match(html, /Nenhum acesso no período/);
});

test('abas novas: colunas iguais às linhas; configuração com todos os campos e faixas do banco', () => {
  const [al] = ABAS.alertas.linhas([{ nivel: 'alto', titulo: 'T', detalhe: 'D', email: 'a@empresa.com.br', quando: '2026-12-17T10:00:00Z' }]);
  assert.equal(al.length, ABAS.alertas.colunas.length);
  assert.equal(al[0], 'Alto');
  const [gr] = ABAS.graficos.linhas([{ dia: '2026-12-17', acessos: 1, pessoas: 1, alteracoes: 2, tentativas: 3 }]);
  assert.deepEqual(gr, ['17/12/2026', 1, 1, 2, 3]);
  const chaves = CAMPOS_CONFIG.flatMap(([, c]) => c.map(([k]) => k));
  for (const k of Object.keys(JSON.parse(sql.match(/select '(\{"inatividade_min":\[5,240\][^']*)'::jsonb/)[1].replace(/\s+/g, '')))) assert.ok(chaves.includes(k), k);
  const form = htmlConfig({ valores: { inatividade_min: 30 }, faixas: { inatividade_min: [5, 240] } });
  assert.match(form, /data-segcfg="inatividade_min" value="30" min="5" max="240"/);
  assert.match(form, /A auditoria de alterações nunca é apagada/);
  assert.equal(diaBrasilia('2026-12-17T02:30:00Z'), '2026-12-16');
  assert.equal(semMigracao045({ code: 'PGRST202', message: 'Could not find the function public.seg_alertas' }), true);
  assert.equal(semMigracao045({ code: 'PGRST202', message: 'Could not find the function public.seg_resumo' }), false);
});

test('página: aba Alertas primeiro, com contador; período; links Ver; cache novo', () => {
  const html = read('index.html'), page = read('js/seguranca-page.js');
  assert.match(html, /aria-label="Consulta"><button type="button" data-segtab="alertas">Alertas <span id="segAlertCount"/);
  assert.match(html, /data-segtab="graficos">Gráficos<\/button><button type="button" data-segtab="config">Configurações<\/button>/);
  assert.match(html, /<select id="segDias">/);
  assert.match(page, /let aba = 'alertas'/);
  assert.match(page, /data-segver="' \+ i \+ '"/);
  assert.match(page, /confirm\('Apagar ' \+ resumoLimpeza\(previa\)/);
  assert.match(html, /app\.js\?v=[\w-]+/);
  assert.match(read('js/app.js'), /seguranca-page\.js\?v=alertas/);
});
