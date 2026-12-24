# Configuração do Supabase

## Migração 017 — regra semanal, geração e importação (passo a passo)

> Faça primeiro num projeto de **homologação** (ou banco descartável) e só depois em produção. Funciona com ou sem a tabela opcional `empresas`.

1. **Backup.** Supabase Dashboard → seu projeto → **Database → Backups**: confirme que existe um backup recente (ou faça `pg_dump` fora do navegador, conforme [Implantação](IMPLANTACAO.md)).
2. **Confirmar as anteriores.** **SQL Editor → New query**, rode `select public.dsr_minimo_mensal('2026-12-20');` (deve dar `7`, migração 013) e `select to_regprocedure('public.configuracao_do_setor()');` (não pode vir vazio, migração 014). Se faltar alguma, aplique antes as pendentes, em ordem (013, 014, 015, 016).
3. **Aplicar a 017.** **SQL Editor → New query**, cole todo o conteúdo de [`sql/017_dsr_semanal_regime.sql`](../sql/017_dsr_semanal_regime.sql) e clique em **Run**. Deve aparecer "Success". Avisos (NOTICE) de "does not exist, skipping" são normais.
   **3b. Conferir lançamentos antigos.** A 017 só valida o que for gravado ou alterado depois dela. Em **SQL Editor → New query**, cole [`sql/verificar_semanas_017.sql`](../sql/verificar_semanas_017.sql) e clique em **Run**. Ele só lê dados. A lista mostra pessoa, equipe e semana (a partir de 16/12/2026) com menos de 2 dias livres para DSR. Corrija essas semanas no calendário ou gere a escala de novo para a equipe. Lista vazia significa que nada precisa ser ajustado.
4. **Conferir a configuração.** No SQL Editor, rode `select regras, feriados from public.config_escala;`. O padrão é `{"regime_dsr": "semanal", "meta_dez_2026": "aviso", "comercio": false, "jornada_min": 480, "dia_inicio_ciclo": 16}`.
5. **Cadastrar feriados estaduais e municipais** (script pronto: [`sql/admin/cadastrar_feriados.sql`](../sql/admin/cadastrar_feriados.sql)). Feriado **sem** `municipio` vale para todos (ex.: 2/7, Feriado estadual). Feriado **com** `municipio` vale só para quem tem esse município no cadastro (coluna Municipio da planilha; maiúsculas e acentos não importam). As datas municipais devem ser confirmadas pelo RH. No SQL Editor:
   ```sql
   update public.config_escala set feriados = '[
     {"data":"2027-07-02","nome":"Feriado estadual"},
     {"data":"AAAA-MM-DD","nome":"Feriado municipal","municipio":"CIDADE B"}
   ]'::jsonb where id = 1;
   ```
   Para acrescentar um feriado sem apagar os outros: `update public.config_escala set feriados = feriados || '[{"data":"AAAA-MM-DD","nome":"Nome","municipio":"CIDADE E"}]'::jsonb where id = 1;`
   Para conferir os municípios cadastrados: `select municipio, count(*) from public.funcionarios group by 1 order by 2 desc;`
6. **Publicar o site.** Faça commit e push dos arquivos (GitHub Pages). Publicar o site não executa SQL, e executar SQL não atualiza o site: os dois passos são necessários.
7. **Importar os funcionários.** Use a planilha **ATIVOS** (.xls ou .xlsx). Ela traz `Acesso` (lido como matrícula), `Nome`, `Função`, `Centro-de-custo`, `SETOR` e `Municipio`, mas **não tem Sexo**.
   - No Excel, acrescente uma coluna com o título `Sexo` e preencha M ou F para cada pessoa. Sem isso, as 199 pessoas aparecem como pendentes e precisam ser marcadas uma a uma na tela. Ninguém é importado sem sexo, porque é ele que bloqueia mulher em dois domingos seguidos.
   - Entre com o **login geral** (importa todos os setores) → **Funcionários → Importar funcionários (.xlsx)** e escolha o arquivo. Um administrador também pode importar, mas só as pessoas do setor do próprio login; as demais aparecem riscadas e não são enviadas. O setor fica exatamente como na coluna SETOR da planilha, por exemplo "CLIENTE A INSTALAÇÃO CIDADE A - RESIDENCIAL". O campo "Prefixo de filial" é opcional e fica vazio.
   - Confira a pré-visualização. Nomes em vermelho já existem em outra equipe e, sem o mesmo Acesso, seriam criados como novos. Depois confirme.
8. **Vincular os logins aos novos setores.** Os setores têm o nome da coluna SETOR da planilha. Cada administrador ou gestor só enxerga e publica o setor do próprio login (migração 014). Use os scripts de [Logins, setores e funcionários](LOGINS_E_GRUPOS.md): `listar_setores.sql` para copiar o nome exato, `criar_login.sql` para um login novo e `transferir_login.sql` para mudar o setor de um login existente.
9. **Testar em homologação.** Em **Gerar escala**, escolha o ciclo **16/12/2026 a 15/01/2027** e "Publicar a partir de" (o padrão é hoje ou o início do ciclo: dias anteriores não são reescritos) e gere (Seg–Sáb) para uma equipe pequena, compare as abas "Só a lei" e "Meta da empresa", publique uma delas e confira em **Table Editor → jornadas**. No calendário, tente lançar Trabalho em 26/12 para alguém com folgas de 16 a 20/12 e trabalho de 21 a 24/12: deve bloquear. Exporte o .xlsx.
10. **Mudanças futuras de regra** (no SQL Editor):
    - Se houver ACT/CCT com regime compensatório: `update public.config_escala set regras = regras || '{"regime_dsr":"compensatorio"}' where id = 1;`
    - Para tornar a meta de dezembro obrigatória: `update public.config_escala set regras = regras || '{"meta_dez_2026":"obrigatoria"}' where id = 1;`
    - Ciclo da escala: do dia 16 ao dia 15 (`"dia_inicio_ciclo":16`). O site usa sempre esse ciclo e não lê a chave; ela vale para as conferências do banco (regime compensatório e regra de DSR por funcionário), então mantenha 16.
    - DSR no ciclo: a fórmula ⌈dias × 2 ÷ 7⌉ só vale no regime compensatório, escolhido em **Gerar escala** para cada geração (migração 027). A chave antiga `dsr_ciclo` não é mais lida.
    - Comércio (domingo a cada 3 semanas): `... || '{"comercio":true}'`. Jornada de 8h24: `... || '{"jornada_min":504}'` (só gera aviso de que depende de negociação).
    - Valores inválidos são recusados pelo banco. A tela relê a configuração em até um minuto ou ao clicar em **Atualizar**.
