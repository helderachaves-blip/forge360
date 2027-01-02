# MEMORY — forge360

> Contexto permanente do projeto. Nunca gravar hash de commit ou status de push (Modelo 1).

## O que é

Plugin nativo do Claude Code com o método de desenvolvimento da CONSULTORIA 360IA: story-driven, autoridade de agentes, quality gates e **economia de tokens por design**. Destilação do AIOX (SynkraAI/aiox-core, MIT) sem a maquinaria que o Claude Code 2026 já absorveu.

## Pessoas

| Papel | Nome |
|---|---|
| Dono / arquiteto | Helder (gerente@ineprotec.com.br) |
| Primeiro cliente do método | Edilvo Sousa (projetos DEP-FINANCEIRO) |

## Stack

- Plugin Claude Code puro: Markdown (agents/skills/templates) + hooks Node (`push-authority`, `gate-enforcer`, `context-meter`, `file-guard`, `connector-hint`). Sem dependências npm.

## Arquitetura

- **6 agentes** com modelo fixado no frontmatter: planner (opus), architect (opus), builder (sonnet), reviewer (sonnet), explorer (haiku), shipper (haiku).
- **8 skills:** story, gate, sdc, spec, economia, onboarding, arquivar, conectores.
- **Organização de arquivos (FR-12):** skill `/arquivar` (taxonomia e precedentes em `skills/arquivar/`) + hook `file-guard`, que pede confirmação para pasta nova ou nome fora da regra dentro de `raizes_arquivo` (opção do plugin; vazia = trava desligada). Na máquina do Helder: `F:\DADOS`.
- **Medidor de contexto (FR-10):** hook `context-meter` em UserPromptSubmit+Stop alerta 50/75/95% da janela; base = ponto de auto-compact pelo modelo e configuração (`hooks/_janela.cjs`, ~367K nos modelos de 1M), override `FORGE_CONTEXT_WINDOW`; estado em `os.tmpdir()/forge360-context-meter/`.
- **Conectores (FR-13):** `/conectores` + hook `connector-hint`; regra `mcp__<servidor>` em `permissions.deny` do `settings.local.json` da pasta da sessão (não vale em subpastas). Não usar `deniedMcpServers`: o conector gêmeo da conta entra no lugar.
- **Orbit (STORY-2.11):** cadastrado só no repositório `ESTRATEGICO`, desligado por pasta; o agente liga quando precisa. O gêmeo da conta claude.ai está bloqueado no `settings.json` do usuário: não tirar esse bloqueio. Demanda nova: `/conectores`, "Cadastrar em um projeto".
- **Replicação (STORY-2.8):** `scripts/replicas.cjs` diz em quais pastas equivalentes um padrão existe ou falta; usado por `/arquivar` (Uso 4) e `/conectores --partes` e `--irmas`.
- **Instalação real:** `claude plugin list` mostra de onde o plugin é lido. Em 2026-12-15 era a própria pasta do projeto ("Read from"), sem cópia em cache; mudança vale em sessão nova. Se voltar a usar cache: subir `version` no plugin.json + `claude plugin marketplace update forge360` + `claude plugin update forge360@forge360` + nova sessão.
- **Governança:** hook PreToolUse bloqueia `git push`/`gh pr` fora do agente `forge360:shipper` (autoridade pelo `agent_type` do payload; prefixo/variável de ambiente não autorizam).
- **Constituição:** 6 artigos (constitution.md). Art. IV = Economia por Design; Art. VI = Modelo 1.

## Decisões permanentes

- 2026-12-24: o plugin deve servir a **outras pessoas** (Helder): nada novo com nome, caminho ou lista do ambiente do autor.
- 2026-07-11: nome **forge360** escolhido pelo Helder; local `F:\DADOS\UTEIS\CONSULTORIA_360IA\DEP-TI\CLAUDE\forge360`.
- 2026-07-11: **remoto definido** — `origin` = https://github.com/helderachaves-blip/forge360.git.
- 2026-07-11: **instalação** via marketplace local — `.claude-plugin/marketplace.json` (entrada única apontando `source: "./"`); `claude plugin marketplace add <path>` + `claude plugin install forge360@forge360`. Componentes só aparecem na interface após reiniciar a sessão.
- Metodologia própria em vez de fork do AIOX: agents = subagents nativos; tasks = skills; ~60% do AIOX é compensação histórica de recursos que hoje são nativos.
- Preços de modelos vivem em `docs/economia.md` (versionado, revisado a cada mudança da Anthropic) — nunca em TXT solto.
