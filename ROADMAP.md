# ROADMAP — forge360

## ✅ Entregue

| Data | Entrega |
|---|---|
| 2026-07-11 | Análise comparativa AIOX × Claude Code nativo (fundamentou o design) |
| 2026-07-11 | Auditoria do material de economia de tokens (TXT jun/2026) com preços verificados |
| 2026-07-11 | Scaffold v0.1.0: plugin.json, 6 agentes com roteamento de modelo, 5 skills (story/gate/sdc/spec/economia), hook push-authority, constituição (6 artigos), docs/economia.md, templates |
| 2026-07-11 | Documentação de produto: PRD v1.0 (FR-1..9, NFR-1..5, CON-1..4, releases v0.2→v1.0), arquitetura com decisões D-1..D-6, CLAUDE.md de sessão |
| 2026-07-11 | Épico 1 (v0.2): stories 1.1 (validador estrutural), 1.2 (gate-enforcer) e 1.3 (/onboarding) criadas e validadas — todas Ready (scores 9/8/8) |
| 2026-07-11 | **STORY-1.1** entregue e aprovada no gate (PASS): validador estrutural `scripts/validate.cjs` (FR-5), 18 verificações, zero deps, testado com violação plantada (AC-8) |
| 2026-07-11 | Instalação do plugin (FR-1): `.claude-plugin/marketplace.json` criado; plugin instalado via marketplace local e verificado pelo CLI (5 skills, 6 agentes, 1 hook, ~887 tok always-on) |
| 2026-07-12 | **STORY-1.2** entregue e aprovada no gate (PASS pelo `forge360:reviewer` nativo): hook `hooks/gate-enforcer.cjs` (FR-6 / Art. III) — push autorizado exige story em entrega com veredito PASS/CONCERNS; override de emergência `FORGE_GATE_OVERRIDE=1`; 6 ACs testados. Validador em 19 verificações |
| 2026-07-12 | **STORY-1.3** entregue e aprovada no gate (PASS): skill `skills/onboarding/SKILL.md` (FR-7) — bootstrap de projeto de cliente (3 arquivos de gestão + docs/stories/ + CLAUDE.md ≤40 linhas), idempotente e com proteção anti-recursão. Validador em 20 verificações |
| 2026-07-12 | **Release v0.2 fechada** — Épico 1 completo (1.1+1.2+1.3); método validado por dogfooding (cadeia builder→reviewer→shipper + governança push-authority/gate-enforcer rodando sobre o próprio plugin) |
| 2026-11-18 | Revisão completa do plugin (validador 20/20; hooks testados com payloads de borda — 5 furos de governança confirmados) |
| 2026-11-18 | **STORY-2.1** criada e validada (Ready, 9/10): endurecimento dos hooks — autoridade por `agent_type`, Bash+PowerShell, detecção robusta, gate pela story do HEAD, veredito ancorado, suíte `scripts/test-hooks.cjs` |
| 2026-11-20 | **STORY-2.2** criada e validada (Ready, 9/10): hook `context-meter` alerta 50/75/95% da janela de contexto e recomenda fechamento de janela; PRD ganha FR-10 (v0.3) |
| 2026-11-20 | **STORY-2.2** entregue (gate CONCERNS, sem defeitos): hook `hooks/context-meter.cjs` (FR-10) — alerta 50/75/95% da janela de contexto via UserPromptSubmit+Stop, rearme após /compact, só recomenda fechamento de janela; suíte `scripts/test-context-meter.cjs` (39 casos); `validate.cjs` varre todos os eventos de hooks (21 verificações); plugin 0.3.0 |
| 2026-11-22 | **STORY-2.3** criada e validada (Ready, 9/10): medidor de contexto na status line — `scripts/statusline.cjs` com cor por faixa (verde/amarelo/laranja/vermelho em 50/75/95), fonte = payload oficial da status line (`context_window.used_percentage`/`context_window_size`, resolve a L-1 da 2.2 neste canal), lançador de caminho estável, suíte própria; PRD: FR-10 reescrito no lugar (hook + status line) e §7 esclarecido |
| 2026-11-22 | **STORY-2.3** entregue (gate CONCERNS, sem defeito bloqueante): `scripts/statusline.cjs` (FR-10b) + lançador `scripts/statusline-launcher.cjs` + suíte `scripts/test-statusline.cjs` (63 casos); `validate.cjs` verifica os scripts da status line (23 verificações); README/arquitetura (D-8) atualizados; plugin 0.3.1. Verificação visual no rodapé (T-9) pendente |
| 2026-11-18 | PRD: FR-4/FR-5/FR-6 reescritos no lugar (sem FR novo, para não duplicar regra); FR-7 marcado ✅; release v0.3 aponta a STORY-2.1 |
| 2026-12-03 | **STORY-2.4** criada e validada (Ready, 9/10): base do medidor pelo modelo e pelo ponto de auto-compact (~367K nos modelos de 1M) |
| 2026-12-03 | **STORY-2.5** criada e validada (Ready, 8/10) e FR-11 no PRD: início de sessão enxuto, com medição do custo inicial das sessões |
| 2026-12-03 | **STORY-2.4** entregue (gate PASS): `hooks/_janela.cjs` detecta a janela pelo modelo e o ponto de auto-compact, usado pelo hook e pela status line; tabela de modelos de `docs/economia.md` atualizada; plugin 0.3.2 |
| 2026-12-03 | **STORY-2.1** entregue (gate PASS na 3ª rodada): push só pela identidade real do shipper (`agent_type`), em Bash e PowerShell; gate pela story do último commit, com exceção para envio só de documentação; suíte `scripts/test-hooks.cjs` (151 casos); plugin 0.4.0 |
| 2026-12-15 | **STORY-2.6** criada e validada (Ready, 9/10) e FR-12 no PRD: skill `/arquivar` e trava de criação de pastas e nomes, com a taxonomia de arquivamento do Helder |
| 2026-12-15 | **STORY-2.6** entregue (gate CONCERNS na 3ª rodada, ressalvas aceitas pelo Helder): skill `/arquivar` (destino, conferência, limpeza com quarentena) e hook `hooks/file-guard.cjs`, que pede confirmação para pasta nova e nome fora da regra na área vigiada (`raizes_arquivo`); suíte `scripts/test-file-guard.cjs` (117 casos); plugin 0.5.0 |
| 2026-12-15 | **STORY-2.5** entregue (gate PASS na 2ª rodada): início de sessão lê só plano e memória (~1,6K tokens no forge360), limites de tamanho nos templates e `/economia` mede gestão e servidores MCP; plugin 0.5.1 |
| 2026-12-24 | **STORY-2.7** criada (Draft, 9/10) e FR-13 no PRD: skill `/conectores` e aviso de início de sessão, a partir da medição de que um único conector grande ocupa ~23K tokens em toda sessão nova |
| 2026-12-24 | **STORY-2.8** criada (Draft, 9/10): replicar padrão — a `/arquivar` mapeia as pastas equivalentes e a `/conectores` aplica no conjunto |
| 2026-12-24 | **STORY-2.7** entregue (gate CONCERNS na 2ª rodada): skill `/conectores` mede o peso e o uso dos conectores MCP e liga ou desliga por projeto, inclusive com a sessão aberta; hook `connector-hint` lembra o Claude do que está desligado; suíte `scripts/test-conectores.cjs` (73 casos); plugin 0.6.0. No CONSULTORIA_360, a sessão nova caiu de 64,9K para 41,7K tokens |
| 2026-12-24 | **STORY-2.8** entregue (gate CONCERNS na 2ª rodada): `/arquivar` ganha "Replicar padrão" e olha as pastas irmãs ao indicar destino; `/conectores` liga e desliga em conjunto (`--partes`, `--irmas`, `--pastas`); mapa `scripts/replicas.cjs` com suíte própria (23 casos); plugin 0.7.0 |
| 2026-12-31 | **STORY-2.9** entregue (gate CONCERNS, ressalvas aceitas pelo Helder; R1 a R5 no plano): ordem do nome do arquivo `DONO_CLASSE_SUBCLASSE_ASSUNTO` na taxonomia, na `/arquivar` e no `CLAUDE.md` global; plugin 0.7.1 |
| 2026-12-31 | **STORY-2.10** entregue (gate CONCERNS, ressalvas aceitas pelo Helder): padrão único de nome (dono, lista de classes, data no fim, irmãs não definem nome, decisão do projeto vence nele); primeiro uso: documentos do CONSULTORIA_360 renomeados pela Orquestradora; plugin 0.7.2 |
| 2027-01-01 | **STORY-2.11** entregue (gate CONCERNS na 2ª rodada): conector só no projeto a que diz respeito. Orbit cadastrado só no `ESTRATEGICO` e desligado até precisar; o agente liga sozinho; `/conectores cadastrar`; aviso de conector pesado no nível do usuário; onboarding pergunta quais o projeto usa; plugin 0.8.0 |
| 2027-01-01 | **STORY-2.12** criada (Ready, 8/10): proteção contra perda de trabalho, com cópia em branch de backup separada da entrega na main; implementação espera o ok do Helder |

