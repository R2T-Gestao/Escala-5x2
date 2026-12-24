# Atualizações

## 2026-12-24 — Páginas Análise e Padrão retiradas

- As páginas **Análise** e **Padrão** saíram do menu e do site, para todos os perfis. Diretoria e gestor (consulta) ficam só com Escalas.
- **Dias fixos** continua igual e ainda pode salvar os dias como padrão do funcionário. Os padrões já salvos continuam no banco.
- Removidos os módulos `js/analise-*.js` (com a planilha e a apresentação em PowerPoint), `js/padrao-page.js` e os testes da Análise. `js/padrao-escala.js` fica: Dias fixos usa.
- Sem migração nova; nada muda no banco.

## 2026-12-22 — Alterar só a partir de uma data, por login (migração 046)

- Cada login pode ter uma data **"altera a partir de"**. Os dias anteriores ficam só para consulta. Login sem data continua como antes.
- Vale para:
  - a escala, por qualquer caminho: clique, Modo seleção, lote do dia, Gerar escala, Padrão, Dias fixos, Limpar escala e importação;
  - férias e afastamentos que começam antes da data;
  - vigências de jornada de horário que começam antes da data.
- No banco: gatilhos em `jornadas`, `ferias` e `horarios_jornada` recusam a gravação, mesmo chamando a API direto.
- No site:
  - o nome do login mostra "altera a partir de dd/mm/aaaa";
  - o dia anterior abre só para consulta, com o aviso;
  - os lotes deixam esses dias de fora e dizem quantos ficaram.
- A data é definida por SQL: `sql/admin/limitar_edicao_por_data.sql`. Aplicar antes `sql/046_edicao_a_partir_de.sql`. Para desfazer: `sql/046_rollback.sql`.

## 2026-12-21 — Análise: apresentação em PowerPoint (.pptx) no lugar do HTML

- O botão **Baixar apresentação (PowerPoint)** gera um arquivo `.pptx` widescreen 16:9 com os filtros e as premissas escolhidos na calculadora, com o logo da R2 Telecom.
- Gráficos e tabelas são nativos do PowerPoint, portanto editáveis.
- Slides:
  - capa;
  - resumo executivo;
  - parâmetros;
  - quadro de pessoal (funcionários, solos, em dupla, unidades operacionais, equipes);
  - comparativo 6x1 × 5x2;
  - dias trabalhados (semana e mês);
  - média diária;
  - cobertura de segunda a domingo;
  - horas (semana e mês);
  - déficit e perda;
  - contratações (repor as horas e preservar os dias);
  - antes e depois das contratações;
  - por grupo do "Agrupar por" (gráficos e tabela paginada);
  - premissas.
- A cobertura de segunda a domingo usa a média por dia do modelo (dias trabalhados por semana ÷ 7) em cada dia, porque o modelo não define em que dia caem as folgas.
- Nenhuma regra de cálculo mudou. A biblioteca PptxGenJS 4.0.1 é carregada do jsDelivr só ao gerar, conferida por SRI.
- A exportação em HTML foi removida.

## 2026-12-21 — Análise: visual de relatório nas duas visões

- **Cards**: fundo neutro, marcador colorido da série (6x1, 5x2, déficit, adicionais) ao lado do título, valores na cor do texto e nota separada por uma linha no rodapé, alinhada entre os cards.
- **Abas** das visões em faixa única, com a aba ativa sublinhada.
- **Gráficos comparativos**: cada coluna identificada embaixo (6x1 · antes, 5x2 · depois, 5x2 + adicionais · + N equipes), valor em cima, linha fina ligando as colunas e a diferença num selo com seta (▼ queda, ▲ alta).
- **Por grupo (Agrupar por)**: barras agrupadas 6x1 × 5x2 com o valor no fim de cada barra e a diferença numa coluna à direita ("Diferença"), ligada às barras por uma linha pontilhada.
- **Perda de horas**: legenda "Horas cobertas pela 5x2" e "Déficit (perda)", com o marcador do déficit ao lado do valor.
- Títulos de seção ("Por gestor") com divisor; cabeçalhos da tabela sem caixa alta.
- A apresentação em HTML segue o mesmo visual. Cálculos, valores e informações não mudaram.

## 2026-12-18 — Análise: peso por função divide (dupla = 1 equipe)

- **Peso 2** agora divide a quantidade, em vez de multiplicar:
  - quem trabalha em dupla tem a mesma jornada (entrada, almoço, saída e folgas), então cada funcionário vale 0,5 e **2 funcionários = 1 equipe** (unidade operacional);
  - **peso 1** = cada funcionário é 1 unidade operacional.
  - Fórmula: unidades operacionais = funcionários ÷ peso. Com funções misturadas, peso médio = funcionários ÷ unidades operacionais.
- A regra vale para todos os cálculos, cards, gráficos e tabelas das duas visões, e para a planilha e a apresentação em HTML.
- Exemplo: 30 funcionários em dupla, 44h × 42h:
  - 15 equipes;
  - 90 dias trabalhados por semana na 6x1 e 75 na 5x2;
  - média de 12,86 e 10,71 equipes trabalhando por dia;
  - déficit de 15 dias por semana;
  - 3 equipes adicionais, ou seja, 6 funcionários.
- Os **funcionários reais** ficam separados das **equipes**, num card próprio e em colunas próprias da tabela.
- Os títulos mudam conforme a unidade. Exemplos: "Dias trabalhados pelas equipes por semana", "Média de equipes trabalhando por dia", "Equipes adicionais para preservar os dias", "Horas das equipes por semana".
- Nenhum valor intermediário é arredondado. Só a quantidade final de equipes adicionais é arredondada para cima. Funcionários adicionais = equipes adicionais × funcionários por equipe.
- Não precisa de migração. Os pesos já salvos no navegador continuam valendo, agora com a regra nova.

## 2026-12-18 — Página Análise: duas visões, gráficos novos, pesos salvos e apresentação em HTML

- A página **Análise** agora tem duas abas:
  - **Análise por dias trabalhados**: total de funcionários, dias trabalhados por semana na 6x1 e na 5x2, dias a menos por semana, média de pessoas trabalhando por dia e pessoas para preservar os dias;
  - **Análise por déficit de horas**: total de funcionários, horas por semana e por mês, déficit, perda de horas e pessoas para repor as horas.
- Cada aba tem os seus cards, os seus gráficos e a sua tabela do **Agrupar por**, com colunas próprias.
- Gráficos no padrão de painel empresarial:
  - colunas com grade leve, valor escrito em cada barra e uma linha tracejada ligando as barras comparadas, com a diferença (valor e %) num selo;
  - por grupo (Agrupar por): 6x1 × 5x2 de cada grupo, lado a lado, com a linha ligando as duas barras e a diferença à direita;
  - **Pessoas para preservar os dias** por grupo: o nome do grupo em até 2 linhas à esquerda e só o valor ("3 pessoas") no fim da barra; o resto vai para a dica do mouse.
  - Cores novas, validadas para daltonismo: 6x1 índigo, 5x2 azul, déficit laranja e 5x2 com adicionais verde-água, com tons próprios no tema escuro.
  - No celular, o gráfico não encolhe abaixo de um tamanho legível: rola na horizontal dentro do cartão.
- **Peso por função** vale para todos os resultados das duas abas. Peso 2 = cada pessoa da função conta como 2 (funcionários ponderados = soma dos pesos). Antes, o peso só mudava a reposição.
  - Mudam com o peso: dias trabalhados, médias por dia, horas, déficit, reposição, pessoas para preservar os dias, tabelas, resumo e planilha.
  - A perda em % não muda, porque é uma razão. O quadro real continua com as pessoas reais.
- Botão **Salvar pesos**: os pesos ficam salvos neste navegador e voltam no próximo acesso. O aviso mostra quando há alteração não salva.
- A tabela não tem mais a linha "Soma das linhas (cada … arredondado)". A planilha também não.
- Botão **Baixar apresentação em HTML**: baixa um arquivo .html único, sem scripts e sem links externos, que abre em qualquer navegador. Ele traz:
  - as configurações (filtros, cálculo por equipe, jornadas, Agrupar por, pesos);
  - as duas análises, com cards, gráficos e tabelas;
  - o resumo, o comparativo, o déficit e as premissas.
  - O download fica registrado no histórico de acessos, como a planilha.
- Não precisa de migração.

## 2026-12-18 — Página Análise: foco nos resultados (cards e gráficos grandes)

- A página **Análise** foi reorganizada para destacar os resultados dos cálculos. Os cálculos não mudaram.
- Logo depois dos filtros, o bloco **Resultados: 6x1 × 5x2** mostra 8 cards grandes, nesta ordem:
  - total de funcionários;
  - dias trabalhados por semana na 6x1;
  - dias trabalhados por semana na 5x2;
  - horas por semana (6x1 e 5x2);
  - horas por mês (6x1 e 5x2);
  - déficit de horas por semana e por mês;
  - perda de horas;
  - pessoas para preservar os dias trabalhados.
- Os gráficos dos resultados são grandes e têm o valor escrito em cada barra:
  - dias trabalhados por semana, incluindo a 5x2 com as pessoas para preservar os dias;
  - horas por semana;
  - horas por mês;
  - déficit e perda de horas, com a barra das horas da 6x1 dividida entre o que a 5x2 cobre e o déficit.
- As cores são fixas: 6x1 laranja, 5x2 azul, déficit vermelho e 5x2 com adicionais verde, com legenda.
- **Agrupar por** foi para o painel de filtros. Ele define os gráficos por grupo (déficit de horas e pessoas para preservar os dias, os 10 maiores) e a tabela por grupo.
- O comparativo, o déficit e contratação, o resumo e as premissas ficam em **Detalhes do cálculo**, que começa fechado.
- **Peso por função** foi para o fim da página, começa fechado e com todas as funções em peso 1.
- Saiu o botão "Voltar para 44h × 42h". Os cenários de 42h e 40h continuam.
- Não precisa de migração.

## 2026-12-18 — Escalas › Tabela: coluna Equipe, agrupamento por equipe e tabela mais larga

- Nova coluna **Equipe** (equipe da escala, migração 041) entre **Colaborador** e **Sexo**. Ela aparece quando algum funcionário mostrado tem equipe, como o filtro Equipe e a extração do ciclo. Quem não tem equipe aparece como *Sem equipe*.
- As linhas ficam **agrupadas por equipe**, na ordem das equipes pelo nome, com os números em ordem numérica: ITABUNA - 1, ITABUNA - 2, ..., ITABUNA - 10. *Sem equipe* fica por último. Dentro de cada equipe, a ordem dos funcionários continua a mesma. Uma linha separa uma equipe da outra.
- A lista do filtro Equipe segue a mesma ordem.
- Na Tabela, a página usa a largura da janela, em vez do limite de 1380px. Em telas a partir de 1600px, as colunas de nome e equipe ficam mais largas.
- Cada dia tem uma largura mínima de leitura. Se os dias não couberem, a grade rola para o lado dentro da caixa, com **Colaborador** e **Equipe** presos à esquerda. O cabeçalho continua preso no topo da caixa. Sem rolagem, nada muda: o cabeçalho fica preso abaixo do menu ao rolar a página.
- Não precisa de migração. Para definir as equipes, use `sql/admin/definir_equipe_escala.sql`.

## 2026-12-17 — Página Análise: regras do modelo de dimensionamento, cálculo por equipe e peso por função

- A página **Análise** passa a seguir as regras do modelo de dimensionamento 6x1 → 5x2 (Calculadora e Painel). Continua usando só a **quantidade de funcionários únicos** dos filtros, sem ler a escala.
- Premissas na página:
  - **cálculo por equipe**: individual (1 pessoa), dupla (2) ou trio (3). Com 2 ou 3, dias trabalhados, média por dia e adicionais aparecem em **equipes** (ex.: "1 equipe", não "1 funcionário");
  - **jornada semanal** da 6x1 (padrão 44h) e da 5x2 (padrão 42h), com botões para os cenários 42h (transição) e 40h (final);
  - mês = 52 ÷ 12 semanas.
- Cards: só os 6 pedidos.
  - Total de funcionários.
  - Dias trabalhados por semana e por mês (6x1 → 5x2).
  - Comparativo: média trabalhando por dia, ex.: 6,86 → 5,71.
  - Pessoas (ou equipes) por dia, em média: o déficit por dia.
  - Pessoas (ou equipes) adicionais estimadas.
- Comparativo antes e depois, com a diferença: dias trabalhados, jornada semanal (44h → 42h, −2h), jornada diária (7h20 → 8h24, +1h04), média por dia e horas por semana, mês e dia.
- **Peso por função** (como o "peso por equipe" do modelo):
  - cada função das pessoas dos filtros aparece com "Peso 1 · normal" ou "Peso 2 · duplica", além dos botões "Todas peso 1" e "Todas peso 2";
  - peso 2 duplica o déficit das pessoas daquela função (ex.: 4h passam a valer 8h);
  - peso médio = soma dos pesos ÷ funcionários; déficit ponderado = déficit real × peso médio; FTE = déficit ponderado ÷ jornada nova;
  - o peso também entra nos adicionais para preservar os dias trabalhados; o quadro e as horas reais não mudam;
  - cada gestor usa o peso médio das suas pessoas;
  - os pesos ficam só na tela até recarregar a página (nada é gravado);
  - na planilha, a aba **Pesos** alimenta o peso médio por fórmula.
- Novo bloco **Déficit e contratação**:
  - déficit de horas por semana, mês e dia, perda %, peso médio e déficit ponderado;
  - FTE = déficit ÷ jornada nova;
  - adicionais para repor as horas = teto(FTE ÷ tamanho da equipe);
  - quadro e capacidade após contratar;
  - adicionais para preservar os dias trabalhados (outro objetivo, não somar).
- Gráficos:
  - dias trabalhados por semana;
  - média por dia;
  - jornada diária;
  - horas por semana (6x1, 5x2 sem contratar e 5x2 após contratar);
  - horas por mês;
  - déficit de horas por gestor.
- Consolidado por gestor (ou cidade, função, setor, equipe):
  - o total geral é calculado com a quantidade total;
  - a linha "Soma das linhas" soma os arredondamentos de cada grupo (regra do Painel do modelo).
- Planilha com fórmulas, em 6 abas: Comparativo, Déficit e contratação, Por gestor, Pesos, Funcionários e Premissas.
- O HTML do modelo de referência fica fora do repositório (.gitignore), porque contém a base real de colaboradores.

## 2026-12-17 — Página Análise refeita: capacidade 6x1 × 5x2 pela quantidade de funcionários

- A página **Análise** agora é uma simulação matemática: usa só a **quantidade de funcionários únicos** dos filtros. Não lê mais os dias, as folgas, as férias nem os feriados lançados na escala.
- Premissas na página:
  - jornada diária de cada escala, sem o intervalo (padrão 8h24 nas duas, com botão para voltar ao padrão);
  - mês de referência, que define os dias usados nas estimativas mensais.
- Fórmulas (N = funcionários, H = jornada diária, D = dias do mês):
  - jornadas semanais = N × 6 (6x1) ou N × 5 (5x2); média estimada por dia = jornadas ÷ 7;
  - horas semanais = jornadas × H; por dia = ÷ 7; mensais (estimativa) = × D ÷ 7;
  - horas faltantes = 6x1 − 5x2 e redução % sobre a 6x1; quando a 5x2 tem mais horas, a página mostra o aumento;
  - funcionários necessários na 5x2 = arredondar para cima (horas semanais 6x1 ÷ (5 × H5)); adicionais = máximo entre 0 e (necessários − N).
