# forge360

Método enxuto de desenvolvimento orientado a stories para **Claude Code**, empacotado como plugin nativo. Destilação do que funciona no AIOX (story-driven, autoridade de agentes, quality gates) sem a maquinaria que o Claude Code já absorveu (installer, ide-sync, engine de workflow, handoff manual).

## Princípio

> **A metodologia é nossa; a mecânica é do Claude Code.**
> Agentes = subagents nativos. Tasks = skills. Governança = hooks. Memória = memória nativa + 3 arquivos de gestão.

## Estrutura

| Pasta | Conteúdo |
|---|---|
| `agents/` | 6 subagents com roteamento de modelo embutido (economia por design) |
| `skills/` | 8 skills: `story`, `gate`, `sdc`, `spec`, `economia`, `onboarding`, `arquivar`, `conectores` |
| `hooks/` | Governança determinística (push exclusivo do shipper) + medidor de contexto |
| `templates/` | Template de story hiperdetalhada + arquivos de gestão |
| `docs/economia.md` | Doutrina de economia de tokens (preços revisados por versão) |
| `constitution.md` | Princípios inegociáveis |

## Medidor de contexto

O hook `context-meter` avisa uma vez por sessão quando a janela chega a 50%, 75% e 95% (custo zero fora dos marcos). No 95% ele só recomenda fechar a janela (atualizar gestão, commit único, "Suba Git", nova janela); não executa nada.

- Base (automática, STORY-2.4): o ponto em que a conversa será compactada, não a janela cheia. É `min(janela do modelo, janela de auto-compact) - 33K`. A janela do modelo sai do id (1M nativo: Fable/Mythos, Opus ≥ 4.7, Sonnet ≥ 5, Haiku ≥ 5.5; ou sufixo `[1m]`; `CLAUDE_CODE_DISABLE_1M_CONTEXT=1` força 200K). A janela de auto-compact segue a ordem `CLAUDE_CODE_AUTO_COMPACT_WINDOW` → `modelSettings[<modelo>].autoCompactWindow` → `autoCompactWindow` do `settings.json` do usuário → padrão (400K nos modelos 1M com Claude Code ≥ 2.1.334; antes, 1M). Ex.: Opus 5.5 sem ajustes → base 367K. Se a ocupação passar da base, vale a janela total do modelo. Id não reconhecido: 200K, passando a 1M se a ocupação exceder 200K.
- `FORGE_CONTEXT_WINDOW` (inteiro, ex.: `1000000`), se válida, vence a detecção; só use para forçar uma base. Não é visível ao hook o `--autocompact` da linha de comando nem o auto-compact desligado (aviso cedo, ausente ou tardio nessas sessões).
- Se a ocupação cair (ex.: `/compact`), os marcos rearmam.

## Status line de contexto

Opt-in: mostra no rodapé `ctx 62% · 124K/200K` o tempo todo, sem gastar tokens (a status line roda local). Faixas: verde < 50%, amarelo 50–74%, laranja 75–94%, vermelho ≥ 95%. Usa o payload oficial da status line; com `model.id` no payload, a base é a mesma do hook (item acima).

1. Copie **uma vez** o lançador: `scripts/statusline-launcher.cjs` do plugin → `~/.claude/forge360-statusline.cjs`. Ele acha a versão instalada, então sobrevive a updates; só recopie se o próprio lançador mudar.
2. Em `~/.claude/settings.json`:
   `{ "statusLine": { "type": "command", "command": "node ~/.claude/forge360-statusline.cjs" } }`
   (barras normais; se o `~` não expandir no Windows, use `C:/Users/<usuário>/.claude/forge360-statusline.cjs`).

- **Com status line própria:** chame o lançador dentro do seu script repassando o stdin, ex. Bash: `input=$(cat); ctx=$(printf '%s' "$input" | node ~/.claude/forge360-statusline.cjs); echo "$minha_parte | $ctx"`. Cada linha impressa vira uma linha da status line.
- `NO_COLOR` (não vazio) tira as cores; `FORGE_CONTEXT_WINDOW` (inteiro) força a base da janela, vencendo a detecção.
- A status line só aparece em workspace confiável e some com `disableAllHooks: true`.

## Conectores sob medida

Os nomes das ferramentas de cada conector MCP ocupam contexto em toda sessão, mesmo sem uso. A skill mede e deixa ligado só o que o projeto usa:

- `/forge360:conectores` — tabela com peso estimado, uso nas últimas 10 sessões e recomendação.
- `/forge360:conectores desligar <nome>` — o ganho aparece na próxima sessão.
- `--partes` ou `--irmas` — aplica também nas partes ativas dentro da pasta ou nas irmãs ativas ao lado, sempre com prévia.
- Conector desligado na pasta é economia, não proibição: o agente liga sozinho quando a tarefa precisa.
- `/forge360:conectores cadastrar <nome>` — leva um conector já cadastrado em outra pasta para o projeto atual, com prévia e confirmação.
- `/forge360:conectores ligar <nome>` — volta na mensagem seguinte, sem reiniciar, e fica ligado até ser desligado.

A escolha fica em `.claude/settings.local.json` da pasta em que a sessão abre e **não é herdada por subpastas**. No início da sessão, o Claude recebe uma linha com o que está desligado. A análise é local: dos registros saem só nomes de conector, contagens e pastas.

## Replicar padrão

`/forge360:arquivar` mostra em quais pastas um padrão (arquivo, pasta ou configuração) já existe e em quais falta, e cria nas que você aprovar. Antes, verifica se o padrão cabe num ponto único. Nada existente é alterado.

## Agentes e roteamento de modelo

| Agente | Modelo | Papel |
|---|---|---|
| `planner` | opus | Demanda → story hiperdetalhada validada (funde analyst/pm/po/sm) |
| `architect` | opus | Arquitetura + banco (funde architect/data-engineer) |
| `builder` | sonnet | Implementação da story |
| `reviewer` | sonnet | Quality gate PASS / CONCERNS / FAIL |
| `explorer` | haiku | Exploração/busca barata, somente leitura |
| `shipper` | haiku | Git push e PR — autoridade EXCLUSIVA |

## Fluxo canônico (SDC)

```
/story → planner cria e valida → builder implementa → /gate (reviewer) → shipper entrega
```

## Instalação

```bash
claude plugin install <caminho-ou-repo>/forge360
```

## Origem

Inspirado no [AIOX (SynkraAI/aiox-core)](https://github.com/SynkraAI/aiox-core), MIT. O forge360 reimplementa a metodologia sobre os recursos nativos do Claude Code de 2026.
