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

**Em várias pastas**, acrescente a direção: `--partes` (a pasta e as partes ativas dentro dela, até 4 níveis), `--irmas` (a pasta e as irmãs ativas ao lado) ou `--pastas "A;B"` (lista pronta). Na pasta principal do projeto, use `--partes`; dentro de uma parte, `--irmas`. **Conjunto, para ligar ou desligar, sempre passa por prévia e "sim", mesmo com pedido direto:** confira se só há pastas deste projeto.

## Listar

1. Rode `listar` e mostre a tabela. Os pesos são estimativas.
2. Destaque o que o script recomenda desligar, com o ganho somado. Onde ele pergunta se o projeto usa o conector, pergunte.
3. Se sair ATENÇÃO de conector no nível do usuário, explique que ele pesa em todos os projetos. Tirar esse cadastro é decisão da pessoa e exige levantar antes quem usa.
4. Havendo subpastas com sessão própria, ofereça `--partes`: a regra não é herdada.
5. Proponha e espere o "sim". Não desligue nada por conta própria.

## Desligar

1. Rode sem `--sim` e mostre conector, pasta, ganho e avisos.
2. Aplique com `--sim` se a pessoa pediu este conector diretamente, para uma pasta só, ou depois do "sim". Se a prévia disser que a pasta `.claude` será criada ou trouxer um ATENÇÃO, confirme antes em qualquer caso.
3. Se a saída disser que pastas ficaram de fora, repasse a lista e ofereça incluí-las. Se o projeto aplica conectores por um ponto único (veja o `CLAUDE.md` dele), indique esse caminho.
4. Diga que o ganho vem na **próxima** sessão.

## Ligar

**Desligado não é proibido.** A regra `mcp__<nome>` no `.claude/settings.local.json` da pasta só economiza contexto. Ela aparece como ferramenta negada, mas ligar por aqui é o caminho autorizado. Nunca contorne a falta com navegador, API direta, outro conector, script ou dado de memória.

1. Precisou do conector, por pedido da pessoa ou porque a tarefa exige, em uma pasta só: rode já com `--sim`, sem perguntar, e avise em uma linha.
2. As ferramentas voltam na próxima mensagem da pessoa. Termine a resposta pedindo que ela mande "continue" e, então, siga a tarefa.
3. Ligar não autoriza gravar: criar, alterar, enviar ou apagar pelo conector segue as confirmações de sempre.
4. Se o script disser que a regra está em outro arquivo, ou se o conector não estiver cadastrado na pasta, pare e avise a pessoa.
5. O conector fica ligado até ser desligado. Ao terminar um uso pontual de conector pesado, ofereça desligar.

Para **proibir** de verdade um conector, a regra vai no `settings.json` do projeto ou do usuário: a `/conectores` não desfaz essas.

## Cadastrar em um projeto

Para demanda nova em pasta que não tem o conector, quando outra pasta já tem. **Sempre com o "sim"**, dizendo a pasta. O cadastro é pessoal (`~/.claude.json`), não grava nada no projeto e vale para o repositório git inteiro; fora de repositório, só para a pasta exata.

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/conectores.cjs" cadastrar <nome> --pasta "<PASTA>"
```

Sem `--sim`, mostra a prévia com a pasta de origem da credencial: confirme as duas com a pessoa antes de aplicar. Se mais de uma pasta tiver o conector, pergunte qual usar e informe em `--de "<ORIGEM>"`; a credencial de um cliente não vai para outro. Não leia nem mostre o `.claude.json`: ele guarda chaves.

O conector aparece na próxima sessão aberta ali. Ao encerrar o trabalho, com o "sim", retire na mesma pasta: `claude mcp remove <nome> --scope local`.

## Limites

- A mudança vale para todas as sessões abertas na mesma pasta.
- Regra em outro arquivo (projeto ou usuário): o script informa qual; não o altere.
- Fora do "Cadastrar em um projeto", não remova conectores nem mexa em autenticação ou na conta.