- Exemplo conferido nos testes: 47 funcionários com 8h24 nas duas dão 2.368h48 × 1.974h por semana, 394h48 faltando (16,67%), 1.692h em 30 dias e 10 funcionários adicionais.
- O que a página mostra:
  - cartões: total de funcionários, capacidade semanal 6x1 e 5x2, horas faltantes, redução e funcionários adicionais;
  - tabela comparativa com todos os indicadores;
  - gráficos: média de funcionários por dia, horas semanais, horas mensais e redução em %;
  - consolidado por gestor (ou cidade, função, setor, equipe) com o total geral dos filtros;
  - resumo, ponte das horas e premissas.
- Médias por dia aparecem como estimadas (não são as pessoas presentes em uma data) e os valores mensais como estimativas. Filtros sem funcionários e jornada zerada não dão erro.
- A planilha tem as abas Comparativo e Por gestor com fórmulas do Excel: mudar a jornada ou os dias do mês na aba Comparativo recalcula tudo. Também tem as abas Funcionários (quem entrou na conta) e Premissas.
- Saíram a necessidade por dia, o déficit por data, os gargalos e as simulações de contratar e de redistribuir, que dependiam da escala lançada. Não precisa de migração.

## 2026-12-17 — Página Análise: necessidade, déficit e simulações

- Nova seção **Necessidade e déficit** na página Análise. Você informa quantas pessoas precisam trabalhar em cada dia da semana.
  - Fica salvo só neste navegador, para o seu login e o filtro de gestor escolhido. Nada vai para o banco e não precisa de migração.
  - Botões para copiar a média da 6x1 simulada, copiar segunda para terça a sexta e limpar.
- O que a seção mostra:
  - déficit e excedente no período, em dias-pessoa e em horas;
  - cobertura da necessidade e datas abaixo da necessidade;
  - gráfico com a necessidade marcada sobre as barras da 5x2;
  - tabela por dia da semana e gargalos (as datas com maior falta).
- Data em que ninguém tem escala lançada fica fora ("sem dados"), porque não se sabe quem vai trabalhar. Data com parte das pessoas sem lançamento entra e fica marcada nos gargalos.
- **Quantas pessoas faltam**: o maior entre o dia mais descoberto e os dias-pessoa (cada pessoa nova trabalha 5 dias). A conta por horas também aparece, com o aviso de que horas não cobrem o dia em que falta gente.
- **Simulação de contratar**: N pessoas a mais na 5x2, cada uma nos 5 dias com maior falta, mostrando a falta que sobra em cada dia.
- **Simulação de redistribuir as folgas**: o mesmo quadro e os mesmos dias-pessoa, mudando o dia da folga sem passar das pessoas disponíveis no dia. Quando a necessidade passa do quadro, a página avisa que só contratando a falta diminui.
- As simulações são estimativas por semana média: não geram nem publicam escala e não conferem as regras de domingo nem de dias seguidos.
- A planilha ganha as abas Déficit por dia, Gargalos e Simulações, e as premissas da necessidade.

## 2026-12-17 — Página Análise: comparativo 6x1 × 5x2

- Nova página **Análise** para todos os perfis, cada um no seu escopo: gestor e gestor consulta veem só os funcionários ligados a eles; o geral vê todos. Só leitura: nada é gravado e não precisa de migração.
- A **5x2** é a escala lançada no sistema (escalado, não ponto), com a jornada cadastrada de cada dia (horário diferente por dia da semana e turno que passa da meia-noite).
- A **6x1** é **simulada por cálculo**, com as mesmas pessoas e datas: 6 dias e 1 DSR por semana, carga semanal editável (padrão 44 h, ou 7h20 por dia). A folga pode ser distribuída igualmente, sempre no domingo ou no dia do 1º DSR da pessoa.
- Férias, afastamento, feriado não trabalhado, FC e dias sem lançamento ficam fora dos dois cenários. Os dias sem lançamento aparecem em "Dados incompletos".
- Período por semana, mês ou ciclo (16 a 15), sempre com semanas de segunda a domingo; a semana que cruza a ponta do período aparece como incompleta.
- Filtros num só painel: gestor, cidade, função, setor, equipe (aparece quando há equipe cadastrada) e funcionário.
- O que a página mostra:
  - cartões: dias-pessoa, pessoas por dia, DSR, horas, redução e capacidade mantida;
  - gráficos com o valor escrito em cada barra;
  - tabela por gestor, setor, cidade, função ou equipe;
  - cobertura por dia da semana, com mínimo, máximo e média ponderada de segunda a sexta;
  - horas por semana;
  - de onde vem a diferença de horas (efeito dos dias e efeito da jornada);
  - resumo em texto simples e as premissas do cálculo.
- **Extrair planilha** gera as abas Resumo, Cobertura, Por semana e Por grupo, mais:
  - **Base**: uma linha por pessoa, data e cenário;
  - **Conferência**: as fórmulas CONT.SES e SOMASES calculadas no Excel ao lado dos números do sistema;
  - **Premissas**.

## 2026-12-17 — Segurança (fase 5): alertas, gráficos e configurações

- Página Segurança ganha três abas (migração **045**, só login geral):
  - **Alertas**, com contador, nos níveis Alto, Médio e Info: tentativas de login com erro em sequência, IP tentando vários e-mails, acesso fora do horário, conta aberta em dois lugares, muitas extrações, alterações ou exclusões em massa na escala e mudanças de perfil. O botão **Ver** abre o histórico já filtrado.
  - **Gráficos** de acessos, alterações e logins com erro por dia, e de acessos por perfil.
  - **Configurações**: tempos de sessão, limites dos alertas, tempo de guarda do histórico e limpeza do histórico antigo, com prévia e confirmação. A auditoria de alterações nunca é apagada.
- Tudo calculado na hora em que a página abre, sem rotina rodando no Supabase, com índices novos para continuar rápido.

## 2026-12-17 — Segurança (fase 4): página Segurança e Auditoria

- Nova página **Segurança**, só para o login geral (migração **044**):
  - painel com ativos e inativos agora, acessos de hoje, logins com erro (24h), alterações de hoje e contas bloqueadas;
  - abas **Online agora**, **Acessos**, **Eventos**, **Login com erro** e **Auditoria**, com filtros de período, e-mail, tabela, operação e busca;
  - **Extrair planilha** de cada aba.
- Auditoria legível: quem alterou, quando, onde, o funcionário a que se refere e o que mudou (ex.: "20/12/2026: T → D"). Só consulta: continua sem alteração nem exclusão.
- **Encerrar sessão:** o site da pessoa sai na próxima ação. A conta não é bloqueada, e o encerramento fica registrado na auditoria.
- O banco recusa todos os outros perfis nessas consultas, não só o site.

## 2026-12-17 — Segurança (fase 3): histórico de acessos e saída automática

- Migração **043**: registra entradas, páginas abertas, exportações de planilha, saídas e tentativas de login com erro, com IP, navegador, sistema e aparelho. O site não lê esse histórico; a consulta é pelo SQL Editor (`sql/admin/usuarios_online.sql` e `sql/admin/historico_acessos.sql`).
- O site sai sozinho:
  - depois de 30 minutos sem uso;
  - quando a sessão passa de 8 horas;
  - quando a conta é bloqueada ou fica sem perfil.
  Uma mensagem explica o motivo na tela de login. Os tempos são configuráveis (`public.config_seguranca`).
- Feito para não pesar no Supabase: sinal a cada 2 minutos só durante o uso, e limites contra excesso de registros.
- Sem a 043 no banco, o site funciona como antes; só a saída por inatividade (30 minutos) já vale.

## 2026-12-17 — Segurança (fase 2): revisão de permissões

- Revisão completa das permissões do banco, com um teste novo (`tests/permissoes_perfis.sql`): cada perfil tenta todas as gravações do site pela API e também direto nas tabelas. **Resultado:**
  - Diretoria, gerente, gestor consulta, conta sem perfil, conta bloqueada e quem não está logado não gravam nada.
  - Ninguém grava direto nas tabelas nem troca o próprio perfil.
  - Cada perfil lê só o seu escopo (o gestor consulta, só os funcionários dos gestores ligados ao e-mail).
- Migração **042** (reforços, sem mudar o que o site faz):
  - a auditoria não pode ser alterada nem apagada, nem pelo SQL Editor;
  - tabelas e funções novas ficam fechadas por padrão;
  - uma função auxiliar deixa de ser aberta para quem não está logado.
- Novo `sql/admin/validar_permissoes.sql`, que confere o banco de verdade (RLS, privilégios, funções, auditoria, contas) e aponta o que precisa de atenção.
- Documentação: `docs/MATRIZ_PERMISSOES.md` (o que cada perfil vê e faz, no site e no banco) e as configurações de segurança do painel do Supabase (cadastro público, senha, limites, CAPTCHA, sessões, MFA, backup), com o que é grátis e o que é do plano Pro.
## 2026-12-17 — Correção: gestor consulta sem nenhum funcionário

- Um login trocado para gestor consulta pelo `alterar_perfil_usuario.sql` ficava sem gestor ligado e não via nenhum funcionário. Isso acontecia principalmente com o login de um gestor.
- Novo `sql/admin/corrigir_gestor_consulta_sem_gestor.sql` (não precisa preencher nada):
  - liga o login de um gestor que virou gestor consulta ao próprio gestor;
  - lista os outros e-mails que ainda precisam de um gestor (ligue com `criar_login_gestor_consulta.sql`);
  - mostra todos os gestores consulta com quantos funcionários cada um vê.
- O `alterar_perfil_usuario.sql` agora liga sozinho o login de um gestor ao próprio gestor quando ele vira gestor consulta.
- O `criar_login_gestor_consulta.sql` não barra mais, como "login de um gestor", uma conta que já é gestor consulta.

## 2026-12-17 — Segurança (fase 1): scripts para gerenciar usuários

- **Gestor consulta em lote** (`sql/admin/criar_login_gestor_consulta.sql`, revisto): liga vários e-mails de uma vez, cada um ao(s) gestor(es) que vê. Mostra a tabela E-mail, Gestor, Perfil anterior, Perfil atual e Situação (Atualizado, Já vinculado, Usuário não encontrado, Protegido...). Contas com outro perfil, o login de um gestor e contas bloqueadas não são alteradas.
- Novos scripts no SQL Editor: **listar usuários e perfis**, **listar gestores consulta**, **alterar perfil**, **revogar acessos** (um ou vários) e **bloquear/desbloquear usuários**.
- Proteções: contas geral e administrador só mudam com uma opção explícita no script, e o último login geral ativo nunca é removido nem bloqueado. Nada é apagado de Authentication nem dos perfis.
- Tudo roda em transação, pode rodar de novo sem duplicar e fica registrado na auditoria. O site não muda nesta fase. Passo a passo em `docs/LOGINS_E_GRUPOS.md`.

## 2026-12-17 — Gerar escala: "Intercalar a cada semana"

- Em **Gerar escala → Padrão de grupo** (por pessoa ou por equipe), há uma nova opção no passo do desenho: **Intercalar a cada semana**. Com ela, a cada semana (segunda a domingo) cada funcionário ou equipe passa a fazer os dias da linha seguinte do desenho: a Equipe 1 faz na semana seguinte os dias da Equipe 2, e a última volta para a Equipe 1. Assim o sábado e o domingo de trabalho revezam e não ficam sempre com os mesmos.
- Abaixo da opção aparece quem faz os dias de quem nas 2 primeiras semanas do ciclo. A prévia mostra o selo **Intercalado a cada semana**.
- O revezamento conta as semanas a partir de 14/12/2026, então continua certo de um ciclo para o outro.
- Se a troca de semana juntar mais de 6 dias de trabalho seguidos (ex.: uma linha trabalha de quarta a domingo e a outra de segunda a sexta), o desenho mostra um aviso. Ao gerar, a escala põe DSR para cumprir a regra e marca esses dias na prévia.
- Sem marcar a opção, nada muda.

## 2026-12-16 — Gerar escala "Por equipe": nomes agrupados e coloridos por equipe

- Em **Gerar escala → Padrão de grupo → Por equipe**, cada equipe tem a sua cor: faixa à esquerda, fundo claro e a etiqueta **Equipe N** ao lado do nome.
- Na prévia, os nomes ficam **agrupados por equipe, de cima para baixo** (toda a Equipe 1, depois a Equipe 2...), com uma linha na cor da equipe separando uma equipe da outra.
- A mesma cor aparece no desenho (linha de cada equipe) e no passo **Quem é de cada equipe**, que também fica em ordem de equipe.
- No modo **Por pessoa**, nada muda. A ordem da planilha extraída e da publicação também não muda.

## 2026-12-16 — "Limpar escala" só para o login geral

- O botão **Limpar escala** (apaga de uma vez os lançamentos de vários funcionários num período) agora aparece só para o login **geral**. Gestor e administrador não veem mais o botão; diretoria e gestor consulta já não viam.
- **Dias fixos** continua como antes (geral, administrador e gestor), e todos que lançam escala ainda podem limpar dia a dia (na célula ou no Modo seleção).
- A trava é no site; não precisa rodar nada no Supabase.

## 2026-12-16 — Correção: cores do D e do FE na legenda da Tabela

- Na legenda da visão **Tabela**, o **D** (DSR) voltou a ser verde e o **FE** (feriado) amarelo, como na escala. Desde a entrada do item "Trabalho no feriado" eles apareciam em azul. Agora cada letra da legenda tem a cor própria, sem depender da posição.

## 2026-12-16 — Filtro "Equipe" (equipe da escala)

- Novo filtro **Equipe** na página **Escalas**, ao lado de Função e Cidade. Ele aparece só quando algum funcionário mostrado tem equipe cadastrada (ex.: "Equipe 1", "Equipe 2"), com a quantidade de pessoas em cada opção e "Sem equipe" para quem não tem. Se o filtro some (por exemplo, ao escolher um gestor sem equipes), a seleção é limpa.
- A equipe é diferente do setor: serve para separar as turmas de um gestor que trabalham em dias diferentes.
- Na extração **Escala do ciclo**, a coluna **Equipe** entra depois de Setor quando alguém tem equipe. Os filtros escolhidos aparecem na linha "Filtros".
- Por enquanto a equipe é cadastrada por SQL (modelo em `sql/admin/definir_equipe_escala.sql`); o site só lê.
- Banco: migração **041** (`sql/041_equipe_escala.sql`). Sem ela, o filtro não aparece e o resto funciona normalmente.

## 2026-12-16 — Trabalho no feriado com cor própria

- Na página **Escalas**, o dia de trabalho num feriado continua com a letra **T**, mas com fundo **laranja**, para diferenciar do T comum (azul). Vale para as visões Tabela e Semanal, a tela do celular, a janela do dia e a grade do **Gerar escala** (T◆).
- Passando o mouse, o título mostra "Trabalho no feriado". As legendas ganharam o item "Trabalho no feriado".
- T no feriado com aviso ou descanso obrigatório continua com as cores do aviso. As planilhas .xlsx não mudaram.

## 2026-12-16 — Modo seleção (salvar tudo de uma vez)