11. **Reverter, se preciso.** **SQL Editor → New query**, cole [`sql/017_rollback.sql`](../sql/017_rollback.sql) e clique em **Run**. Ele volta ao comportamento da 013 sem apagar funcionários nem jornadas. Restaure o backup do passo 1 somente se dados tiverem sido afetados.

Validado em PostgreSQL 17 descartável, nos schemas completo (001–017) e legado (sem `empresas`): `tests/weekly_dsr.sql`.


Para criar um login, conceder acesso de administrador ou vincular o usuário a uma equipe, consulte [Logins e grupos](LOGINS_E_GRUPOS.md).

## Migração 021 — jornada de horário

1. Confirme com `sql/admin/verificar_migracoes.sql` que a 018 e a 020 estão aplicadas.
2. No **SQL Editor**, execute `sql/021_horario_jornada.sql` inteiro. Ela cria `public.horarios_jornada` (uma linha por funcionário e data de início, em minutos inteiros), as funções `salvar_horario_jornada` e `remover_horario_jornada`, a validação `horario_jornada_erro`, a política de leitura (quem vê o funcionário vê a jornada) e a auditoria.
3. Rode de novo `verificar_migracoes.sql`: a coluna `021_horario_jornada` deve aparecer `true`.
4. Atualize o site. Antes da 021, a tela Jornada funciona só como simulação e a Tabela usa o padrão de 08:24 para todos.

Nenhuma jornada é criada automaticamente: sem cadastro, vale o padrão de 08:24 com 02:00 de almoço. Para desfazer, `sql/021_rollback.sql` remove a tabela e as funções (apaga as jornadas cadastradas; não mexe na escala). Teste em banco descartável: `tests/horario_jornada.sql`, com as migrações 001–021.

## Migração 022 — login geral altera escalas

1. Confirme com `sql/admin/verificar_migracoes.sql` que a 018 está aplicada (a 022 ajusta as funções criadas por ela).
2. No **SQL Editor**, execute `sql/022_geral_altera_escalas.sql` inteiro. O login geral passa a lançar Trabalho/Folga/Feriado (`salvar_jornada`), publicar a escala gerada (`salvar_escala_lote`) e corrigir o lançamento já existente de funcionário desativado, em qualquer setor. Administrador e gestor não mudam.
3. Rode de novo `verificar_migracoes.sql`: a coluna `022_geral_altera_escalas` deve aparecer `true`.
4. Atualize o site (Ctrl+F5). Antes da 022, o site mostra os botões ao login geral, mas o banco recusa a gravação com "Sem permissão".

Para desfazer, `sql/022_rollback.sql` volta ao comportamento anterior (não apaga lançamentos). Teste em banco descartável: `tests/geral_altera_escalas.sql`, com as migrações 001–022.

## Migração 023 — padrão de escala

1. Confirme com `sql/admin/verificar_migracoes.sql` que a 017, a 018 e a 022 estão aplicadas.
2. No **SQL Editor**, execute `sql/023_padrao_escala.sql` inteiro. Ela cria `public.padroes_escala` (um padrão por funcionário: os dias da semana de trabalho, de 1 a 5), a função `salvar_padrao_escala`, a política de leitura (quem vê o funcionário vê o padrão) e a auditoria. A aplicação nos ciclos usa a publicação em lote da 017 (`salvar_escala_lote`).
3. Rode de novo `verificar_migracoes.sql`: a coluna `023_padrao_escala` deve aparecer `true`.
4. Atualize o site (Ctrl+F5). Antes da 023, Dias fixos não oferece a opção "Salvar também como padrão". (A tela Padrão foi retirada em 24/12/2026.)

Para desfazer, `sql/023_rollback.sql` remove a tabela e a função (apaga os padrões; não mexe na escala já publicada). Teste em banco descartável: `tests/padrao_escala.sql`, com as migrações 001–023.

## Migração 024 — DSR por ciclo (9 no ciclo, em qualquer dia)

1. Confirme com `sql/admin/verificar_migracoes.sql` que a 017 está aplicada.
2. No **SQL Editor**, execute `sql/024_dsr_ciclo.sql` inteiro. Ela aceita `regime_dsr = 'ciclo'`, troca a função do gatilho `validar_dsr_mensal_trigger` e já liga o regime (`regras || '{"regime_dsr":"ciclo"}'`).
3. Neste regime, a partir do ciclo que começa em 16/12/2026, o banco bloqueia o lançamento que deixaria o ciclo (16 a 15) com menos de ⌈dias × 2 ÷ 7⌉ dias disponíveis para DSR (31 dias → 9). Não há mínimo por semana. Sete dias seguidos continuam bloqueados.
4. Rode de novo `verificar_migracoes.sql`: a coluna `024_dsr_ciclo` deve aparecer `true`. Atualize o site (Ctrl+F5); o Gerar escala mostra "Regime: Por ciclo".

Para voltar à regra semanal, `sql/024_rollback.sql` restaura a função da 017 e grava `regime_dsr = semanal` (não mexe na escala já publicada).

## Migração 025 — gestores que dividem a equipe

