# Matriz de permissões

O que cada perfil vê e faz. Há duas camadas:
- **Site:** botões e páginas escondidos.
- **Banco:** regras de acesso (RLS) e funções que recusam a gravação, mesmo se alguém mexer no site ou chamar a API direto.

A camada que protege os dados é o **banco**. O site só esconde o que o perfil não pode usar.

A coluna do banco é garantida pelo teste `tests/permissoes_perfis.sql`, que roda num banco de teste com contas fictícias. Para conferir o banco de verdade, use `sql/admin/validar_permissoes.sql` no SQL Editor.

## Quem vê quais funcionários (leitura)

| Perfil | Funcionários e escala que vê |
|---|---|
| geral | Todos. |
| gerente | Todos (só leitura). |
| diretoria | Todos (só leitura). |
| administrador | Os dos setores ligados ao login (`perfil_equipes`). |
| gestor | Os do próprio gestor (`gestores.usuario_id`) e os dos gestores compartilhados com ele (025). |
| gestor_consulta | Só os dos gestores ligados ao e-mail (`logins_consulta_gestor`, 038). |
| visualizacao / funcionario (antigos) | Os dos setores ligados ao login. |
| Conta sem perfil | Nada. A tela mostra "Conta sem perfil ativo". |
| Conta bloqueada ou com acesso revogado | Nada. O perfil desativado não vale em `meu_perfil()`. |
| Não logado (anônimo) | Nada: sem permissão em tabelas e funções. |

## O que cada perfil faz

✅ = pode · ❌ = bloqueado no site e no banco · 🔸 = bloqueado só no site (o banco aceita, dentro do escopo do perfil)

| Ação | geral | administrador | gestor | gerente | diretoria | gestor_consulta |
|---|---|---|---|---|---|---|
| Ver Escalas (Tabela e Semanal) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Visão Mensal e filtro de DSR | ✅ | ✅ | ✅ | ✅ | ❌ (site) | ❌ (site) |
| Filtros (nome, função, cidade, equipe, gestor) e navegar entre ciclos | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ (sem filtro de gestor) |
| Extrair planilhas (.xlsx) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Lançar e alterar escala (T, DSR, feriado, FC) | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| Limpar escala em massa (período) | ✅ | 🔸 | 🔸 | ❌ | ❌ | ❌ |
| Dias fixos, Gerar escala, Padrão | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| Férias e afastamento | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| Jornada e horários | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| Cadastrar e editar funcionários | ✅ | 🔸 | 🔸 | ❌ | ❌ | ❌ |
| Importar planilha de funcionários | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Trocar o gestor de um funcionário | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Páginas Funcionários e Jornada | ✅ | ✅ | ✅ | ✅ | ❌ (site) | ❌ (site) |
| Gerenciar usuários e perfis | Só pelo SQL Editor (`sql/admin/`) | ❌ | ❌ | ❌ | ❌ | ❌ |
| Alterar ou apagar a auditoria | ❌ (ninguém) | ❌ | ❌ | ❌ | ❌ | ❌ |
| Página Análise: comparativo 6x1 (simulada) × 5x2 (escalada), déficit e simulações, só leitura, com os funcionários que o perfil já vê (a necessidade por dia fica só no navegador) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Página Segurança: quem está online, histórico de acessos, logins com erro e auditoria (só consulta) | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Encerrar a sessão de outra pessoa no site | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Alertas, gráficos e configurações de segurança | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Apagar histórico de acessos antigo (mínimo 90 dias; nunca a auditoria) | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |

Observações:
- **Limpar escala:** o site mostra o botão só para o geral. O banco aceita apagar dia a dia para quem lança escala, porque a mesma função também limpa um dia só.
- **Cadastrar funcionários:** o site deixa só o geral. O banco aceita o administrador (no setor dele) e o gestor (nos funcionários dele).
- **Perfis antigos** (`visualizacao`, `funcionario`): não gravam nada.
- **Contas sem perfil, bloqueadas e anônimas:** não gravam nada.
- **Gravar direto nas tabelas** (INSERT/UPDATE/DELETE pela API): ninguém consegue, nem o geral. Toda gravação passa pelas funções, que conferem o perfil e o escopo e gravam a auditoria.
- **Trocar o próprio perfil** (por exemplo, para geral): impossível pelo site ou pela API. Perfis só mudam pelo SQL Editor, com os scripts de `sql/admin/` (veja `docs/LOGINS_E_GRUPOS.md`).