- Novo botão **Modo seleção** na página **Escalas** (para quem lança escala). Com ele ligado, os cliques nos dias mudam só a tela, sem gravar no banco a cada clique: não há mais a espera de salvar e recarregar a escala a cada dia marcado.
- As regras continuam valendo a cada clique (2 DSR por semana, 7 dias seguidos, férias, afastamento, FC...), já contando o que foi marcado e ainda não salvo.
- Os dias alterados ficam com borda tracejada laranja, e uma barra no pé da tela mostra quantas alterações faltam salvar, com **Salvar tudo** e **Descartar**. Marcar um dia de volta ao que está no banco tira ele da conta.
- **Salvar tudo** grava tudo num lote só. Se o banco recusar alguma coisa, grava o que for possível, funcionário por funcionário e dia por dia. O que foi recusado continua marcado, com o motivo na barra.
- O site pergunta antes de perder alterações sem salvar: ao desligar o modo, ao descartar, ao sair da conta e ao fechar ou recarregar a página.

## 2026-12-15 — Filtro "Falta dar FC"

- No filtro de DSR da página **Escalas** há a opção nova **Falta dar FC (trabalhou no feriado)**, com a contagem. Ela mostra quem trabalhou em feriado (T no feriado) no ciclo exibido e ainda não tem todas as FC lançadas (folga por trabalhar no feriado).
- Com o filtro ligado, na visão **Tabela** o feriado trabalhado fica com borda em destaque. Passando o mouse, aparece o saldo: feriados trabalhados, FC lançadas e quantas FC faltam no ciclo.
- O filtro aparece também na linha "Filtros" das extrações .xlsx. Os logins de consulta continuam sem o filtro de DSR.

## 2026-12-15 — Afastamento por doença (AF)

- Novo botão **Afastamento**, ao lado de **Férias**, na página **Escalas**: escolha o funcionário, o **primeiro** e o **último dia** do afastamento por doença. Não tem mínimo de dias (pode ser 1 dia).
- Funciona como as férias: nos dias de afastamento não se lança Trabalho, DSR nem folga de feriado (FC), e o que já estiver lançado nesses dias é apagado ao cadastrar (o feriado não trabalhado fica). A semana com afastamento não cobra os 2 DSR. Afastamento e férias não podem se cruzar.
- Na escala aparece como **AF**, em rosa, nas visões Tabela, Mensal e Semanal, nas legendas, no filtro da janela do dia e no Visualizar. No **Excel** sai como **AF**, e o Resumo do período ganha a coluna "Afastamento (AF)" quando alguém tem. **Gerar escala**, **Padrão** e **Dias fixos** não mexem nos dias de afastamento.
- A lista da janela mostra os afastamentos do funcionário escolhido (ou os atuais e futuros) e permite excluir.
- Correção: na tela **Gerar escala** e no Excel dela, o dia de folga de feriado (FC) aparecia como "undefined"; agora aparece **FC**.
- Banco: migração **040** (`sql/040_afastamento_doenca.sql`). Sem a 040, o botão Afastamento fica escondido e o resto funciona normalmente.

## 2026-12-15 — Login de consulta por gestor

- Novo tipo de login, **gestor (consulta)** (`gestor_consulta`, migração 038), separado do login do gestor: o e-mail do gestor não muda. Tem o mesmo acesso do login da diretoria (só a página **Escalas**, visões Tabela e Semanal, sem o filtro de DSR, consulta e extrai planilhas, não altera nada), mas vê **só os funcionários dos gestores ligados a ele**.
- Um login de consulta pode ver um ou mais gestores. Os logins são criados com `sql/admin/criar_login_gestor_consulta.sql`, uma linha `('e-mail', 'gestor')` por par.
- No banco, as funções que gravam recusam esse perfil. Teste em banco descartável: `tests/login_gestor_consulta.sql`.

## 2026-12-15 — Folga por trabalhar no feriado (FC)

- Nova sigla **FC** (turquesa): quem trabalha (T) num dia de feriado ganha **uma folga a mais**, que **não é DSR**. Cada FC precisa de um feriado trabalhado **no mesmo ciclo** (16 a 15; o primeiro vai de 14/12/2026 a 15/01/2027). No ciclo, a quantidade de FC não passa a de feriados trabalhados.
- Na janela do dia (página **Escalas**), quem tem feriado trabalhado no ciclo ganha a opção **Folga FC** (atalho **C**), com o saldo do ciclo ("1 de 1 disponível"). Sem saldo, o botão fica desativado e diz por quê. A FC não vai em dia de feriado nem nas férias.
- A FC é descanso: quebra a contagem de dias seguidos de trabalho. Mas a semana continua precisando de **2 DSR**: o dia da FC não conta como DSR e não fica disponível para DSR.
- Não dá para tirar o trabalho de um feriado (trocar por FE, DSR ou limpar) enquanto uma FC do ciclo depende dele: troque ou limpe a FC antes.
- FC aparece nas visões Tabela, Mensal e Semanal, nas legendas, no filtro da janela do dia, no Visualizar e no **Resumo do período** (coluna "Folga de feriado (FC)", só quando alguém tem). No **Excel**, sai como **FC**, em turquesa.
- **Gerar escala**, **Padrão** e **Dias fixos** mantêm a FC já lançada: ela não vira trabalho nem DSR e não é gravada de novo.
- Banco: migração **039** (`sql/039_folga_feriado.sql`). A mesma regra é conferida no banco. Sem a 039, lançar FC dá erro "Jornada inválida" e o resto do site funciona normalmente.

## 2026-12-14 — Jornada: filtro por cidade

- Na página **Jornada**, a lista de funcionários ganhou o filtro **Cidade** (município do cadastro), entre Setor e Gestor. Como os outros, marca 1 ou mais cidades, mostra quantas pessoas há em cada uma e se ajusta aos demais filtros. Quem não tem cidade no cadastro aparece em "Sem município".

## 2026-12-14 — Diretoria: só as visões Tabela e Semanal

- No login da **diretoria**, a página **Escalas** mostra só as visões **Tabela** e **Semanal**. O botão **Mensal** não aparece; se a visão estava em Mensal, abre na Tabela.
- Os outros perfis continuam com as três visões. A extração (.xlsx) não muda.

## 2026-12-14 — Tabela: DSR contado nas semanas completas

- Na página **Escalas**, visão **Tabela**, a coluna de DSR (agora **DSR semanas**) conta os DSR de todas as semanas mostradas, de segunda a domingo, inclusive os dias fora do ciclo que completam a primeira e a última semana. Antes contava só os dias do ciclo (16 a 15). Ex.: no ciclo de 14/12/2026 a 15/01/2027, um DSR em 16 ou 17/01 agora entra na conta.
- O **Resumo do período** (a tabela embaixo da escala) usa a mesma contagem na coluna DSR. As outras colunas (Trabalho, Feriado, Férias) continuam contando só os dias do ciclo.
- Ao passar o mouse na coluna, aparece também quantos desses DSR estão dentro do ciclo.
- **Excel** da escala do ciclo: a coluna "DSR semanas" da aba Escala do ciclo e a coluna DSR da aba Resumo do período usam a mesma contagem.

## 2026-12-14 — Jornada: horário diferente em alguns dias da semana

- Na página **Jornada**, o novo bloco **Horário diferente em alguns dias** permite dar a alguns dias da semana um horário próprio (ex.: sábado com entrada 07:00 AM e jornada de 04:00, sem almoço). Os dias não marcados seguem o horário principal. Dá para ter mais de um grupo (ex.: sábado de um jeito, domingo de outro).
- Cada grupo tem os mesmos campos do horário principal (jornada, almoço, entrada e início do almoço com AM/PM) e mostra a saída e o turno. As regras são as mesmas: jornada até 10h e intervalo da CLT.
- Na lista e nas vigências, quem tem dias diferentes ganha uma linha embaixo (ex.: "Sáb: 08:00 AM–12:00 PM (jornada 04:00, sem almoço)"). No Resumo do período da página Escalas, os dias diferentes aparecem embaixo da jornada.
- **Excel:** a extração da escala do ciclo ganhou a aba **Jornada por dia**, com o horário de segunda a domingo de cada funcionário (entrada–saída, almoço e jornada; dias diferentes em amarelo), e a coluna "Horário diferente em alguns dias" nas abas Escala do ciclo e Resumo do período (e nas extrações de DSR e de funcionários).
- **Banco:** para salvar os dias diferentes, aplique `sql/037_jornada_por_dia.sql` no Supabase (passo a passo em `docs/CONFIGURACAO_SUPABASE.md`). Sem ela, a jornada normal continua sendo salva e aparece um aviso se houver dias diferentes.

## 2026-12-14 — Jornada: horário com AM/PM, turno e saída no dia seguinte

- Na página **Jornada**, a entrada e o início do almoço agora têm AM (manhã, 00h às 11h59; 12:00 AM é meia-noite) ou PM (tarde e noite, 12h às 23h59; 12:00 PM é meio-dia) ao lado. Quem digitar no formato 24 horas (ex.: 20:00) vê o campo virar 08:00 PM ao sair dele.
- O término do almoço e a saída também aparecem com AM/PM, e a lista e as vigências ganharam a coluna **Turno**: Dia, Noite ou Dia/noite (trabalho entre 22h e 5h, CLT art. 73).
- Jornada que vira a noite: a saída pode passar da meia-noite e aparece como "dia seguinte" (ex.: entrada 12:00 PM, jornada 10:00 e almoço 02:00 → saída 12:00 AM do dia seguinte). O almoço também pode cair depois da meia-noite: um início de almoço com horário menor que o da entrada é do dia seguinte.
- Na página Escalas e nas extrações, horários do dia seguinte saem com "(+1 dia)".
- **Banco:** para salvar essas jornadas, aplique `sql/036_jornada_noturna.sql` no Supabase (passo a passo em `docs/CONFIGURACAO_SUPABASE.md`). Sem ela, o site mostra a saída do dia seguinte, mas o banco recusa ao salvar. A jornada continua limitada a 10h.

## 2026-12-14 — Gerar escala: a semana completa entra na geração e na publicação

- No **Gerar escala** (Escala automática e Padrão de grupo), os dias fora do ciclo que completam a primeira e a última semana (segunda a domingo) agora entram na geração, na contagem de folgas, nos ajustes manuais e na publicação. Antes eles só apareciam na prévia.
- Exemplo: no ciclo de 14/12/2026 a 15/01/2027, a escala vai de 14/12/2026 a 17/01/2027 (5 semanas = 10 folgas por pessoa, 2 em cada semana). O sábado 16 e o domingo 17/01 podem ser alterados com um clique e são gravados ao publicar.
- Esses dias têm o cabeçalho hachurado e as células normais. "Publicar a partir de" aceita datas da semana completa: os dias da primeira semana que já são do ciclo anterior só são reescritos se você escolher uma data anterior ao início do ciclo.
- No ciclo seguinte, a semana que cruza a virada aparece de novo: os dias antes de "Publicar a partir de" ficam como estão gravados.

## 2026-12-14 — Gerar escala: prévia com as semanas completas

- Na prévia do **Gerar escala** (Escala automática e Padrão de grupo), a grade agora mostra as semanas completas, de segunda a domingo, como a Tabela da página Escalas. Antes ela mostrava só os dias do ciclo (16 a 15), e a última semana parecia não ter folga.
- Os dias fora do ciclo que completam a primeira e a última semana aparecem hachurados, com o que já está gravado ou o que a geração considerou para fechar as 2 folgas da semana. Por exemplo, no ciclo de 14/12/2026 a 15/01/2027, com "Priorizar folgas no sábado e domingo", o sábado 16 e o domingo 17/01 aparecem como DSR.
- Esses dias são só para conferência: não podem ser editados nem são publicados com o ciclo. As folgas da semana que cruza a borda são publicadas no ciclo vizinho, como antes.

## 2026-12-14 — Menos uso do banco: leitura mais rápida e recarga só quando algo muda

- **Migração 035** (`sql/035_leitura_rapida_tabelas.sql`, aplicar no SQL Editor do Supabase): as tabelas de horários, padrões, férias e regra de DSR por funcionário passam a conferir a permissão uma vez por consulta, como os lançamentos desde a 029. Antes, cada linha conferia o perfil, o setor e o gestor, e uma leitura dessas tabelas pequenas levava perto de 1 segundo. Quem vê o quê não muda.
- **Recarga automática mais leve:** a cada minuto, o site só confere se algo foi gravado no banco e recarrega tudo apenas quando houve alteração, e de qualquer forma a cada 10 minutos. Antes, cada aba aberta recarregava todas as tabelas a cada minuto. Sem a migração 035, o site continua recarregando a cada minuto, como antes.
- O site deixou de buscar a regra de DSR por funcionário, que não era usada (só 2 folgas por semana).
- Passo a passo e como desfazer: `docs/CONFIGURACAO_SUPABASE.md`, seção "Migração 035".

## 2026-12-14 — Extração da escala com função, cidade e pessoas trabalhando por dia

- Na extração **Escala do ciclo** (Extrair .xlsx), a aba da escala agora tem as colunas **Função** e **Cidade**, ao lado de Sexo, Setor e Gestor.
- Nova linha **Trabalhando** logo acima do cabeçalho, como na Tabela da tela: em cada dia, quantas pessoas têm Trabalho (T). A linha fica congelada com o cabeçalho e fora da tabela, então o filtro e a ordenação do Excel não mexem nela. Cada número é uma fórmula (=CONT.SE dos T da coluna): se alguém editar a planilha, ele se atualiza.

## 2026-12-12 — Tabela: rolagem até a última linha

- Na página Escalas, visão **Tabela**, a tabela cortava as linhas de baixo quando havia muitas pessoas (por exemplo, no login da diretoria, que vê todo mundo) e não dava para descer até elas.
- Agora a tabela mostra todas as linhas e rola junto com a página até a última pessoa, com as semanas, as datas e a linha "Trabalhando" congeladas abaixo do menu. No celular, a tabela continua com rolagem própria, para os lados e para baixo.

## 2026-12-11 — Extração da escala com as semanas completas

- Na extração **Escala do ciclo** (Extrair .xlsx), a aba da escala agora tem as mesmas datas da Tabela da tela: as semanas completas, de segunda a domingo, que o ciclo toca.
  - Exemplo: o ciclo de 16/01 a 15/02 sai de 11/01 a 21/02.
- As colunas dos dias fora do ciclo saem em cinza, no cabeçalho e nas células vazias. Elas só completam a semana e não entram no DSR do ciclo.
- Uma linha no topo da planilha explica as colunas em cinza.
- A aba **Resumo do período** e as contas continuam só com os dias do ciclo.

## 2026-12-11 — Cabeçalho da Tabela congelado

- Na visão **Tabela**, ficam congeladas logo abaixo do menu do topo ao rolar a página:
  - a faixa das semanas;
  - a linha com a letra do dia e a data;
  - a linha "Trabalhando" (quantos trabalham no dia).
- Antes elas só ficavam presas dentro da caixa da tabela e sumiam ao rolar a página.
- No celular, a tabela continua rolando dentro da própria caixa, com o cabeçalho preso no topo dela.

## 2026-12-11 — Tabela com visual empresarial

- A visão **Tabela** ganhou um cabeçalho mais limpo, em duas linhas:
  - em cima, uma faixa azul-marinho com cada semana, de segunda a domingo (ex.: "Semana 1 · 14/12 a 20/12"), já que a regra é 2 DSR por semana;
  - embaixo, as datas em cinza claro.
- Uma linha forte separa as semanas. Ela substitui o tom alternado de uma semana sim, outra não.
- O ciclo fica fácil de ver:
  - os dias do ciclo têm uma barra azul sob a data, com linha azul onde o ciclo começa e termina;
  - os dias de fora, que só completam a semana, ficam hachurados e esmaecidos.
- As linhas dos funcionários são alternadas. A legenda explica a cor do ciclo e o hachurado.
- A faixa das semanas, as datas e a linha "Trabalhando" ficam presas no topo ao rolar a tabela.
- Os cálculos e as visões Mensal e Semanal não mudam.