1. Confirme com `sql/admin/verificar_migracoes.sql` que a 018, a 019 e a 022 estão aplicadas.
2. No **SQL Editor**, execute `sql/025_gestores_compartilhados.sql` inteiro. Ela cria `public.gestores_compartilhados` (o gestor X também vê os funcionários do gestor Y) e a função `acessa_gestor`, usada nas permissões de ver e alterar funcionários e no cadastro.
3. Execute `sql/admin/compartilhar_gestores.sql` com uma linha por gestor do grupo. Ele grava as duas direções, e todos do grupo passam a ver a soma das equipes.
4. Rode de novo `verificar_migracoes.sql` (coluna `025_gestores_compartilhados` = `true`). Os gestores atualizam o site (Ctrl+F5).

Para desfazer, `sql/025_rollback.sql` volta cada gestor a ver só a própria equipe e apaga os compartilhamentos.

## Migração 027 — regra de DSR por funcionário (Gerar escala)

1. Confirme com `sql/admin/verificar_migracoes.sql` que a 017 e a 026 estão aplicadas.
2. No **SQL Editor**, execute `sql/027_regime_dsr_funcionario.sql` inteiro. Ela cria `public.regime_dsr_funcionario` (regra de cada funcionário em cada ciclo: `semanal` ou `compensatorio`), a função `definir_regime_dsr` (quem lança escala grava a regra dos seus funcionários) e troca a função do gatilho `validar_dsr_mensal_trigger`, que passa a conferir cada lançamento pela regra do funcionário no ciclo da data.
3. Sem registro para o funcionário no ciclo, vale o `regime_dsr` da `config_escala`, como antes. Não regrava jornadas.
4. Rode de novo `verificar_migracoes.sql` (coluna `027_regime_dsr_funcionario` = `true`) e atualize o site (Ctrl+F5). Em **Gerar escala**, cada modalidade tem a **Regra de DSR**: *2 folgas por semana* ou *Regime compensatório*. Ao publicar, a regra escolhida fica gravada para os funcionários publicados naquele ciclo.

Sem a 027, o site só publica com a regra da configuração (com `regime_dsr = semanal`, só *2 folgas por semana*) e avisa para rodar a migração. Para desfazer, `sql/027_rollback.sql` restaura a função da 024 e apaga as regras gravadas (não mexe na escala publicada). Teste em banco descartável: `tests/regime_dsr_funcionario.sql`, com as migrações 001–027.

## Migração 028 — ciclo no mês do calendário (desfeita: o ciclo é de 16 a 15)

A empresa manteve o ciclo **do dia 16 ao dia 15 do mês seguinte**. O site usa sempre esse ciclo (não lê `dia_inicio_ciclo`). Não aplique a `sql/028_ciclo_mes_calendario.sql`; se ela já foi aplicada:

1. No **SQL Editor**, execute `sql/028_rollback.sql` inteiro. Ele grava `dia_inicio_ciclo = 16` em `config_escala` e devolve as funções da 027 (`inicio_ciclo_dsr`, `definir_regime_dsr` e o gatilho `validar_dsr_mensal_trigger`). Não mexe na escala publicada.
2. Rode `sql/admin/verificar_migracoes.sql`: a coluna `028_ciclo_mes_calendario` passa a `false` (o esperado) e a `027_regime_dsr_funcionario` continua `true`. Confira também `select regras->>'dia_inicio_ciclo' from public.config_escala;` = `16`.
3. Atualize o site (Ctrl+F5). Em **Gerar escala**, o aviso vermelho "Banco com o ciclo no mês do calendário" some.
4. Regras de DSR gravadas por mês enquanto a 028 valia (ciclo começando no dia 1º) ficam na tabela, mas deixam de valer: escolha a regra de novo ao publicar o ciclo.

Enquanto o rollback não for rodado, o banco confere o regime compensatório e a regra de DSR por funcionário no mês do calendário, e o Gerar escala mostra o aviso.

## Migração 029 — leitura mais rápida dos lançamentos

Corrige o erro **"canceling statement due to statement timeout"** ao abrir a escala ("Não foi possível carregar a escala"). A regra de acesso da tabela `jornadas` (018) conferia a permissão em cada lançamento; com muitos funcionários e semanas de escala, a leitura passava do tempo máximo do Supabase. A 029 monta a lista de funcionários que o login pode ver uma vez por consulta (`funcionarios_visiveis`, com a mesma regra `pode_ver_funcionario`) e cada lançamento só confere se o funcionário está nessa lista.

1. No **SQL Editor**, execute `sql/029_leitura_rapida_jornadas.sql` inteiro (precisa da 025). Não altera dados nem as rotinas de gravação.
2. Rode `sql/admin/verificar_migracoes.sql`: a coluna `029_leitura_rapida_jornadas` fica `true`.
3. Abra o site e confira a escala com um login de cada tipo que vocês usam: cada um vê os mesmos funcionários de antes.

Medição num banco de teste com 480 funcionários fictícios e 7 semanas de escala (23.520 lançamentos): o login geral passou de 6 a 15 segundos para menos de 0,6 segundo, e o gestor, de 6 a 9 segundos para menos de 0,4 segundo, com exatamente os mesmos lançamentos. Para desfazer: `sql/029_rollback.sql`.

## Migração 030 — banco só com 2 folgas por semana

Corrige o erro **"Bloqueado: no regime compensatório, o ciclo de 16/12/26 a 15/01/27 precisa de 9 DSR (dias do ciclo × 2 ÷ 7, arredondado para cima, em qualquer dia)"** ao publicar ou lançar a escala. A regra da empresa é **2 folgas em cada semana de segunda a domingo**. O site já usava só essa regra, mas o banco ainda cobrava o mínimo do ciclo do regime compensatório em dois casos: quando a `config_escala` estava com `regime_dsr` compensatório, ou quando o funcionário tinha a regra "compensatório" gravada no ciclo (migração 027).

