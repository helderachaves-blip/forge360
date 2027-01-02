# PRD — forge360 v1.0

**Produto:** forge360 — plugin nativo do Claude Code com o método de desenvolvimento da CONSULTORIA 360IA
**Dono:** Helder (DEP-TI)
**Data:** 2026-07-11 | **Status:** Aprovado para desenvolvimento
**Baseline:** scaffold v0.1.0 já entregue (ver ROADMAP)

---

## 1. Visão

Consultores da 360IA entregam projetos de cliente com **método auditável** (story-driven + quality gates) e **custo de IA controlado** (economia por design), instalando um único plugin em qualquer projeto. O forge360 destila a metodologia do AIOX sobre os recursos nativos do Claude Code — sem installer, sem sync multi-IDE, sem engine própria de workflow.

## 2. Problema

1. O AIOX carrega dezenas de milhares de tokens de contexto fixo por sessão e mantém ~60% de código que compensa lacunas que o Claude Code já fechou (subagents, skills, hooks, memória, compactação).
2. Sem método padronizado, cada projeto de cliente reinventa fluxo, gates e gestão — e desperdiça tokens (caso real: regras duplicadas pai/filho no DEP-FINANCEIRO, 2× o custo por sessão).
3. Não existe auditoria de custo de contexto reproduzível para mostrar a clientes.

## 3. Personas

| Persona | Necessidade |
|---|---|
| **Consultor 360IA** (Helder) | Instalar o método em 1 comando; delegar implementação a modelos (Opus/Sonnet) com guard-rails |
| **Cliente** (ex.: Edilvo) | Entregas rastreáveis (story → gate → ship) e custo de IA justificável |
| **Modelo executor** (Opus etc.) | Stories com contexto completo para codar sem redescobrir o projeto |

## 4. Requisitos Funcionais

| ID | Requisito | Release | Estado |
|---|---|---|---|
| FR-1 | Plugin instalável via `claude plugin install` com agents, skills e hooks carregando corretamente | v0.2 | validar |
| FR-2 | 6 agentes com modelo fixado no frontmatter (planner/architect=opus, builder/reviewer=sonnet, explorer/shipper=haiku) | v0.1 | ✅ entregue |
| FR-3 | Skills `/story`, `/gate`, `/sdc`, `/spec`, `/economia` operacionais | v0.1 | ✅ entregue (piloto pendente) |
| FR-4 | Hook `push-authority`: `git push`, `gh pr create/merge` e `gh api` de criação/merge de PR bloqueados fora do shipper, em **Bash e PowerShell**. Autoridade pela identidade real do agente (`agent_type` do payload do hook), não por texto no comando. Detecção cobre variações do git (`-C`, `-c`, `git.exe`) sem falso positivo (`git stash push`) | v0.1 → v0.3 | ✅ entregue (endurecido na STORY-2.1) |
| FR-5 | **Validador estrutural** (`scripts/validate.cjs`): confere plugin.json, frontmatter de agents/skills, hooks.json e sintaxe dos hooks; exit ≠ 0 em violação. **Suíte de contorno** (`scripts/test-hooks.cjs`): casos de bypass conhecidos com exit 0/2 esperado, verde antes de cada entrega | v0.2 → v0.3 | ✅ validador entregue; suíte na STORY-2.1 |
| FR-6 | **Hook gate-enforcer**: bloqueia push se a story do commit HEAD (`[STORY-x.y]` no assunto) não tem `**Veredito: PASS\|CONCERNS**` na seção Gate (vale o último). Exceção: envio só com documentação (`.md` de gestão ou de `docs/`) | v0.2 → v0.3 | ✅ entregue (endurecido na STORY-2.1) |
| FR-7 | **Skill `/onboarding`**: bootstrap de projeto de cliente — copia templates de gestão, cria `docs/stories/`, gera CLAUDE.md mínimo do projeto | v0.2 | ✅ entregue (piloto pendente) |
| FR-8 | `/economia` emite relatório em Markdown com tabela de overhead, duplicações e plano de correção priorizado | v0.1 | ✅ entregue (piloto pendente) |
| FR-9 | Piloto documentado: fluxo `/story` → `/sdc` → `/gate` completo num projeto de teste | v0.3 | a executar |
| FR-10 | **Medidor de contexto** em dois canais. **(a) Hook `context-meter`**: alerta o consumo da janela de contexto da sessão em 50%, 75% e 95%, cada marco uma única vez por sessão, via `UserPromptSubmit` + `Stop`. Base automática = ponto de compactação da sessão, derivado do modelo e do auto-compact configurado (STORY-2.4); override `FORGE_CONTEXT_WINDOW`. No 95% só **recomenda** o fechamento de janela (gestão + commit único + push pelo shipper + nova janela) — nada é executado automaticamente. Nunca bloqueia; estado fora do projeto (CON-3). **(b) Status line** (`scripts/statusline.cjs`, ativação opt-in pelo usuário no `settings.json` via lançador de caminho estável): mostra continuamente a ocupação da janela no rodapé, a partir do payload da status line, com cor por faixa — verde < 50%, amarelo 50–< 75%, laranja 75–< 95%, vermelho ≥ 95%; respeita `FORGE_CONTEXT_WINDOW` e `NO_COLOR`; zero tokens no contexto do modelo; não grava estado | v0.3 | (a) ✅ entregue (STORY-2.2, gate CONCERNS); (b) ✅ entregue (STORY-2.3, v0.3.1; verificação visual no rodapé pendente) |
| FR-11 | **Início de sessão enxuto**: o método define o que se lê ao abrir uma janela (plano e memória, com limite de tamanho; roadmap e specs só sob demanda), e o `/economia` mede os arquivos de gestão e os servidores MCP | v0.3 | ✅ entregue (STORY-2.5) |
| FR-12 | **Organização de arquivos**: skill `/arquivar` indica o destino de um arquivo, confere uma pasta e propõe limpeza segundo a taxonomia da 360IA (entidade → departamento → assunto, dono do conteúdo, nomes, ordem do nome do arquivo (STORY-2.9 e 2.10) e limites), sempre com aprovação antes de agir; limpeza só por quarentena, com cópia idêntica provada por hash. **Hook** PreToolUse pede confirmação quando algo novo criaria pasta ou fere nome e limites, só nas raízes configuradas pelo usuário; em projeto de código não aplica regra de nomes. Vale para o que for novo; o existente só é renomeado por lista aprovada. Nomenclatura deliberada no projeto vence nele; a skill só aponta a diferença. **Replicação**: ao criar um padrão, mapeia as pastas equivalentes que o têm e as que não têm e propõe o conjunto (STORY-2.8) | v0.3 | ✅ entregue (STORY-2.6, gate CONCERNS) |
| FR-13 | **Conectores sob medida**: identifica o peso de cada conector MCP no início da sessão, cruza com o uso real no projeto, recomenda e, com confirmação, desliga por projeto; religa com a sessão aberta. Um aviso de início de sessão diz ao Claude o que está desligado. Aplica em uma pasta ou no conjunto de pastas equivalentes (STORY-2.8). Conector só no projeto a que diz respeito: desligado é economia, não proibição, e o agente liga quando a tarefa precisa; avisa sobre conector pesado no nível do usuário; cadastra por projeto com confirmação (STORY-2.11). Vale para qualquer conector, sem lista fixa | v0.3 | ✅ entregue (STORY-2.7, 2.8 e 2.11; vereditos nas stories) |