## 🔲 Pendente

| Prioridade | Item | Dependências |
|---|---|---|
| 0 | Validar a 0.4.0 em uso real: confirmar que a sessão principal segue barrada (envio pelo `shipper` sem prefixo já funcionou) | próxima janela |
| 0 | Verificar canais de saída do context-meter em sessão real + revisitar lacunas L-1..L-4 da STORY-2.2 | próxima janela |
| 0 | T-9 da STORY-2.3: ativar e conferir a status line no rodapé (cores, laranja) | Helder, manual |
| 0 | Conferir em sessão nova o aviso do medidor sobre ~367K (STORY-2.4) | Helder, manual |
| 0 | Conferir em uso real a gravação de precedente novo, o comentário (Tab) no pedido da trava e `bypassPermissions` (STORY-2.6) | primeiro uso |
| 1 | Desativar o forge360 nos projetos AIOX (PDCA-MASP, aiox-core): o `@devops` é barrado pela trava de push | Helder |
| 1 | Enxugar a gestão dos projetos acima do limite (Persona 360, Vitrio, NorthStar; o plano do CONSULTORIA_360 já foi reduzido) | confirmação por projeto |
| 1 | Piloto do fluxo SDC (FR-9, v0.3) em projeto de cliente | validação da 0.4.0 |
| 3 | Piloto da skill /economia em projeto real | — |
| 4 | Repositório remoto e versionamento de releases | decisão do Helder |
| 5 | Templates de gestão aplicados a novo projeto de cliente | piloto ok |