## 2026-12-11 — Tabela com as semanas completas do ciclo

- A visão **Tabela** agora mostra as semanas inteiras (segunda a domingo) que o ciclo toca, porque a regra de 2 DSR conta por semana.
  - Exemplo: o ciclo de 16/01 a 15/02 aparece de 11/01 (segunda) a 21/02 (domingo).
- Na linha das datas, os dias do ciclo ficam em azul, com uma faixa embaixo. Os dias de fora, que só completam a semana, ficam esmaecidos.
- Os cálculos não mudam: o DSR do ciclo na última coluna continua contando só os dias do ciclo. As visões Mensal e Semanal e as extrações também não mudam.

## 2026-12-11 — Filtros da página Escalas funcionando juntos

- Os filtros **Funcionários**, **Função**, **Cidade**, **Gestores**, **DSR** e a busca agora funcionam juntos, como no Excel. Cada lista mostra só as opções que existem com os outros filtros aplicados, com a quantidade de pessoas.
  - Exemplo: ao escolher uma cidade, a lista de funcionários, de funções e de gestores passa a ter só os daquela cidade.
- O primeiro item de cada lista agora é **Selecionar todos**. Marcado, mostra todos. Desmarcado, desmarca todos, e você marca só os que quer ver.
- Partindo de "todos", desmarcar uma opção deixa as outras marcadas. Marcar todas de novo volta a "todos".

## 2026-12-11 — Jornada: só o horário atual

- No **Resumo do período** e nas **extrações** (Escala do ciclo, Resumo do período, Resumo DSR e Funcionários), a jornada mostra só o horário atual: o último cadastrado na página Jornada.
- Não aparece mais o horário antigo ("08:00 → 09:00"), e a coluna **Vigência** saiu.
- O histórico de vigências continua na página Jornada.

## 2026-12-11 — Tabela: linha "Trabalhando" e sem a coluna Jornada

- A visão **Tabela** ganhou, logo abaixo das datas, a linha **Trabalhando**: quantos funcionários têm Trabalho lançado em cada dia. Ela conta só os funcionários mostrados, então acompanha os filtros (gestor, cidade, função, funcionário, busca e DSR).
- A linha fica presa embaixo das datas ao rolar a tabela.
- A coluna **Jornada** saiu da Tabela. A jornada de cada pessoa continua no Resumo do período, embaixo da escala, e na extração.

## 2026-12-11 — Extração: aba Resumo do período

- A extração **Escala do ciclo** continua igual e agora traz uma segunda aba, **Resumo do período**. É a tabela que fica embaixo da escala, com mais colunas.
- Colunas: Matrícula, Funcionário, Cargo, Setor, **Cidade**, **Gestor**, Ciclo, Dias de trabalho, DSR, Feriado, Férias (quando houver), Jornada, Entrada, Almoço, Tempo de almoço, Saída e Vigência da jornada.
- Formatação de tabela do Excel (filtro, listras e cabeçalho fixo). As contagens saem com as cores da Tabela, e a jornada acima do limite da escala 5×2 sai em vermelho.

## 2026-12-11 — Gerar escala: semana de 14 a 20/12

- Os dias já trabalhados até 13/12 (escala 6×1) podem obrigar o DSR logo na 1ª semana do ciclo: no máximo 6 dias seguidos de trabalho, e a mulher não trabalha 2 domingos seguidos. Por isso essa semana pode sair diferente do padrão ou dos filtros.
- O Gerar escala agora avisa quem está nessa situação e por quê. Exemplo: "trabalhou de 09/12 a 13/12, DSR até 15/12".
- No Padrão de grupo, esse DSR obrigatório cai no dia mais perto das folgas do desenho, e não mais em qualquer dia da semana.

## 2026-12-11 — Opção FE (Feriado) na janela do dia

- Quando o dia é feriado para o funcionário, a janela do dia mostra **FE · Feriado** no lugar de DSR. Assim dá para marcar o feriado de novo depois de limpar, sem o dia ficar em branco. A tecla D também marca FE nesse dia.
- Na janela com todos do dia, aparece o botão **Feriado (FE) para os marcados** quando alguém tem feriado naquele dia. Quem não tem feriado nesse dia (outra cidade) fica de fora, com o motivo.

## 2026-12-11 — Lançar Trabalho, DSR ou Limpar para vários de uma vez

- Na janela **Lançamentos do dia** (clique no dia, ou "Ver todos do dia"), cada funcionário tem uma caixa de marcação. Em cima ficam "Marcar todos os mostrados" e os botões **Trabalho para os marcados**, **DSR para os marcados** e **Limpar os marcados**.
- A busca e o filtro "Mostrar" escolhem quem aparece. Por exemplo, "Sem lançamento" seguido de "Marcar todos" lança todo mundo que falta naquele dia.
- Cada pessoa passa pelas mesmas regras do lançamento um a um: férias, 7 dias seguidos, domingos, no máximo 2 DSR por semana e outras.
  - Quem não pode fica de fora, com o motivo na própria janela.
  - Quem já estava assim é contado à parte.
- Tudo vai ao banco numa gravação só. Se o banco recusar algum dia, o site grava um por um para salvar o que for possível e lista o que foi recusado.
- Disponível para quem lança escala: gestor, administrador e geral.

## 2026-12-11 — Sem "Regras quebradas" e login da diretoria (migração 034)

- **Página de escalas:**
  - Saíram o aviso "Regras quebradas em ..." e a tabela **Regras quebradas**.
  - Na Tabela, o nome de quem está com DSR pendente não fica mais vermelho, e a coluna DSR do ciclo também não.
  - A lista segue a ordem normal, sem pôr os pendentes primeiro.
- **Login da diretoria (perfil `diretoria`):**
  - Vê só a página **Escalas**, de todos os setores e de todos os gestores, nas visões Tabela, Mensal e Semanal.
  - Usa os filtros de nome, função, cidade e gestores e extrai as planilhas.
  - Não vê o filtro de DSR.
  - Não tem Gerar escala, Padrão, Funcionários nem Jornada, e não lança nem altera nada. No banco, as funções que gravam recusam esse perfil.
  - Precisa de `sql/034_login_diretoria.sql`. O login é criado com `sql/admin/criar_login_diretoria.sql`. Desfazer: `sql/034_rollback.sql`.

## 2026-12-11 — DSR automático no lugar do ⛔

- Quando um dia ainda sem lançamento precisa ser de descanso pela regra, a Tabela mostrava ⛔ em vermelho. Isso acontece, por exemplo, quando falta DSR para fechar 2 na semana, no 2º domingo seguinte das mulheres ou para não passar de 7 dias seguidos.
- Agora esse dia aparece como **D** (DSR automático), com contorno tracejado. Ao passar o mouse, aparecem o motivo e o aviso "ainda sem lançamento".
- Esse dia já contava como DSR nas regras. Agora conta também na coluna DSR da tabela "Dias e jornada de horário", no filtro de semanas e na planilha extraída, que traz D.
- No banco, o dia continua sem lançamento até alguém lançar o DSR.

## 2026-12-11 — Tabela "Dias e jornada de horário" no lugar da Análise individual

- Na página de escalas, embaixo da escala e das Regras quebradas, a antiga **Análise individual** deu lugar à tabela **Dias e jornada de horário**. Ela vale para o período exibido (ciclo ou mês) e para os funcionários dos filtros.
- As colunas são:
  - Funcionário;
  - Dias de trabalho, DSR e Feriado: contados com as mesmas letras da Tabela (T, D e FE);
  - Férias, que só aparece quando alguém tem férias no período;
  - Jornada (carga diária sem o almoço), Entrada, Almoço (início–fim) e Saída;
  - Vigência do horário.
- O horário é o cadastrado na página Jornada; sem cadastro, aparece o padrão. Com mais de um horário no período, aparecem os dois em sequência (antes → depois). Jornada acima do limite da 5×2 fica em vermelho.

## 2026-12-11 — Cidade no cadastro do funcionário (migração 033)

- Em **Funcionários**, o formulário de cadastro e de edição ganhou o campo **Cidade (opcional)**, com sugestões das cidades já cadastradas. Dá para trocar a cidade de um funcionário ou digitar uma nova. Antes, a cidade só entrava pela importação da planilha.
- A cidade decide o feriado municipal da pessoa e o filtro **Cidade** das escalas.
- A busca da lista de funcionários também procura pela cidade.
- Precisa da migração `sql/033_municipio_no_cadastro.sql` no Supabase. Sem ela, o cadastro salva normalmente enquanto a cidade não muda; ao mudar a cidade, o site pede a migração.

## 2026-12-11 — Banco conta a semana de 14 a 20/12 inteira (migração 032)

- O banco cobrava as 2 folgas da semana de 14 a 20/12/2026 contando só a partir de 16/12. O site conta de segunda a domingo. A publicação do Gerar escala falhava com "Bloqueado: a semana de 16/12/26 a 20/12/26 precisa de 2 DSR ... Restariam 1 dias para DSR" quando a folga caía em 14 ou 15/12.
- `sql/032_semana_desde_14_12.sql` faz o banco contar a semana inteira a partir de 14/12. A regra de 7 dias seguidos também passa a olhar a partir de 14/12. Desfazer: `sql/032_rollback.sql`. Teste no banco: `tests/semana_desde_14_12.sql`.
- Se o banco ainda devolver esse erro, o site indica aplicar a 032.

## 2026-12-11 — Primeiro ciclo de 14/12 a 15/01 e filtro de semanas sem 2 folgas

- **Primeiro ciclo:** vai da segunda **14/12/2026** a 15/01/2027, e não mais do domingo 13/12. O ciclo anterior vai de 16/11 a 13/12/2026, e os seguintes continuam do dia 16 ao dia 15. Valem para a Tabela, as Regras quebradas, o Gerar escala, o Padrão, os Dias fixos e as extrações.
- **Filtro de folgas por semana (página de escalas):** o seletor de DSR ganhou três opções:
  - "Semana sem 2 DSR (menos ou mais)";
  - "Semana com menos de 2 DSR";
  - "Semana com mais de 2 DSR".
- O filtro mostra quem tem, no ciclo exibido, alguma semana de segunda a domingo nessa situação. Cada opção mostra quantas pessoas se encaixam.
- Na Tabela, os dias da semana fora da regra ficam com contorno vermelho. Ao passar o mouse aparece, por exemplo, "semana de 14/12 a 20/12 com 3 DSR (a regra é 2)".
- Só contam as folgas lançadas (D). Feriado e férias não contam, e a semana com férias fica de fora.

## 2026-12-11 — No máximo 2 folgas por semana (migração 031)

- A regra é **2 folgas (DSR) em cada semana de segunda a domingo, nem mais nem menos**, a partir de 14/12/2026. Antes só o mínimo de 2 era conferido. Feriado não trabalhado e férias não contam como folga.
- **Escalas:** lançar a 3ª folga numa semana é bloqueado com a mensagem "a semana de ... já tem 2 DSR. O máximo é 2...". Para mudar o dia da folga, limpe ou troque antes uma das duas. Semanas que já têm 3 ou mais folgas aparecem na tabela "Regras quebradas", com a sugestão de trocar a folga a mais por trabalho.
- **Gerar escala:** o gerador nunca põe mais de 2 folgas na semana. Com 3 ou mais dias sem operação na semana, os que passarem de 2 ficam de trabalho. A conferência da prévia marca como erro a semana com mais de 2.
- **Padrão e Dias fixos:** o modelo semanal precisa de exatamente 5 dias de trabalho, e o modelo do ciclo não pode ter semana com 3 folgas. Na aplicação, se a regra do domingo das mulheres somar uma 3ª folga, o dia de semana vira trabalho. A grade do ciclo inteiro marca a semana que não fecha com 2 folgas.
- **Banco:** `sql/031_maximo_2_dsr_semana.sql` recusa a 3ª folga da semana. A conferência é feita no fim da gravação, então trocar o dia da folga numa publicação funciona em qualquer ordem. Lançamentos já gravados não mudam. Desfazer: `sql/031_rollback.sql`. Teste no banco: `tests/maximo_2_dsr_semana.sql`.
- A meta de dezembro (1+1+5), que o site não usa, pedia folgas a mais e agora é apontada como erro pela conferência.

## 2026-12-11 — Migração 030: banco só com 2 folgas por semana

- Corrige o bloqueio **"no regime compensatório, o ciclo de 16/12/26 a 15/01/27 precisa de 9 DSR (dias do ciclo × 2 ÷ 7...)"**. A regra da empresa é 2 folgas em cada semana de segunda a domingo. O site já usava só essa regra, mas o banco ainda cobrava o mínimo do ciclo quando a `config_escala` ou um registro antigo do funcionário (migração 027) estava como compensatório.
- `sql/030_so_2_folgas_por_semana.sql` faz o banco usar sempre 2 folgas por semana, ignorando os registros antigos de compensatório, que ficam guardados sem efeito. Também deixa a `config_escala` com `regime_dsr = semanal` e `meta_dez_2026 = off`. Não altera lançamentos. Desfazer: `sql/030_rollback.sql`.
- O aviso "Banco com outra regra de DSR" do Gerar escala passa a indicar a 030. `sql/admin/verificar_migracoes.sql` ganha a coluna `030_so_2_folgas_por_semana`.
- Teste no banco: `tests/so_2_folgas_semana.sql` reproduz o erro (semanas com 2 folgas, só 8 dias livres no ciclo) e confere que, com a 030, a escala é aceita e a semana com 1 folga continua bloqueada.

## 2026-12-11 — Semana sempre de segunda a domingo

- Em **Dias fixos → Ciclo inteiro**, a grade mostrava cada semana de domingo a sábado e contava "T · F" por essa semana. Agora cada linha vai de **segunda a domingo**, a mesma semana da regra de 2 folgas (Portaria MTE 2.041/2026, art. 4º, § 1º).
- A contagem da linha fica em vermelho quando uma semana inteira da nova regra (a partir de 14/12/2026) tem menos de 2 folgas.
- A regra de DSR, o Gerar escala, a Tabela, o Mensal e o Semanal já contavam de segunda a domingo. Um teste novo garante isso em todos eles.

## 2026-12-11 — Visão por ciclo ou por mês do calendário

- Nova opção **Visão** em Escalas (ao lado de "Hoje") e em Gerar escala (no Período): **Ciclo (dia 16 ao dia 15)**, como antes, com o primeiro de 13/12/2026 a 15/01/2027, ou **Mês (dia 1 ao último dia)**.
- A escolha é uma só para as duas páginas e fica gravada no navegador. Ao trocar, a Tabela, o Mensal, as regras quebradas, a extração .xlsx e a lista de períodos do Gerar escala passam a usar o período escolhido. As prévias já geradas são descartadas, porque eram de outro período.
- A regra não muda: **2 folgas em cada semana de segunda a domingo**, a partir de 14/12/2026. No mês, cada pessoa fecha com 1 folga por sábado e por domingo do mês: dezembro/2026 conta de 14/12 (2 + 2 = 4); janeiro/2027 tem 5 sábados e 5 domingos (10). A semana que cruza a virada do mês fica com as folgas no mês em que caem o sábado e o domingo dela. O DSR em domingo passa a ser conferido por mês.
- Na visão Mês, a coluna "DSR ciclo" vira "DSR mês".
- Gerador: numa semana da regra antiga (1 DSR), a mulher que trabalhou no domingo anterior precisa folgar no domingo, e às vezes não havia como fazer isso sem 7 dias seguidos de trabalho. Agora o gerador põe uma folga a mais na semana, o que nunca quebra regra. Isso aparecia ao gerar dezembro inteiro na visão Mês.
- O banco não muda: com 2 folgas por semana ele confere semana a semana, em qualquer visão.