1. No **SQL Editor**, execute `sql/030_so_2_folgas_por_semana.sql` inteiro. Pode rodar mais de uma vez e não altera lançamentos.
2. Rode `sql/admin/verificar_migracoes.sql`: a coluna `030_so_2_folgas_por_semana` fica `true`.
3. Publique de novo a escala que deu o erro.

Depois dela, o banco cobra 2 DSR em cada semana de segunda a domingo e nunca o mínimo do ciclo, mesmo com registros antigos de "compensatório" (eles ficam guardados, sem efeito). A `config_escala` fica com `regime_dsr = semanal` e `meta_dez_2026 = off`, e o aviso "Banco com outra regra de DSR" some do Gerar escala. Para desfazer: `sql/030_rollback.sql` (a `config_escala` não volta sozinha).

## Migração 031 — no máximo 2 DSR por semana

A regra da empresa é **2 folgas em cada semana de segunda a domingo, nem mais nem menos**. O banco já cobrava o mínimo de 2. Esta migração passa a recusar a 3ª folga na mesma semana, a partir da semana de 14/12/2026. Feriado não trabalhado e férias não contam como folga.

1. No **SQL Editor**, execute `sql/031_maximo_2_dsr_semana.sql` inteiro. Pode rodar mais de uma vez e não altera lançamentos.
2. Rode `sql/admin/verificar_migracoes.sql`: a coluna `031_maximo_2_dsr_semana` fica `true`.

A conferência acontece no fim de cada gravação. Por isso, ao publicar pelo Gerar escala, trocar o dia da folga (um dia vira trabalho e outro vira folga) funciona normalmente. Na tela, para mudar o dia de uma folga numa semana que já tem 2, limpe ou troque antes uma delas. Semanas que já têm 3 folgas continuam como estão, mas aparecem na tabela "Regras quebradas", e o banco recusa uma nova folga nelas. Para desfazer: `sql/031_rollback.sql`.

## Migração 032 — semana de 14 a 20/12 inteira no banco

Até a 031, na semana de 14 a 20/12/2026 o banco contava só os dias a partir de 16/12. O site conta a semana inteira, de segunda a domingo. Por isso uma folga lançada em 14 ou 15/12 não valia para o banco, e a publicação parava com "Bloqueado: a semana de 16/12/26 a 20/12/26 precisa de 2 DSR ... Restariam 1 dias para DSR".

1. No **SQL Editor**, execute `sql/032_semana_desde_14_12.sql` inteiro. Pode rodar mais de uma vez e não altera lançamentos.
2. Rode `sql/admin/verificar_migracoes.sql`: a coluna `032_semana_desde_14_12` fica `true`.
3. Publique de novo a escala que tinha falhado. O que já foi gravado continua.

Para desfazer: `sql/032_rollback.sql`, que volta à função da 028.

## Migração 033 — cidade no cadastro do funcionário

1. Confirme com `sql/admin/verificar_migracoes.sql` que a 025 está aplicada. A 017 criou a coluna `municipio`.
2. No **SQL Editor**, execute `sql/033_municipio_no_cadastro.sql` inteiro. Ela troca `salvar_funcionario` por uma versão com o parâmetro `p_municipio`, o último e opcional. Sem esse parâmetro, a cidade fica como está; com texto vazio, o funcionário fica sem cidade.
3. Rode de novo `verificar_migracoes.sql`: a coluna `033_municipio_no_cadastro` fica `true`. Depois atualize o site (Ctrl+F5). Em **Funcionários → Editar**, o campo **Cidade** passa a ser gravado.

Sem a 033, o cadastro continua salvando normalmente enquanto a cidade não é alterada; ao mudar a cidade, o site pede esta migração. Para desfazer, execute `sql/033_rollback.sql`. As cidades já gravadas continuam no cadastro.

## Migração 034 — login da diretoria

1. No **SQL Editor**, execute `sql/034_login_diretoria.sql` inteiro. Ela acrescenta o perfil `diretoria`, que lê todos os setores como o gerente e não grava nada. Pode rodar mais de uma vez.
2. Rode `sql/admin/verificar_migracoes.sql`: a coluna `034_login_diretoria` fica `true`.
3. Crie o login com `sql/admin/criar_login_diretoria.sql`. O passo a passo está em `docs/LOGINS_E_GRUPOS.md`.

Para desfazer: troque antes o perfil dos logins da diretoria e rode `sql/034_rollback.sql`.

## Migração 035 — leitura mais rápida das tabelas do funcionário

Reduz o uso do banco. A análise do `pg_stat_statements` mostrou leituras de tabelas pequenas levando perto de 1 segundo cada (`padroes_escala`, `horarios_jornada`, `ferias`, `regime_dsr_funcionario`), repetidas a cada minuto em cada aba aberta do site. A regra de acesso dessas tabelas conferia a permissão em cada linha, como a de `jornadas` antes da 029.

- As quatro tabelas passam a usar a mesma regra da 029: a lista de funcionários que o login pode ver é montada uma vez por consulta (`funcionarios_visiveis`). Quem vê o quê não muda.
- A função `ultima_alteracao()` devolve um marcador que muda sempre que algo é gravado (o último registro da auditoria e a data da configuração da escala). O site confere esse marcador a cada minuto e só recarrega tudo quando ele muda, e de qualquer forma a cada 10 minutos. Ela não devolve dados de funcionários.
- O site deixou de buscar `regime_dsr_funcionario`, que não era usada (o site só trabalha com 2 folgas por semana).

1. No **SQL Editor**, execute `sql/035_leitura_rapida_tabelas.sql` inteiro (precisa da 029). Não altera dados nem as rotinas de gravação.
2. Rode `sql/admin/verificar_migracoes.sql`: a coluna `035_leitura_rapida_tabelas` fica `true`.
3. Abra o site com um login de cada tipo que vocês usam e confira na página Escalas, em Jornada e em Padrão que cada um vê os mesmos funcionários, horários, padrões e férias de antes.

