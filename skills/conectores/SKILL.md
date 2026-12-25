---
name: conectores
description: Mede o peso dos conectores MCP no início da sessão e liga ou desliga cada um por projeto, inclusive com a sessão aberta. Use para "ligar/desligar conector", contexto inicial cheio ou quando a tarefa pedir um conector desligado.
---

# /conectores — Conectores sob medida

Pedido: `$ARGUMENTS` (vazio = listar).

Todo o trabalho é do script; não edite os arquivos de configuração à mão:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/conectores.cjs" listar --pasta "<PASTA>"
node "${CLAUDE_PLUGIN_ROOT}/scripts/conectores.cjs" desligar <nome> --pasta "<PASTA>"
node "${CLAUDE_PLUGIN_ROOT}/scripts/conectores.cjs" ligar <nome> --pasta "<PASTA>"
```

`<PASTA>` é a pasta em que a sessão **foi aberta** (diretório de trabalho principal), não a atual depois de um `cd`. Sem `--sim`, ligar e desligar só mostram a prévia.

## Listar

1. Rode `listar` e mostre a tabela. Os pesos são estimativas.
2. Destaque o que o script recomenda desligar, com o ganho somado. Onde ele pergunta se o projeto usa o conector, pergunte.
3. Havendo subpastas com sessão própria, ofereça aplicar em cada uma: a regra não é herdada.
4. Proponha e espere o "sim". Não desligue nada por conta própria.

## Desligar

1. Rode sem `--sim` e mostre conector, pasta, ganho e avisos.
2. Aplique com `--sim` se a pessoa pediu este conector diretamente ou depois do "sim". Se a prévia disser que a pasta `.claude` será criada ou trouxer um ATENÇÃO, confirme antes em qualquer caso.
3. Diga que o ganho vem na **próxima** sessão.

## Ligar

1. Pedido direto da pessoa: rode já com `--sim`.
2. Se foi você que percebeu a falta, proponha em uma linha e espere o "sim".
3. As ferramentas voltam na próxima mensagem da pessoa. Termine a resposta pedindo que ela mande "continue" e, então, siga a tarefa.
4. O conector fica ligado até ser desligado. Ao terminar um uso pontual de conector pesado, ofereça desligar.

## Limites

- A mudança vale para todas as sessões abertas na mesma pasta.
- Regra em outro arquivo (projeto ou usuário): o script informa qual; não o altere.
- Não remova conectores nem mexa em autenticação ou na conta.
