# PLANO DE AÇÃO — forge360

## Estado atual

- **v0.2 completa:** validador, gate-enforcer e `/onboarding` (Épico 1).
- **v0.3, entregue:** STORY-2.1 (travas de push e gate, plugin 0.4.0), 2.2 (medidor de contexto), 2.3 (status line), 2.4 (janela pelo modelo), 2.5 (início de sessão enxuto, plugin 0.5.1), 2.6 (skill `/arquivar` e trava de pastas e nomes), 2.7 (skill `/conectores`), 2.8 (replicar padrão, plugin 0.7.0), 2.9 (ordem do nome do arquivo), 2.10 (padrão único de nome) e 2.11 (conector só no projeto a que diz respeito, plugin 0.8.0).
- **v0.3, falta:** o piloto em projeto de cliente (FR-9).
- **Autoridade de push:** só o agente `forge360:shipper`, reconhecido pela identidade; o prefixo no comando não tem mais efeito. O gate confere a story citada no último commit.

## Em andamento

(nada em andamento)

## Pendente (ordem de prioridade)

- [ ] **Story nova: checklist das stories** com a pergunta "onde mais este padrão precisa valer?" (L-2 da STORY-2.8, aceita pelo Helder).
- [ ] **Story nova: abrir o plugin a outras pessoas** (caminhos fixos `F:\DADOS` na `/arquivar`; ver ROADMAP, insights).
- [ ] **STORY-2.7, conferir em uso real:** já aplicada no CONSULTORIA_360 (principal, A6 e A17; nos demais produtos, a Bancada aplica ao abrir a aba); falta ver na tela o aviso de conector pesado e testar duas sessões na mesma pasta (L-2).
- [ ] **Validar a 0.4.0 em uso real:** o envio pelo `shipper` sem prefixo funcionou na entrega da 2.6; falta confirmar que a sessão principal continua barrada.
- [ ] **Desativar o forge360 nos projetos AIOX** (PDCA-MASP, aiox-core): o `@devops` é barrado pela trava.
- [ ] **Conferir o medidor (STORY-2.4, Helder):** em sessão nova, o aviso sai sobre ~367K. O ajuste `FORGE_CONTEXT_WINDOW` já foi removido.
- [ ] **STORY-2.6, conferir em uso real:** gravação do primeiro precedente novo (AC-2), campo de comentário (Tab) no pedido da trava e `bypassPermissions`.
- [ ] **T-9 da STORY-2.3 (manual, Helder):** copiar o lançador para `~/.claude/forge360-statusline.cjs`, ativar `statusLine` no `~/.claude/settings.json` (passo a passo nas Notas da story) e conferir no rodapé `ctx N% · …K/367K` e a cor laranja. Registrar o resultado no AC-15.
- [ ] **Verificar na próxima janela (ressalva do gate da STORY-2.2):** (a) o aviso do context-meter aparece no terminal; (b) no 95% o Claude recebe a instrução e propõe o fechamento; (c) o aviso de fim de resposta (`Stop`) NÃO faz o Claude continuar sozinho. Se (c) falhar: `Stop` só marca pendência e o aviso sai no próximo prompt.
- [ ] Revisitar lacunas provisórias da STORY-2.2: L-2 (rearme após /compact), L-3 (output_tokens na conta), L-4 (tmp sem limpeza)
- [ ] Stories derivadas da revisão (fora da 2.1): reordenar commits do `/sdc` (builder commita antes do gate → conflita com commit único); separar arquivos internos (MEMORY, PLANO, ROADMAP, docs/) do que é distribuído ao cliente; caminho dos templates/docs do plugin nas skills `/story` e `/economia`; docs desatualizadas (plugin.json 0.1.0, README, MEMORY, docs/economia.md)
- [ ] Piloto SDC completo em projeto de cliente (FR-9, release v0.3)
- [ ] Piloto da skill /onboarding num projeto real (validar fallback de templates sem `${CLAUDE_PLUGIN_ROOT}`)
- [ ] Piloto da skill /economia em projeto real

## Bloqueios

(nenhum)

## Próxima sessão

0. **Hook de proteção contra perda de trabalho** (pedido do Helder; texto completo no ROADMAP, primeiro insight): documentação verificada e desenho apresentado em 2027-01-01 (cópia em branch de backup, separada da entrega na main). Aguarda o ok do Helder para criar a STORY-2.12.
1. Criar a story do checklist e decidir com o Helder a desativação do forge360 nos projetos AIOX.
2. Escolher o projeto de cliente e fazer o piloto SDC (FR-9), que fecha a v0.3.
3. No primeiro documento sem precedente, usar `/arquivar` e conferir a gravação (STORY-2.6).
4. APP_MAPA (projeto próprio): confirmar escopo e pastas mapeadas.

Com o Helder, em paralelo: T-9 da STORY-2.3 (status line no rodapé).