O site funciona com ou sem a 035: sem ela, recarrega tudo a cada minuto, como antes. Para desfazer: `sql/035_rollback.sql`.

## Migração 036 — jornada que vira a noite

Permite cadastrar na página Jornada quem entra num dia e sai no outro (ex.: entrada 12:00 PM com jornada de 10:00 e 02:00 de almoço → saída 12:00 AM do dia seguinte; entrada 10:00 PM → saída de manhã). Antes, o banco recusava a saída depois da meia-noite.

- Só troca a função de conferência `horario_jornada_erro`. A jornada continua limitada a 10h e o intervalo mínimo da CLT continua valendo.
- O início do almoço continua gravado como horário do dia: um horário menor ou igual ao da entrada é do dia seguinte (entrada 08:00 PM, almoço 01:00 AM).

1. No **SQL Editor**, execute `sql/036_jornada_noturna.sql` inteiro (precisa da 021). Não altera dados.
2. Rode `sql/admin/verificar_migracoes.sql`: a coluna `036_jornada_noturna` fica `true`.

Sem a 036, o site mostra a saída do dia seguinte, mas o banco recusa ao salvar. Para desfazer: `sql/036_rollback.sql`.

## Migração 037 — horário diferente em alguns dias da semana

Permite cadastrar na página Jornada um horário diferente para alguns dias da semana (ex.: sábado com entrada 08:00 e jornada de 04:00). Os outros dias seguem o horário principal.

- `horarios_jornada` ganha a coluna opcional `horarios_dia` (os dias com horário próprio). Cada dia passa pelas mesmas regras do horário principal (jornada até 10h, intervalo da CLT).
- `salvar_horario_jornada` ganha o parâmetro opcional `p_horarios_dia`.
- A extração da escala do ciclo ganha a aba **Jornada por dia** (segunda a domingo) e a coluna "Horário diferente em alguns dias".

1. No **SQL Editor**, execute `sql/037_jornada_por_dia.sql` inteiro (precisa da 021). Não altera os dados gravados.
2. Rode `sql/admin/verificar_migracoes.sql`: a coluna `037_jornada_por_dia` fica `true`.

Sem a 037, o site continua salvando a jornada normal; só o horário diferente por dia fica indisponível (aparece um aviso ao salvar). Para desfazer: `sql/037_rollback.sql` (apaga os horários diferentes gravados).

## Migração 038 — login de consulta por gestor

1. No **SQL Editor**, execute `sql/038_login_gestor_consulta.sql` inteiro (depois da 034). Ela acrescenta o perfil `gestor_consulta` e a tabela `logins_consulta_gestor`: um login separado, que lê só os funcionários dos gestores ligados a ele e não grava nada, como a diretoria. O login dos gestores não muda. Pode rodar mais de uma vez.
2. Rode `sql/admin/verificar_migracoes.sql`: a coluna `038_login_gestor_consulta` fica `true`.
3. Crie os logins com `sql/admin/criar_login_gestor_consulta.sql`. O passo a passo está em `docs/LOGINS_E_GRUPOS.md`.

Para desfazer: troque antes o perfil desses logins e rode `sql/038_rollback.sql` (apaga a tabela de vínculos). Teste em banco descartável: `tests/login_gestor_consulta.sql`, com as migrações 001–038.

## Migração 039 — folga por trabalhar no feriado (FC)

Quem trabalha (T) num feriado ganha uma folga a mais no mesmo ciclo, a **FC**, que não é DSR. (A 038 é o login de consulta por gestor; a 039 não depende dela.)

- `jornadas.situacao` aceita o novo valor `folga_feriado`. `salvar_jornada` e `salvar_escala_lote` passam a aceitá-lo, com os mesmos perfis de antes.
- Nova função `ciclo_escala(data)`: o ciclo da escala que contém a data (como no site; com ciclo de 16 a 15, o primeiro vai de 14/12/2026 a 15/01/2027).
- Novo gatilho `validar_folga_feriado`, conferido no fim da gravação: no ciclo, a quantidade de FC não passa a de feriados trabalhados (feriado nacional, da empresa ou do município da pessoa), e a FC não cai em dia de feriado. Também impede tirar o trabalho de um feriado do qual uma FC depende.
- Regra das 2 DSR por semana (032): o dia da FC não está disponível para DSR. Férias: não aceitam FC, e cadastrar férias apaga a FC do período.

1. No **SQL Editor**, execute `sql/039_folga_feriado.sql` inteiro (precisa da 017, 026 e 028). Não altera os dados gravados.
2. Rode `sql/admin/verificar_migracoes.sql`: a coluna `039_folga_feriado` fica `true`.

Para desfazer: `sql/039_rollback.sql`. Ele só roda sem nenhuma FC lançada; troque ou limpe antes os dias com FC.

## Migração 040 — afastamento por doença (AF)

Cadastro de afastamento por doença, como as férias: nos dias de afastamento não se lança Trabalho, DSR nem folga de feriado (FC).

- A tabela `ferias` ganha a coluna `tipo` (`ferias` ou `doenca`). As férias continuam com mínimo de 20 dias; o afastamento não tem mínimo. Um período não cruza outro do mesmo funcionário (férias ou afastamento).
- Nova função `salvar_afastamento(funcionário, primeiro dia, último dia)`: apaga os lançamentos desses dias (menos o feriado não trabalhado) e grava o afastamento. Exclui com `remover_ferias`, como as férias. Mesmos perfis das férias (geral, administrador e gestor).
- O gatilho que bloqueia a escala nas férias passa a ter a mensagem do afastamento ("Funcionário afastado por doença em …").

1. No **SQL Editor**, execute `sql/040_afastamento_doenca.sql` inteiro (precisa da 026). Não altera os dados gravados: as férias existentes ficam com tipo `ferias`.
2. Rode `sql/admin/verificar_migracoes.sql`: a coluna `040_afastamento_doenca` fica `true`.