## 💡 INSIGHTS (v.next)

- (→ STORY-2.12) **Hook de proteção contra perda de trabalho (pedido do Helder, 2026-12-31).** Vale para todos os projetos; ele trabalha com várias sessões abertas, algumas no mesmo repositório. Nada implementado: começa pelo desenho e espera o ok dele.
  - **O que é "salvar":**
    - (a) Registrar no PLANO e no DECISOES do projeto o que só existe na conversa: ideias, propostas, pendências e ponto de retomada. O que ele não aprovou entra como proposta, nunca como decisão. Projeto sem esses arquivos: propor onde registrar.
    - (b) Commit e push na main.
    - (c) Avisar em uma linha o que foi salvo.
  - **Quando salvar:**
    - (1) Aos 150 mil e aos 250 mil tokens de contexto da sessão: salvar.
    - (2) Aos 330 mil: salvar e oferecer o encerramento, com o ponto de retomada anotado. Ele quer encerrar até 350 mil, antes da compactação automática, que ele estima perto de 400 mil.
    - (3) Por inatividade, contada em cada sessão separadamente: 30 minutos sem interação dele e sem o Claude trabalhando. Salvar uma única vez por período parado, e só se houver algo novo desde o último salvamento. Sessão aguardando resposta dele conta como parada: registrar como pendente, sem decidir por ele.
  - **Regras de segurança:**
    - (4) Cada sessão salva só os arquivos que ela mesma alterou, nunca tudo o que estiver pendente no repositório.
    - (5) Várias sessões do mesmo repositório salvando juntas: uma de cada vez.
    - (6) Nunca forçar o push. Se o GitHub recusar, avisar e parar.
    - (7) Nunca incluir senhas, chaves ou arquivos sensíveis.
    - (8) Nos projetos em que a main publica site ou sistema automaticamente, usar um branch de backup. Listar quais são e confirmar com ele.
  - **Como conduzir:**
    - (9) Verificar na documentação oficial o que os hooks permitem, principalmente contagem de tokens e inatividade. Se algo não for possível, dizer e propor a alternativa mais simples.
    - (10) Aproveitar o `Suba Git` atual, se servir, em vez de criar outro processo.
    - (11) Apresentar o desenho em linguagem simples, com o custo estimado em tokens, e esperar o ok antes de implementar.
    - (12) Copiar as configurações atuais antes de mudar, testar primeiro em um projeto só e mostrar como desligar.
  - **Pontos a resolver no desenho (notas do Claude, não são decisão):** o `Suba Git` usa `git add -A`, que contraria a regra 4; neste plugin, o push é só do `shipper` e exige gate da story, o que barraria o salvamento automático; em projetos AIOX, o push é do `@devops`; o `context-meter` já mede tokens e estima a compactação em ~367 mil, não 400 mil; o insight "Medidor de contexto: aviso por quantidade fixa", abaixo, trata do mesmo assunto e deve entrar junto.