## 5. Requisitos Não-Funcionais

| ID | Requisito |
|---|---|
| NFR-1 | **Zero dependências npm.** Hooks/scripts usam apenas Node stdlib (>=18). |
| NFR-2 | Toda documentação, skills e mensagens em **pt-BR** com ortografia correta. |
| NFR-3 | **Economia por design** (Constituição Art. IV): skills lazy; nenhuma regra de carga incondicional; exploração via subagent haiku. |
| NFR-4 | Compatível com o formato de plugin do Claude Code v2.x (`.claude-plugin/plugin.json`, `agents/`, `skills/`, `hooks/hooks.json`). |
| NFR-5 | Hooks encerram em <200ms no caso não-bloqueante (não penalizar cada Bash). |

## 6. Restrições (CON)

| ID | Restrição |
|---|---|
| CON-1 | Push/PR exclusivos do shipper — inegociável (Constituição Art. II). |
| CON-2 | Modelo 1: arquivos de gestão nunca gravam hash/status de push (Art. VI). |
| CON-3 | Projeto interno da 360IA — nunca residir nem gravar artefatos dentro de árvore de cliente. |
| CON-4 | Nada de afirmação inventada em spec/story (Art. V) — tudo rastreia a FR/NFR/CON deste PRD. |

## 7. Fora de escopo (v1.0)

- Suporte a outras IDEs/CLIs (Gemini, Codex, Cursor) — o forge360 é Claude Code only, por decisão.
- Dashboard/UI de observabilidade. (A status line do FR-10(b) não conta como dashboard: é uma linha de texto local, sem estado nem histórico — aprovada pelo Helder em 2026-11-22.)
- Marketplace público do plugin (decisão futura do Helder).
- Squads de domínio não-dev (escrita criativa etc.).

## 8. Métricas de sucesso

1. Instalação em projeto novo em ≤ 2 min, sem edição manual.
2. Piloto SDC completo com ≤ 1 intervenção humana fora dos pontos previstos (aprovação de gate e de push).
3. `/economia` detecta 100% das duplicações plantadas num projeto-fixture de teste.
4. Overhead fixo de contexto do próprio plugin ≤ 2K tokens por sessão (só descrições de skills/agents residentes).

## 9. Releases

| Release | Conteúdo | Critério de saída |
|---|---|---|
| v0.1 | Scaffold (entregue 11/07/2026) | arquivos validados por sintaxe |
| v0.2 | FR-1, FR-5, FR-6, FR-7 — stories 1.1–1.3 | validador verde + hooks testados |
| v0.3 | FR-9 piloto + endurecimento FR-4/FR-5/FR-6 (STORY-2.1) + FR-10 medidor de contexto (STORY-2.2 hook; STORY-2.3 status line) + FR-12 organização de arquivos (STORY-2.6) | piloto documentado em docs/ |
| v1.0 | Estabilização + decisão de repositório remoto | 2 projetos reais usando |