Sem a 040, o botão Afastamento fica escondido. Para desfazer: `sql/040_rollback.sql`. Ele só roda sem nenhum afastamento cadastrado; exclua antes os afastamentos.

## Migração 041 — equipe da escala (filtro "Equipe")

Cria no cadastro do funcionário a **equipe da escala** (coluna `equipe_escala`, ex.: "Equipe 1"), usada pelo filtro **Equipe** da página Escalas. É diferente do setor. Não muda permissões.

1. No **SQL Editor**, execute `sql/041_equipe_escala.sql` inteiro. Não altera os dados gravados: todos ficam sem equipe.
2. Cadastre as equipes com o modelo `sql/admin/definir_equipe_escala.sql`. Copie o modelo para `sql/admin/privado/` antes de preencher com matrículas reais.
3. Rode `sql/admin/verificar_migracoes.sql`: a coluna `041_equipe_escala` fica `true`.

Sem a 041, o filtro Equipe não aparece. Para desfazer: `sql/041_rollback.sql` (apaga a coluna e as equipes cadastradas).

## Migração 042 — revisão de permissões (segurança, fase 2)

A revisão não achou brecha: todas as tabelas têm RLS, ninguém grava direto nas tabelas, e as funções que gravam recusam diretoria, gerente, gestor consulta, conta sem perfil e conta bloqueada. A matriz completa está em `docs/MATRIZ_PERMISSOES.md`. A 042 só acrescenta reforços e não muda o que o site faz:
- **Auditoria imutável:** `public.auditoria` não aceita alteração nem exclusão, nem pelo SQL Editor.
- **Objetos novos fechados por padrão:** tabelas e funções criadas depois dela não ficam abertas para o site sem um GRANT explícito.
- **Função auxiliar só para logados:** `normalizar_municipio` deixa de ser executável por quem não está logado.

1. No **SQL Editor**, execute `sql/042_revisao_permissoes.sql` inteiro. Pode rodar de novo.
2. Rode `sql/admin/validar_permissoes.sql`. Ele só lê e confere no banco de verdade: tabelas sem RLS, privilégios a mais, regras liberadas para todos, funções sem `search_path`, funções abertas para quem não está logado, a auditoria imutável, buckets públicos e contas (gestor ou gestor consulta sem gestor ligado, contas sem perfil, bloqueadas). Corrija o que vier **ATENÇÃO**.
3. Rode `sql/admin/verificar_migracoes.sql`: a coluna `042_revisao_permissoes` fica `true`.

Para desfazer: `sql/042_rollback.sql`. A auditoria volta a aceitar alteração pelo SQL Editor; o site continua sem acesso a ela.

## Migração 043 — histórico de acessos e sessões (segurança, fase 3)

Registra quem entrou no site, quando, por quanto tempo, de qual IP e navegador, as páginas abertas, as exportações de planilha, como saiu (botão Sair, inatividade, tempo máximo) e as tentativas de login com erro. **Ninguém vê esse histórico pelo site**: as tabelas não têm acesso para o site, que só chama as funções de registro. Por enquanto, a consulta é pelo SQL Editor; a página de Segurança, só para o login geral, vem na fase 4.

O site também passa a **sair sozinho**:
- depois de **30 minutos sem uso** (mouse, teclado, toque ou rolagem; o uso em outra aba do site também conta);
- quando a sessão passa de **8 horas**;
- quando a conta é bloqueada ou fica sem perfil, em até 2 minutos.

A saída por inatividade vale só para aquele navegador; o botão Sair continua saindo de todos.

1. No **SQL Editor**, execute `sql/043_historico_acessos.sql` inteiro. Pode rodar de novo.
2. Rode `sql/admin/verificar_migracoes.sql`: a coluna `043_historico_acessos` fica `true`.
3. Entre no site, abra uma página e rode `sql/admin/usuarios_online.sql`: você aparece como **Ativo**.

Consultas (só leem; o resultado tem e-mails e IPs reais, então não salve no repositório):
- `sql/admin/usuarios_online.sql`: quem está no site agora, como Ativo (usou nos últimos 5 minutos), Inativo (site aberto e parado há até 15 minutos) ou Offline (fechou sem sair).
- `sql/admin/historico_acessos.sql`: sessões, eventos e tentativas de login com erro dos últimos 7 dias, com filtro por e-mail.

Para mudar os tempos, rode no SQL Editor (exemplo com 20 minutos de inatividade):
`update public.config_seguranca set valores = valores || '{"inatividade_min": 20}', atualizado_em = now();`
As chaves são `inatividade_min`, `sessao_max_horas`, `ativo_min`, `inativo_min` e `retencao_dias`.

**O que é confirmado e o que é informado:**
- O servidor confirma a conta, o perfil, os horários e o IP de origem.
- O navegador informa o user-agent (navegador, sistema e aparelho), a página e o tipo de exportação.
- Na tentativa de login com erro, o e-mail registrado é o que foi digitado.
- IP e navegador servem de referência, não de prova.

**Limites:**
- Quem burlar o site não sai por inatividade, mas continua limitado pelas regras do banco.
- A duração da sessão no próprio Supabase (Authentication → Sessions) é do plano Pro.

**Consumo:**
- 1 chamada no login.
- 1 a cada 2 minutos, só enquanto a pessoa usa o site.
- 1 por troca de página e 1 por exportação.
- Há limite de eventos por pessoa e de tentativas de login por IP; o excesso é ignorado.

**LGPD:** IP e navegador são dados pessoais. O registro serve à segurança do sistema; avise os usuários de que os acessos são registrados. A rotina para apagar registros antigos (`retencao_dias`, padrão 365 dias) vem numa próxima fase.

Para desfazer: `sql/043_rollback.sql`. Ele **apaga o histórico de acessos**, e o site para de registrar e de sair sozinho, mas continua funcionando.

## Migração 044 — página Segurança e Auditoria (segurança, fase 4)

