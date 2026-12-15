---
name: arquivar
description: Organiza arquivos pela taxonomia da 360IA — indica o destino de um arquivo novo, confere uma pasta e propõe limpeza de duplicatas. Use ao criar, mover ou arquivar arquivos e pastas, ou ao pedir limpeza.
---

# /arquivar — Taxonomia de arquivos

Leia `${CLAUDE_PLUGIN_ROOT}/skills/arquivar/taxonomia.md` (regras) e os precedentes (setor por tipo, abaixo) antes de qualquer proposta. Não repita as regras aqui nem de memória.

**Precedentes — arquivo principal (editável, versionado no git):** `F:\DADOS\UTEIS\CONSULTORIA_360IA\DEP-TI\CLAUDE\forge360\skills\arquivar\precedentes.md`. Cópia: `${CLAUDE_PLUGIN_DATA}/precedentes.md`. Leitura: principal; se o caminho não existir (outra máquina), a cópia; se também faltar, o `${CLAUDE_PLUGIN_ROOT}/skills/arquivar/precedentes.md` empacotado. Em conflito vale essa ordem. Gravação: só no principal e na cópia, nunca no do cache do plugin (trocado a cada versão); avise que a mudança fica pendente de commit no forge360 e não faça o commit.

**Raízes vigiadas pelo hook:** `${user_config.raizes_arquivo}` (vazio = hook inativo).

## Regra comum

Em qualquer uso, mostre **nome + destino** e espere o "sim" antes de criar, mover ou renomear. Sem "sim", nada muda.

## Uso 1 — Indicar destino

1. Identifique o tipo do documento. Consulte os precedentes: se houver linha, proponha o DEP citando o precedente, sem perguntar o setor.
2. Sem precedente: aplique as 3 perguntas da taxonomia em ordem; a primeira que resolver encerra. Proponha o destino e o nome.
3. Depois do "sim", proponha registrar a linha nova nos precedentes e, com novo "sim", grave nos dois lugares (principal e cópia) na mesma ação.
4. Aviso (L-6): criar pasta nova gera um pedido do hook, que não sabe do "sim" dado aqui. Responda a ele normalmente.

## Uso 2 — Conferir pasta

Liste os desvios da pasta indicada contra a taxonomia (minúsculas, acentos, caracteres, preposições, limites, pasta mista, nome repetindo a pasta). **Somente leitura**: não altere nada.

## Uso 3 — Propor limpeza

Etapa 1, proposta (nada é movido):
1. Agrupe os arquivos por tamanho e só então calcule o SHA-256 (`Get-FileHash -Algorithm SHA256`).
2. Lista em duas partes: **cópias idênticas** (mesmo hash) e **versões possivelmente superadas** (conteúdo diferente, mesmo com nome "X" e "X (2)"). Na versão superada, mostre as diferenças e pergunte qual vale; não presuma pela data nem pelo tamanho.
3. Documento fiscal, contrato e RH ficam fora da proposta, numa seção à parte "não avaliados". Na dúvida sobre o tipo, trate como protegido.
4. Antes do "sim", avise: pasta sincronizada com nuvem propaga a exclusão (mover para fora dela também conta).

Etapa 2, só após o "sim": mova para `F:\DADOS\_QUARENTENA\<PROJETO>\AAAA-MM-DD\`, na pasta do projeto de origem, mantendo o caminho relativo. Nunca exclua nem esvazie a quarentena; só o usuário esvazia.
