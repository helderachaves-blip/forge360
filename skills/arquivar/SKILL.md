---
name: arquivar
description: Organiza arquivos pela taxonomia da 360IA — indica o destino de um arquivo novo, confere uma pasta, propõe limpeza de duplicatas e mostra em quais pastas um padrão deve ser replicado. Use ao criar, mover ou arquivar arquivos e pastas, ao criar um padrão novo ou ao pedir limpeza.
---

# /arquivar — Taxonomia de arquivos

Leia `${CLAUDE_PLUGIN_ROOT}/skills/arquivar/taxonomia.md` (regras) e os precedentes (setor por tipo, abaixo) antes de qualquer proposta. Não repita as regras aqui nem de memória.

**Precedentes — arquivo principal (editável, versionado no git):** `F:\DADOS\UTEIS\CONSULTORIA_360IA\DEP-TI\CLAUDE\forge360\skills\arquivar\precedentes.md`. Cópia: `${CLAUDE_PLUGIN_DATA}/precedentes.md`. Leitura: principal; se o caminho não existir (outra máquina), a cópia; se também faltar, o `${CLAUDE_PLUGIN_ROOT}/skills/arquivar/precedentes.md` empacotado. Em conflito vale essa ordem. Gravação: só no principal e na cópia, nunca no do cache do plugin (trocado a cada versão); avise que a mudança fica pendente de commit no forge360 e não faça o commit.

**Raízes vigiadas pelo hook:** `${user_config.raizes_arquivo}` (vazio = hook inativo).

## Regra comum

Em qualquer uso, mostre **nome + destino** e espere o "sim" antes de criar, mover ou renomear. Sem "sim", nada muda. Procure antes a nomenclatura deliberada no projeto: ela vence no que decidiu (ver "Regra geral e decisão do projeto" na taxonomia). No restante, ou sem ela, nome de arquivo novo segue a ordem da taxonomia, com ou sem precedente; diga qual parte é o dono, a classe, a subclasse e o assunto.

## Uso 1 — Indicar destino

1. **Olhe primeiro o projeto atual** (pasta da sessão). O item é de uma parte que tem irmãs (um produto, um cliente, uma filial)? Rode o mapa do Uso 4 para ele, com `*` onde o nome muda. Se irmãs já têm o item, o destino segue o padrão delas, sem perguntar o setor; o nome segue a "Regra comum", não o delas (se divergir, aponte). Diga quais outras ativas estão sem ele e quantas inativas também. Ofereça replicar só quando for padrão: duas ou mais irmãs têm, ou o projeto o define. Documento próprio de uma parte não se replica.
2. Identifique o tipo do documento. Consulte os precedentes: se houver linha, proponha o DEP citando o precedente, sem perguntar o setor.
3. Sem precedente: aplique as 3 perguntas da taxonomia em ordem; a primeira que resolver encerra. Proponha o destino e o nome.
4. Depois do "sim", proponha registrar a linha nova nos precedentes e, com novo "sim", grave nos dois lugares (principal e cópia) na mesma ação.
5. Aviso (L-6): criar pasta nova gera um pedido do hook, que não sabe do "sim" dado aqui. Responda a ele normalmente.

## Uso 2 — Conferir pasta

Liste os desvios da pasta indicada contra a nomenclatura do projeto, se houver, e contra a taxonomia (minúsculas, acentos, caracteres, preposições, limites, pasta mista, ordem do nome do arquivo). **A conferência é somente leitura.** Diferença já deliberada no projeto é só apontada, à parte dos desvios. Se houver nomes fora da ordem, ofereça a lista "de → para", com quem cita cada arquivo; renomear é ação à parte, só após o "sim", conforme a taxonomia.

## Uso 3 — Propor limpeza

Etapa 1, proposta (nada é movido):
1. Agrupe os arquivos por tamanho e só então calcule o SHA-256 (`Get-FileHash -Algorithm SHA256`).
2. Lista em duas partes: **cópias idênticas** (mesmo hash) e **versões possivelmente superadas** (conteúdo diferente, mesmo com nome "X" e "X (2)"). Na versão superada, mostre as diferenças e pergunte qual vale; não presuma pela data nem pelo tamanho.
3. Documento fiscal, contrato e RH ficam fora da proposta, numa seção à parte "não avaliados". Na dúvida sobre o tipo, trate como protegido.
4. Antes do "sim", avise: pasta sincronizada com nuvem propaga a exclusão (mover para fora dela também conta).

Etapa 2, só após o "sim": mova para `F:\DADOS\_QUARENTENA\<PROJETO>\AAAA-MM-DD\`, na pasta do projeto de origem, mantendo o caminho relativo. Nunca exclua nem esvazie a quarentena; só o usuário esvazia.

## Uso 4 — Replicar padrão

Para todo item que deve existir em várias pastas: arquivo, pasta ou configuração. Siga a seção "Replicação" da taxonomia.

1. **Ponto único:** pergunte primeiro se o padrão cabe num lugar só (configuração central, herança, script que já percorre as pastas). Se couber, recomende isso e pare aqui.
2. **Onde vale:** se o `CLAUDE.md` do projeto apontar uma lista oficial de pastas, use-a em `--pastas`. Sem lista, o script compara as pastas irmãs:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/replicas.cjs" "<item>" --pasta "<pasta de origem>" [--pastas "A;B;C"]
   ```

   `<item>` é relativo à pasta e aceita `*` quando o nome muda por pasta (`PLANO_*.md`).
3. **Proposta:** mostre a lista completa, com quem já tem, ativas sem o item e inativas sem o item, e o nome que o item terá em cada pasta, conforme a "Regra comum" mesmo que o de origem não esteja. Inativas só entram se a pessoa pedir.
4. **Só após o "sim":** crie nas pastas aprovadas, a partir de um modelo com campos `{a preencher}`. Se houver pastas novas, crie todas num comando só, para gerar um único pedido do hook. Nunca altere o que já existe.
5. **Fechamento:** diga onde foi criado, o que ficou de fora e por quê, e onde registrar o padrão para as próximas pastas (o modelo ou o passo a passo do projeto).

Conector MCP: use `/forge360:conectores` com `--partes` ou `--irmas`, que seguem a mesma definição de pasta ativa.