Cria a página **Segurança** no site, só para o login geral. Ela substitui o SQL Editor nas consultas do dia a dia:
- **Painel:** quantos estão ativos e inativos agora, acessos de hoje, logins com erro nas últimas 24 horas, alterações de hoje e contas bloqueadas.
- **Online agora:** quem está no site, com IP e navegador, e o botão **Encerrar** sessão.
- **Acessos, Eventos e Login com erro:** o histórico da 043, com filtro de período e e-mail.
- **Auditoria:** cada alteração registrada (quem, quando, onde, o funcionário a que se refere e o que mudou), com filtros. **Só consulta:** a auditoria continua sem alteração nem exclusão.
- **Extrair planilha** de cada aba. A extração fica registrada no histórico.

As funções do banco recusam qualquer outro perfil. A regra está no banco, não só no botão escondido do site.

**Encerrar sessão:**
- O site da pessoa sai na próxima ação dela (até 2 minutos de uso).
- Não bloqueia a conta: ela pode entrar de novo. Para tirar o acesso, use `sql/admin/bloquear_desbloquear_usuarios.sql`.
- Fica registrado na auditoria.

1. No **SQL Editor**, execute `sql/044_pagina_seguranca.sql` inteiro (precisa da 043). Pode rodar de novo.
2. Rode `sql/admin/verificar_migracoes.sql`: a coluna `044_pagina_seguranca` fica `true`.
3. Entre com o login geral e abra **Segurança**.

Sem a 044, a página mostra o aviso "Migração 044 pendente". Para desfazer: `sql/044_rollback.sql`. Ele tira só as funções, sem apagar histórico nem auditoria.

## Migração 045 — alertas, gráficos, configuração e limpeza (segurança, fase 5)

Acrescenta três abas à página Segurança (só login geral):
- **Alertas** (primeira aba, com contador dos alertas Alto e Médio). Calculados na hora em que a página abre, sem rotina rodando no Supabase:
  - **Alto:** muitas tentativas de login com erro no mesmo e-mail em 1 hora; o mesmo IP tentando vários e-mails no dia.
  - **Médio:** a mesma conta aberta em IPs diferentes ao mesmo tempo; muitas extrações de planilha em 1 hora; muitos lançamentos da escala alterados ou apagados em 10 minutos; conta que passou a ser geral ou administrador.
  - **Info:** acesso fora do horário; outras mudanças de perfil, bloqueio e desbloqueio; gestor ligado ou desligado de um gestor consulta; configuração alterada, histórico limpo, sessão encerrada.
  - Gerar escala não dispara o alerta de massa, porque só inclui lançamentos. Cada alerta tem o botão **Ver**, que abre o histórico já filtrado.
- **Gráficos:** acessos, alterações e logins com erro por dia, e acessos por perfil (7, 30 ou 90 dias), com a tabela dos números.
- **Configurações:**
  - os tempos de sessão (inatividade, duração máxima, Ativo e Inativo), que valem para o site na próxima ação de cada pessoa;
  - os limites dos alertas;
  - por quanto tempo guardar o histórico de acessos (mínimo 90 dias);
  - o botão **Apagar histórico antigo**, com prévia e confirmação. A auditoria de alterações **nunca** é apagada.
  - Salvar a configuração e limpar o histórico ficam registrados na auditoria.

1. No **SQL Editor**, execute `sql/045_alertas_seguranca.sql` inteiro (precisa da 044). Pode rodar de novo.
2. Rode `sql/admin/verificar_migracoes.sql`: a coluna `045_alertas_seguranca` fica `true`.

A 045 também cria índices para os alertas continuarem rápidos com o histórico crescendo. Sem ela, as três abas novas mostram "Migração 045 pendente" e as outras continuam funcionando. Para desfazer: `sql/045_rollback.sql`. Ele não apaga histórico, configuração nem auditoria.

## Migração 046 — alterar só a partir de uma data, por login

Alguns logins podem ficar limitados a alterar só a partir de uma data. Os dias anteriores ficam só para consulta.

O limite vale para:
- a **escala** (Trabalho, Folga, Feriado), por qualquer caminho: clique no dia, Modo seleção, lote, Gerar escala, Padrão, Dias fixos, Limpar escala e importação;
- **férias e afastamentos** que começam antes da data, que não podem ser criados, alterados nem excluídos;
- vigências de **jornada de horário** que começam antes da data.

Login sem data continua como antes. O banco recusa a gravação mesmo chamando a API direto. No site, os dias anteriores aparecem com cadeado e saem dos lotes antes de enviar.

1. No **SQL Editor**, execute `sql/046_edicao_a_partir_de.sql` inteiro. Pode rodar de novo.
2. Rode `sql/admin/verificar_migracoes.sql`: a coluna `046_edicao_a_partir_de` fica `true`.
3. Para definir a data dos logins, copie `sql/admin/limitar_edicao_por_data.sql` para `sql/admin/privado/` e preencha uma linha por e-mail com a data (`date '2027-01-01'`), ou `null` para tirar o limite. A pessoa vê a mudança ao recarregar o site.

Para desfazer: `sql/046_rollback.sql`. Ele apaga as datas cadastradas.

## Configurações de segurança no painel do Supabase

Estas configurações ficam no painel, não no SQL. O login do site é por **e-mail e senha**.