## 2026-12-11 — Cor por semana nas tabelas

- Na Tabela da página de escalas e na prévia do Gerar escala, as semanas (segunda a domingo) se alternam: uma sim, uma não, as colunas ganham um tom mais escuro, e cada segunda-feira tem uma linha separando da semana anterior.
- O tom fica por cima da cor de cada dia: fim de semana, feriado, T, D e os avisos continuam visíveis. Vale também no tema escuro.

## 2026-12-11 — Padrão de grupo "Por equipe": o setor inteiro folga junto

- No Gerar escala → Padrão de grupo → **Por equipe**, a divisão automática alternava os funcionários entre as equipes do desenho (o 1º na Equipe 1, o 2º na Equipe 2...). Quem filtrava um setor e escolhia "Por equipe" ficava com metade do setor numa folga e metade na outra.
- Agora a divisão automática segue o **setor/equipe do cadastro**: todos do mesmo setor ficam na mesma equipe do desenho e folgam nos mesmos dias. Com vários setores, eles vão para as equipes em ordem alfabética (o 1º setor na Equipe 1, o 2º na Equipe 2...).
- Para dividir um setor entre equipes, escolha a equipe de cada funcionário no passo 3, como antes. Se o desenho tiver mais equipes que setores, as que sobram ficam sem ninguém e a tela avisa.
- A equipe pode ficar diferente num dia só quando uma regra obrigatória pede (por exemplo, um lançamento já publicado no ciclo anterior).

## 2026-12-11 — Aviso de regras quebradas embaixo da escala

- O aviso "Regras quebradas em …" saiu do topo da página de escalas e aparece logo depois da escala (Tabela, Mensal e Semanal), em cima da tabela "Regras quebradas". O link do aviso leva aos detalhes na tabela.

## 2026-12-11 — Escala mais rápida para abrir (migração 029)

- A página de escalas às vezes não abria, com "Não foi possível carregar a escala" e "canceling statement due to statement timeout". O banco cancelava a leitura dos lançamentos porque conferia a permissão em cada lançamento, uma a uma.
- A migração `sql/029_leitura_rapida_jornadas.sql` confere a permissão uma vez por consulta. Cada login continua vendo exatamente os mesmos funcionários. Num teste com 480 funcionários fictícios e 7 semanas de escala, a leitura caiu de 6 a 15 segundos para menos de 1 segundo.
- Se o banco ainda demorar demais, o site agora explica o erro e pede para clicar em Atualizar.
- Passo a passo em `docs/CONFIGURACAO_SUPABASE.md`.

## 2026-12-11 — Gerar escala: colunas DSR ciclo, Sáb · Dom e Alertas

- Na prévia do Gerar escala (Escala automática e Padrão de grupo), as colunas de resumo no fim da grade ganharam largura fixa, fundo cinza-claro e uma borda que as separa dos dias. Os títulos ficam em duas linhas ("DSR ciclo", "Sáb Dom").
- Sáb · Dom aparece na mesma cor e no mesmo tamanho do DSR ciclo (antes ficava cinza-claro).
- Alertas virou uma etiqueta colorida: verde "✓ ok", laranja "⚠ n" (só avisos) e vermelha "⛔ n" (erros que impedem publicar). Passe o mouse para ver os alertas.

## 2026-12-11 — Primeiro ciclo começa em 13/12/2026

- O primeiro ciclo da nova escala passa a ser de **13/12/2026 (domingo) a 15/01/2027**. O ciclo anterior fica de 16/11 a 12/12/2026, e os seguintes continuam do dia 16 ao dia 15.
- As regras novas (2 folgas por semana, 1 DSR em domingo no ciclo e escala 5×2) continuam contando da segunda **14/12/2026**: a semana vai de segunda a domingo, e o domingo 13/12 fecha a semana de 07 a 13/12, ainda da regra antiga (6×1). Por isso a folga de 13/12 não conta para o DSR em domingo nem para as 8 folgas do ciclo.

## 2026-12-11 — Só 2 folgas por semana, a partir de 14/12/2026

- A regra de DSR do site passa a ser só **2 folgas em cada semana de segunda a domingo**. Ela começa na segunda-feira **14/12/2026**, junto com a escala 5×2 e o DSR em domingo (1 por ciclo); a semana de 14 a 20/12 conta inteira.
- Só o primeiro ciclo muda de início: vai de **14/12/2026 a 15/01/2027**. O ciclo anterior fica de 16/11 a 13/12/2026, ainda na regra antiga (6×1), e os seguintes continuam do dia 16 ao dia 15.
- Sai a conta de dias × 2 ÷ 7, arredondada para cima: o Gerar escala não tem mais a opção "Regime compensatório" nem a "Meta dez/26 (1+1+5)", e a Tabela, a análise de DSR e a tabela "Regras quebradas" conferem todo mundo pela regra de 2 folgas por semana, mesmo quem tinha outra regra gravada.
- Se a configuração do banco ainda estiver com o regime compensatório ou com a meta de dezembro obrigatória, o Gerar escala mostra um aviso vermelho com o comando para ajustar no Supabase.
- O banco continua conferindo a semana só a partir de 16/12 (migração 027). Em 14 e 15/12 só o site cobra a regra; nada muda no banco nesta atualização.

## 2026-12-11 — Ciclo de volta ao dia 16 ao dia 15

- A empresa manteve o ciclo **do dia 16 ao dia 15 do mês seguinte**. O site volta a usar esse ciclo em tudo: Gerar escala, calendário (Tabela, Mensal e Semanal), análise individual, tabela "Regras quebradas", Dias fixos, Padrão e extrações. O primeiro ciclo da nova regra é 16/12/2026 a 15/01/2027.
- O site usa sempre 16 a 15, mesmo com o banco ainda na migração 028. Nesse caso, o Gerar escala mostra um aviso vermelho pedindo `sql/028_rollback.sql` no Supabase, que volta o banco para o ciclo de 16 a 15 (passo a passo em `docs/CONFIGURACAO_SUPABASE.md`).
- O mês do calendário continua possível na configuração (`dia_inicio_ciclo = 1`), mas não é usado pelo site.

## 2026-12-11 — Tabela "Regras quebradas" na página de escalas

- Embaixo da escala (Tabela, Mensal e Semanal) aparece a tabela **Regras quebradas** do mês exibido, com os funcionários dos filtros. Cada linha mostra o funcionário, se é erro ou aviso, a regra, as datas e como corrigir. Clicar numa data abre o lançamento daquele dia.
- Regras conferidas: 7 ou mais dias seguidos de trabalho; mulher em 2 domingos seguidos (CLT, art. 386); nenhum DSR em domingo no mês (a partir de 16/12/2026; feriado não conta); semana com menos de 2 DSR (regra de 2 folgas por semana) ou DSR do mês abaixo do mínimo (regime compensatório). Homem com 4 domingos seguidos trabalhados (comércio: 3) aparece como aviso.
- Semana ou mês ainda sem lançamento completo não entra na conta de DSR, e quem está de férias ou de feriado em todos os domingos não é cobrado pelo DSR em domingo.
- O aviso no topo da escala agora resume quem está quebrando regra no mês e leva até a tabela.
- É só um aviso na tela: o banco continua bloqueando o que já bloqueava, e nada novo passa a ser bloqueado.

## 2026-12-11 — Correção: escala não abria ("cycle is not defined")

- Depois da atualização que esconde os funcionários desativados, o filtro de DSR da página de escalas usava o ciclo sem defini-lo: a escala ficava carregando, com "Falha de conexão" e o aviso "cycle is not defined". Não era o banco nem a migração 028.

## 2026-12-11 — Funcionário desativado some da escala

- Na página de escalas (calendário mensal, tabela, semana, dia, análise de DSR, filtros, férias e extrações .xlsx) só aparecem funcionários ativos. Antes, o desativado continuava aparecendo quando tinha lançamentos no período.
- Os lançamentos dele ficam guardados no banco e voltam a aparecer se ele for reativado. Para reativar, abra **Funcionários**, escolha o filtro **Desativados** e edite o cadastro.

## 2026-12-11 — Mês do calendário mesmo antes da migração 028

- O site passa a usar sempre o mês do calendário (do dia 1º ao último dia), sem depender da chave `dia_inicio_ciclo` do banco. Antes, enquanto a 028 não era aplicada, o banco ainda devolvia 16 e o site continuava no ciclo de 16 a 15.
- Calendário: a visão mensal mostra o mês, sem a legenda "Ciclo 16/11 a 15/12" nem as etiquetas "Início de ciclo" e "Fim de ciclo"; a Tabela e a extração .xlsx mostram o nome do mês ("Dezembro 2026").
- A migração 028 continua necessária para o banco: sem ela, o regime compensatório ainda é conferido no ciclo de 16 a 15, e publicar com uma regra de DSR diferente da configuração pede a 028.

## 2026-12-11 — Ciclo da escala no mês do calendário

- O ciclo da escala passa a ser o mês, do dia 1º ao último dia (antes, do dia 16 ao dia 15 do mês seguinte). Vale para o Gerar escala, o calendário, a exportação, os Dias fixos e o banco.
- **Dezembro/2026 é o mês da transição:** de 1 a 15/12 vale a regra antiga (6×1); as regras do ciclo contam de 16 a 31/12. Na regra de 2 folgas por semana são 4 folgas (2 sábados + 2 domingos); no regime compensatório, 5 (16 dias × 2 ÷ 7). O DSR em domingo do mês fica em 20 ou 27/12.
- 2 folgas por semana nos meses seguintes: 1 folga por sábado e por domingo do mês (janeiro/2027: 10; fevereiro/2027: 8). As folgas da semana de 28/12 a 03/01 ficam em janeiro: 02 e 03/01 para todos.
- **Migração nova: `sql/028_ciclo_mes_calendario.sql`** (passo a passo em `docs/CONFIGURACAO_SUPABASE.md`). O ciclo de 16 a 15 continua disponível pelo `sql/028_rollback.sql`.

## 2026-12-09 — Gerar escala: 2 folgas por semana ou regime compensatório

- Nas duas modalidades do **Gerar escala** (Escala automática e Padrão de grupo) há a escolha **Regra de DSR**:
  - **2 folgas por semana**: 2 em cada semana, e cada pessoa fecha o ciclo com 1 folga para cada sábado e cada domingo do ciclo (4 + 4 = 8; 4 + 5 = 9; 5 + 5 = 10). Na semana que cruza a virada do ciclo, as folgas ficam no ciclo do sábado e do domingo dela (ex.: 16 e 17/01/2027).
  - **Regime compensatório**: dias do ciclo × 2 ÷ 7, arredondado para cima (31 dias → 9; 28 → 8), em quaisquer dias do ciclo. A semana pode ter menos de 2, sem passar de 6 dias seguidos.
- O cálculo arredondado só é usado no regime compensatório. Antes, o regime semanal também fechava todos pela fórmula (9 no ciclo de 16/12, que tem 4 sábados e 4 domingos); agora fecha pela contagem de sábados e domingos (8).
- A regra escolhida fica gravada para cada funcionário publicado naquele ciclo. O banco e o calendário conferem cada um pela sua regra.
- O ajuste do total do ciclo agora também muda o dia de uma folga da semana vizinha quando é preciso para levar a folga da semana de borda para fora do ciclo sem criar 7 dias seguidos de trabalho.
- **Migração nova: `sql/027_regime_dsr_funcionario.sql`** (passo a passo em `docs/CONFIGURACAO_SUPABASE.md`). Sem ela, o site só publica com a regra da configuração.

## 2026-12-09 — Padrão de grupo: montar por equipe

- Novo modo **Por equipe** no passo 2 do Padrão de grupo, ao lado do **Por pessoa** (o revezamento por linhas de antes). Você escolhe quantas equipes, os dias de trabalho de cada uma e, no passo 3, quem é de cada equipe.
- Todos da equipe folgam juntos. Antes, quando uma regra obrigatória mudava o dia de alguém (por exemplo, a mulher que não pode trabalhar 2 domingos seguidos, ou a 9ª DSR do ciclo), cada pessoa recebia o ajuste num dia diferente e a equipe se separava. Agora a equipe inteira muda junto, sempre que o mínimo e as regras deixam.
- No desenho, a linha **Pessoas trabalhando** mostra quantos funcionários das equipes trabalham em cada dia e fica em destaque quando não chega ao mínimo. Há aviso para equipe sem ninguém.
- A opção "não deixar folgas no mesmo dia" vale só no modo Por pessoa. Sem migração nova.

## 2026-12-09 — Padrão de grupo: mínimo de pessoas trabalhando por dia

- Novo campo no passo 4 do Padrão de grupo: **mínimo de pessoas trabalhando** em cada dia da semana, com "Todos os dias" para preencher de uma vez. O padrão é 1. Antes, o grupo seguia só o desenho, e um dia podia ficar com 1 pessoa ou ninguém trabalhando (por exemplo, quando as duas linhas que folgam domingo caíam juntas).
- Nenhum dia fica abaixo do mínimo. O desenho muda onde for preciso, e esses dias aparecem marcados na prévia, com "Cobertura mínima: X de Y dias atendidos". Se o mínimo for impossível para a equipe, a viabilidade explica e a escala é ajustada automaticamente, sem afrouxar regra.
- Escolha da melhor tentativa (as duas modalidades): primeiro nenhuma regra quebrada, depois menos dias fora do mínimo ou da cobertura, e só então o menor custo. Antes, uma tentativa com menos mudanças no desenho podia ganhar de outra que atendia o mínimo. Sem migração nova.

## 2026-12-09 — Padrão de grupo: não deixar folgas no mesmo dia para quem segue a mesma linha

- Nova opção no passo 3 do Padrão de grupo. Quando 2 ou mais funcionários seguem a mesma linha do desenho, cada um recebe a linha deslocada para que as folgas caiam em dias diferentes. Por exemplo, na linha com Sáb+Dom de folga, o 2º funcionário folga Qui+Sex e o 3º Ter+Qua. A forma do desenho continua a mesma.
- Embaixo da linha de cada funcionário aparece o deslocamento ("começa 1 semana depois" ou "linha deslocada 2 dia(s)").
- Ao cumprir as regras obrigatórias, a escala também evita juntar de novo essas folgas. Quando a linha não tem dias para todos, a viabilidade avisa. A prévia mostra quantos dias ficaram com 2 ou mais da mesma linha de folga.
- Desligada, nada muda. Sem migração nova.

## 2026-12-09 — Padrão de grupo: desenho com várias semanas sem alargar a página

- Ao escolher mais de 1 semana em "Semanas que se repetem", a tabela do desenho alargava o site inteiro e aparecia a barra de rolagem da página. Agora o quadro do desenho tem largura fixa: até 4 semanas cabem inteiras numa tela de computador, e com mais semanas (ou no celular) só o desenho rola para o lado, com a coluna "Linha" parada.
- As células do desenho deixaram de herdar a largura das colunas da página Escalas. Sem migração nova.

## 2026-12-09 — Gerar escala: modalidades separadas, 1 DSR em domingo e ajuste automático