- **Abrir o plugin para outras pessoas (Helder, 2026-12-24):** revisar o que ainda é do ambiente do autor, como o caminho fixo dos precedentes e a quarentena em `F:\DADOS` na `/arquivar` (STORY-2.6, D-I e D-J), e atualizar o PRD (§7, marketplace público; CON-3, "projeto interno").
- **Medidor de contexto: aviso por quantidade fixa e também ao modelo (Helder, 2026-12-24):** ele troca de sessão para o modelo ficar mais certeiro e o custo cair, não só para evitar a compactação; em janela de 1M, o marco de 50% (~184K) já é tarde para isso. Avaliar (a) aviso por tokens fixos (ex.: 100K e 150K), além dos percentuais; (b) enviar esse aviso também ao modelo, para ele propor o fechamento com a frase de retomada (hoje, só no 95%); (c) testar se o `systemMessage` aparece no app do celular via Remote Control.
- **`file-guard` (ressalvas do gate da STORY-2.6):** detectar `mkdir.exe`; avaliar aceitar ponto em número de versão no nome (`V1.2`).
- **Mapa navegável de arquivos (ideia do Helder, 2026-12-15):** mapa mental das pastas, com resumo, link e busca. Fora do forge360 (PRD §7); virou projeto próprio (`PROJETOS EM CONSTRUCAO/APP_MAPA`), que reusa a taxonomia da STORY-2.6.
- Skill `/onboarding` para bootstrap de projeto novo de cliente (copia templates de gestão + configura agents).
- Hook de gate-enforcer: bloquear push se a story alvo não tem veredito PASS/CONCERNS registrado.
- Avaliar suporte a `fable` como modelo opcional do planner para épicos longos (custo 2× opus — só sob demanda explícita).
- `/economia` poderia gerar Artifact visual com o relatório para apresentação a cliente.
- ✅ (STORY-2.2) `validate.cjs`: `verificarHooks()` só varre `PreToolUse`. Quando um hook for registrado sob outro evento (`PostToolUse`, `Stop`…), generalizar a varredura para todos os eventos de `hooks.json` (existência + `node --check`). Observação do gate da STORY-1.1.
- `/onboarding`: o fallback de localização dos templates sem `${CLAUDE_PLUGIN_ROOT}` está descrito em alto nível — detalhar o passo a passo (via `claude plugin list`) quando validado num projeto de cliente real. Ressalva do gate da STORY-1.3.
- `docs/economia.md`: adicionar alerta explícito de que **preço de Batch (−50%) ≠ preço padrão** — a auditoria mensal quase gerou falso positivo ao comparar preço padrão do arquivo com preço de Batch retornado por busca web. Ancorar sempre na página oficial de pricing (input/output padrão), não em resumos de busca. (Achado da auditoria de 2026-07-12.)
- **Auditoria mensal 2026-08-01:** preços em `docs/economia.md` (Fable 5, Opus 4.8, Sonnet 5 promo/padrão, Haiku 4.5) conferidos contra `platform.claude.com/docs/en/about-claude/pricing` — **nenhuma divergência**, todos os valores batem exatamente. Nenhuma correção de preço foi necessária.
- Anthropic lançou **Claude Opus 5** (mesmo preço de Opus 4.8: $5/$25 MTok) — `docs/economia.md` só cita "Opus 4.8" na tabela. `architect.md`/`planner.md` usam `model: opus` (sem versão), então já herdam o modelo mais novo automaticamente; sem ação urgente, mas vale atualizar a tabela na próxima revisão do arquivo para refletir o nome atual do modelo.
- Overhead fixo de contexto medido em 2026-08-01: MEMORY.md (1957B) + PLANO_DE_ACAO.md (1160B) + ROADMAP.md (3698B) + CLAUDE.md do projeto (2619B) + CLAUDE.md global (4744B) ≈ 14,2KB ≈ **~3.550 tokens/sessão** (estimativa bytes/4, sem contar skills/agentes). Nenhuma duplicação exata encontrada entre CLAUDE.md global e do projeto. `ROADMAP.md` é o maior e cresce a cada entrega — se passar de ~150 linhas, considerar arquivar entregas com >3 meses em `docs/CHANGELOG.md` para conter o overhead always-on.
- **Revisão 2026-11-18 (fora da STORY-2.1):** (a) `/sdc` — builder commita antes do gate e da gestão, o que contradiz o commit único do Modelo 1; definir a ordem. (b) Distribuição — sem `.gitignore`, a instalação copia MEMORY.md (com contatos e nome de cliente), PLANO, ROADMAP, docs/ e o TXT/DOCX; separar produto de gestão interna. (c) `/story` e `/economia` citam "templates/docs do plugin" sem caminho (mesmo problema do fallback do `/onboarding`). (d) Docs desatualizadas: `plugin.json` 0.1.0, README (5 skills, instalação), MEMORY (5 skills, 1 hook), `docs/economia.md` com modelos de 07/2026. (e) `validate.cjs` só aceita aliases de modelo, rejeitaria ID completo.
- Roteamento de modelo dos 6 agentes (`architect`/`planner`→opus, `builder`/`reviewer`→sonnet, `explorer`/`shipper`→haiku) segue coerente com a doutrina de `docs/economia.md`; nenhuma troca de modelo recomendada nesta auditoria.
- (→ STORY-2.4; fixar 1M não serve, porque a compactação ocorre em ~367K) **Prioritário — janela real de 1M × hook com base 200K (achado da T-1 da STORY-2.3, 2026-11-22):** o payload real (Claude Code 2.1.330) traz `context_window_size: 1000000` na sessão do Helder, mas o hook `context-meter` não recebe esse campo e usa base 200K até a ocupação passar de 200K (L-1 da 2.2). Resultado: dispara 50/75/95% com ~10/15/19% reais de ocupação. Solução sugerida para story futura: "ponte" status line → hook (a status line grava `context_window_size` por `session_id` em `os.tmpdir()`, o hook lê) ou outra (ex.: orientar `FORGE_CONTEXT_WINDOW=1000000` como padrão). Também revisitar a divergência input-only (status line) × input+output (hook).
- (descartada na STORY-2.4: o payload não traz o ponto de compactação) **Ponte status line → hook (STORY-2.3, L-2):** a status line recebe `context_window_size`, o hook não. Se a status line gravasse esse valor por `session_id` em `os.tmpdir()`, o `context-meter` abandonaria a heurística >200K ⇒ 1M (L-1 da 2.2). Fora da 2.3 por dar efeito colateral à status line; decidir depois do uso real.
- **Arredondamento na status line (ressalva 1 do gate da STORY-2.3):** `scripts/statusline.cjs:49,51` faz `(tokens / base) * 100` + `Math.floor` e exibe 1 ponto a menos em alguns valores (ex.: 58000/200000 → 28%, correto 29%). Só no caminho de cálculo (fallback/override); o payload real traz `used_percentage`. Correção: `Math.floor(tokens * 100 / base)`.
- **Ids com prefixo de provedor (gate da STORY-2.4):** `us.anthropic.claude-…` (Bedrock) não é reconhecido por `hooks/_janela.cjs` e cai na heurística de 200K.
- **Medição de contexto sob demanda (insight do Helder, 2026-11-20):** comando manual para rodar a varredura do `context-meter` a qualquer momento. Antes de criar, avaliar sobreposição com o `/context` nativo do Claude Code, que já mostra a ocupação da janela (Art. V: não duplicar o nativo). Se valer a pena, o diferencial seria uma skill leve (ex.: `/janela`) que reusa a lógica do hook e devolve % + marco atual + recomendação de fechamento quando ≥ 95%.