| Onde (painel do Supabase) | O que configurar | Plano |
|---|---|---|
| Authentication → Sign In / Providers | **Allow new users to sign up: desligado.** Contas só são criadas pelo administrador. Mesmo que alguém se cadastre, sem perfil não vê nada. | Grátis |
| Authentication → Sign In / Providers → Email | Senha com no mínimo 10 caracteres, com letras, números e símbolos. | Grátis |
| Authentication → Rate Limits | Limite de tentativas de login e de e-mails (recuperação de senha) por hora. Os padrões do Supabase já limitam; reduza se quiser. | Grátis |
| Authentication → Attack Protection | **CAPTCHA** (hCaptcha ou Turnstile) contra robôs. Precisa de ajuste no site: não ligue antes disso. | Grátis |
| Authentication → Attack Protection | **Leaked password protection:** recusa senhas que já vazaram na internet. | Pro |
| Authentication → Sessions | **Time-box** (duração máxima, ex.: 8 horas) e **inactivity timeout** (ex.: 30 minutos). | Pro |
| Authentication → Multi-Factor | MFA por aplicativo (TOTP), principalmente para o login geral. Precisa de ajuste no site; fica para uma próxima fase. | Grátis |
| Project Settings → API Keys | A chave `service_role` / `sb_secret_...` nunca vai para o site nem para o repositório. Se vazar, gere outra (*Roll*). | Grátis |
| Database → Backups | Confira se há backup diário. A recuperação de um ponto no tempo (PITR) é paga à parte. | Pro / adicional |

O Supabase limita as tentativas de login por endereço IP, não por conta. Assim, alguém de fora não consegue bloquear a conta de um usuário legítimo errando a senha dele.

## Correção de erro `column "empresa_id" does not exist`

Se os scripts 007–010 já foram aplicados, mas gravar uma jornada apresenta esse erro, execute **somente `sql/011_compatibilidade_banco_legado.sql`**, inteiro, no SQL Editor. Ele corrige funções para funcionar com ou sem a estrutura opcional de empresa/horários. Não adiciona colunas, não troca de banco e não regrava funcionários ou jornadas. Depois, atualize o site e repita a operação. Não é necessário reaplicar os scripts de criação de tabelas para resolver esse erro.

O teste `tests/legacy_schema_compat.sql` é exclusivo para banco descartável e não deve ser executado em produção.

1. Crie uma conta em [Supabase](https://supabase.com/dashboard) e escolha **New project**. Escolha organização, nome, região e senha forte do banco. Guarde essa senha fora do repositório.
2. Após a criação, abra **Project Settings → API Keys**. Copie a **Project URL** e a **publishable key** (`sb_publishable_...`). Em instalações com painel antigo, a chave `anon` pública pode existir, mas prefira a publicável. Jamais copie `secret`, `service_role`, senha do banco ou token de usuário para o código.
3. Edite somente `js/config.js`: defina `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` como strings. Esses valores são públicos; a segurança dos dados depende das políticas do banco.
4. Em **SQL Editor → New query**, execute as migrações numeradas de 001 a 023 em ordem num projeto vazio. Em uma instalação existente, execute apenas as pendentes. A 014 isola os setores, a 015 e a 016 criam o login geral e a 017 aplica a regra legal sem ACT/CCT (2 DSR em cada semana), cria `config_escala` e as funções de publicação e importação: veja o passo a passo acima. Reexecutar a 007 ou a 009 depois disso reinstala regras antigas.
5. Em **Database → Table Editor**, confira `empresas`, `funcionarios`, `jornadas`, `perfis`, `perfil_equipes`, `auditoria` e `migracoes_locais`. Confira as políticas RLS em cada tabela. No SQL Editor, execute `select tablename,rowsecurity from pg_tables where schemaname='public';`; todas essas tabelas devem apresentar `true`.
6. Em **Authentication → Providers → Email**, habilite login por e-mail/senha e desative **Allow new users to sign up** em **Authentication → Settings/General** (o nome pode variar no painel). O frontend não oferece cadastro público, mas desativá-lo no Auth é obrigatório.
7. Em **Authentication → URL Configuration**, configure **Site URL** com a URL HTTPS exata do GitHub Pages, inclusive `/nome-do-repositorio/`. Adicione nas **Redirect URLs** a URL `https://usuario.github.io/repositorio/index.html`. Para testes locais, adicione `http://localhost:8000/index.html`. Não use curingas amplos em produção.
8. Siga o [guia de logins e grupos](LOGINS_E_GRUPOS.md) para criar as contas e vincular cada uma ao setor correto.
9. Confira o acesso com duas contas de setores distintos.
10. Para recuperação de senha, configure o template de e-mail e remetente em **Authentication → Email Templates**. O método `resetPasswordForEmail` envia o usuário de volta a `index.html`; a página exibe o formulário para nova senha. Para uso empresarial e volume maior, configure SMTP próprio conforme a [documentação de e-mail do Supabase](https://supabase.com/docs/guides/auth/auth-smtp). Sem entrega de e-mail configurada, convites e recuperação podem não chegar.
11. Sirva o site localmente (`python -m http.server 8000`) e entre com o administrador. Crie um funcionário, registre e corrija uma jornada, recarregue a página. No Table Editor, confira as tabelas `funcionarios`, `jornadas` e `auditoria`.
12. Teste com usuário `funcionario`, `visualizacao` legado, gestor da Equipe A, gestor de outra equipe e usuário sem perfil. Verifique via interface **e via chamadas diretas à Data API**: anônimo não lê, funcionário não grava, gestor não lê equipe alheia, perfil inativo não recebe dados, e inserção direta em `jornadas` ou alteração de `perfis` falha. Verifique também as regras de sete dias e domingos usando a RPC. Esses testes dependem do projeto Supabase real e não foram executados neste ambiente.

## Atenção à configuração de API

Em **Settings → Data API**, mantenha `public` exposto para as consultas e RPCs usadas pelo frontend. Os grants e RLS dos scripts restringem o acesso. Não conceda `INSERT`, `UPDATE` ou `DELETE` das tabelas a `authenticated` ou `anon`. A chave publicável autoriza acesso ao projeto, mas não substitui o token de login nem contorna RLS.

Referências: [instalação do SDK](https://supabase.com/docs/reference/javascript/installing), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [funções SQL](https://supabase.com/docs/guides/database/functions), [redirecionamentos](https://supabase.com/docs/guides/auth/redirect-urls), [configuração do Auth](https://supabase.com/docs/guides/auth/general-configuration).
