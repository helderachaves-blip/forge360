# Economia de Tokens — Doutrina forge360

> **Fonte de preços:** tabela da Anthropic verificada em **2026-11-03**. Revisar a cada mudança de tabela — este arquivo é versionado justamente para nunca virar um TXT congelado.

## Preços vigentes (por MTok, input/output)

| Modelo | ID | Contexto | Input | Output | Uso no forge360 |
|---|---|---|---|---|---|
| Fable 5.2 | `claude-fable-5-2` | 1M | $8,00 | $40,00 | Sob demanda: planejamento/raciocínio longo |
| Opus 5.5 | `claude-opus-5-5` | 1M | $4,00 | $20,00 | planner, architect |
| Sonnet 5.5 | `claude-sonnet-5-5` | 1M | $2,00 | $10,00 | builder, reviewer |
| Haiku 5.5 | `claude-haiku-5-5` | 1M | $0,10 (até 100K tokens no prompt); $0,50 acima | $0,50 (até 100K); $2,50 acima | explorer, shipper |
| Cache read | — | — | Fable 5.2 e Opus 5.5: $0,20; Sonnet 5.5: $0,10; Haiku 5.5: sem valor informado | — | automático no Claude Code |

> **Janela × ponto de compactação:** o contexto da tabela é a janela do modelo. Com 1M nativo (Fable, Mythos, Opus ≥ 4.7, Sonnet ≥ 5, Haiku ≥ 5.5), o Claude Code ≥ 2.1.334 compacta por volta de 367K (400K menos 33K de reserva), e é essa base que o medidor de contexto usa (D-9). Fonte: code.claude.com/docs/en/model-config, consultada em 2026-12-03.

## Hierarquia de economia (maior ganho primeiro)

### 1. Não enviar tokens (contexto enxuto)
- Regras com frontmatter `paths:` — carregam só quando arquivos correspondentes são tocados.
- Skills em vez de regras sempre-carregadas — só a descrição fica residente.
- Exploração em subagent (`explorer`) — o dump de buscas/leituras morre no contexto isolado; só a conclusão volta.
- **Uma regra, um lugar.** Duplicação pai/filho de `.claude/` é desperdício fixo por sessão (caso real corrigido em 11/07/2026: 11 regras AIOX duplicadas em DEP-FINANCEIRO/MAT-INE).
- **Conectores MCP:** os nomes de todas as ferramentas entram em toda sessão, mesmo sem uso (caso medido em 24/12/2026: 1.327 ferramentas, ~23K tokens). Desligue por projeto com `/conectores` e ligue quando precisar.
- CLAUDE.md curto: contexto permanente vai para `MEMORY.md`; especificação vai para `docs/`.

### 2. Enviar tokens baratos (cache)
- O cache é **prefix-match**: qualquer byte alterado no prefixo invalida tudo depois.
- Não editar CLAUDE.md/settings no meio de uma sessão de trabalho.
- TTL de 5 min: interações encadeadas dentro da janela pagam só o cache read (tabela acima); sessões esparsas pagam cheio.
- Cache hit ≈ 95% ou mais de economia no input (Opus 5.5 e Sonnet 5.5: 5% do preço; Fable 5.2: 2,5%) — a técnica isolada mais eficaz.

### 3. Usar cérebros baratos (roteamento por papel)
- O frontmatter de cada agente fixa o modelo (ver tabela acima). Regra prática:
  - **haiku** — buscar, listar, executar procedimentos mecânicos (git, glob, grep).
  - **sonnet** — implementar e revisar código (Sonnet 5.5 ≈ qualidade Opus em código, a 50% do preço do Opus 5.5).
  - **opus** — arquitetura, planejamento, decisões caras de errar.
  - **fable** — só quando o horizonte é realmente longo (migração grande, pesquisa profunda) e explicitamente escolhido.
- `effort` baixo para subagents de tarefa simples; alto só onde inteligência paga o custo.

### 4. Não repetir trabalho (memória)
- Memória nativa por projeto + os 3 arquivos de gestão: a sessão nova não re-deriva o que a anterior descobriu.
- Lições de implementação viram nota em memória, não re-investigação.

### 5. Medir
- Claude Code: `/cost` por sessão; observar `cache read` vs `input` cheio.
- Produtos via API: campos `usage`, **Task Budgets** (beta, mínimo 20K tokens) para loops agênticos, `output_config.effort` para profundidade.
- **Atenção (mudança de 2026):** `budget_tokens` foi removido nos modelos atuais (retorna erro 400 no Fable 5/Opus 4.7+/Sonnet 5). O controle é `effort` + Task Budgets.

## Anti-padrões

- ❌ Regras idênticas em `.claude/` de pai e filho (paga 2× por sessão, para sempre).
- ❌ Explorar codebase no contexto principal quando um subagent haiku resolve.
- ❌ Fable 5 para tarefa que Sonnet 5 resolve (80× o custo de output vs Haiku 5.5 até 100K tokens, 16× acima disso; 4× vs Sonnet 5.5).
- ❌ Timestamp/UUID interpolado em prompt de sistema (mata o cache silenciosamente).
- ❌ JSON verboso onde TSV/CSV serve (ganho real, porém marginal — otimize os itens 1–3 primeiro).

## Auditoria

Rode `/economia` (skill deste plugin) em qualquer projeto para medir overhead fixo de contexto, detectar regras duplicadas e conferir roteamento de modelo dos agentes.