- **Nova regra obrigatória:** todo funcionário tem pelo menos 1 DSR num domingo em cada ciclo. Faz parte dos DSR do ciclo, feriado não conta, e vale para as duas modalidades e para a conferência de qualquer escala.
- **Modalidades separadas em abas:** Escala automática e Padrão de grupo. Cada uma tem filtros, parâmetros, botão de gerar, viabilidade, prévia e publicação próprios; uma não usa a configuração da outra. Só os funcionários da modalidade são gerados, mostrados e publicados. Corrige a escala que saía diferente dos filtros e o "Não dá para atender" que somava restrições das duas.
- **Padrão de grupo** gera a escala completa: segue o desenho e muda só o necessário para cumprir as regras (DSR do ciclo, domingo, 6 dias seguidos, mulheres, férias, feriados, mês anterior). Os dias mudados ficam marcados.
- **Filtros:** Funcionário, Função, Setor / equipe, Cidade e Gestor, com busca, marcar todos e limpar, e o contador "elegíveis · selecionados".
- **Quantidade máxima** no padrão de cobertura. Na mínima, a sobra vai primeiro para os dias de maior pedido.
- **Viabilidade detalhada e ajuste automático:** cada conflito diz se é regra obrigatória, configuração ou preferência, com regras, funcionários, dias, pedido, possível e o que ajustar. O que for impossível é ajustado automaticamente e o painel mostra pedido × o que ficou. Nenhuma regra é afrouxada.
- Novo módulo `modalidades-escala.js`; 184 testes. Sem migração nova.

## 2026-12-09 — Gerar escala: padrão de cobertura, distribuição das folgas e viabilidade

- A tela foi organizada em 4 seções: **1** quem entra na escala (filtros; escolher funcionário um a um continua opcional), **2** período e operação, **3** padrão de cobertura e **4** distribuição das folgas.
- **Padrão de cobertura:** pessoas trabalhando em cada dia da semana, como **quantidade mínima** ou **quantidade exata**. Há um campo para os dias úteis de uma vez. Os padrões podem ser salvos com nome neste navegador. Substitui o antigo "Mínimo de pessoas por dia".
- **Distribuição das folgas:** folgas em dias seguidos (preferir juntas, tanto faz ou não permitir), máximo de folgas seguidas, prioridade de folga no sábado e/ou domingo, folgas espalhadas pelo ciclo, sábados e domingos equilibrados entre os funcionários, dias de folga alternados e preservar as folgas já gravadas no período. Substitui o antigo "Preferir as 2 folgas juntas".
- **Viabilidade antes de gerar:** dias sem gente suficiente (inclusive por férias), falta ou sobra de dias de trabalho no período e na semana, domingos das mulheres, pedido em dia sem operação e folgas seguidas forçadas. Cada conflito vem com sugestão. As regras obrigatórias nunca são afrouxadas: a prévia mostra a melhor escala possível e marca o que ficou fora.
- **Prévia:** pedido × alcançado em cada dia, linha "De folga no dia", coluna "Sáb · Dom" por pessoa, resumo de cobertura e preferências não atendidas na conferência. Botões **Gerar outra opção** e **Confirmar e publicar** (avisa os dias fora do padrão antes de gravar).
- Novos módulos `cobertura.js`, `otimizador-escala.js` e `padroes-salvos.js`, com 19 testes, incluindo casos impossíveis. Sem migração nova.

## 2026-12-08 — Cores de T e D com mais contraste

- Azul do **T** (Trabalho) e verde do **D** (DSR) mais fortes na página Escalas, na janela do dia, na Gerar escala, nas legendas e nos contadores, para separar bem um do outro. Tema escuro ajustado também. Excel sem mudança. Sem migração nova.

## 2026-12-08 — Escalas: janela de lançamento do dia redesenhada

- A troca direta por clique na célula foi desfeita: o clique volta a abrir a janela do dia.
- **Clique na célula (um funcionário):** cartão com nome, cargo e setor, a situação atual e três opções grandes: **T Trabalho**, **D DSR** e **Limpar**. A opção atual fica destacada. Ao salvar, a janela fecha e o foco volta para a célula. Atalhos: **T**, **D** e **Delete**. O botão **Ver todos do dia** abre a lista completa do dia.
- **Clique no cabeçalho do dia (todos):** cada funcionário tem o grupo T · D · Limpar na mesma linha.
- Descanso obrigatório, aviso, feriado e férias aparecem em faixas coloridas abaixo do funcionário, com o motivo completo. Funcionário desativado e perfil só de consulta mostram por que as opções estão bloqueadas.
- Título com a data por extenso. Regras e validações sem mudança. Sem migração nova.

## 2026-12-08 — Repositório público: segurança e exemplos fictícios

- **Content-Security-Policy** no `index.html`: o navegador só executa scripts do próprio site e das bibliotecas (jsDelivr e SheetJS), só conecta com o Supabase do projeto e bloqueia estilos e scripts inline, plugins e envio de formulário para fora. Os 3 estilos inline do login foram para o CSS.
- **supabase-js** carregado do arquivo fixo `dist/umd/supabase.js` com hash de integridade (SRI), como já era o ExcelJS e o SheetJS.
- O site não abre dentro de outra página (proteção contra clickjacking).
- Scripts de `sql/admin`: no git ficam só os modelos. Os preenchidos com dados reais vão para `sql/admin/privado/`, ignorada pelo git (cada modelo avisa no topo). Também ficam fora do git `docs/DUVIDAS_NOVA_ESCALA.md`, `static/` e planilhas `.xlsx/.xls/.csv`.
- Testes e documentação usam exemplos fictícios (CLIENTE A, CIDADE A, GESTOR 2...) no lugar de cliente, setores, cidades e nomes de gestores.
- Novo [SECURITY.md](SECURITY.md): o que pode e o que nunca pode ser publicado. Testes novos impedem que a CSP, o SRI ou a proteção de dados sejam removidos sem querer. Sem migração nova.

## 2026-12-08 — Férias (migração 026) e letras novas: D = DSR, F = Férias

- **Letras:** no site e nas planilhas do Excel o DSR (folga) passou a ser **D** (verde). **F** agora é **Férias**, em roxo. T continua azul.
- Novo botão **Férias** na página Escalas: escolha o funcionário na lista (busca por nome, matrícula, função, setor ou cidade; quem já está de férias ou tem férias marcadas aparece indicado), a data de início e a data da **volta ao trabalho**. Padrão de **30 dias** (a volta é sugerida sozinha) e mínimo de **20**. Os dias de férias vão do início até a véspera da volta.
- Ao salvar, os lançamentos de Trabalho e DSR desses dias são apagados. Enquanto as férias existirem, o banco recusa Trabalho ou DSR nesses dias, venha de onde vier (clique na escala, Gerar escala, Padrão, Dias fixos ou importação). As férias podem ser excluídas na mesma janela.
- DSR com férias: os dias de férias não contam. No ciclo em que há férias, a contagem recomeça na volta: ⌈(dias da volta até o fim do ciclo) × 2 ÷ 7⌉ (ex.: volta em 05/02, ciclo até 15/02 → 11 dias → 4 DSR). Se a pessoa não volta dentro do ciclo, não há mínimo nele.
- Gerar escala, Padrão e Dias fixos mostram os dias de férias como **F** e não lançam nada neles.
- Planilhas extraídas: os nomes das colunas são gravados de novo no cabeçalho da tabela, sem vazio nem repetido, para o Excel não deixar coluna sem nome.
- **Aplicar no Supabase:** `sql/026_ferias.sql`. Desfazer: `sql/026_rollback.sql` (apaga as férias cadastradas). Sem a migração, o botão Férias não aparece.

## 2026-12-08 — Gerar escala: padrão de grupo (revezamento de 2, 3, 4... pessoas)

- Novo botão **Padrão de grupo** na Gerar escala. Escolha quantas pessoas o padrão tem (2 a 10) e quantas semanas se repetem (1 a 4, de segunda a domingo), e marque **T**/**F** de cada pessoa em cada dia. A linha **Trabalhando** mostra quantas pessoas do padrão trabalham em cada dia (⚠ 0 quando ninguém).
- **Todos Seg–Sex** recomeça o desenho; **Escalonar folgas** copia a Pessoa 1 para as outras com as folgas deslocadas na semana.
- Conferência no próprio padrão: 7 dias seguidos (inclusive na virada do padrão) bloqueia; semana sem 2 folgas (fora do regime por ciclo), dia sem ninguém e folgas abaixo do DSR do ciclo aparecem como aviso. A posição que trabalha em 2 domingos seguidos não aceita mulher.
- Depois, escolha um funcionário para cada pessoa do padrão (exatamente a quantidade do padrão, sem repetir), entre os funcionários dos filtros da Gerar escala. **Aplicar** grava os dias como ajustes manuais, de "Publicar a partir de" até o fim do ciclo; com "Feriado = folga geral", o feriado continua folga. A escala passa pela conferência normal antes de publicar; **Limpar ajustes manuais** desfaz.
- Os padrões podem ser **salvos com nome** e escolhidos depois. Ficam guardados neste navegador (não vão para o banco). Sem migração nova.

## 2026-12-07 — Dias fixos: município de cada funcionário

- A lista de funcionários dos **Dias fixos** mostra o município (📍) de cada pessoa, ou "Sem município". Os feriados municipais valem só para quem trabalha no município. Sem migração nova.

## 2026-12-07 — Dias fixos: ciclo inteiro mostra só os dias do ciclo

- No tipo **Ciclo inteiro (dia 16 ao dia 15)** a grade mostra só os dias do ciclo (ex.: 16/12 a 15/01), sem os dias do mês que ficam fora dele. Saiu a escolha de semanas do rodízio.
- Nos ciclos seguintes, cada dia repete o dia do modelo com o mesmo dia da semana, na mesma altura do ciclo; cada ciclo recomeça no dia 16. **Copiar** usa a mesma correspondência. Sem migração nova.

## 2026-12-07 — Gestores que dividem a equipe (migração 025)

- Dois ou mais gestores podem ver e alterar os mesmos funcionários (a soma das equipes deles): escala, publicação, cadastro, jornada de horário e padrão.
- **Aplicar no Supabase:** `sql/025_gestores_compartilhados.sql` e, depois, `sql/admin/compartilhar_gestores.sql` com os nomes dos gestores do grupo. Desfazer: `sql/025_rollback.sql`.

## 2026-12-07 — DSR por ciclo: 9 no ciclo, em qualquer dia (migração 024)

- Novo regime **por ciclo** (`regime_dsr = ciclo`), ligado pela migração 024: sai a exigência de 2 DSR em cada semana. Cada ciclo de 16 a 15 precisa de **⌈dias do ciclo × 2 ÷ 7⌉ DSR** (31 dias → **9**; 28 dias → 8), em qualquer dia do ciclo. A semana pode ter 6 dias de trabalho; 7 dias seguidos continua bloqueado.
- Exemplo: no ciclo 16/01 a 15/02/2027, quem tem 10 DSR pode trabalhar numa das folgas (fica com 9). Tirar mais uma (ficaria com 8) é bloqueado com a mensagem "o ciclo de … precisa de 9 DSR".
- Escalas, Gerar escala (conferência e geração), Padrão e Dias fixos seguem o mesmo regime. Semana acima de 42h vira aviso, e não erro, nesse regime.
- **Aplicar no Supabase:** `sql/024_dsr_ciclo.sql` no SQL Editor (desfazer: `sql/024_rollback.sql`). Sem a 024, o site continua na regra semanal.

## 2026-12-07 — Dias fixos: ciclo inteiro e até 12 ciclos

- Nos **Dias fixos** (página Escalas), além de **Mesma semana sempre**, há o tipo **Ciclo inteiro (rodízio de semanas)**: uma grade com as semanas do ciclo (segunda a domingo), marcando Trabalho/Folga dia a dia. Depois da última semana o rodízio volta para a primeira e continua nos meses seguintes, mantendo o dia da semana.
- Botão **Copiar**: traz o que já está lançado para um funcionário num ciclo escolhido e vira o rodízio, para ajustar na grade. **Todas Seg–Sex** preenche todas as semanas.
- Campo **Ciclos para frente** (1 a 12, começa em 3) nos dois tipos. Gravação em lotes que respeitam o limite por chamada.
- Conferência do rodízio: no máximo 5 dias de trabalho por semana; mais de 6 dias seguidos (inclusive da última semana para a primeira) impede gravar; 6 seguidos é aviso. Depois, a mesma conferência de sempre (feriados, domingos, 2 DSR). Sem migração nova.

## 2026-12-07 — Gerar escala: aviso de 6 dias seguidos na troca

- Ao trocar trabalho ↔ folga na grade, se a escala da pessoa passar a ter **6 dias seguidos de trabalho** (inclusive atravessando a semana, por exemplo de domingo a sexta) ou uma semana com 6 dias de trabalho, aparece um aviso logo acima da grade e no rodapé da tela. Não bloqueia: 7 dias seguidos continua bloqueado.
- Os 6 dias seguidos ficam marcados na grade (canto laranja) e entram como aviso na conferência. Os dias trabalhados antes do ciclo também contam.
- O ajuste bloqueado também aparece nesse quadro e no rodapé. Sem migração nova.

## 2026-12-07 — Gerar escala: bloqueios e aviso de 6 dias

- Ajuste manual na grade que crie **7 dias seguidos de trabalho** ou **mulher em 2 domingos seguidos** é bloqueado: o clique é desfeito e aparece o motivo. Os dois continuam como erro (vermelho) na conferência e impedem publicar.
- Semana com **6 dias de trabalho** fica marcada na grade (canto laranja e traço embaixo) e aparece como aviso na conferência, sem impedir publicar. Quando a semana já é erro (5×2: menos de 2 DSR ou acima de 42h), o erro basta.
- `validateSchedule` marca cada problema com a regra (`seguidos`, `domingo-mulher`, `seis-dias`). Sem migração nova.

## 2026-12-07 — filtros na página Gerar escala

- O campo **Equipe (filial · setor)** saiu. No lugar, um quadro **Quem entra na escala** com quatro filtros: **Funcionário**, **Função**, **Setor** e **Gestor**.
- Em cada filtro dá para **marcar 1 ou mais opções** (sem marcação = todos). A lista abre com caixas de seleção, a quantidade de pessoas em cada opção, busca (em listas longas, como a de funcionários, também pela matrícula), **Marcar exibidos** e **Limpar**; nos três últimos há a opção "Sem …".
- Os filtros se ajustam entre si: ao marcar setores, as outras listas mostram só o que existe neles (e vice-versa). As escolhas ativas aparecem como etiquetas, com × para tirar cada uma e **Limpar filtros**; a quantidade de funcionários fica em destaque.
- A escala é gerada para os funcionários ativos que passam nos filtros. Trocar um filtro descarta os ajustes manuais da prévia, como acontecia ao trocar de equipe. O nome do .xlsx exportado usa os filtros escolhidos; a grade mostra também o gestor de cada pessoa.
- Sem migração nova.

## 2026-12-07 — dias fixos e limpar escala na página Escalas

- Botão **Limpar escala**: selecione funcionários e um período (de hoje em diante) e apague os lançamentos desses dias, que ficam sem marcação. Dias passados não são apagados; pede confirmação com a quantidade.
- Botão **Dias fixos** na página Escalas (gestor, administrador e geral): selecione um ou vários funcionários, marque os dias da semana de trabalho e grave nos 3 ciclos seguintes ao atual, **substituindo o que já estiver lançado**. Tem prioridade sobre a tela Padrão, que só preenche dias vazios.
- Mesmos ajustes automáticos e conferência de regras do Padrão; confirmação mostra quantos dias serão substituídos. Opção de salvar os mesmos dias como padrão do funcionário.
- `projetarPadrao` ganhou o modo `sobrescrever` e `contarMudancas`; novo `js/escala-fixa.js`. Sem migração nova.

## 2026-12-07 — filtros das telas Jornada e Padrão

- A busca única virou quatro filtros combináveis: **Nome** (ou matrícula), **Função**, **Setor** (o centro de custo da planilha de ativos) e **Gestor**, com a opção "Sem …" nos três últimos.
- Os filtros se ajustam entre si: ao escolher um setor, Função e Gestor listam só o que existe nele (e vice-versa), com a quantidade de pessoas em cada opção.
- "Selecionar todos os exibidos" respeita os filtros. A lista mostra função, setor e gestor de cada pessoa.
- Módulo compartilhado `js/filtros-funcionarios.js`, com testes. Sem migração nova.

## 2026-12-07 — padrão de escala

- Nova tela **Padrão** (gestor, administrador e geral): marque em quais dias da semana cada funcionário trabalha (1 a 5 dias), para um ou vários de uma vez.
- Botão **Aplicar nos próximos 3 ciclos**: preenche os 3 ciclos seguintes ao atual com o padrão, só nos dias sem lançamento. Feriado vira feriado não trabalhado; mulher não trabalha 2 domingos seguidos; homem folga um domingo a cada 4 (comércio: 3); semana com menos de 2 DSR ganha folga. A escala é conferida com as regras do Gerar escala antes de publicar; quem tem conflito fica de fora, com o motivo.
- Migração 023: tabela `padroes_escala` e função `salvar_padrao_escala` (mesmas permissões de lançar escala), com auditoria. `sql/023_rollback.sql` e `tests/padrao_escala.sql` novos; `verificar_migracoes.sql` com a coluna da 023.
- `js/padrao-escala.js` (módulo puro) e `js/padrao-page.js`; testes em `tests/padrao-escala.test.mjs`.

## 2026-12-07 — login geral altera escalas

- Migração 022: o login geral passa a alterar escalas como o administrador, em qualquer setor. Lança Trabalho/Folga/Feriado (`salvar_jornada`), publica a escala gerada (`salvar_escala_lote`) e corrige o lançamento existente de funcionário desativado. `pode_gerir_funcionario` aceita o geral. Administrador (próprio setor), gestor (seus funcionários), gerente e funcionário não mudam.
- Site: para o login geral, os botões Trabalho/Folga/Feriado, "+ Adicionar", "Editar" do dia e "Publicar" em Gerar escala ficam disponíveis.
- `sql/022_rollback.sql` e `tests/geral_altera_escalas.sql` novos; `verificar_migracoes.sql` com a coluna da 022.

## 2026-12-07 — jornada nas extrações

- Extrações .xlsx (Escala do ciclo, Resumo de DSR e Funcionários) com as colunas **Jornada, Almoço, Entrada, Início almoço, Término almoço, Saída e Vigência da jornada**, depois do Gestor. Quando a jornada muda dentro do ciclo, a célula mostra "08:00 → 08:24"; a lista de funcionários traz a jornada vigente hoje.
- Aba **Tabela**: removida a linha "Total de horas do dia". A coluna JORNADA continua e, ao passar o mouse, mostra entrada, almoço, saída e vigência.
- `vigenciasNoPeriodo` e `colunasJornada` em `js/jornada-horario.js` (usadas pela Tabela e pelas extrações); testes atualizados (99 aprovados).

## 2026-12-07 — jornada de horário

- Nova tela **Jornada** (todos os perfis): jornada diária, duração do almoço, entrada e início do almoço; término do almoço e saída calculados automaticamente a cada alteração (saída = entrada + jornada + almoço; o almoço não conta como hora trabalhada). Padrão editável de 08:24 de jornada e 02:00 de almoço.
- Jornada acima de 08:24 (escala 5×2 a partir de 16/12/2026, 42h semanais) é salva com o aviso "Atenção! A jornada informada ultrapassa o limite diário padrão de 8h24min da nova escala 5x2. Verifique a conformidade da jornada."
- Bloqueios: valores vazios ou negativos, jornada acima de 10:00, almoço fora do período de trabalho, saída depois da meia-noite e intervalo abaixo do mínimo da CLT (art. 71). Mesmas regras no site (`js/jornada-horario.js`) e no banco (`horario_jornada_erro`).
- Aplica a um ou vários funcionários a partir de uma data (hoje ou depois). Os dias anteriores mantêm a jornada da época; vigências futuras podem ser canceladas. Gravam login geral, administrador (próprio setor) e gestor (seus funcionários); gerente e funcionário consultam e simulam.
- Aba **Tabela**: coluna **JORNADA** (HH:mm) e linha **Total de horas do dia**, que soma a jornada vigente de cada pessoa escalada para trabalhar; folga não soma.
- Migração 021 (`horarios_jornada`, `salvar_horario_jornada`, `remover_horario_jornada`), `021_rollback.sql`, `verificar_migracoes.sql` com a 021 e `tests/horario_jornada.sql` novo. `tests/jornada-horario.test.mjs` novo (13 testes); 91 testes JavaScript aprovados.

## 2026-12-07 — filtro de DSR, pendentes primeiro e mensal sem cores de fundo

- Página de escalas: filtro **DSR** (todos, falta ajustar o DSR, DSR em dia), com a contagem de cada grupo no ciclo exibido. Soma-se aos filtros de gestor e de funcionário, vale para Tabela, Mensal, Semanal, resumo, avisos e extrações, e é zerado por **Limpar filtros**. "Falta ajustar" é o mesmo critério da coluna Faltam e da "Situação DSR: Pendente" do resumo.
- Aba **Tabela**: quem ainda tem DSR a ajustar no ciclo aparece sempre primeiro, com o nome em vermelho e uma barra à esquerda; depois quem está em dia, em ordem alfabética. A extração Escala do ciclo e o Resumo de DSR saem na mesma ordem.
- Visão mensal: as células dos dias ficam com o fundo normal (branco), sem tom de ciclo, fim de semana, feriado ou mês vizinho. Faixa do ciclo e etiquetas continuam.

## 2026-12-07 — extrações em .xlsx

- Página de escalas: menu **Extrair .xlsx** com duas planilhas do ciclo exibido (Tabela e Mensal: ciclo que começa no mês; Semanal: ciclo da semana), respeitando os filtros de gestor e de funcionário:
  - **Escala do ciclo:** Matrícula, Funcionário, Sexo, Setor, Gestor, Ciclo, um dia por coluna com o código da Tabela (T, F, FE) e DSR do ciclo (concedidos, mínimo e faltam). No descanso obrigatório (⛔ na tela), a célula traz o motivo escrito em vermelho, como "7º dia seguido" ou "2 domingos seguidos".
  - **Resumo de DSR:** as colunas da análise individual, mais as abas Datas de DSR e Feriados.
- Tela Funcionários: **Exportar lista (.xlsx)** com a busca e a situação escolhidas.
- Cada aba sai como tabela do Excel (filtro, listras, cabeçalho e nome congelados, células coloridas pela situação), com título, filtros aplicados e data/autor da extração. Usa ExcelJS 4.4.0 (CDN com SRI), carregado só ao extrair.
- Disponível para administrador, gestor, gerente e geral; o perfil funcionário não vê as extrações. Os dados são os que o login já enxerga (RLS).
- `tests/extracoes.test.mjs` novo.

## 2026-12-04 — login gerente e Tabela como visão principal

- Migração 020: perfil `gerente`, que consulta todos os setores e gestores sem gravar nada (escala, cadastro, gestor e importação recusam o perfil). Script `criar_login_gerente.sql`; `verificar_migracoes.sql` com a 020; `tests/login_gerente.sql` novo. Testes SQL de 014 a 020 aprovados em PostgreSQL 17 descartável.
- Página de escalas: filtro **Gestores** (todos, um ou vários, mais "Sem gestor") para gerente e geral, aplicado à Tabela, ao Mensal, ao Semanal, ao resumo de DSR e aos avisos; a escolha fica salva no navegador.
- A aba **Tabela** passa a ser a primeira e abre por padrão ao entrar ou atualizar a página.
- Filtro por funcionário para todos os perfis na página de escalas: campo de busca pelo nome (ignora maiúsculas e acentos) e lista **Funcionários** para marcar um ou vários, com busca interna; soma-se ao filtro de gestores e vale para Tabela, Mensal, Semanal, resumo e avisos. Botão **Limpar filtros**. A seleção de funcionários não fica salva após atualizar a página.

## 2026-12-04 — cadastro de funcionários só para o login geral

- Na tela Funcionários, o formulário de cadastro, o botão "+ Novo funcionário" e o botão Editar aparecem somente para o login geral. Administrador, gestor e consulta veem só a lista. O banco (016/019) não foi alterado: continua aceitando cadastro de administrador e gestor por fora do site.

## 2026-12-04 — DSR exato do ciclo sem trabalho em dia sem operação

- O ajuste do alvo do ciclo nunca transforma dia sem operação em trabalho. Ex.: no ciclo 16/01–15/02/2027 há 5 sábados e 5 domingos; quem é Seg–Sex fica com 10 DSR em vez de trabalhar num sábado para chegar a 9.
- Esse caso não é problema: a pessoa aparece como "ok" e a Conferência mostra só uma nota informativa (ℹ). Aviso continua apenas quando ajustes manuais tiram a pessoa do alvo.

## 2026-12-04 — tabela do ciclo

- Nova aba **Tabela** (ao lado de Mensal e Semanal): planilha do ciclo com uma linha por colaborador — Colaborador, Sexo, um dia por coluna (letra do dia da semana + número) só do dia 16 ao dia 15, DSR do ciclo (concedidos/meta). Códigos T, F, FE e ⛔; triângulo no canto quando há detalhe. Clicar na célula abre o lançamento; as setas passam de ciclo em ciclo.

## 2026-12-04 — ciclos no mês e Visualizar colorido

- Visão mensal: cada ciclo da escala (16 a 15, conforme `cycleStartDay`) tem um tom de fundo e uma faixa em relevo no topo dos dias, alternando marinho R2 e bronze; o dia 16 leva a etiqueta "Início de ciclo" e o dia 15, "Fim de ciclo", na cor do ciclo, além de uma borda lateral. Legenda acima do calendário com as datas de cada ciclo. Os botões Adicionar/Visualizar descem para duas linhas quando o dia fica estreito.
- Visualizar (paleta corporativa: cartões brancos com barra lateral na cor da situação, etiquetas discretas): filtros com a contagem do dia (Trabalho, Folga, Feriado, 7 dias seguidos, Domingos seguidos, 5×2, Trabalhando sem o descanso); cartões pintados pela situação, em vermelho quando a pessoa trabalha sem o descanso obrigatório, e etiquetas coloridas por regra.

## 2026-12-04 — visão semanal no estilo planilha

- Linhas de 26 px com grade fina: nome em uma linha (cargo e setor no tooltip), células coloridas com uma palavra (Trabalho, Folga, Feriado, Descanso, Aviso) e triângulo vermelho no canto quando há detalhe de regra (passe o mouse). Cabeçalho "SEG 07/12 · 29 trab." e coluna DSR no fim, em vermelho quando falta DSR na semana.

## 2026-12-04 — dia do mês: Adicionar e Visualizar

- Cada dia da visão mensal tem dois botões: **+ Adicionar** (o modal de lançamento de sempre; só gestor e administrador) e **Visualizar** (lista só de leitura com todos os funcionários salvos naquele dia, separados em Trabalho, Folga e Feriado não trabalhado, com busca por nome, cargo, setor ou matrícula). Do Visualizar dá para ir direto ao Adicionar.

## 2026-12-04 — visão mensal e semanal compactas

- Visão mensal: cada dia mostra só as contagens (trabalham, folgas, descansos necessários, avisos de exceção e feriados não trabalhados). Os nomes abrem no modal do dia, com busca e filtro, ao clicar.
- Visão semanal: a coluna de funcionários mostra só o nome (sem o cargo) e a quantidade de DSR na semana; linhas e colunas mais estreitas.

## 2026-12-04 — gestor cadastra funcionários (migração 019)

- `salvar_funcionario` aceita o perfil `gestor`: o funcionário cadastrado fica ligado ao gestor do login (`meu_gestor()`), e o gestor edita/desativa só os seus. Login de gestor sem gestor ligado recebe erro. Administrador, geral e consulta não mudam. Para desfazer, execute de novo a 016.
- Site: gestor vê "+ Novo funcionário", o formulário de cadastro (com lista de setores) e o botão Editar; o campo Gestor segue só para administrador e geral.
- `tests/gestor_cadastra_funcionarios.sql` novo; testes SQL de setores, geral, 017, 018 e 019 aprovados em PostgreSQL 17 descartável com 001–019.

## 2026-12-04 — scripts de login

- `criar_administrador.sql`: cadastra um administrador de setor ou passa um login existente para administrador (troca o setor pelo informado e reativa o perfil). Mostra quantos funcionários ativos há no setor, para conferir a grafia.
- `listar_gestores.sql` passa a ter um resultado só, com a linha `(sem gestor)`; a lista de quem está sem gestor foi para `funcionarios_sem_gestor.sql`.

## 2026-12-04 — DSR exato no ciclo

- O gerador fecha cada pessoa com exatamente ⌈dias do ciclo × 2 ÷ 7⌉ DSR (16/12–15/01: 9). A folga excedente da semana que atravessa o fim do ciclo é levada para o ciclo seguinte (a semana mantém 2 DSR); quem fica abaixo ganha uma folga no dia menos carregado; semana com 3 DSR perde a folga a mais sem baixar a meta de dezembro.
- Configurável em `config_escala.regras.dsr_ciclo` (`exato`, padrão, ou `livre`). A conferência avisa quem não fechar no alvo por causa de ajustes manuais. O resumo mostra a fórmula como "alvo do ciclo".

## 2026-12-04 — gestor por matrícula (migração 018)

- Nova tabela `gestores` e coluna `funcionarios.gestor_id`. Cada gestor pode ter um login; o perfil `gestor` passa a ver e alterar a escala **somente** dos funcionários ligados a ele, em qualquer setor. Administrador, geral e consulta continuam como antes.
- Scripts `importar_gestores.sql` (planilha Matrícula → Gestor, ligação pela matrícula ignorando zeros à esquerda), `vincular_login_gestor.sql`, `trocar_gestor.sql`, `listar_gestores.sql` e `funcionarios_sem_gestor.sql`.
- Funcionários: lista mostra o gestor e a busca aceita o nome dele; administrador (próprio setor) e geral escolhem o gestor no cadastro. Sem a 018, o campo fica oculto.
- `tests/gestor_por_matricula.sql` novo; `tests/escala_por_setor.sql` liga os funcionários ao gestor. Testes SQL de setores, geral, 017 e 018 aprovados em PostgreSQL 17 descartável com 001–018; importação conferida com a planilha real (230 linhas, 7 gestores); 72 testes JavaScript aprovados.

## 2026-12-05 — setor importado sem prefixo

- O setor de cada funcionário importado fica exatamente como na coluna SETOR da planilha (ex.: "CLIENTE A INSTALAÇÃO CIDADE A - RESIDENCIAL"). O nome da aba ou uma coluna Filial não viram mais prefixo; o campo "Prefixo de filial" da importação é opcional e vem vazio.
- Corrige a importação da planilha com aba "Excel - Ativos - Cadastro Tiago", que gravava o setor como "EXCEL - - CADASTRO TIAGO · …" e recusava 5 linhas por passar de 80 caracteres. Reimportar o mesmo arquivo corrige os setores pela matrícula.

## 2026-12-05 — município e feriados municipais

- `funcionarios.municipio` (migração 017): importado da coluna Municipio da planilha ATIVOS e exibido no cadastro, na análise, no gerador e na exportação.
- Feriado em `config_escala.feriados` com `"municipio"` vale só para quem trabalha no município; sem município, vale para todos. O banco (`eh_feriado_funcionario`) e a tela aplicam a mesma regra, sem diferenciar maiúsculas e acentos.

## 2026-12-05 — escala por ciclo de 16 a 15

- Gerar escala, exportação, publicação e análise individual passam a trabalhar por ciclo, do dia 16 ao dia 15 do mês seguinte. O primeiro é 16/12/2026 a 15/01/2027. Configurável em `config_escala.regras.dia_inicio_ciclo` (1 = mês do calendário).
- A regra legal continua semanal (segunda a domingo). A semana que atravessa o fim do ciclo é conferida inteira, e o ciclo seguinte respeita o que já foi publicado.
- O total de DSR do ciclo é informativo (o seg–sex tem 8 no ciclo 1). Metas por mês-calendário só são cobradas quando o mês cabe inteiro no ciclo.

## 2026-12-05 — regra semanal sem ACT/CCT e geração automática de escala

- **Correção legal.** Sem acordo ou convenção coletiva, a partir de 16/12/2026 cada semana de segunda a domingo precisa de 2 DSR (Portaria MTE 2.041/2026, art. 4º, § 1º). A meta mensal ⌈dias × 2 ÷ 7⌉ só vale no regime compensatório (§§ 3º e 4º). A versão anterior aceitava semanas sem DSR e bloqueava o seg–sex legal de dezembro.
- Migração 017 (após as 014–016 de setores): cria `config_escala` (regime, meta de dezembro, comércio, jornada e feriados da empresa), restaura a validação semanal no banco e cria as RPCs `salvar_escala_lote` (publicação do mês numa transação) e `importar_funcionarios` (planilha de ativos, sem CPF/RG). Inclui `017_rollback.sql` e `verificar_semanas_017.sql`. A importação segue o acesso por setor: administrador só no próprio setor, login geral em qualquer setor.
- A meta 1 + 1 + 5 de dezembro/2026 passa a ser política interna configurável (`aviso` por padrão, `obrigatoria` ou `off`), com mensagem própria.
- Nova tela **Gerar escala**: modelos Seg–Sex, Seg–Sáb rotativa e Seg–Dom contínua; mínimo de pessoas por dia; ajustes por clique; comparação "Só a lei" × "Meta da empresa"; exportação .xlsx; publicação bloqueada enquanto houver item em vermelho.
- Aviso (sem bloqueio) para homem no 4º domingo seguido trabalhado (3º no comércio), conforme a Portaria, art. 5º, §§ 4º e 5º.
- Feriados estaduais e municipais cadastráveis em `config_escala.feriados`; não contam como DSR.
- Testes JavaScript aprovados (ver `npm test`). Migração 017 validada em PostgreSQL 17 descartável, nos schemas completo (001–017, com os testes de setor) e legado, incluindo os casos de dezembro, o regime compensatório, a publicação em lote com troca folga↔trabalho, a importação e o rollback.

## 2026-12-04 — identidade visual R2 Telecom

- Título **CONTROLE JORNADA R2 TELECOM** maior, em Montserrat, no cabeçalho, no login e na aba do navegador. Somente a logo R2, em painel branco com corte diagonal e filete vermelho; em telas menores, em cartão branco. O nome da empresa salvo no banco deixa de substituir o título; nenhum dado foi alterado.
- Fundo em degradê azul-escuro em todo o site e no login, com destaques em vermelho R2. Cartões, calendário e formulários continuam brancos.
- Alteração somente visual: regras, contagens e gravações preservadas. 37 testes JavaScript aprovados; telas conferidas no computador e no celular.

## 2026-12-04 — login geral cadastra funcionários

- O login geral volta a ter o formulário de funcionários: nome, sexo, cargo, matrícula, setor e situação. O campo **Setor** é uma lista com os setores existentes e a opção **+ Adicionar outro setor**, no mesmo formato do Cargo.
- Migração 016: `salvar_funcionario` aceita o perfil geral em qualquer setor e exige o setor. Administrador continua restrito ao próprio setor; lançamento de escala continua fechado ao login geral.
- `tests/login_geral.sql` e `tests/acesso_por_setor.sql` aprovados em PostgreSQL 17 descartável com as migrações 001 a 016; 37 testes JavaScript aprovados.

## 2026-12-04 — login geral

- Novo perfil `geral` (migração 015): consulta funcionários e escalas de todos os setores, sem lançar jornadas nem cadastrar funcionários. Não usa vínculo de setor.
- Scripts `criar_login_geral.sql` e `tornar_geral.sql` em `sql/admin/`; guia de logins com o comando para devolver o login a um setor.
- `tests/login_geral.sql` e `tests/acesso_por_setor.sql` aprovados em PostgreSQL 17 descartável com as migrações 001 a 015; scripts testados com e-mail inexistente e login vindo de um setor.

## 2026-12-04 — comandos de logins, setores e funcionários

- Scripts em `sql/admin/` para listar setores e conferir nomes novos, criar login, vincular ou transferir o setor de um login, cadastrar funcionários e mover funcionário de setor.
- Logins localizados pelo e-mail em `auth.users`, sem copiar UID. Nomes de setor com `btrim` e todos os comandos com `returning`. Perfil de consulta passa a usar `funcionario`.
- `criar_perfil.sql` e `criar_administrador.sql` substituídos por `criar_login.sql`. Guia de logins reorganizado por tarefa.
- Scripts validados em PostgreSQL 17 descartável com as migrações 001 a 014, incluindo e-mail inexistente, login repetido, segundo setor recusado e visibilidade por setor.

## 2026-12-04 — sexto dia e distribuição mensal compensatória

- Removida a trava fixa de cinco dias/duas folgas em cada semana de calendário, tanto no frontend quanto no novo gatilho SQL 012. O sexto dia pode ser planejado; sete consecutivos continuam bloqueados.
- Removido descanso 5×2 automático gerado apenas por haver cinco dias ocupados na semana. Indicador semanal torna-se informativo; meta mensal, domingos para mulheres e exclusão de feriados preservados.
- Fontes oficiais MTE e EC 141/2026 conferidas: a distribuição compensatória pressupõe acordo/convenção coletiva; o aplicativo não confirma esse enquadramento.
- 35 testes JavaScript aprovados. Migração 012 validada por RPC em PostgreSQL 17 descartável, incluindo sexto dia, sétimo e sequência interrompida.


## 2026-11-27 — compatibilidade com banco sem empresa_id

- Corrigida a validação 010 que exigia `funcionarios.empresa_id` e `empresas`, mesmo em instalações anteriores à migração multiempresa.
- Migração 011 usa campos opcionais por JSON e preserva a interjornada configurada quando disponível; sem horários, verifica as regras de dias/domingo normalmente.
- Limpeza de horários em Folga/Feriado também funciona quando essas colunas não existem. Nenhum funcionário ou jornada é regravado pela migração.
- Testado em PostgreSQL 17 descartável, com e sem empresa_id/empresas/horários, incluindo Trabalho, Folga, Feriado, Remover, sete dias, dois domingos e interjornada configurada.

## 2026-11-25 — tabela de análise mensal reorganizada

- Resumo principal com uma métrica por coluna: trabalho, ausência, DSR, mínimo, faltantes, feriados sem trabalho e situação.
- Datas fora das células de totais, em uma área expansível por funcionário; uma data por linha, com colunas de motivo e situação.
- Detalhes abertos são preservados na atualização automática do mesmo período. Regras e contagem permanecem iguais.

## 2026-11-25 — prioridade visual dos motivos de descanso

- Motivos de dias consecutivos e domingos consecutivos deixam a caixinha vermelha, inclusive Folga ou feriado, no mês, semana e detalhe.
- Datas da análise com esses motivos também recebem destaque vermelho. Folgas sem esses motivos continuam verdes. Contagem de DSR preservada.

## 2026-11-25 — regras uniformes e análise abaixo do calendário

- Bloqueio de sete dias para todos; bloqueio de dois domingos apenas para mulheres, independentemente do cargo, com verificação entre meses e anos. Migração 010 alinha PostgreSQL.
- Feriado de descanso mantém o motivo de dias/domingo, mas soma zero DSR. Novas Folgas em feriado são gravadas como feriado.
- Calendário acima da análise, com datas e totais de DSR e feriados separados por funcionário. Cores dos nomes preservadas.
- 34 testes JavaScript e testes PostgreSQL de sexo, cargo e virada de mês aprovados.


## 2026-11-25 — cor de feriado restrita ao calendário

- As caixinhas de funcionários em folga no feriado voltam ao verde de Folga, inclusive os estados equivalentes na semana e no detalhe. Trabalho e descanso mantêm suas cores habituais.
- O destaque dourado permanece na célula/cabeçalho do feriado; a contagem de DSR não foi alterada.

## 2026-11-25 — feriado excluído de DSR em qualquer situação

- Regra corrigida conforme orientação mais recente: feriado nacional nunca soma DSR, mesmo marcado como Folga ou com descanso por dias/domingo. Contagem mensal, semanal e resumo usam a mesma exclusão.
- Folgas antigas em feriados aparecem como feriado não trabalhado sem alterar os registros no banco. Removido o botão de marcação Feriado não trabalhado; continuam Trabalho, Folga e Remover.
- Limites SQL mensal/semanal também excluem as datas nacionais. Nova migração 009 para instalações que já aplicaram 007/008; aplicar antes de publicar a correção.
- A nova política substitui a orientação anterior de contar coincidência. É regra interna, não conclusão jurídica universal.


## 2026-11-25 — documentação operacional e referências legais

- README reorganizado com índice de guias, uso diário, contagem, transição, implantação, permissões e estrutura dos módulos.
- Criado guia operacional e legal com exemplos de DSR/feriados, sequência da Lara, lista nacional e referências oficiais consultadas em 25/11/2026.
- Explicitadas as políticas internas de quatro/nove DSR e dezembro inteiro, as exceções históricas e os controles não implementados. Guias técnicos alinhados à nova documentação.
- Alterações restritas à documentação; comportamento da aplicação e banco preservados.


## 2026-11-25 — DSR mensal, transição 5×2 e feriados nacionais

- Desenvolvimento na branch `codex/dsr-quatro-folgas-mensais`, sem atualização da main ou do banco de produção.
- Mínimo individual de quatro DSR até novembro/2026 e nove desde dezembro/2026 inteiro, conforme decisão do usuário. Dois DSR por semana a partir de 16/12, incluindo a semana de transição 14–20/12.
- DSR conta datas distintas de Folga ou descanso automático; feriado sozinho não acrescenta DSR. Novo registro individual de feriado não trabalhado, preservando os registros anteriores.
- Calendários mensal, semanal e celular mostram somente os feriados nacionais, com cor e nome.
- Migrações 007 e 008 preparadas e testadas em PostgreSQL 17 descartável, incluindo RPC, inserção, alteração, remoção, meses de tamanhos diferentes, mínimos semanal/mensal e transição. 28 testes JavaScript aprovados.
- Documentadas as fontes legais e as escolhas internas que não representam limites legais universais.


## 2026-11-24 — separar ciclo exibido e validação de lançamento

- Corrigida a interpretação anterior: o calendário e o resumo mostram o descanso pelo ciclo anterior à data, sem somar trabalhos futuros. Folga e ausência de trabalho interrompem os dias consecutivos.
- Na escala enviada, 20/11 não mostra descanso por dias; 29/11, após a folga em 28, mantém apenas o motivo de domingos quando 22/11 tem trabalho.
- A validação de um novo Trabalho permanece bidirecional para impedir que uma edição una blocos acima do limite. A mudança substitui a interpretação documentada em “verificação do recálculo da Lara”.

## 2026-11-24 — verificação do recálculo da Lara

- Reproduzida a escala com Trabalho em 16–19 e 21–23, e Folga em 24/11. Preencher o dia 20 ainda formaria oito dias de trabalho: o bloqueio permanece correto nesse cenário.
- Adicionado teste para folga e remoção em 24/11 e para interrupção em 22/11; quando o bloco cai para seis dias, o aviso do dia 20 desaparece. Regras de produção preservadas.

## 2026-11-19 — descanso preventivo restaurado

- Restaurado o descanso calculado em datas que uniriam blocos de trabalho antes e depois, incluindo Lara em 20/11/26.
- O calendário e o detalhe exibem o limite da regra (7 dias / 2 domingos), sem informar que o descanso é um dia trabalhado. A validação de gravação continua verificando a sequência completa.

## 2026-11-19 — destaque dos fins de semana

- Sábado e domingo recebem fundo azul claro no mês e nos cabeçalhos semanais, inclusive no celular. Células semanais vazias acompanham o destaque; as situações registradas mantêm suas cores.
- O tema escuro usa uma tonalidade equivalente com contraste adequado.

## 2026-11-19 — atualização dos arquivos no navegador

- HTML referencia versões do CSS, aplicativo, regras e estado do calendário para evitar reutilizar arquivos antigos após o deploy.
- Conferido no GitHub Pages: o código publicado já começa na segunda-feira; os arquivos são servidos com cache de até 600 segundos.

## 2026-11-19 — ordem dos dias

- Calendários mensal e semanal começam na segunda-feira e terminam no domingo, inclusive no celular.
- Alinhamento das datas e intervalo consultado acompanham a nova ordem; o destaque do domingo permanece no último dia.

## 2026-11-19 — reinício dos ciclos de descanso

- Avisos no calendário e no resumo contam somente a sequência anterior à data, sem juntar jornadas futuras através de um descanso.
- Um dia sem trabalho interrompe os dias consecutivos; um domingo sem trabalho interrompe os domingos consecutivos.
- A validação ao salvar continua verificando os dois lados da data, alinhada ao SQL, para impedir que edições retroativas unam sequências inválidas. Não há alteração de dados ou migração SQL.
- Testes cobrem a escala da Lara, reinício dos ciclos, limites de liderança e viradas de mês/ano.

## 2026-11-17 — calendário e configurações

- A visão mensal usa células compactas, indicadores de cobertura e acesso ao detalhe; a semanal usa estados curtos e lista por dia no celular.
- Busca e filtros de equipe/cargo atuam nas duas visões. Tema escuro, impressão/PDF e exportação CSV foram adicionados.
- Dados de empresa, limites de descanso e cobertura são persistidos no Supabase pela migração `006_configuracoes_empresa.sql`.
- A migração adiciona `empresa_id` sem modificar IDs ou jornadas existentes. A instalação continua isolada por projeto Supabase.
- Testes locais: `npm test`; análise sintática: `node --check` e `pglast` para o SQL. Execução da migração e testes de permissão com um Supabase de homologação permanecem necessários.

## Ajustes da interface

- A navegação contém apenas Escalas e Funcionários; a tela de Configurações foi removida.
- O calendário mensal mostra o nome completo de todas as pessoas escaladas para trabalhar em cada dia, sem contador ocultando os demais.
- Os cards de resumo acima do calendário foram removidos. A paleta agora distingue trabalho, folga, aviso e descanso com cores mais sóbrias, inclusive no tema escuro.
- A identidade principal foi atualizada para azul escuro empresarial no cabeçalho, navegação, ações e estados de trabalho.
- O lançamento de jornada não mostra turno nem horário; o calendário e o CSV exibem apenas situação e dados do funcionário.
- Dias sem pessoas escaladas mostram “—” sem alerta “Faltam 1”. Na semana, o detalhe da célula mostra somente o funcionário da linha; o detalhe geral fica no mês.
